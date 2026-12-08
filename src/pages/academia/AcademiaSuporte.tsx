import { FaixaJornada } from "@/components/academia/FaixaJornada";
import marcaAcademia from "@/assets/academia/academia-vertical.png";
import marcaAcademiaBranca from "@/assets/academia/academia-vertical-branca.png";
import { ChatPainel } from "@/components/academia/ChatPainel";
import { Skeleton } from "@/components/ui/skeleton";
import { useMeuCs, useMinhaMatriculaId } from "@/hooks/academia/useAcademiaMensagens";

/**
 * O canal do aluno com o time.
 *
 * Tela própria, e não um widget flutuante como no Vanguard/CORE: a Academia já
 * navega pela barra lateral, e o aluno passa semanas aqui — uma conversa de
 * suporte de programa longo merece a tela inteira, não um balão de 380px sobre
 * o conteúdo.
 *
 * Quem responde é o CS designado do aluno (e os admins). A tela diz o nome
 * dele: "fale com a equipe" vira uma pessoa, não um balcão.
 */
export default function AcademiaSuporte() {
  const { data: matriculaId, isLoading } = useMinhaMatriculaId();
  const { data: cs } = useMeuCs();
  const primeiroNome = cs?.nome?.trim().split(/\s+/)[0];

  if (isLoading) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-4 md:p-6">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  return (
    <div className="mx-auto flex h-full min-h-0 max-w-4xl flex-col gap-4 p-4 md:p-6">
      <FaixaJornada
        titulo="Fale com a equipe"
        resumo={
          cs?.nome
            ? `Seu CS é ${cs.nome} — dúvidas sobre o conteúdo, as atividades ou a plataforma`
            : "Dúvidas sobre o conteúdo, as atividades ou a plataforma"
        }
      />

      {/* A marca ao fundo, quase apagada. Fica AQUI e não no `ChatPainel`
          porque a mesma conversa aparece na fila do staff, onde uma marca
          d'água atrás de dezenas de conversas seria ruído.

          Opacidade em dois valores: no claro a marca é escura sobre superfície
          clara e 7% já se enxerga; no escuro a versão branca a 7% brilharia
          atrás do texto, então cai para 5%. */}
      <div className="academia-vidro academia-vidro-fino relative min-h-0 flex-1 overflow-hidden rounded-xl">
        <img
          src={marcaAcademia}
          alt=""
          aria-hidden
          className="pointer-events-none absolute left-1/2 top-1/2 w-3/5 max-w-xs -translate-x-1/2 -translate-y-1/2 select-none opacity-[0.07] dark:hidden"
        />
        <img
          src={marcaAcademiaBranca}
          alt=""
          aria-hidden
          className="pointer-events-none absolute left-1/2 top-1/2 hidden w-3/5 max-w-xs -translate-x-1/2 -translate-y-1/2 select-none opacity-[0.05] dark:block"
        />
        <div className="relative flex h-full min-h-0 flex-col">
          <ChatPainel
            matriculaId={matriculaId}
            comoStaff={false}
            vidro
            grande
            vazio={`Escreva sua primeira mensagem. ${primeiroNome ?? "Alguém do time"} responde por aqui — normalmente no mesmo dia útil.`}
          />
        </div>
      </div>
    </div>
  );
}
