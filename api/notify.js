import handleNotifyBooking from "./_lib/notifyBooking.js";
import handleNotifyLead from "./_lib/notifyLead.js";
import handleNotifyPaymentUnlocked from "./_lib/notifyPaymentUnlocked.js";

/**
 * Dispatcher unificado de notificaciones por correo (Resend).
 * Enruta vía vercel.json rewrites desde:
 * - /api/notify-booking
 * - /api/notify-lead
 * - /api/notify-payment-unlocked
 */
export default async function handler(req, res) {
  const type = req.query?.type;
  if (type === "booking") return handleNotifyBooking(req, res);
  if (type === "lead") return handleNotifyLead(req, res);
  if (type === "payment-unlocked") return handleNotifyPaymentUnlocked(req, res);

  return res.status(400).json({ error: "Tipo de notificación inválido o no especificado." });
}
