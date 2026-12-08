import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useConsultorData } from "@/hooks/useConsultorData";
import { useAuthContext } from "@/contexts/AuthContext";
import { CompanyKanbanBoard, type KanbanCompany } from "@/components/shared/CompanyKanbanBoard";
import { AdminCarteiraClientePanel } from "@/components/admin/AdminCarteiraClientePanel";
import CarteiraClientePanel from "./CarteiraClientePanel";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import type { ConsultorCompany, CompanyContact } from "@/hooks/useConsultorData";

export default function ConsultorKanban() {
  const { isCS } = useAuthContext();
  const { companies: consultorCompanies, contactsMap, isLoading: consultorLoading } = useConsultorData();
  const [selectedCompany, setSelectedCompany] = useState<ConsultorCompany | null>(null);
  const [selectedContact, setSelectedContact] = useState<CompanyContact | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [csPanelCompanyId, setCsPanelCompanyId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  // Fetch all companies for "Todos os Clientes" view
  const { data: allCompanies = [], isLoading: allLoading } = useQuery({
    queryKey: ["pipeline-all-companies"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("id, name, trading_name, journey_status, health_score, segment, logo_url, updated_at")
        .eq("is_active", true)
        .order("name");
      if (error) throw error;

      const companyIds = (data || []).map((c) => c.id);
      const { data: sessions } = companyIds.length > 0
        ? await supabase
            .from("consulting_sessions")
            .select("company_id, reports_published_at, consultant:profiles!consulting_sessions_consultant_id_fkey(full_name)")
            .in("company_id", companyIds)
            .eq("session_type", "devolutiva")
        : { data: [] };

      const publishedMap = new Map<string, string>();
      const consultantMap = new Map<string, string>();
      for (const s of sessions || []) {
        if (s.reports_published_at) publishedMap.set(s.company_id, s.reports_published_at);
        if ((s.consultant as any)?.full_name) consultantMap.set(s.company_id, (s.consultant as any).full_name);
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
        reports_published_at: publishedMap.get(c.id) || null,
        consultant_name: consultantMap.get(c.id) || null,
      }));
    },
    enabled: showAll,
  });

  const walletCompanies: KanbanCompany[] = consultorCompanies.map((item) => ({
    id: item.company_id,
    name: item.company.name,
    trading_name: item.company.trading_name,
    journey_status: item.company.journey_status,
    health_score: item.company.health_score,
    segment: item.company.segment,
    logo_url: item.company.logo_url,
    updated_at: item.company.updated_at,
    reports_published_at: item.reportsPublishedAt,
  }));

  const walletCompanyIds = new Set(consultorCompanies.map((c) => c.company_id));

  const kanbanCompanies = showAll ? allCompanies : walletCompanies;
  const isLoading = showAll ? allLoading : consultorLoading;

  const kanbanContacts = new Map(
    Array.from(contactsMap.entries()).map(([id, contact]) => [id, contact.name])
  );

  const handleCardClick = (companyId: string) => {
    // If the company is in the user's wallet, open the role-specific panel
    if (walletCompanyIds.has(companyId)) {
      if (isCS) {
        setCsPanelCompanyId(companyId);
      } else {
        const found = consultorCompanies.find((c) => c.company_id === companyId);
        if (found) {
          setSelectedCompany(found);
          setSelectedContact(contactsMap.get(companyId) || null);
          setPanelOpen(true);
        }
      }
    } else {
      // Company not in wallet — open read-only admin panel
      setCsPanelCompanyId(companyId);
    }
  };

  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-20 -mx-6 px-6 py-3 bg-background/95 backdrop-blur-md border-b border-border/50 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Pipeline</h1>
          <p className="text-muted-foreground text-sm">
            {kanbanCompanies.length} empresa{kanbanCompanies.length !== 1 ? "s" : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Label htmlFor="show-all-toggle" className="text-sm text-muted-foreground cursor-pointer">
            {showAll ? "Todos os Clientes" : "Minha Carteira"}
          </Label>
          <Switch
            id="show-all-toggle"
            checked={showAll}
            onCheckedChange={setShowAll}
          />
        </div>
      </div>
      <CompanyKanbanBoard
        companies={kanbanCompanies}
        isLoading={isLoading}
        onCardClick={handleCardClick}
        contactsMap={kanbanContacts}
      />
      {/* Read-only panel for companies outside wallet or CS role */}
      <AdminCarteiraClientePanel
        open={!!csPanelCompanyId}
        onOpenChange={(open) => { if (!open) setCsPanelCompanyId(null); }}
        companyId={csPanelCompanyId}
        readOnly
      />
      {/* Consultant's own panel for wallet companies */}
      {!isCS && (
        <CarteiraClientePanel
          open={panelOpen}
          onOpenChange={setPanelOpen}
          company={selectedCompany}
          contact={selectedContact}
        />
      )}
    </div>
  );
}
