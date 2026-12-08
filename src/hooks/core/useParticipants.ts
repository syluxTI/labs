import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { coreClient } from "@/integrations/supabase/core-client";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import type { CoreDatabase } from "@/integrations/supabase/core-types";
import type { Pilar } from "@/lib/core-methodology";

/**
 * Generated type still calls `pilar_responsavel` a `string | null` because
 * `core-types.ts` is auto-regenerated. After BRL-28 the underlying column
 * is `TEXT[]` — we narrow it here so the rest of the FE works against the
 * real shape without waiting for a type regen.
 */
type RawParticipant =
  CoreDatabase["core"]["Tables"]["engagement_participants"]["Row"];

export type Participant = Omit<RawParticipant, "pilar_responsavel"> & {
  pilar_responsavel: Pilar[] | null;
};

export interface ParticipantWithProfile extends Participant {
  full_name?: string | null;
  email?: string | null;
}

/** Coerce the raw column (string | string[] | null) into a Pilar[] | null. */
function coercePilares(value: unknown): Pilar[] | null {
  if (value == null) return null;
  if (Array.isArray(value)) return value as Pilar[];
  if (typeof value === "string") return [value as Pilar];
  return null;
}

const participantsKey = (engagementId: string) =>
  ["core", "participants", engagementId] as const;

/** Active leaders of an engagement with resolved profile info. */
export function useParticipants(engagementId: string | undefined) {
  return useQuery({
    queryKey: engagementId
      ? participantsKey(engagementId)
      : ["core", "participants", "none"],
    queryFn: async (): Promise<ParticipantWithProfile[]> => {
      if (!engagementId) return [];
      const { data: rows, error } = await coreClient
        .from("engagement_participants")
        .select("*")
        .eq("engagement_id", engagementId)
        .order("added_at", { ascending: true });
      if (error) throw error;
      if (!rows || rows.length === 0) return [];

      const ids = Array.from(new Set(rows.map((r) => r.user_id)));
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .in("id", ids);
      const byId = new Map((profiles ?? []).map((p) => [p.id, p]));

      return rows.map((r) => ({
        ...r,
        pilar_responsavel: coercePilares(r.pilar_responsavel),
        full_name: byId.get(r.user_id)?.full_name ?? null,
        email: byId.get(r.user_id)?.email ?? null,
      }));
    },
    enabled: !!engagementId,
  });
}

/**
 * @deprecated Use the two-stage flow instead:
 *   1. `useAddLeaderContact()` to create a contact (no platform account).
 *   2. `usePromoteLeaderContact()` after the leader entrevista is ready.
 * Kept around briefly so any straggler caller still compiles.
 */
export function useInviteLeader() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: {
      engagement_id: string;
      email: string;
      full_name: string;
      /**
       * Optional. Per CORE methodology, the pilar is attributed by the
       * dono after the Priorização phase. Leave undefined/null at invite
       * time and call `useAssignLeaderPilar` later. Accepts a single Pilar
       * or an array — a leader can own multiple pilares.
       */
      pilar_responsavel?: Pilar | Pilar[] | null;
      cargo?: string;
    }) => {
      const { data, error } = await supabase.functions.invoke(
        "invite-core-leader",
        { body: payload },
      );
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({
        queryKey: participantsKey(variables.engagement_id),
      });
      toast({
        title: "Convite enviado",
        description: "O líder receberá email para definir senha e acessar.",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao convidar líder",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/**
 * O dono assume a liderança de um pilar — sem convite, sem conta nova, sem
 * e-mail: ele já é usuário do engagement. Vira (ou atualiza) a própria linha
 * em `engagement_participants` somando o pilar em `pilar_responsavel`.
 * Repetível por pilar: o dono pode liderar todos, se quiser (a coluna é
 * TEXT[] e não há unicidade por pilar). RLS: a policy "owner full access"
 * cobre o dono; staff também passa pela "staff full access".
 */
export function useDonoAssumePilar() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: {
      engagementId: string;
      ownerUserId: string;
      pilar: Pilar;
    }): Promise<{ participantId: string }> => {
      // Cast: os typings gerados do schema core quebram nas queries desta
      // tabela (backlog conhecido do arquivo) — mesmo contorno documentado
      // em academiaDb.ts.
      const tabela = () =>
        (coreClient as unknown as {
          from: (t: string) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
        }).from("engagement_participants");

      const { data: existing, error: readErr } = await tabela()
        .select("id, pilar_responsavel")
        .eq("engagement_id", payload.engagementId)
        .eq("user_id", payload.ownerUserId)
        .maybeSingle();
      if (readErr) throw readErr;

      if (existing) {
        const atuais = coercePilares(existing.pilar_responsavel) ?? [];
        const pilares = atuais.includes(payload.pilar)
          ? atuais
          : [...atuais, payload.pilar];
        const { error } = await tabela()
          .update({
            pilar_responsavel: pilares,
            active: true,
            removed_at: null,
          })
          .eq("id", existing.id);
        if (error) throw error;
        return { participantId: existing.id as string };
      }

      const { data: created, error } = await tabela()
        .insert({
          engagement_id: payload.engagementId,
          user_id: payload.ownerUserId,
          pilar_responsavel: [payload.pilar],
          cargo: "Dono",
          active: true,
        })
        .select("id")
        .single();
      if (error) throw error;
      return { participantId: created.id as string };
    },
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({
        queryKey: participantsKey(variables.engagementId),
      });
      toast({ title: "Dono confirmado como líder do pilar" });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao assumir o pilar",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/** Deactivate (soft-remove) a leader from the engagement. */
export function useRemoveLeader() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: {
      participantId: string;
      engagementId: string;
    }) => {
      const { error } = await coreClient
        .from("engagement_participants")
        .update({ active: false, removed_at: new Date().toISOString() })
        .eq("id", payload.participantId);
      if (error) throw error;
    },
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({
        queryKey: participantsKey(variables.engagementId),
      });
      toast({ title: "Líder removido" });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao remover líder",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/**
 * Attribute (or clear) a leader's pilares. Used by the dono *after* the
 * Priorização phase when the cycle's pilar_principal/secundario are
 * known. Multiple leaders may share a pilar — there's no uniqueness
 * constraint at the DB level. A single leader may own multiple pilares —
 * pass an array.
 */
export function useAssignLeaderPilar() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: {
      participantId: string;
      engagementId: string;
      pilar: Pilar | Pilar[] | null;
    }) => {
      const pilares =
        payload.pilar == null
          ? null
          : Array.isArray(payload.pilar)
            ? payload.pilar
            : [payload.pilar];
      const { error } = await coreClient
        .from("engagement_participants")
        // core-types still types this column as `string | null`; cast to
        // unknown because the underlying column is now TEXT[].
        .update({ pilar_responsavel: pilares as unknown as string | null })
        .eq("id", payload.participantId);
      if (error) throw error;
    },
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({
        queryKey: participantsKey(variables.engagementId),
      });
      const hasAny =
        variables.pilar != null &&
        (Array.isArray(variables.pilar) ? variables.pilar.length > 0 : true);
      toast({
        title: hasAny ? "Pilar atribuído" : "Pilar removido",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao atualizar pilar",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}
