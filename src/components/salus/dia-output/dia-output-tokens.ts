// Design tokens for the Pulso per-day PDF. Same values as the legacy
// bloco-output tokens — Pulso Mindful Blue on dark theme — kept local so the
// dia-output module can be evolved independently of bloco-output (which is
// being retired).

export const C = {
  accent: '#5EC3E6',        // Pulso primary accent (Mindful Blue)
  accentBright: '#7DD3F0',  // brighter shade for dark-bg eyebrows
  accentDark: '#3BA8CE',
  accentSoft: '#08222B',    // deep blue surface for callouts
  pageBg: '#0A0A0A',        // near-black page background (salus-theme dark)
  surface: '#1A1A1A',       // recap callouts, snapshot tiles
  surfaceMid: '#222222',
  ink: '#F2F2F2',
  mid: '#9A9A9A',
  line: '#262626',
  white: '#FFFFFF',
} as const;

/** Color mapping for SalusPrioridade.tag — used to colour the tag pill on
 *  prioridade cards. */
export const PRIORIDADE_TAG_COLORS: Record<string, string> = {
  estrategia: '#A78BFA',  // violet
  execucao: C.accent,
  pessoas: '#38BDF8',     // sky
  financeiro: '#F59E0B',  // amber
  cultura: '#F472B6',     // pink
  comercial: '#34D399',   // emerald
};
