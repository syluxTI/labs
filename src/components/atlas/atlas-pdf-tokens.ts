// Atlas brand tokens, mirroring `.atlas-theme.dark` from src/index.css so the
// PDF and the live web UI stay visually aligned.
//
// Live source (HSL → hex):
//   --primary:    87 50% 58%  → #9DC859 (Insight Green, slightly brighter on dark)
//   --background: 0 0% 8%     → #141414
//   --card:       0 0% 11%    → #1C1C1C
//   --foreground: 0 0% 98%    → #FAFAFA
//   --border:     0 0% 18%    → #2E2E2E
//   --muted-fg:   0 0% 60%    → #999999

export const A = {
  green: '#8BBF4A',       // Insight Green — primary on light. Use for body accents.
  greenBright: '#9DC859', // dark-theme primary — covers/eyebrows
  greenDark: '#6E9C37',
  greenSoft: '#1B2810',   // deep green surface for call-outs
  pageBg: '#141414',
  surface: '#1C1C1C',
  surfaceMid: '#222222',
  ink: '#FAFAFA',
  mid: '#999999',
  line: '#2E2E2E',
  white: '#FFFFFF',
  inkOnGreen: '#141414',  // primary-foreground stays dark — green is too bright for white text
} as const;
