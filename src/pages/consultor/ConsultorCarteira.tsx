import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Building2,
  Search,
  Activity,
  Filter,
  CalendarDays,
  CalendarCheck,
  User,
  Loader2,
  FileText,
  ClipboardList,
  CheckCircle2,
  TrendingUp,
  SmilePlus,
  AlertCircle,
  Users,
} from "lucide-react";
import { useConsultorData, type ConsultorCompany, type CompanyContact } from "@/hooks/useConsultorData";
import { useAuthContext } from "@/contexts/AuthContext";
import { useState, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import CarteiraClientePanel from "./CarteiraClientePanel";
import ConsultorCarteiras from "./ConsultorCarteiras";

import {
  getStatusLabel,
  getStatusColor,
  getStatusBorderColor,
  JOURNEY_STATUS_LABELS,
  JOURNEY_STATUS_COLORS,
  JOURNEY_STATUS_BORDER_COLORS,
  JOURNEY_PHASE_GROUPINGS,
} from "@/lib/journey-status";
import { npsFromCounts } from "@/lib/nps";

const statusLabels = JOURNEY_STATUS_LABELS as Record<string, string>;
const statusColors = JOURNEY_STATUS_COLORS as Record<string, string>;
const borderColors = JOURNEY_STATUS_BORDER_COLORS as Record<string, string>;

function formatDate(dateStr: string) {
  const [y, m, d] = dateStr.split("-");
  return `${d}/${m}/${y}`;
}

function formatTime(timeStr: string) {
  return timeStr.slice(0, 5); // "14:00:00" → "14:00"
}

function getNpsCategory(score: number) {
  if (score >= 9) return { label: "Promotor", className: "bg-emerald-100 text-emerald-700" };
  if (score >= 7) return { label: "Neutro", className: "bg-blue-100 text-blue-700" };
  return { label: "Detrator", className: "bg-red-100 text-red-700" };
}

export default function ConsultorCarteira() {
  const { isCS } = useAuthContext();
  const { companies, contactsMap, isLoading } = useConsultorData();
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [selectedCompany, setSelectedCompany] = useState<ConsultorCompany | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);

  const filteredCompanies = useMemo(() => {
    const filtered = companies.filter((item) => {
      const q = search.toLowerCase();
      const matchesSearch =
        item.company.name.toLowerCase().includes(q) ||
        item.company.trading_name?.toLowerCase().includes(q);

      // "Devolutiva — Pendente Aprovação" não é um journey_status real (nada o
      // atribui — é placeholder). O estado "devolutiva gerada, aguardando
      // aprovação do consultor" vive em consulting_sessions.ai_report_status
      // ('draft'), exposto aqui como item.devolutivaStatus.
      const matchesStatus =
        statusFilter === "all"
          ? true
          : statusFilter === "devolutiva_pending_approval"
            ? item.devolutivaStatus === "draft" ||
              item.company.journey_status === "devolutiva_pending_approval"
            : item.company.journey_status === statusFilter;

      return matchesSearch && matchesStatus;
    });

    // Sort by Última date, newest first. Fall back to Próxima if no Última exists.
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

  const npsSummary = useMemo(() => {
    if (!isCS) return null;
    let promoters = 0, neutrals = 0, detractors = 0, satSum = 0, satCount = 0;
    for (const c of companies) {
      if (c.npsScore != null) {
        if (c.npsScore >= 9) promoters++;
        else if (c.npsScore >= 7) neutrals++;
        else detractors++;
      }
      if (c.satisfactionScore != null) {
        satSum += c.satisfactionScore;
        satCount++;
      }
    }
    const responded = promoters + neutrals + detractors;
    const pending = companies.length - responded;
    const npsScore = npsFromCounts(promoters, detractors, responded);
    const avgSat = satCount > 0 ? (satSum / satCount).toFixed(1) : null;
    return { npsScore, promoters, neutrals, detractors, responded, pending, avgSat };
  }, [companies, isCS]);

  const handleCardClick = (item: ConsultorCompany) => {
    setSelectedCompany(item);
    setPanelOpen(true);
  };

  const selectedContact = selectedCompany
    ? contactsMap.get(selectedCompany.company_id) || null
    : null;

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Skeleton key={i} className="h-52" />
          ))}
        </div>
      </div>
    );
  }

  const defaultTab = searchParams.get("tab") === "equipe" ? "equipe" : "minha-carteira";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Carteira</h1>
        <p className="text-muted-foreground">
          {companies.length} empresa{companies.length !== 1 ? "s" : ""} sob sua responsabilidade
        </p>
      </div>

      <Tabs defaultValue={defaultTab}>
        <TabsList>
          <TabsTrigger value="minha-carteira">Minha Carteira</TabsTrigger>
          <TabsTrigger value="equipe">Equipe</TabsTrigger>
        </TabsList>

        <TabsContent value="minha-carteira" className="mt-4 space-y-6">

      {/* Filtros */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar empresa..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[240px]">
            <Filter className="h-4 w-4 mr-2" />
            <SelectValue placeholder="Filtrar status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos os status</SelectItem>
            {JOURNEY_PHASE_GROUPINGS.map((phase) => (
              <SelectGroup key={phase.key}>
                <SelectLabel className="flex items-center gap-2">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: phase.color }}
                  />
                  {phase.label}
                </SelectLabel>
                {phase.statuses.map((value) => (
                  <SelectItem key={value} value={value}>
                    {statusLabels[value] || value}
                  </SelectItem>
                ))}
              </SelectGroup>
            ))}
          </SelectContent>
        </Select>
      </div>


      {/* Lista de Empresas */}
      {filteredCompanies.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Building2 className="h-12 w-12 mx-auto mb-4 text-muted-foreground opacity-50" />
            <p className="text-muted-foreground">
              {search || statusFilter !== "all"
                ? "Nenhuma empresa encontrada com os filtros aplicados"
                : "Nenhuma empresa vinculada à sua carteira"}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredCompanies.map((item) => {
            const contact = contactsMap.get(item.company_id);
            // Devolutiva gerada mas não aprovada (draft) não avança o
            // journey_status, então o badge reflete o estado de aprovação do
            // relatório em vez do journey_status — alinhado com o filtro.
            const effectiveStatus =
              item.devolutivaStatus === "draft"
                ? "devolutiva_pending_approval"
                : item.company.journey_status;
            return (
              <Card
                key={item.id}
                className={`hover:shadow-md transition-all cursor-pointer border-l-4 ${borderColors[effectiveStatus] || "border-l-gray-500"}`}
                onClick={() => handleCardClick(item)}
              >
                <CardContent className="pt-5 pb-4">
                  {/* Header */}
                  <div className="flex items-start gap-3">
                    <Avatar className="h-11 w-11 shrink-0">
                      <AvatarImage src={item.company.logo_url || undefined} />
                      <AvatarFallback className="text-sm font-semibold">
                        {item.company.name.substring(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-sm truncate leading-tight">
                        {item.company.trading_name || item.company.name}
                      </h3>
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        <Badge
                          className={`text-white text-[10px] px-1.5 py-0 ${statusColors[effectiveStatus] || "bg-gray-500"}`}
                        >
                          {statusLabels[effectiveStatus] || effectiveStatus}
                        </Badge>
                        {item.company.segment && (
                          <span className="text-[11px] text-muted-foreground truncate">
                            {item.company.segment}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {isCS && (
                        item.npsScore != null ? (
                          <Badge className={`text-[10px] px-1.5 py-0 ${getNpsCategory(item.npsScore).className}`}>
                            {getNpsCategory(item.npsScore).label}
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-muted-foreground">
                            Sem NPS
                          </Badge>
                        )
                      )}
                      {item.company.health_score != null && (
                        <div className="flex flex-col items-center">
                          <span className="text-lg font-bold leading-none">{item.company.health_score}</span>
                          <span className="text-[10px] text-muted-foreground">score</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Sessions */}
                  <div className="mt-3 pt-3 border-t space-y-1.5 text-xs">
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <CalendarDays className="h-3 w-3 shrink-0" />
                      <span>Próxima</span>
                      <span className="ml-auto font-medium text-foreground">
                        {item.nextSession
                          ? `${formatDate(item.nextSession.session_date)} ${formatTime(item.nextSession.start_time)}`
                          : "\u2014"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <CalendarCheck className="h-3 w-3 shrink-0" />
                      <span>Última</span>
                      <span className="ml-auto font-medium text-foreground">
                        {item.lastSession ? formatDate(item.lastSession.session_date) : "\u2014"}
                      </span>
                    </div>
                    {contact && (
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <User className="h-3 w-3 shrink-0" />
                        <span className="truncate">{contact.name}</span>
                      </div>
                    )}
                  </div>

                  {/* Status indicators */}
                  {item.devolutivaStatus && (
                    <div className="mt-3 pt-2 border-t">
                      {item.devolutivaStatus === "pending" && (
                        <div className="flex items-center gap-1.5 text-amber-600">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          <span className="text-[11px] font-medium">Gerando devolutiva...</span>
                        </div>
                      )}
                      {item.devolutivaStatus === "draft" && (
                        <div className="flex items-center gap-1.5 text-amber-600">
                          <FileText className="h-3 w-3" />
                          <span className="text-[11px] font-medium">Devolutiva pendente</span>
                        </div>
                      )}
                      {item.devolutivaStatus === "approved" && (
                        <div className="flex items-center gap-1.5 text-emerald-600">
                          <CheckCircle2 className="h-3 w-3" />
                          <span className="text-[11px] font-medium">Devolutiva aprovada</span>
                        </div>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Side panel */}
      <CarteiraClientePanel
        open={panelOpen}
        onOpenChange={setPanelOpen}
        company={selectedCompany}
        contact={selectedContact}
        readOnly={isCS}
      />

        </TabsContent>

        <TabsContent value="equipe" className="mt-4">
          <ConsultorCarteiras hideHeader />
        </TabsContent>
      </Tabs>
    </div>
  );
}
