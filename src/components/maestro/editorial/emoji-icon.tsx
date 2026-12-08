import {
  Target,
  Settings,
  Briefcase,
  Users,
  Megaphone,
  DollarSign,
  Headphones,
  Pencil,
  Lightbulb,
  AlertTriangle,
  Bot,
  Rocket,
  Building2,
  Heart,
  Pin,
  Star,
  HelpCircle,
  Bookmark,
  Zap,
  Brain,
  type LucideIcon,
} from 'lucide-react';

/**
 * The content data (in src/data/maestro/*.ts) uses emoji as category markers.
 * We don't want emojis in the UI — this map replaces them with Lucide icons.
 *
 * Supports the `\uFE0F` variation selector that text editors add after some
 * emoji; the regex at the bottom strips both forms.
 */
const EMOJI_MAP: Record<string, LucideIcon> = {
  '🎯': Target,
  '⚙': Settings,
  '⚙️': Settings,
  '💼': Briefcase,
  '👥': Users,
  '📣': Megaphone,
  '💰': DollarSign,
  '🎧': Headphones,
  '✏': Pencil,
  '✏️': Pencil,
  '🖊': Pencil,
  '🖊️': Pencil,
  '💡': Lightbulb,
  '⚠': AlertTriangle,
  '⚠️': AlertTriangle,
  '🤖': Bot,
  '🚀': Rocket,
  '🏗': Building2,
  '🏗️': Building2,
  '💆': Heart,
  '📌': Pin,
  '⭐': Star,
  '★': Star,
  '❓': HelpCircle,
  '🔖': Bookmark,
  '⚡': Zap,
  '🧠': Brain,
};

// Matches any of our known emoji at the very start of a string, optionally
// followed by the \uFE0F variation selector and some whitespace.
const LEADING_EMOJI_RE = new RegExp(
  `^(${Object.keys(EMOJI_MAP)
    .map((e) => e.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&'))
    .join('|')})\uFE0F?\\s*`,
);

export interface StrippedEmoji {
  Icon: LucideIcon | null;
  text: string;
}

/**
 * If `raw` starts with an emoji from EMOJI_MAP, returns the matched Lucide
 * icon and the remaining text. Otherwise returns `{Icon: null, text: raw}`.
 */
export function stripLeadingEmoji(raw: string): StrippedEmoji {
  if (!raw) return { Icon: null, text: raw };
  const match = raw.match(LEADING_EMOJI_RE);
  if (!match) return { Icon: null, text: raw };
  const emoji = match[1];
  const Icon = EMOJI_MAP[emoji] ?? null;
  return { Icon, text: raw.slice(match[0].length) };
}

/**
 * Renders the text with an inline Lucide icon prefix if a known emoji leads it.
 * Falls back to plain text when no emoji is present.
 */
export function EmojiOrIcon({
  text,
  iconClassName = 'w-[1.1em] h-[1.1em] shrink-0 text-primary',
  wrapperClassName = 'inline-flex items-center gap-2 align-middle',
}: {
  text: string;
  iconClassName?: string;
  wrapperClassName?: string;
}) {
  const { Icon, text: cleaned } = stripLeadingEmoji(text);
  if (!Icon) return <>{text}</>;
  return (
    <span className={wrapperClassName}>
      <Icon className={iconClassName} aria-hidden="true" />
      <span>{cleaned}</span>
    </span>
  );
}
