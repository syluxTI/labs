import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CalendarClock, CheckCircle2, Target } from "lucide-react";
import type { AtaConteudo } from "@/hooks/academia/useAcademiaAta";

/**
 * A ata da devolutiva, como o aluno lê.
 *
 * Serve também à tela de revisão do professor, para ele ver exatamente o que
 * o aluno vai ver. Duas renderizações do mesmo texto divergem com o tempo, e
 * aí quem aprova aprova uma coisa e o aluno recebe outra.
 */
export function AtaDevolutiva({
  ata,
  data,
  professor,
}: {
  ata: AtaConteudo;
  data?: string;
  /** Nome de quem conduziu. Vem do campo `consultor_nome` da RPC. */
  professor?: string;
}) {
  const passos = ata.proximos_passos ?? [];
  const areas = ata.areas_prioritarias ?? [];

  return (
    <article className="space-y-5">
      {(data || professor) && (
        <header className="text-sm text-muted-foreground">
          {data && (
            <span className="inline-flex items-center gap-1.5">
              <CalendarClock className="h-3.5 w-3.5" />
              {format(parseISO(data), "d 'de' MMMM 'de' yyyy", { locale: ptBR })}
            </span>
          )}
          {professor && <span> · com {professor}</span>}
        </header>
      )}

      {ata.resumo && <p className="leading-relaxed">{ata.resumo}</p>}

      {areas.length > 0 && (
        <section>
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <Target className="h-4 w-4 text-brl-primary" />
            Áreas prioritárias
          </h3>
          <ol className="space-y-1.5">
            {areas.map((a, i) => (
              <li key={a} className="flex gap-2 text-sm">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brl-primary/10 text-[11px] font-semibold text-brl-primary">
                  {i + 1}
                </span>
                {a}
              </li>
            ))}
          </ol>
        </section>
      )}

      {passos.length > 0 && (
        <section>
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <CheckCircle2 className="h-4 w-4 text-brl-primary" />
            Combinados
          </h3>
          <ul className="space-y-2">
            {passos.map((p, i) => (
              <li key={i} className="rounded-lg border border-border px-3 py-2 text-sm">
                {p.acao}
                {p.prazo && (
                  <span className="ml-2 text-xs text-muted-foreground">· {p.prazo}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {ata.participantes && ata.participantes.length > 0 && (
        <footer className="border-t border-border pt-3 text-xs text-muted-foreground">
          Participaram: {ata.participantes.join(", ")}
        </footer>
      )}
    </article>
  );
}
