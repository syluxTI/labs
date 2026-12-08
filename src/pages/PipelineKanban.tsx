import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useConsultorData } from "@/hooks/useConsultorData";
import { useAuthContext } from "@/contexts/AuthContext";
import { CompanyKanbanBoard, type KanbanCompany } from "@/components/shared/CompanyKanbanBoard";
import { AdminCarteiraClientePanel } from "@/components/admin/AdminCarteiraClientePanel";
import CarteiraClientePanel from "@/pages/consultor/CarteiraClientePanel";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Download, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { baixarPlanilhaDoPipeline } from "@/lib/vanguard-pipeline-planilha";
import type { ConsultorCompany, CompanyContact } from "@/hooks/useConsultorData";

export default function PipelineKanban() {
  const { isAdmin, isCS, isConsultant } = useAuthContext();
  const hasWallet = !isAdmin;

  const { companies: walletRaw, contactsMap, isLoading: walletLoading } = useConsultorData();

  const [selectedCompany, setSelectedCompany] = useState<ConsultorCompany | null>(null);
  const [selectedContact, setSelectedContact] = useState<CompanyContact | null>(null);
  const [consultorPanelOpen, setConsultorPanelOpen] = useState(false);
  const [adminPanelCompanyId, setAdminPanelCompanyId] = useState<string | null>(null);

  // Pipeline defaults to all companies for every role.
  const [showAll, setShowAll] = useState(true);
  const [search, setSearch] = useState("");
  const [exportando, setExportando] = useState(false);

  // ── All companies query (shared across roles) ──────────────────
  const { data: allCompanies = [], isLoading: allLoading } = useQuery({
    queryKey: ["pipeline-vanguard-companies"],
    queryFn: async () => {
      const { data: entitlements, error: entitlementsError } = (await (supabase as any)
        .schema("shared")
        .from("company_entitlements")
        .select("company_id")
        .eq("product", "vanguard")
        .in("status", ["active", "trialing"])) as {
        data: Array<{ company_id: string }> | null;
        error: { message: string } | null;
      };
      if (entitlementsError) throw entitlementsError;

      const vanguardIds = Array.from(new Set((entitlements || []).map((e) => e.company_id)));
      if (vanguardIds.length === 0) return [];

      const { data, error } = await supabase
        .from("companies")
        .select("id, name, trading_name, journey_status, health_score, segment, logo_url, updated_at, is_active")
        .in("id", vanguardIds)
        .order("name");
      if (error) throw error;

      const companyIds = (data || []).map((c) => c.id);
      const [sessionsRes, lastLoginsRes, contactsRes] = companyIds.length > 0
        ? await Promise.all([
            supabase
              .from("consulting_sessions")
              .select("company_id, reports_published_at, consultant:profiles!consulting_sessions_consultant_id_fkey(full_name)")
              .in("company_id", companyIds)
              .eq("session_type", "devolutiva"),
            supabase.rpc("pipeline_company_last_logins" as any, { p_company_ids: companyIds }),
            supabase
              .from("company_contacts")
              .select("company_id, name, is_primary, is_decision_maker")
              .in("company_id", companyIds)
              .or("is_primary.eq.true,is_decision_maker.eq.true"),
          ])
        : [{ data: [] }, { data: [] }, { data: [] }];

      const publishedMap = new Map<string, string>();
      const consultantMap = new Map<string, string>();
      for (const s of sessionsRes.data || []) {
        if (s.reports_published_at) publishedMap.set(s.company_id, s.reports_published_at);
        if ((s.consultant as any)?.full_name) consultantMap.set(s.company_id, (s.consultant as any).full_name);
      }

      const lastLoginMap = new Map<string, string>();
      for (const row of (lastLoginsRes.data || []) as Array<{ company_id: string; last_sign_in_at: string | null }>) {
        if (row.last_sign_in_at) lastLoginMap.set(row.company_id, row.last_sign_in_at);
      }

      // Prefer is_primary over is_decision_maker when both exist for the same company.
      const ownerMap = new Map<string, string>();
      for (const c of (contactsRes.data || []) as Array<{ company_id: string; name: string; is_primary: boolean | null; is_decision_maker: boolean | null }>) {
        const existing = ownerMap.get(c.company_id);
        if (!existing || c.is_primary) ownerMap.set(c.company_id, c.name);
      }

      return (data || []).map((c): KanbanCompany => ({
        id: c.id,
        name: c.name,
        trading_name: c.trading_name,
        journey_status: c.journey_status,
        health_score: c.health_score,
        segment: c.segment,
        logo_url: c.logo_url,
        updated_at: c.updated_at,
        is_active: c.is_active,
        reports_published_at: publishedMap.get(c.id) || null,
        consultant_name: consultantMap.get(c.id) || null,
        owner_name: ownerMap.get(c.id) || null,
        last_sign_in_at: lastLoginMap.get(c.id) || null,
      }));
    },
    enabled: showAll,
  });

  // Last-login lookup for wallet companies (only fetched when the user is on
  // their wallet view — the all-companies query already loads its own copy).
  const walletCompanyIdsList = walletRaw.map((c) => c.company_id);
  const { data: walletLastLogins = [] } = useQuery({
    queryKey: ["pipeline-wallet-last-logins", walletCompanyIdsList.sort().join(",")],
    queryFn: async () => {
      if (walletCompanyIdsList.length === 0) return [];
      const { data } = await supabase.rpc(
        "pipeline_company_last_logins" as any,
        { p_company_ids: walletCompanyIdsList },
      );
      return (data || []) as Array<{ company_id: string; last_sign_in_at: string | null }>;
    },
    enabled: !showAll && walletCompanyIdsList.length > 0,
  });

  const walletLastLoginMap = new Map<string, string>();
  for (const row of walletLastLogins) {
    if (row.last_sign_in_at) walletLastLoginMap.set(row.company_id, row.last_sign_in_at);
  }

  // ── Wallet companies (consultant / CS) ─────────────────────────
  const walletCompanies: KanbanCompany[] = walletRaw.map((item) => ({
    id: item.company_id,
    name: item.company.name,
    trading_name: item.company.trading_name,
    journey_status: item.company.journey_status,
    health_score: item.company.health_score,
    segment: item.company.segment,
    logo_url: item.company.logo_url,
    updated_at: item.company.updated_at,
    reports_published_at: item.reportsPublishedAt,
    owner_name: contactsMap.get(item.company_id)?.name || null,
    last_sign_in_at: walletLastLoginMap.get(item.company_id) || null,
  }));

  const walletCompanyIds = new Set(walletRaw.map((c) => c.company_id));

  // ── Derived state ──────────────────────────────────────────────
  const baseCompanies = showAll ? allCompanies : walletCompanies;
  const isLoading = showAll ? allLoading : walletLoading;

  const filtered = useMemo(() => {
    if (!search.trim()) return baseCompanies;
    const q = search.toLowerCase();
    return baseCompanies.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.trading_name && c.trading_name.toLowerCase().includes(q)) ||
        (c.owner_name && c.owner_name.toLowerCase().includes(q)) ||
        (c.consultant_name && c.consultant_name.toLowerCase().includes(q))
    );
  }, [baseCompanies, search]);

  const kanbanContacts = new Map(
    Array.from(contactsMap.entries()).map(([id, contact]) => [id, contact.name])
  );

  // ── Exportar planilha: o que está no quadro (busca e filtro incluídos) ──
  const exportarPlanilha = async () => {
    setExportando(true);
    try {
      const n = await baixarPlanilhaDoPipeline(filtered);
      toast.success(`Planilha do pipeline baixada (${n} empresa${n !== 1 ? "s" : ""}).`);
    } catch (e) {
      toast.error("Não foi possível gerar a planilha: " + (e instanceof Error ? e.message : "tente de novo"));
    } finally {
      setExportando(false);
    }
  };

  // ── Card click handler ─────────────────────────────────────────
  const handleCardClick = (companyId: string) => {
    // Consultant clicking a company in their wallet → consultant panel
    if (isConsultant && walletCompanyIds.has(companyId)) {
      const found = walletRaw.find((c) => c.company_id === companyId);
      if (found) {
        setSelectedCompany(found);
        setSelectedContact(contactsMap.get(companyId) || null);
        setConsultorPanelOpen(true);
        return;
      }
    }
    // Everything else → admin panel (full for admin, read-only for others)
    setAdminPanelCompanyId(companyId);
  };

  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-20 -mx-6 px-6 py-3 bg-background/95 backdrop-blur-md border-b border-border/50 space-y-3">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">Pipeline</h1>
            <p className="text-muted-foreground text-sm">
              {filtered.length} empresa{filtered.length !== 1 ? "s" : ""}
              {search.trim() ? ` de ${baseCompanies.length}` : ""}
            </p>
          </div>
          <div className="flex items-center gap-4 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={exportarPlanilha}
              disabled={isLoading || exportando || filtered.length === 0}
              title="Baixa em .xlsx as empresas do quadro, com coluna, etapa e contatos"
            >
              {exportando ? (
                <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
              ) : (
                <Download className="h-4 w-4 mr-1.5" />
              )}
              Exportar planilha
            </Button>
            {hasWallet && (
              <div className="flex items-center gap-2 shrink-0">
                <Label htmlFor="show-all-toggle" className="text-sm text-muted-foreground cursor-pointer whitespace-nowrap">
                  {showAll ? "Todos os Clientes" : "Minha Carteira"}
                </Label>
                <Switch
                  id="show-all-toggle"
                  checked={showAll}
                  onCheckedChange={setShowAll}
                />
              </div>
            )}
          </div>
        </div>
        <div className="relative w-full">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar empresa, dono ou consultor..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 focus-visible:ring-[#93000E] focus-visible:ring-offset-0 focus-visible:border-[#93000E]"
          />
        </div>
      </div>

      <CompanyKanbanBoard
        companies={filtered}
        isLoading={isLoading}
        onCardClick={handleCardClick}
        contactsMap={kanbanContacts}
      />

      {/* Admin detail panel */}
      <AdminCarteiraClientePanel
        open={!!adminPanelCompanyId}
        onOpenChange={(open) => { if (!open) setAdminPanelCompanyId(null); }}
        companyId={adminPanelCompanyId}
        readOnly={!isAdmin}
      />

      {/* Consultant panel for own wallet companies */}
      {isConsultant && (
        <CarteiraClientePanel
          open={consultorPanelOpen}
          onOpenChange={setConsultorPanelOpen}
          company={selectedCompany}
          contact={selectedContact}
        />
      )}
    </div>
  );
}
