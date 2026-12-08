import { useQuery } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import {
  MAPA_ACELERACAO_SLUG,
  normalizarLead,
  resultadoMaisRecente,
  type LeadMapa,
  type LeadMapaRow,
  type MiniQuizPerfil,
  type MiniQuizProgresso,
  type MiniQuizResultado,
} from "@/lib/mapa-aceleracao";

// O schema `leads` não está nos tipos gerados (só public/vanguard); as linhas
// são tipadas à mão em lib/mapa-aceleracao. RLS: SELECT liberado para staff
// (is_internal_staff) nas quatro tabelas.
const leadsDb = () => supabase.schema("leads" as never) as unknown as SupabaseClient;

// Teto padrão do PostgREST por requisição.
const PAGE_SIZE = 1000;

/**
 * Lista de leads do Mapa de Aceleração com perfil resumido, andamento e
 * resultado. As respostas (50 por lead) ficam de fora — só o detalhe as busca.
 */
export function useMapaAceleracaoLeads() {
  return useQuery({
    queryKey: ["mapa-aceleracao", "leads"],
    queryFn: async (): Promise<LeadMapa[]> => {
      const linhas: LeadMapaRow[] = [];
      for (let from = 0; ; from += PAGE_SIZE) {
        const { data, error } = await leadsDb()
          .from("leads")
          .select(
            `id, created_at, email, full_name, telefone,
             utm_source, utm_medium, utm_campaign, utm_content,
             mini_quiz_profile ( lead_id, empresa, segmento, faturamento_medio ),
             mini_quiz_progress ( phase, updated_at, completed_at ),
             mini_quiz_submissions ( id, created_at, score_geral, estagio_geral, gargalo_principal )`,
          )
          .eq("product_slug", MAPA_ACELERACAO_SLUG)
          .order("created_at", { ascending: false })
          .range(from, from + PAGE_SIZE - 1);
        if (error) throw error;
        const pagina = (data ?? []) as unknown as LeadMapaRow[];
        linhas.push(...pagina);
        if (pagina.length < PAGE_SIZE) break;
      }
      return linhas.map(normalizarLead);
    },
    staleTime: 60_000,
  });
}

export interface LeadMapaDetalhe {
  perfil: MiniQuizPerfil | null;
  progresso: MiniQuizProgresso | null;
  resultado: MiniQuizResultado | null;
  /** Respostas do resultado final; sem resultado, o que foi respondido até parar. */
  respostas: Record<string, number>;
}

/** Perfil completo, respostas e scores de um lead (abre ao clicar na linha). */
export function useMapaAceleracaoDetalhe(leadId: string | null) {
  return useQuery({
    queryKey: ["mapa-aceleracao", "detalhe", leadId],
    enabled: !!leadId,
    queryFn: async (): Promise<LeadMapaDetalhe> => {
      const [perfilRes, progressoRes, resultadosRes] = await Promise.all([
        leadsDb().from("mini_quiz_profile").select("*").eq("lead_id", leadId!).maybeSingle(),
        leadsDb()
          .from("mini_quiz_progress")
          .select("phase, updated_at, completed_at, answers")
          .eq("lead_id", leadId!)
          .maybeSingle(),
        leadsDb()
          .from("mini_quiz_submissions")
          .select("id, created_at, score_geral, estagio_geral, gargalo_principal, scores, respostas")
          .eq("lead_id", leadId!)
          .order("created_at", { ascending: false })
          .limit(1),
      ]);
      if (perfilRes.error) throw perfilRes.error;
      if (progressoRes.error) throw progressoRes.error;
      if (resultadosRes.error) throw resultadosRes.error;

      const progresso = (progressoRes.data ?? null) as unknown as MiniQuizProgresso | null;
      const resultado = resultadoMaisRecente(
        (resultadosRes.data ?? []) as unknown as MiniQuizResultado[],
      );
      return {
        perfil: (perfilRes.data ?? null) as unknown as MiniQuizPerfil | null,
        progresso,
        resultado,
        respostas: (resultado?.respostas ?? progresso?.answers ?? {}) as Record<string, number>,
      };
    },
  });
}
