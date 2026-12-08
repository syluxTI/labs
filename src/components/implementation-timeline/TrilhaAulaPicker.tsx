import { useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ChevronLeft, PlayCircle, Search, Loader2, BookOpen } from "lucide-react";
import { useTrilhaModulos } from "@/hooks/useTrilhas";
import { groupByProgram } from "@/components/trilhas/ModuleCardGrid";

export interface PickedAula {
  aula_id: string;
  title: string;
  panda_video_url: string;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (aula: PickedAula) => void;
}

/**
 * Picker em cascata Programa → Aula reusando os dados das trilhas. O consultor escolhe
 * uma vídeo-aula específica para anexar a uma ação do cronograma (BRL-66).
 */
export function TrilhaAulaPicker({ open, onOpenChange, onSelect }: Props) {
  const { data: modulos, isLoading } = useTrilhaModulos();
  const [programName, setProgramName] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  const programs = useMemo(() => groupByProgram(modulos ?? []), [modulos]);
  const current = programs.find((p) => p.name === programName) ?? null;

  // Aulas achatadas do programa selecionado, filtradas pela busca.
  const aulas = useMemo(() => {
    if (!current) return [];
    const all = current.modulos.flatMap((m) =>
      m.aulas.map((a) => ({ ...a, moduloTitle: m.title })),
    );
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter((a) => a.title.toLowerCase().includes(q));
  }, [current, query]);

  const reset = () => {
    setProgramName(null);
    setQuery("");
  };

  const close = () => {
    reset();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(true) : close())}>
      <DialogContent className="max-w-2xl h-[80vh] flex flex-col p-0 gap-0">
        <DialogHeader className="px-5 py-3 border-b shrink-0">
          <DialogTitle className="text-base flex items-center gap-2">
            {programName && (
              <button
                onClick={reset}
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}
            {programName ?? "Escolher vídeo-aula da trilha"}
          </DialogTitle>
          <DialogDescription className="text-xs">
            {programName
              ? "Selecione a aula que o cliente deve assistir nesta ação."
              : "Escolha primeiro o programa da trilha."}
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto p-4">
          {isLoading ? (
            <div className="flex items-center justify-center py-16 text-muted-foreground">
              <Loader2 className="w-5 h-5 animate-spin" />
            </div>
          ) : !programName ? (
            // Step 1 — programas
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {programs.map((p) => (
                <button
                  key={p.name}
                  onClick={() => setProgramName(p.name)}
                  className="flex items-center gap-3 rounded-lg border px-3 py-2.5 text-left hover:bg-muted/50 transition-colors"
                >
                  <BookOpen className="w-4 h-4 text-[#93000E] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{p.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {p.totalAulas} {p.totalAulas === 1 ? "aula" : "aulas"}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            // Step 2 — aulas do programa
            <div className="space-y-3">
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar aula..."
                  className="pl-8 h-9"
                />
              </div>
              <div className="space-y-1.5">
                {aulas.map((a) => (
                  <button
                    key={a.id}
                    onClick={() => {
                      onSelect({
                        aula_id: a.id,
                        title: a.title,
                        panda_video_url: a.panda_video_url,
                      });
                      close();
                    }}
                    className="w-full flex items-center gap-3 rounded-lg border px-3 py-2.5 text-left hover:bg-muted/50 transition-colors"
                  >
                    <PlayCircle className="w-4 h-4 text-[#93000E] shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium truncate">{a.title}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {a.moduloTitle}
                        {a.duration ? ` · ${a.duration}` : ""}
                      </p>
                    </div>
                  </button>
                ))}
                {aulas.length === 0 && (
                  <p className="text-sm text-muted-foreground text-center py-8">
                    Nenhuma aula encontrada.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="border-t px-5 py-3 flex justify-end shrink-0">
          <Button variant="ghost" size="sm" onClick={close}>
            Cancelar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
