import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { resolveSyncTarget } from "../_shared/course-sync-targets.ts";

// Syncs videos from Panda Video into trilha_aulas.
//
// For every trilha_modulo that has a panda_folder_id, fetches the videos in
// that Panda folder and upserts them into trilha_aulas keyed by
// panda_video_id. New videos are inserted, existing ones have their title /
// description / duration / thumbnail refreshed. Videos that no longer exist
// in the Panda folder are left in place (we don't auto-delete).
//
// Auth: bearer token, caller must have role 'admin' in shared.user_roles_v2.

const PANDA_API_BASE = "https://api-v2.pandavideo.com.br";
const PANDA_PLAYER_HOST = "player-vz-7b5690ca-b56.tv.pandavideo.com.br";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const PANDA_API_KEY = Deno.env.get("PANDA_API_KEY");

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function formatDuration(seconds: unknown): string | null {
  const s = typeof seconds === "number" ? Math.floor(seconds) : null;
  if (s === null || s <= 0) return null;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  return `${m}:${String(sec).padStart(2, "0")}`;
}

interface PandaVideo {
  id: string;
  video_external_id?: string;
  video_player?: string;
  title: string;
  description?: string;
  length?: number;
  thumbnail?: string;
  preview?: string;
}

function idDoPlayer(v: PandaVideo): string {
  const doPlayer = v.video_player?.match(/[?&]v=([A-Za-z0-9-]+)/);
  if (doPlayer) return doPlayer[1];
  return v.video_external_id || v.id;
}

async function fetchFolderVideos(folderId: string): Promise<PandaVideo[]> {
  const out: PandaVideo[] = [];
  let page = 1;
  const pageSize = 100;

  while (true) {
    const url = `${PANDA_API_BASE}/videos?folder_id=${encodeURIComponent(folderId)}&limit=${pageSize}&page=${page}`;
    const res = await fetch(url, {
      headers: {
        Authorization: PANDA_API_KEY!,
        Accept: "application/json",
      },
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Panda API ${res.status} for folder ${folderId}: ${body.slice(0, 200)}`);
    }
    const data = await res.json();
    // Panda responses have been seen as either { videos: [...] } or a bare
    // array. Handle both.
    const videos: PandaVideo[] = Array.isArray(data)
      ? data
      : Array.isArray(data?.videos)
        ? data.videos
        : [];
    if (videos.length === 0) break;
    out.push(...videos);
    if (videos.length < pageSize) break;
    page += 1;
    if (page > 50) break; // hard safety cap
  }
  return out;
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

    // 1. Authenticate the caller.
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Não autorizado" }, 401);
    const token = authHeader.replace("Bearer ", "");
    const { data: { user: caller }, error: authError } = await admin.auth.getUser(token);
    if (authError || !caller) return json({ error: "Token inválido" }, 401);

    // 2. Authorize: admin only.
    const { data: isAdmin, error: roleErr } = await admin.rpc("has_role", {
      _user_id: caller.id,
      _role: "admin",
    });
    if (roleErr || !isAdmin) return json({ error: "Acesso negado" }, 403);

    // 2b. Para onde gravar. Ausente = vanguard (comportamento histórico).
    let cfg;
    try {
      cfg = resolveSyncTarget(new URL(req.url).searchParams.get("target"));
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : String(e) }, 400);
    }

    // 3. Load every modulo that has a Panda folder mapped.
    const { data: modulos, error: modErr } = await admin
      .schema(cfg.schema)
      .from(cfg.modulos)
      .select("id, title, panda_folder_id")
      .not("panda_folder_id", "is", null);

    if (modErr) return json({ error: `Erro ao carregar módulos: ${modErr.message}` }, 500);

    if (!modulos || modulos.length === 0) {
      return json({
        success: true,
        message: "Nenhum módulo com panda_folder_id configurado.",
        modulos_synced: 0,
        aulas_added: 0,
        aulas_updated: 0,
        errors: [],
      });
    }

    let aulasAdded = 0;
    let aulasUpdated = 0;
    const errors: Array<{ modulo: string; error: string }> = [];

    // 4. For each modulo, pull its folder's videos and upsert.
    for (const modulo of modulos) {
      try {
        const videos = await fetchFolderVideos(modulo.panda_folder_id!);

        // Find which IDs already exist in *this module* — for add vs update counting.
        const ids = videos.map((v) => idDoPlayer(v)).filter(Boolean);
        const existingIds = new Set<string>();
        if (ids.length > 0) {
          const { data: existing } = await admin
            .schema(cfg.schema)
            .from(cfg.aulas)
            .select("panda_video_id")
            .eq(cfg.aulaModuloFk, modulo.id)
            .in("panda_video_id", ids);
          for (const row of existing ?? []) {
            if (row.panda_video_id) existingIds.add(row.panda_video_id);
          }
        }

        const rows = videos.map((v, idx) => {
          const videoId = idDoPlayer(v);
          return {
            [cfg.aulaModuloFk]: modulo.id,
            panda_video_id: videoId,
            title: v.title || "Sem título",
            description: v.description ?? null,
            duration: formatDuration(v.length),
            panda_video_url: v.video_player || `https://${PANDA_PLAYER_HOST}/embed/?v=${videoId}`,
            thumbnail_url: v.thumbnail || v.preview || null,
            sort_order: idx,
          };
        });

        const novas = rows.filter((r) => !existingIds.has(r.panda_video_id));
        const existentes = rows.filter((r) => existingIds.has(r.panda_video_id));

        let falhou = false;
        for (const row of existentes) {
          const { [cfg.aulaModuloFk]: _fk, panda_video_id: _vid, ...campos } = row;
          const { error: updErr } = await admin
            .schema(cfg.schema)
            .from(cfg.aulas)
            .update(campos)
            .eq(cfg.aulaModuloFk, modulo.id)
            .eq("panda_video_id", row.panda_video_id);
          if (updErr) {
            errors.push({ modulo: modulo.title, error: updErr.message });
            falhou = true;
            break;
          }
        }
        if (falhou) continue;

        if (novas.length > 0) {
          const { error: insErr } = await admin
            .schema(cfg.schema)
            .from(cfg.aulas)
            .insert(novas);
          if (insErr) {
            errors.push({ modulo: modulo.title, error: insErr.message });
            continue;
          }
        }

        for (const v of videos) {
          if (existingIds.has(idDoPlayer(v))) aulasUpdated += 1;
          else aulasAdded += 1;
        }
      } catch (e) {
        errors.push({ modulo: modulo.title, error: e instanceof Error ? e.message : String(e) });
      }
    }

    return json({
      success: true,
      modulos_synced: modulos.length,
      aulas_added: aulasAdded,
      aulas_updated: aulasUpdated,
      errors,
    });
  } catch (error) {
    return json(
      { error: error instanceof Error ? error.message : "Erro interno." },
      500,
    );
  }
});
