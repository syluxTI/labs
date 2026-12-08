import { useState, useMemo } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { BookOpen, Loader2 } from "lucide-react";
import {
  useTrilhaModulos,
  useCompletedAulas,
  buildAulaLockStatus,
} from "@/hooks/useTrilhas";

import { useToast } from "@/hooks/use-toast";
import { ModuleCardGrid, groupByProgram } from "@/components/trilhas/ModuleCardGrid";
import { AulaCardGrid } from "@/components/trilhas/AulaCardGrid";
import { AulaDetailView } from "@/components/trilhas/AulaDetailView";

type TrilhasView =
  | { kind: "programs" }
  | { kind: "aulas"; programName: string }
  | { kind: "detail"; programName: string; moduloId: string; aulaId: string };

// Programas em que toda aula é livre — o cliente pode assistir na ordem que quiser.
const UNLOCKED_PROGRAMS = new Set(["Monitoria Semanal"]);

const Trilhas = () => {
  const { data: modulos, isLoading } = useTrilhaModulos();
  const { data: completedAulaIds } = useCompletedAulas();
  const { toast } = useToast();
  const [view, setView] = useState<TrilhasView>({ kind: "programs" });

  const programs = useMemo(
    () => (modulos ? groupByProgram(modulos) : []),
    [modulos],
  );

  // Resolve current program from view state (needed before early returns for useMemo below)
  const currentProgram =
    view.kind !== "programs"
      ? programs.find((p) => p.name === view.programName) ?? null
      : null;

  // Sequential lock status — must be called before early returns (rules of hooks)
  const lockStatus = useMemo(
    () => {
      const status = buildAulaLockStatus(currentProgram?.modulos ?? [], completedAulaIds);
      if (currentProgram && UNLOCKED_PROGRAMS.has(currentProgram.name)) {
        return { ...status, isUnlocked: () => true };
      }
      return status;
    },
    [currentProgram, completedAulaIds],
  );

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const totalAulas = programs.reduce((acc, p) => acc + p.totalAulas, 0);

  // Resolve current aula for detail view
  const currentAula =
    view.kind === "detail" && currentProgram
      ? currentProgram.modulos
          .flatMap((m) => m.aulas)
          .find((a) => a.id === view.aulaId)
      : null;

  /** Guarded transition to the detail view — refuses to open locked aulas. */
  const openAula = (programName: string, moduloId: string, aulaId: string) => {
    if (!lockStatus.isUnlocked(aulaId)) {
      toast({
        title: "Aula bloqueada",
        description: "Conclua as Atividades da aula anterior para desbloquear esta.",
        variant: "destructive",
      });
      return;
    }
    setView({ kind: "detail", programName, moduloId, aulaId });
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header — only on program grid view */}
      {view.kind === "programs" && (
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Trilhas de Conhecimento</h1>
            <p className="text-muted-foreground mt-1">
              Conteudos exclusivos para acelerar seu negocio.
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-muted-foreground">Total</p>
            <p className="text-lg font-semibold text-[#93000E] flex items-center gap-1.5">
              <BookOpen className="w-5 h-5" />
              {totalAulas} aulas
            </p>
          </div>
        </div>
      )}

      {/* Views */}
      {modulos && modulos.length > 0 ? (
        <>
          {view.kind === "programs" && (
            <ModuleCardGrid
              modulos={modulos}
              onSelectProgram={(programName) =>
                setView({ kind: "aulas", programName })
              }
            />
          )}

          {(view.kind === "aulas" || view.kind === "detail") && currentProgram && (
            <AulaCardGrid
              programName={currentProgram.name}
              modulos={currentProgram.modulos}
              isUnlocked={lockStatus.isUnlocked}
              completedAulaIds={completedAulaIds}
              currentAulaId={
                currentProgram.modulos
                  .flatMap((m) => m.aulas)
                  .find(
                    (a) =>
                      lockStatus.isUnlocked(a.id) &&
                      !(completedAulaIds?.has(a.id) ?? false),
                  )?.id ?? null
              }
              onSelectAula={(moduloId, aulaId) =>
                openAula(currentProgram.name, moduloId, aulaId)
              }
              onBack={() => setView({ kind: "programs" })}
            />
          )}

          {currentProgram && currentAula && (
            <AulaDetailView
              open={view.kind === "detail"}
              onOpenChange={(o) => {
                if (!o) setView({ kind: "aulas", programName: currentProgram.name });
              }}
              programName={currentProgram.name}
              modulos={currentProgram.modulos}
              moduloId={view.kind === "detail" ? view.moduloId : ""}
              aula={currentAula}
              isUnlocked={lockStatus.isUnlocked}
              onBack={() =>
                setView({ kind: "aulas", programName: currentProgram.name })
              }
              onNavigateAula={(moduloId, aulaId) =>
                openAula(currentProgram.name, moduloId, aulaId)
              }
            />
          )}
        </>
      ) : (
        <Card>
          <CardContent className="py-16 text-center text-muted-foreground">
            Nenhuma trilha disponivel ainda.
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default Trilhas;
