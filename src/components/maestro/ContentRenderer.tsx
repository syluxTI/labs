import { useState, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  Pencil,
  Timer,
  Sparkles,
  Info,
  AlertTriangle,
  Lightbulb,
  ChevronRight,
  XCircle,
} from 'lucide-react';
import type { CategoryCard, ContentBlock, FeatureCard } from '@/data/maestro/types';
import { getActivityComponent } from './activities/registry';
import { PromptBlock } from './activities/shared/PromptBlock';
import { ActivitySkipGate } from './activities/shared/ActivitySkipGate';
import { ComparisonCards } from './editorial/ComparisonCards';
import { EmojiOrIcon, stripLeadingEmoji } from './editorial/emoji-icon';
import { sectionIdFor } from './editorial/BlocoSideNav';
import openclawLogo from '@/assets/openclaw-logo.png';
import icebergImage from '@/assets/iceberg.webp';

/**
 * Local brand assets — used when Brandfetch/favicon don't return a usable
 * image for a tool, or when we want to guarantee the exact logo. Keys match
 * (case-insensitive) the `TOOL_DOMAINS` keys below.
 */
const LOCAL_LOGOS: Record<string, string> = {
  openclaw: openclawLogo,
};

/** Fades + slides a block into view as soon as it enters the viewport.
 *  amount must stay `'some'` (any-pixel) — a numeric threshold (e.g. 0.15)
 *  is unreachable for elements taller than `viewport_height / threshold`,
 *  which stranded tall activities like the 30-day calendar at opacity 0
 *  on mobile. */
function Reveal({ children }: { children: ReactNode }) {
  const reduceMotion = useReducedMotion();
  if (reduceMotion) return <>{children}</>;
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 'some' }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
    >
      {children}
    </motion.div>
  );
}

/* ─── Primitives ──────────────────────────────────────────────────── */

function Heading({
  text,
  level,
  idNumber,
  displayNumber,
}: {
  text: string;
  level: 2 | 3 | 4;
  /** Sequential counter across H2+H3; used for the anchor id matched by the TOC. */
  idNumber?: number;
  /** Only set for H2s; used for the "Seção NN" eyebrow label. */
  displayNumber?: number;
}) {
  // Prose-width column so headings align with paragraphs below.
  const PROSE = 'max-w-5xl mx-auto';

  if (level === 2) {
    return (
      <h2
        id={idNumber !== undefined ? sectionIdFor(idNumber) : undefined}
        className={`${PROSE} group relative mt-16 mb-6 first:mt-0 scroll-mt-24`}
      >
        {displayNumber !== undefined && (
          <span className="block text-[11px] font-bold uppercase tracking-[0.25em] text-primary mb-3">
            <span className="inline-block h-px w-6 bg-primary align-middle mr-2" />
            Seção {String(displayNumber).padStart(2, '0')}
          </span>
        )}
        <span className="block text-3xl md:text-4xl font-black tracking-tight text-foreground leading-[1.1]">
          <EmojiOrIcon text={text} iconClassName="w-8 h-8 shrink-0 text-primary" />
        </span>
      </h2>
    );
  }
  if (level === 3) {
    return (
      <h3
        id={idNumber !== undefined ? sectionIdFor(idNumber) : undefined}
        className={`${PROSE} mt-10 mb-4 text-xl md:text-2xl font-bold tracking-tight text-foreground leading-tight scroll-mt-24`}
      >
        <EmojiOrIcon text={text} iconClassName="w-6 h-6 shrink-0 text-primary" />
      </h3>
    );
  }
  return (
    <h4 className={`${PROSE} mt-8 mb-3 text-[13px] font-bold uppercase tracking-[0.2em] text-primary`}>
      <EmojiOrIcon text={text} iconClassName="w-3.5 h-3.5 shrink-0 text-primary" />
    </h4>
  );
}

function Paragraph({ text, isLead }: { text: string; isLead: boolean }) {
  return (
    <p
      className={[
        'max-w-5xl mx-auto mb-5 text-foreground/85',
        isLead
          ? 'text-lg md:text-xl leading-[1.65] text-foreground/95 font-[450]'
          : 'text-[17px] leading-[1.75]',
      ].join(' ')}
    >
      {text}
    </p>
  );
}

function List({ items, ordered }: { items: string[]; ordered?: boolean }) {
  if (ordered) {
    return (
      <ol className="max-w-5xl mx-auto mb-6 space-y-3">
        {items.map((item, i) => (
          <li key={i} className="flex gap-3 text-[17px] leading-[1.7] text-foreground/90">
            <span className="mt-0.5 shrink-0 w-6 h-6 rounded-full border-2 border-primary text-primary text-xs font-bold grid place-items-center">
              {i + 1}
            </span>
            <span>{item}</span>
          </li>
        ))}
      </ol>
    );
  }

  // Long unordered lists (≥6) read better as a 2-column card grid than a
  // single long bulleted column — easier to scan, less monotonous.
  if (items.length >= 6) {
    return (
      <ul className="max-w-5xl mx-auto mb-6 grid grid-cols-1 md:grid-cols-2 gap-2.5 auto-rows-fr">
        {items.map((item, i) => (
          <li
            key={i}
            className="flex items-start gap-3 rounded-lg border border-border/60 bg-muted/30 px-4 py-3 text-[15px] leading-[1.55] text-foreground/90"
          >
            <span className="mt-[9px] shrink-0 h-1.5 w-1.5 rounded-full bg-primary" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <ul className="max-w-5xl mx-auto mb-6 space-y-2.5">
      {items.map((item, i) => (
        <li key={i} className="flex gap-3 text-[17px] leading-[1.7] text-foreground/90">
          <span className="mt-[11px] shrink-0 h-1.5 w-1.5 rounded-full bg-primary" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

function Table({ headers, rows }: { headers: string[]; rows: string[][] }) {
  // 2-col tables become ComparisonCards — much better for A/B framing content.
  if (headers.length === 2 && rows.every((r) => r.length === 2)) {
    return (
      <ComparisonCards
        headers={[headers[0], headers[1]]}
        rows={rows.map((r) => [r[0], r[1]] as [string, string])}
      />
    );
  }

  return (
    <div className="mb-8 overflow-hidden rounded-xl border border-border/80 bg-card">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-muted/50 border-b border-border">
              {headers.map((h, i) => (
                <th
                  key={i}
                  className="px-5 py-3.5 text-left font-bold uppercase text-xs tracking-wider text-foreground/80"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, ri) => (
              <tr
                key={ri}
                className={
                  ri % 2 === 0
                    ? 'bg-card'
                    : 'bg-muted/60 dark:bg-muted/40'
                }
              >
                {row.map((cell, ci) => (
                  <td
                    key={ci}
                    className="px-5 py-4 text-foreground/85 border-t border-border/60 align-top leading-relaxed"
                  >
                    {ci === 0 ? (
                      <span className="font-semibold text-foreground">
                        <EmojiOrIcon
                          text={cell}
                          iconClassName="w-4 h-4 shrink-0 text-primary"
                        />
                      </span>
                    ) : (
                      <EmojiOrIcon
                        text={cell}
                        iconClassName="w-4 h-4 shrink-0 text-primary"
                      />
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * Known tool/brand → primary domain. Used to pull the actual brand logo
 * from Brandfetch's public CDN (`cdn.brandfetch.io/<domain>`) — the real
 * thing, not a favicon. On error we fall back to Google's favicon service,
 * then to the author-provided emoji. Names are matched case-insensitively.
 */
const TOOL_DOMAINS: Record<string, string> = {
  chatgpt: 'openai.com',
  openai: 'openai.com',
  'dall-e': 'openai.com',
  dalle: 'openai.com',
  claude: 'anthropic.com',
  'claude cowork': 'anthropic.com',
  'claude + excel': 'anthropic.com',
  anthropic: 'anthropic.com',
  gemini: 'gemini.google.com',
  'gemini no docs': 'docs.google.com',
  'google gemini': 'gemini.google.com',
  'nano banana': 'gemini.google.com',
  veo: 'deepmind.google',
  canva: 'canva.com',
  'canva ia': 'canva.com',
  midjourney: 'midjourney.com',
  'adobe firefly': 'firefly.adobe.com',
  firefly: 'firefly.adobe.com',
  'runway ml': 'runwayml.com',
  runway: 'runwayml.com',
  pika: 'pika.art',
  elevenlabs: 'elevenlabs.io',
  zapier: 'zapier.com',
  whatsapp: 'whatsapp.com',
  'wa business': 'business.whatsapp.com',
  'whatsapp business': 'business.whatsapp.com',
  pipedrive: 'pipedrive.com',
  hubspot: 'hubspot.com',
  salesforce: 'salesforce.com',
  kommo: 'kommo.com',
  notion: 'notion.so',
  'notion ai': 'notion.so',
  clickup: 'clickup.com',
  'clickup ai': 'clickup.com',
  activecampaign: 'activecampaign.com',
  meta: 'meta.com',
  'meta business suite': 'business.facebook.com',
  uazapi: 'uazapi.dev',
  mlabs: 'mlabs.com.br',
  manus: 'manus.im',
  'manus ai': 'manus.im',
  clint: 'clint.digital',
  seedance: 'seed.bytedance.com',
  'kling ai': 'kling.ai',
  kling: 'kling.ai',
  'kling ai / pika / veo': 'kling.ai',
  openclaw: 'openclaw.com.br',
  manychat: 'manychat.com',
};

function toolDomain(name: string | undefined): string | null {
  if (!name) return null;
  return TOOL_DOMAINS[name.trim().toLowerCase()] ?? null;
}

function localLogo(name: string | undefined): string | null {
  if (!name) return null;
  return LOCAL_LOGOS[name.trim().toLowerCase()] ?? null;
}

function hasToolLogo(name: string | undefined): boolean {
  return !!toolDomain(name) || !!localLogo(name);
}

/**
 * Logo resolver — tries sources in order, demoting on error:
 *   1. Local asset — bundled PNG/SVG from /src/assets (used when a brand's
 *      logo isn't available on Brandfetch/favicon, or to guarantee the
 *      exact mark we want).
 *   2. Brandfetch CDN — real, colored brand logos.
 *   3. Google favicon — always-on fallback when Brandfetch 404s / rate-limits.
 *   4. Emoji / nothing — last resort.
 * Each image has its own onError to demote to the next stage automatically.
 */
function LogoOrEmoji({
  name,
  emoji,
  size = 28,
  emojiClassName,
}: {
  name?: string;
  emoji?: string;
  size?: number;
  emojiClassName?: string;
}) {
  const local = localLogo(name);
  const [stage, setStage] = useState<'local' | 'brandfetch' | 'favicon' | 'emoji'>(
    local ? 'local' : 'brandfetch',
  );
  const domain = toolDomain(name);

  if (stage === 'local' && local) {
    return (
      <img
        key="local"
        src={local}
        alt=""
        aria-hidden="true"
        loading="lazy"
        onError={() => setStage(domain ? 'brandfetch' : 'emoji')}
        style={{ width: size, height: size }}
        className="object-contain"
      />
    );
  }

  if (domain && stage !== 'emoji') {
    const src =
      stage === 'brandfetch'
        ? `https://cdn.brandfetch.io/${domain}/w/256/h/256`
        : `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`;
    return (
      <img
        key={stage}
        src={src}
        alt=""
        aria-hidden="true"
        loading="lazy"
        onError={() => setStage(stage === 'brandfetch' ? 'favicon' : 'emoji')}
        style={{ width: size, height: size }}
        className="object-contain"
      />
    );
  }
  if (emoji) {
    return (
      <span
        aria-hidden="true"
        className={emojiClassName ?? ''}
        style={{ fontSize: Math.round(size * 0.9), lineHeight: 1 }}
      >
        {emoji}
      </span>
    );
  }
  return null;
}

/**
 * Grid of category cards — Maestro-branded. Every card uses the same red
 * accent on the icon tile (matches score badges, callouts, eyebrow labels),
 * with neutral tag pills so the tool names read as secondary info instead
 * of competing with the category headline.
 */
function CategoryCards({ items }: { items: CategoryCard[] }) {
  return (
    <div className="max-w-5xl mx-auto mb-8 grid grid-cols-1 md:grid-cols-2 gap-4">
      {items.map((item, i) => (
        <article
          key={i}
          className="group rounded-2xl border border-border/60 bg-card p-5 flex flex-col gap-4 hover:border-primary/50 hover:shadow-lg hover:-translate-y-[1px] transition-all duration-200"
        >
          <header className="flex items-start gap-4">
            <div className="shrink-0 w-14 h-14 rounded-xl flex items-center justify-center border border-primary/25 bg-gradient-to-br from-primary/15 via-primary/10 to-transparent group-hover:from-primary/25 group-hover:via-primary/15 transition-colors">
              {item.icon ? (
                <span aria-hidden="true" className="text-3xl leading-none">
                  {item.icon}
                </span>
              ) : (
                <span aria-hidden="true" className="text-2xl font-black text-primary">
                  {item.title.slice(0, 1).toUpperCase()}
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <h4 className="text-lg font-bold text-foreground leading-tight">
                {item.title}
              </h4>
              {item.subtitle && (
                <p className="mt-1 text-sm text-muted-foreground leading-snug">
                  {item.subtitle}
                </p>
              )}
            </div>
          </header>
          {item.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {item.tags.map((tag, j) => {
                const hasLogo = hasToolLogo(tag);
                return (
                  <span
                    key={j}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/60 px-3 py-1 text-xs font-semibold text-foreground/85 group-hover:border-primary/30 transition-colors"
                  >
                    {hasLogo && <LogoOrEmoji name={tag} size={14} />}
                    {tag}
                  </span>
                );
              })}
            </div>
          )}
        </article>
      ))}
    </div>
  );
}

/**
 * Flexible "feature" card grid. Each card supports a badge, attribute list,
 * labeled chip tracks, and a highlight line — enough to express tool
 * catalogs, AI comparisons, and stack-by-profile tables without falling
 * back to a raw table. Maestro-branded styling (primary accent on the
 * icon tile, neutral chip/badge pills) matches `CategoryCards`.
 */
function FeatureCards({ items, columns = 2 }: { items: FeatureCard[]; columns?: 2 | 3 }) {
  const gridClass =
    columns === 3
      ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4'
      : 'grid grid-cols-1 md:grid-cols-2 gap-4';
  return (
    <div className={`max-w-5xl mx-auto mb-8 ${gridClass}`}>
      {items.map((item, i) => {
        const headerHasVisual = !!item.icon || hasToolLogo(item.title);
        return (
          <article
            key={i}
            className="group rounded-2xl border border-border/60 bg-card p-5 flex flex-col gap-4 hover:border-primary/50 hover:shadow-lg hover:-translate-y-[1px] transition-all duration-200"
          >
            <header className="flex items-start gap-4">
              {headerHasVisual && (
                <div className="shrink-0 w-12 h-12 rounded-xl flex items-center justify-center border border-primary/25 bg-gradient-to-br from-primary/15 via-primary/10 to-transparent">
                  <LogoOrEmoji
                    name={item.title}
                    emoji={item.icon}
                    size={26}
                    emojiClassName="leading-none"
                  />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-lg font-bold text-foreground leading-tight">
                    {item.title}
                  </h4>
                  {item.badge && (
                    <span className="shrink-0 inline-flex items-center rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-primary">
                      {item.badge}
                    </span>
                  )}
                </div>
                {item.subtitle && (
                  <p className="mt-1 text-sm text-muted-foreground leading-snug">
                    {item.subtitle}
                  </p>
                )}
              </div>
            </header>

            {item.attributes && item.attributes.length > 0 && (
              <dl className="divide-y divide-border/50 rounded-lg border border-border/50 bg-muted/30 overflow-hidden">
                {item.attributes.map((attr, j) => (
                  <div key={j} className="grid grid-cols-[minmax(6.5rem,auto)_1fr] gap-3 px-3 py-2">
                    <dt className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground self-center">
                      {attr.label}
                    </dt>
                    <dd className="text-sm text-foreground/90 leading-snug">
                      {attr.value}
                    </dd>
                  </div>
                ))}
              </dl>
            )}

            {item.tracks && item.tracks.length > 0 && (
              <div className="space-y-2.5">
                {item.tracks.map((track, j) => (
                  <div key={j}>
                    {track.label && (
                      <p className="mb-1.5 text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                        {track.label}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-1.5">
                      {track.items.map((tag, k) => {
                        const hasLogo = hasToolLogo(tag);
                        return (
                          <span
                            key={k}
                            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/60 px-3 py-1 text-xs font-semibold text-foreground/85 group-hover:border-primary/30 transition-colors"
                          >
                            {hasLogo && <LogoOrEmoji name={tag} size={14} />}
                            {tag}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {item.highlight && (
              <p className="text-xs text-foreground/75 italic leading-relaxed border-t border-border/40 pt-3">
                {item.highlight}
              </p>
            )}
          </article>
        );
      })}
    </div>
  );
}

function Callout({
  text,
  variant = 'info',
}: {
  text: string;
  variant?: 'warning' | 'info' | 'highlight';
}) {
  const config = {
    info: {
      wrap: 'border-blue-500/25 bg-blue-500/[0.06]',
      iconWrap: 'bg-blue-500/15 text-blue-600 dark:text-blue-400',
      text: 'text-foreground/90',
      icon: <Info className="w-4 h-4" />,
    },
    warning: {
      wrap: 'border-destructive/30 bg-destructive/[0.06]',
      iconWrap: 'bg-destructive/15 text-destructive',
      text: 'text-foreground/90',
      icon: <AlertTriangle className="w-4 h-4" />,
    },
    highlight: {
      wrap: 'border-primary bg-card',
      iconWrap: 'bg-primary text-primary-foreground',
      text: 'text-foreground',
      icon: <Sparkles className="w-4 h-4" />,
    },
  }[variant];

  // If the callout text leads with an emoji, the variant already conveys the
  // signal — strip it so we don't render two icons in a row.
  const cleanText = stripLeadingEmoji(text).text;

  return (
    <aside
      className={`max-w-5xl mx-auto relative my-8 rounded-2xl border-2 ${config.wrap} px-5 md:px-6 py-5 flex gap-4`}
    >
      <span
        className={`mt-0.5 shrink-0 w-9 h-9 rounded-xl grid place-items-center ${config.iconWrap}`}
      >
        {config.icon}
      </span>
      <p className={`self-center text-base md:text-[17px] leading-[1.6] ${config.text}`}>
        {cleanText}
      </p>
    </aside>
  );
}

function Example({ title, text }: { title?: string; text: string }) {
  return (
    <figure className="max-w-5xl mx-auto my-8 rounded-2xl border border-border bg-muted/30 dark:bg-muted/20 px-5 md:px-7 py-5 md:py-6 relative overflow-hidden">
      <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.2em] text-primary mb-3">
        <Lightbulb className="w-3.5 h-3.5" />
        {title ? title : 'Exemplo'}
      </p>
      <blockquote className="text-[17px] leading-[1.7] text-foreground/85 italic">
        {text}
      </blockquote>
    </figure>
  );
}

function Exercise({
  title,
  instructions,
  items,
  duration,
}: {
  title: string;
  instructions: string;
  items?: string[];
  duration?: string;
}) {
  // Strip any leading emoji in the title (e.g. "🚀 Plano de Ação") — we already
  // show a Pencil icon chip, so a leading emoji would be redundant.
  const cleanTitle = stripLeadingEmoji(title).text;

  return (
    <section className="my-10 rounded-2xl border border-primary bg-card overflow-hidden">
      <div className="h-1 w-full bg-primary" />

      <div className="px-5 md:px-7 pt-5 md:pt-6 pb-4 flex items-start justify-between gap-3 border-b border-border/60">
        <div className="flex items-center gap-3">
          <span className="shrink-0 w-10 h-10 rounded-xl bg-primary text-primary-foreground grid place-items-center">
            <Pencil className="w-4 h-4" />
          </span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-primary">
              Exercício prático
            </p>
            <h4 className="mt-0.5 text-lg md:text-xl font-bold text-foreground leading-tight">
              {cleanTitle}
            </h4>
          </div>
        </div>
        {duration && (
          <span className="shrink-0 inline-flex items-center gap-1.5 text-xs font-semibold text-primary-foreground bg-primary rounded-full px-3 py-1.5 whitespace-nowrap">
            <Timer className="w-3.5 h-3.5" />
            {duration}
          </span>
        )}
      </div>

      <div className="px-5 md:px-7 py-5 md:py-6 space-y-4">
        <p className="text-[15px] md:text-base leading-[1.7] text-foreground/90 whitespace-pre-line">
          {instructions}
        </p>
        {items && items.length > 0 && (
          <ol className="space-y-2.5 pt-1">
            {items.map((item, i) => (
              <li key={i} className="flex gap-3 text-[15px] md:text-base text-foreground/85 leading-[1.6]">
                <span className="mt-0.5 shrink-0 w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs font-bold grid place-items-center">
                  {i + 1}
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

function FlowTimeline({
  nodes,
}: {
  nodes: { label: string; hint?: string; terminal?: boolean }[];
}) {
  return (
    <div className="max-w-5xl mx-auto mb-8">
      <div className="flex flex-wrap items-stretch gap-y-3">
        {nodes.map((n, i) => {
          const isLast = i === nodes.length - 1;
          return (
            <div key={i} className="flex items-stretch">
              <div
                className={[
                  'flex flex-col items-center justify-center gap-1 rounded-xl border-2 px-5 py-4 text-center min-w-[10rem]',
                  'transition-transform duration-200 ease-out hover:scale-[1.12] hover:shadow-xl',
                  n.terminal
                    ? 'border-destructive bg-destructive text-destructive-foreground'
                    : 'border-primary bg-primary text-primary-foreground',
                ].join(' ')}
              >
                <div className="flex items-center gap-2 text-base font-bold leading-tight">
                  {n.terminal && <XCircle className="w-4 h-4" />}
                  {!n.terminal && (
                    <span className="shrink-0 w-6 h-6 rounded-full bg-primary-foreground text-primary text-xs font-black grid place-items-center">
                      {i + 1}
                    </span>
                  )}
                  <span>{n.label}</span>
                </div>
                {n.hint && (
                  <span className={`text-xs leading-snug ${n.terminal ? 'text-destructive-foreground/85' : 'text-primary-foreground/85'}`}>
                    {n.hint}
                  </span>
                )}
              </div>
              {!isLast && (
                <div className="flex items-center px-1.5 text-primary">
                  <ChevronRight className="w-6 h-6" />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function PhaseCards({
  items,
  columns = 2,
}: {
  items: {
    icon?: string;
    number?: number;
    title: string;
    objective?: string;
    steps: string[];
  }[];
  columns?: 2 | 3;
}) {
  const gridClass =
    columns === 3
      ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4'
      : 'grid grid-cols-1 md:grid-cols-2 gap-4';
  return (
    <div className={`max-w-5xl mx-auto mb-8 ${gridClass}`}>
      {items.map((item, i) => {
        const num = item.number ?? i + 1;
        return (
          <article
            key={i}
            className="group rounded-2xl border border-border/60 bg-card p-5 flex flex-col gap-3 hover:border-primary/50 hover:shadow-lg hover:-translate-y-[1px] transition-all duration-200"
          >
            <header className="flex items-start gap-3">
              {item.icon ? (
                <span
                  aria-hidden="true"
                  className="shrink-0 w-10 h-10 rounded-xl border border-primary/25 bg-gradient-to-br from-primary/15 via-primary/10 to-transparent text-2xl grid place-items-center leading-none"
                >
                  {item.icon}
                </span>
              ) : (
                <span className="shrink-0 w-10 h-10 rounded-xl bg-primary text-primary-foreground text-base font-black grid place-items-center">
                  {num}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <h4 className="text-base md:text-lg font-bold text-foreground leading-tight">
                  {item.title}
                </h4>
                {item.objective && (
                  <p className="mt-1 text-[13px] text-muted-foreground leading-snug">
                    {item.objective}
                  </p>
                )}
              </div>
            </header>
            <ul className="space-y-1.5 border-t border-border/40 pt-3">
              {item.steps.map((step, j) => (
                <li
                  key={j}
                  className="flex items-start gap-2.5 text-sm text-foreground/90 leading-snug"
                >
                  <span className="mt-[7px] shrink-0 h-1.5 w-1.5 rounded-full bg-primary" />
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </article>
        );
      })}
    </div>
  );
}

function IcebergVisual({
  visible,
  hidden,
}: {
  visible: { label: string; percentage?: string; description?: string; items: string[] };
  hidden: { label: string; percentage?: string; description?: string; items: string[] };
}) {
  return (
    <figure className="max-w-5xl mx-auto my-10">
      <div className="relative rounded-2xl overflow-hidden border border-border/60 bg-sky-950 isolate">
        {/* Background iceberg photograph */}
        <img
          src={icebergImage}
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover object-center select-none pointer-events-none"
        />
        {/* Gentle vertical overlay to keep text legible without hiding the image */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-sky-900/10 via-sky-900/25 to-sky-950/60"
        />

        {/* Content overlay — two zones stacked */}
        <div className="relative grid grid-rows-[auto_1fr] min-h-[36rem] md:min-h-[44rem]">
          {/* Above waterline — visible 20% */}
          <div className="px-5 md:px-8 pt-6 md:pt-10">
            <div className="max-w-xl">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/95 text-sky-900 px-3 py-1 text-[11px] font-black uppercase tracking-[0.22em] shadow-md">
                {visible.percentage ?? '20%'} · Visível
              </span>
              <h4 className="mt-3 text-lg md:text-2xl font-black text-white leading-tight drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]">
                {visible.label}
              </h4>
              {visible.description && (
                <p className="mt-2 inline-block max-w-prose rounded-lg bg-sky-900/55 backdrop-blur-sm text-sky-50 px-3 py-1.5 text-sm leading-snug">
                  {visible.description}
                </p>
              )}
              <ul className="mt-4 flex flex-wrap gap-1.5">
                {visible.items.map((it, i) => (
                  <li
                    key={i}
                    className="inline-flex items-center rounded-full bg-white/95 text-sky-900 border border-sky-200 px-3 py-1.5 text-[13px] font-semibold shadow-sm"
                  >
                    {it}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Below waterline — hidden 80% */}
          <div className="px-5 md:px-8 pb-6 md:pb-10 flex flex-col justify-end">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-950 text-sky-50 px-3 py-1 text-[11px] font-black uppercase tracking-[0.22em] shadow-md">
                {hidden.percentage ?? '80%'} · Invisível
              </span>
              <h4 className="mt-3 text-lg md:text-2xl font-black text-white leading-tight drop-shadow-[0_2px_6px_rgba(0,0,0,0.55)]">
                {hidden.label}
              </h4>
              {hidden.description && (
                <p className="mt-2 inline-block max-w-prose rounded-lg bg-sky-950/65 backdrop-blur-sm text-sky-50 px-3 py-1.5 text-sm leading-snug">
                  {hidden.description}
                </p>
              )}
              <ul className="mt-4 flex flex-wrap gap-1.5">
                {hidden.items.map((it, i) => (
                  <li
                    key={i}
                    className="inline-flex items-center rounded-full bg-sky-950/70 text-sky-50 border border-sky-300/40 px-3 py-1.5 text-[13px] font-semibold backdrop-blur-sm shadow-sm"
                  >
                    {it}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </figure>
  );
}

function Prompt({ title, template }: { title?: string; template: string }) {
  return (
    <div className="max-w-5xl mx-auto my-8">
      <PromptBlock title={title ?? 'AI Prompt'} template={template} />
    </div>
  );
}

function ActivityFrame({
  activityKey,
  kind,
  sectionId,
  renderActivity,
}: {
  activityKey: string;
  kind?: 'aplique' | 'ia_tool' | 'revisor';
  sectionId?: string;
  renderActivity?: ActivityRenderer;
}) {
  // Atlas (and any other future product) overrides the default registry-based
  // rendering by passing `renderActivity`. The override gets the same activity
  // metadata and is wrapped in the same styled card so the visual frame stays
  // consistent across products.
  if (renderActivity) {
    return (
      <div
        id={sectionId}
        className="my-10 scroll-mt-24 relative rounded-2xl border-2 border-primary bg-card overflow-hidden"
      >
        <span id={`activity-${activityKey}`} aria-hidden className="block scroll-mt-24" />
        <div className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground">
          <span className="inline-flex h-2 w-2 rounded-full bg-primary-foreground" />
          <span className="text-xs font-bold uppercase tracking-[0.2em]">
            {kind === 'ia_tool'
              ? 'IA na Prática'
              : kind === 'revisor'
                ? 'Revisor IA'
                : 'Sua vez — Exercício interativo'}
          </span>
        </div>
        {renderActivity({ activityKey, kind })}
      </div>
    );
  }

  const Component = getActivityComponent(activityKey);
  if (!Component) {
    console.warn(`No activity registered for key "${activityKey}"`);
    return null;
  }

  // Prompts for activities live exclusively in the Biblioteca de Prompts
  // (Ferramentas section) — we only render the interactive component here.
  // BRL-340: o gate embrulha a atividade com o "Não possuo esses dados" —
  // único ponto de integração para as ~54 atividades do registry.
  return <ActivitySkipGate activityKey={activityKey} Component={Component} sectionId={sectionId} />;
}

/* ─── Renderer ────────────────────────────────────────────────────── */

export type ActivityRenderer = (params: {
  activityKey: string;
  kind?: 'aplique' | 'ia_tool' | 'revisor';
}) => ReactNode;

export function ContentRenderer({
  blocks,
  renderActivity,
  showSectionNumbers = true,
}: {
  blocks: ContentBlock[];
  /** Optional override for activity rendering. When set, replaces the default
   *  maestro-registry lookup — Atlas passes its own AtlasActivity component. */
  renderActivity?: ActivityRenderer;
  /** When false, suppresses the "Seção NN" eyebrow above H2 headings.
   *  Atlas opts out; Maestro keeps the default. */
  showSectionNumbers?: boolean;
}) {
  // Pre-compute: (a) a shared H2+H3 counter so the TOC can link to each
  // heading by id, (b) the "Seção 01" eyebrow number used only on H2s,
  // (c) which paragraph right after an H2 qualifies as the lead paragraph.
  const headingIdNumber: Record<number, number> = {};
  const activityIdNumber: Record<number, number> = {};
  const h2DisplayNumber: Record<number, number> = {};
  let headingCounter = 0;
  let h2Counter = 0;
  let lastH2Index = -1;
  const leadParagraphs = new Set<number>();

  blocks.forEach((block, i) => {
    if (block.type === 'heading') {
      if (block.level === 2 || block.level === 3) {
        headingCounter += 1;
        headingIdNumber[i] = headingCounter;
      }
      if (block.level === 2) {
        h2Counter += 1;
        h2DisplayNumber[i] = h2Counter;
        lastH2Index = i;
      }
    }
    if (block.type === 'activity') {
      headingCounter += 1;
      activityIdNumber[i] = headingCounter;
    }
    if (block.type === 'paragraph' && lastH2Index === i - 1) {
      leadParagraphs.add(i);
    }
  });

  const renderBlock = (block: ContentBlock, i: number): ReactNode => {
    switch (block.type) {
      case 'heading':
        return (
          <Heading
            text={block.text}
            level={block.level}
            // H3s get an id for the TOC but no visible "Seção NN" eyebrow.
            idNumber={headingIdNumber[i]}
            displayNumber={block.level === 2 && showSectionNumbers ? h2DisplayNumber[i] : undefined}
          />
        );
      case 'paragraph':
        return <Paragraph text={block.text} isLead={leadParagraphs.has(i)} />;
      case 'list':
        return <List items={block.items} ordered={block.ordered} />;
      case 'table':
        return <Table headers={block.headers} rows={block.rows} />;
      case 'category_cards':
        return <CategoryCards items={block.items} />;
      case 'feature_cards':
        return <FeatureCards items={block.items} columns={block.columns} />;
      case 'callout':
        return <Callout text={block.text} variant={block.variant} />;
      case 'example':
        return <Example title={block.title} text={block.text} />;
      case 'exercise':
        return (
          <Exercise
            title={block.title}
            instructions={block.instructions}
            items={block.items}
            duration={block.duration}
          />
        );
      case 'prompt':
        return <Prompt title={block.title} template={block.template} />;
      case 'flow_timeline':
        return <FlowTimeline nodes={block.nodes} />;
      case 'phase_cards':
        return <PhaseCards items={block.items} columns={block.columns} />;
      case 'iceberg':
        return <IcebergVisual visible={block.visible} hidden={block.hidden} />;
      case 'activity':
        return (
          <ActivityFrame
            activityKey={block.activity_key}
            kind={block.kind}
            sectionId={activityIdNumber[i] !== undefined ? sectionIdFor(activityIdNumber[i]) : undefined}
            renderActivity={renderActivity}
          />
        );
      default:
        return null;
    }
  };

  return (
    // Article spans the full width of its parent so its left/right edges line
    // up with the BlocoHero and BlocoNavCards above/below it.
    <article className="w-full">
      {blocks.map((block, i) => (
        <Reveal key={i}>{renderBlock(block, i)}</Reveal>
      ))}
    </article>
  );
}
