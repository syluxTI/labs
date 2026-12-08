import { useState, useEffect, useRef } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { FileDown, ClipboardList, ChevronDown, ChevronUp, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

import { Json } from "@/integrations/supabase/types";

interface DiagnosticAnswer {
  id: string;
  value: Json;
  notes: string | null;
  raw_score: number | null;
  adjusted_score: number | null;
  answered_at: string;
  question: {
    text: string;
    input_type: string;
    order_index: number | null;
    block: {
      name: string;
      slug: string;
      order_index: number | null;
    };
  };
}

interface ClienteRespostasProps {
  sessionId: string | undefined;
  companyName: string;
}

export function ClienteRespostas({ sessionId, companyName }: ClienteRespostasProps) {
  const [answers, setAnswers] = useState<DiagnosticAnswer[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [expandedBlocks, setExpandedBlocks] = useState<Set<string>>(new Set());
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!sessionId) return;
    setLoading(true);
    supabase
      .schema('vanguard')
      .from("diagnostic_answers")
      .select(`
        id,
        value,
        notes,
        raw_score,
        adjusted_score,
        answered_at,
        question:diagnostic_questions!inner(
          text,
          input_type,
          order_index,
          block:diagnostic_blocks!inner(
            name,
            slug,
            order_index
          )
        )
      `)
      .eq("session_id", sessionId)
      .order("answered_at", { ascending: true })
      .then(({ data, error }) => {
        if (!error && data) {
          const sorted = (data as DiagnosticAnswer[]).sort((a, b) => {
            const blockA = a.question?.block?.order_index ?? 0;
            const blockB = b.question?.block?.order_index ?? 0;
            if (blockA !== blockB) return blockA - blockB;
            const qA = a.question?.order_index ?? 0;
            const qB = b.question?.order_index ?? 0;
            return qA - qB;
          });
          setAnswers(sorted);
          setExpandedBlocks(new Set());
        }
        setLoading(false);
      });
  }, [sessionId]);

  const formatSingle = (v: unknown): string => {
    if (v === null || v === undefined) return "—";
    if (typeof v === "object" && v !== null && "label" in v) return String((v as any).label);
    if (typeof v === "object") return JSON.stringify(v);
    return String(v);
  };

  const formatValue = (value: Json): string => {
    if (value === null || value === undefined) return "—";
    if (Array.isArray(value)) return value.map(formatSingle).join(", ");
    if (typeof value === "object") return formatSingle(value);
    return String(value);
  };

  const toggleBlock = (slug: string) => {
    setExpandedBlocks(prev => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  };

  const handleToggle = () => {
    const willOpen = !open;
    setOpen(willOpen);
    if (willOpen) {
      setTimeout(() => {
        cardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 50);
    }
  };

  const exportCSV = () => {
    if (!answers.length) return;

    const headers = ["Pilar", "Pergunta", "Resposta", "Nota Bruta", "Nota Ajustada", "Observações", "Respondido em"];
    const rows = answers.map(a => [
      a.question?.block?.name || "",
      a.question?.text || "",
      formatValue(a.value),
      a.raw_score?.toString() ?? "",
      a.adjusted_score?.toString() ?? "",
      a.notes || "",
      a.answered_at ? new Date(a.answered_at).toLocaleDateString("pt-BR") : "",
    ]);

    const csvContent = [headers, ...rows]
      .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");

    const BOM = "\uFEFF";
    const blob = new Blob([BOM + csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `insight 360°-${companyName.replace(/\s+/g, "-").toLowerCase()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Group answers by block
  const grouped = answers.reduce<Record<string, { name: string; slug: string; answers: DiagnosticAnswer[] }>>((acc, a) => {
    const slug = a.question?.block?.slug || "outros";
    const name = a.question?.block?.name || "Outros";
    if (!acc[slug]) acc[slug] = { name, slug, answers: [] };
    acc[slug].answers.push(a);
    return acc;
  }, {});

  if (!sessionId) return null;

  if (loading) {
    return (
      <Card>
        <div className="px-6 py-4"><Skeleton className="h-6 w-48" /></div>
      </Card>
    );
  }

  if (answers.length === 0) return null;

  return (
    <Card ref={cardRef}>
      <button
        onClick={handleToggle}
        className="w-full flex items-center justify-between px-6 py-4 text-left"
      >
        <div className="flex items-center gap-2">
          <ClipboardList className="w-4 h-4 text-[#93000E]" />
          <span className="text-sm font-medium">Respostas do Insight 360°</span>
          <Badge variant="secondary" className="text-xs">{answers.length}</Badge>
        </div>
        <div className="flex items-center gap-2">
          {open && answers.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={(e) => { e.stopPropagation(); exportCSV(); }}
              className="gap-1.5 h-7 text-xs"
            >
              <FileDown className="w-3 h-3" />
              CSV
            </Button>
          )}
          {open ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
        </div>
      </button>
      {open && (
        <CardContent className="pt-0 pb-4">
          <div className="space-y-2">
            {Object.values(grouped).map(({ name, slug, answers: blockAnswers }) => (
              <div key={slug} className="border rounded-lg overflow-hidden">
                <button
                  onClick={() => toggleBlock(slug)}
                  className="w-full flex items-center justify-between p-3 bg-muted/30 hover:bg-muted/50 transition-colors text-left"
                >
                  <div className="flex items-center gap-2">
                    {expandedBlocks.has(slug) ? (
                      <ChevronDown className="w-4 h-4 text-muted-foreground" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-muted-foreground" />
                    )}
                    <span className="font-medium text-sm">{name}</span>
                    <Badge variant="outline" className="text-[10px]">{blockAnswers.length}</Badge>
                  </div>
                </button>
                {expandedBlocks.has(slug) && (
                  <div className="divide-y">
                    {blockAnswers.map((answer) => {
                      const isScale = answer.question?.input_type === "escala";
                      const hasAdjusted = answer.adjusted_score !== null && answer.adjusted_score !== answer.raw_score;
                      return (
                        <div key={answer.id} className="p-3 space-y-1">
                          <p className="text-sm font-medium">{answer.question?.text}</p>
                          {isScale ? (
                            <div className="flex items-center gap-3 text-sm text-muted-foreground">
                              <span>Nota: <span className="font-medium text-foreground">{answer.raw_score}</span></span>
                              {hasAdjusted && (
                                <span>Ajustada: <span className="font-medium text-[#93000E]">{answer.adjusted_score}</span></span>
                              )}
                            </div>
                          ) : (
                            <p className="text-sm text-muted-foreground">{formatValue(answer.value)}</p>
                          )}
                          {answer.notes && (
                            <p className="text-xs text-muted-foreground italic">"{answer.notes}"</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        </CardContent>
      )}
    </Card>
  );
}
