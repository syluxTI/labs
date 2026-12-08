import { useEffect, useRef } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Check, Lock, Play, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { MaterialsList } from "./MaterialsList";
import type { TrilhaModulo } from "@/hooks/useTrilhas";
import vanguardAulaThumb from "@/assets/VANGUARD - BRL LABS (1920x1080).webp";

interface AulaCardGridProps {
  programName: string;
  modulos: TrilhaModulo[];
  isUnlocked: (aulaId: string) => boolean;
  onSelectAula: (moduloId: string, aulaId: string) => void;
  onBack: () => void;
  /** Aula to auto-scroll into view on mount (typically the next unfinished one). */
  currentAulaId?: string | null;
  /** When provided, renders a delete button on each card (admin only). */
  onDeleteAula?: (aulaId: string, title: string) => void;
  /** IDs of aulas the current user has already completed — drives the "Assistido" badge. */
  completedAulaIds?: Set<string>;
}

/** Programs that keep their original per-aula thumbnails instead of the unified VANGUARD image. */
const LEGACY_THUMBNAIL_PROGRAMS = new Set(["Monitoria Semanal"]);

/** Extract a thumbnail URL from a Panda Video embed URL. */
function pandaThumbnail(pandaUrl: string): string | null {
  const match = pandaUrl.match(/[?&]v=([a-f0-9-]+)/);
  if (!match) return null;
  return `https://b-vz-7b5690ca-b56.tv.pandavideo.com.br/${match[1]}/thumbnail.jpg`;
}

/** Strip the program prefix from a module title to get the sub-module name. */
function subModuleName(title: string, programName: string): string {
  const prefix = programName + " | ";
  if (title.startsWith(prefix)) {
    return title.slice(prefix.length);
  }
  return title;
}

export function AulaCardGrid({ programName, modulos, isUnlocked, onSelectAula, onBack, currentAulaId, onDeleteAula, completedAulaIds }: AulaCardGridProps) {
  const showSubHeaders = modulos.length > 1;
  const useLegacyThumbnails = LEGACY_THUMBNAIL_PROGRAMS.has(programName);
  const { toast } = useToast();
  const currentCardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!currentAulaId || !currentCardRef.current) return;
    // Defer a tick so the fade-in animation doesn't fight the scroll.
    const id = window.setTimeout(() => {
      currentCardRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 100);
    return () => window.clearTimeout(id);
  }, [currentAulaId]);

  const handleClick = (moduloId: string, aulaId: string) => {
    if (!isUnlocked(aulaId)) {
      toast({
        title: "Aula bloqueada",
        description: "Conclua as Atividades da aula anterior para desbloquear esta.",
        variant: "destructive",
      });
      return;
    }
    onSelectAula(moduloId, aulaId);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={onBack} className="gap-1.5">
          <ArrowLeft className="w-4 h-4" />
          Voltar
        </Button>
        <h2 className="text-xl font-semibold">{programName}</h2>
      </div>

      {modulos.map((modulo) => (
        <div key={modulo.id} className="space-y-3">
          {showSubHeaders && (
            <h3 className="text-sm font-medium text-muted-foreground">
              {subModuleName(modulo.title, programName)}
            </h3>
          )}

          {modulo.materiais?.length > 0 && (
            <MaterialsList materiais={modulo.materiais} />
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {modulo.aulas.map((aula) => {
              const locked = !isUnlocked(aula.id);
              const thumb = useLegacyThumbnails
                ? aula.thumbnail_url || pandaThumbnail(aula.panda_video_url)
                : vanguardAulaThumb;
              const isCurrent = aula.id === currentAulaId;
              const isCompleted = completedAulaIds?.has(aula.id) ?? false;
              return (
                <Card
                  key={aula.id}
                  ref={isCurrent ? currentCardRef : undefined}
                  className={`group overflow-hidden transition-shadow ${
                    locked
                      ? "cursor-not-allowed opacity-60"
                      : "cursor-pointer hover:shadow-md"
                  } ${isCurrent ? "ring-2 ring-brl-primary" : ""}`}
                  onClick={() => handleClick(modulo.id, aula.id)}
                >
                  <div className="aspect-video relative overflow-hidden">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={aula.title}
                        className={`w-full h-full object-cover transition-transform ${
                          locked ? "" : "group-hover:scale-[1.03]"
                        }`}
                      />
                    ) : (
                      <div className="w-full h-full bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center">
                        <Play className="w-10 h-10 text-primary/40" />
                      </div>
                    )}
                    {locked ? (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/60">
                        <div className="w-12 h-12 rounded-full bg-white/90 flex items-center justify-center">
                          <Lock className="w-5 h-5 text-foreground" />
                        </div>
                      </div>
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/20 transition-colors">
                        <div className="w-12 h-12 rounded-full bg-white/90 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                          <Play className="w-5 h-5 text-primary fill-primary ml-0.5" />
                        </div>
                      </div>
                    )}
                    {isCompleted && !locked && (
                      <div
                        className="absolute top-2 left-2 flex items-center gap-1 rounded-full bg-[#686868] pl-1.5 pr-2.5 py-1 text-white shadow-md ring-2 ring-white"
                        title="Aula assistida"
                      >
                        <span className="flex items-center justify-center w-5 h-5 rounded-full bg-white/25">
                          <Check className="w-3.5 h-3.5" strokeWidth={3} />
                        </span>
                        <span className="text-xs font-semibold tracking-wide">Assistido</span>
                      </div>
                    )}
                    {aula.duration && (
                      <span className="absolute bottom-2 right-2 bg-black/70 text-white text-xs px-1.5 py-0.5 rounded">
                        {aula.duration}
                      </span>
                    )}
                    {onDeleteAula && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteAula(aula.id, aula.title);
                        }}
                        className="absolute top-2 right-2 w-8 h-8 rounded-md bg-black/70 hover:bg-red-600 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all"
                        aria-label="Excluir aula"
                        title="Excluir aula"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <div className="p-3">
                    <p className="text-sm font-medium line-clamp-2">{aula.title}</p>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
