import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Download, FileDown, Loader2, Lock, RefreshCw, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuthContext } from '@/contexts/AuthContext';
import { useSalusRole } from '@/hooks/salus/useSalusRole';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { downloadPdf } from '@/components/core/pdf/pdf-base';
import { DayOutputPdf } from './DayOutputPdf';
import { SALUS_DIA_OUTPUT_ACTIVITY_KEY, getDayApliqueKeys } from '@/lib/salus/dia-output-sources';
import type { SalusDiaOutput } from '@/integrations/supabase/salus-types';

function sanitizeFilename(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9-_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase() || 'salus-doc';
}

interface DayOutputPanelProps {
  day: number;
  dayTitle: string;
}

interface ApliqueSubmissionRow {
  activity_key: string;
}

interface SentinelRow {
  id: string;
  output: SalusDiaOutput;
  created_at: string;
  model: string | null;
}

export function DayOutputPanel({ day, dayTitle }: DayOutputPanelProps) {
  const { user } = useAuthContext();
  const { isSalusAdmin } = useSalusRole();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isDownloading, setIsDownloading] = useState(false);

  const registry = getDayApliqueKeys(day);

  // Day 2 activities are Maestro embeds — their submissions land in the
  // maestro schema. Days 1 and 3 land in salus.
  const sourceSchema: 'salus' | 'maestro' = day === 2 ? 'maestro' : 'salus';

  // 1) Aplique submissions for this day (count + which ones are saved).
  const submissionsQuery = useQuery({
    queryKey: ['salus-day-aplique-submissions', user?.id, day, sourceSchema],
    enabled: !!user && registry.length > 0,
    queryFn: async (): Promise<ApliqueSubmissionRow[]> => {
      // Day-filter only applies to salus submissions (maestro activities
      // carry their own day numbering — e.g. mkt-bloco-8-cac-ltv has
      // day=3 in maestro, but lives in Pulso Day 2).
      const base = supabase
        .schema(sourceSchema)
        .from('activity_submissions')
        .select('activity_key')
        .eq('user_id', user!.id)
        .in('activity_key', registry);
      const { data, error } = sourceSchema === 'salus'
        ? await base.eq('day', day)
        : await base;
      if (error) throw error;
      return (data ?? []) as ApliqueSubmissionRow[];
    },
  });

  // 2) Sentinel row(s) for this day — most recent wins.
  const sentinelQuery = useQuery({
    queryKey: ['salus-day-output', user?.id, day],
    enabled: !!user,
    queryFn: async (): Promise<SentinelRow | null> => {
      const { data, error } = await supabase
        .schema('salus')
        .from('activity_submissions')
        .select('id, output, created_at, model')
        .eq('user_id', user!.id)
        .eq('day', day)
        .eq('activity_key', SALUS_DIA_OUTPUT_ACTIVITY_KEY)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return (data as SentinelRow | null) ?? null;
    },
  });

  // Synchronous generation: the edge function splits the AI work across
  // two parallel Anthropic calls (framing + recaps) and returns the
  // assembled document in ~40-50s, well inside the 150s gateway window.
  const generate = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke('salus-dia-output', {
        body: { day },
      });
      if (error) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const ctx = (error as any)?.context;
        const message = typeof ctx?.message === 'string'
          ? ctx.message
          : error.message ?? 'Falha ao gerar documento.';
        throw new Error(message);
      }
      return data as { pdf_ready: true; output: SalusDiaOutput; submission_id: string };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['salus-day-output', user?.id, day] });
      toast({ title: 'Documento gerado com sucesso.' });
    },
    onError: (err: Error) => {
      toast({
        variant: 'destructive',
        title: 'Não foi possível gerar o documento',
        description: err.message ?? 'Tente novamente.',
      });
    },
  });

  if (registry.length === 0) return null;

  const isGenerating = generate.isPending;
  const submittedKeys = new Set((submissionsQuery.data ?? []).map((s) => s.activity_key));
  const submittedCount = submittedKeys.size;
  const totalCount = registry.length;
  // We used to block the whole panel on `submissionsQuery.isLoading ||
  // sentinelQuery.isLoading`, but in React Query v5 that occasionally stays
  // true after a tab switch (the query key changes day, the old observer is
  // unmounted before the new one settles). The panel renders optimistically
  // instead — counters just read 0 until data lands.
  const isComplete = totalCount > 0 && submittedCount === totalCount;
  const sentinel = sentinelQuery.data;

  const handleDownload = async () => {
    if (!sentinel) return;
    setIsDownloading(true);
    try {
      const empresaSlug = sanitizeFilename(sentinel.output.empresa?.nome ?? 'salus');
      const filename = `salus-doc-d${day}-${empresaSlug}.pdf`;
      await downloadPdf(<DayOutputPdf data={sentinel.output} />, filename);
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Falha ao baixar PDF',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      });
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div className="rounded-2xl border border-primary/30 bg-card/60 overflow-hidden">
      <div className="px-6 py-5 border-b border-border/60 bg-gradient-to-r from-primary/10 via-transparent to-transparent">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
              Documento do Dia {day}
            </p>
            <h3 className="mt-1 text-xl font-bold text-foreground leading-tight">
              {dayTitle}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground max-w-3xl">
              Documento consolidado do dia inteiro — síntese dos blocos, validação,
              gaps, 3 prioridades e plano de 30 dias dividido em 4 semanas com
              entregáveis priorizados.
            </p>
          </div>
          <div className="shrink-0">
            <span className={
              `inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                isComplete
                  ? 'bg-primary/20 text-primary'
                  : 'bg-muted text-muted-foreground'
              }`
            }>
              {isComplete ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              {submittedCount} de {totalCount} atividades
            </span>
          </div>
        </div>
      </div>

      <div className="px-6 py-5 space-y-4">
        {sentinel && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Button onClick={handleDownload} disabled={isDownloading} className="gap-2">
                {isDownloading ? (
                  <><Loader2 className="w-4 h-4 animate-spin" /> Preparando PDF…</>
                ) : (
                  <><Download className="w-4 h-4" /> Baixar documento</>
                )}
              </Button>
              {isSalusAdmin && (
                <Button
                  variant="outline"
                  onClick={() => generate.mutate()}
                  disabled={!isComplete || isGenerating}
                  className="gap-2"
                >
                  {isGenerating ? (
                    <><Loader2 className="w-4 h-4 animate-spin" /> Gerando…</>
                  ) : (
                    <><RefreshCw className="w-4 h-4" /> Refazer</>
                  )}
                </Button>
              )}
            </div>
          </div>
        )}

        {!sentinel && isComplete && (
          <div className="space-y-3">
            {!isGenerating && (
              <p className="text-sm text-muted-foreground">
                Todas as atividades do Dia {day} estão concluídas. Clique abaixo
                para gerar um documento PDF consolidando o dia inteiro com 3
                prioridades e plano de 30 dias dividido em 4 semanas.
              </p>
            )}
            <Button onClick={() => generate.mutate()} disabled={isGenerating} className="gap-2">
              {isGenerating ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> Gerando documento…</>
              ) : (
                <><Sparkles className="w-4 h-4" /> Gerar documento do Dia {day}</>
              )}
            </Button>
          </div>
        )}

        {!isComplete && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Conclua todas as {totalCount} atividades Aplique-Agora deste dia
              para gerar o documento. Você já enviou {submittedCount} de {totalCount}.
            </p>
            <Button disabled className="gap-2 cursor-not-allowed opacity-60">
              <FileDown className="w-4 h-4" /> Gerar documento do Dia {day}
            </Button>
          </div>
        )}
      </div>

    </div>
  );
}

export default DayOutputPanel;
