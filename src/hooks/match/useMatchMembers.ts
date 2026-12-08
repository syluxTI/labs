import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { matchClient } from "@/integrations/supabase/match-client";

const MEMBERS_KEY = ["match-members"] as const;

export interface MatchMember {
  user_id: string;
  full_name: string | null;
  email: string | null;
  company_id: string | null;
  company_name: string | null;
  granted_at: string;
  revoked_at: string | null;
}

/**
 * Lista todos os membros do Match no modelo por empresa (Fase 2 TI-390):
 * empresas com entitlement match em shared.company_entitlements (qualquer
 * status) × usuários vinculados (shared.users_companies). Junta com
 * public.profiles pra nome/email e shared.companies pra nome da empresa.
 *
 * RLS de company_entitlements permite SELECT pra qualquer staff (admin,
 * cs, consultant) — então a página que consome isto deve gate em isAdmin
 * no frontend. RLS de WRITE (toggle access) está restrito a admin via
 * trigger trg_match_access_admin_only_pa.
 */
export function useMatchMembers() {
  return useQuery({
    queryKey: MEMBERS_KEY,
    queryFn: async (): Promise<MatchMember[]> => {
      const { data: ents, error: accessErr } = await supabase
        .schema("shared")
        .from("company_entitlements")
        .select("company_id, status, started_at, updated_at")
        .eq("product", "match");
      if (accessErr) throw accessErr;
      const entRows = (ents ?? []) as Array<{
        company_id: string;
        status: string;
        started_at: string;
        updated_at: string;
      }>;
      if (entRows.length === 0) return [];
      const entByCompany = new Map(entRows.map((e) => [e.company_id, e]));

      const { data: memberships, error: ucErr } = await supabase
        .schema("shared")
        .from("users_companies")
        .select("company_id, user_id")
        .in("company_id", entRows.map((e) => e.company_id));
      if (ucErr) throw ucErr;

      // 1 linha por usuário; se ele pertence a mais de uma empresa com Match,
      // a ativa vence.
      const rowByUser = new Map<string, { user_id: string; company_id: string; granted_at: string; revoked_at: string | null }>();
      for (const m of (memberships ?? []) as Array<{ company_id: string; user_id: string }>) {
        const ent = entByCompany.get(m.company_id);
        if (!ent) continue;
        const candidate = {
          user_id: m.user_id,
          company_id: m.company_id,
          granted_at: ent.started_at,
          revoked_at: ent.status === "active" || ent.status === "trialing" ? null : ent.updated_at,
        };
        const current = rowByUser.get(m.user_id);
        if (!current || (current.revoked_at && !candidate.revoked_at)) {
          rowByUser.set(m.user_id, candidate);
        }
      }
      const rows = Array.from(rowByUser.values());
      if (rows.length === 0) return [];

      const userIds = rows.map((r) => r.user_id);
      const { data: profiles, error: profErr } = await supabase
        .from("profiles")
        .select("id, full_name, email, company_id")
        .in("id", userIds);
      if (profErr) throw profErr;
      const profById = new Map(
        ((profiles ?? []) as Array<{
          id: string;
          full_name: string | null;
          email: string | null;
          company_id: string | null;
        }>).map((p) => [p.id, p]),
      );

      const companyIds = Array.from(new Set(rows.map((r) => r.company_id)));
      let companyById = new Map<string, { trading_name: string | null; name: string | null }>();
      if (companyIds.length > 0) {
        const { data: companies, error: compErr } = await supabase
          .schema("shared")
          .from("companies")
          .select("id, name, trading_name")
          .in("id", companyIds);
        if (compErr) throw compErr;
        companyById = new Map(
          ((companies ?? []) as Array<{
            id: string;
            name: string | null;
            trading_name: string | null;
          }>).map((c) => [c.id, c]),
        );
      }

      const enriched: MatchMember[] = rows.map((r) => {
        const p = profById.get(r.user_id);
        const c = companyById.get(r.company_id) ?? null;
        return {
          user_id: r.user_id,
          full_name: p?.full_name ?? null,
          email: p?.email ?? null,
          company_id: r.company_id,
          company_name: c?.trading_name || c?.name || null,
          granted_at: r.granted_at,
          revoked_at: r.revoked_at,
        };
      });

      return enriched.sort((a, b) =>
        (a.full_name || a.email || "").localeCompare(b.full_name || b.email || ""),
      );
    },
  });
}

/**
 * Toggle do acesso ao Match (Fase 2 TI-390): liga/desliga o status do
 * entitlement match nas EMPRESAS do usuário. O trigger
 * trg_match_access_admin_only_ce garante que só admin/CS consegue.
 */
export function useToggleMatchAccess() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: { userId: string; revoke: boolean }) => {
      const { userId, revoke } = params;
      const { data: uc, error: ucErr } = await supabase
        .schema("shared")
        .from("users_companies")
        .select("company_id")
        .eq("user_id", userId);
      if (ucErr) throw ucErr;
      const companyIds = ((uc ?? []) as Array<{ company_id: string }>).map((r) => r.company_id);
      if (companyIds.length === 0) throw new Error("Usuário sem empresa vinculada");
      const { error } = await supabase
        .schema("shared")
        .from("company_entitlements")
        .update({ status: revoke ? "revoked" : "active" })
        .in("company_id", companyIds)
        .eq("product", "match");
      if (error) throw error;
    },
    onSuccess: (_data, vars) => {
      toast.success(
        vars.revoke ? "Acesso Match revogado" : "Acesso Match reativado",
      );
      qc.invalidateQueries({ queryKey: MEMBERS_KEY });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Erro ao atualizar acesso");
    },
  });
}

/**
 * Carrega os dados de contato editáveis pro dialog de edição em /membros:
 *  - Pessoal: full_name + phone (shared.profiles)
 *  - Comercial: display_name + email_contact + whatsapp_contact (match.profiles
 *    por company_id, 1 row por empresa)
 */
export interface MemberContactSnapshot {
  full_name: string | null;
  personal_phone: string | null;
  business_display_name: string | null;
  business_email: string | null;
  business_phone: string | null;
}

export function useMemberContact(member: {
  user_id: string;
  company_id: string | null;
}) {
  return useQuery({
    queryKey: ["match-member-contact", member.user_id, member.company_id],
    queryFn: async (): Promise<MemberContactSnapshot> => {
      const sharedRes = await supabase
        .schema("shared")
        .from("profiles")
        .select("full_name, phone")
        .eq("id", member.user_id)
        .maybeSingle();
      const sharedRow = (sharedRes.data ?? null) as
        | { full_name: string | null; phone: string | null }
        | null;

      let matchRow: {
        display_name: string | null;
        email_contact: string | null;
        whatsapp_contact: string | null;
      } | null = null;
      if (member.company_id) {
        const { data } = await (matchClient as any)
          .from("profiles")
          .select("display_name, email_contact, whatsapp_contact")
          .eq("company_id", member.company_id)
          .maybeSingle();
        matchRow = (data ?? null) as typeof matchRow;
      }

      return {
        full_name: sharedRow?.full_name ?? null,
        personal_phone: sharedRow?.phone ?? null,
        business_display_name: matchRow?.display_name ?? null,
        business_email: matchRow?.email_contact ?? null,
        business_phone: matchRow?.whatsapp_contact ?? null,
      };
    },
    staleTime: 0,
  });
}

/**
 * Edita contatos do membro nos 2 lados:
 *  - shared.profiles (full_name, phone — info pessoal/cadastro)
 *  - match.profiles (display_name, email_contact, whatsapp_contact — info
 *    comercial pública no Match, por company_id)
 *
 * Email do login fica fora (mudar quebra auth). RLS já existente cobre
 * ambos os caminhos pra admin.
 */
export function useUpdateMemberContact() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: {
      userId: string;
      companyId: string | null;
      full_name?: string | null;
      personal_phone?: string | null;
      business_display_name?: string | null;
      business_email?: string | null;
      business_phone?: string | null;
    }) => {
      // 1) Atualiza shared.profiles
      const sharedPatch: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (params.full_name !== undefined) sharedPatch.full_name = params.full_name;
      if (params.personal_phone !== undefined) sharedPatch.phone = params.personal_phone;
      if (Object.keys(sharedPatch).length > 1) {
        const { error } = await supabase
          .schema("shared")
          .from("profiles")
          .update(sharedPatch)
          .eq("id", params.userId);
        if (error) throw error;
      }

      // 2) Atualiza match.profiles (só se houver companyId E pelo menos um campo)
      const matchPatch: Record<string, unknown> = {};
      if (params.business_display_name !== undefined) {
        matchPatch.display_name = params.business_display_name;
      }
      if (params.business_email !== undefined) {
        matchPatch.email_contact = params.business_email;
      }
      if (params.business_phone !== undefined) {
        matchPatch.whatsapp_contact = params.business_phone;
      }
      if (params.companyId && Object.keys(matchPatch).length > 0) {
        const { error } = await (matchClient as any)
          .from("profiles")
          .update(matchPatch)
          .eq("company_id", params.companyId);
        if (error) throw error;
      }
    },
    onSuccess: (_data, vars) => {
      toast.success("Contato atualizado");
      qc.invalidateQueries({ queryKey: MEMBERS_KEY });
      qc.invalidateQueries({ queryKey: ["match-member-contact", vars.userId, vars.companyId] });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Erro ao atualizar contato");
    },
  });
}

export type BulkAction = "activate" | "revoke" | "remove";

/**
 * Bulk: aplica ação em N users de uma vez. activate/revoke alteram
 * revoked_at; remove DELETE da row (CS precisa re-grant pra trazer de volta).
 * Mesma RLS do toggle individual — só admin passa.
 */
export function useBulkMatchAccess() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: { action: BulkAction; userIds: string[] }) => {
      const { action, userIds } = params;
      if (userIds.length === 0) return { affected: 0 };
      const { data: uc, error: ucErr } = await supabase
        .schema("shared")
        .from("users_companies")
        .select("company_id")
        .in("user_id", userIds);
      if (ucErr) throw ucErr;
      const companyIds = Array.from(
        new Set(((uc ?? []) as Array<{ company_id: string }>).map((r) => r.company_id)),
      );
      if (companyIds.length === 0) return { affected: 0 };
      const table = supabase.schema("shared").from("company_entitlements");
      if (action === "remove") {
        const { error, count } = await table
          .delete({ count: "exact" })
          .in("company_id", companyIds)
          .eq("product", "match");
        if (error) throw error;
        return { affected: count ?? userIds.length };
      }
      const status = action === "revoke" ? "revoked" : "active";
      const { error, count } = await table
        .update({ status }, { count: "exact" })
        .in("company_id", companyIds)
        .eq("product", "match");
      if (error) throw error;
      return { affected: count ?? userIds.length };
    },
    onSuccess: (data, vars) => {
      const labels: Record<BulkAction, string> = {
        activate: "ativados",
        revoke: "desativados",
        remove: "removidos",
      };
      toast.success(`${data.affected} membro(s) ${labels[vars.action]}`);
      qc.invalidateQueries({ queryKey: MEMBERS_KEY });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Erro na ação em massa");
    },
  });
}
