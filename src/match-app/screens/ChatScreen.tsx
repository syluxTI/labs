import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, CheckCheck, ChevronLeft, ImagePlus, Loader2, Maximize2, Minus, SendHorizontal, X } from "lucide-react";
import { toast } from "sonner";
import { useAuthContext } from "@/contexts/AuthContext";
import {
  useMarkDmRead,
  useMatchDmMessages,
  useMatchDmThreads,
  useSendMatchDm,
  type MatchDmMessage,
} from "@/hooks/match/useMatchDm";
import { getMatchDmAttachmentUrl, uploadMatchDmAttachment } from "@/lib/match-dm-upload";
import { AudioRecorder } from "@/components/chat/AudioRecorder";
import { AudioPlayer } from "@/components/chat/AudioPlayer";
import { cn } from "@/lib/utils";
import { CompanyAvatar, Spinner } from "../components/ui";
import { notifyNewMessage } from "../hooks/useMatchActions";
import { clockTime, dayLabel } from "../lib/format";
import { LIMITS } from "../config";
import { useMatchNav } from "../lib/nav";

const MAX_IMAGE_BYTES = 25 * 1024 * 1024;

/** Teclado físico (computador): Enter envia e Shift+Enter quebra a linha. No celular Enter é quebra. */
function hasFinePointer(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.("(pointer: fine)").matches;
}

/**
 * Conversa com uma empresa (estilo WhatsApp).
 *
 * `variant`:
 * - "page": tela cheia, com a seta de voltar (app; site no celular);
 * - "embedded": ao lado da lista de conversas (Match web no computador), sem a seta;
 * - "window": mini janela do Match web (como LinkedIn/Facebook), com minimizar,
 *   abrir em tela cheia e fechar. Aqui a conversa vem por `threadId`, não pela URL.
 */
export function ChatScreen({
  threadId: threadIdProp,
  variant = "page",
  onMinimize,
  onClose,
}: {
  threadId?: string;
  variant?: "page" | "embedded" | "window";
  onMinimize?: () => void;
  onClose?: () => void;
} = {}) {
  const { paths, platform } = useMatchNav();
  const params = useParams<{ threadId: string }>();
  const threadId = threadIdProp ?? params.threadId;
  const embedded = variant !== "page";
  const isWindow = variant === "window";
  const navigate = useNavigate();
  const { user } = useAuthContext();
  const threads = useMatchDmThreads();
  const thread = threads.data?.find((t) => t.id === threadId) ?? null;
  const { data: messages = [], isLoading } = useMatchDmMessages(threadId ?? null);
  const send = useSendMatchDm();
  const markRead = useMarkDmRead();
  const [text, setText] = useState("");
  const [uploading, setUploading] = useState(false);
  const [recording, setRecording] = useState(false);
  // Foto escolhida, ainda não enviada: aparece em prévia e sai com o texto como legenda.
  const [pending, setPending] = useState<{ file: File; url: string } | null>(null);
  const enterSends = useMemo(hasFinePointer, []);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const unreadFromPartner = messages.some((m) => m.sender_user_id !== user?.id && !m.read_at);
  useEffect(() => {
    if (threadId && unreadFromPartner) markRead.mutate(threadId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threadId, unreadFromPartner]);

  useLayoutEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  // Reserva para o Realtime: com a conversa aberta e visível, confere novas
  // mensagens a cada 15 s (o Realtime pode cair em rede móvel).
  const qc = useQueryClient();
  useEffect(() => {
    if (!threadId) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        qc.invalidateQueries({ queryKey: ["match-dm-messages", threadId] });
      }
    }, 15_000);
    return () => window.clearInterval(id);
  }, [threadId, qc]);

  // Caixa de texto cresce até 5 linhas.
  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [text]);

  async function deliver(body: string, file?: File) {
    if (!threadId) return;
    let attachment;
    if (file) {
      setUploading(true);
      try {
        attachment = await uploadMatchDmAttachment(threadId, file);
      } catch {
        toast.error("Não foi possível enviar o arquivo");
        setUploading(false);
        return;
      }
      setUploading(false);
    }
    await send.mutateAsync({ threadId, body, attachment });
    notifyNewMessage(threadId);
  }

  useEffect(() => () => {
    if (pending) URL.revokeObjectURL(pending.url);
  }, [pending]);

  async function sendText() {
    const body = text.trim();
    const photo = pending;
    if (!body && !photo) return;
    setText("");
    setPending(null);
    try {
      await deliver(body, photo?.file);
    } catch {
      setText(body);
      if (photo) setPending({ file: photo.file, url: URL.createObjectURL(photo.file) });
    }
  }

  function pickImage(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast.error("Escolha uma imagem");
    if (file.size > MAX_IMAGE_BYTES) return toast.error("Imagem muito grande (máx. 25 MB)");
    setPending({ file, url: URL.createObjectURL(file) });
    textareaRef.current?.focus();
  }

  const grouped = useMemo(() => {
    const out: { day: string; items: MatchDmMessage[] }[] = [];
    for (const m of messages) {
      const day = new Date(m.created_at).toDateString();
      const last = out[out.length - 1];
      if (last && last.day === day) last.items.push(m);
      else out.push({ day, items: [m] });
    }
    return out;
  }, [messages]);

  const partnerName = thread?.partner_name ?? "Conversa";
  const busy = send.isPending || uploading;

  return (
    <div className="flex h-[var(--match-screen-full,100dvh)] flex-col bg-[#eef1f5]">
      <header className="flex shrink-0 items-center gap-2 border-b border-[var(--match-border)] bg-white px-2 pt-[env(safe-area-inset-top)]">
        <div className={cn("flex w-full items-center gap-2", isWindow ? "h-12" : "h-14", embedded && "pl-2")}>
          {embedded ? null : (
            <button
              type="button"
              aria-label="Voltar"
              onClick={() => navigate(paths.conversas)}
              className="flex h-10 w-10 items-center justify-center rounded-full active:bg-black/5"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
          )}
          <button
            type="button"
            onClick={() => thread && navigate(paths.empresa(thread.partner_company_id))}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
          >
            <CompanyAvatar src={thread?.partner_avatar} name={partnerName} size={isWindow ? 32 : 38} />
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-semibold text-[var(--match-grey-shadow)]">{partnerName}</span>
              {isWindow ? null : (
                <span className="block text-[11px] text-[var(--match-grey-medium)]">
                  {platform === "web" ? "Clique para ver o perfil" : "Toque para ver o perfil"}
                </span>
              )}
            </span>
          </button>
          {isWindow ? (
            <span className="flex shrink-0 items-center">
              {onMinimize ? (
                <WindowButton label="Minimizar" onClick={onMinimize}>
                  <Minus className="h-4 w-4" />
                </WindowButton>
              ) : null}
              {threadId ? (
                <WindowButton label="Abrir em tela cheia" onClick={() => navigate(paths.conversa(threadId))}>
                  <Maximize2 className="h-4 w-4" />
                </WindowButton>
              ) : null}
              {onClose ? (
                <WindowButton label="Fechar conversa" onClick={onClose}>
                  <X className="h-4 w-4" />
                </WindowButton>
              ) : null}
            </span>
          ) : null}
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        {isLoading ? (
          <Spinner />
        ) : messages.length === 0 ? (
          <div className="mx-auto mt-10 max-w-xs rounded-2xl bg-white/80 px-5 py-4 text-center text-sm text-[var(--match-grey-medium)]">
            Vocês deram match! 🎉 Mande a primeira mensagem para {partnerName}.
          </div>
        ) : (
          grouped.map((g) => (
            <Fragment key={g.day}>
              <div className="my-3 flex justify-center">
                <span className="rounded-full bg-white/90 px-3 py-1 text-[11px] font-medium text-[var(--match-grey-medium)] shadow-sm">
                  {dayLabel(g.items[0].created_at)}
                </span>
              </div>
              <div className="space-y-1.5">
                {g.items.map((m) => (
                  <Bubble key={m.id} m={m} mine={m.sender_user_id === user?.id} />
                ))}
              </div>
            </Fragment>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      <footer className="shrink-0 bg-[#eef1f5] px-2 pb-[max(8px,env(safe-area-inset-bottom))] pt-1">
        {pending ? (
          <div className="mb-2 flex items-center gap-3 rounded-2xl bg-white p-2 pr-3 shadow-sm">
            <img src={pending.url} alt="Foto a enviar" className="h-16 w-16 rounded-xl object-cover" />
            <p className="min-w-0 flex-1 text-[13px] text-[var(--match-grey-medium)]">
              {text.trim() ? "A mensagem vai como legenda da foto." : "Escreva uma legenda, se quiser, e envie."}
            </p>
            <button
              type="button"
              aria-label="Remover foto"
              onClick={() => setPending(null)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--match-grey-medium)] hover:bg-black/5"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        ) : null}
        <div className="flex items-end gap-2">
          {!recording ? (
            <div className="flex min-w-0 flex-1 items-end rounded-[22px] bg-white px-2 shadow-sm">
              <button
                type="button"
                aria-label="Enviar foto"
                disabled={busy || !!pending}
                onClick={() => fileRef.current?.click()}
                className="flex h-11 w-10 shrink-0 items-center justify-center text-[var(--match-grey-medium)] disabled:opacity-40"
              >
                {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
              </button>
              <textarea
                ref={textareaRef}
                rows={1}
                value={text}
                maxLength={LIMITS.message}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (enterSends && e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    if (!busy) sendText();
                  }
                }}
                placeholder={pending ? "Legenda (opcional)" : "Mensagem"}
                className="max-h-[132px] min-w-0 flex-1 resize-none bg-transparent py-3 text-[16px] leading-5 outline-none"
              />
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  pickImage(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </div>
          ) : null}
          {text.trim() || pending ? (
            <button
              type="button"
              aria-label="Enviar"
              onClick={sendText}
              disabled={busy}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--match-navy)] text-white disabled:opacity-50"
            >
              <SendHorizontal className="h-5 w-5" />
            </button>
          ) : (
            <div className={cn(recording ? "flex flex-1 items-center rounded-[22px] bg-white py-0.5 shadow-sm" : "shrink-0")}>
              <AudioRecorder
                compact
                disabled={busy}
                onStatusChange={setRecording}
                onRecordingComplete={(file) => deliver("", file).catch(() => {})}
              />
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}

function WindowButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--match-grey-medium)] hover:bg-black/5 hover:text-[var(--match-grey-shadow)]"
    >
      {children}
    </button>
  );
}

function Bubble({ m, mine }: { m: MatchDmMessage; mine: boolean }) {
  const type = m.attachment_type ?? "";
  const isAudio = !!m.attachment_path && type.startsWith("audio/");
  const isImage = !!m.attachment_path && type.startsWith("image/");
  return (
    <div className={cn("flex", mine ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[82%] rounded-2xl px-3 py-1.5 text-[15px] leading-snug shadow-sm",
          mine ? "rounded-br-md bg-[var(--match-navy)] text-white" : "rounded-bl-md bg-white text-[var(--match-grey-shadow)]",
        )}
      >
        {isAudio ? <DmAudio path={m.attachment_path!} mine={mine} /> : null}
        {isImage ? <DmImage path={m.attachment_path!} /> : null}
        {m.body ? <p className="whitespace-pre-wrap break-words">{m.body}</p> : null}
        <p className={cn("mt-0.5 flex items-center justify-end gap-1 text-[10px]", mine ? "text-white/70" : "text-[var(--match-grey-medium)]")}>
          {clockTime(m.created_at)}
          {mine ? (
            m.read_at ? (
              <CheckCheck className="h-3.5 w-3.5 text-[#9cc0ff]" aria-label="Lida" />
            ) : (
              <Check className="h-3.5 w-3.5" aria-label="Enviada" />
            )
          ) : null}
        </p>
      </div>
    </div>
  );
}

function useAttachmentUrl(path: string) {
  return useQuery({
    queryKey: ["match-dm-attachment-url", path],
    queryFn: () => getMatchDmAttachmentUrl(path),
    staleTime: 50 * 60 * 1000, // o link assinado vale 1 h
  });
}

function DmAudio({ path, mine }: { path: string; mine: boolean }) {
  const { data: url, isLoading } = useAttachmentUrl(path);
  if (isLoading) return <Loader2 className="my-2 h-4 w-4 animate-spin opacity-60" />;
  if (!url) return <p className="py-1 text-xs italic opacity-70">Áudio indisponível.</p>;
  return <AudioPlayer src={url} isStaff={mine} />;
}

function DmImage({ path }: { path: string }) {
  const { data: url, isLoading } = useAttachmentUrl(path);
  if (isLoading) {
    return (
      <div className="my-1 flex h-40 w-52 items-center justify-center rounded-xl bg-black/10">
        <Loader2 className="h-5 w-5 animate-spin opacity-60" />
      </div>
    );
  }
  if (!url) return <p className="py-1 text-xs italic opacity-70">Imagem indisponível.</p>;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="-mx-1.5 -mt-0.5 mb-1 block">
      <img src={url} alt="Foto" className="max-h-72 w-full rounded-xl object-cover" />
    </a>
  );
}
