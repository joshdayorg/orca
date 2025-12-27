import "dotenv/config";

const testName = process.argv[2];

async function testAlchemy() {
  const { alchemy } = await import("../src/config/alchemy.js");
  const block = await alchemy.core.getBlockNumber();
  console.log("✅ Test 2: Alchemy RPC");
  console.log("   Current Polygon block:", block);
}

async function testFetchLogs() {
  const { fetchHistoricalTrades } = await import("../src/collector/fetchHistoricalTrades.js");
  console.log("⏳ Test 3: Fetching 1 hour of logs...");
  const trades = await fetchHistoricalTrades(1 / 24);
  console.log("✅ Test 3: Fetch Logs");
  console.log("   Trades found:", trades.length);
  if (trades[0]) {
    console.log("   Sample trade:", {
      wallet: trades[0].wallet.slice(0, 10) + "...",
      side: trades[0].side,
      amount: trades[0].amount,
      price: trades[0].price,
    });
  }
}

async function testPolymarketApi() {
  const { fetchActiveEvents } = await import("../src/collector/fetchMarketData.js");
  const events = await fetchActiveEvents(5);
  console.log("✅ Test 4: Polymarket API");
  console.log("   Active events:", events.length);
  if (events[0]) {
    console.log("   Sample:", events[0].title?.slice(0, 50) + "...");
  }
}

async function testConvex() {
  const { convex } = await import("../src/config/convex.js");
  const { api } = await import("../convex/_generated/api.js");

  await convex.mutation(api.trackedWallets.add, {
    wallet: "0xtest123",
    rank: 999,
    label: "Test Wallet",
  });
  console.log("   Write: OK");

  const wallets = await convex.query(api.trackedWallets.getAll);
  console.log("   Read: Found", wallets.length, "wallets");

  await convex.mutation(api.trackedWallets.remove, { wallet: "0xtest123" });
  console.log("   Cleanup: OK");
  console.log("✅ Test 5: Convex CRUD");
}

async function testWebSocket() {
  const { viemWsClient } = await import("../src/config/alchemy.js");
  const { CONTRACTS, negRiskExchangeAbi } = await import("../src/config/contracts.js");

  console.log("⏳ Test 6: Listening for OrderFilled events (10s)...");
  let count = 0;

  const unwatch = viemWsClient.watchContractEvent({
    address: CONTRACTS.NEG_RISK_CTF_EXCHANGE,
    abi: negRiskExchangeAbi,
    eventName: "OrderFilled",
    onLogs: (logs) => {
      count += logs.length;
      console.log("   Events received:", count);
    },
  });

  await new Promise((r) => setTimeout(r, 10000));
  unwatch();
  console.log("✅ Test 6: WebSocket");
  console.log("   Total events in 10s:", count);
}

async function runAll() {
  console.log("\n=== POLYMARKET TRACKER - TEST SUITE ===\n");

  try {
    await testAlchemy();
  } catch (e) {
    console.log("❌ Test 2: Alchemy failed -", (e as Error).message);
  }

  try {
    await testPolymarketApi();
  } catch (e) {
    console.log("❌ Test 4: Polymarket API failed -", (e as Error).message);
  }

  try {
    await testConvex();
  } catch (e) {
    console.log("❌ Test 5: Convex failed -", (e as Error).message);
  }

  try {
    await testFetchLogs();
  } catch (e) {
    console.log("❌ Test 3: Fetch Logs failed -", (e as Error).message);
  }

  try {
    await testWebSocket();
  } catch (e) {
    console.log("❌ Test 6: WebSocket failed -", (e as Error).message);
  }

  console.log("\n=== TESTS COMPLETE ===\n");
}

const tests: Record<string, () => Promise<void>> = {
  alchemy: testAlchemy,
  logs: testFetchLogs,
  polymarket: testPolymarketApi,
  convex: testConvex,
  websocket: testWebSocket,
  all: runAll,
};

const test = tests[testName || "all"];
if (test) {
  test().catch(console.error);
} else {
  console.log("Usage: npm run test [alchemy|logs|polymarket|convex|websocket|all]");
}
