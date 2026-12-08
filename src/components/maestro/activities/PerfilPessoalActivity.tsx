import { useMemo, useState } from 'react';
import { Sparkles, Loader2, User, Check, ClipboardCopy, Instagram, Linkedin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useActivitySubmission } from '@/hooks/maestro/useActivitySubmission';
import { useScopedSubmissionTarget } from '@/hooks/maestro/useScopedSubmissionTarget';
import { ResponseMarkdown } from './shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type { PerfilPessoalInput, PerfilPessoalOutput } from '@/integrations/supabase/maestro-types';

const ACTIVITY_KEY = 'bloco-8-perfil-pessoal';

const FIELDS: Array<{ key: keyof PerfilPessoalInput; label: string; hint: string; placeholder: string }> = [
  { key: 'especialidade',    label: '1. Especialidade principal', hint: 'Qual é o seu domínio único.', placeholder: 'Ex.: Estruturar máquina de vendas previsível em empresas de serviços.' },
  { key: 'para_quem',        label: '2. Para quem você ajuda',    hint: 'Cliente ideal em 1-2 linhas.', placeholder: 'Ex.: Donos de empresas brasileiras de serviços com R$ 50k-500k/mês, que dependem de indicação.' },
  { key: 'transformacao',    label: '3. Qual transformação você gera', hint: 'O que o cliente SE TORNA.', placeholder: 'Ex.: De empresário refém da operação a estrategista com conversão previsível.' },
  { key: 'prova_autoridade', label: '4. Sua prova de autoridade', hint: 'Resultado, número, experiência concreta.', placeholder: 'Ex.: 60+ empresas dobraram conversão em 90 dias com meu método. NPS 87.' },
];

function CopyButton({ text, label = 'Copiar' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const onClick = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* noop */ }
  };
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-primary transition-colors"
    >
      {copied ? <Check className="w-3.5 h-3.5" /> : <ClipboardCopy className="w-3.5 h-3.5" />}
      {copied ? 'Copiado' : label}
    </button>
  );
}

export function PerfilPessoalActivity() {
  const [values, setValues] = useState<PerfilPessoalInput>({
    especialidade: '', para_quem: '', transformacao: '', prova_autoridade: '',
  });
  const [showNew, setShowNew] = useState(false);

  const scoped = useScopedSubmissionTarget(ACTIVITY_KEY);
  const activity = useActivitySubmission<PerfilPessoalInput, PerfilPessoalOutput>(
    ACTIVITY_KEY,
    { functionName: 'maestro-activity-perfil-pessoal', target: scoped.target },
  );

  const allFilled = useMemo(
    () => FIELDS.every((f) => values[f.key].trim().length >= 5),
    [values],
  );

  const current = showNew ? null : activity.latest;

  const handleSubmit = async () => {
    if (!allFilled) return;
    try {
      await activity.submitAsync(values);
      setValues({ especialidade: '', para_quem: '', transformacao: '', prova_autoridade: '' });
      setShowNew(false);
    } catch { /* surfaced via activity.error */ }
  };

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
        <User className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">
          Atividade — Perfil de Posicionamento Pessoal
        </p>
      </div>

      <div className="px-6 py-6 space-y-6">
        {!current && (
          <>
            <p className="text-sm text-foreground/80 leading-relaxed">
              Responda as 4 perguntas abaixo. O Maestro combina essas respostas com
              <span className="font-semibold"> tudo o que você já construiu nas atividades anteriores </span>
              (missão, visão, valores, golden circle, posicionamento, brand story, personalidade) para
              gerar a nova bio de Instagram, headline de LinkedIn, pitch de 60 segundos e 5 variações
              curtas — prontos para colar nas suas redes.
            </p>

            <div className="space-y-4">
              {FIELDS.map((f) => (
                <div key={f.key} className="space-y-1.5">
                  <label className="block">
                    <span className="text-sm font-semibold text-foreground">{f.label}</span>
                    <span className="ml-2 text-sm text-muted-foreground">{f.hint}</span>
                  </label>
                  <Textarea
                    value={values[f.key]}
                    onChange={(e) => setValues((p) => ({ ...p, [f.key]: e.target.value }))}
                    placeholder={f.placeholder}
                    rows={2}
                    disabled={activity.isSubmitting}
                    className="resize-none bg-background"
                  />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">
                {FIELDS.filter((f) => values[f.key].trim().length >= 5).length}/4 perguntas respondidas
              </span>
              <Button
                onClick={handleSubmit}
                disabled={!allFilled || activity.isSubmitting}
                className="gap-2"
              >
                {activity.isSubmitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Gerando perfil…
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
              <p className="text-sm text-destructive">Não foi possível gerar o perfil. Tente novamente.</p>
            )}
          </>
        )}

        {current && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="rounded-lg border border-border/60 bg-muted/30 px-5 py-4">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <Instagram className="w-4 h-4 text-pink-600" />
                    <p className="text-sm font-bold uppercase tracking-widest text-pink-700 dark:text-pink-300">
                      Bio Instagram ({current.output?.bio_instagram?.length} chars)
                    </p>
                  </div>
                  <CopyButton text={current.output?.bio_instagram} />
                </div>
                <p className="text-sm font-medium text-foreground whitespace-pre-wrap leading-relaxed">{current.output?.bio_instagram}</p>
              </div>
              <div className="rounded-lg border border-border/60 bg-muted/30 px-5 py-4">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2">
                    <Linkedin className="w-4 h-4 text-sky-600" />
                    <p className="text-sm font-bold uppercase tracking-widest text-sky-700 dark:text-sky-300">
                      LinkedIn Headline
                    </p>
                  </div>
                  <CopyButton text={current.output?.linkedin_headline} />
                </div>
                <p className="text-sm font-medium text-foreground whitespace-pre-wrap leading-relaxed">{current.output?.linkedin_headline}</p>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
                  Pitch de 60 segundos — eventos sociais / podcasts
                </p>
                <CopyButton text={current.output?.pitch_60s} />
              </div>
              <div className="rounded-lg border border-border bg-card px-5 py-4">
                <ResponseMarkdown>{current.output?.pitch_60s}</ResponseMarkdown>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
                  5 variações curtas (IG / LinkedIn · até 150 chars)
                </p>
                <CopyButton text={current.output?.variacoes_curtas?.filter(Boolean).join('\n')} label="Copiar tudo" />
              </div>
              <ol className="space-y-2">
                {current.output?.variacoes_curtas?.filter(Boolean).map((v, i) => (
                  <li key={i} className="rounded-md border border-border bg-card px-4 py-3 flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-muted/60 text-muted-foreground text-sm font-bold shrink-0">{i + 1}</span>
                      <p className="text-sm text-foreground leading-snug flex-1">{v}</p>
                    </div>
                    <span className="text-sm text-muted-foreground shrink-0 tabular-nums">{v.length}c</span>
                  </li>
                ))}
              </ol>
            </div>

            <div>
              <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground mb-2">
                Suas 4 respostas
              </p>
              <ul className="space-y-1.5">
                {FIELDS.map((f) => (
                  <li key={f.key} className="rounded-md bg-muted/40 px-3 py-2 text-sm text-foreground/85">
                    <span className="font-semibold">{f.label}:</span> {current.input?.[f.key]}
                  </li>
                ))}
              </ul>
            </div>

                                            <AdminRedoButton onRedo={() => setShowNew(true)} disabled={activity.isSubmitting} retriesLeft={activity.retriesLeft} />
</div>
        )}
      </div>
    </div>
  );
}
