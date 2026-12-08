import { useMemo, useState } from 'react';
import { Sparkles, Loader2, Compass, TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import { LikertScale } from './shared/LikertScale';
import type {
  MapaConscienciaInput,
  MapaConscienciaOutput,
  MapaConscienciaTier,
} from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'vendas-bloco-1-mapa-consciencia';

const QUESTIONS = [
  'Existe processo comercial documentado com etapas claras?',
  'CRM em uso por todo o time?',
  'Dados de funil acompanhados semanalmente?',
  'Marketing de conteúdo gerando leads de forma consistente?',
  'Funil de nutrição automatizado?',
  'ICP documentado e alinhado entre marketing e vendas?',
  'IA usada no atendimento ou qualificação?',
  'Personalização da jornada por perfil/comportamento do lead?',
  'Análise de motivos de perda gera ajustes mensais?',
  'Pós-venda automatizado e mensurado?',
];

const TIER_TONE: Record<MapaConscienciaTier, string> = {
  '1.0': 'bg-gradient-to-br from-rose-500 to-red-700 border-rose-300/50 shadow-rose-500/30',
  '2.0': 'bg-gradient-to-br from-amber-400 to-orange-500 border-amber-300/60 shadow-amber-500/30',
  '3.0': 'bg-gradient-to-br from-sky-400 to-blue-600 border-sky-300/60 shadow-sky-500/30',
  '4.0': 'bg-gradient-to-br from-emerald-400 to-emerald-600 border-emerald-300/60 shadow-emerald-500/30',
};
const TIER_BAR: Record<MapaConscienciaTier, string> = {
  '1.0': 'bg-rose-500',
  '2.0': 'bg-amber-500',
  '3.0': 'bg-sky-500',
  '4.0': 'bg-emerald-500',
};

export function MapaConscienciaActivity() {
  const [scores, setScores] = useState<Array<number | null>>(Array(10).fill(null));
  const [showNew, setShowNew] = useState(false);
  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<MapaConscienciaInput, MapaConscienciaOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-mapa-consciencia', target: scoped.target },
  );

  // nicho is resolved server-side from past submissions.
  const answered = useMemo(() => scores.filter((s): s is number => s !== null).length, [scores]);
  const canSubmit = answered === 10;
  const current = showNew ? null : activity.latest;

  const submit = async () => {
    if (!canSubmit) return;
    try {
      await activity.submitAsync({ nicho: '', scores: scores as number[] });
      setScores(Array(10).fill(null)); setShowNew(false);
    } catch { /* noop */ }
  };

  if (activity.isLoading) {
    return <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8 animate-pulse"><div className="h-5 w-60 bg-muted rounded" /></div>;
  }

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <Compass className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">Mapa de Consciência Comercial</p>
      </div>
      <div className="px-6 py-6 space-y-5">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              Avalie de <strong>1 (não existe)</strong> a <strong>5 (excelente)</strong> cada aspecto
              do seu processo comercial. O Maestro classifica seu negócio em <strong>Vendas 1.0, 2.0, 3.0 ou 4.0</strong> e devolve os movimentos para avançar, reaproveitando o nicho que você já contou antes.
            </p>
            <div className="space-y-3">
              {QUESTIONS.map((q, i) => (
                <div
                  key={i}
                  className="rounded-lg border border-border bg-card px-4 py-3 sm:flex sm:items-center sm:gap-4"
                >
                  <div className="sm:flex-1 min-w-0">
                    <p className="font-semibold text-sm text-foreground">{i + 1}. {q}</p>
                  </div>
                  <div className="mt-2 sm:mt-0 shrink-0">
                    <LikertScale
                      compact
                      value={scores[i]}
                      onChange={(v) =>
                        setScores((p) => p.map((x, j) => (j === i ? v : x)))
                      }
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">{answered}/10 respondidas</span>
              <Button onClick={submit} disabled={!canSubmit || activity.isSubmitting} className="gap-2">
                {activity.isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" />Analisando…</> : <><Sparkles className="w-4 h-4" />Enviar ao Maestro</>}
              </Button>
            </div>
          </>
        )}
        {current && (
          <div className="space-y-5">
            <div className="overflow-hidden rounded-2xl border border-border/60 bg-card">
              <div className="flex items-stretch">
                <div className={`w-1.5 shrink-0 ${TIER_BAR[current.output?.tier]}`} />
                <div className="flex-1 p-6 flex items-center gap-5 flex-col sm:flex-row">
                  <div className={`inline-flex flex-col items-center justify-center w-24 h-24 rounded-full border-2 text-white shadow-lg ${TIER_TONE[current.output?.tier]}`}>
                    <span className="text-3xl font-black leading-none">{current.output?.tier}</span>
                    <span className="text-[10px] font-bold uppercase tracking-widest mt-1 opacity-90">{current.output?.score}/100</span>
                  </div>
                  <div className="flex-1">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground mb-1">Estágio atual</p>
                    <h4 className="text-xl font-bold mb-2">{current.output?.tier_label}</h4>
                    {current.input?.nicho && <p className="text-sm text-foreground/80 leading-relaxed">Nicho: {current.input?.nicho}</p>}
                  </div>
                </div>
              </div>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">Leitura do Maestro</p>
              <div className="rounded-lg border border-border bg-card px-4 py-3"><ResponseMarkdown>{current.output?.resumo}</ResponseMarkdown></div>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/[0.04] p-4">
                <p className="text-xs font-bold uppercase tracking-widest text-emerald-400 mb-2">Pontos fortes</p>
                <ul className="space-y-1.5">
                  {current.output?.pontos_fortes?.map((p, i) => <li key={i} className="text-sm flex gap-2"><span className="text-emerald-400">✓</span>{p}</li>)}
                </ul>
              </div>
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/[0.04] p-4">
                <p className="text-xs font-bold uppercase tracking-widest text-rose-400 mb-2">Gaps críticos</p>
                <ul className="space-y-1.5">
                  {current.output?.gaps_criticos?.map((g, i) => <li key={i} className="text-sm flex gap-2"><span className="text-rose-400">!</span>{g}</li>)}
                </ul>
              </div>
            </div>
            <div className="rounded-xl border border-primary/30 bg-gradient-to-br from-primary/[0.06] via-card to-card p-5">
              <p className="mb-2 flex items-center gap-2 text-sm font-bold uppercase tracking-widest text-primary">
                <TrendingUp className="w-4 h-4" />
                Próximo estágio — Vendas {current.output?.proximo_estagio?.alvo}
              </p>
              <ul className="space-y-1.5">
                {current.output?.proximo_estagio?.movimentos?.map((m, i) => (
                  <li key={i} className="text-sm flex gap-2"><span className="text-primary font-bold">{i + 1}.</span>{m}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/[0.04] p-4">
              <p className="text-xs font-bold uppercase tracking-widest text-amber-400 mb-1">Primeira ação (próximos 7 dias)</p>
              <p className="text-sm">{current.output?.primeira_acao}</p>
            </div>
                    <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
