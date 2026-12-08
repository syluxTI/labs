/**
 * Importa uma transcrição em .vtt (legenda da gravação do Meet, baixada do
 * Drive) para dentro de `core.meetings.transcript`.
 *
 *   npx tsx scripts/import-transcript-vtt.ts <arquivo.vtt> --pessoa "Amanda" [--aplicar]
 *   npx tsx scripts/import-transcript-vtt.ts <arquivo.vtt> --meeting <uuid> [--aplicar]
 *
 * Sem `--aplicar` é ensaio: converte, mostra a reunião alvo e um trecho do
 * resultado, e não escreve nada. Mesma política do grant-vanguard.ts — isto
 * escreve em PRODUÇÃO.
 *
 * POR QUE ESTE SCRIPT EXISTE: o caminho normal é o cron
 * (`core-poll-meeting-transcripts` → `core-fetch-meeting-artifacts`) puxar a
 * transcrição da Meet API. Quando a API não expõe transcrição nenhuma e nem as
 * Anotações do Gemini estão lá, o que sobra é o .vtt da gravação no Drive — e
 * não há caminho de upload pela UI (o card de transcrição é readOnly de
 * propósito: `RoteiroRespostas.tsx:694`).
 *
 * A EXTENSÃO NÃO IMPORTA: `transcript` é uma coluna de texto e o
 * `core-extract-interview` só joga esse texto no prompt. O que este script faz
 * é converter o .vtt para o mesmo formato que o caminho nativo grava
 * (`[hh:mm:ss] Participante: fala`, core-fetch-meeting-artifacts/index.ts:271).
 *
 * TIMESTAMPS SÃO RELATIVOS: o .vtt marca offset desde o início da gravação, e
 * o caminho nativo grava hora de relógio. Somar o offset à hora agendada seria
 * inventar precisão (gravação quase nunca começa na hora cheia), então
 * gravamos o offset e dizemos isso no cabeçalho de procedência — mesmo padrão
 * do fallback das Anotações do Gemini (index.ts:400-406).
 *
 * DEPOIS DE ESCREVER: marca `transcript_status='ready'` e
 * `extraction_status='pending'`. O poller varre `transcript_status='ready'` +
 * kind entrevista_* e dispara a extração sozinho na próxima passada (5 min,
 * core-poll-meeting-transcripts/index.ts:259) — ou o staff clica "Re-extrair
 * respostas" na tela da reunião. O cron NUNCA sobrescreve isto: ele só olha
 * linhas com `transcript IS NULL` (index.ts:100).
 */
import "dotenv/config";
import { readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const URL = process.env.SUPABASE_URL ?? "https://blrufsaciiefiujeeifn.supabase.co";
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

function argumento(nome: string): string | undefined {
  const i = process.argv.indexOf(`--${nome}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

// ---------------------------------------------------------------- VTT parser

interface Fala {
  /** Offset desde o início da gravação, como veio do .vtt ("00:12:03.480"). */
  inicio: string;
  participante: string;
  texto: string;
}

const HORA = /^(?:(\d{2,}):)?(\d{2}):(\d{2})[.,](\d{3})$/;

function paraSegundos(marca: string): number {
  const m = HORA.exec(marca.trim());
  if (!m) return Number.NaN;
  const [, h, min, s, ms] = m;
  return Number(h ?? 0) * 3600 + Number(min) * 60 + Number(s) + Number(ms) / 1000;
}

function formatarOffset(segundos: number): string {
  if (!Number.isFinite(segundos)) return "??:??:??";
  const h = Math.floor(segundos / 3600);
  const m = Math.floor((segundos % 3600) / 60);
  const s = Math.floor(segundos % 60);
  return [h, m, s].map((n) => String(n).padStart(2, "0")).join(":");
}

/** Tira tags de cue (<b>, <00:00:01.000>, <v ...>) e resolve entidades. */
function limparTexto(bruto: string): string {
  return bruto
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Converte o .vtt em falas. Cobre as duas formas de marcar quem fala:
 * a tag de voz do WebVTT (`<v Amanda Silva>texto`) e o prefixo textual que o
 * Meet usa no corpo da legenda (`Amanda Silva: texto`).
 */
function lerVtt(conteudo: string): Fala[] {
  const semBom = conteudo.charCodeAt(0) === 0xfeff ? conteudo.slice(1) : conteudo;
  const linhas = semBom
    .replace(/\r\n?/g, "\n")
    .split("\n");

  const falas: Fala[] = [];
  let i = 0;
  let ultimoFalante = "Desconhecido";

  while (i < linhas.length) {
    const linha = linhas[i].trim();

    // Cabeçalho, blocos NOTE/STYLE/REGION e linhas vazias não são cue.
    if (!linha || /^(WEBVTT|NOTE|STYLE|REGION)\b/.test(linha)) {
      i++;
      continue;
    }

    // Uma cue é: [id opcional] + linha de tempo + payload até a linha em branco.
    let tempo = linha;
    if (!tempo.includes("-->")) {
      const proxima = (linhas[i + 1] ?? "").trim();
      if (!proxima.includes("-->")) {
        i++;
        continue;
      }
      tempo = proxima;
      i++;
    }

    const [de] = tempo.split("-->").map((p) => p.trim().split(/\s+/)[0]);
    i++;

    const payload: string[] = [];
    while (i < linhas.length && linhas[i].trim() !== "") {
      payload.push(linhas[i]);
      i++;
    }
    if (payload.length === 0) continue;

    const cru = payload.join(" ");
    const voz = /<v[^>]*?\s+([^>]+)>/i.exec(cru);
    let participante = voz ? voz[1].trim() : "";
    let texto = limparTexto(cru);

    if (!participante) {
      // "Amanda Silva: bom dia" — só trata como falante se o prefixo parecer
      // nome (curto, sem pontuação de frase), pra não picar uma fala que tem
      // dois-pontos no meio ("a meta é: crescer 30%").
      const prefixo = /^([^:]{2,40}):\s+(.*)$/.exec(texto);
      if (prefixo && !/[.!?]/.test(prefixo[1])) {
        participante = prefixo[1].trim();
        texto = prefixo[2].trim();
      }
    }

    if (!texto) continue;
    participante = participante || ultimoFalante;
    ultimoFalante = participante;

    falas.push({ inicio: de, participante, texto });
  }

  return falas;
}

/**
 * Legenda ao vivo repete a linha anterior estendida ("bom dia" → "bom dia a
 * todos"). Sem isto o transcript sai com cada frase 3-4 vezes e o Claude lê
 * repetição como ênfase.
 */
function tirarRepeticao(falas: Fala[]): Fala[] {
  const saida: Fala[] = [];
  for (const f of falas) {
    const anterior = saida[saida.length - 1];
    if (anterior && anterior.participante === f.participante) {
      if (f.texto === anterior.texto) continue;
      if (f.texto.startsWith(anterior.texto)) {
        anterior.texto = f.texto;
        continue;
      }
      if (anterior.texto.startsWith(f.texto)) continue;
    }
    saida.push({ ...f });
  }
  return saida;
}

/**
 * Junta cues seguidas do mesmo falante numa fala só, guardando o 1º tempo.
 *
 * Com TETO de tempo e de tamanho: numa legenda sem atribuição (`Kind: captions`,
 * caso do Meet exportado do Drive) todas as cues têm o mesmo "falante", e sem
 * teto as 200+ cues viravam UMA linha só — o transcript perdia todos os
 * timestamps do meio e com eles a auditoria nota ↔ trecho da entrevista.
 */
function agrupar(falas: Fala[], maxSegundos: number, maxChars: number): Fala[] {
  const saida: Fala[] = [];
  for (const f of falas) {
    const anterior = saida[saida.length - 1];
    const mesmaFala = anterior && anterior.participante === f.participante;
    const dentroDoTeto = anterior &&
      paraSegundos(f.inicio) - paraSegundos(anterior.inicio) < maxSegundos &&
      anterior.texto.length + f.texto.length < maxChars;
    if (mesmaFala && dentroDoTeto) {
      anterior.texto = `${anterior.texto} ${f.texto}`.replace(/\s+/g, " ").trim();
      continue;
    }
    saida.push({ ...f });
  }
  return saida;
}

function montarTexto(
  falas: Fala[],
  arquivo: string,
  opcoes: { semFalantes: boolean; participantes?: string },
): string {
  const cabecalho = [
    `[Fonte: legenda .vtt da gravação do Google Meet (${arquivo}), importada `,
    `manualmente em ${new Date().toISOString().slice(0, 10)} via `,
    `scripts/import-transcript-vtt.ts — a transcrição nativa do Meet não estava `,
    `disponível pela API. Os horários abaixo são o tempo decorrido desde o `,
    `início da gravação, não a hora do relógio.`,
    opcoes.semFalantes
      ? " Esta legenda NÃO identifica quem fala: cada linha é o que foi dito " +
        "naquele trecho, sem atribuição. Quem pergunta e quem responde precisa " +
        "ser inferido pelo contexto do diálogo."
      : "",
    opcoes.participantes
      ? ` Participantes da reunião: ${opcoes.participantes}.`
      : "",
    "]\n\n",
  ].join("");

  // Sem atribuição confiável não estampamos nome nenhum — "Desconhecido:" em
  // 200 linhas só empurra ruído pro prompt da extração.
  const corpo = falas
    .map((f) => {
      const hora = `[${formatarOffset(paraSegundos(f.inicio))}]`;
      return opcoes.semFalantes
        ? `${hora} ${f.texto}`
        : `${hora} ${f.participante}: ${f.texto}`;
    })
    .join("\n");

  return cabecalho + corpo;
}

// ----------------------------------------------------------------- modo SQL

/**
 * Escolhe uma tag de dollar-quoting que não colida com o conteúdo. Transcrição
 * é texto de gente falando — tem aspas, apóstrofo e barra invertida à vontade,
 * e escapar tudo isso à mão é como se erra um UPDATE.
 */
function tagSegura(...conteudos: string[]): string {
  for (let i = 0; i < 100; i++) {
    const tag = i === 0 ? "$vtt$" : `$vtt${i}$`;
    if (!conteudos.some((c) => c.includes(tag))) return tag;
  }
  throw new Error("não achei tag de dollar-quoting livre");
}

/**
 * Gera o SQL pronto pro SQL Editor do Supabase — saída para quando a máquina
 * não alcança a API (DNS/VPN/proxy), já que o editor roda no navegador.
 *
 * O UPDATE vem com a mesma trava do script: só escreve se a transcrição ainda
 * estiver vazia, a menos que --forcar.
 */
function montarSql(
  texto: string,
  entries: Array<{ participant: string; text: string; startTime: string }>,
  opcoes: { pessoa?: string; meetingId?: string; forcar: boolean },
): string {
  const json = JSON.stringify(entries);
  const tagTexto = tagSegura(texto);
  const tagJson = tagSegura(json);
  const alvo = opcoes.meetingId ?? "COLE-AQUI-O-UUID-DA-REUNIAO";
  const nome = (opcoes.pessoa ?? "").replace(/'/g, "''");

  const busca = opcoes.meetingId
    ? ""
    : `-- 1) Ache a reunião e copie o \`id\` da linha certa (a que ainda está sem
--    transcrição). Depois cole o id no UPDATE do passo 2.
select m.id,
       m.kind,
       m.title,
       m.session_date,
       m.transcript_status,
       m.extraction_status,
       coalesce(lc.full_name, p.full_name) as pessoa,
       length(coalesce(m.transcript, '')) as transcript_chars
  from core.meetings m
  left join core.leader_contacts lc on lc.id = m.leader_contact_id
  left join public.profiles p on p.id = m.participant_user_id
 where coalesce(lc.full_name, '') ilike '%${nome}%'
    or coalesce(p.full_name, '') ilike '%${nome}%'
    or m.title ilike '%${nome}%'
 order by m.session_date desc;

`;

  const trava = opcoes.forcar
    ? ""
    : "\n   -- trava contra sobrescrever transcrição existente; tire se for de propósito\n" +
      "   and (transcript is null or btrim(transcript) = '')";

  return `-- Transcrição importada de um .vtt (legenda da gravação do Meet).
-- Gerado por scripts/import-transcript-vtt.ts — rode no SQL Editor do Supabase.
--
-- Depois do UPDATE não precisa fazer mais nada: transcript_status='ready' +
-- extraction_status='pending' fazem o poller (core-poll-meeting-transcripts,
-- de 5 em 5 min) disparar a extração sozinho.

${busca}-- ${opcoes.meetingId ? "1" : "2"}) Escreve a transcrição.
update core.meetings
   set transcript = ${tagTexto}${texto}${tagTexto},
       transcript_entries = ${tagJson}${json}${tagJson}::jsonb,
       transcript_status = 'ready',
       transcript_pulled_at = now(),
       extraction_status = 'pending'
 where id = '${alvo}'${trava};

-- Confere o que entrou:
select id, kind, transcript_status, extraction_status,
       length(transcript) as chars
  from core.meetings
 where id = '${alvo}';
`;
}

// ------------------------------------------------------------------ reuniões

interface Reuniao {
  id: string;
  kind: string;
  title: string;
  session_date: string;
  start_time: string;
  status: string;
  transcript: string | null;
  transcript_status: string | null;
  extraction_status: string | null;
  engagement_id: string;
  leader_contact_id: string | null;
  participant_user_id: string | null;
  pessoa?: string | null;
}

async function main() {
  const arquivo = process.argv[2];
  const pessoa = argumento("pessoa");
  const meetingId = argumento("meeting");
  const saida = argumento("saida");
  const sqlPath = argumento("sql");
  const participantes = argumento("participantes");
  const aplicar = process.argv.includes("--aplicar");
  const forcar = process.argv.includes("--forcar");
  const naoAgrupar = process.argv.includes("--nao-agrupar");
  const maxSegundos = Number(argumento("bloco-segundos") ?? 45);
  const maxChars = Number(argumento("bloco-chars") ?? 600);

  if (!arquivo || arquivo.startsWith("--") || (!pessoa && !meetingId)) {
    console.error(
      'uso: npx tsx scripts/import-transcript-vtt.ts <arquivo.vtt> (--pessoa "Nome" | --meeting <uuid>)\n' +
        "           [--aplicar] [--forcar] [--nao-agrupar] [--saida <arquivo.txt>]\n" +
        '           [--participantes "Amanda (dona), Rafaela (consultora)"]\n' +
        "           [--bloco-segundos 45] [--bloco-chars 600]\n" +
        "           [--sql <arquivo.sql>]  gera o SQL e NÃO toca na rede",
    );
    process.exit(1);
  }
  // --sql é a saída offline: nada de API, então nada de service key.
  if (!SERVICE_KEY && !sqlPath) {
    console.error("falta SUPABASE_SERVICE_ROLE_KEY no .env");
    process.exit(1);
  }

  // 1. Converte o arquivo ------------------------------------------------
  const conteudo = readFileSync(arquivo, "utf8");
  let falas = tirarRepeticao(lerVtt(conteudo));
  if (!naoAgrupar) falas = agrupar(falas, maxSegundos, maxChars);

  if (falas.length === 0) {
    console.error(`nenhuma fala encontrada em ${arquivo} — o arquivo é .vtt mesmo?`);
    process.exit(1);
  }

  // Legenda de gravação (`Kind: captions`) não marca quem fala. Detectar isso
  // muda o formato de saída e o cabeçalho — ver montarTexto.
  const semFalantes = falas.every((f) => f.participante === "Desconhecido");
  const texto = montarTexto(falas, arquivo.split(/[\\/]/).pop() ?? arquivo, {
    semFalantes,
    participantes,
  });
  const entries = falas.map((f) => ({
    participant: f.participante,
    text: f.texto,
    startTime: f.inicio,
  }));
  const falantes = [...new Set(falas.map((f) => f.participante))];

  console.log(`\nArquivo: ${arquivo}`);
  console.log(`  falas: ${falas.length} · caracteres: ${texto.length}`);
  console.log(
    semFalantes
      ? "  falantes: NENHUM identificado (legenda sem atribuição — quem fala será inferido pelo contexto)"
      : `  falantes: ${falantes.join(", ")}`,
  );
  console.log("\n  --- primeiras linhas ---");
  console.log(texto.split("\n").slice(0, 12).map((l) => `  ${l.slice(0, 120)}`).join("\n"));

  if (saida) {
    writeFileSync(saida, texto, "utf8");
    console.log(`\n  texto convertido salvo em ${saida}`);
  }

  // 1b. Saída offline: gera o SQL e para aqui, sem tocar na rede ---------
  if (sqlPath) {
    writeFileSync(
      sqlPath,
      montarSql(texto, entries, { pessoa, meetingId, forcar }),
      "utf8",
    );
    console.log(`\n  SQL gerado em ${sqlPath}`);
    console.log(
      "  Abra o SQL Editor do projeto no navegador, cole o arquivo e rode os\n" +
        "  passos na ordem (o SELECT primeiro, pra pegar o id da reunião).",
    );
    return;
  }

  // 2. Acha a reunião ----------------------------------------------------
  const core = createClient(URL, SERVICE_KEY, {
    db: { schema: "core" },
    auth: { persistSession: false },
  });
  const publico = createClient(URL, SERVICE_KEY, { auth: { persistSession: false } });

  let candidatas: Reuniao[] = [];
  let comTranscricao: Reuniao[] = [];

  const colunas =
    "id, kind, title, session_date, start_time, status, transcript, transcript_status, " +
    "extraction_status, engagement_id, leader_contact_id, participant_user_id";

  if (meetingId) {
    const { data, error } = await core.from("meetings").select(colunas).eq("id", meetingId);
    if (error) throw error;
    candidatas = (data ?? []) as unknown as Reuniao[];
    if (candidatas.length === 0) {
      console.error(`\nnenhuma reunião com id ${meetingId}`);
      process.exit(1);
    }
  } else {
    const alvo = `%${pessoa}%`;
    const [contatos, perfis] = await Promise.all([
      core.from("leader_contacts").select("id, full_name, email").ilike("full_name", alvo),
      publico.from("profiles").select("id, full_name, email").ilike("full_name", alvo),
    ]);
    if (contatos.error) throw contatos.error;
    if (perfis.error) throw perfis.error;

    const nomePorContato = new Map(
      (contatos.data ?? []).map((c) => [c.id, c.full_name as string] as const),
    );
    const nomePorPerfil = new Map(
      (perfis.data ?? []).map((p) => [p.id, (p.full_name ?? p.email) as string] as const),
    );

    const ors: string[] = [`title.ilike.${alvo}`];
    if (nomePorContato.size > 0) {
      ors.push(`leader_contact_id.in.(${[...nomePorContato.keys()].join(",")})`);
    }
    if (nomePorPerfil.size > 0) {
      ors.push(`participant_user_id.in.(${[...nomePorPerfil.keys()].join(",")})`);
    }

    const { data, error } = await core
      .from("meetings")
      .select(colunas)
      .or(ors.join(","))
      .order("session_date", { ascending: false });
    if (error) throw error;

    const todas = ((data ?? []) as unknown as Reuniao[]).map((r) => ({
      ...r,
      pessoa:
        (r.leader_contact_id && nomePorContato.get(r.leader_contact_id)) ||
        (r.participant_user_id && nomePorPerfil.get(r.participant_user_id)) ||
        null,
    }));

    candidatas = todas.filter((r) => !r.transcript || !r.transcript.trim());
    comTranscricao = todas.filter((r) => r.transcript && r.transcript.trim());

    if (todas.length === 0) {
      console.error(
        `\nnenhuma reunião encontrada para "${pessoa}" (procurei em ` +
          "core.leader_contacts.full_name, profiles.full_name e meetings.title)",
      );
      process.exit(1);
    }
  }

  // Empresa, só pro resumo ficar legível.
  const engIds = [...new Set(candidatas.concat(comTranscricao).map((r) => r.engagement_id))];
  const { data: engs } = await core.from("engagements").select("id, company_id").in("id", engIds);
  const companyIds = [...new Set((engs ?? []).map((e) => e.company_id).filter(Boolean))];
  const { data: empresas } = companyIds.length
    ? await publico.from("companies").select("id, name").in("id", companyIds)
    : { data: [] as Array<{ id: string; name: string }> };
  const nomeEmpresa = new Map((empresas ?? []).map((c) => [c.id, c.name] as const));
  const empresaPorEngajamento = new Map(
    (engs ?? []).map((e) => [e.id, e.company_id ? nomeEmpresa.get(e.company_id) ?? null : null]),
  );
  const descrever = (r: Reuniao) =>
    `  ${r.id}\n` +
    `    ${empresaPorEngajamento.get(r.engagement_id) ?? "empresa ?"} · ${r.kind} · ` +
    `${r.session_date} ${r.start_time?.slice(0, 5) ?? ""} · ${r.title}\n` +
    `    pessoa: ${r.pessoa ?? "—"} · transcript_status: ${r.transcript_status ?? "—"} · ` +
    `extraction_status: ${r.extraction_status ?? "—"}`;

  if (comTranscricao.length > 0) {
    console.log("\nReuniões dessa pessoa que JÁ têm transcrição (ignoradas):");
    comTranscricao.forEach((r) => console.log(descrever(r)));
  }

  console.log("\nReuniões SEM transcrição:");
  candidatas.forEach((r) => console.log(descrever(r)));

  if (candidatas.length === 0) {
    console.error(
      "\ntodas as reuniões dessa pessoa já têm transcrição — rode com --meeting <uuid> --forcar pra sobrescrever uma delas.",
    );
    process.exit(1);
  }
  if (candidatas.length > 1) {
    console.error(
      `\n${candidatas.length} reuniões sem transcrição — escolha uma e rode de novo com --meeting <uuid>.`,
    );
    process.exit(1);
  }

  const alvoReuniao = candidatas[0];
  if (alvoReuniao.transcript && alvoReuniao.transcript.trim() && !forcar) {
    console.error(
      `\nreunião ${alvoReuniao.id} já tem ${alvoReuniao.transcript.length} caracteres de transcrição — use --forcar pra sobrescrever.`,
    );
    process.exit(1);
  }

  // 3. Escreve -----------------------------------------------------------
  if (!aplicar) {
    console.log(
      `\n[ENSAIO] nada foi escrito. Pra aplicar na reunião ${alvoReuniao.id}, repita com --aplicar.`,
    );
    return;
  }

  const patch: Record<string, unknown> = {
    transcript: texto,
    transcript_entries: entries,
    transcript_status: "ready",
    transcript_pulled_at: new Date().toISOString(),
    extraction_status: "pending",
  };
  // Mesma regra do caminho nativo (core-fetch-meeting-artifacts/index.ts:296):
  // quinzenal com transcrição = realizada, e é isso que libera "agendar próxima".
  if (alvoReuniao.kind === "reuniao_quinzenal") patch.status = "completed";

  const { error } = await core.from("meetings").update(patch).eq("id", alvoReuniao.id);
  if (error) throw error;

  console.log(`\n[APLICADO] transcrição gravada em ${alvoReuniao.id}.`);
  console.log(
    "  extraction_status='pending' — o poller (5 min) dispara a extração sozinho,\n" +
      '  ou abra a reunião no portal e clique "Re-extrair respostas".',
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
