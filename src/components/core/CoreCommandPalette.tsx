import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useNavigate } from "react-router-dom";
import { KanbanSquare } from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { useAuthContext } from "@/contexts/AuthContext";
import { useCoreCarteira } from "@/hooks/core/useCoreCarteira";
import { FASE_LABELS, type Fase } from "@/lib/core-methodology";
import { SkeletonRows } from "@/components/shared/Skeletons";

/**
 * Paleta de comandos do CORE (⌘K / Ctrl+K) para o consultor pular direto
 * ao Kanban de qualquer cliente da carteira, de qualquer tela do produto —
 * sem passar pela Carteira → painel → acompanhamento → Navegador.
 *
 * O provider guarda o estado de abertura e registra o atalho global; um
 * botão na sidebar abre a mesma paleta via `useCoreCommand()`. Só fica
 * ativa para staff (dono/líder têm um único engagement).
 */
const CoreCommandContext = createContext<{ openCommand: () => void }>({
  openCommand: () => {},
});

export function useCoreCommand() {
  return useContext(CoreCommandContext);
}

export function CoreCommandProvider({ children }: { children: ReactNode }) {
  const { isStaff } = useAuthContext();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!isStaff) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isStaff]);

  const openCommand = useCallback(() => {
    if (isStaff) setOpen(true);
  }, [isStaff]);

  return (
    <CoreCommandContext.Provider value={{ openCommand }}>
      {children}
      {isStaff ? (
        <ClienteCommandDialog open={open} onOpenChange={setOpen} />
      ) : null}
    </CoreCommandContext.Provider>
  );
}

function ClienteCommandDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const navigate = useNavigate();
  const { data: carteira, isLoading } = useCoreCarteira();

  function goToKanban(engagementId: string) {
    onOpenChange(false);
    navigate(`/core/engagements/${engagementId}/kanban`);
  }

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Buscar cliente e abrir o Kanban…" />
      <CommandList>
        {isLoading ? (
          <div className="p-2">
            <SkeletonRows rows={3} rowClassName="h-8" label="Carregando clientes" />
          </div>
        ) : (
          <CommandEmpty>Nenhum cliente encontrado.</CommandEmpty>
        )}
        {carteira && carteira.length > 0 ? (
          <CommandGroup heading="Clientes — abrir Kanban">
            {carteira.map((item) => {
              const displayName =
                item.company_trading_name ||
                item.company_name ||
                "(sem empresa)";
              const fase = (item.cycle?.current_fase ?? null) as Fase | null;
              return (
                <CommandItem
                  key={item.engagement.id}
                  value={`${displayName} ${item.company_segment ?? ""}`}
                  onSelect={() => goToKanban(item.engagement.id)}
                  className="gap-2"
                >
                  <KanbanSquare className="h-4 w-4 shrink-0 text-primary" />
                  <span className="min-w-0 truncate">{displayName}</span>
                  <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                    {fase ? FASE_LABELS[fase] : "Sem ciclo"}
                  </span>
                </CommandItem>
              );
            })}
          </CommandGroup>
        ) : null}
      </CommandList>
    </CommandDialog>
  );
}
