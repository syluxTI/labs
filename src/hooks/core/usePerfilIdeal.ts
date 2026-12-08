/**
 * Hook do Perfil Ideal por Área (CORE).
 *
 * Lê / escreve o artifact `perfil_ideal` do cycle ativo de um engagement.
 * Conteúdo é gerado pela edge function `core-generate-perfil-ideal` e
 * editado/aprovado pelo consultor antes de ficar visível pro dono.
 *
 * Shape do `content` (espelha _shared/perfil-ideal-schema.ts):
 *   {
 *     areas: {
 *       comercial_marketing: { cultural_e_fit, comportamental, tecnico, riscos, alta_performance },
 *       financeiro: { … }, gestao: { … }, pessoas: { … }
 *     },
 *     generated_at, model, edited_by_consultant
 *   }
 */
import { useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { coreClient } from "@/integrations/supabase/core-client";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { useActiveCycle } from "@/hooks/core/useCycles";
import type { PerfilAreaId, PerfilBlockKey } from "@/lib/core-perfil";

export type PerfilAreaContent = Record<PerfilBlockKey, string>;

export interface PerfilIdealContent {
  areas: Record<PerfilAreaId, PerfilAreaContent>;
  generated_at: string;
  model: string;
  edited_by_consultant?: boolean;
}

export interface PerfilIdealArtifact {
  id: string;
  cycle_id: string;
  status: "draft" | "review" | "approved" | "signed" | "archived";
  content: PerfilIdealContent;
  updated_at: string;
}

const perfilKey = (cycleId: string | undefined) =>
  ["core", "perfil_ideal", cycleId ?? "none"] as const;

/** Lê o artifact perfil_ideal do cycle ativo de um engagement. */
export function usePerfilIdeal(engagementId: string | undefined) {
  const { data: cycle } = useActiveCycle(engagementId);
  const cycleId = cycle?.id;

  const query = useQuery({
    queryKey: perfilKey(cycleId),
    queryFn: async (): Promise<PerfilIdealArtifact | null> => {
      if (!cycleId) return null;
      const { data, error } = await coreClient
        .from("artifacts")
        .select("id, cycle_id, status, content, updated_at")
        .eq("cycle_id", cycleId)
        .eq("artifact_type", "perfil_ideal")
        .maybeSingle();
      if (error) throw error;
      return (data as PerfilIdealArtifact | null) ?? null;
    },
    enabled: !!cycleId,
    staleTime: 30_000,
  });

  return useMemo(
    () => ({
      ...query,
      cycleId,
      exists: !!query.data,
      isApproved: query.data?.status === "approved",
      isDraft: query.data?.status === "draft" || query.data?.status === "review",
    }),
    [query, cycleId],
  );
}

/** Invoca core-generate-perfil-ideal (staff). Após sucesso, invalida a query. */
export function useGeneratePerfilIdeal() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: { cycle_id: string }) => {
      const { data, error } = await supabase.functions.invoke(
        "core-generate-perfil-ideal",
        { body: payload },
      );
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data as {
        success: true;
        artifact_id: string;
        content: PerfilIdealContent;
        status: string;
      };
    },
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: perfilKey(vars.cycle_id) });
      toast({
        title: "Perfil gerado",
        description: "A IA preencheu as 4 áreas. Revise e aprove.",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Falha ao gerar perfil",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/** Salva edições manuais do consultor no content. Marca edited_by_consultant=true. */
export function useUpdatePerfilIdeal() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuthContext();

  return useMutation({
    mutationFn: async (payload: {
      artifact_id: string;
      cycle_id: string;
      content: PerfilIdealContent;
    }) => {
      if (!user) throw new Error("Não autenticado.");
      const merged: PerfilIdealContent = {
        ...payload.content,
        edited_by_consultant: true,
      };
      const { data, error } = await coreClient
        .from("artifacts")
        .update({
          content: merged as never,
          updated_at: new Date().toISOString(),
        })
        .eq("id", payload.artifact_id)
        .select("id, status")
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: perfilKey(vars.cycle_id) });
      toast({ title: "Edição salva", description: "Conteúdo atualizado." });
    },
    onError: (err: Error) => {
      toast({
        title: "Falha ao salvar",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/** Aprova (status='approved'). Libera visualização pro dono. */
export function useApprovePerfilIdeal() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: { artifact_id: string; cycle_id: string }) => {
      const { data, error } = await coreClient
        .from("artifacts")
        .update({ status: "approved", updated_at: new Date().toISOString() })
        .eq("id", payload.artifact_id)
        .select("id, status")
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: perfilKey(vars.cycle_id) });
      toast({
        title: "Perfil aprovado",
        description: "Agora está visível pro cliente.",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Falha ao aprovar",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/** Desaprova (volta status pra draft) — pra permitir regerar/editar. */
export function useUnapprovePerfilIdeal() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: { artifact_id: string; cycle_id: string }) => {
      const { data, error } = await coreClient
        .from("artifacts")
        .update({ status: "draft", updated_at: new Date().toISOString() })
        .eq("id", payload.artifact_id)
        .select("id, status")
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: perfilKey(vars.cycle_id) });
      toast({ title: "Aprovação removida", description: "Voltou pra draft." });
    },
    onError: (err: Error) => {
      toast({
        title: "Falha",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}
