import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";

const APIFY_API_TOKEN = Deno.env.get("APIFY_API_TOKEN");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const APIFY_API_BASE = "https://api.apify.com/v2";
const APIFY_ACTOR = "compass~crawler-google-places";
// Hard cap per use-case. The crawler likes to keep running long after it has
// the results we want, so we cap aggressively + abort on first usable batch.
const SEARCH_TIMEOUT_SEC = 90;
const FETCH_TIMEOUT_SEC = 180;
const SEARCH_MAX_ITEMS = 5;

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

type ApifyPlace = Record<string, unknown>;

// ─── Apify low-level helpers (async pattern) ────────────────────────
async function startApifyRun(
  input: object,
  opts: { timeoutSec: number; maxItems?: number },
): Promise<{ runId: string; datasetId: string }> {
  const params = new URLSearchParams({ timeout: String(opts.timeoutSec) });
  if (opts.maxItems) params.set("maxItems", String(opts.maxItems));
  const url = `${APIFY_API_BASE}/acts/${APIFY_ACTOR}/runs?${params.toString()}`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${APIFY_API_TOKEN}`,
    },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Apify start error (${res.status}): ${text.slice(0, 500)}`);
  }
  const json = await res.json();
  const data = json?.data;
  if (!data?.id || !data?.defaultDatasetId) {
    throw new Error("Apify start: resposta sem id/datasetId");
  }
  return { runId: data.id, datasetId: data.defaultDatasetId };
}

async function getApifyRunStatus(runId: string): Promise<{ status: string; statusMessage: string | null }> {
  const res = await fetch(`${APIFY_API_BASE}/actor-runs/${runId}`, {
    headers: { Authorization: `Bearer ${APIFY_API_TOKEN}` },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Apify status error (${res.status}): ${text.slice(0, 500)}`);
  }
  const json = await res.json();
  return {
    status: String(json?.data?.status ?? "UNKNOWN"),
    statusMessage: json?.data?.statusMessage ?? null,
  };
}

async function getApifyDatasetItems(datasetId: string): Promise<ApifyPlace[]> {
  const res = await fetch(`${APIFY_API_BASE}/datasets/${datasetId}/items?format=json`, {
    headers: { Authorization: `Bearer ${APIFY_API_TOKEN}` },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Apify dataset error (${res.status}): ${text.slice(0, 500)}`);
  }
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

// Fire-and-forget abort. Used to stop a run early once we already pulled the
// items we need from its dataset.
async function abortApifyRun(runId: string): Promise<void> {
  try {
    await fetch(`${APIFY_API_BASE}/actor-runs/${runId}/abort`, {
      method: "POST",
      headers: { Authorization: `Bearer ${APIFY_API_TOKEN}` },
    });
  } catch {
    // Ignored — we've already returned data to the client.
  }
}

const TERMINAL_FAIL = new Set(["FAILED", "ABORTED", "TIMED-OUT", "TIMING-OUT"]);

// ─── Extractors ─────────────────────────────────────────────────────
function extractCandidates(items: ApifyPlace[]) {
  return items.slice(0, 5).map((p) => ({
    placeId: (p.placeId as string) || (p.fid as string) || null,
    title: (p.title as string) || (p.name as string) || "",
    address: (p.address as string) || (p.street as string) || "",
    city: (p.city as string) || null,
    state: (p.state as string) || null,
    phone: (p.phone as string) || (p.phoneUnformatted as string) || null,
    website: (p.website as string) || null,
    categoryName: (p.categoryName as string) || null,
    totalScore: (p.totalScore as number) || null,
    reviewsCount: (p.reviewsCount as number) || 0,
    url: (p.url as string) || null,
    location: p.location || null,
  }));
}

function extractReviewData(raw: ApifyPlace) {
  const reviews = (raw.reviews as Array<Record<string, unknown>>) || [];

  const reviewSummaries = reviews.map((r) => ({
    stars: (r.stars as number) ?? null,
    text: (r.text as string) || "",
    publishedAt: (r.publishedAtDate as string) || (r.publishAt as string) || null,
    likesCount: (r.likesCount as number) || 0,
    reviewerName: (r.name as string) || null,
    reviewerReviewsCount: (r.reviewerNumberOfReviews as number) || null,
    ownerResponse: (r.responseFromOwnerText as string) || null,
    url: (r.reviewUrl as string) || null,
  }));

  const starDistribution: Record<string, number> = { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 };
  let textReviewCount = 0;
  let totalStars = 0;
  let scoredReviews = 0;

  for (const r of reviewSummaries) {
    if (typeof r.stars === "number" && r.stars >= 1 && r.stars <= 5) {
      starDistribution[String(r.stars)] += 1;
      totalStars += r.stars;
      scoredReviews += 1;
    }
    if (r.text && r.text.trim().length > 0) textReviewCount += 1;
  }

  const averageRating = scoredReviews > 0 ? Number((totalStars / scoredReviews).toFixed(2)) : null;
  const ownerReplyRate =
    reviewSummaries.length > 0
      ? Number(((reviewSummaries.filter((r) => r.ownerResponse).length / reviewSummaries.length) * 100).toFixed(1))
      : 0;

  return {
    place: {
      title: (raw.title as string) || (raw.name as string) || "",
      address: (raw.address as string) || "",
      city: (raw.city as string) || null,
      state: (raw.state as string) || null,
      phone: (raw.phone as string) || null,
      website: (raw.website as string) || null,
      categoryName: (raw.categoryName as string) || null,
      totalScore: (raw.totalScore as number) || null,
      reviewsCountOnGoogle: (raw.reviewsCount as number) || 0,
      url: (raw.url as string) || null,
      placeId: (raw.placeId as string) || null,
    },
    metrics: {
      reviewsScraped: reviews.length,
      textReviewCount,
      averageRating,
      starDistribution,
      ownerReplyRate,
    },
    reviews: reviewSummaries,
  };
}

// ─── Handler ────────────────────────────────────────────────────────
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    if (!APIFY_API_TOKEN) {
      return jsonResponse({ error: "APIFY_API_TOKEN not configured" }, 500);
    }

    const authHeader = req.headers.get("authorization");
    if (!authHeader) {
      return jsonResponse({ error: "Authorization header required" }, 401);
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      db: { schema: "maestro" },
    });
    const anonClient = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: authError } = await anonClient.auth.getUser();
    if (authError || !user) {
      return jsonResponse({ error: "Não autorizado" }, 401);
    }

    const body = await req.json();
    const action = body.action;

    // ─── search_start ────────────────────────────────────────────────
    if (action === "search_start") {
      const query = typeof body.query === "string" ? body.query.trim() : "";
      if (!query) return jsonResponse({ error: "query é obrigatório" }, 400);

      try {
        const { runId, datasetId } = await startApifyRun(
          {
            searchStringsArray: [query],
            maxCrawledPlacesPerSearch: SEARCH_MAX_ITEMS,
            // Critical: this actor zooms out and crawls neighboring areas by default,
            // which makes each search take 5–12 minutes. Disable it.
            maxAutomaticZoomOut: 0,
            scrapePlaceDetailPage: false,
            skipClosedPlaces: false,
            language: "pt-BR",
            countryCode: "br",
          },
          { timeoutSec: SEARCH_TIMEOUT_SEC, maxItems: SEARCH_MAX_ITEMS },
        );
        console.log(`search_start runId=${runId} for "${query}"`);
        return jsonResponse({ success: true, run_id: runId, dataset_id: datasetId });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Erro desconhecido";
        console.error("search_start failed:", msg);
        return jsonResponse({ success: false, error: msg });
      }
    }

    // ─── search_status ───────────────────────────────────────────────
    if (action === "search_status") {
      const runId = typeof body.run_id === "string" ? body.run_id : "";
      const datasetId = typeof body.dataset_id === "string" ? body.dataset_id : "";
      if (!runId || !datasetId) {
        return jsonResponse({ error: "run_id e dataset_id são obrigatórios" }, 400);
      }

      try {
        const { status, statusMessage } = await getApifyRunStatus(runId);
        const items = await getApifyDatasetItems(datasetId);

        // Got the full batch we asked for — return immediately and abort the
        // run to stop billing.
        if (items.length >= SEARCH_MAX_ITEMS) {
          if (status !== "SUCCEEDED" && !TERMINAL_FAIL.has(status)) {
            abortApifyRun(runId);
          }
          return jsonResponse({
            success: true,
            status: "SUCCEEDED",
            candidates: extractCandidates(items),
          });
        }

        // The run is over (clean finish, timeout, abort) and we have at least
        // one place — surface the partial result rather than throwing. The
        // crawler often times out trying to find more places when only 1–4
        // exist for the given query, and a partial answer is exactly what the
        // user wants.
        const isTerminal = status === "SUCCEEDED" || TERMINAL_FAIL.has(status);
        if (isTerminal && items.length > 0) {
          return jsonResponse({
            success: true,
            status: "SUCCEEDED",
            candidates: extractCandidates(items),
          });
        }

        if (isTerminal) {
          // Truly nothing found. Don't surface Apify's run-status text (e.g.
          // "Scraped in total 119 search pages.") — it sounds like an error to
          // users when it just means no places matched the query.
          return jsonResponse({
            success: false,
            status,
            error: "Nenhum resultado encontrado. Tente refinar o nome da empresa ou incluir a cidade.",
            apify_status_message: statusMessage,
          });
        }

        // RUNNING / READY / etc — keep polling.
        return jsonResponse({ success: true, status });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Erro desconhecido";
        console.error("search_status failed:", msg);
        return jsonResponse({ success: false, error: msg });
      }
    }

    // ─── fetch_start ─────────────────────────────────────────────────
    if (action === "fetch_start") {
      const placeUrl = typeof body.placeUrl === "string" ? body.placeUrl.trim() : "";
      const placeName = typeof body.placeName === "string" ? body.placeName.trim() : "";
      const searchQuery = typeof body.searchQuery === "string" ? body.searchQuery.trim() : placeName;
      const placeId = typeof body.placeId === "string" ? body.placeId : null;
      const maxReviews = Math.min(Math.max(parseInt(body.maxReviews, 10) || 50, 1), 200);

      if (!placeUrl) return jsonResponse({ error: "placeUrl é obrigatório" }, 400);

      // Create the analysis row first so the client immediately gets an analysis_id
      // that survives across polls / page reloads.
      const { data: analysis, error: insertError } = await supabase
        .from("google_reviews_analyses")
        .insert({
          user_id: user.id,
          search_query: searchQuery || placeUrl,
          place_name: placeName || null,
          place_url: placeUrl,
          place_id: placeId,
          status: "processing",
        })
        .select("id")
        .single();

      if (insertError || !analysis) {
        console.error("Insert error:", insertError);
        return jsonResponse({ error: "Erro ao criar análise" }, 500);
      }
      const analysisId = analysis.id;

      try {
        const { runId, datasetId } = await startApifyRun(
          {
            startUrls: [{ url: placeUrl }],
            scrapePlaceDetailPage: true,
            maxReviews,
            reviewsSort: "newest",
            language: "pt-BR",
            countryCode: "br",
            scrapeReviewsPersonalData: false,
          },
          { timeoutSec: FETCH_TIMEOUT_SEC },
        );
        console.log(`fetch_start runId=${runId} analysisId=${analysisId}`);
        return jsonResponse({
          success: true,
          analysis_id: analysisId,
          run_id: runId,
          dataset_id: datasetId,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Erro desconhecido";
        await supabase
          .from("google_reviews_analyses")
          .update({ status: "failed", error_message: msg })
          .eq("id", analysisId);
        console.error("fetch_start failed:", msg);
        return jsonResponse({ success: false, error: msg, analysis_id: analysisId });
      }
    }

    // ─── fetch_status ────────────────────────────────────────────────
    if (action === "fetch_status") {
      const analysisId = typeof body.analysis_id === "string" ? body.analysis_id : "";
      const runId = typeof body.run_id === "string" ? body.run_id : "";
      const datasetId = typeof body.dataset_id === "string" ? body.dataset_id : "";
      if (!analysisId || !runId || !datasetId) {
        return jsonResponse({ error: "analysis_id, run_id e dataset_id são obrigatórios" }, 400);
      }

      // Verify ownership before doing anything that could overwrite the row.
      const { data: row, error: rowErr } = await supabase
        .from("google_reviews_analyses")
        .select("id, user_id, place_name, place_id")
        .eq("id", analysisId)
        .maybeSingle();
      if (rowErr || !row) return jsonResponse({ error: "Análise não encontrada" }, 404);
      if (row.user_id !== user.id) return jsonResponse({ error: "Não autorizado" }, 403);

      try {
        const { status, statusMessage } = await getApifyRunStatus(runId);

        if (status === "SUCCEEDED") {
          const items = await getApifyDatasetItems(datasetId);
          if (items.length === 0) {
            const msg = "Apify retornou dataset vazio";
            await supabase
              .from("google_reviews_analyses")
              .update({ status: "failed", error_message: msg })
              .eq("id", analysisId);
            return jsonResponse({ success: false, status, error: msg });
          }

          const raw = items[0];
          const extracted = extractReviewData(raw);
          const now = new Date().toISOString();

          await supabase
            .from("google_reviews_analyses")
            .update({
              status: "completed",
              scraped_data: { raw, extracted },
              place_name: extracted.place.title || row.place_name || null,
              place_id: extracted.place.placeId || row.place_id,
              completed_at: now,
            })
            .eq("id", analysisId);

          return jsonResponse({ success: true, status, data: extracted });
        }

        if (TERMINAL_FAIL.has(status)) {
          const msg = statusMessage || `Run terminou com status ${status}`;
          await supabase
            .from("google_reviews_analyses")
            .update({ status: "failed", error_message: msg })
            .eq("id", analysisId);
          return jsonResponse({ success: false, status, error: msg });
        }

        // Still running.
        return jsonResponse({ success: true, status });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Erro desconhecido";
        console.error("fetch_status failed:", msg);
        return jsonResponse({ success: false, error: msg });
      }
    }

    return jsonResponse(
      { error: 'action deve ser "search_start", "search_status", "fetch_start" ou "fetch_status"' },
      400,
    );
  } catch (error) {
    console.error("Error:", error);
    return jsonResponse(
      { error: error instanceof Error ? error.message : "Internal server error" },
      500,
    );
  }
});
