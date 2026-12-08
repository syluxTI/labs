import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuthContext } from "@/contexts/AuthContext";
import { academiaRpc, academiaTable, ACADEMIA_KEY } from "./academiaDb";
import type { Jornada } from "@/lib/academia/abas-da-jornada";

/**
 * Etapa do aluno na jornada da Academia.
 *
 * Vive na matrícula, não na empresa: dois sócios da mesma empresa fazem o curso
 * em ritmos diferentes. (No Vanguard o equivalente é `companies.journey_status`,
 * que é por empresa porque lá a consultoria é da empresa, não da pessoa.)
 */
export type Etapa = "boas_vindas" | "diagnostico" | "devolutiva" | "trilha" | "concluida";

export const ETAPA_ORDEM: Etapa[] = [
  "boas_vindas",
  "diagnostico",
  "devolutiva",
  "trilha",
  "concluida",
];

export const ETAPA_LABELS: Record<Etapa, string> = {
  boas_vindas: "Boas-vindas",
  diagnostico: "Diagnóstico",
  devolutiva: "Devolutiva",
  trilha: "Trilha de conteúdo",
  concluida: "Concluída",
};

/** A rota onde o aluno deve estar em cada etapa. */
export const ETAPA_ROTA: Record<Etapa, string> = {
  boas_vindas: "/academia/boas-vindas",
  diagnostico: "/academia/diagnostico",
  // A devolutiva manda para REUNIÕES, não para a trilha: a trilha está
  // travada exatamente neste estado, e mandar para lá seria mandar para um
  // cadeado. Só não explodia antes porque a etapa era inalcançável.
  devolutiva: "/academia/reunioes",
  trilha: "/academia/trilha",
  concluida: "/academia/trilha",
};

export interface Matricula {
  id: string;
  user_id: string;
  company_id: string;
  status: string;
  etapa: Etapa;
  started_at: string;
  completed_at: string | null;
  atalho_teste: boolean;
}

export function useMinhaMatricula() {
  const { profile, isStaff } = useAuthContext();
  return useQuery({
    queryKey: [ACADEMIA_KEY, "minha-matricula", profile?.id],
    queryFn: async (): Promise<Matricula | null> => {
      const { data, error } = await academiaTable("matriculas")
        .select("id, user_id, company_id, status, etapa, started_at, completed_at, atalho_teste")
        .eq("user_id", profile!.id)
        .eq("status", "ativa")
        .maybeSingle();
      if (error) throw error;
      return (data as Matricula) ?? null;
    },
    enabled: !!profile?.id && !isStaff,
  });
}

/** true quando a etapa do aluno já alcançou (ou passou de) a exigida. */
export function etapaAlcancada(atual: Etapa | undefined, exigida: Etapa): boolean {
  if (!atual) return false;
  return ETAPA_ORDEM.indexOf(atual) >= ETAPA_ORDEM.indexOf(exigida);
}

export function useAdminSetEtapa() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { matriculaId: string; etapa: Etapa }) => {
      const { error } = await academiaRpc("admin_set_etapa", {
        p_matricula_id: vars.matriculaId,
        p_etapa: vars.etapa,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Etapa atualizada");
      qc.invalidateQueries({ queryKey: [ACADEMIA_KEY] });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao mudar a etapa"),
  });
}

/**
 * A jornada do aluno, resolvida no servidor.
 *
 * Substitui a leitura solta de `matricula.etapa` para decidir acesso. A etapa
 * guardada continua existindo e serve ao admin, mas ela NÃO consegue expressar
 * o portão da trilha: metade da condição é «a devolutiva já aconteceu», que é
 * temporal e não tem evento que a escreva.
 *
 * Desligada para staff, como `useMinhaMatricula` — staff não percorre a
 * jornada e precisa enxergar tudo para dar suporte.
 */
export function useMinhaJornada() {
  const { profile, isStaff } = useAuthContext();
  return useQuery({
    queryKey: [ACADEMIA_KEY, "minha-jornada"],
    queryFn: async (): Promise<Jornada | null> => {
      const { data, error } = await academiaRpc("minha_jornada");
      if (error) throw error;
      const linha = Array.isArray(data) ? data[0] : data;
      return (linha as Jornada) ?? null;
    },
    enabled: !!profile?.id && !isStaff,
  });
}
