import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { corsHeaders } from "../_shared/cors.ts";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const url = new URL(req.url);
  const imageUrl = url.searchParams.get("url");

  if (!imageUrl) {
    return new Response("Missing url parameter", { status: 400, headers: corsHeaders });
  }

  // Allow Instagram + TikTok + LinkedIn CDN domains
  const allowedSuffixes = [
    ".cdninstagram.com",
    ".fbcdn.net",
    ".tiktokcdn.com",
    ".tiktokcdn-us.com",
    ".tiktokv.com",
    ".byteoversea.com",
    ".licdn.com",
  ];
  try {
    const parsed = new URL(imageUrl);
    const allowed = allowedSuffixes.some((s) => parsed.hostname.endsWith(s));
    if (!allowed) {
      return new Response("Image host not allowed", { status: 403, headers: corsHeaders });
    }
  } catch {
    return new Response("Invalid URL", { status: 400, headers: corsHeaders });
  }

  try {
    const res = await fetch(imageUrl);
    if (!res.ok) {
      return new Response("Failed to fetch image", { status: res.status, headers: corsHeaders });
    }

    const contentType = res.headers.get("content-type") || "image/jpeg";
    const body = await res.arrayBuffer();

    return new Response(body, {
      headers: {
        ...corsHeaders,
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400",
      },
    });
  } catch {
    return new Response("Error fetching image", { status: 500, headers: corsHeaders });
  }
});
