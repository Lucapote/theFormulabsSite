import { useEffect } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ShieldCheck, Mail, Lock, Database, Info, ExternalLink } from "lucide-react";

/**
 * YamamotoReviewsPrivacyPage
 * Página pública de política de privacidad para la herramienta interna "Yamamoto Reviews".
 * Cumple con los requisitos de verificación de Google OAuth / Google Business Profile API.
 * Estilo Clinical High-Tech Lab según GEMINI.md.
 */
export default function YamamotoReviewsPrivacyPage() {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="min-h-screen bg-[#f4f4f4] text-gray-900 font-inter relative selection:bg-[#ef18d6]/20 selection:text-[#ef18d6] pb-20 overflow-x-hidden">
      {/* Luz volumétrica ambiental de laboratorio */}
      <div className="fixed inset-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-[#ef18d6]/10 via-transparent to-transparent pointer-events-none" />
      <div className="fixed bottom-0 left-0 w-[450px] h-[450px] bg-[radial-gradient(ellipse_at_bottom_left,_var(--tw-gradient-stops))] from-[#188ff0]/10 via-transparent to-transparent pointer-events-none" />

      {/* 1. Header Minimalista */}
      <header className="bg-white/90 backdrop-blur-md border-b border-gray-100 sticky top-0 z-40 shadow-xs">
        <div className="max-w-4xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between">
          <Link
            to="/"
            className="flex items-center shrink-0 transition-transform hover:scale-[1.02] active:scale-[0.98]"
            title="The Formulab"
          >
            <img src="/logo.png" alt="The Formulab" className="h-8 w-auto object-contain" />
          </Link>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-100 text-[11px] font-mono font-bold uppercase tracking-wider text-brand-blue">
              <ShieldCheck className="w-3.5 h-3.5" />
              Google Business API
            </span>

            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-sora font-semibold text-gray-500 hover:text-gray-900 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Volver al inicio</span>
            </Link>
          </div>
        </div>
      </header>

      {/* 2. Contenedor de la Política */}
      <main className="max-w-3xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12 relative z-10">
        <article className="bg-white rounded-[28px] border border-gray-100 shadow-xl p-6 sm:p-12 space-y-8">
          {/* Encabezado del documento */}
          <div className="space-y-3 pb-6 border-b border-gray-100">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-gray-100 border border-gray-200 text-[11px] font-mono font-semibold text-gray-600">
              Última actualización: 27 de noviembre de 2026
            </span>
            <h1 className="font-sora font-extrabold text-2xl sm:text-3xl text-gray-900 tracking-tight">
              Política de privacidad — Yamamoto Reviews
            </h1>
            <p className="text-sm sm:text-base text-gray-600 leading-relaxed font-inter">
              Yamamoto Reviews es una herramienta interna de uso exclusivo del propietario del perfil de empresa de Yamamoto (
              <a
                href="https://restauranteyamamoto.com"
                target="_blank"
                rel="noopener noreferrer"
                className="text-brand-blue hover:underline font-medium inline-flex items-center gap-0.5"
              >
                restauranteyamamoto.com <ExternalLink className="w-3 h-3" />
              </a>
              ) para gestionar las reseñas de Google del negocio.
            </p>
          </div>

          {/* Sección 1: Qué datos usa */}
          <section className="space-y-3">
            <h2 className="font-sora font-bold text-lg text-gray-900 tracking-tight flex items-center gap-2">
              <Database className="w-4 h-4 text-brand-blue" />
              Qué datos usa
            </h2>
            <ul className="list-disc list-inside space-y-1.5 text-sm sm:text-base text-gray-600 leading-relaxed pl-1">
              <li>Información del perfil de empresa (nombre, dirección, sitio web).</li>
              <li>Reseñas de Google: nombre público del autor, calificación, texto, fecha, y si ya tienen respuesta.</li>
              <li>El contenido de las respuestas que el propietario publica.</li>
            </ul>
          </section>

          {/* Sección 2: Para qué */}
          <section className="space-y-3">
            <h2 className="font-sora font-bold text-lg text-gray-900 tracking-tight flex items-center gap-2">
              <Info className="w-4 h-4 text-brand-magenta" />
              Para qué
            </h2>
            <p className="text-sm sm:text-base text-gray-600 leading-relaxed">
              Leer y responder las reseñas de Yamamoto en Google. Nada más.
            </p>
          </section>

          {/* Sección 3: Qué NO hace */}
          <section className="space-y-3">
            <h2 className="font-sora font-bold text-lg text-gray-900 tracking-tight flex items-center gap-2">
              <Lock className="w-4 h-4 text-rose-500" />
              Qué NO hace
            </h2>
            <p className="text-sm sm:text-base text-gray-600 leading-relaxed">
              No vende, comparte ni cede estos datos a terceros. No los usa para publicidad. No los combina con datos de otros servicios. Solo el propietario del negocio tiene acceso a la herramienta.
            </p>
          </section>

          {/* Sección 4: Acceso de Google */}
          <section className="space-y-3">
            <h2 className="font-sora font-bold text-lg text-gray-900 tracking-tight flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              Acceso de Google
            </h2>
            <p className="text-sm sm:text-base text-gray-600 leading-relaxed">
              La herramienta usa la API de Google Business Profile con el permiso business.manage, autorizado por el propietario con su cuenta de Google. El propietario puede revocar el acceso en cualquier momento desde su cuenta de Google, en Seguridad → Acceso de terceros.
            </p>
          </section>

          {/* Sección 5: Conservación */}
          <section className="space-y-3">
            <h2 className="font-sora font-bold text-lg text-gray-900 tracking-tight flex items-center gap-2">
              <Database className="w-4 h-4 text-gray-500" />
              Conservación
            </h2>
            <p className="text-sm sm:text-base text-gray-600 leading-relaxed">
              Las reseñas se consultan bajo demanda y se guardan copias para la gestión de respuestas. Se eliminan si el propietario lo pide.
            </p>
          </section>

          {/* Sección 6: Contacto */}
          <section className="space-y-3 pt-4 border-t border-gray-100">
            <h2 className="font-sora font-bold text-lg text-gray-900 tracking-tight flex items-center gap-2">
              <Mail className="w-4 h-4 text-brand-blue" />
              Contacto
            </h2>
            <p className="text-sm sm:text-base text-gray-600">
              <a
                href="mailto:theformulab.io@gmail.com"
                className="text-brand-blue hover:text-blue-700 font-mono font-medium underline transition-colors"
              >
                theformulab.io@gmail.com
              </a>
            </p>
          </section>
        </article>
      </main>

      {/* 3. Footer Minimalista */}
      <footer className="mt-16 text-center text-xs text-gray-400 font-inter space-y-1">
        <p>The Formulab · Operado por LUCAPOTE LLC</p>
        <p className="font-mono text-[11px]">6825 N Overhill Ave, Chicago, IL 60631 · +1 312 940 6017</p>
      </footer>
    </div>
  );
}
