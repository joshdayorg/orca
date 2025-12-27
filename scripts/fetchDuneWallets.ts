import "dotenv/config";
import { DuneClient } from "@duneanalytics/client-sdk";
import { convex } from "../src/config/convex.js";
import { api } from "../convex/_generated/api.js";

const DUNE_API_KEY = process.env.DUNE_API_KEY!;
const dune = new DuneClient(DUNE_API_KEY);

/*
 * STEP 1: Create this query on Dune (https://dune.com/queries)
 * 
 * -- Polymarket Top Traders by Net P&L (30 days)
 * SELECT 
 *   "from" as wallet,
 *   COUNT(*) as trades,
 *   SUM(CAST(value AS DOUBLE)) / 1e6 as total_volume
 * FROM polygon.transactions
 * WHERE "to" IN (
 *   0xC5d563A36AE78145C45a50134d48A1215220f80a,
 *   0x4bFb41d5B3570DeFd03C39a9A4D8dE6Bd8B8982E
 * )
 * AND block_time > now() - interval '30' day
 * GROUP BY "from"
 * HAVING COUNT(*) >= 10
 * ORDER BY total_volume DESC
 * LIMIT 100
 * 
 * STEP 2: Save the query and copy the Query ID from the URL
 * STEP 3: Run: npm run dune <QUERY_ID>
 */

async function main() {
  const queryId = parseInt(process.argv[2]);
  
  console.log("=== FETCH TOP WALLETS FROM DUNE ===\n");
  
  if (!queryId) {
    console.log("Usage: npm run dune <QUERY_ID>\n");
    console.log("To get a query ID:");
    console.log("1. Go to https://dune.com/queries");
    console.log("2. Create a new query with the Polymarket SQL above");
    console.log("3. Save it and copy the ID from the URL");
    console.log("\nOr search existing queries:");
    console.log("https://dune.com/browse/queries?q=polymarket%20traders");
    return;
  }
  
  console.log(`Fetching results for query ${queryId}...`);
  
  try {
    // Try to get latest cached results first
    let rows: any[] = [];
    try {
      const result = await dune.getLatestResult({ queryId });
      rows = result.result?.rows || [];
      console.log(`Got ${rows.length} cached results`);
    } catch {
      // If no cached results, execute the query
      console.log("No cached results, executing query (may take 30-60s)...");
      const execution = await dune.runQuery({ queryId });
      rows = execution.result?.rows || [];
    }
    
    console.log(`Found ${rows.length} results\n`);
    
    if (rows.length === 0) {
      console.log("No results. Try a different query ID.");
      console.log("Search at: https://dune.com/browse/queries?q=polymarket%20traders");
      return;
    }

    // Extract wallets
    const wallets: { address: string; volume?: number; pnl?: number; trades?: number }[] = [];
    
    for (const row of rows) {
      const addr = row.wallet || row.maker || row.address || row.trader || row.user;
      if (addr && typeof addr === "string" && addr.startsWith("0x")) {
        wallets.push({
          address: addr.toLowerCase(),
          volume: row.volume || row.total_volume,
          pnl: row.pnl || row.profit,
          trades: row.trades || row.trade_count,
        });
      }
    }
    
    console.log(`Found ${wallets.length} wallets\n`);
    
    // Show top 10
    console.log("Top 10:");
    wallets.slice(0, 10).forEach((w, i) => {
      console.log(`${i + 1}. ${w.address}`);
      if (w.pnl) console.log(`   P&L: $${w.pnl.toLocaleString()}`);
      if (w.volume) console.log(`   Vol: $${w.volume.toLocaleString()}`);
    });
    
    // Import to Convex
    console.log(`\nImporting ${Math.min(100, wallets.length)} wallets...`);
    
    let imported = 0;
    for (let i = 0; i < Math.min(100, wallets.length); i++) {
      try {
        await convex.mutation(api.trackedWallets.add, {
          wallet: wallets[i].address,
          rank: i + 1,
        });
        imported++;
      } catch {}
    }
    
    console.log(`\n✅ Imported ${imported} wallets`);
    console.log("Run 'npm run monitor' to start alerts!");
    
  } catch (e: any) {
    console.error("Error:", e.message);
    console.log("\nTips:");
    console.log("1. Find a query at https://dune.com/browse/queries?q=polymarket");
    console.log("2. Run: npm run dune <QUERY_ID>");
  }
}

main().catch(console.error);
