import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";

const FN = "track-mini-quiz-progress";
const log = createLogger(FN);
const PRODUCT_SLUG = "mapa-aceleracao-de-receita";

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

interface LeadFields {
  nome: string;
  email: string;
  telefone?: string;
}

interface ProfileFields {
  empresa?: string;
  segmento?: string;
  numero_funcionarios?: string;
  cnpj?: string;
  ticket_medio?: string;
  faturamento_medio?: string;
  possui_crm?: string;
  utiliza_ia?: string;
  quantos_vendedores?: string;
  gestor_projetos?: string;
  area_governanca?: string;
  area_sucesso_cliente?: string;
  trafego_pago?: string;
  melhor_canal_aquisicao?: string;
  diferencial_empresa?: string;
}

interface ProgressSnapshot {
  phase: string;
  pillar_index: number;
  question_index: number;
  answers: Record<string, number>;
}

interface TrackRequest {
  lead: LeadFields;
  profile?: ProfileFields;
  progress?: ProgressSnapshot;
}

function trimOrNull(value: string | undefined | null): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const t0 = performance.now();
  try {
    const body: TrackRequest = await req.json();

    if (!body.lead || !body.lead.email || !isValidEmail(body.lead.email)) {
      return new Response(
        JSON.stringify({ error: "E-mail inválido" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!body.lead.nome || body.lead.nome.trim().length === 0) {
      return new Response(
        JSON.stringify({ error: "Nome é obrigatório" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    const sanitizedEmail = body.lead.email.trim().toLowerCase();

    const { data: lead, error: leadError } = await supabaseAdmin
      .schema("leads")
      .from("leads")
      .upsert(
        {
          email: sanitizedEmail,
          full_name: body.lead.nome.trim(),
          telefone: trimOrNull(body.lead.telefone),
          product_slug: PRODUCT_SLUG,
        },
        { onConflict: "email,product_slug" }
      )
      .select("id")
      .single();

    if (leadError || !lead) {
      log.error("lead_upsert_failed", { error: String(leadError), durationMs: performance.now() - t0 });
      return new Response(
        JSON.stringify({ error: "Erro ao salvar lead" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (body.profile) {
      const { error: profileError } = await supabaseAdmin
        .schema("leads")
        .from("mini_quiz_profile")
        .upsert(
          {
            lead_id: lead.id,
            empresa: trimOrNull(body.profile.empresa),
            segmento: trimOrNull(body.profile.segmento),
            numero_funcionarios: trimOrNull(body.profile.numero_funcionarios),
            cnpj: trimOrNull(body.profile.cnpj),
            ticket_medio: trimOrNull(body.profile.ticket_medio),
            faturamento_medio: trimOrNull(body.profile.faturamento_medio),
            possui_crm: trimOrNull(body.profile.possui_crm),
            utiliza_ia: trimOrNull(body.profile.utiliza_ia),
            quantos_vendedores: trimOrNull(body.profile.quantos_vendedores),
            gestor_projetos: trimOrNull(body.profile.gestor_projetos),
            area_governanca: trimOrNull(body.profile.area_governanca),
            area_sucesso_cliente: trimOrNull(body.profile.area_sucesso_cliente),
            trafego_pago: trimOrNull(body.profile.trafego_pago),
            melhor_canal_aquisicao: trimOrNull(body.profile.melhor_canal_aquisicao),
            diferencial_empresa: trimOrNull(body.profile.diferencial_empresa),
            updated_at: new Date().toISOString(),
          },
          { onConflict: "lead_id" }
        );
      if (profileError) {
        log.error("profile_upsert_failed", { leadId: lead.id, error: String(profileError) });
      }
    }

    if (body.progress) {
      const { error: progressError } = await supabaseAdmin
        .schema("leads")
        .from("mini_quiz_progress")
        .upsert(
          {
            lead_id: lead.id,
            phase: body.progress.phase,
            pillar_index: body.progress.pillar_index,
            question_index: body.progress.question_index,
            answers: body.progress.answers ?? {},
            updated_at: new Date().toISOString(),
          },
          { onConflict: "lead_id" }
        );
      if (progressError) {
        log.error("progress_upsert_failed", { leadId: lead.id, error: String(progressError) });
      }
    }

    log.info("success", { leadId: lead.id, durationMs: performance.now() - t0 });
    return new Response(
      JSON.stringify({ success: true, lead_id: lead.id }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    captureError(error, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(error), durationMs: performance.now() - t0 });
    await flush();
    return new Response(
      JSON.stringify({ error: "Erro interno" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
