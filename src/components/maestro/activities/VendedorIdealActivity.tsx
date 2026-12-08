import { useState } from 'react';
import { Sparkles, Loader2, Users, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type {
  EstiloAtendimento,
  NivelAutonomia,
  VendedorIdealInput,
  VendedorIdealOutput,
} from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'vendas-bloco-5-vendedor-ideal';

const ESTILO_OPTIONS: Array<{ value: EstiloAtendimento; label: string }> = [
  { value: 'consultivo', label: 'Consultivo (ciclo longo, ticket alto)' },
  { value: 'rapido', label: 'Rápido (ciclo curto, ticket baixo)' },
  { value: 'recorrente', label: 'Recorrente (assinatura, pós-venda contínuo)' },
  { value: 'b2b', label: 'B2B (decisão envolve múltiplos stakeholders)' },
  { value: 'misto', label: 'Misto (combinação dos anteriores)' },
];
const AUTONOMIA_OPTIONS: Array<{ value: NivelAutonomia; label: string }> = [
  { value: 'baixo', label: 'Baixo (segue script e processo, supervisão próxima)' },
  { value: 'medio', label: 'Médio (decide na ponta, com checkpoints)' },
  { value: 'alto', label: 'Alto (gestor da carteira, autonomia total)' },
];

const INITIAL: VendedorIdealInput = {
  modelo_comercial: '',
  produto_servico: '',
  estilo_atendimento: 'consultivo',
  nivel_autonomia: 'medio',
  modelo_remuneracao: '',
};

export function VendedorIdealActivity() {
  const [v, setV] = useState<VendedorIdealInput>(INITIAL);
  const [showNew, setShowNew] = useState(false);
  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<VendedorIdealInput, VendedorIdealOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-vendedor-ideal', target: scoped.target },
  );

  const can =
    v.modelo_comercial.trim().length >= 10 &&
    v.produto_servico.trim().length >= 5 &&
    v.modelo_remuneracao.trim().length >= 3;
  const current = showNew ? null : activity.latest;

  const submit = async () => {
    if (!can) return;
    try {
      await activity.submitAsync({
        modelo_comercial: v.modelo_comercial.trim(),
        produto_servico: v.produto_servico.trim(),
        estilo_atendimento: v.estilo_atendimento,
        nivel_autonomia: v.nivel_autonomia,
        modelo_remuneracao: v.modelo_remuneracao.trim(),
      });
      setV(INITIAL); setShowNew(false);
    } catch { /* noop */ }
  };

  if (activity.isLoading) {
    return <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8 animate-pulse"><div className="h-5 w-60 bg-muted rounded" /></div>;
  }

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <Users className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">Perfil do Vendedor Ideal — Método Maestro</p>
      </div>
      <div className="px-6 py-6 space-y-5">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              Descreva seu modelo comercial e produto. O Maestro monta a tríade <strong>Soft / Hard / Fit</strong>, os red flags do anti-perfil, 3 perguntas de triagem e um teste prático de 30 minutos.
            </p>
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Modelo comercial</label>
                <Textarea
                  rows={2}
                  value={v.modelo_comercial}
                  onChange={(e) => setV({ ...v, modelo_comercial: e.target.value })}
                  placeholder="Ex.: Venda consultiva B2B, ticket médio R$ 15k, ciclo de 45 dias, vende para diretores de RH…"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Produto / serviço</label>
                <Input
                  value={v.produto_servico}
                  onChange={(e) => setV({ ...v, produto_servico: e.target.value })}
                  placeholder="Ex.: Plataforma SaaS de pesquisa de clima organizacional"
                />
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Estilo de atendimento</label>
                  <Select value={v.estilo_atendimento} onValueChange={(val) => setV({ ...v, estilo_atendimento: val as EstiloAtendimento })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {ESTILO_OPTIONS.map((opt) => <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium">Nível de autonomia exigido</label>
                  <Select value={v.nivel_autonomia} onValueChange={(val) => setV({ ...v, nivel_autonomia: val as NivelAutonomia })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {AUTONOMIA_OPTIONS.map((opt) => <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Modelo de remuneração</label>
                <Input
                  value={v.modelo_remuneracao}
                  onChange={(e) => setV({ ...v, modelo_remuneracao: e.target.value })}
                  placeholder="Ex.: Fixo R$ 3.500 + 8% de comissão sobre fechamento"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <Button onClick={submit} disabled={!can || activity.isSubmitting} className="gap-2">
                {activity.isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" />Construindo perfil…</> : <><Sparkles className="w-4 h-4" />Enviar ao Maestro</>}
              </Button>
            </div>
          </>
        )}
        {current && (
          <div className="space-y-5">
            <div className="rounded-xl border border-primary/30 bg-gradient-to-br from-primary/[0.08] via-card to-card p-5">
              <p className="text-xs font-bold uppercase tracking-widest text-primary mb-2">Persona ideal</p>
              <ResponseMarkdown>{current.output?.perfil_resumo}</ResponseMarkdown>
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              <div className="rounded-lg border border-sky-500/40 bg-sky-500/[0.04] p-4">
                <p className="text-xs font-bold uppercase tracking-widest text-sky-400 mb-2">Soft Skills</p>
                <ul className="space-y-1.5">
                  {current.output?.soft_skills?.map((s, i) => <li key={i} className="text-sm flex gap-2"><span className="text-sky-400">•</span>{s}</li>)}
                </ul>
              </div>
              <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/[0.04] p-4">
                <p className="text-xs font-bold uppercase tracking-widest text-emerald-400 mb-2">Hard Skills</p>
                <ul className="space-y-1.5">
                  {current.output?.hard_skills?.map((s, i) => <li key={i} className="text-sm flex gap-2"><span className="text-emerald-400">•</span>{s}</li>)}
                </ul>
              </div>
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/[0.04] p-4">
                <p className="text-xs font-bold uppercase tracking-widest text-amber-400 mb-2">Fit com o modelo</p>
                <ul className="space-y-1.5">
                  {current.output?.fit_modelo?.map((s, i) => <li key={i} className="text-sm flex gap-2"><span className="text-amber-400">•</span>{s}</li>)}
                </ul>
              </div>
            </div>
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/[0.04] p-4">
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-rose-400 mb-2">
                <ShieldAlert className="w-3.5 h-3.5" />
                Red flags (anti-perfil)
              </p>
              <ul className="space-y-1.5">
                {current.output?.red_flags?.map((r, i) => <li key={i} className="text-sm flex gap-2"><span className="text-rose-400">!</span>{r}</li>)}
              </ul>
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground mb-2">Perguntas de triagem</p>
              <ol className="space-y-2">
                {current.output?.perguntas_screening?.map((q, i) => (
                  <li key={i} className="rounded-lg border border-border bg-muted/30 px-4 py-3 text-sm">
                    <span className="font-bold text-primary">{i + 1}.</span> {q}
                  </li>
                ))}
              </ol>
            </div>
            <div className="rounded-xl border border-primary/30 bg-gradient-to-br from-primary/[0.06] via-card to-card p-5">
              <p className="text-xs font-bold uppercase tracking-widest text-primary mb-2">Teste prático (≈30 min)</p>
              <p className="text-sm leading-relaxed">{current.output?.teste_pratico}</p>
            </div>
                    <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
