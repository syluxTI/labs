import { useState } from 'react';
import { AlertCircle, ArrowRight, Loader2, Save, UserCog } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { useAuthContext } from '@/contexts/AuthContext';
import { maestroClient } from '@/integrations/supabase/maestro-client';
import { ONBOARDING_ACTIVITY_KEY } from '@/hooks/maestro/useMustCompleteSetup';
import type { MissingPrereq } from '@/hooks/maestro/useActivitySubmission';

// A antiga /maestro/editar-dados foi aposentada (13/07): dores/expectativas
// são respondidas na atividade de onboarding; empresa/produto são editados em
// Meus negócios (pagos). O CTA aponta para o onboarding por ser acessível a
// todas as coortes.
const PROFILE_PAGE_PATH = '/maestro/onboarding';

const CAMPOS_LONGOS = new Set(['dores', 'publico']);

const CHAVES_DO_INPUT: Record<string, string[]> = {
  dores: ['main_pain_points', 'dores'],
  empresa: ['empresa'],
  publico: ['publico'],
  produto: ['produto'],
  nicho: ['nicho'],
  ticket_medio: ['ticket_medio'],
};

export function MissingPrereqsPanel({
  message,
  prereqs,
}: {
  message: string;
  prereqs: MissingPrereq[];
  // The remaining props are kept for backwards-compat with activity components
  // that still pass them; they're now ignored. The panel no longer renders
  // inline inputs — every missing field has a navigate CTA.
  inlineValues?: Record<string, string>;
  onInlineChange?: (field: string, value: string) => void;
  onRetry?: () => void;
  isSubmitting?: boolean;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuthContext();
  const [valores, setValores] = useState<Record<string, string>>({});
  const [salvando, setSalvando] = useState(false);

  const activitySources = prereqs.filter(
    (p): p is MissingPrereq & { source: { kind: 'activity'; activity_key: string; label: string; path: string } } =>
      p.source?.kind === 'activity',
  );
  const profileSources = prereqs.filter((p) => p.source?.kind === 'profile' || !p.source);

  const preenchidos = profileSources.filter((p) => (valores[p.field] ?? '').trim().length > 0);
  const podeSalvar = preenchidos.length === profileSources.length && !salvando;

  const salvarPerfil = async () => {
    if (!user || !podeSalvar) return;
    setSalvando(true);

    const { data: ultimo } = await maestroClient
      .from('activity_submissions')
      .select('input')
      .eq('user_id', user.id)
      .eq('activity_key', ONBOARDING_ACTIVITY_KEY)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const input: Record<string, unknown> = {
      ...(((ultimo as { input?: unknown } | null)?.input as Record<string, unknown> | null) ?? {}),
    };
    for (const p of preenchidos) {
      const valor = valores[p.field].trim();
      for (const chave of CHAVES_DO_INPUT[p.field] ?? [p.field]) input[chave] = valor;
    }

    const { error } = await maestroClient.from('activity_submissions').insert({
      user_id: user.id,
      activity_key: ONBOARDING_ACTIVITY_KEY,
      day: 0,
      bloco_id: 0,
      input,
      output: {},
    } as never);
    setSalvando(false);

    if (error) {
      toast({
        title: 'Não foi possível salvar seu cadastro',
        description: 'Tente novamente em instantes ou complete pelo cadastro completo.',
        variant: 'destructive',
      });
      return;
    }

    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['maestro-profile-context'] }),
      queryClient.invalidateQueries({ queryKey: ['maestro-onboarding-latest'] }),
      queryClient.invalidateQueries({ queryKey: ['maestro-onboarding-status'] }),
      queryClient.invalidateQueries({ queryKey: ['maestro-completed-activities'] }),
    ]);
    toast({ title: 'Cadastro atualizado!', description: 'Agora é só enviar a atividade.' });
  };

  return (
    <div className="rounded-lg border border-destructive/40 bg-destructive/5 px-4 py-4 space-y-3">
      <div className="flex items-start gap-2">
        <AlertCircle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
        <p className="text-sm text-foreground leading-relaxed">{message}</p>
      </div>

      {(activitySources.length > 0 || profileSources.length > 0) && (
        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
            {activitySources.length + (profileSources.length > 0 ? 1 : 0) > 1 ? 'Pré-requisitos' : 'Pré-requisito'}
          </p>

          {profileSources.length > 0 && (
            <div className="rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 space-y-3">
              <div className="flex items-start gap-3">
                <UserCog className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">
                    Complete <span className="text-primary">seu cadastro</span> aqui mesmo
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Falta{profileSources.length > 1 ? 'm' : ''}:{' '}
                    {profileSources.map((p) => p.label.toLowerCase()).join(', ')}
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {profileSources.map((p) => {
                  const id = `prereq-${p.field}`;
                  const valor = valores[p.field] ?? '';
                  const onChange = (v: string) => setValores((s) => ({ ...s, [p.field]: v }));
                  return (
                    <div key={p.field} className="space-y-1">
                      <label htmlFor={id} className="text-sm font-medium text-foreground">
                        {p.label}
                      </label>
                      {CAMPOS_LONGOS.has(p.field) ? (
                        <Textarea
                          id={id}
                          value={valor}
                          onChange={(e) => onChange(e.target.value)}
                          placeholder={p.placeholder}
                          rows={3}
                          maxLength={4000}
                          disabled={salvando}
                        />
                      ) : (
                        <Input
                          id={id}
                          type={p.field === 'ticket_medio' ? 'number' : 'text'}
                          inputMode={p.field === 'ticket_medio' ? 'decimal' : undefined}
                          min={p.field === 'ticket_medio' ? 0 : undefined}
                          value={valor}
                          onChange={(e) => onChange(e.target.value)}
                          placeholder={p.placeholder}
                          maxLength={400}
                          disabled={salvando}
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => navigate(PROFILE_PAGE_PATH, { state: { voltarPara: location.pathname } })}
                  className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground underline underline-offset-2"
                >
                  Abrir o cadastro completo
                  <ArrowRight className="w-3 h-3" />
                </button>
                <Button type="button" size="sm" className="gap-2" disabled={!podeSalvar} onClick={salvarPerfil}>
                  {salvando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  {salvando ? 'Salvando…' : 'Salvar e continuar'}
                </Button>
              </div>
            </div>
          )}

          {activitySources.map((p) => (
            <button
              key={p.field}
              type="button"
              onClick={() => navigate(p.source.path)}
              className="group w-full flex items-center justify-between gap-3 rounded-lg border border-primary/30 bg-primary/5 hover:bg-primary/10 hover:border-primary/50 px-4 py-3 text-left transition-colors"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground">
                  Complete <span className="text-primary">{p.source.label}</span>
                </p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Necessário para preencher: {p.label.toLowerCase()}
                </p>
              </div>
              <ArrowRight className="w-4 h-4 text-primary shrink-0 transition-transform group-hover:translate-x-0.5" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
