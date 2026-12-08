import { ArrowRight, CheckCircle2, Eye, Lock, LockOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ProgramBlock, ProgramDay } from '@/data/maestro/types';

/**
 * Bloco card used by the Maestro Dashboard and the Atlas Dashboard. Gradient
 * top strip in the active theme's primary, big bloco ID number, title +
 * description, lock-state footer, and (for admins) a "Ver conteúdo /
 * Bloquear ↔ Desbloquear" action bar layered on top. Routes are constructed
 * by the parent (via the onClick / onViewContent callbacks) so this stays
 * product-agnostic — the same component renders red for Maestro and green
 * for Atlas because everything goes through the theme's --primary variable.
 */

const ACCENT_GRADIENT = 'from-primary via-primary/70 to-primary/30';

interface BlocoCardProps {
  day: ProgramDay;
  bloco: ProgramBlock;
  unlocked: boolean;
  completed?: boolean;
  isJustUnlocked: boolean;
  isAdmin: boolean;
  onClick: () => void;
  onViewContent: () => void;
  onToggleBlock?: () => void;
  isToggling: boolean;
}

export function BlocoCard({
  day,
  bloco,
  unlocked,
  completed = false,
  isJustUnlocked,
  isAdmin,
  onClick,
  onViewContent,
  onToggleBlock,
  isToggling,
}: BlocoCardProps) {
  const isDone = completed && !isAdmin;
  const isClickable = !isAdmin && unlocked && !isDone;

  const shellClass = [
    'group relative overflow-hidden rounded-2xl border bg-card text-left w-full transition-all duration-300',
    isDone
      ? 'border-emerald-500/50 bg-emerald-500/5'
      : isJustUnlocked
      ? 'animate-card-glow border-primary/60'
      : unlocked
        ? isClickable
          ? 'border-border hover:border-primary/50 hover:shadow-xl hover:-translate-y-0.5'
          : 'border-border'
        : isAdmin
          ? 'border-dashed border-primary/40'
          : 'border-border/40',
  ].join(' ');

  return (
    <article className={shellClass}>
      <button
        type="button"
        onClick={isClickable ? onClick : undefined}
        aria-disabled={isDone || undefined}
        className={`block w-full text-left ${isClickable ? 'cursor-pointer' : isAdmin || isDone ? 'cursor-default' : 'cursor-not-allowed'}`}
      >
        {/* Top accent strip */}
        <div
          aria-hidden="true"
          className={`h-1.5 w-full bg-gradient-to-r ${isDone ? 'from-emerald-500 via-emerald-500/70 to-emerald-500/30' : ACCENT_GRADIENT} ${unlocked ? '' : 'opacity-40'}`}
        />

        <div className={`p-6 space-y-4 ${unlocked ? '' : 'opacity-70'}`}>
          <div className="flex items-start justify-between gap-3">
            <span className="text-4xl md:text-5xl font-black tracking-tighter text-foreground/90 leading-none">
              {String(bloco.displayId ?? bloco.id).padStart(2, '0')}
            </span>
            <div className="flex items-center gap-2 mt-1">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-muted-foreground">
                Bloco {day.day}.{bloco.displayId ?? bloco.id}
              </p>
              {isDone ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
              ) : unlocked ? (
                <LockOpen className="w-3.5 h-3.5 text-primary/50" />
              ) : (
                <Lock
                  className={`w-3.5 h-3.5 ${isJustUnlocked ? 'animate-lock-break text-primary' : 'text-muted-foreground/50'}`}
                />
              )}
            </div>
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

          <div className="flex items-center justify-end pt-2 border-t border-border/50">
            <span
              className={`inline-flex items-center gap-1 text-sm font-semibold ${
                isDone ? 'text-emerald-500' : unlocked ? 'text-primary' : 'text-muted-foreground'
              }`}
            >
              {isDone ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  Concluído
                </>
              ) : unlocked ? (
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

      {isAdmin && (
        <div className="px-6 pb-5 flex gap-2">
          <Button
            variant="outline"
            size="sm"
            className="flex-1 gap-1.5 h-8 text-xs"
            onClick={(e) => {
              e.stopPropagation();
              onViewContent();
            }}
          >
            <Eye className="w-3.5 h-3.5" />
            Ver conteúdo
          </Button>
          {onToggleBlock && (
            <Button
              variant={unlocked ? 'secondary' : 'default'}
              size="sm"
              className="flex-1 gap-1.5 h-8 text-xs"
              disabled={isToggling}
              onClick={(e) => {
                e.stopPropagation();
                onToggleBlock();
              }}
            >
              {unlocked ? <Lock className="w-3.5 h-3.5" /> : <LockOpen className="w-3.5 h-3.5" />}
              {unlocked ? 'Bloquear' : 'Desbloquear'}
            </Button>
          )}
        </div>
      )}

      {!isAdmin && !unlocked && !isJustUnlocked && (
        <div className="absolute inset-0 bg-background/30 backdrop-blur-[0.5px] flex items-center justify-center pointer-events-none">
          <Lock className="w-8 h-8 text-muted-foreground/30" />
        </div>
      )}
    </article>
  );
}
