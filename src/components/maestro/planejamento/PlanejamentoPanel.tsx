import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Ban,
  CalendarClock,
  CheckCircle2,
  Download,
  FileDown,
  History,
  Loader2,
  Lock,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useActivitySubmission, type ActivitySubmissionRow } from '@/hooks/maestro/useActivitySubmission';
import { useCompletedActivities } from '@/hooks/maestro/useCompletedActivities';
import { useMaestroRole } from '@/hooks/maestro/useMaestroRole';
import {
  useResolvedActiveTarget,
  useSyncProductDeepLink,
} from '@/hooks/maestro/useResolvedActiveTarget';
import { useAuthContext } from '@/contexts/AuthContext';
import { maestroClient } from '@/integrations/supabase/maestro-client';
import { AdminRedoButton } from '@/components/maestro/activities/shared/AdminRedoButton';
import { GenerationProgressBar } from '@/components/maestro/shared/GenerationProgressBar';
import { PlanejamentoPdf } from './PlanejamentoPdf';
import { downloadPdf } from '@/components/core/pdf/pdf-base';
import {
  PLANEJAMENTO_ACTIVITY_KEY,
  PLANEJAMENTO_SOURCE_COUNT,
  PLANEJAMENTO_SOURCE_KEYS,
  PLANEJAMENTO_SOURCE_LABELS,
} from '@/lib/maestro/planejamento-sources';
import { maestroProgram } from '@/data/maestro/program';
import type { PlanejamentoInput, PlanejamentoOutput } from '@/integrations/supabase/maestro-types';

// Build once: activity_key → { day, blocoId } so the locked-state buttons
// can deep-link to the bloco that contains each pending activity.
const ACTIVITY_LOCATIONS: Record<string, { day: number; blocoId: number }> = (() => {
  const map: Record<string, { day: number; blocoId: number }> = {};
  for (const programDay of maestroProgram) {
    for (const bloco of programDay.blocos) {
      for (const block of bloco.blocks) {
        if (block.type === 'activity') {
          map[block.activity_key] = { day: programDay.day, blocoId: bloco.id };
        }
      }
    }
  }
  return map;
})();

function BRL(n: number) {
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
}

function sanitizeFilename(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9-_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase() || 'planejamento';
}

export function PlanejamentoPanel() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuthContext();
  const { isMaestroAdmin } = useMaestroRole();
  const [showNew, setShowNew] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);

  // Alvo ativo da sessão, resolvido pela regra única compartilhada com o
  // cadeado da home e o Playbook (BRL-318) — o gate (useCompletedActivities)
  // e o alvo de geração passam a apontar para o mesmo produto. Deep-links
  // `?product=` atualizam o escopo ativo. Usuários de evento seguem com
  // productId = null (comportamento global legado).
  useSyncProductDeepLink();
  const { productId } = useResolvedActiveTarget();

  const activity = useActivitySubmission<PlanejamentoInput, PlanejamentoOutput>(
    PLANEJAMENTO_ACTIVITY_KEY,
    {
      functionName: 'maestro-planejamento',
      // The edge function generates in background (202 + status='generating')
      // so navigating away no longer kills the run; the hook polls the row.
      background: true,
      target: productId ? { productId } : undefined,
    },
  );
  const { resolved, skipped, isLoading: completedLoading } = useCompletedActivities();

  // Admin-only history, scoped to the active produto when one is set.
  const historyKey = ['maestro-planejamento-history', user?.id, productId];
  const history = useQuery({
    queryKey: historyKey,
    enabled: !!user && isMaestroAdmin,
    queryFn: async (): Promise<ActivitySubmissionRow<PlanejamentoInput, PlanejamentoOutput>[]> => {
      let q = maestroClient
        .from('activity_submissions')
        .select('*')
        .eq('activity_key', PLANEJAMENTO_ACTIVITY_KEY)
        .eq('user_id', user!.id)
        .eq('status', 'completed');
      if (productId) q = q.eq('product_id', productId);
      const { data, error } = await q.order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as ActivitySubmissionRow<PlanejamentoInput, PlanejamentoOutput>[];
    },
  });

  const allVersions = history.data ?? [];
  const showVersionSwitcher = isMaestroAdmin && allVersions.length > 1 && !showNew;
  const selectedFromHistory = showVersionSwitcher
    ? (allVersions.find((v) => v.id === selectedVersionId) ?? allVersions[0])
    : null;
  // A background generation in flight (or a failed one) is not a document —
  // keep the generate panel visible with the progress bar / error instead.
  const isGenerating = activity.isSubmitting || activity.isGenerating;
  const latestCompleted =
    activity.latest?.status === 'generating' || activity.latest?.status === 'failed'
      ? null
      : activity.latest;
  const current = showNew ? null : (selectedFromHistory ?? latestCompleted);

  // BRL-340: pular resolve a pendência (destrava a geração) mas não é
  // conteúdo — contado à parte, como no PlaybookPanel.
  const missingKeys = useMemo(
    () => PLANEJAMENTO_SOURCE_KEYS.filter((k) => !resolved.has(k)),
    [resolved],
  );
  const skippedKeys = useMemo(
    () => PLANEJAMENTO_SOURCE_KEYS.filter((k) => skipped.has(k)),
    [skipped],
  );
  const doneCount = PLANEJAMENTO_SOURCE_COUNT - missingKeys.length - skippedKeys.length;
  const isUnlocked = missingKeys.length === 0;

  const handleGenerate = async () => {
    try {
      await activity.submitAsync({});
      setShowNew(false);
      setSelectedVersionId(null); // snap to newest after generation
      queryClient.invalidateQueries({ queryKey: historyKey });
    } catch { /* surfaced via activity.error */ }
  };

  const handleDownload = async () => {
    if (!current?.output) return;
    setIsDownloading(true);
    try {
      const empresaNome = current.output.empresa?.nome || 'planejamento';
      const filename = `planejamento-${sanitizeFilename(empresaNome)}.pdf`;
      await downloadPdf(<PlanejamentoPdf data={current.output} />, filename);
    } catch (err) {
      console.error('PDF download failed', err);
    } finally {
      setIsDownloading(false);
    }
  };

  if (activity.isLoading || completedLoading) {
    return (
      <div className="rounded-xl border border-border/60 bg-card px-8 py-12">
        <div className="h-6 w-72 bg-muted rounded mb-4" />
        <div className="h-4 w-full bg-muted rounded mb-2" />
        <div className="h-4 w-2/3 bg-muted rounded" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-primary mb-2">
          Capstone do Programa
        </p>
        <h2 className="text-3xl font-bold flex items-center gap-3">
          <CalendarClock className="w-8 h-8 text-primary" />
          Planejamento
        </h2>
        <p className="text-muted-foreground mt-2 leading-relaxed">
          Um PDF personalizado de ~16 páginas que consolida seu perfil + tudo o que você
          construiu nos <strong>Manuais 1 a 3</strong> num plano de execução para os
          próximos 30 dias.
        </p>
      </div>

      <div className="rounded-xl border border-border/60 bg-card overflow-hidden">
        {/* ───────── Admin-only version switcher ───────── */}
        {showVersionSwitcher && current && (
          <div className="flex items-center gap-2 flex-wrap px-8 pt-5 pb-3 border-b border-border/60 bg-muted/20">
            <History className="w-4 h-4 text-muted-foreground" />
            <span className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
              Versões (admin) — {allVersions.length}
            </span>
            <div className="flex flex-wrap gap-1.5 ml-2">
              {allVersions.map((v, i) => {
                const isSelected = v.id === (selectedVersionId ?? allVersions[0].id);
                const versionNumber = allVersions.length - i;
                const ts = new Date(v.created_at).toLocaleString('pt-BR', {
                  day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
                });
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setSelectedVersionId(v.id)}
                    className={`px-3 h-8 rounded-full border text-sm font-semibold transition-colors ${
                      isSelected
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-background border-border text-foreground/70 hover:border-foreground/30'
                    }`}
                  >
                    V{versionNumber} · {ts}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ───────── Result state ───────── */}
        {current && (
          <div className="px-8 py-8 space-y-6">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              <p className="text-sm font-semibold">Seu Planejamento está pronto.</p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-md bg-muted/40 border border-border/60 px-3 py-2">
                <p className="text-sm font-bold uppercase tracking-widest text-muted-foreground">Prioridades</p>
                <p className="text-lg font-bold tabular-nums">{current.output.prioridades?.length ?? 0}</p>
              </div>
              <div className="rounded-md bg-muted/40 border border-border/60 px-3 py-2">
                <p className="text-sm font-bold uppercase tracking-widest text-muted-foreground">Entregáveis</p>
                <p className="text-lg font-bold tabular-nums">
                  {(current.output.semanas ?? []).reduce((n, s) => n + (s.entregaveis?.length ?? 0), 0)}
                </p>
              </div>
              <div className="rounded-md bg-emerald-50 border border-emerald-300 dark:bg-emerald-950/30 dark:border-emerald-800 px-3 py-2">
                <p className="text-sm font-bold uppercase tracking-widest text-emerald-700 dark:text-emerald-300">Horas totais</p>
                <p className="text-lg font-bold tabular-nums">{current.output.total_horas ?? 0}h</p>
              </div>
              <div className="rounded-md bg-amber-50 border border-amber-300 dark:bg-amber-950/30 dark:border-amber-800 px-3 py-2">
                <p className="text-sm font-bold uppercase tracking-widest text-amber-700 dark:text-amber-300">Custo estimado</p>
                <p className="text-lg font-bold tabular-nums">{BRL(current.output.total_custo ?? 0)}</p>
              </div>
            </div>

            {current.output.diagnostico?.grande_aposta && (
              <div className="rounded-lg border border-border bg-muted/30 px-4 py-3">
                <p className="text-sm font-bold uppercase tracking-widest text-muted-foreground mb-1">
                  A grande aposta dos 30 dias
                </p>
                <p className="text-sm font-semibold leading-relaxed">
                  {current.output.diagnostico.grande_aposta}
                </p>
              </div>
            )}

            {(current.output.prioridades?.length ?? 0) > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-bold uppercase tracking-widest text-muted-foreground">
                  Três prioridades
                </p>
                <ol className="space-y-2">
                  {current.output.prioridades.map((p, i) => (
                    <li key={i} className="rounded-md bg-background border border-border px-3 py-2">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-primary text-primary-foreground text-sm font-bold">
                          {i + 1}
                        </span>
                        <span className="text-sm font-semibold">{p.titulo}</span>
                        <span className="inline-flex items-center rounded bg-muted text-muted-foreground text-sm font-semibold px-1.5 py-0.5 uppercase tracking-wider">
                          {p.tag}
                        </span>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-3 border-t border-border/60">
              {current.output.coverage_note ? (
                <p className="text-sm text-muted-foreground leading-relaxed flex-1">
                  {current.output.coverage_note}
                </p>
              ) : (
                <span className="flex-1" />
              )}
              <Button onClick={handleDownload} disabled={isDownloading} className="gap-2 shrink-0">
                {isDownloading ? (
                  <><Loader2 className="w-4 h-4 animate-spin" />Preparando PDF…</>
                ) : (
                  <><Download className="w-4 h-4" />Baixar Planejamento</>
                )}
              </Button>
            </div>

            <AdminRedoButton
              onRedo={() => setShowNew(true)}
              disabled={isGenerating}
            />
          </div>
        )}

        {/* ───────── Locked state ───────── */}
        {!current && !isUnlocked && (
          <div className="px-8 py-8 space-y-5">
            <div className="flex items-start gap-3">
              <Lock className="w-6 h-6 text-muted-foreground mt-0.5 shrink-0" />
              <div>
                <p className="text-base font-semibold">
                  Planejamento travado — ainda falta concluir alguns blocos
                </p>
                <p className="text-sm text-muted-foreground leading-relaxed mt-1">
                  Para gerar seu Planejamento personalizado, conclua todas as atividades dos
                  Manuais 1 a 3 (Branding, Marketing e Vendas). O Maestro
                  precisa desses dados para montar um documento fiel ao que você construiu.
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-muted/20 px-4 py-3">
              <div className="flex items-center justify-between gap-3 mb-2">
                <p className="text-sm font-bold uppercase tracking-widest text-muted-foreground">
                  Progresso
                </p>
                <p className="text-sm font-semibold tabular-nums">
                  {doneCount} / {PLANEJAMENTO_SOURCE_COUNT}
                  {skippedKeys.length > 0 && (
                    <span className="font-normal text-muted-foreground">
                      {' '}· {skippedKeys.length} pulada{skippedKeys.length > 1 ? 's' : ''}
                    </span>
                  )}
                </p>
              </div>
              {/* Concluídas e puladas em faixas distintas: as duas destravam a
                  geração, mas só a primeira é conteúdo. */}
              <div className="w-full h-2 rounded-full bg-muted overflow-hidden flex">
                <div
                  className="h-full bg-primary transition-all"
                  style={{ width: `${(doneCount / PLANEJAMENTO_SOURCE_COUNT) * 100}%` }}
                />
                <div
                  className="h-full bg-muted-foreground/30 transition-all"
                  style={{ width: `${(skippedKeys.length / PLANEJAMENTO_SOURCE_COUNT) * 100}%` }}
                />
              </div>
            </div>

            {skippedKeys.length > 0 && (
              <div>
                <p className="text-sm font-bold uppercase tracking-widest text-muted-foreground mb-2">
                  Puladas ({skippedKeys.length})
                </p>
                <p className="text-sm text-muted-foreground leading-relaxed mb-3">
                  Você marcou que não possui esses dados. O Planejamento vai registrar essas
                  partes como não informadas. Dá para desfazer a qualquer momento na própria
                  atividade.
                </p>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {skippedKeys.map((key) => {
                    const loc = ACTIVITY_LOCATIONS[key];
                    return (
                      <li key={key}>
                        <button
                          type="button"
                          disabled={!loc}
                          onClick={() => loc && navigate(`/maestro/dia/${loc.day}/bloco/${loc.blocoId}#activity-${key}`)}
                          className="group w-full flex items-center justify-between gap-2 rounded-md border border-dashed border-border bg-muted/20 px-3 py-2 text-left text-muted-foreground transition-colors hover:bg-muted/40 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <span className="flex flex-col min-w-0">
                            <span className="text-sm font-medium truncate line-through">
                              {PLANEJAMENTO_SOURCE_LABELS[key]}
                            </span>
                            {loc && (
                              <span className="text-sm">
                                Manual {loc.day} · Bloco {loc.blocoId}
                              </span>
                            )}
                          </span>
                          <Ban className="w-4 h-4 shrink-0" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            <div>
              <p className="text-sm font-bold uppercase tracking-widest text-muted-foreground mb-2">
                Atividades pendentes ({missingKeys.length})
              </p>
              <p className="text-sm text-muted-foreground leading-relaxed mb-3">
                Clique em uma atividade para abrir o bloco e concluí-la.
              </p>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {missingKeys.map((key) => {
                  const loc = ACTIVITY_LOCATIONS[key];
                  const label = PLANEJAMENTO_SOURCE_LABELS[key];
                  const disabled = !loc;
                  return (
                    <li key={key}>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => loc && navigate(`/maestro/dia/${loc.day}/bloco/${loc.blocoId}#activity-${key}`)}
                        className="group w-full flex items-center justify-between gap-2 rounded-md border border-primary bg-primary px-3 py-2 text-left text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-primary"
                      >
                        <span className="flex flex-col min-w-0">
                          <span className="text-sm font-semibold truncate">{label}</span>
                          {loc ? (
                            <span className="text-sm text-primary-foreground/80">
                              Manual {loc.day} · Bloco {loc.blocoId}
                            </span>
                          ) : (
                            <span className="text-sm text-primary-foreground/80 italic">
                              Atividade não localizada
                            </span>
                          )}
                        </span>
                        <ArrowRight className="w-4 h-4 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>
        )}

        {/* ───────── Unlocked, no submission yet ───────── */}
        {!current && isUnlocked && (
          <div className="px-8 py-8 space-y-6">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 mt-0.5 shrink-0" />
              <div>
                <p className="text-base font-semibold">
                  {skippedKeys.length > 0 ? (
                    <>
                      Você resolveu as {PLANEJAMENTO_SOURCE_COUNT} atividades dos Manuais 1–3
                      — {doneCount} concluída{doneCount === 1 ? '' : 's'} e {skippedKeys.length}{' '}
                      pulada{skippedKeys.length === 1 ? '' : 's'}.
                    </>
                  ) : (
                    <>Você concluiu as {PLANEJAMENTO_SOURCE_COUNT} atividades dos Manuais 1–3.</>
                  )}
                </p>
                <p className="text-sm text-muted-foreground leading-relaxed mt-1">
                  O Maestro vai consolidar seu perfil + todas as suas submissões em um PDF
                  de ~16 páginas. Inclui diagnóstico atual, sua marca em uma página,
                  três prioridades do mês, cronograma semana a semana dos 30 dias, KPIs,
                  pessoas e responsabilidades, stack, comunicação, riscos, checklist de ativos
                  e próximo ciclo.
                  {skippedKeys.length > 0 && (
                    <>
                      {' '}As atividades puladas vão aparecer como{' '}
                      <strong className="text-foreground">dados não informados</strong> — o
                      Maestro não vai inventar nada no lugar.
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-muted/20 px-4 py-3">
              <p className="text-sm text-muted-foreground leading-relaxed">
                <FileDown className="w-4 h-4 inline -mt-0.5 mr-1.5" />
                A geração leva cerca de 1 minuto. Ao final, você terá um PDF pronto
                para compartilhar com seu time e executar nos próximos 30 dias.
              </p>
            </div>

            {isGenerating && (
              <>
                <GenerationProgressBar
                  running
                  expectedDurationMs={75_000}
                  startedAtMs={
                    activity.latest?.status === 'generating'
                      ? new Date(activity.latest.created_at).getTime()
                      : undefined
                  }
                />
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Pode continuar navegando — a geração segue em segundo plano e o
                  Planejamento estará aqui quando você voltar.
                </p>
              </>
            )}

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-border/60">
              <Button onClick={handleGenerate} disabled={isGenerating} className="gap-2" size="lg">
                {isGenerating ? (
                  <><Loader2 className="w-4 h-4 animate-spin" />Consolidando seu Planejamento…</>
                ) : (
                  <><Sparkles className="w-4 h-4" />Gerar meu Planejamento</>
                )}
              </Button>
            </div>
            {(activity.error || (!isGenerating && activity.generationError)) && (
              <p className="text-sm text-destructive">
                Não foi possível gerar. Tente novamente em alguns instantes.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
