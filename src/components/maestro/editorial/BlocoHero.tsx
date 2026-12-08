import { Sparkles } from 'lucide-react';
import type { ProgramDay, ProgramBlock } from '@/data/maestro/types';
import { countInteractiveBlocks } from '@/data/maestro/reading-time';

interface BlocoHeroProps {
  day: ProgramDay;
  bloco: ProgramBlock;
}

export function BlocoHero({ day, bloco }: BlocoHeroProps) {
  const { activities } = countInteractiveBlocks(bloco.blocks);

  const num = String(bloco.displayId ?? bloco.id).padStart(2, '0');

  return (
    <header className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary/10 via-card to-card border border-border/60 px-6 md:px-12 pt-10 md:pt-14 pb-10 md:pb-14">
      {/* Decorative giant number */}
      <span
        aria-hidden="true"
        className="select-none pointer-events-none absolute -top-8 -right-6 md:-right-4 text-[10rem] md:text-[16rem] leading-none font-black tracking-tighter text-muted/50"
      >
        {num}
      </span>

      <div className="relative max-w-3xl">
        <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-primary">
          <span className="inline-block h-[2px] w-8 bg-primary" />
          Módulo {day.day} · {day.title}
        </p>

        <h1 className="mt-4 text-3xl md:text-5xl font-black tracking-tight text-foreground leading-[1.05]">
          {bloco.title}
        </h1>

        {bloco.description && (
          <p className="mt-5 text-base md:text-lg text-muted-foreground leading-relaxed max-w-2xl">
            {bloco.description}
          </p>
        )}

        {activities > 0 && (
          <div className="mt-7 flex flex-wrap items-center gap-2 text-xs">
            <MetaPill
              icon={<Sparkles className="w-3.5 h-3.5" />}
              label={`${activities} atividade${activities > 1 ? 's' : ''} com Maestro`}
              accent
            />
          </div>
        )}
      </div>
    </header>
  );
}

function MetaPill({
  icon, label, accent,
}: {
  icon: React.ReactNode;
  label: string;
  accent?: boolean;
}) {
  return (
    <span
      className={[
        'inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 font-medium border',
        accent
          ? 'bg-primary text-primary-foreground border-primary'
          : 'bg-background/60 text-foreground/80 border-border',
      ].join(' ')}
    >
      {icon}
      {label}
    </span>
  );
}
