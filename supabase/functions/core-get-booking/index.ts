/**
 * core-get-booking — PUBLIC (verify_jwt=false).
 *
 * Token-only auth. Returns the minimum context the public booking page
 * needs to render: greeting + company name + host first name + the list
 * of available slots for the next ~21 days. Never echoes the host's
 * email/full identity.
 *
 * Status values:
 *   pending  → token is valid and available; slots returned.
 *   consumed → token already booked; show "you already booked".
 *   expired  → past expires_at; show "ask for a new link".
 *   missing  → token unknown.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { fetchHostSlots } from "../_shared/cs-pool.ts";
import { resolveEngagementCsUserId } from "../_shared/cycle-consultant.ts";
import { isSlotWithinLeadTime } from "../_shared/booking-rules.ts";

interface GetPayload {
  token: string;
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { token } = (await req.json()) as GetPayload;
    if (!token || typeof token !== "string") {
      return jsonResponse({ error: "token é obrigatório." }, 400);
    }

    const { data: tokenRow, error: tokenErr } = await admin
      .schema("core")
      .from("booking_tokens")
      .select(
        "id, token, leader_contact_id, engagement_id, cycle_id, host_user_id, expires_at, consumed_at, opened_at, superseded_at",
      )
      .eq("token", token)
      .maybeSingle();

    if (tokenErr) return jsonResponse({ error: tokenErr.message }, 500);
    if (!tokenRow) {
      return jsonResponse({ status: "missing" }, 200);
    }

    const now = new Date();

    // Carimba a abertura ANTES de qualquer branch de status: abrir um link já
    // expirado também conta como "o líder viu o convite" — é o que separa
    // "expirou sem ser aberto" de "abriu e não agendou" no card da Imersão.
    // O sinal é confiável porque /core/book/:token é rota de SPA: o token só
    // chega aqui quando o JS da página roda. Scanner de link corporativo
    // (Safe Links e afins) faz GET na URL, recebe o index.html estático e
    // nunca toca nesta função.
    if (!tokenRow.opened_at) {
      const { error: openErr } = await admin
        .schema("core")
        .from("booking_tokens")
        .update({ opened_at: now.toISOString() })
        .eq("id", tokenRow.id)
        .is("opened_at", null);
      if (openErr) console.error("opened_at_stamp_failed", tokenRow.id, openErr.message);
    }

    if (tokenRow.consumed_at) {
      return jsonResponse({ status: "consumed", expires_at: tokenRow.expires_at }, 200);
    }
    // Antes de `expired`: substituir um token seta `expires_at = now()`, então
    // a ordem inversa mostraria "link expirado" para quem tem um link novo
    // esperando na caixa de entrada.
    if (tokenRow.superseded_at) {
      return jsonResponse({ status: "superseded" }, 200);
    }
    if (new Date(tokenRow.expires_at).getTime() < now.getTime()) {
      return jsonResponse({ status: "expired", expires_at: tokenRow.expires_at }, 200);
    }

    const [contactRes, engagementRes] = await Promise.all([
      admin
        .schema("core")
        .from("leader_contacts")
        .select("full_name, email")
        .eq("id", tokenRow.leader_contact_id)
        .maybeSingle(),
      admin
        .schema("core")
        .from("engagements")
        .select("company_id")
        .eq("id", tokenRow.engagement_id)
        .maybeSingle(),
    ]);

    let companyName = "CORE";
    if (engagementRes.data?.company_id) {
      const { data: company } = await admin
        .schema("shared")
        .from("companies")
        .select("name")
        .eq("id", engagementRes.data.company_id)
        .maybeSingle();
      if (company?.name) companyName = company.name;
    }

    // Host da entrevista de líder: o CS responsável pelo cliente
    // (engagements.cs_user_id). A agenda exibida é a DELE — não a da Renata
    // (que é apenas backup e enxerga a reunião só dentro do app).
    const hostUserId = await resolveEngagementCsUserId(admin, tokenRow.engagement_id);
    if (!hostUserId) {
      // Sem CS atribuído ainda não há agenda pra oferecer. A página pública
      // trata `needs_cs_assignment` mostrando "Aguardando equipe BRL".
      return jsonResponse({
        status: "needs_cs_assignment",
        contact_name: contactRes.data?.full_name ?? null,
        company_name: companyName,
        expires_at: tokenRow.expires_at,
        slots: [],
      });
    }

    const from = new Date();
    const until = new Date();
    until.setDate(until.getDate() + 21);
    const fmt = (d: Date) => d.toISOString().slice(0, 10);

    const [hostRes, rawSlots] = await Promise.all([
      admin
        .schema("shared")
        .from("profiles")
        .select("full_name")
        .eq("id", hostUserId)
        .maybeSingle(),
      fetchHostSlots(admin, hostUserId, fmt(from), fmt(until)),
    ]);
    const hostFirstName = hostRes.data?.full_name?.split(" ")?.[0] ?? "CS";

    // Regra do líder: só permitimos slots com ≥ 24h de antecedência.
    // Filtro server-side; o front também esconde, mas a edge é a fonte
    // de verdade.
    const nowMs = now.getTime();
    const slots = rawSlots.filter(
      (s) => !isSlotWithinLeadTime(s.available_date, s.start_time, nowMs),
    );

    return jsonResponse({
      status: "pending",
      contact_name: contactRes.data?.full_name ?? null,
      company_name: companyName,
      host_first_name: hostFirstName,
      expires_at: tokenRow.expires_at,
      slots,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : "unknown error" },
      500,
    );
  }
});
