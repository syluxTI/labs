import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { compressAvatarImage } from "@/lib/image-upload";
import { academiaRpc, academiaTable, ACADEMIA_KEY } from "./academiaDb";
import type { EscopoDaCapa, ModoDeAplicacao } from "@/lib/academia/capa-aula";

/**
 * Capa da aula: enviar, aplicar em lote e remover.
 *
 * Fica em arquivo próprio, e não dentro de `useAcademiaAdmin`, porque é a única
 * escrita da Academia que toca DUAS infraestruturas — Storage e Postgres — e
 * elas não compartilham transação. A ordem e a compensação disso são o assunto
 * do arquivo inteiro.
 */

export const BUCKET_CAPAS = "academia-capas";

/**
 * 1280px, e não os 800 do avatar.
 *
 * A capa aparece na miniatura da lista e no cartão-herói da trilha, que num
 * monitor retina já pede mais de 800 reais. Acima de 1280 o ganho some e o peso
 * fica: a página de uma disciplina carrega dezenas dessas imagens.
 */
const LADO_MAXIMO = 1280;

/** Query key do catálogo do admin — espelha `useAcademiaAdmin`. */
const ADMIN_KEY = ["academia", "admin", "conteudo"] as const;

function useInvalidarConteudo() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ADMIN_KEY });
    // A trilha do aluno lê as mesmas linhas: sem isto, a equipe troca a capa,
    // vê a nova no admin, e a aba da trilha continua com a antiga.
    qc.invalidateQueries({ queryKey: [ACADEMIA_KEY] });
  };
}

/**
 * Se a conta pode ESCREVER conteúdo da Academia.
 *
 * A tela de conteúdo é guardada por `isStaff`, mas a RLS de `academia.aulas`
 * exige `academia.is_admin()`. Um CS ou consultor abre a página inteira e toda
 * escrita falha — e falha da pior forma possível: o PostgREST devolve 200 com
 * zero linhas afetadas, o que parece sucesso.
 *
 * Perguntar ao banco, e não deduzir do `AuthContext`: `isAdmin` de lá é
 * `role === "admin"` lido de `public.user_roles`, enquanto `academia.is_admin()`
 * também aceita `shared.has_role_v2(uid,'academia','admin')`. Um admin que só
 * exista na v2 seria bloqueado da própria ferramenta por um falso negativo do
 * cliente.
 */
export function usePodeEditarConteudo() {
  return useQuery({
    queryKey: [ACADEMIA_KEY, "pode-editar-conteudo"],
    queryFn: async (): Promise<boolean> => {
      const { data, error } = await academiaRpc("is_admin");
      if (error) return false;
      return data === true;
    },
    staleTime: 5 * 60 * 1000,
  });
}

export interface AplicarCapaInput {
  arquivo: File;
  escopo: EscopoDaCapa;
  /** Ids dos módulos da disciplina. Só usado quando o escopo é disciplina. */
  moduloIds?: string[];
  /** Ignorado no escopo `aula`: ali o alvo é explícito. */
  modo?: ModoDeAplicacao;
}

/**
 * Sobe a imagem e grava a URL nas aulas do escopo.
 *
 * ORDEM: arquivo primeiro, linhas depois — o mesmo motivo de `useUploadMaterial`.
 * Linha apontando para arquivo que não existe é imagem quebrada em cima de
 * conteúdo pago; arquivo sem linha é lixo invisível de alguns KB, que o
 * `catch` ainda tenta remover.
 *
 * UM upload por operação, mesmo no lote: a decisão de produto é gravar a mesma
 * imagem em cada aula, o que é sobre a coluna de cada linha, não sobre duplicar
 * bytes. Um objeto só significa um ponto de falha em vez de N.
 */
export function useAplicarCapa() {
  const invalidar = useInvalidarConteudo();

  return useMutation({
    mutationFn: async (input: AplicarCapaInput): Promise<number> => {
      const comprimida = await compressAvatarImage(input.arquivo, LADO_MAXIMO);
      const ext = comprimida.type === "image/webp" ? "webp" : "jpg";
      // Caminho PLANO, sem o id da aula: assim que o primeiro lote grava a
      // mesma imagem em N aulas, um id no caminho vira mentira. A proveniência
      // mora na tabela.
      const path = `capas/${crypto.randomUUID()}.${ext}`;

      const { error: erroUpload } = await supabase.storage
        .from(BUCKET_CAPAS)
        .upload(path, comprimida, {
          contentType: comprimida.type,
          // `upsert: false` de propósito: com upsert o Postgres avalia as
          // policies de INSERT **e** de UPDATE no mesmo statement, e o caminho é
          // um UUID novo — não há o que sobrescrever.
          upsert: false,
        });
      if (erroUpload) {
        if (/mime/i.test(erroUpload.message)) {
          throw new Error("Tipo de imagem não aceito. Use JPG, PNG ou WebP.");
        }
        if (/policy|permission|denied/i.test(erroUpload.message)) {
          throw new Error(
            "Sua conta não tem permissão de administrador da Academia — a capa não foi enviada.",
          );
        }
        throw new Error(`Falha ao enviar a imagem: ${erroUpload.message}`);
      }

      const { data: publica } = supabase.storage.from(BUCKET_CAPAS).getPublicUrl(path);
      const url = publica.publicUrl;

      try {
        const afetadas = await gravarCapa(url, input.escopo, input.moduloIds, input.modo);
        if (afetadas === 0) {
          // 200 com zero linhas é o que a RLS devolve para quem não é admin.
          // Tratar como sucesso aqui seria mentir para a equipe.
          throw new Error(
            "Nenhuma aula foi alterada. Sua conta provavelmente não tem permissão " +
              "de administrador da Academia.",
          );
        }
        return afetadas;
      } catch (erro) {
        // Não deixa o arquivo para trás se a gravação falhou. Best-effort: se o
        // remove também falhar, sobra um objeto órfão e não uma tela quebrada.
        await supabase.storage.from(BUCKET_CAPAS).remove([path]);
        throw erro;
      }
    },
    onSuccess: (afetadas) => {
      invalidar();
      toast.success(
        afetadas === 1 ? "Capa aplicada em 1 aula" : `Capa aplicada em ${afetadas} aulas`,
      );
    },
    onError: (e: Error) => toast.error(e.message || "Não foi possível aplicar a capa"),
  });
}

/**
 * O `UPDATE`, filtrado PELO PAI.
 *
 * Nunca por lista de ids de aula: ela iria na URL do PostgREST, e `.in()` com
 * centenas de UUIDs já devolveu 400 no gateway neste repositório. Filtrando por
 * `modulo_id` a escrita inteira cabe num statement só — que é atômico. Fatiar
 * uma lista de aulas em lotes de 100 quebraria isso em N transações e deixaria a
 * disciplina pela metade se uma falhasse.
 *
 * Sem RPC, ao contrário de reorder e delete: a convenção documentada em
 * `useAcademiaAdmin` existe pela renumeração em duas fases do `sort_order` e
 * pela decisão apagar-vs-arquivar. Nenhuma das duas se aplica a uma coluna
 * solta, e a RLS já restringe a escrita.
 */
async function gravarCapa(
  url: string | null,
  escopo: EscopoDaCapa,
  moduloIds: string[] = [],
  modo?: ModoDeAplicacao,
): Promise<number> {
  let q = academiaTable("aulas")
    .update({ capa_url: url }, { count: "exact" })
    .is("deleted_at", null);

  if (escopo.tipo === "aula") {
    q = q.eq("id", escopo.id);
  } else if (escopo.tipo === "modulo") {
    q = q.eq("modulo_id", escopo.id);
  } else {
    const ids = moduloIds;
    // Disciplina sem módulo nenhum: sem esta guarda, `.in("modulo_id", [])`
    // viraria uma condição sempre falsa e o zero seria lido como erro de
    // permissão pelo chamador.
    if (ids.length === 0) return 0;
    q = q.in("modulo_id", ids);
  }

  // O modo só existe no lote. Preservar = escrever apenas onde ainda não há
  // capa ENVIADA — `capa_url IS NULL`. Repare que o teste não é sobre
  // `thumbnail_url`: aquela quase nunca é nula, e olhar para ela faria o modo
  // preservar não escrever em lugar nenhum.
  if (escopo.tipo !== "aula" && modo === "preservar") {
    q = q.is("capa_url", null);
  }

  const { error, count } = await q;
  if (error) {
    if ((error as { code?: string }).code === "42501" || /row-level security/i.test(error.message)) {
      throw new Error(
        "Sua conta não tem permissão de administrador da Academia — a capa não foi gravada.",
      );
    }
    throw error;
  }
  return count ?? 0;
}

/**
 * Tira a capa enviada e devolve a aula ao frame do Panda.
 *
 * NÃO apaga o objeto no bucket. A mesma URL pode estar em dezenas de aulas por
 * causa de um lote, e apagar o arquivo sumiria com a capa delas. O custo é
 * alguns KB órfãos por remoção; o custo do contrário seria estrago silencioso.
 */
export function useRemoverCapa() {
  const invalidar = useInvalidarConteudo();
  return useMutation({
    mutationFn: async (aulaId: string) => {
      const afetadas = await gravarCapa(null, { tipo: "aula", id: aulaId });
      if (afetadas === 0) {
        throw new Error(
          "Nenhuma aula foi alterada. Sua conta provavelmente não tem permissão " +
            "de administrador da Academia.",
        );
      }
    },
    onSuccess: () => {
      invalidar();
      toast.success("Capa removida — a aula volta a usar a imagem do Panda");
    },
    onError: (e: Error) => toast.error(e.message || "Não foi possível remover a capa"),
  });
}
