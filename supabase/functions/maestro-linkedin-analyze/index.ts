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

// ─── Normalize LinkedIn URL ───────────────────────────────────────
function normalizeLinkedInUrl(input: string): string {
  let url = input.trim();

  // Handle bare username: "joao-silva" or "in/joao-silva"
  if (!url.includes("linkedin.com")) {
    const clean = url.replace(/^\/?(in\/)?/, "");
    url = `https://www.linkedin.com/in/${clean}`;
  }

  // Ensure protocol
  if (!/^https?:\/\//i.test(url)) {
    url = `https://${url}`;
  }

  // Validate it's a LinkedIn URL
  const parsed = new URL(url);
  if (!parsed.hostname.includes("linkedin.com")) {
    throw new Error("URL nao e do LinkedIn");
  }

  // Remove trailing slash and query params for consistency
  return url.replace(/\/+$/, "").split("?")[0];
}

// ─── Apify: scrape LinkedIn profile ───────────────────────────────
async function scrapeLinkedInProfile(profileUrl: string) {
  // Use harvestapi LinkedIn Profile Scraper (no cookies required, 5.4M+ runs)
  const res = await fetch(
    "https://api.apify.com/v2/acts/harvestapi~linkedin-profile-scraper/run-sync-get-dataset-items?timeout=60",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${APIFY_API_TOKEN}`,
      },
      body: JSON.stringify({
        profileUrls: [profileUrl],
        startUrls: [{ url: profileUrl }],
        urls: [profileUrl],
      }),
    }
  );

  console.log("Apify response status:", res.status);

  const rawText = await res.text();
  console.log("Apify raw response (first 1000 chars):", rawText.substring(0, 1000));

  if (!res.ok) {
    throw new Error(`Apify error (${res.status}): ${rawText}`);
  }

  const data = JSON.parse(rawText);
  console.log("Apify response type:", typeof data, "isArray:", Array.isArray(data), "length:", Array.isArray(data) ? data.length : "N/A");

  if (Array.isArray(data) && data.length > 0) {
    console.log("First item keys:", Object.keys(data[0]).join(", "));
    return data[0];
  }

  // Some actors return a single object instead of array
  if (data && typeof data === "object" && !Array.isArray(data) && Object.keys(data).length > 2) {
    return data;
  }

  throw new Error(`Perfil nao encontrado. Apify retornou: ${rawText.substring(0, 200)}`);
}

// ─── Extract structured profile data ──────────────────────────────
function extractProfileData(raw: Record<string, unknown>) {
  // Log raw keys for debugging field mapping
  console.log("Raw profile keys:", Object.keys(raw).join(", "));

  const experiences = (raw.experience as Array<Record<string, unknown>>)
    || (raw.experiences as Array<Record<string, unknown>>)
    || (raw.positions as Array<Record<string, unknown>>)
    || [];
  const education = (raw.education as Array<Record<string, unknown>>)
    || (raw.educations as Array<Record<string, unknown>>)
    || [];
  const skills = (raw.skills as Array<Record<string, unknown>>)
    || [];
  // Handle skills as string array (some actors return ["skill1", "skill2"])
  const skillsRaw = raw.skills;
  const isStringSkills = Array.isArray(skillsRaw) && skillsRaw.length > 0 && typeof skillsRaw[0] === "string";

  const certifications = (raw.certifications as Array<Record<string, unknown>>)
    || (raw.licenses as Array<Record<string, unknown>>)
    || [];
  const languages = (raw.languages as Array<Record<string, unknown>>) || [];

  // Profile completeness score (simple heuristic)
  let completenessItems = 0;
  const completenessTotal = 8;
  if (raw.headline) completenessItems++;
  if (raw.summary || raw.about) completenessItems++;
  if ((raw.profilePicture || raw.profilePicUrl || raw.avatar)) completenessItems++;
  if (experiences.length > 0) completenessItems++;
  if (education.length > 0) completenessItems++;
  if (skills.length > 0) completenessItems++;
  if ((raw.location || raw.locationName)) completenessItems++;
  if (certifications.length > 0) completenessItems++;

  const completenessPercent = Math.round((completenessItems / completenessTotal) * 100);

  // Extract experience details — handle nested objects for company/title
  const experienceSummaries = experiences.slice(0, 10).map((exp) => {
    const companyObj = exp.company as Record<string, unknown> | string | undefined;
    const companyName = typeof companyObj === "string"
      ? companyObj
      : (companyObj?.name as string) || (companyObj?.companyName as string) || (exp.companyName as string) || "";
    return {
      title: (exp.title as string) || (exp.role as string) || (exp.position as string) || "",
      company: companyName,
      description: ((exp.description as string) || "").substring(0, 500),
      duration: (exp.duration as string) || (exp.timePeriod as string) || (exp.dateRange as string) || "",
      location: typeof exp.location === "string" ? exp.location : ((exp.location as any)?.linkedinText || ""),
      current: !!(exp.current || exp.isCurrent),
    };
  });

  // Extract education — handle nested school object
  const educationSummaries = education.slice(0, 5).map((edu) => {
    const schoolObj = edu.school as Record<string, unknown> | string | undefined;
    const schoolName = typeof schoolObj === "string"
      ? schoolObj
      : (schoolObj?.name as string) || (edu.schoolName as string) || "";
    return {
      school: schoolName,
      degree: (edu.degree as string) || (edu.degreeName as string) || "",
      field: (edu.fieldOfStudy as string) || (edu.field as string) || "",
      duration: (edu.duration as string) || (edu.timePeriod as string) || (edu.dateRange as string) || "",
    };
  });

  // Extract skills (names only) — handle both object and string arrays
  const skillNames = isStringSkills
    ? (skillsRaw as string[]).slice(0, 30)
    : (skills as Array<Record<string, unknown>>)
        .slice(0, 30)
        .map((s) => (s.name as string) || (s.skill as string) || (s.title as string) || "")
        .filter((s) => s.length > 0);

  // Extract certifications
  const certSummaries = certifications.slice(0, 10).map((cert) => ({
    name: (cert.name as string) || "",
    authority: (cert.authority as string) || (cert.issuingOrganization as string) || "",
  }));

  // Extract languages
  const languageList = languages
    .slice(0, 10)
    .map((l) => ({
      name: (l.name as string) || (l.language as string) || "",
      proficiency: (l.proficiency as string) || "",
    }))
    .filter((l) => l.name.length > 0);

  // Resolve nested fields — some actors return objects instead of strings
  function resolveString(val: unknown): string {
    if (typeof val === "string") return val;
    if (val && typeof val === "object") {
      const obj = val as Record<string, unknown>;
      // Try common nested patterns
      return (obj.url as string) || (obj.text as string) || (obj.linkedinText as string)
        || (obj.raw as string) || (obj.name as string) || "";
    }
    return "";
  }

  function resolveNumber(val: unknown): number {
    if (typeof val === "number") return val;
    if (typeof val === "string") return parseInt(val, 10) || 0;
    if (val && typeof val === "object") {
      const obj = val as Record<string, unknown>;
      return (obj.count as number) || (obj.total as number) || 0;
    }
    return 0;
  }

  const profilePicVal = raw.profilePicture || raw.profilePicUrl || raw.avatar || raw.profilePhoto;
  const profilePicUrl = resolveString(profilePicVal);
  const locationVal = raw.locationName || raw.location;
  const locationStr = resolveString(locationVal);
  const bgVal = raw.coverPicture || raw.backgroundImage || raw.backgroundPicUrl || raw.coverPhoto;
  const bgUrl = resolveString(bgVal);

  return {
    profile: {
      name: (raw.fullName as string) || (raw.name as string) || (raw.firstName ? `${raw.firstName} ${raw.lastName || ""}`.trim() : "") || "",
      headline: (raw.headline as string) || "",
      about: (raw.summary as string) || (raw.about as string) || "",
      location: locationStr,
      profilePicUrl,
      backgroundUrl: bgUrl,
      connections: resolveNumber(raw.connectionsCount || raw.connections),
      followers: resolveNumber(raw.followersCount || raw.followers),
      profileUrl: (raw.linkedInUrl as string) || (raw.url as string) || (raw.profileUrl as string) || (raw.publicIdentifier ? `https://www.linkedin.com/in/${raw.publicIdentifier}` : ""),
      isOpenToWork: !!(raw.isOpenToWork),
      isHiring: !!(raw.isHiring),
    },
    completeness: {
      percent: completenessPercent,
      hasHeadline: !!raw.headline,
      hasAbout: !!(raw.summary || raw.about),
      hasProfilePic: !!profilePicUrl,
      hasExperience: experiences.length > 0,
      hasEducation: education.length > 0,
      hasSkills: skills.length > 0,
      hasLocation: !!(raw.location || raw.locationName),
      hasCertifications: certifications.length > 0,
    },
    experience: experienceSummaries,
    education: educationSummaries,
    skills: skillNames,
    certifications: certSummaries,
    languages: languageList,
    stats: {
      experienceCount: experiences.length,
      educationCount: education.length,
      skillsCount: skills.length,
      certificationsCount: certifications.length,
      languagesCount: languages.length,
    },
  };
}

// ─── Main handler ────────────────────────────────────────────���─────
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
      return jsonResponse({ error: "Nao autorizado" }, 401);
    }

    const { url: inputUrl } = await req.json();
    if (!inputUrl || typeof inputUrl !== "string") {
      return jsonResponse({ error: "URL do LinkedIn e obrigatoria" }, 400);
    }

    let normalizedUrl: string;
    try {
      normalizedUrl = normalizeLinkedInUrl(inputUrl);
    } catch (err) {
      return jsonResponse({ error: err instanceof Error ? err.message : "URL invalida" }, 400);
    }

    // Create analysis record
    const { data: analysis, error: insertError } = await supabase
      .from("linkedin_analyses")
      .insert({
        user_id: user.id,
        linkedin_url: normalizedUrl,
        status: "processing",
      })
      .select("id")
      .single();

    if (insertError || !analysis) {
      console.error("Insert error:", insertError);
      return jsonResponse({ error: "Erro ao criar analise" }, 500);
    }

    const analysisId = analysis.id;

    try {
      // 1. Scrape via Apify
      console.log(`Scraping LinkedIn: ${normalizedUrl}...`);
      const rawProfile = await scrapeLinkedInProfile(normalizedUrl);

      // 2. Extract structured data
      const profileData = extractProfileData(rawProfile);

      // 3. Save results
      const now = new Date().toISOString();
      await supabase
        .from("linkedin_analyses")
        .update({
          status: "completed",
          scraped_data: {
            raw: rawProfile,
            extracted: profileData,
          },
          completed_at: now,
        })
        .eq("id", analysisId);

      console.log(`LinkedIn scrape completed for ${normalizedUrl} (id: ${analysisId})`);

      return jsonResponse({
        success: true,
        analysis_id: analysisId,
        url: normalizedUrl,
        data: profileData,
      });
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : "Erro desconhecido";
      await supabase
        .from("linkedin_analyses")
        .update({
          status: "failed",
          error_message: errorMsg,
        })
        .eq("id", analysisId);

      console.error(`LinkedIn scrape failed for ${normalizedUrl}:`, errorMsg);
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
