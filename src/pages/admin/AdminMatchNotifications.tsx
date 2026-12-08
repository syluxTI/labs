import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Navigate } from "react-router-dom";
import { Bell, Mail, MessageCircle, Save, Loader2, Lock } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { useAuthContext } from "@/contexts/AuthContext";
import {
  useNotificationTemplates,
  useUpdateNotificationTemplate,
  safeVarsForChannel,
  SAMPLE_VARS,
  TEMPLATE_KEY_LABELS,
  TEMPLATE_KEY_DESCRIPTIONS,
  MATCH_EMAIL_SENDER,
  type NotificationTemplate,
  type NotificationTemplateKey,
} from "@/hooks/match";

// /match/admin/notificacoes — admin edita templates de email + WhatsApp
// direto pelo preview (contentEditable). Sem HTML cru exposto, sem dialog.
//
// Email é decomposto em: subject + title + intro + cta_label + footer_note.
// O card "Auto" no meio (sender/empresa/produto/contatos) é gerado pelo edge
// function — admin não edita, mas vê com dados de amostra.
//
// WhatsApp é um único body editável dentro de uma bolha estilo WhatsApp.
// Sender (De:) é fixo "BRL Match <noreply@...>" — mostrado read-only no header.

const KEYS: NotificationTemplateKey[] = [
  "match_received",
  "match_mutual",
  "referral_joined",
  "new_company_interest",
  "new_product_interest",
];

export default function AdminMatchNotifications() {
  const { isAdmin } = useAuthContext();
  const templates = useNotificationTemplates();

  const grouped = useMemo(() => {
    const map = new Map<NotificationTemplateKey, NotificationTemplate[]>();
    for (const t of templates.data ?? []) {
      const arr = map.get(t.key) ?? [];
      arr.push(t);
      map.set(t.key, arr);
    }
    return map;
  }, [templates.data]);

  if (!isAdmin) {
    return <Navigate to="/match/admin" replace />;
  }

  return (
    <div className="container mx-auto p-4 sm:p-6 space-y-6 max-w-7xl">
      <header className="flex items-center gap-3 flex-wrap">
        <div className="w-12 h-12 rounded-lg bg-gradient-to-br from-[#93000E] to-[#b8001a] flex items-center justify-center shadow shrink-0">
          <Bell className="w-6 h-6 text-white" strokeWidth={2.25} />
        </div>
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-bold">Notificações</h1>
          <p className="text-sm text-muted-foreground">
            Clique em qualquer texto do preview para editar. Variáveis tipo{" "}
            <code className="text-xs bg-muted px-1 rounded">{"{{nome_var}}"}</code>{" "}
            são substituídas no momento do envio.
          </p>
        </div>
      </header>

      {templates.isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-96 w-full" />
          ))}
        </div>
      ) : (
        <Tabs defaultValue={KEYS[0]}>
          <TabsList>
            {KEYS.map((k) => (
              <TabsTrigger key={k} value={k}>
                {TEMPLATE_KEY_LABELS[k]}
              </TabsTrigger>
            ))}
          </TabsList>
          {KEYS.map((k) => {
            const list = grouped.get(k) ?? [];
            const email = list.find((t) => t.channel === "email");
            const whatsapp = list.find((t) => t.channel === "whatsapp");
            return (
              <TabsContent key={k} value={k} className="mt-4 space-y-4">
                <p className="text-sm text-muted-foreground">
                  {TEMPLATE_KEY_DESCRIPTIONS[k]}
                </p>
                <div className="grid xl:grid-cols-2 gap-6">
                  {email && <EmailEditor key={email.id} template={email} />}
                  {whatsapp && <WhatsAppEditor key={whatsapp.id} template={whatsapp} />}
                </div>
              </TabsContent>
            );
          })}
        </Tabs>
      )}
    </div>
  );
}

// ============================================================================
// Editable — contentEditable wrapper que sincroniza DOM ↔ state sem
// quebrar o cursor (textContent é setado direto via layout effect quando o
// valor externo difere do que está visível).
// ============================================================================

interface EditableProps {
  value: string;
  onChange: (next: string) => void;
  className?: string;
  placeholder?: string;
  multiline?: boolean;
  as?: "div" | "h1" | "p" | "span";
}

function Editable({
  value,
  onChange,
  className,
  placeholder,
  multiline = false,
  as = "div",
}: EditableProps) {
  const ref = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (el && el.textContent !== value) {
      el.textContent = value;
    }
  }, [value]);

  const handleInput = (e: React.FormEvent<HTMLElement>) => {
    onChange(e.currentTarget.textContent ?? "");
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (!multiline && e.key === "Enter") {
      e.preventDefault();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLElement>) => {
    e.preventDefault();
    const text = e.clipboardData.getData("text/plain");
    if (typeof window === "undefined") return;
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      range.insertNode(document.createTextNode(text));
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
      onChange(ref.current?.textContent ?? "");
    }
  };

  const props: any = {
    ref,
    contentEditable: true,
    suppressContentEditableWarning: true,
    role: "textbox",
    "aria-multiline": multiline,
    onInput: handleInput,
    onKeyDown: handleKeyDown,
    onPaste: handlePaste,
    "data-placeholder": placeholder,
    className: cn(
      "outline-none rounded-sm transition-shadow whitespace-pre-wrap break-words",
      "focus:ring-2 focus:ring-[#93000E]/40 focus:ring-offset-2 focus:ring-offset-white",
      "hover:bg-black/[0.02]",
      "empty:before:content-[attr(data-placeholder)] empty:before:text-muted-foreground/50 empty:before:pointer-events-none",
      className,
    ),
  };

  const Tag: any = as;
  return <Tag {...props} />;
}

// ============================================================================
// Header comum (toggle ativo + save + status)
// ============================================================================

interface EditorHeaderProps {
  channel: "email" | "whatsapp";
  enabled: boolean;
  onEnabledChange: (next: boolean) => void;
  dirty: boolean;
  saving: boolean;
  onSave: () => void;
}

function EditorHeader({
  channel,
  enabled,
  onEnabledChange,
  dirty,
  saving,
  onSave,
}: EditorHeaderProps) {
  const Icon = channel === "email" ? Mail : MessageCircle;
  return (
    <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-3 border-b">
      <CardTitle className="flex items-center gap-2 text-base flex-wrap">
        <Icon className="w-4 h-4 text-muted-foreground" />
        {channel === "email" ? "Email" : "WhatsApp"}
        {!enabled && (
          <Badge variant="outline" className="ml-1">
            Pausado
          </Badge>
        )}
        {dirty && (
          <Badge variant="secondary" className="ml-1 text-[10px]">
            Alterações não salvas
          </Badge>
        )}
      </CardTitle>
      <div className="flex items-center gap-3 shrink-0">
        <div className="flex items-center gap-1.5">
          <Label
            htmlFor={`enabled-${channel}`}
            className="text-xs text-muted-foreground cursor-pointer"
          >
            Ativo
          </Label>
          <Switch
            id={`enabled-${channel}`}
            checked={enabled}
            onCheckedChange={onEnabledChange}
          />
        </div>
        <Button
          type="button"
          size="sm"
          onClick={onSave}
          disabled={!dirty || saving}
          className="gap-1.5 bg-[#93000E] hover:bg-[#7a000c] text-white"
        >
          {saving ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Save className="w-3.5 h-3.5" />
          )}
          Salvar e publicar
        </Button>
      </div>
    </CardHeader>
  );
}

// ============================================================================
// Email editor — o preview É o editor
// ============================================================================

function EmailEditor({ template }: { template: NotificationTemplate }) {
  const update = useUpdateNotificationTemplate();
  const [subject, setSubject] = useState(template.subject ?? "");
  const [title, setTitle] = useState(template.title ?? "");
  const [intro, setIntro] = useState(template.intro ?? "");
  const [ctaLabel, setCtaLabel] = useState(template.cta_label ?? "");
  const [footerNote, setFooterNote] = useState(template.footer_note ?? "");
  const [enabled, setEnabled] = useState(template.enabled);

  // Reset só quando troca de template (id) ou após save (campos do server
  // mudam). key={template.id} no parent já remonta na troca; este effect
  // cobre o caso refetch pós-save.
  useEffect(() => {
    setSubject(template.subject ?? "");
    setTitle(template.title ?? "");
    setIntro(template.intro ?? "");
    setCtaLabel(template.cta_label ?? "");
    setFooterNote(template.footer_note ?? "");
    setEnabled(template.enabled);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [template.id]);

  const dirty =
    subject !== (template.subject ?? "") ||
    title !== (template.title ?? "") ||
    intro !== (template.intro ?? "") ||
    ctaLabel !== (template.cta_label ?? "") ||
    footerNote !== (template.footer_note ?? "") ||
    enabled !== template.enabled;

  const handleSave = async () => {
    await update.mutateAsync({
      id: template.id,
      subject,
      title,
      intro,
      cta_label: ctaLabel,
      footer_note: footerNote,
      enabled,
    });
  };

  const sample = SAMPLE_VARS[template.key];
  const safeVars = safeVarsForChannel(template.variables ?? [], "email");
  const ctaVarHint =
    template.key === "referral_joined" ? "{{perfil_url}}" : "{{matches_url}}";

  return (
    <Card className="overflow-hidden">
      <EditorHeader
        channel="email"
        enabled={enabled}
        onEnabledChange={setEnabled}
        dirty={dirty}
        saving={update.isPending}
        onSave={handleSave}
      />
      <CardContent className="p-0">
        {/* Envelope: De / Para / Assunto */}
        <div className="bg-muted/30 border-b border-border px-4 py-3 text-xs space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground w-16 shrink-0">De:</span>
            <span className="font-medium flex-1 truncate">{MATCH_EMAIL_SENDER}</span>
            <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground shrink-0">
              <Lock className="w-3 h-3" /> Fixo
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground w-16 shrink-0">Para:</span>
            <span className="font-mono text-muted-foreground">
              &lt;destinatário&gt;
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground w-16 shrink-0">Assunto:</span>
            <Editable
              value={subject}
              onChange={setSubject}
              placeholder="Assunto do email…"
              className="font-medium flex-1 min-w-0 px-1 text-sm"
            />
          </div>
        </div>

        {/* Preview do email — mesmos estilos do render final */}
        <div className="bg-[#f5f5f5] p-6">
          <div
            className="max-w-[560px] mx-auto bg-white rounded-xl p-8 shadow-sm"
            style={{ fontFamily: "Inter, system-ui, sans-serif" }}
          >
            <Editable
              value={title}
              onChange={setTitle}
              as="h1"
              placeholder="Título do email…"
              className="text-[#93000E] text-[22px] font-bold leading-tight mb-2 px-1"
            />
            <Editable
              value={intro}
              onChange={setIntro}
              as="p"
              multiline
              placeholder="Texto introdutório…"
              className="text-[#374151] text-sm leading-relaxed mb-5 px-1"
            />

            {/* Card auto-gerado: não editável, dados de amostra */}
            <div className="relative bg-[#fafafa] border border-[#e5e5e5] rounded-lg p-4 mb-5">
              <Badge
                variant="secondary"
                className="absolute -top-2 right-2 text-[9px] uppercase tracking-wide"
              >
                Auto
              </Badge>
              {template.key === "referral_joined" ? (
                <>
                  <p className="text-[#111] font-semibold text-[16px] mb-2">
                    {sample.invited_name}
                  </p>
                  <p className="text-[#6b7280] text-[13px] mb-2">
                    {sample.invited_company}
                  </p>
                  <p className="text-[#6b7280] text-[13px]">
                    {sample.invited_email}
                  </p>
                </>
              ) : (
                <>
                  <p className="text-[#111] font-semibold text-[16px] mb-2">
                    {sample.sender_name}
                  </p>
                  <p className="text-[#6b7280] text-[13px] mb-2">
                    {sample.sender_company}
                  </p>
                  <div
                    dangerouslySetInnerHTML={{
                      __html:
                        (sample.product_line ?? "") + (sample.contacts_block ?? ""),
                    }}
                  />
                </>
              )}
            </div>

            {/* CTA — label editável, URL é auto-derivada por key */}
            <div>
              <Editable
                value={ctaLabel}
                onChange={setCtaLabel}
                as="span"
                placeholder="Texto do botão"
                className="inline-block bg-[#93000E] text-white px-6 py-3 rounded font-semibold text-sm select-text"
              />
            </div>

            <Editable
              value={footerNote}
              onChange={setFooterNote}
              as="p"
              multiline
              placeholder="Rodapé / aviso…"
              className="text-[#9ca3af] text-[11px] mt-6 px-1"
            />
          </div>

          <p className="text-[11px] text-muted-foreground text-center mt-3">
            Card cinza é gerado automaticamente. Botão leva pra{" "}
            <code className="bg-muted/60 px-1 rounded">{ctaVarHint}</code>.
          </p>
        </div>

        {safeVars.length > 0 && (
          <div className="px-4 py-3 border-t border-border bg-background">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
              Variáveis pra usar no Assunto / Título / Intro / Rodapé
            </p>
            <div className="flex flex-wrap gap-1.5">
              {safeVars.map((v) => (
                <VarChip key={v} name={v} />
              ))}
            </div>
            <p className="text-[10px] text-muted-foreground mt-2">
              Atualizado em{" "}
              {new Date(template.updated_at).toLocaleString("pt-BR", {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ============================================================================
// WhatsApp editor — bubble editável
// ============================================================================

function WhatsAppEditor({ template }: { template: NotificationTemplate }) {
  const update = useUpdateNotificationTemplate();
  const [body, setBody] = useState(template.body ?? "");
  const [enabled, setEnabled] = useState(template.enabled);

  useEffect(() => {
    setBody(template.body ?? "");
    setEnabled(template.enabled);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [template.id]);

  const dirty = body !== (template.body ?? "") || enabled !== template.enabled;

  const handleSave = async () => {
    await update.mutateAsync({ id: template.id, body, enabled });
  };

  const safeVars = safeVarsForChannel(template.variables ?? [], "whatsapp");

  return (
    <Card className="overflow-hidden">
      <EditorHeader
        channel="whatsapp"
        enabled={enabled}
        onEnabledChange={setEnabled}
        dirty={dirty}
        saving={update.isPending}
        onSave={handleSave}
      />
      <CardContent className="p-0">
        <div className="bg-[#e5ddd5] dark:bg-emerald-950/30 p-6 min-h-[420px]">
          <div className="max-w-[420px] ml-auto">
            <div className="bg-[#dcf8c6] dark:bg-emerald-900/60 text-foreground rounded-lg rounded-tr-sm shadow-sm px-3 py-2">
              <Editable
                value={body}
                onChange={setBody}
                multiline
                placeholder="Digite a mensagem do WhatsApp…"
                className="text-[14px] leading-relaxed font-sans min-h-[120px] block"
              />
              <p className="text-[10px] text-right text-muted-foreground/80 mt-1 select-none">
                {new Date().toLocaleTimeString("pt-BR", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}{" "}
                ✓✓
              </p>
            </div>
          </div>
        </div>

        {safeVars.length > 0 && (
          <div className="px-4 py-3 border-t border-border bg-background">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
              Variáveis disponíveis
            </p>
            <div className="flex flex-wrap gap-1.5">
              {safeVars.map((v) => (
                <VarChip key={v} name={v} />
              ))}
            </div>
            <p className="text-[10px] text-muted-foreground mt-2">
              Formatação WhatsApp:{" "}
              <code className="bg-muted/60 px-1 rounded">*negrito*</code>,{" "}
              <code className="bg-muted/60 px-1 rounded">_itálico_</code>. Atualizado em{" "}
              {new Date(template.updated_at).toLocaleString("pt-BR", {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ============================================================================
// Variable chip — copia {{var}} pro clipboard ao clicar
// ============================================================================

function VarChip({ name }: { name: string }) {
  const placeholder = `{{${name}}}`;
  const [copied, setCopied] = useState(false);
  const handleClick = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard
        .writeText(placeholder)
        .then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1200);
        })
        .catch(() => {});
    }
  };
  return (
    <button
      type="button"
      onClick={handleClick}
      className={cn(
        "font-mono text-[11px] rounded px-1.5 py-0.5 transition-colors border",
        copied
          ? "bg-green-100 border-green-300 text-green-800"
          : "bg-background border-border hover:bg-accent",
      )}
      title="Clique para copiar"
    >
      {copied ? "copiado!" : placeholder}
    </button>
  );
}
