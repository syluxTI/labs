import { useEffect, useMemo, useState } from 'react';
import { Sparkles, Loader2, Check, Pencil, HeartPulse, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import {
  useActivityDefinition,
  useActivitySubmission,
  useSaveActivitySubmission,
} from '@/hooks/atlas/useAtlasActivity';
import { useAtlasRole } from '@/hooks/atlas/useAtlasRole';

const ACTIVITY_KEY = 'd3-b3-sindrome';

interface Sinal {
  key: string;
  label: string;
  options: readonly string[];
}

// Sinais com as opções de cada um. Mesma ordem visual do schema antigo.
const SINAIS: readonly Sinal[] = [
  { key: '1_insonia_cronica',                       label: '1. Insônia crônica',                      options: ['Sim', 'Não', 'Às vezes'] },
  { key: '2_ansiedade_generalizada',                label: '2. Ansiedade generalizada',               options: ['Sim', 'Não', 'Às vezes'] },
  { key: '3_hipertensao_medi_nos_ultimos_12_meses', label: '3. Hipertensão (medi nos últimos 12 meses?)', options: ['Sim', 'Não', 'Não medi'] },
  { key: '4_ganho_de_peso_5kg_em_12_meses',         label: '4. Ganho de peso > 5kg em 12 meses',      options: ['Sim', 'Não'] },
  { key: '5_isolamento_afetivo',                    label: '5. Isolamento afetivo',                   options: ['Sim', 'Não', 'Às vezes'] },
  { key: '6_queda_de_libido',                       label: '6. Queda de libido',                      options: ['Sim', 'Não', 'Prefiro não responder'] },
  { key: '7_pensamentos_circulares_de_catastrofe',  label: '7. Pensamentos circulares de catástrofe', options: ['Sim', 'Não', 'Às vezes'] },
];

const N_SINAIS = SINAIS.length;

type Answers = Record<string, string>;

function emptyAnswers(): Answers {
  return Object.fromEntries(SINAIS.map((s) => [s.key, ''])) as Answers;
}

function hydrate(fields: Record<string, unknown>): Answers {
  const out = emptyAnswers();
  for (const sinal of SINAIS) {
    const v = fields[sinal.key];
    if (typeof v === 'string' && sinal.options.includes(v)) {
      out[sinal.key] = v;
    }
  }
  return out;
}

export function SindromeActivity() {
  const { data: def, isLoading: defLoading } = useActivityDefinition(ACTIVITY_KEY);
  const { data: existing } = useActivitySubmission(ACTIVITY_KEY);
  const saveMutation = useSaveActivitySubmission();
  const { toast } = useToast();
  const { isAtlasAdmin } = useAtlasRole();

  const [answers, setAnswers] = useState<Answers>(emptyAnswers);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(true);

  useEffect(() => {
    if (!existing?.input) {
      setAnswers(emptyAnswers());
      setSavedAt(null);
      setIsEditing(true);
      return;
    }
    const inp = existing.input as { fields?: Record<string, unknown> };
    if (inp.fields && typeof inp.fields === 'object') {
      setAnswers(hydrate(inp.fields));
      setSavedAt(existing.created_at);
      setIsEditing(false);
    }
  }, [existing]);

  const totalSim = useMemo(
    () => SINAIS.reduce((acc, s) => (answers[s.key] === 'Sim' ? acc + 1 : acc), 0),
    [answers],
  );

  const respondidos = useMemo(
    () => SINAIS.reduce((acc, s) => (answers[s.key] ? acc + 1 : acc), 0),
    [answers],
  );

  const allAnswered = respondidos === N_SINAIS;
  const showTotal = respondidos > 0;
  const riscoAlto = totalSim >= 3;

  const select = (key: string, value: string) => {
    setAnswers((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    if (!def || !allAnswered) return;
    try {
      const sub = await saveMutation.mutateAsync({
        activityKey: def.activity_key,
        day: def.day,
        blocoId: def.bloco_id,
        input: {
          fields: {
            ...answers,
            // Mantém a chave 'total_de_sim' por compatibilidade com submissions
            // antigas e leitores downstream — agora calculada, não digitada.
            total_de_sim: totalSim,
          },
        },
      });
      setSavedAt(sub.created_at);
      setIsEditing(false);
      toast({ title: 'Auto-diagnóstico enviado ao Atlas.' });
    } catch (err) {
      toast({
        title: 'Erro ao enviar',
        description: err instanceof Error ? err.message : 'Tente novamente.',
        variant: 'destructive',
      });
    }
  };

  if (defLoading || !def) {
    return (
      <div className="p-5 animate-pulse">
        <div className="h-5 w-60 bg-muted rounded mb-3" />
        <div className="h-4 w-full bg-muted rounded" />
      </div>
    );
  }

  const submitted = !isEditing && Boolean(savedAt);

  return (
    <div className={`p-5 space-y-4 ${submitted ? 'bg-primary/5' : ''}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="text-base font-semibold text-foreground flex items-center gap-2">
            <HeartPulse className="w-4 h-4 text-primary" />
            {def.title}
          </h4>
          <p className="mt-2 text-sm text-foreground/85 leading-relaxed">
            Auto-diagnóstico · marque QUANTOS dos 7 sinais você apresenta nos últimos 90 dias.
            Implicação clínica: 3 ou + = procure cardiologista e psicólogo
            nos próximos 30 dias.
          </p>
        </div>
        {submitted && (
          <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-primary/15 border border-primary/40 px-3 py-1 text-sm font-semibold text-primary uppercase tracking-wide">
            <Check className="w-3.5 h-3.5" />
            Enviado
          </span>
        )}
      </div>

      {submitted && savedAt && (
        <div className="flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-sm text-primary">
          <Check className="w-4 h-4 shrink-0" />
          <span>
            Suas respostas foram enviadas ao Atlas em{' '}
            <span className="font-semibold">
              {new Date(savedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
            </span>
            .
          </span>
        </div>
      )}

      <div className="space-y-3">
        {SINAIS.map((sinal) => {
          const value = answers[sinal.key];
          return (
            <div key={sinal.key} className="space-y-1.5">
              <p className="text-sm font-medium text-foreground/85">{sinal.label}</p>
              <div className="flex flex-wrap gap-2">
                {sinal.options.map((opt) => {
                  const selected = value === opt;
                  const isSim = opt === 'Sim';
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => !submitted && select(sinal.key, opt)}
                      disabled={submitted || saveMutation.isPending}
                      className={[
                        'inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors',
                        selected
                          ? isSim
                            ? 'bg-destructive/15 border-destructive/60 text-destructive'
                            : 'bg-primary/15 border-primary/60 text-primary'
                          : 'bg-background border-border text-foreground/70 hover:border-foreground/40',
                        submitted ? 'cursor-default opacity-95' : '',
                      ].join(' ')}
                    >
                      <span
                        className={[
                          'inline-block w-2.5 h-2.5 rounded-full border',
                          selected
                            ? isSim
                              ? 'bg-destructive border-destructive'
                              : 'bg-primary border-primary'
                            : 'border-foreground/40',
                        ].join(' ')}
                      />
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Total computado automaticamente — aparece quando há ao menos 1 resposta */}
      {showTotal && (
        <div
          className={[
            'rounded-lg border-2 px-5 py-4 flex items-center gap-4',
            riscoAlto
              ? 'border-destructive/60 bg-destructive/10'
              : 'border-primary/50 bg-primary/[0.06]',
          ].join(' ')}
        >
          <div
            className={[
              'shrink-0 w-14 h-14 rounded-full border-2 grid place-items-center',
              riscoAlto
                ? 'border-destructive bg-destructive text-destructive-foreground'
                : 'border-primary bg-primary text-primary-foreground',
            ].join(' ')}
          >
            <span className="text-2xl font-black tabular-nums leading-none">{totalSim}</span>
          </div>
          <div className="flex-1 min-w-0">
            <p
              className={[
                'text-sm font-black uppercase tracking-widest',
                riscoAlto ? 'text-destructive' : 'text-primary',
              ].join(' ')}
            >
              Total de SIM
            </p>
            <p className="text-sm text-foreground/85 mt-0.5 leading-snug">
              {riscoAlto ? (
                <>
                  <span className="inline-flex items-center gap-1 font-semibold text-destructive">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Risco elevado.
                  </span>{' '}
                  3 ou mais sinais — procure cardiologista e psicólogo nos próximos 30 dias.
                </>
              ) : !allAnswered ? (
                <>Respondidos: {respondidos}/{N_SINAIS}. Continue marcando para o total final.</>
              ) : (
                <>Abaixo da faixa de alerta. Mantenha o autocuidado e revise em 90 dias.</>
              )}
            </p>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between gap-3 pt-1">
        <div className="text-sm text-muted-foreground">
          {savedAt && submitted ? (
            <span className="inline-flex items-center gap-1 text-primary">
              <Check className="w-3.5 h-3.5" />
              Enviado · {new Date(savedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
            </span>
          ) : allAnswered ? (
            <span>Pronto para enviar.</span>
          ) : (
            <span>
              {respondidos}/{N_SINAIS} sinais respondidos.
            </span>
          )}
        </div>
        {submitted ? (
          isAtlasAdmin && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsEditing(true)}
              className="gap-1.5"
            >
              <Pencil className="w-3.5 h-3.5" />
              Refazer
            </Button>
          )
        ) : (
          <Button
            onClick={handleSave}
            disabled={saveMutation.isPending || !allAnswered}
            size="sm"
            className="gap-1.5"
          >
            {saveMutation.isPending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            Enviar ao Atlas
          </Button>
        )}
      </div>
    </div>
  );
}
