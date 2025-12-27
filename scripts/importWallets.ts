import "dotenv/config";
import { convex } from "../src/config/convex.js";
import { api } from "../convex/_generated/api.js";

// Top Polymarket whales (from Dune leaderboard + Polymarket.com)
// Source: https://dune.com/genejp999/polymarket-leaderboard
// Source: https://polymarket.com/leaderboard
const WALLETS_TO_IMPORT = `
0x9d84ce0306f8551e02efef1680475fc0f1dc1344
0xfffe4013adfe325c6e02d36dc66e091f5476f52c
0x8dffd63ce8ffbe0728b760c348e1bd896b0273c1
0x32e3742A6DD363c3DFDba700b77f845Ec99aD066
0x3Cf3E8d5427aED066a7A5926980600f6C3Cf87B3
0xd42F6a1634A3707e27cBae14ca966068E5D1047d
0x64C1FFb0283a322bdBE54298713c8013E5E2160F
0xff66A0aDa4122C5d9292Ffb7eC02922d167a7A07
0x8698EdBeFd013dB6D087E3d09EEFa08e40bC35c1
0x351A72160E477863D13666c62ef1e7631B3940bB
`.trim();

// Or import from CSV file
const CSV_FILE = process.argv[2]; // npm run import-wallets wallets.csv

async function importFromString(walletsStr: string) {
  const wallets = walletsStr
    .split(/[\n,]/)
    .map((w) => w.trim().toLowerCase())
    .filter((w) => w.startsWith("0x") && w.length >= 40);

  console.log(`Found ${wallets.length} valid wallet addresses`);
  return wallets;
}

async function importFromCSV(filepath: string) {
  const fs = await import("fs");
  const content = fs.readFileSync(filepath, "utf-8");
  
  // Extract any 0x addresses from CSV
  const matches = content.match(/0x[a-fA-F0-9]{40}/g) || [];
  const wallets = [...new Set(matches.map((w) => w.toLowerCase()))];
  
  console.log(`Found ${wallets.length} unique wallet addresses in ${filepath}`);
  return wallets;
}

async function main() {
  console.log("=== IMPORT WALLETS TO TRACK ===\n");

  let wallets: string[];

  if (CSV_FILE) {
    wallets = await importFromCSV(CSV_FILE);
  } else {
    wallets = await importFromString(WALLETS_TO_IMPORT);
  }

  if (wallets.length === 0) {
    console.log("No wallets to import. Edit this file or provide a CSV.");
    console.log("Usage: npm run import-wallets [wallets.csv]");
    return;
  }

  console.log(`\nImporting ${wallets.length} wallets to Convex...`);

  let imported = 0;
  for (let i = 0; i < wallets.length; i++) {
    const wallet = wallets[i];
    try {
      await convex.mutation(api.trackedWallets.add, {
        wallet,
        rank: i + 1,
        label: `Top ${i + 1}`,
      });
      imported++;
    } catch (e) {
      // Already exists, update rank
      try {
        await convex.mutation(api.trackedWallets.add, {
          wallet,
          rank: i + 1,
        });
      } catch {}
    }
  }

  console.log(`\nImported ${imported} wallets`);
  
  // Verify
  const tracked = await convex.query(api.trackedWallets.getAll, {});
  console.log(`Total tracked wallets: ${tracked.length}`);
  
  if (tracked.length > 0) {
    console.log("\nTop 5 tracked:");
    tracked.slice(0, 5).forEach((w: any) => {
      console.log(`  ${w.rank}. ${w.wallet} ${w.label ? `(${w.label})` : ""}`);
    });
  }

  console.log("\n✅ Done! Run 'npm run monitor' to start real-time alerts.");
}

main().catch(console.error);
