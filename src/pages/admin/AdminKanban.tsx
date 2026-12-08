import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { CompanyKanbanBoard, type KanbanCompany } from "@/components/shared/CompanyKanbanBoard";
import { AdminCarteiraClientePanel } from "@/components/admin/AdminCarteiraClientePanel";
import { Input } from "@/components/ui/input";
import { Search } from "lucide-react";

export default function AdminKanban() {
  const [panelCompanyId, setPanelCompanyId] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  const { data: companies = [], isLoading } = useQuery({
    queryKey: ["admin-kanban-companies"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("id, name, trading_name, journey_status, health_score, segment, logo_url, updated_at")
        .eq("is_active", true)
        .order("name");
      if (error) throw error;

      const companyIds = (data || []).map((c) => c.id);

      // Fetch session data: reports_published_at + consultant name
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
  });

  const filtered = useMemo(() => {
    if (!search.trim()) return companies;
    const q = search.toLowerCase();
    return companies.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.trading_name && c.trading_name.toLowerCase().includes(q)) ||
        (c.consultant_name && c.consultant_name.toLowerCase().includes(q))
    );
  }, [companies, search]);

  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-20 -mx-6 px-6 py-3 bg-background/95 backdrop-blur-md border-b border-border/50 flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Pipeline</h1>
          <p className="text-muted-foreground text-sm">
            {filtered.length} empresa{filtered.length !== 1 ? "s" : ""}{search.trim() ? ` de ${companies.length}` : ""}
          </p>
        </div>
        <div className="relative w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar empresa ou consultor..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
      </div>
      <CompanyKanbanBoard
        companies={filtered}
        isLoading={isLoading}
        onCardClick={(id) => setPanelCompanyId(id)}
      />
      <AdminCarteiraClientePanel
        open={!!panelCompanyId}
        onOpenChange={(open) => { if (!open) setPanelCompanyId(null); }}
        companyId={panelCompanyId}
      />
    </div>
  );
}
