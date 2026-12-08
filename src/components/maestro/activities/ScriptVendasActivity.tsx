import { useState } from 'react';
import { Sparkles, Loader2, FileText, MessageCircle, Phone, Video, Mail, Check, ClipboardCopy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type { ScriptVendasInput, ScriptVendasOutput } from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'vendas-bloco-3-script-vendas';

const INITIAL: ScriptVendasInput = { produto: '', icp: '', canal: 'reuniao_video' };

const CANAIS: Array<{ key: ScriptVendasInput['canal']; label: string; Icon: typeof MessageCircle }> = [
  { key: 'whatsapp',       label: 'WhatsApp',       Icon: MessageCircle },
  { key: 'ligacao',        label: 'Ligação',        Icon: Phone },
  { key: 'reuniao_video',  label: 'Reunião vídeo',  Icon: Video },
  { key: 'email_consultivo', label: 'Email consultivo', Icon: Mail },
];

const STEP_LABEL: Record<ScriptVendasOutput['steps'][number]['etapa'], string> = {
  abertura: '1. Abertura',
  diagnostico: '2. Diagnóstico',
  apresentacao: '3. Apresentação',
  objecoes: '4. Objeções',
  fechamento: '5. Fechamento',
};

function Copy({ text, label = 'Copiar' }: { text: string; label?: string }) {
  const [c, setC] = useState(false);
  return <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(text); setC(true); setTimeout(() => setC(false), 1800); } catch { /* noop */ } }} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary">{c ? <Check className="w-3.5 h-3.5" /> : <ClipboardCopy className="w-3.5 h-3.5" />}{c ? 'Copiado' : label}</button>;
}

export function ScriptVendasActivity() {
  const [v, setV] = useState<ScriptVendasInput>(INITIAL);
  const [showNew, setShowNew] = useState(false);

  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<ScriptVendasInput, ScriptVendasOutput>(ACTIVITY_KEY, { functionName: 'maestro-activity-vendas-script', target: scoped.target });

  // produto is resolved server-side from past submissions; icp is pulled
  // server-side from the latest vendas-bloco-3-icp output (perfil_ideal).
  const can = true;
  const current = showNew ? null : activity.latest;

  const submit = async () => {
    try { await activity.submitAsync(v); setV(INITIAL); setShowNew(false); } catch { /* noop */ }
  };

  if (activity.isLoading) return <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8"><div className="h-5 w-60 bg-muted rounded" /></div>;

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <FileText className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">Atividade — Script de Vendas</p>
      </div>
      <div className="px-6 py-6 space-y-5">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">O Maestro reaproveita o produto que você já contou antes e o ICP que você gerou na atividade anterior. Escolha o canal e gere um script completo em 5 etapas (abertura → diagnóstico → apresentação → objeções → fechamento) + respostas prontas para as objeções mais comuns.</p>

            <div className="space-y-1">
              <label className="text-sm font-medium">Canal</label>
              <div className="flex flex-wrap gap-1.5">
                {CANAIS.map((c) => {
                  const Icon = c.Icon;
                  const sel = v.canal === c.key;
                  return <button key={c.key} type="button" onClick={() => setV({ ...v, canal: c.key })} className={`inline-flex items-center gap-1.5 px-3 h-8 rounded-full border text-sm font-semibold ${sel ? 'bg-primary text-primary-foreground border-primary' : 'bg-background border-border text-foreground/70 hover:border-foreground/30'}`}><Icon className="w-3.5 h-3.5" />{c.label}</button>;
                })}
              </div>
            </div>
            <div className="flex justify-end"><Button onClick={submit} disabled={activity.isSubmitting} className="gap-2">{activity.isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" />Montando script…</> : <><Sparkles className="w-4 h-4" />Enviar ao Maestro</>}</Button></div>
          </>
        )}
        {current && (
          <div className="space-y-5">
            {current.output?.intro && <div className="rounded-lg border border-border bg-card px-4 py-3"><ResponseMarkdown>{current.output?.intro}</ResponseMarkdown></div>}
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">Script em 5 etapas</p>
              <ol className="space-y-3">
                {current.output?.steps?.map((s, i) => (
                  <li key={i} className="rounded-lg border border-border/60 bg-muted/30 px-4 py-3">
                    <div className="flex items-center justify-between mb-2"><h5 className="font-bold text-sm text-foreground">{STEP_LABEL[s.etapa]}</h5><Copy text={s.roteiro} /></div>
                    <div className="rounded-md bg-background border border-border px-3 py-2 mb-2"><ResponseMarkdown>{s.roteiro}</ResponseMarkdown></div>
                    {s.dicas && <p className="text-sm italic text-foreground/70"><span className="font-semibold not-italic">Dica:</span> {s.dicas}</p>}
                  </li>
                ))}
              </ol>
            </div>
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">Objeções-chave + respostas</p>
              <ul className="space-y-2">
                {current.output?.objecoes_chave?.map((o, i) => (
                  <li key={i} className="rounded-lg border border-border bg-card px-3 py-2">
                    <p className="text-sm font-semibold text-destructive mb-1">“{o.objecao}”</p>
                    <p className="text-sm text-foreground/85 leading-relaxed">{o.resposta}</p>
                  </li>
                ))}
              </ul>
            </div>
                                            <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
