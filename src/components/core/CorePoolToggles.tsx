/**
 * Listas de agendamento do CORE — quem conduz o quê.
 *
 * O CORE não tem UMA fila de disponibilidade: tem uma por tipo de reunião,
 * e estar numa não implica estar na outra. Este bloco existe porque a
 * separação só vivia no banco — para tirar alguém da apresentação do
 * Diagnóstico sem tirá-la da entrevista do dono era preciso um INSERT/UPDATE
 * manual em `core.diagnostico_pool`.
 *
 *   • Entrevista do dono          → core.cs_pool
 *   • Apresentação do Diagnóstico → core.diagnostico_pool
 *   • Entrevista de líder         → NÃO é lista. O host é o CS da carteira
 *     (`core.engagements.cs_user_id`), resolvido por empresa no
 *     core-book-leader-interview. Aparece aqui como texto, e não como
 *     switch, porque um switch prometeria um controle que esta tela não
 *     tem — trocar quem faz entrevista de líder é reatribuir a carteira.
 *
 * As duas listas ficam um nível ABAIXO do "Ativo no CORE": desligar aqui
 * pausa só a entrada de novas reuniões daquele tipo, mantendo agenda e
 * reuniões já marcadas (o caso real é a reta final antes das férias).
 *
 * Cada lista roda o próprio rodízio: dentro dela a próxima reunião vai para
 * quem está há mais tempo sem receber daquele tipo. Com uma pessoa só na
 * lista não há rodízio nenhum — tudo cai nela.
 */
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Switch } from "@/components/ui/switch";
import { AlertTriangle } from "lucide-react";
import { coreClient } from "@/integrations/supabase/core-client";
import { toast } from "sonner";

/** Rosters do CORE que este bloco administra. */
type PoolTable = "cs_pool" | "diagnostico_pool";

interface PoolSpec {
  table: PoolTable;
  title: string;
  onDescription: string;
  offDescription: string;
  onToast: string;
  offToast: string;
}

const POOLS: PoolSpec[] = [
  {
    table: "cs_pool",
    title: "Entrevista do dono",
    onDescription: "Entra no rodízio das entrevistas do dono",
    offDescription: "Não recebe novas entrevistas do dono; as marcadas continuam",
    onToast: "Voltou a receber entrevista do dono",
    offToast: "Fora das novas entrevistas do dono — as já marcadas continuam",
  },
  {
    table: "diagnostico_pool",
    title: "Apresentação do Diagnóstico",
    onDescription: "Entra no rodízio das apresentações do Diagnóstico",
    offDescription: "Não recebe novas apresentações; as marcadas continuam",
    onToast: "Voltou a receber apresentação do Diagnóstico",
    offToast: "Fora das novas apresentações — as já marcadas continuam",
  },
];

/**
 * Leitura/escrita da linha de roster.
 *
 * `core.cs_pool` e `core.diagnostico_pool` têm exatamente a mesma forma
 * (user_id, active, notes, added_at) — de propósito, para o encanamento de
 * disponibilidade ser idêntico —, então uma função serve as duas.
 *
 * O cast no nome da tabela é ruído herdado, não uma diferença de schema
 * sendo escondida: `coreClient` é criado com `createClient<CoreDatabase>` e
 * esse tipo não existe em `core-types.ts` (o gerador emite `Database`), então
 * TODA query via `coreClient` já sai destipada — o código anterior deste
 * mesmo toggle carregava os mesmos erros. Some junto com aquele import.
 */
async function readMembership(table: PoolTable, staffId: string): Promise<boolean> {
  const { data, error } = await coreClient
    .from(table as "cs_pool")
    .select("active")
    .eq("user_id", staffId)
    .maybeSingle();
  if (error) throw error;
  // Sem linha na tabela = fora da lista.
  return data?.active ?? false;
}

async function writeMembership(table: PoolTable, staffId: string, active: boolean): Promise<void> {
  // Upsert e não update: quem nunca esteve na lista não tem linha, e ligar o
  // switch precisa criá-la.
  const { error } = await coreClient
    .from(table as "cs_pool")
    .upsert({ user_id: staffId, active });
  if (error) throw error;
}

function PoolToggle({ staffId, spec }: { staffId: string; spec: PoolSpec }) {
  const queryClient = useQueryClient();
  const queryKey = ["core-pool-membership", spec.table, staffId];

  const { data: active = false, isLoading } = useQuery({
    queryKey,
    queryFn: () => readMembership(spec.table, staffId),
  });

  const toggle = useMutation({
    mutationFn: (next: boolean) => writeMembership(spec.table, staffId, next),
    onSuccess: (_, next) => {
      queryClient.invalidateQueries({ queryKey });
      toast.success(next ? spec.onToast : spec.offToast);
    },
    onError: () => {
      toast.error(`Erro ao atualizar "${spec.title}"`);
    },
  });

  return (
    <div className="flex items-center justify-between rounded-lg border border-border p-4">
      <div className="space-y-0.5 pr-4">
        <p className="text-sm font-medium">{spec.title}</p>
        <p className="text-xs text-muted-foreground">
          {active ? spec.onDescription : spec.offDescription}
        </p>
      </div>
      <Switch
        // O Switch do Radix é um <button> sem texto interno, e o rótulo mora
        // num <p> irmão — sem aria-label ele chega no leitor de tela como
        // "botão", indistinguível do switch da lista de baixo.
        aria-label={spec.title}
        checked={active}
        onCheckedChange={(checked) => toggle.mutate(checked)}
        disabled={toggle.isPending || isLoading}
      />
    </div>
  );
}

interface Props {
  staffId: string;
  /**
   * `profiles.is_active_core`. As listas só aparecem com ele ligado: sem
   * ativação no CORE nenhuma das RPCs de disponibilidade considera a pessoa,
   * então o switch não teria efeito nenhum.
   */
  isActiveCore: boolean;
  /**
   * `staff_profiles.google_calendar_connected`. Não bloqueia o switch, mas
   * precisa ser dito: as duas RPCs exigem Calendar conectado, então estar na
   * lista sem ele oferece ZERO horário — e a ausência de horários é
   * indistinguível de "agenda cheia" para quem olha a tela.
   */
  googleCalendarConnected: boolean;
}

export function CorePoolToggles({ staffId, isActiveCore, googleCalendarConnected }: Props) {
  if (!isActiveCore) return null;

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold">Listas de agendamento</h3>
        <p className="text-xs text-muted-foreground">
          Cada tipo de reunião tem sua própria lista — estar numa não coloca na outra.
        </p>
      </div>

      {!googleCalendarConnected && (
        <div className="flex gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
          <p className="text-xs text-amber-200">
            Google Calendar não conectado. Enquanto estiver assim, esta pessoa não
            oferece nenhum horário mesmo com as listas ligadas — é ela quem precisa
            conectar, em Configurações.
          </p>
        </div>
      )}

      {POOLS.map((spec) => (
        <PoolToggle key={spec.table} staffId={staffId} spec={spec} />
      ))}

      <p className="text-xs text-muted-foreground">
        <span className="font-medium">Entrevista de líder</span> não tem lista: quem
        conduz é o CS responsável pela empresa, definido na carteira.
      </p>
    </div>
  );
}
