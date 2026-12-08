export interface PessoaDoTime {
  id: string;
  nome: string;
  meta: number;
}

export interface Configuracao {
  mes: string;
  metaFaturamento: number;
  feriados: string[];
  corte: string;
  sdrs: PessoaDoTime[];
  closers: PessoaDoTime[];
}

export interface LancamentoSdr {
  id: string;
  data: string;
  sdr: string;
  leads: number;
  ligacoes: number;
  agendadas: number;
  comparecidas: number;
  vendas: number;
}

export interface LancamentoCloser {
  id: string;
  data: string;
  closer: string;
  reunioes: number;
  vendas: number;
  faturamento: number;
}

export interface Estado {
  cfg: Configuracao;
  sdr: LancamentoSdr[];
  closer: LancamentoCloser[];
}

export interface Calendario {
  primeiro: string;
  ultimo: string;
  corte: string;
  diasNoMes: number;
  decorridos: number;
  restantes: number;
}

export interface LinhaSdr {
  id: string;
  nome: string;
  leads: number;
  ligacoes: number;
  ligacoesPorDia: number;
  agendadas: number;
  comparecidas: number;
  vendas: number;
  leadAgendamento: number;
  agendamentoComparecimento: number;
  noShow: number;
  comparecimentoVenda: number;
  leadVenda: number;
  meta: number;
  pctMeta: number;
  tendencia: number;
}

export type Situacao = "good" | "warn" | "bad" | "na";

export interface LinhaCloser {
  id: string;
  nome: string;
  reunioes: number;
  vendas: number;
  conversao: number;
  faturamento: number;
  ticket: number;
  meta: number;
  pctMeta: number;
  falta: number;
  tendencia: number;
  pctTendencia: number;
  metaDiaria: number;
  status: string;
  situacao: Situacao;
}

export interface EtapaDoFunil {
  chave: string;
  rotulo: string;
  quantidade: number;
  conversao: number | null;
  legenda: string;
}

export interface Geral {
  meta: number;
  realizado: number;
  pctMeta: number;
  falta: number;
  mediaDiaria: number;
  metaDiariaNecessaria: number;
  metaDiariaIdeal: number;
  tendencia: number;
  pctTendencia: number;
  diferenca: number;
  esperadoAteHoje: number;
  status: string;
  situacao: Situacao;
  ticket: number;
  reunioesCloser: number;
  conversaoTotal: number;
  funil: EtapaDoFunil[];
}

export interface Calculo {
  cal: Calendario;
  sdr: LinhaSdr[];
  sdrTotal: LinhaSdr;
  closer: LinhaCloser[];
  closerTotal: LinhaCloser;
  geral: Geral;
  valores: Record<string, number>;
}

const MS_DIA = 86400000;

export function hojeIso(): string {
  const d = new Date();
  return iso(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

function iso(ano: number, mes: number, dia: number) {
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

function paraUtc(data: string): number | null {
  const p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(data);
  if (!p) return null;
  const ano = Number(p[1]);
  const mes = Number(p[2]);
  const dia = Number(p[3]);
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;
  const t = Date.UTC(ano, mes - 1, dia);
  const d = new Date(t);
  if (d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) return null;
  return t;
}

function deUtc(t: number): string {
  const d = new Date(t);
  return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

function ehUtil(t: number): boolean {
  const dia = new Date(t).getUTCDay();
  return dia !== 0 && dia !== 6;
}

export function diasUteis(inicio: string, fim: string, feriados: string[]): number {
  const a = paraUtc(inicio);
  const b = paraUtc(fim);
  if (a === null || b === null || b < a) return 0;
  const bloqueados = new Set(feriados.filter((f) => paraUtc(f) !== null));
  let total = 0;
  for (let t = a; t <= b; t += MS_DIA) {
    if (!ehUtil(t)) continue;
    if (bloqueados.has(deUtc(t))) continue;
    total += 1;
  }
  return total;
}

export function limitesDoMes(mes: string): { primeiro: string; ultimo: string } {
  const p = /^(\d{4})-(\d{2})/.exec(mes);
  const ano = p ? Number(p[1]) : new Date().getFullYear();
  const num = p ? Number(p[2]) : new Date().getMonth() + 1;
  const ultimoDia = new Date(Date.UTC(ano, num, 0)).getUTCDate();
  return { primeiro: iso(ano, num, 1), ultimo: iso(ano, num, ultimoDia) };
}

export function calendario(cfg: Configuracao): Calendario {
  const { primeiro, ultimo } = limitesDoMes(cfg.mes);
  const inicio = paraUtc(primeiro);
  const fim = paraUtc(ultimo);
  const escolhido = paraUtc(cfg.corte) ?? paraUtc(hojeIso());
  const antes = inicio - MS_DIA;
  const corte = Math.min(Math.max(escolhido, antes), fim);
  const diasNoMes = diasUteis(primeiro, ultimo, cfg.feriados);
  const decorridos = corte < inicio ? 0 : diasUteis(primeiro, deUtc(corte), cfg.feriados);
  return {
    primeiro,
    ultimo,
    corte: deUtc(corte),
    diasNoMes,
    decorridos,
    restantes: diasNoMes - decorridos,
  };
}

function divide(a: number, b: number): number {
  if (!b) return 0;
  const r = a / b;
  return Number.isFinite(r) ? r : 0;
}

function noMes<T extends { data: string }>(linhas: T[], cal: Calendario): T[] {
  return linhas.filter((l) => l.data >= cal.primeiro && l.data <= cal.ultimo);
}

function taxasSdr(linha: LinhaSdr, cal: Calendario): LinhaSdr {
  const agendamentoComparecimento = divide(linha.comparecidas, linha.agendadas);
  return {
    ...linha,
    ligacoesPorDia: divide(linha.ligacoes, cal.decorridos),
    leadAgendamento: divide(linha.agendadas, linha.leads),
    agendamentoComparecimento,
    noShow: linha.agendadas ? 1 - agendamentoComparecimento : 0,
    comparecimentoVenda: divide(linha.vendas, linha.comparecidas),
    leadVenda: divide(linha.vendas, linha.leads),
    pctMeta: divide(linha.comparecidas, linha.meta),
    tendencia: divide(linha.comparecidas, cal.decorridos) * cal.diasNoMes,
  };
}

function painelSdr(estado: Estado, cal: Calendario): { linhas: LinhaSdr[]; total: LinhaSdr } {
  const lancamentos = noMes(estado.sdr, cal);
  const linhas = estado.cfg.sdrs.map((pessoa) => {
    const minhas = lancamentos.filter((l) => l.sdr === pessoa.nome);
    const base: LinhaSdr = {
      id: pessoa.id,
      nome: pessoa.nome,
      leads: soma(minhas, "leads"),
      ligacoes: soma(minhas, "ligacoes"),
      ligacoesPorDia: 0,
      agendadas: soma(minhas, "agendadas"),
      comparecidas: soma(minhas, "comparecidas"),
      vendas: soma(minhas, "vendas"),
      leadAgendamento: 0,
      agendamentoComparecimento: 0,
      noShow: 0,
      comparecimentoVenda: 0,
      leadVenda: 0,
      meta: pessoa.meta,
      pctMeta: 0,
      tendencia: 0,
    };
    return taxasSdr(base, cal);
  });

  const total = taxasSdr(
    {
      id: "total",
      nome: "Total do time",
      leads: linhas.reduce((a, l) => a + l.leads, 0),
      ligacoes: linhas.reduce((a, l) => a + l.ligacoes, 0),
      ligacoesPorDia: 0,
      agendadas: linhas.reduce((a, l) => a + l.agendadas, 0),
      comparecidas: linhas.reduce((a, l) => a + l.comparecidas, 0),
      vendas: linhas.reduce((a, l) => a + l.vendas, 0),
      leadAgendamento: 0,
      agendamentoComparecimento: 0,
      noShow: 0,
      comparecimentoVenda: 0,
      leadVenda: 0,
      meta: linhas.reduce((a, l) => a + l.meta, 0),
      pctMeta: 0,
      tendencia: 0,
    },
    cal,
  );

  return { linhas, total };
}

function soma<T>(linhas: T[], campo: keyof T): number {
  return linhas.reduce((a, l) => a + (Number(l[campo]) || 0), 0);
}

function statusDoRitmo(meta: number, realizado: number, pctTendencia: number) {
  if (!meta) return { status: "Sem meta", situacao: "na" as Situacao };
  if (realizado >= meta) return { status: "Meta batida", situacao: "good" as Situacao };
  if (pctTendencia >= 1) return { status: "No ritmo", situacao: "good" as Situacao };
  if (pctTendencia >= 0.85) return { status: "Perto do ritmo", situacao: "warn" as Situacao };
  return { status: "Abaixo do ritmo", situacao: "bad" as Situacao };
}

function taxasCloser(linha: LinhaCloser, cal: Calendario): LinhaCloser {
  const falta = Math.max(0, linha.meta - linha.faturamento);
  const tendencia = divide(linha.faturamento, cal.decorridos) * cal.diasNoMes;
  const pctTendencia = divide(tendencia, linha.meta);
  const marca = statusDoRitmo(linha.meta, linha.faturamento, pctTendencia);
  return {
    ...linha,
    conversao: divide(linha.vendas, linha.reunioes),
    ticket: divide(linha.faturamento, linha.vendas),
    pctMeta: divide(linha.faturamento, linha.meta),
    falta,
    tendencia,
    pctTendencia,
    metaDiaria: cal.restantes ? falta / cal.restantes : falta,
    status: marca.status,
    situacao: marca.situacao,
  };
}

function painelCloser(
  estado: Estado,
  cal: Calendario,
): { linhas: LinhaCloser[]; total: LinhaCloser } {
  const lancamentos = noMes(estado.closer, cal);
  const linhas = estado.cfg.closers.map((pessoa) => {
    const minhas = lancamentos.filter((l) => l.closer === pessoa.nome);
    return taxasCloser(
      {
        id: pessoa.id,
        nome: pessoa.nome,
        reunioes: soma(minhas, "reunioes"),
        vendas: soma(minhas, "vendas"),
        conversao: 0,
        faturamento: soma(minhas, "faturamento"),
        ticket: 0,
        meta: pessoa.meta,
        pctMeta: 0,
        falta: 0,
        tendencia: 0,
        pctTendencia: 0,
        metaDiaria: 0,
        status: "",
        situacao: "na",
      },
      cal,
    );
  });

  const total = taxasCloser(
    {
      id: "total",
      nome: "Total do time",
      reunioes: linhas.reduce((a, l) => a + l.reunioes, 0),
      vendas: linhas.reduce((a, l) => a + l.vendas, 0),
      conversao: 0,
      faturamento: linhas.reduce((a, l) => a + l.faturamento, 0),
      ticket: 0,
      meta: linhas.reduce((a, l) => a + l.meta, 0),
      pctMeta: 0,
      falta: 0,
      tendencia: 0,
      pctTendencia: 0,
      metaDiaria: 0,
      status: "",
      situacao: "na",
    },
    cal,
  );

  return { linhas, total };
}

function montaFunil(sdr: LinhaSdr, closer: LinhaCloser): EtapaDoFunil[] {
  return [
    {
      chave: "leads",
      rotulo: "Leads recebidos",
      quantidade: sdr.leads,
      conversao: null,
      legenda: "Entrada do funil",
    },
    {
      chave: "agendadas",
      rotulo: "Reuniões agendadas",
      quantidade: sdr.agendadas,
      conversao: divide(sdr.agendadas, sdr.leads),
      legenda: "De cada lead recebido",
    },
    {
      chave: "comparecidas",
      rotulo: "Reuniões comparecidas",
      quantidade: sdr.comparecidas,
      conversao: divide(sdr.comparecidas, sdr.agendadas),
      legenda: "De cada reunião agendada",
    },
    {
      chave: "vendas",
      rotulo: "Vendas fechadas",
      quantidade: closer.vendas,
      conversao: divide(closer.vendas, sdr.comparecidas),
      legenda: "De cada reunião comparecida",
    },
  ];
}

function painelGeral(estado: Estado, cal: Calendario, sdr: LinhaSdr, closer: LinhaCloser): Geral {
  const meta = estado.cfg.metaFaturamento;
  const realizado = closer.faturamento;
  const falta = Math.max(0, meta - realizado);
  const tendencia = divide(realizado, cal.decorridos) * cal.diasNoMes;
  const pctTendencia = divide(tendencia, meta);
  const marca = statusDoRitmo(meta, realizado, pctTendencia);

  return {
    meta,
    realizado,
    pctMeta: divide(realizado, meta),
    falta,
    mediaDiaria: divide(realizado, cal.decorridos),
    metaDiariaNecessaria: cal.restantes ? falta / cal.restantes : falta,
    metaDiariaIdeal: divide(meta, cal.diasNoMes),
    tendencia,
    pctTendencia,
    diferenca: tendencia - meta,
    esperadoAteHoje: divide(meta, cal.diasNoMes) * cal.decorridos,
    status: marca.status,
    situacao: marca.situacao,
    ticket: closer.ticket,
    reunioesCloser: closer.reunioes,
    conversaoTotal: divide(closer.vendas, sdr.leads),
    funil: montaFunil(sdr, closer),
  };
}

export function calcula(estado: Estado): Calculo {
  const cal = calendario(estado.cfg);
  const sdr = painelSdr(estado, cal);
  const closer = painelCloser(estado, cal);
  const geral = painelGeral(estado, cal, sdr.total, closer.total);

  const valores: Record<string, number> = {
    "cal.dias": cal.diasNoMes,
    "cal.decorridos": cal.decorridos,
    "cal.restantes": cal.restantes,
    "geral.realizado": geral.realizado,
    "geral.pctMeta": geral.pctMeta,
    "geral.falta": geral.falta,
    "geral.tendencia": geral.tendencia,
    "geral.pctTendencia": geral.pctTendencia,
    "geral.mediaDiaria": geral.mediaDiaria,
    "geral.metaDiariaNecessaria": geral.metaDiariaNecessaria,
    "geral.metaDiariaIdeal": geral.metaDiariaIdeal,
    "geral.esperado": geral.esperadoAteHoje,
    "geral.ticket": geral.ticket,
    "geral.conversaoTotal": geral.conversaoTotal,
  };
  for (const etapa of geral.funil) valores[`funil.${etapa.chave}`] = etapa.quantidade;
  for (const l of [...sdr.linhas, sdr.total]) {
    valores[`sdr.${l.id}.comparecidas`] = l.comparecidas;
    valores[`sdr.${l.id}.pctMeta`] = l.pctMeta;
    valores[`sdr.${l.id}.noShow`] = l.noShow;
    valores[`sdr.${l.id}.tendencia`] = l.tendencia;
  }
  for (const l of [...closer.linhas, closer.total]) {
    valores[`closer.${l.id}.faturamento`] = l.faturamento;
    valores[`closer.${l.id}.pctMeta`] = l.pctMeta;
    valores[`closer.${l.id}.ticket`] = l.ticket;
    valores[`closer.${l.id}.tendencia`] = l.tendencia;
  }

  return { cal, sdr: sdr.linhas, sdrTotal: sdr.total, closer: closer.linhas, closerTotal: closer.total, geral, valores };
}

export interface PontoDoRitmo {
  data: string;
  realizado: number;
  ideal: number;
  decorrido: boolean;
}

export function serieDoRitmo(estado: Estado, cal: Calendario): PontoDoRitmo[] {
  const inicio = paraUtc(cal.primeiro);
  const fim = paraUtc(cal.ultimo);
  if (inicio === null || fim === null) return [];

  const bloqueados = new Set(estado.cfg.feriados);
  const porDia = new Map<string, number>();
  for (const l of noMes(estado.closer, cal)) {
    porDia.set(l.data, (porDia.get(l.data) ?? 0) + (Number(l.faturamento) || 0));
  }

  const passo = divide(estado.cfg.metaFaturamento, cal.diasNoMes);
  const pontos: PontoDoRitmo[] = [];
  let realizado = 0;
  let ideal = 0;

  for (let t = inicio; t <= fim; t += MS_DIA) {
    const dia = deUtc(t);
    if (!ehUtil(t) || bloqueados.has(dia)) continue;
    const decorrido = dia <= cal.corte;
    ideal += passo;
    if (decorrido) realizado += porDia.get(dia) ?? 0;
    pontos.push({ data: dia, realizado, ideal, decorrido });
  }

  return pontos;
}

const MOEDA = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 0,
});
const MOEDA_CHEIA = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const INTEIRO = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const DECIMAL = new Intl.NumberFormat("pt-BR", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export const R$ = (v: number) => MOEDA.format(Number.isFinite(v) ? v : 0);
export const R$C = (v: number) => MOEDA_CHEIA.format(Number.isFinite(v) ? v : 0);
export const N = (v: number) => INTEIRO.format(Number.isFinite(v) ? v : 0);
export const D1 = (v: number) => DECIMAL.format(Number.isFinite(v) ? v : 0);
export const PCT = (v: number) =>
  `${DECIMAL.format((Number.isFinite(v) ? v : 0) * 100).replace(",0", "")}%`;

export function dataCurta(data: string): string {
  const p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(data);
  return p ? `${p[3]}/${p[2]}` : data;
}

export function rotuloDoMes(mes: string): string {
  const { primeiro } = limitesDoMes(mes);
  const t = paraUtc(primeiro);
  if (t === null) return mes;
  const nome = new Date(t).toLocaleDateString("pt-BR", { month: "long", timeZone: "UTC" });
  return `${nome.charAt(0).toUpperCase()}${nome.slice(1)} de ${primeiro.slice(0, 4)}`;
}

export function situacaoDaTaxa(valor: number, bom: number, atencao: number): Situacao {
  if (!Number.isFinite(valor) || valor <= 0) return "na";
  if (valor >= bom) return "good";
  if (valor >= atencao) return "warn";
  return "bad";
}
