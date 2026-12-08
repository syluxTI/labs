import { useMemo } from "react";
import { Card } from "@/components/ui/card";
import { BookOpen } from "lucide-react";
import type { TrilhaModulo } from "@/hooks/useTrilhas";

/** Banner images per program — AlpaClass CDN, or a local asset under `public/images/trilhas/`. */
export const PROGRAM_BANNERS: Record<string, string> = {
  "BRL Onboarding": "https://d1tumxpvm7f0a4.cloudfront.net/app/courses/thumbnail/1701301/VANGUARD-2026--1920x1080--png",
  "Finanças": "/images/trilhas/financas-vanguard-2026.png",
  "Marketing Digital": "https://d1tumxpvm7f0a4.cloudfront.net/app/courses/thumbnail/1701141/MARKETING-DIGITAL---VANGUARD-2026--1345x1066--png",
  "Vendas": "https://d1tumxpvm7f0a4.cloudfront.net/app/courses/thumbnail/1701293/VENDAS---VANGUARD-2026--1920x1080--png-png",
  "Cultura e Liderança": "https://d1tumxpvm7f0a4.cloudfront.net/app/courses/thumbnail/1701178/CULTURA-E-LIDERAN--A---VANGUARD-2026--1920x1080--png",
  "Gestão Empresarial": "https://d1tumxpvm7f0a4.cloudfront.net/app/courses/thumbnail/1701149/GEST--O-EMPRESARIAL---VANGUARD-2026--1920x1080--png",
  "Planejamento Estratégico": "https://d1tumxpvm7f0a4.cloudfront.net/app/courses/thumbnail/1701176/PLANEJAMENTO-ESTRAT--GICO---VANGUARD-2026--1345x1066--png",
  "Vanguard": "https://d1tumxpvm7f0a4.cloudfront.net/app/courses/thumbnail/1701170/CAPA---B--NUS-png",
  "Monitoria Semanal": "https://d1tumxpvm7f0a4.cloudfront.net/app/courses/thumbnail/1701145/CAPA---MONITORIA-SEMANAL-png",
};

export interface ProgramGroup {
  name: string;
  modulos: TrilhaModulo[];
  totalAulas: number;
  thumbnail: string | null;
}

/** Programs hidden from the Trilhas grid. */
const HIDDEN_PROGRAMS = new Set(["AGAPE", "Falcon", "BRL Onboarding"]);

/** Group modules by program prefix (text before " | "). */
export function groupByProgram(modulos: TrilhaModulo[]): ProgramGroup[] {
  const map = new Map<string, TrilhaModulo[]>();

  for (const m of modulos) {
    const pipeIdx = m.title.indexOf(" | ");
    const key = pipeIdx > 0 ? m.title.slice(0, pipeIdx) : m.title;
    if (HIDDEN_PROGRAMS.has(key)) continue;
    const list = map.get(key) || [];
    list.push(m);
    map.set(key, list);
  }

  return Array.from(map.entries())
    .map(([name, mods]) => {
      const allAulas = mods.flatMap((m) => m.aulas);
      const thumbnail = PROGRAM_BANNERS[name] ?? allAulas[0]?.thumbnail_url ?? null;
      return { name, modulos: mods, totalAulas: allAulas.length, thumbnail };
    })
    // Hide empty programs (e.g. "Bônus" with 0 aulas).
    .filter((p) => p.totalAulas > 0);
}

interface ModuleCardGridProps {
  modulos: TrilhaModulo[];
  onSelectProgram: (programName: string) => void;
}

export function ModuleCardGrid({ modulos, onSelectProgram }: ModuleCardGridProps) {
  const programs = useMemo(() => groupByProgram(modulos), [modulos]);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 animate-fade-in">
      {programs.map((program) => (
        <Card
          key={program.name}
          className="group cursor-pointer overflow-hidden transition-shadow hover:shadow-md"
          onClick={() => onSelectProgram(program.name)}
        >
          <div className="aspect-video relative overflow-hidden">
            {program.thumbnail ? (
              <img
                src={program.thumbnail}
                alt={program.name}
                className="w-full h-full object-cover transition-transform group-hover:scale-[1.03]"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center">
                <BookOpen className="w-10 h-10 text-primary/40" />
              </div>
            )}
          </div>
          <div className="p-4">
            <h3 className="font-semibold text-sm line-clamp-2">{program.name}</h3>
            <p className="text-xs text-muted-foreground mt-1">
              {program.totalAulas} {program.totalAulas === 1 ? "aula" : "aulas"}
            </p>
          </div>
        </Card>
      ))}
    </div>
  );
}
