import type { WalletPnLSummary } from "./calculatePnL.js";

export interface RankedWallet {
  wallet: string;
  rank: number;
  totalPnL: number;
  roi: number;
  winRate: number;
  totalVolume: number;
  tradeCount: number;
  score: number;
}

export interface RankingConfig {
  minTrades: number;
  minVolume: number;
  minWinRate: number;
  topN: number;
  weights: {
    pnl: number;
    roi: number;
    winRate: number;
    volume: number;
  };
}

export const DEFAULT_RANKING_CONFIG: RankingConfig = {
  minTrades: 10,
  minVolume: 1000,
  minWinRate: 0.5,
  topN: 100,
  weights: {
    pnl: 0.3,
    roi: 0.3,
    winRate: 0.25,
    volume: 0.15,
  },
};

function normalizeValue(value: number, min: number, max: number): number {
  if (max === min) return 0.5;
  return (value - min) / (max - min);
}

export function rankWallets(
  walletPnLs: Map<string, WalletPnLSummary>,
  config: RankingConfig = DEFAULT_RANKING_CONFIG
): RankedWallet[] {
  const eligibleWallets: WalletPnLSummary[] = [];

  for (const [wallet, pnl] of walletPnLs) {
    if (
      pnl.tradeCount >= config.minTrades &&
      pnl.totalVolume >= config.minVolume &&
      pnl.winRate >= config.minWinRate
    ) {
      eligibleWallets.push({ ...pnl, wallet });
    }
  }

  if (eligibleWallets.length === 0) {
    return [];
  }

  const pnlValues = eligibleWallets.map((w) => w.totalPnL);
  const roiValues = eligibleWallets.map((w) => w.roi);
  const winRateValues = eligibleWallets.map((w) => w.winRate);
  const volumeValues = eligibleWallets.map((w) => w.totalVolume);

  const minPnL = Math.min(...pnlValues);
  const maxPnL = Math.max(...pnlValues);
  const minRoi = Math.min(...roiValues);
  const maxRoi = Math.max(...roiValues);
  const minWinRate = Math.min(...winRateValues);
  const maxWinRate = Math.max(...winRateValues);
  const minVolume = Math.min(...volumeValues);
  const maxVolume = Math.max(...volumeValues);

  const scoredWallets = eligibleWallets.map((w) => {
    const normalizedPnL = normalizeValue(w.totalPnL, minPnL, maxPnL);
    const normalizedRoi = normalizeValue(w.roi, minRoi, maxRoi);
    const normalizedWinRate = normalizeValue(w.winRate, minWinRate, maxWinRate);
    const normalizedVolume = normalizeValue(w.totalVolume, minVolume, maxVolume);

    const score =
      config.weights.pnl * normalizedPnL +
      config.weights.roi * normalizedRoi +
      config.weights.winRate * normalizedWinRate +
      config.weights.volume * normalizedVolume;

    return {
      wallet: w.wallet,
      rank: 0,
      totalPnL: w.totalPnL,
      roi: w.roi,
      winRate: w.winRate,
      totalVolume: w.totalVolume,
      tradeCount: w.tradeCount,
      score,
    };
  });

  scoredWallets.sort((a, b) => b.score - a.score);

  const rankedWallets = scoredWallets
    .slice(0, config.topN)
    .map((w, index) => ({
      ...w,
      rank: index + 1,
    }));

  return rankedWallets;
}

export function formatRankedWallet(wallet: RankedWallet): string {
  return `#${wallet.rank} ${wallet.wallet.slice(0, 8)}... | PnL: $${wallet.totalPnL.toFixed(2)} | ROI: ${wallet.roi.toFixed(1)}% | WinRate: ${(wallet.winRate * 100).toFixed(1)}% | Volume: $${wallet.totalVolume.toFixed(0)}`;
}

export function printLeaderboard(wallets: RankedWallet[], limit = 20): void {
  console.log("\n=== SMART MONEY LEADERBOARD ===\n");
  const display = wallets.slice(0, limit);
  for (const wallet of display) {
    console.log(formatRankedWallet(wallet));
  }
  console.log(`\nTotal tracked wallets: ${wallets.length}\n`);
}
