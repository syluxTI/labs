/**
 * Versão CORE do chat widget flutuante. Mesmo comportamento do
 * `CSChatWidget` do Vanguard (mesmos hooks, mesmo polling 5s, mesmo
 * attachments + áudio), mas com paleta CORE: o gradient vermelho vira
 * `bg-primary` (resolve pro amarelo CORE via `.core-theme`).
 *
 * Reusa 100% dos hooks: `useClientChatMessages`, `useChatRecipient`,
 * `uploadChatAttachment`, `AudioPlayer`, `AudioRecorder` — todos do Vanguard.
 * A thread compartilha a tabela `public.chat_messages` (scoped por
 * `company_id`).
 */
import { useState, useEffect, useMemo, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  MessageCircle,
  X,
  Send,
  Headphones,
  Paperclip,
  FileText,
  Download,
  User,
  Users,
  Reply,
  Pencil,
  Trash2,
  Check,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useClientChatMessages } from "@/hooks/useChatMessages";
import { useAuthContext } from "@/contexts/AuthContext";
import { uploadChatAttachment, getChatAttachmentUrl } from "@/lib/storage-chat";
import { AudioPlayer } from "@/components/chat/AudioPlayer";
import { AudioRecorder } from "@/components/chat/AudioRecorder";
import { format, formatDistanceStrict } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { captureError } from "@/lib/sentry";
import type { ChatMessage } from "@/hooks/useChatMessages";
import { MentionAutocomplete, type MentionOption } from "@/components/inbox/MentionAutocomplete";
import {
  getMentionQuery,
  applyMention,
  resolveMentionIds,
  firstNameToken,
  splitMentionParts,
} from "@/lib/chat-mentions";
import { SkeletonChat } from "@/components/shared/Skeletons";

/** Conteúdo com @menções em destaque (lado cliente). */
function WidgetContent({ content }: { content: string }) {
  return (
    <p className="text-base">
      {splitMentionParts(content).map((part, i) =>
        part.isMention ? (
          <span key={i} className="font-semibold underline decoration-dotted">
            {part.text}
          </span>
        ) : (
          <span key={i}>{part.text}</span>
        ),
      )}
    </p>
  );
}

/** Tamanho de arquivo legível (B/KB/MB). */
function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Texto curto de uma mensagem pra quote/preview de reply. */
function widgetPreview(msg: ChatMessage | undefined): string {
  if (!msg) return "";
  if (msg.content) return msg.content;
  if (msg.attachment_type?.startsWith("image/")) return "[Imagem]";
  if (msg.attachment_type?.startsWith("audio/")) return "[Áudio]";
  if (msg.attachment_path) return "[Arquivo]";
  return "";
}

function ChatAttachment({
  message,
  isOwn,
}: {
  message: ChatMessage;
  isOwn: boolean;
}) {
  const isImage = message.attachment_type?.startsWith("image/");
  const isAudio = message.attachment_type?.startsWith("audio/");
  const { data: signedUrl } = useQuery({
    queryKey: ["chat-attachment-url", message.attachment_path],
    queryFn: () => getChatAttachmentUrl(message.attachment_path!),
    enabled: !!message.attachment_path,
    staleTime: 50 * 60 * 1000,
  });

  if (!message.attachment_path) return null;

  if (isImage && signedUrl) {
    return (
      <a
        href={signedUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="block mt-1"
      >
        <img
          src={signedUrl}
          alt={message.attachment_name || "Imagem"}
          className="max-w-full max-h-40 rounded object-cover"
        />
      </a>
    );
  }

  if (isAudio && signedUrl) {
    return <AudioPlayer src={signedUrl} isStaff={isOwn} />;
  }

  return (
    <a
      href={signedUrl || "#"}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "flex items-center gap-2 mt-1 p-1.5 rounded text-sm",
        isOwn ? "bg-primary-foreground/10" : "bg-muted",
      )}
    >
      <FileText className="h-3 w-3 shrink-0" />
      <span className="truncate flex-1">
        {message.attachment_name || "Arquivo"}
      </span>
      <Download className="h-3 w-3 shrink-0 opacity-60" />
    </a>
  );
}

export function CoreCSChatWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [novaMensagem, setNovaMensagem] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const unreadDividerRef = useRef<HTMLDivElement>(null);

  const firstUnreadIdRef = useRef<string | null>(null);
  const unreadSnapshotRef = useRef<number>(0);
  const hasSnapshotRef = useRef(false);

  const { company, user } = useAuthContext();
  const { messages, sendMessage, editMessage, deleteMessage, markAsRead, unreadCount, isLoading } =
    useClientChatMessages("core");

  // BRL-348: chat do CORE como grupo — reply, edição da própria mensagem e
  // @menção dos consultores que já participaram da conversa.
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [selectedMentions, setSelectedMentions] = useState<MentionOption[]>([]);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const caretRef = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const mentionMembers = useMemo<MentionOption[]>(() => {
    const byId = new Map<string, MentionOption>();
    for (const m of messages) {
      if (m.sender_type === "staff" && m.sender_id && !byId.has(m.sender_id)) {
        byId.set(m.sender_id, {
          id: m.sender_id,
          name: m.sender?.full_name || "Equipe",
          avatar_url: m.sender?.avatar_url ?? null,
        });
      }
    }
    return Array.from(byId.values());
  }, [messages]);

  const mentionOptions = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase();
    return mentionMembers.filter((m) => m.name.toLowerCase().includes(q)).slice(0, 6);
  }, [mentionQuery, mentionMembers]);

  useEffect(() => {
    if (!hasSnapshotRef.current && messages.length > 0) {
      const unreadStaff = messages.filter(
        (m) => m.sender_type === "staff" && !m.is_read,
      );
      if (unreadStaff.length > 0) {
        firstUnreadIdRef.current = unreadStaff[0].id;
        unreadSnapshotRef.current = unreadStaff.length;
      }
      hasSnapshotRef.current = true;
    }
  }, [messages]);

  // Sempre rola pro fim quando as mensagens mudam (abrir, enviar, polling).
  // Antes, se o divisor de "não lidas" existisse, o efeito re-centralizava
  // NELE a cada atualização (polling 5s / envio) — o chat ficava "voltando
  // lá pra cima" e nunca parava no fim.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  useEffect(() => {
    if (isOpen && unreadCount > 0) {
      markAsRead();
    }
  }, [isOpen, unreadCount, markAsRead]);

  // Quando o cliente leu (markAsRead zerou o is_read → unreadCount 0), some
  // com o divisor de "não lidas" — senão ele fica preso na tela pra sempre.
  useEffect(() => {
    if (hasSnapshotRef.current && unreadCount === 0) {
      firstUnreadIdRef.current = null;
      unreadSnapshotRef.current = 0;
    }
  }, [unreadCount]);

  useEffect(() => {
    if (!isOpen) {
      firstUnreadIdRef.current = null;
      unreadSnapshotRef.current = 0;
      hasSnapshotRef.current = false;
    }
  }, [isOpen]);

  const resetCompose = () => {
    setNovaMensagem("");
    setSelectedFile(null);
    setSelectedMentions([]);
    setMentionQuery(null);
    setReplyingTo(null);
    setEditing(null);
  };

  const handleEnviar = async () => {
    const msg = novaMensagem.trim();

    // Modo edição: salva a própria mensagem.
    if (editing) {
      if (!msg) return;
      setSending(true);
      try {
        await editMessage({
          id: editing.id,
          content: msg,
          mentions: resolveMentionIds(msg, selectedMentions),
        });
        resetCompose();
      } catch {
        // Global mutation error handler captures this
      } finally {
        setSending(false);
      }
      return;
    }

    if (!msg && !selectedFile) return;

    setSending(true);
    try {
      let attachment:
        | { path: string; name: string; type: string; size: number }
        | undefined;
      if (selectedFile && company?.id) {
        attachment = await uploadChatAttachment(company.id, selectedFile);
      }
      await sendMessage({
        content: msg || undefined,
        attachment,
        replyToId: replyingTo?.id ?? null,
        mentions: resolveMentionIds(msg, selectedMentions),
      });
      resetCompose();
    } catch (error) {
      // Antes o erro era engolido silenciosamente — se o upload do anexo
      // falha, o arquivo ficava preso no preview sem feedback. Agora avisa.
      captureError(error, { source: "CoreCSChatWidget", operation: "sendMessage" });
      toast.error(
        selectedFile
          ? "Não foi possível enviar o arquivo. Tente novamente."
          : "Não foi possível enviar a mensagem. Tente novamente.",
      );
    } finally {
      setSending(false);
    }
  };

  const refreshMention = (value: string, caret: number) => {
    caretRef.current = caret;
    const active = getMentionQuery(value, caret);
    setMentionQuery(active ? active.query : null);
    setActiveIndex(0);
  };

  const pickMention = (member: MentionOption) => {
    const { text, caret } = applyMention(novaMensagem, caretRef.current, member);
    setNovaMensagem(text);
    setSelectedMentions((prev) =>
      prev.some((m) => m.id === member.id) ? prev : [...prev, member],
    );
    setMentionQuery(null);
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(caret, caret);
        caretRef.current = caret;
      }
    });
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (mentionOptions.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((i) => (i + 1) % mentionOptions.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((i) => (i - 1 + mentionOptions.length) % mentionOptions.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        pickMention(mentionOptions[activeIndex]);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setMentionQuery(null);
      }
    }
  };

  // BRL-348: ao editar, pré-carrega o conteúdo e reconstrói as menções.
  useEffect(() => {
    if (editing) {
      setNovaMensagem(editing.content || "");
      setSelectedMentions(
        mentionMembers.filter((m) =>
          (editing.content || "").includes(`@${firstNameToken(m.name)}`),
        ),
      );
      inputRef.current?.focus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) setSelectedFile(file);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleAudioComplete = async (file: File) => {
    setIsRecording(false);
    setSending(true);
    try {
      let attachment:
        | { path: string; name: string; type: string; size: number }
        | undefined;
      if (company?.id) {
        attachment = await uploadChatAttachment(company.id, file);
      }
      await sendMessage({ attachment });
    } catch (error) {
      captureError(error, { source: "CoreCSChatWidget", operation: "sendAudio" });
      toast.error("Não foi possível enviar o áudio. Tente novamente.");
    } finally {
      setSending(false);
    }
  };

  // BRL-348: o chat virou grupo — o header mostra "Equipe CORE" (identidade
  // do grupo) em vez de um único destinatário. Cada mensagem já exibe o
  // consultor individual que respondeu.
  const staffCount = mentionMembers.length;

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        onChange={handleFileSelect}
        disabled={sending}
        className="hidden"
      />

      {/* FAB Button */}
      <Button
        onClick={() => setIsOpen(true)}
        className={cn(
          "fixed bottom-6 right-6 h-14 w-14 md:h-16 md:w-16 rounded-full shadow-lg z-50",
          "bg-primary text-primary-foreground hover:bg-primary/90",
          "transition-all duration-300 ease-out",
          "[&_svg]:!h-6 [&_svg]:!w-6 md:[&_svg]:!h-7 md:[&_svg]:!w-7",
          isOpen
            ? "scale-0 opacity-0 pointer-events-none"
            : "scale-100 opacity-100",
        )}
        size="icon"
      >
        <MessageCircle />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-red-500 text-[10px] font-bold flex items-center justify-center text-white">
            {unreadCount}
          </span>
        )}
      </Button>

      {/* Chat Panel */}
      <div
        className={cn(
          // No celular o painel ocupa a largura toda menos uma margem de 12px
          // de cada lado; do `sm` em diante, a mesma posição do botão.
          "fixed bottom-3 right-3 z-50 w-[min(560px,calc(100vw-1.5rem))] sm:bottom-6 sm:right-6",
          "transition-all duration-300 ease-out origin-bottom-right",
          isOpen
            ? "scale-100 opacity-100 translate-y-0"
            : "scale-95 opacity-0 translate-y-4 pointer-events-none",
        )}
      >
        <div className="bg-card border border-border rounded-xl shadow-2xl shadow-black/40 overflow-hidden flex flex-col">
          {/* Header — identidade de grupo "Equipe CORE" (BRL-348) */}
          <div className="relative flex items-center justify-between gap-3 border-b border-border p-4">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,hsl(var(--primary)/0.12),transparent_65%)]"
            />
            <div className="relative flex min-w-0 items-center gap-3">
              <div className="relative shrink-0">
                <Avatar className="w-11 h-11">
                  <AvatarFallback className="bg-primary/15 text-primary">
                    <Users className="w-5 h-5" />
                  </AvatarFallback>
                </Avatar>
                <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-400 border-2 border-card"></span>
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-primary">
                  Fale com a gente
                </p>
                <p className="text-base font-semibold leading-tight">Equipe CORE</p>
                <p className="text-xs text-muted-foreground">
                  {staffCount > 0
                    ? `${staffCount} consultor${staffCount > 1 ? "es" : ""}`
                    : "Online"}
                </p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="relative h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground"
              onClick={() => setIsOpen(false)}
              aria-label="Fechar conversa"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>

          {/* Messages */}
          <div className="h-[min(600px,64vh)] overflow-y-auto px-2 py-3" ref={scrollRef}>
            <div className="space-y-3">
              {isLoading ? (
                <SkeletonChat bubbles={4} />
              ) : messages.length === 0 ? (
                <div className="mx-2 flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-10 text-center">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
                    <Headphones className="h-5 w-5" />
                  </span>
                  <p className="text-sm font-medium">Nenhuma mensagem ainda</p>
                  <p className="max-w-xs text-sm text-muted-foreground">
                    Mande uma mensagem para a equipe CORE — dúvidas, pedidos ou
                    arquivos.
                  </p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isOwnMessage = msg.sender_id === user?.id;
                  const senderName = msg.sender?.full_name;
                  const senderInitials = senderName
                    ?.split(" ")
                    .map((n) => n[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase();
                  const showUnreadDivider =
                    msg.id === firstUnreadIdRef.current;
                  return (
                    <div key={msg.id}>
                      {showUnreadDivider && (
                        <div
                          ref={unreadDividerRef}
                          className="flex items-center gap-3 my-3"
                        >
                          <div className="flex-1 h-px bg-primary/30" />
                          <span className="text-xs font-semibold uppercase tracking-[0.08em] text-primary whitespace-nowrap">
                            {unreadSnapshotRef.current} mensagem
                            {unreadSnapshotRef.current > 1
                              ? " não lidas"
                              : " não lida"}
                          </span>
                          <div className="flex-1 h-px bg-primary/30" />
                        </div>
                      )}
                      <div
                        className={cn(
                          "flex gap-2",
                          isOwnMessage ? "flex-row-reverse" : "",
                        )}
                      >
                        <Avatar className="w-10 h-10 shrink-0 mt-0.5">
                          <AvatarImage
                            src={msg.sender?.avatar_url || undefined}
                          />
                          <AvatarFallback className="text-sm bg-primary/20 text-primary">
                            {senderInitials ||
                              (isOwnMessage ? (
                                <User className="w-5 h-5" />
                              ) : (
                                <Headphones className="w-5 h-5" />
                              ))}
                          </AvatarFallback>
                        </Avatar>
                        <div
                          className={cn(
                            "group max-w-[70%] flex flex-col",
                            isOwnMessage ? "items-end" : "items-start",
                          )}
                        >
                          {/* Nome do remetente — o cliente vê cada consultor
                              individualmente (BRL-348). */}
                          {!isOwnMessage && senderName && (
                            <p className="text-xs font-medium text-muted-foreground mb-0.5 px-1">
                              {senderName}
                            </p>
                          )}
                          <div
                            className={cn(
                              "rounded-2xl px-3 py-2",
                              isOwnMessage
                                ? "bg-primary text-primary-foreground rounded-tr-sm"
                                : "bg-secondary rounded-tl-sm",
                            )}
                          >
                            {msg.deleted_at ? (
                              /* BRL-349: cliente só vê as PRÓPRIAS apagadas
                                 (as da equipe somem via RLS) → placeholder. */
                              <p className={cn(
                                "text-sm italic",
                                isOwnMessage ? "text-primary-foreground/70" : "text-muted-foreground",
                              )}>
                                Você apagou esta mensagem
                              </p>
                            ) : (
                              <>
                                {/* Quote da mensagem citada */}
                                {msg.reply_to_id && (() => {
                                  const parent = messages.find((m) => m.id === msg.reply_to_id);
                                  if (!parent) return null;
                                  return (
                                    <div
                                      className={cn(
                                        "mb-1.5 rounded-md border-l-2 pl-2 py-1 text-xs",
                                        isOwnMessage
                                          ? "border-primary-foreground/50 bg-primary-foreground/10"
                                          : "border-primary/50 bg-background/60",
                                      )}
                                    >
                                      <p className="font-medium truncate">
                                        {parent.sender?.full_name ||
                                          (parent.sender_type === "client" ? "Você" : "Equipe")}
                                      </p>
                                      <p className="opacity-80 truncate">{widgetPreview(parent)}</p>
                                    </div>
                                  );
                                })()}
                                {msg.content && <WidgetContent content={msg.content} />}
                                <ChatAttachment
                                  message={msg}
                                  isOwn={isOwnMessage}
                                />
                              </>
                            )}
                            <p
                              className={cn(
                                "text-xs mt-1",
                                isOwnMessage
                                  ? "text-primary-foreground/70"
                                  : "text-muted-foreground",
                              )}
                            >
                              {format(new Date(msg.created_at), "HH:mm", {
                                locale: ptBR,
                              })}
                              {msg.edited_at && <span className="italic"> · editada</span>}
                            </p>
                          </div>
                          {/* Ações: responder / editar / apagar (própria) */}
                          {!msg.deleted_at && (
                            <div className="flex items-center gap-1 mt-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button
                                type="button"
                                title="Responder"
                                onClick={() => {
                                  setEditing(null);
                                  setReplyingTo(msg);
                                  inputRef.current?.focus();
                                }}
                                className="h-6 w-6 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                              >
                                <Reply className="h-3.5 w-3.5" />
                              </button>
                              {isOwnMessage && msg.content && (
                                <button
                                  type="button"
                                  title="Editar"
                                  onClick={() => {
                                    setReplyingTo(null);
                                    setEditing(msg);
                                  }}
                                  className="h-6 w-6 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {isOwnMessage && (
                                <button
                                  type="button"
                                  title="Apagar"
                                  onClick={() => {
                                    setReplyingTo(null);
                                    setEditing(null);
                                    if (window.confirm("Apagar esta mensagem?")) {
                                      void deleteMessage(msg.id);
                                    }
                                  }}
                                  className="h-6 w-6 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-destructive hover:bg-muted transition-colors"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                          {isOwnMessage && msg.first_staff_response_at && (
                            <p className="text-[10px] text-muted-foreground mt-0.5 px-1">
                              Respondido em{" "}
                              {formatDistanceStrict(
                                new Date(msg.first_staff_response_at),
                                new Date(msg.created_at),
                                { locale: ptBR },
                              )}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* File preview — card do anexo a enviar */}
          {selectedFile && (
            <div className="mx-3 mb-1 flex items-center gap-3 p-2 pr-2.5 bg-muted rounded-xl border border-border">
              {selectedFile.type.startsWith("image/") ? (
                <img
                  src={URL.createObjectURL(selectedFile)}
                  alt={selectedFile.name}
                  className="h-10 w-10 rounded-lg object-cover shrink-0"
                />
              ) : (
                <div className="h-10 w-10 rounded-lg bg-primary/15 text-primary flex items-center justify-center shrink-0">
                  <FileText className="h-5 w-5" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{selectedFile.name}</p>
                <p className="text-xs text-muted-foreground">
                  {formatFileSize(selectedFile.size)} · pronto para enviar
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFile(null)}
                title="Remover anexo"
                className="h-7 w-7 shrink-0 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-background transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* BRL-348: banner de edição */}
          {editing && (
            <div className="mx-3 mb-1 flex items-center gap-2 px-3 py-1.5 bg-muted rounded-lg text-xs">
              <Check className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span className="flex-1 text-muted-foreground">Editando mensagem</span>
              <button
                type="button"
                className="shrink-0 text-muted-foreground hover:text-foreground"
                onClick={resetCompose}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* BRL-348: preview do reply */}
          {!editing && replyingTo && (
            <div className="mx-3 mb-1 flex items-start gap-2 px-3 py-1.5 bg-muted rounded-lg border-l-2 border-primary text-xs">
              <Reply className="h-3.5 w-3.5 shrink-0 mt-0.5 text-primary" />
              <div className="flex-1 min-w-0">
                <p className="font-medium text-foreground truncate">
                  Respondendo a{" "}
                  {replyingTo.sender?.full_name ||
                    (replyingTo.sender_type === "client" ? "você mesmo" : "Equipe")}
                </p>
                <p className="text-muted-foreground truncate">{widgetPreview(replyingTo)}</p>
              </div>
              <button
                type="button"
                className="shrink-0 text-muted-foreground hover:text-foreground"
                onClick={() => setReplyingTo(null)}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Input */}
          <div className="border-t border-border p-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleEnviar();
              }}
              className="relative flex gap-2 items-center"
            >
              <MentionAutocomplete
                options={mentionOptions}
                activeIndex={activeIndex}
                onSelect={pickMention}
                onHover={setActiveIndex}
              />
              {isRecording ? (
                <AudioRecorder
                  onRecordingComplete={handleAudioComplete}
                  onStatusChange={(active) => setIsRecording(active)}
                  disabled={sending}
                  compact
                />
              ) : (
                <>
                  {!editing && (
                    <div
                      className="h-10 w-10 shrink-0 rounded-full inline-flex items-center justify-center hover:bg-accent text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                      onClick={() => fileInputRef.current?.click()}
                    >
                      <Paperclip className="w-4 h-4" />
                    </div>
                  )}
                  {!editing && (
                    <AudioRecorder
                      onRecordingComplete={handleAudioComplete}
                      onStatusChange={(active) => setIsRecording(active)}
                      disabled={sending || !!selectedFile}
                      compact
                    />
                  )}
                  <Input
                    ref={inputRef}
                    placeholder={editing ? "Edite sua mensagem..." : "Digite sua mensagem..."}
                    value={novaMensagem}
                    onChange={(e) => {
                      setNovaMensagem(e.target.value);
                      refreshMention(e.target.value, e.target.selectionStart ?? e.target.value.length);
                    }}
                    onKeyDown={handleInputKeyDown}
                    onKeyUp={(e) => (caretRef.current = e.currentTarget.selectionStart ?? 0)}
                    onClick={(e) => (caretRef.current = e.currentTarget.selectionStart ?? 0)}
                    className="flex-1 h-10 rounded-full bg-secondary border-0"
                  />
                  <Button
                    type="submit"
                    size="icon"
                    className="h-10 w-10 rounded-full bg-primary text-primary-foreground hover:bg-primary/90"
                    disabled={sending || (!novaMensagem.trim() && !selectedFile)}
                  >
                    {editing ? <Check className="w-4 h-4" /> : <Send className="w-4 h-4" />}
                  </Button>
                </>
              )}
            </form>
          </div>
        </div>
      </div>
    </>
  );
}
