// api/cron-yamamoto-reviews.js
import {
  buildReviewTelegramMessage,
  draftYamamotoReply,
  fetchYamamotoReviews,
  getAllowedChatIds,
  requireEnv,
  telegramRequest,
} from "./_yamamotoReviews.js";

export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "POST") {
    return res.status(405).json({ error: "Method Not Allowed" });
  }

  const cronSecret = requireEnv("CRON_SECRET");
  const authHeader = req.headers.authorization || "";
  if (authHeader !== `Bearer ${cronSecret}`) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const { reviews } = await fetchYamamotoReviews({ onlyUnanswered: true, limit: 5 });
    if (!reviews.length) {
      return res.status(200).json({ ok: true, pending: 0 });
    }

    const [primaryChatId] = getAllowedChatIds();
    if (!primaryChatId) {
      throw new Error("TELEGRAM_ALLOWED_CHAT_IDS no tiene chat IDs válidos.");
    }

    for (const review of reviews) {
      const draft = await draftYamamotoReply(review);
      const payload = buildReviewTelegramMessage(review, draft);
      await telegramRequest("sendMessage", { chat_id: primaryChatId, ...payload });
    }

    return res.status(200).json({ ok: true, notified: reviews.length });
  } catch (err) {
    console.error("Error en cron-yamamoto-reviews:", err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}
