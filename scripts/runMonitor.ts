import "dotenv/config";
import { startEventListener } from "../src/monitor/eventListener.js";
import { sendTestAlert } from "../src/notifier/slackWebhook.js";

async function main() {
  console.log("=== POLYMARKET SMART MONEY TRACKER - MONITOR ===\n");

  const args = process.argv.slice(2);
  if (args.includes("--test-alert")) {
    console.log("Sending test Slack alert...");
    const success = await sendTestAlert();
    if (success) {
      console.log("Test alert sent successfully!");
    } else {
      console.log("Failed to send test alert. Check your SLACK_WEBHOOK_URL.");
    }
    return;
  }

  console.log("Starting real-time monitor...");
  console.log("Press Ctrl+C to stop.\n");

  const stop = await startEventListener();

  process.on("SIGINT", () => {
    console.log("\n\nShutting down...");
    stop();
    process.exit(0);
  });

  process.on("SIGTERM", () => {
    console.log("\n\nShutting down...");
    stop();
    process.exit(0);
  });

  await new Promise(() => {});
}

main().catch(console.error);
