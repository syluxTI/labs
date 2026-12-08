import { useParams, useNavigate, Navigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, Clock, Lock, Pencil, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useProgramState } from '@/hooks/maestro/useProgramState';
import { useMaestroRole } from '@/hooks/maestro/useMaestroRole';
import { useMaestroProgram } from '@/hooks/maestro/useMaestroProgram';
import { isModuleUnlocked } from '@/data/maestro/unlock-utils';
import { estimateBlocoMinutes, countInteractiveBlocks } from '@/data/maestro/reading-time';
import type { ProgramBlock, ProgramDay } from '@/data/maestro/types';

// Single red gradient used for every bloco's top accent strip — keeps the
// grid visually cohesive and on-brand rather than rainbow-cycled.
const ACCENT_GRADIENT = 'from-primary via-primary/70 to-primary/30';

export default function DayOverview() {
  const { dayNum } = useParams<{ dayNum: string }>();
  const navigate = useNavigate();
  const { unlockedModules, isLoading: stateLoading } = useProgramState();
  const { isMaestroAdmin, isLoading: roleLoading } = useMaestroRole();
  const maestroProgram = useMaestroProgram();
  const day = maestroProgram.find((d) => d.day === Number(dayNum));

  if (!day) return <Navigate to="/maestro" replace />;
  if (stateLoading || roleLoading) return null;

  const dayHasUnlockedModules = day.modules.some(
    (mod) => isModuleUnlocked(day.day, mod.id, unlockedModules)
  );
  if (!isMaestroAdmin && !dayHasUnlockedModules) {
    return <Navigate to="/maestro" replace />;
  }

  const totalMinutes = day.blocos.reduce((acc, b) => acc + estimateBlocoMinutes(b.blocks), 0);

  return (
    <div className="max-w-7xl mx-auto space-y-10 pb-10">
      {/* Back */}
      <div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/maestro')}
          className="gap-2 -ml-2 text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="w-4 h-4" />
          Todos os manuais
        </Button>
      </div>

      {/* Manual hero */}
      <header className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary/10 via-card to-card border border-border/60 px-6 md:px-12 pt-10 md:pt-14 pb-10 md:pb-14">
        <span
          aria-hidden="true"
          className="select-none pointer-events-none absolute -top-8 -right-6 md:-right-4 text-[10rem] md:text-[16rem] leading-none font-black tracking-tighter text-primary/[0.07]"
        >
          {String(day.day).padStart(2, '0')}
        </span>

        <p className="relative flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.25em] text-primary">
          <span className="inline-block h-[2px] w-8 bg-primary" />
          Manual {day.day}
        </p>

        <h1 className="relative mt-5 text-3xl md:text-5xl font-black tracking-tight text-foreground leading-[1.05]">
          {day.title}
        </h1>

        {day.subtitle && (
          <p className="relative mt-3 text-base md:text-xl text-muted-foreground leading-relaxed max-w-2xl">
            {day.subtitle}
          </p>
        )}

        <div className="relative mt-6 flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-background/60 border border-border px-3 py-1.5 font-medium text-foreground/80">
            <BookOpen className="w-3.5 h-3.5" />
            {day.blocos.length} bloco{day.blocos.length > 1 ? 's' : ''}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-background/60 border border-border px-3 py-1.5 font-medium text-foreground/80">
            <Clock className="w-3.5 h-3.5" />
            ~{totalMinutes} min no total
          </span>
          {day.foco && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 border border-primary/30 px-3 py-1.5 font-medium text-primary">
              Foco: {day.foco}
            </span>
          )}
        </div>
      </header>

      {/* Bloco cards */}
      <div>
        <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.22em] text-muted-foreground">
          Blocos deste manual
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {day.blocos.map((bloco) => {
            const unlocked = isMaestroAdmin || isModuleUnlocked(day.day, bloco.id, unlockedModules);
            return (
              <BlocoCard
                key={bloco.id}
                day={day}
                bloco={bloco}
                unlocked={unlocked}
                onOpen={() => navigate(`/maestro/dia/${day.day}/bloco/${bloco.id}`)}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

function BlocoCard({
  day, bloco, unlocked, onOpen,
}: {
  day: ProgramDay;
  bloco: ProgramBlock;
  unlocked: boolean;
  onOpen: () => void;
}) {
  const minutes = estimateBlocoMinutes(bloco.blocks);
  const { exercises, activities } = countInteractiveBlocks(bloco.blocks);

  return (
    <button
      type="button"
      onClick={unlocked ? onOpen : undefined}
      disabled={!unlocked}
      className={[
        'group relative overflow-hidden rounded-2xl border bg-card text-left w-full transition-all duration-300',
        unlocked
          ? 'border-border hover:border-primary/50 hover:shadow-xl hover:-translate-y-0.5 cursor-pointer'
          : 'border-border/60 cursor-not-allowed',
      ].join(' ')}
    >
      {/* Top accent strip — always brand red */}
      <div className={`h-1.5 w-full bg-gradient-to-r ${ACCENT_GRADIENT} ${unlocked ? '' : 'opacity-40'}`} />

      <div className={`p-6 space-y-4 ${unlocked ? '' : 'opacity-60'}`}>
        <div className="flex items-start justify-between gap-3">
          <span className="text-4xl md:text-5xl font-black tracking-tighter text-foreground/90 leading-none">
            {String(bloco.displayId ?? bloco.id).padStart(2, '0')}
          </span>
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground mt-1">
            Bloco {day.day}.{bloco.displayId ?? bloco.id}
          </p>
        </div>

        <div>
          <h3 className="text-lg md:text-xl font-bold leading-tight text-foreground line-clamp-2">
            {bloco.title}
          </h3>
          {bloco.description && (
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed line-clamp-2">
              {bloco.description}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-border/50">
          <div className="flex items-center gap-3 text-[11px] font-medium text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {minutes} min
            </span>
            {exercises > 0 && (
              <span className="inline-flex items-center gap-1">
                <Pencil className="w-3 h-3" />
                {exercises}
              </span>
            )}
            {activities > 0 && (
              <span className="inline-flex items-center gap-1 text-primary">
                <Sparkles className="w-3 h-3" />
                {activities}
              </span>
            )}
          </div>

          <span
            className={[
              'inline-flex items-center gap-1 text-sm font-semibold',
              unlocked ? 'text-primary' : 'text-muted-foreground',
            ].join(' ')}
          >
            {unlocked ? (
              <>
                Ler
                <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5" />
                Bloqueado
              </>
            )}
          </span>
        </div>
      </div>
    </button>
  );
}
