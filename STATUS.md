# Estado del Proyecto — The Formulab (STATUS.md)

**Última actualización:** 2026-11-28  
**Fase actual:** Optimización de funciones Serverless en `api/` para Vercel Hobby (7/12 activas).

---

## 📸 Foto de Hoy (Contexto Operativo)

1. **Optimización de Serverless Functions en Vercel (`api/` y `vercel.json`) — [100% COMPLETADO]**:
   - **Reducción de 12/12 a 7/12 funciones** (liberando **5 espacios** dentro del límite gratuito de Vercel Hobby).
   - **Consolidación modular con prefijo `_`**: Handlers internos en `_notifyBooking.js`, `_notifyLead.js`, `_notifyPaymentUnlocked.js`, `_uploadR2.js`, `_uploadComprobante.js` y `_publishNow.js`.
   - **Dispatchers unificados**: `api/notify.js`, `api/upload.js`, `api/cron-publish.js` (cron + now) y `api/health.js` (salud, Yamamoto y Google verification).
   - **Cero ruptura en frontend ni cron externo**: Rewrites en `vercel.json` mantienen todas las rutas `/api/*` y `/googleac4d65d757e36170.html` intactas, y `plugins/viteR2DevServer.js` apunta a `api/_lib/` para `npm run build`.
2. **Integración Telegram + Gemini para Reseñas de Yamamoto (`api/_yamamotoReviews.js`, `api/_yamamotoHandlers.js`, `api/health.js`, `vercel.json`) — [100% DESPLEGADO EN PRODUCCIÓN]**:
   - Consolidado dentro de `api/health.js` vía rewrites en `vercel.json` (`/api/telegram-yamamoto` y `/api/cron-yamamoto-reviews`) para respetar el límite de 12 funciones serverless del plan Hobby de Vercel.
   - Webhook privado de Telegram registrado en `https://www.theformulab.io/api/telegram-yamamoto`, protegido con `TELEGRAM_WEBHOOK_SECRET` y whitelist `TELEGRAM_ALLOWED_CHAT_IDS`.
   - Comandos `/pendientes` (límite ampliado a 10 reseñas con conteo numérico exacto de pendientes), `/ultimas`, botones inline (`Publicar borrador` / `Otro borrador`) con redacción paralela vía Gemini (`gemini-3.5-flash-lite`, ~1.2 s, sin signos `¡`/`¿`), limpieza de `(Translated by Google)` y snippets de hasta 200 caracteres en `/ultimas`.
   - Cron diario en `vercel.json` (`0 14 * * *`, 9:00 AM Cancún) protegido con `CRON_SECRET`.
2. **Página de Política de Privacidad — "TheFormulapp" (`src/pages/TheFormulappPrivacyPage.jsx` y `src/App.jsx`) — [100% COMPLETADO]**:
   - **URL Pública y Directa**: `https://theformulab.io/theformulapp-privacidad`, accesible sin autenticación para cumplir con la publicación de la app de Meta (ID `1988387095189436`).
   - **Contenido Oficial Fiel**: Texto exacto requerido para los permisos de Graph API / Marketing API, conservación, eliminación de datos y contacto.
   - **Estética Clinical High-Tech Lab**: Tarjeta blanca sobre fondo `bg-[#f4f4f4]`, cabecera minimalista con badge `Meta API` y pie institucional, sin alterar otras páginas.
2. **Verificación de Propiedad de Google Search Console (`public/googleac4d65d757e36170.html`) — [100% COMPLETADO]**:
   - Se añadió el archivo estático de verificación HTML oficial en `public/` para que esté disponible en `https://theformulab.io/googleac4d65d757e36170.html`.
   - Permite verificar de forma inmediata y permanente la propiedad del dominio en Google Search Console y Google Cloud Platform.
2. **Página de Política de Privacidad — "Yamamoto Reviews" (`src/pages/YamamotoReviewsPrivacyPage.jsx` y `src/App.jsx`) — [100% COMPLETADO]**:
   - **URL Pública y Directa**: `https://theformulab.io/yamamoto-reviews-privacidad`, accesible sin autenticación para cumplir con la verificación y publicación de la app en Google OAuth / Google Business Profile API.
   - **Contenido Oficial Fiel**: Texto exacto requerido para el uso de la API (permiso `business.manage`), datos consultados, finalidad exclusiva de gestión de reseñas, conservación y contacto.
   - **Estética Clinical High-Tech Lab**: Tarjeta blanca sobre fondo de laboratorio (`bg-[#f4f4f4]`), efectos volumétricos sutiles, cabecera minimalista con logo enlazado a `/`, badge de verificación y pie de página institucional.
3. **Exclusión y Filtrado de Medios en Uso en PostModal (`PostModal.jsx`, `PostModalMediaGalleryPicker.jsx`, `PostModalCaptionField.jsx`) — [100% COMPLETADO]**:
   - Exclusión de archivos en uso en creación y conservación de medios propios en edición.

---

## ✅ Resuelto Recientemente

1. **Verificación de Google Search Console — [COMPLETADO]**:
   - `public/googleac4d65d757e36170.html`.
2. **Página de Política de Privacidad "Yamamoto Reviews" — [COMPLETADO]**:
   - `YamamotoReviewsPrivacyPage.jsx` (157 líneas).
   - `App.jsx` (63 líneas).
3. **Exclusión de Medios en Uso en PostModal — [COMPLETADO]**:
   - `PostModal.jsx` (244 líneas).
   - `PostModalMediaGalleryPicker.jsx` (137 líneas).
   - `PostModalCaptionField.jsx` (37 líneas).
