import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { bootstrapAccount, isBootstrapError } from "../_shared/bootstrap-account.ts";
import { revenueBracketToNumeric } from "../_shared/revenue-brackets.ts";
import { checkPassword } from "../_shared/password.ts";
import { toE164BrPhone } from "../_shared/br-phone.ts";
import { ensureMembership, grantEntitlement, grantUserProduct, userCompanyIds } from "../_shared/entitlements.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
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
  if (!Number.isFinite(n)) return null;
  return Math.trunc(n);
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

function validEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const body = await req.json().catch(() => ({}));

    const eventSlug = readStr(body?.event_slug, 64);
    const accessCode = readStr(body?.access_code, 32);
    const dryRun = body?.dry_run === true;
    const email = readStr(body?.email, 254)?.toLowerCase() ?? null;
    const password = readStr(body?.password, 128);
    const fullName = readStr(body?.full_name, 200);
    const acceptedTerms = body?.accepted_terms === true;

    if (!eventSlug) return json({ error: "Código do evento ausente." }, 400);
    if (!accessCode) return json({ error: "Informe o código do evento." }, 400);

    const { data: event, error: eventErr } = await admin
      .schema("atlas")
      .from("enrollment_events")
      .select("id, slug, name, access_code, active")
      .eq("slug", eventSlug)
      .maybeSingle();

    if (eventErr) {
      console.error("event lookup", eventErr);
      return json({ error: "Erro ao validar o evento." }, 500);
    }
    if (!event) return json({ error: "Evento não encontrado." }, 404);
    if (!event.active) return json({ error: "Este evento não está ativo no momento." }, 403);
    if (event.access_code.trim() !== accessCode.trim()) {
      return json({ error: "Código do evento inválido." }, 403);
    }

    // Dry-run: code gate validation only — stop before creating anything.
    if (dryRun) {
      return json({ valid: true, event: { slug: event.slug, name: event.name } });
    }

    if (!email || !validEmail(email)) return json({ error: "E-mail inválido." }, 400);
    if (!fullName || fullName.length < 2) return json({ error: "Nome completo obrigatório." }, 400);
    if (!acceptedTerms) return json({ error: "Você precisa aceitar o tratamento de dados (LGPD)." }, 400);

    // Senha fraca antes era DESCARTADA em silêncio (caía no magic link e o
    // participante achava que tinha senha) — agora vira erro explícito. Sem
    // senha no payload segue sendo inscrição só por magic link.
    if (password) {
      const passwordError = await checkPassword(password, {
        email,
        full_name: fullName,
        company: readStr(body?.company_name, 200),
      });
      if (passwordError) return json({ error: passwordError }, 400);
    }

    const result = await bootstrapAccount(admin, {
      email,
      full_name: fullName,
      auth: {
        kind: "magic_link",
        password_fallback: password ?? undefined,
      },
      user_metadata: { enrolled_via: "atlas_event" },
    });
    if (isBootstrapError(result)) {
      console.error("bootstrapAccount", result.error);
      return json({ error: "Não foi possível criar o acesso. Tente novamente." }, 500);
    }
    const userId = result.user_id;
    const created = result.created;
    const magicLink = result.magic_link;

    // Atlas role — v2: insere 'client' só se o usuário ainda não tem role no
    // produto (não rebaixa admin; evita 2ª linha, que quebraria .maybeSingle()
    // nos leitores).
    {
      const { data: existingRole, error: checkError } = await admin
        .schema("shared")
        .from("user_roles_v2")
        .select("role")
        .eq("user_id", userId)
        .eq("product", "atlas")
        .limit(1)
        .maybeSingle();
      if (checkError) {
        console.error("user_roles_v2 check", checkError);
        return json({ error: "Erro ao conceder acesso." }, 500);
      }
      if (!existingRole) {
        const { error } = await admin
          .schema("shared")
          .from("user_roles_v2")
          .insert({ user_id: userId, product: "atlas", role: "client" });
        if (error) {
          console.error("user_roles_v2 insert", error);
          return json({ error: "Erro ao conceder acesso." }, 500);
        }
      }
    }

    // (Fase 2 TI-390) O entitlement é por empresa e é concedido no bloco de
    // cadastro abaixo, depois que a empresa do enroll é resolvida/criada.

    // Cadastro (Fase 2c, espelha maestro-enroll): pessoa → shared.profiles;
    // empresa → shared.companies. atlas.business_profiles não é mais escrita.
    {
      // Pessoa. Só preenche o que está vazio no shared — o enrollment nunca
      // sobrescreve dado existente. accepted_terms_at registra o PRIMEIRO aceite.
      const { data: profile, error: profErr } = await admin
        .schema("shared")
        .from("profiles")
        .select("id, phone, instagram_personal, linkedin_personal, tiktok_personal, accepted_terms_at")
        .eq("id", userId)
        .maybeSingle();
      if (profErr || !profile) {
        console.error("shared.profiles read", profErr);
        return json({ error: "Erro ao salvar suas informações." }, 500);
      }

      // Empresas do usuário (pertença — Fase 3 TI-390: profiles não tem mais
      // company_id).
      const myCompanyIds = await userCompanyIds(admin, userId);

      const personPatch: Record<string, unknown> = {
        phone: profile.phone ?? toE164BrPhone(readStr(body?.phone, 40)),
        instagram_personal: profile.instagram_personal ?? readStr(body?.instagram_personal, 200),
        linkedin_personal: profile.linkedin_personal ?? readStr(body?.linkedin_personal, 400),
        tiktok_personal: profile.tiktok_personal ?? readStr(body?.tiktok_personal, 200),
        accepted_terms_at: profile.accepted_terms_at ?? new Date().toISOString(),
      };
      {
        const { error } = await admin
          .schema("shared")
          .from("profiles")
          .update(personPatch)
          .eq("id", userId);
        if (error) {
          console.error("shared.profiles update", error);
          return json({ error: "Erro ao salvar suas informações." }, 500);
        }
      }

      // Empresa. Só quando o formulário traz company_name.
      const companyName = readStr(body?.company_name, 200);
      if (companyName) {
        // shared.companies.cnpj tem CHECK ^[0-9]{14}$ e índice único — guarda
        // só dígitos, e qualquer coisa que não tenha 14 vira null em vez de
        // derrubar a inscrição.
        const cnpjDigits = (readStr(body?.cnpj, 32) ?? "").replace(/\D/g, "");
        const cnpj = cnpjDigits.length === 14 ? cnpjDigits : null;

        const companyFields = {
          cnpj,
          segment: readStr(body?.segment, 120),
          services_description: readStr(body?.main_product, 150),
          years_in_business: readInt(body?.years_in_business),
          number_employees: readInt(body?.number_employees)?.toString() ?? null,
          // O form envia um rótulo de faixa; a coluna shared é NUMERIC.
          current_monthly_revenue: revenueBracketToNumeric(body?.current_monthly_revenue),
          projected_annual_revenue: readNum(body?.projected_annual_revenue),
          average_ticket: readNum(body?.average_ticket),
          has_partners: readBool(body?.has_partners),
          website: readStr(body?.website, 400),
          instagram_handle: readStr(body?.instagram_enterprise, 200),
          linkedin_handle: readStr(body?.linkedin_company, 400),
        };

        // Empresa do enroll: reaproveita empresa homônima do usuário; senão
        // cria (primeira ou adicional) + pertença.
        let enrollCompanyId: string | null = null;
        if (myCompanyIds.length > 0) {
          const { data: mine } = await admin
            .schema("shared")
            .from("companies")
            .select("id, name")
            .in("id", myCompanyIds);
          enrollCompanyId =
            ((mine ?? []) as Array<{ id: string; name: string | null }>).find(
              (c) => c.name?.trim().toLowerCase() === companyName.trim().toLowerCase(),
            )?.id ?? null;
        }

        if (!enrollCompanyId) {
          const { data: newCompany, error: compErr } = await admin
            .schema("shared")
            .from("companies")
            .insert({
              name: companyName,
              ...companyFields,
              source: "atlas",
              journey_status: "client_registered",
              is_active: false,
            })
            .select("id")
            .single();
          if (compErr || !newCompany) {
            console.error("companies insert", compErr);
            // 23505 = CNPJ já cadastrado (índice único). Mensagem específica:
            // um genérico "erro ao salvar" deixaria o participante travado no
            // formulário sem saber qual campo corrigir.
            if (compErr?.code === "23505") {
              return json({
                error:
                  "Este CNPJ já possui cadastro na plataforma. Deixe o campo em branco ou entre com a conta existente.",
              }, 409);
            }
            return json({ error: "Erro ao salvar suas informações." }, 500);
          }
          enrollCompanyId = newCompany.id as string;
          const memberErr = await ensureMembership(admin, enrollCompanyId, userId);
          if (memberErr) {
            console.error("users_companies upsert", memberErr);
            return json({ error: "Erro ao salvar suas informações." }, 500);
          }
        }

        // Entitlement atlas na empresa do enroll (Fase 2 TI-390 — o dw
        // trigger de event_enrollments morreu).
        {
          const entErr = await grantEntitlement(admin, enrollCompanyId, "atlas", "atlas:standard");
          if (entErr) {
            console.error("company_entitlements grant", entErr);
            return json({ error: "Erro ao salvar suas informações." }, 500);
          }
        }
      }

      // Form sem empresa: garante o gate mesmo assim (empresa de fallback).
      if (!companyName) {
        const err = await grantUserProduct(
          admin,
          userId,
          "atlas",
          "atlas:standard",
          `Empresa de ${fullName}`,
        );
        if (err) console.error("company_entitlements grant (fallback)", err);
      }
    }

    // Onboarding do Atlas: dores e expectativas são resposta DO PRODUTO
    // (BRL-295), não coluna de empresa. Viram uma submissão sintética
    // 'onboarding-atlas', espelhando maestro-enroll. Idempotente p/ re-enrolls.
    {
      const expectations = readStr(body?.atlas_expectations, 4000);
      const painPoints = readStr(body?.main_pain_points, 4000);
      if (expectations || painPoints) {
        const { data: existing } = await admin
          .schema("atlas")
          .from("activity_submissions")
          .select("id")
          .eq("user_id", userId)
          .eq("activity_key", "onboarding-atlas")
          .limit(1)
          .maybeSingle();
        if (!existing) {
          const input: Record<string, string> = {};
          if (expectations) input.atlas_expectations = expectations;
          if (painPoints) input.main_pain_points = painPoints;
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
          if (error) {
            // Não-fatal: o cadastro já foi salvo; o evento segue.
            console.error("onboarding-atlas insert", error);
          }
        }
      }
    }

    // Event cohort marker.
    {
      const { error } = await admin
        .schema("atlas")
        .from("event_enrollments")
        .upsert(
          { user_id: userId, event_id: event.id, enrolled_at: new Date().toISOString() },
          { onConflict: "user_id" },
        );
      if (error) {
        console.error("event_enrollments upsert", error);
        return json({ error: "Erro ao registrar inscrição no evento." }, 500);
      }
    }

    if (!magicLink) {
      console.error("magic link missing from bootstrap result");
      return json({ error: "Não foi possível criar a sessão." }, 500);
    }

    return json({
      user_id: userId,
      email,
      token_hash: magicLink.hashed_token,
      link_type: "magiclink" as const,
      created,
      event: { slug: event.slug, name: event.name },
    });
  } catch (err) {
    console.error("atlas-enroll unhandled", err);
    return json({ error: "Erro interno." }, 500);
  }
});
