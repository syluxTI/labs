import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Loader2, Sparkles, RefreshCw, Download } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useAuthContext } from '@/contexts/AuthContext';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { downloadPdf } from '@/components/core/pdf/pdf-base';
import { SalusBlocoPdf, type SalusBlocoOutput } from './SalusBlocoPdf';
import salusLogo2 from '@/assets/pulso-principal-dark-theme.png';

type BlocoOutput = Partial<SalusBlocoOutput>;

interface SalusBlocoDocCTAProps {
  day: number;
  blocoId: number;
}

function slugify(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
}

export function SalusBlocoDocCTA({ day, blocoId }: SalusBlocoDocCTAProps) {
  const { user } = useAuthContext();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [running, setRunning] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const { data: existing } = useQuery({
    queryKey: ['salus-bloco-output', day, blocoId, user?.id],
    enabled: !!user,
    queryFn: async (): Promise<{ output: BlocoOutput; created_at: string } | null> => {
      if (!user) return null;
      const { data, error } = await supabase
        .schema('salus' as never)
        .from('activity_submissions' as never)
        .select('output, created_at')
        .eq('user_id', user.id)
        .eq('activity_key', 'salus-bloco-output')
        .eq('day', day)
        .eq('bloco_id', blocoId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return (data as { output: BlocoOutput; created_at: string } | null) ?? null;
    },
    staleTime: 30 * 1000,
  });

  const handleRun = async () => {
    setRunning(true);
    try {
      const { data, error } = await supabase.functions.invoke('salus-bloco-output', {
        body: { day, bloco_id: blocoId },
      });
      if (error) {
        const detail = (error as { context?: { body?: unknown } }).context?.body;
        let parsed: { error?: string; message?: string; missing?: string[] } | null = null;
        if (typeof detail === 'string') {
          try { parsed = JSON.parse(detail); } catch { /* ignore */ }
        }
        if (parsed?.error === 'incomplete') {
          toast({
            title: 'Faltam atividades preenchidas',
            description: `Conclua os apliques do bloco antes de gerar o documento. Pendentes: ${(parsed.missing ?? []).length}`,
            variant: 'destructive',
          });
          return;
        }
        throw error;
      }
      await queryClient.invalidateQueries({ queryKey: ['salus-bloco-output', day, blocoId, user?.id] });
      toast({
        title: 'Documento gerado',
        description: 'Pronto para baixar o PDF.',
      });
    } catch (err) {
      toast({
        title: 'Erro ao gerar documento',
        description: err instanceof Error ? err.message : 'Tente novamente em alguns segundos.',
        variant: 'destructive',
      });
    } finally {
      setRunning(false);
    }
  };

  const doc = existing?.output;
  const generatedAt = existing?.created_at;

  const handleDownload = async () => {
    if (!doc) return;
    setDownloading(true);
    try {
      const fullDoc: SalusBlocoOutput = {
        pdf_ready: true,
        empresa: {
          nome: doc.empresa?.nome ?? '(empresa)',
          segmento: doc.empresa?.segmento ?? null,
          empresario: doc.empresa?.empresario ?? null,
          produto: doc.empresa?.produto ?? null,
          anos_mercado: doc.empresa?.anos_mercado ?? null,
          funcionarios: doc.empresa?.funcionarios ?? null,
          dores: doc.empresa?.dores ?? null,
        },
        bloco: {
          titulo: doc.bloco?.titulo ?? `Bloco ${blocoId}`,
          dia: doc.bloco?.dia ?? day,
          ordem: doc.bloco?.ordem ?? blocoId,
        },
        resumo: doc.resumo ?? '',
        atividades: doc.atividades ?? [],
        validacao: doc.validacao,
        gaps: doc.gaps,
        recomendacoes_30d: doc.recomendacoes_30d,
        aplicacao_pratica: doc.aplicacao_pratica ?? '',
        proximos_passos: doc.proximos_passos ?? '',
      };
      const filename = `salus-d${day}-b${blocoId}-${slugify(fullDoc.bloco.titulo) || 'bloco'}.pdf`;
      await downloadPdf(<SalusBlocoPdf data={fullDoc} />, filename);
    } catch (err) {
      toast({
        title: 'Erro ao baixar PDF',
        description: err instanceof Error ? err.message : 'Tente novamente.',
        variant: 'destructive',
      });
    } finally {
      setDownloading(false);
    }
  };

  return (
    <section className="relative rounded-2xl border-2 border-primary bg-card overflow-hidden">
      <div className="flex items-center gap-3 px-4 py-2 bg-primary text-primary-foreground">
        <img src={salusLogo2} alt="Pulso" className="h-5 w-auto" draggable={false} />
        <span className="text-xs font-bold uppercase tracking-[0.2em]">
          Documento do bloco
        </span>
      </div>

      <div className="p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-foreground">
            PDF consolidado deste bloco
          </h3>
          {generatedAt ? (
            <p className="text-xs text-muted-foreground mt-1">
              Última geração:{' '}
              {new Date(generatedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
            </p>
          ) : (
            <p className="text-xs text-muted-foreground mt-1">
              Gere o documento quando todos os apliques deste bloco estiverem preenchidos.
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          {doc && (
            <Button
              variant="outline"
              onClick={handleDownload}
              disabled={downloading}
              className="gap-2"
            >
              {downloading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              Baixar PDF
            </Button>
          )}
          <Button onClick={handleRun} disabled={running} className="gap-2">
            {running ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : doc ? (
              <RefreshCw className="w-4 h-4" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            {doc ? 'Regenerar' : 'Gerar documento'}
          </Button>
        </div>
      </div>
    </section>
  );
}
