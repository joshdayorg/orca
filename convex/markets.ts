import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

export const upsert = mutation({
  args: {
    conditionId: v.string(),
    positionId: v.string(),
    name: v.string(),
    outcome: v.string(),
    resolved: v.boolean(),
    winningOutcome: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("markets")
      .withIndex("by_positionId", (q) => q.eq("positionId", args.positionId))
      .first();
    if (existing) {
      await ctx.db.patch(existing._id, args);
      return existing._id;
    }
    return await ctx.db.insert("markets", args);
  },
});

export const getByPositionId = query({
  args: { positionId: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("markets")
      .withIndex("by_positionId", (q) => q.eq("positionId", args.positionId))
      .first();
  },
});

export const getByConditionId = query({
  args: { conditionId: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("markets")
      .withIndex("by_conditionId", (q) => q.eq("conditionId", args.conditionId))
      .collect();
  },
});

export const getAll = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db.query("markets").collect();
  },
});

export const setResolved = mutation({
  args: {
    positionId: v.string(),
    winningOutcome: v.string(),
  },
  handler: async (ctx, args) => {
    const market = await ctx.db
      .query("markets")
      .withIndex("by_positionId", (q) => q.eq("positionId", args.positionId))
      .first();
    if (market) {
      await ctx.db.patch(market._id, {
        resolved: true,
        winningOutcome: args.winningOutcome,
      });
    }
  },
});
