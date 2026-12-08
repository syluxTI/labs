import { FileText, ArrowRight, Check, Circle, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { ScriptVendasActivity } from '@/components/maestro/activities/ScriptVendasActivity';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { maestroClient } from '@/integrations/supabase/maestro-client';
import { useAuthContext } from '@/contexts/AuthContext';

// Mirrors PROFILE_KEY_MAPPINGS.produto in supabase/functions/_shared/profile.ts.
// Keep in sync so the gate matches what the edge function accepts.
const PRODUTO_KEYS = ['produto', 'produto_principal', 'produto_servico'] as const;

function useHasProduto() {
  const { user } = useAuthContext();
  return useQuery({
    queryKey: ['maestro-has-produto', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await maestroClient
        .from('activity_submissions')
        .select('input')
        .eq('user_id', user!.id)
        .limit(100);
      if (error) throw error;
      for (const row of data ?? []) {
        const input = ((row as { input: Record<string, unknown> | null }).input ?? {}) as Record<string, unknown>;
        for (const key of PRODUTO_KEYS) {
          const v = input[key];
          if (typeof v === 'string' && v.trim().length > 0) return true;
          if (typeof v === 'number' && Number.isFinite(v) && v > 0) return true;
        }
      }
      return false;
    },
  });
}

export default function ScriptVendasPage() {
  const icp = useActivitySubmission('vendas-bloco-3-icp', { functionName: 'maestro-activity-vendas-icp' });
  const produto = useHasProduto();

  const isLoading = icp.isLoading || produto.isLoading;
  const hasIcp = !!icp.latest;
  const hasProduto = !!produto.data;
  const ready = hasIcp && hasProduto;

  return (
    <div className="max-w-[88rem] mx-auto pb-16">
      <header className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary/10 via-card to-card border border-border/60 px-6 md:px-12 pt-10 md:pt-14 pb-10 md:pb-14 mb-10">
        <span
          aria-hidden="true"
          className="select-none pointer-events-none absolute -top-8 -right-6 md:-right-4 text-[10rem] md:text-[16rem] leading-none font-black tracking-tighter text-primary/[0.07]"
        >
          SV
        </span>
        <p className="relative flex items-center gap-2 text-sm font-bold uppercase tracking-[0.25em] text-primary">
          <FileText className="w-3.5 h-3.5" />
          Ferramenta
        </p>
        <h1 className="relative mt-5 text-3xl md:text-5xl font-black tracking-tight text-foreground leading-[1.05]">
          Script de Vendas
        </h1>
        <p className="relative mt-3 text-base md:text-lg text-muted-foreground leading-relaxed max-w-3xl">
          Informe produto, ICP e canal. O Maestro gera um script completo em 5 etapas
          (abertura → diagnóstico → apresentação → objeções → fechamento) + respostas
          prontas para as objeções mais comuns. Se você já rodou o Perfil de Cliente
          Ideal (ICP), ele é carregado automaticamente.
        </p>
      </header>

      {isLoading ? (
        <div className="rounded-xl border border-border/60 bg-card px-6 py-12">
          <div className="h-5 w-60 bg-muted rounded animate-pulse" />
        </div>
      ) : ready ? (
        <ScriptVendasActivity />
      ) : (
        <PrereqGate hasIcp={hasIcp} hasProduto={hasProduto} />
      )}
    </div>
  );
}

function PrereqGate({ hasIcp, hasProduto }: { hasIcp: boolean; hasProduto: boolean }) {
  return (
    <div className="rounded-xl border border-border/60 bg-card px-6 py-10 md:px-10 md:py-12">
      <div className="max-w-2xl mx-auto">
        <h2 className="text-2xl md:text-3xl font-bold text-foreground mb-3 text-center">
          Complete os requisitos antes de gerar o script
        </h2>
        <p className="text-base text-muted-foreground text-center mb-8 leading-relaxed">
          O Maestro precisa conhecer seu ICP e seu produto para montar o script de vendas
          com precisão. Rode os itens abaixo e volte aqui em seguida.
        </p>

        <div className="space-y-3">
          <PrereqRow
            done={hasIcp}
            title="Perfil de Cliente Ideal (ICP)"
            description="Define segmento, faixa de faturamento, dor principal, gatilho e decisor — o que o script usa como base."
            ctaLabel="Abrir atividade de ICP"
            to="/maestro/dia/4/bloco/3"
            Icon={FileText}
          />
          <PrereqRow
            done={hasProduto}
            title="Produto ou serviço cadastrado"
            description="O Maestro pega o produto do histórico de atividades. Rode o Perfil do Vendedor Ideal para registrá-lo rapidamente."
            ctaLabel="Abrir Perfil do Vendedor Ideal"
            to="/maestro/vendedor-ideal"
            Icon={Users}
          />
        </div>
      </div>
    </div>
  );
}

function PrereqRow({
  done,
  title,
  description,
  ctaLabel,
  to,
  Icon,
}: {
  done: boolean;
  title: string;
  description: string;
  ctaLabel: string;
  to: string;
  Icon: typeof FileText;
}) {
  return (
    <div
      className={`rounded-lg border px-4 py-4 md:px-5 md:py-5 flex flex-col md:flex-row md:items-center gap-4 ${
        done ? 'border-primary/30 bg-primary/5' : 'border-border bg-background'
      }`}
    >
      <div className="flex items-start gap-3 flex-1 min-w-0">
        <div
          className={`mt-0.5 flex items-center justify-center w-6 h-6 rounded-full shrink-0 ${
            done ? 'bg-primary text-primary-foreground' : 'border border-border text-muted-foreground'
          }`}
        >
          {done ? <Check className="w-3.5 h-3.5" /> : <Circle className="w-2.5 h-2.5" />}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <Icon className="w-4 h-4 text-primary shrink-0" />
            <h3 className="text-base font-semibold text-foreground truncate">{title}</h3>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed">{description}</p>
        </div>
      </div>
      {!done && (
        <Button asChild variant="default" size="sm" className="gap-2 shrink-0">
          <Link to={to}>
            {ctaLabel}
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </Button>
      )}
    </div>
  );
}
