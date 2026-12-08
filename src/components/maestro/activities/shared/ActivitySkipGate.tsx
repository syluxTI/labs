import { useState, type ComponentType } from 'react';
import { useToast } from '@/hooks/use-toast';
import { useActivitySkip } from '@/hooks/maestro/useActivitySkip';
import { useMaestroRole } from '@/hooks/maestro/useMaestroRole';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { SkipActivityDialog } from './SkipActivityDialog';
import { SkippedActivityCard } from './SkippedActivityCard';
import { CompletedActivityCard } from './CompletedActivityCard';

// BRL-340: envelope de "Não possuo esses dados" em volta de QUALQUER atividade
// do Maestro.
//
// Fica aqui, e não dentro de cada componente de atividade, porque as ~54
// atividades são todas `ComponentType` sem props — o ContentRenderer é o único
// lugar que as monta. Um ponto de integração em vez de 54 arquivos editados.
//
// Este componente existe separado do ActivityFrame por causa das Rules of
// Hooks: o ActivityFrame faz early-return no caminho do `renderActivity`
// (Salus/Atlas) antes de qualquer hook, então os hooks de skip precisam morar
// num componente que só é montado no caminho do registry do Maestro.

export function ActivitySkipGate({
  activityKey,
  Component,
  sectionId,
}: {
  activityKey: string;
  Component: ComponentType;
  sectionId?: string;
}) {
  const { toast } = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const scoped = useScopedSubmissionTarget(activityKey);
  const skip = useActivitySkip(activityKey, scoped.target);
  const { isMaestroAdmin } = useMaestroRole();

  const concluido = skip.isCompleted && !isMaestroAdmin;

  const handleConfirm = async () => {
    try {
      await skip.skip();
      setDialogOpen(false);
    } catch (e) {
      toast({
        title: 'Não deu para pular a atividade',
        description: e instanceof Error ? e.message : 'Tente de novo em instantes.',
        variant: 'destructive',
      });
    }
  };

  const handleUndo = async () => {
    try {
      await skip.unskip();
    } catch (e) {
      toast({
        title: 'Não deu para desfazer',
        description: e instanceof Error ? e.message : 'Tente de novo em instantes.',
        variant: 'destructive',
      });
    }
  };

  const corpo = skip.isSkipped ? (
    <SkippedActivityCard activityKey={activityKey} onUndo={handleUndo} isPending={skip.isPending} />
  ) : concluido ? (
    <>
      <CompletedActivityCard />
      <div aria-disabled="true" className="pointer-events-none select-text opacity-80">
        <Component />
      </div>
    </>
  ) : (
    <>
      <Component />
      {/* Quem já respondeu não vê a saída — só quem ainda está diante do
          formulário. Enquanto o escopo não resolveu, o skip iria para o alvo
          errado, então o botão espera. */}
      {!skip.isCompleted && scoped.isReady && (
        <div className="px-6 pb-5 -mt-1">
          <button
            type="button"
            onClick={() => setDialogOpen(true)}
            className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-2"
          >
            Não possuo esses dados
          </button>
        </div>
      )}
      <SkipActivityDialog
        activityKey={activityKey}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onConfirm={handleConfirm}
        isPending={skip.isPending}
      />
    </>
  );

  return (
    <div
      id={sectionId}
      data-concluido={concluido || undefined}
      className={`my-10 scroll-mt-24 relative rounded-2xl border-2 bg-card overflow-hidden ${
        concluido ? 'border-emerald-500' : 'border-primary'
      }`}
    >
      <span id={`activity-${activityKey}`} aria-hidden className="block scroll-mt-24" />
      <div
        className={`flex items-center gap-2 px-4 py-2 ${
          concluido ? 'bg-emerald-600 text-white' : 'bg-primary text-primary-foreground'
        }`}
      >
        <span className="inline-flex h-2 w-2 rounded-full bg-current" />
        <span className="text-xs font-bold uppercase tracking-[0.2em]">
          {concluido ? 'Exercício concluído' : 'Sua vez — Exercício interativo'}
        </span>
      </div>
      {corpo}
    </div>
  );
}
