// api/_yamamotoReviews.js

const GBP_SCOPE = "https://www.googleapis.com/auth/business.manage";

export function requireEnv(name) {
  const value = process.env[name];
  if (!value || !String(value).trim()) {
    throw new Error(`Falta la variable de entorno obligatoria: ${name}`);
  }
  return String(value).trim();
}

export async function getGoogleAccessToken() {
  const clientId = requireEnv("GOOGLE_CLIENT_ID");
  const clientSecret = requireEnv("GOOGLE_CLIENT_SECRET");
  const refreshToken = requireEnv("GOOGLE_REFRESH_TOKEN");

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });

  const data = await res.json();
  if (!res.ok || !data.access_token) {
    throw new Error(`Error renovando token de Google: ${JSON.stringify(data)}`);
  }
  return data.access_token;
}

async function gbpFetch(url, accessToken, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    throw new Error(`GBP HTTP ${res.status}: ${JSON.stringify(json)}`);
  }
  return json;
}

export async function fetchYamamotoReviews({ onlyUnanswered = false, limit = 10 } = {}) {
  const accountId = requireEnv("GBP_ACCOUNT_ID");
  const locationId = requireEnv("GBP_LOCATION_ID");
  const accessToken = await getGoogleAccessToken();

  const data = await gbpFetch(
    `https://mybusiness.googleapis.com/v4/accounts/${accountId}/locations/${locationId}/reviews`,
    accessToken
  );

  const allReviews = data.reviews || [];
  const cutoffMs = Date.now() - 24 * 60 * 60 * 1000;
  const last24hCount = allReviews.filter((r) => {
    const createdMs = r.createTime ? Date.parse(r.createTime) : NaN;
    return Number.isFinite(createdMs) && createdMs >= cutoffMs;
  }).length;

  const reviews = onlyUnanswered ? allReviews.filter((r) => !r.reviewReply) : allReviews;

  return {
    averageRating: data.averageRating,
    totalReviewCount: data.totalReviewCount,
    last24hCount,
    totalMatchingCount: reviews.length,
    reviews: reviews.slice(0, limit),
  };
}

const STAR_NUM_MAP = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };

export async function fetchGoogleWeeklyStats(weekStartMs, weekEndMs) {
  const { reviews, averageRating, totalReviewCount } = await fetchYamamotoReviews({
    onlyUnanswered: false,
    limit: 50,
  });

  const distribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let count = 0;

  for (const r of reviews) {
    const createdMs = r.createTime ? Date.parse(r.createTime) : NaN;
    if (!Number.isFinite(createdMs) || createdMs < weekStartMs || createdMs > weekEndMs) continue;
    count += 1;
    const star = STAR_NUM_MAP[r.starRating];
    if (star) distribution[star] += 1;
  }

  return { count, distribution, averageRating, totalReviewCount };
}

export async function replyToYamamotoReview(reviewId, comment) {
  const accountId = requireEnv("GBP_ACCOUNT_ID");
  const locationId = requireEnv("GBP_LOCATION_ID");
  const accessToken = await getGoogleAccessToken();

  return gbpFetch(
    `https://mybusiness.googleapis.com/v4/accounts/${accountId}/locations/${locationId}/reviews/${reviewId}/reply`,
    accessToken,
    {
      method: "PUT",
      body: JSON.stringify({ comment: String(comment).trim() }),
    }
  );
}

export function starsLabel(starRating) {
  const map = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };
  const count = map[starRating] || 5;
  return "★".repeat(count) + "☆".repeat(5 - count);
}

export function cleanReviewComment(comment = "") {
  return String(comment || "")
    .split(/\n*\(Translated by Google\)/i)[0]
    .trim();
}

export async function draftYamamotoReply(review) {
  const apiKey = requireEnv("GEMINI_API_KEY");
  const reviewerName = review.reviewer?.displayName || "Cliente";
  const stars = starsLabel(review.starRating);
  const commentText = (review.comment || "").trim() || "(Sin comentario escrito, solo calificación)";

  const prompt = `Eres el encargado de atención al cliente del restaurante japonés Yamamoto en Cancún.
Redacta una respuesta cálida, cercana y profesional para esta reseña de Google Maps:

- Cliente: ${reviewerName}
- Calificación: ${stars} (${review.starRating})
- Comentario: ${commentText}

Reglas estrictas:
1. Responde en el mismo idioma que la reseña (español si está en español o sin texto; inglés si está en inglés).
2. Usa un tono cercano y hospitalario ("te esperamos de nuevo en casa", "nos alegra mucho..."), sin sonar robótico.
3. Si el cliente menciona nombres de meseros o personal (ej. Carlos, Ricardo, Miguel, Santos, Sarahí, Josué), agradéceles y menciona que les pasarás el reconocimiento.
4. Si la calificación es de 1 a 3 estrellas, agradece el comentario con empatía, lamenta el inconveniente sin poner excusas e invítalo a escribirnos para mejorar su experiencia.
5. Máximo 2 a 3 oraciones. Sin hashtags, sin comillas envolventes.
6. NUNCA uses signos de apertura "¡" ni "¿" al iniciar exclamaciones o preguntas; usa únicamente signos de cierre "!" o "?" al final (ejemplo: "Muchas gracias! Te esperamos pronto!").
Devuelve únicamente el texto listo para publicar.`;

  const res = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 1500,
        },
      }),
    }
  );

  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!res.ok || !rawText) {
    throw new Error(`Error de Gemini: ${JSON.stringify(data)}`);
  }
  return rawText.replace(/[¡¿]/g, "");
}

export async function telegramRequest(method, payload) {
  const botToken = requireEnv("TELEGRAM_BOT_TOKEN");
  const res = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(`Telegram ${method} error: ${JSON.stringify(data)}`);
  }
  return data.result;
}

export function formatReviewAge(isoDate) {
  if (!isoDate) return "";
  const timestamp = Date.parse(isoDate);
  if (!Number.isFinite(timestamp)) return "";

  const diffMinutes = Math.floor(Math.max(0, Date.now() - timestamp) / 60000);
  if (diffMinutes < 1) return "hace un momento";
  if (diffMinutes < 60) return `hace ${diffMinutes} min`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `hace ${diffHours} ${diffHours === 1 ? "hora" : "horas"}`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `hace ${diffDays} ${diffDays === 1 ? "día" : "días"}`;

  const diffWeeks = Math.floor(diffDays / 7);
  if (diffDays < 30) return `hace ${diffWeeks} ${diffWeeks === 1 ? "semana" : "semanas"}`;

  const diffMonths = Math.floor(diffDays / 30);
  if (diffDays < 365) return `hace ${diffMonths} ${diffMonths === 1 ? "mes" : "meses"}`;

  const diffYears = Math.floor(diffDays / 365);
  return `hace ${diffYears} ${diffYears === 1 ? "año" : "años"}`;
}

export function buildReviewPendingCard(review) {
  const name = review.reviewer?.displayName || "Cliente";
  const stars = starsLabel(review.starRating);
  const age = formatReviewAge(review.createTime);
  const header = age ? `🍣 Reseña de ${name} (${stars}) · ${age}` : `🍣 Reseña de ${name} (${stars})`;
  const comment = cleanReviewComment(review.comment) || "(Solo calificación sin texto)";

  const text = [
    header,
    "",
    comment,
    "",
    "↩️ Responde (Reply) a este mensaje si prefieres enviar tu propio texto.",
    `ID: ${review.reviewId}`,
  ].join("\n");

  return {
    text,
    reply_markup: {
      inline_keyboard: [[{ text: "✨ Sugerir respuesta", callback_data: "draft" }]],
    },
  };
}

export function buildReviewTelegramMessage(review, draft) {
  const name = review.reviewer?.displayName || "Cliente";
  const stars = starsLabel(review.starRating);
  const age = formatReviewAge(review.createTime);
  const header = age ? `🍣 Reseña de ${name} (${stars}) · ${age}` : `🍣 Reseña de ${name} (${stars})`;
  const comment = cleanReviewComment(review.comment) || "(Solo calificación sin texto)";

  const text = [
    header,
    "",
    comment,
    "",
    "💬 Borrador sugerido:",
    draft,
    "",
    "↩️ Responde (Reply) a este mensaje si prefieres enviar tu propio texto.",
    `ID: ${review.reviewId}`,
  ].join("\n");

  return {
    text,
    reply_markup: {
      inline_keyboard: [
        [
          { text: "✅ Publicar borrador", callback_data: "pub" },
          { text: "🔄 Otro borrador", callback_data: "regen" },
        ],
      ],
    },
  };
}

export function parseReviewMessage(text = "") {
  const idMatch = text.match(/ID:\s*([^\s\n]+)/);
  const draftMatch = text.match(/💬 Borrador sugerido:\n([\s\S]*?)\n\n↩️/);
  return {
    reviewId: idMatch ? idMatch[1].trim() : null,
    draft: draftMatch ? draftMatch[1].trim() : null,
  };
}

export function getAllowedChatIds() {
  return requireEnv("TELEGRAM_ALLOWED_CHAT_IDS")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
}

export { GBP_SCOPE };
