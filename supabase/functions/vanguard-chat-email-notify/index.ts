/**
 * Aviso por e-mail de mensagem NÃO LIDA no chat do Vanguard.
 *
 * Chamada pelo pg_cron a cada 5 min (job `vanguard-chat-aviso-email-5min`,
 * migração 20261028130000). Reserva o lote em
 * `claim_vanguard_chat_email_batch` — mensagens não lidas há mais de 15 min,
 * ainda não avisadas, no máximo 1 aviso por conversa e direção por hora —,
 * junta por conversa e manda um e-mail a cada destinatário:
 *
 *   • equipe escreveu  → usuários da empresa (sem o conteúdo);
 *   • cliente escreveu → equipe da empresa (com prévia das mensagens).
 *
 * Envio que falha para TODOS os destinatários devolve o grupo à fila
 * (email_notified_at = null) e o próximo ciclo tenta de novo; a janela de 24 h
 * da reserva é o teto dessas tentativas.
 *
 * Body `{ "dry_run": true }` lista o que seria enviado sem reservar nem enviar.
 *
 * Auth: `Authorization: Bearer <VANGUARD_CHAT_EMAIL_CRON_SECRET>` (mesmo valor
 * no vault `vanguard_chat_email_cron_secret`, usado pelo job) ou a service
 * role. Sem o secret no env, só a service role entra.
 */
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import {
  buildAvisoClienteEmail,
  buildAvisoEquipeEmail,
  enviarAviso,
  type EmailMontado,
} from "../_shared/vanguard-chat-email.ts";

const APP_URL = (
  Deno.env.get("PUBLIC_APP_URL") ??
  Deno.env.get("SITE_URL") ??
  "https://brllabs.com.br"
).replace(/\/+$/, "");

/** Resend aceita 2 req/s por padrão — folga entre envios. */
const PAUSA_ENTRE_ENVIOS_MS = 600;

interface LinhaDoLote {
  message_id: string;
  company_id: string;
  sender_type: "client" | "staff";
  sender_id: string | null;
  content: string | null;
  attachment_type: string | null;
  attachment_path: string | null;
  created_at: string;
}

interface Destinatario {
  user_id: string;
  email: string;
  nome: string;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const primeiroNome = (nome: string) => nome.trim().split(/\s+/)[0] ?? nome;
const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const cronSecret = Deno.env.get("VANGUARD_CHAT_EMAIL_CRON_SECRET");
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token || !(token === serviceKey || (!!cronSecret && token === cronSecret))) {
    return json({ error: "Unauthorized" }, 401);
  }

  const body = (await req.json().catch(() => ({}))) as { dry_run?: boolean };
  const dryRun = body?.dry_run === true;

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  try {
    const { data: lote, error: loteErr } = await admin.rpc(
      "claim_vanguard_chat_email_batch",
      { p_dry_run: dryRun },
    );
    if (loteErr) throw loteErr;
    const linhas = (lote ?? []) as LinhaDoLote[];
    if (linhas.length === 0) return json({ dry_run: dryRun, grupos: 0 });

    // Uma conversa + direção = um grupo.
    const grupos = new Map<string, LinhaDoLote[]>();
    for (const l of linhas) {
      const chave = `${l.company_id}:${l.sender_type}`;
      grupos.set(chave, [...(grupos.get(chave) ?? []), l]);
    }

    const companyIds = [...new Set(linhas.map((l) => l.company_id))];
    const senderIds = [
      ...new Set(linhas.map((l) => l.sender_id).filter((v): v is string => !!v)),
    ];
    const [{ data: empresas }, { data: perfis }] = await Promise.all([
      admin.from("companies").select("id, name, trading_name").in("id", companyIds),
      senderIds.length
        ? admin.schema("shared").from("profiles").select("id, full_name").in("id", senderIds)
        : Promise.resolve({ data: [] as Array<{ id: string; full_name: string | null }> }),
    ]);
    const nomeEmpresa = new Map(
      (empresas ?? []).map((c) => [c.id as string, (c.trading_name || c.name || "Cliente") as string]),
    );
    const nomePessoa = new Map(
      (perfis ?? []).map((p) => [p.id as string, (p.full_name ?? "").trim()]),
    );

    const resultados: Array<Record<string, unknown>> = [];
    // Devolve o grupo à fila (o próximo ciclo tenta de novo).
    const devolver = (ids: string[]) =>
      dryRun
        ? Promise.resolve()
        : admin.from("chat_messages").update({ email_notified_at: null }).in("id", ids);

    const processarGrupo = async (
      mensagens: LinhaDoLote[],
      para: "cliente" | "equipe",
      ids: string[],
    ): Promise<Record<string, unknown>> => {
      const { company_id } = mensagens[0];
      const empresa = nomeEmpresa.get(company_id) ?? "Cliente";
      const remetentes = mensagens
        .map((m) => (m.sender_id ? nomePessoa.get(m.sender_id) : "") ?? "")
        .filter(Boolean);

      const { data: dest, error: destErr } = await admin.rpc(
        "vanguard_chat_email_destinatarios",
        { p_company_id: company_id, p_para: para },
      );
      if (destErr) throw destErr;
      const destinatarios = (dest ?? []) as Destinatario[];

      const montar = (d: Destinatario): EmailMontado =>
        para === "cliente"
          ? buildAvisoClienteEmail({
              nome: primeiroNome(d.nome),
              empresa,
              remetentes,
              quantidade: mensagens.length,
              link: `${APP_URL}/vanguard?chat=1`,
            })
          : buildAvisoEquipeEmail({
              nome: primeiroNome(d.nome),
              empresa,
              remetentes,
              mensagens,
              link: `${APP_URL}/vanguard/inbox?empresa=${company_id}`,
            });

      if (destinatarios.length === 0) {
        // Fica marcado: sem ninguém para avisar, tentar de novo não muda nada.
        return { company_id, para, mensagens: ids.length, status: "sem_destinatario" };
      }

      if (dryRun) {
        return {
          company_id,
          empresa,
          para,
          mensagens: ids.length,
          destinatarios: destinatarios.length,
          assunto: montar(destinatarios[0]).subject,
        };
      }

      let enviados = 0;
      const erros: string[] = [];
      for (const d of destinatarios) {
        const r = await enviarAviso(d.email, montar(d));
        if (r.status === "sent") enviados++;
        else if (r.error) erros.push(r.error);
        await dormir(PAUSA_ENTRE_ENVIOS_MS);
      }

      // Nenhum e-mail saiu (Resend fora, chave ausente): volta para a fila.
      if (enviados === 0) await devolver(ids);
      return {
        company_id,
        para,
        mensagens: ids.length,
        destinatarios: destinatarios.length,
        enviados,
        status: enviados > 0 ? "enviado" : "devolvido_a_fila",
        erros: erros.slice(0, 3),
      };
    };

    for (const mensagens of grupos.values()) {
      const { company_id, sender_type } = mensagens[0];
      const para = sender_type === "staff" ? "cliente" : "equipe";
      const ids = mensagens.map((m) => m.message_id);
      try {
        resultados.push(await processarGrupo(mensagens, para, ids));
      } catch (err) {
        // Um grupo com erro não leva os outros junto — e não fica marcado.
        await devolver(ids);
        resultados.push({
          company_id,
          para,
          mensagens: ids.length,
          status: "erro",
          erro: err instanceof Error ? err.message : JSON.stringify(err),
        });
      }
    }

    console.log(
      `[vanguard-chat-email-notify] dry_run=${dryRun} grupos=${resultados.length}`,
      JSON.stringify(resultados),
    );
    return json({ dry_run: dryRun, grupos: resultados.length, resultados });
  } catch (err) {
    const msg = err instanceof Error ? err.message : JSON.stringify(err);
    console.error(`[vanguard-chat-email-notify] erro: ${msg}`);
    return json({ error: msg }, 500);
  }
});
