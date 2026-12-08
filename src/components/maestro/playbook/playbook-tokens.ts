// Shared design tokens for the Playbook PDF and its per-activity renderers.
// Single source so PlaybookPdf.tsx and every activity renderer stay
// visually coherent on the dark Maestro brand.

export const C = {
  red: '#E63534',        // Trustfire Red — primary accent
  redDark: '#B41B1A',
  redSoft: '#2A0E0E',    // deep red surface for action callouts
  pageBg: '#0A0A0A',     // near-black page background
  surface: '#1A1A1A',    // recap callouts, snapshot tiles, neutral panels
  surfaceMid: '#222222', // slightly lighter inset for nested cards
  ink: '#F2F2F2',        // body text (near-white)
  mid: '#9A9A9A',        // muted captions / non-red eyebrows
  line: '#262626',       // hairlines on dark
  white: '#FFFFFF',      // pure white reserved for cover/chapter titles

  // Semantic accents used by per-activity renderers to mirror the live
  // activity UI (Tailwind destructive / emerald-400 / amber-400 / etc).
  destructive: '#F87171',  // red-400 — objection text, errors
  emerald: '#34D399',      // emerald-400 — best-answer / positive accents
  amber: '#F59E0B',        // amber-400 — warnings / "atenção"
  sky: '#38BDF8',          // sky-400 — informational accents
  violet: '#A78BFA',        // violet-400 — secondary highlight
} as const;
