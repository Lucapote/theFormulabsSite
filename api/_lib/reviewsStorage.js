import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const BUSINESS_SLUG = "yamamoto";

function getSupabaseAdmin() {
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    return null;
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function buildExternalHash(platform, review) {
  const raw = [
    platform,
    BUSINESS_SLUG,
    review.author || "",
    review.reviewDate || "",
    String(review.rating || ""),
    (review.comment || "").slice(0, 120),
  ]
    .join("|")
    .toLowerCase();
  return crypto.createHash("sha256").update(raw).digest("hex");
}

export async function saveExternalReviews(reviews = [], platform) {
  if (!reviews.length) return { inserted: 0 };
  const supabase = getSupabaseAdmin();
  if (!supabase) return { inserted: 0, skipped: true };

  const rows = reviews.map((r) => ({
    business_slug: BUSINESS_SLUG,
    platform,
    external_hash: buildExternalHash(platform, r),
    author: r.author || "Cliente",
    rating: r.rating || null,
    comment: r.comment || null,
    review_date: r.reviewDate || null,
    url: r.url || null,
  }));

  const { error } = await supabase
    .from("external_reviews")
    .upsert(rows, { onConflict: "external_hash", ignoreDuplicates: true });

  if (error) {
    console.error(`Error guardando external_reviews (${platform}):`, error.message);
  }
  return { inserted: rows.length };
}

export async function getPlatformTotals(platform) {
  const supabase = getSupabaseAdmin();
  if (!supabase) return { totalCount: 0, averageRating: 0 };

  const [{ data: baseline }, { data: externalRows }] = await Promise.all([
    supabase
      .from("review_platform_baselines")
      .select("baseline_count, baseline_rating")
      .eq("business_slug", BUSINESS_SLUG)
      .eq("platform", platform)
      .maybeSingle(),
    supabase
      .from("external_reviews")
      .select("rating")
      .eq("business_slug", BUSINESS_SLUG)
      .eq("platform", platform),
  ]);

  const baseCount = Number(baseline?.baseline_count || 0);
  const baseRating = Number(baseline?.baseline_rating || 0);
  const validNew = (externalRows || []).filter((r) => Number.isFinite(Number(r.rating)));
  const newCount = (externalRows || []).length;
  const totalCount = baseCount + newCount;

  if (totalCount === 0) {
    return { totalCount: 0, averageRating: 0 };
  }

  const newSum = validNew.reduce((acc, r) => acc + Number(r.rating), 0);
  const weightedSum = baseCount * baseRating + newSum;
  const effectiveDenominator = baseCount + validNew.length;
  const averageRating =
    effectiveDenominator > 0 ? Number((weightedSum / effectiveDenominator).toFixed(2)) : 0;

  return { totalCount, averageRating };
}

export async function saveDailySnapshots(entries = []) {
  const supabase = getSupabaseAdmin();
  if (!supabase || !entries.length) return;

  const snapshotDate = new Date().toISOString().slice(0, 10);
  const rows = entries.map((entry) => ({
    snapshot_date: snapshotDate,
    business_slug: BUSINESS_SLUG,
    platform: entry.platform,
    total_count: Number(entry.totalCount || 0),
    average_rating: Number(entry.averageRating || 0),
    new_24h_count: Number(entry.new24hCount || 0),
  }));

  const { error } = await supabase
    .from("review_daily_snapshots")
    .upsert(rows, { onConflict: "snapshot_date,business_slug,platform" });

  if (error) {
    console.error("Error guardando review_daily_snapshots:", error.message);
  }
}
