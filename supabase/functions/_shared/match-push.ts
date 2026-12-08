// Web Push (VAPID) do PWA do BRL Match (/m).
//
// Segredos: MATCH_VAPID_PUBLIC_KEY / MATCH_VAPID_PRIVATE_KEY (par P-256 em
// base64url) e MATCH_VAPID_SUBJECT (https:// ou mailto:). Sem eles o envio vira
// no-op ("skipped") — push é sempre melhor esforço e nunca derruba a ação
// principal (match, mensagem).
//
// Inscrições em match.push_subscriptions; preferências em
// match.notification_prefs (sem linha = tudo ligado). Inscrição que o serviço
// de push devolve 404/410 (aparelho desinstalou/revogou) é apagada.
import webpush from "npm:web-push@3.6.7";

export type PushKind = "matches" | "messages";

export interface PushPayload {
  title: string;
  body: string;
  /** Caminho dentro do PWA, ex.: /m/matches. Aberto ao tocar na notificação. */
  url: string;
  /** Notificações com a mesma tag se substituem (ex.: uma por conversa). */
  tag?: string;
}

export interface PushResult {
  sent: number;
  failed: number;
  removed: number;
  skipped?: string;
}

interface Subscription {
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
}

let vapidReady: boolean | null = null;

function ensureVapid(): boolean {
  if (vapidReady !== null) return vapidReady;
  const pub = Deno.env.get("MATCH_VAPID_PUBLIC_KEY");
  const prv = Deno.env.get("MATCH_VAPID_PRIVATE_KEY");
  const subject = Deno.env.get("MATCH_VAPID_SUBJECT") ?? "https://brllabs.com.br";
  if (!pub || !prv) {
    vapidReady = false;
    return false;
  }
  webpush.setVapidDetails(subject, pub, prv);
  vapidReady = true;
  return true;
}

/**
 * Envia `payload` para todos os aparelhos dos `userIds` que não desligaram o
 * tipo `kind` nas preferências. `admin` é um client com service role.
 */
export async function pushToUsers(
  // deno-lint-ignore no-explicit-any
  admin: any,
  userIds: string[],
  kind: PushKind,
  payload: PushPayload,
): Promise<PushResult> {
  const result: PushResult = { sent: 0, failed: 0, removed: 0 };
  const unique = Array.from(new Set(userIds.filter(Boolean)));
  if (unique.length === 0) return { ...result, skipped: "no_recipients" };
  if (!ensureVapid()) return { ...result, skipped: "no_vapid_keys" };

  const match = admin.schema("match");
  const prefColumn = kind === "matches" ? "push_matches" : "push_messages";
  const { data: prefs } = await match
    .from("notification_prefs")
    .select(`user_id, ${prefColumn}`)
    .in("user_id", unique);
  const optedOut = new Set(
    // deno-lint-ignore no-explicit-any
    ((prefs ?? []) as any[]).filter((p) => p[prefColumn] === false).map((p) => p.user_id),
  );
  const targets = unique.filter((id) => !optedOut.has(id));
  if (targets.length === 0) return { ...result, skipped: "opted_out" };

  const { data: subs, error } = await match
    .from("push_subscriptions")
    .select("user_id, endpoint, p256dh, auth")
    .in("user_id", targets);
  if (error) {
    console.error("match-push: falha ao ler inscrições", error);
    return { ...result, skipped: "subscriptions_error" };
  }
  const list = (subs ?? []) as Subscription[];
  if (list.length === 0) return { ...result, skipped: "no_subscriptions" };

  const body = JSON.stringify(payload);
  const gone: string[] = [];
  await Promise.all(
    list.map(async (s) => {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          body,
          { TTL: 60 * 60 * 24, urgency: "high" },
        );
        result.sent++;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          gone.push(s.endpoint);
        } else {
          result.failed++;
          console.error("match-push: envio falhou", status ?? (err as Error).message);
        }
      }
    }),
  );

  if (gone.length > 0) {
    await match.from("push_subscriptions").delete().in("endpoint", gone);
    result.removed = gone.length;
  }
  return result;
}

/** Usuários das empresas indicadas que têm acesso ao Match (exceto `exceptUserId`). */
export async function matchUsersOfCompanies(
  // deno-lint-ignore no-explicit-any
  admin: any,
  companyIds: string[],
  exceptUserId?: string,
): Promise<string[]> {
  if (companyIds.length === 0) return [];
  const { data } = await admin
    .schema("shared")
    .from("users_companies")
    .select("user_id")
    .in("company_id", companyIds);
  const ids = Array.from(
    new Set(((data ?? []) as { user_id: string }[]).map((r) => r.user_id)),
  ).filter((id) => id !== exceptUserId);

  const allowed: string[] = [];
  for (const id of ids) {
    const { data: ok } = await admin
      .schema("shared")
      .rpc("has_product_access", { _user_id: id, _product: "match" });
    if (ok === true) allowed.push(id);
  }
  return allowed;
}
