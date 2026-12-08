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
import { PlaybookPdf } from './PlaybookPdf';
import { downloadPdf } from '@/components/core/pdf/pdf-base';
import {
  PLAYBOOK_ACTIVITY_KEY,
  PLAYBOOK_SOURCE_COUNT,
  PLAYBOOK_SOURCE_KEYS,
  PLAYBOOK_SOURCE_LABELS,
} from '@/lib/maestro/playbook-sources';
import { maestroProgram } from '@/data/maestro/program';
import type { PlaybookCapitulo, PlaybookInput, PlaybookOutput } from '@/integrations/supabase/maestro-types';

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

function sanitizeFilename(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9-_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase() || 'playbook';
}

export function PlaybookPanel() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuthContext();
  const { isMaestroAdmin } = useMaestroRole();
  const [showNew, setShowNew] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);

  // Alvo ativo da sessão, resolvido pela regra única compartilhada com o
  // cadeado da home e o Planejamento (BRL-318). Deep-links `?product=` do
  // PersonaPanel atualizam o escopo ativo (gate e geração andam juntos).
  // Usuários de evento (sem produtos reais) seguem com productId = null e o
  // painel mantém o comportamento global legado.
  useSyncProductDeepLink();
  const { productId } = useResolvedActiveTarget();

  const activity = useActivitySubmission<PlaybookInput, PlaybookOutput>(
    PLAYBOOK_ACTIVITY_KEY,
    {
      functionName: 'maestro-playbook',
      // The edge function generates in background (202 + status='generating')
      // so navigating away no longer kills the run; the hook polls the row.
      background: true,
      // Only product-scope when there's a paid product. Event users (no
      // ownership tree, no products) still submit globally as before.
      target: productId ? { productId } : undefined,
    },
  );

  // Gate de conclusão unificado (BRL-318): a mesma fonte do cadeado da home
  // e do Planejamento — filtra status='completed', conta submissões de sócios
  // do workspace e mede contra o alvo ativo da sessão.
  const { resolved, skipped, isLoading: completedLoading } = useCompletedActivities();

  // Admin-only: list every past Playbook submission for this product so we
  // can flip between runs and validate content variance without losing the
  // previous output. Multi-product paid users see only their active product's
  // history; event users see all (productId null → no extra filter).
  const historyKey = ['maestro-playbook-history', user?.id, productId];
  const history = useQuery({
    queryKey: historyKey,
    enabled: !!user && isMaestroAdmin,
    queryFn: async (): Promise<ActivitySubmissionRow<PlaybookInput, PlaybookOutput>[]> => {
      let q = maestroClient
        .from('activity_submissions')
        .select('*')
        .eq('activity_key', PLAYBOOK_ACTIVITY_KEY)
        .eq('user_id', user!.id)
        .eq('status', 'completed');
      if (productId) q = q.eq('product_id', productId);
      const { data, error } = await q.order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as ActivitySubmissionRow<PlaybookInput, PlaybookOutput>[];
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

  // BRL-340: pular ("não possuo esses dados") resolve a pendência sem virar
  // conteúdo — destrava a geração, mas é contado à parte para o cliente ver
  // quanto do documento vai sair como lacuna.
  const missingKeys = useMemo(
    () => PLAYBOOK_SOURCE_KEYS.filter((k) => !resolved.has(k)),
    [resolved],
  );
  const skippedKeys = useMemo(
    () => PLAYBOOK_SOURCE_KEYS.filter((k) => skipped.has(k)),
    [skipped],
  );
  const doneCount = PLAYBOOK_SOURCE_COUNT - missingKeys.length - skippedKeys.length;
  const isUnlocked = missingKeys.length === 0;

  const handleGenerate = async () => {
    try {
      await activity.submitAsync({} as PlaybookInput);
      setShowNew(false);
      setSelectedVersionId(null); // snap to newest after generation
      queryClient.invalidateQueries({ queryKey: historyKey });
    } catch { /* surfaced via activity.error */ }
  };

  const handleDownload = async () => {
    if (!current?.output || !user) return;
    setIsDownloading(true);
    try {
      // Always pull the user's latest submission per source activity at
      // download time. Older Playbook rows in the DB may pre-date the
      // edge-function change that started embedding `submissions`, and even
      // newer rows can drift out of date if the user re-does an activity
      // after generation. This guarantees the PDF's "Sua resposta" section
      // always reflects what the student last produced.
      // status='completed': sem isto, uma atividade pulada (BRL-340) entraria
      // no PDF como {skipped:true}, e um capstone em geração entraria vazio.
      // product_id: o re-fetch nasceu sem filtro de escopo, então para um
      // cliente com mais de um produto a seção "Sua resposta" podia trazer a
      // resposta do produto irmão.
      let subsQuery = maestroClient
        .from('activity_submissions')
        .select('activity_key, input, output, created_at')
        .eq('user_id', user.id)
        .eq('status', 'completed')
        .in('activity_key', PLAYBOOK_SOURCE_KEYS as unknown as string[]);
      if (productId) subsQuery = subsQuery.eq('product_id', productId);
      const { data: subs } = await subsQuery
        .order('created_at', { ascending: false })
        .limit(500);

      const latestByKey: Record<string, { input: unknown; output: unknown }> = {};
      for (const row of (subs ?? []) as Array<{
        activity_key: string;
        input: unknown;
        output: unknown;
      }>) {
        if (!latestByKey[row.activity_key]) {
          latestByKey[row.activity_key] = { input: row.input, output: row.output };
        }
      }

      const data: PlaybookOutput = {
        ...current.output,
        submissions: {
          ...(current.output.submissions ?? {}),
          ...latestByKey,
        },
      };

      const empresaNome = data.empresa?.nome || 'playbook';
      const filename = `playbook-${sanitizeFilename(empresaNome)}.pdf`;
      await downloadPdf(<PlaybookPdf data={data} />, filename);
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
          Playbook
        </h2>
        <p className="text-muted-foreground mt-2 leading-relaxed">
          Tudo o que você construiu nos <strong>Manuais 1 a 3</strong> consolidado
          num único PDF — três capítulos cobrindo todos os artefatos, com
          explicação e instrução de uso em cada um.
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
        {current && (() => {
          const capitulos = (current.output.capitulos ?? []) as PlaybookCapitulo[];
          const blocoCount = capitulos.reduce((n, c) => n + (c.blocos?.length ?? 0), 0);
          return (
            <div className="px-8 py-8 space-y-6">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                <p className="text-sm font-semibold">Seu Playbook está pronto.</p>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="rounded-md bg-muted/40 border border-border/60 px-3 py-2">
                  <p className="text-sm font-bold uppercase tracking-widest text-muted-foreground">Capítulos</p>
                  <p className="text-lg font-bold tabular-nums">{capitulos.length}</p>
                </div>
                <div className="rounded-md bg-muted/40 border border-border/60 px-3 py-2">
                  <p className="text-sm font-bold uppercase tracking-widest text-muted-foreground">Artefatos</p>
                  <p className="text-lg font-bold tabular-nums">{blocoCount}</p>
                </div>
                <div className="rounded-md bg-emerald-50 border border-emerald-300 dark:bg-emerald-950/30 dark:border-emerald-800 px-3 py-2">
                  <p className="text-sm font-bold uppercase tracking-widest text-emerald-700 dark:text-emerald-300">Manuais</p>
                  <p className="text-lg font-bold tabular-nums">1 – 4</p>
                </div>
              </div>

              {capitulos.length > 0 && (
                <ul className="space-y-2">
                  {capitulos.map((c) => (
                    <li
                      key={c.manual}
                      className="rounded-md bg-background border border-border px-3 py-2 flex items-center gap-3"
                    >
                      <span className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-primary text-primary-foreground text-sm font-bold shrink-0">
                        {c.manual}
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm font-semibold truncate">
                          {c.titulo || `Manual ${c.manual}`}
                        </span>
                        <span className="block text-sm text-muted-foreground">
                          {c.blocos?.length ?? 0} artefatos
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-border/60">
                <Button onClick={handleDownload} disabled={isDownloading} className="gap-2 shrink-0">
                  {isDownloading ? (
                    <><Loader2 className="w-4 h-4 animate-spin" />Preparando PDF…</>
                  ) : (
                    <><Download className="w-4 h-4" />Baixar Playbook</>
                  )}
                </Button>
              </div>

              <AdminRedoButton
                onRedo={() => setShowNew(true)}
                disabled={isGenerating}
              />
            </div>
          );
        })()}

        {/* ───────── Locked state ───────── */}
        {!current && !isUnlocked && (
          <div className="px-8 py-8 space-y-5">
            <div className="flex items-start gap-3">
              <Lock className="w-6 h-6 text-muted-foreground mt-0.5 shrink-0" />
              <div>
                <p className="text-base font-semibold">
                  Playbook travado — ainda falta concluir alguns blocos
                </p>
                <p className="text-sm text-muted-foreground leading-relaxed mt-1">
                  Para gerar seu Playbook personalizado, conclua todas as atividades dos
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
                  {doneCount} / {PLAYBOOK_SOURCE_COUNT}
                  {skippedKeys.length > 0 && (
                    <span className="font-normal text-muted-foreground">
                      {' '}· {skippedKeys.length} pulada{skippedKeys.length > 1 ? 's' : ''}
                    </span>
                  )}
                </p>
              </div>
              {/* Concluídas e puladas ocupam faixas distintas: as duas destravam
                  a geração, mas só a primeira é conteúdo. */}
              <div className="w-full h-2 rounded-full bg-muted overflow-hidden flex">
                <div
                  className="h-full bg-primary transition-all"
                  style={{ width: `${(doneCount / PLAYBOOK_SOURCE_COUNT) * 100}%` }}
                />
                <div
                  className="h-full bg-muted-foreground/30 transition-all"
                  style={{ width: `${(skippedKeys.length / PLAYBOOK_SOURCE_COUNT) * 100}%` }}
                />
              </div>
            </div>

            {skippedKeys.length > 0 && (
              <div>
                <p className="text-sm font-bold uppercase tracking-widest text-muted-foreground mb-2">
                  Puladas ({skippedKeys.length})
                </p>
                <p className="text-sm text-muted-foreground leading-relaxed mb-3">
                  Você marcou que não possui esses dados. O Playbook vai registrar essas partes
                  como não informadas. Dá para desfazer a qualquer momento na própria atividade.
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
                              {PLAYBOOK_SOURCE_LABELS[key]}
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
                  const label = PLAYBOOK_SOURCE_LABELS[key];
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
                      Você resolveu as {PLAYBOOK_SOURCE_COUNT} atividades dos Manuais 1–3
                      — {doneCount} concluída{doneCount === 1 ? '' : 's'} e {skippedKeys.length}{' '}
                      pulada{skippedKeys.length === 1 ? '' : 's'}.
                    </>
                  ) : (
                    <>Você concluiu as {PLAYBOOK_SOURCE_COUNT} atividades dos Manuais 1–3.</>
                  )}
                </p>
                <p className="text-sm text-muted-foreground leading-relaxed mt-1">
                  O Maestro vai consolidar tudo em um PDF organizado em 4 capítulos
                  (um por Manual). Para cada artefato você verá o que ele é,
                  o que você construiu, e como aplicar nos próximos 30 dias.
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
                A geração leva cerca de 30 segundos. Ao final, você poderá baixar
                o PDF e compartilhar com seu time.
              </p>
            </div>

            {isGenerating && (
              <>
                <GenerationProgressBar
                  running
                  expectedDurationMs={45_000}
                  startedAtMs={
                    activity.latest?.status === 'generating'
                      ? new Date(activity.latest.created_at).getTime()
                      : undefined
                  }
                />
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Pode continuar navegando — a geração segue em segundo plano e o
                  Playbook estará aqui quando você voltar.
                </p>
              </>
            )}

            <div className="flex flex-col items-end gap-2 pt-2 border-t border-border/60">
              <Button
                onClick={handleGenerate}
                disabled={isGenerating}
                className="gap-2"
                size="lg"
              >
                {isGenerating ? (
                  <><Loader2 className="w-4 h-4 animate-spin" />Gerando seu Playbook…</>
                ) : (
                  <><Sparkles className="w-4 h-4" />Gerar meu Playbook</>
                )}
              </Button>
            </div>

            {(activity.error || (!isGenerating && activity.generationError)) && (
              <div className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2">
                <p className="text-sm font-semibold text-destructive">
                  Não foi possível gerar.
                </p>
                <p className="text-sm text-destructive/90 mt-1 break-words">
                  {activity.error?.message
                    || activity.generationError
                    || 'Tente novamente em alguns instantes.'}
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
