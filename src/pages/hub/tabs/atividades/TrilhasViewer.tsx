import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Search } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { JsonView, ResetDialog, TrilhasResetHistory } from "./shared";

interface QA {
  questionId: string;
  text: string;
  value: unknown;
}
interface AulaGroup {
  aulaId: string;
  aulaTitle: string;
  qas: QA[];
}
interface ModuloGroup {
  moduloId: string;
  moduloTitle: string;
  aulas: AulaGroup[];
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export function TrilhasViewer({
  userId,
  canReset = false,
}: {
  userId: string;
  /** Só o admin reseta; consultor apenas vê as respostas. */
  canReset?: boolean;
}) {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const onDone = () => {
    qc.invalidateQueries({ queryKey: ["atividades-trilhas", userId] });
    qc.invalidateQueries({ queryKey: ["atividades-trilhas-reset-history", userId] });
  };
  const resetTrilhas = async (aulaId: string | null, reason: string | null): Promise<number> => {
    const { data, error } = await (supabase as any).schema("vanguard").rpc("admin_reset_trilhas", {
      p_user_id: userId,
      p_aula_id: aulaId,
      p_reason: reason,
    });
    if (error) throw error;
    return (data as number) ?? 0;
  };

  const { data, isLoading } = useQuery({
    queryKey: ["atividades-trilhas", userId],
    queryFn: async (): Promise<ModuloGroup[]> => {
      const sb = (supabase as any).schema("vanguard");
      const [qRes, aRes, mRes, rRes] = await Promise.all([
        sb
          .from("trilhas_questions")
          .select("id, aula_id, text, order_index")
          .eq("is_active", true),
        sb.from("trilha_aulas").select("id, module_id, title, sort_order"),
        sb.from("trilha_modulos").select("id, title, sort_order"),
        sb
          .from("trilhas_responses")
          .select("question_id, value")
          .eq("user_id", userId),
      ]);

      const questions = (qRes.data ?? []) as any[];
      const aulas = (aRes.data ?? []) as any[];
      const modulos = (mRes.data ?? []) as any[];
      const responses = (rRes.data ?? []) as any[];

      const respByQ = new Map<string, unknown>(responses.map((r) => [r.question_id, r.value]));
      const aulaById = new Map(aulas.map((a) => [a.id, a]));
      const qByAula = new Map<string, any[]>();
      for (const q of questions) {
        const arr = qByAula.get(q.aula_id) ?? [];
        arr.push(q);
        qByAula.set(q.aula_id, arr);
      }

      const result: ModuloGroup[] = [];
      for (const m of [...modulos].sort((a, b) => a.sort_order - b.sort_order)) {
        const moduloAulas = aulas
          .filter((a) => a.module_id === m.id)
          .sort((a, b) => a.sort_order - b.sort_order);
        const aulaGroups: AulaGroup[] = [];
        for (const a of moduloAulas) {
          const qs = (qByAula.get(a.id) ?? []).sort(
            (x, y) => x.order_index - y.order_index,
          );
          const qas: QA[] = qs
            .filter((q) => respByQ.has(q.id))
            .map((q) => ({ questionId: q.id, text: q.text, value: respByQ.get(q.id) }));
          if (qas.length > 0) {
            aulaGroups.push({ aulaId: a.id, aulaTitle: a.title, qas });
          }
        }
        if (aulaGroups.length > 0) {
          result.push({ moduloId: m.id, moduloTitle: m.title, aulas: aulaGroups });
        }
      }
      // Aulas órfãs (sem módulo conhecido) com respostas — fallback defensivo.
      void aulaById;
      return result;
    },
    enabled: !!userId,
  });

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return data ?? [];
    return (data ?? [])
      .map((mod) => ({
        ...mod,
        aulas: mod.aulas.filter((a) => a.aulaTitle.toLowerCase().includes(term)),
      }))
      .filter((mod) => mod.aulas.length > 0);
  }, [data, q]);

  if (isLoading) {
    return (
      <div className="space-y-2">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-10 w-full bg-muted" />
        ))}
      </div>
    );
  }

  if (!data || data.length === 0) {
    return (
      <p className="py-4 text-[12px] text-muted-foreground">
        Este cliente não respondeu nenhuma pergunta das Trilhas.
      </p>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar aula pelo nome…"
            className="border-border bg-muted/40 pl-9 text-foreground placeholder:text-muted-foreground"
          />
        </div>
        {canReset && (
          <ResetDialog
            variant="danger"
            triggerLabel="Resetar tudo (Trilhas)"
            title="Resetar todas as Trilhas do cliente"
            description="Arquiva e remove TODAS as respostas das Trilhas e reabre as aulas; o cliente poderá refazer."
            onConfirm={(reason) => resetTrilhas(null, reason)}
            onDone={onDone}
          />
        )}
      </div>
      {filtered.length === 0 ? (
        <p className="py-4 text-[12px] text-muted-foreground">Nenhuma aula corresponde à busca.</p>
      ) : (
        filtered.map((mod) => (
        <div key={mod.moduloId}>
          <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            {mod.moduloTitle}
          </h3>
          <Accordion type="multiple" className="space-y-1.5">
            {mod.aulas.map((aula) => (
              <AccordionItem
                key={aula.aulaId}
                value={aula.aulaId}
                className="rounded-lg border border-border bg-muted/30 px-3"
              >
                <AccordionTrigger className="py-2.5 hover:no-underline">
                  <div className="flex min-w-0 flex-1 items-center justify-between gap-2 pr-2">
                    <span className="truncate text-[12.5px] font-medium text-foreground">
                      {aula.aulaTitle}
                    </span>
                    <span className="flex-shrink-0 text-[10px] text-muted-foreground">
                      {aula.qas.length} resposta{aula.qas.length > 1 ? "s" : ""}
                    </span>
                  </div>
                </AccordionTrigger>
                <AccordionContent className="space-y-3 pb-3">
                  {aula.qas.map((qa) => (
                    <div key={qa.questionId} className="border-l-2 border-border pl-3">
                      <p className="mb-1 text-[12px] font-medium text-foreground">{qa.text}</p>
                      <JsonView value={qa.value} />
                    </div>
                  ))}
                  {canReset && (
                    <div className="flex justify-end pt-1">
                      <ResetDialog
                        triggerLabel="Resetar esta aula"
                        title="Resetar aula"
                        description={`Arquiva e remove as respostas de "${aula.aulaTitle}" e reabre a aula.`}
                        onConfirm={(reason) => resetTrilhas(aula.aulaId, reason)}
                        onDone={onDone}
                      />
                    </div>
                  )}
                </AccordionContent>
              </AccordionItem>
            ))}
            </Accordion>
          </div>
        ))
      )}

      {canReset && <TrilhasResetHistory userId={userId} />}
    </div>
  );
}
