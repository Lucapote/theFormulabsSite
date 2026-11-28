import handleUploadR2 from "./_lib/uploadR2.js";
import handleUploadComprobante from "./_lib/uploadComprobante.js";

export const config = {
  api: {
    bodyParser: false,
  },
};

/**
 * Dispatcher unificado de subidas binarias a Cloudflare R2.
 * Enruta vía vercel.json rewrites desde:
 * - /api/upload-r2
 * - /api/upload-comprobante
 */
export default async function handler(req, res) {
  const target = req.query?.target;
  if (target === "r2") return handleUploadR2(req, res);
  if (target === "comprobante") return handleUploadComprobante(req, res);

  return res.status(400).json({ error: "Destino de subida inválido o no especificado." });
}
