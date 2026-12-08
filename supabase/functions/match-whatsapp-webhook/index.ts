import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { sendWhatsApp } from "../_shared/uazapi.ts";
import { matchUsersOfCompanies } from "../_shared/match-push.ts";
import { sendMatch } from "../_shared/match-send.ts";
import {
  type AlertAction,
  loadMatchWhatsAppInstance,
  parseAlertButtonId,
  parseUazapiEvent,
  sameWhatsApp,
  secretEquals,
  typedAlertAction,
} from "../_shared/match-whatsapp.ts";

// match-whatsapp-webhook — a uazapi chama esta função com as mensagens que
// chegam ao número do Match (o webhook é cadastrado em Match › Configurações
// › WhatsApp). Só interessam os cliques nos botões do aviso de nova empresa
// do interesse (id brlmatch:<m|r|i>:<aviso>); o resto é ignorado na hora.
//
// O evento é validado pelo token da instância (campo `token`, que a uazapi
// manda em todo evento) contra o da instância escolhida pelo admin.
//
// - Match: o match sai da empresa avisada para a nova, em nome de um usuário
//   da empresa avisada com acesso ao Match (quem editou o perfil por último,
//   se ainda tiver acesso), pelo mesmo caminho do app (_shared/match-send.ts).
// - Recomendar: responde com o link de Indicações no app, com a empresa nova
//   já escolhida.
// - Ignorar: encerra o aviso (ignored_at); a empresa nova sai do topo do
//   Descobrir de quem foi avisado.
// Cada clique recebe uma resposta curta no WhatsApp.
//
// Sem botão (WhatsApp Web e alguns aparelhos não mostram botões), a palavra
// digitada — "Match", "Recomendar" ou "Ignorar" — vale para o aviso mais
// recente ainda em aberto daquele número.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const APP_URL = (
  Deno.env.get("PUBLIC_APP_URL") ??
  Deno.env.get("SITE_URL") ??
  "https://brllabs.com.br"
).replace(/\/$/, "");

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

interface Outcome {
  /** Resposta para quem tocou o botão (null: não responde). */
  reply: string | null;
  body: Record<string, unknown>;
}

async function handleClick(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  action: AlertAction,
  alertId: string,
  from: string | null,
): Promise<Outcome> {
  const match = supabase.schema("match");
  const { data: alert } = await match
    .from("new_company_alerts")
    // "*" e não a lista de colunas: `kind` só existe depois de 20261028140000,
    // e a function pode subir antes da migration.
    .select("*")
    .eq("id", alertId)
    .maybeSingle();
  if (!alert) return { reply: null, body: { error: "Aviso não encontrado" } };

  const { data: recipient } = await match
    .from("profiles")
    .select("whatsapp_contact, last_edited_by")
    .eq("company_id", alert.to_company_id)
    .maybeSingle();
  if (!sameWhatsApp(from, recipient?.whatsapp_contact)) {
    console.warn("match-whatsapp-webhook: WhatsApp não confere com o perfil avisado", alertId);
    return { reply: null, body: { error: "Este aviso não é deste número" } };
  }

  const [{ data: newProfile }, { data: newCompany }] = await Promise.all([
    match.from("profiles").select("display_name").eq("company_id", alert.new_company_id).maybeSingle(),
    supabase.schema("shared").from("companies").select("name, trading_name").eq("id", alert.new_company_id).maybeSingle(),
  ]);
  const name = newProfile?.display_name || newCompany?.trading_name || newCompany?.name || "a empresa";
  // A mesma empresa pode ter mais de um aviso em aberto (nova empresa e
  // produtos): Ignorar e Match valem para todos os do par.
  const avisosDoPar = (coluna: "matched_at" | "ignored_at") =>
    match
      .from("new_company_alerts")
      .update({ [coluna]: new Date().toISOString() })
      .eq("new_company_id", alert.new_company_id)
      .eq("to_company_id", alert.to_company_id)
      .is(coluna, null);

  if (action === "ignorar") {
    await avisosDoPar("ignored_at");
    return {
      reply: `Tudo bem! A *${name}* não vai mais aparecer em destaque para você. Seguimos avisando quando ${
        alert.kind === "produto" ? "houver um produto do seu interesse" : "entrar uma empresa do seu interesse"
      }.`,
      body: { ok: true, acao: action },
    };
  }

  if (action === "recomendar") {
    return {
      reply: `Para indicar a *${name}* para alguém, toque no link e diga para quem: ${APP_URL}/m/perfil/indicacoes?indicar=${alert.new_company_id}`,
      body: { ok: true, acao: action },
    };
  }

  if (alert.matched_at) {
    return {
      reply: `Você já deu Match na *${name}*. Veja seus matches: ${APP_URL}/m/matches`,
      body: { ok: true, acao: action, ja_enviado: true },
    };
  }

  const users = await matchUsersOfCompanies(supabase, [alert.to_company_id]);
  if (users.length === 0) {
    return { reply: "Sua empresa não tem acesso ao BRL Match no momento.", body: { error: "Empresa sem acesso ao BRL Match" } };
  }
  const fromUserId = users.includes(recipient?.last_edited_by) ? recipient!.last_edited_by : users[0];

  const result = await sendMatch(supabase, {
    fromCompanyId: alert.to_company_id,
    toCompanyId: alert.new_company_id,
    fromUserId,
  });
  // 409: já tinha dado match (no app ou num clique anterior) — vale como feito.
  if (result.status !== 200 && result.status !== 409) {
    return {
      reply: `Não deu para dar Match na *${name}* agora: ${result.body.error ?? "tente pelo app"}. ${APP_URL}/m/empresa/${alert.new_company_id}`,
      body: { error: result.body.error ?? "falha no match", status: result.status },
    };
  }

  await avisosDoPar("matched_at");

  const mutual = result.body.isMutual === true;
  return {
    reply: mutual
      ? `É Match! 🎉 Você e a *${name}* querem fazer negócio. Converse pelo app: ${APP_URL}/m/matches?aba=mutuos`
      : `Pronto! Avisamos a *${name}* que vocês querem fazer negócio. Se ela também der Match, vocês já podem conversar pelo BRL Match.`,
    body: { ok: true, acao: action, ja_enviado: result.status === 409, mutuo: mutual },
  };
}

/** Aviso mais recente (30 dias) ainda sem Match nem Ignorar para a empresa deste WhatsApp. */
// deno-lint-ignore no-explicit-any
async function latestOpenAlertFor(supabase: any, phone: string): Promise<string | null> {
  const last8 = phone.replace(/\D/g, "").slice(-8);
  if (last8.length < 8) return null;
  const match = supabase.schema("match");
  const { data: profiles } = await match.from("profiles").select("company_id, whatsapp_contact").like("whatsapp_contact", `%${last8}`);
  const companyIds = ((profiles ?? []) as { company_id: string; whatsapp_contact: string }[])
    .filter((p) => sameWhatsApp(phone, p.whatsapp_contact))
    .map((p) => p.company_id);
  if (companyIds.length === 0) return null;
  const { data: alerts } = await match
    .from("new_company_alerts")
    .select("id")
    .in("to_company_id", companyIds)
    .is("matched_at", null)
    .is("ignored_at", null)
    .gte("created_at", new Date(Date.now() - 30 * 86_400_000).toISOString())
    .order("created_at", { ascending: false })
    .limit(1);
  return (alerts?.[0]?.id as string | undefined) ?? null;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  // deno-lint-ignore no-explicit-any
  let evt: any;
  try {
    evt = await req.json();
  } catch {
    return json({ error: "JSON inválido" }, 400);
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const wa = await loadMatchWhatsAppInstance(supabase);
  if (!wa) return json({ ignored: "WhatsApp do Match não configurado" });
  if (!secretEquals(String(evt?.token ?? ""), wa.api_key)) return json({ error: "token inválido" }, 401);

  const msg = parseUazapiEvent(evt);
  if (!msg || msg.fromMe || msg.isGroup) return json({ ignored: true });
  let button = parseAlertButtonId(msg.selectedId);
  const typed = button ? null : typedAlertAction(msg.text);
  if (!button && !typed) return json({ ignored: true });

  // A uazapi pode entregar o mesmo clique mais de uma vez: trata uma só.
  const match = supabase.schema("match");
  if (msg.id) {
    const { data: fresh } = await match
      .from("whatsapp_processed")
      .upsert({ message_id: msg.id }, { onConflict: "message_id", ignoreDuplicates: true })
      .select("message_id");
    if (!fresh?.length) return json({ ok: true, repetido: true });
    if (Math.random() < 0.05) {
      await match.from("whatsapp_processed").delete().lt("created_at", new Date(Date.now() - 7 * 86_400_000).toISOString());
    }
  }

  if (!button) {
    const alertId = msg.from ? await latestOpenAlertFor(supabase, msg.from) : null;
    if (!alertId) return json({ ignored: "nenhum aviso em aberto para este número" });
    button = { action: typed!, alertId };
  }

  try {
    const outcome = await handleClick(supabase, button.action, button.alertId, msg.from);
    if (outcome.reply && msg.from) {
      await sendWhatsApp(wa, msg.from, outcome.reply, undefined, {
        trackSource: "brl_match_resposta",
        trackId: button.alertId,
      });
    }
    return json(outcome.body);
  } catch (err) {
    console.error("match-whatsapp-webhook exception", err);
    // Libera o clique para a uazapi tentar de novo.
    if (msg.id) await match.from("whatsapp_processed").delete().eq("message_id", msg.id);
    return json({ error: (err as Error).message }, 500);
  }
});
