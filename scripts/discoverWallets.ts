import "dotenv/config";
import { viemWsClient } from "../src/config/alchemy.js";
import { CONTRACTS } from "../src/config/contracts.js";
import { convex } from "../src/config/convex.js";
import { api } from "../convex/_generated/api.js";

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

const DURATION_SECONDS = parseInt(process.argv[2] || "60");
const MIN_VOLUME_USD = 1000;

async function main() {
  console.log(`=== DISCOVER ACTIVE WALLETS (${DURATION_SECONDS}s) ===\n`);
  console.log("Watching for high-volume traders...\n");

  const walletVolumes = new Map<string, number>();
  const walletTrades = new Map<string, number>();
  let totalTrades = 0;

  const unwatch1 = viemWsClient.watchContractEvent({
    address: CONTRACTS.NEG_RISK_CTF_EXCHANGE as `0x${string}`,
    abi: [ORDER_FILLED_EVENT],
    eventName: "OrderFilled",
    onLogs: (logs) => {
      for (const log of logs) {
        const args = log.args as any;
        const maker = args.maker?.toLowerCase();
        if (!maker) continue;

        const isBuy = args.makerAssetId === 0n;
        const usdcAmount = isBuy ? args.makerAmountFilled : args.takerAmountFilled;
        const volume = Number(usdcAmount) / 1e6;

        walletVolumes.set(maker, (walletVolumes.get(maker) || 0) + volume);
        walletTrades.set(maker, (walletTrades.get(maker) || 0) + 1);
        totalTrades++;
      }
    },
  });

  const unwatch2 = viemWsClient.watchContractEvent({
    address: CONTRACTS.CTF_EXCHANGE as `0x${string}`,
    abi: [ORDER_FILLED_EVENT],
    eventName: "OrderFilled",
    onLogs: (logs) => {
      for (const log of logs) {
        const args = log.args as any;
        const maker = args.maker?.toLowerCase();
        if (!maker) continue;

        const isBuy = args.makerAssetId === 0n;
        const usdcAmount = isBuy ? args.makerAmountFilled : args.takerAmountFilled;
        const volume = Number(usdcAmount) / 1e6;

        walletVolumes.set(maker, (walletVolumes.get(maker) || 0) + volume);
        walletTrades.set(maker, (walletTrades.get(maker) || 0) + 1);
        totalTrades++;
      }
    },
  });

  // Progress updates
  const interval = setInterval(() => {
    console.log(`  Trades: ${totalTrades} | Unique wallets: ${walletVolumes.size}`);
  }, 10000);

  await new Promise((r) => setTimeout(r, DURATION_SECONDS * 1000));

  unwatch1();
  unwatch2();
  clearInterval(interval);

  // Sort by volume
  const sorted = [...walletVolumes.entries()]
    .filter(([_, vol]) => vol >= MIN_VOLUME_USD)
    .sort((a, b) => b[1] - a[1]);

  console.log(`\n=== TOP WALLETS BY VOLUME (min $${MIN_VOLUME_USD}) ===\n`);
  console.log(`Total trades observed: ${totalTrades}`);
  console.log(`Unique wallets: ${walletVolumes.size}`);
  console.log(`High-volume wallets: ${sorted.length}\n`);

  const topN = Math.min(50, sorted.length);
  console.log(`Top ${topN} wallets:\n`);
  
  for (let i = 0; i < topN; i++) {
    const [wallet, volume] = sorted[i];
    const trades = walletTrades.get(wallet) || 0;
    console.log(`${i + 1}. ${wallet}`);
    console.log(`   Volume: $${volume.toLocaleString()} | Trades: ${trades}\n`);
  }

  // Offer to import
  if (sorted.length > 0) {
    console.log("\n=== IMPORT TO CONVEX ===");
    console.log("Importing top 50 wallets...\n");

    let imported = 0;
    for (let i = 0; i < Math.min(50, sorted.length); i++) {
      const [wallet] = sorted[i];
      try {
        await convex.mutation(api.trackedWallets.add, {
          wallet,
          rank: i + 1,
        });
        imported++;
      } catch {}
    }

    console.log(`✅ Imported ${imported} wallets to track`);
    console.log("\nRun 'npm run monitor' to start real-time alerts!");
  }

  process.exit(0);
}

main().catch(console.error);
