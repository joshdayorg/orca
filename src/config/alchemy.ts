import { Alchemy, Network } from "alchemy-sdk";
import { createPublicClient, http, webSocket, type PublicClient } from "viem";
import { polygon } from "viem/chains";
import "dotenv/config";

const apiKey = process.env.ALCHEMY_API_KEY;
const rpcUrl = process.env.ALCHEMY_RPC_URL;
const wssUrl = process.env.ALCHEMY_WSS_URL;

if (!apiKey) throw new Error("ALCHEMY_API_KEY not set");
if (!rpcUrl) throw new Error("ALCHEMY_RPC_URL not set");
if (!wssUrl) throw new Error("ALCHEMY_WSS_URL not set");

export const alchemy = new Alchemy({
  apiKey,
  network: Network.MATIC_MAINNET,
});

export const viemClient = createPublicClient({
  chain: polygon,
  transport: http(rpcUrl),
});

export const viemWsClient: PublicClient = createPublicClient({
  chain: polygon,
  transport: webSocket(wssUrl),
}) as PublicClient;

export { apiKey, rpcUrl, wssUrl };
