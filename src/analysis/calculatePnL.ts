import type { DecodedTrade } from "../config/contracts.js";

export interface WalletPosition {
  wallet: string;
  positionId: string;
  marketId: string;
  avgBuyPrice: number;
  totalBought: number;
  totalSold: number;
  netPosition: number;
  realizedPnL: number;
}

export interface WalletPnLSummary {
  wallet: string;
  totalPnL: number;
  realizedPnL: number;
  unrealizedPnL: number;
  totalVolume: number;
  tradeCount: number;
  winCount: number;
  lossCount: number;
  winRate: number;
  roi: number;
  positions: Map<string, WalletPosition>;
}

export function calculateWalletPnL(
  trades: DecodedTrade[],
  resolvedMarkets: Map<string, { resolved: boolean; winningOutcome: string }>
): WalletPnLSummary {
  if (trades.length === 0) {
    return {
      wallet: "",
      totalPnL: 0,
      realizedPnL: 0,
      unrealizedPnL: 0,
      totalVolume: 0,
      tradeCount: 0,
      winCount: 0,
      lossCount: 0,
      winRate: 0,
      roi: 0,
      positions: new Map(),
    };
  }

  const wallet = trades[0].wallet;
  const positions = new Map<string, WalletPosition>();
  let totalVolume = 0;
  let realizedPnL = 0;

  for (const trade of trades) {
    const { positionId, marketId, side, amount, price } = trade;
    const usdValue = amount * price;
    totalVolume += usdValue;

    if (!positions.has(positionId)) {
      positions.set(positionId, {
        wallet,
        positionId,
        marketId,
        avgBuyPrice: 0,
        totalBought: 0,
        totalSold: 0,
        netPosition: 0,
        realizedPnL: 0,
      });
    }

    const pos = positions.get(positionId)!;

    if (side === "buy") {
      const newTotalCost = pos.avgBuyPrice * pos.totalBought + usdValue;
      pos.totalBought += amount;
      pos.avgBuyPrice = pos.totalBought > 0 ? newTotalCost / pos.totalBought : 0;
      pos.netPosition += amount;
    } else {
      const costBasis = pos.avgBuyPrice * amount;
      const saleProceeds = usdValue;
      pos.realizedPnL += saleProceeds - costBasis;
      pos.totalSold += amount;
      pos.netPosition -= amount;
      realizedPnL += saleProceeds - costBasis;
    }
  }

  let winCount = 0;
  let lossCount = 0;
  let unrealizedPnL = 0;

  for (const [posId, pos] of positions) {
    const marketResolution = resolvedMarkets.get(pos.marketId);

    if (marketResolution?.resolved && pos.netPosition > 0) {
      const isWinner = marketResolution.winningOutcome === "YES";
      const finalValue = isWinner ? pos.netPosition * 1.0 : 0;
      const costBasis = pos.avgBuyPrice * pos.netPosition;
      const pnl = finalValue - costBasis;
      unrealizedPnL += pnl;

      if (pnl > 0) winCount++;
      else if (pnl < 0) lossCount++;
    }
  }

  const totalPnL = realizedPnL + unrealizedPnL;
  const winRate =
    winCount + lossCount > 0 ? winCount / (winCount + lossCount) : 0;
  const roi = totalVolume > 0 ? (totalPnL / totalVolume) * 100 : 0;

  return {
    wallet,
    totalPnL,
    realizedPnL,
    unrealizedPnL,
    totalVolume,
    tradeCount: trades.length,
    winCount,
    lossCount,
    winRate,
    roi,
    positions,
  };
}

export function aggregateTradesByWallet(
  trades: DecodedTrade[]
): Map<string, DecodedTrade[]> {
  const walletTrades = new Map<string, DecodedTrade[]>();

  for (const trade of trades) {
    const wallet = trade.wallet.toLowerCase();
    if (!walletTrades.has(wallet)) {
      walletTrades.set(wallet, []);
    }
    walletTrades.get(wallet)!.push(trade);
  }

  return walletTrades;
}

export function calculateAllWalletPnL(
  trades: DecodedTrade[],
  resolvedMarkets: Map<string, { resolved: boolean; winningOutcome: string }>
): Map<string, WalletPnLSummary> {
  const walletTrades = aggregateTradesByWallet(trades);
  const walletPnLs = new Map<string, WalletPnLSummary>();

  for (const [wallet, walletTradeList] of walletTrades) {
    const pnl = calculateWalletPnL(walletTradeList, resolvedMarkets);
    walletPnLs.set(wallet, pnl);
  }

  return walletPnLs;
}
