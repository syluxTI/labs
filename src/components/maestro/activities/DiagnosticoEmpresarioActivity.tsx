import { useMemo, useState } from 'react';
import { Sparkles, Loader2, Target } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type { DiagnosticoEmpresarioInput, DiagnosticoEmpresarioOutput } from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'mkt-bloco-1-diagnostico-empresario';

const QUESTIONS = [
  'Consegue explicar em 1 frase o posicionamento do seu negócio?',
  'Sabe quantos leads entram/mês e qual a taxa de conversão?',
  'Acompanha resultados com frequência definida (semanal ou mensal)?',
  'Marketing e vendas têm clareza sobre o que é "lead qualificado"?',
  'Sabe qual canal gera o melhor retorno hoje?',
  'Existe plano de marketing documentado com metas e ações?',
];

const TIER_TONE: Record<string, string> = {
  fundacao: 'text-destructive bg-destructive/10 border-destructive/30',
  gaps_criticos: 'text-amber-700 bg-amber-50 border-amber-300 dark:text-amber-200 dark:bg-amber-950/40 dark:border-amber-800',
  otimizacao: 'text-emerald-700 bg-emerald-50 border-emerald-300 dark:text-emerald-200 dark:bg-emerald-950/40 dark:border-emerald-800',
};

export function DiagnosticoEmpresarioActivity() {
  const [answers, setAnswers] = useState<(boolean | null)[]>(Array(QUESTIONS.length).fill(null));
  const [showNew, setShowNew] = useState(false);
  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<DiagnosticoEmpresarioInput, DiagnosticoEmpresarioOutput>(
    ACTIVITY_KEY, { functionName: 'maestro-activity-mkt-diagnostico-empresario', target: scoped.target },
  );
  const all = useMemo(() => answers.every((a) => a != null), [answers]);
  const current = showNew ? null : activity.latest;

  const set = (i: number, v: boolean) => setAnswers((p) => { const n = [...p]; n[i] = v; return n; });
  const submit = async () => {
    if (!all) return;
    try {
      await activity.submitAsync({ answers: answers as boolean[] });
      setAnswers(Array(QUESTIONS.length).fill(null));
      setShowNew(false);
    } catch { /* ignore */ }
  };
  if (activity.isLoading) return <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8"><div className="h-5 w-60 bg-muted rounded mb-3" /><div className="h-4 w-full bg-muted rounded" /></div>;

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <Target className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">Atividade — Diagnóstico do Papel do Empresário no Marketing</p>
      </div>
      <div className="px-6 py-6 space-y-6">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">Responda Sim/Não com honestidade. O Maestro vai pontuar (0–6) e apontar as duas ações mais urgentes.</p>
            <ol className="space-y-2">
              {QUESTIONS.map((q, i) => (
                <li key={i} className="rounded-lg border border-border bg-card px-4 py-3">
                  <div className="flex items-start gap-3 mb-2">
                    <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-muted/60 text-muted-foreground text-sm font-bold shrink-0 mt-0.5">{i + 1}</span>
                    <p className="text-sm text-foreground">{q}</p>
                  </div>
                  <div className="flex gap-2 pl-10">
                    <button type="button" onClick={() => set(i, true)} disabled={activity.isSubmitting} className={`px-4 h-8 rounded-md border text-sm font-semibold ${answers[i] === true ? 'bg-emerald-500 border-emerald-500 text-white' : 'bg-background border-border text-foreground/70 hover:border-emerald-400'}`}>Sim</button>
                    <button type="button" onClick={() => set(i, false)} disabled={activity.isSubmitting} className={`px-4 h-8 rounded-md border text-sm font-semibold ${answers[i] === false ? 'bg-muted-foreground/80 border-muted-foreground/80 text-white' : 'bg-background border-border text-foreground/70'}`}>Não</button>
                  </div>
                </li>
              ))}
            </ol>
            <div className="flex justify-between items-center gap-3">
              <span className="text-sm text-muted-foreground">{answers.filter((a) => a != null).length}/{QUESTIONS.length} respondidas</span>
              <Button onClick={submit} disabled={!all || activity.isSubmitting} className="gap-2">
                {activity.isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" />Analisando…</> : <><Sparkles className="w-4 h-4" />Enviar ao Maestro</>}
              </Button>
            </div>
          </>
        )}
        {current && (
          <div className="space-y-4">
            <div className={`rounded-2xl border-2 px-5 py-4 ${TIER_TONE[current.output?.tier] ?? ''}`}>
              <div className="flex items-center gap-4">
                <span className="text-4xl font-bold">{current.output?.score}/6</span>
                <div>
                  <p className="text-sm font-bold uppercase tracking-widest opacity-80">Resultado</p>
                  <p className="text-base font-semibold">{current.output?.tier_label}</p>
                </div>
              </div>
            </div>
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">Os 2 pontos mais urgentes</p>
              <ol className="space-y-2">
                {current.output?.urgent_points?.map((p, i) => (
                  <li key={i} className="rounded-lg border border-border/60 bg-muted/30 px-3 py-2 flex items-start gap-2">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-primary text-primary-foreground text-sm font-bold shrink-0">{i + 1}</span>
                    <p className="text-sm text-foreground/85">{p}</p>
                  </li>
                ))}
              </ol>
            </div>
            {current.output?.recommendation && (
              <div>
                <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">Recomendação</p>
                <div className="rounded-lg border border-border bg-card px-4 py-3"><ResponseMarkdown>{current.output?.recommendation}</ResponseMarkdown></div>
              </div>
            )}
                                            <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
