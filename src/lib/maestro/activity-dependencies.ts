// BRL-340: quais atividades CONSOMEM o resultado de outra atividade.
//
// Serve ao diálogo de "Não possuo esses dados": antes de confirmar o skip, o
// cliente precisa ver que pular a atividade X vai degradar a atividade Y — e
// quais são elas, pelo nome.
//
// Este mapa é montado a partir das dependências que EXISTEM DE FATO no código
// hoje, não de uma leitura editorial do currículo:
//
//   1. `bloco-4-posicionamento` — 6 atividades de marketing declaram
//      POSICIONAMENTO_SOURCE no seu PREREQS (src/hooks/maestro/useActivityPrereqs.ts),
//      usando o campo `publico` que o Posicionamento produz. Quatro delas
//      repetem a aresta no servidor, devolvendo 400 com
//      `missing_prereqs: [{ activity_key: "bloco-4-posicionamento" }]`.
//
//   2. `vendas-bloco-3-icp` — `vendas-bloco-3-script-vendas` lê o OUTPUT do ICP
//      via fetchLatestOutputByKey (supabase/functions/maestro-activity-vendas-script/index.ts:78)
//      e recusa a geração sem ele. É a única dependência real de output no
//      Maestro.
//
// Playbook e Planejamento ficam DE FORA deste mapa de propósito: eles consomem
// as 38 atividades-fonte e apareceriam em quase toda entrada, virando ruído.
// Quem responde por eles é `capstonesFor()`.
//
// NOTA: `ICP_SOURCE` está exportado em useActivityPrereqs.ts mas nenhum
// componente o consome — a dependência do ICP é só a de output acima. Se algum
// dia um componente passar a declarar ICP_SOURCE, some-o aqui.

import { activityHref } from './activity-catalog';
import { PLAYBOOK_SOURCE_KEYS } from './playbook-sources';
import { PLANEJAMENTO_SOURCE_KEYS } from './planejamento-sources';

export type DependencyVia = 'field' | 'output';

export interface ActivityDependent {
  /** Atividade que consome. */
  activityKey: string;
  /** Rótulo humano, para o diálogo. */
  label: string;
  /**
   * 'field'  — perde o pré-preenchimento (o cliente ainda consegue fazer,
   *            digitando na mão).
   * 'output' — consome o resultado direto; sem ele a atividade não gera.
   */
  via: DependencyVia;
  /** O que exatamente essa atividade perde. Frase curta, mostrada na lista. */
  note: string;
  /**
   * Rota, para as atividades que NÃO estão embutidas num bloco do programa e
   * portanto não são resolvíveis por `locateActivity` — hoje só o Script de
   * vendas, que tem página própria sob ToolsGuard. Quando ausente, o consumidor
   * deve cair em `activityHref(activityKey)`.
   */
  href?: string;
}

const PUBLICO_NOTE = 'não vai puxar o público-alvo automaticamente';

const DEPENDENTS: Record<string, readonly ActivityDependent[]> = {
  'bloco-4-posicionamento': [
    { activityKey: 'mkt-bloco-4-canais-midia', label: 'Canais de mídia', via: 'field', note: PUBLICO_NOTE },
    { activityKey: 'mkt-bloco-4-ia-anuncios', label: 'IA para anúncios', via: 'field', note: PUBLICO_NOTE },
    { activityKey: 'mkt-bloco-5-email-nutricao', label: 'E-mail de nutrição', via: 'field', note: PUBLICO_NOTE },
    { activityKey: 'mkt-bloco-5-isca-digital', label: 'Isca digital', via: 'field', note: PUBLICO_NOTE },
    { activityKey: 'mkt-bloco-5-oferta-irresistivel', label: 'Oferta irresistível', via: 'field', note: PUBLICO_NOTE },
    { activityKey: 'mkt-bloco-5-stack-marketing', label: 'Stack de marketing', via: 'field', note: PUBLICO_NOTE },
  ],
  'vendas-bloco-3-icp': [
    {
      activityKey: 'vendas-bloco-3-script-vendas',
      label: 'Script de vendas',
      via: 'output',
      note: 'não vai conseguir gerar — o script é construído em cima do ICP',
      href: '/maestro/script-vendas',
    },
  ],
};

/** Atividades que consomem o resultado de `activityKey`. Vazio se nenhuma. */
export function dependentsOf(activityKey: string): readonly ActivityDependent[] {
  return DEPENDENTS[activityKey] ?? [];
}

/**
 * Link para a atividade dependente. Usa o `href` explícito quando a atividade
 * não vive num bloco; senão resolve pelo programa. `null` = sem link (a lista
 * ainda mostra o nome).
 */
export function dependentHref(
  dep: ActivityDependent,
  target?: { businessId?: string | null; productId?: string | null } | null,
): string | null {
  return dep.href ?? activityHref(dep.activityKey, target);
}

/** true se pular esta atividade impede alguma outra de ser gerada. */
export function hasBlockingDependents(activityKey: string): boolean {
  return dependentsOf(activityKey).some((d) => d.via === 'output');
}

export type CapstoneId = 'playbook' | 'planejamento';

const PLAYBOOK_KEY_SET = new Set<string>(PLAYBOOK_SOURCE_KEYS);
const PLANEJAMENTO_KEY_SET = new Set<string>(PLANEJAMENTO_SOURCE_KEYS);

export const CAPSTONE_LABELS: Record<CapstoneId, string> = {
  playbook: 'Playbook',
  planejamento: 'Planejamento',
};

/** Quais documentos finais são alimentados por esta atividade. */
export function capstonesFor(activityKey: string): CapstoneId[] {
  const out: CapstoneId[] = [];
  if (PLAYBOOK_KEY_SET.has(activityKey)) out.push('playbook');
  if (PLANEJAMENTO_KEY_SET.has(activityKey)) out.push('planejamento');
  return out;
}

/** Todas as keys citadas no mapa (dos dois lados) — usado pelo teste de guarda. */
export function allDependencyKeys(): string[] {
  const keys = new Set<string>();
  for (const [source, deps] of Object.entries(DEPENDENTS)) {
    keys.add(source);
    for (const d of deps) keys.add(d.activityKey);
  }
  return [...keys];
}
