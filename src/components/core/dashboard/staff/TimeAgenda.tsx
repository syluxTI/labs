import { useState } from "react";
import { Link } from "react-router-dom";
import {
  CalendarClock,
  CalendarPlus,
  ChevronRight,
  TriangleAlert,
  Users,
} from "lucide-react";
import { CorePanel } from "@/components/core/ui/CorePanel";
import type { ClientMetrics } from "@/hooks/core/useCorePortfolio";
import SemCsDialog from "./SemCsDialog";

const SEM_CS = "Sem CS responsável";
const DAY_MS = 24 * 60 * 60 * 1000;

function dayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}
function timeLabel(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

/**
 * Carga por CS (com linha de média e destaque de sobrecarga) + agenda dos
 * próximos 7 dias em timeline. "Sem CS" aparece como alerta no topo.
 */
export default function TimeAgenda({ clients }: { clients: ClientMetrics[] }) {
  const [semCsOpen, setSemCsOpen] = useState(false);
  const inFlight = clients.filter((c) => c.status !== "completed");

  // Clientes sem CS responsável (precisam de atribuição).
  const semCsClients = inFlight.filter((c) => !c.cs_user_id);
  const semCs = semCsClients.length;

  // Carga por CS
  const byCs = new Map<string, number>();
  for (const c of inFlight) {
    const key = c.cs_name ?? SEM_CS;
    byCs.set(key, (byCs.get(key) ?? 0) + 1);
  }
  const real = Array.from(byCs.entries()).filter(([n]) => n !== SEM_CS);
  const avg =
    real.length > 0 ? real.reduce((a, [, n]) => a + n, 0) / real.length : 0;
  const maxLoad = Math.max(1, ...Array.from(byCs.values()));
  const workload = real
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);

  // Agenda — próximos 7 dias, agrupada por dia
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = Array.from({ length: 7 }, (_, i) => new Date(today.getTime() + i * DAY_MS));
  const meetingsByDay = new Map<string, ClientMetrics[]>();
  for (const c of clients) {
    if (!c.next_meeting_at) continue;
    const t = new Date(c.next_meeting_at).getTime();
    if (Number.isNaN(t)) continue;
    const key = c.next_meeting_at.slice(0, 10);
    if (meetingsByDay.has(key) || days.some((d) => dayKey(d) === key)) {
      const arr = meetingsByDay.get(key) ?? [];
      arr.push(c);
      meetingsByDay.set(key, arr);
    }
  }
  const totalMeetings = days.reduce(
    (a, d) => a + (meetingsByDay.get(dayKey(d))?.length ?? 0),
    0,
  );

  return (
    <>
    <CorePanel
      icon={CalendarClock}
      title="Time e agenda"
      description="Carga por CS e reuniões dos próximos 7 dias."
      bodyClassName="space-y-6"
    >
        <div>
          <h3 className="mb-3 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            <Users className="h-3.5 w-3.5" aria-hidden /> Carga por CS
          </h3>

          {semCs > 0 ? (
            <button
              type="button"
              onClick={() => setSemCsOpen(true)}
              className="mb-3 flex w-full items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-300 transition-colors hover:bg-amber-500/15"
            >
              <TriangleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span>
                {semCs} cliente{semCs > 1 ? "s" : ""} sem CS responsável
              </span>
              <ChevronRight className="ml-auto h-3.5 w-3.5 shrink-0" aria-hidden />
            </button>
          ) : null}

          {workload.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-2">
              Nenhum CS com clientes em andamento.
            </p>
          ) : (
            <div className="space-y-2.5 relative">
              {workload.map((w) => {
                const overloaded = avg > 0 && w.count > avg;
                return (
                  <div key={w.name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="min-w-0 truncate text-muted-foreground">{w.name}</span>
                      <span
                        className={`font-medium tabular-nums ${
                          overloaded ? "text-amber-300" : ""
                        }`}
                      >
                        {w.count}
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-secondary">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          overloaded ? "bg-amber-500" : "bg-primary"
                        }`}
                        style={{ width: `${(w.count / maxLoad) * 100}%` }}
                      />
                    </div>
                  </div>
                );
              })}
              {avg > 0 ? (
                <p className="text-[11px] text-muted-foreground pt-1">
                  Média: {avg.toFixed(1)} clientes/CS
                </p>
              ) : null}
            </div>
          )}
        </div>

        <div>
          <h3 className="mb-3 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            <CalendarPlus className="h-3.5 w-3.5" aria-hidden /> Próximos 7 dias
          </h3>
          {totalMeetings === 0 ? (
            <div className="rounded-lg border border-dashed border-border px-4 py-6 text-center">
              <p className="text-sm text-muted-foreground">
                Nenhuma reunião agendada nos próximos 7 dias.
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              {days.map((d) => {
                const key = dayKey(d);
                const items = (meetingsByDay.get(key) ?? []).sort(
                  (a, b) =>
                    new Date(a.next_meeting_at!).getTime() -
                    new Date(b.next_meeting_at!).getTime(),
                );
                const label = d.toLocaleDateString("pt-BR", {
                  weekday: "short",
                  day: "2-digit",
                  month: "2-digit",
                });
                return (
                  <div key={key} className="flex gap-3 border-b border-border py-1.5 last:border-b-0">
                    <span className="w-24 shrink-0 text-xs text-muted-foreground capitalize pt-0.5">
                      {label}
                    </span>
                    <div className="min-w-0 flex-1">
                      {items.length === 0 ? (
                        <span className="text-xs text-muted-foreground/60">Livre</span>
                      ) : (
                        <div className="space-y-1">
                          {items.map((c) => (
                            <Link
                              key={c.engagement_id}
                              to={`/core/engagements/${c.engagement_id}`}
                              className="flex items-center justify-between gap-2 text-xs hover:text-primary transition-colors"
                            >
                              <span className="min-w-0 truncate">
                                {c.company_name ?? "(sem empresa)"}
                                {c.cs_name ? (
                                  <span className="text-muted-foreground"> · {c.cs_name}</span>
                                ) : null}
                              </span>
                              <span className="text-muted-foreground tabular-nums shrink-0">
                                {timeLabel(c.next_meeting_at!)}
                              </span>
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
    </CorePanel>
    <SemCsDialog
      open={semCsOpen}
      onOpenChange={setSemCsOpen}
      clients={semCsClients}
    />
    </>
  );
}
