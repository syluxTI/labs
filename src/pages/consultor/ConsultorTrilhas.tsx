import { useState, useMemo } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { BookOpen, Loader2 } from "lucide-react";
import { useTrilhaModulos } from "@/hooks/useTrilhas";
import { ModuleCardGrid, groupByProgram } from "@/components/trilhas/ModuleCardGrid";
import { AulaCardGrid } from "@/components/trilhas/AulaCardGrid";
import { AulaDetailView } from "@/components/trilhas/AulaDetailView";

type TrilhasView =
  | { kind: "programs" }
  | { kind: "aulas"; programName: string }
  | { kind: "detail"; programName: string; moduloId: string; aulaId: string };

const alwaysUnlocked = () => true;

const ConsultorTrilhas = () => {
  const { data: modulos, isLoading } = useTrilhaModulos();
  const [view, setView] = useState<TrilhasView>({ kind: "programs" });

  const programs = useMemo(
    () => (modulos ? groupByProgram(modulos) : []),
    [modulos],
  );

  const currentProgram =
    view.kind !== "programs"
      ? programs.find((p) => p.name === view.programName) ?? null
      : null;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const totalAulas = modulos?.reduce((acc, m) => acc + m.aulas.length, 0) ?? 0;

  const currentAula =
    view.kind === "detail" && currentProgram
      ? currentProgram.modulos
          .flatMap((m) => m.aulas)
          .find((a) => a.id === view.aulaId)
      : null;

  return (
    <div className="space-y-6 animate-fade-in">
      {view.kind === "programs" && (
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Trilhas de Conhecimento</h1>
            <p className="text-muted-foreground mt-1">
              Referência de consultor — todas as aulas desbloqueadas, gabaritos visíveis.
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
              isUnlocked={alwaysUnlocked}
              onSelectAula={(moduloId, aulaId) =>
                setView({ kind: "detail", programName: currentProgram.name, moduloId, aulaId })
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
              isUnlocked={alwaysUnlocked}
              onBack={() =>
                setView({ kind: "aulas", programName: currentProgram.name })
              }
              onNavigateAula={(moduloId, aulaId) =>
                setView({ kind: "detail", programName: currentProgram.name, moduloId, aulaId })
              }
              referenceMode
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

export default ConsultorTrilhas;
