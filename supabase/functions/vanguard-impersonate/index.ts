import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";

// Lets a Vanguard admin "enter" a client's account without changing the
// client's password. We do NOT hand out a long-lived session here: we mint a
// one-time magic-link token for the target client and return its hashed_token.
// The frontend consumes it with `supabase.auth.verifyOtp({ type: 'magiclink' })`
// to establish a real client session in the admin's browser, then restores the
// stashed admin session on exit. See src/lib/impersonation.ts.
//
// Security: caller must be Vanguard internal staff — admin, consultant or cs
// (shared.user_roles_v2). The target must be a *client* — we refuse to
// impersonate internal staff. Three kinds of client qualify (BRL-248, BRL-245):
//   - clients with role "client" for ANY product in user_roles_v2 — Vanguard
//     clients, but also paid clients of event products (e.g. Maestro paid
//     subscribers promoted from event_enrollments, which drops their enrollment
//     row via the event-XOR-paid rule);
//   - event accounts (Pulso/Atlas/Maestro): no user_roles_v2 row at all, so we
//     validate them by their enrollment in {salus|atlas|maestro}.event_enrollments.

const FN = "vanguard-impersonate";
const log = createLogger(FN);

// Internal roles allowed to "enter" a client account.
const ALLOWED_CALLER_ROLES = new Set(["admin", "consultant", "cs"]);

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Schemas dos produtos de evento, na mesma ordem usada pelo Hub (UsuariosTab).
const EVENT_SCHEMAS = ["salus", "atlas", "maestro"];

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function vanguardRole(
  admin: ReturnType<typeof createClient>,
  userId: string,
): Promise<string | null> {
  const { data, error } = await admin
    .schema("shared")
    .from("user_roles_v2")
    .select("role")
    .eq("user_id", userId)
    .eq("product", "vanguard")
    .maybeSingle();
  if (error) throw error;
  return (data?.role as string | undefined) ?? null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const t0 = performance.now();
  try {
    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // 1. Authenticate the caller.
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Não autorizado" }, 401);
    const token = authHeader.replace("Bearer ", "");
    const { data: { user: caller }, error: authError } = await admin.auth.getUser(token);
    if (authError || !caller) return json({ error: "Token inválido" }, 401);

    // 2. Authorize: caller must be Vanguard internal staff (admin/consultant/cs).
    const callerRole = await vanguardRole(admin, caller.id).catch(() => null);
    if (!callerRole || !ALLOWED_CALLER_ROLES.has(callerRole)) {
      return json({ error: "Acesso negado" }, 403);
    }

    // 3. Validate input.
    const body = await req.json().catch(() => ({}));
    const targetUserId = typeof body?.user_id === "string" ? body.user_id.trim() : "";
    if (!UUID_RE.test(targetUserId)) return json({ error: "user_id inválido." }, 400);

    // 4. Resolve target user and confirm it's a client (never staff).
    const { data: target, error: getErr } = await admin.auth.admin.getUserById(targetUserId);
    if (getErr || !target?.user) return json({ error: "Usuário não encontrado." }, 404);
    const targetEmail = target.user.email;
    if (!targetEmail) return json({ error: "O usuário não possui e-mail." }, 400);

    // Any non-client role in ANY product means internal staff — hard refusal.
    const { data: targetRoles, error: targetRolesErr } = await admin
      .schema("shared")
      .from("user_roles_v2")
      .select("product, role")
      .eq("user_id", targetUserId);
    if (targetRolesErr) throw targetRolesErr;
    const roles = (targetRoles ?? []) as { product: string; role: string }[];
    const isStaff = roles.some((r) => r.role !== "client");

    // Role "client" in ANY product qualifies — covers Vanguard clients and paid
    // clients of event products (BRL-245), who have no event_enrollments row.
    let isClient = !isStaff && roles.some((r) => r.role === "client");
    if (!isStaff && !isClient) {
      // Event accounts have no user_roles_v2 row — accept them if enrolled.
      for (const schema of EVENT_SCHEMAS) {
        const { data: enrollment } = await admin
          .schema(schema)
          .from("event_enrollments")
          .select("user_id")
          .eq("user_id", targetUserId)
          .limit(1)
          .maybeSingle();
        if (enrollment) {
          isClient = true;
          break;
        }
      }
    }

    if (!isClient) {
      log.warn("impersonation_refused_non_client", {
        actor: caller.id,
        target: targetUserId,
        targetRoles: roles,
      });
      return json({ error: "Só é possível acessar contas de clientes." }, 403);
    }

    // 5. Mint a one-time magic-link token for the client.
    const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
      type: "magiclink",
      email: targetEmail,
    });
    const tokenHash = linkData?.properties?.hashed_token ?? null;
    if (linkErr || !tokenHash) {
      log.error("generateLink_failed", { error: String(linkErr), target: targetUserId });
      return json({ error: "Não foi possível iniciar a sessão. Tente novamente." }, 500);
    }

    // 6. Audit.
    log.info("impersonation_issued", {
      actor: caller.id,
      actorRole: callerRole,
      target: targetUserId,
      durationMs: performance.now() - t0,
    });

    return json({ success: true, token_hash: tokenHash, email: targetEmail });
  } catch (error) {
    captureError(error, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(error), durationMs: performance.now() - t0 });
    await flush();
    return json({ error: "Erro interno. Tente novamente." }, 500);
  }
});
