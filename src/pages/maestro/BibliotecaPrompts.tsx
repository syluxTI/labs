import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  Search,
  Palette,
  Megaphone,
  Handshake,
  Compass,
  HeartHandshake,
  Award,
  Cog,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Check,
  ClipboardCopy,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { maestroProgram } from '@/data/maestro/program';
import type { ContentBlock, ProgramBlock, ProgramDay } from '@/data/maestro/types';
import { ACTIVITY_PROMPTS } from '@/components/maestro/activities/activity-prompts';
import { renderTemplateWithHighlights } from '@/components/maestro/activities/shared/promptHighlights';
import { LIBRARY_PROMPTS } from '@/data/maestro/prompt-library';
import { comRegrasDeEstilo } from '@/lib/ia/estilo-ia';

// ─── Areas of application ───────────────────────────────────────────
// Prompts are grouped by *what they help the business do*, not by where
// they appear in the course. A prompt written inside the Branding manual
// might actually be an analysis/strategy tool — those live under the right
// functional bucket, not where they happen to be taught.

type AreaId =
  | 'branding'
  | 'marketing'
  | 'vendas'
  | 'estrategia'
  | 'experiencia'
  | 'autoridade'
  | 'operacoes';

interface AreaDef {
  id: AreaId;
  label: string;
  description: string;
  icon: LucideIcon;
}

const AREAS: AreaDef[] = [
  {
    id: 'estrategia',
    label: 'Estratégia & Diagnóstico',
    description: 'SWOT, auditorias, análises de funil e dashboards, identificação de gargalos.',
    icon: Compass,
  },
  {
    id: 'branding',
    label: 'Branding & Marca',
    description: 'Propósito, missão, visão, valores, posicionamento, tom de voz e identidade.',
    icon: Palette,
  },
  {
    id: 'marketing',
    label: 'Marketing & Conteúdo',
    description: 'Calendário editorial, iscas digitais, anúncios, roteiros de reels e e-mails.',
    icon: Megaphone,
  },
  {
    id: 'vendas',
    label: 'Vendas & Comercial',
    description: 'ICP, scripts, objeções, follow-up, propostas, CRM e playbook comercial.',
    icon: Handshake,
  },
  {
    id: 'experiencia',
    label: 'Experiência do Cliente',
    description: 'Jornada, touchpoints, régua de pós-venda e consistência de atendimento.',
    icon: HeartHandshake,
  },
  {
    id: 'autoridade',
    label: 'Marca Pessoal & Autoridade',
    description: 'Perfil do empresário, ZMOT, stories e construção de reputação digital.',
    icon: Award,
  },
  {
    id: 'operacoes',
    label: 'IA, Automação & Operações',
    description: 'Fundamentos de prompt, atendimento automático, recrutamento e planejamento.',
    icon: Cog,
  },
];

// Explicit classification table. Keys are either:
//   - an activity_key from the registry (for the copy-paste prompts that
//     sit on top of each activity), or
//   - a normalized title string from a `type: 'prompt'` block in the
//     course data (lowercased, without the "Prompt — " prefix).
// Anything not listed falls back to `operacoes`.
const AREA_BY_ACTIVITY_KEY: Record<string, AreaId> = {
  'bloco-2-audit-10-dimensoes': 'branding',
  'bloco-2-iceberg-mapping': 'branding',
  'bloco-3-missao': 'branding',
  'bloco-3-visao': 'branding',
  'bloco-3-valores': 'branding',
  'bloco-3-golden-circle': 'branding',
  'bloco-4-posicionamento': 'branding',
  'bloco-4-cinco-formas': 'branding',
  'bloco-5-brand-story': 'branding',
  'bloco-5-tom-de-voz': 'branding',
  'bloco-5-personalidade': 'branding',
  'bloco-6-touchpoints': 'experiencia',
  'bloco-6-jornada-cliente': 'experiencia',
  'bloco-7-calendario-conteudo': 'marketing',
  'bloco-8-zmot-reveal': 'autoridade',
  'bloco-8-perfil-pessoal': 'autoridade',
  'bloco-9-impacto-branding': 'estrategia',
  'bloco-10-brand-book': 'branding',
  'mkt-bloco-1-diagnostico-empresario': 'estrategia',
  'mkt-bloco-3-swot': 'estrategia',
  'mkt-bloco-4-canais-midia': 'marketing',
  'mkt-bloco-4-ia-anuncios': 'marketing',
  'mkt-bloco-5-stack-marketing': 'marketing',
  'mkt-bloco-5-email-nutricao': 'marketing',
  'mkt-bloco-7-dashboard': 'estrategia',
  'mkt-bloco-5-isca-digital': 'marketing',
  'vendas-bloco-3-icp': 'vendas',
  'vendas-bloco-3-script-vendas': 'vendas',
};

const AREA_BY_TITLE: Record<string, AreaId> = {
  // ── Branding ──
  'análise de avaliações reais': 'branding',
  'claude como entrevistador de branding': 'branding',
  'técnica dos 5 porquês': 'branding',
  '3 versões da declaração': 'branding',
  '3 versões da brand story': 'branding',
  'identificação de parceiros': 'branding',
  // ── Marketing & Conteúdo ──
  '5 versões de anúncio meta ads': 'marketing',
  'análise de campanha': 'marketing',
  'isca digital completa': 'marketing',
  '5 e-mails de nutrição': 'marketing',
  'calendário de 30 dias completo': 'marketing',
  'roteiro de reel': 'marketing',
  'múltiplas versões com ganchos diferentes': 'marketing',
  'calibrando estilo com exemplos': 'marketing',
  'roteiro de stories com 7 frames': 'autoridade',
  // ── Vendas ──
  'diagnóstico do processo comercial': 'vendas',
  'análise do funil com ia': 'vendas',
  'construção do icp com ia': 'vendas',
  'setup do crm com ia': 'vendas',
  'análise do funil + ações': 'vendas',
  'quebra de objeção (3 abordagens)': 'vendas',
  'sequência de follow-up pós-proposta': 'vendas',
  'proposta comercial estruturada': 'vendas',
  'alinhamento marketing ↔ vendas': 'vendas',
  'playbook completo com ia': 'vendas',
  // ── Estratégia ──
  'consultor de alinhamento': 'estrategia',
  'mapeamento de pontos de atrito': 'estrategia',
  'swot → 5 metas smart': 'estrategia',
  'identificação de gargalo + hipóteses': 'estrategia',
  'análise de dashboard mensal': 'estrategia',
  'análise de consistência': 'experiencia',
  'chatgpt como analista financeiro': 'estrategia',
  // ── Experiência do cliente ──
  'régua completa de pós-venda': 'experiencia',
  // ── Operações / Pessoas / IA ──
  'primeira mensagem automática': 'operacoes',
  'organizar faq como script': 'operacoes',
  'próxima melhor ação para um lead': 'operacoes',
  'job description + entrevista star': 'operacoes',
  'a linguagem do crescimento': 'operacoes',
};

function normalizeTitle(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^prompt\s*[—–-]\s*/i, '') // strip "Prompt — " prefix
    .normalize('NFKC');
}

function classifyByTitle(title: string): AreaId {
  const key = normalizeTitle(title);
  return AREA_BY_TITLE[key] ?? 'operacoes';
}

// ─── Types ──────────────────────────────────────────────────────────

interface PromptEntry {
  area: AreaId;
  title: string;
  template: string;
  /** Unique key for list rendering. */
  id: string;
}

// ─── Data collection ────────────────────────────────────────────────
// Prompts come from three sources but are surfaced as a single flat list —
// no references to where they appear in the course. Users don't care which
// bloco taught a prompt; they care about which business area it solves.

function collectAllPrompts(): PromptEntry[] {
  const out: PromptEntry[] = [];

  // (a) Standalone prompt library — curated, entrepreneur-focused prompts
  // that don't exist anywhere else in the course content.
  LIBRARY_PROMPTS.forEach((p) => {
    out.push({
      area: p.area as AreaId,
      title: p.title,
      template: comRegrasDeEstilo(p.template),
      id: p.id,
    });
  });

  // (b) Every `type: 'prompt'` block inside the maestro program — reused
  // here as standalone copy-paste prompts.
  maestroProgram.forEach((manual: ProgramDay) => {
    manual.blocos.forEach((bloco: ProgramBlock) => {
      bloco.blocks.forEach((block: ContentBlock, blockIdx: number) => {
        if (block.type === 'prompt') {
          const title = block.title ?? 'Prompt';
          out.push({
            area: classifyByTitle(title),
            title,
            template: comRegrasDeEstilo(block.template),
            id: `course-${manual.day}-${bloco.id}-${blockIdx}`,
          });
        }
      });
    });
  });

  // (c) Every activity-registry prompt.
  Object.entries(ACTIVITY_PROMPTS).forEach(([activityKey, prompt]) => {
    out.push({
      area: AREA_BY_ACTIVITY_KEY[activityKey] ?? classifyByTitle(prompt.title),
      title: prompt.title,
      template: comRegrasDeEstilo(prompt.template),
      id: `activity-${activityKey}`,
    });
  });

  return out;
}

// ─── Page ───────────────────────────────────────────────────────────

interface AreaGroup {
  area: AreaDef;
  prompts: PromptEntry[];
}

export default function BibliotecaPrompts() {
  const [query, setQuery] = useState('');
  const [activeAreaId, setActiveAreaId] = useState<AreaId | null>(null);
  const [openPrompt, setOpenPrompt] = useState<PromptEntry | null>(null);
  const carouselRef = useRef<HTMLDivElement | null>(null);

  const allPrompts = useMemo(() => collectAllPrompts(), []);

  const grouped = useMemo<AreaGroup[]>(() => {
    const byArea = new Map<AreaId, PromptEntry[]>();
    AREAS.forEach((a) => byArea.set(a.id, []));
    allPrompts.forEach((p) => byArea.get(p.area)?.push(p));

    // Sort alphabetically by title within each area — stable order, easy to scan.
    byArea.forEach((arr) =>
      arr.sort((a, b) => a.title.localeCompare(b.title, 'pt-BR')),
    );

    return AREAS.map((area) => ({ area, prompts: byArea.get(area.id) ?? [] })).filter(
      (g) => g.prompts.length > 0,
    );
  }, [allPrompts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return grouped;
    return grouped
      .map((g) => ({
        ...g,
        prompts: g.prompts.filter(
          (p) =>
            p.title.toLowerCase().includes(q) ||
            p.template.toLowerCase().includes(q) ||
            g.area.label.toLowerCase().includes(q),
        ),
      }))
      .filter((g) => g.prompts.length > 0);
  }, [grouped, query]);

  // Pick a default active area once we know which areas have prompts, and
  // keep it valid as search narrows the list.
  useEffect(() => {
    if (filtered.length === 0) {
      setActiveAreaId(null);
      return;
    }
    if (activeAreaId === null || !filtered.some((g) => g.area.id === activeAreaId)) {
      setActiveAreaId(filtered[0].area.id);
    }
  }, [filtered, activeAreaId]);

  const activeIndex = filtered.findIndex((g) => g.area.id === activeAreaId);
  const activeGroup = activeIndex >= 0 ? filtered[activeIndex] : null;
  const canPrev = filtered.length > 1 && activeIndex > 0;
  const canNext = filtered.length > 1 && activeIndex >= 0 && activeIndex < filtered.length - 1;

  const goTo = (idx: number) => {
    const g = filtered[idx];
    if (!g) return;
    setActiveAreaId(g.area.id);
  };

  // Scroll the active chip into view in the horizontal selector.
  useEffect(() => {
    if (!carouselRef.current || !activeAreaId) return;
    const el = carouselRef.current.querySelector<HTMLElement>(
      `[data-area-id="${activeAreaId}"]`,
    );
    el?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [activeAreaId]);

  const total = grouped.reduce((acc, g) => acc + g.prompts.length, 0);
  const visible = filtered.reduce((acc, g) => acc + g.prompts.length, 0);

  return (
    <div className="max-w-[88rem] mx-auto pb-16">
      <header className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary/10 via-card to-card border border-border/60 px-6 md:px-12 pt-10 md:pt-14 pb-10 md:pb-14 mb-8">
        <span
          aria-hidden="true"
          className="select-none pointer-events-none absolute -top-8 -right-6 md:-right-4 text-[10rem] md:text-[16rem] leading-none font-black tracking-tighter text-primary/[0.07]"
        >
          {total}
        </span>
        <p className="relative flex items-center gap-2 text-sm font-bold uppercase tracking-[0.25em] text-primary">
          <BookMarked className="w-3.5 h-3.5" />
          Biblioteca de Prompts
        </p>
        <h1 className="relative mt-5 text-3xl md:text-5xl font-black tracking-tight text-foreground leading-[1.05]">
          Prompts por área de aplicação
        </h1>
        <p className="relative mt-3 text-base md:text-lg text-muted-foreground leading-relaxed max-w-3xl">
          {total} prompts prontos para copiar, colar e adaptar. Agrupados pela
          área em que são aplicados no seu negócio — não pela ordem do curso.
        </p>

        <div className="relative mt-8 max-w-xl">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar prompt por título, conteúdo ou área…"
            className="pl-9 h-11"
          />
          {query && (
            <p className="mt-2 text-sm text-muted-foreground">
              {visible} de {total} prompts correspondem à busca.
            </p>
          )}
        </div>
      </header>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          Nenhum prompt corresponde a "{query}".
        </div>
      ) : (
        <>
          {/* Area carousel — horizontal chip strip with prev/next arrows */}
          <div className="sticky top-14 z-10 -mx-2 sm:mx-0 mb-6 rounded-xl border border-border/60 bg-card/90 backdrop-blur px-2 sm:px-3 py-2 flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-9 w-9 shrink-0"
              onClick={() => goTo(activeIndex - 1)}
              disabled={!canPrev}
              aria-label="Área anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <div
              ref={carouselRef}
              className="flex-1 min-w-0 flex gap-2 overflow-x-auto scrollbar-none py-1"
              style={{ scrollbarWidth: 'none' }}
            >
              {filtered.map((g) => {
                const Icon = g.area.icon;
                const active = g.area.id === activeAreaId;
                return (
                  <button
                    key={g.area.id}
                    type="button"
                    data-area-id={g.area.id}
                    onClick={() => setActiveAreaId(g.area.id)}
                    className={`inline-flex items-center gap-2 rounded-full border px-3 h-9 text-sm font-semibold whitespace-nowrap transition-colors shrink-0 ${
                      active
                        ? 'bg-primary text-primary-foreground border-primary'
                        : 'bg-background border-border text-foreground/75 hover:border-primary/50 hover:text-foreground'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {g.area.label}
                    <span
                      className={`inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1 rounded-full text-[11px] font-bold ${
                        active
                          ? 'bg-primary-foreground/20 text-primary-foreground'
                          : 'bg-muted text-muted-foreground'
                      }`}
                    >
                      {g.prompts.length}
                    </span>
                  </button>
                );
              })}
            </div>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-9 w-9 shrink-0"
              onClick={() => goTo(activeIndex + 1)}
              disabled={!canNext}
              aria-label="Próxima área"
            >
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>

          {/* Active area — header + prompt card grid */}
          {activeGroup && (
            <ActiveAreaPanel
              group={activeGroup}
              index={activeIndex}
              total={filtered.length}
              onOpenPrompt={setOpenPrompt}
            />
          )}
        </>
      )}

      {/* Modal with the full prompt */}
      <PromptModal
        entry={openPrompt}
        onClose={() => setOpenPrompt(null)}
      />
    </div>
  );
}

function ActiveAreaPanel({
  group,
  index,
  total,
  onOpenPrompt,
}: {
  group: AreaGroup;
  index: number;
  total: number;
  onOpenPrompt: (p: PromptEntry) => void;
}) {
  const Icon = group.area.icon;
  return (
    <section className="scroll-mt-24">
      <div className="mb-5 flex items-start gap-4">
        <span className="shrink-0 w-12 h-12 rounded-xl grid place-items-center border border-primary/25 bg-primary/10">
          <Icon className="w-6 h-6 text-primary" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold uppercase tracking-[0.22em] text-primary">
            Área {index + 1} de {total} · {group.prompts.length}{' '}
            {group.prompts.length === 1 ? 'prompt' : 'prompts'}
          </p>
          <h2 className="mt-1 text-xl md:text-2xl font-bold text-foreground leading-tight">
            {group.area.label}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground leading-snug max-w-2xl">
            {group.area.description}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {group.prompts.map((p) => (
          <PromptGridCard key={p.id} entry={p} onOpen={() => onOpenPrompt(p)} />
        ))}
      </div>
    </section>
  );
}

function PromptGridCard({
  entry,
  onOpen,
}: {
  entry: PromptEntry;
  onOpen: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(entry.template);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* noop */
    }
  };

  // First non-empty paragraph, clipped for the card preview.
  const preview = useMemo(() => {
    const firstChunk = entry.template
      .split(/\n{2,}/)
      .map((s) => s.trim())
      .find((s) => s.length > 0);
    return firstChunk ?? entry.template;
  }, [entry.template]);

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group relative flex h-full flex-col rounded-xl border border-border/60 bg-card p-4 text-left transition-all hover:border-primary/50 hover:shadow-md"
    >
      <div className="flex items-center gap-2 mb-3">
        <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 border border-primary/25 text-primary text-[10px] font-bold uppercase tracking-[0.18em] px-2 py-0.5">
          <Sparkles className="w-2.5 h-2.5" />
          Prompt
        </span>
      </div>
      <h3 className="text-sm font-bold text-foreground leading-snug line-clamp-2 mb-2">
        {entry.title}
      </h3>
      <p className="text-[13px] text-muted-foreground leading-snug line-clamp-3 mb-4">
        {preview}
      </p>
      <div className="mt-auto flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-primary group-hover:underline">
          Ver completo →
        </span>
        <span
          role="button"
          tabIndex={0}
          onClick={handleCopy}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleCopy(e as unknown as React.MouseEvent);
            }
          }}
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 h-7 text-[11px] font-semibold transition-colors ${
            copied
              ? 'border-emerald-500/50 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
              : 'border-border text-foreground/75 hover:border-primary/50 hover:text-primary bg-background'
          }`}
        >
          {copied ? (
            <>
              <Check className="w-3 h-3" />
              Copiado
            </>
          ) : (
            <>
              <ClipboardCopy className="w-3 h-3" />
              Copiar
            </>
          )}
        </span>
      </div>
    </button>
  );
}

function PromptModal({
  entry,
  onClose,
}: {
  entry: PromptEntry | null;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!entry) setCopied(false);
  }, [entry]);

  const handleCopy = async () => {
    if (!entry) return;
    try {
      await navigator.clipboard.writeText(entry.template);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* noop */
    }
  };

  return (
    <Dialog open={!!entry} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="maestro-theme dark max-w-3xl max-h-[85vh] overflow-hidden flex flex-col p-0 gap-0 border-border bg-background text-foreground">
        {entry && (
          <>
            <DialogHeader className="px-6 pt-6 pb-4 border-b border-border/60">
              <div className="flex items-center gap-2 mb-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 border border-primary/25 text-primary text-[11px] font-bold uppercase tracking-[0.18em] px-2.5 py-0.5">
                  <Sparkles className="w-3 h-3" />
                  Prompt
                </span>
              </div>
              <DialogTitle className="text-xl md:text-2xl font-bold leading-tight pr-10">
                {entry.title}
              </DialogTitle>
            </DialogHeader>

            <div className="relative flex-1 overflow-auto px-6 py-5 bg-muted/30 dark:bg-muted/15">
              <span
                aria-hidden="true"
                className="absolute left-4 top-6 bottom-6 w-[3px] rounded-full bg-primary/25"
              />
              <div className="pl-3 text-[15px] leading-[1.75] text-foreground/90 whitespace-pre-wrap">
                {renderTemplateWithHighlights(entry.template)}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-border/60 px-6 py-3">
              <Button
                type="button"
                onClick={handleCopy}
                className="gap-2"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4" />
                    Copiado
                  </>
                ) : (
                  <>
                    <ClipboardCopy className="w-4 h-4" />
                    Copiar prompt
                  </>
                )}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

