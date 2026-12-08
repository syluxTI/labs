import { ArrowLeft, ArrowRight, ListOrdered } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { ProgramBlock, ProgramDay } from '@/data/maestro/types';

interface BlocoNavCardsProps {
  day: ProgramDay;
  prevBloco: ProgramBlock | null;
  nextBloco: ProgramBlock | null;
  /** Day that owns `prevBloco` / `nextBloco`. Defaults to `day` when the
   *  bloco lives in the current day; differs only when crossing tracks. */
  prevBlocoDay?: ProgramDay;
  nextBlocoDay?: ProgramDay;
  /** Route prefix for the prev/next/back links. Defaults to '/maestro'
   *  to keep Maestro callers working unchanged; Atlas passes '/atlas'. */
  routePrefix?: string;
  /** Label for the "fim do bloco" back-to-home card. Defaults to
   *  'Voltar ao Maestro'; Atlas overrides to 'Voltar ao Atlas'. */
  backLabel?: string;
}

export function BlocoNavCards({
  day,
  prevBloco,
  nextBloco,
  prevBlocoDay,
  nextBlocoDay,
  routePrefix = '/maestro',
  backLabel = 'Voltar ao Maestro',
}: BlocoNavCardsProps) {
  const navigate = useNavigate();

  const prevDay = prevBlocoDay ?? day;
  const nextDay = nextBlocoDay ?? day;
  const prevHref = prevBloco ? `${routePrefix}/dia/${prevDay.day}/bloco/${prevBloco.id}` : null;
  const nextHref = nextBloco ? `${routePrefix}/dia/${nextDay.day}/bloco/${nextBloco.id}` : null;
  const backToManualHref = routePrefix;

  // React Router keeps scroll position across route changes. When the user
  // hits Anterior / Próximo from the footer we want them at the top of the
  // *next* bloco, not scrolled near the bottom where they clicked.
  const goTo = (href: string) => {
    navigate(href);
    window.scrollTo({ top: 0, behavior: 'auto' });
    // Bloco pages actually scroll inside the layout's <main> (overflow-auto),
    // not on the window — reset it too.
    document.querySelector('main')?.scrollTo({ top: 0, behavior: 'auto' });
  };

  return (
    <div className={`grid gap-4 ${prevBloco && nextBloco ? 'md:grid-cols-2' : 'md:grid-cols-1'}`}>
      {prevHref && prevBloco && (
        <NavCard
          direction="prev"
          bloco={prevBloco}
          day={prevDay}
          onClick={() => goTo(prevHref)}
        />
      )}
      {nextHref && nextBloco && (
        <NavCard
          direction="next"
          bloco={nextBloco}
          day={nextDay}
          onClick={() => goTo(nextHref)}
          fullWhenAlone={!prevBloco}
        />
      )}
      {!nextBloco && (
        <button
          type="button"
          onClick={() => goTo(backToManualHref)}
          className="group relative overflow-hidden rounded-2xl border border-border bg-card p-6 text-left hover:border-primary hover:shadow-lg transition-all"
        >
          <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-primary">
            <ListOrdered className="w-3.5 h-3.5" />
            Fim do bloco
          </p>
          <p className="mt-3 text-lg font-semibold text-foreground">
            {backLabel}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            Ver todos os manuais e ferramentas.
          </p>
          <ArrowRight className="absolute right-5 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all" />
        </button>
      )}
    </div>
  );
}

function NavCard({
  direction, bloco, day, onClick, fullWhenAlone,
}: {
  direction: 'prev' | 'next';
  bloco: ProgramBlock;
  day: ProgramDay;
  onClick: () => void;
  fullWhenAlone?: boolean;
}) {
  const isPrev = direction === 'prev';
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        'group relative overflow-hidden rounded-2xl border border-border bg-card p-6 hover:border-primary hover:shadow-lg hover:-translate-y-0.5 transition-all',
        isPrev ? 'text-left pl-14' : 'text-right pr-14',
        fullWhenAlone ? 'md:col-span-full' : '',
      ].join(' ')}
    >
      {isPrev ? (
        <ArrowLeft className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground group-hover:text-primary group-hover:-translate-x-1 transition-all" />
      ) : (
        <ArrowRight className="absolute right-5 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground group-hover:text-primary group-hover:translate-x-1 transition-all" />
      )}

      <p
        className={`text-[11px] font-bold uppercase tracking-[0.2em] text-muted-foreground ${
          isPrev ? '' : 'justify-end'
        }`}
      >
        {isPrev ? 'Anterior' : 'Próximo'} · Bloco {day.day}.{bloco.displayId ?? bloco.id}
      </p>
      <p className="mt-2 text-lg md:text-xl font-bold text-foreground leading-tight line-clamp-2">
        {bloco.title}
      </p>
    </button>
  );
}
