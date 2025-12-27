import { viemWsClient } from "../config/alchemy.js";
import {
  CONTRACTS,
  negRiskExchangeAbi,
  negRiskAdapterAbi,
  type DecodedTrade,
} from "../config/contracts.js";
import { enrichTradeWithMarketData, type PolymarketMarket } from "../collector/fetchMarketData.js";
import { sendSlackAlert } from "../notifier/slackWebhook.js";
import { convex } from "../config/convex.js";
import { api } from "../../convex/_generated/api.js";

const USDC_DECIMALS = 6;

// Alert filtering configuration
const FILTERS = {
  MIN_TRADE_USD: 5000,       // Only alert on trades > $5k
  COOLDOWN_MS: 30 * 60000,   // 30 min cooldown per wallet
  MAX_DAILY_ALERTS: 50,      // Cap total daily alerts
};

let trackedWallets = new Set<string>();
let walletRanks = new Map<string, number>();
let marketCache = new Map<string, PolymarketMarket>();

// Alert rate limiting state
const lastAlertTime = new Map<string, number>();
let dailyAlertCount = 0;
let lastDayReset = Date.now();

function shouldAlert(wallet: string, amountUsd: number): boolean {
  // Reset daily counter at midnight
  const now = Date.now();
  if (now - lastDayReset > 24 * 60 * 60 * 1000) {
    dailyAlertCount = 0;
    lastDayReset = now;
  }

  // Check minimum trade size
  if (amountUsd < FILTERS.MIN_TRADE_USD) {
    return false;
  }

  // Check daily cap
  if (dailyAlertCount >= FILTERS.MAX_DAILY_ALERTS) {
    return false;
  }

  // Check cooldown per wallet
  const lastAlert = lastAlertTime.get(wallet.toLowerCase()) || 0;
  if (now - lastAlert < FILTERS.COOLDOWN_MS) {
    return false;
  }

  return true;
}

function recordAlert(wallet: string): void {
  lastAlertTime.set(wallet.toLowerCase(), Date.now());
  dailyAlertCount++;
}

export async function loadTrackedWallets(): Promise<void> {
  try {
    const wallets = await convex.query(api.trackedWallets.getAll);
    trackedWallets = new Set(wallets.map((w) => w.wallet.toLowerCase()));
    walletRanks = new Map(wallets.map((w) => [w.wallet.toLowerCase(), w.rank]));
    console.log(`Loaded ${trackedWallets.size} tracked wallets`);
  } catch (e) {
    console.error("Failed to load tracked wallets:", e);
  }
}

export function isTrackedWallet(address: string): boolean {
  return trackedWallets.has(address.toLowerCase());
}

export function getWalletRank(address: string): number {
  return walletRanks.get(address.toLowerCase()) || 0;
}

async function handleOrderFilledEvent(log: {
  args: {
    orderHash: string;
    maker: `0x${string}`;
    taker: `0x${string}`;
    makerAssetId: bigint;
    takerAssetId: bigint;
    makerAmountFilled: bigint;
    takerAmountFilled: bigint;
    fee: bigint;
  };
  transactionHash: string;
  blockNumber: bigint;
}): Promise<void> {
  const { maker, makerAssetId, takerAssetId, makerAmountFilled, takerAmountFilled } =
    log.args;

  const makerLower = maker.toLowerCase();

  if (!isTrackedWallet(makerLower)) {
    return;
  }

  console.log(`\n🐋 Tracked wallet activity detected: ${maker}`);

  const isBuy = makerAssetId === 0n;
  const positionId = isBuy ? takerAssetId.toString() : makerAssetId.toString();

  const usdcAmount = isBuy ? makerAmountFilled : takerAmountFilled;
  const tokenAmount = isBuy ? takerAmountFilled : makerAmountFilled;

  const amount = Number(tokenAmount) / 10 ** USDC_DECIMALS;
  const price = tokenAmount > 0n ? Number(usdcAmount) / Number(tokenAmount) : 0;
  const usdValue = Number(usdcAmount) / 10 ** USDC_DECIMALS;

  const marketData = await enrichTradeWithMarketData(positionId, marketCache);

  const trade: DecodedTrade = {
    wallet: makerLower,
    positionId,
    marketId: marketData?.conditionId || "",
    side: isBuy ? "buy" : "sell",
    amount,
    price,
    timestamp: Date.now(),
    txHash: log.transactionHash,
    blockNumber: Number(log.blockNumber),
  };

  try {
    await convex.mutation(api.trades.insert, {
      wallet: trade.wallet,
      positionId: trade.positionId,
      marketId: trade.marketId,
      side: trade.side,
      amount: trade.amount,
      price: trade.price,
      timestamp: trade.timestamp,
      txHash: trade.txHash,
    });
  } catch (e) {
    // Ignore duplicates
  }

  // Apply alert filters
  if (!shouldAlert(makerLower, usdValue)) {
    console.log(`  Skipped alert: $${usdValue.toFixed(0)} (min: $${FILTERS.MIN_TRADE_USD})`);
    return;
  }

  const rank = getWalletRank(makerLower);

  await sendSlackAlert({
    wallet: maker,
    rank,
    side: isBuy ? "BUY" : "SELL",
    usdAmount: usdValue,
    marketName: marketData?.name || `Position ${positionId.slice(0, 10)}...`,
    outcome: marketData?.outcome || "Unknown",
    price,
    txHash: log.transactionHash,
  });

  recordAlert(makerLower);
  console.log(`  ✅ Alert sent! (${dailyAlertCount}/${FILTERS.MAX_DAILY_ALERTS} today)`);
}

// Handle PositionsConverted - sophisticated arbitrage/rebalancing
async function handlePositionsConvertedEvent(log: {
  args: {
    stakeholder: `0x${string}`;
    marketId: `0x${string}`;
    indexSet: bigint;
    amount: bigint;
  };
  transactionHash: string;
}): Promise<void> {
  const { stakeholder, amount } = log.args;
  const stakeholderLower = stakeholder.toLowerCase();

  if (!isTrackedWallet(stakeholderLower)) {
    return;
  }

  const usdValue = Number(amount) / 10 ** USDC_DECIMALS;

  console.log(`\n🧠 SMART MONEY: Position conversion detected: ${stakeholder}`);
  console.log(`   Amount: $${usdValue.toLocaleString()}`);

  // Apply alert filters (use half the min because conversions are high-signal)
  if (usdValue < FILTERS.MIN_TRADE_USD / 2) {
    console.log(`  Skipped: $${usdValue.toFixed(0)} too small`);
    return;
  }

  if (!shouldAlert(stakeholderLower, usdValue)) {
    return;
  }

  const rank = getWalletRank(stakeholderLower);

  await sendSlackAlert({
    wallet: stakeholder,
    rank,
    side: "CONVERT",
    usdAmount: usdValue,
    marketName: "Position Conversion (Arbitrage)",
    outcome: "Multi-outcome rebalancing",
    price: 0,
    txHash: log.transactionHash,
  });

  recordAlert(stakeholderLower);
  console.log(`  ✅ Conversion alert sent! (${dailyAlertCount}/${FILTERS.MAX_DAILY_ALERTS} today)`);
}

export async function startEventListener(): Promise<() => void> {
  console.log("Starting event listener...");

  await loadTrackedWallets();

  const refreshInterval = setInterval(loadTrackedWallets, 60000);

  const unwatch = viemWsClient.watchContractEvent({
    address: CONTRACTS.NEG_RISK_CTF_EXCHANGE,
    abi: negRiskExchangeAbi,
    eventName: "OrderFilled",
    onLogs: async (logs) => {
      for (const log of logs) {
        await handleOrderFilledEvent(log as any);
      }
    },
    onError: (error) => {
      console.error("WebSocket error:", error);
    },
  });

  const unwatchCtf = viemWsClient.watchContractEvent({
    address: CONTRACTS.CTF_EXCHANGE,
    abi: negRiskExchangeAbi,
    eventName: "OrderFilled",
    onLogs: async (logs) => {
      for (const log of logs) {
        await handleOrderFilledEvent(log as any);
      }
    },
    onError: (error) => {
      console.error("WebSocket error (CTF):", error);
    },
  });

  // Watch for PositionsConverted on NegRiskAdapter (smart money signal!)
  const unwatchConversions = viemWsClient.watchContractEvent({
    address: CONTRACTS.NEG_RISK_ADAPTER as `0x${string}`,
    abi: negRiskAdapterAbi,
    eventName: "PositionsConverted",
    onLogs: async (logs) => {
      for (const log of logs) {
        await handlePositionsConvertedEvent(log as any);
      }
    },
    onError: (error) => {
      console.error("WebSocket error (Adapter):", error);
    },
  });

  console.log("Event listener started. Watching for:");
  console.log(`  - OrderFilled: ${CONTRACTS.NEG_RISK_CTF_EXCHANGE}`);
  console.log(`  - OrderFilled: ${CONTRACTS.CTF_EXCHANGE}`);
  console.log(`  - PositionsConverted: ${CONTRACTS.NEG_RISK_ADAPTER} (smart money!)`);

  return () => {
    clearInterval(refreshInterval);
    unwatch();
    unwatchCtf();
    unwatchConversions();
    console.log("Event listener stopped.");
  };
}
