import type { CicloMaturidade, Fase } from "@/lib/core-methodology";

export const ALL = "all";

export const PERIOD_OPTIONS = [
  { value: 7, label: "7 dias" },
  { value: 30, label: "30 dias" },
  { value: 90, label: "90 dias" },
] as const;

export interface FilterState {
  cs: string;
  fase: Fase | typeof ALL;
  ciclo: CicloMaturidade | typeof ALL;
  period: number;
  search: string;
}
