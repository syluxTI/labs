/**
 * Eventos do BRL Match: datas, horários e separação em próximos/anteriores.
 *
 * Os horários são sempre os de Brasília (o fuso dos eventos), em qualquer
 * aparelho: quem está em Manaus e vai a um evento em São Paulo quer ler "19h",
 * a hora do lugar, e não a do celular. O admin digita a hora de Brasília e ela
 * é gravada como instante (timestamptz).
 */

export const FUSO_EVENTOS = "America/Sao_Paulo";

export type RespostaEvento = "confirmado" | "recusado";

export interface MatchEvento {
  id: string;
  title: string;
  description: string | null;
  starts_at: string;
  ends_at: string | null;
  location: string;
  address: string | null;
  created_at?: string;
  updated_at?: string;
}

interface Relogio {
  ano: number;
  mes: number; // 1–12
  dia: number;
  hora: number;
  minuto: number;
  diaDaSemana: number; // 0 = domingo
}

const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const DIAS_CURTOS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];
const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

const formatadores = new Map<string, Intl.DateTimeFormat>();
function formatador(fuso: string): Intl.DateTimeFormat {
  let f = formatadores.get(fuso);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: fuso,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatadores.set(fuso, f);
  }
  return f;
}

/** Data e hora de parede de um instante no fuso dado. */
function relogio(instante: Date, fuso = FUSO_EVENTOS): Relogio & { segundo: number } {
  const partes = formatador(fuso).formatToParts(instante);
  const n = (tipo: Intl.DateTimeFormatPartTypes) => Number(partes.find((p) => p.type === tipo)?.value ?? 0);
  const ano = n("year");
  const mes = n("month");
  const dia = n("day");
  const hora = n("hour") % 24;
  return {
    ano,
    mes,
    dia,
    hora,
    minuto: n("minute"),
    segundo: n("second"),
    diaDaSemana: new Date(Date.UTC(ano, mes - 1, dia)).getUTCDay(),
  };
}

/** Diferença do fuso para UTC no instante dado, em minutos (Brasília: -180). */
function deslocamento(instante: Date, fuso: string): number {
  const r = relogio(instante, fuso);
  const comoUtc = Date.UTC(r.ano, r.mes - 1, r.dia, r.hora, r.minuto, r.segundo);
  return Math.round((comoUtc - Math.floor(instante.getTime() / 1000) * 1000) / 60000);
}

const DATA_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const HORA_RE = /^(\d{2}):(\d{2})$/;

/**
 * Data ("2026-12-04") e hora ("19:00") de Brasília → instante ISO (UTC).
 * `null` se algum dos dois for inválido.
 */
export function instanteDosCampos(data: string, hora: string, fuso = FUSO_EVENTOS): string | null {
  const d = DATA_RE.exec(data?.trim() ?? "");
  const h = HORA_RE.exec(hora?.trim() ?? "");
  if (!d || !h) return null;
  const [ano, mes, dia, hh, mm] = [d[1], d[2], d[3], h[1], h[2]].map(Number);
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31 || hh > 23 || mm > 59) return null;
  const parede = Date.UTC(ano, mes - 1, dia, hh, mm);
  // A data precisa existir (31/02 não vira 03/03).
  const conferida = new Date(parede);
  if (conferida.getUTCDate() !== dia || conferida.getUTCMonth() !== mes - 1) return null;
  // Desloca pelo fuso; confere de novo no instante achado (virada de horário de verão).
  let t = parede - deslocamento(new Date(parede), fuso) * 60000;
  const ajuste = deslocamento(new Date(t), fuso);
  t = parede - ajuste * 60000;
  return new Date(t).toISOString();
}

const dois = (n: number) => String(n).padStart(2, "0");

/** Instante → campos do formulário do admin, na hora de Brasília. */
export function camposDoInstante(iso: string | null | undefined, fuso = FUSO_EVENTOS): { data: string; hora: string } {
  if (!iso) return { data: "", hora: "" };
  const r = relogio(new Date(iso), fuso);
  return { data: `${r.ano}-${dois(r.mes)}-${dois(r.dia)}`, hora: `${dois(r.hora)}:${dois(r.minuto)}` };
}

/** "19h" ou "19h30". */
function horaTexto(r: Relogio): string {
  return r.minuto === 0 ? `${r.hora}h` : `${r.hora}h${dois(r.minuto)}`;
}

/**
 * Quando é o evento, por extenso: "quinta, 4 de dezembro · 19h às 22h".
 * O ano só aparece quando não é o ano corrente; o término em outro dia vira
 * "…, 19h até 5 de dezembro, 12h".
 */
export function quandoEvento(e: Pick<MatchEvento, "starts_at" | "ends_at">, agora: Date = new Date()): string {
  const ini = relogio(new Date(e.starts_at));
  const anoAtual = relogio(agora).ano;
  const data = (r: Relogio) => `${r.dia} de ${MESES[r.mes - 1]}${r.ano !== anoAtual ? ` de ${r.ano}` : ""}`;
  const base = `${DIAS[ini.diaDaSemana]}, ${data(ini)}`;
  if (!e.ends_at) return `${base} · ${horaTexto(ini)}`;
  const fim = relogio(new Date(e.ends_at));
  const mesmoDia = fim.ano === ini.ano && fim.mes === ini.mes && fim.dia === ini.dia;
  return mesmoDia
    ? `${base} · ${horaTexto(ini)} às ${horaTexto(fim)}`
    : `${base}, ${horaTexto(ini)} até ${data(fim)}, ${horaTexto(fim)}`;
}

/** Selo de data do cartão: { dia: "4", mes: "dez", semana: "qui" }. */
export function seloDaData(iso: string): { dia: string; mes: string; semana: string } {
  const r = relogio(new Date(iso));
  return { dia: String(r.dia), mes: MESES_CURTOS[r.mes - 1], semana: DIAS_CURTOS[r.diaDaSemana] };
}

/** Data compacta para tabelas: "04/12/2026 · 19h". */
export function dataCurta(iso: string): string {
  const r = relogio(new Date(iso));
  return `${dois(r.dia)}/${dois(r.mes)}/${r.ano} · ${horaTexto(r)}`;
}

/**
 * Quando o evento termina: `ends_at`, ou, sem horário de término, o fim do dia
 * em que começa (em Brasília). É o que separa "Próximos" de "Anteriores".
 */
export function fimDoEvento(e: Pick<MatchEvento, "starts_at" | "ends_at">): Date {
  if (e.ends_at) return new Date(e.ends_at);
  const { data } = camposDoInstante(e.starts_at);
  const fimDoDia = instanteDosCampos(data, "23:59");
  return new Date(fimDoDia ? new Date(fimDoDia).getTime() + 59_999 : e.starts_at);
}

/** As respostas ficam abertas até o evento começar (a mesma regra do banco). */
export function respostaAberta(e: Pick<MatchEvento, "starts_at">, agora: Date = new Date()): boolean {
  return new Date(e.starts_at).getTime() > agora.getTime();
}

/** Já começou e ainda não terminou. */
export function acontecendoAgora(e: Pick<MatchEvento, "starts_at" | "ends_at">, agora: Date = new Date()): boolean {
  return !respostaAberta(e, agora) && fimDoEvento(e).getTime() > agora.getTime();
}

/**
 * Próximos (inclusive os que estão acontecendo), do mais perto ao mais longe;
 * anteriores, do mais recente ao mais antigo.
 */
export function separarEventos<T extends Pick<MatchEvento, "starts_at" | "ends_at">>(
  eventos: T[],
  agora: Date = new Date(),
): { proximos: T[]; anteriores: T[] } {
  const proximos: T[] = [];
  const anteriores: T[] = [];
  for (const e of eventos) (fimDoEvento(e).getTime() > agora.getTime() ? proximos : anteriores).push(e);
  const porInicio = (a: T, b: T) => a.starts_at.localeCompare(b.starts_at);
  proximos.sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime() || porInicio(a, b));
  anteriores.sort((a, b) => new Date(b.starts_at).getTime() - new Date(a.starts_at).getTime() || porInicio(b, a));
  return { proximos, anteriores };
}

/** Quantos eventos ainda abertos a pessoa não respondeu (o número na aba). */
export function contarSemResposta(
  eventos: Array<Pick<MatchEvento, "starts_at"> & { minha_resposta: RespostaEvento | null }>,
  agora: Date = new Date(),
): number {
  return eventos.filter((e) => !e.minha_resposta && respostaAberta(e, agora)).length;
}

/** Link do Google Maps para o endereço; sem endereço (ex.: online), nenhum. */
export function linkDoMapa(e: Pick<MatchEvento, "address" | "location">): string | null {
  const endereco = e.address?.trim();
  if (!endereco) return null;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(endereco)}`;
}
