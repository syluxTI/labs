import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { coreClient } from "@/integrations/supabase/core-client";
import {
  CAMPOS_NUMERICOS,
  CAMPOS_TEXTO,
  MOTIVOS,
  QTD_AMOSTRAS,
  TEMPERATURAS_PENDENTE,
  configVazia,
  diaVazio,
  normalizarRituais,
  type Conferido,
  type Config,
  type DiaLancado,
  type Pendente,
} from "@/lib/core/protocolo90/modelo";

const db = coreClient as any;
const CHAVE = "core-protocolo90";

export const JANELA_DE_DIAS = 400;

function chaveConfig(engagementId?: string) {
  return [CHAVE, "config", engagementId];
}
function chaveDias(engagementId?: string) {
  return [CHAVE, "dias", engagementId];
}

function textoOuVazio(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function normalizarConfig(engagementId: string, row: any | null): Config {
  const base = configVazia(engagementId);
  if (!row) return base;
  const equipe = Array.isArray(row.equipe) ? row.equipe.filter((n: unknown) => typeof n === "string" && n.trim()) : [];
  return {
    engagement_id: engagementId,
    equipe,
    coordenador: textoOuVazio(row.coordenador),
    gestor: textoOuVazio(row.gestor),
    meta_dia: Number(row.meta_dia) || 0,
    rituais: normalizarRituais(row.rituais),
    plano_feito: Array.isArray(row.plano_feito) ? row.plano_feito : [],
  };
}

function normalizarPendente(p: unknown): Pendente | null {
  if (!p || typeof p !== "object") return null;
  const x = p as Record<string, unknown>;
  const nome = textoOuVazio(x.nome).trim();
  if (!nome) return null;
  const temp = TEMPERATURAS_PENDENTE.includes(x.temp as never) ? (x.temp as Pendente["temp"]) : "Quente";
  return { nome, temp, etapa: textoOuVazio(x.etapa), prox: textoOuVazio(x.prox), dono: textoOuVazio(x.dono), prazo: textoOuVazio(x.prazo) };
}

export function normalizarDia(row: any): DiaLancado {
  const base = diaVazio(row.engagement_id, row.data);
  for (const k of CAMPOS_NUMERICOS) base[k] = Number(row[k]) || 0;
  for (const k of CAMPOS_TEXTO) base[k] = textoOuVazio(row[k]);
  base.rituais = row.rituais && typeof row.rituais === "object" && !Array.isArray(row.rituais) ? row.rituais : {};
  base.amostras = Array.isArray(row.amostras)
    ? row.amostras.filter((v: unknown) => v != null && v !== "").map(Number).filter((v: number) => Number.isFinite(v)).slice(0, QTD_AMOSTRAS)
    : [];
  base.perdas = {};
  if (row.perdas && typeof row.perdas === "object") for (const m of MOTIVOS) if (row.perdas[m] != null) base.perdas[m] = Number(row.perdas[m]) || 0;
  base.pessoas = {};
  if (row.pessoas && typeof row.pessoas === "object") {
    for (const [nome, v] of Object.entries(row.pessoas as Record<string, { leads?: unknown; ag?: unknown }>)) {
      base.pessoas[nome] = { leads: Number(v?.leads) || 0, ag: Number(v?.ag) || 0 };
    }
  }
  base.pendentes = Array.isArray(row.pendentes) ? row.pendentes.map(normalizarPendente).filter((p: Pendente | null): p is Pendente => !!p) : [];
  base.conferido = (["", "ok", "div"] as Conferido[]).includes(row.conferido) ? row.conferido : "";
  return base;
}

export function useProtocolo90Config(engagementId: string | undefined) {
  return useQuery({
    queryKey: chaveConfig(engagementId),
    enabled: !!engagementId,
    queryFn: async (): Promise<{ config: Config; existe: boolean }> => {
      const { data, error } = await db
        .from("protocolo90_config")
        .select("*")
        .eq("engagement_id", engagementId)
        .maybeSingle();
      if (error) throw error;
      return { config: normalizarConfig(engagementId!, data), existe: !!data };
    },
  });
}

export function useSalvarProtocolo90Config() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (config: Config) => {
      const { error } = await db.from("protocolo90_config").upsert(
        {
          engagement_id: config.engagement_id,
          equipe: config.equipe,
          coordenador: config.coordenador,
          gestor: config.gestor,
          meta_dia: config.meta_dia,
          rituais: config.rituais,
          plano_feito: config.plano_feito,
        },
        { onConflict: "engagement_id" },
      );
      if (error) throw error;
      return config;
    },
    onSuccess: (config) => {
      qc.setQueryData(chaveConfig(config.engagement_id), { config, existe: true });
    },
    onError: (err: Error) => {
      toast.error("Não foi possível salvar a configuração", { description: err.message });
    },
  });
}

export function useProtocolo90Dias(engagementId: string | undefined) {
  return useQuery({
    queryKey: chaveDias(engagementId),
    enabled: !!engagementId,
    queryFn: async (): Promise<DiaLancado[]> => {
      const { data, error } = await db
        .from("protocolo90_dias")
        .select("*")
        .eq("engagement_id", engagementId)
        .order("data", { ascending: false })
        .limit(JANELA_DE_DIAS);
      if (error) throw error;
      return (data ?? []).map(normalizarDia).sort((a: DiaLancado, b: DiaLancado) => a.data.localeCompare(b.data));
    },
  });
}

export function useSalvarDia(engagementId: string | undefined) {
  const qc = useQueryClient();
  const chave = chaveDias(engagementId);
  return useMutation({
    mutationFn: async (dia: DiaLancado) => {
      const { data, error } = await db
        .from("protocolo90_dias")
        .upsert(dia, { onConflict: "engagement_id,data" })
        .select("*")
        .single();
      if (error) throw error;
      return normalizarDia(data);
    },
    onSuccess: (salvo) => {
      qc.setQueryData<DiaLancado[]>(chave, (atual = []) => {
        const outros = atual.filter((d) => d.data !== salvo.data);
        return [...outros, salvo].sort((a, b) => a.data.localeCompare(b.data));
      });
    },
    onError: (err: Error) => {
      toast.error("Não foi possível salvar o dia", { description: err.message });
    },
  });
}
