import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  MessageSquareHeart,
  TrendingUp,
  Star,
  Users,
  Clock,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { npsFromCounts } from "@/lib/nps";

// Companies whose NPS responses are hidden from the aggregated dashboard.
// Add a regex here to suppress a test/internal company; clear the array to
// show everyone. Regex is matched case-insensitively against trading_name/name.
//   Example: const HIDDEN_COMPANY_PATTERNS = [/tech distribuidora/i];
const HIDDEN_COMPANY_PATTERNS: RegExp[] = [/tech distribuidora/i];

interface NpsSurveyRow {
  id: string;
  company_id: string;
  program_indication: number;
  consultoria: number | null;
  feedback: string | null;
  survey_type: string;
  created_at: string;
}

function NpsCategory({ score }: { score: number }) {
  if (score >= 9)
    return (
      <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">
        Promotor
      </Badge>
    );
  if (score >= 7)
    return (
      <Badge className="bg-blue-100 text-blue-700 hover:bg-blue-100">
        Neutro
      </Badge>
    );
  return (
    <Badge className="bg-red-100 text-red-700 hover:bg-red-100">
      Detrator
    </Badge>
  );
}

// ─── NPS Section (reusable for each tab) ────────────────────────────

function NpsSectionContent({
  surveys,
  companyMap,
  totalCompanies,
  isLoading,
  emptyMessage,
}: {
  surveys: NpsSurveyRow[];
  companyMap: Record<string, string>;
  totalCompanies: number;
  isLoading: boolean;
  emptyMessage: string;
}) {
  const summary = useMemo(() => {
    const responded = surveys.length;
    const promoters = surveys.filter((s) => s.program_indication >= 9).length;
    const neutrals = surveys.filter(
      (s) => s.program_indication >= 7 && s.program_indication < 9
    ).length;
    const detractors = surveys.filter((s) => s.program_indication < 7).length;
    const npsScore = npsFromCounts(promoters, detractors, responded) ?? 0;
    const avgSatisfaction =
      responded > 0
        ? (
            surveys.reduce((sum, s) => sum + (s.consultoria ?? 0), 0) / responded
          ).toFixed(1)
        : "–";
    const pending = Math.max(0, totalCompanies - responded);

    return {
      npsScore,
      avgSatisfaction,
      responded,
      pending,
      promoters,
      neutrals,
      detractors,
    };
  }, [surveys, totalCompanies]);

  const total = summary.promoters + summary.neutrals + summary.detractors;
  const pctPromoters = total > 0 ? (summary.promoters / total) * 100 : 0;
  const pctNeutrals = total > 0 ? (summary.neutrals / total) * 100 : 0;
  const pctDetractors = total > 0 ? (summary.detractors / total) * 100 : 0;

  const scoreColor =
    summary.npsScore >= 50
      ? "text-emerald-600"
      : summary.npsScore >= 0
        ? "text-blue-600"
        : "text-red-600";

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (surveys.length === 0) {
    return (
      <div className="text-center py-16 text-muted-foreground">
        <MessageSquareHeart className="w-12 h-12 mx-auto mb-3 opacity-30" />
        <p className="text-base">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Indicação do Programa
            </CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className={cn("text-3xl font-bold", scoreColor)}>
              {summary.responded > 0 ? summary.npsScore : "–"}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {summary.promoters}P · {summary.neutrals}N · {summary.detractors}D
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Consultoria
            </CardTitle>
            <Star className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{summary.avgSatisfaction}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Escala de 0 a 10
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Respondidos
            </CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{summary.responded}</div>
            <p className="text-xs text-muted-foreground mt-1">
              {totalCompanies > 0
                ? `${Math.round((summary.responded / totalCompanies) * 100)}% das empresas`
                : "empresas"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Pendentes
            </CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{summary.pending}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Aguardando resposta
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Distribution Bar */}
      {total > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">Distribuição</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex w-full h-6 rounded-full overflow-hidden">
              {pctPromoters > 0 && (
                <div
                  className="bg-emerald-500 transition-all"
                  style={{ width: `${pctPromoters}%` }}
                />
              )}
              {pctNeutrals > 0 && (
                <div
                  className="bg-blue-500 transition-all"
                  style={{ width: `${pctNeutrals}%` }}
                />
              )}
              {pctDetractors > 0 && (
                <div
                  className="bg-red-500 transition-all"
                  style={{ width: `${pctDetractors}%` }}
                />
              )}
            </div>
            <div className="flex justify-between mt-2 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                Promotores {Math.round(pctPromoters)}%
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                Neutros {Math.round(pctNeutrals)}%
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
                Detratores {Math.round(pctDetractors)}%
              </span>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Respostas</CardTitle>
          <CardDescription>
            Todas as pesquisas NPS respondidas
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Empresa</TableHead>
                <TableHead className="text-center">Indicação do Programa</TableHead>
                <TableHead className="text-center">Consultoria</TableHead>
                <TableHead>Categoria</TableHead>
                <TableHead>Feedback</TableHead>
                <TableHead className="text-right">Data</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {surveys.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">
                    {companyMap[row.company_id] || "–"}
                  </TableCell>
                  <TableCell className="text-center font-semibold">
                    {row.program_indication}
                  </TableCell>
                  <TableCell className="text-center">
                    {row.consultoria ?? "–"}
                  </TableCell>
                  <TableCell>
                    <NpsCategory score={row.program_indication} />
                  </TableCell>
                  <TableCell className="max-w-[300px] text-muted-foreground text-sm">
                    {row.feedback || "–"}
                  </TableCell>
                  <TableCell className="text-right text-sm text-muted-foreground whitespace-nowrap">
                    {format(new Date(row.created_at), "dd/MM/yyyy", {
                      locale: ptBR,
                    })}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

// ─── Tab definitions ────────────────────────────────────────────────

const NPS_TABS = [
  { key: "consulting", label: "Devolutiva" },
  { key: "okr_1", label: "KR 1" },
  { key: "okr_2", label: "KR 2" },
  { key: "okr_3", label: "KR 3" },
  { key: "okr_4", label: "KR 4" },
  { key: "okr_5", label: "KR 5" },
  { key: "reuniao_final", label: "Reunião Final" },
] as const;

// ─── Main Component ─────────────────────────────────────────────────

export default function AdminNps() {
  const [activeTab, setActiveTab] = useState<string>("consulting");

  // Fetch all NPS surveys
  const { data: npsData, isLoading: npsLoading } = useQuery({
    queryKey: ["admin-nps-all"],
    queryFn: async () => {
      const { data, error } = await supabase
        .schema('vanguard')
        .from("nps_surveys" as any)
        .select("id, company_id, program_indication, consultoria, feedback, survey_type, created_at")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as NpsSurveyRow[];
    },
  });

  // Fetch company names
  const companyIds = useMemo(
    () => [...new Set((npsData || []).map((s) => s.company_id))],
    [npsData]
  );

  const { data: companyMap = {} } = useQuery({
    queryKey: ["nps-company-names", companyIds],
    queryFn: async () => {
      if (companyIds.length === 0) return {};
      const { data } = await supabase
        .from("companies")
        .select("id, name, trading_name")
        .in("id", companyIds);
      const map: Record<string, string> = {};
      (data || []).forEach((c) => {
        map[c.id] = c.trading_name || c.name;
      });
      return map;
    },
    enabled: companyIds.length > 0,
  });

  // Total active companies for pending count
  const { data: totalCompanies = 0 } = useQuery({
    queryKey: ["nps-total-companies"],
    queryFn: async () => {
      const { count } = await supabase
        .from("companies")
        .select("*", { count: "exact", head: true })
        .eq("is_active", true);
      return count || 0;
    },
  });

  // IDs of test/internal companies to hide from NPS results.
  // See HIDDEN_COMPANY_PATTERNS at top of file to control what's filtered.
  const excludedCompanyIds = useMemo(() => {
    const ids = new Set<string>();
    if (HIDDEN_COMPANY_PATTERNS.length === 0) return ids;
    for (const [id, name] of Object.entries(companyMap)) {
      if (HIDDEN_COMPANY_PATTERNS.some((re) => re.test(name))) ids.add(id);
    }
    return ids;
  }, [companyMap]);

  // Filter surveys by active tab and exclude test accounts
  const filteredSurveys = useMemo(
    () =>
      (npsData || []).filter(
        (s) => s.survey_type === activeTab && !excludedCompanyIds.has(s.company_id),
      ),
    [npsData, activeTab, excludedCompanyIds],
  );

  const emptyMessages: Record<string, string> = {
    consulting: "Nenhuma pesquisa NPS de Devolutiva respondida ainda",
    okr_1: "Nenhuma pesquisa NPS de KR 1 respondida ainda",
    okr_2: "Nenhuma pesquisa NPS de KR 2 respondida ainda",
    okr_3: "Nenhuma pesquisa NPS de KR 3 respondida ainda",
    okr_4: "Nenhuma pesquisa NPS de KR 4 respondida ainda",
    okr_5: "Nenhuma pesquisa NPS de KR 5 respondida ainda",
    reuniao_final: "Nenhuma pesquisa NPS de Reunião Final respondida ainda",
  };

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Pesquisas NPS</h1>
        <p className="text-muted-foreground">
          Acompanhamento de satisfação dos clientes
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 p-1 rounded-lg bg-muted/50 overflow-x-auto">
        {NPS_TABS.map((tab) => {
          const count = (npsData || []).filter((s) => s.survey_type === tab.key && !excludedCompanyIds.has(s.company_id)).length;
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={cn(
                "px-4 py-2 rounded-md text-sm font-medium transition-all whitespace-nowrap flex items-center gap-2",
                activeTab === tab.key
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground hover:bg-background/50"
              )}
            >
              {tab.label}
              {count > 0 && (
                <span className={cn(
                  "text-xs px-1.5 py-0.5 rounded-full",
                  activeTab === tab.key
                    ? "bg-[#93000E]/10 text-[#93000E]"
                    : "bg-muted text-muted-foreground"
                )}>
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Active Tab Content */}
      <NpsSectionContent
        surveys={filteredSurveys}
        companyMap={companyMap}
        totalCompanies={totalCompanies}
        isLoading={npsLoading}
        emptyMessage={emptyMessages[activeTab] || "Nenhuma pesquisa NPS respondida ainda"}
      />
    </div>
  );
}
