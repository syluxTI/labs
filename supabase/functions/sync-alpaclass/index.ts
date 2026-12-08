import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { resolveSyncTarget } from "../_shared/course-sync-targets.ts";

// Syncs courses (contents), modules and lessons from AlpaClass into the
// trilha_modulos / trilha_aulas tables. AlpaClass wraps every response in
// `{ data: { <resource>: [...] } }` and uses content → module → lesson.
//
// Each AlpaClass content+module pair becomes one trilha_modulo (title
// "Content Name | Module Name"). Each lesson with a Panda video URL becomes
// one trilha_aula. Lessons without video (live class only, html_content
// only) are counted as skipped and not created.
//
// Auth: bearer token, caller must have role 'admin' in shared.user_roles_v2.
// Idempotent — keyed by alpaclass_module_id / alpaclass_lesson_id columns.

const ALPACLASS_API_BASE = "https://app.alpaclass.com/api/v1";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ALPACLASS_API_KEY = Deno.env.get("ALPACLASS_API_KEY");

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

interface AlpaContent {
  id: number;
  name: string;
  summary?: string;
  status?: string;
  image?: string;
  type?: string;
  template?: string;
}
interface AlpaLessonVideo {
  url?: string;
  safevideo_id?: string;
  pandavideo_url?: string;
}
interface AlpaLesson {
  id: number;
  order: number;
  name: string;
  summary?: string;
  video?: AlpaLessonVideo;
  html_content?: string;
  status?: string;
}
interface AlpaModule {
  id: number;
  order: number;
  name: string;
  lessons?: AlpaLesson[];
}

async function alpaFetch<T>(path: string): Promise<T> {
  const res = await fetch(`${ALPACLASS_API_BASE}${path}`, {
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Bearer ${ALPACLASS_API_KEY}`,
    },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`AlpaClass ${res.status} ${path}: ${body.slice(0, 200)}`);
  }
  return await res.json() as T;
}

// AlpaClass wraps responses in {data: {<key>: [...]}}, but a few endpoints
// return bare arrays. Handle every variant defensively so a future API
// change doesn't silently return zero results.
function unwrap<T>(resp: any, key: string): T[] {
  if (Array.isArray(resp)) return resp as T[];
  if (resp?.data) {
    if (Array.isArray(resp.data)) return resp.data as T[];
    if (Array.isArray(resp.data[key])) return resp.data[key] as T[];
  }
  if (Array.isArray(resp?.[key])) return resp[key] as T[];
  return [];
}

function extractPandaInfo(pandaUrl: string | undefined): {
  videoId: string | null;
  embedUrl: string | null;
  thumbnailUrl: string | null;
} {
  if (!pandaUrl) return { videoId: null, embedUrl: null, thumbnailUrl: null };
  const wsMatch = pandaUrl.match(/(?:player|b)-(vz-[a-z0-9]+(?:-[a-z0-9]+)*)\.tv\.pandavideo\.com\.br/i);
  const queryMatch = pandaUrl.match(/[?&]v=([A-Za-z0-9-]+)/);
  const uuidMatch = pandaUrl.match(/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/i);
  const workspace = wsMatch ? wsMatch[1] : "vz-7b5690ca-b56";
  const videoId = queryMatch ? queryMatch[1] : (uuidMatch ? uuidMatch[0] : null);
  if (!videoId) return { videoId: null, embedUrl: pandaUrl, thumbnailUrl: null };
  return {
    videoId,
    embedUrl: `https://player-${workspace}.tv.pandavideo.com.br/embed/?v=${videoId}`,
    thumbnailUrl: `https://b-${workspace}.tv.pandavideo.com.br/${videoId}/thumbnail.jpg`,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    if (!ALPACLASS_API_KEY) {
      return json({ error: "ALPACLASS_API_KEY não configurada no Supabase." }, 500);
    }

    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Não autorizado" }, 401);
    const token = authHeader.replace("Bearer ", "");
    const { data: { user: caller }, error: authError } = await admin.auth.getUser(token);
    if (authError || !caller) return json({ error: "Token inválido" }, 401);

    const { data: isAdmin, error: roleErr } = await admin.rpc("has_role", {
      _user_id: caller.id,
      _role: "admin",
    });
    if (roleErr || !isAdmin) return json({ error: "Acesso negado" }, 403);

    const url = new URL(req.url);
    const dryRun = url.searchParams.get("dry_run") === "true";
    const includeDrafts = url.searchParams.get("include_drafts") === "true";

    // Para onde gravar. Ausente = vanguard, que é o comportamento histórico.
    let cfg;
    try {
      cfg = resolveSyncTarget(url.searchParams.get("target"));
    } catch (e) {
      return json({ error: e instanceof Error ? e.message : String(e) }, 400);
    }

    // On import (non-dry-run) the caller sends the AlpaClass module ids the
    // user ticked in the preview. Only those are synced. An empty/absent list
    // means "nothing selected" — never fall back to syncing everything.
    let selectedModuleIds: Set<number> | null = null;
    if (!dryRun) {
      const body = await req.json().catch(() => null) as
        | { selected_module_ids?: number[] }
        | null;
      const ids = body?.selected_module_ids;
      if (!Array.isArray(ids) || ids.length === 0) {
        return json({ error: "Nenhum módulo selecionado para importar." }, 400);
      }
      selectedModuleIds = new Set(ids.map(Number));
    }

    const contentsResp = await alpaFetch<unknown>("/contents");
    const allContents = unwrap<AlpaContent>(contentsResp, "contents");
    const contents = includeDrafts
      ? allContents
      : allContents.filter((c) => c.status === "published");

    let modulesUpserted = 0;
    let aulasUpserted = 0;
    let aulasSkipped = 0;
    const errors: Array<{ scope: string; error: string }> = [];
    const preview: Array<{ content: string; content_id: number; status?: string; modules: Array<{ id: number; name: string; lessons: number }> }> = [];

    let globalModuleOrder = 1000;

    for (const content of contents) {
      try {
        const modulesResp = await alpaFetch<unknown>(`/contents/${content.id}/modules`);
        const modules = unwrap<AlpaModule>(modulesResp, "modules");

        const contentPreview = {
          content: content.name,
          content_id: content.id,
          status: content.status,
          modules: [] as Array<{ id: number; name: string; lessons: number }>,
        };

        for (const mod of modules) {
          const moduleTitle = cfg.prefixContentName ? `${content.name} | ${mod.name}` : mod.name;
          const lessonCount = mod.lessons?.length ?? 0;
          contentPreview.modules.push({ id: mod.id, name: moduleTitle, lessons: lessonCount });

          if (dryRun) continue;

          // Skip modules the user didn't tick in the preview.
          if (selectedModuleIds && !selectedModuleIds.has(mod.id)) continue;

          const { data: existingModule } = await admin
            .schema(cfg.schema)
            .from(cfg.modulos)
            .select("id")
            .eq("alpaclass_module_id", mod.id)
            .maybeSingle();

          let moduloId: string;
          if (existingModule) {
            moduloId = existingModule.id;
            await admin
              .schema(cfg.schema)
              .from(cfg.modulos)
              .update({
                title: moduleTitle,
                description: content.summary ?? null,
                sort_order: globalModuleOrder + mod.order,
                alpaclass_content_id: content.id,
              })
              .eq("id", moduloId);
          } else {
            const { data: inserted, error: insErr } = await admin
              .schema(cfg.schema)
              .from(cfg.modulos)
              .insert({
                title: moduleTitle,
                description: content.summary ?? null,
                sort_order: globalModuleOrder + mod.order,
                alpaclass_module_id: mod.id,
                alpaclass_content_id: content.id,
              })
              .select("id")
              .single();
            if (insErr || !inserted) {
              errors.push({ scope: `module ${moduleTitle}`, error: insErr?.message ?? "insert failed" });
              continue;
            }
            moduloId = inserted.id;
          }
          modulesUpserted++;

          for (const lesson of mod.lessons ?? []) {
            const pandaUrl = lesson.video?.pandavideo_url;
            if (!pandaUrl) {
              aulasSkipped++;
              continue;
            }
            const { videoId, embedUrl, thumbnailUrl } = extractPandaInfo(pandaUrl);
            if (!videoId || !embedUrl) {
              aulasSkipped++;
              continue;
            }

            const { data: existingLesson } = await admin
              .schema(cfg.schema)
              .from(cfg.aulas)
              .select("id")
              .eq("alpaclass_lesson_id", lesson.id)
              .maybeSingle();

            const lessonRow = {
              [cfg.aulaModuloFk]: moduloId,
              title: lesson.name,
              description: lesson.summary ?? null,
              panda_video_url: embedUrl,
              panda_video_id: videoId,
              thumbnail_url: thumbnailUrl,
              sort_order: lesson.order,
              alpaclass_lesson_id: lesson.id,
            };

            if (existingLesson) {
              const { error: upErr } = await admin
                .schema(cfg.schema)
                .from(cfg.aulas)
                .update(lessonRow)
                .eq("id", existingLesson.id);
              if (upErr) {
                errors.push({ scope: `lesson ${lesson.name}`, error: upErr.message });
                continue;
              }
            } else {
              const { error: insErr } = await admin
                .schema(cfg.schema)
                .from(cfg.aulas)
                .insert(lessonRow);
              if (insErr) {
                errors.push({ scope: `lesson ${lesson.name}`, error: insErr.message });
                continue;
              }
            }
            aulasUpserted++;
          }
        }

        preview.push(contentPreview);
        globalModuleOrder += 100;
      } catch (e) {
        errors.push({
          scope: `content ${content.name}`,
          error: e instanceof Error ? e.message : String(e),
        });
      }
    }

    return json({
      success: true,
      dry_run: dryRun,
      contents_processed: contents.length,
      drafts_skipped: includeDrafts ? 0 : allContents.length - contents.length,
      modules_upserted: dryRun ? 0 : modulesUpserted,
      aulas_upserted: dryRun ? 0 : aulasUpserted,
      aulas_skipped_no_video: aulasSkipped,
      errors,
      preview,
    });
  } catch (error) {
    return json(
      { error: error instanceof Error ? error.message : "Erro interno." },
      500,
    );
  }
});
