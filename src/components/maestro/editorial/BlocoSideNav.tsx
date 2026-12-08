import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Ban,
  Bot,
  ChevronRight,
  Check,
  Lock,
  Menu,
  Search,
} from 'lucide-react';
import type { ContentBlock, ProgramBlock, ProgramDay } from '@/data/maestro/types';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { stripLeadingEmoji } from './emoji-icon';
import { isToolUnlocked } from '@/data/maestro/unlock-utils';

/**
 * Product-specific data the BlocoSideNav needs to render. Both Maestro and
 * Atlas pass their own config so the component itself stays product-agnostic
 * — no maestro hooks, no maestro routes, no maestro assets baked in.
 */
export interface SideNavConfig {
  /** Full day list to render in the sidebar tree. */
  program: ProgramDay[];
  /** URL prefix used to construct cross-bloco / cross-day links. */
  routePrefix: string;
  /** Used in aria-labels + as the text fallback when logoSrc is omitted. */
  productLabel: string;
  /** Product theme wrapper classes (e.g. 'maestro-theme dark'). The mobile
   *  Sheet portals to <body>, outside the layout's themed div, so it needs
   *  the theme re-applied or it renders with the default (light) tokens. */
  themeClass: string;
  /** Optional wordmark image; falls back to product label text. */
  logoSrc?: string;
  isAdmin: boolean;
  unlockedTools: Set<number>;
  /** Tools shown in the bottom Ferramentas section. Pass [] to hide the section entirely. */
  tools: Array<{ id: number; label: string; path: string; Icon: typeof Bot }>;
  /** Returns true if the given activity_key has been completed by the current user. */
  isCompleted: (activityKey: string) => boolean;
  /**
   * BRL-340: atividades que o cliente marcou como "não possuo esses dados".
   * Ganham marcador próprio — mostrar o mesmo check de concluída afirmaria um
   * trabalho que ele explicitamente não fez. Opcional: Salus/Atlas ainda não
   * têm skip e não passam nada.
   */
  isSkipped?: (activityKey: string) => boolean;
  /** Optional resolver returning the human title for an activity_key. When
   *  provided and it returns a non-empty string, the sidebar shows that
   *  title verbatim instead of the slug-derived fallback. */
  activityTitleResolver?: (activityKey: string) => string | undefined;
}

export interface TocEntry {
  id: string;
  label: string;
  sectionNumber: number;
  level: 2 | 3;
  isActivity?: boolean;
  /** Present only for activity entries — used to check completion state. */
  activityKey?: string;
}

/**
 * Stable id for an H2/H3 at sequential heading counter `n`. Must match the id
 * set by `Heading` in ContentRenderer.tsx.
 */
export function sectionIdFor(counter: number): string {
  return `maestro-section-${counter}`;
}

/** Proper Portuguese labels for keys whose auto-generated form loses accents or prepositions. */
const ACTIVITY_LABEL_OVERRIDES: Record<string, string> = {
  // Branding
  'bloco-2-audit-10-dimensoes':       'Auditoria 10 Dimensões',
  'bloco-3-missao':                   'Missão',
  'bloco-3-visao':                    'Visão',
  'bloco-5-tom-de-voz':               'Tom de Voz',
  'bloco-6-jornada-cliente':          'Jornada do Cliente',
  'bloco-7-calendario-conteudo':      'Calendário de Conteúdo',
  'bloco-8-zmot-reveal':              'ZMOT Reveal',
  'bloco-9-impacto-branding':         'Impacto do Branding',
  // Marketing
  'mkt-bloco-1-diagnostico-empresario': 'Diagnóstico do Empresário',
  'mkt-bloco-2-atrito-jornada':       'Atrito na Jornada',
  'mkt-bloco-3-swot':                 'SWOT',
  'mkt-bloco-4-canais-midia':         'Canais e Mídia',
  'mkt-bloco-4-ia-anuncios':          'IA nos Anúncios',
  'mkt-bloco-5-oferta-irresistivel':  'Oferta Irresistível',
  'mkt-bloco-5-stack-marketing':      'Stack de Marketing',
  'mkt-bloco-5-email-nutricao':       'Email de Nutrição',
  // Vendas
  'vendas-bloco-1-mapa-consciencia':  'Mapa de Consciência',
  'vendas-bloco-3-icp':               'ICP',
  'vendas-bloco-3-script-vendas':     'Script de Vendas',
  'vendas-bloco-6-mapa-objecoes':     'Mapa de Objeções',
  'vendas-bloco-6-stack-tecnologia':  'Stack de Tecnologia',
  'vendas-bloco-7-sla-mkt-vendas':    'SLA Mkt/Vendas',
  'vendas-bloco-8-regua-pos-venda':   'Régua Pós-Venda',
  'vendas-bloco-9-mql-sql-sla':       'MQL / SQL / SLA',
  'vendas-bloco-9-playbook-diagnostico': 'Diagnóstico de Playbook',
  'vendas-bloco-10-regua-relacionamento': 'Régua de Relacionamento',
  'vendas-bloco-5-proxima-contratacao': 'Próxima Contratação',
  // IA
  'ia-bloco-2-radar-gargalos':        'Radar de Gargalos',
  'ia-bloco-3-blueprint-automacao':   'Blueprint de Automação',
  'ia-bloco-5-raio-x-pipeline':       'Raio-X do Pipeline',
  'ia-bloco-7-governanca-ia':         'Governança de IA',
  'ia-bloco-7-maturidade-ia':         'Maturidade em IA',
  // Turing
  'turing-event-chat':                'Teste de Turing',
  // Atlas — Dia 1
  'd1-b1-triade-168h':                'Tríade do Tempo (168h)',
  'd1-b1-pareto-20-80':               'Pareto 80/20',
  'd1-b1-eisenhower':                 'Matriz de Eisenhower',
  'd1-b1-quadrante-dono':             'Quadrante do Dono',
  'd1-b1-matriz-delegacao':           'Matriz de Delegação',
  'd1-b1-time-blocking':              'Time Blocking',
  'd1-b2-fase-empresa':               'Mapa das 4 Fases',
  'd1-b2-raio-x-360':                 'Raio-X 360°',
  'd1-b2-swot-area-critica':          'SWOT da Área Crítica',
  'd1-b2-cinco-porques':              '5 Porquês',
  'd1-b3-cinco-forcas':               '5 Forças de Porter',
  'd1-b3-bmc':                        'Business Model Canvas',
  'd1-b3-okr':                        'OKRs',
  'd1-b4-jtbd':                       'JTBD do Cliente',
  'd1-b4-service-blueprint':          'Service Blueprint',
  'd1-b4-conexao-jtbd-blueprint':     'Conexão JTBD × Blueprint',
  'd1-b4-matriz-maturidade':          'Matriz de Maturidade',
  'd1-b5-plano-sucessao':             'Plano de Sucessão',
  'd1-b6-pacto':                      'Pacto de Implementação',
  'd1-b6-manifesto':                  'Manifesto Pessoal',
  'd1-b6-carta-futuro':               'Carta para o Futuro',
  // Atlas — Dia 3
  'd3-b1-dre':                        'DRE',
  'd3-b1-analise-vertical-horizontal':'Análise Vertical e Horizontal',
  'd3-b1-fluxo-caixa':                'Fluxo de Caixa',
  'd3-b1-mc-ponto-equilibrio':        'MC e Ponto de Equilíbrio',
  'd3-b1-ciclo-financeiro':           'Ciclo Financeiro',
  'd3-b1-endividamento':              'Endividamento',
  'd3-b1-prolabore-distribuicao':     'Pró-labore e Distribuição',
  'd3-b1-reserva-emergencia':         'Reserva de Emergência',
  'd3-b2-tres-logicas':               '3 Lógicas de Preço',
  'd3-b2-matriz-valor':               'Matriz de Valor',
  'd3-b2-valor-entregue':             'Valor Entregue',
  'd3-b2-pricing-psychology':         'Pricing Psychology',
  'd3-b2-matriz-bcg':                 'Matriz BCG',
  'd3-b2-estrategia-aumento':         'Estratégia de Aumento',
  'd3-b3-sindrome':                   'Síndrome do Empresário',
  'd3-b3-mapa-familia-empresa':       'Mapa Família × Empresa',
  'd3-b3-sucessao':                   'Sucessão',
  'd3-b3-acordo-saude':               'Acordo de Saúde',
  'd3-b4-diagnostico-cultura':        'Diagnóstico de Cultura',
  'd3-b4-quatro-elementos':           '4 Elementos da Cultura',
  'd3-b4-rituais':                    'Rituais',
  'd3-b4-comportamentos-por-valor':   'Comportamentos por Valor',
  'd3-b5-mito':                       'Mito MARCA',
  'd3-b5-marca-pratica':              'MARCA na Prática',
  'd3-b5-mapa-4-conversas':           'Mapa das 4 Conversas',
  'd3-b5-roteiro-conversa':           'Roteiro de Conversa',
  'd3-b6-reflexao-fechamento':        'Reflexão de Fechamento',
  'd3-b6-dashboard-kpis':             'Dashboard de KPIs',
  'd3-b6-plano-30-dias':              'Plano de 30 Dias',
  'd3-b6-manifesto-final':            'Manifesto Final',
  'd3-b6-pacto-implementacao':        'Pacto de Implementação',
};

/** Turn an activity_key like "bloco-3-golden-circle" into "Golden Circle". */
export function activityLabel(key: string): string {
  if (ACTIVITY_LABEL_OVERRIDES[key]) return ACTIVITY_LABEL_OVERRIDES[key];
  // Strip prefix codes:
  //   Atlas:   "d1-b2-", "d3-b1-" (dN-bM-)
  //   Maestro: "bloco-N-", "mkt-bloco-N-", "vendas-bloco-N-", "ia-bloco-N-"
  const cleaned = key
    .replace(/^d\d+-b\d+-/, '')
    .replace(/^(?:mkt-|vendas-|ia-)?bloco-\d+-/, '');
  return cleaned
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/** Extracts the ordered list of H2 + H3 headings and activities from a block
 *  array. When `titleResolver` is provided and returns a non-empty string for
 *  an activity_key, that title is used verbatim; otherwise we fall back to
 *  the slug-derived `activityLabel`. */
export function extractToc(
  blocks: ContentBlock[],
  titleResolver?: (key: string) => string | undefined,
): TocEntry[] {
  const entries: TocEntry[] = [];
  let counter = 0;
  for (const b of blocks) {
    if (b.type === 'heading' && (b.level === 2 || b.level === 3)) {
      counter += 1;
      entries.push({
        id: sectionIdFor(counter),
        label: stripLeadingEmoji(b.text).text,
        sectionNumber: counter,
        level: b.level,
      });
    }
    if (b.type === 'activity') {
      counter += 1;
      const resolved = titleResolver?.(b.activity_key);
      const label = resolved && resolved.trim().length > 0
        ? resolved
        : activityLabel(b.activity_key);
      entries.push({
        id: sectionIdFor(counter),
        label,
        sectionNumber: counter,
        level: 3,
        isActivity: true,
        activityKey: b.activity_key,
      });
    }
  }
  return entries;
}

interface BlocoSideNavProps {
  day: ProgramDay;
  bloco: ProgramBlock;
  config: SideNavConfig;
}

interface BlocoEntry {
  bloco: ProgramBlock;
  toc: TocEntry[];
}

interface DayEntry {
  day: ProgramDay;
  blocos: BlocoEntry[];
}

/**
 * Full-height left sidebar that indexes every day, bloco, and section in the
 * program. Only the module currently in use is expanded; other modules stay
 * collapsed. Clicking a bloco navigates directly to its content.
 */
export function BlocoSideNav({ day, bloco, config }: BlocoSideNavProps) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [ferramentasExpanded, setFerramentasExpanded] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [currentModuleCollapsed, setCurrentModuleCollapsed] = useState(false);
  const [currentBlocoCollapsed, setCurrentBlocoCollapsed] = useState(false);
  const activeBlocoRef = useRef<HTMLButtonElement | null>(null);
  // Section click made with the mobile Sheet open: the scroll must wait for
  // the Sheet to fully close (Radix locks body scroll while it's open, which
  // turns window.scrollTo into a no-op). Stash the target and scroll from the
  // Sheet's onCloseAutoFocus, which fires after the close completes.
  const pendingSectionRef = useRef<string | null>(null);
  const { program, routePrefix, productLabel, themeClass, logoSrc, isAdmin, unlockedTools, tools, isCompleted, isSkipped, activityTitleResolver } = config;

  // Navigating to a different module auto-expands it (reset the manual collapse).
  useEffect(() => {
    setCurrentModuleCollapsed(false);
  }, [day.day]);

  // Navigating to a different bloco auto-expands its TOC (reset the manual collapse).
  useEffect(() => {
    setCurrentBlocoCollapsed(false);
  }, [day.day, bloco.id]);

  // After the active bloco changes, the sidebar list reflows (previous module
  // collapses, new module expands). Keep the clicked item in view.
  useEffect(() => {
    activeBlocoRef.current?.scrollIntoView({ block: 'nearest' });
  }, [day.day, bloco.id]);

  const allDays: DayEntry[] = useMemo(
    () =>
      program.map((d) => ({
        day: d,
        blocos: d.blocos.filter((b) => !b.hidden).map((b) => ({
          bloco: b,
          toc: extractToc(b.blocks, activityTitleResolver),
        })),
      })),
    [program, activityTitleResolver],
  );

  const trimmedQuery = query.trim().toLowerCase();
  const isSearching = trimmedQuery.length > 0;

  const visibleDays = useMemo(() => {
    if (!isSearching) return allDays;
    return allDays
      .map(({ day: d, blocos }) => {
        const dayMatches =
          d.title.toLowerCase().includes(trimmedQuery) ||
          d.tabLabel.toLowerCase().includes(trimmedQuery);
        const matchingBlocos = blocos
          .map(({ bloco: b, toc }) => {
            const titleMatches = b.title.toLowerCase().includes(trimmedQuery);
            const matchingToc = toc.filter((t) =>
              t.label.toLowerCase().includes(trimmedQuery),
            );
            if (dayMatches || titleMatches) return { bloco: b, toc };
            if (matchingToc.length > 0) return { bloco: b, toc: matchingToc };
            return null;
          })
          .filter((e): e is BlocoEntry => e !== null);
        if (dayMatches || matchingBlocos.length > 0) {
          return { day: d, blocos: matchingBlocos };
        }
        return null;
      })
      .filter((e): e is DayEntry => e !== null);
  }, [allDays, isSearching, trimmedQuery]);

  const visibleFerramentas = useMemo(() => {
    if (!isSearching) return tools;
    return tools.filter((f) => f.label.toLowerCase().includes(trimmedQuery));
  }, [isSearching, trimmedQuery, tools]);

  // Only the current module is expanded (collapsible by the user via its
  // header); search expands everything so hits are discoverable.
  const isDayExpanded = (dayNum: number): boolean => {
    if (isSearching) return true;
    if (dayNum === day.day) return !currentModuleCollapsed;
    return false;
  };

  // The TOC of the currently-rendered bloco is shown (collapsible by the
  // user via its header); other blocos stay collapsed.
  const isBlocoExpanded = (dayNum: number, blocoId: number): boolean => {
    if (isSearching) return true;
    if (dayNum === day.day && blocoId === bloco.id) return !currentBlocoCollapsed;
    return false;
  };

  // IntersectionObserver tracks the active section inside the currently
  // rendered bloco only (other blocos' sections don't exist on this page).
  const currentToc = useMemo(() => {
    const d = allDays.find((e) => e.day.day === day.day);
    return d?.blocos.find((e) => e.bloco.id === bloco.id)?.toc ?? [];
  }, [allDays, day.day, bloco.id]);

  useEffect(() => {
    if (currentToc.length === 0) return;

    const targets = currentToc
      .map((e) => document.getElementById(e.id))
      .filter((el): el is HTMLElement => !!el);
    if (targets.length === 0) return;

    let currentTops = new Map<string, number>();

    const recomputeActive = () => {
      let active: string | null = null;
      const threshold = window.innerHeight * 0.35;
      for (const el of targets) {
        const top = currentTops.get(el.id) ?? el.getBoundingClientRect().top;
        if (top <= threshold) active = el.id;
      }
      setActiveId(active ?? targets[0].id);
    };

    const io = new IntersectionObserver(
      (records) => {
        for (const r of records) {
          currentTops.set(r.target.id, r.boundingClientRect.top);
        }
        recomputeActive();
      },
      { rootMargin: '0px 0px -65% 0px', threshold: [0, 1] },
    );
    for (const el of targets) io.observe(el);
    currentTops = new Map(
      targets.map((el) => [el.id, el.getBoundingClientRect().top]),
    );
    recomputeActive();
    return () => io.disconnect();
  }, [currentToc]);

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (!el) return;
    // Bloco pages scroll inside the layout's <main> (overflow-auto), not on
    // the window — scrollIntoView reaches whichever ancestor scrolls.
    el.style.scrollMarginTop = '24px';
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el.classList.remove('maestro-flash');
    // Force reflow so re-adding the class restarts the animation
    void el.offsetWidth;
    el.classList.add('maestro-flash');
    el.addEventListener('animationend', () => el.classList.remove('maestro-flash'), { once: true });
  };

  const handleSectionClick = (
    parentDayNum: number,
    parentBlocoId: number,
    sectionId: string,
  ) => {
    if (parentDayNum === day.day && parentBlocoId === bloco.id) {
      // Update immediately — don't wait for the IntersectionObserver to fire.
      setActiveId(sectionId);
      if (mobileOpen) {
        pendingSectionRef.current = sectionId;
        setMobileOpen(false);
      } else {
        scrollToSection(sectionId);
      }
      return;
    }
    setMobileOpen(false);
    navigate(
      `${routePrefix}/dia/${parentDayNum}/bloco/${parentBlocoId}#${sectionId}`,
    );
  };

  const handleDayHeaderClick = (targetDay: ProgramDay) => {
    // Clicking the current module toggles its expanded state locally.
    // Clicking a different module navigates to its first bloco (which
    // auto-expands it via the effect on day.day).
    if (targetDay.day === day.day) {
      setCurrentModuleCollapsed((v) => !v);
      return;
    }
    const firstBloco = targetDay.blocos[0];
    if (!firstBloco) return;
    setMobileOpen(false);
    navigate(`${routePrefix}/dia/${targetDay.day}/bloco/${firstBloco.id}`);
  };

  const handleBlocoHeaderClick = (
    parentDayNum: number,
    parentBlocoId: number,
  ) => {
    if (parentDayNum === day.day && parentBlocoId === bloco.id) {
      // Clicking the current bloco toggles its TOC expanded state.
      setCurrentBlocoCollapsed((v) => !v);
      return;
    }
    setMobileOpen(false);
    navigate(`${routePrefix}/dia/${parentDayNum}/bloco/${parentBlocoId}`);
  };

  // Panel body shared by the desktop <aside> and the mobile Sheet. All state
  // lives in this component, so search/collapse survive switching hosts.
  // `inSheet` gates the active-bloco ref: it must track the desktop instance
  // only, otherwise the Sheet's unmount nulls it out.
  const renderNavPanel = (inSheet: boolean) => (
    <>
      {/* Brand header — logo links back to the dashboard so it matches the
          product's top-bar logo behavior. Falls back to text when no logo. */}
      <div className="px-5 pt-5 pb-4 border-b border-border/60 bg-gradient-to-br from-primary/[0.06] to-transparent">
        <Link
          to={routePrefix}
          onClick={() => setMobileOpen(false)}
          aria-label={`Voltar ao painel do ${productLabel}`}
          className="inline-block rounded-md outline-none focus-visible:ring-2 focus-visible:ring-primary transition-opacity hover:opacity-80"
        >
          {logoSrc ? (
            <img
              src={logoSrc}
              alt={productLabel}
              className="h-7 w-auto max-w-[180px] object-contain object-left"
            />
          ) : (
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-primary via-primary/80 to-primary/60">
                <span className="text-base font-black text-primary-foreground">
                  {productLabel.charAt(0)}
                </span>
              </span>
              <span className="text-lg font-bold tracking-tight">{productLabel}</span>
            </div>
          )}
        </Link>
        <p className="mt-3 text-xs font-bold uppercase tracking-[0.22em] text-primary">
          Programa completo
        </p>
      </div>

      {/* Search */}
      <div className="px-4 pt-4 pb-3 border-b border-border/40">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar módulo, bloco ou seção…"
            className="pl-9 h-10 text-base bg-background/60"
            aria-label="Buscar módulo, bloco ou seção"
          />
        </div>
      </div>

      {/* Day list + Ferramentas */}
      <div className="flex-1 overflow-y-auto thin-scrollbar px-3 py-3 space-y-4">
        {visibleDays.length === 0 && visibleFerramentas.length === 0 && (
          <p className="px-3 py-6 text-xs text-muted-foreground text-center">
            Nenhum resultado para "{query}".
          </p>
        )}
        {visibleDays.length > 0 && (
          <ul className="space-y-2">
            {visibleDays.map(({ day: d, blocos }) => {
              const dayExpanded = isDayExpanded(d.day);
              const isCurrentDay = d.day === day.day;
              return (
                <li key={d.day}>
                  <button
                    type="button"
                    onClick={() => handleDayHeaderClick(d)}
                    aria-expanded={dayExpanded}
                    className={[
                      'w-full flex items-center gap-2 rounded-lg px-2 py-2 text-left transition-colors',
                      isCurrentDay
                        ? 'bg-muted/70'
                        : 'hover:bg-muted/50',
                    ].join(' ')}
                  >
                    <ChevronRight
                      className={[
                        'w-3.5 h-3.5 shrink-0 transition-transform',
                        dayExpanded ? 'rotate-90' : '',
                        isCurrentDay ? 'text-foreground' : 'text-muted-foreground',
                      ].join(' ')}
                    />
                    <span
                      className={[
                        'shrink-0 text-xs font-bold uppercase tracking-[0.18em]',
                        isCurrentDay ? 'text-foreground' : 'text-muted-foreground',
                      ].join(' ')}
                    >
                      Módulo {d.day}
                    </span>
                    <span
                      className={[
                        'min-w-0 flex-1 text-base font-semibold truncate',
                        isCurrentDay ? 'text-foreground' : 'text-foreground/80',
                      ].join(' ')}
                    >
                      {d.tabLabel}
                    </span>
                  </button>

                  {dayExpanded && (
                    <ul className="mt-1 ml-2 pl-2 border-l border-border/60 space-y-0.5">
                      {blocos.map(({ bloco: b, toc }) => {
                        const blocoExpanded = isBlocoExpanded(d.day, b.id);
                        const isCurrent =
                          d.day === day.day && b.id === bloco.id;
                        const hasH2 = toc.some((t) => t.level === 2);
                        return (
                          <li key={b.id}>
                            <button
                              type="button"
                              ref={!inSheet && isCurrent ? activeBlocoRef : undefined}
                              onClick={() =>
                                handleBlocoHeaderClick(d.day, b.id)
                              }
                              aria-expanded={blocoExpanded}
                              className={[
                                'group w-full flex items-center gap-2 rounded-md px-2 py-1.5 text-left transition-colors',
                                isCurrent
                                  ? 'bg-muted/70 text-foreground'
                                  : 'hover:bg-muted/60 text-foreground/90',
                              ].join(' ')}
                            >
                              <ChevronRight
                                className={[
                                  'w-3 h-3 shrink-0 transition-transform text-muted-foreground',
                                  blocoExpanded ? 'rotate-90' : '',
                                  isCurrent ? 'text-foreground' : '',
                                ].join(' ')}
                              />
                              <span
                                className={[
                                  'shrink-0 text-xs font-bold uppercase tracking-wider tabular-nums px-1.5 py-0.5 rounded whitespace-nowrap',
                                  isCurrent
                                    ? 'bg-foreground/15 text-foreground'
                                    : 'bg-muted text-muted-foreground',
                                ].join(' ')}
                              >
                                Bloco {b.displayId ?? b.id}
                              </span>
                              <span
                                className={[
                                  'min-w-0 flex-1 text-[15px] leading-snug line-clamp-2',
                                  isCurrent ? 'font-semibold' : '',
                                ].join(' ')}
                              >
                                {b.title}
                              </span>
                            </button>

                            {blocoExpanded && toc.length > 0 && (
                              <ol className="mt-0.5 mb-1 ml-5 pl-2 border-l border-border/60 space-y-0.5">
                                {toc.map((e) => {
                                  const active = isCurrent && activeId === e.id;
                                  const isSubordinate =
                                    hasH2 && e.level === 3;
                                  const activityDone =
                                    e.isActivity && !!e.activityKey && isCompleted(e.activityKey);
                                  // BRL-340: pulada usa o mesmo tratamento
                                  // apagado de concluída (sai do caminho
                                  // crítico), mas com ícone distinto.
                                  const activitySkipped =
                                    e.isActivity &&
                                    !!e.activityKey &&
                                    !activityDone &&
                                    !!isSkipped?.(e.activityKey);
                                  const activityResolved = activityDone || activitySkipped;
                                  return (
                                    <li key={e.id}>
                                      <button
                                        type="button"
                                        disabled={activityDone && !isAdmin}
                                        aria-disabled={activityDone && !isAdmin ? true : undefined}
                                        title={activityDone && !isAdmin ? 'Atividade concluída' : undefined}
                                        onClick={() =>
                                          handleSectionClick(d.day, b.id, e.id)
                                        }
                                        className={[
                                          'w-full text-left flex items-start gap-2 rounded-md py-1.5 pr-2 leading-snug transition-colors',
                                          isSubordinate ? 'pl-4 text-sm' : 'pl-2 text-sm',
                                          e.isActivity
                                            ? activityDone
                                              ? [
                                                  'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-medium',
                                                  isAdmin ? 'hover:bg-emerald-500/15' : 'cursor-default',
                                                  active ? 'ring-1 ring-emerald-500/40 font-semibold' : '',
                                                ].join(' ')
                                              : activityResolved
                                              ? active
                                                ? 'bg-muted/80 text-foreground font-semibold ring-1 ring-border'
                                                : 'bg-muted/50 text-muted-foreground font-medium hover:bg-muted/70 hover:text-foreground'
                                              : active
                                                ? 'bg-gradient-to-r from-primary/20 via-primary/10 to-transparent text-foreground font-semibold ring-1 ring-primary/25'
                                                : 'bg-gradient-to-r from-primary/10 via-primary/5 to-transparent text-primary font-medium hover:from-primary/15 hover:via-primary/8'
                                            : active
                                              ? 'bg-primary/12 text-foreground font-semibold'
                                              : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                                        ].join(' ')}
                                      >
                                        {e.isActivity && activityDone && (
                                          <span className="shrink-0 mt-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500/20">
                                            <Check className="h-2.5 w-2.5 text-emerald-500" />
                                          </span>
                                        )}
                                        {e.isActivity && activitySkipped && (
                                          <span
                                            title="Você marcou que não possui esses dados"
                                            className="shrink-0 mt-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-muted-foreground/15"
                                          >
                                            <Ban className="h-2.5 w-2.5 text-muted-foreground/70" />
                                          </span>
                                        )}
                                        {e.isActivity && !activityResolved && (
                                          <span className="shrink-0 mt-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-primary/20">
                                            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                                          </span>
                                        )}
                                        {!e.isActivity && (
                                          <span
                                            className={[
                                              'shrink-0 mt-px text-[11px] font-bold tabular-nums tracking-tight',
                                              active ? 'text-primary' : 'text-muted-foreground/70',
                                            ].join(' ')}
                                          >
                                            {String(e.sectionNumber).padStart(2, '0')}
                                          </span>
                                        )}
                                        <span className="line-clamp-3">
                                          {e.label}
                                        </span>
                                      </button>
                                    </li>
                                  );
                                })}
                              </ol>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {visibleFerramentas.length > 0 && (() => {
          const ferramentasOpen = isSearching || ferramentasExpanded;
          return (
            <div className="pt-2 border-t border-border/40">
              <button
                type="button"
                onClick={() => setFerramentasExpanded((v) => !v)}
                aria-expanded={ferramentasOpen}
                className="w-full flex items-center gap-2 rounded-lg px-2 py-2 text-left transition-colors hover:bg-muted/50"
              >
                <ChevronRight
                  className={[
                    'w-3.5 h-3.5 shrink-0 transition-transform text-muted-foreground',
                    ferramentasOpen ? 'rotate-90' : '',
                  ].join(' ')}
                />
                <span className="text-xs font-bold uppercase tracking-[0.22em] text-muted-foreground">
                  Ferramentas
                </span>
              </button>

              {ferramentasOpen && (
                <ul className="mt-0.5 space-y-0.5">
                  {visibleFerramentas.map(({ id, label, path, Icon }) => {
                    const unlocked = isAdmin || isToolUnlocked(id, unlockedTools);
                    return (
                      <li key={path}>
                        <button
                          type="button"
                          disabled={!unlocked}
                          aria-disabled={!unlocked}
                          onClick={
                            unlocked
                              ? () => {
                                  setMobileOpen(false);
                                  navigate(path);
                                }
                              : undefined
                          }
                          className={[
                            'group w-full flex items-center gap-2.5 rounded-md px-2 py-2 text-left transition-colors',
                            unlocked
                              ? 'hover:bg-muted/60 cursor-pointer'
                              : 'cursor-not-allowed opacity-60',
                          ].join(' ')}
                        >
                          <Icon strokeWidth={2} className="shrink-0 w-4 h-4 text-foreground" />
                          <span className="min-w-0 flex-1 text-sm text-foreground truncate">
                            {label}
                          </span>
                          {!unlocked && (
                            <Lock className="shrink-0 w-3.5 h-3.5 text-primary/70" />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })()}
      </div>
    </>
  );

  return (
    <>
      <aside
        aria-label="Navegação do programa"
        // z-40 puts the sidebar above the MaestroLayout sticky header (z-30)
        // so it cleanly owns its column without being painted over by the
        // header's translucent bg. Stays below shadcn modals (z-50).
        className="hidden lg:flex fixed inset-y-0 left-0 z-40 flex-col w-72 xl:w-80 h-screen border-r border-border bg-card/95 backdrop-blur-xl shadow-xl overflow-hidden"
      >
        {renderNavPanel(false)}
      </aside>

      {/* Below lg the <aside> doesn't exist — a floating button opens the
          same panel in a left Sheet so mobile users can still navigate the
          program (BRL-133). */}
      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        aria-label="Abrir navegação do programa"
        className="lg:hidden fixed bottom-4 left-4 z-40 inline-flex items-center gap-2 rounded-full bg-primary text-primary-foreground pl-4 pr-5 py-3 text-sm font-semibold shadow-lg shadow-primary/30 transition-transform active:scale-95"
      >
        <Menu className="w-4 h-4" />
        Programa
      </button>
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent
          side="left"
          aria-describedby={undefined}
          onCloseAutoFocus={(e) => {
            const sectionId = pendingSectionRef.current;
            if (!sectionId) return;
            pendingSectionRef.current = null;
            // Don't restore focus to the FAB — it would fight the scroll.
            e.preventDefault();
            // Wait a frame so the scroll lock release has been flushed.
            requestAnimationFrame(() => scrollToSection(sectionId));
          }}
          className={`${themeClass} lg:hidden w-[85vw] max-w-80 p-0 gap-0 flex flex-col bg-card text-foreground overflow-hidden`}
        >
          <SheetTitle className="sr-only">Navegação do programa</SheetTitle>
          {renderNavPanel(true)}
        </SheetContent>
      </Sheet>
    </>
  );
}
