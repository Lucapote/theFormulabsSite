-- Migración: Registro histórico de reseñas externas (OpenTable / Tripadvisor) y snapshots diarios
-- Cumple con RLS estricto (Zero Trust) y conteo base inicial (baseline)

CREATE TABLE IF NOT EXISTS public.review_platform_baselines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_slug TEXT NOT NULL DEFAULT 'yamamoto',
  platform TEXT NOT NULL CHECK (platform IN ('opentable', 'tripadvisor')),
  baseline_count INTEGER NOT NULL DEFAULT 0,
  baseline_rating NUMERIC(3, 2) NOT NULL DEFAULT 0,
  baseline_date DATE NOT NULL DEFAULT CURRENT_DATE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (business_slug, platform)
);

CREATE TABLE IF NOT EXISTS public.external_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_slug TEXT NOT NULL DEFAULT 'yamamoto',
  platform TEXT NOT NULL CHECK (platform IN ('opentable', 'tripadvisor')),
  external_hash TEXT NOT NULL UNIQUE,
  author TEXT,
  rating INTEGER CHECK (rating BETWEEN 1 AND 5),
  comment TEXT,
  review_date TEXT,
  url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_external_reviews_platform
  ON public.external_reviews (business_slug, platform, created_at DESC);

CREATE TABLE IF NOT EXISTS public.review_daily_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  snapshot_date DATE NOT NULL,
  business_slug TEXT NOT NULL DEFAULT 'yamamoto',
  platform TEXT NOT NULL CHECK (platform IN ('google', 'opentable', 'tripadvisor')),
  total_count INTEGER NOT NULL DEFAULT 0,
  average_rating NUMERIC(3, 2) NOT NULL DEFAULT 0,
  new_24h_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (snapshot_date, business_slug, platform)
);

ALTER TABLE public.review_platform_baselines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.external_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.review_daily_snapshots ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can manage review_platform_baselines"
  ON public.review_platform_baselines
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

CREATE POLICY "Authenticated users can read external_reviews"
  ON public.external_reviews
  FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Authenticated users can read review_daily_snapshots"
  ON public.review_daily_snapshots
  FOR SELECT
  TO authenticated
  USING (true);

-- Seed inicial para Yamamoto (puedes actualizar baseline_count y baseline_rating en Supabase)
INSERT INTO public.review_platform_baselines (business_slug, platform, baseline_count, baseline_rating)
VALUES
  ('yamamoto', 'opentable', 0, 0),
  ('yamamoto', 'tripadvisor', 0, 0)
ON CONFLICT (business_slug, platform) DO NOTHING;
