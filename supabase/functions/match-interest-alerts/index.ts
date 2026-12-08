import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { formatPhone, sendWhatsAppMenu } from "../_shared/uazapi.ts";
import { loadAndRenderTemplate } from "../_shared/match-templates.ts";
import { matchUsersOfCompanies, pushToUsers } from "../_shared/match-push.ts";
import { alertButtonId, loadMatchWhatsAppInstance, secretEquals, UUID_RE } from "../_shared/match-whatsapp.ts";

// match-interest-alerts — avisa as empresas interessadas quando entra no BRL
// Match uma empresa do setor de interesse ou um produto do interesse.
//
// Authorization: Bearer MATCH_ALERTS_SECRET. Dois chamadores:
//
// { company_id } — trigger match.kick_new_company_alerts (perfil publicado
// pela primeira vez). Para cada empresa que marcou o setor da nova como
// interesse (match.profile_interest_sectors) e tem acesso ao Match:
//   - um aviso em match.new_company_alerts, kind = empresa (o id volta no
//     clique do botão);
//   - push no app (tipo "matches");
//   - WhatsApp pela instância uazapi do Match (Match › Configurações ›
//     WhatsApp): o texto do template new_company_interest com os botões
//     Match / Recomendar / Ignorar. O clique volta pelo webhook da instância
//     (match-whatsapp-webhook) com o id do aviso no botão.
// match.new_company_alert_runs garante um anúncio por empresa: a linha é
// gravada antes de avisar, então chamadas repetidas não avisam em dobro.
// Em seguida anuncia os produtos que a empresa já tinha cadastrado.
//
// { product_id } — trigger match.kick_new_product_alerts (produto ativo de
// empresa publicada). match.claim_product_interest_alerts acha quem marcou a
// categoria do produto ou uma palavra-chave dele e grava os avisos (kind =
// produto), no máximo um por par de empresas a cada 24 h. Mesmos canais, com o
// template new_product_interest.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ALERTS_SECRET = Deno.env.get("MATCH_ALERTS_SECRET") ?? "";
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

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!secretEquals(token, ALERTS_SECRET)) return json({ error: "Unauthorized" }, 401);

  let companyId: string | undefined;
  let productId: string | undefined;
  try {
    ({ company_id: companyId, product_id: productId } = await req.json());
  } catch {
    return json({ error: "JSON inválido" }, 400);
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const match = supabase.schema("match");

  if (productId) {
    if (!UUID_RE.test(productId)) return json({ error: "product_id inválido" }, 400);
    try {
      return json({ ok: true, ...(await anunciarProduto(supabase, productId)) });
    } catch (err) {
      console.error("match-interest-alerts exception (produto)", err);
      return json({ error: (err as Error).message }, 500);
    }
  }
  if (!companyId || !UUID_RE.test(companyId)) return json({ error: "company_id ou product_id é obrigatório" }, 400);

  try {
    const { data: profile } = await match
      .from("profiles")
      .select("id, company_id, is_published, industry_id, display_name, pitch")
      .eq("company_id", companyId)
      .maybeSingle();
    if (!profile?.is_published || !profile.industry_id) {
      return json({ skipped: "perfil não publicado ou sem setor" });
    }

    // Reserva o anúncio: se a linha já existe, outra chamada já avisou.
    const { data: claimed, error: claimErr } = await match
      .from("new_company_alert_runs")
      .upsert(
        { company_id: companyId, industry_id: profile.industry_id },
        { onConflict: "company_id", ignoreDuplicates: true },
      )
      .select("company_id");
    if (claimErr) throw claimErr;
    if (!claimed?.length) return json({ skipped: "empresa já anunciada" });

    const [{ data: company }, { data: industry }] = await Promise.all([
      supabase.schema("shared").from("companies").select("name, trading_name").eq("id", companyId).maybeSingle(),
      match.from("industries").select("name").eq("id", profile.industry_id).maybeSingle(),
    ]);
    const companyName = profile.display_name || company?.trading_name || company?.name || "Nova empresa";
    const sector = industry?.name ?? "";
    // Link do app no celular (/m): quem recebe o aviso está no WhatsApp.
    const profileUrl = `${APP_URL}/m/empresa/${companyId}`;
    const wa = await loadMatchWhatsAppInstance(supabase);

    // Quem tem o setor como interesse (exceto a própria empresa).
    const { data: links } = await match
      .from("profile_interest_sectors")
      .select("profile_id")
      .eq("industry_id", profile.industry_id);
    const profileIds = (links ?? []).map((l: { profile_id: string }) => l.profile_id);
    const { data: interested } = profileIds.length
      ? await match
          .from("profiles")
          .select("company_id, whatsapp_contact, display_name")
          .in("id", profileIds)
          .neq("company_id", companyId)
      : { data: [] };

    let notified = 0;
    for (const rec of (interested ?? []) as { company_id: string; whatsapp_contact: string | null; display_name: string | null }[]) {
      // Sem ninguém com acesso ao Match, a empresa não usa o produto: não avisa.
      const users = await matchUsersOfCompanies(supabase, [rec.company_id]);
      if (users.length === 0) continue;

      // Um aviso de nova empresa por par: o índice único parcial
      // (new_company_alerts_empresa_par_uniq) recusa o segundo — 23505 = já avisado.
      const { data: alertRows, error: alertErr } = await match
        .from("new_company_alerts")
        // kind fica no default ('empresa'): a function também roda com o
        // schema de antes de 20261028140000 enquanto o deploy não termina.
        .insert({ new_company_id: companyId, to_company_id: rec.company_id, industry_id: profile.industry_id })
        .select("id");
      if (alertErr) {
        if (alertErr.code !== "23505") {
          console.error("match-interest-alerts: aviso não gravado", rec.company_id, alertErr.message);
        }
        continue;
      }
      const alertId = alertRows?.[0]?.id as string | undefined;
      if (!alertId) continue;
      notified++;

      let pushStatus = "failed";
      try {
        const r = await pushToUsers(supabase, users, "matches", {
          title: "Nova empresa do seu interesse",
          body: `${companyName}${sector ? ` (${sector})` : ""} entrou no BRL Match. Veja o perfil e dê Match.`,
          url: `/m/empresa/${companyId}`,
          tag: `nova-empresa-${companyId}`,
        });
        pushStatus = r.skipped ? `skipped:${r.skipped}` : `sent=${r.sent} failed=${r.failed}`;
      } catch (e) {
        console.error("match-interest-alerts: push falhou", (e as Error).message);
      }

      let whatsappStatus: string;
      const phone = rec.whatsapp_contact ? formatPhone(rec.whatsapp_contact) : "";
      if (!wa) whatsappStatus = "skipped_not_configured";
      else if (!phone) whatsappStatus = "skipped_no_phone";
      else {
        const { data: recCompany } = await supabase
          .schema("shared")
          .from("companies")
          .select("name, trading_name")
          .eq("id", rec.company_id)
          .maybeSingle();
        const recipientName = rec.display_name || recCompany?.trading_name || recCompany?.name || "";
        // deno-lint-ignore no-explicit-any -- client do jsr; o helper tipa pelo do esm.sh
        const tpl = await loadAndRenderTemplate(supabase as any, "new_company_interest", "whatsapp", {
          recipient_name: recipientName,
          company_name: companyName,
          sector,
          pitch_text: profile.pitch ? `\n${profile.pitch}\n` : "",
          profile_url: profileUrl,
        });
        whatsappStatus = tpl
          ? (
              await sendWhatsAppMenu(
                wa,
                phone,
                tpl.body,
                [
                  { label: "Match", id: alertButtonId("match", alertId) },
                  { label: "Recomendar", id: alertButtonId("recomendar", alertId) },
                  { label: "Ignorar", id: alertButtonId("ignorar", alertId) },
                ],
                { footer: "BRL Match", trackSource: "brl_match_nova_empresa", trackId: alertId },
              )
            ).status
          : "skipped_template_disabled";
      }

      await match
        .from("new_company_alerts")
        .update({ push_status: pushStatus, whatsapp_status: whatsappStatus })
        .eq("id", alertId);
    }

    await match.from("new_company_alert_runs").update({ recipients: notified }).eq("company_id", companyId);

    // Produtos cadastrados antes do primeiro publish: o gatilho do produto não
    // dispara com o perfil em rascunho, então são anunciados aqui. Quem acabou
    // de receber o aviso de setor fica de fora (intervalo de 24 h por par).
    const { data: produtos } = await match
      .from("profile_products")
      .select("id")
      .eq("profile_id", profile.id)
      .eq("status", "active")
      .order("sort_order", { ascending: true });
    let produtosAvisados = 0;
    for (const p of (produtos ?? []) as { id: string }[]) {
      produtosAvisados += (await anunciarProduto(supabase, p.id, wa)).notified;
    }

    return json({ ok: true, notified, produtos_avisados: produtosAvisados });
  } catch (err) {
    console.error("match-interest-alerts exception", err);
    return json({ error: (err as Error).message }, 500);
  }
});

/**
 * Avisa quem tem interesse no produto (categoria ou palavra-chave). Os avisos
 * são gravados por match.claim_product_interest_alerts — que já aplica o
 * intervalo de 24 h por par e o acesso ao Match —; aqui saem push e WhatsApp.
 */
async function anunciarProduto(
  // deno-lint-ignore no-explicit-any -- client do jsr; os helpers tipam pelo do esm.sh
  supabase: any,
  productId: string,
  waCarregado?: Awaited<ReturnType<typeof loadMatchWhatsAppInstance>>,
): Promise<{ notified: number; skipped?: string }> {
  const match = supabase.schema("match");
  const { data: product } = await match
    .from("profile_products")
    .select("id, name, category, profile_id")
    .eq("id", productId)
    .maybeSingle();
  if (!product) return { notified: 0, skipped: "produto não encontrado" };

  const { data: alertas, error: claimErr } = await match.rpc("claim_product_interest_alerts", {
    p_product_id: productId,
  });
  if (claimErr) throw claimErr;
  const novos = (alertas ?? []) as {
    alert_id: string;
    to_company_id: string;
    matched_by: "categoria" | "palavra_chave";
    matched_term: string;
  }[];
  if (novos.length === 0) return { notified: 0 };

  const { data: profile } = await match
    .from("profiles")
    .select("company_id, display_name")
    .eq("id", product.profile_id)
    .maybeSingle();
  const companyId = profile?.company_id as string;
  const { data: company } = await supabase
    .schema("shared")
    .from("companies")
    .select("name, trading_name")
    .eq("id", companyId)
    .maybeSingle();
  const companyName = profile?.display_name || company?.trading_name || company?.name || "Uma empresa";
  const profileUrl = `${APP_URL}/m/empresa/${companyId}`;
  const wa = waCarregado === undefined ? await loadMatchWhatsAppInstance(supabase) : waCarregado;

  for (const alerta of novos) {
    const users = await matchUsersOfCompanies(supabase, [alerta.to_company_id]);

    let pushStatus = "failed";
    try {
      const r = await pushToUsers(supabase, users, "matches", {
        title: "Produto do seu interesse",
        body: `${companyName} cadastrou ${product.name}. Veja e dê Match.`,
        url: `/m/empresa/${companyId}`,
        tag: `novo-produto-${companyId}`,
      });
      pushStatus = r.skipped ? `skipped:${r.skipped}` : `sent=${r.sent} failed=${r.failed}`;
    } catch (e) {
      console.error("match-interest-alerts: push (produto) falhou", (e as Error).message);
    }

    const { data: rec } = await match
      .from("profiles")
      .select("whatsapp_contact, display_name")
      .eq("company_id", alerta.to_company_id)
      .maybeSingle();
    let whatsappStatus: string;
    const phone = rec?.whatsapp_contact ? formatPhone(rec.whatsapp_contact) : "";
    if (!wa) whatsappStatus = "skipped_not_configured";
    else if (!phone) whatsappStatus = "skipped_no_phone";
    else {
      const { data: recCompany } = await supabase
        .schema("shared")
        .from("companies")
        .select("name, trading_name")
        .eq("id", alerta.to_company_id)
        .maybeSingle();
      const tpl = await loadAndRenderTemplate(supabase, "new_product_interest", "whatsapp", {
        recipient_name: rec?.display_name || recCompany?.trading_name || recCompany?.name || "",
        company_name: companyName,
        product_name: product.name,
        product_category: product.category ? ` (${product.category})` : "",
        match_reason:
          alerta.matched_by === "categoria"
            ? `a categoria *${alerta.matched_term}*`
            : `a palavra-chave *${alerta.matched_term}*`,
        profile_url: profileUrl,
      });
      whatsappStatus = tpl
        ? (
            await sendWhatsAppMenu(
              wa,
              phone,
              tpl.body,
              [
                { label: "Match", id: alertButtonId("match", alerta.alert_id) },
                { label: "Recomendar", id: alertButtonId("recomendar", alerta.alert_id) },
                { label: "Ignorar", id: alertButtonId("ignorar", alerta.alert_id) },
              ],
              { footer: "BRL Match", trackSource: "brl_match_novo_produto", trackId: alerta.alert_id },
            )
          ).status
        : "skipped_template_disabled";
    }

    await match
      .from("new_company_alerts")
      .update({ push_status: pushStatus, whatsapp_status: whatsappStatus })
      .eq("id", alerta.alert_id);
  }
  return { notified: novos.length };
}
