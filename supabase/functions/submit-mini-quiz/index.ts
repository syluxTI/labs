import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";

const FN = "submit-mini-quiz";
const log = createLogger(FN);
const PRODUCT_SLUG = "mapa-aceleracao-de-receita";

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

interface MiniQuizRequest {
  nome: string;
  email: string;
  telefone?: string;
  faturamento_medio?: string;
  empresa?: string;
  segmento?: string;
  ticket_medio?: string;
  cnpj?: string;
  numero_funcionarios?: string;
  possui_crm?: string;
  utiliza_ia?: string;
  quantos_vendedores?: string;
  gestor_projetos?: string;
  area_governanca?: string;
  area_sucesso_cliente?: string;
  trafego_pago?: string;
  melhor_canal_aquisicao?: string;
  diferencial_empresa?: string;
  respostas: Record<string, number>;
  scores: Record<string, number>;
  score_geral: number;
  estagio_geral: string;
  gargalo_principal: string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const t0 = performance.now();
  try {
    const body: MiniQuizRequest = await req.json();

    if (!body.email || !isValidEmail(body.email)) {
      return new Response(
        JSON.stringify({ error: "E-mail inválido" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!body.nome || typeof body.nome !== "string" || body.nome.trim().length === 0) {
      return new Response(
        JSON.stringify({ error: "Nome é obrigatório" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!body.respostas || typeof body.respostas !== "object" || Object.keys(body.respostas).length === 0) {
      return new Response(
        JSON.stringify({ error: "Respostas são obrigatórias" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    const sanitizedEmail = body.email.trim().toLowerCase();

    const { data: lead, error: leadError } = await supabaseAdmin
      .schema("leads")
      .from("leads")
      .upsert(
        {
          email: sanitizedEmail,
          full_name: body.nome.trim(),
          telefone: body.telefone?.trim() || null,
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

    const { error: profileError } = await supabaseAdmin
      .schema("leads")
      .from("mini_quiz_profile")
      .upsert(
        {
          lead_id: lead.id,
          empresa: body.empresa?.trim() || null,
          segmento: body.segmento?.trim() || null,
          numero_funcionarios: body.numero_funcionarios?.trim() || null,
          cnpj: body.cnpj?.trim() || null,
          ticket_medio: body.ticket_medio?.trim() || null,
          faturamento_medio: body.faturamento_medio?.trim() || null,
          possui_crm: body.possui_crm?.trim() || null,
          utiliza_ia: body.utiliza_ia?.trim() || null,
          quantos_vendedores: body.quantos_vendedores?.trim() || null,
          gestor_projetos: body.gestor_projetos?.trim() || null,
          area_governanca: body.area_governanca?.trim() || null,
          area_sucesso_cliente: body.area_sucesso_cliente?.trim() || null,
          trafego_pago: body.trafego_pago?.trim() || null,
          melhor_canal_aquisicao: body.melhor_canal_aquisicao?.trim() || null,
          diferencial_empresa: body.diferencial_empresa?.trim() || null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "lead_id" }
      );

    if (profileError) {
      log.error("profile_upsert_failed", { leadId: lead.id, error: String(profileError) });
    }

    const { data: submission, error: subError } = await supabaseAdmin
      .schema("leads")
      .from("mini_quiz_submissions")
      .insert({
        lead_id: lead.id,
        respostas: body.respostas,
        scores: body.scores,
        score_geral: body.score_geral,
        estagio_geral: body.estagio_geral,
        gargalo_principal: body.gargalo_principal,
      })
      .select("id")
      .single();

    if (subError) {
      log.error("submission_insert_failed", { error: String(subError), durationMs: performance.now() - t0 });
      return new Response(
        JSON.stringify({ error: "Erro ao salvar resultado" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    await supabaseAdmin
      .schema("leads")
      .from("mini_quiz_progress")
      .upsert(
        {
          lead_id: lead.id,
          phase: "results",
          completed_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        { onConflict: "lead_id", ignoreDuplicates: false }
      );

    log.info("success", { leadId: lead.id, submissionId: submission.id, durationMs: performance.now() - t0 });
    return new Response(
      JSON.stringify({ success: true, id: submission.id, lead_id: lead.id }),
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
