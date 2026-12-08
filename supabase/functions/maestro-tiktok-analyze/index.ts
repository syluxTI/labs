import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";

const APIFY_API_TOKEN = Deno.env.get("APIFY_API_TOKEN");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// ─── Apify: scrape TikTok profile + recent videos ─────────────────
// Uses clockworks/tiktok-profile-scraper — returns video items each carrying
// authorMeta (profile data) + engagement counts. Single call, no cookies.
async function scrapeTikTokProfile(username: string) {
  const cleanUsername = username.replace(/^@/, "").trim().toLowerCase();

  const res = await fetch(
    "https://api.apify.com/v2/acts/clockworks~tiktok-profile-scraper/run-sync-get-dataset-items?timeout=120",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${APIFY_API_TOKEN}`,
      },
      body: JSON.stringify({
        profiles: [cleanUsername],
        resultsPerPage: 30,
        shouldDownloadVideos: false,
        shouldDownloadCovers: false,
        shouldDownloadSubtitles: false,
        shouldDownloadSlideshowImages: false,
      }),
    }
  );

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Apify error (${res.status}): ${errorText}`);
  }

  const data = await res.json();
  if (!Array.isArray(data) || data.length === 0) {
    throw new Error("Perfil nao encontrado ou e privado");
  }

  return data as Array<Record<string, unknown>>;
}

// ─── Extract structured data from Apify response ──────────────────
function extractProfileData(videos: Array<Record<string, unknown>>) {
  // authorMeta is duplicated across every video item — pull from the first
  const first = videos[0] || {};
  const author = (first.authorMeta as Record<string, unknown>) || {};
  const authorStats = (first.authorStats as Record<string, unknown>) || {};

  const profile = {
    username: (author.name as string) || (author.uniqueId as string) || "",
    nickName: (author.nickName as string) || (author.nickname as string) || "",
    biography: (author.signature as string) || (author.bio as string) || "",
    profilePicUrl:
      (author.avatar as string) ||
      (author.avatarLarger as string) ||
      (author.avatarMedium as string) ||
      "",
    followers: Number(author.fans ?? authorStats.followerCount ?? 0),
    following: Number(author.following ?? authorStats.followingCount ?? 0),
    hearts: Number(author.heart ?? authorStats.heartCount ?? 0),
    videoCount: Number(author.video ?? authorStats.videoCount ?? videos.length),
    isVerified: !!author.verified,
    privateAccount: !!author.privateAccount,
    region: (author.region as string) || null,
    profileUrl: (author.profileUrl as string) || `https://www.tiktok.com/@${(author.name as string) || ""}`,
  };

  // ─── Per-video aggregates ───
  const totalPlays = videos.reduce((s, v) => s + Number(v.playCount ?? 0), 0);
  const totalLikes = videos.reduce((s, v) => s + Number(v.diggCount ?? 0), 0);
  const totalComments = videos.reduce((s, v) => s + Number(v.commentCount ?? 0), 0);
  const totalShares = videos.reduce((s, v) => s + Number(v.shareCount ?? 0), 0);
  const totalSaves = videos.reduce((s, v) => s + Number(v.collectCount ?? 0), 0);
  const n = videos.length || 1;

  const avgPlays = Math.round(totalPlays / n);
  const avgLikes = Math.round(totalLikes / n);
  const avgComments = Math.round(totalComments / n);
  const avgShares = Math.round(totalShares / n);
  const avgSaves = Math.round(totalSaves / n);

  // TikTok engagement convention: (likes + comments + shares) / views
  const engagementRate = totalPlays > 0
    ? Number((((totalLikes + totalComments + totalShares) / totalPlays) * 100).toFixed(2))
    : 0;
  // Followers-based rate for cross-platform comparison
  const followerEngagementRate = profile.followers > 0
    ? Number((((totalLikes + totalComments + totalShares) / n / profile.followers) * 100).toFixed(2))
    : 0;

  // ─── Hashtags ───
  const hashtagMap: Record<string, number> = {};
  for (const v of videos) {
    const tags = (v.hashtags as Array<Record<string, unknown>>) || [];
    for (const t of tags) {
      const name = (t.name as string) || (t.title as string) || "";
      if (!name) continue;
      const tag = `#${name.toLowerCase()}`;
      hashtagMap[tag] = (hashtagMap[tag] || 0) + 1;
    }
    // Fallback: parse from caption if hashtags array missing
    if ((!tags || tags.length === 0)) {
      const text = (v.text as string) || "";
      const matches = text.match(/#[\wÀ-ɏ]+/g) || [];
      for (const m of matches) {
        const tag = m.toLowerCase();
        hashtagMap[tag] = (hashtagMap[tag] || 0) + 1;
      }
    }
  }
  const topHashtags = Object.entries(hashtagMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 25)
    .map(([tag, count]) => ({ tag, count }));

  // ─── Music / sounds ───
  const musicMap: Record<string, { count: number; original: boolean; author: string }> = {};
  for (const v of videos) {
    const m = (v.musicMeta as Record<string, unknown>) || {};
    const name = (m.musicName as string) || "";
    if (!name) continue;
    const original = !!m.musicOriginal;
    const mAuthor = (m.musicAuthor as string) || "";
    if (!musicMap[name]) musicMap[name] = { count: 0, original, author: mAuthor };
    musicMap[name].count += 1;
  }
  const topMusic = Object.entries(musicMap)
    .sort((a, b) => b[1].count - a[1].count)
    .slice(0, 10)
    .map(([name, info]) => ({ name, count: info.count, original: info.original, author: info.author }));

  // ─── Posting cadence ───
  const timestamps = videos
    .map((v) => {
      const iso = v.createTimeISO as string;
      if (iso) return new Date(iso).getTime();
      const unix = Number(v.createTime ?? 0);
      return unix > 0 ? unix * 1000 : NaN;
    })
    .filter((t) => !isNaN(t))
    .sort((a, b) => a - b);

  let postingFrequency = "N/A";
  let postingPattern = "desconhecido";
  let patternDetail = "";

  if (timestamps.length >= 2) {
    const rangeMs = timestamps[timestamps.length - 1] - timestamps[0];
    const rangeDays = rangeMs / (1000 * 60 * 60 * 24);
    const perWeek = rangeDays > 0 ? ((timestamps.length / rangeDays) * 7).toFixed(1) : "0";
    postingFrequency = `${perWeek}x por semana`;

    const dayBuckets: Record<string, number> = {};
    for (const ts of timestamps) {
      const day = new Date(ts).toISOString().slice(0, 10);
      dayBuckets[day] = (dayBuckets[day] || 0) + 1;
    }
    const activeDays = Object.keys(dayBuckets).sort();
    const gaps: number[] = [];
    for (let i = 1; i < activeDays.length; i++) {
      const diff = (new Date(activeDays[i]).getTime() - new Date(activeDays[i - 1]).getTime()) / (1000 * 60 * 60 * 24);
      gaps.push(diff);
    }
    const maxGap = gaps.length > 0 ? Math.max(...gaps) : 0;
    const avgGap = gaps.length > 0 ? gaps.reduce((a, b) => a + b, 0) / gaps.length : 0;

    const burstDays = Object.entries(dayBuckets).filter(([, c]) => c >= 3);
    const postsInBursts = burstDays.reduce((s, [, c]) => s + c, 0);

    if (rangeDays <= 7) {
      postingPattern = "burst";
      patternDetail = `${timestamps.length} videos em ${Math.ceil(rangeDays)} dias`;
    } else if (postsInBursts > timestamps.length * 0.5) {
      postingPattern = "burst";
      patternDetail = `Publica em rajadas. Gap maximo: ${Math.round(maxGap)} dias`;
    } else if (maxGap > 21) {
      postingPattern = "irregular";
      patternDetail = `Intervalos variados. Gap maximo: ${Math.round(maxGap)} dias, medio: ${Math.round(avgGap)} dias`;
    } else {
      postingPattern = "regular";
      patternDetail = `Consistente: ~${perWeek}x por semana`;
    }
  }

  // ─── Day / hour distribution ───
  const dayCount: Record<string, number> = {};
  const hourCount: Record<string, number> = {};
  const dayNames = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
  for (const v of videos) {
    const iso = (v.createTimeISO as string) || "";
    const ts = iso ? new Date(iso) : new Date(Number(v.createTime ?? 0) * 1000);
    if (isNaN(ts.getTime())) continue;
    const day = dayNames[ts.getDay()];
    dayCount[day] = (dayCount[day] || 0) + 1;
    const hour = `${ts.getHours().toString().padStart(2, "0")}:00`;
    hourCount[hour] = (hourCount[hour] || 0) + 1;
  }

  // ─── Duration distribution (TikTok rewards completion rate, so length matters) ───
  const durationBuckets: Record<string, number> = {
    "<15s": 0, "15-30s": 0, "30-60s": 0, "1-3min": 0, "3min+": 0,
  };
  let totalDurationSec = 0;
  let durationSamples = 0;
  for (const v of videos) {
    const meta = (v.videoMeta as Record<string, unknown>) || {};
    const dur = Number(meta.duration ?? 0);
    if (dur <= 0) continue;
    totalDurationSec += dur;
    durationSamples++;
    if (dur < 15) durationBuckets["<15s"]++;
    else if (dur < 30) durationBuckets["15-30s"]++;
    else if (dur < 60) durationBuckets["30-60s"]++;
    else if (dur < 180) durationBuckets["1-3min"]++;
    else durationBuckets["3min+"]++;
  }
  const avgDurationSec = durationSamples > 0 ? Math.round(totalDurationSec / durationSamples) : 0;

  // ─── Per-video summaries (kept compact for the AI prompt) ───
  const videoSummaries = videos.slice(0, 30).map((v) => {
    const meta = (v.videoMeta as Record<string, unknown>) || {};
    const music = (v.musicMeta as Record<string, unknown>) || {};
    const tags = ((v.hashtags as Array<Record<string, unknown>>) || [])
      .map((t) => `#${(t.name as string) || (t.title as string) || ""}`)
      .filter((t) => t.length > 1);
    return {
      id: (v.id as string) || "",
      text: ((v.text as string) || "").substring(0, 300),
      plays: Number(v.playCount ?? 0),
      likes: Number(v.diggCount ?? 0),
      comments: Number(v.commentCount ?? 0),
      shares: Number(v.shareCount ?? 0),
      saves: Number(v.collectCount ?? 0),
      duration: Number(meta.duration ?? 0),
      coverUrl: (meta.coverUrl as string) || (meta.originalCoverUrl as string) || null,
      webVideoUrl: (v.webVideoUrl as string) || null,
      createTime: (v.createTimeISO as string) || null,
      isPinned: !!v.isPinned,
      isAd: !!v.isAd,
      isSponsored: !!v.isSponsored,
      hashtags: tags,
      musicName: (music.musicName as string) || null,
      musicOriginal: !!music.musicOriginal,
    };
  });

  return {
    profile,
    metrics: {
      avgPlays,
      avgLikes,
      avgComments,
      avgShares,
      avgSaves,
      engagementRate,            // (likes+comments+shares)/views — TikTok-native
      followerEngagementRate,    // engagement per post / followers — cross-platform
      postingFrequency,
      postingPattern,
      patternDetail,
      avgDurationSec,
    },
    hashtags: topHashtags,
    music: topMusic,
    dayDistribution: dayCount,
    hourDistribution: hourCount,
    durationDistribution: durationBuckets,
    videos: videoSummaries,
  };
}

// ─── Main handler ──────────────────────────────────────────────────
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
    const anonClient = createClient(
      SUPABASE_URL,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );
    const { data: { user }, error: authError } = await anonClient.auth.getUser();
    if (authError || !user) {
      return jsonResponse({ error: "Não autorizado" }, 401);
    }

    const { username } = await req.json();
    if (!username || typeof username !== "string") {
      return jsonResponse({ error: "Username é obrigatório" }, 400);
    }

    const cleanUsername = username.replace(/^@/, "").trim().toLowerCase();

    const { data: analysis, error: insertError } = await supabase
      .from("tiktok_analyses")
      .insert({
        user_id: user.id,
        tiktok_username: cleanUsername,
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
      console.log(`Scraping TikTok @${cleanUsername}...`);
      const rawVideos = await scrapeTikTokProfile(cleanUsername);
      const profileData = extractProfileData(rawVideos);

      const now = new Date().toISOString();
      await supabase
        .from("tiktok_analyses")
        .update({
          status: "completed",
          scraped_data: {
            raw: rawVideos,
            extracted: profileData,
          },
          completed_at: now,
        })
        .eq("id", analysisId);

      console.log(`Scrape completed for @${cleanUsername} (id: ${analysisId})`);

      return jsonResponse({
        success: true,
        analysis_id: analysisId,
        username: cleanUsername,
        data: profileData,
      });
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : "Erro desconhecido";
      await supabase
        .from("tiktok_analyses")
        .update({
          status: "failed",
          error_message: errorMsg,
        })
        .eq("id", analysisId);

      console.error(`TikTok scrape failed for @${cleanUsername}:`, errorMsg);
      return jsonResponse({ error: errorMsg, analysis_id: analysisId }, 500);
    }
  } catch (error) {
    console.error("Error:", error);
    return jsonResponse(
      { error: error instanceof Error ? error.message : "Internal server error" },
      500
    );
  }
});
