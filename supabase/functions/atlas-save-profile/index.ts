// atlas-save-profile
//
// Escrita do cadastro do usuário Atlas a partir de /atlas/editar-dados.
//
// Fase 2c: o destino é shared.profiles (pessoa) + shared.companies (empresa) +
// a atividade sintética 'onboarding-atlas' (dores/expectativas, que são dado DO
// PRODUTO — BRL-295 tirou main_pain_points de shared.companies de propósito).
// atlas.business_profiles não é mais escrita.
//
// Por que uma edge function em vez de escrever direto do front: criar empresa
// em shared.companies é privilégio de staff na RLS ("Staff can manage
// companies"), e o usuário do Atlas precisa poder criar a dele no primeiro
// preenchimento. UPDATE ele até poderia fazer (user_owns_company), mas manter
// leitura e escrita com o mesmo mapeamento num lugar só evita divergência com
// atlas-enroll.
//
// Contrato:
//   - Requer Authorization: Bearer <jwt>. Escreve SEMPRE para o dono do token
//     (nunca aceita user_id do body).
//   - Body: mesmos campos do formulário de enrollment.
//   - Retorna { ok: true, company_id }.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { revenueBracketToNumeric } from "../_shared/revenue-brackets.ts";
import { toE164BrPhone } from "../_shared/br-phone.ts";
import { ensureMembership } from "../_shared/entitlements.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const MAX_TEXT = 2000;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function readStr(v: unknown, max = MAX_TEXT): string | null {
  if (typeof v !== "string") return null;
  const trimmed = v.trim();
  return trimmed.length === 0 ? null : trimmed.slice(0, max);
}

function readInt(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

function readNum(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function readBool(v: unknown): boolean | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "boolean") return v;
  if (typeof v === "string") {
    const s = v.toLowerCase();
    if (s === "true" || s === "sim" || s === "yes") return true;
    if (s === "false" || s === "nao" || s === "não" || s === "no") return false;
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Missing authorization" }, 401);
    const token = authHeader.replace("Bearer ", "");

    const anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    const { data: { user }, error: authError } = await anonClient.auth.getUser(token);
    if (authError || !user) return json({ error: "Unauthorized" }, 401);
    const userId = user.id;

    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const body = await req.json().catch(() => ({}));

    const fullName = readStr(body?.full_name, 200);
    if (!fullName || fullName.length < 2) {
      return json({ error: "Nome completo obrigatório." }, 400);
    }

    // ── Pessoa ──────────────────────────────────────────────────────────────
    // Aqui, ao contrário do enroll, o usuário ESTÁ editando: sobrescrevemos.
    const { data: profile, error: profErr } = await admin
      .schema("shared")
      .from("profiles")
      .select("id, accepted_terms_at")
      .eq("id", userId)
      .maybeSingle();
    if (profErr || !profile) {
      console.error("shared.profiles read", profErr);
      return json({ error: "Erro ao salvar suas informações." }, 500);
    }

    {
      const { error } = await admin
        .schema("shared")
        .from("profiles")
        .update({
          full_name: fullName,
          phone: toE164BrPhone(readStr(body?.phone, 40)),
          instagram_personal: readStr(body?.instagram_personal, 200),
          linkedin_personal: readStr(body?.linkedin_personal, 400),
          accepted_terms_at: profile.accepted_terms_at ?? new Date().toISOString(),
        })
        .eq("id", userId);
      if (error) {
        console.error("shared.profiles update", error);
        return json({ error: "Erro ao salvar suas informações." }, 500);
      }
    }

    // ── Empresa ─────────────────────────────────────────────────────────────
    const companyName = readStr(body?.company_name, 200);

    // Fase 3 TI-390: shared.profiles.company_id não existe mais — a empresa do
    // usuário sai da pertença em shared.users_companies. A ordem replica
    // shared.user_first_company (granted_at, company_id), que é o critério da
    // view de compat public.profiles.company_id e o mesmo que useAtlasProfile
    // usa na leitura: sem isso, quem tem mais de uma pertença poderia ver uma
    // empresa no formulário e gravar em outra.
    let companyId: string | null = null;
    {
      const { data: memberships, error: memberReadErr } = await admin
        .schema("shared")
        .from("users_companies")
        .select("company_id")
        .eq("user_id", userId)
        .order("granted_at", { ascending: true })
        .order("company_id", { ascending: true })
        .limit(1);
      if (memberReadErr) {
        console.error("users_companies read", memberReadErr);
        return json({ error: "Erro ao salvar os dados da empresa." }, 500);
      }
      companyId =
        ((memberships ?? []) as Array<{ company_id: string }>)[0]?.company_id ?? null;
    }

    if (companyName) {
      const companyFields = {
        name: companyName,
        segment: readStr(body?.segment, 120),
        services_description: readStr(body?.main_product, 150),
        years_in_business: readInt(body?.years_in_business),
        number_employees: readInt(body?.number_employees)?.toString() ?? null,
        // O <select> manda rótulo de faixa; a coluna shared é NUMERIC.
        current_monthly_revenue: revenueBracketToNumeric(body?.current_monthly_revenue),
        projected_annual_revenue: readNum(body?.projected_annual_revenue),
        average_ticket: readNum(body?.average_ticket),
        has_partners: readBool(body?.has_partners),
        website: readStr(body?.website, 400),
        instagram_handle: readStr(body?.instagram_enterprise, 200),
        linkedin_handle: readStr(body?.linkedin_company, 400),
      };

      if (companyId) {
        const { error } = await admin
          .schema("shared")
          .from("companies")
          .update(companyFields)
          .eq("id", companyId);
        if (error) {
          console.error("companies update", error);
          return json({ error: "Erro ao salvar os dados da empresa." }, 500);
        }
      } else {
        // Primeiro preenchimento (ou usuário que se inscreveu sem empresa).
        const { data: newCompany, error: compErr } = await admin
          .schema("shared")
          .from("companies")
          .insert({
            ...companyFields,
            source: "atlas",
            journey_status: "client_registered",
            is_active: false,
          })
          .select("id")
          .single();
        if (compErr || !newCompany) {
          console.error("companies insert", compErr);
          return json({ error: "Erro ao salvar os dados da empresa." }, 500);
        }
        companyId = newCompany.id as string;
        const linkErr = await ensureMembership(admin, companyId, userId);
        if (linkErr) {
          console.error("users_companies upsert", linkErr);
          return json({ error: "Erro ao salvar os dados da empresa." }, 500);
        }
      }
    }

    // ── Dores e expectativas (atividade de onboarding) ───────────────────────
    {
      const expectations = readStr(body?.atlas_expectations, 4000);
      const painPoints = readStr(body?.main_pain_points, 4000);
      const input: Record<string, string> = {};
      if (expectations) input.atlas_expectations = expectations;
      if (painPoints) input.main_pain_points = painPoints;

      const { data: existing } = await admin
        .schema("atlas")
        .from("activity_submissions")
        .select("id")
        .eq("user_id", userId)
        .eq("activity_key", "onboarding-atlas")
        .limit(1)
        .maybeSingle();

      if (existing) {
        const { error } = await admin
          .schema("atlas")
          .from("activity_submissions")
          .update({ input })
          .eq("id", existing.id);
        if (error) console.error("onboarding-atlas update", error);
      } else if (Object.keys(input).length > 0) {
        const { error } = await admin
          .schema("atlas")
          .from("activity_submissions")
          .insert({
            user_id: userId,
            activity_key: "onboarding-atlas",
            day: 0,
            bloco_id: 0,
            input,
            output: {},
          });
        if (error) console.error("onboarding-atlas insert", error);
      }
    }

    return json({ ok: true, company_id: companyId });
  } catch (err) {
    console.error("atlas-save-profile unhandled", err);
    return json({ error: "Erro interno." }, 500);
  }
});
