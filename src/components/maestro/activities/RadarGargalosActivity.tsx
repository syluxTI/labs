import { useMemo, useState } from 'react';
import { Sparkles, Loader2, Radar, AlertTriangle, Clock, TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatBRL } from '@/lib/utils';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type { RadarGargalosInput, RadarGargalosOutput, GargaloItem } from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'ia-bloco-2-radar-gargalos';

const GARGALOS_BASE = [
  'Demora para responder lead',
  'Follow-up esquecido',
  'CRM desatualizado',
  'Proposta demora',
  'Conteúdo lento / inconsistente',
  'Time depende do dono',
  'Decisões sem dados',
  'Retrabalho interno',
  'Financeiro confuso',
  'Cliente some no pós-venda',
];

export function RadarGargalosActivity() {
  const [contexto, setContexto] = useState('');
  const [items, setItems] = useState<GargaloItem[]>(GARGALOS_BASE.map((l) => ({ label: l, ativo: false, impacto: 3, frequencia: 3, dificuldade: 3 })));
  const [showNew, setShowNew] = useState(false);
  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<RadarGargalosInput, RadarGargalosOutput>(
    ACTIVITY_KEY, { functionName: 'maestro-activity-radar-gargalos', target: scoped.target },
  );
  const ativos = useMemo(() => items.filter((x) => x.ativo).length, [items]);
  const can = contexto.trim().length >= 5 && ativos >= 2;
  const current = showNew ? null : activity.latest;

  const submit = async () => { if (!can) return; try { await activity.submitAsync({ contexto: contexto.trim(), gargalos: items }); setShowNew(false); } catch { /* noop */ } };

  if (activity.isLoading) return <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8 animate-pulse"><div className="h-5 w-60 bg-muted rounded" /></div>;

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <Radar className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">Radar de Gargalos</p>
      </div>
      <div className="px-6 py-6 space-y-5">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">Marque quais gargalos existem hoje e pontue <strong>impacto</strong>, <strong>frequência</strong> e <strong>dificuldade de resolver</strong> (1-5 cada). O Maestro estima custo oculto, horas desperdiçadas e monta um plano em 3 blocos.</p>
            <div className="space-y-1.5"><label className="text-sm font-medium">Contexto do negócio</label><Input value={contexto} onChange={(e) => setContexto(e.target.value)} placeholder="Ex.: Consultoria B2B com time de 8, ticket R$ 12.000, ciclo 45 dias." /></div>
            <div className="space-y-2">
              {items.map((it, i) => (
                <div key={i} className={`rounded-lg border ${it.ativo ? 'border-primary/40 bg-primary/5' : 'border-border bg-muted/20'} overflow-hidden`}>
                  <label className="flex items-center gap-3 px-4 py-2.5 cursor-pointer">
                    <input type="checkbox" checked={it.ativo} onChange={(e) => setItems((p) => p.map((x, j) => j === i ? { ...x, ativo: e.target.checked } : x))} className="sr-only" />
                    <span className={`shrink-0 w-5 h-5 rounded-md border flex items-center justify-center ${it.ativo ? 'bg-primary border-primary text-primary-foreground' : 'bg-background border-border'}`}>{it.ativo && '✓'}</span>
                    <span className="flex-1 text-sm font-medium">{it.label}</span>
                  </label>
                  {it.ativo && (
                    <div className="px-4 pb-3 grid grid-cols-3 gap-3">
                      {(['impacto', 'frequencia', 'dificuldade'] as const).map((k) => (
                        <div key={k} className="space-y-1">
                          <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">{k === 'dificuldade' ? 'Difícil resolver' : k}</p>
                          <div className="flex gap-1">{[1, 2, 3, 4, 5].map((v) => (
                            <button key={v} type="button" onClick={() => setItems((p) => p.map((x, j) => j === i ? { ...x, [k]: v } : x))}
                              className={`w-7 h-7 rounded text-xs font-bold ${it[k] === v ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground/70'}`}>{v}</button>
                          ))}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">{ativos} gargalo{ativos === 1 ? '' : 's'} ativo{ativos === 1 ? '' : 's'}</span>
              <Button onClick={submit} disabled={!can || activity.isSubmitting} className="gap-2">{activity.isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" />Calculando…</> : <><Sparkles className="w-4 h-4" />Enviar ao Maestro</>}</Button>
            </div>
          </>
        )}
        {current && (
          <div className="space-y-4">
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/[0.04] overflow-hidden">
              <div className="flex items-stretch"><div className="w-1.5 shrink-0 bg-rose-500" />
                <div className="flex-1 p-5">
                  <p className="text-xs font-bold uppercase tracking-widest text-rose-400 mb-2 flex items-center gap-1.5"><AlertTriangle className="w-3.5 h-3.5" />Gargalo principal</p>
                  <h4 className="text-lg font-bold">{current.output?.gargalo_principal}</h4>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="rounded-lg border border-border bg-muted/30 p-4"><p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Custo oculto / mês</p><p className="mt-1 text-2xl font-black text-destructive">{formatBRL(current.output?.custo_oculto_mensal)}</p></div>
              <div className="rounded-lg border border-border bg-muted/30 p-4"><p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground flex items-center gap-1"><Clock className="w-3 h-3" />Horas perdidas / mês</p><p className="mt-1 text-2xl font-black text-amber-400">{current.output?.horas_desperdicadas_mes}h</p></div>
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/[0.06] p-4"><p className="text-[10px] font-bold uppercase tracking-widest text-emerald-400 flex items-center gap-1"><TrendingUp className="w-3 h-3" />Ganho rápido</p><p className="mt-1 text-sm">{current.output?.oportunidade_ganho_rapido}</p></div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div><p className="text-xs font-bold uppercase tracking-widest text-rose-400 mb-2">Resolver agora</p><ul className="space-y-1.5">{current.output?.plano_acao?.resolver_agora?.map((a, i) => <li key={i} className="rounded-md bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-sm">{a}</li>)}</ul></div>
              <div><p className="text-xs font-bold uppercase tracking-widest text-amber-400 mb-2">Resolver em 30 dias</p><ul className="space-y-1.5">{current.output?.plano_acao?.resolver_30_dias?.map((a, i) => <li key={i} className="rounded-md bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-sm">{a}</li>)}</ul></div>
              <div><p className="text-xs font-bold uppercase tracking-widest text-sky-400 mb-2">Delegar depois</p><ul className="space-y-1.5">{current.output?.plano_acao?.delegar_depois?.map((a, i) => <li key={i} className="rounded-md bg-sky-500/10 border border-sky-500/30 px-3 py-2 text-sm">{a}</li>)}</ul></div>
            </div>
            <div><p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">Leitura</p><div className="rounded-lg border border-border bg-card px-4 py-3"><ResponseMarkdown>{current.output?.narrative}</ResponseMarkdown></div></div>
                    <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
