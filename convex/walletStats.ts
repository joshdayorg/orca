import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

export const upsert = mutation({
  args: {
    wallet: v.string(),
    totalPnL: v.number(),
    roi: v.number(),
    winRate: v.number(),
    totalVolume: v.number(),
    tradeCount: v.number(),
    rank: v.number(),
    lastUpdated: v.number(),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("walletStats")
      .withIndex("by_wallet", (q) => q.eq("wallet", args.wallet))
      .first();
    if (existing) {
      await ctx.db.patch(existing._id, args);
      return existing._id;
    }
    return await ctx.db.insert("walletStats", args);
  },
});

export const getByWallet = query({
  args: { wallet: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("walletStats")
      .withIndex("by_wallet", (q) => q.eq("wallet", args.wallet))
      .first();
  },
});

export const getTopRanked = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("walletStats")
      .withIndex("by_rank")
      .order("asc")
      .take(args.limit ?? 100);
  },
});

export const getAll = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("walletStats").collect();
  },
});
