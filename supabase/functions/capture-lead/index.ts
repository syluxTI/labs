import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";

const FN = "capture-lead";
const log = createLogger(FN);

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

interface LeadRequest {
  email: string;
  full_name?: string;
  telefone?: string;
  cargo?: string;
  product_slug: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const t0 = performance.now();
  try {
    const body: LeadRequest = await req.json();

    // Validate required fields
    if (!body.email || !isValidEmail(body.email)) {
      return new Response(
        JSON.stringify({ error: "E-mail inválido" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!body.product_slug || typeof body.product_slug !== "string" || body.product_slug.trim().length === 0) {
      return new Response(
        JSON.stringify({ error: "product_slug é obrigatório" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { autoRefreshToken: false, persistSession: false } }
    );

    const sanitizedEmail = body.email.trim().toLowerCase();
    const productSlug = body.product_slug.trim().toLowerCase();

    const { data, error } = await supabaseAdmin
      .schema("leads")
      .from("leads")
      .upsert(
        {
          email: sanitizedEmail,
          full_name: body.full_name?.trim() || null,
          telefone: body.telefone?.trim() || null,
          cargo: body.cargo?.trim() || null,
          product_slug: productSlug,
          utm_source: body.utm_source?.trim() || null,
          utm_medium: body.utm_medium?.trim() || null,
          utm_campaign: body.utm_campaign?.trim() || null,
          utm_content: body.utm_content?.trim() || null,
        },
        { onConflict: "email,product_slug" }
      )
      .select("id")
      .single();

    if (error) {
      log.error("lead_upsert_failed", { error: String(error), durationMs: performance.now() - t0 });
      return new Response(
        JSON.stringify({ error: "Erro ao salvar lead" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    log.info("success", { leadId: data.id, durationMs: performance.now() - t0 });
    return new Response(
      JSON.stringify({ success: true, id: data.id }),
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
