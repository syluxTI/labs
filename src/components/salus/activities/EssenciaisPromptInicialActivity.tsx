import { useState } from 'react';
import { Sparkles, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useSalusActivitySubmission } from '@/hooks/salus/useSalusActivitySubmission';
import { ResponseMarkdown } from '@/components/maestro/activities/shared/ResponseMarkdown';
import { AdminRedoButton } from './shared/AdminRedoButton';
import type {
  PromptInicialInput,
  PromptInicialOutput,
} from '@/integrations/supabase/maestro-types';

// Pulso — Essenciais de IA, Bloco 1.
// Student writes a free-form prompt. Anthropic returns { ai_response,
// score 0-10, feedback per element }. Ported verbatim from Maestro with
// the submission hook + edge function swapped for salus-schema variants.

const ACTIVITY_KEY = 'bloco-1-prompt-inicial';

const ELEMENTOS: Array<{ key: keyof PromptInicialOutput['feedback']; label: string }> = [
  { key: 'papel', label: 'Papel' },
  { key: 'contexto', label: 'Contexto' },
  { key: 'tarefa', label: 'Tarefa' },
  { key: 'formato', label: 'Formato' },
  { key: 'restricao', label: 'Restrição' },
];

function ScoreBadge({ score }: { score: number }) {
  const tone =
    score >= 8
      ? 'bg-gradient-to-br from-emerald-400 to-emerald-600 border-emerald-300/60 shadow-emerald-500/30'
      : score >= 5
        ? 'bg-gradient-to-br from-amber-400 to-orange-500 border-amber-300/60 shadow-amber-500/30'
        : 'bg-gradient-to-br from-rose-500 to-red-700 border-rose-300/50 shadow-rose-500/30';
  return (
    <div
      className={`inline-flex items-baseline gap-1.5 rounded-xl border-2 px-4 py-2.5 text-white shadow-lg shrink-0 ${tone}`}
    >
      <span className="text-4xl font-black tabular-nums leading-none drop-shadow-sm">{score}</span>
      <span className="text-sm font-bold uppercase tracking-[0.2em] opacity-90">/ 10</span>
    </div>
  );
}

export function EssenciaisPromptInicialActivity() {
  const [prompt, setPrompt] = useState('');
  const [showNew, setShowNew] = useState(false);
  const activity = useSalusActivitySubmission<PromptInicialInput, PromptInicialOutput>(
    ACTIVITY_KEY,
    { functionName: 'salus-activity-prompt-initial' },
  );

  const current = showNew ? null : activity.latest;

  const handleSubmit = async () => {
    const trimmed = prompt.trim();
    if (!trimmed) return;
    try {
      await activity.submitAsync({ prompt: trimmed });
      setPrompt('');
      setShowNew(false);
    } catch {
      // surfaced via activity.error
    }
  };

  if (activity.isLoading) {
    return (
      <div className="mb-8 rounded-xl border border-border/60 bg-card px-6 py-8">
        <div className="h-5 w-48 bg-muted rounded mb-3" />
        <div className="h-4 w-full bg-muted rounded" />
      </div>
    );
  }

  return (
    <div className="mb-10 rounded-xl border border-border/60 bg-card overflow-hidden">
      <div className="flex items-center gap-2 px-6 py-3 border-b border-border/60">
        <Sparkles className="w-4 h-4 text-primary" />
        <p className="text-sm font-bold uppercase tracking-wide text-primary">
          Atividade — Prompt inicial
        </p>
      </div>

      <div className="px-6 py-6 space-y-5">
        {!current && (
          <>
            <div className="space-y-2">
              <h4 className="font-semibold text-foreground">Antes de aprender a teoria, teste seu ponto de partida</h4>
              <p className="text-sm text-foreground/80 leading-relaxed">
                Escreva um prompt para uma IA pedindo ajuda para aumentar as vendas da sua empresa.
                Escreva exatamente como você pediria hoje — sem teoria, sem técnica. O Pulso vai
                responder e avaliar a qualidade do seu prompt nos 5 elementos do prompt perfeito.
              </p>
            </div>

            <div className="space-y-3">
              <Textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Ex.: Como eu posso vender mais?"
                rows={5}
                disabled={activity.isSubmitting}
                className="resize-none bg-background"
              />
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm text-muted-foreground">
                  {prompt.length}/4000 caracteres
                </span>
                <Button
                  onClick={handleSubmit}
                  disabled={activity.isSubmitting || !prompt.trim()}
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
                      Enviar ao Pulso
                    </>
                  )}
                </Button>
              </div>
              {activity.error && (
                <p className="text-sm text-destructive">
                  Não foi possível processar seu prompt. Tente novamente.
                </p>
              )}
            </div>
          </>
        )}

        {current && (
          <div className="space-y-6">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                Seu prompt
              </p>
              <div className="rounded-lg bg-muted/60 px-4 py-3 text-sm text-foreground/90 whitespace-pre-wrap">
                {current.input?.prompt}
              </div>
            </div>

            <div>
              <p className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                Resposta da IA
              </p>
              <div className="rounded-lg border border-border bg-card px-4 py-3">
                <ResponseMarkdown>{current.output?.ai_response}</ResponseMarkdown>
              </div>
            </div>

            <div>
              <p className="text-sm font-semibold uppercase tracking-wider text-muted-foreground mb-3">
                Avaliação do seu prompt
              </p>
              <div className="rounded-lg border border-border/60 bg-background px-5 py-5">
                <div className="flex items-center gap-5 mb-5">
                  <ScoreBadge score={current.output?.score} />
                  <div className="text-sm text-foreground/80 leading-relaxed">
                    Score global do seu prompt com base nos 5 elementos do Prompt Perfeito.
                    Veja abaixo o que funcionou e o que falta.
                  </div>
                </div>
                <ul className="space-y-3">
                  {ELEMENTOS.map(({ key, label }) => (
                    <li key={key} className="flex gap-3 items-start">
                      <span className="shrink-0 inline-flex items-center justify-center rounded-md bg-muted/60 text-muted-foreground text-sm font-bold uppercase tracking-wider px-2 py-1 min-w-[92px]">
                        {label}
                      </span>
                      <p className="text-sm text-foreground/85 leading-relaxed">
                        {current.output?.feedback?.[key] ?? '—'}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <AdminRedoButton
              onRedo={() => setShowNew(true)}
              disabled={activity.isSubmitting}
              retriesLeft={activity.retriesLeft}
            />
          </div>
        )}
      </div>
    </div>
  );
}
