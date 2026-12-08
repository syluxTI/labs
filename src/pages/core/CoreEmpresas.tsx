import { useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Building2, Eye, FileWarning, Search, Users } from "lucide-react";
import { useAuthContext } from "@/contexts/AuthContext";
import {
  useCoreEmpresas,
  type EmpresaSummary,
} from "@/hooks/core/useCoreEmpresas";
import { useConsultantSpecialties } from "@/hooks/useConsultantSpecialties";
import { pilaresDeEspecialidades } from "@/lib/consultant-specialties";
import {
  computeConsultantAttention,
  DOC_PILAR_LABELS,
  type ConsultantAttention,
} from "@/lib/core-consultant-attention";
import {
  FASE_BG_COLORS,
  FASE_LABELS,
  PILAR_LABELS,
  type Fase,
} from "@/lib/core-methodology";
import { cn } from "@/lib/utils";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { CoreEmptyState } from "@/components/core/ui/CorePanel";
import { Chip } from "@/components/core/ui/dense";

/** Cabeçalho das duas variantes (admin sem abas; CS/consultor com abas). */
function EmpresasHeader({ description }: { description: string }) {
  return (
    <CorePageHeader
      eyebrow="Gestão"
      eyebrowIcon={Building2}
      title="Empresas"
      description={description}
    />
  );
}

/** Rótulo das colunas: micro-label, como no resto do CORE. */
const TH = "h-10 whitespace-nowrap text-[11px] font-semibold uppercase tracking-[0.12em]";

/**
 * Lista de empresas do CORE.
 *
 * Filtros por role:
 *   - CS: vê 2 tabs ("Minhas" — `engagements.cs_user_id = me`, default — e
 *     "Todas as empresas" — todas).
 *   - Consultor: 2 tabs — "Minhas" filtra por especialidade × pilar do
 *     ciclo + docs pendentes de revisão (BRL-208).
 *   - Admin/director: sem tabs; sempre vê todas.
 */
export default function CoreEmpresas() {
  const navigate = useNavigate();
  const { user, isStaff, isCS, isConsultant } = useAuthContext();
  const { data: items = [], isLoading } = useCoreEmpresas();
  const { data: specialties = [], isLoading: specialtiesLoading } =
    useConsultantSpecialties(user?.id, { enabled: isConsultant });
  const [search, setSearch] = useState("");

  const mineItems = useMemo(() => {
    if (!user?.id) return [];
    return items.filter((it) => it.staff_user_ids.includes(user.id));
  }, [items, user?.id]);

  // Consultor: empresa → motivo (pilar priorizado / docs pendentes do
  // meu pilar). Só entra no map quando isMine.
  const attentionByCompany = useMemo(() => {
    const map = new Map<string, ConsultantAttention>();
    if (!isConsultant || specialties.length === 0) return map;
    const pilares = pilaresDeEspecialidades(specialties);
    for (const it of items) {
      const attention = computeConsultantAttention({
        pilares,
        pilarPrincipal: it.pilar_principal,
        pilarSecundario: it.pilar_secundario,
        pendingDocCountByPilar: it.pending_docs_by_pilar,
      });
      if (attention.isMine) map.set(it.company_id, attention);
    }
    return map;
  }, [items, specialties, isConsultant]);

  const consultantMineItems = useMemo(
    () => items.filter((it) => attentionByCompany.has(it.company_id)),
    [items, attentionByCompany],
  );

  if (!isStaff) {
    return <Navigate to="/core" replace />;
  }

  if (isLoading || (isConsultant && specialtiesLoading)) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-16 w-72" />
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  // Admin/director: sem tabs, vê só "Todas as empresas".
  if (!isCS && !isConsultant) {
    return (
      <div className="space-y-6">
        <EmpresasHeader description="Todos os clientes do CORE." />
        <EmpresasView
          list={items}
          search={search}
          setSearch={setSearch}
          onOpen={(id) => navigate(`/core/empresas/${id}`)}
          emptyHint="Nenhuma empresa cadastrada no CORE."
        />
      </div>
    );
  }

  const meuList = isCS ? mineItems : consultantMineItems;
  const meuEmptyHint = isCS
    ? "Você ainda não é CS responsável por nenhuma empresa no CORE."
    : isConsultant && specialties.length === 0
      ? "Você ainda não tem especialidades de pilar cadastradas — peça a um admin para configurar."
      : "Nenhuma empresa precisa da sua atenção agora — empresas aparecem aqui quando têm documentos do seu pilar aguardando revisão ou o pilar priorizado do ciclo é uma especialidade sua.";

  return (
    <div className="space-y-6">
      <EmpresasHeader description="Clientes do CORE — sua carteira e a da equipe." />

      <Tabs defaultValue="minhas">
        {/* No mobile as abas dividem a largura e encurtam o rótulo — o par
            completo com os contadores não cabia em 390px. */}
        <TabsList className="w-full sm:w-auto">
          <TabsTrigger value="minhas" className="flex-1 gap-2 sm:flex-none">
            <span className="sm:hidden">Minhas</span>
            <span className="hidden sm:inline">Minhas empresas</span>
            <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
              {meuList.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="equipe" className="flex-1 gap-2 sm:flex-none">
            <Users className="hidden h-3.5 w-3.5 sm:block" />
            <span className="sm:hidden">Todas</span>
            <span className="hidden sm:inline">Todas as empresas</span>
            <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
              {items.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="minhas" className="mt-4 space-y-4">
          <EmpresasView
            list={meuList}
            search={search}
            setSearch={setSearch}
            onOpen={(id) => navigate(`/core/empresas/${id}`)}
            emptyHint={meuEmptyHint}
            attentionByCompany={isConsultant ? attentionByCompany : undefined}
          />
        </TabsContent>

        <TabsContent value="equipe" className="mt-4 space-y-4">
          <EmpresasView
            list={items}
            search={search}
            setSearch={setSearch}
            onOpen={(id) => navigate(`/core/empresas/${id}`)}
            emptyHint="Nenhuma empresa cadastrada no CORE."
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

interface EmpresasViewProps {
  list: EmpresaSummary[];
  search: string;
  setSearch: (s: string) => void;
  onOpen: (companyId: string) => void;
  emptyHint: string;
  /** Aba "Minhas" do consultor: motivo pelo qual cada empresa está aqui
   * (badges de pilar/docs pendentes na coluna de fase). */
  attentionByCompany?: Map<string, ConsultantAttention>;
}

function EmpresasView({
  list,
  search,
  setSearch,
  onOpen,
  emptyHint,
  attentionByCompany,
}: EmpresasViewProps) {
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (it) =>
        (it.company_name ?? "").toLowerCase().includes(q) ||
        (it.company_trading_name ?? "").toLowerCase().includes(q) ||
        (it.company_cnpj ?? "").toLowerCase().includes(q),
    );
  }, [list, search]);

  return (
    <>
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Buscar por nome, nome fantasia ou CNPJ..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-10"
        />
      </div>

      {filtered.length === 0 ? (
        <CoreEmptyState icon={Building2} title="Nenhuma empresa encontrada">
          {search ? "Tente outro termo de busca" : emptyHint}
        </CoreEmptyState>
      ) : (
        <section className="overflow-hidden rounded-xl border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className={TH}>Empresa</TableHead>
                <TableHead className={TH}>CNPJ</TableHead>
                <TableHead className={TH}>Segmento</TableHead>
                <TableHead className={TH}>Fase atual</TableHead>
                <TableHead className={TH}>Acompanhamentos</TableHead>
                <TableHead className={cn(TH, "text-right")}>Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((it) => {
                const fase = it.current_fase;
                const displayName =
                  it.company_trading_name || it.company_name || "(sem nome)";
                const attention = attentionByCompany?.get(it.company_id);
                return (
                  <TableRow
                    key={it.company_id}
                    onClick={() => onOpen(it.company_id)}
                    className="cursor-pointer"
                  >
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Avatar className="h-9 w-9 shrink-0">
                          <AvatarImage
                            src={it.company_logo_url ?? undefined}
                          />
                          <AvatarFallback className="text-xs font-semibold">
                            {(it.company_name ?? "??")
                              .substring(0, 2)
                              .toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="font-medium">{displayName}</p>
                          {it.company_name &&
                          it.company_trading_name &&
                          it.company_name !== it.company_trading_name ? (
                            <p className="text-sm text-muted-foreground truncate">
                              {it.company_name}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-mono text-sm tabular-nums">
                      {it.company_cnpj || "-"}
                    </TableCell>
                    <TableCell>{it.company_segment || "-"}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-xs">
                          <span
                            aria-hidden
                            className={cn(
                              "h-2 w-2 shrink-0 rounded-full",
                              fase ? FASE_BG_COLORS[fase as Fase] : "bg-muted-foreground/40",
                            )}
                          />
                          {fase ? FASE_LABELS[fase as Fase] : "Sem ciclo"}
                        </span>
                        {(attention?.reasons ?? [])
                          .filter((r) => r.kind === "pilar")
                          .map((r) =>
                            r.kind === "pilar" ? (
                              <span
                                key={`${r.pilar}-${r.which}`}
                                title={`Pilar ${r.which === "principal" ? "principal" : "secundário"} do ciclo`}
                              >
                                <Chip tone="yellow">{PILAR_LABELS[r.pilar]}</Chip>
                              </span>
                            ) : null,
                          )}
                        {(attention?.reasons ?? [])
                          .filter((r) => r.kind === "docs")
                          .map((r) =>
                            r.kind === "docs" ? (
                              <span
                                key={`docs-${r.pilar}`}
                                title="Documentos frios do seu pilar aguardando sua revisão — o pilar do ciclo ainda pode não estar decidido"
                              >
                                <Chip tone="amber">
                                  <FileWarning className="h-3 w-3" />
                                  {r.count} {r.count === 1 ? "doc" : "docs"} de{" "}
                                  {DOC_PILAR_LABELS[r.pilar]} p/ revisar
                                </Chip>
                              </span>
                            ) : null,
                          )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="rounded-md text-[10px] tabular-nums">
                        {it.total_engagements}
                        {it.active_engagement_status
                          ? ` · ${it.active_engagement_status}`
                          : ""}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpen(it.company_id);
                        }}
                        title="Ver detalhes"
                      >
                        <Eye className="w-4 h-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </section>
      )}
    </>
  );
}
