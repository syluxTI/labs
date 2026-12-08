import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { formatDuration, idDoPlayer, unwrap } from "../_shared/course-video-catalog.ts";

const PANDA_API_BASE = "https://api-v2.pandavideo.com.br";
const PAGE_SIZE = 100;
const MAX_PAGINAS = 20;

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const PANDA_API_KEY = Deno.env.get("PANDA_API_KEY");

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function pandaFetch(path: string): Promise<Response> {
  return await fetch(`${PANDA_API_BASE}${path}`, {
    headers: { Authorization: PANDA_API_KEY!, Accept: "application/json" },
  });
}

async function buscarPorIdDaApi(videoId: string): Promise<Record<string, unknown> | null | Response> {
  const res = await pandaFetch(`/videos/${encodeURIComponent(videoId)}`);
  if (res.status === 404) return null;
  if (!res.ok) {
    const body = await res.text();
    return json({ error: `Panda API ${res.status}: ${body.slice(0, 200)}` }, 502);
  }
  return (await res.json()) as Record<string, unknown>;
}

async function buscarPorIdDoPlayer(videoId: string): Promise<Record<string, unknown> | null | Response> {
  const vistos = new Set<string>();
  for (let page = 1; page <= MAX_PAGINAS; page++) {
    const res = await pandaFetch(`/videos?limit=${PAGE_SIZE}&page=${page}`);
    if (!res.ok) {
      const body = await res.text();
      return json({ error: `Panda API ${res.status}: ${body.slice(0, 200)}` }, 502);
    }
    const lote = unwrap<Record<string, unknown>>(await res.json(), "videos");
    if (lote.length === 0) break;
    const novos = lote.filter((v) => typeof v.id === "string" && !vistos.has(v.id as string));
    if (novos.length === 0) break;
    for (const v of novos) {
      vistos.add(v.id as string);
      if (idDoPlayer(v) === videoId || v.video_external_id === videoId) return v;
    }
    if (lote.length < PAGE_SIZE) break;
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    if (!PANDA_API_KEY) {
      return json({ error: "PANDA_API_KEY não configurada no Supabase." }, 500);
    }

    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Não autorizado" }, 401);
    const token = authHeader.replace("Bearer ", "");
    const { data: { user: caller }, error: authError } = await admin.auth.getUser(token);
    if (authError || !caller) return json({ error: "Token inválido" }, 401);

    const { data: isStaff, error: roleErr } = await admin.rpc("is_internal_staff", {
      _user_id: caller.id,
    });
    if (roleErr || !isStaff) return json({ error: "Acesso negado" }, 403);

    const { video_id: videoIdBruto } = await req.json().catch(() => ({}));
    if (typeof videoIdBruto !== "string" || !videoIdBruto.trim()) {
      return json({ error: "video_id é obrigatório." }, 400);
    }
    const videoId = videoIdBruto.trim();

    let video = await buscarPorIdDaApi(videoId);
    if (video instanceof Response) return video;
    if (!video) {
      video = await buscarPorIdDoPlayer(videoId);
      if (video instanceof Response) return video;
    }
    if (!video) return json({ error: "Vídeo não encontrado no Panda." }, 404);

    const playerId = idDoPlayer(video) ?? videoId;
    return json({
      title: video.title ?? null,
      duration: formatDuration(video.length),
      duration_seconds: typeof video.length === "number" ? video.length : null,
      thumbnail: video.thumbnail || video.preview || null,
      video_id: playerId,
      api_id: typeof video.id === "string" ? video.id : null,
      embed_url: typeof video.video_player === "string" ? video.video_player : null,
    });
  } catch (error) {
    return json(
      { error: error instanceof Error ? error.message : "Erro interno." },
      500,
    );
  }
});
