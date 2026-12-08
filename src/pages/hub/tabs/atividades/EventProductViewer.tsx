import { useMemo, type ComponentType, type ReactElement } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { maestroClient } from "@/integrations/supabase/maestro-client";
import { Skeleton } from "@/components/ui/skeleton";
import type { ProgramDay } from "@/data/maestro/types";
import {
  SubmissionAccordion,
  DocDownloadButton,
  DocsRow,
  ResetDialog,
  ResetHistory,
  buildBlocoIndex,
  prettifyKey,
  type SubmissionItem,
  type ProductKey,
} from "./shared";

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface EventProductConfig {
  /** Schema do produto de evento. */
  schema: "atlas" | "salus";
  filePrefix: string;
  planejamentoKey: string;
  diaOutputKey: string;
  /** Programa do evento — fonte dos blocos e das chaves Maestro embarcadas (Dia 2). */
  program: ProgramDay[];
  PlanejamentoPdf: ComponentType<{ data: any }>;
  DayOutputPdf: ComponentType<{ data: any }>;
}

interface Row {
  id: string;
  activity_key: string;
  day: number | null;
  bloco_id: number | null;
  input: unknown;
  output: any;
  created_at: string;
}

/**
 * Viewer genérico para os produtos de evento (Atlas / Pulso). Lista as respostas
 * nativas (`{atlas,salus}.activity_submissions`) E as atividades do Maestro
 * embarcadas no Dia 2 do evento (que gravam em `maestro.activity_submissions`),
 * agrupadas por bloco do programa, com download de documentos, reset roteado por
 * origem e histórico de resets.
 */
export function EventProductViewer({
  userId,
  config,
  canReset = false,
}: {
  userId: string;
  config: EventProductConfig;
  /** Só o admin reseta; consultor apenas vê e baixa documentos. */
  canReset?: boolean;
}) {
  const { schema, filePrefix, planejamentoKey, diaOutputKey, program, PlanejamentoPdf, DayOutputPdf } =
    config;
  const qc = useQueryClient();

  const blocoIndex = useMemo(() => buildBlocoIndex(program), [program]);
  // Chaves do Maestro embarcadas = atividades do Dia 2 do programa do evento.
  const maestroKeys = useMemo(() => {
    const keys: string[] = [];
    for (const [k, ref] of blocoIndex) if (ref.day === 2) keys.push(k);
    return keys;
  }, [blocoIndex]);

  const onDone = () => {
    qc.invalidateQueries({ queryKey: ["atividades-event", schema, userId] });
    qc.invalidateQueries({ queryKey: ["atividades-reset-history", userId] });
  };
  const resetSubs = async (activityKey: string | null, reason: string | null): Promise<number> => {
    const { data, error } = await (supabase as any).schema(schema).rpc("admin_reset_submissions", {
      p_user_id: userId,
      p_activity_key: activityKey,
      p_reason: reason,
    });
    if (error) throw error;
    return (data as number) ?? 0;
  };
  const resetMaestro = async (activityKey: string, reason: string | null): Promise<number> => {
    const { data, error } = await (maestroClient as any).rpc("admin_reset_submissions", {
      p_user_id: userId,
      p_activity_key: activityKey,
      p_reason: reason,
    });
    if (error) throw error;
    return (data as number) ?? 0;
  };

  const { data, isLoading } = useQuery({
    queryKey: ["atividades-event", schema, userId],
    queryFn: async (): Promise<{
      rows: Row[];
      maestroRows: Row[];
      titles: Map<string, string>;
      attended: boolean;
    }> => {
      const sb = (supabase as any).schema(schema);
      // Só mostramos as atividades Maestro embarcadas se o cliente participou
      // DESTE evento (senão um cliente só-Maestro veria respostas de produto aqui).
      const enrollRes = await sb
        .from("event_enrollments")
        .select("user_id")
        .eq("user_id", userId)
        .limit(1);
      const attended = !enrollRes.error && (enrollRes.data?.length ?? 0) > 0;

      const [subsRes, defsRes, maestroRes] = await Promise.all([
        sb
          .from("activity_submissions")
          .select("id, activity_key, day, bloco_id, input, output, created_at")
          .eq("user_id", userId)
          .order("created_at", { ascending: false }),
        sb.from("activity_definitions").select("activity_key, title"),
        attended && maestroKeys.length > 0
          ? maestroClient
              .from("activity_submissions")
              .select("id, activity_key, day, bloco_id, input, output, created_at")
              .eq("user_id", userId)
              .in("activity_key", maestroKeys as unknown as string[])
              .order("created_at", { ascending: false })
          : Promise.resolve({ data: [] as Row[] }),
      ]);
      const rows = (subsRes.data ?? []) as Row[];
      const maestroRows = (maestroRes.data ?? []) as unknown as Row[];
      const titles = new Map<string, string>(
        ((defsRes.data ?? []) as any[]).map((d) => [d.activity_key, d.title]),
      );
      return { rows, maestroRows, titles, attended };
    },
    enabled: !!userId,
  });

  const { items, planejamento, dayOutputs } = useMemo(() => {
    const rows = data?.rows ?? [];
    const maestroRows = data?.maestroRows ?? [];
    const titles = data?.titles ?? new Map<string, string>();
    const docKeys = new Set([planejamentoKey, diaOutputKey]);
    const seen = new Set<string>();
    const items: SubmissionItem[] = [];

    // Atividades nativas do produto (Dia 1/3).
    for (const r of rows) {
      if (docKeys.has(r.activity_key)) continue;
      if (seen.has(r.activity_key)) continue; // ordenado desc → mantém o mais novo
      seen.add(r.activity_key);
      items.push({
        id: r.id,
        label: titles.get(r.activity_key) || prettifyKey(r.activity_key),
        input: r.input,
        output: r.output,
        created_at: r.created_at,
        resetKey: r.activity_key,
        origin: schema as ProductKey,
      });
    }
    // Atividades do Maestro embarcadas no evento (Dia 2).
    for (const r of maestroRows) {
      if (seen.has(r.activity_key)) continue;
      seen.add(r.activity_key);
      items.push({
        id: `m-${r.id}`,
        label: prettifyKey(r.activity_key),
        input: r.input,
        output: r.output,
        created_at: r.created_at,
        resetKey: r.activity_key,
        origin: "maestro",
      });
    }

    const planejamento = rows.find((r) => r.activity_key === planejamentoKey) ?? null;
    const dayMap = new Map<number, Row>();
    for (const r of rows) {
      if (r.activity_key === diaOutputKey && r.day != null && !dayMap.has(r.day)) {
        dayMap.set(r.day, r);
      }
    }
    const dayOutputs = [...dayMap.entries()].sort((a, b) => a[0] - b[0]);
    return { items, planejamento, dayOutputs };
  }, [data, planejamentoKey, diaOutputKey, schema]);

  if (isLoading) {
    return (
      <div className="space-y-2">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-10 w-full bg-muted" />
        ))}
      </div>
    );
  }

  const hasDocs = !!planejamento || dayOutputs.length > 0;

  return (
    <div>
      <DocsRow>
        {planejamento && (
          <DocDownloadButton
            label="Relatório final (PDF)"
            filename={`${filePrefix}-relatorio-final.pdf`}
            getElement={async (): Promise<ReactElement | null> =>
              planejamento.output ? <PlanejamentoPdf data={planejamento.output} /> : null
            }
          />
        )}
        {dayOutputs.map(([day, row]) => (
          <DocDownloadButton
            key={day}
            label={`Documento Dia ${day} (PDF)`}
            filename={`${filePrefix}-dia-${day}.pdf`}
            getElement={async (): Promise<ReactElement | null> =>
              row.output ? <DayOutputPdf data={row.output} /> : null
            }
          />
        ))}
        {!hasDocs && (
          <span className="text-[11px] text-muted-foreground">Nenhum documento gerado.</span>
        )}
      </DocsRow>

      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-[11px] text-muted-foreground">
          {items.length} atividade{items.length === 1 ? "" : "s"} respondida{items.length === 1 ? "" : "s"}
        </p>
        {canReset && (
          <ResetDialog
            variant="danger"
            triggerLabel="Resetar tudo do produto"
            title="Resetar atividades do produto"
            description="Arquiva e remove as respostas/submissões NATIVAS do cliente neste produto (inclui documentos). As atividades do Maestro embarcadas no evento têm reset próprio, por item."
            onConfirm={(reason) => resetSubs(null, reason)}
            onDone={onDone}
          />
        )}
      </div>

      <SubmissionAccordion
        items={items}
        blocoIndex={blocoIndex}
        searchable
        renderAction={
          canReset
            ? (it) =>
                it.resetKey ? (
                  <ResetDialog
                    triggerLabel="Resetar esta atividade"
                    title="Resetar atividade"
                    description={`Arquiva e remove as submissões de "${it.label}"; o cliente poderá refazer.`}
                    onConfirm={(reason) =>
                      it.origin === "maestro"
                        ? resetMaestro(it.resetKey!, reason)
                        : resetSubs(it.resetKey!, reason)
                    }
                    onDone={onDone}
                  />
                ) : null
            : undefined
        }
      />

      {canReset && (
        <ResetHistory
          userId={userId}
          sources={[
            { schema: schema as ProductKey },
            ...(data?.attended && maestroKeys.length > 0
              ? [{ schema: "maestro" as ProductKey, keys: maestroKeys }]
              : []),
          ]}
          blocoIndex={blocoIndex}
        />
      )}
    </div>
  );
}
