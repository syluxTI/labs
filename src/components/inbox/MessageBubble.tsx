import { format, formatDistanceStrict } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { User, FileText, Download, Reply, Pencil, Trash2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { getChatAttachmentUrl, type ChatBucket } from "@/lib/storage-chat";
import { AudioPlayer } from "@/components/chat/AudioPlayer";
import type { ChatMessage } from "@/hooks/useChatMessages";
import { splitMentionParts } from "@/lib/chat-mentions";

function durationLabel(from: string, to: string): string {
  return formatDistanceStrict(new Date(to), new Date(from), { locale: ptBR });
}

/** BRL-348: renderiza o conteúdo com os tokens de @menção em destaque. */
function MessageContent({
  content,
  isOwn,
  grande,
}: {
  content: string;
  isOwn: boolean;
  grande?: boolean;
}) {
  return (
    <p className={cn("whitespace-pre-wrap", grande ? "text-lg leading-relaxed" : "text-base")}>
      {splitMentionParts(content).map((part, i) =>
        part.isMention ? (
          <span
            key={i}
            className={cn(
              "font-semibold",
              isOwn ? "text-primary-foreground" : "text-primary",
            )}
          >
            {part.text}
          </span>
        ) : (
          <span key={i}>{part.text}</span>
        ),
      )}
    </p>
  );
}

interface MessageBubbleProps {
  message: ChatMessage;
  /** Mensagem enviada pelo viewer logado (alinha à direita, sem avatar).
   *  Pra qualquer outra origem (outro staff ou cliente) vai pra esquerda
   *  com avatar + nome. */
  isOwn: boolean;
  index?: number;
  /** BRL-348: liga as ações de grupo (reply/editar). */
  enableGroupFeatures?: boolean;
  /** Preview da mensagem citada (resolvido pelo pai a partir de reply_to_id). */
  repliedTo?: { senderName: string; preview: string } | null;
  onReply?: (message: ChatMessage) => void;
  onEdit?: (message: ChatMessage) => void;
  /** BRL-349: apagar a própria mensagem do staff (soft-delete). */
  onDelete?: (message: ChatMessage) => void;
  /** Bucket do anexo. Default = o chat de empresa; a Academia usa o próprio,
   *  porque lá a conversa é do aluno e a RLS é por matrícula. */
  bucket?: ChatBucket;
  /**
   * Escala maior, para a conversa que ocupa a TELA — o suporte da Academia,
   * onde o aluno passa semanas. Na caixa de entrada do staff, que lista
   * dezenas de conversas em painel estreito, o tamanho normal continua sendo o
   * certo: ali cabe mais história na mesma altura.
   */
  grande?: boolean;
}

function AttachmentDisplay({
  message,
  isOwn,
  bucket,
}: {
  message: ChatMessage;
  isOwn: boolean;
  bucket?: ChatBucket;
}) {
  const isImage = message.attachment_type?.startsWith("image/");
  const isAudio = message.attachment_type?.startsWith("audio/");

  const { data: signedUrl } = useQuery({
    // O bucket entra na key: o mesmo path em buckets diferentes é outro
    // arquivo, e sem isso o cache serviria a URL errada.
    queryKey: ["chat-attachment-url", bucket ?? "chat-attachments", message.attachment_path],
    queryFn: () => getChatAttachmentUrl(message.attachment_path!, bucket),
    enabled: !!message.attachment_path,
    staleTime: 50 * 60 * 1000, // 50 minutes
  });

  if (!message.attachment_path) return null;

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  if (isImage && signedUrl) {
    return (
      <a href={signedUrl} target="_blank" rel="noopener noreferrer" className="block mt-2">
        <img
          src={signedUrl}
          alt={message.attachment_name || "Imagem"}
          className="max-w-full max-h-48 rounded object-cover"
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
        "flex items-center gap-2 mt-2 p-2 rounded border",
        isOwn
          ? "border-primary-foreground/20 hover:bg-primary-foreground/10"
          : "border-border hover:bg-muted"
      )}
    >
      <FileText className="h-4 w-4 shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium truncate">{message.attachment_name || "Arquivo"}</p>
        {message.attachment_size && (
          <p className={cn(
            "text-[10px]",
            isOwn ? "text-primary-foreground/60" : "text-muted-foreground"
          )}>
            {formatSize(message.attachment_size)}
          </p>
        )}
      </div>
      <Download className="h-3 w-3 shrink-0 opacity-60" />
    </a>
  );
}

export function MessageBubble({
  message,
  isOwn,
  index = 0,
  enableGroupFeatures = false,
  repliedTo,
  onReply,
  onEdit,
  onDelete,
  bucket,
  grande,
}: MessageBubbleProps) {
  const isClient = message.sender_type === "client";
  // BRL-349: soft-delete. Quem apagou = sender_type (cada um só apaga o seu).
  const isDeleted = !!message.deleted_at;
  const deletedLabel = isDeleted
    ? isClient
      ? "Apagado pelo cliente"
      : "Apagada pela equipe"
    : null;
  const senderName =
    message.sender?.full_name ||
    message.sender?.email ||
    (isOwn ? "Você" : isClient ? "Cliente" : "Equipe");
  const initials = senderName.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase();

  // BRL-348: ações de grupo. Só o autor edita, e só mensagens com texto.
  // BRL-349: apagar só a própria mensagem do staff; ações somem em apagadas.
  const canReply = enableGroupFeatures && !!onReply && !isDeleted;
  const canEdit = enableGroupFeatures && isOwn && !!onEdit && !!message.content && !isDeleted;
  const canDelete = isOwn && message.sender_type === "staff" && !!onDelete && !isDeleted;
  const actions = (canReply || canEdit || canDelete) && (
    <div
      className={cn(
        "flex items-center gap-1 self-center opacity-0 group-hover:opacity-100 transition-opacity",
        isOwn ? "order-first" : "",
      )}
    >
      {canReply && (
        <button
          type="button"
          onClick={() => onReply!(message)}
          title="Responder"
          className="h-7 w-7 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
        >
          <Reply className="h-4 w-4" />
        </button>
      )}
      {canEdit && (
        <button
          type="button"
          onClick={() => onEdit!(message)}
          title="Editar"
          className="h-7 w-7 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
        >
          <Pencil className="h-4 w-4" />
        </button>
      )}
      {canDelete && (
        <button
          type="button"
          onClick={() => {
            if (window.confirm("Apagar esta mensagem? O cliente deixa de vê-la.")) {
              onDelete!(message);
            }
          }}
          title="Apagar"
          className="h-7 w-7 inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-destructive hover:bg-muted transition-colors"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      )}
    </div>
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{
        type: "spring",
        stiffness: 400,
        damping: 25,
        delay: index * 0.02,
      }}
      className={cn("group flex gap-3", isOwn ? "justify-end" : "justify-start")}
    >
      {/* Avatar à esquerda — aparece pra qualquer remetente que não seja
          o viewer logado (cliente OU outro membro do staff). */}
      {!isOwn && (
        <Avatar className={cn("shrink-0 mt-6", grande ? "w-11 h-11" : "w-9 h-9")}>
          <AvatarImage src={message.sender?.avatar_url || undefined} />
          <AvatarFallback className="bg-secondary text-sm">
            {initials || <User className="w-4 h-4" />}
          </AvatarFallback>
        </Avatar>
      )}

      <div className={cn("min-w-0", grande ? "max-w-[82%]" : "max-w-[75%]")}>
        {/* Sender name above bubble */}
        <p className={cn(
          "font-medium mb-0.5 px-1 text-muted-foreground",
          grande ? "text-sm" : "text-xs",
          isOwn ? "text-right" : ""
        )}>
          {senderName}
        </p>

        <div className={cn("flex items-center gap-1", isOwn ? "justify-end" : "")}>
          {isOwn && actions}
          <motion.div
            whileHover={{ scale: 1.02 }}
            className={cn(
              "min-w-0",
              grande ? "rounded-2xl px-5 py-3.5" : "rounded-xl px-4 py-2.5",
              isOwn
                ? "bg-primary text-primary-foreground"
                : "bg-muted"
            )}
          >
            {/* BRL-348: quote da mensagem citada */}
            {repliedTo && (
              <div
                className={cn(
                  "mb-1.5 rounded-md border-l-2 pl-2 py-1 text-xs",
                  isOwn
                    ? "border-primary-foreground/50 bg-primary-foreground/10"
                    : "border-primary/50 bg-background/50",
                )}
              >
                <p className="font-medium truncate">{repliedTo.senderName}</p>
                <p className="opacity-80 truncate">{repliedTo.preview}</p>
              </div>
            )}
            {isDeleted ? (
              <div>
                <p
                  className={cn(
                    "text-xs italic mb-0.5",
                    isOwn ? "text-primary-foreground/70" : "text-muted-foreground",
                  )}
                >
                  {deletedLabel}
                </p>
                <p
                  className={cn(
                    "whitespace-pre-wrap line-through",
                    grande ? "text-lg" : "text-base",
                    isOwn ? "text-primary-foreground/60" : "opacity-60",
                  )}
                >
                  {message.content || "[anexo]"}
                </p>
              </div>
            ) : (
              <>
                {message.content &&
                  (enableGroupFeatures ? (
                    <MessageContent content={message.content} isOwn={isOwn} grande={grande} />
                  ) : (
                    <p
                      className={cn(
                        "whitespace-pre-wrap",
                        grande ? "text-lg leading-relaxed" : "text-base",
                      )}
                    >
                      {message.content}
                    </p>
                  ))}
                <AttachmentDisplay message={message} isOwn={isOwn} bucket={bucket} />
              </>
            )}
            <p
              className={cn(
                "mt-1",
                grande ? "text-sm" : "text-xs",
                isOwn ? "text-primary-foreground/70" : "text-muted-foreground"
              )}
            >
              {format(new Date(message.created_at), "HH:mm", { locale: ptBR })}
              {message.edited_at && <span className="italic"> · editada</span>}
            </p>
          </motion.div>
          {!isOwn && actions}
        </div>

        {/* Footer: "Visto em.../Não lida" só faz sentido pras minhas próprias
            mensagens. "Respondido em..." é um marker da mensagem de cliente
            (independente de quem ta olhando). */}
        {isOwn ? (
          message.read_at ? (
            <p className="text-[10px] text-muted-foreground mt-0.5 px-1 text-right">
              Visto em {durationLabel(message.created_at, message.read_at)}
            </p>
          ) : (
            <p className="text-[10px] text-muted-foreground/70 mt-0.5 px-1 text-right">
              Não lida
            </p>
          )
        ) : isClient && message.first_staff_response_at ? (
          <p className="text-[10px] text-muted-foreground mt-0.5 px-1">
            Respondido em {durationLabel(message.created_at, message.first_staff_response_at)}
          </p>
        ) : null}
      </div>
    </motion.div>
  );
}
