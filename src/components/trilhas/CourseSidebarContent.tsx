import { useState, useMemo } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { ModuleSidebar } from "./ModuleSidebar";
import { PROGRAM_BANNERS } from "./ModuleCardGrid";
import type { TrilhaModulo, TrilhaAula } from "@/hooks/useTrilhas";

interface CourseSidebarContentProps {
  programName: string;
  modulos: TrilhaModulo[];
  selectedAulaId: string | null;
  onSelectAula: (aula: TrilhaAula) => void;
  completedAulaIds: Set<string>;
  isUnlocked?: (aulaId: string) => boolean;
}

export function CourseSidebarContent({
  programName,
  modulos,
  selectedAulaId,
  onSelectAula,
  completedAulaIds,
  isUnlocked,
}: CourseSidebarContentProps) {
  const [search, setSearch] = useState("");

  const bannerUrl = PROGRAM_BANNERS[programName] ?? null;

  const totalAulas = useMemo(
    () => modulos.reduce((acc, m) => acc + m.aulas.length, 0),
    [modulos],
  );

  const completedCount = useMemo(
    () => modulos.reduce((acc, m) => acc + m.aulas.filter((a) => completedAulaIds.has(a.id)).length, 0),
    [modulos, completedAulaIds],
  );

  const percentage = totalAulas > 0 ? Math.round((completedCount / totalAulas) * 100) : 0;

  const filteredModulos = useMemo(() => {
    if (!search.trim()) return modulos;
    const q = search.toLowerCase();
    return modulos
      .map((m) => ({
        ...m,
        aulas: m.aulas.filter((a) => a.title.toLowerCase().includes(q)),
      }))
      .filter((m) => m.aulas.length > 0);
  }, [modulos, search]);

  return (
    <div className="flex flex-col h-full">
      {bannerUrl && (
        <img
          src={bannerUrl}
          alt={programName}
          className="w-full aspect-video object-cover"
        />
      )}

      {/* Faixa da marca, mesma linguagem do cabeçalho das telas. Aqui ela
          também separa o índice do conteúdo, que antes eram dois blocos
          brancos encostados. */}
      <div className="bg-brl-band px-4 py-4 text-brl-band-foreground">
        <h3 className="text-sm font-semibold">{programName}</h3>
        <div className="mt-2 flex items-center gap-2">
          <Progress value={percentage} className="h-1.5 flex-1 bg-white/20 [&>div]:bg-white" />
          <span className="whitespace-nowrap text-xs text-white/70">{percentage}%</span>
        </div>
        <p className="mt-1 text-xs text-white/70">
          {completedCount} de {totalAulas} aulas concluídas
        </p>
      </div>

      <div className="px-4 py-3 border-b border-border">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Pesquisar aula"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-8 h-8 text-sm"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        <ModuleSidebar
          modulos={filteredModulos}
          selectedAulaId={selectedAulaId}
          onSelectAula={onSelectAula}
          completedAulaIds={completedAulaIds}
          isUnlocked={isUnlocked}
        />
      </div>
    </div>
  );
}
