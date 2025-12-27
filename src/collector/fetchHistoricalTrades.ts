import { viemClient } from "../config/alchemy.js";
import { CONTRACTS, type DecodedTrade } from "../config/contracts.js";

const USDC_DECIMALS = 6;
const BLOCKS_PER_DAY = 43200; // ~2 second blocks on Polygon

const ORDER_FILLED_EVENT = {
  type: "event" as const,
  name: "OrderFilled" as const,
  inputs: [
    { indexed: true, name: "orderHash", type: "bytes32" },
    { indexed: true, name: "maker", type: "address" },
    { indexed: true, name: "taker", type: "address" },
    { indexed: false, name: "makerAssetId", type: "uint256" },
    { indexed: false, name: "takerAssetId", type: "uint256" },
    { indexed: false, name: "makerAmountFilled", type: "uint256" },
    { indexed: false, name: "takerAmountFilled", type: "uint256" },
    { indexed: false, name: "fee", type: "uint256" },
  ],
} as const;

export async function getBlockFromDaysAgo(days: number): Promise<bigint> {
  const currentBlock = await viemClient.getBlockNumber();
  return currentBlock - BigInt(Math.floor(days * BLOCKS_PER_DAY));
}

export function decodeOrderFilledLog(log: any): DecodedTrade | null {
  try {
    const args = log.args;
    if (!args) return null;

    const { maker, makerAssetId, takerAssetId, makerAmountFilled, takerAmountFilled } = args;

    const isBuy = makerAssetId === 0n;
    const positionId = isBuy ? takerAssetId.toString() : makerAssetId.toString();

    const usdcAmount = isBuy ? makerAmountFilled : takerAmountFilled;
    const tokenAmount = isBuy ? takerAmountFilled : makerAmountFilled;

    const amount = Number(tokenAmount) / 10 ** USDC_DECIMALS;
    const price = tokenAmount > 0n ? Number(usdcAmount) / Number(tokenAmount) : 0;

    return {
      wallet: maker.toLowerCase(),
      positionId,
      marketId: "",
      side: isBuy ? "buy" : "sell",
      amount,
      price,
      timestamp: 0,
      txHash: log.transactionHash || "",
      blockNumber: Number(log.blockNumber),
    };
  } catch (e) {
    console.error("Failed to decode log:", e);
    return null;
  }
}

export async function fetchLogsInRange(
  fromBlock: bigint,
  toBlock: bigint,
  contractAddress: string,
  onBatch?: (trades: DecodedTrade[]) => Promise<void>
): Promise<any[]> {
  const allLogs: any[] = [];
  const BATCH_SIZE = 2000n;

  let currentFrom = fromBlock;
  while (currentFrom <= toBlock) {
    const currentTo = currentFrom + BATCH_SIZE > toBlock ? toBlock : currentFrom + BATCH_SIZE;

    console.log(`  Blocks ${currentFrom} to ${currentTo}...`);

    try {
      const logs = await viemClient.getLogs({
        address: contractAddress as `0x${string}`,
        event: ORDER_FILLED_EVENT,
        fromBlock: currentFrom,
        toBlock: currentTo,
      });

      if (logs.length > 0) {
        console.log(`    Found ${logs.length} events`);
      }

      if (onBatch && logs.length > 0) {
        // Decode and stream immediately
        const trades: DecodedTrade[] = [];
        for (const log of logs) {
          const decoded = decodeOrderFilledLog(log);
          if (decoded) {
            decoded.timestamp = Date.now(); // Approximate for streaming
            trades.push(decoded);
          }
        }
        await onBatch(trades);
      } else {
        allLogs.push(...logs);
      }
    } catch (e: any) {
      console.error(`    Error: ${e.message?.slice(0, 100)}`);
    }

    currentFrom = currentTo + 1n;
  }

  return allLogs;
}

export async function fetchHistoricalTrades(days: number = 30): Promise<DecodedTrade[]> {
  const currentBlock = await viemClient.getBlockNumber();
  const fromBlock = await getBlockFromDaysAgo(days);

  console.log(`Fetching ${days} days of trades (blocks ${fromBlock} to ${currentBlock})`);

  console.log("\nFetching from NegRisk Exchange...");
  const negRiskLogs = await fetchLogsInRange(fromBlock, currentBlock, CONTRACTS.NEG_RISK_CTF_EXCHANGE);

  console.log("\nFetching from CTF Exchange...");
  const ctfLogs = await fetchLogsInRange(fromBlock, currentBlock, CONTRACTS.CTF_EXCHANGE);

  const allLogs = [...negRiskLogs, ...ctfLogs];
  console.log(`\nTotal logs: ${allLogs.length}`);

  const trades: DecodedTrade[] = [];
  const blockTimestamps = new Map<number, number>();

  for (const log of allLogs) {
    const decoded = decodeOrderFilledLog(log);
    if (!decoded) continue;

    const blockNum = decoded.blockNumber;
    if (!blockTimestamps.has(blockNum)) {
      try {
        const block = await viemClient.getBlock({ blockNumber: BigInt(blockNum) });
        blockTimestamps.set(blockNum, Number(block.timestamp) * 1000);
      } catch {
        blockTimestamps.set(blockNum, Date.now());
      }
    }

    decoded.timestamp = blockTimestamps.get(blockNum) || Date.now();
    trades.push(decoded);
  }

  console.log(`Decoded ${trades.length} trades`);
  return trades;
}

export async function fetchRecentTrades(hours: number = 24): Promise<DecodedTrade[]> {
  return fetchHistoricalTrades(hours / 24);
}
