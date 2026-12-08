import { useEffect, useMemo, useRef, useState } from "react";
import { Send, Check, ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { AudioRecorder } from "@/components/chat/AudioRecorder";
import { AudioPlayer } from "@/components/chat/AudioPlayer";
import { getTuringAudioUrl } from "@/lib/storage-turing";
import { useTuringMessages } from "@/hooks/turing/useTuringMessages";
import type {
  TuringMessage,
  TuringParticipant,
  TuringParticipantState,
  TuringPersona,
} from "@/hooks/turing/types";

interface TuringChatPanelProps {
  participant: TuringParticipant;
  persona: TuringPersona;
  state: TuringParticipantState | null;
  role: "client" | "responder";
  disabled?: boolean;
  /**
   * When provided, shows a back arrow on the left of the header (mobile only).
   * Used by the consultor console to return to the queue list on small screens.
   */
  onBack?: () => void;
}

type MessageStreak = {
  sender: "own" | "other";
  items: TuringMessage[];
};

type MessageGroup = {
  dateKey: string;
  dateLabel: string;
  streaks: MessageStreak[];
};

const WEEKDAY_FMT = new Intl.DateTimeFormat("pt-BR", { weekday: "long" });
const TIME_FMT = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });
const FULL_DATE_FMT = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });

function dateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function dateLabel(d: Date): string {
  const today = new Date();
  const todayKey = dateKey(today);
  const targetKey = dateKey(d);
  if (targetKey === todayKey) return "Hoje";
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (dateKey(yesterday) === targetKey) return "Ontem";
  const diffDays = Math.floor((today.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays > 0 && diffDays < 7) return WEEKDAY_FMT.format(d);
  return FULL_DATE_FMT.format(d);
}

function groupMessages(messages: TuringMessage[], ownSenderType: "client" | "responder"): MessageGroup[] {
  const groups: MessageGroup[] = [];
  for (const m of messages) {
    const created = new Date(m.created_at);
    const key = dateKey(created);
    const sender: "own" | "other" = m.sender_type === ownSenderType ? "own" : "other";

    let group = groups[groups.length - 1];
    if (!group || group.dateKey !== key) {
      group = { dateKey: key, dateLabel: dateLabel(created), streaks: [] };
      groups.push(group);
    }

    const lastStreak = group.streaks[group.streaks.length - 1];
    if (lastStreak && lastStreak.sender === sender) {
      lastStreak.items.push(m);
    } else {
      group.streaks.push({ sender, items: [m] });
    }
  }
  return groups;
}

function MessageAudio({ path, isOwn }: { path: string; isOwn: boolean }) {
  const { data: signedUrl } = useQuery({
    queryKey: ["turing-audio-url", path],
    queryFn: () => getTuringAudioUrl(path),
    staleTime: 50 * 60 * 1000,
  });
  if (!signedUrl) {
    return <div className="text-xs italic opacity-70 mt-1">carregando áudio…</div>;
  }
  return <AudioPlayer src={signedUrl} isStaff={isOwn} />;
}

function MessageBubble({
  message,
  sender,
  isFirstInStreak,
  isLastInStreak,
}: {
  message: TuringMessage;
  sender: "own" | "other";
  isFirstInStreak: boolean;
  isLastInStreak: boolean;
}) {
  const isOwn = sender === "own";
  const time = TIME_FMT.format(new Date(message.created_at));
  const hasAudio = !!message.audio_path;

  return (
    <div className={cn("flex w-full", isOwn ? "justify-end" : "justify-start", isLastInStreak ? "mb-1.5" : "mb-0.5")}>
      <div className="relative max-w-[78%] sm:max-w-[65%]">
        {/* Tail on first-in-streak only — WhatsApp pattern */}
        {isFirstInStreak && (
          <span
            aria-hidden
            className={cn(
              "absolute top-0 h-3 w-3 overflow-hidden",
              isOwn ? "-right-2" : "-left-2",
            )}
          >
            <span
              className={cn(
                "absolute h-3 w-3 rotate-45",
                isOwn
                  ? "right-[6px] bg-[#d9fdd3] dark:bg-[#005c4b]"
                  : "left-[6px] bg-white dark:bg-[#202c33]",
              )}
            />
          </span>
        )}

        <div
          className={cn(
            "px-2.5 py-1.5 text-sm shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]",
            isOwn
              ? "bg-[#d9fdd3] text-[#111b21] dark:bg-[#005c4b] dark:text-[#e9edef]"
              : "bg-white text-[#111b21] dark:bg-[#202c33] dark:text-[#e9edef]",
            isFirstInStreak
              ? isOwn
                ? "rounded-lg rounded-tr-sm"
                : "rounded-lg rounded-tl-sm"
              : "rounded-lg",
          )}
        >
          {hasAudio ? (
            <div className="min-w-[200px]">
              <MessageAudio path={message.audio_path!} isOwn={isOwn} />
              <div className={cn("flex items-center justify-end gap-1 mt-1 text-[10.5px]", isOwn ? "text-[#667781] dark:text-[#aebac1]" : "text-[#667781] dark:text-[#8696a0]")}>
                <span>{time}</span>
                {isOwn && <Check className="h-3 w-3 -mr-0.5" strokeWidth={2.5} />}
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-end gap-x-2">
              <p className="whitespace-pre-wrap break-words leading-[1.35]">
                {message.content}
              </p>
              <span className={cn(
                "ml-auto inline-flex items-center gap-1 text-[10.5px] select-none translate-y-0.5 shrink-0",
                isOwn ? "text-[#667781] dark:text-[#aebac1]" : "text-[#667781] dark:text-[#8696a0]",
              )}>
                {time}
                {isOwn && <Check className="h-3 w-3 -mr-0.5" strokeWidth={2.5} />}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function TypingBubble() {
  return (
    <div className="flex justify-start mb-1.5">
      <div className="relative">
        <span aria-hidden className="absolute top-0 -left-2 h-3 w-3 overflow-hidden">
          <span className="absolute h-3 w-3 rotate-45 left-[6px] bg-white dark:bg-[#202c33]" />
        </span>
        <div className="bg-white dark:bg-[#202c33] rounded-lg rounded-tl-sm px-3 py-2.5 shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]">
          <div className="flex items-center gap-1">
            <span className="block h-1.5 w-1.5 rounded-full bg-[#8696a0] dark:bg-[#aebac1] animate-bounce [animation-delay:-0.3s]" />
            <span className="block h-1.5 w-1.5 rounded-full bg-[#8696a0] dark:bg-[#aebac1] animate-bounce [animation-delay:-0.15s]" />
            <span className="block h-1.5 w-1.5 rounded-full bg-[#8696a0] dark:bg-[#aebac1] animate-bounce" />
          </div>
        </div>
      </div>
    </div>
  );
}

function DateSeparator({ label }: { label: string }) {
  return (
    <div className="flex justify-center my-3">
      <span className="px-3 py-1 rounded-md text-[11px] font-medium uppercase tracking-wide bg-[#e1f2fb]/95 text-[#54656f] dark:bg-[#182229]/95 dark:text-[#8696a0] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)]">
        {label}
      </span>
    </div>
  );
}

export function TuringChatPanel({
  participant,
  persona,
  state,
  role,
  disabled,
  onBack,
}: TuringChatPanelProps) {
  const [text, setText] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const { messages, send, isSending } = useTuringMessages(participant.id, role);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, state?.responder_typing, state?.responder_recording]);

  const ownSenderType = role === "client" ? "client" : "responder";
  const showRecording = role === "client" && !!state?.responder_recording;
  const showTyping = role === "client" && !showRecording && !!state?.responder_typing;
  const showActivity = showTyping || showRecording;
  const groups = useMemo(() => groupMessages(messages, ownSenderType), [messages, ownSenderType]);

  const handleSendText = async () => {
    const trimmed = text.trim();
    if (!trimmed || isSending) return;
    try {
      await send({ content: trimmed });
      setText("");
    } catch (err) {
      toast.error(`Erro ao enviar: ${String(err)}`);
    }
  };

  const handleSendAudio = async (file: File) => {
    try {
      await send({
        audio: { file, eventId: participant.event_id },
      });
    } catch (err) {
      toast.error(`Erro ao enviar áudio: ${String(err)}`);
    }
  };

  const hasText = text.trim().length > 0;
  const showRecorder = role === "responder" && !hasText;

  return (
    <div className="flex flex-col h-full bg-[#efeae2] dark:bg-[#0b141a]">
      {/* Header */}
      <div className="flex items-center gap-2 px-3 sm:px-4 py-2.5 bg-[#f0f2f5] dark:bg-[#202c33] border-b border-black/5 dark:border-white/5 shrink-0">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="md:hidden -ml-1 mr-1 p-1.5 rounded-full text-[#54656f] dark:text-[#aebac1] hover:bg-black/5 dark:hover:bg-white/5"
            aria-label="Voltar"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        )}
        <Avatar className="h-10 w-10 shrink-0">
          <AvatarImage src={persona.avatar_url ?? undefined} alt={persona.display_name} />
          <AvatarFallback className="bg-[#dfe5e7] text-[#54656f] dark:bg-[#2a3942] dark:text-[#aebac1]">
            {persona.display_name.slice(0, 2).toUpperCase()}
          </AvatarFallback>
        </Avatar>
        <div className="flex-1 min-w-0">
          <p className="font-medium text-[15px] truncate text-[#111b21] dark:text-[#e9edef]">
            {persona.display_name}
          </p>
          <p className="text-xs text-[#667781] dark:text-[#8696a0]">
            {showRecording ? (
              <span className="text-[#00a884] font-medium">gravando áudio…</span>
            ) : showTyping ? (
              <span className="text-[#00a884] font-medium">digitando…</span>
            ) : (
              "Online"
            )}
          </p>
        </div>
      </div>

      {/* Messages — wallpaper bg (WhatsApp doodle pattern, tinted by theme) */}
      <ScrollArea
        className="flex-1 [&>[data-radix-scroll-area-viewport]]:bg-[#efeae2] [&>[data-radix-scroll-area-viewport]]:bg-[url('/images/turing/whatsapp-bg.png')] [&>[data-radix-scroll-area-viewport]]:bg-repeat dark:[&>[data-radix-scroll-area-viewport]]:bg-[#0b141a] dark:[&>[data-radix-scroll-area-viewport]]:bg-blend-multiply"
      >
        <div ref={scrollRef} className="flex flex-col px-3 py-4 sm:px-6 min-h-full">
          {messages.length === 0 && !showActivity && (
            <div className="flex-1 flex items-center justify-center text-center text-sm text-[#667781] dark:text-[#8696a0] py-8">
              Envie a primeira mensagem para iniciar a conversa.
            </div>
          )}

          {groups.map((group) => (
            <div key={group.dateKey} className="flex flex-col">
              <DateSeparator label={group.dateLabel} />
              {group.streaks.map((streak, sIdx) => (
                <div key={sIdx} className="flex flex-col">
                  {streak.items.map((m, mIdx) => (
                    <MessageBubble
                      key={m.id}
                      message={m}
                      sender={streak.sender}
                      isFirstInStreak={mIdx === 0}
                      isLastInStreak={mIdx === streak.items.length - 1}
                    />
                  ))}
                </div>
              ))}
            </div>
          ))}

          {showActivity && <TypingBubble />}
        </div>
      </ScrollArea>

      {/* Composer */}
      <div className="bg-[#f0f2f5] dark:bg-[#202c33] px-3 py-2 shrink-0">
        {role === "responder" && isRecording ? (
          <AudioRecorder
            onRecordingComplete={handleSendAudio}
            onStatusChange={setIsRecording}
            disabled={disabled || isSending}
          />
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendText();
            }}
            className="flex items-center gap-2"
          >
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Digite uma mensagem"
              disabled={disabled || isSending}
              className={cn(
                "flex-1 h-10 rounded-lg px-4 text-sm outline-none border border-transparent",
                "bg-white dark:bg-[#2a3942] text-[#111b21] dark:text-[#e9edef]",
                "placeholder:text-[#667781] dark:placeholder:text-[#8696a0]",
                "focus:border-[#00a884]/40 disabled:opacity-60",
              )}
            />
            {hasText ? (
              <Button
                type="submit"
                size="icon"
                disabled={disabled || isSending}
                className="h-10 w-10 rounded-full bg-[#00a884] hover:bg-[#06cf9c] text-white shrink-0"
                aria-label="Enviar"
              >
                <Send className="h-4 w-4" />
              </Button>
            ) : showRecorder ? (
              <AudioRecorder
                onRecordingComplete={handleSendAudio}
                onStatusChange={setIsRecording}
                disabled={disabled || isSending}
                compact
              />
            ) : (
              <Button
                type="submit"
                size="icon"
                disabled
                className="h-10 w-10 rounded-full bg-[#00a884]/40 text-white shrink-0"
                aria-label="Enviar"
              >
                <Send className="h-4 w-4" />
              </Button>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
