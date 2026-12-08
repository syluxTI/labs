import { useMemo, useState } from 'react';
import { Sparkles, Loader2, Target, Flame, AlertTriangle, Leaf, Signal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type {
  AtritoJornadaInput,
  AtritoJornadaOutput,
  JornadaEtapa,
  AtritoScore,
} from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'mkt-bloco-2-atrito-jornada';

const ATRITOS_BASE: Array<{ etapa: JornadaEtapa; problema: string }> = [
  { etapa: 'atracao', problema: 'Poucas visitas qualificadas no site / perfil' },
  { etapa: 'atracao', problema: 'Marca é desconhecida no nicho' },
  { etapa: 'consideracao', problema: 'Lead não entende nossa diferença vs concorrente' },
  { etapa: 'consideracao', problema: 'Material educativo raso ou inexistente' },
  { etapa: 'decisao', problema: 'Proposta demora a sair após briefing' },
  { etapa: 'decisao', problema: 'Cliente hesita no preço / acha caro' },
  { etapa: 'primeira_venda', problema: 'Onboarding confuso, cliente perde o "wow"' },
  { etapa: 'pos_venda', problema: 'Cliente some — não há régua ativa' },
  { etapa: 'pos_venda', problema: 'Poucas indicações espontâneas' },
];

const ETAPA_LABEL: Record<JornadaEtapa, string> = {
  atracao: 'Atração', consideracao: 'Consideração', decisao: 'Decisão', primeira_venda: '1ª venda', pos_venda: 'Pós-venda',
};

const SEV_TONE: Record<AtritoJornadaOutput['mapa'][number]['severidade'], { bar: string; text: string; icon: typeof Flame }> = {
  alta: { bar: 'bg-rose-500', text: 'text-rose-400', icon: Flame },
  media: { bar: 'bg-amber-500', text: 'text-amber-400', icon: AlertTriangle },
  baixa: { bar: 'bg-emerald-500', text: 'text-emerald-400', icon: Leaf },
};

export function AtritoJornadaActivity() {
  const [contexto, setContexto] = useState('');
  const [scores, setScores] = useState<number[]>(Array(ATRITOS_BASE.length).fill(3));
  const [showNew, setShowNew] = useState(false);
  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<AtritoJornadaInput, AtritoJornadaOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-atrito-jornada', target: scoped.target },
  );

  const canSubmit = contexto.trim().length >= 5;
  const current = showNew ? null : activity.latest;

  const submit = async () => {
    if (!canSubmit) return;
    try {
      const atritos: AtritoScore[] = ATRITOS_BASE.map((a, i) => ({ ...a, score: scores[i] }));
      await activity.submitAsync({ contexto: contexto.trim(), atritos });
      setShowNew(false);
    } catch { /* noop */ }
  };

  if (activity.isLoading) {
    return <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8 animate-pulse"><div className="h-5 w-60 bg-muted rounded" /></div>;
  }

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <Signal className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">Pontos de Atrito na Jornada</p>
      </div>
      <div className="px-6 py-6 space-y-5">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              Avalie cada atrito de <strong>1</strong> (não é um problema) a <strong>5</strong> (problema grave).
              O Maestro identifica o gargalo principal e recomenda uma ação por etapa.
            </p>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Contexto do negócio</label>
              <Input value={contexto} onChange={(e) => setContexto(e.target.value)} placeholder="Ex.: Clínica de estética facial — mulheres 30-55, ticket R$ 350." />
            </div>
            <div className="space-y-2.5">
              {ATRITOS_BASE.map((a, i) => (
                <div key={i} className="rounded-lg border border-border bg-muted/30 px-4 py-3 sm:flex sm:items-center sm:gap-4">
                  <div className="sm:flex-1 min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-widest text-primary">{ETAPA_LABEL[a.etapa]}</span>
                    <p className="text-sm">{a.problema}</p>
                  </div>
                  <div className="flex gap-1.5 mt-2 sm:mt-0 shrink-0">
                    {[1, 2, 3, 4, 5].map((v) => {
                      const sel = scores[i] === v;
                      return (
                        <button key={v} type="button" onClick={() => setScores((p) => p.map((x, j) => j === i ? v : x))}
                          className={`w-8 h-8 rounded-md text-sm font-bold transition-all ${sel ? 'bg-primary text-primary-foreground scale-110' : 'bg-background border border-border text-foreground/70'}`}>
                          {v}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
            <div className="flex justify-end">
              <Button onClick={submit} disabled={!canSubmit || activity.isSubmitting} className="gap-2">
                {activity.isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" />Analisando…</> : <><Sparkles className="w-4 h-4" />Enviar ao Maestro</>}
              </Button>
            </div>
          </>
        )}
        {current && (
          <div className="space-y-5">
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/[0.04] overflow-hidden">
              <div className="flex items-stretch">
                <div className="w-1.5 shrink-0 bg-rose-500" />
                <div className="flex-1 p-5">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-rose-400 mb-1 flex items-center gap-1.5"><Target className="w-3 h-3" />Gargalo principal</p>
                  <h4 className="text-lg font-bold">{current.output?.gargalo_principal?.titulo}</h4>
                  <p className="text-xs text-muted-foreground mt-1">{ETAPA_LABEL[current.output?.gargalo_principal?.etapa as JornadaEtapa]}</p>
                  <p className="text-sm text-foreground/85 mt-2"><span className="font-medium">Causa:</span> {current.output?.gargalo_principal?.causa_provavel}</p>
                  <p className="text-sm text-foreground/85 mt-1"><span className="font-medium">Ação:</span> {current.output?.gargalo_principal?.acao_recomendada}</p>
                </div>
              </div>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">Mapa de atritos</p>
              <ol className="space-y-2">
                {current.output?.mapa?.map((m, i) => {
                  const sev = SEV_TONE[m.severidade];
                  const Icon = sev.icon;
                  return (
                    <li key={i} className="rounded-lg border border-border bg-card overflow-hidden">
                      <div className="flex items-stretch">
                        <div className={`w-1 shrink-0 ${sev.bar}`} />
                        <div className="flex-1 p-3 space-y-1.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Icon className={`w-3.5 h-3.5 ${sev.text}`} />
                            <span className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{ETAPA_LABEL[m.etapa as JornadaEtapa]}</span>
                            <span className={`text-[10px] font-bold uppercase tracking-widest ${sev.text}`}>{m.severidade}</span>
                          </div>
                          <p className="text-sm font-semibold">{m.titulo}</p>
                          <p className="text-xs text-foreground/80"><span className="font-medium">Causa:</span> {m.causa_provavel}</p>
                          <p className="text-xs text-foreground/80"><span className="font-medium">Ação:</span> {m.acao_recomendada}</p>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">Leitura do Maestro</p>
              <div className="rounded-lg border border-border bg-card px-4 py-3"><ResponseMarkdown>{current.output?.narrative}</ResponseMarkdown></div>
            </div>
                    <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
