import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";
import { uploadChatAttachment } from "@/lib/storage-chat";
import type { ChatMessage } from "@/hooks/useChatMessages";
import { ACADEMIA_KEY, academiaRpc, academiaTable } from "./academiaDb";

/**
 * Chat do aluno com o time da Academia.
 *
 * A conversa é da MATRÍCULA, não da empresa: `academia.matriculas` tem
 * `UNIQUE (company_id, user_id)`, então dois sócios da mesma empresa podem
 * estar matriculados — no chat por empresa dos outros produtos, um leria as
 * perguntas do outro.
 *
 * As mensagens são adaptadas para o formato `ChatMessage` do chat de
 * Vanguard/CORE. Isso não é preguiça de tipagem: é o que permite reusar
 * `MessageBubble` e `ComposeArea` inteiros, que são ~650 linhas já resolvidas
 * (quote, @menção, áudio, anexo, edição). O adaptador é o preço, e é barato.
 */

export const MENSAGENS_KEY = [ACADEMIA_KEY, "mensagens"];

/** O bucket é próprio, com RLS por matrícula — ver a migração do chat. */
const BUCKET = "academia-chat" as const;

interface MensagemRow {
  id: string;
  matricula_id: string;
  sender_id: string;
  sender_type: "aluno" | "staff";
  content: string | null;
  attachment_path: string | null;
  attachment_name: string | null;
  attachment_type: string | null;
  attachment_size: number | null;
  reply_to_id: string | null;
  mentions: string[] | null;
  edited_at: string | null;
  deleted_at: string | null;
  deleted_by: string | null;
  created_at: string;
  sender?: { full_name: string | null; email: string | null; avatar_url?: string | null };
}

/**
 * Adapta a linha da Academia ao formato que `MessageBubble` espera.
 *
 * `company_id` recebe a matrícula: o campo existe no tipo mas o componente
 * nunca o lê — só `sender_type`, conteúdo e anexo. `aluno` vira `client` pelo
 * mesmo motivo (é o que decide o lado da bolha).
 */
function paraChatMessage(r: MensagemRow, lidasPorMim: Set<string>): ChatMessage {
  return {
    id: r.id,
    company_id: r.matricula_id,
    sender_id: r.sender_id,
    sender_type: r.sender_type === "aluno" ? "client" : "staff",
    content: r.content,
    is_read: lidasPorMim.has(r.id),
    read_by_me: lidasPorMim.has(r.id),
    created_at: r.created_at,
    attachment_path: r.attachment_path,
    attachment_name: r.attachment_name,
    attachment_type: r.attachment_type,
    attachment_size: r.attachment_size,
    reply_to_id: r.reply_to_id,
    mentions: r.mentions,
    edited_at: r.edited_at,
    deleted_at: r.deleted_at,
    deleted_by: r.deleted_by,
    sender: r.sender,
  } as ChatMessage;
}

async function buscarMensagens(matriculaId: string, meuId: string): Promise<ChatMessage[]> {
  const { data, error } = await academiaTable("mensagens")
    .select("*")
    .eq("matricula_id", matriculaId)
    .order("created_at", { ascending: true });
  if (error) throw error;

  const linhas = (data ?? []) as MensagemRow[];
  if (linhas.length === 0) return [];

  // Nomes dos remetentes numa consulta só (sem N+1).
  const ids = Array.from(new Set(linhas.map((l) => l.sender_id)));
  const { data: perfis } = await supabase
    .from("profiles")
    .select("id, full_name, email, avatar_url")
    .in("id", ids);

  const { data: lidas } = await academiaTable("mensagem_leituras")
    .select("mensagem_id")
    .eq("user_id", meuId)
    .in("mensagem_id", linhas.map((l) => l.id));

  const lidasPorMim = new Set(
    ((lidas ?? []) as { mensagem_id: string }[]).map((l) => l.mensagem_id),
  );

  return linhas.map((l) => {
    const p = (perfis ?? []).find((x) => x.id === l.sender_id);
    return paraChatMessage({ ...l, sender: p ?? undefined }, lidasPorMim);
  });
}

/** A matrícula do aluno logado — a chave da conversa dele. */
export function useMinhaMatriculaId() {
  const { profile } = useAuthContext();
  return useQuery({
    queryKey: [ACADEMIA_KEY, "minha-matricula-id", profile?.id],
    queryFn: async (): Promise<string | null> => {
      const { data, error } = await academiaRpc("my_matricula_id");
      if (error) throw error;
      return (data as string) ?? null;
    },
    enabled: !!profile?.id,
    staleTime: 5 * 60 * 1000,
  });
}

export function useMensagens(matriculaId: string | null | undefined) {
  const { profile } = useAuthContext();
  return useQuery({
    queryKey: [...MENSAGENS_KEY, matriculaId],
    queryFn: () => buscarMensagens(matriculaId!, profile!.id),
    enabled: !!matriculaId && !!profile?.id,
  });
}

export interface EnvioParams {
  content?: string;
  file?: File;
  replyToId?: string | null;
  mentions?: string[];
}

export function useEnviarMensagem(matriculaId: string | null | undefined, comoStaff: boolean) {
  const qc = useQueryClient();
  const { profile } = useAuthContext();

  return useMutation({
    mutationFn: async ({ content, file, replyToId, mentions }: EnvioParams) => {
      if (!matriculaId || !profile?.id) throw new Error("Conversa não identificada");

      let anexo: Awaited<ReturnType<typeof uploadChatAttachment>> | null = null;
      if (file) {
        // A primeira pasta é a matrícula — é o que a policy do bucket confere.
        anexo = await uploadChatAttachment(matriculaId, file, BUCKET);
      }

      const { error } = await academiaTable("mensagens").insert({
        matricula_id: matriculaId,
        sender_id: profile.id,
        sender_type: comoStaff ? "staff" : "aluno",
        content: content?.trim() || null,
        attachment_path: anexo?.path ?? null,
        attachment_name: anexo?.name ?? null,
        attachment_type: anexo?.type ?? null,
        attachment_size: anexo?.size ?? null,
        reply_to_id: replyToId ?? null,
        mentions: mentions ?? [],
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: MENSAGENS_KEY }),
    onError: (err: Error) => toast.error(err.message || "Não foi possível enviar"),
  });
}

export function useEditarMensagem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, content }: { id: string; content: string }) => {
      // `edited_at` é carimbado pelo trigger no banco — não mandamos daqui,
      // senão o cliente escolheria a hora da edição.
      const { error } = await academiaTable("mensagens").update({ content }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: MENSAGENS_KEY }),
    onError: (err: Error) => toast.error(err.message || "Não foi possível editar"),
  });
}

export function useApagarMensagem() {
  const qc = useQueryClient();
  const { profile } = useAuthContext();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await academiaTable("mensagens")
        .update({ deleted_at: new Date().toISOString(), deleted_by: profile?.id })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: MENSAGENS_KEY }),
    onError: (err: Error) => toast.error(err.message || "Não foi possível apagar"),
  });
}

/** Marca como lida, POR MIM, a conversa inteira. */
export function useMarcarConversaLida() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (matriculaId: string) => {
      const { error } = await academiaRpc("marcar_conversa_lida", {
        p_matricula_id: matriculaId,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: MENSAGENS_KEY });
      qc.invalidateQueries({ queryKey: [ACADEMIA_KEY, "conversas"] });
      qc.invalidateQueries({ queryKey: [ACADEMIA_KEY, "nao-lidas"] });
    },
  });
}

/** Quantas respostas do time o aluno ainda não leu — badge do widget. */
export function useNaoLidasDoAluno() {
  const { profile } = useAuthContext();
  return useQuery({
    queryKey: [ACADEMIA_KEY, "nao-lidas", profile?.id],
    queryFn: async (): Promise<number> => {
      const { data, error } = await academiaRpc("minhas_mensagens_nao_lidas");
      if (error) throw error;
      return Number(data ?? 0);
    },
    enabled: !!profile?.id,
  });
}

export interface ConversaResumo {
  matricula_id: string;
  aluno_nome: string | null;
  aluno_email: string | null;
  empresa: string | null;
  ultima_mensagem: string | null;
  ultima_em: string;
  ultimo_autor: "aluno" | "staff";
  nao_lidas: number;
  /** CS responsável pelo aluno. Null quando o pool estava vazio ao matricular. */
  cs_nome: string | null;
}

export interface MeuCs {
  user_id: string;
  nome: string | null;
  avatar_url: string | null;
}

/**
 * O CS designado do aluno logado. `null` sem designação — aí a conversa fica
 * com os admins, e a tela fala em "equipe" em vez de um nome.
 */
export function useMeuCs() {
  const { profile } = useAuthContext();
  return useQuery({
    queryKey: [ACADEMIA_KEY, "meu-cs", profile?.id],
    queryFn: async (): Promise<MeuCs | null> => {
      const { data, error } = await academiaRpc("meu_cs");
      if (error) throw error;
      return ((data ?? []) as MeuCs[])[0] ?? null;
    },
    enabled: !!profile?.id,
    staleTime: 5 * 60 * 1000,
  });
}

/**
 * Lista do time: só a carteira de quem olha (admins veem todas). Ordenada por
 * não-lidas primeiro — quem espera resposta sobe.
 */
export function useConversasDoStaff(habilitado: boolean) {
  return useQuery({
    queryKey: [ACADEMIA_KEY, "conversas"],
    queryFn: async (): Promise<ConversaResumo[]> => {
      const { data, error } = await academiaRpc("staff_listar_conversas");
      if (error) throw error;
      return (data ?? []) as ConversaResumo[];
    },
    enabled: habilitado,
  });
}

/**
 * Mensagem nova chega por Realtime.
 *
 * Canal próprio da Academia, separado do `chat-realtime-sync` de
 * Vanguard/CORE: são tabelas diferentes, e um canal por produto evita que a
 * conversa de um invalide o cache do outro à toa.
 */
export function useMensagensRealtime() {
  const qc = useQueryClient();
  useEffect(() => {
    const canal = supabase
      .channel("academia-mensagens-sync")
      .on(
        "postgres_changes",
        { event: "*", schema: "academia", table: "mensagens" },
        () => {
          qc.invalidateQueries({ queryKey: MENSAGENS_KEY });
          qc.invalidateQueries({ queryKey: [ACADEMIA_KEY, "conversas"] });
          qc.invalidateQueries({ queryKey: [ACADEMIA_KEY, "nao-lidas"] });
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(canal);
    };
  }, [qc]);
}
