import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

export const insert = mutation({
  args: {
    wallet: v.string(),
    positionId: v.string(),
    marketId: v.string(),
    side: v.union(v.literal("buy"), v.literal("sell")),
    amount: v.number(),
    price: v.number(),
    timestamp: v.number(),
    txHash: v.string(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("trades")
      .withIndex("by_txHash", (q) => q.eq("txHash", args.txHash))
      .first();
    if (existing) return existing._id;
    return await ctx.db.insert("trades", args);
  },
});

export const insertBatch = mutation({
  args: {
    trades: v.array(
      v.object({
        wallet: v.string(),
        positionId: v.string(),
        marketId: v.string(),
        side: v.union(v.literal("buy"), v.literal("sell")),
        amount: v.number(),
        price: v.number(),
        timestamp: v.number(),
        txHash: v.string(),
      })
    ),
  },
  handler: async (ctx, args) => {
    const ids = [];
    for (const trade of args.trades) {
      const existing = await ctx.db
        .query("trades")
        .withIndex("by_txHash", (q) => q.eq("txHash", trade.txHash))
        .first();
      if (!existing) {
        const id = await ctx.db.insert("trades", trade);
        ids.push(id);
      }
    }
    return ids;
  },
});

export const getByWallet = query({
  args: { wallet: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("trades")
      .withIndex("by_wallet", (q) => q.eq("wallet", args.wallet))
      .collect();
  },
});

export const getRecent = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("trades")
      .withIndex("by_timestamp")
      .order("desc")
      .take(args.limit ?? 100);
  },
});

export const getAll = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("trades").collect();
  },
});
