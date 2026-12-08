import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { sendWhatsApp } from "../_shared/uazapi.ts";
import { instanceConnection } from "../_shared/match-whatsapp.ts";
import {
  conviteMessage,
  conviteTargetNumber,
  DEFAULT_CONVITE_TEMPLATE,
  loadConviteWhatsApp,
} from "../_shared/convite-whatsapp.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// deno-lint-ignore no-explicit-any
async function canRead(admin: any, userId: string): Promise<boolean> {
  const { data } = await admin.rpc("is_internal_staff", { _user_id: userId });
  return data === true;
}

// deno-lint-ignore no-explicit-any
async function canManage(admin: any, userId: string): Promise<boolean> {
  for (const role of ["admin", "director"]) {
    const { data } = await admin.rpc("has_role", { _user_id: userId, _role: role });
    if (data === true) return true;
  }
  return false;
}

function keyHint(apiKey: unknown): string {
  const k = String(apiKey ?? "");
  return k.length > 4 ? `••••${k.slice(-4)}` : "••••";
}

// deno-lint-ignore no-explicit-any
async function overview(admin: any) {
  const [config, { data: instances }, { data: matchSettings }] = await Promise.all([
    loadConviteWhatsApp(admin),
    admin
      .from("whatsapp_instances")
      .select("id, name, status, api_url, api_key, created_at, updated_at")
      .order("name"),
    admin.schema("match").from("whatsapp_settings").select("instance_id").eq("id", true).maybeSingle(),
  ]);
  const connection = config.instance ? await instanceConnection(config.instance) : null;
  const matchId = matchSettings?.instance_id ?? null;
  return {
    enabled: config.enabled,
    instance_id: config.instance?.id ?? null,
    template: config.template,
    default_template: DEFAULT_CONVITE_TEMPLATE,
    updated_at: config.updated_at,
    // deno-lint-ignore no-explicit-any
    instances: (instances ?? []).map((i: any) => ({
      id: i.id,
      name: i.name,
      status: i.status,
      api_url: i.api_url,
      key_hint: keyHint(i.api_key),
      created_at: i.created_at ?? null,
      updated_at: i.updated_at ?? null,
      used_by: [
        ...(i.id === (config.instance?.id ?? null) ? ["convite"] : []),
        ...(i.id === matchId ? ["match"] : []),
      ],
    })),
    connection,
  };
}

// deno-lint-ignore no-explicit-any
async function instanceUses(admin: any, id: string): Promise<string[]> {
  const [{ data: convite }, { data: match }] = await Promise.all([
    admin.from("convite_whatsapp_settings").select("instance_id").eq("id", true).maybeSingle(),
    admin.schema("match").from("whatsapp_settings").select("instance_id").eq("id", true).maybeSingle(),
  ]);
  return [
    ...(convite?.instance_id === id ? ["convite"] : []),
    ...(match?.instance_id === id ? ["match"] : []),
  ];
}

// deno-lint-ignore no-explicit-any
async function save(admin: any, patch: Record<string, unknown>, userId: string): Promise<string | null> {
  const { error } = await admin
    .from("convite_whatsapp_settings")
    .upsert({ id: true, ...patch, updated_at: new Date().toISOString(), updated_by: userId });
  return error ? error.message : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return json({ error: "Unauthorized" }, 401);
  const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: userRes, error: userErr } = await admin.auth.getUser(token);
  if (userErr || !userRes.user) return json({ error: "Sessão inválida" }, 401);
  const userId = userRes.user.id;

  const body = await req.json().catch(() => ({}));
  const action = String(body.action ?? "get");

  try {
    if (action === "get") {
      if (!(await canRead(admin, userId))) {
        return json({ error: "Só a equipe interna vê a configuração do convite." }, 403);
      }
      return json(await overview(admin));
    }

    if (!(await canManage(admin, userId))) {
      return json({ error: "Só admin ou diretor configura o convite por WhatsApp." }, 403);
    }

    if (action === "save") {
      const patch: Record<string, unknown> = {};
      if (body.enabled !== undefined) patch.enabled = Boolean(body.enabled);
      if (body.instance_id !== undefined) {
        const id = body.instance_id ? String(body.instance_id) : null;
        if (id) {
          const { data } = await admin.from("whatsapp_instances").select("id").eq("id", id).maybeSingle();
          if (!data) return json({ error: "Instância não encontrada." }, 400);
        }
        patch.instance_id = id;
      }
      if (body.template !== undefined) {
        const template = String(body.template ?? "").trim();
        if (!template) return json({ error: "A mensagem não pode ficar vazia." }, 400);
        if (template.length > 2000) return json({ error: "A mensagem passou de 2000 caracteres." }, 400);
        if (!template.includes("{{link}}")) {
          return json({ error: "A mensagem precisa do {{link}}: é o link de cadastro do cliente." }, 400);
        }
        patch.template = template;
      }
      if (Object.keys(patch).length === 0) return json({ error: "Nada para salvar." }, 400);
      if (patch.enabled === true) {
        const instanceId = patch.instance_id !== undefined
          ? patch.instance_id
          : (await loadConviteWhatsApp(admin)).instance?.id ?? null;
        if (!instanceId) return json({ error: "Escolha a instância antes de ligar o envio por WhatsApp." }, 400);
      }
      const err = await save(admin, patch, userId);
      if (err) return json({ error: err }, 400);
      return json(await overview(admin));
    }

    if (action === "create_instance") {
      const name = String(body.name ?? "").trim().slice(0, 80);
      const apiUrl = String(body.api_url ?? "").trim().replace(/\/+$/, "");
      const apiKey = String(body.api_key ?? "").trim();
      if (!name) return json({ error: "Dê um nome para a instância." }, 400);
      if (!/^https?:\/\/[^\s/]+/i.test(apiUrl)) {
        return json({ error: "URL da uazapi inválida (ex.: https://suaempresa.uazapi.com)." }, 400);
      }
      if (!apiKey || apiKey.length > 300) return json({ error: "Informe o token da instância." }, 400);

      const conn = await instanceConnection({ api_url: apiUrl, api_key: apiKey });
      if (conn.error) return json({ error: conn.error }, 400);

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
      const err = await save(admin, { instance_id: id }, userId);
      if (err) return json({ error: err }, 400);
      return json(await overview(admin));
    }

    if (action === "update_instance") {
      const id = String(body.id ?? "").trim();
      if (!id) return json({ error: "Informe a instância." }, 400);
      const { data: current } = await admin
        .from("whatsapp_instances")
        .select("id, name, api_url, api_key")
        .eq("id", id)
        .maybeSingle();
      if (!current) return json({ error: "Instância não encontrada." }, 404);

      const name = body.name === undefined ? current.name : String(body.name ?? "").trim().slice(0, 80);
      const apiUrl = body.api_url === undefined
        ? current.api_url
        : String(body.api_url ?? "").trim().replace(/\/+$/, "");
      const rawKey = String(body.api_key ?? "").trim();
      const apiKey = rawKey ? rawKey : current.api_key;

      if (!name) return json({ error: "Dê um nome para a instância." }, 400);
      if (!/^https?:\/\/[^\s/]+/i.test(apiUrl)) {
        return json({ error: "URL da uazapi inválida (ex.: https://suaempresa.uazapi.com)." }, 400);
      }
      if (!apiKey || apiKey.length > 300) return json({ error: "Informe o token da instância." }, 400);

      const credenciaisMudaram = apiUrl !== current.api_url || apiKey !== current.api_key;
      let status: string | undefined;
      if (credenciaisMudaram) {
        const { data: duplicada } = await admin
          .from("whatsapp_instances")
          .select("id")
          .eq("api_url", apiUrl)
          .eq("api_key", apiKey)
          .neq("id", id)
          .maybeSingle();
        if (duplicada) return json({ error: "Outra instância já usa essa URL com esse token." }, 400);
        const conn = await instanceConnection({ api_url: apiUrl, api_key: apiKey });
        if (conn.error) return json({ error: conn.error }, 400);
        status = conn.connected ? "connected" : "disconnected";
      }

      const { error } = await admin
        .from("whatsapp_instances")
        .update({
          name,
          api_url: apiUrl,
          api_key: apiKey,
          ...(status ? { status } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq("id", id);
      if (error) return json({ error: error.message }, 400);
      return json(await overview(admin));
    }

    if (action === "delete_instance") {
      const id = String(body.id ?? "").trim();
      if (!id) return json({ error: "Informe a instância." }, 400);
      const { data: current } = await admin
        .from("whatsapp_instances")
        .select("id")
        .eq("id", id)
        .maybeSingle();
      if (!current) return json({ error: "Instância não encontrada." }, 404);

      const uses = await instanceUses(admin, id);
      if (uses.length > 0 && body.confirm !== true) {
        return json({ error: "Instância em uso.", used_by: uses }, 409);
      }

      const { error } = await admin.from("whatsapp_instances").delete().eq("id", id);
      if (error) return json({ error: error.message }, 400);
      if (uses.includes("convite")) {
        const err = await save(admin, { enabled: false, instance_id: null }, userId);
        if (err) return json({ error: err }, 400);
      }
      return json(await overview(admin));
    }

    if (action === "check_instance") {
      const id = String(body.id ?? "").trim();
      if (!id) return json({ error: "Informe a instância." }, 400);
      const { data: instance } = await admin
        .from("whatsapp_instances")
        .select("id, api_url, api_key")
        .eq("id", id)
        .maybeSingle();
      if (!instance) return json({ error: "Instância não encontrada." }, 404);
      const conn = await instanceConnection(instance);
      await admin
        .from("whatsapp_instances")
        .update({ status: conn.connected ? "connected" : "disconnected", updated_at: new Date().toISOString() })
        .eq("id", id);
      return json({ id, connection: conn });
    }

    if (action === "test") {
      const config = await loadConviteWhatsApp(admin);
      if (!config.instance) return json({ error: "Escolha a instância antes de testar." }, 400);
      const phone = conviteTargetNumber(String(body.phone ?? ""));
      if (!phone) return json({ error: "Informe um WhatsApp com DDD." }, 400);
      const text = conviteMessage(config.template, {
        nome: "Maria Teste",
        produtos: "Vanguard, Academia Empresarial do Gestor",
        empresa: "Empresa Teste",
        link: "https://brllabs.com.br/login?signup=1",
      });
      const r = await sendWhatsApp(config.instance, phone, text, undefined, {
        trackSource: "brl_convite_teste",
      });
      return r.ok ? json({ ok: true }) : json({ error: `A uazapi não enviou (${r.status}).` }, 502);
    }

    return json({ error: `Ação desconhecida: ${action}` }, 400);
  } catch (e) {
    console.error("convite-whatsapp-settings exception", e);
    return json({ error: (e as Error).message }, 500);
  }
});
