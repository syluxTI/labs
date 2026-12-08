import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";

const FN = "turing-assign-participants";
const log = createLogger(FN);

interface AssignRequest {
  event_id: string;
  client_user_ids: string[];
}

// Admin uses this only to designate the ONE lucky client routed to the
// real human (Laine). Everyone else self-assigns to an AI persona via
// public.turing_join_with_persona() when they tap a card in the activity.
// The actual pick + insert/update is delegated to the SQL helper
// public.turing_designate_lucky so it's atomic w.r.t. concurrent self-joins.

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

    const { event_id, client_user_ids }: AssignRequest = await req.json();
    if (!event_id || !Array.isArray(client_user_ids) || client_user_ids.length === 0) {
      return new Response(
        JSON.stringify({ error: "event_id and non-empty client_user_ids required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const { data: personas, error: pErr } = await admin
      .from("turing_personas")
      .select("id, display_name, human_user_id, human_capacity")
      .eq("event_id", event_id);

    if (pErr || !personas || personas.length === 0) {
      return new Response(
        JSON.stringify({ error: "Event has no personas configured" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Delegates to the SQL helper turing_designate_lucky(event, ids[]) which
    // atomically picks one client and either inserts a new lucky row or, if
    // the chosen client already self-joined as AI, promotes their existing
    // row to mode='human'/is_lucky=true. Idempotent — running twice still
    // results in a single lucky participant per event.
    const { data: result, error: rpcErr } = await admin.rpc(
      "turing_designate_lucky",
      {
        p_event_id: event_id,
        p_client_user_ids: client_user_ids,
      },
    );

    if (rpcErr) {
      log.error("Lucky RPC failed", { error: rpcErr.message });
      throw rpcErr;
    }

    log.info("Lucky designation complete", { event_id, result });

    return new Response(
      JSON.stringify({
        ...((result as Record<string, unknown>) ?? {}),
        message:
          (result as { lucky_already_claimed?: boolean })?.lucky_already_claimed
            ? "Lucky already claimed; no change."
            : "Lucky client picked. Other clients self-join via cards.",
      }),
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
