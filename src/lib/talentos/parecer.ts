import { PILARES, type PilarId } from "@/data/talentos/metodologia";
import {
  calcularAvaliacao,
  listarPilaresReprovados,
  type NotasDosPilares,
  type PesosDaFamilia,
  type ResultadoDaAvaliacao,
} from "./pilares";
import { formatarData, formatarNota } from "./formato";

export type RespostaDeRequisito = "Sim" | "Não" | "N/A";

export interface RequisitoDoParecer {
  rotulo: string;
  exigencia: string;
  atende: RespostaDeRequisito;
}

export type EvidenciasPorPilar = Record<PilarId, string[]>;

export interface DadosDoParecer {
  cliente: string;
  vaga: string;
  familiaNome: string;
  complexidade: string;
  consultora: string;
  data: string;
  rodada: string;
  candidato: string;
  fonte: string;
  pretensao: string;
  requisitos: RequisitoDoParecer[];
  notas: NotasDosPilares;
  evidencias: EvidenciasPorPilar;
  riscos: string;
  pontosAValidar: string;
  proximosPassos: string;
}

export const AVISO_DE_CONFIDENCIALIDADE =
  "Confidencial. Dados pessoais tratados pela BRL Talentos nos termos da LGPD, exclusivamente para a seleção desta vaga; o currículo só permanece no banco de talentos com o consentimento do candidato. Não repasse este documento a terceiros.";

export function linhas(texto: string | null | undefined): string[] {
  return String(texto ?? "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function temEliminatorioReprovado(requisitos: RequisitoDoParecer[]): boolean {
  return requisitos.some((r) => r.atende === "Não");
}

export function avaliarParecer(
  dados: DadosDoParecer,
  pesos: PesosDaFamilia,
): ResultadoDaAvaliacao {
  return calcularAvaliacao(dados.notas, pesos, {
    eliminatorioReprovado: temEliminatorioReprovado(dados.requisitos),
  });
}

function pesoDoPilar(pilar: PilarId, pesos: PesosDaFamilia): number {
  if (pilar === "comportamental") return pesos.peso_comportamental;
  if (pilar === "fit_cultural") return pesos.peso_fit_cultural;
  return pesos.peso_tecnica;
}

export function gerarTextoDoParecer(
  dados: DadosDoParecer,
  pesos: PesosDaFamilia,
): string {
  const resultado = avaliarParecer(dados, pesos);
  const L: string[] = [];

  L.push("PARECER DO CANDIDATO · BRL Talentos");
  L.push(
    `Cliente: ${dados.cliente} · Vaga: ${dados.vaga} · Família: ${dados.familiaNome} · Complexidade: ${dados.complexidade}`,
  );
  L.push(
    `Consultora: ${dados.consultora} · Data: ${formatarData(dados.data)} · ${dados.rodada}`,
  );
  L.push("");
  L.push(
    `Candidato(a): ${dados.candidato} · Fonte: ${dados.fonte} · Pretensão e disponibilidade: ${dados.pretensao}`,
  );
  L.push("");
  L.push("1. Requisitos eliminatórios");
  for (const r of dados.requisitos) {
    L.push(`- ${r.rotulo}: ${r.exigencia} · Atende: ${r.atende}`);
  }
  L.push("");
  L.push("2. Avaliação nos três pilares (nota de 1 a 5)");

  if (resultado.completa) {
    for (const pilar of PILARES) {
      const nota = dados.notas[pilar.id];
      L.push(`- ${pilar.nome}: nota ${nota} (peso ${pesoDoPilar(pilar.id, pesos)})`);
      for (const evidencia of dados.evidencias[pilar.id] ?? []) {
        for (const linha of linhas(evidencia)) L.push(`  · ${linha}`);
      }
    }
    L.push("");
    L.push("3. Resultado");
    L.push(
      `- Aprovado nos três pilares: ${
        resultado.pilaresReprovados.length
          ? `Não (reprovado em ${listarPilaresReprovados(resultado.pilaresReprovados)})`
          : "Sim"
      }`,
    );
    L.push(
      `- Nota final ponderada: ${formatarNota(resultado.notaFinal)} = ${resultado.memoriaDeCalculo} · Aderência: ${Math.round((resultado.aderencia ?? 0) * 100)}%`,
    );
    L.push(`- Recomendação: ${resultado.rotulo}`);
  } else {
    L.push("- Notas incompletas.");
  }

  L.push("");
  L.push("4. Riscos e ressalvas");
  linhas(dados.riscos).forEach((s, i) => L.push(`${i + 1}. ${s}`));
  L.push("");
  L.push("5. Pontos a validar na entrevista com o cliente");
  linhas(dados.pontosAValidar).forEach((s, i) => L.push(`${i + 1}. ${s}`));
  L.push("");
  L.push("6. Próximos passos");
  linhas(dados.proximosPassos).forEach((s, i) => L.push(`${i + 1}. ${s}`));
  L.push("");
  L.push(AVISO_DE_CONFIDENCIALIDADE);

  return L.join("\n");
}

export function parecerVazio(): DadosDoParecer {
  return {
    cliente: "",
    vaga: "",
    familiaNome: "",
    complexidade: "Simples",
    consultora: "",
    data: new Date().toISOString().slice(0, 10),
    rodada: "1ª rodada",
    candidato: "",
    fonte: "",
    pretensao: "",
    requisitos: [
      { rotulo: "Registro profissional", exigencia: "", atende: "N/A" },
      { rotulo: "Formação", exigencia: "", atende: "N/A" },
      { rotulo: "Experiência mínima", exigencia: "", atende: "N/A" },
      { rotulo: "Condições de trabalho", exigencia: "", atende: "N/A" },
    ],
    notas: { comportamental: null, fit_cultural: null, tecnica: null },
    evidencias: { comportamental: ["", ""], fit_cultural: ["", ""], tecnica: ["", ""] },
    riscos: "",
    pontosAValidar: "",
    proximosPassos: "",
  };
}
