import { useMemo, useState } from 'react';
import { Sparkles, Loader2, Users, CircleSlash, UserCheck, UserCog } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type {
  OrganogramaInput,
  OrganogramaOutput,
} from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'vendas-bloco-1-organograma';
const DEFAULT_ROLES = [
  'Dono / Líder comercial',
  'Gestor comercial',
  'SDR / Pré-vendas',
  'Closer / Vendedor',
  'Customer Success (pós-venda)',
  'Atendimento / Recepção de leads',
];

const STATUS_META: Record<OrganogramaOutput['chart'][number]['status'], { icon: typeof UserCheck; color: string; label: string }> = {
  filled: { icon: UserCheck, color: 'text-emerald-500', label: 'Preenchido' },
  gap: { icon: CircleSlash, color: 'text-rose-500', label: 'Gap' },
  shared: { icon: UserCog, color: 'text-amber-500', label: 'Cúmulo' },
};

export function OrganogramaActivity() {
  const [roles, setRoles] = useState(DEFAULT_ROLES.map((r) => ({ role: r, name: '' })));
  const [notes, setNotes] = useState('');
  const [showNew, setShowNew] = useState(false);
  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<OrganogramaInput, OrganogramaOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-organograma', target: scoped.target },
  );

  const filled = useMemo(() => roles.filter((r) => r.name.trim()).length, [roles]);
  const canSubmit = roles.length >= 3;
  const current = showNew ? null : activity.latest;

  const submit = async () => {
    if (!canSubmit) return;
    try {
      await activity.submitAsync({ roles: roles.map((r) => ({ role: r.role.trim(), name: r.name.trim() })), notes: notes.trim() });
      setShowNew(false);
    } catch { /* noop */ }
  };

  if (activity.isLoading) {
    return <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8 animate-pulse"><div className="h-5 w-60 bg-muted rounded" /></div>;
  }

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <Users className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">Organograma Comercial</p>
      </div>
      <div className="px-6 py-6 space-y-5">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              Informe quem ocupa cada função do seu time comercial hoje. Deixe em branco se <strong>não existe ninguém</strong> naquele papel.
              O Maestro identifica gaps, cúmulos de função e sugere a próxima contratação.
            </p>
            <div className="space-y-2">
              {roles.map((r, i) => (
                <div key={i} className="flex gap-2">
                  <Input value={r.role} onChange={(e) => setRoles((p) => p.map((x, j) => j === i ? { ...x, role: e.target.value } : x))} placeholder="Cargo / função" className="flex-1 sm:max-w-[240px]" />
                  <Input value={r.name} onChange={(e) => setRoles((p) => p.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} placeholder="Nome da pessoa (ou deixe vazio)" className="flex-1" />
                  <Button variant="ghost" size="sm" onClick={() => setRoles((p) => p.filter((_, j) => j !== i))} className="shrink-0">×</Button>
                </div>
              ))}
              <Button variant="outline" size="sm" onClick={() => setRoles((p) => [...p, { role: '', name: '' }])} className="gap-1">+ Cargo</Button>
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium">Contexto extra (opcional)</label>
              <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ex.: equipe está em transição, estamos terceirizando o SDR…" />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">{filled}/{roles.length} cargos preenchidos</span>
              <Button onClick={submit} disabled={!canSubmit || activity.isSubmitting} className="gap-2">
                {activity.isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" />Analisando…</> : <><Sparkles className="w-4 h-4" />Enviar ao Maestro</>}
              </Button>
            </div>
          </>
        )}
        {current && (
          <div className="space-y-5">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">Organograma atual</p>
              <ul className="space-y-2">
                {current.output?.chart?.map((node, i) => {
                  const meta = STATUS_META[node.status];
                  const Icon = meta.icon;
                  return (
                    <li key={i} className="rounded-lg border border-border bg-muted/30 px-4 py-3 flex items-start gap-3">
                      <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${meta.color}`} />
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-sm">
                          {node.role}
                          {node.name && <span className="text-foreground/70 font-normal"> — {node.name}</span>}
                        </p>
                        <p className="text-xs text-foreground/70 mt-1">{node.note}</p>
                      </div>
                      <span className={`text-[10px] font-bold uppercase tracking-widest ${meta.color}`}>{meta.label}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
            {current.output?.gaps?.length > 0 && (
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-rose-400 mb-2">Gaps</p>
                <ul className="space-y-1.5">
                  {current.output?.gaps?.map((g, i) => <li key={i} className="text-sm text-foreground/85 flex gap-2"><span className="text-rose-500">•</span>{g}</li>)}
                </ul>
              </div>
            )}
            {current.output?.shared_load?.length > 0 && (
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-amber-400 mb-2">Cúmulo de funções</p>
                <ul className="space-y-1.5">
                  {current.output?.shared_load?.map((s, i) => <li key={i} className="text-sm text-foreground/85 flex gap-2"><span className="text-amber-500">•</span>{s}</li>)}
                </ul>
              </div>
            )}
            <div className="rounded-lg border border-primary/30 bg-gradient-to-br from-primary/[0.06] via-card to-card p-5">
              <p className="mb-2 flex items-center gap-2 text-sm font-bold uppercase tracking-widest text-primary">
                <Sparkles className="w-4 h-4" />Recomendação
              </p>
              <ResponseMarkdown>{current.output?.recomendacao}</ResponseMarkdown>
            </div>
                    <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
