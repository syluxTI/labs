import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { formatPhone, sendWhatsApp } from "../_shared/uazapi.ts";
import {
  instanceConnection,
  loadMatchWhatsAppInstance,
  registerWebhook,
  webhookStatus,
} from "../_shared/match-whatsapp.ts";

// match-whatsapp-settings — Match › Configurações › WhatsApp.
//
// Ações (POST { action, ... }):
//   get               instância do Match, instâncias cadastradas (sem token),
//                     conexão e webhook da escolhida, templates de WhatsApp
//   select            { instance_id | null } — escolhe (ou desliga) a instância do Match
//   create_instance   { name, api_url, api_key } — cadastra uma instância uazapi
//                     (testa a conexão antes) e já a escolhe
//   register_webhook  cadastra/corrige o webhook do Match na instância escolhida
//                     (por onde voltam os cliques nos botões)
//   test              { phone } — manda uma mensagem de teste
//
// Quem pode: admin da plataforma ou admin / super admin da equipe do Match.
// O token das instâncias nunca sai daqui.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// deno-lint-ignore no-explicit-any
async function canManage(admin: any, userId: string): Promise<boolean> {
  const { data: isAdmin } = await admin.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (isAdmin === true) return true;
  const { data: team } = await admin.schema("match").from("team").select("level").eq("user_id", userId).maybeSingle();
  return team?.level === "super_admin" || team?.level === "admin";
}

// deno-lint-ignore no-explicit-any
async function overview(admin: any) {
  const [{ data: settings }, { data: instances }, { data: templates }] = await Promise.all([
    admin.schema("match").from("whatsapp_settings").select("instance_id, updated_at").eq("id", true).maybeSingle(),
    admin.from("whatsapp_instances").select("id, name, status, api_url").order("name"),
    admin.schema("match").from("notification_templates").select("key, enabled").eq("channel", "whatsapp").order("key"),
  ]);
  const selected = await loadMatchWhatsAppInstance(admin);
  const [connection, webhook] = selected
    ? await Promise.all([instanceConnection(selected), webhookStatus(selected)])
    : [null, null];
  return {
    instance_id: selected?.id ?? null,
    updated_at: settings?.updated_at ?? null,
    instances: instances ?? [],
    connection,
    webhook,
    templates: templates ?? [],
  };
}

// deno-lint-ignore no-explicit-any
async function select(admin: any, instanceId: string | null, userId: string) {
  if (instanceId) {
    const { data } = await admin.from("whatsapp_instances").select("id").eq("id", instanceId).maybeSingle();
    if (!data) return "Instância não encontrada.";
  }
  const { error } = await admin
    .schema("match")
    .from("whatsapp_settings")
    .upsert({ id: true, instance_id: instanceId, updated_at: new Date().toISOString(), updated_by: userId });
  return error ? error.message : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "Unauthorized" }, 401);
  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: userRes, error: userErr } = await admin.auth.getUser(token);
  if (userErr || !userRes.user) return json({ error: "Sessão inválida" }, 401);
  const userId = userRes.user.id;
  if (!(await canManage(admin, userId))) {
    return json({ error: "Só admins do Match configuram o WhatsApp." }, 403);
  }

  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "get");

  try {
    if (action === "get") return json(await overview(admin));

    if (action === "select") {
      const id = body.instance_id ? String(body.instance_id) : null;
      const err = await select(admin, id, userId);
      if (err) return json({ error: err }, 400);
      return json(await overview(admin));
    }

    if (action === "create_instance") {
      const name = String(body.name ?? "").trim().slice(0, 80);
      const apiUrl = String(body.api_url ?? "").trim().replace(/\/+$/, "");
      const apiKey = String(body.api_key ?? "").trim();
      if (!name) return json({ error: "Dê um nome para a instância." }, 400);
      if (!/^https?:\/\/[^\s/]+/i.test(apiUrl)) return json({ error: "URL da uazapi inválida (ex.: https://suaempresa.uazapi.com)." }, 400);
      if (!apiKey || apiKey.length > 300) return json({ error: "Informe o token da instância." }, 400);

      const conn = await instanceConnection({ api_url: apiUrl, api_key: apiKey });
      if (conn.error) return json({ error: conn.error }, 400);

      // Mesma URL + token já cadastrados: reaproveita a linha.
      const { data: existing } = await admin
        .from("whatsapp_instances")
        .select("id")
        .eq("api_url", apiUrl)
        .eq("api_key", apiKey)
        .maybeSingle();
      let id = existing?.id as string | undefined;
      if (!id) {
        const { data: created, error } = await admin
          .from("whatsapp_instances")
          .insert({ name, api_url: apiUrl, api_key: apiKey, status: conn.connected ? "connected" : "disconnected" })
          .select("id")
          .single();
        if (error) throw error;
        id = created.id;
      }
      const err = await select(admin, id!, userId);
      if (err) return json({ error: err }, 400);
      return json(await overview(admin));
    }

    const wa = await loadMatchWhatsAppInstance(admin);
    if (!wa) return json({ error: "Escolha a instância do Match primeiro." }, 400);

    if (action === "register_webhook") {
      await registerWebhook(wa);
      return json(await overview(admin));
    }

    if (action === "test") {
      const phone = formatPhone(String(body.phone ?? ""));
      if (phone.length < 12) return json({ error: "Informe um WhatsApp com DDD." }, 400);
      const r = await sendWhatsApp(wa, phone, "✅ Teste do BRL Match: as notificações por WhatsApp estão funcionando.", undefined, {
        trackSource: "brl_match_teste",
      });
      return r.ok ? json({ ok: true }) : json({ error: `A uazapi não enviou (${r.status}).` }, 502);
    }

    return json({ error: `Ação desconhecida: ${action}` }, 400);
  } catch (e) {
    console.error("match-whatsapp-settings exception", e);
    return json({ error: (e as Error).message }, 500);
  }
});
