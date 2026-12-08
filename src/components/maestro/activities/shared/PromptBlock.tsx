import { useState, type ReactNode } from 'react';
import { Check, ClipboardCopy, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { renderTemplateWithHighlights } from './promptHighlights';
import { comRegrasDeEstilo } from '@/lib/ia/estilo-ia';

interface PromptBlockProps {
  title: string;
  template: string;
  /** Optional content rendered in the footer strip (e.g. provenance link). */
  footer?: ReactNode;
  /** Label shown in the top pill. Defaults to "Prompt". */
  kicker?: string;
}

/**
 * Shared editorial design for a copy-paste prompt block. Used on top of
 * activities, inline in course content, and inside the Biblioteca. Replaces
 * the previous terminal-styled block that looked like a TTY console.
 *
 * Placeholder fields like `[DESCREVA]` are detected and rendered as pills so
 * the student can see at a glance what needs to be filled in before sending
 * the prompt to the AI.
 */
export function PromptBlock({ title, template: rawTemplate, footer, kicker = 'Prompt' }: PromptBlockProps) {
  const [copied, setCopied] = useState(false);
  // Todo prompt que sai da BRL Labs leva a regra de estilo (sem travessão).
  const template = comRegrasDeEstilo(rawTemplate);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(template);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* noop */
    }
  };

  return (
    <div className="rounded-2xl overflow-hidden border border-border/60 bg-card shadow-[0_1px_0_rgba(0,0,0,0.02),0_6px_24px_-12px_rgba(0,0,0,0.12)]">
      {/* Thin accent rail — signals "prompt" without feeling like a terminal chrome. */}
      <div className="h-0.5 w-full bg-gradient-to-r from-primary via-primary/60 to-primary/10" />

      <header className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-border/50">
        <div className="flex items-center gap-3 min-w-0">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 border border-primary/25 text-primary text-sm font-bold uppercase tracking-[0.18em] px-2.5 py-1 shrink-0">
            <Sparkles className="w-3 h-3" />
            {kicker}
          </span>
          <p className="text-sm font-semibold text-foreground truncate">{title}</p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleCopy}
          className="gap-1.5 shrink-0 h-8"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span className="text-emerald-700 dark:text-emerald-400">Copiado</span>
            </>
          ) : (
            <>
              <ClipboardCopy className="w-3.5 h-3.5" />
              Copiar
            </>
          )}
        </Button>
      </header>

      <div className="relative px-5 md:px-6 py-5 bg-muted/30 dark:bg-muted/15">
        {/* Soft left rail — editorial "quote" accent, not terminal padding. */}
        <span
          aria-hidden="true"
          className="absolute left-0 top-4 bottom-4 w-[3px] rounded-full bg-primary/25"
        />
        <div className="text-[15px] leading-[1.75] text-foreground/90 whitespace-pre-wrap max-h-[26rem] overflow-auto">
          {renderTemplateWithHighlights(template)}
        </div>
      </div>

      {footer && (
        <div className="flex items-center justify-between gap-3 border-t border-border/50 bg-muted/40 dark:bg-muted/20 px-5 py-2.5 text-sm text-muted-foreground">
          {footer}
        </div>
      )}
    </div>
  );
}

