import { useMemo, useState } from 'react';
import { Sparkles, Loader2, CalendarClock, Check, ClipboardCopy, MessageCircle, BookOpen, ThumbsUp, BarChart2, TrendingUp, Wrench, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type { ReguaCadenciaInput, ReguaCadenciaOutput } from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'vendas-bloco-10-regua-relacionamento';
const ACTIVITY_DAY = 4;
const ACTIVITY_BLOCO_ID = 10;

type FieldKey = keyof ReguaCadenciaInput;

interface FieldDef {
  key: FieldKey;
  label: string;
  placeholder: string;
}

interface SectionDef {
  badge: string;
  title: string;
  subtitle: string;
  Icon: typeof MessageCircle;
  fields: FieldDef[];
}

const DAY_SECTIONS: SectionDef[] = [
  {
    badge: 'DIA 1',
    title: 'Boas-vindas',
    subtitle: 'Primeiro contato após o fechamento',
    Icon: MessageCircle,
    fields: [
      { key: 'dia1_canal', label: 'Canal', placeholder: 'Ex.: WhatsApp' },
      { key: 'dia1_responsavel', label: 'Responsável', placeholder: 'Ex.: vendedor que fechou / CS dedicado' },
      { key: 'dia1_mensagem_chave', label: 'Mensagem-chave', placeholder: 'Ex.: "Bem-vindo! Aqui está o próximo passo para começarmos..."' },
    ],
  },
  {
    badge: 'DIA 3',
    title: 'Conteúdo útil',
    subtitle: 'Gere valor antes de qualquer nova venda',
    Icon: BookOpen,
    fields: [
      { key: 'dia3_canal', label: 'Canal', placeholder: 'Ex.: E-mail' },
      { key: 'dia3_conteudo', label: 'Conteúdo', placeholder: 'Ex.: vídeo tutorial, PDF com dicas, artigo relevante ao serviço adquirido' },
      { key: 'dia3_objetivo', label: 'Objetivo', placeholder: 'Ex.: reduzir arrependimento pós-compra e reforçar a decisão do cliente' },
    ],
  },
  {
    badge: 'DIA 7',
    title: 'Check de Satisfação',
    subtitle: 'Identifique problemas antes que virem churn',
    Icon: ThumbsUp,
    fields: [
      { key: 'dia7_canal', label: 'Canal', placeholder: 'Ex.: WhatsApp ou ligação' },
      { key: 'dia7_pergunta', label: 'Pergunta', placeholder: 'Ex.: "Como está sendo sua experiência até aqui? Tem algo que podemos melhorar?"' },
      { key: 'dia7_acao_negativa', label: 'O que fazer se a resposta for negativa', placeholder: 'Ex.: acionar CS para reunião de alinhamento em até 24h' },
    ],
  },
  {
    badge: 'DIA 30',
    title: 'NPS',
    subtitle: 'Meça satisfação e identifique promotores',
    Icon: BarChart2,
    fields: [
      { key: 'dia30_canal', label: 'Canal', placeholder: 'Ex.: e-mail com formulário NPS' },
      { key: 'dia30_como_enviar', label: 'Como enviar', placeholder: 'Ex.: link Google Forms com a pergunta "De 0 a 10, o quanto você indicaria nossa empresa?"' },
      { key: 'dia30_acao_problemas', label: 'O que fazer com respostas 0–6', placeholder: 'Ex.: contato direto do gerente em até 48h para entender e resolver o problema' },
    ],
  },
  {
    badge: 'DIA 45',
    title: 'Upsell',
    subtitle: 'Oferte no pico de satisfação',
    Icon: TrendingUp,
    fields: [
      { key: 'dia45_canal', label: 'Canal', placeholder: 'Ex.: reunião ou WhatsApp' },
      { key: 'dia45_produto', label: 'Produto a ofertar', placeholder: 'Ex.: módulo avançado, consultoria mensal, pacote complementar' },
      { key: 'dia45_gatilho', label: 'Gatilho de abordagem', placeholder: 'Ex.: "Você já está usando X — o próximo passo natural é Y para ampliar seu resultado."' },
    ],
  },
];

const EXTRA_SECTION: { title: string; fields: FieldDef[] } = {
  title: 'Operacional',
  fields: [
    {
      key: 'ferramenta_automacao',
      label: 'Ferramenta para automatizar essa régua',
      placeholder: 'Ex.: ActiveCampaign, HubSpot, RD Station, Kommo, WhatsApp Business API',
    },
    {
      key: 'prazo_implementacao',
      label: 'Prazo para implementar os 3 primeiros contatos (Dia 1, 3 e 7)',
      placeholder: 'Ex.: em 2 semanas — até 07/05',
    },
  ],
};

const ALL_FIELDS: FieldKey[] = [
  ...DAY_SECTIONS.flatMap((s) => s.fields.map((f) => f.key)),
  ...EXTRA_SECTION.fields.map((f) => f.key),
];

function emptyState(): ReguaCadenciaInput {
  return ALL_FIELDS.reduce((acc, k) => ({ ...acc, [k]: '' }), {} as ReguaCadenciaInput);
}

function countFilled(state: ReguaCadenciaInput): number {
  return ALL_FIELDS.reduce((n, k) => (state[k].trim().length >= 3 ? n + 1 : n), 0);
}

function buildDoc(o: ReguaCadenciaOutput): string {
  const lines: string[] = ['# Régua de Pós-venda', ''];
  for (const s of DAY_SECTIONS) {
    lines.push(`## ${s.badge} — ${s.title}`, `_${s.subtitle}_`, '');
    for (const f of s.fields) {
      lines.push(`**${f.label}:** ${o?.[f.key] || '—'}`, '');
    }
  }
  lines.push('## Operacional', '');
  for (const f of EXTRA_SECTION.fields) {
    lines.push(`**${f.label}:** ${o[f.key] || '—'}`, '');
  }
  return lines.join('\n').trim();
}

function CopyBtn({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        } catch {
          /* noop */
        }
      }}
      className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary"
    >
      {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <ClipboardCopy className="w-3.5 h-3.5" />}
      {copied ? 'Copiado' : 'Copiar régua'}
    </button>
  );
}

export function ReguaCadenciaActivity() {
  const [state, setState] = useState<ReguaCadenciaInput>(emptyState);
  const [showNew, setShowNew] = useState(false);

  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<ReguaCadenciaInput, ReguaCadenciaOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-regua-cadencia', day: ACTIVITY_DAY, bloco_id: ACTIVITY_BLOCO_ID, target: scoped.target },
  );

  const current = showNew ? null : activity.latest;
  const filled = useMemo(() => countFilled(state), [state]);
  const canSubmit = filled === ALL_FIELDS.length;

  const set = (key: FieldKey, value: string) =>
    setState((prev) => ({ ...prev, [key]: value }));

  const submit = async () => {
    if (!canSubmit) return;
    try {
      await activity.submitAsync(state);
      setShowNew(false);
    } catch {
      /* noop */
    }
  };

  if (activity.isLoading) {
    return (
      <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8 animate-pulse">
        <div className="h-5 w-60 bg-muted rounded" />
      </div>
    );
  }

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <CalendarClock className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">
          Meu SLA de Marketing para Vendas
        </p>
      </div>

      <div className="px-6 py-6 space-y-6">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              Construa a régua de pós-venda do seu negócio. Defina canal, responsável e mensagem para cada
              momento-chave — do Dia 1 ao Dia 45. No final, você terá um documento pronto para operacionalizar
              com o time.
            </p>

            <div className="space-y-4">
              {DAY_SECTIONS.map((section) => {
                const Icon = section.Icon;
                return (
                  <div
                    key={section.badge}
                    className="rounded-xl border border-border/60 bg-muted/20 px-5 py-5 space-y-4"
                  >
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 inline-flex items-center justify-center rounded-md bg-primary/10 text-primary text-xs font-bold px-2 py-0.5 min-w-[46px]">
                        {section.badge}
                      </span>
                      <div className="flex items-center gap-2">
                        <Icon className="w-4 h-4 text-primary shrink-0" />
                        <div>
                          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary leading-none">
                            {section.title}
                          </p>
                          <p className="text-xs text-muted-foreground mt-0.5">{section.subtitle}</p>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-3">
                      {section.fields.map((f) => (
                        <div key={f.key} className="space-y-1.5">
                          <label className="text-sm font-medium text-foreground">{f.label}</label>
                          <Textarea
                            value={state[f.key]}
                            onChange={(e) => set(f.key, e.target.value)}
                            placeholder={f.placeholder}
                            rows={2}
                            maxLength={800}
                            className="resize-none bg-background text-sm"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}

              {/* Operacional */}
              <div className="rounded-xl border border-border/60 bg-muted/20 px-5 py-5 space-y-4">
                <div className="flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-primary" />
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">
                    {EXTRA_SECTION.title}
                  </p>
                </div>
                <div className="space-y-3">
                  {EXTRA_SECTION.fields.map((f) => (
                    <div key={f.key} className="space-y-1.5">
                      <label className="text-sm font-medium text-foreground">{f.label}</label>
                      <Textarea
                        value={state[f.key]}
                        onChange={(e) => set(f.key, e.target.value)}
                        placeholder={f.placeholder}
                        rows={2}
                        maxLength={800}
                        className="resize-none bg-background text-sm"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">
                {filled}/{ALL_FIELDS.length} campos preenchidos
              </span>
              <Button
                onClick={submit}
                disabled={!canSubmit || activity.isSubmitting}
                className="gap-2"
              >
                {activity.isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Incrementando com IA…
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Incrementar com IA
                  </>
                )}
              </Button>
            </div>
          </>
        )}

        {current && (() => {
          const doc = buildDoc(current.output);
          return (
            <div className="space-y-5">
              {DAY_SECTIONS.map((section) => {
                const Icon = section.Icon;
                return (
                  <div
                    key={section.badge}
                    className="rounded-xl border border-border/60 bg-card px-5 py-5 space-y-3"
                  >
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 inline-flex items-center justify-center rounded-md bg-primary/10 text-primary text-xs font-bold px-2 py-0.5 min-w-[46px]">
                        {section.badge}
                      </span>
                      <div className="flex items-center gap-2">
                        <Icon className="w-4 h-4 text-primary shrink-0" />
                        <div>
                          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary leading-none">
                            {section.title}
                          </p>
                          <p className="text-xs text-muted-foreground mt-0.5">{section.subtitle}</p>
                        </div>
                      </div>
                    </div>
                    <dl className="space-y-2">
                      {section.fields.map((f) => (
                        <div key={f.key} className="space-y-0.5">
                          <dt className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                            {f.label}
                          </dt>
                          <dd className="text-sm text-foreground/90 whitespace-pre-wrap leading-relaxed">
                            {current.output?.[f.key] || '—'}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                );
              })}

              {/* Operacional result */}
              <div className="rounded-xl border border-border/60 bg-card px-5 py-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-primary" />
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">
                    {EXTRA_SECTION.title}
                  </p>
                </div>
                <dl className="space-y-2">
                  {EXTRA_SECTION.fields.map((f) => (
                    <div key={f.key} className="space-y-0.5">
                      <dt className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                        {f.label}
                      </dt>
                      <dd className="text-sm text-foreground/90 whitespace-pre-wrap leading-relaxed">
                        {current.output?.[f.key] || '—'}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-muted/30 px-4 py-3">
                <p className="text-xs text-muted-foreground">
                  Copie e cole no seu doc interno para compartilhar com o time.
                </p>
                <CopyBtn text={doc} />
              </div>

              <AdminRedoButton
                onRedo={() => {
                  setShowNew(true);
                  setState(emptyState());
                }}
                disabled={activity.isSubmitting}
                retriesLeft={activity.retriesLeft}
              />
            </div>
          );
        })()}
      </div>
    </div>
  );
}
