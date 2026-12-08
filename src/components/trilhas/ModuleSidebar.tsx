import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Play, Check, Lock } from "lucide-react";
import {
  CIRCULO_POR_ESTADO,
  estadoDaAula,
  legendaDoEstado,
  LINHA_POR_ESTADO,
} from "@/lib/academia/estado-aula";
import type { TrilhaModulo, TrilhaAula } from "@/hooks/useTrilhas";

interface ModuleSidebarProps {
  modulos: TrilhaModulo[];
  selectedAulaId: string | null;
  onSelectAula: (aula: TrilhaAula) => void;
  completedAulaIds?: Set<string>;
  isUnlocked?: (aulaId: string) => boolean;
}

export function ModuleSidebar({ modulos, selectedAulaId, onSelectAula, completedAulaIds, isUnlocked }: ModuleSidebarProps) {
  // Default open the module that contains the selected aula
  const activeModule = modulos.find((m) =>
    m.aulas.some((a) => a.id === selectedAulaId)
  );

  return (
    <div className="h-full overflow-y-auto">
      <Accordion
        type="multiple"
        defaultValue={activeModule ? [activeModule.id] : modulos.length > 0 ? [modulos[0].id] : []}
      >
        {modulos.map((modulo) => {
          const feitas = modulo.aulas.filter((a) => completedAulaIds?.has(a.id)).length;
          return (
          <AccordionItem key={modulo.id} value={modulo.id} className="border-b border-border">
            <AccordionTrigger className="px-4 py-3 text-sm font-medium hover:no-underline">
              <span className="flex flex-1 items-center justify-between gap-2 pr-2 text-left">
                <span>{modulo.title}</span>
                {/* Quantas aulas faltam, sem precisar abrir o módulo. */}
                {modulo.aulas.length > 0 && (
                  <span className="shrink-0 text-xs font-normal text-muted-foreground">
                    {feitas}/{modulo.aulas.length}
                  </span>
                )}
              </span>
            </AccordionTrigger>
            <AccordionContent className="pb-3 px-3">
              <div className="space-y-2">
                {modulo.aulas.map((aula) => {
                  const isSelected = aula.id === selectedAulaId;
                  // Mesma linguagem de estados da visão geral da trilha: um item
                  // marcado de um jeito lá e de outro aqui é bug de percepção.
                  const estado = estadoDaAula({
                    concluida: !!completedAulaIds?.has(aula.id),
                    bloqueada: isUnlocked ? !isUnlocked(aula.id) : false,
                    emFoco: isSelected,
                  });
                  return (
                    <button
                      key={aula.id}
                      onClick={() => onSelectAula(aula)}
                      className={`w-full flex items-start gap-3 rounded-lg border p-3 text-left text-sm transition-colors ${LINHA_POR_ESTADO[estado]} ${
                        isSelected ? "font-semibold shadow-sm" : "hover:shadow-sm"
                      }`}
                    >
                      <div
                        className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${CIRCULO_POR_ESTADO[estado]}`}
                      >
                        {estado === "bloqueada" ? (
                          <Lock className="w-3 h-3" />
                        ) : estado === "concluida" ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Play className="w-3 h-3 ml-0.5" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className={`leading-snug ${estado === "concluida" ? "text-muted-foreground" : "text-foreground"}`}>
                          {aula.title}
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {legendaDoEstado(estado, aula.duration)}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </AccordionContent>
          </AccordionItem>
          );
        })}
      </Accordion>
    </div>
  );
}
