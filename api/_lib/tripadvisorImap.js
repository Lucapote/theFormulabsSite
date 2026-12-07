import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { requireEnv } from "./yamamotoReviews.js";

const GEMINI_ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent";

async function analyzeTripAdvisorEmailWithGemini({ subject, text, links }) {
  const apiKey = requireEnv("GEMINI_API_KEY");
  const prompt = `Analiza este correo de Tripadvisor recibido por el restaurante Yamamoto en Cancún.
Determina si es una NOTIFICACIÓN DE NUEVA RESEÑA de un cliente (ignora invitaciones de rol, promociones, facturas o avisos administrativos).

Asunto: ${subject}
Enlaces encontrados: ${(links || []).slice(0, 6).join(" | ")}
Contenido:
${(text || "").slice(0, 3500)}

Responde ÚNICAMENTE con un JSON válido (sin markdown ni bloques de código) con esta estructura exacta:
{
  "isReview": true o false,
  "author": "nombre del cliente o 'Cliente'",
  "rating": numero entero de 1 a 5 o null si no se indica,
  "comment": "texto de la reseña o resumen breve",
  "replyUrl": "el enlace más directo para responder la reseña si existe, o null",
  "draftReply": "borrador cálido y hospitalario de respuesta en el mismo idioma de la reseña (máximo 2-3 oraciones, sin signos ¡ ni ¿ al inicio)"
}`;

  const res = await fetch(GEMINI_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 800,
      },
    }),
  });

  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!res.ok || !rawText) {
    throw new Error(`Error de Gemini en Tripadvisor: ${JSON.stringify(data)}`);
  }

  const cleanedJson = rawText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
  const parsed = JSON.parse(cleanedJson);
  if (parsed.draftReply) {
    parsed.draftReply = String(parsed.draftReply).replace(/[¡¿]/g, "").trim();
  }
  return parsed;
}

const TRIPADVISOR_REVIEW_SUBJECT_RE =
  /nueva opini[oó]n|opini[oó]n sobre|new review|review for|wrote a new review|ha escrito una nueva opini[oó]n/i;

export async function countTripAdvisorEmails24h() {
  const user = process.env.GMAIL_IMAP_USER?.trim();
  const pass = (process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");

  if (!user || !pass) {
    return { configured: false, totalEmails24h: 0 };
  }

  const client = new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: { user, pass },
    logger: false,
  });

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  await client.connect();
  const lock = await client.getMailboxLock("INBOX");

  try {
    const uids = await client.search({ from: "tripadvisor", since });
    if (!uids.length) {
      return { configured: true, totalEmails24h: 0 };
    }

    let reviewCount = 0;
    for await (const msg of client.fetch(uids, { envelope: true })) {
      const subject = msg.envelope?.subject || "";
      if (TRIPADVISOR_REVIEW_SUBJECT_RE.test(subject)) {
        reviewCount += 1;
      }
    }
    return { configured: true, totalEmails24h: reviewCount };
  } finally {
    lock.release();
    await client.logout();
  }
}

export async function fetchTripAdvisorReviews24h() {
  const user = process.env.GMAIL_IMAP_USER?.trim();
  const pass = (process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");

  if (!user || !pass) {
    return { configured: false, totalEmails24h: 0, reviews: [] };
  }

  const client = new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: { user, pass },
    logger: false,
  });

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const reviews = [];
  let totalEmails24h = 0;

  await client.connect();
  const lock = await client.getMailboxLock("INBOX");

  try {
    const uids = await client.search({ from: "tripadvisor", since });
    totalEmails24h = uids.length;

    if (uids.length > 0) {
      for await (const msg of client.fetch(uids, { envelope: true, source: true })) {
        const parsed = await simpleParser(msg.source);
        const subject = parsed.subject || msg.envelope?.subject || "(Sin asunto)";
        const text = (parsed.text || "").trim();
        const html = typeof parsed.html === "string" ? parsed.html : "";
        const links = [...new Set((`${text}\n${html}`.match(/https?:\/\/[^\s"'<>]+/g) || []))];

        const analysis = await analyzeTripAdvisorEmailWithGemini({ subject, text, links });
        if (analysis?.isReview) {
          reviews.push({
            uid: msg.uid,
            date: parsed.date || msg.envelope?.date || null,
            author: analysis.author || "Cliente",
            rating: analysis.rating,
            comment: analysis.comment || "(Sin comentario)",
            replyUrl: analysis.replyUrl || null,
            draftReply: analysis.draftReply || "",
          });
        }
      }
    }
  } finally {
    lock.release();
    await client.logout();
  }

  return { configured: true, totalEmails24h, reviews };
}

export function buildTripAdvisorTelegramMessage(review) {
  const stars =
    Number.isFinite(review.rating) && review.rating >= 1 && review.rating <= 5
      ? "★".repeat(review.rating) + "☆".repeat(5 - review.rating)
      : "Tripadvisor";

  const lines = [
    `🦉 Tripadvisor — Reseña de ${review.author} (${stars})`,
    "",
    review.comment,
    "",
    "💬 Borrador sugerido:",
    review.draftReply,
  ];

  if (review.replyUrl) {
    lines.push("", `🔗 Responder en Tripadvisor: ${review.replyUrl}`);
  }

  return lines.join("\n");
}
