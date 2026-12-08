import { ClipboardList } from "lucide-react";
import type { Preparacao } from "@/lib/academia/preparacao-devolutiva";

/**
 * O que o aluno precisa levantar antes da devolutiva.
 *
 * Aparece só depois que a reunião está marcada — antes disso a tarefa é
 * escolher o horário, e uma lista de dever de casa competiria com ela.
 *
 * A lista sai da área em que o aluno foi pior no diagnóstico. Quando essa área
 * foi reconhecida, ela é NOMEADA: é decisão de produto, e tem um custo que vale
 * registrar — dizer "Marketing é a área que mais afeta a sua empresa" entrega o
 * ponto mais fraco antes da devolutiva, que é justamente o que a retirada da
 * prévia do resultado esconde. A diferença é o que vem junto: aqui é uma tarefa
 * ("levante a origem dos últimos 10 clientes"), não uma nota para o aluno
 * interpretar sozinho.
 *
 * O que é nomeado é a ÁREA ("Financeiro"), não o título do bloco do diagnóstico
 * ("Gestão de Caixa e Precificação"). É a área que escolhe o consultor da
 * devolutiva, e é com o nome dela que o agendamento fala ("Consultor de
 * Financeiro") — os dois textos precisam dizer a mesma palavra, ou a tela
 * promete uma coisa e a reunião parece outra. O bloco vem depois, em letra
 * menor: é a procedência da conclusão, não a conclusão.
 *
 * O visual é o da `AtaDevolutiva` — mesma lista numerada com disco verde. As
 * duas são "o combinado da reunião", uma antes e outra depois; parecerem a mesma
 * coisa é o ponto.
 */
export function PreparacaoDevolutiva({ preparacao }: { preparacao: Preparacao }) {
  return (
    <section className="academia-vidro rounded-xl p-6">
      <div className="flex items-start gap-3">
        <ClipboardList className="mt-0.5 h-5 w-5 shrink-0 text-brl-primary" aria-hidden />
        <div className="min-w-0">
          <h2 className="text-base font-semibold">Antes da conversa</h2>
          <p className="mt-1 text-sm leading-relaxed text-foreground/75">
            {preparacao.titulo ? (
              <>
                <strong className="font-medium text-foreground">{preparacao.titulo}</strong> é a
                área que mais afeta a sua empresa hoje — e é por ela que a conversa vai
                começar, porque é onde o consultor viu mais espaço para ganho. Sua devolutiva
                já foi marcada com um consultor dessa área. Chegar com estes números em mãos
                economiza meia reunião:
              </>
            ) : (
              "Chegar com estes números em mãos economiza meia reunião — sem eles, o consultor gasta o tempo perguntando o que você levantaria em cinco minutos:"
            )}
          </p>
          {/* A procedência, e só ela: de que bloco do diagnóstico saiu essa
              conclusão. Em letra menor de propósito — quem lê a frase de cima já
              tem o que precisa, e quem quer conferir a origem encontra aqui. */}
          {preparacao.bloco && (
            <p className="mt-1.5 text-xs text-muted-foreground">
              Medido no bloco <span className="font-medium">{preparacao.bloco}</span> do seu
              diagnóstico.
            </p>
          )}
        </div>
      </div>

      <ol className="mt-4 space-y-2.5">
        {preparacao.itens.map((item, i) => (
          <li key={item} className="flex items-start gap-3 text-sm leading-relaxed">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brl-primary/10 text-[11px] font-semibold text-brl-primary">
              {i + 1}
            </span>
            <span>{item}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
