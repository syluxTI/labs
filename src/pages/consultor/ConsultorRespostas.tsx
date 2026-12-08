import { useState, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { downloadStorageFile } from "@/lib/storage-url";
import { useResetDiagnostic } from "@/hooks/useResetDiagnostic";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  FileText,
  Building2,
  Download,
  Search,
  CheckCircle2,
  Clock,
  Calendar,
  BarChart3,
  User,
  Paperclip,
  FolderOpen,
  Trash2,
  BookOpen,
  BookOpenCheck,
  GraduationCap,
  XCircle,
} from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { materiaisPorPilar } from "@/data/materiais-validacao";
import { groupByProgram } from "@/components/trilhas/ModuleCardGrid";
import type { TrilhaModulo, TrilhaAula } from "@/hooks/useTrilhas";

const statusConfig: Record<string, { label: string; color: string }> = {
  not_started: { label: "Não iniciado", color: "bg-gray-500" },
  in_progress: { label: "Em andamento", color: "bg-amber-500" },
  completed: { label: "Completo", color: "bg-emerald-500" },
  
};

interface SessionWithMeta {
  id: string;
  status: string;
  completed_at: string | null;
  overall_score: number | null;
  created_at: string;
  diagnostic_id: string;
  company: { id: string; name: string; trading_name: string | null } | null;
  answer_count: number;
  total_questions: number;
  devolutiva_date: string | null;
  devolutiva_status: string | null;
  consultant_name: string | null;
  trilha_answered: number;
  total_trilha_questions: number;
}

interface TrilhaAnsweredItem {
  question: {
    id: string;
    text: string;
    input_type: string;
    config: Record<string, any>;
    order_index: number;
  };
  value: any;
}

interface TrilhaAulaGroup {
  id: string;
  title: string;
  items: TrilhaAnsweredItem[];
}

interface TrilhaModuloGroup {
  id: string;
  title: string;
  aulas: TrilhaAulaGroup[];
}

interface TrilhaProgramGroup {
  programName: string;
  modulos: TrilhaModuloGroup[];
  totalAnswered: number;
  totalQuestions: number;
}

interface TrilhaResponsesResult {
  byProgram: TrilhaProgramGroup[];
  totalAnswered: number;
  totalQuestions: number;
}

function stripTrilhaEmojis(text: string): string {
  return text
    .replace(
      // Removemos cada code point de emoji globalmente — incl. ZWJ (200D),
      // keycap (20E3) e variation selectors (FE00-FE0F) como pontos isolados.
      // Como a intenção é apagar todos os componentes, casar individualmente é
      // correto e o aviso de "misleading character class" não se aplica.
      // eslint-disable-next-line no-misleading-character-class
      /[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{1F1E0}-\u{1F1FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{FE00}-\u{FE0F}\u{1F900}-\u{1F9FF}\u{1FA00}-\u{1FA6F}\u{1FA70}-\u{1FAFF}\u{200D}\u{20E3}\u{E0020}-\u{E007F}]/gu,
      ""
    )
    .replace(/\s{2,}/g, " ")
    .trim();
}

function subModuleName(title: string, programName: string): string {
  const prefix = programName + " | ";
  return title.startsWith(prefix) ? title.slice(prefix.length) : title;
}

function parseMCFromText(text: string): { stem: string; options: string[] } | null {
  const mcRegex = /^(.*?)\s*a\)\s*(.*?)\s*b\)\s*(.*?)\s*c\)\s*(.*?)\s*d\)\s*(.*?)$/i;
  const match = text.match(mcRegex);
  if (!match) return null;
  const stem = match[1].trim();
  const options = [match[2], match[3], match[4], match[5]].map((opt) =>
    opt.replace(/\s*Parte\s+\d+\s*[–—-].*$/, "").replace(/\.\s*$/, "").trim()
  );
  if (options.some((o) => !o)) return null;
  return { stem, options };
}

function resolveAnswerKey(configAnswer: any, options: string[]): string | null {
  if (!configAnswer || configAnswer === "") return null;
  const answer = String(configAnswer).trim();
  if (/^[a-dA-D]$/.test(answer)) {
    const idx = answer.toLowerCase().charCodeAt(0) - 97;
    return options[idx] ?? null;
  }
  const verbose = answer.match(/^Resposta\s+correta:\s*([a-dA-D])\)/i);
  if (verbose) {
    const idx = verbose[1].toLowerCase().charCodeAt(0) - 97;
    return options[idx] ?? null;
  }
  const found = options.find((opt) => opt.toLowerCase() === answer.toLowerCase());
  return found ?? null;
}

/** Returns MC metadata (empty/null if the question isn't MC or has no gabarito). */
function getMCInfo(question: { input_type: string; text: string; config: any }): {
  isMC: boolean;
  options: string[];
  correct: string | null;
} {
  const parsed = question.input_type === "textarea" ? parseMCFromText(question.text) : null;
  const isMC = question.input_type === "radio" || parsed !== null;
  if (!isMC) return { isMC: false, options: [], correct: null };
  const options = parsed?.options ?? ((question.config?.options ?? []) as string[]);
  const correct = parsed
    ? resolveAnswerKey(question.config?.answer, parsed.options)
    : question.config?.answer && question.config.answer !== ""
      ? String(question.config.answer)
      : null;
  return { isMC, options, correct };
}

/** Returns true/false for MC questions with a gabarito, null otherwise (can't evaluate). */
function isAnswerCorrect(
  question: { input_type: string; text: string; config: any },
  value: any,
): boolean | null {
  const { isMC, correct } = getMCInfo(question);
  if (!isMC || correct == null) return null;
  if (value == null || value === "") return null;
  return value === correct;
}

function formatTrilhaValue(value: any, inputType: string, config: any): string {
  if (value === null || value === undefined || value === "") return "—";
  if (inputType === "radio") {
    const opts = (config?.options ?? []) as string[];
    const stringVal = String(value);
    const idx = opts.indexOf(stringVal);
    if (idx >= 0) {
      const letter = String.fromCharCode(65 + idx);
      return `${letter}) ${stripTrilhaEmojis(stringVal)}`;
    }
    return stripTrilhaEmojis(stringVal);
  }
  if (inputType === "rating") return `${value} / ${config?.max ?? 10}`;
  if (inputType === "textarea_multi") {
    if (typeof value !== "object") return String(value);
    return "";
  }
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

export default function ConsultorRespostas() {
  const [searchTerm, setSearchTerm] = useState("");
  const [expandedSession, setExpandedSession] = useState<string | null>(null);
  const [expandedTab, setExpandedTab] = useState<"insight360" | "trilhas">("insight360");
  const [clearingSession, setClearingSession] = useState<SessionWithMeta | null>(null);
  const queryClient = useQueryClient();
  const resetDiagnostic = useResetDiagnostic();

  // Fetch all sessions with computed meta
  const { data: sessions, isLoading: loadingSessions } = useQuery({
    queryKey: ["consultor-completed-sessions"],
    queryFn: async () => {
      // TODO(vanguard-move): cross-schema embed — verify/split
      const { data: rawSessions } = await supabase
        .schema('vanguard')
        .from("diagnostic_sessions")
        .select("id, status, completed_at, overall_score, created_at, diagnostic_id, company:companies(id, name, trading_name)")
        .in("status", ["in_progress", "completed"])
        .order("created_at", { ascending: false });

      if (!rawSessions?.length) return [];

      // Filter out test companies
      const filtered = rawSessions.filter((s) => {
        const name = (s.company as any)?.name || "";
        return !name.toLowerCase().includes("teste") && !name.toLowerCase().includes("lovable");
      });
      if (!filtered.length) return [];

      // Fetch answer counts per session using per-session count queries (avoids 1000-row limit)
      const sessionIds = filtered.map((s) => s.id);
      const countBySession: Record<string, number> = {};

      // For completed sessions we'll use total_questions directly, but still fetch
      // in_progress sessions counts accurately using per-session exact counts
      await Promise.all(
        sessionIds.map(async (sid) => {
          const { count } = await supabase
            .schema('vanguard')
            .from("diagnostic_answers")
            .select("session_id", { count: "exact", head: true })
            .eq("session_id", sid);
          countBySession[sid] = count || 0;
        })
      );

      // Fetch total active questions (same for all sessions sharing same diagnostic_id)
      const diagnosticIds = [...new Set(filtered.map((s) => s.diagnostic_id))];
      const { data: questionCounts } = await supabase
        .schema('vanguard')
        .from("diagnostic_questions")
        .select("block_id, diagnostic_blocks!inner(diagnostic_id)")
        .eq("is_active", true)
        .in("diagnostic_blocks.diagnostic_id", diagnosticIds);

      const totalByDiagnostic: Record<string, number> = {};
      questionCounts?.forEach((q: any) => {
        const did = q.diagnostic_blocks?.diagnostic_id;
        if (did) totalByDiagnostic[did] = (totalByDiagnostic[did] || 0) + 1;
      });

      // Fetch devolutiva sessions per company (with consultant name)
      const companyIds = filtered.map((s) => (s.company as any)?.id).filter(Boolean);
      const { data: devolutivas } = await supabase
        .from("consulting_sessions")
        .select("company_id, session_date, status, consultant_id, consultant:profiles!consulting_sessions_consultant_id_fkey(full_name)")
        .in("company_id", companyIds)
        .eq("session_type", "devolutiva")
        .order("session_date", { ascending: false });

      const devolutivaByCompany: Record<string, { date: string; status: string; consultant_name: string | null }> = {};
      devolutivas?.forEach((d) => {
        if (!devolutivaByCompany[d.company_id]) {
          devolutivaByCompany[d.company_id] = {
            date: d.session_date,
            status: d.status || "scheduled",
            consultant_name: (d.consultant as any)?.full_name || null,
          };
        }
      });

      // Trilhas progress per company: (answered questions across the company's client users) / (all active trilhas questions)
      const [profilesRes, totalTrilhaRes] = await Promise.all([
        supabase.from("profiles").select("id, company_id").in("company_id", companyIds),
        (supabase as any)
          .schema('vanguard')
          .from("trilhas_questions")
          .select("id", { count: "exact", head: true })
          .eq("is_active", true),
      ]);

      const userIdsByCompany: Record<string, string[]> = {};
      (profilesRes.data ?? []).forEach((p: any) => {
        if (!userIdsByCompany[p.company_id]) userIdsByCompany[p.company_id] = [];
        userIdsByCompany[p.company_id].push(p.id);
      });

      const allClientUserIds = Object.values(userIdsByCompany).flat();
      const trilhasByUser: Record<string, Set<string>> = {};
      if (allClientUserIds.length > 0) {
        const { data: trilhaResps } = await (supabase as any)
          .schema('vanguard')
          .from("trilhas_responses")
          .select("question_id, user_id")
          .in("user_id", allClientUserIds);
        (trilhaResps ?? []).forEach((r: any) => {
          if (!trilhasByUser[r.user_id]) trilhasByUser[r.user_id] = new Set();
          trilhasByUser[r.user_id].add(r.question_id);
        });
      }

      const trilhaAnsweredByCompany: Record<string, number> = {};
      for (const [cid, uids] of Object.entries(userIdsByCompany)) {
        const uniq = new Set<string>();
        uids.forEach((u) => trilhasByUser[u]?.forEach((q) => uniq.add(q)));
        trilhaAnsweredByCompany[cid] = uniq.size;
      }
      const totalTrilhaQuestions = (totalTrilhaRes as any)?.count || 0;

      return filtered.map((s): SessionWithMeta => {
        const company = s.company as any;
        const dev = devolutivaByCompany[company?.id];
        return {
          ...s,
          company,
          answer_count: countBySession[s.id] || 0,
          total_questions: totalByDiagnostic[s.diagnostic_id] || 241,
          devolutiva_date: dev?.date || null,
          devolutiva_status: dev?.status || null,
          consultant_name: dev?.consultant_name || null,
          trilha_answered: trilhaAnsweredByCompany[company?.id] || 0,
          total_trilha_questions: totalTrilhaQuestions,
        };
      });
    },
  });

  // Fetch answers for expanded session
  const { data: sessionAnswers, isLoading: loadingAnswers } = useQuery({
    queryKey: ["consultor-session-answers", expandedSession],
    queryFn: async () => {
      if (!expandedSession) return null;
      const [answersRes, blocksRes, sessionRes] = await Promise.all([
        supabase
          .schema('vanguard')
          .from("diagnostic_answers")
          .select("*, question:diagnostic_questions(text, input_type, block_id)")
          .eq("session_id", expandedSession),
        supabase
          .schema('vanguard')
          .from("diagnostic_blocks")
          .select("*")
          .order("order_index"),
        supabase
          .schema('vanguard')
          .from("diagnostic_sessions")
          .select("metadata")
          .eq("id", expandedSession)
          .single(),
      ]);

      const answers = answersRes.data;
      const blocks = blocksRes.data;
      const metadata = (sessionRes.data?.metadata as any) || {};

      const answersByBlock: Record<string, any[]> = {};
      answers?.forEach((answer) => {
        const blockId = (answer.question as any)?.block_id;
        if (blockId) {
          if (!answersByBlock[blockId]) answersByBlock[blockId] = [];
          answersByBlock[blockId].push(answer);
        }
      });

      // Build uploaded materials list from all pillars that have materials
      const materialStatuses: Record<string, any> = metadata.materialStatuses || {};
      const allMateriais = [
        ...Object.values(materiaisPorPilar).flat(),
      ];
      const uploadedMaterials = allMateriais
        .map((m) => {
          const status = materialStatuses[m.id];
          return { ...m, status };
        })
        .filter((m) => m.status?.type === "uploaded" && m.status?.fileUrl);

      return { answers, blocks, answersByBlock, totalAnswers: answers?.length || 0, uploadedMaterials };
    },
    enabled: !!expandedSession,
  });

  // Trilhas responses for expanded session's company — lazy (only when the tab is active)
  const expandedCompanyId = useMemo(() => {
    if (!expandedSession || !sessions) return null;
    const s = sessions.find((x) => x.id === expandedSession);
    return s?.company?.id ?? null;
  }, [expandedSession, sessions]);

  const { data: trilhasData, isLoading: loadingTrilhas } = useQuery<TrilhaResponsesResult | null>({
    queryKey: ["consultor-session-trilhas", expandedCompanyId],
    queryFn: async (): Promise<TrilhaResponsesResult | null> => {
      if (!expandedCompanyId) return null;

      const { data: profileRows } = await supabase
        .from("profiles")
        .select("id")
        .eq("company_id", expandedCompanyId);
      const userIds = (profileRows ?? []).map((p: any) => p.id);
      if (userIds.length === 0) return { byProgram: [], totalAnswered: 0 };

      const { data: responses } = await (supabase as any)
        .schema('vanguard')
        .from("trilhas_responses")
        .select("question_id, value, user_id")
        .in("user_id", userIds);

      const responseList = (responses ?? []) as Array<{ question_id: string; value: any; user_id: string }>;

      // Fetch ALL active trilhas questions — used for totals, gabarito lookup, and correctness scoring.
      const { data: allQuestionsRaw } = await (supabase as any)
        .schema('vanguard')
        .from("trilhas_questions")
        .select("id, aula_id, text, input_type, config, order_index")
        .eq("is_active", true);
      const allQuestions = (allQuestionsRaw ?? []) as Array<{
        id: string;
        aula_id: string;
        text: string;
        input_type: string;
        config: Record<string, any>;
        order_index: number;
      }>;
      if (allQuestions.length === 0) return { byProgram: [], totalAnswered: 0, totalQuestions: 0 };

      // Group responses by user and pick the "tentativa" (attempt) with the most correct MC answers.
      // Ties broken by total answered. Only one client user per company is the common case; this
      // disambiguates when multiple users from the same company have responded.
      const questionById = new Map(allQuestions.map((q) => [q.id, q]));
      const respByUser = new Map<string, Map<string, any>>();
      for (const r of responseList) {
        let m = respByUser.get(r.user_id);
        if (!m) {
          m = new Map();
          respByUser.set(r.user_id, m);
        }
        m.set(r.question_id, r.value);
      }

      let valueByQuestion = new Map<string, any>();
      let bestScore = -1;
      let bestAnswered = -1;
      for (const [, userMap] of respByUser) {
        let correct = 0;
        for (const [qid, val] of userMap) {
          const q = questionById.get(qid);
          if (!q) continue;
          if (isAnswerCorrect({ input_type: q.input_type, text: q.text, config: q.config ?? {} }, val) === true) {
            correct++;
          }
        }
        const answered = userMap.size;
        if (correct > bestScore || (correct === bestScore && answered > bestAnswered)) {
          bestScore = correct;
          bestAnswered = answered;
          valueByQuestion = userMap;
        }
      }

      const aulaIds = Array.from(new Set(allQuestions.map((q) => q.aula_id)));
      const { data: aulas } = await (supabase as any)
        .schema('vanguard')
        .from("trilha_aulas")
        .select("id, module_id, title, sort_order, panda_video_url, thumbnail_url, description, duration, created_at")
        .in("id", aulaIds);
      const aulaList = (aulas ?? []) as TrilhaAula[];

      const moduloIds = Array.from(new Set(aulaList.map((a) => a.module_id)));
      const { data: modulos } = await (supabase as any)
        .schema('vanguard')
        .from("trilha_modulos")
        .select("id, title, sort_order, description, created_at")
        .in("id", moduloIds)
        .order("sort_order", { ascending: true });
      const moduloList = (modulos ?? []) as Array<Omit<TrilhaModulo, "aulas">>;

      // Build TrilhaModulo[] shape expected by groupByProgram (modulo + its aulas)
      const modulosWithAulas: TrilhaModulo[] = moduloList.map((m) => ({
        ...m,
        aulas: aulaList
          .filter((a) => a.module_id === m.id)
          .sort((a, b) => a.sort_order - b.sort_order),
      }));

      const programs = groupByProgram(modulosWithAulas);

      const byProgramAll: TrilhaProgramGroup[] = programs.map((p) => {
        let programTotal = 0;
        let programAnswered = 0;
        const modulosOut: TrilhaModuloGroup[] = p.modulos
          .map((m) => {
            const aulasOut: TrilhaAulaGroup[] = m.aulas
              .map((a) => {
                const aulaAllQ = allQuestions
                  .filter((q) => q.aula_id === a.id)
                  .sort((a2, b2) => a2.order_index - b2.order_index);
                programTotal += aulaAllQ.length;
                const items: TrilhaAnsweredItem[] = aulaAllQ
                  .filter((q) => valueByQuestion.has(q.id))
                  .map((q) => ({
                    question: {
                      id: q.id,
                      text: q.text,
                      input_type: q.input_type,
                      config: q.config ?? {},
                      order_index: q.order_index,
                    },
                    value: valueByQuestion.get(q.id),
                  }));
                programAnswered += items.length;
                return { id: a.id, title: a.title, items };
              })
              .filter((a) => a.items.length > 0);
            return { id: m.id, title: m.title, aulas: aulasOut };
          })
          .filter((m) => m.aulas.length > 0);

        return {
          programName: p.name,
          modulos: modulosOut,
          totalAnswered: programAnswered,
          totalQuestions: programTotal,
        };
      });

      const totalAnswered = byProgramAll.reduce((s, p) => s + p.totalAnswered, 0);
      const totalQuestions = byProgramAll.reduce((s, p) => s + p.totalQuestions, 0);

      // Only render accordions for programs the client has actually started.
      const byProgram = byProgramAll.filter((p) => p.totalAnswered > 0);

      return { byProgram, totalAnswered, totalQuestions };
    },
    enabled: !!expandedCompanyId && expandedTab === "trilhas",
  });

  const normalize = (str: string) =>
    str.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

  const filteredSessions = useMemo(() => {
    if (!sessions) return [];
    if (!searchTerm.trim()) return sessions;
    const term = normalize(searchTerm);
    return sessions.filter((s) => {
      const company = s.company as any;
      return (
        normalize(company?.name || "").includes(term) ||
        normalize(company?.trading_name || "").includes(term)
      );
    });
  }, [sessions, searchTerm]);

  const selectedSession = useMemo(() => {
    if (!expandedSession || !sessions) return null;
    return sessions.find((s) => s.id === expandedSession) || null;
  }, [expandedSession, sessions]);

  const formatValue = (value: any, inputType: string) => {
    if (value === null || value === undefined) return "-";
    if (typeof value === "object") {
      if (Array.isArray(value)) return value.join(", ");
      if (inputType === "yes_no_explain" && value.answer !== undefined) {
        return value.answer
          ? `Sim${value.explanation ? `: ${value.explanation}` : ""}`
          : "Não";
      }
      return JSON.stringify(value, null, 2);
    }
    if (inputType === "likert") {
      const labels: Record<number, string> = {
        1: "1 - Não executo",
        2: "2 - Executo, mas é falho",
        3: "3 - Funciona parcialmente",
        4: "4 - Funciona bem",
        5: "5 - Executo em alta performance",
      };
      return labels[value] || String(value);
    }
    if (inputType === "currency")
      return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
    if (inputType === "percentage") return `${value}%`;
    if (inputType === "yes_no") return value ? "Sim" : "Não";
    return String(value);
  };

  const handleExportCSV = (session: SessionWithMeta) => {
    if (!sessionAnswers?.answers || !sessionAnswers.blocks) return;
    const blockMap = new Map(sessionAnswers.blocks.map((b: any) => [b.id, b.name]));
    const rows = sessionAnswers.answers.map((a: any) => ({
      Pilar: blockMap.get((a.question as any)?.block_id) || "",
      Pergunta: (a.question as any)?.text || "",
      Resposta: formatValue(a.value, (a.question as any)?.input_type),
      Score: a.raw_score ?? "",
      Notas: a.notes || "",
    }));
    const headers = ["Pilar", "Pergunta", "Resposta", "Score", "Notas"];
    const csvContent =
      "\uFEFF" +
      [
        headers.join(";"),
        ...rows.map((r: any) =>
          headers.map((h) => `"${String(r[h]).replace(/"/g, '""')}"`).join(";")
        ),
      ].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    const company = session.company as any;
    const companyName = company?.trading_name || company?.name || "empresa";
    link.download = `respostas-${companyName.replace(/\s+/g, "-").toLowerCase()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadEvidence = async (evidenceUrl: string) => {
    try {
      const result = await downloadStorageFile(evidenceUrl);
      if (!result) throw new Error("Download failed");
      const url = URL.createObjectURL(result.blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = result.fileName;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      toast({ title: "Erro", description: "Não foi possível baixar o arquivo.", variant: "destructive" });
    }
  };

  const getProgressColor = (pct: number) => {
    if (pct >= 100) return "text-emerald-500";
    if (pct >= 50) return "text-amber-500";
    return "text-muted-foreground";
  };

  const getDevolutivaLabel = (status: string | null) => {
    if (!status) return null;
    const map: Record<string, { label: string; color: string }> = {
      scheduled: { label: "Devolutiva agendada", color: "bg-blue-500" },
      completed: { label: "Devolutiva realizada", color: "bg-emerald-500" },
      cancelled: { label: "Devolutiva cancelada", color: "bg-red-500" },
    };
    return map[status] || { label: "Devolutiva agendada", color: "bg-blue-500" };
  };

  const handleClearAnswers = async () => {
    if (!clearingSession?.company?.id) return;
    const companyName = clearingSession.company.trading_name || clearingSession.company.name || "";
    resetDiagnostic.mutate(
      {
        sessionId: clearingSession.id,
        companyId: clearingSession.company.id,
        companyName,
      },
      {
        onSuccess: () => {
          toast({
            title: "Diagnóstico resetado",
            description: `Respostas de ${companyName} foram removidas.`,
          });
          setExpandedSession(null);
          setClearingSession(null);
        },
        onError: () => {
          toast({
            title: "Erro",
            description: "Não foi possível resetar o diagnóstico. Tente novamente.",
            variant: "destructive",
          });
          setClearingSession(null);
        },
      },
    );
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Respostas</h1>
        <p className="text-muted-foreground">
          {sessions?.length || 0} {sessions?.length === 1 ? "empresa registrada" : "empresas registradas"} · Insight 360° e Trilhas
        </p>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Pesquisar empresa..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="pl-9"
        />
      </div>

      {/* Loading */}
      {loadingSessions && (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      )}

      {/* Empty state */}
      {!loadingSessions && filteredSessions.length === 0 && (
        <Card>
          <CardContent className="p-12 text-center">
            <Building2 className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <h3 className="font-medium mb-1">
              {searchTerm ? "Nenhuma empresa encontrada" : "Nenhum diagnóstico completo"}
            </h3>
            <p className="text-sm text-muted-foreground">
              {searchTerm ? "Tente outro termo de busca" : "Ainda não há sessões finalizadas"}
            </p>
          </CardContent>
        </Card>
      )}

      {/* Sessions list */}
      <div className="space-y-3">
        {filteredSessions.map((session) => {
          const company = session.company as any;
          const status = statusConfig[session.status];
          const isFinished = session.status === "completed";
          const progressPct = isFinished
            ? 100
            : session.total_questions > 0
            ? Math.round((session.answer_count / session.total_questions) * 100)
            : 0;
          const displayAnswerCount = isFinished ? session.total_questions : session.answer_count;
          const trilhaPct = session.total_trilha_questions > 0
            ? Math.round((session.trilha_answered / session.total_trilha_questions) * 100)
            : 0;
          const devolutivaInfo = getDevolutivaLabel(session.devolutiva_status);

          return (
            <Card key={session.id} className="overflow-hidden">
              <CardHeader
                className="cursor-pointer hover:bg-muted/30 transition-colors py-4"
                onClick={() => {
                  setExpandedSession(session.id);
                  setExpandedTab("insight360");
                }}
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 shrink-0 rounded-lg bg-[#93000E]/10 flex items-center justify-center">
                      <CheckCircle2 className="w-5 h-5 text-[#93000E]" />
                    </div>
                    <div className="min-w-0">
                      <CardTitle className="text-base truncate">
                        {company?.trading_name || company?.name}
                      </CardTitle>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-0.5">
                        {/* Completion date */}
                        <div className="flex items-center gap-1">
                          <Clock className="w-3 h-3 text-muted-foreground shrink-0" />
                          <span className="text-xs text-muted-foreground">
                            {session.completed_at
                              ? `Concluído em ${new Date(session.completed_at).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" })}`
                              : `Iniciado em ${new Date(session.created_at).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" })}`}
                          </span>
                        </div>

                        {/* Score */}
                        {session.overall_score != null && Number(session.overall_score) > 0 && (
                          <div className="flex items-center gap-1">
                            <BarChart3 className="w-3 h-3 text-muted-foreground" />
                            <span className="text-xs font-semibold text-foreground">
                              {Number(session.overall_score).toFixed(1)}
                            </span>
                          </div>
                        )}

                        {/* Devolutiva */}
                        {devolutivaInfo && session.devolutiva_date && (
                          <div className="flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-muted-foreground shrink-0" />
                            <span className="text-xs text-muted-foreground">
                              {devolutivaInfo.label}:{" "}
                              {new Date(session.devolutiva_date + "T12:00:00").toLocaleDateString("pt-BR", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              })}
                            </span>
                          </div>
                        )}

                        {/* Consultant */}
                        {session.consultant_name && (
                          <div className="flex items-center gap-1">
                            <User className="w-3 h-3 text-muted-foreground shrink-0" />
                            <span className="text-xs text-muted-foreground">
                              Consultor: {session.consultant_name}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Progress bars */}
                      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 mt-2">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground min-w-[72px]">
                            Insight 360°
                          </span>
                          <Progress value={progressPct} className="h-1.5 w-32 [&>div]:bg-[#93000E]" />
                          <span className={`text-xs font-medium ${getProgressColor(progressPct)}`}>
                            {progressPct}%
                          </span>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            ({displayAnswerCount}/{session.total_questions})
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground min-w-[48px]">
                            Trilhas
                          </span>
                          <Progress value={trilhaPct} className="h-1.5 w-32 [&>div]:bg-[#93000E]" />
                          <span className={`text-xs font-medium ${getProgressColor(trilhaPct)}`}>
                            {trilhaPct}%
                          </span>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            ({session.trilha_answered}/{session.total_trilha_questions})
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {devolutivaInfo && (
                      <Badge
                        variant="secondary"
                        className={`${devolutivaInfo.color} text-white text-xs hidden sm:flex`}
                      >
                        {devolutivaInfo.label}
                      </Badge>
                    )}
                    <Badge variant="secondary" className={`${status?.color} text-white text-xs`}>
                      {status?.label}
                    </Badge>
                  </div>
                </div>
              </CardHeader>

            </Card>
          );
        })}
      </div>

      {/* Respostas modal — tabs with Insight 360° and Trilhas content */}
      <Dialog
        open={!!selectedSession}
        onOpenChange={(open) => {
          if (!open) setExpandedSession(null);
        }}
      >
        <DialogContent className="max-w-5xl w-[95vw] max-h-[90vh] overflow-hidden p-0 flex flex-col">
          {selectedSession && (
            <>
              <DialogHeader className="px-6 pt-6 pb-3 border-b">
                <div className="flex items-start justify-between gap-4 pr-8">
                  <div className="min-w-0">
                    <DialogTitle className="truncate">
                      {selectedSession.company?.trading_name || selectedSession.company?.name}
                    </DialogTitle>
                    <DialogDescription className="mt-0.5">
                      Respostas do Insight 360° e das Trilhas
                    </DialogDescription>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleExportCSV(selectedSession)}
                    >
                      <Download className="h-4 w-4 mr-1" />
                      CSV
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-destructive hover:text-destructive hover:bg-destructive/10"
                      onClick={() => setClearingSession(selectedSession)}
                    >
                      <Trash2 className="h-4 w-4 mr-1" />
                      Limpar
                    </Button>
                  </div>
                </div>
              </DialogHeader>

              <div className="px-6 pb-6 pt-3 overflow-y-auto">
                <Tabs
                  value={expandedTab}
                  onValueChange={(v) => setExpandedTab(v as "insight360" | "trilhas")}
                  className="space-y-3"
                >
                  <TabsList className="grid w-full grid-cols-2 sm:w-auto sm:inline-flex">
                    <TabsTrigger value="insight360" className="gap-1.5">
                      <BarChart3 className="h-3.5 w-3.5" />
                      Insight 360°
                    </TabsTrigger>
                    <TabsTrigger value="trilhas" className="gap-1.5">
                      <GraduationCap className="h-3.5 w-3.5" />
                      Trilhas
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="insight360" className="mt-3">
                    {loadingAnswers ? (
                      <div className="space-y-3">
                        {[1, 2, 3].map((i) => (
                          <Skeleton key={i} className="h-16 w-full" />
                        ))}
                      </div>
                    ) : sessionAnswers ? (
                      <div className="space-y-4">
                        {sessionAnswers.uploadedMaterials && sessionAnswers.uploadedMaterials.length > 0 && (
                          <div className="border rounded-lg p-4 bg-muted/20">
                            <div className="flex items-center gap-2 mb-3">
                              <FolderOpen className="w-4 h-4 text-[#93000E]" />
                              <span className="font-medium text-sm">Documentos de Validação</span>
                              <Badge variant="outline" className="text-xs">
                                {sessionAnswers.uploadedMaterials.length}
                              </Badge>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {sessionAnswers.uploadedMaterials.map((mat: any) => (
                                <div
                                  key={mat.id}
                                  className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-background border"
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <Paperclip className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                    <div className="min-w-0">
                                      <p className="text-xs font-medium truncate">{mat.nome}</p>
                                      {mat.status?.fileName && (
                                        <p className="text-xs text-muted-foreground truncate">
                                          {mat.status.fileName}
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    className="shrink-0 h-7 text-xs gap-1"
                                    onClick={() => handleDownloadEvidence(mat.status.fileUrl)}
                                  >
                                    <Download className="h-3 w-3" />
                                    Baixar
                                  </Button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                        <Accordion type="multiple" className="space-y-2">
                          {sessionAnswers.blocks?.map((block: any) => {
                            const blockAnswers = sessionAnswers.answersByBlock[block.id] || [];
                            if (blockAnswers.length === 0) return null;
                            return (
                              <AccordionItem
                                key={block.id}
                                value={block.id}
                                className="border rounded-lg px-4 bg-muted/30"
                              >
                                <AccordionTrigger className="hover:no-underline py-3">
                                  <div className="flex items-center gap-3 text-left">
                                    <FileText className="w-4 h-4 text-[#93000E]" />
                                    <span className="font-medium text-sm">{block.name}</span>
                                    <Badge variant="outline" className="text-xs">
                                      {blockAnswers.length}
                                    </Badge>
                                  </div>
                                </AccordionTrigger>
                                <AccordionContent className="pt-2 pb-4">
                                  <div className="space-y-2">
                                    {blockAnswers.map((answer: any) => (
                                      <div key={answer.id} className="p-3 rounded-lg bg-background border">
                                        <div className="flex items-start justify-between gap-2 mb-1.5">
                                          <p className="text-sm font-medium">
                                            {(answer.question as any)?.text}
                                          </p>
                                          {answer.evidence_url && (
                                            <Button
                                              variant="outline"
                                              size="sm"
                                              className="shrink-0 h-7 text-xs gap-1"
                                              onClick={() => handleDownloadEvidence(answer.evidence_url)}
                                            >
                                              <Paperclip className="h-3 w-3" />
                                              Anexo
                                            </Button>
                                          )}
                                        </div>
                                        <div className="flex items-start gap-3">
                                          <div className="flex-1 p-2 rounded bg-muted/50 text-sm">
                                            <pre className="whitespace-pre-wrap font-sans">
                                              {formatValue(
                                                answer.value,
                                                (answer.question as any)?.input_type
                                              )}
                                            </pre>
                                          </div>
                                          {answer.notes && (
                                            <div className="w-1/3 p-2 rounded bg-accent/50 border border-accent text-sm">
                                              <p className="text-xs font-medium text-muted-foreground mb-0.5">
                                                Notas:
                                              </p>
                                              <p>{answer.notes}</p>
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                </AccordionContent>
                              </AccordionItem>
                            );
                          })}
                        </Accordion>
                      </div>
                    ) : null}
                  </TabsContent>

                  <TabsContent value="trilhas" className="mt-3">
                    {loadingTrilhas ? (
                      <div className="space-y-3">
                        {[1, 2, 3].map((i) => (
                          <Skeleton key={i} className="h-16 w-full" />
                        ))}
                      </div>
                    ) : !trilhasData || trilhasData.totalAnswered === 0 ? (
                      <div className="py-10 text-center">
                        <BookOpen className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
                        <p className="text-sm font-medium mb-0.5">
                          Este cliente ainda não respondeu nenhuma atividade das Trilhas.
                        </p>
                        <p className="text-xs text-muted-foreground">
                          As respostas aparecerão aqui assim que o cliente preencher as atividades.
                        </p>
                      </div>
                    ) : (
                      <Accordion type="multiple" className="space-y-2">
                        {trilhasData.byProgram.map((program) => {
                          const programPct = program.totalQuestions > 0
                            ? Math.round((program.totalAnswered / program.totalQuestions) * 100)
                            : 0;
                          return (
                            <AccordionItem
                              key={program.programName}
                              value={program.programName}
                              className="border rounded-lg px-4 bg-muted/30"
                            >
                              <AccordionTrigger className="hover:no-underline py-3">
                                <div className="flex items-center gap-3 text-left w-full pr-2">
                                  <BookOpen className="w-4 h-4 text-[#93000E] shrink-0" />
                                  <span className="font-medium text-sm flex-1 truncate">{program.programName}</span>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <Progress value={programPct} className="h-1.5 w-20 [&>div]:bg-[#93000E]" />
                                    <span className="text-xs font-medium text-muted-foreground min-w-[3.5rem] text-right tabular-nums">
                                      {program.totalAnswered}/{program.totalQuestions}
                                    </span>
                                  </div>
                                </div>
                              </AccordionTrigger>
                              <AccordionContent className="pt-2 pb-4">
                                <Accordion type="multiple" className="space-y-2">
                                  {program.modulos.map((modulo) => {
                                    const totalInMod = modulo.aulas.reduce((s, a) => s + a.items.length, 0);
                                    return (
                                      <AccordionItem
                                        key={modulo.id}
                                        value={modulo.id}
                                        className="border rounded-lg px-3 bg-background"
                                      >
                                        <AccordionTrigger className="hover:no-underline py-2.5">
                                          <div className="flex items-center gap-2 text-left">
                                            <span className="text-sm">
                                              {subModuleName(modulo.title, program.programName)}
                                            </span>
                                            <Badge variant="outline" className="text-xs">
                                              {totalInMod}
                                            </Badge>
                                          </div>
                                        </AccordionTrigger>
                                        <AccordionContent className="pt-1 pb-3">
                                          <div className="space-y-3">
                                            {modulo.aulas.map((aula) => (
                                              <div key={aula.id} className="space-y-2">
                                                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                                                  {aula.title}
                                                </p>
                                                <div className="space-y-2">
                                                  {aula.items.map((item) => (
                                                    <TrilhaAnswerRow key={item.question.id} item={item} />
                                                  ))}
                                                </div>
                                              </div>
                                            ))}
                                          </div>
                                        </AccordionContent>
                                      </AccordionItem>
                                    );
                                  })}
                                </Accordion>
                              </AccordionContent>
                            </AccordionItem>
                          );
                        })}
                      </Accordion>
                    )}
                  </TabsContent>
                </Tabs>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Confirmação de limpeza */}
      <AlertDialog open={!!clearingSession} onOpenChange={(open) => !open && setClearingSession(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Limpar todas as respostas?</AlertDialogTitle>
            <AlertDialogDescription>
              Você está prestes a apagar <strong>todas as respostas</strong> do diagnóstico de{" "}
              <strong>{clearingSession?.company?.trading_name || clearingSession?.company?.name}</strong>.
              <br /><br />
              Esta ação é irreversível. O cliente precisará preencher o Insight 360° novamente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={resetDiagnostic.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleClearAnswers}
              disabled={resetDiagnostic.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {resetDiagnostic.isPending ? "Resetando..." : "Sim, resetar tudo"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

interface MultiPart {
  key: string;
  label: string;
  question: string;
  answer?: string;
}

function TrilhaAnswerRow({ item }: { item: TrilhaAnsweredItem }) {
  const { question, value } = item;
  const config = question.config ?? {};
  const isMulti = question.input_type === "textarea_multi";
  const parts = (config.parts ?? []) as MultiPart[];
  const gabarito = typeof config.answer === "string" ? config.answer : "";
  const hasGabarito = isMulti
    ? parts.some((p) => p.answer && p.answer !== "")
    : gabarito !== "";

  const mc = getMCInfo({ input_type: question.input_type, text: question.text, config });
  const correctness = isAnswerCorrect(
    { input_type: question.input_type, text: question.text, config },
    value,
  );
  const isCorrect = correctness === true;
  const isIncorrect = correctness === false;

  const stem = stripTrilhaEmojis(mc.isMC ? (parseMCFromText(question.text)?.stem ?? question.text) : question.text);

  return (
    <div className="p-3 rounded-lg bg-background border">
      <div className="flex items-start justify-between gap-2 mb-2">
        <p className="text-sm font-medium">{stem}</p>
        {isCorrect && (
          <Badge className="bg-green-100 text-green-800 border border-green-300 hover:bg-green-100 gap-1 shrink-0">
            <CheckCircle2 className="w-3 h-3" />
            Correta
          </Badge>
        )}
        {isIncorrect && (
          <Badge className="bg-red-100 text-red-800 border border-red-300 hover:bg-red-100 gap-1 shrink-0">
            <XCircle className="w-3 h-3" />
            Incorreta
          </Badge>
        )}
      </div>

      {isMulti ? (
        <div className="space-y-3">
          {parts.map((part) => {
            const partVal = (value && typeof value === "object" ? value[part.key] : "") ?? "";
            return (
              <div key={part.key} className="space-y-1.5">
                <p className="text-xs font-medium">
                  <span className="font-semibold">{part.label}</span>{" "}
                  {stripTrilhaEmojis(part.question)}
                </p>
                <div className="p-2 rounded bg-muted/50 text-sm whitespace-pre-wrap break-words">
                  {partVal || <span className="text-muted-foreground italic">Sem resposta</span>}
                </div>
                {part.answer && part.answer !== "" && (
                  <div className="flex items-start gap-2 rounded-md bg-emerald-50 border border-emerald-200 px-2.5 py-2">
                    <BookOpenCheck className="w-3.5 h-3.5 text-emerald-700 mt-0.5 shrink-0" />
                    <div>
                      <p className="text-[11px] font-medium text-emerald-700 mb-0.5">
                        Gabarito ({part.label})
                      </p>
                      <p className="text-sm text-foreground">{part.answer}</p>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : mc.isMC && mc.correct != null ? (
        <>
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground mb-1">
            Resposta do cliente
          </p>
          <div
            className={`p-2 rounded text-sm whitespace-pre-wrap break-words border flex items-start gap-2 ${
              isCorrect
                ? "bg-green-50 border-green-300"
                : isIncorrect
                  ? "bg-red-50 border-red-300"
                  : "bg-muted/50 border-transparent"
            }`}
          >
            {isCorrect && <CheckCircle2 className="w-4 h-4 text-green-700 mt-0.5 shrink-0" />}
            {isIncorrect && <XCircle className="w-4 h-4 text-red-700 mt-0.5 shrink-0" />}
            <span className="flex-1">
              {value == null || value === "" ? (
                <span className="text-muted-foreground italic">Sem resposta</span>
              ) : (
                formatTrilhaValue(value, question.input_type, config)
              )}
            </span>
          </div>
          <div
            className={`mt-2 flex items-start gap-2 rounded-md px-2.5 py-2 border ${
              isCorrect ? "bg-emerald-50 border-emerald-200" : "bg-emerald-50 border-emerald-200"
            }`}
          >
            <BookOpenCheck className="w-3.5 h-3.5 text-emerald-700 mt-0.5 shrink-0" />
            <div>
              <p className="text-[11px] font-medium text-emerald-700 mb-0.5">Resposta correta</p>
              <p className="text-sm text-foreground">{mc.correct}</p>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="p-2 rounded bg-muted/50 text-sm whitespace-pre-wrap break-words">
            {formatTrilhaValue(value, question.input_type, config) ||
              <span className="text-muted-foreground italic">Sem resposta</span>}
          </div>
          {hasGabarito ? (
            <div className="mt-2 flex items-start gap-2 rounded-md bg-emerald-50 border border-emerald-200 px-2.5 py-2">
              <BookOpenCheck className="w-3.5 h-3.5 text-emerald-700 mt-0.5 shrink-0" />
              <div>
                <p className="text-[11px] font-medium text-emerald-700 mb-0.5">Gabarito</p>
                <p className="text-sm text-foreground">{gabarito}</p>
              </div>
            </div>
          ) : (
            <p className="mt-2 text-xs italic text-muted-foreground">
              Sem gabarito (auto-reflexão)
            </p>
          )}
        </>
      )}
    </div>
  );
}
