import { useMemo, useState } from 'react';
import { Sparkles, Loader2, FileText, Check, ClipboardCopy, Handshake, Target, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type { MqlSqlSlaInput, MqlSqlSlaOutput } from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'vendas-bloco-9-mql-sql-sla';
const ACTIVITY_DAY = 4;
const ACTIVITY_BLOCO_ID = 9;

type FieldKey = keyof MqlSqlSlaInput;

interface FieldDef {
  key: FieldKey;
  label: string;
  hint: string;
  placeholder: string;
}

interface SectionDef {
  title: string;
  subtitle: string;
  Icon: typeof Target;
  fields: FieldDef[];
}

const SECTIONS: SectionDef[] = [
  {
    title: 'DEFINIÇÃO DE MQL',
    subtitle: 'Lead pronto para vendas abordarem',
    Icon: Target,
    fields: [
      {
        key: 'mql_perfil',
        label: 'Perfil mínimo exigido',
        hint: 'cargo, empresa, segmento',
        placeholder: 'Ex.: sócio ou diretor de empresa com 10+ funcionários no setor de serviços B2B.',
      },
      {
        key: 'mql_comportamento',
        label: 'Comportamento mínimo exigido',
        hint: 'o que fez para ser considerado qualificado',
        placeholder: 'Ex.: baixou o diagnóstico + agendou demonstração + respondeu e-mail de confirmação.',
      },
      {
        key: 'mql_fonte',
        label: 'Fonte do lead',
        hint: 'quais canais geram leads de maior qualidade',
        placeholder: 'Ex.: indicação e LinkedIn Ads geram leads com 2x mais fechamento que mídia paga.',
      },
    ],
  },
  {
    title: 'DEFINIÇÃO DE SQL',
    subtitle: 'Lead confirmado pelo comercial (BANT)',
    Icon: Handshake,
    fields: [
      {
        key: 'sql_orcamento',
        label: 'Orçamento',
        hint: 'tem capacidade financeira?',
        placeholder: 'Ex.: faturamento mensal acima de R$ 80 mil — comprova verba para investir em consultoria.',
      },
      {
        key: 'sql_autoridade',
        label: 'Autoridade',
        hint: 'pode decidir ou influencia a decisão?',
        placeholder: 'Ex.: sócio ou head de área — se não for, pede reunião com quem decide antes de avançar.',
      },
      {
        key: 'sql_necessidade',
        label: 'Necessidade',
        hint: 'o problema está presente e é urgente?',
        placeholder: 'Ex.: time comercial sem CRM, leads perdidos, ticket em queda há 2 meses.',
      },
      {
        key: 'sql_prazo',
        label: 'Prazo',
        hint: 'quando pretende resolver?',
        placeholder: 'Ex.: quer começar em até 30 dias — projeto parado é custo de oportunidade real.',
      },
    ],
  },
  {
    title: 'SLA DE ATENDIMENTO',
    subtitle: 'Acordo operacional entre marketing e vendas',
    Icon: Clock,
    fields: [
      {
        key: 'sla_tempo_contato',
        label: 'Prazo máximo para primeiro contato',
        hint: 'após entrada do lead',
        placeholder: 'Ex.: 30 minutos em horário comercial, até 2h fora dele.',
      },
      {
        key: 'sla_sem_fit',
        label: 'O que acontece quando o lead não tem fit',
        hint: 'fluxo de devolução e classificação',
        placeholder: 'Ex.: comercial devolve ao marketing com tag "sem fit" e motivo — marketing redireciona para nurturing.',
      },
      {
        key: 'sla_feedback_mkt',
        label: 'Como o comercial dá feedback de qualidade ao marketing',
        hint: 'ritual de alinhamento',
        placeholder: 'Ex.: relatório semanal com % de MQLs convertidos em SQL + top 3 motivos de descarte.',
      },
    ],
  },
];

const ALL_FIELDS: FieldKey[] = SECTIONS.flatMap((s) => s.fields.map((f) => f.key));

function emptyState(): MqlSqlSlaInput {
  return ALL_FIELDS.reduce(
    (acc, k) => ({ ...acc, [k]: '' }),
    {} as MqlSqlSlaInput,
  );
}

function countFilled(state: MqlSqlSlaInput): number {
  return ALL_FIELDS.reduce((n, k) => (state[k].trim().length >= 3 ? n + 1 : n), 0);
}

function buildDoc(o: MqlSqlSlaOutput): string {
  const lines: string[] = ['# Acordo de MQL / SQL / SLA', ''];
  for (const section of SECTIONS) {
    lines.push(`## ${section.title}`, `_${section.subtitle}_`, '');
    for (const f of section.fields) {
      const value = o?.[f.key]?.trim();
      lines.push(`**${f.label}** (${f.hint})`, value || '—', '');
    }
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
      {copied ? 'Copiado' : 'Copiar documento'}
    </button>
  );
}

export function MqlSqlSlaActivity() {
  const [state, setState] = useState<MqlSqlSlaInput>(emptyState);
  const [showNew, setShowNew] = useState(false);

  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<MqlSqlSlaInput, MqlSqlSlaOutput>(
    ACTIVITY_KEY,
    { compute: (input) => input,
      day: ACTIVITY_DAY,
      bloco_id: ACTIVITY_BLOCO_ID, target: scoped.target },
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
        <FileText className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">
          Acordo de MQL / SQL / SLA
        </p>
      </div>

      <div className="px-6 py-6 space-y-6">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              Documente o acordo operacional entre marketing e vendas para a sua empresa. Preencha os
              10 campos abaixo — no final, o Maestro devolve um documento pronto para compartilhar com
              os dois times.
            </p>

            <div className="space-y-6">
              {SECTIONS.map((section) => {
                const Icon = section.Icon;
                return (
                  <div
                    key={section.title}
                    className="rounded-xl border border-border/60 bg-muted/20 px-5 py-5 space-y-4"
                  >
                    <div className="flex items-center gap-2">
                      <Icon className="w-4 h-4 text-primary" />
                      <div>
                        <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
                          {section.title}
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5">{section.subtitle}</p>
                      </div>
                    </div>

                    <div className="space-y-4">
                      {section.fields.map((f) => (
                        <div key={f.key} className="space-y-1.5">
                          <label className="text-sm font-medium text-foreground flex flex-wrap items-baseline gap-x-2">
                            {f.label}
                            <span className="text-xs font-normal text-muted-foreground">
                              ({f.hint})
                            </span>
                          </label>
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
                    Salvando…
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Gerar documento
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
              <div className="space-y-5">
                {SECTIONS.map((section) => {
                  const Icon = section.Icon;
                  return (
                    <div
                      key={section.title}
                      className="rounded-xl border border-border/60 bg-card px-5 py-5 space-y-3"
                    >
                      <div className="flex items-center gap-2">
                        <Icon className="w-4 h-4 text-primary" />
                        <div>
                          <p className="text-xs font-bold uppercase tracking-[0.18em] text-primary">
                            {section.title}
                          </p>
                          <p className="text-xs text-muted-foreground mt-0.5">{section.subtitle}</p>
                        </div>
                      </div>

                      <dl className="space-y-3">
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
              </div>

              <div className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-muted/30 px-4 py-3">
                <p className="text-xs text-muted-foreground">
                  Copie e cole no seu doc interno para compartilhar com marketing + vendas.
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
