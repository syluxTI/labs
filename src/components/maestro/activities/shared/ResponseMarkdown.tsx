import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface Props {
  children: string;
  /** Extra classes applied to the wrapping div (e.g. for compact variants). */
  className?: string;
}

/**
 * Renders an AI response string as GitHub-flavoured markdown, styled to
 * match the Maestro activity cards. Shared between all activity
 * components so typography stays consistent.
 */
export function ResponseMarkdown({ children, className }: Props) {
  return (
    <div className={`text-sm text-foreground/90 leading-relaxed ${className ?? ''}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p: ({ children }) => <p className="mb-3 last:mb-0">{children}</p>,
          ul: ({ children }) => <ul className="mb-3 last:mb-0 space-y-1.5 pl-5 list-disc">{children}</ul>,
          ol: ({ children }) => <ol className="mb-3 last:mb-0 space-y-1.5 pl-5 list-decimal">{children}</ol>,
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          strong: ({ children }) => <strong className="font-semibold text-foreground">{children}</strong>,
          em: ({ children }) => <em className="italic">{children}</em>,
          h1: ({ children }) => <h3 className="text-base font-bold text-foreground mt-4 mb-2 first:mt-0">{children}</h3>,
          h2: ({ children }) => <h3 className="text-base font-bold text-foreground mt-4 mb-2 first:mt-0">{children}</h3>,
          h3: ({ children }) => <h4 className="text-sm font-semibold text-foreground mt-3 mb-1.5 first:mt-0">{children}</h4>,
          h4: ({ children }) => <h4 className="text-sm font-semibold text-foreground mt-3 mb-1.5 first:mt-0">{children}</h4>,
          code: ({ children }) => <code className="rounded bg-muted px-1.5 py-0.5 text-sm font-mono">{children}</code>,
          blockquote: ({ children }) => <blockquote className="border-l-2 border-border pl-4 italic text-foreground/75 mb-3">{children}</blockquote>,
          a: ({ children, href }) => <a href={href} target="_blank" rel="noreferrer" className="text-primary underline hover:no-underline">{children}</a>,
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
