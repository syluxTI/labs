// Aba "Onboarding" do Hub (/hub#onboarding) — admin e CS; consultor só consulta.
//
// Lista os formulários pós-contrato ClickSign (o "typeform" que o cliente
// responde depois de assinar) e abre, por pessoa, TODAS as respostas
// agrupadas nas mesmas seções do formulário público. Admin e CS podem
// corrigir qualquer resposta (nome errado, CNPJ trocado, faturamento
// digitado com zero a mais) — a gravação usa as mesmas máscaras/validações/
// normalizações do formulário (onboarding-fields.ts), então o jsonb continua
// no formato que a fase 5 (provisionamento) espera.
//
// Dados via RPC (as tabelas de `automations` têm RLS sem policies):
//   list_onboarding_form_submissions (admin|cs|consultor) /
//   update_onboarding_form_respostas (admin|cs). O gate é no banco — a UI
//   abaixo é conveniência.
//
// "Expirar link de envio" (expire_onboarding_form_link) é a exceção: SÓ admin,
// tanto aqui quanto no banco. Mata o magic link na hora (vazou, contrato
// cancelado, e-mail errado) — o cliente passa a ver "link expirado".
//
// Alunos da Academia Empresarial do Gestor entram na mesma lista
// (list_onboarding_academia, ./onboarding/academia.tsx): não têm formulário
// ClickSign, o onboarding deles é o convite do CS → cadastro → matrícula.

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import {
  Ban,
  Building2,
  Check,
  ExternalLink,
  FileText,
  ImageIcon,
  Pencil,
  Search,
  X,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { SkeletonRows } from "@/components/shared/Skeletons";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  PRODUCT_TITLE,
  SECTIONS_BY_PRODUCT,
  displayFieldValue,
  isFieldVisible,
  maskFieldValue,
  normalizeFieldValue,
  validateField,
  type FieldDef,
} from "@/pages/onboarding/onboarding-fields";
import { formatDateTime, formatIsoDate } from "./onboarding/format";
import {
  ACADEMIA_PRODUCT_LABEL,
  AcademiaDrawer,
  AcademiaStatusBadge,
  academiaListDate,
  academiaPersonName,
  type AcademiaRow,
} from "./onboarding/academia";

const UPLOAD_BUCKET = "onboarding-uploads";

/** Popups renderizam via portal fora do wrapper dark do Hub. */
const HUB_POPUP_THEME = "core-theme dark hub-drawer";

export interface SubmissionRow {
  document_key: string;
  produto: string | null;
  email_destino: string | null;
  representante_nome: string | null;
  representante_email: string | null;
  razao_social: string | null;
  cnpj: string | null;
  link_status: string;
  sent_at: string | null;
  submitted_at: string | null;
  provision_status: string | null;
  provision_error: string | null;
  provisioned_user_id: string | null;
  respostas: Record<string, unknown> | null;
  updated_at: string | null;
  updated_by_name: string | null;
  data_contrato: string | null;
  contrato_expira_em: string | null;
}

const LINK_STATUS_META: Record<string, { label: string; color: string }> = {
  pending_send: { label: "Envio pendente", color: "border-amber-500/30 bg-amber-500/15 text-amber-300" },
  sent: { label: "Aguardando resposta", color: "border-sky-500/30 bg-sky-500/15 text-sky-300" },
  submitted: { label: "Respondido", color: "border-emerald-500/30 bg-emerald-500/15 text-emerald-300" },
  expired: { label: "Link expirado", color: "border-gray-500/30 bg-gray-500/15 text-gray-300" },
  blocked: { label: "Link bloqueado", color: "border-red-500/30 bg-red-500/15 text-red-300" },
};

const PROVISION_META: Record<string, { label: string; color: string }> = {
  created: { label: "Conta criada", color: "border-emerald-500/30 bg-emerald-500/15 text-emerald-300" },
  attached: { label: "Produto liberado", color: "border-emerald-500/30 bg-emerald-500/15 text-emerald-300" },
  email_failed: { label: "E-mail falhou", color: "border-amber-500/30 bg-amber-500/15 text-amber-300" },
  products_failed: { label: "Produtos falharam", color: "border-amber-500/30 bg-amber-500/15 text-amber-300" },
  failed: { label: "Provisionamento falhou", color: "border-red-500/30 bg-red-500/15 text-red-300" },
};

/** Texto de uma resposta crua (o jsonb aceita qualquer coisa). */
function asText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  return JSON.stringify(value);
}

function rawValues(respostas: Record<string, unknown> | null): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(respostas ?? {})) out[k] = asText(v);
  return out;
}

/**
 * Validade do contrato (TI-505): data_contrato + vigência, derivadas do PDF
 * assinado pela extração. Best-effort — a maioria dos contratos antigos não
 * está no bucket contratos-clicksign, e aí fica "—".
 */
function ContractExpiry({ date }: { date: string | null }) {
  if (!date) return <span className="text-muted-foreground">—</span>;
  const expired = date < new Date().toISOString().slice(0, 10);
  return (
    <span className={expired ? "text-destructive" : undefined}>
      {formatIsoDate(date)}
      {expired && " (expirado)"}
    </span>
  );
}

function personName(row: SubmissionRow): string {
  const fromForm = asText(row.respostas?.nome_completo).trim();
  return fromForm || row.representante_nome || row.email_destino || "Sem nome";
}

function companyName(row: SubmissionRow): string {
  const fromForm = asText(row.respostas?.nome_empresa).trim();
  return fromForm || row.razao_social || "—";
}

function personEmail(row: SubmissionRow): string {
  const fromForm = asText(row.respostas?.email).trim();
  return fromForm || row.email_destino || "—";
}

/** Todas as chaves que alguma seção do produto já cobre. */
function knownKeys(produto: string | null): Set<string> {
  const keys = new Set<string>();
  for (const section of SECTIONS_BY_PRODUCT[produto ?? ""] ?? []) {
    for (const field of section.fields) {
      keys.add(field.id);
      if (field.type === "file") keys.add(`${field.id}_path`);
    }
  }
  return keys;
}

/** Só valida formato: o obrigatório valeu na submissão, aqui o staff corrige. */
function validateEdit(field: FieldDef, value: string): string | null {
  return value.trim() ? validateField(field, value) : null;
}

/** "contato_emergencia_2" → "Contato emergencia 2". */
function humanizeKey(key: string): string {
  const words = key.replace(/_/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * Rótulo das chaves de "Outras respostas". A chave crua ("faturamento_ultimo_
 * ano_original") é ilegível para o CS. Sufixos convencionados pelos backfills
 * de formulários antigos: `_original` = valor cru de quando a normalização
 * perderia informação; `_informado` = resposta que o showIf esconderia.
 */
function extraLabel(key: string, produto: string | null): string {
  const fields = new Map<string, string>();
  for (const section of SECTIONS_BY_PRODUCT[produto ?? ""] ?? []) {
    for (const field of section.fields) fields.set(field.id, field.label);
  }
  for (const [suffix, note] of [
    ["_original", "como o cliente respondeu"],
    ["_informado", "respondido fora do fluxo atual"],
    ["_typeform_url", "link no Typeform"],
    ["_arquivo", "arquivo enviado"],
  ] as const) {
    if (!key.endsWith(suffix)) continue;
    const base = key.slice(0, -suffix.length);
    return `${fields.get(base) ?? humanizeKey(base)} — ${note}`;
  }
  return humanizeKey(key);
}

/**
 * Valor de "Outras respostas" que é um link (ex.: o arquivo no Typeform das
 * respostas migradas). A URL crua tem centenas de caracteres e estoura a
 * gaveta — vira âncora curta, com o endereço completo no title.
 */
function ExtraValue({ value }: { value: string }) {
  const url = /^https?:\/\/\S+$/.test(value.trim()) ? value.trim() : null;
  if (!url) {
    return (
      <span className="min-w-0 whitespace-pre-wrap break-words text-[12px] text-foreground">
        {value || "—"}
      </span>
    );
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      title={url}
      className="inline-flex min-w-0 items-center gap-1 text-[12px] text-primary hover:underline"
    >
      abrir em nova aba
      <ExternalLink className="h-3 w-3 shrink-0" />
    </a>
  );
}

function StatusBadge({ status }: { status: string }) {
  const meta = LINK_STATUS_META[status] ?? {
    label: status,
    color: "border-border text-muted-foreground",
  };
  return (
    <Badge variant="outline" className={`text-[10px] ${meta.color}`}>
      {meta.label}
    </Badge>
  );
}

/** Foto/logo enviadas no formulário: bucket privado + signed URL curta. */
function UploadPreview({ path }: { path: string }) {
  const { data: url, isLoading, isError } = useQuery({
    queryKey: ["onboarding-upload-url", path],
    queryFn: async () => {
      const { data, error } = await supabase.storage
        .from(UPLOAD_BUCKET)
        .createSignedUrl(path, 10 * 60);
      if (error) throw error;
      return data.signedUrl;
    },
    staleTime: 5 * 60 * 1000,
  });

  if (isLoading) return <Skeleton className="h-24 w-24 bg-muted" />;
  if (isError || !url) {
    return (
      <span className="text-[11px] text-muted-foreground">
        Arquivo enviado ({path}) — não foi possível gerar a pré-visualização.
      </span>
    );
  }
  return (
    <a href={url} target="_blank" rel="noreferrer" className="inline-flex flex-col gap-1">
      <img
        src={url}
        alt="Arquivo enviado no formulário"
        className="h-24 w-24 rounded-md border border-border object-cover"
      />
      <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
        <ImageIcon className="h-3 w-3" /> abrir em nova aba
      </span>
    </a>
  );
}

interface FieldRowProps {
  field: FieldDef;
  value: string;
  editing: boolean;
  error: string | null;
  filePath: string | null;
  onChange: (next: string) => void;
}

function FieldRow({ field, value, editing, error, filePath, onChange }: FieldRowProps) {
  const readable =
    field.type === "date" ? formatIsoDate(value) : displayFieldValue(field, value);

  return (
    <div className="grid gap-1 border-b border-border/60 py-2 last:border-b-0 sm:grid-cols-[minmax(0,260px)_minmax(0,1fr)] sm:gap-4">
      <span className="min-w-0 break-words text-[11px] leading-snug text-muted-foreground">
        {field.label}
      </span>

      {field.type === "file" ? (
        filePath ? (
          <UploadPreview path={filePath} />
        ) : (
          <span className="text-[12px] text-muted-foreground">Nenhum arquivo enviado</span>
        )
      ) : !editing ? (
        <span className="min-w-0 whitespace-pre-wrap break-words text-[12px] text-foreground">
          {readable || <span className="text-muted-foreground">—</span>}
        </span>
      ) : (
        <div className="min-w-0 space-y-1">
          {field.options ? (
            <Select value={value} onValueChange={onChange}>
              <SelectTrigger className="h-8 text-[12px]">
                <SelectValue placeholder="Selecione" />
              </SelectTrigger>
              <SelectContent className={HUB_POPUP_THEME}>
                {(value && !field.options.includes(value)
                  ? [value, ...field.options]
                  : field.options
                ).map((opt) => (
                  <SelectItem key={opt} value={opt} className="text-[12px]">
                    {opt}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : field.type === "textarea" ? (
            <Textarea
              value={value}
              rows={3}
              onChange={(e) => onChange(e.target.value)}
              className="text-[12px]"
            />
          ) : (
            <Input
              type={field.type === "date" ? "date" : "text"}
              inputMode={field.format === "inteiro" || field.format === "moeda" ? "numeric" : undefined}
              value={value}
              placeholder={field.placeholder}
              onChange={(e) =>
                onChange(
                  field.type === "date" ? e.target.value : maskFieldValue(field, e.target.value),
                )
              }
              className="h-8 text-[12px]"
            />
          )}
          {error && <p className="text-[10px] text-destructive">{error}</p>}
        </div>
      )}
    </div>
  );
}

/** Status em que o link ainda dá acesso ao formulário — só esses expiram. */
const EXPIRABLE_STATUS = new Set(["pending_send", "sent"]);

interface DrawerProps {
  row: SubmissionRow;
  canEdit: boolean;
  /** Expirar o link é ação só de admin (a RPC repete o gate no banco). */
  canExpireLinks: boolean;
  /** Aba do Hub para onde apontar a conta provisionada (varia por papel). */
  usersTabId: string;
  onClose: () => void;
}

function SubmissionDrawer({ row, canEdit, canExpireLinks, usersTabId, onClose }: DrawerProps) {
  const queryClient = useQueryClient();
  const stored = useMemo(() => rawValues(row.respostas), [row.respostas]);
  const sections = SECTIONS_BY_PRODUCT[row.produto ?? ""] ?? [];

  const [editing, setEditing] = useState(false);
  // Draft em formato de EXIBIÇÃO (mascarado); só normaliza ao salvar.
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmingExpire, setConfirmingExpire] = useState(false);

  // Troca de linha na tabela com a gaveta aberta: descarta a edição anterior.
  useEffect(() => {
    setEditing(false);
    setErrors({});
    setConfirmingExpire(false);
  }, [row.document_key]);

  const startEditing = () => {
    const next: Record<string, string> = {};
    for (const section of sections) {
      for (const field of section.fields) {
        if (field.type === "file") continue;
        next[field.id] =
          field.type === "date"
            ? (stored[field.id] ?? "")
            : displayFieldValue(field, stored[field.id] ?? "");
      }
    }
    setDraft(next);
    setErrors({});
    setEditing(true);
  };

  const values = editing ? draft : stored;

  const saveMutation = useMutation({
    mutationFn: async () => {
      const nextErrors: Record<string, string> = {};
      // Parte das respostas cruas para preservar chaves fora das seções
      // (uploads `*_path`, campos de formulários antigos).
      const payload: Record<string, unknown> = { ...(row.respostas ?? {}) };

      for (const section of sections) {
        for (const field of section.fields) {
          if (field.type === "file") continue;
          if (!isFieldVisible(field, draft)) {
            // Resposta que deixou de fazer sentido (cônjuge de quem virou
            // solteiro): sai do jsonb em vez de ficar órfã.
            delete payload[field.id];
            continue;
          }
          const raw = draft[field.id] ?? "";
          const err = validateEdit(field, raw);
          if (err) {
            nextErrors[field.id] = err;
            continue;
          }
          if (!raw.trim()) delete payload[field.id];
          else payload[field.id] = normalizeFieldValue(field, raw);
        }
      }

      setErrors(nextErrors);
      if (Object.keys(nextErrors).length > 0) {
        throw new Error("Confira os campos destacados antes de salvar.");
      }

      const { error } = await supabase.rpc("update_onboarding_form_respostas" as never, {
        p_document_key: row.document_key,
        p_respostas: payload,
      } as never);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Respostas atualizadas.");
      setEditing(false);
      queryClient.invalidateQueries({ queryKey: ["hub-onboarding-respostas"] });
    },
    onError: (err: Error) => toast.error(err.message || "Não foi possível salvar."),
  });

  const expireMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("expire_onboarding_form_link" as never, {
        p_document_key: row.document_key,
      } as never);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Link expirado. O cliente não consegue mais abrir o formulário.");
      setConfirmingExpire(false);
      queryClient.invalidateQueries({ queryKey: ["hub-onboarding-respostas"] });
    },
    onError: (err: Error) => toast.error(err.message || "Não foi possível expirar o link."),
  });

  const extras = useMemo(() => {
    const known = knownKeys(row.produto);
    return Object.entries(stored).filter(([k]) => !known.has(k));
  }, [stored, row.produto]);

  const answered = !!row.respostas;
  // Link já respondido/expirado/bloqueado não tem o que expirar.
  const canExpire = canExpireLinks && EXPIRABLE_STATUS.has(row.link_status);

  return (
    <SheetContent
      side="right"
      className="hub-drawer core-theme dark w-full max-w-3xl overflow-y-auto p-0 sm:max-w-3xl"
    >
      <SheetHeader className="sr-only">
        <SheetTitle>Respostas do onboarding</SheetTitle>
        <SheetDescription>Formulário pós-contrato do cliente selecionado</SheetDescription>
      </SheetHeader>

      <div className="space-y-4 p-5 text-foreground">
        {/* Cabeçalho */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[15px] font-medium">{personName(row)}</h3>
            <StatusBadge status={row.link_status} />
            {row.provision_status && PROVISION_META[row.provision_status] && (
              <Badge
                variant="outline"
                className={`text-[10px] ${PROVISION_META[row.provision_status].color}`}
              >
                {PROVISION_META[row.provision_status].label}
              </Badge>
            )}
          </div>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Building2 className="h-3 w-3" /> {companyName(row)}
            </span>
            <span>{personEmail(row)}</span>
            <span>{PRODUCT_TITLE[row.produto ?? ""] ?? row.produto ?? "Produto ?"}</span>
            <span>Respondido em {formatDateTime(row.submitted_at)}</span>
            <span>
              Contrato válido até <ContractExpiry date={row.contrato_expira_em} />
            </span>
          </p>
          {row.updated_at && (
            <p className="text-[10px] text-muted-foreground">
              Editado por {row.updated_by_name || "equipe"} em {formatDateTime(row.updated_at)}
            </p>
          )}
          {row.provision_error && (
            <p className="rounded-md border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] text-amber-200">
              Provisionamento: {row.provision_error}
            </p>
          )}
        </div>

        {/* Ações */}
        {(answered && canEdit) || canExpire ? (
          <div className="flex flex-wrap items-center gap-2">
            {answered && canEdit && (editing ? (
              <>
                <Button
                  size="sm"
                  className="h-8 text-[12px]"
                  disabled={saveMutation.isPending}
                  onClick={() => saveMutation.mutate()}
                >
                  <Check className="mr-1 h-3.5 w-3.5" />
                  {saveMutation.isPending ? "Salvando..." : "Salvar alterações"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-[12px]"
                  disabled={saveMutation.isPending}
                  onClick={() => {
                    setEditing(false);
                    setErrors({});
                  }}
                >
                  <X className="mr-1 h-3.5 w-3.5" /> Cancelar
                </Button>
              </>
            ) : (
              <Button size="sm" variant="outline" className="h-8 text-[12px]" onClick={startEditing}>
                <Pencil className="mr-1 h-3.5 w-3.5" /> Editar respostas
              </Button>
            ))}

            {/* Corta o acesso ao formulário na hora (link vazado, contrato
                cancelado, e-mail de destino errado). Só admin. */}
            {canExpire && (
              <Button
                size="sm"
                variant="outline"
                className="h-8 border-destructive/40 text-[12px] text-destructive hover:bg-destructive/10 hover:text-destructive"
                disabled={expireMutation.isPending}
                onClick={() => setConfirmingExpire(true)}
              >
                <Ban className="mr-1 h-3.5 w-3.5" />
                {expireMutation.isPending ? "Expirando..." : "Expirar link de envio"}
              </Button>
            )}
          </div>
        ) : null}

        <AlertDialog
          open={confirmingExpire}
          onOpenChange={(open) => !open && !expireMutation.isPending && setConfirmingExpire(false)}
        >
          <AlertDialogContent className={HUB_POPUP_THEME}>
            <AlertDialogHeader>
              <AlertDialogTitle>Expirar o link de {personName(row)}?</AlertDialogTitle>
              <AlertDialogDescription>
                O link enviado para {row.email_destino || "o cliente"} deixa de funcionar
                imediatamente — quem abrir vê "link expirado" e não consegue responder ao
                formulário.
                {row.link_status === "pending_send" &&
                  " Este link ainda nem foi enviado: expirar cancela o envio."}{" "}
                Não é reversível pela interface; para liberar de novo é preciso gerar um novo link.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={expireMutation.isPending}>Cancelar</AlertDialogCancel>
              <AlertDialogAction
                disabled={expireMutation.isPending}
                onClick={(e) => {
                  e.preventDefault();
                  expireMutation.mutate();
                }}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {expireMutation.isPending ? "Expirando..." : "Expirar link"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        {!answered && (
          <div className="rounded-lg border border-border bg-muted/40 p-4 text-[12px] text-muted-foreground">
            Este cliente ainda não respondeu ao formulário.
            {row.sent_at && ` Link enviado em ${formatDateTime(row.sent_at)}.`}
          </div>
        )}

        {/* Respostas por seção */}
        {answered &&
          sections.map((section) => {
            const visible = section.fields.filter((f) => isFieldVisible(f, values));
            if (visible.length === 0) return null;
            return (
              <div key={section.title} className="rounded-lg border border-border bg-muted/40 p-4">
                <h4 className="mb-1 text-[12px] font-medium text-foreground">{section.title}</h4>
                {section.description && (
                  <p className="mb-2 text-[10px] text-muted-foreground">{section.description}</p>
                )}
                <div>
                  {visible.map((field) => (
                    <FieldRow
                      key={field.id}
                      field={field}
                      value={values[field.id] ?? ""}
                      editing={editing && field.type !== "file"}
                      error={errors[field.id] ?? null}
                      filePath={field.type === "file" ? stored[`${field.id}_path`] || null : null}
                      onChange={(next) => setDraft((d) => ({ ...d, [field.id]: next }))}
                    />
                  ))}
                </div>
              </div>
            );
          })}

        {/* Respostas fora das seções conhecidas (produto novo, campo antigo).
            Somente leitura: sem FieldDef não há máscara nem validação. */}
        {answered && extras.length > 0 && (
          <div className="rounded-lg border border-border bg-muted/40 p-4">
            <h4 className="mb-2 text-[12px] font-medium text-foreground">Outras respostas</h4>
            {extras.map(([key, value]) => (
              <div
                key={key}
                className="grid gap-1 border-b border-border/60 py-2 last:border-b-0 sm:grid-cols-[minmax(0,260px)_minmax(0,1fr)] sm:gap-4"
              >
                <span className="min-w-0 break-words text-[11px] leading-snug text-muted-foreground">
                  {extraLabel(key, row.produto)}
                </span>
                <ExtraValue value={value} />
              </div>
            ))}
          </div>
        )}

        {answered && sections.length === 0 && (
          <p className="text-[11px] text-muted-foreground">
            Produto sem seções cadastradas em onboarding-fields.ts — as respostas aparecem acima em
            "Outras respostas".
          </p>
        )}

        {row.provisioned_user_id && (
          // Hash da aba que ESTE papel enxerga (o consultor não tem
          // "usuarios", tem "clientes") — hash inválido cairia na aba padrão.
          <Link
            to={{ hash: usersTabId }}
            onClick={onClose}
            className="inline-flex items-center gap-1 text-[11px] text-muted-foreground transition-colors hover:text-primary"
          >
            <ExternalLink className="h-3 w-3" /> Ver a conta provisionada na aba{" "}
            {usersTabId === "usuarios" ? "Usuários" : "Clientes"}
          </Link>
        )}
      </div>
    </SheetContent>
  );
}

/** Uma linha da lista: formulário ClickSign (Iron/Vanguard) ou aluno da Academia. */
type OnboardingItem =
  | { kind: "form"; key: string; row: SubmissionRow }
  | { kind: "academia"; key: string; row: AcademiaRow };

function itemName(item: OnboardingItem): string {
  return item.kind === "form" ? personName(item.row) : academiaPersonName(item.row);
}

function itemCompany(item: OnboardingItem): string {
  return item.kind === "form" ? companyName(item.row) : item.row.empresa || "—";
}

function itemEmail(item: OnboardingItem): string {
  return item.kind === "form" ? personEmail(item.row) : item.row.email || "—";
}

/** Coluna "Data": quando respondeu o formulário, ou quando o aluno ganhou acesso. */
function itemDate(item: OnboardingItem): { iso: string | null; caption: string } {
  if (item.kind === "academia") return academiaListDate(item.row);
  return { iso: item.row.submitted_at, caption: item.row.submitted_at ? "respondido" : "" };
}

/** Mesma ordem da RPC do ClickSign: resposta, senão envio; sem data = mais novo. */
function sortTime(item: OnboardingItem): number {
  const iso =
    item.kind === "form"
      ? item.row.submitted_at ?? item.row.sent_at
      : academiaListDate(item.row).iso;
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isNaN(t) ? Number.POSITIVE_INFINITY : t;
}

export function OnboardingRespostasTab() {
  const { role } = useAuthContext();
  // Mesma dupla que update_onboarding_form_respostas autoriza no banco. O
  // consultor vê a aba só para consultar.
  const canEdit = role === "admin" || role === "cs";
  // Expirar o link do formulário é só do admin (expire_onboarding_form_link
  // repete o gate no banco); o CS corrige respostas, não corta acesso.
  const canExpireLinks = role === "admin";
  const usersTabId = role === "consultant" ? "clientes" : "usuarios";

  const [search, setSearch] = useState("");
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const formsQuery = useQuery({
    queryKey: ["hub-onboarding-respostas"],
    queryFn: async (): Promise<SubmissionRow[]> => {
      const { data, error } = await supabase.rpc("list_onboarding_form_submissions" as never);
      if (error) throw error;
      return (data ?? []) as unknown as SubmissionRow[];
    },
  });

  const academiaQuery = useQuery({
    queryKey: ["hub-onboarding-academia"],
    queryFn: async (): Promise<AcademiaRow[]> => {
      const { data, error } = await supabase.rpc("list_onboarding_academia" as never);
      if (error) throw error;
      return (data ?? []) as unknown as AcademiaRow[];
    },
  });

  // Espera as duas fontes: a Academia chegando depois faria a lista pular.
  const isLoading = formsQuery.isLoading || academiaQuery.isLoading;
  const bothFailed = !!formsQuery.error && !!academiaQuery.error;

  const items = useMemo<OnboardingItem[]>(() => {
    const forms: OnboardingItem[] = (formsQuery.data ?? []).map((row) => ({
      kind: "form",
      key: `form:${row.document_key}`,
      row,
    }));
    const academia: OnboardingItem[] = (academiaQuery.data ?? []).map((row) => ({
      kind: "academia",
      key: row.linha_key,
      row,
    }));
    // sort é estável: empates mantêm a ordem que cada RPC devolveu.
    return [...forms, ...academia].sort((a, b) => {
      const ta = sortTime(a);
      const tb = sortTime(b);
      return ta === tb ? 0 : tb > ta ? 1 : -1;
    });
  }, [formsQuery.data, academiaQuery.data]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return items;
    return items.filter((item) =>
      [
        itemName(item),
        itemCompany(item),
        itemEmail(item),
        item.kind === "form" ? item.row.produto ?? "" : `academia ${ACADEMIA_PRODUCT_LABEL}`,
      ].some((v) => v.toLowerCase().includes(term)),
    );
  }, [items, search]);

  const selected = items.find((item) => item.key === selectedKey) ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <FileText className="h-4 w-4 text-primary" />
        <h2 className="text-[14px] font-medium text-foreground">Respostas do onboarding</h2>
        <span className="text-[11px] text-muted-foreground">
          Formulário pós-contrato de cada cliente e acesso dos alunos da Academia —{" "}
          {canEdit ? "consulte e corrija" : "consulte"} as informações enviadas
        </span>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por nome, empresa, e-mail ou produto..."
          className="h-9 pl-9 text-[12px]"
        />
      </div>

      {!isLoading && !bothFailed && (formsQuery.error || academiaQuery.error) && (
        <p className="text-[11px] text-destructive">
          {formsQuery.error
            ? `Não foi possível carregar os formulários pós-contrato: ${(formsQuery.error as Error).message}`
            : `Não foi possível carregar os alunos da Academia: ${(academiaQuery.error as Error).message}`}
        </p>
      )}

      <div className="dark overflow-hidden rounded-lg border border-border bg-muted/40">
        {isLoading ? (
          <SkeletonRows rows={5} rowClassName="h-10 bg-muted" className="p-4" />
        ) : bothFailed ? (
          <div className="p-8 text-center text-[12px] text-destructive">
            Não foi possível carregar as respostas: {(formsQuery.error as Error).message}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center text-[12px] text-muted-foreground">
            {items.length === 0
              ? "Nenhum onboarding registrado ainda."
              : "Nenhum resultado para esta busca."}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="border-border hover:bg-transparent">
                <TableHead className="text-muted-foreground">Pessoa</TableHead>
                <TableHead className="text-muted-foreground">Empresa</TableHead>
                <TableHead className="text-muted-foreground">Produto</TableHead>
                <TableHead className="text-muted-foreground">Status</TableHead>
                <TableHead className="text-muted-foreground">Data</TableHead>
                <TableHead className="text-muted-foreground">Contrato válido até</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((item) => {
                const date = itemDate(item);
                return (
                  <TableRow
                    key={item.key}
                    onClick={() => setSelectedKey(item.key)}
                    className="cursor-pointer border-border hover:bg-card"
                  >
                    <TableCell className="text-foreground">
                      <div className="font-medium">{itemName(item)}</div>
                      <div className="text-[10px] text-muted-foreground">{itemEmail(item)}</div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{itemCompany(item)}</TableCell>
                    <TableCell className="text-[11px] capitalize text-muted-foreground">
                      {item.kind === "form" ? item.row.produto ?? "—" : "academia"}
                    </TableCell>
                    <TableCell>
                      {item.kind === "form" ? (
                        <StatusBadge status={item.row.link_status} />
                      ) : (
                        <AcademiaStatusBadge status={item.row.status} />
                      )}
                    </TableCell>
                    <TableCell className="text-[11px] text-muted-foreground">
                      {date.iso ? (
                        <>
                          <div className="whitespace-nowrap">{formatDateTime(date.iso)}</div>
                          <div className="text-[10px]">{date.caption}</div>
                        </>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell className="text-[11px] text-muted-foreground">
                      <ContractExpiry
                        date={
                          item.kind === "form"
                            ? item.row.contrato_expira_em
                            : item.row.acesso_expira_em
                        }
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <ExternalLink className="ml-auto h-3.5 w-3.5 text-muted-foreground" />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </div>

      <Sheet open={!!selected} onOpenChange={(open) => !open && setSelectedKey(null)}>
        {selected?.kind === "form" && (
          <SubmissionDrawer
            row={selected.row}
            canEdit={canEdit}
            canExpireLinks={canExpireLinks}
            usersTabId={usersTabId}
            onClose={() => setSelectedKey(null)}
          />
        )}
        {selected?.kind === "academia" && (
          <AcademiaDrawer
            row={selected.row}
            usersTabId={usersTabId}
            onClose={() => setSelectedKey(null)}
          />
        )}
      </Sheet>
    </div>
  );
}
