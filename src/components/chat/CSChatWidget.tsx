import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  MessageCircle,
  X,
  Send,
  Headphones,
  Paperclip,
  FileText,
  Download,
  User,
  Reply,
  Trash2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useSearchParams } from "react-router-dom";
import { useClientChatMessages, useChatRecipient } from "@/hooks/useChatMessages";
import { useAuthContext } from "@/contexts/AuthContext";
import { consumirPedidoAbrirChat } from "@/lib/vanguard-chat-link";
import { uploadChatAttachment, getChatAttachmentUrl } from "@/lib/storage-chat";
import { AudioPlayer } from "@/components/chat/AudioPlayer";
import { AudioRecorder } from "@/components/chat/AudioRecorder";
import { format, formatDistanceStrict } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useQuery } from "@tanstack/react-query";
import type { ChatMessage } from "@/hooks/useChatMessages";
import { SkeletonChat } from "@/components/shared/Skeletons";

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

function ChatAttachment({ message, isOwn }: { message: ChatMessage; isOwn: boolean }) {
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
      <a href={signedUrl} target="_blank" rel="noopener noreferrer" className="block mt-1">
        <img src={signedUrl} alt={message.attachment_name || "Imagem"} className="max-w-full max-h-40 rounded object-cover" />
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
        isOwn ? "bg-primary-foreground/10" : "bg-muted"
      )}
    >
      <FileText className="h-3 w-3 shrink-0" />
      <span className="truncate flex-1">{message.attachment_name || "Arquivo"}</span>
      <Download className="h-3 w-3 shrink-0 opacity-60" />
    </a>
  );
}

export function CSChatWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [novaMensagem, setNovaMensagem] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  // BRL-349: responder mensagem específica (mesma UX do CORE).
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const unreadDividerRef = useRef<HTMLDivElement>(null);

  // Snapshot unread state before markAsRead clears it
  const firstUnreadIdRef = useRef<string | null>(null);
  const unreadSnapshotRef = useRef<number>(0);
  const hasSnapshotRef = useRef(false);

  const { company, user } = useAuthContext();
  const { messages, sendMessage, deleteMessage, markAsRead, unreadCount, isLoading } =
    useClientChatMessages("vanguard");
  const { data: recipient } = useChatRecipient(company?.id);
  const [searchParams, setSearchParams] = useSearchParams();

  // Link do e-mail de aviso do chat (/vanguard?chat=1, ou o pedido guardado
  // antes do login): abre o chat e tira o parâmetro da URL.
  useEffect(() => {
    if (!consumirPedidoAbrirChat(`?${searchParams.toString()}`)) return;
    setIsOpen(true);
    if (searchParams.has("chat")) {
      const resto = new URLSearchParams(searchParams);
      resto.delete("chat");
      setSearchParams(resto, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  // Capture unread snapshot before marking as read
  useEffect(() => {
    if (!hasSnapshotRef.current && messages.length > 0) {
      const unreadStaff = messages.filter(m => m.sender_type === 'staff' && !m.is_read);
      if (unreadStaff.length > 0) {
        firstUnreadIdRef.current = unreadStaff[0].id;
        unreadSnapshotRef.current = unreadStaff.length;
      }
      hasSnapshotRef.current = true;
    }
  }, [messages]);

  // Scroll to bottom (or unread divider) when messages change
  useEffect(() => {
    if (scrollRef.current) {
      if (unreadDividerRef.current) {
        unreadDividerRef.current.scrollIntoView({ block: "center" });
      } else {
        scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
      }
    }
  }, [messages]);

  // Mark messages as read when opening
  useEffect(() => {
    if (isOpen && unreadCount > 0) {
      markAsRead();
    }
  }, [isOpen, unreadCount, markAsRead]);

  // Reset snapshot when chat is closed (next open will re-snapshot)
  useEffect(() => {
    if (!isOpen) {
      firstUnreadIdRef.current = null;
      unreadSnapshotRef.current = 0;
      hasSnapshotRef.current = false;
      setReplyingTo(null);
    }
  }, [isOpen]);

  const handleEnviar = async () => {
    if (!novaMensagem.trim() && !selectedFile) return;

    setSending(true);
    try {
      let attachment: { path: string; name: string; type: string; size: number } | undefined;
      if (selectedFile && company?.id) {
        attachment = await uploadChatAttachment(company.id, selectedFile);
      }
      await sendMessage({
        content: novaMensagem.trim() || undefined,
        attachment,
        replyToId: replyingTo?.id ?? null,
      });
      setNovaMensagem("");
      setSelectedFile(null);
      setReplyingTo(null);
    } catch {
      // Global mutation error handler captures this
    } finally {
      setSending(false);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) setSelectedFile(file);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleAudioComplete = async (file: File) => {
    setIsRecording(false);
    setSending(true);
    try {
      let attachment: { path: string; name: string; type: string; size: number } | undefined;
      if (company?.id) {
        attachment = await uploadChatAttachment(company.id, file);
      }
      await sendMessage({ attachment });
    } catch {
      // Global mutation error handler captures this
    } finally {
      setSending(false);
    }
  };

  // Derive CS name: configured recipient > last staff message sender > fallback
  const staffSender = !recipient
    ? messages.findLast(m => m.sender_type === 'staff')?.sender
    : null;
  const recipientName = recipient?.full_name || staffSender?.full_name || 'Suporte';
  const recipientAvatar = recipient?.avatar_url || staffSender?.avatar_url;
  const recipientInitials = recipientName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();

  return (
    <>
      {/* Hidden file input — at top level so ref always works */}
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
          "bg-gradient-to-br from-[#93000E] to-[#5a0008] hover:from-[#7a000b] hover:to-[#4a0006]",
          "transition-all duration-300 ease-out",
          "[&_svg]:!h-6 [&_svg]:!w-6 md:[&_svg]:!h-7 md:[&_svg]:!w-7",
          isOpen
            ? "scale-0 opacity-0 pointer-events-none"
            : "scale-100 opacity-100 animate-chat-pop"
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
          "fixed bottom-6 right-6 z-50 w-[min(560px,94vw)]",
          "transition-all duration-300 ease-out origin-bottom-right",
          isOpen
            ? "scale-100 opacity-100 translate-y-0"
            : "scale-95 opacity-0 translate-y-4 pointer-events-none"
        )}
      >
        <div className="bg-card border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col font-sora">
          {/* Header */}
          <div className="bg-gradient-to-r from-[#93000E] to-[#5a0008] p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="relative">
                <Avatar className="w-14 h-14 border-2 border-white/20">
                  <AvatarImage src={recipientAvatar || undefined} />
                  <AvatarFallback className="bg-white/20 text-white text-base">
                    {recipientName !== 'Suporte' ? recipientInitials : <Headphones className="w-6 h-6" />}
                  </AvatarFallback>
                </Avatar>
                <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-400 border-2 border-[#93000E]"></span>
              </div>
              <div>
                <p className="text-base font-semibold text-white">{recipientName}</p>
                <p className="text-sm text-white/70">
                  {(recipient || staffSender) ? 'Online' : 'Suporte'}
                </p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-white/70 hover:text-white hover:bg-white/10"
              onClick={() => setIsOpen(false)}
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
                <div className="text-center text-muted-foreground text-base py-8">
                  <Headphones className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <p>Nenhuma mensagem ainda.</p>
                  <p className="text-sm mt-1">Envie uma mensagem para iniciar a conversa!</p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isOwnMessage = msg.sender_id === user?.id;
                  const senderName = msg.sender?.full_name;
                  const senderInitials = senderName?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
                  const showUnreadDivider = msg.id === firstUnreadIdRef.current;
                  return (
                    <div key={msg.id}>
                      {showUnreadDivider && (
                        <div ref={unreadDividerRef} className="flex items-center gap-3 my-3">
                          <div className="flex-1 h-px bg-foreground/20" />
                          <span className="text-sm font-semibold whitespace-nowrap">
                            {unreadSnapshotRef.current} mensagem{unreadSnapshotRef.current > 1 ? ' não lidas' : ' não lida'}
                          </span>
                          <div className="flex-1 h-px bg-foreground/20" />
                        </div>
                      )}
                    <div
                      className={cn(
                        "group flex gap-2",
                        isOwnMessage ? "flex-row-reverse" : ""
                      )}
                    >
                      <Avatar className="w-10 h-10 shrink-0 mt-0.5">
                        <AvatarImage src={msg.sender?.avatar_url || undefined} />
                        <AvatarFallback className={cn(
                          "text-sm",
                          isOwnMessage
                            ? "bg-primary/20 text-primary"
                            : "bg-primary/20 text-primary"
                        )}>
                          {senderInitials || (isOwnMessage ? <User className="w-5 h-5" /> : <Headphones className="w-5 h-5" />)}
                        </AvatarFallback>
                      </Avatar>
                      <div className={cn(
                        "max-w-[70%] flex flex-col",
                        isOwnMessage ? "items-end" : "items-start"
                      )}>
                        <div className={cn(
                          "rounded-2xl px-3 py-2",
                          isOwnMessage
                            ? "bg-primary text-primary-foreground rounded-tr-sm"
                            : "bg-secondary rounded-tl-sm"
                        )}>
                          {msg.deleted_at ? (
                            /* BRL-349: o cliente só vê as PRÓPRIAS apagadas (as
                               da equipe somem via RLS) → placeholder. */
                            <p className={cn(
                              "text-sm italic",
                              isOwnMessage ? "text-primary-foreground/70" : "text-muted-foreground"
                            )}>
                              Você apagou esta mensagem
                            </p>
                          ) : (
                            <>
                              {/* BRL-349: quote da mensagem citada */}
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
                              {msg.content && (
                                <p className="text-base whitespace-pre-wrap">{msg.content}</p>
                              )}
                              <ChatAttachment message={msg} isOwn={isOwnMessage} />
                            </>
                          )}
                          <p className={cn(
                            "text-xs mt-1",
                            isOwnMessage ? "text-primary-foreground/70" : "text-muted-foreground"
                          )}>
                            {format(new Date(msg.created_at), "HH:mm", { locale: ptBR })}
                            {msg.edited_at && <span className="italic"> · editada</span>}
                          </p>
                        </div>
                        {/* BRL-349: ações — responder / apagar (só a própria) */}
                        {!msg.deleted_at && (
                          <div className="flex items-center gap-1 mt-0.5 opacity-0 group-hover:opacity-100 transition">
                            <button
                              type="button"
                              title="Responder"
                              onClick={() => {
                                setReplyingTo(msg);
                                inputRef.current?.focus();
                              }}
                              className="h-6 w-6 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition"
                            >
                              <Reply className="h-3.5 w-3.5" />
                            </button>
                            {isOwnMessage && (
                              <button
                                type="button"
                                title="Apagar"
                                onClick={() => {
                                  if (window.confirm("Apagar esta mensagem?")) {
                                    void deleteMessage(msg.id);
                                  }
                                }}
                                className="h-6 w-6 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-destructive hover:bg-muted transition"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                        {isOwnMessage && msg.first_staff_response_at && (
                          <p className="text-[10px] text-muted-foreground mt-0.5 px-1">
                            Respondido em {formatDistanceStrict(new Date(msg.first_staff_response_at), new Date(msg.created_at), { locale: ptBR })}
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

          {/* File preview — card do anexo a enviar (mesma UX do CORE) */}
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

          {/* BRL-349: preview do reply */}
          {replyingTo && (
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
          <div className="p-2">
            <form
              onSubmit={(e) => { e.preventDefault(); handleEnviar(); }}
              className="flex gap-2 items-center"
            >
              {isRecording ? (
                <AudioRecorder
                  onRecordingComplete={handleAudioComplete}
                  onStatusChange={(active) => setIsRecording(active)}
                  disabled={sending}
                  compact
                />
              ) : (
                <>
                  <div
                    className="h-10 w-10 shrink-0 rounded-full inline-flex items-center justify-center hover:bg-accent text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Paperclip className="w-4 h-4" />
                  </div>
                  <AudioRecorder
                    onRecordingComplete={handleAudioComplete}
                    onStatusChange={(active) => setIsRecording(active)}
                    disabled={sending || !!selectedFile}
                    compact
                  />
                  <Input
                    ref={inputRef}
                    placeholder="Digite sua mensagem..."
                    value={novaMensagem}
                    onChange={(e) => setNovaMensagem(e.target.value)}
                    className="flex-1 h-10 rounded-full bg-secondary border-0"
                  />
                  <Button
                    type="submit"
                    size="icon"
                    className="h-10 w-10 rounded-full bg-gradient-to-r from-[#93000E] to-[#5a0008]"
                    disabled={sending || (!novaMensagem.trim() && !selectedFile)}
                  >
                    <Send className="w-4 h-4" />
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
