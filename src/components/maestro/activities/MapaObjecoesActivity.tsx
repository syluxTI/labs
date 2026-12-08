import { useState } from 'react';
import { Sparkles, Loader2, ShieldQuestion, MessageCircle, HelpCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type { MapaObjecoesInput, MapaObjecoesOutput } from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'vendas-bloco-6-mapa-objecoes';

export function MapaObjecoesActivity() {
  const [negocio, setNegocio] = useState('');
  const [objecoes, setObjecoes] = useState<string[]>(['', '', '']);
  const [showNew, setShowNew] = useState(false);
  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<MapaObjecoesInput, MapaObjecoesOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-mapa-objecoes', target: scoped.target },
  );

  const canSubmit = negocio.trim().length >= 5 && objecoes.every((o) => o.trim().length >= 5);
  const current = showNew ? null : activity.latest;

  const submit = async () => {
    if (!canSubmit) return;
    try {
      await activity.submitAsync({ negocio: negocio.trim(), objecoes: objecoes.map((o) => o.trim()) });
      setShowNew(false);
    } catch { /* noop */ }
  };

  if (activity.isLoading) {
    return <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8 animate-pulse"><div className="h-5 w-60 bg-muted rounded" /></div>;
  }

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <ShieldQuestion className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">Mapa de Objeções</p>
      </div>
      <div className="px-6 py-6 space-y-5">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              Liste as <strong>3 objeções mais frequentes</strong> que você ouve no processo comercial.
              O Maestro decodifica o que cada cliente realmente quer dizer e entrega a melhor resposta consultiva.
            </p>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Seu negócio (1 frase)</label>
              <Input value={negocio} onChange={(e) => setNegocio(e.target.value)} placeholder="Ex.: Consultoria financeira para empresas do varejo" />
            </div>
            <div className="space-y-3">
              {objecoes.map((o, i) => (
                <div key={i} className="space-y-1.5">
                  <label className="text-sm font-medium">Objeção {i + 1}</label>
                  <Textarea rows={2} value={o} onChange={(e) => setObjecoes((p) => p.map((x, j) => j === i ? e.target.value : x))} placeholder="Ex.: Está caro / Vou pensar / Meu sócio precisa ver / Agora não é o momento…" />
                </div>
              ))}
            </div>
            <div className="flex justify-end">
              <Button onClick={submit} disabled={!canSubmit || activity.isSubmitting} className="gap-2">
                {activity.isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" />Mapeando…</> : <><Sparkles className="w-4 h-4" />Enviar ao Maestro</>}
              </Button>
            </div>
          </>
        )}
        {current && (
          <div className="space-y-5">
            {(current.output?.objecoes_mapeadas ?? []).map((om, i) => (
              <div key={i} className="rounded-xl border border-border/60 bg-card overflow-hidden">
                <div className="flex items-stretch">
                  <div className="w-1.5 shrink-0 bg-primary" />
                  <div className="flex-1 p-5 space-y-3">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-widest text-primary mb-1">Objeção {i + 1}</p>
                      <p className="text-base font-semibold text-destructive">"{om.objecao}"</p>
                    </div>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-1 flex items-center gap-1.5">
                        <MessageCircle className="w-3 h-3" />O que ele realmente quer dizer
                      </p>
                      <p className="text-sm text-foreground/85 leading-relaxed">{om.o_que_cliente_quer_dizer}</p>
                    </div>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-widest text-emerald-400 mb-1 flex items-center gap-1.5">
                        <Sparkles className="w-3 h-3" />Melhor resposta
                      </p>
                      <p className="text-sm text-foreground/90 leading-relaxed">{om.melhor_resposta}</p>
                    </div>
                    {om.perguntas_quebra.length > 0 && (
                      <div>
                        <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-1.5 flex items-center gap-1.5">
                          <HelpCircle className="w-3 h-3" />Perguntas de quebra
                        </p>
                        <ul className="space-y-1">
                          {om.perguntas_quebra.map((p, j) => <li key={j} className="text-sm text-foreground/85 flex gap-2"><span className="text-primary">→</span>{p}</li>)}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
            <div className="rounded-lg border border-primary/30 bg-gradient-to-br from-primary/[0.06] via-card to-card p-5">
              <p className="mb-2 text-sm font-bold uppercase tracking-widest text-primary">Padrão geral</p>
              <ResponseMarkdown>{current.output?.padrao_geral}</ResponseMarkdown>
            </div>
                    <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
