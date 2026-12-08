import { describe, expect, it } from "vitest";
import {
  INDICADORES,
  MOTIVOS,
  agregarPeriodo,
  calcularDia,
  conferencias,
  configVazia,
  diaVazio,
  leituraDaSemana,
  leituraDoDia,
  linhasCsv,
  nomesDe,
  normalizarRituais,
  paraCsv,
  pessoasDoProtocolo,
  responsaveisDoDia,
  resumoDaSemana,
  resumoDoDia,
  rituaisDoDia,
  texto,
  veredito,
  type Config,
  type DiaLancado,
  type Ritual,
} from "../modelo";

const ENG = "eng-1";
const SEXTA = "2026-11-13";
const SEGUNDA = "2026-11-16";

const RITUAIS: Ritual[] = [
  { id: "check", hora: "12:45", nome: "Check de meio-dia", detalhe: "" },
  { id: "d1", hora: "14:00", nome: "Confirmações D-1", detalhe: "" },
  { id: "fechamento", hora: "18:30", nome: "Fechamento lead a lead", detalhe: "" },
  { id: "semanal", hora: "18:00", nome: "Reunião semanal da equipe", detalhe: "", dia: 5 },
];

const CONFIG: Config = {
  ...configVazia(ENG),
  equipe: ["Sarah", "Ariadna", "Mayra", "Paulo"],
  coordenador: "Tauan",
  gestor: "Patricia",
  meta_dia: 14,
  rituais: RITUAIS,
};

function dia(parcial: Partial<DiaLancado> & { data: string }): DiaLancado {
  return { ...diaVazio(ENG, parcial.data, CONFIG), ...parcial };
}

const DIA_CHEIO = dia({
  data: SEXTA,
  responsavel: "Tauan",
  in_wpp: 20, in_tel: 6, in_site: 3, in_out: 1,
  sla_ok: 27, esp5: 1, lig_p: 4, lig_r: 4,
  amostras: [60, 90, 120, 150, 100, 80, 70, 200, 110, 95],
  t_q: 10, t_m: 12, t_f: 8, t_qa: 7,
  f_qual: 24, f_ofer: 20, f_ag: 12, f_perd: 5,
  perdas: { "Preço particular": 3, "Sem resposta": 2 },
  amanha_total: 10, amanha_confirmadas: 10, compareceram: 18, faltaram: 2, faltas_reagendadas: 1,
  pessoas: { Sarah: { leads: 12, ag: 5 }, Ariadna: { leads: 8, ag: 4 }, Mayra: { leads: 4, ag: 2 }, Paulo: { leads: 3, ag: 1 }, Tauan: { leads: 3, ag: 0 } },
  rituais: { check: true, d1: true, fechamento: true, semanal: true },
  pendentes: [
    { nome: "Ana", temp: "Quente", etapa: "4 Horário ofertado", prox: "ligar", dono: "Paulo", prazo: "Amanhã 9h" },
    { nome: "Bruno", temp: "Morno", etapa: "3 Qualificado", prox: "follow-up 24 h", dono: "Ariadna", prazo: "" },
  ],
  gargalo: "fila acumulou entre 11h e 12h",
  acoes: "1. cobrir o almoço (Tauan)",
  aud_qtd: 10, aud_nota: 6.5, conferido: "ok",
});

describe("calcularDia deriva os dez indicadores dos números do dia", () => {
  const c = calcularDia(DIA_CHEIO, RITUAIS);

  it("soma a entrada e calcula velocidade e tempo médio das amostras", () => {
    expect(c.total).toBe(30);
    expect(c.sla).toBe(90);
    expect(c.tpr).toBe(108);
    expect(c.amN).toBe(10);
    expect(c.amOk).toBe(9);
    expect(c.lig).toBe(100);
  });

  it("classificação, funil, agenda e meta", () => {
    expect(c.classif).toBe(100);
    expect(c.agend).toBe(40);
    expect(c.quentes).toBe(70);
    expect(c.d1).toBe(100);
    expect(c.comp).toBe(90);
    expect(c.meta).toBe(86);
  });

  it("rituais contam só os que valem no dia da semana", () => {
    expect(c.ritN).toBe(4);
    expect(c.ritD).toBe(4);
    expect(c.rit).toBe(100);
    const semFechamento = calcularDia({ ...DIA_CHEIO, rituais: { ...DIA_CHEIO.rituais, fechamento: false } }, RITUAIS);
    expect(semFechamento.rit).toBe(75);
    const segunda = calcularDia({ ...DIA_CHEIO, data: SEGUNDA }, RITUAIS);
    expect(segunda.ritN).toBe(3);
    expect(rituaisDoDia(RITUAIS, SEGUNDA).map((r) => r.id)).toEqual(["check", "d1", "fechamento"]);
  });

  it("sem entrada de leads, os indicadores de proporção ficam nulos e o dia fica sem dados", () => {
    const vazio = calcularDia(dia({ data: SEGUNDA }), RITUAIS);
    expect(vazio.total).toBe(0);
    expect(vazio.sla).toBeNull();
    expect(vazio.tpr).toBeNull();
    expect(vazio.meta).toBe(0);
    expect(veredito(vazio).rotulo).toBe("Sem dados");
  });
});

describe("veredito do dia", () => {
  it("verde quando nada vermelho e no máximo dois amarelos", () => {
    const v = veredito(calcularDia(DIA_CHEIO, RITUAIS));
    expect(v.fora).toBe(0);
    expect(v.rotulo).toBe("Dia verde");
    expect(v.naMeta + v.atencao + v.fora).toBe(v.medidos);
    expect(v.medidos).toBe(INDICADORES.length);
  });

  it("vermelho com três indicadores fora", () => {
    const ruim = dia({ data: SEGUNDA, in_wpp: 20, sla_ok: 5, t_q: 10, t_m: 5, t_f: 5, t_qa: 2, f_ag: 3, amostras: [300, 400] });
    const v = veredito(calcularDia(ruim, RITUAIS));
    expect(v.fora).toBeGreaterThanOrEqual(3);
    expect(v.rotulo).toBe("Dia vermelho");
  });

  it("na semana, o rótulo é da semana", () => {
    expect(veredito(calcularDia(DIA_CHEIO, RITUAIS), "semana").rotulo).toBe("Semana verde");
  });
});

describe("conferência automática", () => {
  it("pede a entrada de leads quando o dia está zerado", () => {
    expect(conferencias(dia({ data: SEGUNDA }), calcularDia(dia({ data: SEGUNDA }), RITUAIS), CONFIG)).toEqual([{ texto: "Lance a entrada de leads para começar.", ok: false }]);
  });

  it("aponta cada inconsistência entre os blocos", () => {
    const o = dia({ data: SEGUNDA, in_wpp: 10, sla_ok: 12, t_q: 4, t_m: 2, t_f: 2, t_qa: 5, lig_p: 1, lig_r: 2, f_ag: 3, f_perd: 2, perdas: { Outro: 1 }, pessoas: { Sarah: { leads: 5, ag: 1 } }, esp5: 2 });
    const textos = conferencias(o, calcularDia(o, RITUAIS), CONFIG).map((k) => k.texto);
    expect(textos).toContain("Quentes + mornos + frios (8) não bate com o total de leads (10).");
    expect(textos).toContain("Assumidos por pessoa em até 3 min (12) maior que o total de leads.");
    expect(textos).toContain("Quentes agendados maior que quentes.");
    expect(textos).toContain("Ligações retornadas maior que perdidas.");
    expect(textos).toContain("Soma dos motivos de perda (1) diferente de perdidos (2).");
    expect(textos).toContain("Agendamentos por pessoa (1) diferente do total agendado (3).");
    expect(textos).toContain("Faltam 10 amostras cronometradas do tempo de resposta.");
    expect(textos).toContain("2 lead(s) chegaram a Tauan (mais de 5 min). Registrar a causa no gargalo.");
    expect(textos.some((t) => t.includes("quentes sem agendamento"))).toBe(false);
  });

  it("cobra os quentes sem agendamento que não estão nos pendentes", () => {
    const o = { ...DIA_CHEIO, pendentes: [] };
    const textos = conferencias(o, calcularDia(o, RITUAIS), CONFIG).map((k) => k.texto);
    expect(textos).toContain("Há 3 quentes sem agendamento, mas só 0 listados nos pendentes.");
  });

  it("declara os números consistentes quando tudo fecha", () => {
    const o = { ...DIA_CHEIO, esp5: 0, pendentes: [...DIA_CHEIO.pendentes, { nome: "C", temp: "Quente" as const, etapa: "", prox: "", dono: "", prazo: "" }, { nome: "D", temp: "Quente" as const, etapa: "", prox: "", dono: "", prazo: "" }] };
    expect(conferencias(o, calcularDia(o, RITUAIS), CONFIG)).toEqual([{ texto: "Números consistentes entre si.", ok: true }]);
  });
});

describe("leitura e resumo do dia", () => {
  it("lê metas, motivo de perda, quem mais agendou e rituais não cumpridos", () => {
    const o = { ...DIA_CHEIO, rituais: { ...DIA_CHEIO.rituais, fechamento: false } };
    const c = calcularDia(o, RITUAIS);
    const L = leituraDoDia(o, c, RITUAIS, CONFIG);
    expect(L.some((l) => l.startsWith("Na meta:"))).toBe(true);
    expect(L).toContain("Principal motivo de perda: Preço particular (3).");
    expect(L).toContain("Quem mais agendou: Sarah (5).");
    expect(L).toContain("Rituais não cumpridos: Fechamento lead a lead.");
  });

  it("o resumo para o WhatsApp traz veredito, indicadores, pessoas, pendentes, gargalo e ações", () => {
    const r = resumoDoDia(DIA_CHEIO, calcularDia(DIA_CHEIO, RITUAIS), CONFIG, "iMOV");
    expect(r).toContain("*REPORTE IMOV · 13/11/2026* (Tauan)");
    expect(r).toContain("*DIA VERDE*");
    expect(r).toContain("Leads: 30 (WhatsApp 20 | Tel 6 | Site 3 | Presencial 1)");
    expect(r).toContain("✅ Pessoa assumiu em até 3 min: 90% (meta ≥ 90%)");
    expect(r).toContain("Agendados: 12 de 14 · Sarah 5 | Ariadna 4 | Mayra 2 | Paulo 1 | Tauan 0");
    expect(r).toContain("• Ana · Quente · 4 Horário ofertado → ligar (Paulo, Amanhã 9h)");
    expect(r).toContain("*Gargalo:* fila acumulou entre 11h e 12h");
    expect(r).toContain("1. cobrir o almoço (Tauan)");
  });
});

describe("relatório de 7 dias", () => {
  const dias = [
    dia({ data: "2026-11-09", in_wpp: 10, sla_ok: 5, t_q: 4, t_m: 4, t_f: 2, t_qa: 2, f_ag: 3, f_qual: 8, f_ofer: 6, f_perd: 2, perdas: { "Sem resposta": 2 }, amostras: [200, 180], rituais: { check: true, d1: false, fechamento: true }, pessoas: { Sarah: { leads: 6, ag: 2 }, Ariadna: { leads: 4, ag: 1 } } }),
    dia({ data: "2026-11-10", in_wpp: 12, sla_ok: 9, t_q: 5, t_m: 4, t_f: 3, t_qa: 3, f_ag: 5, f_qual: 10, f_ofer: 8, f_perd: 1, perdas: { "Preço particular": 1 }, amostras: [120, 100], rituais: { check: true, d1: true, fechamento: true }, pessoas: { Sarah: { leads: 7, ag: 3 }, Ariadna: { leads: 5, ag: 2 } } }),
    DIA_CHEIO,
  ];
  const agg = agregarPeriodo(dias, CONFIG);

  it("soma os números do período e recalcula os indicadores em cima da soma", () => {
    expect(agg.c.total).toBe(52);
    expect(agg.soma.f_ag).toBe(20);
    expect(agg.c.agend).toBe(38);
    expect(agg.soma.perdas["Sem resposta"]).toBe(4);
    expect(agg.soma.pessoas.Sarah).toEqual({ leads: 25, ag: 10 });
    expect(agg.c.tpr).toBe(Math.round((200 + 180 + 120 + 100 + DIA_CHEIO.amostras.reduce((a, b) => a + b, 0)) / 14));
  });

  it("conta cada ritual só nos dias em que ele valia", () => {
    const semanal = agg.rituais.find((r) => r.ritual.id === "semanal");
    expect(semanal).toEqual({ ritual: RITUAIS[3], feitos: 1, dias: 1 });
    expect(agg.rituais.find((r) => r.ritual.id === "d1")).toMatchObject({ feitos: 2, dias: 3 });
    expect(agg.c.ritN).toBe(10);
    expect(agg.c.ritD).toBe(9);
    expect(agg.c.rit).toBe(90);
  });

  it("a leitura da semana compara o primeiro com o último dia e recomenda a partir do que falhou", () => {
    const L = leituraDaSemana(dias, agg, CONFIG);
    expect(L.avancou).toContain("Pessoa assumindo em até 3 min foi de 50% no primeiro dia para 90% no último (+40 pontos)");
    expect(L.avancou).toContain("Taxa de agendamento foi de 30% para 40% (+10 pontos)");
    expect(L.recomendacoes.some((r) => r.startsWith("Reforçar a escada de atendimento (Sarah até 3 min, Ariadna até 4 min, Mayra até 5 min)"))).toBe(true);
    expect(L.recomendacoes.some((r) => r.startsWith("Principal motivo de perda foi preço particular (4)"))).toBe(true);
    expect(L.recomendacoes.some((r) => r.startsWith("Rituais menos cumpridos:"))).toBe(true);
    const r = resumoDaSemana(dias, agg, L, "iMOV");
    expect(r).toContain("*RELATÓRIO 7 DIAS · IMOV*");
    expect(r).toContain("09/11/2026 a 13/11/2026 · 3 dias lançados");
    expect(r).toContain("*Semana 2:*");
  });

  it("a planilha tem uma linha por dia com todos os blocos, em ordem de data", () => {
    const linhas = linhasCsv([DIA_CHEIO, dias[0]], CONFIG);
    expect(linhas).toHaveLength(3);
    expect(linhas[0]).toContain("Perda: Preço particular");
    expect(linhas[0]).toContain("Agendou: Tauan");
    expect(linhas[0]).toContain("Parecer (Patricia)");
    expect(linhas[1][0]).toBe("2026-11-09");
    expect(linhas[2][0]).toBe(SEXTA);
    expect(linhas[2][1]).toBe("sexta");
    expect(linhas[2]).toContain("Conferido");
    const csv = paraCsv(linhas);
    expect(csv.startsWith("﻿Data;Dia da semana;")).toBe(true);
    expect(csv).toContain(";Ana (Quente, 4 Horário ofertado, Paulo) | Bruno (Morno, 3 Qualificado, Ariadna);");
    expect(paraCsv([["a;b", "diz \"oi\""]])).toBe("﻿\"a;b\";\"diz \"\"oi\"\"\"");
  });
});

describe("nomes da configuração dentro dos textos", () => {
  it("usa os nomes cadastrados em cada papel", () => {
    const n = nomesDe(CONFIG, "iMOV");
    expect(texto("{p1} assume; {p2} aos 3 min; {p3} aos 4; {apoio} liga; {coord} fecha com {gestor} na {empresa}", n)).toBe("Sarah assume; Ariadna aos 3 min; Mayra aos 4; Paulo liga; Tauan fecha com Patricia na iMOV");
  });

  it("sem configuração, cai em rótulos genéricos", () => {
    const n = nomesDe(configVazia(ENG), null);
    expect(texto("{p1} · {apoio} · {coord} · {gestor} · {empresa}", n)).toBe("1ª pessoa da escada · retaguarda do telefone · Coordenação · Gestão · a empresa");
    expect(n.temEquipe).toBe(false);
  });

  it("com equipe de três, a retaguarda do telefone é a coordenação", () => {
    const n = nomesDe({ ...CONFIG, equipe: ["A", "B", "C"] }, null);
    expect(n.apoio).toBe("Tauan");
  });

  it("pessoas do protocolo incluem a coordenação; responsáveis começam por quem lança e quem confere", () => {
    expect(pessoasDoProtocolo(CONFIG)).toEqual(["Sarah", "Ariadna", "Mayra", "Paulo", "Tauan"]);
    expect(responsaveisDoDia(CONFIG)).toEqual(["Tauan", "Patricia", "Sarah", "Ariadna", "Mayra", "Paulo"]);
  });
});

describe("rituais", () => {
  it("normaliza o que vem do banco, inclusive o soSexta antigo", () => {
    expect(normalizarRituais([{ id: "x", hora: "9h", nome: "Abrir", detalhe: "", soSexta: true }, { nome: "Sem id", dia: 9 }, "lixo"])).toEqual([
      { id: "x", hora: "9h", nome: "Abrir", detalhe: "", dia: 5 },
      { id: "r_1", hora: "", nome: "Sem id", detalhe: "", dia: null },
    ]);
  });

  it("ritual de todo dia volta do banco como todo dia, não como domingo", () => {
    const todoDia = normalizarRituais([{ id: "x", hora: "08:00", nome: "Abertura", detalhe: "", dia: null }]);
    expect(todoDia[0].dia).toBeNull();
    expect(rituaisDoDia(todoDia, SEGUNDA)).toHaveLength(1);
    expect(normalizarRituais([{ id: "d", hora: "", nome: "Domingo", detalhe: "", dia: 0 }])[0].dia).toBe(0);
  });

  it("o dia vazio nasce com a meta e o responsável da configuração", () => {
    const d = diaVazio(ENG, SEGUNDA, CONFIG);
    expect(d.meta).toBe(14);
    expect(d.responsavel).toBe("Tauan");
    expect(d.pendentes).toEqual([]);
    expect(MOTIVOS.every((m) => d.perdas[m] == null)).toBe(true);
  });
});
