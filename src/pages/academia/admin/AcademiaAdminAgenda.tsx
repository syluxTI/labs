import { useMemo, useState } from "react";
import {
  addMonths,
  endOfMonth,
  format,
  isSameDay,
  isToday,
  startOfMonth,
  subMonths,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  AlertTriangle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Lock,
  Plus,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { useAuthContext } from "@/contexts/AuthContext";
import {
  aguardandoComparecimento,
  estadoDoDia,
  gradeDoMes,
  proximasReunioes,
  reunioesDoDia,
} from "@/lib/academia/agenda-grid";
import {
  useAgendaAcademia,
  useBloqueiosAcademia,
  useRemoverBloqueioAcademia,
  type ReuniaoDaAgenda,
} from "@/hooks/academia/useAcademiaAgenda";
import { AcademiaReuniaoDialog } from "@/components/academia/admin/AcademiaReuniaoDialog";
import { CartaoDeReuniao } from "@/components/academia/admin/CartaoDeReuniao";
import { AcademiaBloquearHorarioDialog } from "@/components/academia/admin/AcademiaBloquearHorarioDialog";
import { PoolConsultoresPanel } from "@/components/academia/admin/PoolConsultoresPanel";
import { AcademiaNovaReuniaoDialog } from "@/components/academia/admin/AcademiaNovaReuniaoDialog";

/**
 * A agenda da equipe da Academia.
 *
 * O que ela resolve: até aqui a Academia só sabia MARCAR. Depois disso não
 * havia caminho nenhum — nem para cancelar, nem para remarcar, nem para dizer
 * se o aluno apareceu. Uma devolutiva marcada no horário errado só saía do ar
 * por SQL na mão.
 *
 * A grade e o estado de cada dia moram em `@/lib/academia/agenda-grid`, testados
 * lá: o repositório não tem teste de tela para agenda nenhuma, e o padrão daqui
 * é extrair a decisão para função pura em vez de renderizar 35 botões no jsdom.
 */

const DIAS_DA_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export default function AcademiaAdminAgenda() {
  const { user } = useAuthContext();
  const [mes, setMes] = useState(new Date());
  const [diaSelecionado, setDiaSelecionado] = useState<Date | null>(null);
  const [reuniaoAberta, setReuniaoAberta] = useState<ReuniaoDaAgenda | null>(
    null,
  );
  const [bloqueando, setBloqueando] = useState(false);
  const [marcando, setMarcando] = useState(false);

  // A janela é o mês inteiro; a grade mostra alguns dias do mês anterior, então
  // a busca começa no primeiro deles para as bolinhas dessas células aparecerem.
  const { dias, linhas } = useMemo(() => gradeDoMes(mes), [mes]);
  const de = format(dias[0] ?? startOfMonth(mes), "yyyy-MM-dd");
  const ate = format(endOfMonth(mes), "yyyy-MM-dd");

  const { data: reunioes = [], isLoading } = useAgendaAcademia(de, ate);
  const { data: bloqueios = [] } = useBloqueiosAcademia(de, ate);
  const removerBloqueio = useRemoverBloqueioAcademia();

  const hoje = new Date();
  const pendentes = useMemo(
    () => aguardandoComparecimento(reunioes, hoje),
    [reunioes],
  );
  const proximas = useMemo(() => proximasReunioes(reunioes, hoje), [reunioes]);

  const doDia = diaSelecionado ? reunioesDoDia(diaSelecionado, reunioes) : [];
  const bloqueiosDoDia = diaSelecionado
    ? bloqueios.filter(
        (b) => b.block_date === format(diaSelecionado, "yyyy-MM-dd"),
      )
    : [];

  return (
    <div className="space-y-4 pb-6">
      <div className="flex shrink-0 items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Agenda</h1>
          <p className="text-muted-foreground">
            Devolutivas da Academia. Os bloqueios são da pessoa e valem em todos
            os produtos.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setBloqueando(true)}>
            <Lock className="mr-2 h-4 w-4" />
            Bloquear horário
          </Button>
          <Button onClick={() => setMarcando(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Nova reunião
          </Button>
        </div>
      </div>

      {pendentes.length > 0 ? (
        <div className="flex shrink-0 items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-50/60 px-3 py-2 text-sm dark:bg-amber-950/20">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            {pendentes.length === 1
              ? "1 reunião já passou e ninguém disse se o aluno compareceu."
              : `${pendentes.length} reuniões já passaram e ninguém disse se o aluno compareceu.`}
          </span>
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto"
            onClick={() => setReuniaoAberta(pendentes[0])}
          >
            Responder
          </Button>
        </div>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="flex flex-col">
            <CardHeader className="flex flex-row items-center gap-2 pb-2">
              <Button
                variant="outline"
                size="icon"
                onClick={() => setMes(subMonths(mes, 1))}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <CardTitle className="flex-1 text-center text-lg capitalize">
                {format(mes, "MMMM yyyy", { locale: ptBR })}
              </CardTitle>
              <Button
                variant="outline"
                size="icon"
                onClick={() => setMes(addMonths(mes, 1))}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </CardHeader>
            <CardContent className="flex flex-col">
              <div className="mb-1 grid shrink-0 grid-cols-7 gap-1">
                {DIAS_DA_SEMANA.map((d) => (
                  <div
                    key={d}
                    className="py-2 text-center text-sm font-medium text-muted-foreground"
                  >
                    {d}
                  </div>
                ))}
              </div>
              <div
                className="grid flex-1 grid-cols-7 gap-1"
                style={{
                  gridTemplateRows: `repeat(${linhas}, minmax(4.5rem, 1fr))`,
                }}
              >
                {dias.map((dia, i) => {
                  const e = estadoDoDia(dia, mes, reunioes, bloqueios);
                  const selecionado =
                    diaSelecionado && isSameDay(dia, diaSelecionado);
                  return (
                    <button
                      key={i}
                      onClick={() => setDiaSelecionado(dia)}
                      title={e.motivoDoCadeado ?? undefined}
                      className={cn(
                        "relative flex flex-col items-center justify-center rounded-md p-1 text-sm transition-colors",
                        e.foraDoMes && "text-muted-foreground/50",
                        selecionado
                          ? "bg-primary text-primary-foreground"
                          : e.fechado
                            ? "bg-muted/40 hover:bg-muted"
                            : "hover:bg-accent",
                        isToday(dia) && !selecionado && "ring-2 ring-primary",
                      )}
                    >
                      {e.fechado ? (
                        <Lock
                          className={cn(
                            "absolute right-1 top-1 h-3 w-3",
                            selecionado
                              ? "text-primary-foreground"
                              : "text-muted-foreground",
                            !e.bloqueioExplicito && "opacity-60",
                          )}
                        />
                      ) : null}
                      <span>{format(dia, "d")}</span>
                      {e.reunioes > 0 ? (
                        <div className="absolute bottom-1 left-1/2 flex -translate-x-1/2 gap-0.5">
                          {Array.from({ length: Math.min(e.reunioes, 3) }).map(
                            (_, idx) => (
                              <div
                                key={idx}
                                className={cn(
                                  "h-1.5 w-1.5 rounded-full",
                                  selecionado
                                    ? "bg-primary-foreground"
                                    : "bg-primary",
                                )}
                              />
                            ),
                          )}
                        </div>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </CardContent>
          </Card>
          <PoolConsultoresPanel />
        </div>

        <Card className="flex flex-col lg:sticky lg:top-4 lg:max-h-[calc(100vh-6rem)]">
          <CardHeader className="pb-2">
            {diaSelecionado ? (
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-base capitalize">
                  {format(diaSelecionado, "EEEE, dd 'de' MMM", {
                    locale: ptBR,
                  })}
                </CardTitle>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setDiaSelecionado(null)}
                >
                  Próximas
                </Button>
              </div>
            ) : (
              <CardTitle className="text-base">
                Próximas reuniões{" "}
                {proximas.length > 0 ? `(${proximas.length})` : ""}
              </CardTitle>
            )}
          </CardHeader>
          <CardContent className="min-h-0 flex-1 overflow-y-auto">
            {isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-20 w-full" />
                <Skeleton className="h-20 w-full" />
              </div>
            ) : diaSelecionado ? (
              <Tabs
                // Remonta a cada dia para o tab padrão recalcular: sem isto ele
                // fica preso no do dia anterior.
                key={format(diaSelecionado, "yyyy-MM-dd")}
                defaultValue={
                  doDia.length === 0 && bloqueiosDoDia.length > 0
                    ? "bloqueios"
                    : "reunioes"
                }
                className="flex h-full flex-col"
              >
                <TabsList className="grid w-full shrink-0 grid-cols-2">
                  <TabsTrigger value="reunioes">
                    Reuniões ({doDia.length})
                  </TabsTrigger>
                  <TabsTrigger value="bloqueios">
                    Bloqueios ({bloqueiosDoDia.length})
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="reunioes" className="mt-3 space-y-2">
                  {doDia.length === 0 ? (
                    <p className="py-8 text-center text-sm text-muted-foreground">
                      Nenhuma reunião neste dia.
                    </p>
                  ) : (
                    doDia.map((r) => (
                      <CartaoDeReuniao
                        key={r.id}
                        reuniao={r}
                        onAbrir={() => setReuniaoAberta(r)}
                      />
                    ))
                  )}
                </TabsContent>

                <TabsContent value="bloqueios" className="mt-3 space-y-2">
                  {bloqueiosDoDia.length === 0 ? (
                    <p className="py-8 text-center text-sm text-muted-foreground">
                      Nenhum bloqueio neste dia.
                    </p>
                  ) : (
                    bloqueiosDoDia.map((b) => (
                      <div
                        key={b.id}
                        className="flex items-start gap-2 rounded-lg border border-dashed bg-muted/40 p-3"
                      >
                        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm">
                            {b.start_time.slice(0, 5)} –{" "}
                            {b.end_time.slice(0, 5)}
                          </p>
                          <p className="break-words text-xs text-muted-foreground">
                            {b.reason || "Sem motivo"}
                          </p>
                          {/* De qual produto veio: um bloqueio criado no CORE
                              fecha o horário aqui também, e sem esta etiqueta
                              ninguém entenderia de onde ele saiu. */}
                          {b.product !== "academia" ? (
                            <Badge
                              variant="outline"
                              className="mt-1 text-[10px] capitalize"
                            >
                              criado no {b.product}
                            </Badge>
                          ) : null}
                        </div>
                        {b.consultant_id === user?.id ? (
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 shrink-0"
                            title="Remover bloqueio"
                            disabled={removerBloqueio.isPending}
                            onClick={() => removerBloqueio.mutate(b.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        ) : null}
                      </div>
                    ))
                  )}
                </TabsContent>
              </Tabs>
            ) : proximas.length === 0 ? (
              <div className="py-12 text-center">
                <CalendarDays className="mx-auto mb-2 h-8 w-8 text-muted-foreground/50" />
                <p className="text-sm text-muted-foreground">
                  Nenhuma reunião marcada.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {proximas.map((r) => (
                  <CartaoDeReuniao
                    key={r.id}
                    reuniao={r}
                    mostrarData
                    onAbrir={() => setReuniaoAberta(r)}
                  />
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <AcademiaReuniaoDialog
        reuniao={reuniaoAberta}
        onOpenChange={(a) => !a && setReuniaoAberta(null)}
      />
      <AcademiaBloquearHorarioDialog
        aberto={bloqueando}
        dia={diaSelecionado}
        onOpenChange={setBloqueando}
      />
      <AcademiaNovaReuniaoDialog
        aberto={marcando}
        dia={diaSelecionado}
        onOpenChange={setMarcando}
      />
    </div>
  );
}
