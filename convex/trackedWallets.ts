import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

export const add = mutation({
  args: {
    wallet: v.string(),
    rank: v.number(),
    label: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("trackedWallets")
      .withIndex("by_wallet", (q) => q.eq("wallet", args.wallet))
      .first();
    if (existing) {
      await ctx.db.patch(existing._id, args);
      return existing._id;
    }
    return await ctx.db.insert("trackedWallets", args);
  },
});

export const remove = mutation({
  args: { wallet: v.string() },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("trackedWallets")
      .withIndex("by_wallet", (q) => q.eq("wallet", args.wallet))
      .first();
    if (existing) {
      await ctx.db.delete(existing._id);
    }
  },
});

export const get = query({
  args: { wallet: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("trackedWallets")
      .withIndex("by_wallet", (q) => q.eq("wallet", args.wallet))
      .first();
  },
});

export const getAll = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("trackedWallets").collect();
  },
});

export const isTracked = query({
  args: { wallet: v.string() },
  handler: async (ctx, args) => {
    const wallet = await ctx.db
      .query("trackedWallets")
      .withIndex("by_wallet", (q) => q.eq("wallet", args.wallet))
      .first();
    return wallet !== null;
  },
});
