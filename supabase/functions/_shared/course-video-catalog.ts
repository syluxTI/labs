// Catálogo de vídeos: normaliza o que o Panda e o AlpaClass devolvem num
// formato só, para o admin ESCOLHER um vídeo em vez de saber o ID de cor.
//
// Os dois caminhos terminam num vídeo do Panda: o AlpaClass é um CMS de curso
// cujas aulas apontam para `pandavideo_url`. É por isso que o item normalizado
// carrega sempre `video_id` + `workspace` — é o que a plataforma persiste.
//
// A lógica de parse é a mesma de `sync-alpaclass/index.ts` (extractPandaInfo,
// unwrap) e de `src/lib/panda-video.ts`. Aqui ela fica testável: o `unwrap`
// existe porque a API do AlpaClass MUDA DE FORMA entre versões, e o modo de
// falha é devolver zero resultados em silêncio — que numa tela de escolher
// vídeo parece "não tem vídeo nenhum lá", não "quebrou".

export const DEFAULT_PANDA_WORKSPACE = "vz-7b5690ca-b56";

const WORKSPACE_RE = /(?:player|b)-(vz-[a-z0-9]+(?:-[a-z0-9]+)*)\.tv\.pandavideo\.com\.br/i;
const UUID_RE = /[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/i;

export interface CatalogoVideo {
  video_id: string;
  api_id: string | null;
  workspace: string;
  title: string;
  description: string | null;
  duration: string | null;
  thumbnail_url: string | null;
  embed_url: string;
  /** De onde veio, para a UI mostrar a procedência. */
  origem: "panda" | "alpaclass";
  /** Curso/módulo do AlpaClass, quando aplicável. */
  contexto: string | null;
}

/** Agrupador da primeira coluna do seletor: pasta do Panda ou curso do AlpaClass. */
export interface CatalogoGrupo {
  id: string;
  title: string;
  /** Quantidade de vídeos, quando a API informa sem uma segunda chamada. */
  count: number | null;
  /**
   * Status do curso no AlpaClass (`published`, `draft`…). O `sync-alpaclass`
   * ignora o que não está publicado; aqui NÃO filtramos, só marcamos — quem
   * escolhe está pegando um vídeo avulso, e um vídeo dentro de um curso ainda
   * em rascunho continua sendo um vídeo válido. Esconder faria o admin procurar
   * um vídeo que ele sabe que existe e não achar.
   */
  status?: string | null;
}

export function pandaEmbedUrl(videoId: string, workspace = DEFAULT_PANDA_WORKSPACE): string {
  return `https://player-${workspace}.tv.pandavideo.com.br/embed/?v=${videoId}`;
}

export function pandaThumbnailUrl(videoId: string, workspace = DEFAULT_PANDA_WORKSPACE): string {
  return `https://b-${workspace}.tv.pandavideo.com.br/${videoId}/thumbnail.jpg`;
}

/** Extrai id + workspace de uma URL do Panda (ou do UUID cru). */
export function parsePandaUrl(
  url: string | null | undefined,
): { videoId: string; workspace: string } | null {
  if (!url) return null;
  const ws = url.match(WORKSPACE_RE);
  const workspace = ws ? ws[1] : DEFAULT_PANDA_WORKSPACE;
  const query = url.match(/[?&]v=([A-Za-z0-9-]+)/);
  if (query) return { videoId: query[1], workspace };
  const uuid = url.match(UUID_RE);
  if (uuid) return { videoId: uuid[0], workspace };
  return null;
}

export function formatDuration(seconds: unknown): string | null {
  const s = typeof seconds === "number" ? Math.floor(seconds) : null;
  if (s === null || s <= 0) return null;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  return `${m}:${String(sec).padStart(2, "0")}`;
}

/**
 * Desembrulha uma coleção do AlpaClass.
 *
 * A API já foi vista devolvendo `{data:{contents:[…]}}`, `{data:[…]}` e o array
 * pelado. Portado de `sync-alpaclass`, onde a mesma tolerância existe — e onde
 * o comentário registra que ela foi escrita depois de a forma mudar na prática.
 */
// deno-lint-ignore no-explicit-any
export function unwrap<T>(resp: any, key: string): T[] {
  if (Array.isArray(resp)) return resp as T[];
  if (resp?.data) {
    if (Array.isArray(resp.data)) return resp.data as T[];
    if (Array.isArray(resp.data[key])) return resp.data[key] as T[];
  }
  if (Array.isArray(resp?.[key])) return resp[key] as T[];
  return [];
}

// ---------------------------------------------------------------------------
// Panda
// ---------------------------------------------------------------------------

/** Normaliza a lista de pastas do Panda. */
// deno-lint-ignore no-explicit-any
export function normalizarPastasPanda(resp: any): CatalogoGrupo[] {
  const pastas = unwrap<Record<string, unknown>>(resp, "folders");
  return pastas
    .filter((f) => typeof f?.id === "string" || typeof f?.id === "number")
    .map((f) => ({
      id: String(f.id),
      title: (f.name as string) || (f.title as string) || "(sem nome)",
      count:
        typeof f.videos_count === "number"
          ? f.videos_count
          : typeof f.video_count === "number"
            ? (f.video_count as number)
            : null,
    }));
}

/** Normaliza a lista de vídeos de uma pasta do Panda. */
// deno-lint-ignore no-explicit-any
export function normalizarVideosPanda(resp: any): CatalogoVideo[] {
  const videos = unwrap<Record<string, unknown>>(resp, "videos");
  return videos
    .filter((v) => typeof v?.id === "string" && v.id.length > 0)
    .map((v) => {
      const apiId = v.id as string;
      const player = typeof v.video_player === "string" ? (v.video_player as string) : null;
      const doPlayer = parsePandaUrl(player);
      const id = doPlayer?.videoId ??
        (typeof v.video_external_id === "string" && v.video_external_id
          ? (v.video_external_id as string)
          : apiId);
      const workspace = doPlayer?.workspace ?? DEFAULT_PANDA_WORKSPACE;
      return {
        video_id: id,
        api_id: apiId,
        workspace,
        title: (v.title as string) || "(sem título)",
        description: ((v.description as string) || "").trim() || null,
        duration: formatDuration(v.length),
        thumbnail_url:
          (v.thumbnail as string) || (v.preview as string) || pandaThumbnailUrl(id, workspace),
        embed_url: player ?? pandaEmbedUrl(id, workspace),
        origem: "panda" as const,
        contexto: null,
      };
    });
}

export function idDoPlayer(video: Record<string, unknown> | null | undefined): string | null {
  if (!video) return null;
  const player = typeof video.video_player === "string" ? (video.video_player as string) : null;
  const doPlayer = parsePandaUrl(player);
  if (doPlayer) return doPlayer.videoId;
  if (typeof video.video_external_id === "string" && video.video_external_id) {
    return video.video_external_id as string;
  }
  return typeof video.id === "string" && video.id ? (video.id as string) : null;
}

// ---------------------------------------------------------------------------
// AlpaClass
// ---------------------------------------------------------------------------

/** Normaliza a lista de conteúdos (cursos) do AlpaClass. */
// deno-lint-ignore no-explicit-any
export function normalizarConteudosAlpa(resp: any): CatalogoGrupo[] {
  const contents = unwrap<Record<string, unknown>>(resp, "contents");
  return contents
    .filter((c) => c?.id !== undefined && c?.id !== null)
    .map((c) => ({
      id: String(c.id),
      title: (c.name as string) || "(sem nome)",
      count: null,
      status: (c.status as string) ?? null,
    }));
}

/**
 * Achata módulos → aulas do AlpaClass em vídeos.
 *
 * Aula sem vídeo do Panda (aula ao vivo, só HTML) é DESCARTADA em silêncio: ela
 * não pode virar um passo de boas-vindas nem uma videoaula, e listá-la só para
 * a escolha falhar depois seria pior.
 */
// deno-lint-ignore no-explicit-any
export function normalizarAulasAlpa(resp: any): CatalogoVideo[] {
  const modulos = unwrap<Record<string, unknown>>(resp, "modules");
  const out: CatalogoVideo[] = [];

  for (const m of modulos) {
    const nomeModulo = (m?.name as string) || "";
    const aulas = Array.isArray(m?.lessons) ? (m.lessons as Record<string, unknown>[]) : [];
    for (const a of aulas) {
      const video = (a?.video ?? {}) as Record<string, unknown>;
      const url =
        (video.pandavideo_url as string) || (video.url as string) || (a?.video_url as string);
      const info = parsePandaUrl(url);
      if (!info) continue;
      out.push({
        video_id: info.videoId,
        api_id: null,
        workspace: info.workspace,
        title: (a.name as string) || "(sem título)",
        description: ((a.summary as string) || "").trim() || null,
        duration: null, // o AlpaClass não devolve duração na listagem
        thumbnail_url: pandaThumbnailUrl(info.videoId, info.workspace),
        embed_url: pandaEmbedUrl(info.videoId, info.workspace),
        origem: "alpaclass" as const,
        contexto: nomeModulo || null,
      });
    }
  }
  return out;
}
