import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CalendarClock, MessageSquare, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  apenasConversas,
  separarNoTempo,
  type ReuniaoDoAluno,
} from "@/lib/academia/reunioes-do-aluno";
import { useMinhasReunioes } from "@/hooks/academia/useAcademiaReunioes";

/**
 * As conversas avulsas com a equipe, na tela do aluno.
 *
 * O DEFEITO QUE ISTO FECHA: o CS passou a marcar reunião com o aluno, e a tela
 * de reuniões é alimentada por uma consulta que filtra `kind='devolutiva'`. O
 * aluno recebia o convite no Google e, ao abrir a Academia para achar o link,
 * não encontrava nada — e concluía que a reunião não existia.
 *
 * É um componente autocontido, e não um trecho dentro da tela, porque a tela
 * tem CINCO ramos de retorno antecipado (carregando, devolutiva marcada,
 * diagnóstico pendente, sem horário, e o calendário). Uma conversa com o CS
 * pode existir em qualquer um deles — inclusive antes de o aluno ter feito o
 * diagnóstico. Colocar em um ramo só deixaria o buraco aberto nos outros.
 *
 * Não desenha nada quando não há conversa: assim pode ser solto em todos os
 * ramos sem poluir a tela de quem não tem nenhuma.
 */

function CartaoDeConversa({
  reuniao,
  passada,
}: {
  reuniao: ReuniaoDoAluno;
  passada?: boolean;
}) {
  const quando = parseISO(`${reuniao.session_date}T${reuniao.start_time}`);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border p-3">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">
          {reuniao.titulo || "Conversa com a Academia"}
        </p>
        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
          <CalendarClock className="h-3.5 w-3.5 shrink-0" />
          {format(quando, "d 'de' MMMM', às' HH:mm", { locale: ptBR })}
          {` · com ${reuniao.consultor_nome}`}
        </p>
      </div>
      {/* O link só serve enquanto a conversa não passou — depois dela é um
          endereço que não abre mais nada. */}
      {!passada && reuniao.meeting_url ? (
        <Button size="sm" asChild>
          <a href={reuniao.meeting_url} target="_blank" rel="noreferrer">
            <Video className="mr-1.5 h-4 w-4" />
            Entrar
          </a>
        </Button>
      ) : null}
    </div>
  );
}

export function ConversasComAEquipe() {
  const { data: reunioes = [] } = useMinhasReunioes();
  const { proximas, anteriores } = separarNoTempo(apenasConversas(reunioes), new Date());

  if (proximas.length === 0 && anteriores.length === 0) return null;

  return (
    <section className="academia-vidro rounded-xl p-6">
      <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold">
        <MessageSquare className="h-4 w-4" />
        Conversas com a equipe
      </h2>

      <div className="space-y-2">
        {proximas.map((r) => (
          <CartaoDeConversa key={r.meeting_id} reuniao={r} />
        ))}
      </div>

      {anteriores.length > 0 ? (
        <div className="mt-4 space-y-2">
          <p className="text-xs text-muted-foreground">Anteriores</p>
          {anteriores.map((r) => (
            <CartaoDeConversa key={r.meeting_id} reuniao={r} passada />
          ))}
        </div>
      ) : null}
    </section>
  );
}
