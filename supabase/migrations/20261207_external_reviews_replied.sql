-- Agrega estado de respuesta a external_reviews para ocultar reseñas ya respondidas en OpenTable
ALTER TABLE public.external_reviews
  ADD COLUMN IF NOT EXISTS is_replied BOOLEAN NOT NULL DEFAULT false;
