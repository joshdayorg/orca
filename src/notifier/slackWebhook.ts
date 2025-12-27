import "dotenv/config";

const SLACK_WEBHOOK_URL = process.env.SLACK_WEBHOOK_URL;

export interface SlackAlertPayload {
  wallet: string;
  rank: number;
  side: "BUY" | "SELL" | "CONVERT";
  usdAmount: number;
  marketName: string;
  outcome: string;
  price: number;
  txHash: string;
}

function formatAddress(address: string): string {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export async function sendSlackAlert(payload: SlackAlertPayload): Promise<boolean> {
  if (!SLACK_WEBHOOK_URL) {
    console.error("SLACK_WEBHOOK_URL not set");
    return false;
  }

  const emoji = payload.side === "BUY" ? "🟢" : payload.side === "SELL" ? "🔴" : "🧠";
  const headerText = payload.side === "CONVERT" ? "🧠 Smart Money Arbitrage" : "🐋 Smart Money Alert";
  const polygonscanUrl = `https://polygonscan.com/tx/${payload.txHash}`;

  const message = {
    blocks: [
      {
        type: "header",
        text: {
          type: "plain_text",
          text: headerText,
          emoji: true,
        },
      },
      {
        type: "section",
        fields: [
          {
            type: "mrkdwn",
            text: `*Wallet:*\n${formatAddress(payload.wallet)} (Rank #${payload.rank})`,
          },
          {
            type: "mrkdwn",
            text: `*Action:*\n${emoji} ${payload.side} ${formatCurrency(payload.usdAmount)}`,
          },
          {
            type: "mrkdwn",
            text: `*Market:*\n${payload.marketName}`,
          },
          {
            type: "mrkdwn",
            text: `*Position:*\n${payload.outcome} @ $${payload.price.toFixed(2)}`,
          },
        ],
      },
      {
        type: "actions",
        elements: [
          {
            type: "button",
            text: {
              type: "plain_text",
              text: "View on PolygonScan",
              emoji: true,
            },
            url: polygonscanUrl,
          },
        ],
      },
      {
        type: "context",
        elements: [
          {
            type: "mrkdwn",
            text: `Tx: \`${payload.txHash.slice(0, 16)}...\` | ${new Date().toISOString()}`,
          },
        ],
      },
    ],
  };

  try {
    const response = await fetch(SLACK_WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(message),
    });

    if (!response.ok) {
      console.error(`Slack webhook failed: ${response.status}`);
      return false;
    }

    console.log(`✅ Slack alert sent for ${formatAddress(payload.wallet)} - ${payload.side} ${formatCurrency(payload.usdAmount)}`);
    return true;
  } catch (e) {
    console.error("Failed to send Slack alert:", e);
    return false;
  }
}

export async function sendTestAlert(): Promise<boolean> {
  return sendSlackAlert({
    wallet: "0x1234567890abcdef1234567890abcdef12345678",
    rank: 1,
    side: "BUY",
    usdAmount: 50000,
    marketName: "Will Bitcoin reach $100k by Dec 2025?",
    outcome: "YES",
    price: 0.65,
    txHash: "0xabcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890",
  });
}
