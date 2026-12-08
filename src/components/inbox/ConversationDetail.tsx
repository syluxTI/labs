import { useEffect, useMemo, useRef, useState } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Building2, Archive, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  useStaffChatMessages,
  type ChatProduct,
  type ChatMessage,
} from "@/hooks/useChatMessages";
import { useAuthContext } from "@/contexts/AuthContext";
import { useConsultantOptions } from "@/hooks/useConsultantOptions";
import { useChatParticipants } from "@/hooks/useChatParticipants";
import { AnimatePresence } from "framer-motion";
import { motion } from "framer-motion";
import { MessageBubble } from "./MessageBubble";
import { ComposeArea } from "./ComposeArea";
import { InboxEmptyState } from "./InboxEmptyState";
import { ChatParticipantsPopover } from "./ChatParticipantsPopover";
import { AiSuggestionBanner } from "./AiSuggestionBanner";
import { uploadChatAttachment } from "@/lib/storage-chat";
import { useChatSuggestionAgent } from "@/hooks/useChatSuggestionAgent";
import type { MentionOption } from "./MentionAutocomplete";
import { toast } from "sonner";
import { captureError } from "@/lib/sentry";

/** Texto curto de uma mensagem pra usar em quote/preview de reply. */
function messagePreview(msg: ChatMessage | undefined): string {
  if (!msg) return "";
  if (msg.content) return msg.content;
  if (msg.attachment_type?.startsWith("image/")) return "[Imagem]";
  if (msg.attachment_type?.startsWith("audio/")) return "[Áudio]";
  if (msg.attachment_path) return "[Arquivo]";
  return "";
}

interface ConversationDetailProps {
  companyId: string | null;
  companyName: string | null;
  companyLogo: string | null;
  onOpenCompanyPanel: () => void;
  /** Produto cuja thread está sendo visualizada/respondida. Garante
   * isolamento entre Vanguard e CORE quando a mesma company existe em
   * ambos. Default 'vanguard' pra retrocompatibilidade dos callers
   * antigos do Vanguard. */
  product?: ChatProduct;
  /** BRL-349: conversa de cliente sem CS — mostra o banner de auto-atribuição. */
  showClaimAsCs?: boolean;
  onClaimAsCs?: () => void;
  claimingAsCs?: boolean;
}

export function ConversationDetail({
  companyId,
  companyName,
  companyLogo,
  onOpenCompanyPanel,
  product = "vanguard",
  showClaimAsCs = false,
  onClaimAsCs,
  claimingAsCs = false,
}: ConversationDetailProps) {
  const {
    messages,
    isLoading,
    sendMessage,
    editMessage,
    deleteMessage,
    markAsRead,
    unreadCount,
    isHistorical,
    historicalLeftAt,
  } = useStaffChatMessages(companyId || undefined, product);
  const { isCS, isAdmin, user } = useAuthContext();
  const scrollRef = useRef<HTMLDivElement>(null);
  const unreadDividerRef = useRef<HTMLDivElement>(null);
  const [sending, setSending] = useState(false);
  const [prefillMessage, setPrefillMessage] = useState<string | undefined>();
  const [prefillKey, setPrefillKey] = useState(0);

  // BRL-348: leitura por-usuário (read_by_me) e o popover de participantes são
  // exclusivos do CORE (modelo grupo) — segue atrás de `enableGroupFeatures`.
  // BRL-349: reply/editar/@menção (rich chat) passam a valer no Vanguard também,
  // SEM virar grupo (acesso continua por marcação em chat_participants).
  const enableGroupFeatures = product === "core";
  const enableRichChat = product === "vanguard" || product === "core";
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [editing, setEditing] = useState<ChatMessage | null>(null);

  // Membros mencionáveis:
  //  - CORE (grupo): todos os consultores ativos + o cliente da thread.
  //  - Vanguard (não-grupo): só os participantes marcados na conversa
  //    (consultores tagueados) + o cliente da thread.
  const { data: consultants = [] } = useConsultantOptions({
    enabled: product === "core",
    forCore: true,
  });
  const { participants } = useChatParticipants(companyId || undefined, product);
  const mentionMembers = useMemo<MentionOption[]>(() => {
    if (!enableRichChat) return [];
    const byId = new Map<string, MentionOption>();
    if (product === "core") {
      for (const c of consultants) {
        if (c.id) byId.set(c.id, { id: c.id, name: c.full_name, avatar_url: c.avatar_url });
      }
    } else {
      for (const p of participants) {
        if (p.user_id) {
          byId.set(p.user_id, {
            id: p.user_id,
            name: p.profile?.full_name || p.profile?.email || "Consultor",
            avatar_url: p.profile?.avatar_url ?? null,
          });
        }
      }
    }
    // Cliente(s) que enviaram na thread — pra staff poder mencionar o dono.
    for (const m of messages) {
      if (m.sender_type === "client" && m.sender_id && !byId.has(m.sender_id)) {
        byId.set(m.sender_id, {
          id: m.sender_id,
          name: m.sender?.full_name || "Cliente",
          avatar_url: m.sender?.avatar_url ?? null,
        });
      }
    }
    return Array.from(byId.values());
  }, [enableRichChat, product, consultants, participants, messages]);

  // Reset de reply/edição ao trocar de conversa.
  useEffect(() => {
    setReplyingTo(null);
    setEditing(null);
  }, [companyId]);

  const { activeSuggestion, dismissSuggestion, applySuggestion } =
    useChatSuggestionAgent(companyId || undefined, messages);

  // Snapshot unread state before markAsRead clears it
  const firstUnreadIdRef = useRef<string | null>(null);
  const unreadSnapshotRef = useRef<number>(0);
  const hasSnapshotRef = useRef(false);

  // Capture unread snapshot before marking as read.
  // BRL-348: no CORE o "não lido" é por-usuário (read_by_me); no Vanguard
  // segue o is_read compartilhado.
  useEffect(() => {
    if (!hasSnapshotRef.current && messages.length > 0) {
      const unreadClient = messages.filter(m =>
        m.sender_type === 'client' &&
        (enableGroupFeatures ? !m.read_by_me : !m.is_read),
      );
      if (unreadClient.length > 0) {
        firstUnreadIdRef.current = unreadClient[0].id;
        unreadSnapshotRef.current = unreadClient.length;
      }
      hasSnapshotRef.current = true;
    }
  }, [messages, enableGroupFeatures]);

  // Reset snapshot when conversation changes
  useEffect(() => {
    firstUnreadIdRef.current = null;
    unreadSnapshotRef.current = 0;
    hasSnapshotRef.current = false;
  }, [companyId]);

  // Depois que o consultor leu (markAsRead zerou o unread), some com o divisor
  // de "não lidas" — senão ele fica preso na tela mesmo com o chat aberto.
  useEffect(() => {
    if (hasSnapshotRef.current && unreadCount === 0) {
      firstUnreadIdRef.current = null;
      unreadSnapshotRef.current = 0;
    }
  }, [unreadCount]);

  // Mark as read when conversation is selected or new messages arrive.
  // Histórico não marca (read-only — não tem UPDATE permission via RLS).
  useEffect(() => {
    if (companyId && unreadCount > 0 && !isHistorical) {
      markAsRead();
    }
  }, [companyId, unreadCount, markAsRead, isHistorical]);

  // Auto-scroll: sempre pro fim quando as mensagens mudam (abrir, enviar,
  // polling). Antes, se o divisor de "não lidas" existisse, o efeito
  // re-centralizava NELE a cada atualização (polling 5s / envio) — a conversa
  // ficava "subindo" pro divisor vermelho a cada mensagem enviada.
  useEffect(() => {
    const viewport = scrollRef.current?.querySelector(
      "[data-radix-scroll-area-viewport]"
    );
    if (viewport) viewport.scrollTop = viewport.scrollHeight;
  }, [messages]);

  if (!companyId) {
    return <InboxEmptyState />;
  }

  const handleSend = async ({
    content,
    file,
    replyToId,
    mentions,
  }: {
    content?: string;
    file?: File;
    replyToId?: string | null;
    mentions?: string[];
  }) => {
    if (sending) return;
    setSending(true);
    try {
      let attachment: { path: string; name: string; type: string; size: number } | undefined;
      if (file) {
        attachment = await uploadChatAttachment(companyId, file);
      }
      await sendMessage({ content, attachment, replyToId, mentions });
      setReplyingTo(null);
    } catch (error) {
      captureError(error, { source: "ConversationDetail", operation: "sendMessage" });
      toast.error("Erro ao enviar mensagem");
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteMessage(id);
    } catch (error) {
      captureError(error, { source: "ConversationDetail", operation: "deleteMessage" });
      toast.error("Erro ao apagar mensagem");
    }
  };

  const handleSaveEdit = async ({
    id,
    content,
    mentions,
  }: {
    id: string;
    content: string;
    mentions: string[];
  }) => {
    if (sending) return;
    setSending(true);
    try {
      await editMessage({ id, content, mentions });
      setEditing(null);
    } catch (error) {
      captureError(error, { source: "ConversationDetail", operation: "editMessage" });
      toast.error("Erro ao editar mensagem");
    } finally {
      setSending(false);
    }
  };


  return (
    <div className="flex flex-col h-full min-w-0 overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 min-w-0">
        <div className="flex items-center gap-3 bg-muted/50 rounded-3xl px-4 py-2.5">
          <Avatar className="h-10 w-10 shrink-0">
            <AvatarImage src={companyLogo || undefined} />
            <AvatarFallback className="text-sm">
              {companyName?.substring(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <h3 className="text-sm font-semibold truncate">{companyName}</h3>
            <p className="text-xs text-muted-foreground">Cliente</p>
          </div>
          {/* BRL-348: no CORE todos os consultores já participam (grupo);
              a adição/remoção manual só existe no Vanguard. */}
          {!enableGroupFeatures && (isCS || isAdmin) && (
            <ChatParticipantsPopover
              companyId={companyId}
              product={product}
              shouldGlow={activeSuggestion?.recommend_consultant && !activeSuggestion?.already_has_consultant}
              recommendedConsultantId={activeSuggestion?.consultant_id}
              recommendedConsultantName={activeSuggestion?.consultant_name}
              onConsultantAdded={dismissSuggestion}
            />
          )}
          <Button
            variant="ghost"
            size="icon"
            className="shrink-0"
            onClick={onOpenCompanyPanel}
            title="Ver detalhes da empresa"
          >
            <Building2 className="h-5 w-5" />
          </Button>
        </div>
      </div>

      {/* BRL-349: banner de auto-atribuição (cliente sem CS responsável) */}
      {showClaimAsCs && (
        <div className="mx-4 mb-2 flex items-center gap-3 rounded-xl border border-primary/30 bg-primary/5 px-4 py-2.5">
          <UserPlus className="h-4 w-4 shrink-0 text-primary" />
          <p className="flex-1 text-xs text-muted-foreground">
            Este cliente ainda não tem CS responsável. Atribua a você para
            responder e passar a acompanhá-lo.
          </p>
          <Button
            size="sm"
            className="shrink-0"
            style={{ backgroundColor: "#93000E", color: "#fff" }}
            disabled={claimingAsCs}
            onClick={onClaimAsCs}
          >
            {claimingAsCs ? "Atribuindo..." : "Atribuir a mim e responder"}
          </Button>
        </div>
      )}

      {/* Messages */}
      <ScrollArea className="flex-1 min-h-0 p-4" ref={scrollRef}>
        <AnimatePresence mode="popLayout">
          <div className="space-y-3">
            {messages.map((msg, index) => {
              // Bolha à direita só pra mensagens que EU mandei (qualquer
              // outro remetente — cliente ou outro staff — vai pra esquerda).
              const isOwn = msg.sender_id === user?.id;
              const showUnreadDivider = msg.id === firstUnreadIdRef.current;
              const msgDate = new Date(msg.created_at).toDateString();
              const prevDate = index > 0 ? new Date(messages[index - 1].created_at).toDateString() : null;
              const showDateSeparator = index === 0 || msgDate !== prevDate;

              return (
                <div key={msg.id}>
                  {showDateSeparator && (
                    <div className="flex justify-center my-3">
                      <span className="text-[11px] text-muted-foreground bg-muted/80 px-3 py-1 rounded-full">
                        {format(new Date(msg.created_at), "dd/MM/yyyy", { locale: ptBR })}
                      </span>
                    </div>
                  )}
                  {showUnreadDivider && (
                    <motion.div
                      ref={unreadDividerRef}
                      initial={{ opacity: 0, scaleX: 0 }}
                      animate={{ opacity: 1, scaleX: 1 }}
                      className="flex items-center gap-3 my-4"
                    >
                      <div className="flex-1 h-px bg-destructive/40" />
                      <span className="text-xs font-medium text-destructive whitespace-nowrap">
                        {unreadSnapshotRef.current} mensagem{unreadSnapshotRef.current > 1 ? ' não lidas' : ' não lida'}
                      </span>
                      <div className="flex-1 h-px bg-destructive/40" />
                    </motion.div>
                  )}
                  <MessageBubble
                    message={msg}
                    isOwn={isOwn}
                    index={index}
                    enableGroupFeatures={enableRichChat}
                    repliedTo={
                      msg.reply_to_id
                        ? (() => {
                            const parent = messages.find((m) => m.id === msg.reply_to_id);
                            if (!parent) return null;
                            return {
                              senderName:
                                parent.sender?.full_name ||
                                (parent.sender_type === "client" ? "Cliente" : "Equipe"),
                              preview: messagePreview(parent),
                            };
                          })()
                        : null
                    }
                    onReply={setReplyingTo}
                    onEdit={setEditing}
                    onDelete={(m) => handleDelete(m.id)}
                  />
                </div>
              );
            })}
          </div>
        </AnimatePresence>
      </ScrollArea>

      {/* AI Suggestion Banner — só pra quem está ativo na conversa */}
      <AnimatePresence>
        {activeSuggestion && !isHistorical && (
          <AiSuggestionBanner
            suggestion={activeSuggestion}
            onApply={() => {
              const text = applySuggestion();
              if (text) {
                setPrefillMessage(text);
                setPrefillKey((k) => k + 1);
              }
            }}
            onDismiss={dismissSuggestion}
          />
        )}
      </AnimatePresence>

      {/* Histórico: banner read-only no lugar do ComposeArea. Renderiza
          quando o user atual é participante histórico (saiu do chat). */}
      {isHistorical ? (
        <div className="border-t bg-muted/30 px-4 py-3 flex items-start gap-3">
          <Archive className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
          <div className="text-xs text-muted-foreground leading-relaxed">
            <p className="font-medium text-foreground">
              Você saiu desta conversa{historicalLeftAt
                ? ` em ${format(new Date(historicalLeftAt), "dd 'de' MMM 'de' yyyy", { locale: ptBR })}`
                : ""}.
            </p>
            <p>
              Histórico em modo somente leitura — mensagens posteriores à sua saída não estão visíveis.
              Peça pro CS te adicionar de volta se precisar atender o cliente novamente.
            </p>
          </div>
        </div>
      ) : (
        <ComposeArea
          onSend={handleSend}
          sending={sending}
          initialMessage={prefillMessage}
          initialMessageKey={prefillKey}
          enableGroupFeatures={enableRichChat}
          members={mentionMembers}
          replyingTo={
            replyingTo
              ? {
                  id: replyingTo.id,
                  senderName:
                    replyingTo.sender?.full_name ||
                    (replyingTo.sender_type === "client" ? "Cliente" : "Equipe"),
                  preview: messagePreview(replyingTo),
                }
              : null
          }
          onCancelReply={() => setReplyingTo(null)}
          editing={editing ? { id: editing.id, content: editing.content || "" } : null}
          onCancelEdit={() => setEditing(null)}
          onSaveEdit={handleSaveEdit}
        />
      )}
    </div>
  );
}
