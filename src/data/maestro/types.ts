export interface CategoryCard {
  /** A single emoji. If omitted, falls back to the first letter of the title. */
  icon?: string;
  title: string;
  /** Short description shown under the title. */
  subtitle?: string;
  /** Short text chips shown inside the card. */
  tags: string[];
}

export interface FeatureCardTrack {
  /** Eyebrow label shown above the chip row. */
  label?: string;
  items: string[];
}

export interface FeatureCardAttribute {
  label: string;
  value: string;
}

export interface FeatureCard {
  /** A single emoji. */
  icon?: string;
  title: string;
  subtitle?: string;
  /** Small pill rendered in the top-right (e.g. "Fácil", "OpenAI"). */
  badge?: string;
  /** Key / value rows rendered as a definition list inside the card. */
  attributes?: FeatureCardAttribute[];
  /** One or more labeled chip groups inside the card body. */
  tracks?: FeatureCardTrack[];
  /** Single short line at the bottom — "Quando usar…" style. */
  highlight?: string;
}

export type ContentBlock =
  | { type: 'heading'; text: string; level: 2 | 3 | 4 }
  | { type: 'paragraph'; text: string }
  | { type: 'list'; items: string[]; ordered?: boolean }
  | { type: 'table'; headers: string[]; rows: string[][] }
  /** Grid of category cards — better than a 3-col table when content is
      "Category | What it covers | Tool list". Replaces the `table` shape
      and adds an emoji + color accent per category. */
  | { type: 'category_cards'; items: CategoryCard[] }
  /** Richer card grid: supports a badge, an attribute list, chip tracks
      (with optional per-track labels), and a highlight line. Good for
      tool catalogs, AI comparisons, and stack-by-profile tables. */
  | { type: 'feature_cards'; columns?: 2 | 3; items: FeatureCard[] }
  | { type: 'callout'; text: string; variant?: 'warning' | 'info' | 'highlight' }
  | { type: 'example'; title?: string; text: string }
  | { type: 'exercise'; title: string; instructions: string; items?: string[]; duration?: string }
  | { type: 'prompt'; title?: string; template: string }
  /** Horizontal flow / cadence diagram. Nodes are rendered as chips connected
      by arrows. Use for linear process progressions (e.g. lead follow-up
      cadence: 30min → 3h → 1d → …). */
  | { type: 'flow_timeline'; nodes: { label: string; hint?: string; terminal?: boolean }[] }
  /** Numbered phase cards — grid of phases, each with an objective and a
      list of steps/actions. Use for multi-stage processes (e.g. follow-up
      phases: primeiro atendimento, pós-proposta, fechamento, pós-venda). */
  | {
      type: 'phase_cards';
      columns?: 2 | 3;
      items: {
        /** Optional: a single emoji rendered in the badge. Takes precedence over `number`. */
        icon?: string;
        number?: number;
        title: string;
        objective?: string;
        steps: string[];
      }[];
    }
  /** Iceberg illustration — two zones (visible tip / hidden mass) with items
      pinned above and below the waterline. Great for visualizing "what you
      see vs. what sustains it" content (e.g. the branding iceberg). */
  | {
      type: 'iceberg';
      visible: {
        label: string;
        percentage?: string;
        description?: string;
        items: string[];
      };
      hidden: {
        label: string;
        percentage?: string;
        description?: string;
        items: string[];
      };
    }
  | {
      type: 'activity';
      activity_key: string;
      /** Discriminator between the three flavours of interactive block:
       *   'aplique' (default) — Aplique-Agora exercise. Counts as an atividade.
       *   'ia_tool'            — IA-na-Prática chat tool. Not counted as atividade.
       *   'revisor'            — Revisor IA end-of-block validator. Not counted.
       * Maestro never sets this — its activities are all aplique-equivalent.
       * Atlas uses it to keep the "atividade" count honest. */
      kind?: 'aplique' | 'ia_tool' | 'revisor';
    };

export interface ProgramBlock {
  id: number;
  title: string;
  description: string;
  blocks: ContentBlock[];
  /** When true, the bloco is hidden from users without an event enrollment
      (i.e. paid subscribers). */
  eventOnly?: boolean;
  /** When true, the bloco is hidden from everyone — omitted from nav/sidebar
      and its route redirects. Kept in the array so linear unlock positions
      (derived from `modules`) stay stable. */
  hidden?: boolean;
  /** User-facing bloco number, annotated at runtime by useMaestroProgram as
      the 1-based index among the day's visible blocos — so numbering stays
      contiguous when a bloco is hidden. `id` remains the route/unlock key. */
  displayId?: number;
}

export interface ModuleSummary {
  id: number;
  title: string;
  topics: string[];
}

export interface ProgramDay {
  day: number;
  title: string;
  subtitle: string;
  description: string;
  available: boolean;
  blocos: ProgramBlock[];
  tabLabel: string;
  heroDescription: string;
  horario: string;
  foco: string;
  modules: ModuleSummary[];
}
