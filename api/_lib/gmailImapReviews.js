import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";

const LOOKBACK_HOURS = 36;

const MONTH_MAP = {
  ene: "01", jan: "01",
  feb: "02",
  mar: "03",
  abr: "04", apr: "04",
  may: "05",
  jun: "06",
  jul: "07",
  ago: "08", aug: "08",
  sep: "09",
  oct: "10",
  nov: "11",
  dic: "12", dec: "12",
};

function parseShortDateToIso(dateStr = "") {
  const m = dateStr.trim().match(/^(\d{1,2})\s+([a-záéíóú]{3})\s+(\d{4})$/i);
  if (!m) return null;
  const day = m[1].padStart(2, "0");
  const month = MONTH_MAP[m[2].toLowerCase()];
  if (!month) return null;
  return `${m[3]}-${month}-${day}`;
}

function parseOpenTableEmail(text = "") {
  const sections = text.split(/Review source logo:\s*/i);
  const opentableReviews = [];
  const tripadvisorReviews = [];

  for (const section of sections) {
    const trimmed = section.trim();
    const isOpenTable = /^OpenTable\b/i.test(trimmed);
    const isTripAdvisor = /^TripAdvisor\b/i.test(trimmed);
    if (!isOpenTable && !isTripAdvisor) continue;
    // Ignorar el bloque de resumen ("OpenTable\n1 Calificación general: 5.00")
    if (!/Fecha de la reseña:/i.test(section)) continue;

    const cleanSection = section.replace(/\[https?:\/\/[^\]]+\]/g, "").trim();
    const lines = cleanSection
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const author = lines[1] || "Cliente";
    const dateMatch = cleanSection.match(/Fecha de la reseña:\s*([^\n]+)/i);
    const reviewDate = dateMatch ? dateMatch[1].replace(/Ellipse Icon.*/i, "").trim() : "";

    const ratingMatch = cleanSection.match(/Star \d+ of 5,\s*(\d+)\s+out of 5/i);
    const rating = ratingMatch ? Number(ratingMatch[1]) : 5;

    const urlMatch = section.match(/Ir a la reseña de[^\n]*\n\s*\[(https?:\/\/[^\]]+)\]/i);
    const url = urlMatch ? urlMatch[1].trim() : null;

    // Extraer el comentario después de "Fecha de la visita: ..." hasta "Ir a la reseña de"
    const bodyMatch = cleanSection.match(
      /Fecha de la visita:[^\n]*\n([\s\S]*?)(?:Ir a la reseña de|$)/i
    );
    const comment = bodyMatch
      ? bodyMatch[1]
          .replace(/([0-9])([A-Za-zÁÉÍÓÚáéíóú])/g, "$1 · $2")
          .replace(/\s+/g, " ")
          .trim()
      : "(Sin comentario escrito)";

    const item = {
      source: isOpenTable ? "OpenTable" : "TripAdvisor",
      author,
      reviewDate,
      isoDate: parseShortDateToIso(reviewDate),
      rating,
      comment: comment || "(Sin comentario escrito)",
      url,
    };

    if (isOpenTable) {
      opentableReviews.push(item);
    } else {
      tripadvisorReviews.push(item);
    }
  }

  return { opentableReviews, tripadvisorReviews };
}

function parseTripAdvisorEmail(subject = "", text = "") {
  const combined = `${subject}\n${text}`;
  // Ignorar correos administrativos o de invitación
  if (/representative of|confirm your role|register now/i.test(combined)) {
    return null;
  }

  const isReview = /new review|nueva opinión|wrote a review|ha escrito una nueva opinión/i.test(
    combined
  );
  if (!isReview) return null;

  const starsMatch = combined.match(/(\d)\s*(?:of 5|de 5|stars?|estrellas?)/i);
  return {
    rating: starsMatch ? Number(starsMatch[1]) : null,
  };
}

export async function fetchGmailReviewsSummary() {
  const user = process.env.GMAIL_IMAP_USER;
  const pass = (process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");

  if (!user || !pass) {
    return { opentableReviews: [], tripadvisorRatings: [], configured: false };
  }

  const client = new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: { user, pass },
    logger: false,
  });

  const sinceDate = new Date(Date.now() - LOOKBACK_HOURS * 60 * 60 * 1000);
  const opentableReviews = [];
  const tripadvisorRatings = [];

  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX");
    try {
      const otUids = await client.search({ from: "opentable.com", since: sinceDate });
      if (otUids.length > 0) {
        // Tomar el reporte diario más reciente de OpenTable para evitar duplicados
        const latestUid = otUids[otUids.length - 1];
        for await (const msg of client.fetch([latestUid], { source: true })) {
          const parsed = await simpleParser(msg.source);
          const { opentableReviews: otList, tripadvisorReviews: taList } = parseOpenTableEmail(
            parsed.text || ""
          );
          opentableReviews.push(...otList);
          for (const ta of taList) {
            tripadvisorRatings.push({ rating: ta.rating, isoDate: ta.isoDate });
          }
        }
      }

      const taUids = await client.search({ from: "tripadvisor.com", since: sinceDate });
      if (taUids.length > 0) {
        for await (const msg of client.fetch(taUids, { source: true })) {
          const parsed = await simpleParser(msg.source);
          const taReview = parseTripAdvisorEmail(parsed.subject || "", parsed.text || "");
          if (taReview) {
            tripadvisorRatings.push({ rating: taReview.rating, isoDate: null });
          }
        }
      }
    } finally {
      lock.release();
      await client.logout();
    }
  } catch (err) {
    console.error("Error leyendo Gmail IMAP (OpenTable/Tripadvisor):", err.message);
  }

  return { opentableReviews, tripadvisorRatings, configured: true };
}
