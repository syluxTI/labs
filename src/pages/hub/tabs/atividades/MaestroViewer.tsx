import { useMemo, type ReactElement } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { maestroClient } from "@/integrations/supabase/maestro-client";
import { Skeleton } from "@/components/ui/skeleton";
import { PlanejamentoPdf } from "@/components/maestro/planejamento/PlanejamentoPdf";
import { PlaybookPdf } from "@/components/maestro/playbook/PlaybookPdf";
import { PLAYBOOK_SOURCE_KEYS } from "@/lib/maestro/playbook-sources";
import { maestroProgram } from "@/data/maestro/program";
import {
  SubmissionAccordion,
  DocDownloadButton,
  DocsRow,
  ResetDialog,
  ResetHistory,
  buildBlocoIndex,
  prettifyKey,
  type SubmissionItem,
} from "./shared";

/* eslint-disable @typescript-eslint/no-explicit-any */

const PLANEJAMENTO_KEY = "maestro-planejamento";
const PLAYBOOK_KEY = "maestro-playbook";
const DOC_KEYS = new Set([PLANEJAMENTO_KEY, PLAYBOOK_KEY]);
const MAESTRO_BLOCO_INDEX = buildBlocoIndex(maestroProgram);

interface Row {
  id: string;
  activity_key: string;
  day: number | null;
  bloco_id: number | null;
  input: unknown;
  output: any;
  created_at: string;
}

export function MaestroViewer({
  userId,
  hasMaestro,
  canReset = false,
}: {
  userId: string;
  hasMaestro: boolean;
  /** Só o admin reseta; consultor apenas vê e baixa documentos. */
  canReset?: boolean;
}) {
  const qc = useQueryClient();
  const onDone = () => {
    qc.invalidateQueries({ queryKey: ["atividades-maestro", userId] });
    qc.invalidateQueries({ queryKey: ["atividades-reset-history", userId] });
  };
  const resetMaestro = async (activityKey: string | null, reason: string | null): Promise<number> => {
    const { data, error } = await (maestroClient as any).rpc("admin_reset_submissions", {
      p_user_id: userId,
      p_activity_key: activityKey,
      p_reason: reason,
    });
    if (error) throw error;
    return (data as number) ?? 0;
  };

  const { data: rows, isLoading } = useQuery({
    queryKey: ["atividades-maestro", userId],
    queryFn: async (): Promise<Row[]> => {
      const { data, error } = await maestroClient
        .from("activity_submissions")
        .select("id, activity_key, day, bloco_id, input, output, created_at")
        .eq("user_id", userId)
        // Playbook/Planejamento em geração (status='generating') têm output
        // vazio — só documentos prontos interessam ao staff.
        .eq("status", "completed")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data as unknown as Row[]) ?? [];
    },
    enabled: !!userId && hasMaestro,
  });

  const { items, planejamento, playbook } = useMemo(() => {
    const all = rows ?? [];
    const seen = new Set<string>();
    const items: SubmissionItem[] = [];
    for (const r of all) {
      if (DOC_KEYS.has(r.activity_key)) continue;
      if (seen.has(r.activity_key)) continue; // já ordenado desc → mantém o mais novo
      seen.add(r.activity_key);
      items.push({
        id: r.id,
        label: prettifyKey(r.activity_key),
        input: r.input,
        output: r.output,
        created_at: r.created_at,
        resetKey: r.activity_key,
        origin: "maestro",
      });
    }
    return {
      items,
      planejamento: all.find((r) => r.activity_key === PLANEJAMENTO_KEY) ?? null,
      playbook: all.find((r) => r.activity_key === PLAYBOOK_KEY) ?? null,
    };
  }, [rows]);

  if (!hasMaestro) {
    return (
      <div className="rounded-lg border border-border bg-muted/30 p-6 text-center">
        <p className="text-[13px] font-medium text-foreground">Este cliente não tem o Maestro.</p>
        <p className="mt-1 text-[12px] text-muted-foreground">
          As atividades do Maestro feitas em eventos aparecem nas abas Atlas / Pulso.
        </p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-2">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-10 w-full bg-muted" />
        ))}
      </div>
    );
  }

  return (
    <div>
      <DocsRow>
        <DocDownloadButton
          label="Planejamento (PDF)"
          filename="maestro-planejamento.pdf"
          getElement={async (): Promise<ReactElement | null> =>
            planejamento?.output ? <PlanejamentoPdf data={planejamento.output} /> : null
          }
        />
        <DocDownloadButton
          label="Playbook (PDF)"
          filename="maestro-playbook.pdf"
          getElement={async (): Promise<ReactElement | null> => {
            if (!playbook?.output) return null;
            // Enriquecer com as respostas-fonte mais recentes (igual ao PlaybookPanel).
            const { data: subs } = await maestroClient
              .from("activity_submissions")
              .select("activity_key, input, output, created_at")
              .eq("user_id", userId)
              .in("activity_key", PLAYBOOK_SOURCE_KEYS as unknown as string[])
              .order("created_at", { ascending: false })
              .limit(500);
            const latestByKey: Record<string, { input: unknown; output: unknown }> = {};
            for (const row of (subs ?? []) as any[]) {
              if (!latestByKey[row.activity_key]) {
                latestByKey[row.activity_key] = { input: row.input, output: row.output };
              }
            }
            const data = {
              ...playbook.output,
              submissions: { ...(playbook.output.submissions ?? {}), ...latestByKey },
            };
            return <PlaybookPdf data={data} />;
          }}
        />
      </DocsRow>

      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-[11px] text-muted-foreground">
          {items.length} atividade{items.length === 1 ? "" : "s"} respondida{items.length === 1 ? "" : "s"}
        </p>
        {canReset && (
          <ResetDialog
            variant="danger"
            triggerLabel="Resetar tudo (Maestro)"
            title="Resetar todas as atividades do Maestro"
            description="Arquiva e remove TODAS as respostas/submissões do cliente no Maestro (incluindo planejamento e playbook); ele poderá refazer."
            onConfirm={(reason) => resetMaestro(null, reason)}
            onDone={onDone}
          />
        )}
      </div>

      <SubmissionAccordion
        items={items}
        blocoIndex={MAESTRO_BLOCO_INDEX}
        searchable
        renderAction={
          canReset
            ? (it) =>
                it.resetKey ? (
                  <ResetDialog
                    triggerLabel="Resetar esta atividade"
                    title="Resetar atividade"
                    description={`Arquiva e remove as submissões de "${it.label}"; o cliente poderá refazer.`}
                    onConfirm={(reason) => resetMaestro(it.resetKey!, reason)}
                    onDone={onDone}
                  />
                ) : null
            : undefined
        }
      />

      {canReset && (
        <ResetHistory
          userId={userId}
          sources={[{ schema: "maestro" }]}
          blocoIndex={MAESTRO_BLOCO_INDEX}
        />
      )}
    </div>
  );
}
