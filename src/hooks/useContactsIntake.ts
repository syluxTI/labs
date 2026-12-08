import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

// Hook pra "Novos Clientes" — staged contacts vindos do BRL Mail aguardando
// review do CS em /vanguard/cadastros.

const KEY = ["contacts-intake-pending"] as const;

export interface ContactIntakeRow {
  id: string;
  source: string;
  list_name: string | null;
  email: string;
  name: string | null;
  last_name: string | null;
  phone: string | null;
  company_text: string | null;
  custom_fields: Record<string, unknown>;
  imported_at: string;
}

/** Programa que veio do BRL Mail (Vanguard / Iron Business). */
export function intakeProgram(row: ContactIntakeRow): string | null {
  const cf = row.custom_fields ?? {};
  const v = (cf as Record<string, unknown>)["programa"];
  return typeof v === "string" ? v : null;
}

/** CS responsável que veio do BRL Mail (Kamila / Beatriz / Nayara / Rafaela). */
export function intakeCsResponsavel(row: ContactIntakeRow): string | null {
  const cf = row.custom_fields ?? {};
  const v = (cf as Record<string, unknown>)["cs_responsavel"];
  return typeof v === "string" ? v : null;
}

export function useContactsIntake() {
  return useQuery({
    queryKey: KEY,
    queryFn: async (): Promise<ContactIntakeRow[]> => {
      const { data, error } = await supabase
        .schema('vanguard')
        .from("contacts_intake_pending")
        .select("*")
        .is("reviewed_at", null)
        .order("imported_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as ContactIntakeRow[];
    },
  });
}

export interface ValidateIntakeParams {
  intake_id: string;
  mode: "link" | "create" | "discard";
  existing_company_id?: string;
  new_company?: {
    name: string;
    cnpj?: string | null;
    segment?: string | null;
    number_employees?: string | null;
    current_monthly_revenue?: number | null;
    projected_annual_revenue?: number | null;
    average_ticket?: number | null;
    services_description?: string | null;
    main_pain_points?: string | null;
    vanguard_expectations?: string | null;
    years_in_business?: number | null;
    has_partners?: boolean | null;
    instagram_handle?: string | null;
    business_units?: number | null;
  };
  discard_note?: string;
}

export function useValidateIntake() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: ValidateIntakeParams) => {
      const { data, error } = await supabase.functions.invoke(
        "cs-validate-intake",
        { body: params },
      );
      if (error) {
        // supabase-js throws FunctionsHttpError for non-2xx; the descriptive
        // body (e.g. "Já existe uma empresa com esse CNPJ...") sits on
        // error.context (a Response). Unwrap it so the toast is meaningful.
        const ctx = (error as { context?: Response }).context;
        let bodyMessage: string | undefined;
        if (ctx && typeof ctx.json === "function") {
          try {
            const body = (await ctx.json()) as { error?: string } | null;
            if (body?.error) bodyMessage = body.error;
          } catch {
            // body wasn't JSON — fall through to generic error
          }
        }
        if (bodyMessage) throw new Error(bodyMessage);
        throw error;
      }
      if ((data as { error?: string })?.error) {
        throw new Error((data as { error: string }).error);
      }
      return data as {
        success: true;
        mode: string;
        user_id?: string;
        company_id?: string;
        contact_id?: string;
        email_status?: string;
        email_error?: string | null;
      };
    },
    onSuccess: (data, vars) => {
      qc.invalidateQueries({ queryKey: KEY });
      // Após validar, o profile novo aparece em "Sem produtos" — invalida
      // a query da CadastrosTable também.
      qc.invalidateQueries({ queryKey: ["cadastros"] });
      qc.invalidateQueries({ queryKey: ["pending-cadastros-count"] });
      qc.invalidateQueries({ queryKey: ["pending-cadastros-count-cs"] });
      if (vars.mode === "discard") {
        toast.success("Contato descartado");
      } else if (data.email_status === "sent") {
        toast.success("Cliente criado · email de senha enviado");
      } else {
        toast.warning(
          `Cliente criado, mas email não foi enviado (${data.email_error ?? "sem motivo"})`,
        );
      }
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao validar"),
  });
}

// Lista mínima de empresas pra Combobox de "Vincular".
export function useCompaniesPicker() {
  return useQuery({
    queryKey: ["companies-picker"],
    queryFn: async () => {
      const { data, error } = await supabase
        .schema("shared")
        .from("companies")
        .select("id, name, trading_name, cnpj")
        .order("name", { ascending: true });
      if (error) throw error;
      return (data ?? []) as Array<{
        id: string;
        name: string | null;
        trading_name: string | null;
        cnpj: string | null;
      }>;
    },
  });
}
