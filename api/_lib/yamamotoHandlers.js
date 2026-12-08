// api/_yamamotoHandlers.js
import {
  buildReviewPendingCard,
  buildReviewTelegramMessage,
  cleanReviewComment,
  draftYamamotoReply,
  fetchGoogleWeeklyStats,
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
  countTripAdvisorEmails24h,
  fetchTripAdvisorReviews24h,
} from "./tripadvisorImap.js";
import { fetchGmailReviewsSummary } from "./gmailImapReviews.js";
import {
  buildExternalHash,
  filterUnrepliedReviews,
  getLatestExternalReviews,
  getPlatformTotals,
  getWeeklyExternalStats,
  markExternalReviewReplied,
  saveDailySnapshots,
  saveExternalReviews,
} from "./reviewsStorage.js";

const LATEST_REVIEW_SNIPPET_LIMIT = 200;
const MAX_PENDING_REVIEWS_BATCH = 10;

const BTN_PENDING = "⏳ Pendientes";
const BTN_LATEST = "📊 Últimas";
const BTN_STATS = "⭐ Promedio";
const BTN_REPORT = "☀️ Reporte";
const MENU_BUTTON_TEXTS = new Set([BTN_PENDING, BTN_LATEST, BTN_STATS, BTN_REPORT]);

const MAIN_KEYBOARD = {
  keyboard: [
    [{ text: BTN_PENDING }, { text: BTN_LATEST }],
    [{ text: BTN_STATS }, { text: BTN_REPORT }],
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

  for (const review of reviews) {
    const payload = buildReviewPendingCard(review);
    await telegramRequest("sendMessage", { chat_id: chatId, ...payload });
  }

  return { totalMatchingCount, sent: reviews.length };
}

async function handlePendingReviews(chatId) {
  await telegramRequest("sendChatAction", { chat_id: chatId, action: "typing" }).catch(() => {});
  const [googleRes, gmailData] = await Promise.all([
    sendPendingReviewsBatch(chatId, { notifyWhenEmpty: false }),
    fetchGmailReviewsSummary(),
  ]);
  const pendingOt = await filterUnrepliedReviews(gmailData.opentableReviews, "opentable");

  for (const ot of pendingOt) {
    const stars = "★".repeat(ot.rating) + "☆".repeat(Math.max(0, 5 - ot.rating));
    const dateSuffix = ot.reviewDate ? ` · ${ot.reviewDate}` : "";
    const hashPrefix = buildExternalHash("opentable", ot).slice(0, 16);
    const row1 = [{ text: "💬 Sugerir respuesta", callback_data: "ot_draft" }];
    if (ot.url) row1.push({ text: "🔗 Ver en OpenTable", url: ot.url });
    const row2 = [{ text: "✅ Marcar respondida", callback_data: `ot_done:${hashPrefix}` }];
    await telegramRequest("sendMessage", {
      chat_id: chatId,
      text: `🍽️ Reseña OpenTable de ${ot.author} (${stars})${dateSuffix}\n\n${ot.comment}`,
      reply_markup: { inline_keyboard: [row1, row2] },
    });
  }

  if (googleRes.sent === 0 && pendingOt.length === 0) {
    await telegramRequest("sendMessage", {
      chat_id: chatId,
      text: "✅ 0 reseñas sin responder en Google ni OpenTable.",
      reply_markup: MAIN_KEYBOARD,
    });
  }
}

async function handleStatsSummary(chatId) {
  await telegramRequest("sendChatAction", { chat_id: chatId, action: "typing" }).catch(() => {});
  const [{ totalMatchingCount, averageRating, totalReviewCount }, otTotals, taTotals] =
    await Promise.all([
      fetchYamamotoReviews({ onlyUnanswered: true, limit: 1 }),
      getPlatformTotals("opentable"),
      getPlatformTotals("tripadvisor"),
    ]);

  await telegramRequest("sendMessage", {
    chat_id: chatId,
    parse_mode: "HTML",
    text: [
      "<b>⭐ Yamamoto — Promedio General</b>",
      "",
      `<b>📍 Google:</b> <b>${Number(averageRating).toFixed(1)} ★</b> (${totalReviewCount} totales · ${totalMatchingCount} sin responder)`,
      `<b>🍽️ OpenTable:</b> <b>${Number(otTotals.averageRating).toFixed(1)} ★</b> (${otTotals.totalCount} totales)`,
      `<b>🦉 Tripadvisor:</b> <b>${Number(taTotals.averageRating).toFixed(1)} ★</b> (${taTotals.totalCount} totales)`,
    ].join("\n"),
    reply_markup: MAIN_KEYBOARD,
  });
}

async function handleLatestReviews(chatId) {
  const [{ reviews, averageRating, totalReviewCount }, externalLatest] = await Promise.all([
    fetchYamamotoReviews({ onlyUnanswered: false, limit: 5 }),
    getLatestExternalReviews(5),
  ]);

  const lines = [
    `<b>📊 Yamamoto — Últimas Reseñas</b>`,
    `📍 Google: <b>${Number(averageRating).toFixed(1)} ★</b> (${totalReviewCount} totales)`,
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

  if (externalLatest.length > 0) {
    lines.push("", "<b>🍽️ OpenTable & 🦉 Tripadvisor</b>");
    for (const ext of externalLatest) {
      const icon = ext.platform === "opentable" ? "🍽️" : "🦉";
      const status = ext.is_replied ? "✅" : "⏳";
      const stars = ext.rating ? "★".repeat(ext.rating) : "—";
      const dateSuffix = ext.review_date ? ` · ${ext.review_date}` : "";
      const snippet = ext.comment ? `\n"${ext.comment.slice(0, LATEST_REVIEW_SNIPPET_LIMIT)}"` : "";
      lines.push(`${status} ${icon} ${ext.author || "Cliente"} (${stars})${dateSuffix}${snippet}`);
    }
  }

  await telegramRequest("sendMessage", {
    chat_id: chatId,
    parse_mode: "HTML",
    text: lines.join("\n"),
    reply_markup: MAIN_KEYBOARD,
  });
}

async function handleCallbackQuery(callbackQuery) {
  const chatId = callbackQuery.message?.chat?.id;
  const messageId = callbackQuery.message?.message_id;
  const messageText = callbackQuery.message?.text || "";
  const action = callbackQuery.data;

  if (action?.startsWith("ot_done:")) {
    const hashPrefix = action.slice("ot_done:".length);
    await markExternalReviewReplied(hashPrefix);
    await telegramRequest("answerCallbackQuery", {
      callback_query_id: callbackQuery.id,
      text: "Marcada como respondida",
    });
    await telegramRequest("editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text: `${messageText}\n\n✅ MARCADA COMO RESPONDIDA`,
    });
    return;
  }

  if (action === "ot_draft") {
    const headerMatch = messageText.match(/Reseña OpenTable de ([^(]+)\(([^)]+)\)/);
    const author = headerMatch ? headerMatch[1].trim() : "Cliente";
    const starsCount = headerMatch ? (headerMatch[2].match(/★/g) || []).length || 5 : 5;
    const starMap = { 1: "ONE", 2: "TWO", 3: "THREE", 4: "FOUR", 5: "FIVE" };
    const commentBlock = messageText.split("\n\n💬 Borrador sugerido:")[0];
    const commentLines = commentBlock.split("\n\n").slice(1).join("\n\n").trim();

    const draft = await draftYamamotoReply({
      reviewer: { displayName: author },
      starRating: starMap[starsCount] || "FIVE",
      comment: commentLines || "(Sin comentario escrito)",
    });

    const baseText = commentBlock.trim();
    const existingButtons = callbackQuery.message?.reply_markup?.inline_keyboard?.[0] || [];
    const urlButton = existingButtons.find((b) => b.url);
    const buttons = [{ text: "🔄 Otro borrador", callback_data: "ot_draft" }];
    if (urlButton) buttons.push(urlButton);

    await telegramRequest("answerCallbackQuery", {
      callback_query_id: callbackQuery.id,
      text: "Borrador generado con Gemini",
    });
    await telegramRequest("editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text: `${baseText}\n\n💬 Borrador sugerido:\n${draft}`,
      reply_markup: { inline_keyboard: [buttons] },
    });
    return;
  }

  if (action === "cron_ot") {
    await telegramRequest("answerCallbackQuery", {
      callback_query_id: callbackQuery.id,
      text: "Cargando reseñas de OpenTable...",
    });
    const { opentableReviews } = await fetchGmailReviewsSummary();
    const pendingOt = await filterUnrepliedReviews(opentableReviews, "opentable");
    if (!pendingOt.length) {
      await telegramRequest("sendMessage", {
        chat_id: chatId,
        text: "✅ No hay reseñas pendientes de OpenTable en las últimas 24 horas.",
        reply_markup: MAIN_KEYBOARD,
      });
      return;
    }
    for (const ot of pendingOt) {
      const stars = "★".repeat(ot.rating) + "☆".repeat(Math.max(0, 5 - ot.rating));
      const dateSuffix = ot.reviewDate ? ` · ${ot.reviewDate}` : "";
      const hashPrefix = buildExternalHash("opentable", ot).slice(0, 16);
      const row1 = [{ text: "💬 Sugerir respuesta", callback_data: "ot_draft" }];
      if (ot.url) {
        row1.push({ text: "🔗 Ver en OpenTable", url: ot.url });
      }
      const row2 = [{ text: "✅ Marcar respondida", callback_data: `ot_done:${hashPrefix}` }];
      await telegramRequest("sendMessage", {
        chat_id: chatId,
        text: `🍽️ Reseña OpenTable de ${ot.author} (${stars})${dateSuffix}\n\n${ot.comment}`,
        reply_markup: { inline_keyboard: [row1, row2] },
      });
    }
    return;
  }

  if (action === "cron_google") {
    await telegramRequest("answerCallbackQuery", {
      callback_query_id: callbackQuery.id,
      text: "Cargando reseñas de Google...",
    });
    await sendPendingReviewsBatch(chatId, { notifyWhenEmpty: true });
    return;
  }

  if (action === "cron_ta") {
    await telegramRequest("answerCallbackQuery", {
      callback_query_id: callbackQuery.id,
      text: "Analizando correos de Tripadvisor...",
    });
    const tripadvisor = await fetchTripAdvisorReviews24h();
    if (!tripadvisor.reviews.length) {
      await telegramRequest("sendMessage", {
        chat_id: chatId,
        text: "✅ No hay reseñas nuevas de Tripadvisor en las últimas 24 horas.",
        reply_markup: MAIN_KEYBOARD,
      });
      return;
    }
    for (const taReview of tripadvisor.reviews) {
      await telegramRequest("sendMessage", {
        chat_id: chatId,
        text: buildTripAdvisorTelegramMessage(taReview),
        reply_markup: MAIN_KEYBOARD,
      });
    }
    return;
  }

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

  if (action === "draft" || action === "regen") {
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
    } else if (text.startsWith("/reporte") || text === BTN_REPORT) {
      await telegramRequest("sendChatAction", { chat_id: chatId, action: "typing" }).catch(() => {});
      await sendDailyReportToChat(chatId);
    } else if (text.startsWith("/tripadvisor")) {
      await telegramRequest("sendChatAction", { chat_id: chatId, action: "typing" }).catch(() => {});
      const tripadvisor = await fetchTripAdvisorReviews24h();
      if (!tripadvisor.reviews.length) {
        await telegramRequest("sendMessage", {
          chat_id: chatId,
          text: "✅ No hay reseñas nuevas de Tripadvisor en las últimas 24 horas.",
          reply_markup: MAIN_KEYBOARD,
        });
      } else {
        for (const taReview of tripadvisor.reviews) {
          await telegramRequest("sendMessage", {
            chat_id: chatId,
            text: buildTripAdvisorTelegramMessage(taReview),
            reply_markup: MAIN_KEYBOARD,
          });
        }
      }
    } else {
      await telegramRequest("sendMessage", {
        chat_id: chatId,
        text: [
          "🍣 Yamamoto Reviews Bot",
          "",
          "Usa los botones de abajo o los comandos:",
          `• ${BTN_PENDING} (/pendientes) — Ver reseñas sin responder (0 tokens hasta pedir borrador)`,
          `• ${BTN_LATEST} (/ultimas) — Ver las últimas 5 reseñas`,
          `• ${BTN_STATS} (/promedio) — Ver calificación promedio de Google, OpenTable y Tripadvisor`,
          `• ${BTN_REPORT} (/reporte) — Pedir el reporte unificado completo al instante`,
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

async function sendDailyReportToChat(chatId) {
  const [{ totalMatchingCount, last24hCount, averageRating, totalReviewCount }, gmailData] =
    await Promise.all([
      fetchYamamotoReviews({
        onlyUnanswered: true,
        limit: 1,
      }),
      fetchGmailReviewsSummary(),
    ]);

  const [otTotalsPre, taTotalsPre] = await Promise.all([
    getPlatformTotals("opentable"),
    getPlatformTotals("tripadvisor"),
  ]);

  const opentableReviews = (gmailData.opentableReviews || []).filter(
    (r) => !otTotalsPre.baselineDate || !r.isoDate || r.isoDate >= otTotalsPre.baselineDate
  );
  const tripadvisorEntries = (gmailData.tripadvisorRatings || []).filter(
    (t) => !taTotalsPre.baselineDate || !t.isoDate || t.isoDate >= taTotalsPre.baselineDate
  );
  const tripadvisorRatings = tripadvisorEntries.map((t) =>
    typeof t === "object" && t !== null ? t.rating : t
  );

  const tripadvisorItems = tripadvisorRatings.map((rating, idx) => ({
    author: `Tripadvisor #${idx + 1}`,
    reviewDate: new Date().toISOString().slice(0, 10),
    rating: rating || null,
    comment: null,
  }));

  await Promise.all([
    saveExternalReviews(opentableReviews, "opentable"),
    saveExternalReviews(tripadvisorItems, "tripadvisor"),
  ]);

  const [otTotals, taTotals, pendingOt] = await Promise.all([
    getPlatformTotals("opentable"),
    getPlatformTotals("tripadvisor"),
    filterUnrepliedReviews(opentableReviews, "opentable"),
  ]);

  await saveDailySnapshots([
    {
      platform: "google",
      totalCount: totalReviewCount,
      averageRating: Number(averageRating || 0),
      new24hCount: last24hCount,
    },
    {
      platform: "opentable",
      totalCount: otTotals.totalCount,
      averageRating: otTotals.averageRating,
      new24hCount: opentableReviews.length,
    },
    {
      platform: "tripadvisor",
      totalCount: taTotals.totalCount,
      averageRating: taTotals.averageRating,
      new24hCount: tripadvisorRatings.length,
    },
  ]);

  const taRatingsText = tripadvisorRatings.filter(Boolean).map((r) => `${r}★`).join(", ");
  const taValue =
    tripadvisorRatings.length > 0
      ? `<b>${tripadvisorRatings.length}</b>${taRatingsText ? ` (${taRatingsText})` : ""}`
      : "<b>0</b>";

  const summaryLines = [
    "<b>☀️ Yamamoto — Reporte Diario</b>",
    "",
    "<b>📍 Google</b>",
    `• Nuevas (24h): <b>${last24hCount}</b>`,
    `• Sin responder: <b>${totalMatchingCount}</b>`,
    `• Promedio: <b>${Number(averageRating).toFixed(1)} ★</b> (${totalReviewCount} totales)`,
    "",
    "<b>🍽️ OpenTable</b>",
    `• Nuevas (24h): <b>${opentableReviews.length}</b>`,
    ...(otTotals.totalCount > 0
      ? [`• Promedio: <b>${Number(otTotals.averageRating).toFixed(1)} ★</b> (${otTotals.totalCount} totales)`]
      : []),
    "",
    "<b>🦉 Tripadvisor</b>",
    `• Nuevas (24h): ${taValue}`,
    ...(taTotals.totalCount > 0
      ? [`• Promedio: <b>${Number(taTotals.averageRating).toFixed(1)} ★</b> (${taTotals.totalCount} totales)`]
      : []),
  ];

  const inlineButtons = [];
  if (totalMatchingCount > 0) {
    inlineButtons.push({
      text: `⏳ Ver Google (${totalMatchingCount})`,
      callback_data: "cron_google",
    });
  }
  if (pendingOt.length > 0) {
    inlineButtons.push({
      text: `🍽️ Ver OpenTable (${pendingOt.length})`,
      callback_data: "cron_ot",
    });
  }
  if (tripadvisorRatings.length > 0) {
    inlineButtons.push({
      text: `🦉 Ver Tripadvisor (${tripadvisorRatings.length})`,
      callback_data: "cron_ta",
    });
  }

  await telegramRequest("sendMessage", {
    chat_id: chatId,
    text: summaryLines.join("\n"),
    parse_mode: "HTML",
    reply_markup:
      inlineButtons.length > 0 ? { inline_keyboard: [inlineButtons] } : MAIN_KEYBOARD,
  });

  return {
    ok: true,
    last24h: last24hCount,
    opentable24h: opentableReviews.length,
    tripadvisor24h: tripadvisorRatings.length,
    pending: totalMatchingCount,
  };
}

function isMondayInCancun() {
  const weekday = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Cancun",
    weekday: "short",
  }).format(new Date());
  return weekday === "Mon";
}

function getCancunWeekWindow() {
  // America/Cancun es UTC-5 todo el año (sin horario de verano)
  const CANCUN_OFFSET_MS = 5 * 60 * 60 * 1000;
  const nowUtc = Date.now();
  const cancunNow = new Date(nowUtc - CANCUN_OFFSET_MS);
  const day = cancunNow.getUTCDay(); // 0=Dom, 1=Lun, ...
  const daysSinceMonday = day === 0 ? 6 : day - 1;

  const currentMondayMidnightCancun = Date.UTC(
    cancunNow.getUTCFullYear(),
    cancunNow.getUTCMonth(),
    cancunNow.getUTCDate() - daysSinceMonday,
    0,
    0,
    0
  );
  // Si hoy es lunes, la semana cerrada es la anterior (hace 7 días -> ayer domingo 23:59:59)
  const weekStartCancun =
    daysSinceMonday === 0
      ? currentMondayMidnightCancun - 7 * 24 * 60 * 60 * 1000
      : currentMondayMidnightCancun;
  const weekEndCancun = weekStartCancun + 7 * 24 * 60 * 60 * 1000 - 1;

  // Para OpenTable/Tripadvisor (llegan de madrugada al día siguiente): Martes 00:00 -> Ahora
  const extStartIso = new Date(weekStartCancun + 24 * 60 * 60 * 1000 + CANCUN_OFFSET_MS).toISOString();
  const extEndIso = new Date(nowUtc).toISOString();

  return {
    googleStartMs: weekStartCancun + CANCUN_OFFSET_MS,
    googleEndMs: weekEndCancun + CANCUN_OFFSET_MS,
    extStartIso,
    extEndIso,
  };
}

function formatStarDistribution(dist) {
  return [5, 4, 3, 2, 1].map((star) => `${star}★: ${dist[star] || 0}`).join(" · ");
}

async function sendWeeklySummaryToChat(chatId) {
  const { googleStartMs, googleEndMs, extStartIso, extEndIso } = getCancunWeekWindow();
  const [googleWeek, otWeek, taWeek, otTotals, taTotals] = await Promise.all([
    fetchGoogleWeeklyStats(googleStartMs, googleEndMs),
    getWeeklyExternalStats("opentable", extStartIso, extEndIso),
    getWeeklyExternalStats("tripadvisor", extStartIso, extEndIso),
    getPlatformTotals("opentable"),
    getPlatformTotals("tripadvisor"),
  ]);

  const totalWeekCount = googleWeek.count + otWeek.count + taWeek.count;

  const lines = [
    "<b>📅 Yamamoto — Resumen Semanal (Lun–Dom)</b>",
    `Total de reseñas nuevas: <b>${totalWeekCount}</b>`,
    "",
    "<b>📍 Google</b>",
    `• Nuevas: <b>${googleWeek.count}</b> (${formatStarDistribution(googleWeek.distribution)})`,
    `• Promedio: <b>${Number(googleWeek.averageRating).toFixed(1)} ★</b> (${googleWeek.totalReviewCount} totales)`,
    "",
    "<b>🍽️ OpenTable</b>",
    `• Nuevas: <b>${otWeek.count}</b> (${formatStarDistribution(otWeek.distribution)})`,
    `• Promedio: <b>${Number(otTotals.averageRating).toFixed(1)} ★</b> (${otTotals.totalCount} totales)`,
    "",
    "<b>🦉 Tripadvisor</b>",
    `• Nuevas: <b>${taWeek.count}</b> (${formatStarDistribution(taWeek.distribution)})`,
    `• Promedio: <b>${Number(taTotals.averageRating).toFixed(1)} ★</b> (${taTotals.totalCount} totales)`,
  ];

  await telegramRequest("sendMessage", {
    chat_id: chatId,
    text: lines.join("\n"),
    parse_mode: "HTML",
    reply_markup: MAIN_KEYBOARD,
  });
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

    const result = await sendDailyReportToChat(primaryChatId);
    const sendWeekly = isMondayInCancun() || req.query?.weekly === "1";
    if (sendWeekly) {
      await sendWeeklySummaryToChat(primaryChatId);
    }
    return res.status(200).json({ ...result, weeklySent: sendWeekly });
  } catch (err) {
    console.error("Error en cron-yamamoto-reviews:", err);
    return res.status(500).json({ ok: false, error: err.message });
  }
}
