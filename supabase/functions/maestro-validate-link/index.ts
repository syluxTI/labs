import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { corsHeaders } from "../_shared/cors.ts";

// Validates URL fields captured by the Maestro enrollment form BEFORE the
// downstream analyzers pick them up. Instagram and LinkedIn block direct
// fetches from Deno, so those go through the same Apify actors used by the
// maestro-*-analyze functions. Website and Google Business respond normally
// to HTTP probes.
//
// Along with the verdict, we extract a lightweight `preview` payload
// (image, title, subtitle, meta chips) so the enrollment UI can render a
// little confirmation card under the field.
//
// Verdicts:
//   valid   — platform confirmed the profile/page exists
//   invalid — platform said no (404 / empty dataset / known error marker)
//   unknown — format passes, but we couldn't confirm (bot block, rate limit,
//             actor error). UI shows this as a warning, not a hard error.

const APIFY_API_TOKEN = Deno.env.get("APIFY_API_TOKEN");

const APIFY_INSTAGRAM_ACTOR = "apify~instagram-profile-scraper";
const APIFY_LINKEDIN_PROFILE_ACTOR = "harvestapi~linkedin-profile-scraper";
const APIFY_LINKEDIN_COMPANY_ACTOR = "harvestapi~linkedin-company";

type Kind =
  | "website"
  | "google_business"
  | "instagram"
  | "linkedin_personal"
  | "linkedin_company";

type Verdict = "valid" | "invalid" | "unknown";

interface LinkPreview {
  image_url?: string | null;
  title?: string | null;
  subtitle?: string | null;
  // Short label/value pairs — followers, posts, etc.
  meta?: Array<{ label: string; value: string }>;
}

interface CheckResult {
  status: Verdict;
  normalized: string | null;
  reason: string | null;
  http_status: number | null;
  preview?: LinkPreview | null;
}

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function result(
  status: Verdict,
  normalized: string | null,
  reason: string | null,
  httpStatus: number | null = null,
  preview: LinkPreview | null = null,
): CheckResult {
  return { status, normalized, reason, http_status: httpStatus, preview };
}

function parseUrl(raw: string): URL | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    return new URL(withScheme);
  } catch {
    return null;
  }
}

function firstString(o: Record<string, unknown>, keys: string[]): string | null {
  for (const k of keys) {
    const v = o[k];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return null;
}

function firstNumber(o: Record<string, unknown>, keys: string[]): number | null {
  for (const k of keys) {
    const v = o[k];
    if (typeof v === "number" && Number.isFinite(v)) return v;
    if (typeof v === "string" && v.trim()) {
      const n = Number(v);
      if (Number.isFinite(n)) return n;
    }
  }
  return null;
}

function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1)}k`;
  return String(Math.round(n));
}

// ────────── Apify runner ──────────

async function runApifySync(
  actor: string,
  input: Record<string, unknown>,
  timeoutSeconds: number,
): Promise<{ items: Array<Record<string, unknown>>; error: string | null; httpStatus: number | null }> {
  if (!APIFY_API_TOKEN) {
    return { items: [], error: "APIFY_API_TOKEN not configured", httpStatus: null };
  }
  // Hard client-side cap: never wait longer than (Apify's own timeout + 5s
  // buffer for response transit). Without this AbortController the fetch
  // waits indefinitely when Apify hangs, the browser eventually times out
  // its supabase.functions.invoke() call, and the user sees "Failed to
  // send a request to the Edge Function" — even though the function is
  // actually just stuck waiting on Apify.
  const ctrl = new AbortController();
  const hardCapMs = (timeoutSeconds + 5) * 1000;
  const timer = setTimeout(() => ctrl.abort(), hardCapMs);
  try {
    const url = `https://api.apify.com/v2/acts/${actor}/run-sync-get-dataset-items?timeout=${timeoutSeconds}`;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${APIFY_API_TOKEN}`,
      },
      body: JSON.stringify(input),
      signal: ctrl.signal,
    });
    if (!res.ok) {
      const body = await res.text();
      return {
        items: [],
        error: `apify ${actor} ${res.status}: ${body.slice(0, 200)}`,
        httpStatus: res.status,
      };
    }
    const raw = await res.text();
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      return {
        items: [],
        error: `apify ${actor} returned non-JSON (first 200 chars: ${raw.slice(0, 200)})`,
        httpStatus: res.status,
      };
    }
    // Some actors return a single object instead of an array wrapping one item.
    const items = Array.isArray(data)
      ? (data as Array<Record<string, unknown>>)
      : data && typeof data === "object"
        ? [data as Record<string, unknown>]
        : [];
    return { items, error: null, httpStatus: res.status };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    return {
      items: [],
      error: isAbort ? `apify ${actor} timed out after ${hardCapMs}ms` : (err instanceof Error ? err.message : String(err)),
      httpStatus: null,
    };
  } finally {
    clearTimeout(timer);
  }
}

// ────────── HTTP probe (returns a slice of the body for parsing) ──────────

async function httpProbe(
  url: string,
  timeoutMs = 7000,
  readBytes = 32_768,
): Promise<{ status: number | null; body: string | null; finalUrl: string | null; error: string | null }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: ctrl.signal,
      headers: {
        "User-Agent": UA,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8",
      },
    });
    const reader = res.body?.getReader();
    let text = "";
    if (reader) {
      const dec = new TextDecoder();
      let read = 0;
      while (read < readBytes) {
        const { value, done } = await reader.read();
        if (done) break;
        text += dec.decode(value, { stream: true });
        read += value.byteLength;
      }
      try {
        await reader.cancel();
      } catch {
        /* noop */
      }
    }
    return { status: res.status, body: text, finalUrl: res.url || url, error: null };
  } catch (err) {
    return {
      status: null,
      body: null,
      finalUrl: null,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    clearTimeout(timer);
  }
}

// Instagram and LinkedIn CDNs block browser hotlinking (referrer/signed-URL
// checks). Fetch the image server-side and return a data URL so the browser
// doesn't have to talk to the CDN at all.
async function fetchImageAsDataUrl(
  url: string,
  maxBytes = 300_000,
  timeoutMs = 5000,
): Promise<string | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      redirect: "follow",
      headers: {
        "User-Agent": UA,
        "Accept": "image/avif,image/webp,image/jpeg,image/*;q=0.8,*/*;q=0.5",
      },
    });
    if (!res.ok) return null;
    const ctype = (res.headers.get("content-type") ?? "").toLowerCase();
    if (!ctype.startsWith("image/")) return null;
    const buf = await res.arrayBuffer();
    if (buf.byteLength === 0 || buf.byteLength > maxBytes) return null;
    const bytes = new Uint8Array(buf);
    // Base64 encode in chunks to avoid stack overflow on large inputs.
    let bin = "";
    const CHUNK = 0x8000;
    for (let i = 0; i < bytes.length; i += CHUNK) {
      bin += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + CHUNK)));
    }
    return `data:${ctype};base64,${btoa(bin)}`;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function classifyHttp(httpStatus: number | null, error: string | null): Verdict {
  if (httpStatus != null) {
    if (httpStatus >= 200 && httpStatus < 400) return "valid";
    if (httpStatus === 404 || httpStatus === 410) return "invalid";
    return "unknown";
  }
  if (error && /(timeout|aborted)/i.test(error)) return "invalid";
  if (error && /(ENOTFOUND|EAI_AGAIN|dns|resolve)/i.test(error)) return "invalid";
  return "unknown";
}

// ────────── HTML meta extraction (website) ──────────

function stripTags(s: string): string {
  return s
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function decodeHtmlEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)));
}

function extractMeta(html: string, ...names: string[]): string | null {
  for (const name of names) {
    const re = new RegExp(
      `<meta[^>]+(?:name|property)=["']${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["'][^>]*content=["']([^"']+)["']`,
      "i",
    );
    const m = html.match(re);
    if (m?.[1]) return decodeHtmlEntities(m[1]).trim();
    const re2 = new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+(?:name|property)=["']${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["']`,
      "i",
    );
    const m2 = html.match(re2);
    if (m2?.[1]) return decodeHtmlEntities(m2[1]).trim();
  }
  return null;
}

function absUrl(maybeUrl: string | null, base: string): string | null {
  if (!maybeUrl) return null;
  try {
    return new URL(maybeUrl, base).toString();
  } catch {
    return null;
  }
}

function buildWebsitePreview(html: string, pageUrl: string): LinkPreview {
  const titleTag = html.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1];
  const ogTitle = extractMeta(html, "og:title", "twitter:title");
  const title = decodeHtmlEntities((ogTitle ?? titleTag ?? "").trim()) || null;

  const desc = extractMeta(html, "og:description", "twitter:description", "description");
  const subtitle = desc ? (desc.length > 140 ? desc.slice(0, 137) + "…" : desc) : null;

  const ogImage = extractMeta(html, "og:image", "twitter:image");
  let image = absUrl(ogImage, pageUrl);
  if (!image) {
    const favMatch = html.match(
      /<link[^>]+rel=["'](?:icon|shortcut icon|apple-touch-icon)["'][^>]*href=["']([^"']+)["']/i,
    );
    image = absUrl(favMatch?.[1] ?? null, pageUrl);
  }
  return {
    image_url: image,
    title,
    subtitle: subtitle || stripTags(titleTag ?? "") || null,
  };
}

// ────────── website ──────────

async function checkWebsite(raw: string): Promise<CheckResult> {
  const u = parseUrl(raw);
  if (!u) return result("invalid", null, "URL em formato inválido.");
  if (!/^https?:$/.test(u.protocol))
    return result("invalid", null, "Use http:// ou https://.");
  const { status, body, finalUrl, error } = await httpProbe(u.toString());
  const verdict = classifyHttp(status, error);
  const reason =
    verdict === "invalid"
      ? status === 404
        ? "Site não encontrado (404)."
        : "Não foi possível acessar o site."
      : verdict === "unknown"
        ? "Site parece existir, mas não foi possível confirmar."
        : null;
  const preview =
    verdict === "valid" && body
      ? buildWebsitePreview(body, finalUrl ?? u.toString())
      : null;
  return result(verdict, finalUrl ?? u.toString(), reason, status, preview);
}

// ────────── google_business ──────────

const GOOGLE_HOSTS = [
  "g.page",
  "maps.app.goo.gl",
  "goo.gl",
  "maps.google.com",
  "www.google.com",
  "google.com",
  "share.google",
];

async function checkGoogleBusiness(raw: string): Promise<CheckResult> {
  const u = parseUrl(raw);
  if (!u) return result("invalid", null, "URL em formato inválido.");
  const host = u.hostname.toLowerCase();
  const isGoogle = GOOGLE_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  if (!isGoogle)
    return result("invalid", null, "Esperado um domínio do Google (maps.google.com, g.page, etc.).");
  const { status, body, finalUrl, error } = await httpProbe(u.toString());
  const verdict = classifyHttp(status, error);
  const reason =
    verdict === "invalid"
      ? "Ficha do Google não encontrada."
      : verdict === "unknown"
        ? "A página do Google respondeu, mas não conseguimos confirmar 100%."
        : null;
  // Try to pluck place name from HTML meta; Google pages usually expose og:title.
  let preview: LinkPreview | null = null;
  if (verdict === "valid" && body) {
    const title = extractMeta(body, "og:title") ?? null;
    const desc = extractMeta(body, "og:description", "description");
    const image = absUrl(extractMeta(body, "og:image"), finalUrl ?? u.toString());
    preview = {
      image_url: image,
      title: title?.replace(/ - Google (Maps|Pesquisa)$/i, "") ?? "Ficha no Google",
      subtitle: desc ? (desc.length > 120 ? desc.slice(0, 117) + "…" : desc) : null,
    };
  }
  return result(verdict, finalUrl ?? u.toString(), reason, status, preview);
}

// ────────── instagram (via Apify) ──────────

const IG_HANDLE_RE = /^[a-zA-Z0-9._]{1,30}$/;
const IG_RESERVED = new Set([
  "explore", "reels", "p", "stories", "tv", "accounts", "direct", "about",
]);

function extractIgHandle(raw: string): string | null {
  let s = raw.trim();
  if (!s) return null;
  if (s.startsWith("@")) s = s.slice(1);
  const u = parseUrl(s);
  if (u && /(^|\.)instagram\.com$/i.test(u.hostname)) {
    s = u.pathname.split("/").filter(Boolean)[0] ?? "";
  }
  s = s.replace(/\/+$/, "");
  if (!s) return null;
  if (!IG_HANDLE_RE.test(s)) return null;
  if (IG_RESERVED.has(s.toLowerCase())) return null;
  return s.toLowerCase();
}

function buildInstagramPreview(handle: string, raw: Record<string, unknown>): LinkPreview {
  const fullName = firstString(raw, ["fullName", "full_name", "name"]);
  const bio = firstString(raw, ["biography", "bio"]);
  const image = firstString(raw, ["profilePicUrlHD", "profilePicUrl", "profile_pic_url", "profile_pic_url_hd"]);
  const followers = firstNumber(raw, ["followersCount", "followers", "edge_followed_by.count"]);
  const posts = firstNumber(raw, ["postsCount", "posts", "mediaCount"]);
  const verified = Boolean(raw["verified"] || raw["isVerified"]);

  const meta: Array<{ label: string; value: string }> = [];
  if (followers != null) meta.push({ label: "seguidores", value: formatCount(followers) });
  if (posts != null) meta.push({ label: "posts", value: formatCount(posts) });
  if (verified) meta.push({ label: "Instagram", value: "verificado" });

  return {
    image_url: image,
    title: fullName ?? `@${handle}`,
    subtitle: bio ? (bio.length > 140 ? bio.slice(0, 137) + "…" : bio) : `@${handle}`,
    meta,
  };
}

async function checkInstagram(raw: string): Promise<CheckResult> {
  const handle = extractIgHandle(raw);
  if (!handle)
    return result(
      "invalid",
      null,
      "Handle do Instagram inválido (use apenas letras, números, ponto ou underline).",
    );
  const normalized = `https://www.instagram.com/${handle}/`;
  const { items, error, httpStatus } = await runApifySync(
    APIFY_INSTAGRAM_ACTOR,
    { usernames: [handle] },
    60,
  );
  if (error) {
    return result("unknown", normalized, "Não foi possível verificar o Instagram agora.", httpStatus);
  }
  if (items.length === 0) {
    return result("invalid", normalized, "Perfil do Instagram não encontrado.", httpStatus);
  }
  const first = items[0];
  if (first?.error && typeof first.error === "string") {
    return result("invalid", normalized, `Instagram: ${String(first.error).slice(0, 120)}`, httpStatus);
  }
  const preview = buildInstagramPreview(handle, first);
  if (preview.image_url) {
    const dataUrl = await fetchImageAsDataUrl(preview.image_url);
    if (dataUrl) preview.image_url = dataUrl;
  }
  return result("valid", normalized, null, httpStatus, preview);
}

// ────────── linkedin (via Apify) ──────────

type LinkedInParse =
  | { ok: true; normalized: string }
  | { ok: false; reason: "format" | "wrong_kind"; foundKind?: "in" | "company" | "school" | "other" };

function parseLinkedIn(raw: string, expected: "in" | "company"): LinkedInParse {
  let s = raw.trim();
  if (!s) return { ok: false, reason: "format" };
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return { ok: false, reason: "format" };
  }
  if (!/(^|\.)linkedin\.com$/i.test(u.hostname)) return { ok: false, reason: "format" };
  const segs = u.pathname.split("/").filter(Boolean);
  if (segs.length < 2) return { ok: false, reason: "format" };
  const kindSeg = segs[0].toLowerCase();
  if (kindSeg !== expected) {
    const foundKind: LinkedInParse["foundKind"] =
      kindSeg === "in" || kindSeg === "company" || kindSeg === "school" ? kindSeg : "other";
    return { ok: false, reason: "wrong_kind", foundKind };
  }
  const slug = segs[1].toLowerCase();
  if (!/^[a-z0-9\-_.%]{1,120}$/.test(slug)) return { ok: false, reason: "format" };
  return { ok: true, normalized: `https://www.linkedin.com/${expected}/${slug}/` };
}

function pickLinkedInImage(raw: Record<string, unknown>): string | null {
  const candidates: unknown[] = [
    raw.profilePicture,
    raw.profilePicUrl,
    raw.profile_pic_url,
    raw.avatar,
    raw.pictureUrl,
    raw.picture,
    raw.logo,
    raw.logoUrl,
  ];
  for (const c of candidates) {
    if (typeof c === "string" && /^https?:\/\//i.test(c)) return c;
    if (c && typeof c === "object") {
      const obj = c as Record<string, unknown>;
      const url = firstString(obj, ["displayImageUrl", "url", "contentUrl", "image", "src"]);
      if (url) return url;
    }
  }
  return null;
}

function buildLinkedInPersonalPreview(raw: Record<string, unknown>): LinkPreview {
  const firstName = firstString(raw, ["firstName", "first_name"]);
  const lastName = firstString(raw, ["lastName", "last_name"]);
  const fullName =
    firstString(raw, ["fullName", "full_name", "name"]) ??
    [firstName, lastName].filter(Boolean).join(" ") ??
    null;
  const headline = firstString(raw, ["headline", "occupation", "title"]);
  const location = firstString(raw, ["location", "locationName", "geoLocation"]);
  const followers = firstNumber(raw, ["followers", "followersCount", "followerCount", "numConnections"]);
  const image = pickLinkedInImage(raw);

  const meta: Array<{ label: string; value: string }> = [];
  if (followers != null) meta.push({ label: "conexões/seguidores", value: formatCount(followers) });
  if (location) meta.push({ label: "local", value: location });

  return {
    image_url: image,
    title: fullName || "Perfil LinkedIn",
    subtitle: headline ?? null,
    meta,
  };
}

function buildLinkedInCompanyPreview(raw: Record<string, unknown>): LinkPreview {
  const name = firstString(raw, ["name", "companyName", "title"]);
  const tagline = firstString(raw, ["tagline", "description", "about", "summary"]);
  const industry = firstString(raw, ["industry", "industryName", "sector"]);
  const employees = firstNumber(raw, ["employeeCount", "employeesCount", "staffCount"]);
  const followers = firstNumber(raw, ["followers", "followersCount", "followerCount"]);
  const image = pickLinkedInImage(raw);

  const meta: Array<{ label: string; value: string }> = [];
  if (industry) meta.push({ label: "setor", value: industry });
  if (employees != null) meta.push({ label: "funcionários", value: formatCount(employees) });
  if (followers != null) meta.push({ label: "seguidores", value: formatCount(followers) });

  return {
    image_url: image,
    title: name || "Empresa no LinkedIn",
    subtitle: tagline ? (tagline.length > 140 ? tagline.slice(0, 137) + "…" : tagline) : null,
    meta,
  };
}

async function checkLinkedInPersonal(raw: string): Promise<CheckResult> {
  const parsed = parseLinkedIn(raw, "in");
  if (!parsed.ok) {
    if (parsed.reason === "wrong_kind" && parsed.foundKind === "company") {
      return result(
        "invalid",
        null,
        "Isso é uma página de empresa. Aqui precisa do seu perfil pessoal (linkedin.com/in/...).",
      );
    }
    if (parsed.reason === "wrong_kind" && parsed.foundKind === "school") {
      return result(
        "invalid",
        null,
        "Isso é uma página de instituição. Use seu perfil pessoal (linkedin.com/in/...).",
      );
    }
    return result("invalid", null, "URL inválida. Use https://www.linkedin.com/in/seu-perfil.");
  }
  const normalized = parsed.normalized;
  const { items, error, httpStatus } = await runApifySync(
    APIFY_LINKEDIN_PROFILE_ACTOR,
    { profileUrls: [normalized], startUrls: [{ url: normalized }], urls: [normalized] },
    75,
  );
  if (error) {
    return result(
      "unknown",
      normalized,
      "LinkedIn não confirmou a existência do perfil; formato OK.",
      httpStatus,
    );
  }
  if (items.length === 0) {
    // Scraper flakes often — treat as soft warning, not hard invalid.
    return result(
      "unknown",
      normalized,
      "Formato OK. O LinkedIn não confirmou o perfil agora (talvez esteja privado ou o scraper falhou).",
      httpStatus,
    );
  }
  const first = items[0];
  if (first?.error && typeof first.error === "string") {
    return result("invalid", normalized, `LinkedIn: ${String(first.error).slice(0, 120)}`, httpStatus);
  }
  const preview = buildLinkedInPersonalPreview(first);
  if (preview.image_url) {
    const dataUrl = await fetchImageAsDataUrl(preview.image_url);
    if (dataUrl) preview.image_url = dataUrl;
  }
  return result("valid", normalized, null, httpStatus, preview);
}

async function checkLinkedInCompany(raw: string): Promise<CheckResult> {
  const parsed = parseLinkedIn(raw, "company");
  if (!parsed.ok) {
    if (parsed.reason === "wrong_kind" && parsed.foundKind === "in") {
      return result(
        "invalid",
        null,
        "Isso é um perfil pessoal. Aqui precisa da página da empresa (linkedin.com/company/...).",
      );
    }
    if (parsed.reason === "wrong_kind" && parsed.foundKind === "school") {
      return result(
        "invalid",
        null,
        "Isso é uma página de instituição. Use a página de empresa (linkedin.com/company/...).",
      );
    }
    return result("invalid", null, "URL inválida. Use https://www.linkedin.com/company/sua-empresa.");
  }
  const normalized = parsed.normalized;
  // The harvestapi actor accepts several input shapes depending on how the
  // run is triggered — pass all of them so one-off requests don't miss.
  const { items, error, httpStatus } = await runApifySync(
    APIFY_LINKEDIN_COMPANY_ACTOR,
    {
      urls: [normalized],
      companyUrls: [normalized],
      startUrls: [{ url: normalized }],
      companies: [normalized],
      queries: [normalized],
    },
    75,
  );
  if (error) {
    return result(
      "unknown",
      normalized,
      "LinkedIn não confirmou a existência da empresa; formato OK.",
      httpStatus,
    );
  }
  if (items.length === 0) {
    return result(
      "unknown",
      normalized,
      "Formato OK. O LinkedIn não confirmou a empresa agora (tente novamente).",
      httpStatus,
    );
  }
  const first = items[0];
  if (first?.error && typeof first.error === "string") {
    return result(
      "unknown",
      normalized,
      `LinkedIn: ${String(first.error).slice(0, 120)}`,
      httpStatus,
    );
  }
  const preview = buildLinkedInCompanyPreview(first);
  if (preview.image_url) {
    const dataUrl = await fetchImageAsDataUrl(preview.image_url);
    if (dataUrl) preview.image_url = dataUrl;
  }
  return result("valid", normalized, null, httpStatus, preview);
}

// ────────── dispatch ──────────

async function check(kind: Kind, value: string): Promise<CheckResult> {
  switch (kind) {
    case "website":
      return checkWebsite(value);
    case "google_business":
      return checkGoogleBusiness(value);
    case "instagram":
      return checkInstagram(value);
    case "linkedin_personal":
      return checkLinkedInPersonal(value);
    case "linkedin_company":
      return checkLinkedInCompany(value);
    default:
      return result("invalid", null, "Tipo desconhecido.");
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const body = await req.json().catch(() => ({}));
    const kind = body?.kind as Kind | undefined;
    const value = typeof body?.value === "string" ? body.value : "";
    if (!kind) return json({ error: "Missing kind" }, 400);
    if (!value.trim()) return json({ error: "Missing value" }, 400);
    const out = await check(kind, value);
    return json(out);
  } catch (err) {
    console.error("maestro-validate-link unhandled", err);
    return json({ error: "Erro interno." }, 500);
  }
});
