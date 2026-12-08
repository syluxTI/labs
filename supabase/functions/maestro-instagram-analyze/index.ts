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

// ─── Apify: scrape Instagram profile + posts ──────────────────────
// Uses instagram-scraper (not profile-scraper) to get controllable post count
async function scrapeInstagramProfile(username: string) {
  const cleanUsername = username.replace(/^@/, "").trim().toLowerCase();

  // First: get profile data via profile-scraper (bio, followers, etc)
  const profileRes = await fetch(
    "https://api.apify.com/v2/acts/apify~instagram-profile-scraper/run-sync-get-dataset-items",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${APIFY_API_TOKEN}`,
      },
      body: JSON.stringify({ usernames: [cleanUsername] }),
    }
  );

  if (!profileRes.ok) {
    const errorText = await profileRes.text();
    throw new Error(`Apify profile error (${profileRes.status}): ${errorText}`);
  }

  const profileData = await profileRes.json();
  if (!Array.isArray(profileData) || profileData.length === 0) {
    throw new Error("Perfil nao encontrado ou e privado");
  }

  const profile = profileData[0];

  // Second: get last 20 posts via instagram-scraper (supports resultsLimit)
  const postsRes = await fetch(
    "https://api.apify.com/v2/acts/apify~instagram-scraper/run-sync-get-dataset-items",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${APIFY_API_TOKEN}`,
      },
      body: JSON.stringify({
        directUrls: [`https://www.instagram.com/${cleanUsername}/`],
        resultsType: "posts",
        resultsLimit: 20,
      }),
    }
  );

  if (!postsRes.ok) {
    // If posts scraper fails, fall back to profile-scraper's latestPosts
    console.warn("Posts scraper failed, using profile-scraper latestPosts");
    return profile;
  }

  const postsData = await postsRes.json();

  // Merge: use profile data but replace latestPosts with the fuller set
  if (Array.isArray(postsData) && postsData.length > 0) {
    profile.latestPosts = postsData;
    console.log(`Got ${postsData.length} posts from instagram-scraper`);
  }

  return profile;
}

// ─── Extract structured data from Apify response ──────────────────
function extractProfileData(raw: Record<string, unknown>) {
  const posts = (raw.latestPosts as Array<Record<string, unknown>>) || [];

  const totalLikes = posts.reduce((sum, p) => sum + ((p.likesCount as number) || 0), 0);
  const totalComments = posts.reduce((sum, p) => sum + ((p.commentsCount as number) || 0), 0);
  const postCount = posts.length || 1;

  const avgLikes = Math.round(totalLikes / postCount);
  const avgComments = Math.round(totalComments / postCount);
  const followers = (raw.followersCount as number) || 1;
  const engagementRate = Number((((totalLikes + totalComments) / postCount / followers) * 100).toFixed(2));

  // Extract hashtags from all posts
  const hashtagMap: Record<string, number> = {};
  for (const post of posts) {
    const caption = (post.caption as string) || "";
    const tags = caption.match(/#[\w\u00C0-\u024F]+/g) || [];
    for (const tag of tags) {
      const lower = tag.toLowerCase();
      hashtagMap[lower] = (hashtagMap[lower] || 0) + 1;
    }
  }
  const topHashtags = Object.entries(hashtagMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20)
    .map(([tag, count]) => ({ tag, count }));

  // Posting frequency & pattern analysis
  const timestamps = posts
    .map((p) => new Date(p.timestamp as string).getTime())
    .filter((t) => !isNaN(t))
    .sort((a, b) => a - b);

  let postingFrequency = "N/A";
  let postingPattern = "desconhecido"; // regular | burst | irregular | inactive
  let patternDetail = "";

  if (timestamps.length >= 2) {
    const rangeMs = timestamps[timestamps.length - 1] - timestamps[0];
    const rangeDays = rangeMs / (1000 * 60 * 60 * 24);
    const perWeek = rangeDays > 0 ? ((timestamps.length / rangeDays) * 7).toFixed(1) : "0";
    postingFrequency = `${perWeek}x por semana`;

    // Detect gaps: group posts by day
    const dayBuckets: Record<string, number> = {};
    for (const ts of timestamps) {
      const day = new Date(ts).toISOString().slice(0, 10);
      dayBuckets[day] = (dayBuckets[day] || 0) + 1;
    }
    const activeDays = Object.keys(dayBuckets).sort();
    const totalDays = activeDays.length;

    // Calculate gaps between active days
    const gaps: number[] = [];
    for (let i = 1; i < activeDays.length; i++) {
      const diff = (new Date(activeDays[i]).getTime() - new Date(activeDays[i - 1]).getTime()) / (1000 * 60 * 60 * 24);
      gaps.push(diff);
    }
    const maxGap = gaps.length > 0 ? Math.max(...gaps) : 0;
    const avgGap = gaps.length > 0 ? gaps.reduce((a, b) => a + b, 0) / gaps.length : 0;

    // Find burst days (3+ posts in one day)
    const burstDays = Object.entries(dayBuckets).filter(([, count]) => count >= 3);
    const postsInBursts = burstDays.reduce((sum, [, count]) => sum + count, 0);

    // Classify pattern
    if (rangeDays <= 7) {
      postingPattern = "burst";
      patternDetail = `${timestamps.length} posts em ${Math.ceil(rangeDays)} dias`;
    } else if (postsInBursts > timestamps.length * 0.5) {
      postingPattern = "burst";
      const burstInfo = burstDays.map(([day, count]) => `${count} em ${new Date(day).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}`).join(", ");
      patternDetail = `Publica em rajadas: ${burstInfo}. Gap maximo: ${Math.round(maxGap)} dias`;
    } else if (maxGap > 21) {
      postingPattern = "irregular";
      patternDetail = `Intervalos variados. Gap maximo: ${Math.round(maxGap)} dias, medio: ${Math.round(avgGap)} dias`;
    } else {
      postingPattern = "regular";
      patternDetail = `Consistente: ~${perWeek}x por semana`;
    }
  }

  // Day/time distribution
  const dayCount: Record<string, number> = {};
  const hourCount: Record<string, number> = {};
  const typeCount: Record<string, number> = {};
  for (const post of posts) {
    const ts = new Date(post.timestamp as string);
    if (!isNaN(ts.getTime())) {
      const dayNames = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"];
      const day = dayNames[ts.getDay()];
      dayCount[day] = (dayCount[day] || 0) + 1;
      const hour = `${ts.getHours().toString().padStart(2, "0")}:00`;
      hourCount[hour] = (hourCount[hour] || 0) + 1;
    }
    const type = (post.type as string) || "Image";
    typeCount[type] = (typeCount[type] || 0) + 1;
  }

  // Post details
  const postSummaries = posts.slice(0, 25).map((p) => ({
    type: (p.type as string) || "Image",
    productType: (p.productType as string) || null,
    caption: ((p.caption as string) || "").substring(0, 300),
    likes: (p.likesCount as number) || 0,
    comments: (p.commentsCount as number) || 0,
    views: (p.videoViewCount as number) || null,
    isPinned: (p.isPinned as boolean) || false,
    timestamp: p.timestamp,
    hashtags: ((p.caption as string) || "").match(/#[\w\u00C0-\u024F]+/g) || [],
    url: (p.url as string) || (p.shortCode ? `https://www.instagram.com/p/${p.shortCode}/` : null),
    displayUrl: (p.displayUrl as string) || null,
  }));

  return {
    profile: {
      username: raw.username,
      fullName: raw.fullName || raw.username,
      biography: raw.biography || "",
      profilePicUrl: raw.profilePicUrl || raw.profilePicUrlHD || "",
      followers: raw.followersCount,
      following: raw.followsCount,
      postsCount: raw.postsCount,
      isVerified: raw.verified || false,
      isBusinessAccount: raw.isBusinessAccount || false,
      externalUrl: raw.externalUrl || null,
      categoryName: raw.categoryName || null,
    },
    metrics: {
      avgLikes,
      avgComments,
      engagementRate,
      postingFrequency,
      postingPattern,
      patternDetail,
    },
    hashtags: topHashtags,
    dayDistribution: dayCount,
    hourDistribution: hourCount,
    typeDistribution: typeCount,
    posts: postSummaries,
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

    // Authenticate user
    const authHeader = req.headers.get("authorization");
    if (!authHeader) {
      return jsonResponse({ error: "Authorization header required" }, 401);
    }

    // Service-role client for the maestro schema
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      db: { schema: "maestro" },
    });
    // Anon client to verify the user's JWT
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

    // Create analysis record
    const { data: analysis, error: insertError } = await supabase
      .from("instagram_analyses")
      .insert({
        user_id: user.id,
        instagram_username: cleanUsername,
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
      // 1. Scrape via Apify
      console.log(`Scraping @${cleanUsername}...`);
      const rawProfile = await scrapeInstagramProfile(cleanUsername);

      // 2. Extract structured data
      const profileData = extractProfileData(rawProfile);

      // 3. Save results (scraped_data only — AI analysis done separately)
      const now = new Date().toISOString();
      await supabase
        .from("instagram_analyses")
        .update({
          status: "completed",
          scraped_data: {
            raw: rawProfile,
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
        .from("instagram_analyses")
        .update({
          status: "failed",
          error_message: errorMsg,
        })
        .eq("id", analysisId);

      console.error(`Scrape failed for @${cleanUsername}:`, errorMsg);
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
