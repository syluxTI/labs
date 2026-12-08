import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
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
import {
  useSalusActivitySubmission,
  type SalusActivitySubmissionRow,
} from '@/hooks/salus/useSalusActivitySubmission';
import { useSalusRole } from '@/hooks/salus/useSalusRole';
import { useSalusActivityTitles } from '@/hooks/salus/useSalusActivity';
import { salusProgram } from '@/data/salus/program';
import { useAuthContext } from '@/contexts/AuthContext';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { AdminRedoButton } from '@/components/salus/activities/shared/AdminRedoButton';
import { downloadPdf } from '@/components/core/pdf/pdf-base';
import { SalusPlanejamentoPdf } from './SalusPlanejamentoPdf';
import {
  SALUS_PLANEJAMENTO_ACTIVITY_KEY,
  SALUS_PLANEJAMENTO_SOURCE_COUNT,
  SALUS_PLANEJAMENTO_SOURCE_KEYS,
  SALUS_PLANEJAMENTO_SOURCE_DAY,
  SALUS_PLANEJAMENTO_SOURCE_LABELS,
} from '@/lib/salus/planejamento-sources';
import { getDayApliqueKeys } from '@/lib/salus/dia-output-sources';
import type {
  SalusPlanejamentoInput,
  SalusPlanejamentoOutput,
} from '@/integrations/supabase/salus-types';

function sanitizeFilename(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9-_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase() || 'salus-planejamento';
}

export function SalusPlanejamentoPanel() {
  const queryClient = useQueryClient();
  const { user } = useAuthContext();
  const { isSalusAdmin } = useSalusRole();
  const { toast } = useToast();
  const navigate = useNavigate();
  const { data: activityTitles } = useSalusActivityTitles();

  // activity_key -> { day, blocoId } from the program tree, so a pending card
  // can deep-link straight to the activity's block page.
  const activityNav = useMemo(() => {
    const map: Record<string, { day: number; blocoId: number }> = {};
    for (const d of salusProgram) {
      for (const b of d.blocos) {
        for (const item of b.blocks) {
          if (item.type === 'activity') map[item.activity_key] = { day: d.day, blocoId: b.id };
        }
      }
    }
    return map;
  }, []);

  // Human title for a source key: DB-backed title for D1/D3 (salus.activity_definitions),
  // hardcoded Day-2 map for D2, and only the raw key as a last resort.
  const labelFor = (key: string) =>
    activityTitles?.[key] ?? SALUS_PLANEJAMENTO_SOURCE_LABELS[key] ?? key;
  const [showNew, setShowNew] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(null);

  const activity = useSalusActivitySubmission<SalusPlanejamentoInput, SalusPlanejamentoOutput>(
    SALUS_PLANEJAMENTO_ACTIVITY_KEY,
    { functionName: 'salus-planejamento' },
  );

  // Cross-schema completeness check: D1+D3 in salus, D2 in maestro. Mirrors
  // the pattern in DayOutputPanel; aggregated here for all 73 keys.
  const d1Keys = useMemo(() => getDayApliqueKeys(1), []);
  const d2Keys = useMemo(() => getDayApliqueKeys(2), []);
  const d3Keys = useMemo(() => getDayApliqueKeys(3), []);

  const submittedQuery = useQuery({
    queryKey: ['salus-planejamento-submitted', user?.id],
    enabled: !!user,
    queryFn: async (): Promise<Set<string>> => {
      const [salusRes, maestroRes] = await Promise.all([
        supabase
          .schema('salus')
          .from('activity_submissions')
          .select('activity_key')
          .eq('user_id', user!.id)
          .in('activity_key', [...d1Keys, ...d3Keys]),
        supabase
          .schema('maestro')
          .from('activity_submissions')
          .select('activity_key')
          .eq('user_id', user!.id)
          .in('activity_key', d2Keys),
      ]);
      if (salusRes.error) throw salusRes.error;
      if (maestroRes.error) throw maestroRes.error;
      const keys = new Set<string>();
      for (const r of salusRes.data ?? []) keys.add(r.activity_key);
      for (const r of maestroRes.data ?? []) keys.add(r.activity_key);
      return keys;
    },
  });

  // Admin-only history.
  const historyKey = ['salus-planejamento-history', user?.id];
  const history = useQuery({
    queryKey: historyKey,
    enabled: !!user && isSalusAdmin,
    queryFn: async (): Promise<SalusActivitySubmissionRow<SalusPlanejamentoInput, SalusPlanejamentoOutput>[]> => {
      const { data, error } = await supabase
        .schema('salus')
        .from('activity_submissions')
        .select('*')
        .eq('activity_key', SALUS_PLANEJAMENTO_ACTIVITY_KEY)
        .eq('user_id', user!.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as SalusActivitySubmissionRow<SalusPlanejamentoInput, SalusPlanejamentoOutput>[];
    },
  });

  const allVersions = history.data ?? [];
  const showVersionSwitcher = isSalusAdmin && allVersions.length > 1 && !showNew;
  const selectedFromHistory = showVersionSwitcher
    ? (allVersions.find((v) => v.id === selectedVersionId) ?? allVersions[0])
    : null;
  const current = showNew ? null : (selectedFromHistory ?? activity.latest);

  const missingKeys = useMemo(
    () => {
      const submitted = submittedQuery.data ?? new Set<string>();
      return SALUS_PLANEJAMENTO_SOURCE_KEYS.filter((k) => !submitted.has(k));
    },
    [submittedQuery.data],
  );
  const doneCount = SALUS_PLANEJAMENTO_SOURCE_COUNT - missingKeys.length;
  const isUnlocked = missingKeys.length === 0;

  const handleGenerate = async () => {
    try {
      await activity.submitAsync({});
      setShowNew(false);
      setSelectedVersionId(null);
      queryClient.invalidateQueries({ queryKey: historyKey });
    } catch { /* surfaced via activity.error */ }
  };

  const handleDownload = async () => {
    if (!current?.output) return;
    setIsDownloading(true);
    try {
      const empresaNome = current.output.empresa?.nome || 'salus-planejamento';
      const filename = `salus-planejamento-${sanitizeFilename(empresaNome)}.pdf`;
      await downloadPdf(<SalusPlanejamentoPdf data={current.output} />, filename);
    } catch (err) {
      console.error('PDF download failed', err);
      toast({
        variant: 'destructive',
        title: 'Falha ao baixar PDF',
        description: err instanceof Error ? err.message : 'Erro desconhecido. Olhe o console do navegador.',
      });
    } finally {
      setIsDownloading(false);
    }
  };

  if (activity.isLoading || submittedQuery.isLoading) {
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
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-primary mb-2">
          Capstone da Formação Focus
        </p>
        <h2 className="text-3xl font-bold flex items-center gap-3">
          <CalendarClock className="w-8 h-8 text-primary" />
          Planejamento dos 30 Dias
        </h2>
        <p className="text-muted-foreground mt-2 leading-relaxed">
          Um PDF personalizado que consolida o que você construiu nos <strong>3 dias da
          Formação Focus 2026</strong> (Tempo + Liderança, Marca + Comercial, Finanças +
          Cultura + Saúde) em um plano de execução para os próximos 30 dias.
        </p>
      </div>

      <div className="rounded-xl border border-border/60 bg-card overflow-hidden">
        {/* Admin version switcher */}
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

        {/* Ready state */}
        {current && (
          <div className="px-8 py-8 space-y-6">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              <p className="text-sm font-semibold">Seu Planejamento dos 30 Dias está pronto.</p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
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
              {/* BRL-352: card de KPIs removido (kpis saiu do output). */}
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
              disabled={activity.isSubmitting}
            />
          </div>
        )}

        {/* Locked state */}
        {!current && !isUnlocked && (
          <div className="px-8 py-8 space-y-5">
            <div className="flex items-start gap-3">
              <Lock className="w-6 h-6 text-muted-foreground mt-0.5 shrink-0" />
              <div>
                <p className="text-base font-semibold">
                  Planejamento travado — ainda falta concluir algumas atividades
                </p>
                <p className="text-sm text-muted-foreground leading-relaxed mt-1">
                  Para gerar seu Planejamento personalizado, conclua as <strong>{SALUS_PLANEJAMENTO_SOURCE_COUNT} atividades
                  Aplique-Agora dos 3 dias</strong>. O Pulso precisa desses dados para montar
                  um documento fiel ao que você construiu na formação.
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-muted/20 px-4 py-3">
              <div className="flex items-center justify-between gap-3 mb-2">
                <p className="text-sm font-bold uppercase tracking-widest text-muted-foreground">
                  Progresso
                </p>
                <p className="text-sm font-semibold tabular-nums">
                  {doneCount} / {SALUS_PLANEJAMENTO_SOURCE_COUNT}
                </p>
              </div>
              <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full bg-primary transition-all"
                  style={{ width: `${(doneCount / SALUS_PLANEJAMENTO_SOURCE_COUNT) * 100}%` }}
                />
              </div>
            </div>

            <div>
              <p className="text-sm font-bold uppercase tracking-widest text-muted-foreground mb-2">
                Atividades pendentes ({missingKeys.length})
              </p>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {missingKeys.slice(0, 20).map((key) => {
                  const day = SALUS_PLANEJAMENTO_SOURCE_DAY[key];
                  const label = labelFor(key);
                  const nav = activityNav[key];
                  return (
                    <li key={key}>
                      <button
                        type="button"
                        onClick={() => nav && navigate(`/pulso/dia/${nav.day}/bloco/${nav.blocoId}`)}
                        disabled={!nav}
                        className="w-full text-left rounded-md border border-border bg-background px-3 py-2 transition-colors hover:border-primary/50 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-default disabled:hover:border-border disabled:hover:bg-background"
                      >
                        <p className="text-sm font-semibold truncate">{label}</p>
                        <p className="text-sm text-muted-foreground">Dia {day}</p>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {missingKeys.length > 20 && (
                <p className="text-sm text-muted-foreground mt-2">
                  …e mais {missingKeys.length - 20} atividade(s).
                </p>
              )}
            </div>
          </div>
        )}

        {/* Unlocked, no submission yet */}
        {!current && isUnlocked && (
          <div className="px-8 py-8 space-y-6">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="w-6 h-6 text-emerald-600 mt-0.5 shrink-0" />
              <div>
                <p className="text-base font-semibold">
                  Você concluiu as {SALUS_PLANEJAMENTO_SOURCE_COUNT} atividades da Formação Focus.
                </p>
                <p className="text-sm text-muted-foreground leading-relaxed mt-1">
                  O Pulso vai consolidar seu perfil + as suas submissões dos 3 dias em um
                  PDF executivo dos 30 dias. Inclui diagnóstico cruzado, marca em 1 página,
                  3 prioridades, cronograma semana-a-semana, KPIs, liderança e sucessão,
                  cultura, saúde do empresário, finanças, JTBD, riscos e próximo ciclo.
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-muted/20 px-4 py-3">
              <p className="text-sm text-muted-foreground leading-relaxed">
                <FileDown className="w-4 h-4 inline -mt-0.5 mr-1.5" />
                A geração leva cerca de 1 minuto. Ao final, você terá um PDF pronto para
                compartilhar com seu time e executar nos próximos 30 dias.
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-border/60">
              <Button onClick={handleGenerate} disabled={activity.isSubmitting} className="gap-2" size="lg">
                {activity.isSubmitting ? (
                  <><Loader2 className="w-4 h-4 animate-spin" />Consolidando seu Planejamento…</>
                ) : (
                  <><Sparkles className="w-4 h-4" />Gerar meu Planejamento dos 30 Dias</>
                )}
              </Button>
            </div>
            {activity.error && (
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

export default SalusPlanejamentoPanel;
