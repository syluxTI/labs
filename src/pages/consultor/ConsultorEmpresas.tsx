import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Building2, Search, Filter, ChevronRight, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useConsultorData, type ConsultorCompany } from "@/hooks/useConsultorData";
import { useKrPendingValidations } from "@/hooks/useKrPendingValidations";
import { useAuthContext } from "@/contexts/AuthContext";
import { useState, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { cn } from "@/lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import ConsultorCarteiras from "./ConsultorCarteiras";

import {
  JOURNEY_STATUS_LABELS,
  JOURNEY_STATUS_COLORS,
} from "@/lib/journey-status";

const statusLabels = JOURNEY_STATUS_LABELS as Record<string, string>;
const statusColors = JOURNEY_STATUS_COLORS as Record<string, string>;

function formatDate(dateStr: string) {
  const [y, m, d] = dateStr.split("-");
  return `${d}/${m}/${y}`;
}

function formatTime(timeStr: string) {
  return timeStr.slice(0, 5);
}

function npsDotClass(score: number) {
  if (score >= 9) return "bg-emerald-500";
  if (score >= 7) return "bg-blue-500";
  return "bg-red-500";
}

export default function ConsultorEmpresas() {
  const { isCS } = useAuthContext();
  const { companies, isLoading } = useConsultorData();
  const { data: pendingValidations } = useKrPendingValidations();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");

  const filteredCompanies = useMemo(() => {
    const filtered = companies.filter((item) => {
      const q = search.toLowerCase();
      const matchesSearch =
        item.company.name.toLowerCase().includes(q) ||
        item.company.trading_name?.toLowerCase().includes(q);

      const matchesStatus =
        statusFilter === "all" || item.company.journey_status === statusFilter;

      return matchesSearch && matchesStatus;
    });

    return filtered.sort((a, b) => {
      const dateA = a.lastSession?.session_date || a.nextSession?.session_date || null;
      const dateB = b.lastSession?.session_date || b.nextSession?.session_date || null;
      if (dateA && dateB) {
        const cmp = dateB.localeCompare(dateA);
        if (cmp !== 0) return cmp;
        const timeA = a.lastSession?.start_time || a.nextSession?.start_time || "";
        const timeB = b.lastSession?.start_time || b.nextSession?.start_time || "";
        return timeB.localeCompare(timeA);
      }
      if (dateA) return -1;
      if (dateB) return 1;
      return (a.company.trading_name || a.company.name).localeCompare(
        b.company.trading_name || b.company.name
      );
    });
  }, [companies, search, statusFilter]);

  const handleRowClick = (item: ConsultorCompany) => {
    navigate(`/vanguard/empresa/${item.company_id}`);
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  const defaultTab = searchParams.get("tab") === "equipe" ? "equipe" : "minhas";

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Empresas</h1>
          <p className="text-muted-foreground">
            Diretório de empresas — pesquise e clique em uma linha para ver os detalhes
          </p>
        </div>
      </div>

      <Tabs defaultValue={defaultTab}>
        <TabsList>
          <TabsTrigger value="minhas">Minhas Empresas</TabsTrigger>
          <TabsTrigger value="equipe">Equipe</TabsTrigger>
        </TabsList>

        <TabsContent value="minhas" className="mt-4 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por nome ou nome fantasia..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-[200px]">
                <Filter className="h-4 w-4 mr-2" />
                <SelectValue placeholder="Filtrar status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os status</SelectItem>
                {Object.entries(statusLabels).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {filteredCompanies.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <Building2 className="h-10 w-10 mx-auto mb-3 text-muted-foreground/50" />
                <p className="text-sm text-muted-foreground">
                  {search || statusFilter !== "all"
                    ? "Nenhuma empresa encontrada com os filtros aplicados"
                    : "Nenhuma empresa vinculada"}
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="rounded-lg border bg-card">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead className="w-[34%]">Empresa</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Última</TableHead>
                    <TableHead>Próxima</TableHead>
                    {isCS && <TableHead>NPS</TableHead>}
                    <TableHead className="text-right">Health</TableHead>
                    <TableHead className="w-[40px]" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredCompanies.map((item) => {
                    // Churn = journey_status 'churned' (setado ao clicar em Registrar
                    // Churn). is_active false sozinho NÃO é churn.
                    const isChurned = item.company.journey_status === "churned";
                    return (
                    <TableRow
                      key={item.id}
                      className={cn(
                        "cursor-pointer",
                        isChurned &&
                          "bg-red-500/5 hover:bg-red-500/10 outline outline-2 -outline-offset-1 outline-red-500"
                      )}
                      onClick={() => handleRowClick(item)}
                    >
                      <TableCell className="py-2.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar className="h-8 w-8 shrink-0">
                            <AvatarImage src={item.company.logo_url || undefined} />
                            <AvatarFallback className="text-[11px] font-semibold">
                              {item.company.name.substring(0, 2).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="font-medium text-sm truncate leading-tight">
                                {item.company.trading_name || item.company.name}
                              </span>
                              {!isCS && (pendingValidations?.byCompany[item.company_id] ?? 0) > 0 && (
                                <Badge
                                  className="h-4 px-1.5 text-[10px] gap-1 shrink-0 bg-amber-500/15 text-amber-700 border-amber-500/30"
                                  title="Evidências de KR aguardando validação"
                                >
                                  ⏳ {pendingValidations!.byCompany[item.company_id]} a validar
                                </Badge>
                              )}
                            </div>
                            {item.company.segment && (
                              <div className="text-[11px] text-muted-foreground truncate">
                                {item.company.segment}
                              </div>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="py-2.5">
                        {isChurned ? (
                          <Badge className="bg-red-600 text-white text-[10px] px-1.5 py-0 font-medium gap-1">
                            <AlertTriangle className="w-3 h-3" />
                            Churn
                          </Badge>
                        ) : (
                          <Badge
                            className={cn(
                              "text-white text-[10px] px-1.5 py-0 font-medium",
                              statusColors[item.company.journey_status] || "bg-gray-500"
                            )}
                          >
                            {statusLabels[item.company.journey_status] || item.company.journey_status}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="py-2.5 text-sm tabular-nums">
                        {item.lastSession ? formatDate(item.lastSession.session_date) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="py-2.5 text-sm tabular-nums">
                        {item.nextSession ? (
                          <span>
                            {formatDate(item.nextSession.session_date)}
                            <span className="text-muted-foreground ml-1">
                              {formatTime(item.nextSession.start_time)}
                            </span>
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      {isCS && (
                        <TableCell className="py-2.5">
                          {item.npsScore != null ? (
                            <div className="flex items-center gap-2">
                              <span
                                className={cn(
                                  "w-2 h-2 rounded-full shrink-0",
                                  npsDotClass(item.npsScore)
                                )}
                              />
                              <span className="text-sm tabular-nums">{item.npsScore}</span>
                            </div>
                          ) : (
                            <span className="text-muted-foreground text-sm">—</span>
                          )}
                        </TableCell>
                      )}
                      <TableCell className="py-2.5 text-right text-sm tabular-nums">
                        {item.company.health_score != null ? (
                          <span className="font-semibold">{item.company.health_score}</span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="py-2.5 text-right">
                        <ChevronRight className="h-4 w-4 text-muted-foreground/50 ml-auto" />
                      </TableCell>
                    </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}

          <div className="text-xs text-muted-foreground pl-1">
            {filteredCompanies.length} empresa{filteredCompanies.length !== 1 ? "s" : ""}
          </div>
        </TabsContent>

        <TabsContent value="equipe" className="mt-4">
          <ConsultorCarteiras
            hideHeader
            viewMode="table"
            onCompanyClick={(companyId) => navigate(`/vanguard/empresa/${companyId}`)}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
