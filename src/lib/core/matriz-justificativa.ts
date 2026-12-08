/**
 * Conteúdo do artifact `matriz_justificativa` — o texto que explica a decisão
 * da matriz, escrito pelo `core-derive-signals` logo depois de pontuar os
 * sinais §A4-§A8 e receber a decisão de volta do `core-compute-matriz`.
 *
 * Duas peças:
 *   • `pilares` — por que cada pilar entrou ou ficou de fora, citando as notas.
 *     Renderiza no fim do card do §A5 e vira o `motivo` na Priorização.
 *   • `sintese` — a Síntese Estratégica em três blocos que fecha o Diagnóstico.
 *
 * `content` vem do banco como `Json`, então nada aqui confia no tipo: tudo
 * passa por `parseMatrizJustificativa`, que devolve `null` em vez de deixar um
 * shape quebrado chegar na tela.
 */

import type { Pilar } from "@/lib/core-methodology";

export type PapelPilar = "principal" | "secundario" | "excluido" | "pausado";

export interface PilarJustificativa {
  pilar: Pilar;
  papel: PapelPilar;
  /** "Por que Operação é o pilar principal" */
  titulo: string;
  /** O argumento, citando as notas no formato (5/5). */
  texto: string;
  candidatoProximoCiclo: boolean;
}

export interface SinteseEstrategicaVM {
  dadosRevelam: string;
  coreVaiAtacar: string;
  mudaComoConsequencia: string;
}

export interface MatrizJustificativa {
  geradoEm: string | null;
  modelo: string | null;
  /** Qual cálculo da matriz este texto explica — base da checagem de staleness. */
  matrizComputedAt: string | null;
  porPilar: Partial<Record<Pilar, PilarJustificativa>>;
  sintese: SinteseEstrategicaVM | null;
}

const PILARES: readonly Pilar[] = ["receita", "operacao", "pessoas", "gestao"];
const PAPEIS: readonly PapelPilar[] = [
  "principal",
  "secundario",
  "excluido",
  "pausado",
];

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

/**
 * Narrow do `content` do artifact. Retorna `null` quando não há nada
 * aproveitável — a UI trata ausência e lixo do mesmo jeito.
 */
export function parseMatrizJustificativa(
  content: unknown,
): MatrizJustificativa | null {
  if (!content || typeof content !== "object" || Array.isArray(content)) {
    return null;
  }
  const c = content as Record<string, unknown>;

  const porPilar: Partial<Record<Pilar, PilarJustificativa>> = {};
  if (Array.isArray(c.pilares)) {
    for (const raw of c.pilares) {
      if (!raw || typeof raw !== "object") continue;
      const p = raw as Record<string, unknown>;
      const pilar = p.pilar as Pilar;
      const texto = str(p.texto);
      if (!PILARES.includes(pilar) || !texto) continue;
      const papel = PAPEIS.includes(p.papel as PapelPilar)
        ? (p.papel as PapelPilar)
        : "excluido";
      porPilar[pilar] = {
        pilar,
        papel,
        titulo: str(p.titulo) ?? `Por que ${pilar}`,
        texto,
        candidatoProximoCiclo: p.candidato_proximo_ciclo === true,
      };
    }
  }

  let sintese: SinteseEstrategicaVM | null = null;
  if (c.sintese && typeof c.sintese === "object") {
    const s = c.sintese as Record<string, unknown>;
    const dadosRevelam = str(s.dados_revelam);
    const coreVaiAtacar = str(s.core_vai_atacar);
    const mudaComoConsequencia = str(s.muda_como_consequencia);
    // Uma coluna só não é uma síntese — ou vem inteira, ou não vem.
    if (dadosRevelam && coreVaiAtacar && mudaComoConsequencia) {
      sintese = { dadosRevelam, coreVaiAtacar, mudaComoConsequencia };
    }
  }

  if (Object.keys(porPilar).length === 0 && !sintese) return null;

  return {
    geradoEm: str(c.generated_at),
    modelo: str(c.model),
    matrizComputedAt: str(c.matriz_computed_at),
    porPilar,
    sintese,
  };
}

/**
 * O texto foi escrito antes da última alteração da matriz?
 *
 * Acontece quando o staff sobrescreve a decisão à mão (`MatrizDecisaoCard` →
 * `core-compute-matriz` direto, sem passar pelo derive-signals). Regerar
 * sozinho nessa hora re-derivaria os sinais e apagaria o ajuste manual — então
 * a tela sinaliza em vez de silenciar.
 */
export function isJustificativaDesatualizada(
  justificativa: MatrizJustificativa | null,
  matrizComputedAt: string | null | undefined,
): boolean {
  if (!justificativa?.matrizComputedAt || !matrizComputedAt) return false;
  return (
    new Date(matrizComputedAt).getTime() >
    new Date(justificativa.matrizComputedAt).getTime()
  );
}
