import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { invokeEdgeFunction } from "@/integrations/supabase/invoke";

/**
 * Transferência em lote das reuniões FUTURAS de uma pessoa para outra, no
 * Vanguard e no CORE (edge function `transfer-agendas`). Primeiro a prévia
 * (com o conflito de cada reunião no destino), depois a execução só dos ids
 * que o admin viu.
 */

export interface ReuniaoTransferencia {
  produto: "vanguard" | "core" | "academia";
  id: string;
  data: string;
  inicio: string;
  fim: string;
  titulo: string;
  empresa: string | null;
  /** Por que fica com quem está (o destino já tem algo no horário), ou null. */
  conflito: string | null;
  status?: "transferida" | "mantida" | "erro";
  erro?: string;
}

export interface ResultadoTransferencia {
  resumo: { transferidas: number; mantidas: number; erros: number };
  reunioes: ReuniaoTransferencia[];
}

export interface DestinoTransferencia {
  id: string;
  full_name: string;
  email: string | null;
  papel: "consultant" | "cs" | "admin";
  /** Perfil ativo — quem herda as empresas de quem saiu precisa estar. */
  ativo: boolean;
}

const PAPEIS_DESTINO = ["consultant", "cs", "admin"] as const;

/**
 * Quem pode receber as agendas: consultores, CS e admins da equipe — admin
 * entra porque a conta da gestão (consultoria@brleducacao.com.br) é admin.
 * Inativos inclusos: quem recebe pode estar fora do rodízio de novos
 * agendamentos e ainda assim assumir reuniões já marcadas. Vem com o e-mail
 * porque o nome do perfil nem sempre identifica a conta.
 */
export function useDestinosTransferencia(enabled: boolean) {
  return useQuery({
    queryKey: ["transfer-agendas", "destinos"],
    enabled,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<DestinoTransferencia[]> => {
      // O schema `shared` não está nos tipos gerados do Supabase.
      const { data: roles, error: rolesError } = await (supabase as any)
        .schema("shared")
        .from("user_roles_v2")
        .select("user_id, role")
        .eq("product", "vanguard")
        .in("role", [...PAPEIS_DESTINO]);
      if (rolesError) throw rolesError;
      // Uma pessoa com mais de um papel aparece uma vez, com o mais "de agenda".
      const papelDe = new Map<string, DestinoTransferencia["papel"]>();
      for (const papel of PAPEIS_DESTINO) {
        for (const r of (roles ?? []) as Array<{ user_id: string; role: string }>) {
          if (r.role === papel && !papelDe.has(r.user_id)) papelDe.set(r.user_id, papel);
        }
      }
      if (papelDe.size === 0) return [];

      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, email, is_active")
        .in("id", [...papelDe.keys()]);
      if (error) throw error;
      return ((data ?? []) as Array<{
        id: string;
        full_name: string | null;
        email: string | null;
        is_active: boolean | null;
      }>)
        .filter(
          (p) =>
            !p.email?.endsWith(".teste@vanguard.com.br") &&
            !p.email?.endsWith(".test@vanguard.com.br"),
        )
        .map((p) => ({
          id: p.id,
          full_name: p.full_name ?? p.email ?? "",
          email: p.email,
          papel: papelDe.get(p.id)!,
          ativo: p.is_active ?? true,
        }))
        .sort((a, b) => a.full_name.localeCompare(b.full_name, "pt-BR"));
    },
  });
}

async function chamar<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await invokeEdgeFunction<T & { error?: string }>("transfer-agendas", body);
  if (error) throw error;
  if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
  return data as T;
}

export function usePreviaTransferencia(fromId: string | null, toId: string | null) {
  return useQuery({
    queryKey: ["transfer-agendas", "previa", fromId, toId],
    enabled: !!fromId && !!toId,
    staleTime: 0,
    gcTime: 0,
    queryFn: async () => {
      const data = await chamar<{ reunioes: ReuniaoTransferencia[] }>({
        from_user_id: fromId,
        to_user_id: toId,
        dry_run: true,
      });
      return data.reunioes;
    },
  });
}

export function useTransferirAgendas() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: { fromId: string; toId: string; ids: string[] }) =>
      chamar<ResultadoTransferencia>({
        from_user_id: vars.fromId,
        to_user_id: vars.toId,
        dry_run: false,
        ids: vars.ids,
      }),
    // Mexe nas agendas do Vanguard e do CORE, nas carteiras e nos painéis:
    // mais simples (e é ação rara de admin) atualizar tudo.
    onSuccess: () => qc.invalidateQueries(),
  });
}
