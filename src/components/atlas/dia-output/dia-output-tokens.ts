// Design tokens for the Atlas per-day PDF. Same values as the legacy
// bloco-output tokens — Atlas green on dark theme — kept local so the
// dia-output module can be evolved independently of bloco-output (which is
// being retired).

export const C = {
  green: '#8BBF4A',       // Atlas primary accent
  greenBright: '#9DC859', // brighter shade for dark-bg eyebrows
  greenDark: '#5F8C2F',
  greenSoft: '#102009',   // deep green surface for callouts
  pageBg: '#0A0A0A',      // near-black page background (atlas-theme dark)
  surface: '#1A1A1A',     // recap callouts, snapshot tiles
  surfaceMid: '#222222',
  ink: '#F2F2F2',
  mid: '#9A9A9A',
  line: '#262626',
  white: '#FFFFFF',
} as const;

/** Color mapping for AtlasPrioridade.tag — used to colour the tag pill on
 *  prioridade cards. */
export const PRIORIDADE_TAG_COLORS: Record<string, string> = {
  estrategia: '#A78BFA',  // violet
  execucao: C.green,
  pessoas: '#38BDF8',     // sky
  financeiro: '#F59E0B',  // amber
  cultura: '#F472B6',     // pink
  comercial: '#34D399',   // emerald
};
