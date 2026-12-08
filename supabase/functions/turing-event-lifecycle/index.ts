import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";

const FN = "turing-event-lifecycle";
const log = createLogger(FN);

type Action = "start" | "close" | "reveal";

interface LifecycleRequest {
  event_id: string;
  action: Action;
}

const ALLOWED_TRANSITIONS: Record<Action, { from: string[]; to: string }> = {
  start: { from: ["draft", "closed"], to: "open" },
  close: { from: ["open"], to: "closed" },
  reveal: { from: ["open", "closed"], to: "revealed" },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: "Missing authorization header" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: authErr } = await userClient.auth.getUser();
    if (authErr || !user) {
      return new Response(
        JSON.stringify({ error: "Invalid authentication" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // v2: 'director' foi mapeado para 'admin' na migração — checagem admin-only.
    const { data: roles } = await admin
      .schema("shared")
      .from("user_roles_v2")
      .select("role")
      .eq("user_id", user.id)
      .eq("product", "vanguard");
    const userRoles = (roles ?? []).map((r) => r.role as string);
    if (!userRoles.includes("admin")) {
      return new Response(
        JSON.stringify({ error: "Admin role required" }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const { event_id, action }: LifecycleRequest = await req.json();
    if (!event_id || !action || !ALLOWED_TRANSITIONS[action]) {
      return new Response(
        JSON.stringify({
          error: "event_id and valid action (start|close|reveal) required",
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const { data: event, error: evErr } = await admin
      .from("turing_events")
      .select("id, status")
      .eq("id", event_id)
      .single();

    if (evErr || !event) {
      return new Response(
        JSON.stringify({ error: "Event not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const transition = ALLOWED_TRANSITIONS[action];
    if (!transition.from.includes(event.status)) {
      return new Response(
        JSON.stringify({
          error: `Cannot ${action} an event in status '${event.status}'. Expected one of: ${transition.from.join(", ")}`,
        }),
        { status: 409, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const updates: Record<string, unknown> = { status: transition.to };
    if (action === "start") updates.starts_at = new Date().toISOString();
    if (action === "close") updates.ends_at = new Date().toISOString();
    if (action === "reveal") updates.reveal_at = new Date().toISOString();

    const { error: updErr } = await admin
      .from("turing_events")
      .update(updates)
      .eq("id", event_id);

    if (updErr) {
      log.error("Update failed", { error: updErr.message });
      throw updErr;
    }

    log.info("Event transitioned", {
      event_id,
      from: event.status,
      to: transition.to,
      actor: user.id,
    });

    return new Response(
      JSON.stringify({ event_id, status: transition.to }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    log.error("Unhandled error", { error: String(error) });
    captureError(error, { fn: FN });
    await flush();
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
