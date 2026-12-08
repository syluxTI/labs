import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { MessageSquare } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { MessageBubble } from "@/components/inbox/MessageBubble";
import { ComposeArea, type ComposeSendParams } from "@/components/inbox/ComposeArea";
import type { ChatMessage } from "@/hooks/useChatMessages";
import { useAuthContext } from "@/contexts/AuthContext";
import {
  useApagarMensagem,
  useEditarMensagem,
  useEnviarMensagem,
  useMarcarConversaLida,
  useMensagens,
  useMensagensRealtime,
} from "@/hooks/academia/useAcademiaMensagens";

/**
 * A conversa em si — serve o aluno e o time com o mesmo componente.
 *
 * Um único `comoStaff` alterna os dois modos, em vez de duas telas. É o padrão
 * do `staffReview` em `DocumentosFriosPage`: duas telas para a mesma conversa
 * divergem com o tempo, e aí aluno e professor passam a ver coisas
 * diferentes do mesmo diálogo.
 *
 * `MessageBubble` e `ComposeArea` vêm inteiros do chat de Vanguard/CORE —
 * quote, @menção, anexo, áudio e edição já resolvidos lá.
 */
export function ChatPainel({
  matriculaId,
  comoStaff,
  vazio,
  vidro,
  grande,
}: {
  matriculaId: string | null | undefined;
  comoStaff: boolean;
  /** Texto do estado sem mensagens, que muda conforme quem olha. */
  vazio?: string;
  /**
   * Ajusta as bordas internas para o painel translúcido do aluno. É prop e não
   * detecção de contexto porque a MESMA conversa aparece na fila do staff, num
   * cartão sólido — lá o rodapé leitoso ficaria só uma faixa cinza sem motivo.
   */
  vidro?: boolean;
  /** Escala maior dos balões, para a conversa que ocupa a tela. */
  grande?: boolean;
}) {
  const { profile } = useAuthContext();
  const { data: mensagens, isLoading } = useMensagens(matriculaId);
  const enviar = useEnviarMensagem(matriculaId, comoStaff);
  const editar = useEditarMensagem();
  const apagar = useApagarMensagem();
  const marcarLida = useMarcarConversaLida();
  useMensagensRealtime();

  const [respondendo, setRespondendo] = useState<ChatMessage | null>(null);
  const [editando, setEditando] = useState<{ id: string; content: string } | null>(null);
  const fimRef = useRef<HTMLDivElement>(null);

  // Abrir a conversa marca como lida — por MIM. Outro CS continua avisado.
  useEffect(() => {
    if (matriculaId && mensagens?.length) marcarLida.mutate(matriculaId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matriculaId, mensagens?.length]);

  useEffect(() => {
    fimRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [mensagens?.length]);

  // O quote precisa do nome de quem escreveu, e ele está na própria lista.
  const preview = useMemo(() => {
    const porId = new Map((mensagens ?? []).map((m) => [m.id, m]));
    return (id: string | null | undefined) => {
      if (!id) return null;
      const alvo = porId.get(id);
      if (!alvo) return null;
      return {
        senderName: alvo.sender?.full_name ?? (alvo.sender_type === "client" ? "Aluno" : "Equipe"),
        preview: alvo.content?.slice(0, 80) ?? "anexo",
      };
    };
  }, [mensagens]);

  async function aoEnviar(p: ComposeSendParams) {
    await enviar.mutateAsync({
      content: p.content,
      file: p.file,
      replyToId: p.replyToId,
      mentions: p.mentions,
    });
    setRespondendo(null);
  }

  if (isLoading) {
    return (
      <div className="space-y-3 p-4">
        <Skeleton className="h-16 w-3/4" />
        <Skeleton className="ml-auto h-16 w-2/3" />
        <Skeleton className="h-16 w-3/5" />
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className={grande ? "min-h-0 flex-1 space-y-2 overflow-y-auto p-6" : "min-h-0 flex-1 space-y-1 overflow-y-auto p-4"}>
        {(mensagens ?? []).length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
            <MessageSquare
              className={vidro ? "h-8 w-8 text-brl-primary/70" : "h-8 w-8 text-muted-foreground"}
            />
            {/* Sobre vidro este texto fica direto na superfície translúcida,
                com a varredura do fundo por trás — `muted-foreground` some. */}
            <p className={vidro ? "max-w-xs text-sm text-foreground/75" : "max-w-xs text-sm text-muted-foreground"}>
              {vazio ?? "Nenhuma mensagem ainda."}
            </p>
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {(mensagens ?? []).map((m, i) => (
              <MessageBubble
                key={m.id}
                message={m}
                index={i}
                isOwn={m.sender_id === profile?.id}
                enableGroupFeatures
                bucket="academia-chat"
                repliedTo={preview(m.reply_to_id)}
                onReply={setRespondendo}
                onEdit={(msg) => setEditando({ id: msg.id, content: msg.content ?? "" })}
                onDelete={(msg) => apagar.mutate(msg.id)}
                grande={grande}
              />
            ))}
          </AnimatePresence>
        )}
        <div ref={fimRef} />
      </div>

      {/* Rodapé fosco: separa a escrita da leitura sem cortar o vidro com uma
          linha opaca atravessada. */}
      <div
        className={
          vidro
            ? "border-t border-white/40 bg-white/25 backdrop-blur-sm dark:border-white/10 dark:bg-white/[0.04]"
            : "border-t border-border"
        }
      >
        <ComposeArea
          onSend={aoEnviar}
          sending={enviar.isPending}
          enableGroupFeatures
          replyingTo={
            respondendo
              ? {
                  id: respondendo.id,
                  senderName:
                    respondendo.sender?.full_name ??
                    (respondendo.sender_type === "client" ? "Aluno" : "Equipe"),
                  preview: respondendo.content?.slice(0, 80) ?? "anexo",
                }
              : null
          }
          onCancelReply={() => setRespondendo(null)}
          editing={editando}
          onCancelEdit={() => setEditando(null)}
          onSaveEdit={async ({ id, content }) => {
            await editar.mutateAsync({ id, content });
            setEditando(null);
          }}
        />
      </div>
    </div>
  );
}
