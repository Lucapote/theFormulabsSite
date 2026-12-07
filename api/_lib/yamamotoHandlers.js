// api/_yamamotoHandlers.js
import {
  buildReviewTelegramMessage,
  cleanReviewComment,
  draftYamamotoReply,
  fetchYamamotoReviews,
  formatReviewAge,
  getAllowedChatIds,
  parseReviewMessage,
  replyToYamamotoReview,
  requireEnv,
  starsLabel,
  telegramRequest,
} from "./yamamotoReviews.js";
import {
  buildTripAdvisorTelegramMessage,
  fetchTripAdvisorReviews24h,
} from "./tripadvisorImap.js";

const LATEST_REVIEW_SNIPPET_LIMIT = 200;
const MAX_PENDING_REVIEWS_BATCH = 10;

const BTN_PENDING = "⏳ Pendientes";
const BTN_LATEST = "📊 Últimas";
const BTN_STATS = "⭐ Promedio";
const BTN_HELP = "❓ Ayuda";
const MENU_BUTTON_TEXTS = new Set([BTN_PENDING, BTN_LATEST, BTN_STATS, BTN_HELP]);

const MAIN_KEYBOARD = {
  keyboard: [
    [{ text: BTN_PENDING }, { text: BTN_LATEST }],
    [{ text: BTN_STATS }, { text: BTN_HELP }],
  ],
  resize_keyboard: true,
  is_persistent: true,
};

async function sendDraftedReviews(chatId, reviews) {
  const drafts = await Promise.all(reviews.map((review) => draftYamamotoReply(review)));
  for (let i = 0; i < reviews.length; i += 1) {
    const payload = buildReviewTelegramMessage(reviews[i], drafts[i]);
    await telegramRequest("sendMessage", { chat_id: chatId, ...payload });
  }
}

async function sendPendingReviewsBatch(chatId, { notifyWhenEmpty = true } = {}) {
  const { reviews, totalMatchingCount, averageRating, totalReviewCount } = await fetchYamamotoReviews({
    onlyUnanswered: true,
    limit: MAX_PENDING_REVIEWS_BATCH,
  });

  if (!reviews.length) {
    if (notifyWhenEmpty) {
      await telegramRequest("sendMessage", {
        chat_id: chatId,
        text: `✅ 0 reseñas sin responder en Yamamoto (últimas 50).\nPromedio actual: ${Number(averageRating).toFixed(1)} ★ (${totalReviewCount} reseñas).`,
        reply_markup: MAIN_KEYBOARD,
      });
    }
    return { totalMatchingCount: 0, sent: 0 };
  }

  const countText =
    totalMatchingCount > reviews.length
      ? `⏳ Tienes ${totalMatchingCount} reseñas sin responder en Yamamoto (mostrando ${reviews.length}):`
      : `⏳ Tienes ${totalMatchingCount} reseña${totalMatchingCount === 1 ? "" : "s"} sin responder en Yamamoto:`;

  await telegramRequest("sendMessage", {
    chat_id: chatId,
    text: countText,
    reply_markup: MAIN_KEYBOARD,
  });

  await sendDraftedReviews(chatId, reviews);

  return { totalMatchingCount, sent: reviews.length };
}

async function handlePendingReviews(chatId) {
  await telegramRequest("sendChatAction", { chat_id: chatId, action: "typing" }).catch(() => {});
  await sendPendingReviewsBatch(chatId, { notifyWhenEmpty: true });
}

async function handleStatsSummary(chatId) {
  await telegramRequest("sendChatAction", { chat_id: chatId, action: "typing" }).catch(() => {});
  const { totalMatchingCount, averageRating, totalReviewCount } = await fetchYamamotoReviews({
    onlyUnanswered: true,
    limit: 1,
  });

  await telegramRequest("sendMessage", {
    chat_id: chatId,
    text: [
      "⭐ Yamamoto — Resumen",
      "",
      `• Calificación promedio: ${Number(averageRating).toFixed(1)} ★`,
      `• Total de reseñas: ${totalReviewCount}`,
      `• Sin responder: ${totalMatchingCount}`,
    ].join("\n"),
    reply_markup: MAIN_KEYBOARD,
  });
}

async function handleLatestReviews(chatId) {
  const { reviews, averageRating, totalReviewCount } = await fetchYamamotoReviews({
    onlyUnanswered: false,
    limit: 5,
  });

  const lines = [
    `📊 Yamamoto: ${Number(averageRating).toFixed(1)} ★ (${totalReviewCount} reseñas)`,
    "",
    ...reviews.map((r) => {
      const status = r.reviewReply ? "✅" : "⏳";
      const clean = cleanReviewComment(r.comment) || "(Sin texto)";
      const compact = clean.replace(/\s+/g, " ");
      const snippet =
        compact.length > LATEST_REVIEW_SNIPPET_LIMIT
          ? `${compact.slice(0, LATEST_REVIEW_SNIPPET_LIMIT)}...`
          : compact;
      const age = formatReviewAge(r.createTime);
      const ageSuffix = age ? ` · ${age}` : "";
      return `${status} ${r.reviewer?.displayName || "Cliente"} (${starsLabel(r.starRating)})${ageSuffix}\n"${snippet}"`;
    }),
  ];

  await telegramRequest("sendMessage", {
    chat_id: chatId,
    text: lines.join("\n"),
    reply_markup: MAIN_KEYBOARD,
  });
}

async function handleCallbackQuery(callbackQuery) {
  const chatId = callbackQuery.message?.chat?.id;
  const messageId = callbackQuery.message?.message_id;
  const messageText = callbackQuery.message?.text || "";
  const action = callbackQuery.data;

  const { reviewId, draft } = parseReviewMessage(messageText);
  if (!reviewId) {
    await telegramRequest("answerCallbackQuery", {
      callback_query_id: callbackQuery.id,
      text: "No se encontró el ID de la reseña.",
      show_alert: true,
    });
    return;
  }

  if (action === "pub") {
    if (!draft) {
      await telegramRequest("answerCallbackQuery", {
        callback_query_id: callbackQuery.id,
        text: "No se encontró el borrador.",
        show_alert: true,
      });
      return;
    }

    await replyToYamamotoReview(reviewId, draft);
    await telegramRequest("answerCallbackQuery", {
      callback_query_id: callbackQuery.id,
      text: "¡Respuesta publicada en Google!",
    });
    await telegramRequest("editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text: `${messageText}\n\n✅ PUBLICADA EN GOOGLE`,
    });
    return;
  }

  if (action === "regen") {
    const { reviews } = await fetchYamamotoReviews({ onlyUnanswered: false, limit: 25 });
    const target = reviews.find((r) => r.reviewId === reviewId) || {
      reviewId,
      reviewer: { displayName: "Cliente" },
      starRating: "FIVE",
      comment: messageText,
    };
    const newDraft = await draftYamamotoReply(target);
    const updated = buildReviewTelegramMessage(target, newDraft);

    await telegramRequest("answerCallbackQuery", {
      callback_query_id: callbackQuery.id,
      text: "Nuevo borrador generado",
    });
    await telegramRequest("editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      ...updated,
    });
  }
}

export async function handleTelegramWebhook(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method Not Allowed" });
  }

  const expectedSecret = requireEnv("TELEGRAM_WEBHOOK_SECRET");
  const incomingSecret = req.headers["x-telegram-bot-api-secret-token"];
  if (incomingSecret !== expectedSecret) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const update = req.body || {};
    const chatId = update.message?.chat?.id ?? update.callback_query?.message?.chat?.id;
    if (!chatId) {
      return res.status(200).json({ ok: true });
    }

    const allowedIds = getAllowedChatIds();
    if (!allowedIds.includes(String(chatId))) {
      await telegramRequest("sendMessage", {
        chat_id: chatId,
        text: "⛔ No autorizado para operar este bot.",
      });
      return res.status(200).json({ ok: true, unauthorized: true });
    }

    if (update.callback_query) {
      await handleCallbackQuery(update.callback_query);
      return res.status(200).json({ ok: true });
    }

    const message = update.message;
    const text = (message?.text || "").trim();

    if (
      message?.reply_to_message?.text &&
      text &&
      !text.startsWith("/") &&
      !MENU_BUTTON_TEXTS.has(text)
    ) {
      const { reviewId } = parseReviewMessage(message.reply_to_message.text);
      if (reviewId) {
        await replyToYamamotoReview(reviewId, text);
        await telegramRequest("sendMessage", {
          chat_id: chatId,
          text: "✅ Tu respuesta personalizada se publicó en Google Business Profile.",
          reply_to_message_id: message.message_id,
          reply_markup: MAIN_KEYBOARD,
        });
        return res.status(200).json({ ok: true });
      }
    }

    if (text.startsWith("/pendientes") || text === BTN_PENDING) {
      await handlePendingReviews(chatId);
    } else if (text.startsWith("/ultimas") || text === BTN_LATEST) {
      await handleLatestReviews(chatId);
    } else if (text.startsWith("/promedio") || text === BTN_STATS) {
      await handleStatsSummary(chatId);
    } else {
      await telegramRequest("sendMessage", {
        chat_id: chatId,
        text: [
          "🍣 Yamamoto Reviews Bot",
          "",
          "Usa los botones de abajo o los comandos:",
          `• ${BTN_PENDING} (/pendientes) — Ver reseñas sin responder con borrador de Gemini`,
          `• ${BTN_LATEST} (/ultimas) — Ver las últimas 5 reseñas`,
          `• ${BTN_STATS} (/promedio) — Ver calificación promedio y total sin responder`,
          "• Haz Reply a cualquier reseña con tu texto para publicarlo directo.",
        ].join("\n"),
        reply_markup: MAIN_KEYBOARD,
      });
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error("Error en telegram-yamamoto:", err);
    try {
      const chatId = req.body?.message?.chat?.id ?? req.body?.callback_query?.message?.chat?.id;
      if (chatId && getAllowedChatIds().includes(String(chatId))) {
        await telegramRequest("sendMessage", {
          chat_id: chatId,
          text: `⚠️ Error: ${err.message}`,
        });
      }
    } catch {}
    return res.status(200).json({ ok: false, error: err.message });
  }
}

export async function handleYamamotoCron(req, res) {
  if (req.method !== "GET" && req.method !== "POST") {
    return res.status(405).json({ error: "Method Not Allowed" });
  }

  const cronSecret = requireEnv("CRON_SECRET");
  const authHeader = req.headers.authorization || "";
  if (authHeader !== `Bearer ${cronSecret}`) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const [primaryChatId] = getAllowedChatIds();
    if (!primaryChatId) {
      throw new Error("TELEGRAM_ALLOWED_CHAT_IDS no tiene chat IDs válidos.");
    }

    const [{ reviews, totalMatchingCount, last24hCount, averageRating, totalReviewCount }, tripadvisor] =
      await Promise.all([
        fetchYamamotoReviews({
          onlyUnanswered: true,
          limit: MAX_PENDING_REVIEWS_BATCH,
        }),
        fetchTripAdvisorReviews24h().catch((err) => {
          console.error("Error leyendo Tripadvisor IMAP:", err.message);
          return { configured: true, totalEmails24h: 0, reviews: [], error: err.message };
        }),
      ]);

    const pendingLine =
      totalMatchingCount > reviews.length
        ? `• Sin responder Google: ${totalMatchingCount} (mostrando ${reviews.length})`
        : `• Sin responder Google: ${totalMatchingCount}`;

    const summaryLines = [
      "☀️ Yamamoto — Reporte Diario",
      "",
      `• Reseñas nuevas Google (últimas 24h): ${last24hCount}`,
      ...(tripadvisor.configured
        ? [`• Reseñas nuevas Tripadvisor (últimas 24h): ${tripadvisor.reviews.length}`]
        : []),
      `• Calificación promedio Google: ${Number(averageRating).toFixed(1)} ★ (${totalReviewCount} totales)`,
      pendingLine,
    ];

    await telegramRequest("sendMessage", {
      chat_id: primaryChatId,
      text: summaryLines.join("\n"),
      reply_markup: MAIN_KEYBOARD,
    });

    if (reviews.length > 0) {
      await sendDraftedReviews(primaryChatId, reviews);
    }

    for (const taReview of tripadvisor.reviews) {
      await telegramRequest("sendMessage", {
        chat_id: primaryChatId,
        text: buildTripAdvisorTelegramMessage(taReview),
        reply_markup: MAIN_KEYBOARD,
      });
    }

    return res.status(200).json({
      ok: true,
      last24h: last24hCount,
      tripadvisor24h: tripadvisor.reviews.length,
      pending: totalMatchingCount,
      notified: reviews.length + tripadvisor.reviews.length,
    });
  } catch (err) {
    console.error("Error en cron-yamamoto-reviews:", err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}
