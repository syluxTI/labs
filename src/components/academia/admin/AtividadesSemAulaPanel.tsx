import { ListChecks, Loader2 } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAtribuirAtividade, type Avaliacao } from "@/hooks/academia/useAcademiaAvaliacoes";

interface AulaResumida {
  id: string;
  title: string;
}

/**
 * As atividades que chegaram ao módulo sem dono.
 *
 * Elas nascem assim de propósito. A importação lê os arquivos do professor e
 * traz as questões — mas os vídeos do módulo se chamam "1 - Finanças",
 * "2 - Finanças"…, e só quem conhece o conteúdo sabe qual aula casa com
 * "Precificação Estratégica". Um importador que adivinhasse pela ordem
 * penduraria a avaliação errada na aula errada, e o erro só apareceria com o
 * aluno já respondendo.
 *
 * Então o passo fica aqui, explícito: uma lista curta, um seletor por linha, e
 * a atividade some daqui assim que ganha aula.
 */
export function AtividadesSemAulaPanel({
  atividades,
  aulas,
}: {
  atividades: Avaliacao[];
  aulas: AulaResumida[];
}) {
  const atribuir = useAtribuirAtividade();

  return (
    <section className="rounded-xl border border-dashed border-brl-primary/40 bg-brl-primary/[0.04] p-4">
      <div className="mb-3 flex items-start gap-2">
        <ListChecks className="mt-0.5 h-4 w-4 shrink-0 text-brl-primary" />
        <div>
          <h3 className="text-sm font-semibold">
            Atividades sem aula ({atividades.length})
          </h3>
          <p className="text-xs text-muted-foreground">
            Escolha a aula de cada uma. Enquanto não tiverem aula, elas não aparecem para o aluno.
          </p>
        </div>
      </div>

      <ul className="space-y-2">
        {atividades.map((a) => (
          <li
            key={a.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2"
          >
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{a.title}</span>
            <div className="flex items-center gap-2">
              {atribuir.isPending && atribuir.variables?.avaliacaoId === a.id && (
                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
              )}
              <Select
                onValueChange={(aulaId) =>
                  atribuir.mutate({ avaliacaoId: a.id, aulaId })
                }
              >
                <SelectTrigger className="h-8 w-[16rem] text-xs">
                  <SelectValue placeholder="Escolher a aula…" />
                </SelectTrigger>
                <SelectContent>
                  {aulas.map((aula) => (
                    <SelectItem key={aula.id} value={aula.id} className="text-xs">
                      {aula.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
