import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { grantUserProduct } from "../_shared/entitlements.ts";

// Grants Maestro access manually, used by admins to provision paid customers
// outside the event-enrollment flow. Writes a minimal row to
// `maestro.business_profiles` (shared across cohorts) and a metadata row to
// `maestro.paid_subscriptions` (admin-granted cohort). The XOR constraint
// trigger between event_enrollments and paid_subscriptions rejects writes
// for users already in event_enrollments, so this function will refuse to
// convert an event attendee into a paid subscriber by accident — admins must
// move them explicitly.

const FN = "maestro-admin-grant";
const log = createLogger(FN);

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function readStr(v: unknown, max: number): string | null {
  if (typeof v !== "string") return null;
  const trimmed = v.trim();
  return trimmed.length === 0 ? null : trimmed.slice(0, max);
}

interface UserLookupResult {
  userId: string;
  created: boolean;
}

async function findOrCreateUser(
  admin: ReturnType<typeof createClient>,
  email: string,
  fullName: string,
): Promise<UserLookupResult | { error: string }> {
  const { data: existingId, error: rpcErr } = await admin
    .schema("maestro")
    .rpc("find_user_id_by_email", { p_email: email });
  if (rpcErr) return { error: `find_user_id_by_email failed: ${rpcErr.message}` };
  if (existingId) return { userId: existingId as string, created: false };

  // Random password — admin shares the magiclink we return below; user can
  // also use the standard "esqueci minha senha" flow.
  const password = crypto.randomUUID() + crypto.randomUUID();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    password,
    user_metadata: { full_name: fullName, enrolled_via: "admin_grant" },
  });
  if (error || !data.user) {
    return { error: `createUser failed: ${error?.message ?? "no user returned"}` };
  }
  return { userId: data.user.id, created: true };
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

    // 2. Authorize: caller must be a Maestro admin.
    const { data: callerRole, error: roleErr } = await admin
      .schema("shared")
      .from("user_roles_v2")
      .select("role")
      .eq("user_id", caller.id)
      .eq("product", "maestro")
      .eq("role", "admin")
      .maybeSingle();
    if (roleErr || !callerRole) return json({ error: "Acesso negado" }, 403);

    // 3. Validate input.
    const body = await req.json().catch(() => ({}));
    const explicitUserId = readStr(body?.user_id, 64);
    const email = readStr(body?.email, 254)?.toLowerCase() ?? null;
    const fullName = readStr(body?.full_name, 200);

    if (explicitUserId && !UUID_RE.test(explicitUserId)) {
      return json({ error: "user_id inválido." }, 400);
    }
    if (!explicitUserId && (!email || !EMAIL_RE.test(email))) {
      return json({ error: "Informe um e-mail válido." }, 400);
    }
    if (!explicitUserId && (!fullName || fullName.length < 2)) {
      return json({ error: "Nome completo obrigatório." }, 400);
    }

    // 4. Resolve target user. If user_id was given, verify it exists; otherwise
    // find-or-create by email.
    let userId: string;
    let created = false;
    let resolvedEmail = email ?? "";

    if (explicitUserId) {
      const { data: existing, error: getErr } = await admin.auth.admin.getUserById(explicitUserId);
      if (getErr || !existing?.user) return json({ error: "Usuário não encontrado." }, 404);
      userId = existing.user.id;
      resolvedEmail = existing.user.email ?? resolvedEmail;
    } else {
      const result = await findOrCreateUser(admin, email!, fullName!);
      if ("error" in result) {
        log.error("findOrCreateUser_failed", { error: result.error, durationMs: performance.now() - t0 });
        return json({ error: "Não foi possível criar o acesso. Tente novamente." }, 500);
      }
      userId = result.userId;
      created = result.created;
    }

    // 5. (removido — BRL-223) maestro.profiles não recebe mais display_name:
    // shared.profiles.full_name é a fonte única. Usuário novo já ganha o nome
    // via trigger handle_new_user (user_metadata.full_name); usuário existente
    // mantém o nome do shared — nunca sobrescrever com o que o admin digitou.

    // 6. Maestro role. Idempotent — if the user is already 'admin' we don't
    // want to demote them to 'student'. v2: insere 'client' só se não há role
    // no produto (evita 2ª linha, que quebraria .maybeSingle() nos leitores).
    {
      const { data: existingRole, error: checkError } = await admin
        .schema("shared")
        .from("user_roles_v2")
        .select("role")
        .eq("user_id", userId)
        .eq("product", "maestro")
        .limit(1)
        .maybeSingle();
      if (checkError) {
        log.error("user_roles_v2_check_failed", { error: String(checkError), userId });
        return json({ error: "Erro ao conceder acesso." }, 500);
      }
      if (!existingRole) {
        const { error } = await admin
          .schema("shared")
          .from("user_roles_v2")
          .insert({ user_id: userId, product: "maestro", role: "client" });
        if (error) {
          log.error("user_roles_v2_insert_failed", { error: String(error), userId });
          return json({ error: "Erro ao conceder acesso." }, 500);
        }
      }
    }

    // 7. Product entitlement (Fase 2 TI-390): por empresa — entitlement
    // maestro nas empresas do usuário (cria empresa de fallback quando o
    // usuário recém-criado ainda não tem nenhuma). Re-grant após revoke
    // reativa o status do entitlement.
    {
      const err = await grantUserProduct(
        admin,
        userId,
        "maestro",
        "maestro:pro",
        `Empresa de ${fullName ?? resolvedEmail}`,
      );
      if (err) {
        log.error("company_entitlements_grant_failed", { error: err, userId });
        return json({ error: "Erro ao conceder o produto." }, 500);
      }
    }

    // 8. (removido — BRL-223 Fase 2b) maestro.business_profiles foi
    // quarentenada; shared.profiles (criada pelo bootstrap/trigger
    // handle_new_user) é a fonte de pessoa, e a empresa nasce em
    // shared.companies via /maestro/editar-dados (RPC create_my_company).

    // 9. Paid subscription row — admin metadata for this cohort. The XOR
    // constraint trigger between event_enrollments and paid_subscriptions
    // rejects writes for users already in event_enrollments; surface that
    // case as a structured 409 so the admin UI can render an actionable
    // message instead of a generic 500.
    {
      const paidRow = {
        user_id: userId,
        granted_at: new Date().toISOString(),
        granted_by: caller.id,
      };
      const { error } = await admin
        .schema("maestro")
        .from("paid_subscriptions")
        .upsert(paidRow, { onConflict: "user_id" });
      if (error) {
        const msg = String(error.message ?? error);
        if (msg.includes("already an event attendee")) {
          log.warn("paid_subscriptions_xor_violation", { userId });
          return json(
            {
              error:
                "Este usuário já participa de um evento. Remova-o do evento antes de conceder acesso direto/pago.",
              code: "ALREADY_EVENT_USER",
            },
            409,
          );
        }
        log.error("paid_subscriptions_upsert_failed", { error: msg, userId });
        return json({ error: "Erro ao gravar o registro de cliente pago." }, 500);
      }
    }

    // 10. Magiclink for the admin to share with the user.
    let magiclink: string | null = null;
    let tokenHash: string | null = null;
    if (resolvedEmail) {
      const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
        type: "magiclink",
        email: resolvedEmail,
      });
      if (linkErr) {
        log.warn("generateLink_failed", { error: String(linkErr), userId });
      } else {
        magiclink = linkData?.properties?.action_link ?? null;
        tokenHash = linkData?.properties?.hashed_token ?? null;
      }
    }

    log.info("success", {
      userId,
      created,
      hasMagiclink: !!magiclink,
      durationMs: performance.now() - t0,
    });
    return json({
      success: true,
      user_id: userId,
      email: resolvedEmail,
      created,
      magiclink,
      token_hash: tokenHash,
    });
  } catch (error) {
    captureError(error, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(error), durationMs: performance.now() - t0 });
    await flush();
    return json({ error: "Erro interno. Tente novamente." }, 500);
  }
});
