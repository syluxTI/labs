import { useState } from 'react';
import { Sparkles, Loader2, Gauge } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type { MaturidadeIaInput, MaturidadeIaOutput } from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'ia-bloco-7-maturidade-ia';

const QUESTIONS: Array<{ k: keyof MaturidadeIaInput; l: string }> = [
  { k: 'time_usa_ia_semanalmente', l: 'O time usa IA toda semana?' },
  { k: 'biblioteca_prompts', l: 'Existe biblioteca de prompts compartilhada?' },
  { k: 'ia_marketing', l: 'IA está em uso no marketing?' },
  { k: 'ia_vendas', l: 'IA está em uso nas vendas?' },
  { k: 'automacao_ativa', l: 'Existe automação ativa (Zapier, n8n, etc.)?' },
  { k: 'crm_conversa_ia', l: 'O CRM conversa com IA (alertas, enriquecimento)?' },
  { k: 'dono_centraliza', l: 'Só o dono sabe operar IA? (a resposta negativa soma ponto)' },
  { k: 'ha_indicadores', l: 'Há indicadores do impacto da IA no negócio?' },
];

const NIVEL_TONE: Record<MaturidadeIaOutput['nivel'], string> = {
  0: 'bg-gradient-to-br from-rose-500 to-red-700 border-rose-300/50',
  1: 'bg-gradient-to-br from-amber-400 to-orange-500 border-amber-300/60',
  2: 'bg-gradient-to-br from-sky-400 to-blue-600 border-sky-300/60',
  3: 'bg-gradient-to-br from-violet-400 to-purple-600 border-violet-300/60',
  4: 'bg-gradient-to-br from-emerald-400 to-emerald-600 border-emerald-300/60',
};

const DEFAULT: MaturidadeIaInput = {
  time_usa_ia_semanalmente: false, biblioteca_prompts: false, ia_marketing: false, ia_vendas: false,
  automacao_ativa: false, crm_conversa_ia: false, dono_centraliza: false, ha_indicadores: false,
};

export function MaturidadeIaActivity() {
  const [v, setV] = useState<MaturidadeIaInput>(DEFAULT);
  const [showNew, setShowNew] = useState(false);
  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<MaturidadeIaInput, MaturidadeIaOutput>(
    ACTIVITY_KEY, { functionName: 'maestro-activity-maturidade-ia', target: scoped.target },
  );
  const current = showNew ? null : activity.latest;

  const submit = async () => { try { await activity.submitAsync(v); setShowNew(false); } catch { /* noop */ } };

  if (activity.isLoading) return <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8 animate-pulse"><div className="h-5 w-60 bg-muted rounded" /></div>;

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <Gauge className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">Maturidade em IA</p>
      </div>
      <div className="px-6 py-6 space-y-5">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">Responda Sim ou Não às 8 perguntas. O Maestro devolve o nível de maturidade (0-4), uma descrição do estágio atual e o próximo passo para avançar.</p>
            <div className="space-y-2">
              {QUESTIONS.map((q) => {
                const val = v[q.k];
                return (
                  <div key={q.k} className="rounded-lg border border-border bg-muted/30 px-4 py-3 flex items-center gap-3">
                    <p className="flex-1 text-sm">{q.l}</p>
                    <div className="flex gap-2">
                      {[{ k: true, l: 'Sim' }, { k: false, l: 'Não' }].map((o) => (
                        <button key={String(o.k)} type="button" onClick={() => setV({ ...v, [q.k]: o.k })}
                          className={`w-16 h-9 rounded-md border text-xs font-semibold ${val === o.k ? 'bg-primary text-primary-foreground border-primary' : 'bg-background border-border text-foreground/70'}`}>{o.l}</button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex justify-end"><Button onClick={submit} disabled={activity.isSubmitting} className="gap-2">{activity.isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" />Avaliando…</> : <><Sparkles className="w-4 h-4" />Enviar ao Maestro</>}</Button></div>
          </>
        )}
        {current && (
          <div className="space-y-4">
            <div className={`rounded-2xl border-2 p-6 text-center text-white shadow-lg ${NIVEL_TONE[current.output?.nivel]}`}>
              <p className="text-[10px] font-bold uppercase tracking-widest opacity-80">Nível {current.output?.nivel}</p>
              <h3 className="mt-1 text-3xl md:text-4xl font-black tracking-tight">{current.output?.nivel_label}</h3>
              <p className="mt-2 text-sm opacity-90">Score {current.output?.score}/8</p>
            </div>
            <div className="rounded-lg border border-border bg-muted/30 p-4"><p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-1">O que esse nível significa</p><p className="text-sm leading-relaxed">{current.output?.descricao}</p></div>
            <div className="rounded-lg border border-primary/30 bg-gradient-to-br from-primary/[0.06] via-card to-card p-5"><p className="text-xs font-bold uppercase tracking-widest text-primary mb-2">Próximo passo para avançar</p><p className="text-base leading-relaxed">{current.output?.proximo_passo}</p></div>
            <div><p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">Leitura para os próximos 90 dias</p><div className="rounded-lg border border-border bg-card px-4 py-3"><ResponseMarkdown>{current.output?.narrative}</ResponseMarkdown></div></div>
                    <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
