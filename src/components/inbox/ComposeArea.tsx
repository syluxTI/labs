import { useEffect, useMemo, useRef, useState } from "react";
import { Send, Paperclip, X, FileText, Image as ImageIcon, Check, Reply } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { AudioRecorder } from "@/components/chat/AudioRecorder";
import { MentionAutocomplete, type MentionOption } from "./MentionAutocomplete";
import {
  getMentionQuery,
  applyMention,
  resolveMentionIds,
  firstNameToken,
} from "@/lib/chat-mentions";

export interface ComposeSendParams {
  content?: string;
  file?: File;
  /** BRL-348: mensagem citada (reply). */
  replyToId?: string | null;
  /** BRL-348: user_ids mencionados. */
  mentions?: string[];
}

interface ComposeAreaProps {
  onSend: (params: ComposeSendParams) => Promise<void>;
  sending: boolean;
  initialMessage?: string;
  initialMessageKey?: number;
  /** BRL-348: liga reply/menção/edição (gated por product==='core'). */
  enableGroupFeatures?: boolean;
  /** Membros mencionáveis (@). */
  members?: MentionOption[];
  /** Mensagem sendo respondida — mostra o quote acima do input. */
  replyingTo?: { id: string; senderName: string; preview: string } | null;
  onCancelReply?: () => void;
  /** Mensagem sendo editada — troca o envio por "salvar edição". */
  editing?: { id: string; content: string } | null;
  onCancelEdit?: () => void;
  onSaveEdit?: (params: { id: string; content: string; mentions: string[] }) => Promise<void>;
}

export function ComposeArea({
  onSend,
  sending,
  initialMessage,
  initialMessageKey,
  enableGroupFeatures = false,
  members = [],
  replyingTo,
  onCancelReply,
  editing,
  onCancelEdit,
  onSaveEdit,
}: ComposeAreaProps) {
  const [newMessage, setNewMessage] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  // BRL-348: membros escolhidos no autocomplete (resolvidos no envio).
  const [selectedMentions, setSelectedMentions] = useState<MentionOption[]>([]);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const caretRef = useRef(0);

  // Fill compose area when initialMessage changes (from AI suggestion)
  useEffect(() => {
    if (initialMessage) {
      setNewMessage(initialMessage);
    }
  }, [initialMessage, initialMessageKey]);

  // BRL-348: ao entrar em modo edição, pré-carrega o conteúdo e reconstrói os
  // membros mencionados a partir dos tokens presentes no texto.
  useEffect(() => {
    if (editing) {
      setNewMessage(editing.content);
      setSelectedMentions(
        members.filter((m) =>
          editing.content.includes(`@${firstNameToken(m.name)}`),
        ),
      );
      textareaRef.current?.focus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  // Auto-grow textarea as user types.
  // Só mede scrollHeight quando há conteúdo. Vazio fica no min-height (via
  // height:auto): medir scrollHeight de um textarea vazio infla a altura
  // quando ele está transitoriamente estreito (o placeholder quebra em
  // várias linhas no mount, antes do painel ganhar largura) — e a altura
  // estourada grudava no max de 200px.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    if (newMessage) {
      el.style.height = Math.min(el.scrollHeight, 200) + "px";
    }
  }, [newMessage]);

  const mentionOptions = useMemo(() => {
    if (!enableGroupFeatures || mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase();
    return members
      .filter((m) => m.name.toLowerCase().includes(q))
      .slice(0, 6);
  }, [enableGroupFeatures, mentionQuery, members]);

  const refreshMention = (value: string, caret: number) => {
    caretRef.current = caret;
    if (!enableGroupFeatures) return;
    const active = getMentionQuery(value, caret);
    setMentionQuery(active ? active.query : null);
    setActiveIndex(0);
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value;
    setNewMessage(value);
    refreshMention(value, e.target.selectionStart ?? value.length);
  };

  const pickMention = (member: MentionOption) => {
    const { text, caret } = applyMention(newMessage, caretRef.current, member);
    setNewMessage(text);
    setSelectedMentions((prev) =>
      prev.some((m) => m.id === member.id) ? prev : [...prev, member],
    );
    setMentionQuery(null);
    // Reposiciona o cursor logo após o token inserido.
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(caret, caret);
        caretRef.current = caret;
      }
    });
  };

  const resetState = () => {
    setNewMessage("");
    setSelectedFile(null);
    setSelectedMentions([]);
    setMentionQuery(null);
  };

  const handleSend = async () => {
    const msg = newMessage.trim();
    // Modo edição: salva e sai.
    if (editing) {
      if (!msg) return;
      const mentions = resolveMentionIds(msg, selectedMentions);
      await onSaveEdit?.({ id: editing.id, content: msg, mentions });
      resetState();
      return;
    }
    if (!msg && !selectedFile) return;
    const file = selectedFile;
    const mentions = resolveMentionIds(msg, selectedMentions);
    resetState();
    await onSend({
      content: msg || undefined,
      file: file || undefined,
      replyToId: replyingTo?.id ?? null,
      mentions,
    });
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) setSelectedFile(file);
    e.target.value = "";
  };

  const handleAudioComplete = (file: File) => {
    setIsRecording(false);
    onSend({ file, replyToId: replyingTo?.id ?? null });
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Navegação do autocomplete de menção.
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
        return;
      }
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const isImage = selectedFile?.type.startsWith("image/");

  return (
    <div className="px-4 py-3">
      <input
        ref={fileInputRef}
        type="file"
        onChange={handleFileSelect}
        className="hidden"
      />

      {/* BRL-348: banner de edição */}
      {editing && (
        <div className="flex items-center gap-2 mb-2 px-3 py-1.5 bg-muted rounded-lg text-xs">
          <Check className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <span className="flex-1 text-muted-foreground">Editando mensagem</span>
          <button
            type="button"
            className="shrink-0 text-muted-foreground hover:text-foreground"
            onClick={() => {
              resetState();
              onCancelEdit?.();
            }}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* BRL-348: preview do reply/quote */}
      {!editing && replyingTo && (
        <div className="flex items-start gap-2 mb-2 px-3 py-1.5 bg-muted rounded-lg border-l-2 border-primary text-xs">
          <Reply className="h-3.5 w-3.5 shrink-0 mt-0.5 text-primary" />
          <div className="flex-1 min-w-0">
            <p className="font-medium text-foreground truncate">
              Respondendo a {replyingTo.senderName}
            </p>
            <p className="text-muted-foreground truncate">{replyingTo.preview}</p>
          </div>
          <button
            type="button"
            className="shrink-0 text-muted-foreground hover:text-foreground"
            onClick={onCancelReply}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* File preview */}
      {selectedFile && (
        <div className="flex items-center gap-2 mb-2 p-2 bg-muted rounded text-sm">
          {isImage ? (
            <ImageIcon className="h-4 w-4 shrink-0 text-muted-foreground" />
          ) : (
            <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
          )}
          <span className="truncate flex-1">{selectedFile.name}</span>
          <button
            type="button"
            className="shrink-0 text-muted-foreground hover:text-foreground"
            onClick={() => setSelectedFile(null)}
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      )}

      <div className="relative flex items-end gap-2 min-w-0 bg-muted/50 rounded-3xl px-4 py-2">
        {/* Autocomplete de menção (posicionado acima do input) */}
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
          />
        ) : (
          <>
            {!editing && (
              <div
                className="inline-flex items-center justify-center shrink-0 h-10 w-10 rounded-full cursor-pointer text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
                title="Anexar arquivo"
                onClick={() => fileInputRef.current?.click()}
              >
                <Paperclip className="h-5 w-5" />
              </div>
            )}
            <Textarea
              ref={textareaRef}
              placeholder={editing ? "Edite sua mensagem..." : "Digite sua mensagem..."}
              value={newMessage}
              onChange={handleChange}
              onKeyUp={(e) =>
                (caretRef.current = e.currentTarget.selectionStart ?? 0)
              }
              onClick={(e) =>
                (caretRef.current = e.currentTarget.selectionStart ?? 0)
              }
              className="min-h-[36px] max-h-[200px] resize-none flex-1 min-w-0 border-0 bg-transparent shadow-none focus-visible:ring-0 focus-visible:ring-offset-0 py-2 text-base overflow-y-auto"
              rows={1}
              onKeyDown={handleKeyDown}
            />
            {!editing && (
              <AudioRecorder
                onRecordingComplete={handleAudioComplete}
                onStatusChange={(active) => setIsRecording(active)}
                disabled={sending || !!selectedFile}
              />
            )}
            <Button
              onClick={handleSend}
              disabled={sending || (!newMessage.trim() && !selectedFile)}
              size="icon"
              className="h-10 w-10 rounded-full shrink-0"
            >
              {editing ? <Check className="h-5 w-5" /> : <Send className="h-5 w-5" />}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
