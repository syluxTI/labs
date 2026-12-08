import type { ProgramDay } from './types';
import { essenciaisIa } from './essenciais-ia';
import { branding } from './branding';
import { marketing } from './marketing';
import { vendas } from './vendas';
import { iaPratica } from './ia-pratica';

// 5 content-based manuals (replaces the previous 3-day structure).
// Each manual's `day` field is the track number used by unlock-utils to
// compute linear positions (1..43 total modules across manuals).
export const maestroProgram: ProgramDay[] = [
  essenciaisIa, // day 1 · 3 blocos
  branding,     // day 2 · 10 blocos
  marketing,    // day 3 · 7 blocos
  vendas,       // day 4 · 12 blocos
  iaPratica,    // day 5 · 11 blocos
];
