// salus-claim-event
//
// Existing brllabs users who land on /salus/acesso/<slug> and click "Já tem
// uma conta?" sign in with their existing creds and then call this function
// with the event slug + access_code they typed at the gate. The access_code
// is the proof-of-invite (they were physically at the event); this function
// validates it server-side and then grants Salus access:
//
//   • shared.product_access (salus, granted_at=now, revoked_at=NULL)
//   • salus.user_roles (student) — never demotes an existing admin
//   • salus.event_enrollments (user_id, event_id)
//
// The frontend then navigates the user to /salus/editar-dados — the standard
// cadastro page — so they can fill in/edit their business profile.
//
// Auth: the caller's JWT identifies the user. The function does NOT trust
// any user_id passed in the body. The shared.product_access + salus tables
// are written with the service role to bypass RLS.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { grantUserProduct } from "../_shared/entitlements.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function readStr(v: unknown, max = 256): string | null {
  if (typeof v !== "string") return null;
  const trimmed = v.trim();
  return trimmed.length === 0 ? null : trimmed.slice(0, max);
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

    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const body = await req.json().catch(() => ({}));
    const eventSlug = readStr(body?.event_slug, 64);
    const accessCode = readStr(body?.access_code, 32);
    if (!eventSlug) return json({ error: "Código do evento ausente." }, 400);
    if (!accessCode) return json({ error: "Informe o código do evento." }, 400);

    const { data: event, error: eventErr } = await admin
      .schema("salus")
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

    // Grant por empresa (Fase 2 TI-390): entitlement salus nas empresas do
    // usuário (cria empresa de fallback se não houver nenhuma).
    {
      const err = await grantUserProduct(
        admin,
        user.id,
        "salus",
        "salus:standard",
        `Empresa de ${(user.user_metadata?.full_name as string) ?? user.email ?? "cliente"}`,
      );
      if (err) {
        console.error("company_entitlements grant", err);
        return json({ error: "Erro ao conceder acesso ao Pulso." }, 500);
      }
    }

    // Salus role — v2: insere 'client' só se não há role no produto (admins
    // mantêm a linha 'admin'; evita 2ª linha, que quebraria .maybeSingle()).
    {
      const { data: existingRole, error: checkError } = await admin
        .schema("shared")
        .from("user_roles_v2")
        .select("role")
        .eq("user_id", user.id)
        .eq("product", "salus")
        .limit(1)
        .maybeSingle();
      if (checkError) {
        console.error("user_roles_v2 check", checkError);
        return json({ error: "Erro ao registrar papel no Pulso." }, 500);
      }
      if (!existingRole) {
        const { error } = await admin
          .schema("shared")
          .from("user_roles_v2")
          .insert({ user_id: user.id, product: "salus", role: "client" });
        if (error) {
          console.error("user_roles_v2 insert", error);
          return json({ error: "Erro ao registrar papel no Pulso." }, 500);
        }
      }
    }

    // Event cohort marker.
    {
      const { error } = await admin
        .schema("salus")
        .from("event_enrollments")
        .upsert(
          {
            user_id: user.id,
            event_id: event.id,
            enrolled_at: new Date().toISOString(),
          },
          { onConflict: "user_id" },
        );
      if (error) {
        console.error("event_enrollments upsert", error);
        return json({ error: "Erro ao registrar inscrição no evento." }, 500);
      }
    }

    return json({
      user_id: user.id,
      event: { slug: event.slug, name: event.name },
    });
  } catch (err) {
    console.error("salus-claim-event unhandled", err);
    return json({ error: "Erro interno." }, 500);
  }
});
