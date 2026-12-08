// Pulso brand tokens, mirroring `.salus-theme.dark` from src/index.css so the
// PDF and the live web UI stay visually aligned.
//
// Live source (HSL → hex):
//   --primary:    195 75% 68%  → #7DD3F0 (Mindful Blue, slightly brighter on dark)
//   --background: 0 0% 8%      → #141414
//   --card:       0 0% 11%     → #1C1C1C
//   --foreground: 0 0% 98%     → #FAFAFA
//   --border:     0 0% 18%     → #2E2E2E
//   --muted-fg:   0 0% 60%     → #999999

export const A = {
  accent: '#5EC3E6',        // Mindful Blue — primary on light. Use for body accents.
  accentBright: '#7DD3F0',  // dark-theme primary — covers/eyebrows
  accentDark: '#3BA8CE',
  accentSoft: '#0C2A33',    // deep blue surface for call-outs
  pageBg: '#141414',
  surface: '#1C1C1C',
  surfaceMid: '#222222',
  ink: '#FAFAFA',
  mid: '#999999',
  line: '#2E2E2E',
  white: '#FFFFFF',
  inkOnAccent: '#141414',   // primary-foreground stays dark — the blue is too bright for white text
} as const;
