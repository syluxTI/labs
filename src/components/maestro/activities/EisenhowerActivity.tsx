import { useMemo, useState } from 'react';
import { Sparkles, Loader2, Grid3x3, Plus, X, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type {
  EisenhowerInput,
  EisenhowerOutput,
  EisenhowerQuadrante,
  EisenhowerTarefa,
} from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'vendas-bloco-5-eisenhower';

const QUADRANTE_META: Record<EisenhowerQuadrante, { title: string; subtitle: string; bg: string; border: string; pill: string }> = {
  urgente_importante: {
    title: 'Faça agora',
    subtitle: 'Urgente + Importante',
    bg: 'bg-rose-600',
    border: 'border-rose-600',
    pill: 'bg-white text-rose-700',
  },
  nao_urgente_importante: {
    title: 'Agende com data e foco',
    subtitle: 'Importante + Não urgente',
    bg: 'bg-sky-600',
    border: 'border-sky-600',
    pill: 'bg-white text-sky-700',
  },
  urgente_nao_importante: {
    title: 'Delegue com clareza',
    subtitle: 'Urgente + Não importante',
    bg: 'bg-amber-600',
    border: 'border-amber-600',
    pill: 'bg-white text-amber-700',
  },
  nao_urgente_nao_importante: {
    title: 'Elimine ou repense',
    subtitle: 'Nem urgente, nem importante',
    bg: 'bg-slate-600',
    border: 'border-slate-600',
    pill: 'bg-white text-slate-700',
  },
};

const ORDER: EisenhowerQuadrante[] = [
  'urgente_importante',
  'nao_urgente_importante',
  'urgente_nao_importante',
  'nao_urgente_nao_importante',
];

const MAX_TAREFAS = 10;
const MIN_TAREFAS = 5;

export function EisenhowerActivity() {
  const [contexto, setContexto] = useState('');
  const [tarefas, setTarefas] = useState<string[]>(['', '', '', '', '']);
  const [showNew, setShowNew] = useState(false);
  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<EisenhowerInput, EisenhowerOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-eisenhower', target: scoped.target },
  );

  const preenchidas = useMemo(() => tarefas.filter((t) => t.trim().length >= 3).length, [tarefas]);
  const canSubmit = contexto.trim().length >= 10 && preenchidas >= MIN_TAREFAS;
  const current = showNew ? null : activity.latest;

  const addTarefa = () => {
    if (tarefas.length >= MAX_TAREFAS) return;
    setTarefas([...tarefas, '']);
  };
  const removeTarefa = (i: number) => {
    if (tarefas.length <= MIN_TAREFAS) return;
    setTarefas(tarefas.filter((_, j) => j !== i));
  };
  const updateTarefa = (i: number, val: string) => {
    setTarefas(tarefas.map((t, j) => (j === i ? val : t)));
  };

  const submit = async () => {
    if (!canSubmit) return;
    const cleaned = tarefas.map((t) => t.trim()).filter((t) => t.length >= 3);
    try {
      await activity.submitAsync({ contexto: contexto.trim(), tarefas: cleaned });
      setContexto(''); setTarefas(['', '', '', '', '']); setShowNew(false);
    } catch { /* noop */ }
  };

  const groupedByQuadrante = useMemo(() => {
    if (!current) return null;
    const groups: Record<EisenhowerQuadrante, EisenhowerTarefa[]> = {
      urgente_importante: [],
      nao_urgente_importante: [],
      urgente_nao_importante: [],
      nao_urgente_nao_importante: [],
    };
    const tarefas = Array.isArray(current.output?.tarefas_classificadas)
      ? current.output?.tarefas_classificadas
      : [];
    for (const t of tarefas) {
      if (groups[t.quadrante]) groups[t.quadrante].push(t);
    }
    return groups;
  }, [current]);

  if (activity.isLoading) {
    return <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8 animate-pulse"><div className="h-5 w-60 bg-muted rounded" /></div>;
  }

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <Grid3x3 className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">Matriz de Eisenhower Comercial</p>
      </div>
      <div className="px-6 py-6 space-y-5">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              Liste <strong>{MIN_TAREFAS} a {MAX_TAREFAS} tarefas</strong> que tomam seu tempo hoje na operação comercial. O Maestro distribui nos 4 quadrantes (faça agora / agende / delegue / elimine) e indica para qual papel delegar.
            </p>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Contexto (empresa, seu papel, momento atual)</label>
              <Textarea
                rows={2}
                value={contexto}
                onChange={(e) => setContexto(e.target.value)}
                placeholder="Ex.: Sou dono de uma clínica de estética, tenho 3 vendedoras, estou crescendo mas passo o dia apagando incêndio no atendimento…"
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium">Tarefas do seu dia a dia</label>
                <span className="text-xs text-muted-foreground">{preenchidas}/{tarefas.length} preenchidas (mín. {MIN_TAREFAS})</span>
              </div>
              {tarefas.map((t, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="w-6 text-xs font-bold text-muted-foreground">{i + 1}.</span>
                  <Input
                    value={t}
                    onChange={(e) => updateTarefa(i, e.target.value)}
                    placeholder="Ex.: Responder dúvidas de preço no WhatsApp"
                    className="flex-1"
                  />
                  {tarefas.length > MIN_TAREFAS && (
                    <button
                      type="button"
                      onClick={() => removeTarefa(i)}
                      className="w-8 h-8 rounded-md text-muted-foreground hover:bg-muted hover:text-foreground flex items-center justify-center shrink-0"
                      aria-label={`Remover tarefa ${i + 1}`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
              {tarefas.length < MAX_TAREFAS && (
                <Button type="button" variant="outline" size="sm" onClick={addTarefa} className="gap-2 mt-1">
                  <Plus className="w-3.5 h-3.5" />Adicionar tarefa
                </Button>
              )}
            </div>
            <div className="flex items-center justify-end">
              <Button onClick={submit} disabled={!canSubmit || activity.isSubmitting} className="gap-2">
                {activity.isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" />Classificando…</> : <><Sparkles className="w-4 h-4" />Enviar ao Maestro</>}
              </Button>
            </div>
          </>
        )}
        {current && groupedByQuadrante && (
          <div className="space-y-5">
            <div className="rounded-xl border border-primary/30 bg-gradient-to-br from-primary/[0.06] via-card to-card p-5">
              <p className="text-xs font-bold uppercase tracking-widest text-primary mb-1">Prioridade da semana</p>
              <p className="text-base leading-relaxed">{current.output?.prioridade_da_semana}</p>
            </div>
            {current.output?.alerta && (
              <div className="rounded-lg border border-amber-500/50 bg-amber-500/[0.06] p-4 flex gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <p className="text-sm text-foreground/90">{current.output?.alerta}</p>
              </div>
            )}
            <div className="grid sm:grid-cols-2 gap-3">
              {ORDER.map((q) => {
                const meta = QUADRANTE_META[q];
                const items = groupedByQuadrante[q];
                return (
                  <article key={q} className={`rounded-xl border ${meta.border} ${meta.bg} overflow-hidden flex flex-col`}>
                    <div className="px-4 py-4 flex flex-col gap-3">
                      <header>
                        <span className={`inline-block text-[10px] font-black uppercase tracking-[0.2em] px-2 py-0.5 rounded ${meta.pill}`}>
                          {meta.subtitle}
                        </span>
                        <h5 className="mt-2 text-base font-bold text-white leading-tight">
                          {meta.title}
                        </h5>
                        <p className="mt-1 text-xs text-white/85 leading-snug">
                          {current.output?.resumo_por_quadrante?.[q]}
                        </p>
                      </header>
                      {items.length === 0 ? (
                        <p className="text-xs text-white/75 italic">Nada classificado aqui.</p>
                      ) : (
                        <ul className="space-y-2">
                          {items.map((t, i) => (
                            <li key={i} className="rounded-lg border border-border/60 bg-card px-3 py-2.5">
                              <p className="text-sm font-semibold text-foreground leading-snug">{t.tarefa}</p>
                              <p className="mt-1 text-xs text-foreground/75 leading-snug">
                                <span className="font-semibold text-foreground">→</span> {t.acao}
                              </p>
                              {t.delegar_para && (
                                <p className="mt-1.5 inline-flex items-center gap-1 rounded-md bg-background border border-border px-2 py-0.5 text-[11px] text-foreground/80">
                                  <span className="font-semibold">Delegar para:</span> {t.delegar_para}
                                </p>
                              )}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
            <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
          </div>
        )}
      </div>
    </div>
  );
}
