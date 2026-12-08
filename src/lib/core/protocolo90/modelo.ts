import type { Tom } from "@/lib/core/tema-do-cliente";

export interface Ritual {
  id: string;
  hora: string;
  nome: string;
  detalhe: string;
  dia?: number | null;
}

export interface Config {
  engagement_id: string;
  equipe: string[];
  coordenador: string;
  gestor: string;
  meta_dia: number;
  rituais: Ritual[];
  plano_feito: number[];
}

export type TemperaturaPendente = "Quente" | "Morno";
export const TEMPERATURAS_PENDENTE: TemperaturaPendente[] = ["Quente", "Morno"];
export const ETAPAS_PENDENTE = ["2 Em atendimento", "3 Qualificado", "4 Horário ofertado", "5 Agendado s/ confirmação"];

export interface Pendente {
  nome: string;
  temp: TemperaturaPendente;
  etapa: string;
  prox: string;
  dono: string;
  prazo: string;
}

export type Conferido = "" | "ok" | "div";

export interface PessoaDoDia {
  leads: number;
  ag: number;
}

export interface DiaLancado {
  engagement_id: string;
  data: string;
  responsavel: string;
  meta: number;
  ausencias: string;
  rituais: Record<string, boolean>;
  in_wpp: number;
  in_tel: number;
  in_site: number;
  in_out: number;
  sla_ok: number;
  esp5: number;
  lig_p: number;
  lig_r: number;
  amostras: number[];
  t_q: number;
  t_m: number;
  t_f: number;
  t_qa: number;
  f_qual: number;
  f_ofer: number;
  f_ag: number;
  f_perd: number;
  perdas: Record<string, number>;
  amanha_total: number;
  amanha_confirmadas: number;
  compareceram: number;
  faltaram: number;
  faltas_reagendadas: number;
  pessoas: Record<string, PessoaDoDia>;
  pendentes: Pendente[];
  gargalo: string;
  funcionou: string;
  acoes: string;
  aud_qtd: number;
  aud_nota: number;
  conferido: Conferido;
  parecer: string;
}

export const CAMPOS_NUMERICOS = [
  "meta", "in_wpp", "in_tel", "in_site", "in_out", "sla_ok", "esp5", "lig_p", "lig_r",
  "t_q", "t_m", "t_f", "t_qa", "f_qual", "f_ofer", "f_ag", "f_perd",
  "amanha_total", "amanha_confirmadas", "compareceram", "faltaram", "faltas_reagendadas", "aud_qtd", "aud_nota",
] as const;
export type CampoNumerico = (typeof CAMPOS_NUMERICOS)[number];

export const CAMPOS_TEXTO = ["responsavel", "ausencias", "gargalo", "funcionou", "acoes", "parecer"] as const;
export type CampoTexto = (typeof CAMPOS_TEXTO)[number];

export const QTD_AMOSTRAS = 10;

export const CANAIS_DE_ENTRADA: Array<{ id: "in_wpp" | "in_tel" | "in_site" | "in_out"; rotulo: string; curto: string }> = [
  { id: "in_wpp", rotulo: "WhatsApp", curto: "WhatsApp" },
  { id: "in_tel", rotulo: "Telefone", curto: "Tel" },
  { id: "in_site", rotulo: "Formulário do site", curto: "Site" },
  { id: "in_out", rotulo: "Presencial / indicação", curto: "Presencial" },
];

export const MOTIVOS = [
  "Preço particular",
  "Convênio não atendido",
  "Sem horário compatível",
  "Fechou com outro",
  "Sem resposta",
  "Só informação",
  "Outro",
];

export const DIAS_DA_SEMANA: Array<{ id: number; rotulo: string; curto: string }> = [
  { id: 0, rotulo: "Domingo", curto: "dom" },
  { id: 1, rotulo: "Segunda", curto: "seg" },
  { id: 2, rotulo: "Terça", curto: "ter" },
  { id: 3, rotulo: "Quarta", curto: "qua" },
  { id: 4, rotulo: "Quinta", curto: "qui" },
  { id: 5, rotulo: "Sexta", curto: "sex" },
  { id: 6, rotulo: "Sábado", curto: "sáb" },
];

export const HORARIOS_SUGERIDOS: string[] = (() => {
  const lista: string[] = [];
  for (let h = 6; h <= 21; h++) {
    lista.push(`${String(h).padStart(2, "0")}:00`);
    lista.push(`${String(h).padStart(2, "0")}:30`);
  }
  return lista;
})();

export function rotuloDoDiaDoRitual(dia: number | null | undefined): string {
  if (dia == null) return "Todo dia";
  return DIAS_DA_SEMANA.find((d) => d.id === dia)?.rotulo ?? "Todo dia";
}

export function normalizarRituais(bruto: unknown): Ritual[] {
  if (!Array.isArray(bruto)) return [];
  return bruto
    .filter((r): r is Record<string, unknown> => !!r && typeof r === "object")
    .map((r, i) => {
      const legado = (r as { soSexta?: unknown }).soSexta === true ? 5 : null;
      const cru = (r as { dia?: unknown }).dia;
      const bruta = cru == null || cru === "" ? NaN : Number(cru);
      const dia = Number.isInteger(bruta) && bruta >= 0 && bruta <= 6 ? bruta : legado;
      return {
        id: typeof r.id === "string" && r.id ? r.id : `r_${i}`,
        hora: typeof r.hora === "string" ? r.hora : "",
        nome: typeof r.nome === "string" ? r.nome : "",
        detalhe: typeof r.detalhe === "string" ? r.detalhe : "",
        dia,
      };
    });
}

export interface Indicador {
  id: string;
  rotulo: string;
  meta: string;
  verde: number;
  amarelo: number;
  menorMelhor?: boolean;
  unidade: "%" | "s";
}

export const INDICADORES: Indicador[] = [
  { id: "sla", rotulo: "Pessoa assumiu em até 3 min", meta: "≥ 90%", verde: 90, amarelo: 75, unidade: "%" },
  { id: "tpr", rotulo: "Tempo até a pessoa assumir", meta: "≤ 120s", verde: 120, amarelo: 180, menorMelhor: true, unidade: "s" },
  { id: "classif", rotulo: "Leads classificados", meta: "100%", verde: 100, amarelo: 90, unidade: "%" },
  { id: "agend", rotulo: "Taxa de agendamento", meta: "≥ 40%", verde: 40, amarelo: 30, unidade: "%" },
  { id: "quentes", rotulo: "Quentes agendados", meta: "≥ 70%", verde: 70, amarelo: 50, unidade: "%" },
  { id: "lig", rotulo: "Ligações retornadas", meta: "100%", verde: 100, amarelo: 80, unidade: "%" },
  { id: "d1", rotulo: "Confirmação D-1", meta: "100%", verde: 100, amarelo: 85, unidade: "%" },
  { id: "comp", rotulo: "Comparecimento", meta: "≥ 90%", verde: 90, amarelo: 80, unidade: "%" },
  { id: "meta", rotulo: "Agendados contra a meta", meta: "≥ 100%", verde: 100, amarelo: 85, unidade: "%" },
  { id: "rit", rotulo: "Rituais cumpridos", meta: "100%", verde: 100, amarelo: 80, unidade: "%" },
];

export type Estado = "good" | "warn" | "bad" | "";

export const TOM_DO_ESTADO: Record<Estado, Tom> = { good: "sucesso", warn: "alerta", bad: "perigo", "": "neutro" };

export const ROTULO_DO_VEREDITO: Record<"dia" | "semana", Record<Estado, string>> = {
  dia: { good: "Dia verde", warn: "Dia amarelo", bad: "Dia vermelho", "": "Sem dados" },
  semana: { good: "Semana verde", warn: "Semana amarela", bad: "Semana vermelha", "": "Sem dados" },
};

export interface Metricas {
  total: number;
  sla: number | null;
  tpr: number | null;
  amOk: number;
  amN: number;
  classif: number | null;
  agend: number | null;
  quentes: number | null;
  lig: number | null;
  d1: number | null;
  comp: number | null;
  meta: number | null;
  rit: number | null;
  ritD: number;
  ritN: number;
}

export interface Veredito {
  estado: Estado;
  tom: Tom;
  rotulo: string;
  naMeta: number;
  atencao: number;
  fora: number;
  medidos: number;
}

export interface Conferencia {
  texto: string;
  ok: boolean;
}

export function pct(a: number, b: number): number | null {
  return b > 0 ? Math.round((a / b) * 100) : null;
}

export function diaDaSemana(iso: string): number {
  return new Date(`${iso}T12:00:00`).getDay();
}

export function nomeDoDiaDaSemana(iso: string): string {
  return DIAS_DA_SEMANA[diaDaSemana(iso)].rotulo.toLowerCase();
}

export function hojeIso(agora: Date = new Date()): string {
  const d = new Date(agora);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

export function somarDias(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return hojeIso(d);
}

export function fmtData(iso: string): string {
  if (!iso) return "";
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
}

export function fmtCurta(iso: string): string {
  if (!iso) return "";
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
}

export function rituaisDoDia(rituais: Ritual[], data: string): Ritual[] {
  const dia = diaDaSemana(data);
  return rituais.filter((r) => r.dia == null || r.dia === dia);
}

export function configVazia(engagementId: string): Config {
  return { engagement_id: engagementId, equipe: [], coordenador: "", gestor: "", meta_dia: 0, rituais: [], plano_feito: [] };
}

export function pessoasDoProtocolo(config: Pick<Config, "equipe" | "coordenador">): string[] {
  const lista = [...config.equipe];
  if (config.coordenador.trim() && !lista.includes(config.coordenador.trim())) lista.push(config.coordenador.trim());
  return lista;
}

export function responsaveisDoDia(config: Pick<Config, "equipe" | "coordenador" | "gestor">): string[] {
  const lista: string[] = [];
  for (const n of [config.coordenador, config.gestor, ...config.equipe]) {
    const nome = n.trim();
    if (nome && !lista.includes(nome)) lista.push(nome);
  }
  return lista;
}

export function diaVazio(engagementId: string, data: string, config?: Pick<Config, "meta_dia" | "coordenador">): DiaLancado {
  return {
    engagement_id: engagementId,
    data,
    responsavel: config?.coordenador?.trim() ?? "",
    meta: config?.meta_dia ?? 0,
    ausencias: "",
    rituais: {},
    in_wpp: 0,
    in_tel: 0,
    in_site: 0,
    in_out: 0,
    sla_ok: 0,
    esp5: 0,
    lig_p: 0,
    lig_r: 0,
    amostras: [],
    t_q: 0,
    t_m: 0,
    t_f: 0,
    t_qa: 0,
    f_qual: 0,
    f_ofer: 0,
    f_ag: 0,
    f_perd: 0,
    perdas: {},
    amanha_total: 0,
    amanha_confirmadas: 0,
    compareceram: 0,
    faltaram: 0,
    faltas_reagendadas: 0,
    pessoas: {},
    pendentes: [],
    gargalo: "",
    funcionou: "",
    acoes: "",
    aud_qtd: 0,
    aud_nota: 0,
    conferido: "",
    parecer: "",
  };
}

export function diaTemNumeros(o: DiaLancado): boolean {
  return o.in_wpp + o.in_tel + o.in_site + o.in_out > 0;
}

export function diaTemConteudo(o: DiaLancado): boolean {
  if (CAMPOS_NUMERICOS.some((k) => k !== "meta" && (Number(o[k]) || 0) > 0)) return true;
  if (CAMPOS_TEXTO.some((k) => k !== "responsavel" && (o[k] ?? "").trim() !== "")) return true;
  if ((o.amostras ?? []).some((v) => v > 0)) return true;
  if (Object.values(o.perdas ?? {}).some((v) => v > 0)) return true;
  if (Object.values(o.pessoas ?? {}).some((p) => p.leads > 0 || p.ag > 0)) return true;
  if ((o.pendentes ?? []).length > 0) return true;
  if (Object.values(o.rituais ?? {}).some(Boolean)) return true;
  return o.conferido !== "";
}

export function agendouPorPessoa(o: Pick<DiaLancado, "pessoas">, nome: string): number {
  return o.pessoas?.[nome]?.ag ?? 0;
}

export function calcularDia(o: DiaLancado, rituais: Ritual[]): Metricas {
  const total = o.in_wpp + o.in_tel + o.in_site + o.in_out;
  const am = (o.amostras ?? []).filter((v) => v > 0);
  const lista = rituaisDoDia(rituais, o.data);
  const ritN = lista.length;
  const ritD = lista.filter((r) => o.rituais[r.id]).length;
  return {
    total,
    sla: pct(o.sla_ok, total),
    tpr: am.length ? Math.round(am.reduce((a, b) => a + b, 0) / am.length) : null,
    amOk: am.filter((v) => v <= 180).length,
    amN: am.length,
    classif: pct(o.t_q + o.t_m + o.t_f, total),
    agend: pct(o.f_ag, total),
    quentes: pct(o.t_qa, o.t_q),
    lig: o.lig_p > 0 ? pct(o.lig_r, o.lig_p) : null,
    d1: pct(o.amanha_confirmadas, o.amanha_total),
    comp: pct(o.compareceram, o.compareceram + o.faltaram),
    meta: o.meta ? pct(o.f_ag, o.meta) : null,
    rit: ritN ? pct(ritD, ritN) : null,
    ritD,
    ritN,
  };
}

export function estadoDoIndicador(ind: Indicador, valor: number | null | undefined): Estado {
  if (valor == null) return "";
  if (ind.menorMelhor) return valor <= ind.verde ? "good" : valor <= ind.amarelo ? "warn" : "bad";
  return valor >= ind.verde ? "good" : valor >= ind.amarelo ? "warn" : "bad";
}

export function valorDoIndicador(c: Metricas, id: string): number | null {
  return (c as unknown as Record<string, number | null>)[id] ?? null;
}

export function formatarValor(ind: Indicador, valor: number | null | undefined): string {
  if (valor == null) return "–";
  return `${valor}${ind.unidade}`;
}

export function veredito(c: Metricas, escopo: "dia" | "semana" = "dia"): Veredito {
  let good = 0;
  let warn = 0;
  let bad = 0;
  for (const ind of INDICADORES) {
    const e = estadoDoIndicador(ind, valorDoIndicador(c, ind.id));
    if (e === "good") good += 1;
    else if (e === "warn") warn += 1;
    else if (e === "bad") bad += 1;
  }
  const medidos = good + warn + bad;
  const estado: Estado = !medidos || !c.total ? "" : bad >= 3 ? "bad" : bad === 0 && warn <= 2 ? "good" : "warn";
  return { estado, tom: TOM_DO_ESTADO[estado], rotulo: ROTULO_DO_VEREDITO[escopo][estado], naMeta: good, atencao: warn, fora: bad, medidos };
}

export function conferencias(o: DiaLancado, c: Metricas, config: Pick<Config, "equipe" | "coordenador">): Conferencia[] {
  if (c.total === 0) return [{ texto: "Lance a entrada de leads para começar.", ok: false }];
  const L: Conferencia[] = [];
  const coord = config.coordenador.trim() || "a retaguarda final";
  const tsum = o.t_q + o.t_m + o.t_f;
  if (tsum !== c.total) L.push({ texto: `Quentes + mornos + frios (${tsum}) não bate com o total de leads (${c.total}).`, ok: false });
  if (o.sla_ok > c.total) L.push({ texto: `Assumidos por pessoa em até 3 min (${o.sla_ok}) maior que o total de leads.`, ok: false });
  if (o.f_ag > c.total + o.in_out) L.push({ texto: `Agendados (${o.f_ag}) maior que o total de leads.`, ok: false });
  if (o.t_qa > o.t_q) L.push({ texto: "Quentes agendados maior que quentes.", ok: false });
  if (o.lig_r > o.lig_p) L.push({ texto: "Ligações retornadas maior que perdidas.", ok: false });
  const ps = Object.values(o.perdas).reduce((a, b) => a + (b || 0), 0);
  if (ps !== o.f_perd) L.push({ texto: `Soma dos motivos de perda (${ps}) diferente de perdidos (${o.f_perd}).`, ok: false });
  const pa = pessoasDoProtocolo(config).reduce((a, p) => a + agendouPorPessoa(o, p), 0);
  if (pa !== o.f_ag) L.push({ texto: `Agendamentos por pessoa (${pa}) diferente do total agendado (${o.f_ag}).`, ok: false });
  if (c.amN < QTD_AMOSTRAS) L.push({ texto: `Faltam ${QTD_AMOSTRAS - c.amN} amostras cronometradas do tempo de resposta.`, ok: false });
  if (o.esp5 > 0) L.push({ texto: `${o.esp5} lead(s) chegaram a ${coord} (mais de 5 min). Registrar a causa no gargalo.`, ok: false });
  const quentesAbertos = o.t_q - o.t_qa;
  const quentesListados = o.pendentes.filter((p) => p.temp === "Quente").length;
  if (quentesAbertos > 0 && quentesListados < quentesAbertos) L.push({ texto: `Há ${quentesAbertos} quentes sem agendamento, mas só ${quentesListados} listados nos pendentes.`, ok: false });
  if (!L.length) L.push({ texto: "Números consistentes entre si.", ok: true });
  return L;
}

export function leituraDoDia(o: DiaLancado, c: Metricas, rituais: Ritual[], config: Pick<Config, "equipe" | "coordenador">): string[] {
  const good: string[] = [];
  const bad: string[] = [];
  for (const ind of INDICADORES) {
    const v = valorDoIndicador(c, ind.id);
    const e = estadoDoIndicador(ind, v);
    if (e === "good") good.push(ind.rotulo);
    if (e === "bad") bad.push(`${ind.rotulo} (${formatarValor(ind, v)}, meta ${ind.meta})`);
  }
  const L: string[] = [];
  if (good.length) L.push(`Na meta: ${good.join(", ")}.`);
  if (bad.length) L.push(`Fora da meta: ${bad.join("; ")}.`);
  const topo = MOTIVOS.map((m) => [m, o.perdas[m] || 0] as [string, number]).sort((a, b) => b[1] - a[1])[0];
  if (topo && topo[1]) L.push(`Principal motivo de perda: ${topo[0]} (${topo[1]}).`);
  const melhor = pessoasDoProtocolo(config).map((p) => [p, agendouPorPessoa(o, p)] as [string, number]).sort((a, b) => b[1] - a[1])[0];
  if (melhor && melhor[1]) L.push(`Quem mais agendou: ${melhor[0]} (${melhor[1]}).`);
  const faltaram = rituaisDoDia(rituais, o.data).filter((r) => !o.rituais[r.id]).map((r) => r.nome);
  if (faltaram.length) L.push(`Rituais não cumpridos: ${faltaram.join(", ")}.`);
  return L;
}

function linhaDoIndicador(ind: Indicador, v: number | null): string | null {
  if (v == null) return null;
  const e = estadoDoIndicador(ind, v);
  return `${e === "good" ? "✅ " : e === "warn" ? "🟡 " : "🔴 "}${ind.rotulo}: ${formatarValor(ind, v)} (meta ${ind.meta})`;
}

export function resumoDoDia(o: DiaLancado, c: Metricas, config: Pick<Config, "equipe" | "coordenador">, empresa?: string | null): string {
  const v = veredito(c, "dia");
  const L: string[] = [];
  L.push(`*REPORTE${empresa ? ` ${empresa.toUpperCase()}` : ""} · ${fmtData(o.data)}*${o.responsavel ? ` (${o.responsavel})` : ""}`);
  L.push(`*${v.rotulo.toUpperCase()}* · ${v.naMeta}/${v.medidos} indicadores na meta`);
  L.push("");
  L.push(`Leads: ${c.total} (WhatsApp ${o.in_wpp} | Tel ${o.in_tel} | Site ${o.in_site} | Presencial ${o.in_out})`);
  for (const ind of INDICADORES) {
    const linha = linhaDoIndicador(ind, valorDoIndicador(c, ind.id));
    if (linha) L.push(linha);
  }
  const pessoas = pessoasDoProtocolo(config);
  L.push(`Agendados: ${o.f_ag}${o.meta ? ` de ${o.meta}` : ""}${pessoas.length ? ` · ${pessoas.map((p) => `${p} ${agendouPorPessoa(o, p)}`).join(" | ")}` : ""}`);
  if (o.pendentes.length) {
    L.push("");
    L.push("*Pendentes:*");
    for (const p of o.pendentes) L.push(`• ${p.nome} · ${p.temp} · ${p.etapa} → ${p.prox || "definir"} (${p.dono || "sem dono"}${p.prazo ? `, ${p.prazo}` : ""})`);
  }
  if (o.gargalo.trim()) {
    L.push("");
    L.push(`*Gargalo:* ${o.gargalo.trim()}`);
  }
  if (o.acoes.trim()) {
    L.push("");
    L.push("*Ações para amanhã:*");
    L.push(o.acoes.trim());
  }
  return L.join("\n");
}

export interface Agregado {
  soma: DiaLancado;
  c: Metricas;
  rituais: Array<{ ritual: Ritual; feitos: number; dias: number }>;
}

export function agregarPeriodo(dias: DiaLancado[], config: Pick<Config, "equipe" | "coordenador" | "rituais">): Agregado {
  const soma = diaVazio(dias[0]?.engagement_id ?? "", dias[dias.length - 1]?.data ?? "");
  soma.responsavel = "";
  soma.meta = 0;
  const porRitual = new Map<string, { ritual: Ritual; feitos: number; dias: number }>();
  for (const r of config.rituais) porRitual.set(r.id, { ritual: r, feitos: 0, dias: 0 });
  let ritD = 0;
  let ritN = 0;
  for (const o of dias) {
    for (const k of CAMPOS_NUMERICOS) soma[k] = (soma[k] as number) + (Number(o[k]) || 0);
    soma.amostras = soma.amostras.concat(o.amostras ?? []);
    for (const m of MOTIVOS) soma.perdas[m] = (soma.perdas[m] || 0) + (o.perdas?.[m] || 0);
    for (const [nome, p] of Object.entries(o.pessoas ?? {})) {
      const atual = soma.pessoas[nome] ?? { leads: 0, ag: 0 };
      soma.pessoas[nome] = { leads: atual.leads + (p.leads || 0), ag: atual.ag + (p.ag || 0) };
    }
    for (const r of rituaisDoDia(config.rituais, o.data)) {
      const x = porRitual.get(r.id);
      if (!x) continue;
      x.dias += 1;
      ritN += 1;
      if (o.rituais[r.id]) {
        x.feitos += 1;
        ritD += 1;
      }
    }
  }
  const c = calcularDia(soma, []);
  c.rit = ritN ? pct(ritD, ritN) : null;
  c.ritD = ritD;
  c.ritN = ritN;
  return { soma, c, rituais: [...porRitual.values()].filter((r) => r.dias > 0) };
}

export interface LeituraDaSemana {
  avancou: string[];
  atencao: string[];
  recomendacoes: string[];
}

export function leituraDaSemana(dias: DiaLancado[], agg: Agregado, config: Pick<Config, "equipe" | "coordenador" | "rituais">): LeituraDaSemana {
  const c = agg.c;
  const avancou: string[] = [];
  const atencao: string[] = [];
  const R: string[] = [];
  for (const ind of INDICADORES) {
    const v = valorDoIndicador(c, ind.id);
    const e = estadoDoIndicador(ind, v);
    if (e === "good") avancou.push(`${ind.rotulo} em ${formatarValor(ind, v)}`);
    if (e === "bad" || e === "warn") atencao.push(`${ind.rotulo} em ${formatarValor(ind, v)} (meta ${ind.meta})`);
  }
  if (dias.length >= 2) {
    const primeiro = calcularDia(dias[0], config.rituais);
    const ultimo = calcularDia(dias[dias.length - 1], config.rituais);
    if (primeiro.sla != null && ultimo.sla != null) {
      const d = ultimo.sla - primeiro.sla;
      (d >= 0 ? avancou : atencao).push(`Pessoa assumindo em até 3 min foi de ${primeiro.sla}% no primeiro dia para ${ultimo.sla}% no último (${d >= 0 ? "+" : ""}${d} pontos)`);
    }
    if (primeiro.agend != null && ultimo.agend != null) {
      const d = ultimo.agend - primeiro.agend;
      (d >= 0 ? avancou : atencao).push(`Taxa de agendamento foi de ${primeiro.agend}% para ${ultimo.agend}% (${d >= 0 ? "+" : ""}${d} pontos)`);
    }
  }
  const estado = (id: string) => estadoDoIndicador(INDICADORES.find((i) => i.id === id)!, valorDoIndicador(c, id));
  const escada = config.equipe.slice(0, 3);
  if (estado("sla") !== "good" && estado("sla") !== "") {
    R.push(escada.length
      ? `Reforçar a escada de atendimento (${escada.map((n, i) => `${n} até ${[3, 4, 5][i]} min`).join(", ")}) e o almoço escalonado até a pessoa assumir em 3 min em mais de 90% dos leads.`
      : "Cadastrar a equipe em Configurar e reforçar a escada de atendimento até a pessoa assumir em 3 min em mais de 90% dos leads.");
  }
  if (estado("quentes") !== "good" && estado("quentes") !== "") R.push("Quente sem resposta em 30 min vira ligação, sem exceção. Revisar os quentes não agendados no fechamento.");
  if ((estado("d1") !== "good" && estado("d1") !== "") || (estado("comp") !== "good" && estado("comp") !== "")) R.push("Blindar o bloco de confirmações das 14h às 15h e a ligação das 16h30 para quem não confirmou.");
  const topo = MOTIVOS.map((m) => [m, agg.soma.perdas[m] || 0] as [string, number]).sort((a, b) => b[1] - a[1])[0];
  if (topo && topo[1]) R.push(`Principal motivo de perda foi ${topo[0].toLowerCase()} (${topo[1]}). Revisar o script dessa objeção na reunião de sexta.`);
  const piores = agg.rituais
    .map((r) => ({ nome: r.ritual.nome, p: Math.round((r.feitos / r.dias) * 100) }))
    .filter((r) => r.p < 100)
    .sort((a, b) => a.p - b.p)
    .slice(0, 2);
  if (piores.length) R.push(`Rituais menos cumpridos: ${piores.map((r) => `${r.nome} (${r.p}%)`).join(" e ")}. Definir um dono substituto para cada um.`);
  if (!R.length) R.push("Manter o ritual e subir as metas da semana 2 em 5 pontos nos indicadores que ficaram verdes.");
  return { avancou, atencao, recomendacoes: R };
}

export function resumoDaSemana(dias: DiaLancado[], agg: Agregado, leitura: LeituraDaSemana, empresa?: string | null): string {
  const c = agg.c;
  const v = veredito(c, "semana");
  const L: string[] = [];
  L.push(`*RELATÓRIO 7 DIAS${empresa ? ` · ${empresa.toUpperCase()}` : ""}*`);
  L.push(`${fmtData(dias[0].data)} a ${fmtData(dias[dias.length - 1].data)} · ${dias.length} dias lançados`);
  L.push(`*${v.rotulo.toUpperCase()}* · ${v.naMeta}/${v.medidos} indicadores na meta`);
  L.push("");
  L.push(`Leads: ${c.total} · Agendados: ${agg.soma.f_ag} · Compareceram: ${agg.soma.compareceram} · Perdidos: ${agg.soma.f_perd}`);
  for (const ind of INDICADORES) {
    const linha = linhaDoIndicador(ind, valorDoIndicador(c, ind.id));
    if (linha) L.push(linha);
  }
  L.push("");
  L.push("*Avançou:*");
  for (const x of leitura.avancou) L.push(`• ${x}`);
  if (leitura.atencao.length) {
    L.push("");
    L.push("*Atenção:*");
    for (const x of leitura.atencao) L.push(`• ${x}`);
  }
  L.push("");
  L.push("*Semana 2:*");
  for (const x of leitura.recomendacoes) L.push(`• ${x}`);
  return L.join("\n");
}

export function linhasCsv(dias: DiaLancado[], config: Pick<Config, "equipe" | "coordenador" | "rituais" | "gestor">): Array<Array<string | number>> {
  const pessoas = pessoasDoProtocolo(config);
  const gestor = config.gestor.trim() || "gestão";
  const cabecalho: string[] = [
    "Data", "Dia da semana", "Responsável", "Leads WhatsApp", "Leads telefone", "Leads site", "Leads presencial", "Total de leads",
    "Pessoa assumiu em até 3 min", "% em até 3 min", "Tempo médio até a pessoa assumir (s)", "Chegaram à retaguarda (mais de 5 min)", "Ligações perdidas", "Ligações retornadas em 5 min",
    "Quentes", "Mornos", "Frios", "Quentes agendados", "Qualificados", "Horário ofertado", "Agendados", "Meta de agendamentos", "Taxa de agendamento %", "Perdidos",
    ...MOTIVOS.map((m) => `Perda: ${m}`),
    "Consultas de amanhã", "Confirmadas D-1", "Compareceram", "Faltaram", "Faltas reagendadas",
    ...pessoas.map((p) => `Agendou: ${p}`),
    ...pessoas.map((p) => `Leads atendidos: ${p}`),
    "Rituais cumpridos %", "Status do dia", "Pendentes", "Gargalo", "O que funcionou", "Ações para amanhã", "Ausências e quem cobriu", "Conversas auditadas", "Nota média", "Conferência", `Parecer (${gestor})`,
  ];
  const linhas: Array<Array<string | number>> = [cabecalho];
  for (const o of [...dias].sort((a, b) => a.data.localeCompare(b.data))) {
    const c = calcularDia(o, config.rituais);
    const v = veredito(c, "dia");
    linhas.push([
      o.data, nomeDoDiaDaSemana(o.data), o.responsavel, o.in_wpp, o.in_tel, o.in_site, o.in_out, c.total,
      o.sla_ok, c.sla ?? "", c.tpr ?? "", o.esp5, o.lig_p, o.lig_r,
      o.t_q, o.t_m, o.t_f, o.t_qa, o.f_qual, o.f_ofer, o.f_ag, o.meta, c.agend ?? "", o.f_perd,
      ...MOTIVOS.map((m) => o.perdas[m] || 0),
      o.amanha_total, o.amanha_confirmadas, o.compareceram, o.faltaram, o.faltas_reagendadas,
      ...pessoas.map((p) => agendouPorPessoa(o, p)),
      ...pessoas.map((p) => o.pessoas?.[p]?.leads ?? 0),
      c.rit ?? "", v.rotulo, o.pendentes.map((p) => `${p.nome} (${p.temp}, ${p.etapa}, ${p.dono})`).join(" | "),
      o.gargalo, o.funcionou, o.acoes, o.ausencias, o.aud_qtd, o.aud_nota || "", { ok: "Conferido", div: "Com divergência" }[o.conferido] ?? "Pendente", o.parecer,
    ]);
  }
  return linhas;
}

export function paraCsv(linhas: Array<Array<string | number>>): string {
  return "﻿" + linhas.map((r) => r.map((x) => {
    const s = String(x ?? "");
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, "\"\"")}"` : s;
  }).join(";")).join("\r\n");
}

export interface Nomes {
  p1: string;
  p2: string;
  p3: string;
  apoio: string;
  coord: string;
  gestor: string;
  empresa: string;
  equipe: string[];
  temEquipe: boolean;
}

export function nomesDe(config: Pick<Config, "equipe" | "coordenador" | "gestor">, empresa?: string | null): Nomes {
  const e = config.equipe.map((n) => n.trim()).filter(Boolean);
  const coord = config.coordenador.trim();
  return {
    p1: e[0] ?? "1ª pessoa da escada",
    p2: e[1] ?? "2ª pessoa da escada",
    p3: e[2] ?? "3ª pessoa da escada",
    apoio: e[3] ?? (coord || "retaguarda do telefone"),
    coord: coord || "Coordenação",
    gestor: config.gestor.trim() || "Gestão",
    empresa: empresa?.trim() || "a empresa",
    equipe: e,
    temEquipe: e.length > 0,
  };
}

export function texto(t: string, n: Nomes): string {
  return t
    .replace(/\{p1\}/g, n.p1)
    .replace(/\{p2\}/g, n.p2)
    .replace(/\{p3\}/g, n.p3)
    .replace(/\{apoio\}/g, n.apoio)
    .replace(/\{coord\}/g, n.coord)
    .replace(/\{gestor\}/g, n.gestor)
    .replace(/\{empresa\}/g, n.empresa);
}

export const DIAGNOSTICO: Array<{ k: string; titulo: string; texto: string }> = [
  { k: "2h", titulo: "Espera comum", texto: "Quem chama com uma necessidade fecha com o primeiro que responder. Depois de 5 minutos a chance de agendar cai muito." },
  { k: "0", titulo: "Donos por lead", texto: "Ninguém é responsável por uma conversa do início ao agendamento." },
  { k: "IA", titulo: "Sem calibragem", texto: "Resposta genérica, sem nome, sem passagem para uma pessoa." },
  { k: "?", titulo: "Sem temperatura", texto: "Quem quer marcar hoje recebe o mesmo tratamento de quem só perguntou o endereço." },
];

export const REGRAS: Array<{ titulo: string; texto: string }> = [
  { titulo: "Lead sem dono não existe", texto: "Quem assume a conversa depois da IA vira dono do lead, coloca a etiqueta com o próprio nome e só solta com o cliente agendado." },
  { titulo: "90 segundos, sempre", texto: "A IA responde na hora. {p1} tem dos 90 s até 3 min para assumir. Se não der, {p2} entra aos 3 min e {p3} aos 4. Nenhum lead passa de 5 min sem {coord}. Telefone atende até o 3º toque." },
  { titulo: "A IA abre, a pessoa fecha", texto: "A IA atua nos primeiros 60 a 90 s e atende sozinha na primeira hora e fora do horário. Quem agenda é sempre uma pessoa. A IA nunca fala preço, diagnóstico ou \"aguarde\"." },
  { titulo: "Todo lead tem temperatura", texto: "Uma pergunta resolve: \"Quer que eu já veja um horário para você?\" Sim é quente, talvez é morno, não é frio." },
  { titulo: "Sempre duas opções de horário", texto: "Nunca \"qual horário fica bom?\". Sempre \"quinta 8h40 ou sexta 15h20?\". Quem escolhe entre dois agenda." },
  { titulo: "O número do dia é reportado", texto: "Às 18h30 {coord} registra o reporte e {gestor} revisa lead a lead. O que não é medido volta a ficar solto." },
];

export const METAS_SEMANA_1: Array<{ indicador: string; como: string; meta: string }> = [
  { indicador: "Pessoa assumiu em até 3 min", como: "Leads assumidos por {p1} em até 3 min ÷ total de leads do dia", meta: "≥ 90%" },
  { indicador: "Leads que chegaram a {coord}", como: "Leads sem resposta humana aos 5 min", meta: "0" },
  { indicador: "Tempo até a pessoa assumir", como: "Média do dia, amostra de 10 conversas cronometradas por {coord}", meta: "≤ 2 min" },
  { indicador: "Leads classificados", como: "Leads com etiqueta Quente, Morno ou Frio ÷ total", meta: "100%" },
  { indicador: "Ligações perdidas retornadas", como: "Retornadas em até 5 min ÷ perdidas", meta: "100%" },
  { indicador: "Taxa de agendamento", como: "Agendados ÷ total de leads do dia", meta: "≥ 40%" },
  { indicador: "Agendamento dos quentes", como: "Quentes agendados ÷ quentes", meta: "≥ 70%" },
  { indicador: "Confirmação D-1", como: "Atendimentos de amanhã confirmados até 17h", meta: "100% contatados" },
  { indicador: "Comparecimento", como: "Compareceram ÷ (compareceram + faltas)", meta: "≥ 90%" },
];

export const ESCADA: Array<{ quem: string; canal: string; quando: string; faz: string }> = [
  { quem: "IA", canal: "WhatsApp", quando: "0 a 90 s", faz: "Abre toda conversa, coleta nome, motivo e condição de pagamento e passa para {p1}. Na primeira hora e fora do horário atende sozinha." },
  { quem: "{p1}", canal: "Telefone e WhatsApp", quando: "90 s a 3 min", faz: "Dono do atendimento. Assume a conversa que a IA abriu e atende o telefone." },
  { quem: "{p2}", canal: "WhatsApp", quando: "3 a 4 min", faz: "Se {p1} não respondeu em 3 min, {p2} assume. Também faz a cadência dos mornos." },
  { quem: "{p3}", canal: "WhatsApp", quando: "4 a 5 min", faz: "Retaguarda: se ninguém respondeu em 4 min, {p3} assume. Segue com o presencial e as confirmações D-1." },
  { quem: "{apoio}", canal: "Telefone", quando: "quando {p1} não atende", faz: "Retaguarda do telefone. Retorna ligações perdidas e liga para quentes parados." },
  { quem: "{coord}", canal: "Todos", quando: "depois de 5 min", faz: "Coordenador e retaguarda final: assume tudo que ninguém respondeu." },
];

export const PAINEIS_DE_PESSOAS: Array<{ quem: string; papel: string; itens: string[] }> = [
  { quem: "{p1}", papel: "Telefone e WhatsApp · dono do atendimento", itens: ["Assume no WhatsApp toda conversa que a IA abriu: tem dos 90 s até 3 min para responder", "Atende o telefone até o 3º toque", "Qualifica, classifica e oferece 2 horários", "Na abertura: responde a fila da noite", "Depois da primeira hora: responde tudo que a IA atendeu sozinha", "Almoço no 1º turno: {apoio} no telefone, {p2} no WhatsApp"] },
  { quem: "{p2}", papel: "WhatsApp · segunda da escada", itens: ["Assume todo lead sem resposta de {p1} aos 3 min, com prazo até 4 min", "Faz a cadência dos mornos: 2 h, 24 h e 72 h", "Cobre o WhatsApp no almoço de {p1}", "Almoço no 2º turno"] },
  { quem: "{p3}", papel: "Recepção · retaguarda do WhatsApp", itens: ["Assume todo lead sem resposta aos 4 min, com prazo até 5 min", "Presencial: check-in e agendar retorno antes de o cliente sair", "Confirmações D-1 das 14h às 15h", "Almoço no 3º turno"] },
  { quem: "{apoio}", papel: "Recepção · retaguarda do telefone", itens: ["Atende o telefone quando {p1} está em outra ligação ou atendimento", "Retorna toda ligação perdida em até 5 min", "Liga para quente parado há 30 min no WhatsApp", "15h30 ronda dos quentes e 16h30 ligações de quem não confirmou o D-1", "Almoço no 4º turno"] },
  { quem: "{gestor}", papel: "Gestão · dona do resultado", itens: ["Responde pelas metas e pelo processo", "Aprova scripts e a calibragem da IA", "Audita 10 conversas por dia na semana 1", "Conduz o fechamento das 18h30 com {coord} e a reunião de sexta com a equipe", "Decide exceções: desconto, encaixe, reclamação"] },
  { quem: "{coord}", papel: "Coordenação · retaguarda final", itens: ["Coordena a escada inteira. Sempre que alguém da equipe não atende ou não responde, a responsabilidade final é de {coord}. Quadro completo abaixo."] },
];

export const RESPONSABILIDADES_DA_COORDENACAO: Array<{ titulo: string; itens: string[] }> = [
  { titulo: "1. Retaguarda final", itens: ["Assume todo lead de WhatsApp sem resposta humana aos 5 min", "Atende o telefone quando {p1} e {apoio} não conseguem", "Registra cada lead que chegou até a retaguarda, com a causa"] },
  { titulo: "2. Escada funcionando", itens: ["Ronda da fila a cada 15 min", "Confere que a IA está ligada na abertura e devolvendo para a equipe depois da primeira hora", "Garante o almoço escalonado: nunca telefone ou WhatsApp sem alguém", "Cobre qualquer falta ou atraso no mesmo minuto"] },
  { titulo: "3. Leads que exigem a coordenação", itens: ["Serviços de alto valor, pacotes e casos especiais", "Quente travado há mais de 30 min"] },
  { titulo: "4. Medição e controle", itens: ["Cronometra 1 conversa por hora durante o expediente (10 por dia)", "Às 17h confere etiquetas de dono, temperatura e etapa", "Mantém etiquetas, IA e scripts atualizados com o que {gestor} aprovar"] },
  { titulo: "5. Rituais", itens: ["12h45 check de meio-dia no grupo de liderança", "18h10 coleta dos números da equipe", "18h15 Reporte Diário, enviado até 18h25", "18h30 fechamento com {gestor}", "Sexta 18h reunião da equipe, com {gestor}"] },
  { titulo: "6. Equipe", itens: ["Corrige desvio na hora, em conversa curta e reservada", "Leva a {gestor} o que se repetir por 2 dias"] },
];

export const DECIDE_SOZINHO = "assumir ou redistribuir um lead, chamar alguém da escada, fazer encaixe dentro da agenda disponível, cobrir um posto.";
export const LEVA_PARA_GESTAO = "desconto, reclamação de cliente, mudança de script ou da IA, falta ou atraso recorrente de alguém da equipe.";
export const RESPONDE_PELAS_METAS = "90% dos leads com uma pessoa assumindo em até 3 min · nenhum lead sem resposta humana depois de 5 min · 100% das ligações perdidas retornadas em até 5 min · Reporte Diário entregue até 18h25, todos os dias.";

export const AGENDA_DA_COORDENACAO: Array<{ hora: string; faz: string }> = [
  { hora: "Abertura", faz: "Confere que {p1} respondeu a fila da noite na primeira meia hora" },
  { hora: "Primeira hora", faz: "Confere que a IA está no automático enquanto a equipe atende os primeiros do dia" },
  { hora: "Depois da 1ª hora", faz: "Confere que {p1} assumiu tudo que a IA atendeu. Manda no grupo os pendentes de ontem e a meta do dia" },
  { hora: "Expediente", faz: "Ronda da fila a cada 15 min, 1 conversa cronometrada por hora, assume o que passar de 5 min" },
  { hora: "11h às 15h", faz: "Acompanha o almoço escalonado: {p1} 11h, {p2} 12h, {p3} 13h, {apoio} 14h" },
  { hora: "12h45", faz: "Envia o check de meio-dia no grupo de liderança" },
  { hora: "15h30", faz: "Ronda dos quentes com {apoio}: todo quente do dia sem agendamento recebe ligação" },
  { hora: "17h00", faz: "Confere etiquetas de dono, temperatura e etapa em todas as conversas do dia" },
  { hora: "18h10", faz: "Recebe os números de {p1}, {p2}, {p3} e {apoio}" },
  { hora: "18h15", faz: "Preenche o Reporte Diário e envia a {gestor} até 18h25" },
  { hora: "18h30", faz: "Fechamento lead a lead com {gestor} (15 min)" },
  { hora: "Sexta 18h", faz: "Reunião semanal da equipe com {gestor}" },
];

export type Raci = "E" | "R" | "A" | "I";
export const PAPEIS_RACI: Array<{ id: keyof Pick<Nomes, "gestor" | "coord" | "p1" | "p2" | "p3" | "apoio">; rotulo: string }> = [
  { id: "gestor", rotulo: "{gestor}" },
  { id: "coord", rotulo: "{coord}" },
  { id: "p1", rotulo: "{p1}" },
  { id: "p2", rotulo: "{p2}" },
  { id: "p3", rotulo: "{p3}" },
  { id: "apoio", rotulo: "{apoio}" },
];
export const MATRIZ_RACI: Array<{ atividade: string; papeis: Raci[] }> = [
  { atividade: "Primeira resposta no WhatsApp (IA até 90 s)", papeis: ["I", "R", "A", "I", "I", "I"] },
  { atividade: "Pessoa assumir o WhatsApp", papeis: ["I", "R", "E", "E", "E", "I"] },
  { atividade: "Atender telefone até o 3º toque", papeis: ["I", "R", "E", "I", "I", "E"] },
  { atividade: "Retornar ligação perdida em 5 min", papeis: ["I", "R", "A", "I", "I", "E"] },
  { atividade: "Classificar quente, morno ou frio", papeis: ["I", "R", "E", "E", "E", "E"] },
  { atividade: "Follow-up de mornos", papeis: ["I", "R", "I", "E", "I", "I"] },
  { atividade: "Ligação para quentes parados", papeis: ["I", "R", "I", "I", "I", "E"] },
  { atividade: "Leads de alto valor", papeis: ["A", "R", "A", "A", "I", "I"] },
  { atividade: "Confirmação D-1 e agendar na saída", papeis: ["I", "A", "I", "I", "R", "A"] },
  { atividade: "Calibrar IA e scripts", papeis: ["R", "E", "A", "A", "A", "A"] },
  { atividade: "Reporte diário", papeis: ["R", "E", "A", "A", "A", "A"] },
  { atividade: "Auditoria de conversas", papeis: ["R", "A", "I", "I", "I", "I"] },
];

export const CHECKLIST_AUDITORIA = [
  "{p1} (ou a escada) assumiu em até 3 min?",
  "Chamou o cliente pelo nome?",
  "Perguntou o motivo antes de falar de agenda?",
  "Coletou a condição de pagamento?",
  "Ofereceu 2 horários concretos?",
  "Etiqueta de temperatura e de dono aplicada?",
  "Mensagens curtas, uma pergunta por vez?",
  "Saiu com próximo passo e prazo definidos?",
];

export const LINHA_DO_TEMPO: Array<{ t: string; quem: string; faz: string; alerta?: boolean }> = [
  { t: "0–90 s", quem: "IA", faz: "Boas-vindas, nome, motivo e condição de pagamento. Avisa que a recepção já continua." },
  { t: "90 s–3 min", quem: "{p1}", faz: "Assume a conversa, chama pelo nome, aplica a própria etiqueta e segue a qualificação." },
  { t: "3–4 min", quem: "{p2}", faz: "{p1} não respondeu em 3 min: {p2} assume e troca a etiqueta de dono.", alerta: true },
  { t: "4–5 min", quem: "{p3}", faz: "Ninguém respondeu em 4 min: {p3} assume.", alerta: true },
  { t: "5 min", quem: "{coord}", faz: "Retaguarda final: assume e registra o caso para o fechamento das 18h30.", alerta: true },
];

export const PAINEIS_DO_FLUXO: Array<{ posto: string; titulo: string; itens: string[] }> = [
  { posto: "WHATSAPP", titulo: "Dentro da conversa", itens: ["**0 a 90 s:** a IA responde e coleta nome, motivo e condição de pagamento", "**90 s a 3 min:** {p1} assume. Aos 3 min entra {p2}, aos 4 min {p3}, aos 5 min {coord}", "**Até 10 min:** qualificação completa (motivo, há quanto tempo, pagamento, período)", "**Na hora de qualificar:** etiqueta quente, morno ou frio", "**Quente sem resposta 30 min:** {apoio} liga"] },
  { posto: "TELEFONE", titulo: "Ligação", itens: ["**{p1}** atende até o 3º toque, com o nome da empresa e o próprio nome", "**{p1} em outra ligação ou atendimento:** {apoio} atende", "**Nenhum dos dois:** {coord} atende", "**Ligação perdida:** {apoio} retorna em até 5 min; sem resposta, manda WhatsApp na hora", "**Ao final:** confirmação por WhatsApp, para o lead existir lá também"] },
  { posto: "PRIMEIRA HORA", titulo: "Abertura: IA no automático", itens: ["A equipe está com os primeiros atendimentos do dia", "A IA atende sozinha: faz a triagem completa e avisa que a recepção continua em seguida", "**Depois da primeira hora:** {p1} assume todas essas conversas, quentes primeiro"] },
  { posto: "FORA DO HORÁRIO", titulo: "Noite e fim de semana", itens: ["A IA faz a triagem completa: nome, motivo, pagamento e período", "Promete o retorno de uma pessoa na abertura do próximo dia útil", "**Na abertura:** {p1} responde a fila da noite, quentes primeiro", "**Formulário do site:** entra na mesma fila do WhatsApp"] },
];

export const ETIQUETAS_DO_WHATSAPP: Array<{ grupo: string; etiquetas: string }> = [
  { grupo: "Dono", etiquetas: "IA · {p1} · {p2} · {p3} · {apoio} · {coord}" },
  { grupo: "Temperatura", etiquetas: "Quente · Morno · Frio" },
  { grupo: "Etapa", etiquetas: "1 Novo · 2 Em atendimento · 3 Qualificado · 4 Horário ofertado · 5 Agendado · 6 Confirmado · 7 Compareceu · Perdido" },
  { grupo: "Tipo", etiquetas: "Um por serviço da empresa (ex.: avaliação · retorno · pacote · exame/serviço · pós-atendimento)" },
];

export const PROMPT_IA = `Você é a assistente de atendimento da recepção de {empresa}.

SEU PAPEL: responder na hora, coletar os dados básicos e passar a conversa para a recepção.

HORÁRIO NORMAL · você atua nos primeiros 60 a 90 segundos:
1. Responda na hora, em uma mensagem curta: "Olá! Que bom ter você aqui na {empresa}. Me diz seu nome e o que você está buscando hoje?"
2. Depois, pergunte: "É pelo convênio ou particular? Se for convênio, qual?"
3. Encerre: "Obrigada, [nome]! {p1}, da nossa recepção, já continua com você por aqui."
4. Pare de responder. Uma pessoa assume.

PRIMEIRA HORA e FORA DO HORÁRIO (noite e fim de semana) · você atende sozinha:
1. Pergunte, uma por mensagem: nome; o que está sentindo ou qual serviço procura; há quanto tempo; convênio ou particular; manhã ou tarde.
2. Na primeira hora, encerre: "Perfeito, [nome]! Registrei tudo. Em seguida a nossa recepção continua com você por aqui para passar os horários."
3. Fora do horário, encerre: "Perfeito, [nome]! Registrei tudo. Uma pessoa da nossa recepção te chama na abertura do próximo dia útil para passar os horários."

NUNCA:
- informe preço, valores ou cobertura de convênio
- dê opinião sobre diagnóstico, exame ou tratamento
- escreva "aguarde", "em breve" ou "nossa equipe entrará em contato" sem prazo
- mande mais de 3 linhas por mensagem
- continue a conversa depois que uma pessoa assumir

Se a pessoa relatar urgência, responda: "Entendi, [nome]. Vou te passar agora mesmo para a recepção." e sinalize URGENTE.`;

export interface CartaoDeTemperatura {
  id: "quente" | "morno" | "frio";
  rotulo: string;
  tom: Tom;
  frase: string;
  descricao: string;
  fazer: string;
  emUmaFrase: string;
  proximoPasso: string;
  mudaQuando: string;
}

export const TEMPERATURAS: CartaoDeTemperatura[] = [
  { id: "quente", rotulo: "Quente", tom: "perigo", frase: "\"Sim, quero marcar.\"", descricao: "Quer ser atendido agora. Também é quente quem chega com urgência, indicação, pedido em mão ou pós-atendimento.", fazer: "oferecer 2 horários e agendar na conversa. Parou de responder por 30 min: {apoio} liga.", emUmaFrase: "Quer marcar agora", proximoPasso: "Agendar na conversa ou por ligação", mudaQuando: "Agendou → etapa 5. Esfriou 24 h → Morno" },
  { id: "morno", rotulo: "Morno", tom: "alerta", frase: "\"Talvez. Vou ver e te falo.\"", descricao: "Tem interesse, mas ainda não decidiu. Perguntou preço ou convênio, quer pensar, quer ver a agenda.", fazer: "tirar a dúvida, deixar 1 horário pré-reservado. {p2} manda mensagem em 2 h, 24 h e 72 h.", emUmaFrase: "Quer, mas ainda não decidiu", proximoPasso: "Follow-up em 2 h, 24 h e 72 h", mudaQuando: "Pediu horário → Quente. 72 h sem resposta → Frio" },
  { id: "frio", rotulo: "Frio", tom: "info", frase: "\"Não, só queria saber.\" Ou não respondeu.", descricao: "Só pediu informação, recusou, ou parou de responder depois das mensagens de follow-up.", fazer: "mensagem de porta aberta em 7 e 30 dias. Registrar o motivo da perda.", emUmaFrase: "Só informação ou sumiu", proximoPasso: "Porta aberta em 7 e 30 dias", mudaQuando: "Voltou a responder → perguntar de novo" },
];

export const ETAPAS_DETALHE: Array<{ etapa: string; entra: string; sai: string; tempo: string; dono: string }> = [
  { etapa: "1 Novo", entra: "Mensagem, ligação ou formulário chegou", sai: "Uma pessoa assumiu depois da IA", tempo: "3 min", dono: "IA → {p1}" },
  { etapa: "2 Em atendimento", entra: "Humano respondeu", sai: "Tem nome, motivo e há quanto tempo, convênio ou particular, período preferido", tempo: "10 min", dono: "Dono do lead" },
  { etapa: "3 Qualificado", entra: "4 dados coletados e etiqueta de temperatura", sai: "2 horários enviados", tempo: "2 min", dono: "Dono do lead" },
  { etapa: "4 Horário ofertado", entra: "2 opções enviadas", sai: "Escolheu horário (→ 5) ou cadência terminou (→ Perdido)", tempo: "Quente 30 min · Morno 72 h", dono: "Dono / {p2}" },
  { etapa: "5 Agendado", entra: "Horário reservado na agenda e mensagem de confirmação enviada com endereço e preparo", sai: "Cliente confirmou no D-1", tempo: "D-1 17h", dono: "{p3}" },
  { etapa: "6 Confirmado", entra: "Respondeu \"1\" ou confirmou por ligação", sai: "Compareceu ou faltou", tempo: "Dia do atendimento", dono: "{p3}" },
  { etapa: "7 Compareceu", entra: "Fez check-in", sai: "Saiu com retorno, próxima etapa ou serviço agendado, quando indicado", tempo: "Na saída", dono: "{p3}" },
  { etapa: "Perdido", entra: "Recusou, sem resposta na cadência ou fora de perfil", sai: "Motivo registrado e etiqueta Frio", tempo: "Na hora", dono: "Dono do lead" },
];

export type CategoriaScript = "wpp" | "tel" | "obj" | "fu";
export const CATEGORIAS_SCRIPT: Array<{ id: CategoriaScript; rotulo: string; filtro: string }> = [
  { id: "wpp", rotulo: "WhatsApp", filtro: "WhatsApp" },
  { id: "tel", rotulo: "Telefone", filtro: "Telefone" },
  { id: "obj", rotulo: "Objeção", filtro: "Objeções" },
  { id: "fu", rotulo: "Follow-up", filtro: "Follow-up e D-1" },
];

export interface Script {
  c: CategoriaScript;
  t: string;
  w: string;
  m: string;
  n?: string;
}

export const SCRIPTS: Script[] = [
  { c: "wpp", t: "Pessoa assumindo depois da IA (a partir de 90 s)", w: "{p1}", m: "Oi, [nome]! Aqui é {p1}, da recepção de {empresa}. Já estou com você por aqui.\nMe conta: o que está te incomodando e há quanto tempo?", n: "Se a IA não pegou o nome: \"Oi! Aqui é {p1}, da recepção de {empresa}. Com quem eu falo?\"" },
  { c: "wpp", t: "Abertura para formulário do site", w: "{p1}", m: "Oi, [nome]! Aqui é {p1}, de {empresa}. Recebi seu pedido de pré-agendamento pelo site agora há pouco.\nPara eu encontrar o melhor horário: é para [serviço A] ou para [serviço B]?", n: "Se ninguém responder em 30 min, {apoio} liga." },
  { c: "wpp", t: "Qualificação (uma pergunta por mensagem)", w: "Dono do lead", m: "1. Entendi, [nome]. E isso começou há quanto tempo?\n2. Você já tem pedido ou indicação, ou seria a primeira avaliação?\n3. Vai ser pelo convênio ou particular? Se for convênio, qual?\n4. Para você é melhor de manhã ou à tarde?", n: "Com as respostas, faça a pergunta-chave: \"Quer que eu já veja um horário para você?\" e aplique a etiqueta quente, morno ou frio." },
  { c: "wpp", t: "Oferta com duas opções", w: "Dono do lead", m: "Perfeito, [nome]! Para [motivo], quem atende é [profissional], especialista em [área].\nTenho [quinta, 30/10, às 8h40] ou [sexta, 31/10, às 15h20]. Qual fica melhor para você?", n: "Nunca perguntar \"qual horário fica bom?\". Sempre dois horários concretos." },
  { c: "wpp", t: "Fechamento do agendamento", w: "Dono do lead", m: "Prontinho, [nome]! Seu atendimento está agendado:\n[Quinta, 30/10, às 8h40] com [profissional]\n[Endereço completo]\nChegue 15 min antes com documento com foto, carteirinha do convênio e pedido ou exames, se tiver.\nUm dia antes eu te mando uma mensagem para confirmar.", n: "Trocar etiqueta para 5 Agendado." },
  { c: "wpp", t: "Atendimento para dependente (responsável)", w: "Dono do lead", m: "Oi, [nome]! Aqui é {p1}, de {empresa}. Vamos cuidar de [nome do dependente] com todo carinho.\nQual a idade e o que vocês perceberam? Foi alguém que indicou a avaliação?", n: "Dependente com indicação entra como Quente." },
  { c: "tel", t: "Atender o telefone", w: "{p1} ou {apoio}", m: "{empresa}, [bom dia]! Aqui é {p1}. Com quem eu falo?\n[Nome], como posso te ajudar?", n: "Atender até o 3º toque. {p1} em outra ligação: {apoio} atende. Seguir a qualificação e oferecer 2 horários." },
  { c: "tel", t: "Encerrar ligação levando para o WhatsApp", w: "{p1} ou {apoio}", m: "[Nome], vou te mandar agora no WhatsApp deste número a confirmação com o endereço e o que levar. Pode ser?", n: "Todo lead de telefone precisa existir no WhatsApp com etiquetas." },
  { c: "tel", t: "Retorno de ligação perdida (até 5 min)", w: "{apoio}", m: "Ligação: \"Oi, aqui é {apoio}, de {empresa}. Recebemos uma ligação deste número agora há pouco e não conseguimos atender. Como posso te ajudar?\"\nSe não atender, WhatsApp na hora: \"Oi! Aqui é {apoio}, de {empresa}. Vi que você ligou agora há pouco e não conseguimos atender. Me diz como posso te ajudar por aqui?\"" },
  { c: "tel", t: "Ligação para quente parado há 30 min", w: "{apoio}", m: "Oi, [nome]! Aqui é {apoio}, de {empresa}. Você estava falando com a gente pelo WhatsApp sobre [motivo]. Ainda tenho aquele horário de [quinta às 8h40]. Quer que eu já deixe reservado para você?" },
  { c: "obj", t: "Convênio não atendido", w: "Dono do lead", m: "[Nome], esse convênio a gente não atende. O atendimento particular com [profissional] é R$ [valor], e emitimos o recibo para você pedir reembolso ao seu plano, se ele tiver essa opção.\nQuer que eu veja um horário para você?", n: "{gestor} define e informa o valor e as condições de pagamento no Dia 1." },
  { c: "obj", t: "\"Está caro\"", w: "Dono do lead", m: "Entendo, [nome]. No primeiro atendimento [profissional] faz a avaliação completa e já define o caminho, para você não ficar rodando de profissional em profissional.\nMuitos clientes também pedem reembolso ao plano com o nosso recibo. Quer que eu reserve o horário de [quinta]?", n: "Desconto só com autorização de {gestor}." },
  { c: "obj", t: "\"Vou pensar\" ou \"vou ver a agenda\"", w: "Dono do lead", m: "Claro, [nome]! Para você não perder o horário, posso deixar [quinta às 8h40] pré-reservado até amanhã às 12h? Se não der, eu libero sem problema.", n: "Etiqueta Morno e início da cadência de follow-up." },
  { c: "obj", t: "\"Só queria saber o preço\"", w: "Dono do lead", m: "O atendimento particular é R$ [valor], [nome]. E o que está te levando a procurar a gente agora? Assim já te indico a opção certa.", n: "Responder o preço e devolver uma pergunta. Nunca só o número." },
  { c: "fu", t: "Follow-up morno · 2 horas", w: "{p2}", m: "Oi, [nome]! Consegui segurar aquele horário de [quinta às 8h40] até hoje às 18h. Quer que eu confirme para você?" },
  { c: "fu", t: "Follow-up morno · 24 horas", w: "{p2}", m: "Bom dia, [nome]! Abriu um horário [amanhã às 10h] com [profissional]. Ainda faz sentido para você?" },
  { c: "fu", t: "Follow-up morno · 72 horas", w: "{p2}", m: "Oi, [nome], passando para saber como está [o motivo]. Se quiser, ainda consigo te encaixar esta semana. É só me responder por aqui.", n: "Sem resposta depois desta mensagem: etiqueta Frio e motivo \"sem resposta\"." },
  { c: "fu", t: "Porta aberta para frio · 7 e 30 dias", w: "{p2}", m: "Oi, [nome]! Aqui é {p2}, de {empresa}. Se [o motivo] voltar a te atrapalhar, estamos por aqui. Esta semana tenho horários com [profissional]." },
  { c: "fu", t: "Confirmação D-1 (14h às 15h)", w: "{p3}", m: "Oi, [nome]! Aqui é {p3}, de {empresa}. Passando para confirmar seu atendimento amanhã, [quinta, 30/10], às [8h40], com [profissional].\nResponda 1 para confirmar ou 2 se precisar remarcar.", n: "Sem resposta até 16h30: {apoio} liga." },
  { c: "fu", t: "Recuperar falta (mesmo dia)", w: "{p3}", m: "Oi, [nome]! Sentimos sua falta hoje no atendimento com [profissional]. Está tudo bem?\nSe quiser, tenho [segunda às 9h] ou [terça às 16h] para remarcar." },
  { c: "fu", t: "Na saída do cliente (presencial)", w: "{p3}", m: "[Nome], ficou indicado [próxima etapa / retorno em 30 dias]. Já deixo marcado? Tenho [terça às 7h30] ou [quarta às 18h].", n: "Agendar antes de o cliente sair. Cliente que sai sem data dificilmente volta." },
];

export const PLANO_7_DIAS: Array<{ titulo: string; tarefas: Array<[string, string]>; pronto: string }> = [
  { titulo: "Arrumar a casa", tarefas: [["{gestor}", "Reunião de lançamento de 60 min com a equipe: diagnóstico, as 6 regras, postos e metas"], ["{gestor}", "Definir e informar valor particular, formas de pagamento e regra de desconto"], ["{coord}", "Criar no WhatsApp as etiquetas de dono, temperatura, etapa e tipo"], ["{coord}", "Trocar as instruções da IA pelas novas: 60 a 90 s no horário normal, atendimento sozinha na primeira hora e fora do horário"], ["{p1} + {p2}", "Mutirão da fila parada: todas as conversas sem resposta dos últimos 7 dias recebem etiqueta e contato"], ["{coord}", "Publicar a escada de atendimento (IA, {p1}, {p2}, {p3}, {apoio} e {coord}) e o almoço escalonado"]], pronto: "zero conversa sem etiqueta de dono; IA respondendo só a triagem." },
  { titulo: "Ligar o relógio de 90 s", tarefas: [["{gestor}", "Roleplay de 30 min antes de abrir: abertura, qualificação, oferta com 2 horários"], ["Todos", "Primeiro dia com a escada valendo: IA, {p1} aos 90 s, {p2} aos 3 min, {p3} aos 4 min, {coord} aos 5 min"], ["{coord}", "Cronometrar 10 conversas (uma por hora) e anotar o tempo de 1ª resposta"], ["{coord}", "Primeiro Reporte do dia às 18h15"], ["{gestor}", "Primeiro fechamento lead a lead às 18h30"]], pronto: "reporte salvo; tempo médio medido; lista de pendentes revisada." },
  { titulo: "Telefone sem buraco", tarefas: [["{p1} + {apoio}", "Regra dos 3 toques; {apoio} retorna toda ligação perdida em até 5 min"], ["{coord}", "Puxar no aparelho ou na operadora a lista de chamadas perdidas do dia anterior e retornar todas"], ["{apoio}", "Ligar para todo quente parado há mais de 30 min no WhatsApp"], ["{gestor}", "Auditar 10 conversas com o checklist de 8 pontos"]], pronto: "100% das ligações perdidas retornadas; nenhuma ligação ficou sem dono." },
  { titulo: "Follow-up e confirmação", tarefas: [["{p2}", "Rodar a cadência 2 h, 24 h e 72 h em todos os mornos"], ["{p3}", "Bloco fixo de confirmação D-1 das 14h às 15h"], ["{p3}", "Agendar retorno, próxima etapa ou serviço na saída de todo cliente com indicação"], ["{coord}", "Conferir no reporte: quentes agendados ÷ quentes"]], pronto: "todos os atendimentos de amanhã contatados; todo morno com próximo contato marcado." },
  { titulo: "Primeira correção de rota", tarefas: [["{gestor}", "Auditar 20 conversas e dar feedback individual de 10 min para {p1}, {p2}, {p3} e {apoio}"], ["{gestor} + {coord}", "Ajustar 2 scripts com base nas objeções mais frequentes"], ["{coord}", "Revisar a IA: ler 15 conversas de triagem e corrigir o prompt"], ["{coord}", "Mandar no grupo da equipe, às 13h, os ajustes do dia (sem reunião)"]], pronto: "nota média da auditoria ≥ 6 de 8; scripts atualizados nesta página." },
  { titulo: "Teste de cliente oculto", tarefas: [["{gestor}", "Pedir a 3 pessoas de fora que chamem no WhatsApp e 2 que liguem, sem aviso, em horários diferentes"], ["{coord}", "Registrar tempo de resposta e nota no checklist de cada teste"], ["{p2}", "Repescagem: frios e faltas dos últimos 30 dias recebem a mensagem de porta aberta"]], pronto: "5 testes medidos; resultado lido no fechamento das 18h30." },
  { titulo: "Consolidar e travar o padrão", tarefas: [["{gestor} + {coord}", "Reunião de sexta com toda a equipe: números dos 7 dias no Relatório 7 dias, cliente oculto, o que funcionou"], ["{gestor}", "Definir as metas da semana 2 com base no histórico"], ["{gestor}", "Reconhecer quem mais agendou e quem teve a melhor nota na auditoria"], ["{coord}", "Fixar o calendário do ritual e a cobertura de folgas e férias das próximas 2 semanas"]], pronto: "metas da semana 2 publicadas; ritual diário rodando sem {gestor} precisar puxar." },
];

export const MODELO_CHECK_MEIO_DIA = `*CHECK 12h45 · {empresa}*
Leads até agora: [ ]
Pessoa assumiu em até 3 min: [ ] de [ ]
Chegaram a {coord} (mais de 5 min): [ ]
Agendados: [ ] (meta do dia: [ ])
Quentes sem agendamento: [ ] → dono e próximo passo`;

export interface BlocoDoRitual {
  hora: string;
  duracao: string;
  titulo: string;
  conduz: string;
  itens?: string[];
  modelo?: string;
}

export const RITUAL_DIARIO: BlocoDoRitual[] = [
  { hora: "9h00", duracao: "mensagem · {coord}", titulo: "Abertura por mensagem", conduz: "No grupo da equipe, sem reunião", itens: ["Pendentes de ontem: nome, dono e próximo passo", "Quantos leads a IA atendeu na primeira hora", "Meta de agendamentos do dia"] },
  { hora: "12h45", duracao: "5 min · no grupo", titulo: "Check de meio-dia", conduz: "Conduz: {coord} · Mensagem no grupo de liderança", modelo: MODELO_CHECK_MEIO_DIA },
  { hora: "15h30", duracao: "15 min · {coord} + {apoio}", titulo: "Ronda dos quentes", conduz: "Conduz: {coord}", itens: ["Lista todo lead quente do dia que ainda não agendou", "{apoio} liga para cada um antes das 17h", "O que sobrar entra nos pendentes do reporte, com dono e prazo"] },
  { hora: "18h15", duracao: "15 min · {coord}", titulo: "Reporte Diário", conduz: "{coord} lança o dia na aba Lançar o dia. {p1}, {p2}, {p3} e {apoio} mandam, até 18h10, os próprios agendamentos e pendências." },
  { hora: "18h30", duracao: "15 min · {gestor} + {coord}", titulo: "Fechamento lead a lead", conduz: "Conduz: {gestor} · só as duas lideranças", itens: ["Indicadores do dia contra a meta (verde, amarelo, vermelho)", "Cada quente ou morno pendente: está com dono? qual o próximo passo? até quando?", "Todo lead que chegou a {coord}: o que aconteceu na escada?", "3 ações para amanhã, com dono"] },
  { hora: "Sexta", duracao: "30 a 45 min · 18h", titulo: "Reunião semanal da equipe", conduz: "Conduzem: {gestor} e {coord} · toda a equipe", itens: ["Números da semana no Relatório 7 dias: tempo de resposta, agendamentos, comparecimento, motivos de perda", "Como a escada funcionou: quantos leads chegaram a {p3} e a {coord}, e por quê", "2 melhores conversas da semana lidas em voz alta", "1 ajuste de script ou da IA", "Reconhecimento de quem mais agendou"] },
];
