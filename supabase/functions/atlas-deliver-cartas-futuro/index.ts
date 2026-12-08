/**
 * atlas-deliver-cartas-futuro
 *
 * Daily cron worker (configured in supabase/migrations/20260527160000_*.sql).
 * Scans atlas.scheduled_cartas for pending rows whose send_at has passed and
 * delivers each via Resend, with the student's hand-drawn signature inlined
 * as an attachment (referenced by `cid:` so Gmail/Outlook don't strip it).
 *
 * Authorization: pg_cron passes the shared ATLAS_DELIVER_CARTAS_CRON_SECRET
 * stored in vault.decrypted_secrets (`atlas_deliver_cartas_cron_secret`).
 * The service-role key is also accepted for manual/staff invocation.
 *
 * No client-facing path. verify_jwt=false in config.toml.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";

const FN = "atlas-deliver-cartas-futuro";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const CRON_SECRET = Deno.env.get("ATLAS_DELIVER_CARTAS_CRON_SECRET");
const RESEND_API_KEY =
  Deno.env.get("CONSULTORIA_RESEND_API_KEY") || Deno.env.get("RESEND_API_KEY");
const EMAIL_FROM =
  Deno.env.get("ATLAS_EMAIL_FROM") ||
  Deno.env.get("CORE_EMAIL_FROM") ||
  "Atlas BRL <noreply@brllabs.com.br>";
const BATCH_LIMIT = 50;

interface ScheduledCarta {
  id: string;
  user_id: string;
  recipient_email: string;
  subject: string;
  body: string;
  signature_png: string;  // base64 data URL
  send_at: string;
}

function isAuthorized(token: string | null): boolean {
  if (!token) return false;
  if (token === SERVICE_ROLE_KEY) return true;
  if (CRON_SECRET && token === CRON_SECRET) return true;
  return false;
}

/** Strip the "data:image/png;base64," prefix from a data URL, returning just
 * the base64 payload. Returns null if the input doesn't look like a PNG data URL. */
function extractPngBase64(dataUrl: string): string | null {
  const match = /^data:image\/png;base64,(.+)$/.exec(dataUrl.trim());
  return match ? match[1] : null;
}

/** Escape HTML special chars. The carta body is plain text — we wrap it in
 *  <p>s but the user's content itself must be escaped. */
function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function bodyToHtml(body: string): string {
  return body
    .split(/\n\n+/)
    .map((p) => `<p style="margin: 0 0 1em 0; line-height: 1.6;">${escapeHtml(p).replace(/\n/g, "<br/>")}</p>`)
    .join("\n");
}

function buildEmailHtml(input: { subject: string; body: string }): string {
  return `<!DOCTYPE html>
<html lang="pt-BR">
  <body style="font-family: Georgia, 'Times New Roman', serif; max-width: 640px; margin: 32px auto; color: #1a1a1a; font-size: 16px; line-height: 1.6;">
    <div style="background: #fafafa; border: 1px solid #e5e5e5; border-radius: 12px; padding: 32px;">
      <p style="font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase; color: #6b7280; margin: 0 0 8px 0;">
        Carta para o Futuro · Atlas BRL
      </p>
      <h1 style="font-size: 22px; margin: 0 0 24px 0; color: #111827;">${escapeHtml(input.subject)}</h1>
      ${bodyToHtml(input.body)}
      <div style="margin-top: 24px;">
        <p style="font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase; color: #6b7280; margin: 0 0 6px 0;">
          Assinatura
        </p>
        <img src="cid:assinatura" alt="Assinatura" style="max-height: 96px; background: #fff; border: 1px solid #e5e5e5; border-radius: 4px; padding: 4px;"/>
      </div>
    </div>
    <p style="font-size: 12px; color: #9ca3af; text-align: center; margin-top: 16px;">
      Esta carta foi escrita por você mesmo, 90 dias atrás, no exercício do Dia 1 do Focus 2026.
    </p>
  </body>
</html>`;
}

async function sendCartaViaResend(c: ScheduledCarta): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!RESEND_API_KEY) {
    return { ok: false, error: "Missing CONSULTORIA_RESEND_API_KEY/RESEND_API_KEY env" };
  }
  const sigBase64 = extractPngBase64(c.signature_png);
  if (!sigBase64) {
    return { ok: false, error: "Signature is not a valid base64 PNG data URL" };
  }

  const payload = {
    from: EMAIL_FROM,
    to: [c.recipient_email],
    subject: c.subject,
    html: buildEmailHtml({ subject: c.subject, body: c.body }),
    attachments: [
      {
        filename: "assinatura.png",
        content: sigBase64,
        content_id: "assinatura",
      },
    ],
  };

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${RESEND_API_KEY}`,
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    let detail = "";
    try {
      detail = JSON.stringify(await res.json());
    } catch {
      detail = await res.text();
    }
    return { ok: false, error: `Resend ${res.status}: ${detail.slice(0, 500)}` };
  }
  return { ok: true };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const token = req.headers.get("Authorization")?.replace("Bearer ", "") ?? null;
    if (!isAuthorized(token)) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

    const { data: due, error: selectErr } = await admin
      .schema("atlas")
      .from("scheduled_cartas")
      .select("id, user_id, recipient_email, subject, body, signature_png, send_at")
      .eq("status", "pending")
      .lte("send_at", new Date().toISOString())
      .order("send_at", { ascending: true })
      .limit(BATCH_LIMIT);

    if (selectErr) {
      console.error(`[${FN}] select failed`, selectErr);
      return new Response(
        JSON.stringify({ error: "DB select failed", detail: selectErr.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const rows = (due ?? []) as ScheduledCarta[];
    let sent = 0;
    let failed = 0;

    for (const c of rows) {
      const result = await sendCartaViaResend(c);
      if (result.ok) {
        const { error: updateErr } = await admin
          .schema("atlas")
          .from("scheduled_cartas")
          .update({ status: "sent", delivered_at: new Date().toISOString(), error: null })
          .eq("id", c.id);
        if (updateErr) {
          console.error(`[${FN}] sent but DB update failed for ${c.id}`, updateErr);
        }
        sent++;
      } else {
        await admin
          .schema("atlas")
          .from("scheduled_cartas")
          .update({ status: "failed", error: result.error.slice(0, 1000) })
          .eq("id", c.id);
        console.error(`[${FN}] delivery failed for ${c.id}: ${result.error}`);
        failed++;
      }
    }

    console.log(`[${FN}] swept ${rows.length} (sent=${sent}, failed=${failed})`);
    return new Response(
      JSON.stringify({ swept: rows.length, sent, failed }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error(`[${FN}] unhandled error`, err);
    return new Response(
      JSON.stringify({
        error: "Unhandled error",
        detail: err instanceof Error ? err.message : String(err),
      }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
