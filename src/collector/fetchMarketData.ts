export interface PolymarketEvent {
  id: string;
  slug: string;
  title: string;
  description: string;
  markets: PolymarketMarket[];
  closed: boolean;
}

export interface PolymarketMarket {
  id: string;
  question: string;
  conditionId: string;
  slug: string;
  outcomes: string[];
  outcomePrices: string[];
  tokens: PolymarketToken[];
  closed: boolean;
  resolved: boolean;
  resolutionSource?: string;
  volume: string;
  volume24hr: number;
}

export interface PolymarketToken {
  token_id: string;
  outcome: string;
  price: number;
  winner: boolean;
}

export interface PolymarketTrade {
  proxyWallet: string;
  side: "BUY" | "SELL";
  asset: string;
  conditionId: string;
  size: number;
  price: number;
  timestamp: number;
  title: string;
  slug: string;
  outcome: string;
  transactionHash: string;
}

const GAMMA_API_BASE = "https://gamma-api.polymarket.com";
const DATA_API_BASE = "https://data-api.polymarket.com";

export async function fetchActiveEvents(limit = 100): Promise<PolymarketEvent[]> {
  const url = `${GAMMA_API_BASE}/events?order=id&ascending=false&closed=false&limit=${limit}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to fetch events: ${response.status}`);
  return response.json();
}

export async function fetchAllEvents(
  limit = 100,
  includeClosed = true
): Promise<PolymarketEvent[]> {
  const closedParam = includeClosed ? "" : "&closed=false";
  const url = `${GAMMA_API_BASE}/events?order=id&ascending=false&limit=${limit}${closedParam}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to fetch events: ${response.status}`);
  return response.json();
}

export async function fetchMarketByConditionId(
  conditionId: string
): Promise<PolymarketMarket | null> {
  const url = `${GAMMA_API_BASE}/markets?condition_id=${conditionId}`;
  const response = await fetch(url);
  if (!response.ok) return null;
  const markets = await response.json();
  return markets[0] || null;
}

export async function fetchTradesByUser(
  userAddress: string,
  limit = 1000
): Promise<PolymarketTrade[]> {
  const url = `${DATA_API_BASE}/trades?user=${userAddress}&limit=${limit}`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to fetch trades: ${response.status}`);
  return response.json();
}

export async function fetchAllMarkets(): Promise<Map<string, PolymarketMarket>> {
  const events = await fetchAllEvents(500, true);
  const marketMap = new Map<string, PolymarketMarket>();

  for (const event of events) {
    for (const market of event.markets) {
      marketMap.set(market.conditionId, market);
      for (const token of market.tokens || []) {
        marketMap.set(token.token_id, {
          ...market,
          id: token.token_id,
        });
      }
    }
  }

  return marketMap;
}

export async function enrichTradeWithMarketData(
  positionId: string,
  marketCache?: Map<string, PolymarketMarket>
): Promise<{ name: string; outcome: string; conditionId: string } | null> {
  if (marketCache?.has(positionId)) {
    const market = marketCache.get(positionId)!;
    const token = market.tokens?.find((t) => t.token_id === positionId);
    return {
      name: market.question || market.slug,
      outcome: token?.outcome || "Unknown",
      conditionId: market.conditionId,
    };
  }

  const events = await fetchActiveEvents(200);
  for (const event of events) {
    for (const market of event.markets) {
      for (const token of market.tokens || []) {
        if (token.token_id === positionId) {
          return {
            name: market.question || market.slug,
            outcome: token.outcome,
            conditionId: market.conditionId,
          };
        }
      }
    }
  }

  return null;
}
