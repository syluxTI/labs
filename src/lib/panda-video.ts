/**
 * Parsing de URLs/IDs do Panda Video.
 *
 * Esta lógica existia duplicada em `src/pages/admin/AdminTrilhas.tsx` e em
 * `supabase/functions/sync-alpaclass/index.ts` (como `extractPandaInfo`). Com a
 * Academia do Gestor reusando o mesmo import de vídeo, seriam três cópias — daí
 * a extração. A cópia da edge function é Deno e não importa de `src/`, mas as
 * regex são as mesmas e devem ser mantidas em sincronia.
 */

/** Workspace padrão da BRL no Panda, usado quando a entrada é só o ID do vídeo. */
export const DEFAULT_PANDA_WORKSPACE = "vz-7b5690ca-b56";

const UUID_RE = /[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}/i;
const WORKSPACE_RE = /(?:player|b)-(vz-[a-z0-9]+(?:-[a-z0-9]+)*)\.tv\.pandavideo\.com\.br/i;

export interface PandaVideoInfo {
  videoId: string;
  workspace: string;
  /** true quando o workspace veio da URL; false quando caiu no default. */
  workspaceFromInput: boolean;
}

/**
 * Aceita a URL de embed, a URL do player, ou o UUID cru do vídeo.
 * Retorna null quando não há um ID reconhecível na entrada.
 */
export function parsePandaInput(input: string): PandaVideoInfo | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const wsMatch = trimmed.match(WORKSPACE_RE);
  const workspace = wsMatch ? wsMatch[1] : DEFAULT_PANDA_WORKSPACE;
  const workspaceFromInput = !!wsMatch;

  const queryMatch = trimmed.match(/[?&]v=([A-Za-z0-9-]+)/);
  if (queryMatch) return { videoId: queryMatch[1], workspace, workspaceFromInput };

  const uuidMatch = trimmed.match(UUID_RE);
  if (uuidMatch) return { videoId: uuidMatch[0], workspace, workspaceFromInput };

  return null;
}

/** URL de embed do player para um vídeo. */
export function pandaEmbedUrl(videoId: string, workspace = DEFAULT_PANDA_WORKSPACE): string {
  return `https://player-${workspace}.tv.pandavideo.com.br/embed/?v=${videoId}`;
}

/** Thumbnail servida pelo CDN do Panda. */
export function pandaThumbnailUrl(videoId: string, workspace = DEFAULT_PANDA_WORKSPACE): string {
  return `https://b-${workspace}.tv.pandavideo.com.br/${videoId}/thumbnail.jpg`;
}

/**
 * A URL de embed com a retomada automática do Panda DESLIGADA.
 *
 * O player do Panda guarda sozinho, no localStorage do domínio dele, onde cada
 * vídeo parou, e reabre a aula naquele ponto — comportamento "continue de onde
 * parou", ligado por padrão. Numa página de vendas isso é bom; numa aula com
 * Perguntas por minutagem é o contrário: o aluno que voltava a uma aula salva
 * aos 6min recebia a pergunta dos 2:00 na cara antes de o vídeo aparecer,
 * porque para o gatilho o ponto "já tinha passado" sem ele ter assistido nada.
 *
 * `saveProgress=false` é o parâmetro do próprio player que desliga isso: o
 * vídeo abre sempre do zero. A normalização é feita AQUI, na hora de tocar, e
 * não no que está gravado em `panda_video_url`, para valer também para as aulas
 * cadastradas antes desta mudança — e para o admin continuar colando a URL que
 * o Panda dá, sem ter de lembrar do parâmetro.
 *
 * Um parâmetro já presente na URL é respeitado: se alguém cadastrar uma aula
 * com `saveProgress=true` de propósito, a escolha dele vale.
 */
export function pandaEmbedSemRetomada(url: string): string {
  if (!url) return url;
  try {
    const u = new URL(url);
    if (!u.searchParams.has("saveProgress")) u.searchParams.set("saveProgress", "false");
    return u.toString();
  } catch {
    // URL relativa ou malformada: não dá para mexer sem risco de quebrar o
    // src do iframe. Melhor tocar como está do que não tocar.
    return url;
  }
}
