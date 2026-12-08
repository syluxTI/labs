import { useMemo, useState } from "react";
import { addDays, format, subDays } from "date-fns";
import { CalendarClock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SkeletonRows } from "@/components/shared/Skeletons";
import { useAgendaAcademia, type ReuniaoDaAgenda } from "@/hooks/academia/useAcademiaAgenda";
import { AcademiaReuniaoDialog } from "./AcademiaReuniaoDialog";
import { CartaoDeReuniao } from "./CartaoDeReuniao";

const ANTERIORES_VISIVEIS = 3;

interface AgendaDoAlunoProps {
  matriculaId: string;
}

export function AgendaDoAluno({ matriculaId }: AgendaDoAlunoProps) {
  const hoje = format(new Date(), "yyyy-MM-dd");
  const de = format(subDays(new Date(), 365), "yyyy-MM-dd");
  const ate = format(addDays(new Date(), 365), "yyyy-MM-dd");
  const { data: reunioes, isLoading } = useAgendaAcademia(de, ate);
  const [reuniaoAberta, setReuniaoAberta] = useState<ReuniaoDaAgenda | null>(null);
  const [mostrarTodas, setMostrarTodas] = useState(false);

  const { proximas, anteriores } = useMemo(() => {
    const doAluno = (reunioes ?? []).filter((r) => r.matricula_id === matriculaId);
    const chave = (r: ReuniaoDaAgenda) => `${r.session_date}T${r.start_time}`;
    const proximas = doAluno
      .filter((r) => r.session_date >= hoje && r.status !== "cancelled")
      .sort((a, b) => chave(a).localeCompare(chave(b)));
    const anteriores = doAluno
      .filter((r) => r.session_date < hoje || r.status === "cancelled")
      .sort((a, b) => chave(b).localeCompare(chave(a)));
    return { proximas, anteriores };
  }, [reunioes, matriculaId, hoje]);

  const anterioresVisiveis = mostrarTodas ? anteriores : anteriores.slice(0, ANTERIORES_VISIVEIS);

  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <CalendarClock className="h-4 w-4 text-brl-primary" />
            Agenda
          </h3>
          <p className="text-xs text-muted-foreground">
            Devolutivas e conversas com a equipe. Clique numa reunião para ver detalhes, remarcar ou cancelar.
          </p>
        </div>
      </div>

      {isLoading ? (
        <SkeletonRows rows={2} rowClassName="h-16" className="mt-3" label="Carregando a agenda do aluno" />
      ) : proximas.length === 0 && anteriores.length === 0 ? (
        <p className="mt-3 rounded-lg border border-dashed border-border px-3 py-4 text-center text-sm text-muted-foreground">
          Nenhuma reunião marcada para este aluno.
        </p>
      ) : (
        <div className="mt-3 space-y-4">
          <section>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Próximas
            </p>
            {proximas.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhuma reunião futura.</p>
            ) : (
              <ul className="space-y-2">
                {proximas.map((r) => (
                  <li key={r.id}>
                    <CartaoDeReuniao reuniao={r} mostrarData onAbrir={() => setReuniaoAberta(r)} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          {anteriores.length > 0 && (
            <section>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Anteriores
              </p>
              <ul className="space-y-2">
                {anterioresVisiveis.map((r) => (
                  <li key={r.id}>
                    <CartaoDeReuniao reuniao={r} mostrarData onAbrir={() => setReuniaoAberta(r)} />
                  </li>
                ))}
              </ul>
              {anteriores.length > ANTERIORES_VISIVEIS && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="mt-2"
                  onClick={() => setMostrarTodas((v) => !v)}
                >
                  {mostrarTodas ? "Mostrar menos" : `Ver todas (${anteriores.length})`}
                </Button>
              )}
            </section>
          )}
        </div>
      )}

      <AcademiaReuniaoDialog
        reuniao={reuniaoAberta}
        onOpenChange={(aberto) => {
          if (!aberto) setReuniaoAberta(null);
        }}
      />
    </div>
  );
}
