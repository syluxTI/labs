/**
 * As regras de "o slot está resolvido?" da Imersão, puras e num lugar só.
 *
 * Módulo sem dependência de Supabase/React de propósito: `usePhaseQuests` e
 * `DocumentosFriosPage` precisam da mesma regra que o teste exercita, e
 * enquanto ela morava dentro de `useOnboardingDocuments` cada teste que
 * mockava aquele módulo reescrevia a regra à mão — duas cópias livres para
 * divergir do gate de verdade.
 *
 * Espelhadas server-side em `core.fase_complete('imersao')` (migration
 * 20260811160000) e nas edge functions `core-conclude-doc-validation` e
 * `core-confirm-imersao-docs`. Todas precisam concordar.
 */

/**
 * Reprovar É avaliar. O consultor olhou o arquivo e concluiu que ele não
 * serve como evidência — decisão tomada, slot resolvido. O cliente NÃO
 * precisa reenviar, e o ciclo segue para o Diagnóstico. O reprovado só não
 * entra na nota: nota é evidência, e evidência que não presta não pontua.
 *
 * O que trava é documento que ninguém decidiu ainda (`pending` e qualquer
 * outro estado não-terminal) — aí falta o trabalho do consultor, não do
 * cliente.
 */
export const isEvaluated = (doc: {
  analysis_status?: string | null;
}): boolean =>
  doc.analysis_status === "approved" || doc.analysis_status === "rejected";

/** Linha marker de "não possui o documento" (BRL-314) — sem arquivo, só o
 *  registro da declaração do cliente. */
export const isNotAvailableMarker = (doc: {
  analysis_status?: string | null;
}): boolean => doc.analysis_status === "not_available";

export interface DocValidationRow {
  slot: string;
  file_path?: string | null;
  analysis_status?: string | null;
}

/** O que o ciclo diz sobre a etapa de envio — `core.cycles`. */
export interface DocClientStage {
  current_fase?: string | null;
  /** Cliente clicou "Concluir esta etapa" (core-confirm-imersao-docs). */
  imersao_docs_confirmed_at?: string | null;
}

/**
 * O cliente ainda deve documentos?
 *
 * Duas saídas do "ainda deve", e as duas importam: ou ele confirmou o envio
 * (`imersao_docs_confirmed_at`, que a edge function só estampa com os 38 slots
 * resolvidos), ou o ciclo já passou da Imersão — aí a etapa fechou e cobrar
 * slot faltando é ruído. A segunda existe por causa dos ciclos antigos: 8
 * engagements em produção estão no Diagnóstico com menos de 38 slots, de
 * quando a regra do "não possui" ainda não existia.
 *
 * Sem ciclo (engagement recém-criado) o cliente ainda deve tudo.
 */
export function clienteAindaEnviaDocs(
  cycle: DocClientStage | null | undefined,
): boolean {
  if (!cycle) return true;
  if (cycle.imersao_docs_confirmed_at) return false;
  return (cycle.current_fase ?? "imersao") === "imersao";
}

export interface ClientDocGapInput {
  /** Todas as linhas dos engagements — não só as pendentes. */
  docs: ReadonlyArray<{ engagement_id: string; slot: string }>;
  engagements: ReadonlyArray<{ id: string; cycle?: DocClientStage | null }>;
  /** Quantos slots a Imersão pede por engagement (hoje 38). */
  slotsPorEngagement: number;
}

export interface ClientDocGap {
  /** Slots que o cliente ainda não resolveu (nem arquivo, nem "não possuo"). */
  slotsFaltando: number;
  /** Denominador do "N de M": só os engagements que ainda esperam o cliente. */
  slotsEsperados: number;
  /** Há documento que ainda depende do cliente, não do consultor. */
  aguardandoCliente: boolean;
}

/**
 * Quanto ainda está com o CLIENTE — a metade da fila que a tela não tinha.
 *
 * "Nenhum documento pendente de avaliação" e "nenhum documento enviado" davam
 * a mesma resposta vazia, e a tela lia as duas como "está tudo avaliado". Aqui
 * a diferença aparece: falta trabalho do cliente ou não falta.
 *
 * Qualquer linha resolve o slot — arquivo, "não possui" ou reprovado —, a
 * mesma regra de `core-confirm-imersao-docs`, que é quem libera o cliente a
 * concluir a etapa. Divergir dela faria a tela cobrar documento que o gate de
 * verdade já dá por resolvido.
 */
export function summarizeClientDocGap({
  docs,
  engagements,
  slotsPorEngagement,
}: ClientDocGapInput): ClientDocGap {
  const resolvidos = new Map<string, Set<string>>();
  for (const doc of docs) {
    let slots = resolvidos.get(doc.engagement_id);
    if (!slots) {
      slots = new Set();
      resolvidos.set(doc.engagement_id, slots);
    }
    slots.add(doc.slot);
  }

  let slotsFaltando = 0;
  let slotsEsperados = 0;
  for (const engagement of engagements) {
    if (!clienteAindaEnviaDocs(engagement.cycle)) continue;
    slotsEsperados += slotsPorEngagement;
    const feitos = resolvidos.get(engagement.id)?.size ?? 0;
    slotsFaltando += Math.max(0, slotsPorEngagement - feitos);
  }

  return {
    slotsFaltando,
    slotsEsperados,
    aguardandoCliente: slotsFaltando > 0,
  };
}

export interface DocValidationTally {
  /** Slots com ao menos um arquivo real (marker não é arquivo). */
  total: number;
  /** Desses, quantos têm todo arquivo já avaliado — aprovado ou reprovado. */
  resolved: number;
  /** Slots que ainda travam: têm arquivo que o consultor não avaliou. */
  pendingSlots: string[];
}

/**
 * Quais slots ainda travam a validação dos documentos da Imersão.
 *
 * Um slot trava enquanto tem arquivo que o consultor não avaliou. Aprovado e
 * reprovado são os dois desfechos de uma avaliação — ambos resolvem o slot
 * (ver `isEvaluated`).
 *
 * O marker "não possui" não entra na conta: sem arquivo, não há o que avaliar.
 */
export function tallyDocValidation(
  docs: readonly DocValidationRow[],
): DocValidationTally {
  const withFile = new Set<string>();
  const blocking = new Set<string>();

  for (const doc of docs) {
    if (isNotAvailableMarker(doc) || !doc.file_path) continue;
    withFile.add(doc.slot);
    if (!isEvaluated(doc)) blocking.add(doc.slot);
  }

  const pendingSlots = [...withFile].filter((slot) => blocking.has(slot));

  return {
    total: withFile.size,
    resolved: withFile.size - pendingSlots.length,
    pendingSlots,
  };
}
