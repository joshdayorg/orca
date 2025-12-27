import "dotenv/config";
import { fetchRecentTrades } from "../src/collector/fetchHistoricalTrades.js";
import { fetchAllMarkets, enrichTradeWithMarketData } from "../src/collector/fetchMarketData.js";
import { calculateAllWalletPnL } from "../src/analysis/calculatePnL.js";
import { rankWallets, printLeaderboard } from "../src/analysis/rankWallets.js";
import { convex } from "../src/config/convex.js";
import { api } from "../convex/_generated/api.js";

const HOURS_TO_FETCH = 24;

async function main() {
  console.log("=== POLYMARKET SMART MONEY TRACKER - DAILY REFRESH ===\n");
  console.log(`Fetching last ${HOURS_TO_FETCH} hours of trades...`);

  const recentTrades = await fetchRecentTrades(HOURS_TO_FETCH);
  console.log(`Found ${recentTrades.length} recent trades`);

  if (recentTrades.length === 0) {
    console.log("No recent trades. Skipping refresh.");
    return;
  }

  console.log(`\nFetching market data...`);
  const marketCache = await fetchAllMarkets();

  console.log(`\nEnriching trades...`);
  for (const trade of recentTrades) {
    const marketData = await enrichTradeWithMarketData(trade.positionId, marketCache);
    if (marketData) {
      trade.marketId = marketData.conditionId;
    }
  }

  console.log(`\nSaving new trades to Convex...`);
  const batchSize = 50;
  let savedCount = 0;
  for (let i = 0; i < recentTrades.length; i += batchSize) {
    const batch = recentTrades.slice(i, i + batchSize);
    try {
      const validBatch = batch.map((t) => ({
        wallet: t.wallet,
        positionId: t.positionId,
        marketId: t.marketId || "",
        side: t.side as "buy" | "sell",
        amount: t.amount,
        price: t.price,
        timestamp: t.timestamp,
        txHash: t.txHash,
      }));
      const ids = await convex.mutation(api.trades.insertBatch, { trades: validBatch });
      savedCount += ids.length;
    } catch (e) {
      console.error(`Failed to save batch:`, e);
    }
  }
  console.log(`Saved ${savedCount} new trades`);

  console.log(`\nFetching all trades from database for re-ranking...`);
  const allTrades = await convex.query(api.trades.getAll);
  console.log(`Total trades in database: ${allTrades.length}`);

  const decodedTrades = allTrades.map((t) => ({
    wallet: t.wallet,
    positionId: t.positionId,
    marketId: t.marketId,
    side: t.side as "buy" | "sell",
    amount: t.amount,
    price: t.price,
    timestamp: t.timestamp,
    txHash: t.txHash,
    blockNumber: 0,
  }));

  console.log(`\nRecalculating P&L...`);
  const resolvedMarkets = new Map<string, { resolved: boolean; winningOutcome: string }>();
  const walletPnLs = calculateAllWalletPnL(decodedTrades, resolvedMarkets);

  console.log(`\nRe-ranking wallets...`);
  const rankedWallets = rankWallets(walletPnLs, {
    minTrades: 5,
    minVolume: 500,
    minWinRate: 0.4,
    topN: 100,
    weights: { pnl: 0.3, roi: 0.3, winRate: 0.25, volume: 0.15 },
  });

  console.log(`\nUpdating wallet stats and tracked wallets...`);
  const currentTracked = await convex.query(api.trackedWallets.getAll);
  const currentWallets = new Set(currentTracked.map((w) => w.wallet));
  const newWallets = new Set(rankedWallets.map((w) => w.wallet));

  for (const tracked of currentTracked) {
    if (!newWallets.has(tracked.wallet)) {
      await convex.mutation(api.trackedWallets.remove, { wallet: tracked.wallet });
    }
  }

  for (const wallet of rankedWallets) {
    await convex.mutation(api.walletStats.upsert, {
      wallet: wallet.wallet,
      totalPnL: wallet.totalPnL,
      roi: wallet.roi,
      winRate: wallet.winRate,
      totalVolume: wallet.totalVolume,
      tradeCount: wallet.tradeCount,
      rank: wallet.rank,
      lastUpdated: Date.now(),
    });

    await convex.mutation(api.trackedWallets.add, {
      wallet: wallet.wallet,
      rank: wallet.rank,
    });
  }

  printLeaderboard(rankedWallets, 10);

  console.log("\n=== DAILY REFRESH COMPLETE ===");
  console.log(`New trades processed: ${recentTrades.length}`);
  console.log(`Wallets re-ranked: ${rankedWallets.length}`);
}

main().catch(console.error);
