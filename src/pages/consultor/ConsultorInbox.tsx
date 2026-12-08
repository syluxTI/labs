import { useState, useEffect } from "react";
import { useLocation, useSearchParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuthContext } from "@/contexts/AuthContext";

import { useIsMobile } from "@/hooks/use-mobile";
import {
  useInboxConversations,
  type InboxFilter,
} from "@/hooks/useInboxConversations";
import { InboxSidebar } from "@/components/inbox/InboxSidebar";
import { ConversationList, type SortMode } from "@/components/inbox/ConversationList";
import { ConversationDetail } from "@/components/inbox/ConversationDetail";
import { AdminCarteiraClientePanel } from "@/components/admin/AdminCarteiraClientePanel";
import { setActiveChat } from "@/lib/activeChat";
import { consumirPedidoEmpresa } from "@/lib/vanguard-chat-link";
import {
  useUnassignedClientsCount,
  useClaimCompanyAsCs,
} from "@/hooks/useUnassignedClients";

const filterLabels: Record<InboxFilter, string> = {
  mine: "Inbox",
  all: "Todas",
  unread: "Não lidas",
  concluded: "Concluídos",
  sem_cs: "Mensagem de clientes sem Cs",
};

export default function ConsultorInbox() {
  const { isCS, isAdmin } = useAuthContext();
  const isMobile = useIsMobile();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);

  const [activeFilter, setActiveFilter] = useState<InboxFilter>("mine");

  // Conversa aberta de fora (aviso, notificação, e-mail): o chat é da equipe,
  // então a empresa pode não estar na minha carteira — "Todas" garante que ela
  // está na lista (fora dela o painel fecha sozinho).
  const abrirConversa = (companyId: string) => {
    setActiveFilter("all");
    setSelectedCompanyId(companyId);
  };

  // Link do e-mail de aviso do chat: /vanguard/inbox?empresa=<id>. Abre a
  // conversa e tira o parâmetro da URL (recarregar não reabre à força).
  useEffect(() => {
    if (!searchParams.has("empresa")) return;
    const empresa = consumirPedidoEmpresa(`?${searchParams.toString()}`);
    if (empresa) abrirConversa(empresa);
    const resto = new URLSearchParams(searchParams);
    resto.delete("empresa");
    setSearchParams(resto, { replace: true });
  }, [searchParams, setSearchParams]);

  // Pre-select company when navigated with state (e.g. from panel "Enviar mensagem")
  useEffect(() => {
    const stateCompanyId = (location.state as any)?.companyId;
    if (stateCompanyId) {
      abrirConversa(stateCompanyId);
      // Clear the state so it doesn't re-trigger on re-renders
      window.history.replaceState({}, "");
    }
  }, [location.state]);

  // BRL-349: expõe o chat aberto pro alerta de nova mensagem (montado no
  // layout) suprimir a notificação do cliente que já está sendo respondido.
  useEffect(() => {
    setActiveChat(
      selectedCompanyId
        ? { product: "vanguard", companyId: selectedCompanyId }
        : null,
    );
    return () => setActiveChat(null);
  }, [selectedCompanyId]);

  const [searchTerm, setSearchTerm] = useState("");
  const [sortMode, setSortMode] = useState<SortMode>("recent");
  const [companyPanelOpen, setCompanyPanelOpen] = useState(false);

  const { conversations, filterCounts, isLoading } = useInboxConversations(
    activeFilter,
    searchTerm
  );

  // BRL-349: aba "Mensagem de clientes sem Cs" (só CS/admin) + auto-atribuição.
  const canSeeUnassigned = isCS || isAdmin;
  const { data: unassignedCount = 0 } = useUnassignedClientsCount();
  const counts: Record<InboxFilter, number> = { ...filterCounts, sem_cs: unassignedCount };
  const claimAsCs = useClaimCompanyAsCs();
  const showClaimBanner = activeFilter === "sem_cs" && !!selectedCompanyId;
  const handleClaim = async () => {
    if (!selectedCompanyId) return;
    await claimAsCs.mutateAsync(selectedCompanyId);
    setActiveFilter("mine");
  };

  const selectedCompany = conversations.find(
    (c) => c.company_id === selectedCompanyId
  );

  // Quando o user é removido de chat_participants (left_at setado),
  // a empresa some da lista no próximo polling. Se ele tinha a conversa
  // aberta, fecha o painel automaticamente — sem isso o ConversationDetail
  // continuaria renderizando com state stale.
  useEffect(() => {
    if (
      !isLoading &&
      conversations.length > 0 &&
      selectedCompanyId &&
      !selectedCompany
    ) {
      setSelectedCompanyId(null);
    }
  }, [conversations, selectedCompanyId, selectedCompany, isLoading]);

  // Mobile: show detail view when a conversation is selected
  if (isMobile) {
    if (selectedCompanyId) {
      return (
        <div className="-m-6 h-[calc(100%_+_3rem)] overflow-hidden flex flex-col">
          <div className="flex items-center gap-2 px-3 py-2 border-b">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSelectedCompanyId(null)}
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <span className="text-sm font-medium truncate">
              {selectedCompany?.company_name}
            </span>
          </div>
          <div className="flex-1 min-h-0">
            <ConversationDetail
              companyId={selectedCompanyId}
              companyName={selectedCompany?.company_name || null}
              companyLogo={selectedCompany?.company_logo || null}
              onOpenCompanyPanel={() => setCompanyPanelOpen(true)}
              showClaimAsCs={showClaimBanner}
              onClaimAsCs={handleClaim}
              claimingAsCs={claimAsCs.isPending}
            />
          </div>
          <AdminCarteiraClientePanel
            open={companyPanelOpen}
            onOpenChange={setCompanyPanelOpen}
            companyId={selectedCompanyId}
            readOnly={isCS}
          />
        </div>
      );
    }

    return (
      <div className="-m-6 h-[calc(100%_+_3rem)] overflow-hidden flex flex-col">
        <InboxSidebar
          activeFilter={activeFilter}
          onFilterChange={setActiveFilter}
          counts={counts}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          showUnassignedTab={canSeeUnassigned}
        />
        <div className="flex-1 min-h-0">
          <ConversationList
            conversations={conversations}
            selectedCompanyId={selectedCompanyId}
            onSelectCompany={setSelectedCompanyId}
            filterLabel={filterLabels[activeFilter]}
            isLoading={isLoading}
            sortMode={sortMode}
            onSortChange={setSortMode}
          />
        </div>
      </div>
    );
  }

  // Desktop: 3-panel fixed layout
  return (
    <>
      <div className="-m-6 h-[calc(100%_+_3rem)] overflow-hidden flex">
        {/* Sidebar: fixed 220px */}
        <div className="w-[220px] shrink-0 overflow-hidden border-r">
          <InboxSidebar
            activeFilter={activeFilter}
            onFilterChange={setActiveFilter}
            counts={counts}
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            showUnassignedTab={canSeeUnassigned}
          />
        </div>
        {/* Conversation list: fixed 400px */}
        <div className="w-[400px] shrink-0 overflow-hidden">
          <ConversationList
            conversations={conversations}
            selectedCompanyId={selectedCompanyId}
            onSelectCompany={setSelectedCompanyId}
            filterLabel={filterLabels[activeFilter]}
            isLoading={isLoading}
            sortMode={sortMode}
            onSortChange={setSortMode}
          />
        </div>
        {/* Chat detail: fill remaining */}
        <div className="flex-1 min-w-0 overflow-hidden">
          <ConversationDetail
            companyId={selectedCompanyId}
            companyName={selectedCompany?.company_name || null}
            companyLogo={selectedCompany?.company_logo || null}
            onOpenCompanyPanel={() => setCompanyPanelOpen(true)}
            showClaimAsCs={showClaimBanner}
            onClaimAsCs={handleClaim}
            claimingAsCs={claimAsCs.isPending}
          />
        </div>
      </div>
      <AdminCarteiraClientePanel
        open={companyPanelOpen}
        onOpenChange={setCompanyPanelOpen}
        companyId={selectedCompanyId}
        readOnly={isCS}
      />
    </>
  );
}
