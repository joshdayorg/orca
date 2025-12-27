import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  trades: defineTable({
    wallet: v.string(),
    positionId: v.string(),
    marketId: v.string(),
    side: v.union(v.literal("buy"), v.literal("sell")),
    amount: v.number(),
    price: v.number(),
    timestamp: v.number(),
    txHash: v.string(),
  })
    .index("by_wallet", ["wallet"])
    .index("by_timestamp", ["timestamp"])
    .index("by_txHash", ["txHash"]),

  markets: defineTable({
    conditionId: v.string(),
    positionId: v.string(),
    name: v.string(),
    outcome: v.string(),
    resolved: v.boolean(),
    winningOutcome: v.optional(v.string()),
  })
    .index("by_positionId", ["positionId"])
    .index("by_conditionId", ["conditionId"]),

  walletStats: defineTable({
    wallet: v.string(),
    totalPnL: v.number(),
    roi: v.number(),
    winRate: v.number(),
    totalVolume: v.number(),
    tradeCount: v.number(),
    rank: v.number(),
    lastUpdated: v.number(),
  })
    .index("by_rank", ["rank"])
    .index("by_wallet", ["wallet"]),

  trackedWallets: defineTable({
    wallet: v.string(),
    rank: v.number(),
    label: v.optional(v.string()),
  }).index("by_wallet", ["wallet"]),
});
