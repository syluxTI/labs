// Lista o que já está publicado no Panda Video e no AlpaClass, para o admin
// ESCOLHER um vídeo em vez de precisar saber o ID de cor.
//
// Proxy puro das duas APIs, product-agnostic como `get-panda-video`: serve as
// boas-vindas da Academia, o "Adicionar aula" da trilha e o que vier depois. Não
// grava nada — quem grava é a tela que chamou.
//
// Auth: bearer + is_internal_staff, o mesmo critério de `get-panda-video`, que é
// a função irmã desta.
// Sem o `import "jsr:@supabase/functions-js/edge-runtime.d.ts"` que as outras
// functions trazem: ele só existe para tipar o global `EdgeRuntime` (que esta
// não usa) e arrasta uma cadeia de tipos que hoje quebra o `deno check` num
// `npm:openai` não resolvido. Sem ele, esta função é type-checkável de verdade.
// esm.sh, e não `jsr:`: é a convenção do CLAUDE.md, e o specifier do JSR
// arrasta dependências npm que não resolvem aqui — `deno check` morre nelas
// antes de olhar este arquivo.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import {
  normalizarAulasAlpa,
  normalizarConteudosAlpa,
  normalizarPastasPanda,
  normalizarVideosPanda,
  type CatalogoGrupo,
  type CatalogoVideo,
} from "../_shared/course-video-catalog.ts";

const PANDA_API_BASE = "https://api-v2.pandavideo.com.br";
const ALPACLASS_API_BASE = "https://app.alpaclass.com/api/v1";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const PANDA_API_KEY = Deno.env.get("PANDA_API_KEY");
const ALPACLASS_API_KEY = Deno.env.get("ALPACLASS_API_KEY");

/** Teto de páginas por listagem. Sem ele, uma API que ignora o `page` e devolve
 * sempre a primeira faz o worker girar até o wall-clock matá-lo. */
const MAX_PAGINAS = 20;
const PAGE_SIZE = 100;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function pandaFetch(path: string): Promise<unknown> {
  const res = await fetch(`${PANDA_API_BASE}${path}`, {
    headers: { Authorization: PANDA_API_KEY!, Accept: "application/json" },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Panda API ${res.status}: ${body.slice(0, 200)}`);
  }
  return await res.json();
}

async function alpaFetch(path: string): Promise<unknown> {
  const res = await fetch(`${ALPACLASS_API_BASE}${path}`, {
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Bearer ${ALPACLASS_API_KEY}`,
    },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`AlpaClass ${res.status}: ${body.slice(0, 200)}`);
  }
  return await res.json();
}

/** Percorre as páginas de uma listagem do Panda até acabar. */
async function todosOsVideosDaPasta(folderId: string): Promise<CatalogoVideo[]> {
  const out: CatalogoVideo[] = [];
  const vistos = new Set<string>();
  for (let page = 1; page <= MAX_PAGINAS; page++) {
    const resp = await pandaFetch(
      `/videos?folder_id=${encodeURIComponent(folderId)}&limit=${PAGE_SIZE}&page=${page}`,
    );
    const lote = normalizarVideosPanda(resp);
    if (lote.length === 0) break;
    // Dedup por id: se a API ignorar o `page`, o segundo lote repete o primeiro
    // e a lista dobraria em vez de terminar.
    const novos = lote.filter((v) => !vistos.has(v.video_id));
    if (novos.length === 0) break;
    novos.forEach((v) => vistos.add(v.video_id));
    out.push(...novos);
    if (lote.length < PAGE_SIZE) break;
  }
  return out;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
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

    const { source, group_id: groupId } = await req.json().catch(() => ({}));

    if (source !== "panda" && source !== "alpaclass") {
      return json({ error: 'source deve ser "panda" ou "alpaclass".' }, 400);
    }

    // Sem group_id = "me dê os grupos"; com group_id = "me dê os vídeos dele".
    // Duas rotas numa função só porque a autorização e o tratamento de erro são
    // idênticos, e separar renderia duas entradas de config.toml para nada.
    if (source === "panda") {
      if (!PANDA_API_KEY) {
        return json({ error: "PANDA_API_KEY não configurada no Supabase." }, 500);
      }
      if (!groupId) {
        const grupos: CatalogoGrupo[] = normalizarPastasPanda(await pandaFetch("/folders"));
        return json({ source, grupos });
      }
      return json({ source, videos: await todosOsVideosDaPasta(String(groupId)) });
    }

    if (!ALPACLASS_API_KEY) {
      return json({ error: "ALPACLASS_API_KEY não configurada no Supabase." }, 500);
    }
    if (!groupId) {
      const grupos = normalizarConteudosAlpa(await alpaFetch("/contents"));
      return json({ source, grupos });
    }
    const resp = await alpaFetch(`/contents/${encodeURIComponent(String(groupId))}/modules`);
    return json({ source, videos: normalizarAulasAlpa(resp) });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Erro interno." }, 500);
  }
});
