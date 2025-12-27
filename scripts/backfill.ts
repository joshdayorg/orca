import "dotenv/config";
import { fetchHistoricalTrades } from "../src/collector/fetchHistoricalTrades.js";
import { calculateAllWalletPnL } from "../src/analysis/calculatePnL.js";
import { rankWallets, printLeaderboard } from "../src/analysis/rankWallets.js";
import { convex } from "../src/config/convex.js";
import { api } from "../convex/_generated/api.js";

const HOURS_TO_BACKFILL = parseInt(process.argv[2]) || 1; // Usage: npm run backfill [hours]

async function main() {
  console.log("=== POLYMARKET SMART MONEY TRACKER - BACKFILL ===\n");

  console.log(`Backfilling ${HOURS_TO_BACKFILL} hour(s) of data...`);
  const trades = await fetchHistoricalTrades(HOURS_TO_BACKFILL / 24);

  if (trades.length === 0) {
    console.log("No trades found. Exiting.");
    return;
  }

  console.log(`\nSaving ${trades.length} trades to Convex...`);
  const batchSize = 100;
  let savedCount = 0;
  for (let i = 0; i < trades.length; i += batchSize) {
    const batch = trades.slice(i, i + batchSize);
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
      // Ignore duplicates
    }
    if ((i + batchSize) % 1000 === 0) {
      console.log(`  Saved ${Math.min(i + batchSize, trades.length)}/${trades.length}...`);
    }
  }
  console.log(`Saved ${savedCount} trades to database`);

  console.log(`\nCalculating P&L for all wallets...`);
  const resolvedMarkets = new Map<string, { resolved: boolean; winningOutcome: string }>();
  const walletPnLs = calculateAllWalletPnL(trades, resolvedMarkets);
  console.log(`Calculated P&L for ${walletPnLs.size} wallets`);

  console.log(`\nRanking wallets...`);
  const rankedWallets = rankWallets(walletPnLs, {
    minTrades: 5,
    minVolume: 500,
    minWinRate: 0.4,
    topN: 100,
    weights: { pnl: 0.3, roi: 0.3, winRate: 0.25, volume: 0.15 },
  });

  console.log(`\nSaving wallet stats and tracked wallets to Convex...`);
  for (const wallet of rankedWallets) {
    try {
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
    } catch (e) {
      console.error(`Failed to save wallet ${wallet.wallet}:`, e);
    }
  }
  console.log(`Saved ${rankedWallets.length} wallets`);

  printLeaderboard(rankedWallets, 20);

  console.log("\n=== BACKFILL COMPLETE ===");
  console.log(`Total trades processed: ${trades.length}`);
  console.log(`Wallets analyzed: ${walletPnLs.size}`);
  console.log(`Smart wallets tracked: ${rankedWallets.length}`);
}

main().catch(console.error);
