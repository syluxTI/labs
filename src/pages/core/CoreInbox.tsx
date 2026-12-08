/**
 * Inbox CORE — versão da `ConsultorInbox` (Vanguard) scopada pro CORE.
 *
 * Reusa os componentes de UI do Vanguard (`InboxSidebar`, `ConversationList`,
 * `ConversationDetail`) — eles já usam theme tokens (`bg-primary` etc), então
 * dentro do `.core-theme` scope herdam o amarelo CORE automaticamente.
 *
 * A única troca é o hook de listagem: `useCoreInboxConversations` filtra
 * companies por `core.engagements.cs_user_id` + `chat_participants` (no
 * Vanguard era `company_team_members`).
 */
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { ArrowLeft, Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";

import { useIsMobile } from "@/hooks/use-mobile";
import {
  useCoreInboxConversations,
  type InboxFilter,
} from "@/hooks/core/useCoreInboxConversations";
import { InboxSidebar } from "@/components/inbox/InboxSidebar";
import {
  ConversationList,
  type SortMode,
} from "@/components/inbox/ConversationList";
import { ConversationDetail } from "@/components/inbox/ConversationDetail";

const filterLabels: Record<InboxFilter, string> = {
  mine: "Inbox",
  all: "Todas",
  unread: "Não lidas",
  concluded: "Concluídos",
};

export default function CoreInbox() {
  const isMobile = useIsMobile();
  const location = useLocation();
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(
    null,
  );

  // Permite pre-selecionar conversa via state na navegação (ex: link
  // "abrir chat" em outra tela do CORE no futuro).
  useEffect(() => {
    const stateCompanyId = (location.state as { companyId?: string } | null)
      ?.companyId;
    if (stateCompanyId) {
      setSelectedCompanyId(stateCompanyId);
      window.history.replaceState({}, "");
    }
  }, [location.state]);

  const [activeFilter, setActiveFilter] = useState<InboxFilter>("mine");
  const [searchTerm, setSearchTerm] = useState("");
  const [sortMode, setSortMode] = useState<SortMode>("recent");

  const { conversations, filterCounts, isLoading } = useCoreInboxConversations(
    activeFilter,
    searchTerm,
  );

  const selectedCompany = conversations.find(
    (c) => c.company_id === selectedCompanyId,
  );

  // Se a conversa selecionada some da lista (ex: o user foi removido de
  // chat_participants enquanto via o chat), limpa a seleção pra fechar
  // automaticamente o painel direito. Sem isso, ConversationDetail
  // continuaria renderizando com state stale e permitiria envio.
  // A condição `!isLoading && conversations.length > 0` evita race no
  // primeiro render (lista ainda buscando).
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

  // Mobile: tela cheia (sem cabeçalho de página) — detail view quando uma
  // conversa é selecionada. `-mx-4 -my-6` anula exatamente o padding do
  // <main> do CoreLayout abaixo de `md`.
  if (isMobile) {
    if (selectedCompanyId) {
      return (
        <div className="-mx-4 -my-6 flex h-[calc(100vh-3.5rem)] flex-col">
          <div className="flex items-center gap-2 border-b border-border px-3 py-2">
            <Button
              variant="ghost"
              size="icon"
              aria-label="Voltar às conversas"
              onClick={() => setSelectedCompanyId(null)}
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <span className="min-w-0 truncate text-sm font-medium">
              {selectedCompany?.company_name}
            </span>
          </div>
          <div className="flex-1 min-h-0">
            <ConversationDetail
              product="core"
              companyId={selectedCompanyId}
              companyName={selectedCompany?.company_name || null}
              companyLogo={selectedCompany?.company_logo || null}
              onOpenCompanyPanel={() => {
                /* CORE não usa o panel de cliente do Vanguard aqui */
              }}
            />
          </div>
        </div>
      );
    }

    return (
      <div className="-mx-4 -my-6 flex h-[calc(100vh-3.5rem)] flex-col">
        <InboxSidebar
          activeFilter={activeFilter}
          onFilterChange={setActiveFilter}
          counts={filterCounts}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          product="core"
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

  // Desktop: cabeçalho da página + os 3 painéis num quadro de altura fixa
  // (mesmo esquema da Agenda: o header fica `shrink-0`, o quadro ocupa o resto).
  return (
    <div className="flex h-[calc(100vh-7rem)] flex-col space-y-4">
      <CorePageHeader
        className="shrink-0"
        eyebrow="Operação"
        eyebrowIcon={Inbox}
        title="Inbox"
        description="Conversas com os clientes do CORE."
      />
      <div className="flex min-h-0 flex-1 overflow-hidden rounded-xl border border-border bg-card">
        <div className="w-[220px] shrink-0 overflow-hidden border-r border-border">
          <InboxSidebar
            activeFilter={activeFilter}
            onFilterChange={setActiveFilter}
            counts={filterCounts}
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            product="core"
          />
        </div>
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
        <div className="flex-1 min-w-0 overflow-hidden">
          <ConversationDetail
            product="core"
            companyId={selectedCompanyId}
            companyName={selectedCompany?.company_name || null}
            companyLogo={selectedCompany?.company_logo || null}
            onOpenCompanyPanel={() => {
              /* CORE não usa o panel de cliente do Vanguard aqui */
            }}
          />
        </div>
      </div>
    </div>
  );
}
