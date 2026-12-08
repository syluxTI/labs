import { useMemo, useState } from "react";
import { UserPlus, Loader2, Sparkles, Briefcase, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useChatParticipants } from "@/hooks/useChatParticipants";
import type { ChatProduct } from "@/hooks/useChatMessages";
import { useConsultantOptions } from "@/hooks/useConsultantOptions";
import { useAuthContext } from "@/contexts/AuthContext";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { SkeletonRows } from "@/components/shared/Skeletons";

interface ChatParticipantsPopoverProps {
  companyId: string;
  /** Produto cuja thread está sendo manipulada. Default 'vanguard' pra
   * retrocompatibilidade. */
  product?: ChatProduct;
  shouldGlow?: boolean;
  recommendedConsultantId?: string | null;
  recommendedConsultantName?: string | null;
  onConsultantAdded?: () => void;
}

type SuggestionKind = "ai" | "carteira";

export function ChatParticipantsPopover({
  companyId,
  product = "vanguard",
  shouldGlow,
  recommendedConsultantId,
  recommendedConsultantName,
  onConsultantAdded,
}: ChatParticipantsPopoverProps) {
  const { participants, addConsultant, removeConsultant, isRemoving } =
    useChatParticipants(companyId, product);
  const { user, isStaff } = useAuthContext();
  const [addingId, setAddingId] = useState<string | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [showLeaveDialog, setShowLeaveDialog] = useState(false);
  /** Quando staff quer REMOVER outro consultor — guarda o participant
   * alvo até a confirmação. null = dialog fechado. */
  const [removingTarget, setRemovingTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [search, setSearch] = useState("");

  // Current user's own participant record (consultant can leave)
  const myParticipant = participants.find((p) => p.user_id === user?.id);

  const activeUserIds = useMemo(
    () => new Set(participants.map((p) => p.user_id)),
    [participants],
  );

  // Carteira consultant assigned to this company (if any)
  const { data: carteiraConsultant } = useQuery({
    queryKey: ["carteira-consultant", companyId],
    queryFn: async () => {
      const { data: teamMember } = await supabase
        .from("company_team_members")
        .select("user_id, role")
        .eq("company_id", companyId)
        .eq("role", "consultant")
        .order("is_primary", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!teamMember) return null;

      const { data: profile } = await supabase
        .from("profiles")
        .select("id, full_name, email, avatar_url")
        .eq("id", teamMember.user_id)
        .single();

      return profile;
    },
  });

  // Full list of consultants — CS can pick anyone, including inactive ones
  // (ex-consultores podem precisar voltar a um chat antigo).
  const { data: allConsultants = [], isLoading: loadingConsultants } =
    useConsultantOptions({ enabled: showPicker, includeInactive: true });

  const suggestionByUserId = useMemo(() => {
    const map = new Map<string, SuggestionKind>();
    if (carteiraConsultant?.id) map.set(carteiraConsultant.id, "carteira");
    // AI recommendation wins over carteira if both point to the same id.
    if (recommendedConsultantId) map.set(recommendedConsultantId, "ai");
    return map;
  }, [carteiraConsultant?.id, recommendedConsultantId]);

  const pickerRows = useMemo(() => {
    // Merge the consultants list with any suggestion the API surfaced even if
    // the recommended consultant isn't in the active list (defensive — rare).
    const merged = new Map<
      string,
      { id: string; full_name: string; avatar_url: string | null; is_active: boolean }
    >();
    for (const c of allConsultants) merged.set(c.id, c);
    if (
      recommendedConsultantId &&
      !merged.has(recommendedConsultantId)
    ) {
      merged.set(recommendedConsultantId, {
        id: recommendedConsultantId,
        full_name: recommendedConsultantName || "Consultor",
        avatar_url: null,
        is_active: true,
      });
    }
    if (carteiraConsultant?.id && !merged.has(carteiraConsultant.id)) {
      merged.set(carteiraConsultant.id, {
        id: carteiraConsultant.id,
        full_name: carteiraConsultant.full_name || "Consultor",
        avatar_url: carteiraConsultant.avatar_url ?? null,
        is_active: true,
      });
    }

    const q = search.trim().toLowerCase();
    const rows = Array.from(merged.values())
      .filter((c) => !activeUserIds.has(c.id))
      .filter((c) =>
        q ? (c.full_name || "").toLowerCase().includes(q) : true,
      );

    rows.sort((a, b) => {
      const sa = suggestionByUserId.get(a.id);
      const sb = suggestionByUserId.get(b.id);
      // AI recommendation first, then carteira, then active consultants,
      // then inactive — alphabetical within each group.
      const rank = (s?: SuggestionKind, active = true) =>
        s === "ai" ? 0 : s === "carteira" ? 1 : active ? 2 : 3;
      const diff = rank(sa, a.is_active) - rank(sb, b.is_active);
      if (diff !== 0) return diff;
      return (a.full_name || "").localeCompare(b.full_name || "");
    });
    return rows;
  }, [
    allConsultants,
    activeUserIds,
    suggestionByUserId,
    recommendedConsultantId,
    recommendedConsultantName,
    carteiraConsultant,
    search,
  ]);

  const hasAnyHint =
    !!recommendedConsultantId ||
    (!!carteiraConsultant && !activeUserIds.has(carteiraConsultant.id));

  const handleAdd = async (id: string, name: string) => {
    if (addingId) return;
    setAddingId(id);
    try {
      await addConsultant(id);
      toast.success(`${name || "Consultor"} adicionado ao chat`);
      onConsultantAdded?.();
      setShowPicker(false);
      setSearch("");
    } catch {
      toast.error("Erro ao adicionar consultor");
    } finally {
      setAddingId(null);
    }
  };

  const handleLeave = async () => {
    if (!myParticipant) return;
    try {
      await removeConsultant(myParticipant.id);
      toast.success("Você saiu da conversa");
    } catch {
      toast.error("Erro ao sair da conversa");
    } finally {
      setShowLeaveDialog(false);
    }
  };

  /** Staff (CS/admin/etc) remove outro consultor da conversa —
   * finaliza a participação dele. */
  const handleRemoveTarget = async () => {
    if (!removingTarget) return;
    try {
      await removeConsultant(removingTarget.id);
      toast.success(`${removingTarget.name} foi removido(a) da conversa`);
    } catch {
      toast.error("Erro ao remover o consultor");
    } finally {
      setRemovingTarget(null);
    }
  };

  const isGlowing = shouldGlow && hasAnyHint;

  return (
    <>
      {/* Show active participants inline */}
      {participants.map((p) => {
        const isMe = p.user_id === user?.id;
        // Staff (CS/admin) pode remover qualquer outro participante —
        // finaliza a participação dele. O próprio consultor usa o
        // botão de "sair da conversa" (showLeaveDialog) em vez.
        const canStaffRemove = isStaff && !isMe;
        const name = p.profile?.full_name || p.profile?.email || "Consultor";
        return (
          <div
            key={p.id}
            className={cn(
              "group flex items-center gap-2 shrink-0 bg-muted/80 rounded-full pl-1 pr-1.5 py-1 transition-colors",
              isMe ? "cursor-pointer hover:bg-muted" : "",
            )}
            onClick={isMe ? () => setShowLeaveDialog(true) : undefined}
            title={isMe ? "Clique para sair da conversa" : name}
          >
            <Avatar className="h-7 w-7">
              <AvatarImage src={p.profile?.avatar_url || undefined} />
              <AvatarFallback className="text-[10px]">
                {p.profile?.full_name?.slice(0, 2).toUpperCase() || "?"}
              </AvatarFallback>
            </Avatar>
            <span className="text-xs font-medium truncate max-w-[120px] pr-1.5">
              {name}
            </span>
            {canStaffRemove ? (
              <button
                type="button"
                className={cn(
                  "shrink-0 h-5 w-5 inline-flex items-center justify-center rounded-full",
                  "text-muted-foreground hover:text-destructive hover:bg-destructive/10",
                  "transition-colors",
                )}
                onClick={(e) => {
                  e.stopPropagation();
                  setRemovingTarget({ id: p.id, name });
                }}
                title={`Remover ${name} da conversa`}
                aria-label={`Remover ${name} da conversa`}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
        );
      })}

      {/* Add consultant button — always opens the picker */}
      <Button
        variant="ghost"
        size="icon"
        className={cn("shrink-0 relative", isGlowing && "animate-glow-pulse")}
        title="Adicionar consultor ao chat"
        onClick={() => setShowPicker(true)}
      >
        <UserPlus className="h-5 w-5" />
      </Button>

      {/* Consultant picker */}
      <Dialog
        open={showPicker}
        onOpenChange={(open) => {
          if (addingId) return;
          setShowPicker(open);
          if (!open) setSearch("");
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Adicionar consultor ao chat</DialogTitle>
            <DialogDescription>
              Escolha quem participará desta conversa com o cliente. O consultor verá e poderá responder as mensagens.
            </DialogDescription>
          </DialogHeader>

          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Buscar consultor pelo nome..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8"
            />
          </div>

          <div className="max-h-80 overflow-y-auto -mx-2 px-2">
            {loadingConsultants ? (
              <SkeletonRows rows={4} rowClassName="h-10" className="py-2" label="Carregando consultores" />
            ) : pickerRows.length === 0 ? (
              <div className="py-8 text-center text-sm text-muted-foreground">
                {search
                  ? "Nenhum consultor encontrado para a busca."
                  : "Nenhum consultor disponível para adicionar."}
              </div>
            ) : (
              <ul className="space-y-1">
                {pickerRows.map((c) => {
                  const suggestion = suggestionByUserId.get(c.id);
                  const isAdding = addingId === c.id;
                  return (
                    <li key={c.id}>
                      <button
                        type="button"
                        disabled={!!addingId}
                        onClick={() => handleAdd(c.id, c.full_name)}
                        className={cn(
                          "w-full flex items-center gap-3 rounded-md px-2 py-2 text-left transition-colors",
                          "hover:bg-muted disabled:opacity-60 disabled:cursor-not-allowed",
                        )}
                      >
                        <Avatar className={cn("h-9 w-9 shrink-0", !c.is_active && "opacity-60")}>
                          <AvatarImage src={c.avatar_url || undefined} />
                          <AvatarFallback className="text-xs">
                            {c.full_name?.slice(0, 2).toUpperCase() || "?"}
                          </AvatarFallback>
                        </Avatar>
                        <div className="flex-1 min-w-0">
                          <div className={cn(
                            "text-sm font-medium truncate",
                            !c.is_active && "text-muted-foreground",
                          )}>
                            {c.full_name || "Consultor"}
                          </div>
                          {(suggestion || !c.is_active) && (
                            <div className="mt-0.5 flex flex-wrap gap-1">
                              {suggestion === "ai" && (
                                <Badge variant="secondary" className="gap-1 text-[10px] py-0">
                                  <Sparkles className="h-3 w-3" />
                                  Sugestão da IA
                                </Badge>
                              )}
                              {suggestion === "carteira" && (
                                <Badge variant="outline" className="gap-1 text-[10px] py-0">
                                  <Briefcase className="h-3 w-3" />
                                  Consultor da carteira
                                </Badge>
                              )}
                              {!c.is_active && (
                                <Badge variant="outline" className="text-[10px] py-0 text-muted-foreground">
                                  Inativo
                                </Badge>
                              )}
                            </div>
                          )}
                        </div>
                        {isAdding ? (
                          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                        ) : (
                          <UserPlus className="h-4 w-4 text-muted-foreground" />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Leave confirmation dialog (only for the consultant themselves) */}
      <AlertDialog open={showLeaveDialog} onOpenChange={(open) => !isRemoving && setShowLeaveDialog(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sair da conversa?</AlertDialogTitle>
            <AlertDialogDescription>
              Você não receberá mais notificações e não poderá responder mensagens nesta conversa. O CS poderá adicioná-lo novamente se necessário.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isRemoving}>Cancelar</AlertDialogCancel>
            <Button
              onClick={handleLeave}
              disabled={isRemoving}
              variant="destructive"
            >
              {isRemoving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Sair
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Remove-other confirmation (staff removendo um consultor da thread) */}
      <AlertDialog
        open={!!removingTarget}
        onOpenChange={(open) => {
          if (!isRemoving && !open) setRemovingTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Remover {removingTarget?.name ?? "o consultor"} da conversa?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Finaliza a participação dessa pessoa nesta thread — ela não vai
              mais ver as próximas mensagens nem receber notificações. Você
              pode adicionar de volta a qualquer momento.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isRemoving}>Cancelar</AlertDialogCancel>
            <Button
              onClick={handleRemoveTarget}
              disabled={isRemoving}
              variant="destructive"
            >
              {isRemoving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Remover
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
