import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/**
 * Catálogo de vídeos do Panda / AlpaClass, para o admin escolher em vez de
 * colar um ID.
 *
 * Fica em `src/hooks/` e não em `src/hooks/academia/` de propósito: a edge
 * function é um proxy product-agnostic, e quem consome já são duas telas (as
 * boas-vindas da Academia e o "Adicionar aula" da trilha).
 */

export type FonteVideo = "panda" | "alpaclass";

export interface CatalogoGrupo {
  id: string;
  title: string;
  count: number | null;
  status?: string | null;
}

export interface CatalogoVideo {
  video_id: string;
  workspace: string;
  title: string;
  description: string | null;
  duration: string | null;
  thumbnail_url: string | null;
  embed_url: string;
  origem: FonteVideo;
  contexto: string | null;
}

async function chamar<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("list-course-videos", { body });
  if (error) {
    // O corpo do erro carrega a mensagem útil (chave não configurada, 4xx da
    // API de origem); `error.message` sozinho costuma ser um genérico do
    // supabase-js que não diz nada ao admin.
    const detalhe = await (error as { context?: Response }).context
      ?.json?.()
      .catch(() => null);
    throw new Error(detalhe?.error ?? error.message);
  }
  if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
  return data as T;
}

/** Pastas do Panda ou cursos do AlpaClass. */
export function useCatalogoGrupos(fonte: FonteVideo, enabled: boolean) {
  return useQuery({
    queryKey: ["catalogo-video", fonte, "grupos"],
    enabled,
    // O catálogo muda quando alguém publica um vídeo, não a cada minuto —
    // e o admin costuma abrir o seletor várias vezes seguidas ao cadastrar
    // uma sequência de passos.
    staleTime: 5 * 60_000,
    queryFn: () => chamar<{ grupos: CatalogoGrupo[] }>({ source: fonte }).then((r) => r.grupos),
  });
}

/** Vídeos de uma pasta do Panda ou aulas de um curso do AlpaClass. */
export function useCatalogoVideos(fonte: FonteVideo, grupoId: string | null) {
  return useQuery({
    queryKey: ["catalogo-video", fonte, "videos", grupoId],
    enabled: !!grupoId,
    staleTime: 5 * 60_000,
    queryFn: () =>
      chamar<{ videos: CatalogoVideo[] }>({ source: fonte, group_id: grupoId }).then(
        (r) => r.videos,
      ),
  });
}
