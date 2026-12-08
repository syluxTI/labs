import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, CalendarClock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { ACADEMIA_KEY, academiaRpc, academiaTable } from "@/hooks/academia/academiaDb";
import { useAllConsultantSpecialties } from "@/hooks/useConsultantSpecialties";
import { ESPECIALIDADE_LABELS } from "@/lib/consultant-specialties";
import { nomeDaArea } from "@/lib/academia/preparacao-devolutiva";

/**
 * Quem atende as reuniões da Academia.
 *
 * Sem esta tela a funcionalidade nasce morta: pool vazio significa zero horários
 * oferecidos, e a tela do aluno mostra "nenhum horário disponível" para sempre.
 * O agendamento inteiro depende de alguém marcar um switch aqui.
 *
 * O aviso de Google Calendar não é decoração. Um professor sem Calendar
 * conectado é excluído da disponibilidade DE PROPÓSITO (lição do BRL-337: conta
 * sem Calendar nunca aparece ocupada nem acumula carga, então venceria o
 * desempate de menos-carregado em todo horário e viraria um buraco negro de
 * agendamento). Quem cadastra precisa ver por que aquela pessoa não recebe nada.
 */

const POOL_KEY = [ACADEMIA_KEY, "cs-pool"];

interface StaffLinha {
  id: string;
  full_name: string | null;
  email: string | null;
  google_calendar_connected: boolean;
  /** Dá devolutiva — entra no rodízio. */
  professor: boolean;
  /** Atende o aluno e marca reunião avulsa. */
  cs: boolean;
}

function usePoolAcademia() {
  return useQuery({
    queryKey: POOL_KEY,
    queryFn: async (): Promise<StaffLinha[]> => {
      const [
        { data: staffBruto, error: staffErr },
        { data: pool, error: poolErr },
        { data: ocultos, error: ocultosErr },
      ] = await Promise.all([
        supabase
          .from("staff_profiles")
          .select("id, google_calendar_connected")
          .order("id"),
        academiaTable("cs_pool").select("user_id, active, papel"),
        academiaTable("pool_ocultos").select("user_id"),
      ]);
      if (staffErr) throw staffErr;
      if (poolErr) throw poolErr;
      if (ocultosErr) throw ocultosErr;

      const idsOcultos = new Set(
        ((ocultos ?? []) as { user_id: string }[]).map((o) => o.user_id),
      );
      const staff = (staffBruto ?? []).filter((s) => !idsOcultos.has(s.id));

      const ids = staff.map((s) => s.id);
      const { data: perfis } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);

      // Duas chaves por pessoa agora: a mesma pessoa pode dar devolutiva E
      // atender como CS, e são linhas diferentes.
      const linhasDoPool = (pool ?? []) as { user_id: string; active: boolean; papel: string }[];
      const chave = (id: string, papel: string) => `${id}:${papel}`;
      const noPool = new Map(linhasDoPool.map((p) => [chave(p.user_id, p.papel), p.active]));

      return staff
        .map((s) => {
          const p = (perfis ?? []).find((x) => x.id === s.id);
          return {
            id: s.id,
            full_name: p?.full_name ?? null,
            email: p?.email ?? null,
            google_calendar_connected: !!s.google_calendar_connected,
            professor: noPool.get(chave(s.id, "professor")) ?? false,
            cs: noPool.get(chave(s.id, "cs")) ?? false,
          };
        })
        .sort((a, b) => {
          // Quem já atende primeiro — é a lista que o admin volta para conferir.
          const atendeA = a.professor || a.cs;
          const atendeB = b.professor || b.cs;
          if (atendeA !== atendeB) return atendeA ? -1 : 1;
          return (a.full_name ?? a.email ?? "").localeCompare(b.full_name ?? b.email ?? "");
        });
    },
  });
}

function useAlternarPool() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      userId,
      papel,
      atender,
    }: {
      userId: string;
      papel: "professor" | "cs";
      atender: boolean;
    }) => {
      if (!atender) {
        // Filtra pelos DOIS campos: a chave da tabela é o par, e apagar só por
        // user_id tiraria a pessoa também do outro papel, sem avisar.
        const { error } = await academiaTable("cs_pool")
          .delete()
          .eq("user_id", userId)
          .eq("papel", papel);
        if (error) throw error;
        return;
      }
      const { error } = await academiaTable("cs_pool").upsert(
        { user_id: userId, papel, active: true },
        { onConflict: "user_id,papel" },
      );
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: POOL_KEY }),
    onError: (err: Error) =>
      // A mensagem do trigger de pools disjuntos é longa e explicativa de
      // propósito — mostrar ela crua é melhor do que "erro ao salvar".
      toast.error(err.message || "Não foi possível alterar o pool"),
  });
}

interface VezDaArea {
  area: string;
  /** Quantos professores do pool cobrem a área. Zero TRAVA o agendamento dela. */
  professores: number;
  proximo_user_id: string | null;
}

/**
 * De quem é a próxima reunião, POR ÁREA.
 *
 * Vem da MESMA função que o agendamento usa (`academia.professor_da_vez`), e não
 * de uma conta refeita aqui. Uma segunda implementação da fila mostraria um nome
 * na tela e marcaria com outro — e ninguém desconfiaria da tela.
 *
 * Por área porque a devolutiva deixou de ser uma fila só: o diagnóstico do aluno
 * escolhe a área, e o rodízio reparte dentro dela. Uma linha por área é também a
 * única maneira de a equipe VER que uma dor ficou sem ninguém — o sintoma, do
 * outro lado, é um aluno olhando para uma tela vazia.
 */
function useProximaVezPorArea() {
  return useQuery({
    queryKey: [...POOL_KEY, "proxima-vez-por-area"],
    queryFn: async (): Promise<VezDaArea[]> => {
      const { data, error } = await academiaRpc("proxima_vez_por_area");
      if (error) throw error;
      return (data ?? []) as VezDaArea[];
    },
  });
}

export function PoolConsultoresPanel() {
  const { data: linhas, isLoading } = usePoolAcademia();
  const { data: vezPorArea } = useProximaVezPorArea();
  const { data: especialidades } = useAllConsultantSpecialties();
  const alternar = useAlternarPool();

  const atendendo = (linhas ?? []).filter((l) => l.professor);
  const atendendoCS = (linhas ?? []).filter((l) => l.cs);
  const semCalendar = atendendo.filter((l) => !l.google_calendar_connected);
  const areasDescobertas = (vezPorArea ?? []).filter((a) => a.professores === 0);

  const nomeDe = (id: string | null) => {
    const p = (linhas ?? []).find((l) => l.id === id);
    return p?.full_name ?? p?.email ?? "—";
  };

  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <header className="mb-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <CalendarClock className="h-4 w-4" />
          Quem atende as reuniões
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          <strong>Consultor</strong> recebe as devolutivas: o aluno não escolhe a pessoa. A
          área em que ele foi pior no diagnóstico escolhe o consultor, e o rodízio reparte
          a carga entre quem cobre aquela área — ele só vê os horários de quem está na vez.{" "}
          <strong>CS</strong> atende o aluno e marca reunião avulsa pela agenda. A mesma
          pessoa pode ser as duas coisas.
        </p>
      </header>

      {atendendo.length === 0 && !isLoading && (
        <p className="mb-3 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/[0.07] px-3 py-2 text-xs">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
          <span>
            <strong>Nenhum consultor cadastrado.</strong> Enquanto não houver, o aluno não
            vê horário nenhum para marcar a devolutiva.
          </span>
        </p>
      )}

      {atendendoCS.length === 0 && !isLoading && (
        <p className="mb-3 flex items-start gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <span>
            Nenhum CS cadastrado. As devolutivas seguem funcionando; o que não existe é
            quem marque reunião avulsa com o aluno.
          </span>
        </p>
      )}

      {semCalendar.length > 0 && (
        <p className="mb-3 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/[0.07] px-3 py-2 text-xs">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
          <span>
            {semCalendar.length === 1 ? "1 pessoa está" : `${semCalendar.length} pessoas estão`}{" "}
            no pool <strong>sem o Google Calendar conectado</strong> e não recebe agendamento
            nenhum. Sem a agenda, o sistema não tem como saber quando a pessoa está ocupada.
          </span>
        </p>
      )}

      {/* Área sem ninguém não é detalhe: o aluno com aquela dor NÃO recebe
          horário nenhum, e a tela dele não explica o que fazer. Vem antes da
          lista de propósito. */}
      {areasDescobertas.length > 0 && (
        <p className="mb-3 flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/[0.07] px-3 py-2 text-xs">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-500" />
          <span>
            <strong>
              {areasDescobertas.map((a) => nomeDaArea(a.area) ?? a.area).join(", ")}
            </strong>{" "}
            {areasDescobertas.length === 1 ? "está" : "estão"} sem consultor. Quem tiver
            essa dor no diagnóstico <strong>não consegue marcar a devolutiva</strong> — a
            reunião é com quem entende da área, sem substituto de outra. Cadastre a
            especialidade de alguém do pool em Usuários → Editar.
          </span>
        </p>
      )}

      {/* Sem isto a equipe não tem como conferir se o rodízio está girando — o
          nome de quem recebeu só aparece depois que a reunião existe. Uma linha
          por área porque a fila é por área. */}
      {(vezPorArea ?? []).some((a) => a.proximo_user_id) && (
        <div className="mb-3 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs">
          <p className="mb-1.5 text-muted-foreground">
            A devolutiva vai para o consultor da área em que o aluno foi pior no
            diagnóstico. Próxima de cada área:
          </p>
          <ul className="space-y-0.5">
            {(vezPorArea ?? []).map((a) => (
              <li key={a.area} className="flex items-baseline justify-between gap-3">
                <span className="text-muted-foreground">{nomeDaArea(a.area) ?? a.area}</span>
                <span className={a.professores === 0 ? "text-red-500" : undefined}>
                  {a.proximo_user_id ? (
                    <strong>{nomeDe(a.proximo_user_id)}</strong>
                  ) : (
                    "ninguém cobre"
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {isLoading ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <ul className="space-y-1.5">
          {(linhas ?? []).map((l) => (
            <li
              key={l.id}
              className="flex items-center gap-3 rounded-lg border border-border px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{l.full_name ?? l.email ?? "—"}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {l.google_calendar_connected ? (
                    l.email
                  ) : (
                    <span className="text-amber-600">Google Calendar não conectado</span>
                  )}
                </p>
                {/* A especialidade é o que decide QUAIS alunos chegam a esta
                    pessoa. Sem ela na tela, o admin liga o switch "Consultor" e
                    acha que cadastrou alguém que recebe devolutivas — quando na
                    verdade cadastrou alguém que só pega o resto. */}
                {l.professor && (
                  <p className="truncate text-xs">
                    {(especialidades?.get(l.id) ?? []).length > 0 ? (
                      <span className="text-muted-foreground">
                        Atende:{" "}
                        {(especialidades?.get(l.id) ?? [])
                          .map((e) => ESPECIALIDADE_LABELS[e] ?? e)
                          .join(", ")}
                      </span>
                    ) : (
                      <span className="text-amber-600">
                        Sem especialidade — só entra na fila quando o diagnóstico não
                        aponta área
                      </span>
                    )}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-4">
                <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  Consultor
                  <Switch
                    checked={l.professor}
                    disabled={alternar.isPending}
                    onCheckedChange={(v) =>
                      alternar.mutate({ userId: l.id, papel: "professor", atender: v })
                    }
                    aria-label={`Dá devolutiva: ${l.full_name ?? l.email}`}
                  />
                </label>
                <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  CS
                  <Switch
                    checked={l.cs}
                    disabled={alternar.isPending}
                    onCheckedChange={(v) =>
                      alternar.mutate({ userId: l.id, papel: "cs", atender: v })
                    }
                    aria-label={`Atende como CS: ${l.full_name ?? l.email}`}
                  />
                </label>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
