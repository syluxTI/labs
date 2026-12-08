import { useMemo, useState, type ReactElement, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { fetchEffectiveAccess } from "@/lib/effective-access";
import { downloadPdf } from "@/components/core/pdf/pdf-base";
import { Loader2, Download, RotateCcw, ChevronRight, Search, History } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { ProgramDay } from "@/data/maestro/types";
import { ATLAS_ACTIVITY_FIELDS } from "@/data/atlas/activity-fields";
import { SALUS_ACTIVITY_FIELDS } from "@/data/salus/activity-fields";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Textarea } from "@/components/ui/textarea";
import { ResponseMarkdown } from "@/components/maestro/activities/shared/ResponseMarkdown";
import { toast } from "sonner";

/* ============================ clientes ============================ */

export interface ClientOption {
  id: string;
  name: string;
  email: string | null;
  company: string | null;
  products: string[];
  /** Cadastro do cliente — usado pelo filtro de data da aba Excluir módulos. */
  created_at: string | null;
}

/** Lista de clientes (não-internos) para o seletor da aba Atividades. */
export function useAtividadesClients() {
  return useQuery({
    queryKey: ["atividades-clients"],
    queryFn: async (): Promise<ClientOption[]> => {
      const [profilesRes, rolesRes, accessRes] = await Promise.all([
        // Sem embed companies: profiles.company_id agora é coluna sintetizada
        // da view (Fase 3 TI-390) — o nome da empresa é buscado à parte.
        supabase
          .from("profiles")
          .select("id, full_name, email, company_id, created_at")
          .order("full_name", { ascending: true }),
        supabase.schema("shared").from("user_roles_v2").select("user_id, role"),
        // Acesso efetivo (Fase 2 TI-390): users_companies ⋈ company_entitlements.
        fetchEffectiveAccess().then((rows) => ({ data: rows, error: null })),
      ]);
      if (profilesRes.error) throw profilesRes.error;

      const INTERNAL = new Set(["admin", "director", "consultant", "cs"]);
      const internal = new Set<string>();
      for (const r of rolesRes.data ?? []) {
        if (INTERNAL.has(r.role)) internal.add(r.user_id);
      }
      const productsByUser = new Map<string, Set<string>>();
      for (const a of accessRes.data ?? []) {
        const s = productsByUser.get(a.user_id) ?? new Set<string>();
        s.add(a.product);
        productsByUser.set(a.user_id, s);
      }

      const companyIds = Array.from(
        new Set(
          (profilesRes.data ?? [])
            .map((p) => p.company_id as string | null)
            .filter((id): id is string => !!id),
        ),
      );
      const companyNameById = new Map<string, string>();
      if (companyIds.length > 0) {
        const { data: comps } = await supabase
          .from("companies")
          .select("id, name")
          .in("id", companyIds);
        for (const c of comps ?? []) companyNameById.set(c.id as string, c.name as string);
      }

      return (profilesRes.data ?? [])
        .filter((p) => !internal.has(p.id))
        .map((p) => ({
          id: p.id,
          name: p.full_name || "Sem nome",
          email: p.email,
          company: p.company_id ? companyNameById.get(p.company_id) ?? null : null,
          products: Array.from(productsByUser.get(p.id) ?? []),
          created_at: (p as { created_at?: string | null }).created_at ?? null,
        }));
    },
  });
}

/* ============================ render de valores ============================ */

/** Transforma uma chave (`dia1_canal`, `smartGoals`) num rótulo legível. */
function labelize(key: string): string {
  const s = key
    .replace(/[_-]+/g, " ")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function isPrimitive(v: unknown): boolean {
  return v == null || typeof v === "string" || typeof v === "number" || typeof v === "boolean";
}

/* ============================ blocos (programa) ============================ */

export type ProductKey = "maestro" | "atlas" | "salus" | "vanguard";

export interface BlocoRef {
  day: number;
  blocoId: number;
  blocoTitle: string;
  order: number;
}

/** Índice `activity_key → bloco` a partir do programa do produto. */
export function buildBlocoIndex(program: ProgramDay[]): Map<string, BlocoRef> {
  const index = new Map<string, BlocoRef>();
  let order = 0;
  for (const d of program) {
    for (const b of d.blocos) {
      for (const blk of b.blocks) {
        if (blk.type === "activity" && blk.activity_key && !index.has(blk.activity_key)) {
          index.set(blk.activity_key, {
            day: d.day,
            blocoId: b.id,
            blocoTitle: b.title,
            order: order++,
          });
        }
      }
    }
  }
  return index;
}

/* ============================ render de input (schema) ============================ */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const FIELD_SCHEMAS: Record<string, any> = {
  atlas: ATLAS_ACTIVITY_FIELDS,
  salus: SALUS_ACTIVITY_FIELDS,
};

/**
 * Renderiza a resposta do cliente. Para Atlas/Pulso, usa o schema de campos do
 * produto (rótulos human-readable). Sem schema → cai no JsonView genérico.
 */
export function InputView({
  product,
  activityKey,
  value,
}: {
  product?: ProductKey;
  activityKey?: string;
  value: unknown;
}) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const schema: any = product && activityKey ? FIELD_SCHEMAS[product]?.[activityKey] : undefined;
  if (!schema || value == null || typeof value !== "object") {
    return <JsonView value={value} />;
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const obj: any =
    (value as any).fields && typeof (value as any).fields === "object"
      ? (value as any).fields
      : value;

  return (
    <div className="space-y-2.5">
      {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
      {schema.fields.map((f: any) => {
        const v = obj[f.key];
        return (
          <div key={f.key} className="border-l-2 border-border pl-3">
            <p className="mb-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              {f.label}
            </p>
            {f.type === "row" && Array.isArray(f.subfields) ? (
              <div className="space-y-1">
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {f.subfields.map((sf: any) => (
                  <div key={sf.key} className="flex gap-2 text-[13px]">
                    <span className="flex-shrink-0 text-muted-foreground">{sf.label}:</span>
                    <span className="min-w-0 text-foreground">
                      {v && v[sf.key] != null && v[sf.key] !== "" ? String(v[sf.key]) : "—"}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <JsonView value={v} />
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ============================ seção colapsável ============================ */

export function CollapsibleSection({
  title,
  defaultOpen = false,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground transition-colors hover:text-foreground"
      >
        <ChevronRight className={cn("h-3 w-3 transition-transform", open && "rotate-90")} />
        {title}
      </button>
      {open && <div className="mt-1.5">{children}</div>}
    </div>
  );
}

/**
 * Renderiza um valor jsonb (resposta do cliente / conteúdo gerado) com o mesmo
 * "feel" do produto: campos rotulados (Q&A) e texto via `ResponseMarkdown` (o
 * renderer de markdown usado nas atividades do Maestro/Atlas/Pulso), em vez de
 * JSON cru.
 */
export function JsonView({ value }: { value: unknown }) {
  if (value == null || value === "") {
    return <span className="text-xs text-muted-foreground">—</span>;
  }
  if (typeof value === "string") {
    return <ResponseMarkdown>{value}</ResponseMarkdown>;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return <p className="text-[13px] text-foreground">{String(value)}</p>;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return <span className="text-xs text-muted-foreground">—</span>;
    // Lista de primitivos → bullets; lista de objetos → cards empilhados.
    const allPrimitive = value.every(isPrimitive);
    if (allPrimitive) {
      return (
        <ul className="list-disc space-y-1 pl-5 text-[13px] text-foreground">
          {value.map((v, i) => (
            <li key={i}>{v == null || v === "" ? "—" : String(v)}</li>
          ))}
        </ul>
      );
    }
    return (
      <div className="space-y-2">
        {value.map((v, i) => (
          <div key={i} className="rounded-md border border-border bg-muted/30 p-2.5">
            <JsonView value={v} />
          </div>
        ))}
      </div>
    );
  }
  // Objeto → seções rotuladas (campo → valor).
  const entries = Object.entries(value as Record<string, unknown>);
  if (entries.length === 0) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <div className="space-y-2.5">
      {entries.map(([k, v]) => (
        <div key={k} className="border-l-2 border-border pl-3">
          <p className="mb-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            {labelize(k)}
          </p>
          <JsonView value={v} />
        </div>
      ))}
    </div>
  );
}

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/* ============================ lista de submissões ============================ */

export interface SubmissionItem {
  id: string;
  label: string;
  input: unknown;
  output: unknown;
  created_at: string;
  /** activity_key — usado p/ reset individual, lookup de bloco e schema de input. */
  resetKey?: string;
  /** Schema de origem (Atlas/Pulso nativo, ou Maestro embarcado). Define o
   * render do input (schema) e o roteamento do reset. */
  origin?: ProductKey;
}

interface BlocoGroup {
  key: string;
  title: string | null;
  order: number;
  items: SubmissionItem[];
}

function groupByBloco(items: SubmissionItem[], blocoIndex?: Map<string, BlocoRef>): BlocoGroup[] {
  if (!blocoIndex) return [{ key: "_all", title: null, order: 0, items }];
  const map = new Map<string, BlocoGroup>();
  for (const it of items) {
    const ref = it.resetKey ? blocoIndex.get(it.resetKey) : undefined;
    const key = ref ? `d${ref.day}-b${ref.blocoId}` : "_outras";
    if (!map.has(key)) {
      map.set(key, {
        key,
        title: ref ? `Dia ${ref.day} · Bloco ${ref.blocoId} — ${ref.blocoTitle}` : "Outras",
        order: ref ? ref.order : Number.MAX_SAFE_INTEGER,
        items: [],
      });
    }
    map.get(key)!.items.push(it);
  }
  return Array.from(map.values()).sort((a, b) => a.order - b.order);
}

function SubmissionRow({
  it,
  renderAction,
}: {
  it: SubmissionItem;
  renderAction?: (item: SubmissionItem) => ReactNode;
}) {
  return (
    <AccordionItem value={it.id} className="rounded-lg border border-border bg-muted/30 px-3">
      <AccordionTrigger className="py-2.5 hover:no-underline">
        <div className="flex min-w-0 flex-1 items-center justify-between gap-2 pr-2">
          <span className="truncate text-[12.5px] font-medium text-foreground">{it.label}</span>
          <span className="flex-shrink-0 text-[10px] text-muted-foreground">{fmtDate(it.created_at)}</span>
        </div>
      </AccordionTrigger>
      <AccordionContent className="space-y-3 pb-3">
        <div>
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Resposta do cliente
          </p>
          <InputView product={it.origin} activityKey={it.resetKey} value={it.input} />
        </div>
        {it.output != null && it.output !== "" && (
          <CollapsibleSection title="Conteúdo gerado">
            <JsonView value={it.output} />
          </CollapsibleSection>
        )}
        {renderAction && <div className="flex justify-end pt-1">{renderAction(it)}</div>}
      </AccordionContent>
    </AccordionItem>
  );
}

export function SubmissionAccordion({
  items,
  renderAction,
  blocoIndex,
  searchable,
}: {
  items: SubmissionItem[];
  /** Ação por item (ex.: botão de reset), renderizada no rodapé do conteúdo. */
  renderAction?: (item: SubmissionItem) => ReactNode;
  /** Quando presente, agrupa os itens por bloco do programa. */
  blocoIndex?: Map<string, BlocoRef>;
  /** Mostra uma busca por nome de atividade no topo. */
  searchable?: boolean;
}) {
  const [q, setQ] = useState("");
  const term = q.trim().toLowerCase();
  const filtered = term ? items.filter((i) => i.label.toLowerCase().includes(term)) : items;
  const groups = useMemo(() => groupByBloco(filtered, blocoIndex), [filtered, blocoIndex]);

  return (
    <div className="space-y-3">
      {searchable && (
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar atividade pelo nome…"
            className="border-border bg-muted/40 pl-9 text-foreground placeholder:text-muted-foreground"
          />
        </div>
      )}
      {filtered.length === 0 ? (
        <p className="py-4 text-[12px] text-muted-foreground">
          {term ? "Nenhuma atividade corresponde à busca." : "Nenhuma resposta encontrada."}
        </p>
      ) : (
        groups.map((g) => (
          <div key={g.key}>
            {g.title && (
              <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-primary/80">
                {g.title}
              </h4>
            )}
            <Accordion type="multiple" className="space-y-1.5">
              {g.items.map((it) => (
                <SubmissionRow key={it.id} it={it} renderAction={renderAction} />
              ))}
            </Accordion>
          </div>
        ))
      )}
    </div>
  );
}

/* ============================ reset (soft, com confirmação) ============================ */

/**
 * Botão + diálogo de confirmação para resetar atividades. `onConfirm` executa a
 * RPC de reset (arquiva + remove) e retorna quantos registros foram arquivados.
 * O reset NÃO exclui: o conteúdo vai para a tabela de histórico.
 */
export function ResetDialog({
  triggerLabel,
  title,
  description,
  onConfirm,
  onDone,
  variant = "ghost",
  open: openProp,
  onOpenChange,
  hideTrigger = false,
  confirmLabel = "Confirmar reset",
  successLabel = "Reset concluído",
}: {
  triggerLabel: string;
  title: string;
  description: string;
  onConfirm: (reason: string | null) => Promise<number>;
  onDone: () => void;
  variant?: "ghost" | "danger";
  /**
   * Modo controlado (aba "Excluir módulos"): o diálogo é aberto por um item de
   * dropdown, que fecha o menu ao ser escolhido — então o gatilho não pode viver
   * dentro do menu. Passando `open`/`onOpenChange`/`hideTrigger` o diálogo fica
   * montado fora do menu e é aberto por estado.
   */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  hideTrigger?: boolean;
  confirmLabel?: string;
  successLabel?: string;
}) {
  const [openState, setOpenState] = useState(false);
  const open = openProp ?? openState;
  const setOpen = (v: boolean) => {
    setOpenState(v);
    onOpenChange?.(v);
  };
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);

  const confirm = async () => {
    setLoading(true);
    try {
      const n = await onConfirm(reason.trim() || null);
      toast.success(`${successLabel} — ${n} registro(s) arquivado(s) no histórico.`);
      setOpen(false);
      setReason("");
      onDone();
    } catch (e) {
      console.error("reset failed", e);
      toast.error("Falha ao resetar.");
    } finally {
      setLoading(false);
    }
  };

  const triggerClass =
    variant === "danger"
      ? "inline-flex items-center gap-1.5 rounded-md border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 text-[12px] text-red-400 transition-colors hover:bg-red-500/20"
      : "inline-flex items-center gap-1.5 rounded-md border border-border px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:border-red-500/40 hover:text-red-400";

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      {!hideTrigger && (
        <AlertDialogTrigger className={triggerClass}>
          <RotateCcw className="h-3.5 w-3.5" />
          {triggerLabel}
        </AlertDialogTrigger>
      )}
      {/* Portal no <body>, fora do core-theme do Hub — tema explícito p/ não cair na paleta clara do Vanguard. */}
      <AlertDialogContent className="core-theme dark">
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>
            {description} O conteúdo NÃO é excluído — é arquivado no histórico para auditoria.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <Textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Motivo do reset (opcional — fica registrado no histórico)"
          className="min-h-[72px]"
        />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={loading}>Cancelar</AlertDialogCancel>
          <button
            type="button"
            onClick={confirm}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-md bg-red-600 px-3 py-1.5 text-[13px] font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-60"
          >
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {confirmLabel}
          </button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/* ============================ download de documentos ============================ */

/**
 * Botão que gera/baixa um PDF on-demand. `getElement` busca a submissão do
 * cliente e retorna o elemento React-PDF (ou null se o documento não existe).
 */
export function DocDownloadButton({
  label,
  filename,
  getElement,
}: {
  label: string;
  filename: string;
  getElement: () => Promise<ReactElement | null>;
}) {
  const [loading, setLoading] = useState(false);
  const onClick = async () => {
    setLoading(true);
    try {
      const el = await getElement();
      if (!el) {
        toast.info("Documento ainda não gerado para este cliente.");
        return;
      }
      await downloadPdf(el, filename);
    } catch (e) {
      console.error("PDF download failed", e);
      toast.error("Falha ao gerar o PDF.");
    } finally {
      setLoading(false);
    }
  };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      className="inline-flex items-center gap-1.5 rounded-md border border-border bg-muted/40 px-2.5 py-1.5 text-[12px] text-foreground transition-colors hover:border-primary/50 disabled:opacity-60"
    >
      {loading ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <Download className="h-3.5 w-3.5" />
      )}
      {label}
    </button>
  );
}

/** Caixa de documentos (linha de botões) com título. */
export function DocsRow({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-4 rounded-lg border border-border bg-muted/30 p-3">
      <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
        Documentos gerados
      </p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

/** Prettifica uma activity_key (`mkt-bloco-1-x` → `Mkt bloco 1 x`). */
export function prettifyKey(key: string): string {
  const s = key.replace(/[-_]/g, " ").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/* ============================ histórico de resets ============================ */

function fmtDateTime(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface ArchiveRow {
  archive_id: string;
  activity_key: string;
  input: unknown;
  output: unknown;
  reset_at: string;
  reset_by: string | null;
  reset_reason: string | null;
  _schema: ProductKey;
  reset_by_name?: string | null;
}

/**
 * Histórico de resets de um cliente — lê as tabelas `*_archive` (admin RLS).
 * `sources` = schemas de `activity_submissions_archive` a ler (com filtro de
 * keys opcional, p/ as atividades Maestro embarcadas no Atlas/Pulso).
 */
export function ResetHistory({
  userId,
  sources,
  blocoIndex,
}: {
  userId: string;
  sources: { schema: ProductKey; keys?: string[] }[];
  blocoIndex?: Map<string, BlocoRef>;
}) {
  const { data } = useQuery({
    queryKey: ["atividades-reset-history", userId, sources.map((s) => s.schema).join(",")],
    queryFn: async (): Promise<ArchiveRow[]> => {
      const rows: ArchiveRow[] = [];
      for (const s of sources) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        let q = (supabase as any)
          .schema(s.schema)
          .from("activity_submissions_archive")
          .select("archive_id, activity_key, input, output, reset_at, reset_by, reset_reason")
          .eq("user_id", userId);
        if (s.keys && s.keys.length > 0) q = q.in("activity_key", s.keys);
        const res = await q.order("reset_at", { ascending: false });
        if (!res.error) {
          for (const r of res.data ?? []) rows.push({ ...r, _schema: s.schema });
        }
      }
      const ids = Array.from(new Set(rows.map((r) => r.reset_by).filter(Boolean))) as string[];
      const nameById = new Map<string, string>();
      if (ids.length > 0) {
        const { data: profs } = await supabase
          .from("profiles")
          .select("id, full_name, email")
          .in("id", ids);
        for (const p of profs ?? []) nameById.set(p.id, p.full_name || p.email || "—");
      }
      rows.sort((a, b) => (b.reset_at ?? "").localeCompare(a.reset_at ?? ""));
      return rows.map((r) => ({
        ...r,
        reset_by_name: r.reset_by ? nameById.get(r.reset_by) ?? null : null,
      }));
    },
    enabled: !!userId,
  });

  if (!data || data.length === 0) return null;

  return (
    <div className="mt-4 rounded-lg border border-border bg-muted/20 p-3">
      <div className="mb-2 flex items-center gap-2">
        <History className="h-4 w-4 text-muted-foreground" />
        <h4 className="text-[12px] font-semibold text-foreground">Histórico de resets</h4>
        <span className="text-[10px] text-muted-foreground">{data.length} arquivado(s)</span>
      </div>
      <Accordion type="multiple" className="space-y-1.5">
        {data.map((r) => {
          const ref = blocoIndex?.get(r.activity_key);
          return (
            <AccordionItem
              key={r.archive_id}
              value={r.archive_id}
              className="rounded-md border border-border bg-card px-3"
            >
              <AccordionTrigger className="py-2 hover:no-underline">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5 pr-2 text-left">
                  <span className="truncate text-[12px] font-medium text-foreground">
                    {prettifyKey(r.activity_key)}
                    {ref ? ` · Dia ${ref.day}/B${ref.blocoId}` : ""}
                  </span>
                  <span className="truncate text-[10px] text-muted-foreground">
                    {fmtDateTime(r.reset_at)}
                    {r.reset_by_name ? ` · por ${r.reset_by_name}` : ""}
                    {r.reset_reason ? ` · "${r.reset_reason}"` : ""}
                  </span>
                </div>
              </AccordionTrigger>
              <AccordionContent className="space-y-3 pb-3">
                <div>
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Resposta arquivada
                  </p>
                  <InputView product={r._schema} activityKey={r.activity_key} value={r.input} />
                </div>
                {r.output != null && r.output !== "" && (
                  <CollapsibleSection title="Conteúdo gerado (arquivado)">
                    <JsonView value={r.output} />
                  </CollapsibleSection>
                )}
              </AccordionContent>
            </AccordionItem>
          );
        })}
      </Accordion>
    </div>
  );
}

/** Histórico de resets das Trilhas (arquivo por resposta; agrupa por evento). */
export function TrilhasResetHistory({ userId }: { userId: string }) {
  const { data } = useQuery({
    queryKey: ["atividades-trilhas-reset-history", userId],
    queryFn: async () => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const res = await (supabase as any)
        .schema("vanguard")
        .from("trilhas_responses_archive")
        .select("archive_id, reset_at, reset_by, reset_reason")
        .eq("user_id", userId)
        .order("reset_at", { ascending: false });
      const rows =
        (res.data as Array<{
          archive_id: string;
          reset_at: string;
          reset_by: string | null;
          reset_reason: string | null;
        }>) ?? [];
      const ids = Array.from(new Set(rows.map((r) => r.reset_by).filter(Boolean))) as string[];
      const nameById = new Map<string, string>();
      if (ids.length > 0) {
        const { data: profs } = await supabase
          .from("profiles")
          .select("id, full_name, email")
          .in("id", ids);
        for (const p of profs ?? []) nameById.set(p.id, p.full_name || p.email || "—");
      }
      const groups = new Map<
        string,
        { reset_at: string; by: string | null; reason: string | null; count: number }
      >();
      for (const r of rows) {
        const k = `${r.reset_at}|${r.reset_by ?? ""}`;
        const g =
          groups.get(k) ??
          {
            reset_at: r.reset_at,
            by: r.reset_by ? nameById.get(r.reset_by) ?? null : null,
            reason: r.reset_reason,
            count: 0,
          };
        g.count += 1;
        groups.set(k, g);
      }
      return Array.from(groups.values()).sort((a, b) => (b.reset_at ?? "").localeCompare(a.reset_at ?? ""));
    },
    enabled: !!userId,
  });

  if (!data || data.length === 0) return null;

  return (
    <div className="mt-4 rounded-lg border border-border bg-muted/20 p-3">
      <div className="mb-2 flex items-center gap-2">
        <History className="h-4 w-4 text-muted-foreground" />
        <h4 className="text-[12px] font-semibold text-foreground">Histórico de resets</h4>
        <span className="text-[10px] text-muted-foreground">{data.length} evento(s)</span>
      </div>
      <ul className="space-y-1.5">
        {data.map((g, i) => (
          <li key={i} className="rounded-md border border-border bg-card px-3 py-2">
            <div className="text-[12px] font-medium text-foreground">
              {g.count} resposta(s) arquivada(s)
            </div>
            <div className="text-[10px] text-muted-foreground">
              {fmtDateTime(g.reset_at)}
              {g.by ? ` · por ${g.by}` : ""}
              {g.reason ? ` · "${g.reason}"` : ""}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
