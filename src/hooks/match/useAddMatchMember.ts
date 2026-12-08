import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { matchClient } from "@/integrations/supabase/match-client";

// Fluxo "Adicionar membro" da página /match/admin/membros.
// Fonte de membros Iron/Vanguard: public.company_contacts já mergeado do BRL
// Mail (custom_fields.programa = "Vanguard" | "Iron Business"). Mostra só os
// que têm company_id (match.profiles exige) E cuja empresa não tem perfil
// Match ainda. Cliente Produto cria company stub + match.profile pendente.

const CANDIDATES_KEY = (program: "vanguard" | "iron") =>
  ["match-addable-candidates", program] as const;

const PROGRAMA_LABEL = {
  vanguard: "Vanguard",
  iron: "Iron Business",
} as const;

export interface AddableCandidate {
  contact_id: string;
  name: string;
  email: string | null;
  phone: string | null;
  whatsapp_custom: string | null;
  company_id: string;
  company_name: string | null;
  trading_name: string | null;
  user_id: string | null;
}

/**
 * Candidatos pra virar membro Match: filtrados por programa no merged data
 * (custom_fields.programa), com company_id setado, e cuja empresa ainda
 * NÃO tem entrada em match.profiles. Inclui user_id de shared.profiles
 * (quando existe) pra grant em product_access.
 */
export function useAddableMatchCandidates(
  program: "vanguard" | "iron",
  enabled = true,
) {
  return useQuery({
    queryKey: CANDIDATES_KEY(program),
    enabled,
    queryFn: async (): Promise<AddableCandidate[]> => {
      const programaText = PROGRAMA_LABEL[program];

      const { data: contacts, error: ccErr } = await supabase
        .from("company_contacts")
        .select("id, name, email, phone, company_id, custom_fields")
        .not("company_id", "is", null)
        .filter("custom_fields->>programa", "eq", programaText);
      if (ccErr) throw ccErr;
      const rows = (contacts ?? []) as Array<{
        id: string;
        name: string;
        email: string | null;
        phone: string | null;
        company_id: string;
        custom_fields: Record<string, unknown> | null;
      }>;
      if (rows.length === 0) return [];

      const companyIds = Array.from(new Set(rows.map((r) => r.company_id)));

      const [companiesRes, matchProfilesRes, profilesRes] = await Promise.all([
        supabase
          .schema("shared")
          .from("companies")
          .select("id, name, trading_name")
          .in("id", companyIds),
        (matchClient as any)
          .from("profiles")
          .select("company_id")
          .in("company_id", companyIds),
        supabase
          .schema("shared")
          .from("profiles")
          .select("id, email")
          .in("email", rows.map((r) => r.email).filter((e): e is string => !!e)),
      ]);

      if (companiesRes.error) throw companiesRes.error;
      if (matchProfilesRes.error) throw matchProfilesRes.error;
      if (profilesRes.error) throw profilesRes.error;

      const companyById = new Map(
        ((companiesRes.data ?? []) as Array<{
          id: string;
          name: string | null;
          trading_name: string | null;
        }>).map((c) => [c.id, c]),
      );
      const matchCompanyIds = new Set(
        ((matchProfilesRes.data ?? []) as Array<{ company_id: string }>).map(
          (m) => m.company_id,
        ),
      );
      const userByEmail = new Map(
        ((profilesRes.data ?? []) as Array<{ id: string; email: string | null }>)
          .filter((p) => !!p.email)
          .map((p) => [p.email!.toLowerCase(), p.id]),
      );

      return rows
        .filter((r) => !matchCompanyIds.has(r.company_id))
        .map((r) => {
          const c = companyById.get(r.company_id);
          const wa = (r.custom_fields?.["telefone_whatsapp"] as string | undefined) ?? null;
          return {
            contact_id: r.id,
            name: r.name,
            email: r.email,
            phone: r.phone,
            whatsapp_custom: wa,
            company_id: r.company_id,
            company_name: c?.name ?? null,
            trading_name: c?.trading_name ?? null,
            user_id: r.email ? userByEmail.get(r.email.toLowerCase()) ?? null : null,
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name));
    },
  });
}

/**
 * Adiciona um contato Iron/Vanguard ao Match. Cria match.profiles (1:1 com
 * company) + grant em shared.product_access pro user_id correspondente, se
 * existir. Se não existir (shadow profile), match.profile fica esperando o
 * user se cadastrar — a vinculação acontece via company_id no signup.
 */
export function useAddMatchMemberFromContact() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (params: {
      candidate: AddableCandidate;
      program: "vanguard" | "iron";
    }) => {
      const { candidate, program } = params;
      const displayName =
        candidate.trading_name || candidate.company_name || candidate.name;
      const whatsapp = candidate.whatsapp_custom || candidate.phone || null;

      const { error: profErr } = await (matchClient as any)
        .from("profiles")
        .insert({
          company_id: candidate.company_id,
          display_name: displayName,
          email_contact: candidate.email,
          whatsapp_contact: whatsapp,
          program,
          is_published: true,
        });
      if (profErr) {
        if (profErr.code === "23505") {
          throw new Error(
            "Essa empresa já tem perfil no Match (alguém adicionou em paralelo).",
          );
        }
        throw profErr;
      }

      // Entitlement match NA EMPRESA (Fase 2 TI-390): todo usuário vinculado
      // à empresa herda; shadow profile (sem login) já fica coberto quando o
      // usuário se cadastrar e ganhar a pertença.
      {
        const { error: accessErr } = await supabase
          .schema("shared")
          .from("company_entitlements")
          .upsert(
            {
              company_id: candidate.company_id,
              product: "match",
              plan_id: "match:standard",
              status: "active",
            },
            { onConflict: "company_id,product" },
          );
        if (accessErr) {
          console.error("company_entitlements grant failed (non-blocking)", accessErr);
          toast.warning("Perfil criado, mas o acesso Match não foi concedido — verifique no toggle.");
          return { name: candidate.name, granted: false };
        }
      }

      return { name: candidate.name, granted: true };
    },
    onSuccess: (res) => {
      toast.success(
        res.granted
          ? `${res.name} adicionado ao Match`
          : `${res.name} adicionado (sem login — acesso pendente)`,
      );
      qc.invalidateQueries({ queryKey: ["match-addable-candidates"] });
      qc.invalidateQueries({ queryKey: ["match-members"] });
      qc.invalidateQueries({ queryKey: ["match-profiles"] });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao adicionar membro"),
  });
}

export interface ExternalMemberInput {
  name: string;
  email: string;
  whatsapp: string;
  company_name: string;
  bio: string;
  offering: string;
  looking_for: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const E164_RE = /^\+[1-9]\d{1,14}$/;

export function validateExternalInput(input: ExternalMemberInput): string | null {
  if (!input.name.trim()) return "Nome é obrigatório";
  if (!EMAIL_RE.test(input.email.trim())) return "Email inválido";
  if (!E164_RE.test(input.whatsapp.trim()))
    return "Telefone deve estar em formato E.164 (ex.: +5511999991234)";
  if (!input.company_name.trim()) return "Nome da empresa é obrigatório";
  return null;
}

/**
 * Cliente Produto (não vem do BRL Mail). Cria shared.companies stub +
 * match.profiles com program='external' e is_published=false. NÃO grant em
 * product_access — CS ativa pelo toggle existente após confirmar pagamento.
 */
export function useAddExternalMatchMember() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (input: ExternalMemberInput) => {
      const validationError = validateExternalInput(input);
      if (validationError) throw new Error(validationError);

      const name = input.name.trim();
      const email = input.email.trim().toLowerCase();
      const whatsapp = input.whatsapp.trim();
      const companyName = input.company_name.trim();
      const bio = input.bio.trim();
      const looking = input.looking_for.trim();
      const offering = input.offering
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const { data: company, error: companyErr } = await supabase
        .schema("shared")
        .from("companies")
        .insert({
          name: companyName,
          journey_status: "client_pending_approval",
          is_active: false,
          source: "match_external",
        })
        .select("id")
        .single();
      if (companyErr) throw companyErr;

      const companyId = (company as { id: string }).id;

      const { error: profErr } = await (matchClient as any)
        .from("profiles")
        .insert({
          company_id: companyId,
          display_name: companyName,
          email_contact: email,
          whatsapp_contact: whatsapp,
          pitch: bio || null,
          looking_for: looking || null,
          categories: offering,
          program: "external",
          is_published: false,
        });
      if (profErr) {
        await supabase.schema("shared").from("companies").delete().eq("id", companyId);
        throw profErr;
      }

      return { name, companyId };
    },
    onSuccess: (res) => {
      toast.success(
        `${res.name} cadastrado como externo (pendente — ative no toggle quando o pagamento confirmar).`,
      );
      qc.invalidateQueries({ queryKey: ["match-members"] });
      qc.invalidateQueries({ queryKey: ["match-profiles"] });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao cadastrar externo"),
  });
}
