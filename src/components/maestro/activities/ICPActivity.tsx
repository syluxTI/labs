import { useState } from 'react';
import { Sparkles, Loader2, UserCheck, AlertTriangle, Check, ClipboardCopy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import type { ICPInput, ICPOutput } from '@/integrations/supabase/maestro-types';
import { AdminRedoButton } from './shared/AdminRedoButton';

const ACTIVITY_KEY = 'vendas-bloco-3-icp';

interface FieldMeta {
  key: keyof ICPInput;
  label: string;
  placeholder: string;
  area?: boolean;
}

const FIELDS: FieldMeta[] = [
  { key: 'segmento',            label: 'Segmento ou setor do cliente ideal',                              placeholder: 'Ex.: Consultorias B2B de gestão comercial para empresas de serviços' },
  { key: 'faixa_faturamento',   label: 'Faixa de faturamento ou renda',                                   placeholder: 'Ex.: Faturamento mensal R$ 80k–500k' },
  { key: 'dor_principal',       label: 'Principal dor que você resolve para esse cliente',                placeholder: 'Ex.: Equipe comercial sem processo, vendas dependem do dono.', area: true },
  { key: 'gatilho',             label: 'Gatilho que faz ele buscar solução',                              placeholder: 'Ex.: Dono saiu de férias e o mês desandou — a dor virou urgência.', area: true },
  { key: 'decisor',             label: 'Quem toma a decisão de compra',                                   placeholder: 'Ex.: Sócio-fundador; CEO valida orçamento > R$ 20k.' },
  { key: 'anti_icp',            label: '3 características do anti-ICP (quem você NÃO quer atender)',      placeholder: 'Ex.: 1) Já tentou consultoria 3× sem implementar. 2) Procura bala-de-prata. 3) Time ≤ 2 pessoas.', area: true },
];

const INITIAL: ICPInput = {
  segmento: '', faixa_faturamento: '', dor_principal: '', gatilho: '', decisor: '', anti_icp: '',
};

function Copy({ text }: { text: string }) {
  const [c, setC] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => { try { await navigator.clipboard.writeText(text); setC(true); setTimeout(() => setC(false), 1800); } catch { /* noop */ } }}
      className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-primary"
    >
      {c ? <Check className="w-3.5 h-3.5" /> : <ClipboardCopy className="w-3.5 h-3.5" />}
      {c ? 'Copiado' : 'Copiar'}
    </button>
  );
}

// Earlier backend revisions returned `perfil_ideal` as a single markdown blob.
// Normalize to topic array so the UI renders consistently either way.
function toTopics(value: unknown): string[] {
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
  if (typeof value === 'string') {
    return value
      .split(/\r?\n/)
      .map((l) => l.replace(/^\s*[-*•]\s+/, '').replace(/^\s*\d+[.)]\s+/, '').trim())
      .filter((l) => l.length > 0);
  }
  return [];
}

export function ICPActivity() {
  const [v, setV] = useState<ICPInput>(INITIAL);
  const [showNew, setShowNew] = useState(false);
  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<ICPInput, ICPOutput>(ACTIVITY_KEY, { functionName: 'maestro-activity-vendas-icp', target: scoped.target });
  const can = FIELDS.every((f) => v[f.key].trim().length >= 3);
  const current = showNew ? null : activity.latest;

  const submit = async () => {
    if (!can) return;
    try { await activity.submitAsync(v); setV(INITIAL); setShowNew(false); } catch { /* noop */ }
  };

  if (activity.isLoading) {
    return <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8"><div className="h-5 w-60 bg-muted rounded" /></div>;
  }

  const topics = current ? toTopics(current.output?.perfil_ideal) : [];

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <UserCheck className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">Atividade — Perfil de Cliente Ideal (ICP)</p>
      </div>
      <div className="px-6 py-6 space-y-5">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              <span className="font-semibold">Parte 1:</span> Defina o ICP do seu negócio com base nos 6 critérios abaixo.
              Seja específico — quanto mais preciso, mais eficiente o processo comercial. O Maestro sintetiza o perfil ideal,
              critérios de qualificação, sinais de não-fit e 5 perguntas de discovery prontas.
            </p>
            {FIELDS.map((f) => (
              <div key={f.key} className="space-y-1">
                <label className="text-sm font-medium">{f.label}</label>
                {f.area ? (
                  <Textarea
                    value={v[f.key]}
                    onChange={(e) => setV({ ...v, [f.key]: e.target.value })}
                    placeholder={f.placeholder}
                    rows={2}
                    disabled={activity.isSubmitting}
                    className="resize-none"
                  />
                ) : (
                  <Input
                    value={v[f.key]}
                    onChange={(e) => setV({ ...v, [f.key]: e.target.value })}
                    placeholder={f.placeholder}
                    disabled={activity.isSubmitting}
                  />
                )}
              </div>
            ))}
            <div className="flex justify-end">
              <Button onClick={submit} disabled={!can || activity.isSubmitting} className="gap-2">
                {activity.isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" />Enviando ao Maestro…</> : <><Sparkles className="w-4 h-4" />Enviar ao Maestro</>}
              </Button>
            </div>
          </>
        )}
        {current && (
          <div className="space-y-5">
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Perfil Ideal</p>
                <Copy text={topics.map((t, i) => `${i + 1}. ${t}`).join('\n')} />
              </div>
              <ul className="space-y-1.5">
                {topics.map((t, i) => (
                  <li key={i} className="flex items-start gap-3 rounded-lg border border-border/60 bg-card px-4 py-3 text-sm text-foreground/90">
                    <span className="mt-0.5 shrink-0 inline-flex items-center justify-center w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs font-bold">{i + 1}</span>
                    <span className="leading-snug">{t}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">Critérios de qualificação</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {current.output?.criterios_qualificacao?.map((c, i) => (
                  <article key={i} className="rounded-xl border border-border/60 bg-card px-4 py-3 flex items-start gap-3">
                    <span className="shrink-0 w-7 h-7 rounded-full bg-emerald-500 text-white grid place-items-center">
                      <Check className="w-3.5 h-3.5" />
                    </span>
                    <p className="text-sm leading-snug text-foreground/90">{c}</p>
                  </article>
                ))}
              </div>
            </div>
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2 flex items-center gap-2">
                <AlertTriangle className="w-3 h-3 text-amber-500" />Sinais amarelos — não-fit
              </p>
              <ul className="space-y-1.5">
                {current.output?.sinais_amarelos?.map((s, i) => (
                  <li key={i} className="rounded-md border border-border/60 bg-card px-3 py-2 text-sm text-foreground/85 flex items-start gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-500" />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">5 Perguntas de Discovery</p>
              <ol className="space-y-1.5">
                {current.output?.perguntas_discovery?.map((q, i) => (
                  <li key={i} className="rounded-lg border border-border/60 bg-card px-3 py-2 flex items-start gap-2 text-sm">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-primary text-primary-foreground text-sm font-bold shrink-0">{i + 1}</span>
                    <span>{q}</span>
                  </li>
                ))}
              </ol>
            </div>
                    <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
