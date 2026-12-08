import { useMemo, useState } from 'react';
import { Sparkles, Loader2, MapPin, Monitor, Store, Users, Package, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type {
  TouchpointsInput,
  TouchpointsOutput,
  TouchpointCategory,
} from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'bloco-6-touchpoints';

interface CategoryMeta {
  key: TouchpointCategory;
  label: string;
  icon: typeof Monitor;
  color: string;
  items: string[];
}

const CATEGORIES: CategoryMeta[] = [
  {
    key: 'online',
    label: 'Online',
    icon: Monitor,
    color: 'text-sky-600 dark:text-sky-300',
    items: [
      'Site / Landing pages',
      'Instagram',
      'Facebook',
      'LinkedIn',
      'Google Meu Negócio',
      'WhatsApp Business',
      'E-mail marketing',
      'YouTube / Podcast',
      'Anúncios pagos',
      'App próprio',
    ],
  },
  {
    key: 'offline',
    label: 'Offline',
    icon: Store,
    color: 'text-amber-600 dark:text-amber-300',
    items: [
      'Fachada / Identidade visual',
      'Recepção / Ambiente físico',
      'Uniforme da equipe',
      'Embalagem / Sacola',
      'Cartão de visita',
      'Panfleto / Flyer / Folder',
      'Patrocínio de eventos',
      'PDV / Display em loja',
    ],
  },
  {
    key: 'humano',
    label: 'Humano',
    icon: Users,
    color: 'text-rose-600 dark:text-rose-300',
    items: [
      'Primeiro contato comercial',
      'Atendimento no WhatsApp',
      'Tom da equipe em reuniões',
      'Follow-up pós-proposta',
      'Onboarding do cliente',
      'Pós-venda ativo',
      'Recuperação de cliente insatisfeito',
    ],
  },
  {
    key: 'produto_servico',
    label: 'Produto / Serviço',
    icon: Package,
    color: 'text-emerald-600 dark:text-emerald-300',
    items: [
      'Qualidade / Consistência',
      'Apresentação visual da entrega',
      'Cumprimento de prazos',
      'Comunicação durante execução',
      'Garantia / Política de devolução',
      'Manuais ou onboarding do produto',
    ],
  },
];

const EMPTY_SELECTED: Record<TouchpointCategory, string[]> = {
  online: [], offline: [], humano: [], produto_servico: [],
};

export function TouchpointsActivity() {
  const [selected, setSelected] = useState<Record<TouchpointCategory, string[]>>(EMPTY_SELECTED);
  const [nicho, setNicho] = useState('');
  const [showNew, setShowNew] = useState(false);

  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<TouchpointsInput, TouchpointsOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-touchpoints', target: scoped.target },
  );

  // nicho — required. Server still accepts an empty body.nicho and tries to
  // resolve from history, but for Atlas-embedded use the student typically has
  // no prior context, so we require it here on the form.
  const totalSelected = useMemo(
    () => CATEGORIES.reduce((sum, c) => sum + selected[c.key].length, 0),
    [selected],
  );
  const canSubmit = totalSelected >= 3 && nicho.trim().length >= 3;

  const current = showNew ? null : activity.latest;

  const toggle = (cat: TouchpointCategory, item: string) => {
    setSelected((prev) => {
      const list = prev[cat];
      const next = list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
      return { ...prev, [cat]: next };
    });
  };

  const handleSubmit = async () => {
    if (!canSubmit) return;
    try {
      await activity.submitAsync({ nicho: nicho.trim(), selected });
      setSelected(EMPTY_SELECTED);
      setNicho('');
      setShowNew(false);
    } catch { /* surfaced via activity.error */ }
  };

  if (activity.isLoading) {
    return (
      <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8">
        <div className="h-5 w-60 bg-muted rounded mb-3" />
        <div className="h-4 w-full bg-muted rounded" />
      </div>
    );
  }

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <MapPin className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">
          Atividade — Touch Points da Marca
        </p>
      </div>

      <div className="px-6 py-6 space-y-6">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              Marque os touchpoints que <span className="font-semibold">sua marca já tem bem
              implementados hoje</span>. O Maestro analisa o padrão e mostra os gaps mais críticos
              a priorizar para o seu nicho.
            </p>

            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground flex flex-wrap items-baseline gap-x-2">
                Nicho do negócio
                <span className="text-xs font-normal text-primary">obrigatório</span>
              </label>
              <Input
                value={nicho}
                onChange={(e) => setNicho(e.target.value)}
                placeholder="Ex.: clínica odontológica, consultoria B2B, agência de marketing"
                maxLength={200}
                disabled={activity.isSubmitting}
              />
            </div>

            <div className="space-y-4">
              {CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                const sel = selected[cat.key];
                return (
                  <div
                    key={cat.key}
                    className="rounded-xl border border-border/60 bg-muted/20 overflow-hidden"
                  >
                    <div className="flex items-center gap-2 px-4 py-3 border-b border-border/40 bg-card/60">
                      <Icon className={`w-4 h-4 ${cat.color}`} />
                      <p className="font-bold text-sm uppercase tracking-widest text-foreground">
                        {cat.label}
                      </p>
                      <span className="ml-auto inline-flex items-center rounded-full border border-border bg-background px-2 py-0.5 text-[11px] font-semibold tabular-nums text-muted-foreground">
                        {sel.length}/{cat.items.length}
                      </span>
                    </div>
                    <div className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {cat.items.map((item) => {
                        const checked = sel.includes(item);
                        return (
                          <label
                            key={item}
                            className={`group flex items-center gap-2.5 cursor-pointer rounded-lg border px-3 py-2.5 text-sm transition-all ${
                              checked
                                ? 'border-primary/50 bg-primary/10 text-foreground shadow-sm'
                                : 'border-border bg-background hover:border-primary/40 hover:bg-muted/50 text-foreground/85'
                            } ${activity.isSubmitting ? 'opacity-60 pointer-events-none' : ''}`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggle(cat.key, item)}
                              disabled={activity.isSubmitting}
                              className="sr-only"
                            />
                            <span
                              aria-hidden="true"
                              className={`shrink-0 inline-flex items-center justify-center w-5 h-5 rounded-md border transition-all ${
                                checked
                                  ? 'bg-primary border-primary text-primary-foreground shadow-sm'
                                  : 'bg-background border-border group-hover:border-primary/50'
                              }`}
                            >
                              {checked && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                            </span>
                            <span className="flex-1 min-w-0 leading-snug">{item}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">
                {totalSelected} touchpoint{totalSelected === 1 ? '' : 's'} selecionado{totalSelected === 1 ? '' : 's'}
              </span>
              <Button
                onClick={handleSubmit}
                disabled={!canSubmit || activity.isSubmitting}
                className="gap-2"
              >
                {activity.isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Analisando…
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Enviar ao Maestro
                  </>
                )}
              </Button>
            </div>
            {activity.error && (
              <p className="text-sm text-destructive">
                Não foi possível analisar. Tente novamente.
              </p>
            )}
          </>
        )}

        {current && (
          <div className="space-y-5">
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                Leitura do Maestro{current.input?.nicho ? ` — nicho: ${current.input?.nicho}` : ''}
              </p>
              <div className="rounded-lg border border-border bg-card px-4 py-3">
                <ResponseMarkdown>{current.output?.narrative}</ResponseMarkdown>
              </div>
            </div>

            {current.output?.priority_gaps && current.output?.priority_gaps.length > 0 && (
              <div>
                <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                  Gaps prioritários
                </p>
                <ol className="space-y-2">
                  {current.output?.priority_gaps?.map((g, i) => {
                    const meta = CATEGORIES.find((c) => c.key === g.category) ?? CATEGORIES[0];
                    const Icon = meta.icon;
                    return (
                      <li key={i} className="rounded-lg border border-border/60 bg-muted/30 px-4 py-3">
                        <div className="flex items-start gap-3">
                          <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-primary text-primary-foreground text-sm font-bold shrink-0">
                            {i + 1}
                          </span>
                          <div className="flex-1 min-w-0 space-y-1.5">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h5 className="font-semibold text-sm text-foreground">{g.title}</h5>
                              <span className="inline-flex items-center gap-1 text-sm font-semibold uppercase tracking-wider text-primary">
                                <Icon className="w-3 h-3" />
                                {meta.label}
                              </span>
                            </div>
                            <p className="text-sm text-foreground/80 leading-relaxed">{g.why_it_matters}</p>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>
            )}

            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                Seus touchpoints atuais
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {CATEGORIES.map((cat) => {
                  const Icon = cat.icon;
                  const sel = current.input?.selected?.[cat.key] ?? [];
                  return (
                    <div key={cat.key} className="rounded-md border border-border bg-card px-3 py-2.5">
                      <div className="flex items-center gap-1.5 mb-1.5">
                        <Icon className={`w-3.5 h-3.5 ${cat.color}`} />
                        <p className="text-sm font-bold uppercase tracking-widest text-primary">
                          {cat.label}
                        </p>
                      </div>
                      {sel.length === 0 ? (
                        <p className="text-sm text-muted-foreground italic">Nada marcado</p>
                      ) : (
                        <ul className="text-sm text-foreground/85 space-y-0.5">
                          {sel.map((s) => <li key={s}>• {s}</li>)}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

                                            <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
