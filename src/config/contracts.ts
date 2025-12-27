export const CONTRACTS = {
  NEG_RISK_CTF_EXCHANGE: "0xC5d563A36AE78145C45a50134d48A1215220f80a" as const,
  CTF_EXCHANGE: "0x4bFb41d5B3570DeFd03C39a9A4D8dE6Bd8B8982E" as const,
  NEG_RISK_ADAPTER: "0xd91E80cF2E7be2e162c6513ceD06f1dD0dA35296" as const,
  CTF: "0x4D97DCd97eC945f40cF65F87097ACe5EA0476045" as const,
  USDC: "0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174" as const,
};

export const ORDER_FILLED_TOPIC =
  "0xd0a08e8c493f9c94f29311604c9de1b4e8c8d4c06bd0c789af57f2d65bfec0f6" as const;

export const ORDERS_MATCHED_TOPIC =
  "0x63bf4d16b7fa898ef4c4b2b6d90fd201e9c56313b65638af6088d149d2ce956c" as const;

export const negRiskExchangeAbi = [
  {
    anonymous: false,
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
    name: "OrderFilled",
    type: "event",
  },
  {
    anonymous: false,
    inputs: [
      { indexed: true, name: "takerOrderHash", type: "bytes32" },
      { indexed: true, name: "takerOrderMaker", type: "address" },
      { indexed: false, name: "makerAssetId", type: "uint256" },
      { indexed: false, name: "takerAssetId", type: "uint256" },
      { indexed: false, name: "makerAmountFilled", type: "uint256" },
      { indexed: false, name: "takerAmountFilled", type: "uint256" },
    ],
    name: "OrdersMatched",
    type: "event",
  },
] as const;

export const ctfExchangeAbi = negRiskExchangeAbi;

// NegRiskAdapter events - track sophisticated traders
export const negRiskAdapterAbi = [
  {
    anonymous: false,
    inputs: [
      { indexed: true, name: "stakeholder", type: "address" },
      { indexed: true, name: "conditionId", type: "bytes32" },
      { indexed: false, name: "amount", type: "uint256" },
    ],
    name: "PositionSplit",
    type: "event",
  },
  {
    anonymous: false,
    inputs: [
      { indexed: true, name: "stakeholder", type: "address" },
      { indexed: true, name: "conditionId", type: "bytes32" },
      { indexed: false, name: "amount", type: "uint256" },
    ],
    name: "PositionsMerge",
    type: "event",
  },
  {
    anonymous: false,
    inputs: [
      { indexed: true, name: "stakeholder", type: "address" },
      { indexed: true, name: "marketId", type: "bytes32" },
      { indexed: false, name: "indexSet", type: "uint256" },
      { indexed: false, name: "amount", type: "uint256" },
    ],
    name: "PositionsConverted",
    type: "event",
  },
] as const;

export type OrderFilledEvent = {
  orderHash: string;
  maker: string;
  taker: string;
  makerAssetId: bigint;
  takerAssetId: bigint;
  makerAmountFilled: bigint;
  takerAmountFilled: bigint;
  fee: bigint;
};

export type DecodedTrade = {
  wallet: string;
  positionId: string;
  marketId: string;
  side: "buy" | "sell";
  amount: number;
  price: number;
  timestamp: number;
  txHash: string;
  blockNumber: number;
};
