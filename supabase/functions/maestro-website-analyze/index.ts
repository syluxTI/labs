import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// ─── URL normalization ─────���──────────────────────────────────────
function normalizeUrl(input: string): string {
  let url = input.trim();
  if (!/^https?:\/\//i.test(url)) {
    url = `https://${url}`;
  }
  // Validate
  new URL(url);
  return url;
}

// ─── HTML extraction helpers ────────��─────────────────────────────
function extractTag(html: string, regex: RegExp): string {
  const match = html.match(regex);
  return match ? match[1].trim() : "";
}

function extractAllMatches(html: string, regex: RegExp): string[] {
  const results: string[] = [];
  let match;
  while ((match = regex.exec(html)) !== null) {
    const text = match[1].trim();
    if (text) results.push(text);
  }
  return results;
}

function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

// ─── Extract structured data from HTML ────────────────────────────
function extractWebsiteData(html: string, url: string) {
  const parsedUrl = new URL(url);
  const domain = parsedUrl.hostname;

  // Site metadata
  const title = decodeHtmlEntities(
    extractTag(html, /<title[^>]*>([\s\S]*?)<\/title>/i)
  );
  const metaDescription = decodeHtmlEntities(
    extractTag(html, /<meta[^>]*name=["']description["'][^>]*content=["']([^"']*?)["']/i) ||
    extractTag(html, /<meta[^>]*content=["']([^"']*?)["'][^>]*name=["']description["']/i)
  );
  const ogTitle = decodeHtmlEntities(
    extractTag(html, /<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']*?)["']/i) ||
    extractTag(html, /<meta[^>]*content=["']([^"']*?)["'][^>]*property=["']og:title["']/i)
  ) || null;
  const ogDescription = decodeHtmlEntities(
    extractTag(html, /<meta[^>]*property=["']og:description["'][^>]*content=["']([^"']*?)["']/i) ||
    extractTag(html, /<meta[^>]*content=["']([^"']*?)["'][^>]*property=["']og:description["']/i)
  ) || null;
  const ogImage =
    extractTag(html, /<meta[^>]*property=["']og:image["'][^>]*content=["']([^"']*?)["']/i) ||
    extractTag(html, /<meta[^>]*content=["']([^"']*?)["'][^>]*property=["']og:image["']/i) ||
    null;
  const favicon =
    extractTag(html, /<link[^>]*rel=["'](?:shortcut )?icon["'][^>]*href=["']([^"']*?)["']/i) ||
    null;
  const language =
    extractTag(html, /<html[^>]*lang=["']([^"']*?)["']/i) || null;

  // Headings
  const headings: Record<string, string[]> = { h1: [], h2: [], h3: [], h4: [], h5: [], h6: [] };
  for (const level of ["h1", "h2", "h3", "h4", "h5", "h6"]) {
    const regex = new RegExp(`<${level}[^>]*>([\\s\\S]*?)<\\/${level}>`, "gi");
    headings[level] = extractAllMatches(html, regex)
      .map((h) => decodeHtmlEntities(stripTags(h)))
      .filter((h) => h.length > 0)
      .slice(0, 20);
  }

  // Main text content — strip scripts, styles, nav, footer, header, aside
  let bodyHtml = html;
  // Extract body if present
  const bodyMatch = bodyHtml.match(/<body[^>]*>([\s\S]*)<\/body>/i);
  if (bodyMatch) bodyHtml = bodyMatch[1];
  // Remove non-content elements
  bodyHtml = bodyHtml
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<nav[\s\S]*?<\/nav>/gi, "")
    .replace(/<footer[\s\S]*?<\/footer>/gi, "")
    .replace(/<header[\s\S]*?<\/header>/gi, "")
    .replace(/<aside[\s\S]*?<\/aside>/gi, "")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "");

  const mainText = decodeHtmlEntities(stripTags(bodyHtml)).substring(0, 5000);
  const words = mainText.split(/\s+/).filter((w) => w.length > 0);
  const wordCount = words.length;
  // Count paragraphs from original HTML
  const paragraphCount = (html.match(/<p[\s >]/gi) || []).length;

  // Links
  const linkRegex = /<a[^>]*href=["']([^"']*?)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let internalCount = 0;
  let externalCount = 0;
  const ctaLinks: Array<{ text: string; href: string }> = [];
  let linkMatch;
  while ((linkMatch = linkRegex.exec(html)) !== null) {
    const href = linkMatch[1];
    const text = decodeHtmlEntities(stripTags(linkMatch[2])).substring(0, 100);
    if (!href || href.startsWith("#") || href.startsWith("javascript:")) continue;

    try {
      const linkUrl = new URL(href, url);
      if (linkUrl.hostname === domain) {
        internalCount++;
      } else {
        externalCount++;
      }
    } catch {
      internalCount++; // relative links
    }

    // Detect CTA links
    if (text && isCta(text)) {
      ctaLinks.push({ text, href: href.substring(0, 200) });
    }
  }

  // Images
  const imgRegex = /<img[^>]*>/gi;
  let totalImages = 0;
  let withAlt = 0;
  let withoutAlt = 0;
  const altTexts: string[] = [];
  let imgMatch;
  while ((imgMatch = imgRegex.exec(html)) !== null) {
    totalImages++;
    const altMatch = imgMatch[0].match(/alt=["']([^"']*?)["']/i);
    if (altMatch && altMatch[1].trim()) {
      withAlt++;
      altTexts.push(decodeHtmlEntities(altMatch[1].trim()).substring(0, 100));
    } else {
      withoutAlt++;
    }
  }

  // CTA buttons
  const buttonRegex = /<button[^>]*>([\s\S]*?)<\/button>/gi;
  const buttons: Array<{ text: string }> = [];
  let btnMatch;
  while ((btnMatch = buttonRegex.exec(html)) !== null) {
    const text = decodeHtmlEntities(stripTags(btnMatch[1])).substring(0, 100);
    if (text && text.length > 1) {
      buttons.push({ text });
    }
  }

  // Also detect input[type=submit]
  const submitRegex = /<input[^>]*type=["']submit["'][^>]*value=["']([^"']*?)["']/gi;
  let submitMatch;
  while ((submitMatch = submitRegex.exec(html)) !== null) {
    const text = decodeHtmlEntities(submitMatch[1]).substring(0, 100);
    if (text) buttons.push({ text });
  }

  // Forms count
  const formsCount = (html.match(/<form[\s >]/gi) || []).length;

  // CTA phrases detection
  const allButtonTexts = [...buttons.map((b) => b.text), ...ctaLinks.map((l) => l.text)];
  const ctaPhrases = allButtonTexts.filter((t) => isCta(t));

  // Social proof detection
  const lowerHtml = html.toLowerCase();
  const hasTestimonials =
    lowerHtml.includes("depoimento") ||
    lowerHtml.includes("testimonial") ||
    lowerHtml.includes("o que dizem") ||
    lowerHtml.includes("nossos clientes dizem") ||
    lowerHtml.includes("avalia") ||
    lowerHtml.includes("review");
  const hasClientLogos =
    lowerHtml.includes("nossos clientes") ||
    lowerHtml.includes("empresas que confiam") ||
    lowerHtml.includes("parceiros") ||
    lowerHtml.includes("client") ||
    lowerHtml.includes("trusted by");

  // Find numbers/statistics patterns
  const numbersFound: string[] = [];
  const numberPatterns = mainText.match(
    /\d{1,3}(?:\.\d{3})*\+?\s*(?:clientes|empresas|projetos|anos|paises|usuarios|alunos|parceiros|cases|horas)/gi
  ) || [];
  for (const n of numberPatterns.slice(0, 10)) {
    numbersFound.push(n.trim());
  }
  // Also match percentage patterns
  const pctPatterns = mainText.match(/\d+%\s*(?:de\s+)?\w+/gi) || [];
  for (const p of pctPatterns.slice(0, 5)) {
    numbersFound.push(p.trim());
  }

  // Structured data (JSON-LD)
  let structuredData: Record<string, unknown>[] | null = null;
  const jsonLdRegex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  const jsonLdBlocks: Record<string, unknown>[] = [];
  let jsonLdMatch;
  while ((jsonLdMatch = jsonLdRegex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(jsonLdMatch[1]);
      jsonLdBlocks.push(parsed);
    } catch { /* skip invalid */ }
  }
  if (jsonLdBlocks.length > 0) structuredData = jsonLdBlocks;

  return {
    site: {
      url,
      domain,
      title,
      metaDescription,
      ogTitle,
      ogDescription,
      ogImage,
      favicon,
      language,
    },
    headings,
    content: {
      mainText,
      wordCount,
      paragraphCount,
    },
    links: {
      internalCount,
      externalCount,
      ctaLinks: ctaLinks.slice(0, 20),
    },
    images: {
      totalCount: totalImages,
      withAlt,
      withoutAlt,
      altTexts: altTexts.slice(0, 30),
    },
    ctas: {
      buttons: buttons.slice(0, 20),
      forms: formsCount,
      ctaPhrases: [...new Set(ctaPhrases)].slice(0, 15),
    },
    socialProof: {
      hasTestimonials,
      hasClientLogos,
      numbersFound: [...new Set(numbersFound)],
    },
    structuredData,
  };
}

// ─── CTA keyword detection (PT-BR + EN) ──────────────────────────
function isCta(text: string): boolean {
  const lower = text.toLowerCase().trim();
  const ctaKeywords = [
    "comprar", "compre", "adquirir", "agendar", "agende",
    "contato", "fale conosco", "entre em contato", "falar com",
    "saiba mais", "saber mais", "conhecer", "conheca",
    "comecar", "comece", "iniciar", "inicie",
    "garantir", "garanta", "aproveitar", "aproveite",
    "experimentar", "experimente", "teste gratis", "trial",
    "orcamento", "solicitar", "solicite", "pedir",
    "cadastrar", "cadastre", "inscrever", "inscreva",
    "baixar", "baixe", "download",
    "assinar", "assine", "contratar", "contrate",
    "reservar", "reserve", "matricular",
    "buy", "get started", "sign up", "subscribe", "contact",
    "try", "learn more", "start", "request",
  ];
  return ctaKeywords.some((kw) => lower.includes(kw));
}

// ─── Main handler ──────────────────────────────────────────────────
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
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
      return jsonResponse({ error: "URL e obrigatoria" }, 400);
    }

    let normalizedUrl: string;
    try {
      normalizedUrl = normalizeUrl(inputUrl);
    } catch {
      return jsonResponse({ error: "URL invalida" }, 400);
    }

    // Create analysis record
    const { data: analysis, error: insertError } = await supabase
      .from("website_analyses")
      .insert({
        user_id: user.id,
        website_url: normalizedUrl,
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
      // Fetch the website
      console.log(`Fetching ${normalizedUrl}...`);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);

      const response = await fetch(normalizedUrl, {
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; BRLVanguard/1.0; +https://brlvanguard.com)",
          "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8",
        },
        redirect: "follow",
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (!response.ok) {
        throw new Error(`Site retornou status ${response.status}`);
      }

      const contentType = response.headers.get("content-type") || "";
      if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
        throw new Error("URL nao aponta para uma pagina HTML");
      }

      const html = await response.text();

      if (html.length < 100) {
        throw new Error("Pagina retornou conteudo muito curto — pode ser um site protegido ou SPA sem SSR");
      }

      // Extract structured data
      const websiteData = extractWebsiteData(html, normalizedUrl);

      // Check if content was actually extracted
      if (websiteData.content.wordCount < 10) {
        throw new Error(
          "Nao foi possivel extrair conteudo textual suficiente. O site pode usar renderizacao JavaScript (SPA) sem conteudo server-side."
        );
      }

      // Save results (truncate raw HTML for storage)
      const now = new Date().toISOString();
      await supabase
        .from("website_analyses")
        .update({
          status: "completed",
          scraped_data: {
            raw: html.substring(0, 100_000),
            extracted: websiteData,
          },
          completed_at: now,
        })
        .eq("id", analysisId);

      console.log(`Scrape completed for ${normalizedUrl} (id: ${analysisId})`);

      return jsonResponse({
        success: true,
        analysis_id: analysisId,
        url: normalizedUrl,
        data: websiteData,
      });
    } catch (error) {
      const errorMsg = error instanceof Error
        ? error.name === "AbortError"
          ? "Timeout: o site demorou mais de 15 segundos para responder"
          : error.message
        : "Erro desconhecido";

      await supabase
        .from("website_analyses")
        .update({
          status: "failed",
          error_message: errorMsg,
        })
        .eq("id", analysisId);

      console.error(`Scrape failed for ${normalizedUrl}:`, errorMsg);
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
