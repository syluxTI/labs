import { useEffect, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { matchClient } from "@/integrations/supabase/match-client";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";
import { fetchMatchCompanyCards, type MatchCompanyCard } from "./match-helpers";

const THREADS_KEY = ["match-dm-threads"] as const;
const MESSAGES_KEY = "match-dm-messages";
const UNREAD_TOTAL_KEY = ["match-dm-unread-total"] as const;

export interface MatchDmThreadView {
  id: string;
  partner_company_id: string;
  partner_name: string | null;
  partner_avatar: string | null;
  last_message_at: string | null;
  last_message_preview: string | null;
  unread_count: number;
}

export interface MatchDmMessage {
  id: string;
  thread_id: string;
  sender_company_id: string;
  sender_user_id: string;
  body: string;
  read_at: string | null;
  created_at: string;
  attachment_path: string | null;
  attachment_name: string | null;
  attachment_type: string | null;
  attachment_size: number | null;
}

// ============================================================================
// Canonical ordering helper — match.dm_threads tem CHECK company_a < company_b
// ============================================================================
function orderCompanies(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

// Preview da lista de threads pra mensagens só-anexo (sem texto).
function attachmentPreview(
  path: string | null,
  type: string | null,
): string {
  if (!path) return "";
  if ((type ?? "").startsWith("image/")) return "📷 Imagem";
  if ((type ?? "").startsWith("audio/")) return "🎙️ Mensagem de áudio";
  return "📎 Anexo";
}

// ============================================================================
// useMatchDmThreads — lista de conversas da company logada
// ============================================================================
export function useMatchDmThreads() {
  const { company } = useAuthContext();
  const myCompanyId = company?.id ?? null;

  return useQuery({
    enabled: !!myCompanyId,
    queryKey: [...THREADS_KEY, myCompanyId],
    queryFn: async (): Promise<MatchDmThreadView[]> => {
      if (!myCompanyId) return [];

      const { data: threads, error: threadsErr } = await (matchClient as any)
        .from("dm_threads")
        .select("id, company_a_id, company_b_id, last_message_at")
        .or(`company_a_id.eq.${myCompanyId},company_b_id.eq.${myCompanyId}`)
        .order("last_message_at", { ascending: false, nullsFirst: false });
      if (threadsErr) throw threadsErr;
      const list = (threads ?? []) as Array<{
        id: string;
        company_a_id: string;
        company_b_id: string;
        last_message_at: string | null;
      }>;
      if (list.length === 0) return [];

      const partnerIds = list.map((t) =>
        t.company_a_id === myCompanyId ? t.company_b_id : t.company_a_id,
      );
      const threadIds = list.map((t) => t.id);

      // Companies (nomes)
      const companies = await fetchMatchCompanyCards(partnerIds).catch((): MatchCompanyCard[] => []);
      const companyById = new Map(companies.map((c) => [c.id, c]));

      // Match profiles (featured_image preferido vs logo_url da company)
      const { data: matchProfs } = await (matchClient as any)
        .from("profiles")
        .select("company_id, featured_image_url, display_name")
        .in("company_id", partnerIds);
      const matchProfByCompany = new Map(
        ((matchProfs ?? []) as Array<{
          company_id: string;
          featured_image_url: string | null;
          display_name: string | null;
        }>).map((p) => [p.company_id, p]),
      );

      // Última mensagem por thread (preview) + contagem unread
      // Strategy: 1 fetch só pra todas as msgs das threads e agrupa em memória.
      const { data: msgs } = await (matchClient as any)
        .from("dm_messages")
        .select("id, thread_id, sender_user_id, body, read_at, created_at, attachment_path, attachment_type")
        .in("thread_id", threadIds)
        .order("created_at", { ascending: false });
      const previewByThread = new Map<string, string>();
      const unreadByThread = new Map<string, number>();
      for (const m of (msgs ?? []) as Array<{
        thread_id: string;
        sender_user_id: string;
        body: string;
        read_at: string | null;
        attachment_path: string | null;
        attachment_type: string | null;
      }>) {
        if (!previewByThread.has(m.thread_id)) {
          previewByThread.set(
            m.thread_id,
            m.body || attachmentPreview(m.attachment_path, m.attachment_type),
          );
        }
      }
      const { data: { user } } = await supabase.auth.getUser();
      const myUserId = user?.id ?? null;
      for (const m of (msgs ?? []) as Array<{
        thread_id: string;
        sender_user_id: string;
        read_at: string | null;
      }>) {
        if (m.read_at) continue;
        if (myUserId && m.sender_user_id === myUserId) continue; // own messages don't count
        unreadByThread.set(m.thread_id, (unreadByThread.get(m.thread_id) ?? 0) + 1);
      }

      return list.map((t) => {
        const partnerId = t.company_a_id === myCompanyId ? t.company_b_id : t.company_a_id;
        const c = companyById.get(partnerId);
        const mp = matchProfByCompany.get(partnerId);
        const partnerName =
          mp?.display_name || c?.trading_name || c?.name || "Empresa";
        const partnerAvatar = mp?.featured_image_url ?? c?.logo_url ?? null;
        return {
          id: t.id,
          partner_company_id: partnerId,
          partner_name: partnerName,
          partner_avatar: partnerAvatar,
          last_message_at: t.last_message_at,
          last_message_preview: previewByThread.get(t.id) ?? null,
          unread_count: unreadByThread.get(t.id) ?? 0,
        };
      });
    },
  });
}

// ============================================================================
// useMatchDmMessages — mensagens de uma thread + subscription realtime
// ============================================================================
export function useMatchDmMessages(threadId: string | null) {
  const qc = useQueryClient();
  const key = useMemo(() => [MESSAGES_KEY, threadId], [threadId]);

  const query = useQuery({
    enabled: !!threadId,
    queryKey: key,
    queryFn: async (): Promise<MatchDmMessage[]> => {
      if (!threadId) return [];
      const { data, error } = await (matchClient as any)
        .from("dm_messages")
        .select(
          "id, thread_id, sender_company_id, sender_user_id, body, read_at, created_at, attachment_path, attachment_name, attachment_type, attachment_size",
        )
        .eq("thread_id", threadId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      return (data ?? []) as MatchDmMessage[];
    },
  });

  // Realtime channel — appendar mensagens novas / marcar lidas no cache local
  useEffect(() => {
    if (!threadId) return;
    const channel = matchClient
      .channel(`match-dm-${threadId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "match",
          table: "dm_messages",
          filter: `thread_id=eq.${threadId}`,
        },
        (payload: any) => {
          qc.setQueryData<MatchDmMessage[] | undefined>(key, (prev) => {
            const incoming = payload.new as MatchDmMessage;
            if (!prev) return [incoming];
            if (prev.some((m) => m.id === incoming.id)) return prev;
            return [...prev, incoming];
          });
          // Atualiza a lista de threads pra refletir last_message + unread
          qc.invalidateQueries({ queryKey: THREADS_KEY });
          qc.invalidateQueries({ queryKey: UNREAD_TOTAL_KEY });
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "match",
          table: "dm_messages",
          filter: `thread_id=eq.${threadId}`,
        },
        (payload: any) => {
          qc.setQueryData<MatchDmMessage[] | undefined>(key, (prev) => {
            if (!prev) return prev;
            const upd = payload.new as MatchDmMessage;
            return prev.map((m) => (m.id === upd.id ? upd : m));
          });
        },
      )
      .subscribe();

    return () => {
      matchClient.removeChannel(channel);
    };
  }, [threadId, key, qc]);

  return query;
}

// ============================================================================
// useSendMatchDm — INSERT nova mensagem (texto e/ou anexo de áudio)
// ============================================================================
export interface SendMatchDmAttachment {
  path: string;
  name: string;
  type: string;
  size: number;
}

export function useSendMatchDm() {
  const { user, company } = useAuthContext();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: {
      threadId: string;
      body: string;
      attachment?: SendMatchDmAttachment;
    }) => {
      const trimmed = params.body.trim();
      if (!trimmed && !params.attachment) throw new Error("Mensagem vazia");
      if (trimmed.length > 4000) throw new Error("Mensagem muito longa (limite 4000 caracteres)");
      if (!user?.id || !company?.id) {
        throw new Error("Sessão sem usuário/empresa");
      }
      const { error } = await (matchClient as any).from("dm_messages").insert({
        thread_id: params.threadId,
        sender_company_id: company.id,
        sender_user_id: user.id,
        body: trimmed,
        attachment_path: params.attachment?.path ?? null,
        attachment_name: params.attachment?.name ?? null,
        attachment_type: params.attachment?.type ?? null,
        attachment_size: params.attachment?.size ?? null,
      });
      if (error) throw error;
    },
    // Não depende só do Realtime para quem enviou ver a própria mensagem (ele
    // pode não entregar o evento — rede móvel instável, reconexão).
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: [MESSAGES_KEY, vars.threadId] });
      qc.invalidateQueries({ queryKey: THREADS_KEY });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Erro ao enviar mensagem");
    },
  });
}

// ============================================================================
// useMarkDmRead — marca todas as msgs não lidas (de outro) da thread como lidas
// ============================================================================
export function useMarkDmRead() {
  const { user } = useAuthContext();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (threadId: string) => {
      if (!user?.id) return;
      const { error } = await (matchClient as any)
        .from("dm_messages")
        .update({ read_at: new Date().toISOString() })
        .eq("thread_id", threadId)
        .neq("sender_user_id", user.id)
        .is("read_at", null);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: THREADS_KEY });
      qc.invalidateQueries({ queryKey: UNREAD_TOTAL_KEY });
    },
  });
}

// ============================================================================
// useOpenOrCreateDmThread — encontra ou cria thread com a empresa parceira
// ============================================================================
export function useOpenOrCreateDmThread() {
  const { company } = useAuthContext();
  return useMutation({
    mutationFn: async (otherCompanyId: string): Promise<string> => {
      if (!company?.id) throw new Error("Sessão sem empresa");
      if (company.id === otherCompanyId) {
        throw new Error("Não dá pra abrir conversa com a própria empresa");
      }
      const [a, b] = orderCompanies(company.id, otherCompanyId);

      // Tenta achar thread existente
      const { data: existing } = await (matchClient as any)
        .from("dm_threads")
        .select("id")
        .eq("company_a_id", a)
        .eq("company_b_id", b)
        .maybeSingle();
      if (existing?.id) return existing.id as string;

      // Cria nova — RLS valida que mutual match existe entre as 2 empresas
      const { data: created, error } = await (matchClient as any)
        .from("dm_threads")
        .insert({ company_a_id: a, company_b_id: b })
        .select("id")
        .single();
      if (error) throw error;
      return created.id as string;
    },
    onError: (err: Error) => {
      toast.error(err.message || "Erro ao abrir conversa");
    },
  });
}

// ============================================================================
// useUnreadDmTotal — soma de unreads de todas as threads do user
// ============================================================================
export function useUnreadDmTotal() {
  const threads = useMatchDmThreads();
  return useMemo(() => {
    return (threads.data ?? []).reduce((sum, t) => sum + t.unread_count, 0);
  }, [threads.data]);
}
