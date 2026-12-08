import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import {
  buildLembreteEmail,
  enviarLembrete,
  horasAte,
  inicioDaReuniao,
  JANELA_MAX_H,
  JANELA_MIN_H,
  naJanelaDeLembrete,
} from "../_shared/academia-lembrete-email.ts";

const FN = "academia-lembrete-reuniao";
const log = createLogger(FN);

const LOTE = 200;
const MARGEM_DIA_H = 3;
const PAUSA_ENTRE_ENVIOS_MS = 600;

const APP_URL = (
  Deno.env.get("PUBLIC_APP_URL") ??
  Deno.env.get("SITE_URL") ??
  "https://brllabs.com.br"
).replace(/\/+$/, "");

interface ReuniaoRow {
  id: string;
  title: string;
  kind: string;
  status: string;
  session_date: string;
  start_time: string;
  end_time: string;
  meeting_url: string | null;
  company_id: string | null;
  user_id: string;
  consultant_user_id: string | null;
  guest_user_id: string | null;
}

interface Pessoa {
  id: string;
  full_name: string | null;
  email: string | null;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

function diaISO(d: Date): string {
  return d.toISOString().slice(0, 10);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const t0 = performance.now();
  try {
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const cronSecret = Deno.env.get("ACADEMIA_LEMBRETE_CRON_SECRET");
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!token || !(token === serviceKey || (!!cronSecret && token === cronSecret))) {
      log.warn("nao_autorizado");
      return json({ error: "Unauthorized" }, 401);
    }

    const body = (await req.json().catch(() => ({}))) as { dry_run?: boolean };
    const dryRun = body?.dry_run === true;

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const agora = new Date();
    const de = diaISO(new Date(agora.getTime() + (JANELA_MIN_H - MARGEM_DIA_H) * 3_600_000));
    const ate = diaISO(new Date(agora.getTime() + (JANELA_MAX_H + MARGEM_DIA_H) * 3_600_000));

    const { data: candidatas, error: erroBusca } = await admin
      .schema("academia")
      .from("meetings")
      .select(
        "id, title, kind, status, session_date, start_time, end_time, meeting_url, company_id, user_id, consultant_user_id, guest_user_id",
      )
      .in("status", ["scheduled", "confirmed"])
      .is("lembrete_24h_enviado_em", null)
      .gte("session_date", de)
      .lte("session_date", ate)
      .order("session_date", { ascending: true })
      .limit(LOTE);

    if (erroBusca) {
      log.error("busca_falhou", { error: erroBusca.message });
      return json({ error: "Falha ao buscar reuniões." }, 500);
    }

    const elegiveis = (candidatas ?? []).filter((m) =>
      naJanelaDeLembrete(inicioDaReuniao(m.session_date, m.start_time), agora)
    ) as ReuniaoRow[];

    if (elegiveis.length === 0) {
      log.info("nada_a_enviar", { candidatas: candidatas?.length ?? 0 });
      return json({ dry_run: dryRun, elegiveis: 0, enviados: 0 });
    }

    const idsPessoas = [
      ...new Set(
        elegiveis.flatMap((m) =>
          [m.consultant_user_id, m.guest_user_id, m.user_id].filter((v): v is string => !!v)
        ),
      ),
    ];
    const idsEmpresas = [
      ...new Set(elegiveis.map((m) => m.company_id).filter((v): v is string => !!v)),
    ];

    const [{ data: pessoas }, { data: empresas }] = await Promise.all([
      admin.schema("public").from("profiles").select("id, full_name, email").in("id", idsPessoas),
      idsEmpresas.length
        ? admin.schema("shared").from("companies").select("id, name, trading_name").in("id", idsEmpresas)
        : Promise.resolve({ data: [] as Array<{ id: string; name: string; trading_name: string | null }> }),
    ]);

    const porId = new Map((pessoas ?? []).map((p) => [p.id as string, p as Pessoa]));
    const nomeEmpresa = new Map(
      (empresas ?? []).map((c) => [
        c.id as string,
        ((c.trading_name || c.name) ?? "Cliente") as string,
      ]),
    );

    const resultados: Array<Record<string, unknown>> = [];
    let enviados = 0;

    for (const m of elegiveis) {
      const aluno = porId.get(m.user_id);
      const empresa = m.company_id ? nomeEmpresa.get(m.company_id) ?? "Cliente" : "Cliente";

      const destinatarios = [m.consultant_user_id, m.guest_user_id]
        .filter((v): v is string => !!v)
        .map((id) => porId.get(id))
        .filter((p): p is Pessoa => !!p?.email);

      const base = {
        meeting_id: m.id,
        quando: `${m.session_date} ${m.start_time}`,
        horas_ate: Number(horasAte(inicioDaReuniao(m.session_date, m.start_time), agora).toFixed(1)),
        para: destinatarios.map((p) => p.email),
      };

      if (destinatarios.length === 0) {
        log.warn("sem_destinatario", { meetingId: m.id });
        resultados.push({ ...base, status: "sem_destinatario" });
        continue;
      }

      if (dryRun) {
        resultados.push({ ...base, status: "dry_run" });
        continue;
      }

      const { data: reservadas, error: erroReserva } = await admin
        .schema("academia")
        .from("meetings")
        .update({ lembrete_24h_enviado_em: new Date().toISOString() })
        .eq("id", m.id)
        .is("lembrete_24h_enviado_em", null)
        .select("id");

      if (erroReserva) {
        log.error("reserva_falhou", { meetingId: m.id, error: erroReserva.message });
        resultados.push({ ...base, status: "erro_reserva" });
        continue;
      }
      if (!reservadas?.length) {
        resultados.push({ ...base, status: "ja_enviado" });
        continue;
      }

      let algumEnviou = false;
      const porDestinatario: Array<Record<string, unknown>> = [];

      for (const pessoa of destinatarios) {
        const email = buildLembreteEmail({
          nome: pessoa.full_name ?? pessoa.email!,
          alunoNome: aluno?.full_name ?? "",
          empresa,
          kind: m.kind,
          sessionDate: m.session_date,
          startTime: m.start_time,
          endTime: m.end_time,
          meetingUrl: m.meeting_url,
          linkAgenda: `${APP_URL}/academia/admin/agenda`,
        });
        const r = await enviarLembrete(pessoa.email!, email);
        if (r.status === "sent") {
          algumEnviou = true;
          enviados += 1;
        }
        porDestinatario.push({ email: pessoa.email, status: r.status, error: r.error });
        await dormir(PAUSA_ENTRE_ENVIOS_MS);
      }

      if (!algumEnviou) {
        await admin
          .schema("academia")
          .from("meetings")
          .update({ lembrete_24h_enviado_em: null })
          .eq("id", m.id);
      }

      resultados.push({ ...base, status: algumEnviou ? "enviado" : "falhou", porDestinatario });
    }

    log.info("fim", {
      elegiveis: elegiveis.length,
      enviados,
      dryRun,
      durationMs: performance.now() - t0,
    });
    return json({ dry_run: dryRun, elegiveis: elegiveis.length, enviados, resultados });
  } catch (err) {
    captureError(err, { fn: FN, operation: "lembrete_24h" });
    log.error("unhandled", { error: err instanceof Error ? err.message : String(err) });
    return json({ error: err instanceof Error ? err.message : "erro desconhecido" }, 500);
  } finally {
    await flush();
  }
});
