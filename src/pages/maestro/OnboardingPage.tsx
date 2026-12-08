import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, CheckCircle2, Compass, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { useAuthContext } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { maestroClient } from '@/integrations/supabase/maestro-client';
import { ONBOARDING_ACTIVITY_KEY } from '@/hooks/maestro/useMustCompleteSetup';
import { useProgramState } from '@/hooks/maestro/useProgramState';
import { useMaestroProgram } from '@/hooks/maestro/useMaestroProgram';
import { maestroProgram } from '@/data/maestro/program';

// Atividade obrigatória de onboarding do Maestro (BRL-223, 13/07). Substitui
// o cadastro da antiga /maestro/editar-dados: as duas perguntas que eram
// colunas (maestro_expectations em shared.companies, main_pain_points no
// cadastro) viram respostas armazenadas em maestro.activity_submissions com
// a chave 'onboarding-maestro' (day/bloco 0 = fora da estrutura do programa).
//
// O gate de setup do usuário pago (useMustCompleteSetup, dono da constante
// ONBOARDING_ACTIVITY_KEY) tranca o Maestro nesta página até existir uma
// submissão. Reenvios são permitidos — cada um vira uma nova submissão e a
// mais recente vale (mesma semântica das demais atividades).
interface OnboardingInput {
  maestro_expectations?: string;
  main_pain_points?: string;
}

// Validação live com IA (mesmo padrão do MaestroEnrollment): cada campo é
// checado no blur pela edge function correspondente (fail-open — indisponível
// não bloqueia), e revalidado no salvar quando ainda não está 'valid'. Impede
// respostas de lixo/placeholder de completarem o onboarding.
type FieldValidation = { state: 'idle' | 'checking' | 'valid' | 'invalid'; message?: string };

function useLiveFieldValidation(functionName: string) {
  const [validation, setValidation] = useState<FieldValidation>({ state: 'idle' });
  const lastCheckedRef = useRef<string>('');

  const validate = useCallback(
    async (raw: string): Promise<{ valid: boolean; message?: string }> => {
      const value = raw.trim();
      if (!value) {
        lastCheckedRef.current = '';
        setValidation({ state: 'idle' });
        return { valid: false, message: 'Campo vazio.' };
      }
      setValidation({ state: 'checking' });
      lastCheckedRef.current = value;
      try {
        const { data, error } = await supabase.functions.invoke(functionName, {
          body: { value },
        });
        // O usuário editou enquanto a checagem voava — resultado obsoleto.
        if (lastCheckedRef.current !== value) return { valid: true };
        if (error) {
          setValidation({ state: 'idle' });
          return { valid: true };
        }
        const isValid = data?.valid !== false;
        const message = typeof data?.reason === 'string' ? data.reason : undefined;
        setValidation({ state: isValid ? 'valid' : 'invalid', message });
        return { valid: isValid, message };
      } catch {
        setValidation({ state: 'idle' });
        return { valid: true };
      }
    },
    [functionName],
  );

  const reset = useCallback(() => {
    lastCheckedRef.current = '';
    setValidation({ state: 'idle' });
  }, []);

  return { validation, validate, reset };
}

function ValidationFeedback({ validation }: { validation: FieldValidation }) {
  if (validation.state === 'checking') {
    return (
      <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Verificando…
      </p>
    );
  }
  if (validation.state === 'invalid' && validation.message) {
    return <p className="text-sm text-destructive">{validation.message}</p>;
  }
  if (validation.state === 'valid') {
    // Verde explícito: no maestro-theme a cor primary é avermelhada, o que
    // faria o feedback positivo parecer erro.
    return (
      <p className="flex items-center gap-1.5 text-sm text-emerald-500">
        <CheckCircle2 className="h-4 w-4" /> Tudo certo!
      </p>
    );
  }
  return null;
}

function rotaDaPosicao(pos: number): string | null {
  let offset = 0;
  for (const d of maestroProgram) {
    if (pos <= offset + d.modules.length) {
      return `/maestro/dia/${d.day}/bloco/${pos - offset}`;
    }
    offset += d.modules.length;
  }
  return null;
}

export default function OnboardingPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuthContext();
  const { unlockedModules } = useProgramState();
  const programa = useMaestroProgram();

  const [expectations, setExpectations] = useState('');
  const [painPoints, setPainPoints] = useState('');
  const [saving, setSaving] = useState(false);
  const [concluido, setConcluido] = useState(false);

  const proximaEtapa = useMemo(() => {
    const voltarPara = (location.state as { voltarPara?: string } | null)?.voltarPara;
    const origem = voltarPara?.match(/\/maestro\/dia\/(\d+)\/bloco\/(\d+)/);
    if (origem) {
      const diaAtual = Number(origem[1]);
      const blocoAtual = Number(origem[2]);
      const indiceDia = programa.findIndex((d) => d.day === diaAtual);
      const dia = programa[indiceDia];
      const indiceBloco = dia?.blocos.findIndex((b) => b.id === blocoAtual) ?? -1;
      const proximoNoDia = indiceBloco >= 0 ? dia.blocos[indiceBloco + 1] : undefined;
      if (proximoNoDia) {
        return {
          label: 'Ir para a próxima atividade',
          to: `/maestro/dia/${dia.day}/bloco/${proximoNoDia.id}`,
        };
      }
      const proximoDia = programa.slice(indiceDia + 1).find((d) => d.blocos.length > 0);
      if (proximoDia) {
        return {
          label: 'Ir para o próximo módulo',
          to: `/maestro/dia/${proximoDia.day}/bloco/${proximoDia.blocos[0].id}`,
        };
      }
      return { label: 'Ir para o painel', to: '/maestro' };
    }
    const posicoes = [...unlockedModules].sort((a, b) => a - b);
    const rota = posicoes.length > 0 ? rotaDaPosicao(posicoes[posicoes.length - 1]) : null;
    if (rota) return { label: 'Ir para a próxima atividade', to: rota };
    return { label: 'Ir para o painel', to: '/maestro' };
  }, [location.state, unlockedModules, programa]);

  const expectationsCheck = useLiveFieldValidation('maestro-validate-expectations');
  const painsCheck = useLiveFieldValidation('maestro-validate-pain-points');

  const latestQuery = useQuery({
    queryKey: ['maestro-onboarding-latest', user?.id],
    enabled: !!user,
    queryFn: async (): Promise<OnboardingInput | null> => {
      const { data, error } = await maestroClient
        .from('activity_submissions')
        .select('input')
        .eq('user_id', user!.id)
        .eq('activity_key', ONBOARDING_ACTIVITY_KEY)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return (data?.input as OnboardingInput | null) ?? null;
    },
  });

  // Pré-preenche com a resposta mais recente (inclusive a semeada pela
  // migração de dados a partir do cadastro antigo).
  useEffect(() => {
    if (latestQuery.data) {
      setExpectations(latestQuery.data.maestro_expectations ?? '');
      setPainPoints(latestQuery.data.main_pain_points ?? '');
    }
  }, [latestQuery.data]);

  const canSave =
    expectations.trim().length > 0 &&
    painPoints.trim().length > 0 &&
    expectationsCheck.validation.state !== 'invalid' &&
    painsCheck.validation.state !== 'invalid';

  const save = async () => {
    if (!user || !canSave) return;
    setSaving(true);

    // Revalida no salvar o que ainda não passou pela checagem (ex.: o usuário
    // clicou direto sem tirar o foco do campo). 'valid' não re-checa.
    const expectationsOk =
      expectationsCheck.validation.state === 'valid'
        ? { valid: true as const, message: undefined as string | undefined }
        : await expectationsCheck.validate(expectations);
    if (!expectationsOk.valid) {
      setSaving(false);
      toast({
        title: 'Revise sua expectativa',
        description:
          expectationsOk.message ?? 'Descreva o que você espera do Maestro de forma mais específica.',
        variant: 'destructive',
      });
      return;
    }
    const painsOk =
      painsCheck.validation.state === 'valid'
        ? { valid: true as const, message: undefined as string | undefined }
        : await painsCheck.validate(painPoints);
    if (!painsOk.valid) {
      setSaving(false);
      toast({
        title: 'Revise suas dores',
        description:
          painsOk.message ?? 'Descreva as dores do seu negócio de forma mais específica.',
        variant: 'destructive',
      });
      return;
    }

    const { error } = await maestroClient.from('activity_submissions').insert({
      user_id: user.id,
      activity_key: ONBOARDING_ACTIVITY_KEY,
      day: 0,
      bloco_id: 0,
      input: {
        maestro_expectations: expectations.trim(),
        main_pain_points: painPoints.trim(),
      },
      output: {},
    } as never);
    setSaving(false);

    const concluir = async (title: string, description: string) => {
      await queryClient.invalidateQueries({ queryKey: ['maestro-onboarding-status'] });
      await queryClient.invalidateQueries({ queryKey: ['maestro-onboarding-latest'] });
      await queryClient.invalidateQueries({ queryKey: ['maestro-completed-activities'] });
      setConcluido(true);
      toast({ title, description });
    };

    if (error) {
      const { count } = await maestroClient
        .from('activity_submissions')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('activity_key', ONBOARDING_ACTIVITY_KEY);
      if ((count ?? 0) > 0) {
        await concluir(
          'Onboarding concluído!',
          'Esta alteração não pôde ser registrada, mas suas respostas anteriores estão salvas.',
        );
        return;
      }
      toast({
        title: 'Não foi possível salvar',
        description: 'Tente novamente em instantes.',
        variant: 'destructive',
      });
      return;
    }

    await concluir('Onboarding concluído!', 'Bem-vindo ao Maestro.');
  };

  if (latestQuery.isLoading) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 px-4 py-10">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <div className="space-y-2">
        <div
          className={`flex items-center gap-2 ${concluido ? 'text-emerald-500' : 'text-primary'}`}
        >
          {concluido ? <CheckCircle2 className="h-5 w-5" /> : <Compass className="h-5 w-5" />}
          <p className="text-[11px] font-bold uppercase tracking-widest">
            {concluido ? 'Onboarding concluído' : 'Onboarding'}
          </p>
        </div>
        <h1 className="text-2xl font-bold text-foreground">
          {concluido ? 'Atividade concluída' : 'Antes de começar'}
        </h1>
        <p className="text-sm text-muted-foreground">
          {concluido
            ? 'Suas respostas estão salvas e já alimentam as atividades e a IA do Maestro. Siga para a próxima etapa.'
            : 'Duas perguntas rápidas — suas respostas alimentam as atividades e a IA do Maestro ao longo de todo o programa.'}
        </p>
      </div>

      {concluido && (
        <div className="flex flex-col gap-3 rounded-lg border border-emerald-500/40 bg-emerald-500/5 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
            <p className="text-sm text-foreground">
              Expectativas e dores registradas. Esta atividade está completa.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button type="button" variant="ghost" onClick={() => setConcluido(false)}>
              Editar respostas
            </Button>
            <Button type="button" className="gap-2" onClick={() => navigate(proximaEtapa.to)}>
              {proximaEtapa.label}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        <label htmlFor="onboarding-expectations" className="text-sm font-semibold text-foreground">
          O que você espera do Maestro?
        </label>
        <Textarea
          id="onboarding-expectations"
          value={expectations}
          onChange={(e) => {
            setExpectations(e.target.value);
            expectationsCheck.reset();
          }}
          onBlur={(e) => void expectationsCheck.validate(e.target.value)}
          placeholder="Ex.: estruturar meu marketing e aumentar as vendas do meu negócio…"
          rows={4}
          maxLength={4000}
          readOnly={concluido}
          className={concluido ? 'border-emerald-500/30 bg-muted/40' : undefined}
        />
        <ValidationFeedback validation={expectationsCheck.validation} />
      </div>

      <div className="space-y-2">
        <label htmlFor="onboarding-pains" className="text-sm font-semibold text-foreground">
          Quais são as principais dores do seu negócio hoje?
        </label>
        <Textarea
          id="onboarding-pains"
          value={painPoints}
          onChange={(e) => {
            setPainPoints(e.target.value);
            painsCheck.reset();
          }}
          onBlur={(e) => void painsCheck.validate(e.target.value)}
          placeholder="Ex.: dependo só de indicação, não tenho previsibilidade de receita…"
          rows={4}
          maxLength={4000}
          readOnly={concluido}
          className={concluido ? 'border-emerald-500/30 bg-muted/40' : undefined}
        />
        <ValidationFeedback validation={painsCheck.validation} />
      </div>

      {!concluido && (
        <Button type="button" className="gap-2" disabled={!canSave || saving} onClick={save}>
          {saving ? 'Salvando…' : 'Concluir onboarding'}
          <ArrowRight className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
}
