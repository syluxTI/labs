import { useMemo, useState } from 'react';
import { Sparkles, Loader2, Layers, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type {
  CincoFormasInput,
  CincoFormasOutput,
  DiferenciacaoForma,
  DiferenciacaoStrength,
} from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'bloco-4-cinco-formas';

interface FormaMeta {
  key: DiferenciacaoForma;
  label: string;
  tagline: string;
  placeholder: string;
}

const FORMAS: FormaMeta[] = [
  { key: 'produto',     label: 'Produto',     tagline: 'Características, qualidade ou inovação superiores',
    placeholder: 'Ex.: playbook de 90 dias com 18 templates específicos por setor, validados em 60 empresas.' },
  { key: 'servico',     label: 'Serviço',     tagline: 'Atendimento e experiência excepcionais',
    placeholder: 'Ex.: atendimento 24/7 por WhatsApp, resposta em 2h, 1 consultor dedicado por conta.' },
  { key: 'experiencia', label: 'Experiência', tagline: 'Jornada completa do cliente',
    placeholder: 'Ex.: onboarding com vídeo personalizado, check-ins semanais ao vivo, NPS mensal.' },
  { key: 'marca',       label: 'Marca',       tagline: 'Identidade e significado que geram preferência',
    placeholder: 'Ex.: temos autoridade em conteúdo (20k seguidores), identidade visual consistente há 3 anos, dono presente em palcos.' },
  { key: 'preco',       label: 'Preço',       tagline: 'Ser a opção mais barata (perigoso — copiam rápido)',
    placeholder: 'Ex.: somos 30% abaixo da média do mercado. (Se for esta sua base, descreva — e entenda o risco.)' },
];

const STRENGTH_STYLES: Record<DiferenciacaoStrength, { label: string; dot: string; badge: string; bar: string }> = {
  fraco: {
    label: 'Fraco',
    dot: 'bg-destructive',
    badge: 'bg-destructive/10 text-destructive border-destructive/40',
    bar: 'bg-destructive',
  },
  medio: {
    label: 'Médio',
    dot: 'bg-amber-500',
    badge: 'bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800',
    bar: 'bg-amber-500',
  },
  forte: {
    label: 'Forte',
    dot: 'bg-emerald-500',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-800',
    bar: 'bg-emerald-500',
  },
};

const STRENGTH_WIDTH: Record<DiferenciacaoStrength, string> = {
  fraco: 'w-[25%]',
  medio: 'w-[60%]',
  forte: 'w-[95%]',
};

export function FiveFormsActivity() {
  const [values, setValues] = useState<Record<DiferenciacaoForma, string>>({
    produto: '', servico: '', experiencia: '', marca: '', preco: '',
  });
  const [showNew, setShowNew] = useState(false);

  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<CincoFormasInput, CincoFormasOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-cinco-formas', target: scoped.target },
  );

  const allFilled = useMemo(
    () => FORMAS.every((f) => values[f.key].trim().length >= 5),
    [values],
  );

  const current = showNew ? null : activity.latest;

  const handleSubmit = async () => {
    if (!allFilled) return;
    try {
      await activity.submitAsync({
        formas: FORMAS.map((f) => ({ forma: f.key, description: values[f.key] })),
      });
      setValues({ produto: '', servico: '', experiencia: '', marca: '', preco: '' });
      setShowNew(false);
    } catch { /* surfaced via activity.error */ }
  };

  const precoIsStrong = current?.output?.ratings?.find((r) => r.forma === 'preco')?.strength === 'forte';

  if (activity.isLoading) {
    return (
      <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8">
        <div className="h-5 w-60 bg-muted rounded mb-3" />
        <div className="h-4 w-full bg-muted rounded" />
      </div>
    );
  }

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <Layers className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">
          Atividade — As 5 Formas de Diferenciação
        </p>
      </div>

      <div className="px-6 py-6 space-y-6">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              Para cada uma das 5 formas, descreva <span className="font-semibold">o que sua empresa tem hoje</span>
              {' '}nessa dimensão. Seja específico — detalhes é o que separa fraco de forte.
              O Maestro vai classificar cada forma em <span className="font-semibold text-destructive">fraco</span>,{' '}
              <span className="font-semibold text-amber-600">médio</span> ou{' '}
              <span className="font-semibold text-emerald-600">forte</span> e indicar onde investir.
            </p>

            <div className="space-y-4">
              {FORMAS.map((f, i) => (
                <div key={f.key} className="rounded-lg border border-border bg-card px-4 py-3 space-y-2">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-muted/60 text-muted-foreground text-sm font-bold shrink-0">
                      {i + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm text-foreground">{f.label}</p>
                      <p className="text-sm text-foreground/65 leading-snug">{f.tagline}</p>
                    </div>
                  </div>
                  <Textarea
                    value={values[f.key]}
                    onChange={(e) => setValues((p) => ({ ...p, [f.key]: e.target.value }))}
                    placeholder={f.placeholder}
                    rows={2}
                    disabled={activity.isSubmitting}
                    className="resize-none bg-background text-sm"
                  />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">
                {FORMAS.filter((f) => values[f.key].trim().length >= 5).length}/5 formas preenchidas
              </span>
              <Button
                onClick={handleSubmit}
                disabled={!allFilled || activity.isSubmitting}
                className="gap-2"
              >
                {activity.isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Analisando…
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Enviar ao Maestro
                  </>
                )}
              </Button>
            </div>
            {activity.error && (
              <p className="text-sm text-destructive">
                Não foi possível avaliar. Tente novamente.
              </p>
            )}
          </>
        )}

        {current && (
          <div className="space-y-5">
            {precoIsStrong && (
              <div className="flex items-start gap-3 rounded-lg border-2 border-destructive/30 bg-destructive/5 px-4 py-3">
                <AlertTriangle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
                <p className="text-sm text-foreground/85 leading-relaxed">
                  <span className="font-semibold text-destructive">Alerta:</span>{' '}
                  Preço aparece como seu diferencial forte — é a forma mais arriscada de se diferenciar,
                  qualquer concorrente pode copiar amanhã. Priorize fortalecer Experiência ou Marca.
                </p>
              </div>
            )}

            {current.output?.ratings?.length > 0 && (
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                Avaliação por forma
              </p>
              <ul className="space-y-2">
                {current.output.ratings.map((r) => {
                  const meta = FORMAS.find((f) => f.key === r.forma);
                  const style = STRENGTH_STYLES[r.strength];
                  return (
                    <li key={r.forma} className="rounded-lg border border-border bg-card px-4 py-3">
                      <div className="flex items-center justify-between gap-3 mb-2">
                        <div className="flex items-center gap-2">
                          <span className={`inline-block w-2 h-2 rounded-full ${style.dot}`} />
                          <span className="font-semibold text-sm text-foreground">
                            {meta?.label ?? r.forma}
                          </span>
                        </div>
                        <span className={`inline-block rounded-full border text-sm font-bold uppercase tracking-widest px-2 py-0.5 ${style.badge}`}>
                          {style.label}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden mb-2">
                        <div className={`h-full ${style.bar} ${STRENGTH_WIDTH[r.strength]} rounded-full transition-all`} />
                      </div>
                      <p className="text-sm text-foreground/80 leading-relaxed">{r.justification}</p>
                    </li>
                  );
                })}
              </ul>
            </div>
            )}

            {current.output?.narrative && (
              <div>
                <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                  Onde investir
                </p>
                <div className="rounded-lg border border-border bg-card px-4 py-3">
                  <ResponseMarkdown>{current.output.narrative}</ResponseMarkdown>
                </div>
              </div>
            )}

            {current.input?.formas?.length > 0 && (
            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                Suas descrições
              </p>
              <ul className="space-y-2">
                {current.input.formas.map((f) => {
                  const meta = FORMAS.find((m) => m.key === f.forma);
                  return (
                    <li key={f.forma} className="rounded-md bg-muted/40 px-3 py-2">
                      <p className="text-sm font-bold uppercase tracking-widest text-primary mb-0.5">
                        {meta?.label ?? f.forma}
                      </p>
                      <p className="text-sm text-foreground/85 leading-relaxed whitespace-pre-wrap">
                        {f.description}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </div>
            )}

                                            <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
