import { handleTelegramWebhook, handleYamamotoCron } from "./_lib/yamamotoHandlers.js";

export default async function handler(req, res) {
  if (req.query?.action === "google-verification") {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.status(200).send("google-site-verification: googleac4d65d757e36170.html");
  }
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
