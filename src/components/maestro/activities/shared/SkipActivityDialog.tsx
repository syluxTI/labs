import { AlertTriangle, Loader2 } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  capstonesFor,
  dependentsOf,
  dependentHref,
  CAPSTONE_LABELS,
} from '@/lib/maestro/activity-dependencies';

// BRL-340: a confirmação de "não possuo esses dados".
//
// O ponto do diálogo é o cliente entender o custo ANTES de confirmar. Três
// consequências, na ordem em que importam:
//   1. os documentos finais saem sem esses dados (mas sem inventar nada);
//   2. as atividades que dependem desta vão sentir — e quais são, pelo nome;
//   3. o que NÃO acontece: não gasta tentativa, e dá pra desfazer.
//
// AlertDialogContent leva `maestro-theme dark` porque o Radix faz portal para
// fora do shell do Maestro — sem isso o diálogo sai com o tema do app.

export function SkipActivityDialog({
  activityKey,
  activityTitle,
  open,
  onOpenChange,
  onConfirm,
  isPending,
}: {
  activityKey: string;
  activityTitle?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void | Promise<void>;
  isPending: boolean;
}) {
  const capstones = capstonesFor(activityKey);
  const dependents = dependentsOf(activityKey);
  const blocking = dependents.filter((d) => d.via === 'output');

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="maestro-theme dark max-h-[85vh] overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-white">Não possui esses dados?</AlertDialogTitle>
          {/* Descrição em conteúdo inline: o AlertDialogDescription vira um
              <p> e é o que o leitor de tela anuncia. Os blocos ricos abaixo
              ficam como irmãos, fora dele. */}
          <AlertDialogDescription>
            Tudo bem não ter. Melhor pular do que preencher com estimativa — a atividade fica
            registrada como <strong className="text-foreground">não informada</strong> e nada é
            inventado no lugar.
          </AlertDialogDescription>
        </AlertDialogHeader>

        {capstones.length > 0 && (
          <p className="text-sm text-muted-foreground">
            {capstones.length === 2 ? (
              <>
                Seu <strong className="text-foreground">Playbook</strong> e seu{' '}
                <strong className="text-foreground">Planejamento</strong> vão ser gerados sem
                esses dados
              </>
            ) : (
              <>
                Seu{' '}
                <strong className="text-foreground">{CAPSTONE_LABELS[capstones[0]]}</strong> vai
                ser gerado sem esses dados
              </>
            )}
            {activityTitle ? ` — a parte de ${activityTitle} vai` : ' — essa parte vai'} aparecer
            como lacuna a preencher depois.
          </p>
        )}

        {dependents.length > 0 && (
          <div className="rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 px-3 py-2.5 space-y-2">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 dark:text-amber-200">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              {blocking.length > 0
                ? 'Isso vai travar outras atividades'
                : 'Isso afeta outras atividades'}
            </p>
            <ul className="space-y-1.5">
              {dependents.map((dep) => {
                const href = dependentHref(dep);
                return (
                  <li key={dep.activityKey} className="text-xs leading-snug">
                    <span className="font-medium text-foreground">
                      {href ? (
                        <a href={href} className="underline underline-offset-2">
                          {dep.label}
                        </a>
                      ) : (
                        dep.label
                      )}
                    </span>
                    <span className="text-muted-foreground"> — {dep.note}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <p className="text-[11px] text-muted-foreground">
          Pular não gasta nenhuma das suas tentativas de geração, e você pode desfazer quando
          quiser.
        </p>

        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending} className="text-white">
            Voltar
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={isPending}
            onClick={(e) => {
              // preventDefault: o AlertDialog fecha sozinho no click, e a
              // confirmação é assíncrona — quem fecha é o chamador, no sucesso.
              e.preventDefault();
              void onConfirm();
            }}
          >
            {isPending && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
            Não possuo esses dados
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
