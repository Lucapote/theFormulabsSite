import { handleTelegramWebhook, handleYamamotoCron } from "./_yamamotoHandlers.js";

export default async function handler(req, res) {
  if (req.query?.yamamoto === "telegram") {
    return handleTelegramWebhook(req, res);
  }
  if (req.query?.yamamoto === "cron") {
    return handleYamamotoCron(req, res);
  }

  return res.status(200).json({
    status: "healthy",
    environment: process.env.VERCEL_ENV || "development",
    timestamp: new Date().toISOString()
  });
}
