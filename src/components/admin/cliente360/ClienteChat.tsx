import { useState, useEffect, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { MessageCircle, Send, User, Paperclip, FileText, Image as ImageIcon, X, Download } from "lucide-react";
import { cn } from "@/lib/utils";
import { useStaffChatMessages } from "@/hooks/useChatMessages";
import { useAuthContext } from "@/contexts/AuthContext";
import { uploadChatAttachment, getChatAttachmentUrl } from "@/lib/storage-chat";
import { AudioPlayer } from "@/components/chat/AudioPlayer";
import { AudioRecorder } from "@/components/chat/AudioRecorder";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useQuery } from "@tanstack/react-query";
import type { ChatMessage } from "@/hooks/useChatMessages";
import { SkeletonChat } from "@/components/shared/Skeletons";

function ChatAttachment({ message, isStaff }: { message: ChatMessage; isStaff: boolean }) {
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
    return <AudioPlayer src={signedUrl} isStaff={isStaff} />;
  }

  return (
    <a
      href={signedUrl || "#"}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        "flex items-center gap-2 mt-1 p-1.5 rounded text-xs",
        isStaff ? "bg-primary-foreground/10" : "bg-muted"
      )}
    >
      <FileText className="h-3 w-3 shrink-0" />
      <span className="truncate flex-1">{message.attachment_name || "Arquivo"}</span>
      <Download className="h-3 w-3 shrink-0 opacity-60" />
    </a>
  );
}

interface ClienteChatProps {
  companyId: string;
  companyName: string;
}

export function ClienteChat({ companyId, companyName }: ClienteChatProps) {
  const [novaMensagem, setNovaMensagem] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const unreadDividerRef = useRef<HTMLDivElement>(null);

  // Snapshot unread state before markAsRead clears it
  const firstUnreadIdRef = useRef<string | null>(null);
  const unreadSnapshotRef = useRef<number>(0);
  const hasSnapshotRef = useRef(false);

  const { user } = useAuthContext();
  const { messages, sendMessage, markAsRead, unreadCount, isLoading } =
    useStaffChatMessages(companyId, "vanguard");

  // Capture unread snapshot before marking as read
  useEffect(() => {
    if (!hasSnapshotRef.current && messages.length > 0) {
      const unreadClient = messages.filter(m => m.sender_type === 'client' && !m.is_read);
      if (unreadClient.length > 0) {
        firstUnreadIdRef.current = unreadClient[0].id;
        unreadSnapshotRef.current = unreadClient.length;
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

  // Mark messages as read on mount and when new messages arrive
  useEffect(() => {
    if (unreadCount > 0) {
      markAsRead();
    }
  }, [unreadCount, markAsRead]);

  const handleEnviar = async () => {
    if (!novaMensagem.trim() && !selectedFile) return;

    setSending(true);
    try {
      let attachment: { path: string; name: string; type: string; size: number } | undefined;
      if (selectedFile) {
        attachment = await uploadChatAttachment(companyId, selectedFile);
      }
      await sendMessage({ content: novaMensagem.trim() || undefined, attachment });
      setNovaMensagem("");
      setSelectedFile(null);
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
      const attachment = await uploadChatAttachment(companyId, file);
      await sendMessage({ attachment });
    } catch {
      // Global mutation error handler captures this
    } finally {
      setSending(false);
    }
  };

  return (
    <Card className="max-h-[500px] flex flex-col sticky top-4">
      <CardHeader className="pb-3 shrink-0">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-medium flex items-center gap-2">
            <MessageCircle className="w-4 h-4" />
            Chat com {companyName}
          </CardTitle>
          {unreadCount > 0 && (
            <Badge variant="destructive" className="text-xs">
              {unreadCount} não lida{unreadCount > 1 ? 's' : ''}
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-3 flex-1 overflow-hidden flex flex-col min-h-0">
        {/* Messages */}
        <div className="flex-1 min-h-0 overflow-y-auto pr-4" ref={scrollRef}>
          <div className="space-y-3">
            {isLoading ? (
              <SkeletonChat bubbles={4} />
            ) : messages.length === 0 ? (
              <div className="text-center text-muted-foreground text-sm py-8">
                <MessageCircle className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p>Nenhuma mensagem ainda.</p>
              </div>
            ) : (
              messages.map((msg) => {
                const isStaffMessage = msg.sender_type === 'staff';
                const showUnreadDivider = msg.id === firstUnreadIdRef.current;

                return (
                  <div key={msg.id}>
                    {showUnreadDivider && (
                      <div ref={unreadDividerRef} className="flex items-center gap-3 my-3">
                        <div className="flex-1 h-px bg-destructive/40" />
                        <span className="text-xs font-semibold text-destructive whitespace-nowrap">
                          {unreadSnapshotRef.current} mensagem{unreadSnapshotRef.current > 1 ? ' não lidas' : ' não lida'}
                        </span>
                        <div className="flex-1 h-px bg-destructive/40" />
                      </div>
                    )}
                  <div
                    className={cn(
                      "flex gap-2",
                      isStaffMessage && "flex-row-reverse"
                    )}
                  >
                    {!isStaffMessage && (
                      <Avatar className="w-7 h-7 shrink-0">
                        <AvatarImage src={msg.sender?.avatar_url || undefined} />
                        <AvatarFallback className="bg-secondary text-xs">
                          {msg.sender?.full_name?.slice(0, 2).toUpperCase() || <User className="w-3 h-3" />}
                        </AvatarFallback>
                      </Avatar>
                    )}
                    <div className={cn(
                      "max-w-[75%] rounded-xl px-3 py-2",
                      isStaffMessage
                        ? "bg-primary text-primary-foreground rounded-tr-sm"
                        : "bg-secondary rounded-tl-sm"
                    )}>
                      {!isStaffMessage && (
                        <p className="text-xs font-medium mb-1">
                          {msg.sender?.full_name || 'Cliente'}
                        </p>
                      )}
                      {isStaffMessage && (
                        <p className="text-xs font-medium mb-1 text-primary-foreground/80">
                          {msg.sender?.full_name || 'Equipe'}
                        </p>
                      )}
                      {msg.content && (
                        <p className="text-sm">{msg.content}</p>
                      )}
                      <ChatAttachment message={msg} isStaff={isStaffMessage} />
                      <p className={cn(
                        "text-[10px] mt-1",
                        isStaffMessage ? "text-primary-foreground/70" : "text-muted-foreground"
                      )}>
                        {format(new Date(msg.created_at), "dd/MM HH:mm", { locale: ptBR })}
                      </p>
                    </div>
                  </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* File preview */}
        {selectedFile && (
          <div className="flex items-center gap-2 p-2 bg-muted rounded text-xs">
            {selectedFile.type.startsWith("image/") ? (
              <ImageIcon className="h-3 w-3 shrink-0" />
            ) : (
              <FileText className="h-3 w-3 shrink-0" />
            )}
            <span className="truncate flex-1">{selectedFile.name}</span>
            <button onClick={() => setSelectedFile(null)} className="text-muted-foreground hover:text-foreground">
              <X className="h-3 w-3" />
            </button>
          </div>
        )}

        {/* Input */}
        <input
          ref={fileInputRef}
          type="file"
          onChange={handleFileSelect}
          disabled={sending}
          className="hidden"
        />
        <form
          onSubmit={(e) => { e.preventDefault(); handleEnviar(); }}
          className="flex gap-2 items-center"
        >
          {isRecording ? (
            <AudioRecorder
              onRecordingComplete={handleAudioComplete}
              onStatusChange={(active) => setIsRecording(active)}
              disabled={sending}
            />
          ) : (
            <>
              <div
                className="h-10 w-10 shrink-0 rounded-md inline-flex items-center justify-center hover:bg-accent text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                onClick={() => fileInputRef.current?.click()}
              >
                <Paperclip className="w-4 h-4" />
              </div>
              <AudioRecorder
                onRecordingComplete={handleAudioComplete}
                onStatusChange={(active) => setIsRecording(active)}
                disabled={sending || !!selectedFile}
              />
              <Input
                placeholder="Digite sua resposta..."
                value={novaMensagem}
                onChange={(e) => setNovaMensagem(e.target.value)}
                className="flex-1"
              />
              <Button
                type="submit"
                size="icon"
                disabled={sending || (!novaMensagem.trim() && !selectedFile)}
              >
                <Send className="w-4 h-4" />
              </Button>
            </>
          )}
        </form>
      </CardContent>
    </Card>
  );
}
