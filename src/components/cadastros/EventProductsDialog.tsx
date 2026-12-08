import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import {
  ACCESS_WITHOUT_EVENT,
  EVENT_PRODUCTS,
  NO_ACCESS,
  initialSelection,
  selectionChanges,
  type EventProductChange,
  type EventProductsState,
  type EventSelection,
} from "./eventProducts";
import { SkeletonFields } from "@/components/shared/Skeletons";

interface EventProductsDialogProps {
  company: { id: string; name: string } | null;
  onOpenChange: (open: boolean) => void;
  /** Chamado depois de salvar, para a lista de cadastros recarregar. */
  onSaved: () => void;
}

export function EventProductsDialog({ company, onOpenChange, onSaved }: EventProductsDialogProps) {
  const queryClient = useQueryClient();
  const stateKey = ["event-products-state", company?.id];

  const { data, isLoading, error } = useQuery({
    queryKey: stateKey,
    enabled: !!company,
    queryFn: async (): Promise<EventProductsState> => {
      const { data, error } = await supabase.rpc("admin_event_products_state" as never, {
        p_company_id: company!.id,
      } as never);
      if (error) throw error;
      return data as unknown as EventProductsState;
    },
  });

  const members = data?.members ?? [];
  const [userId, setUserId] = useState<string | null>(null);
  // O primeiro membro (vínculo mais antigo) é o mesmo que o card exibe.
  const member = members.find((m) => m.user_id === userId) ?? members[0] ?? null;
  const initial = useMemo(() => (member ? initialSelection(member) : null), [member]);
  const [selection, setSelection] = useState<EventSelection | null>(null);

  useEffect(() => {
    setSelection(initial);
  }, [initial]);

  useEffect(() => {
    if (!company) setUserId(null);
  }, [company]);

  const changes = initial && selection ? selectionChanges(initial, selection) : [];

  const saveMutation = useMutation({
    mutationFn: async (list: EventProductChange[]) => {
      // Uma chamada por produto: se uma falhar, as anteriores já valeram — o
      // estado é recarregado e o diálogo mostra o que ficou de fato.
      let empresaMantem = false;
      for (const change of list) {
        const { data, error } = await supabase.rpc("admin_set_event_product" as never, {
          p_user_id: member!.user_id,
          p_company_id: company!.id,
          p_product: change.product,
          p_event_id: change.eventId,
        } as never);
        if (error) throw error;
        if ((data as { empresa_mantem_produto?: boolean } | null)?.empresa_mantem_produto) {
          empresaMantem = true;
        }
      }
      return { empresaMantem };
    },
    onSuccess: ({ empresaMantem }) => {
      toast.success("Produtos de evento atualizados.");
      if (empresaMantem) {
        toast.warning("A empresa manteve um produto removido", {
          description:
            "Outro membro segue nele (ou é um Maestro pago), então o usuário continua entrando pelo vínculo com a empresa.",
        });
      }
      onSaved();
      onOpenChange(false);
    },
    onError: (err: { message?: string }) => {
      toast.error("Erro ao alterar produtos de evento", {
        description: err?.message ?? "Tente novamente em alguns instantes.",
      });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: stateKey });
    },
  });

  return (
    <Dialog open={!!company} onOpenChange={(open) => !saveMutation.isPending && onOpenChange(open)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Produtos de evento</DialogTitle>
          <DialogDescription>
            {company?.name} — escolha o evento de cada produto, ou "Sem acesso".
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <SkeletonFields fields={3} className="py-2" />
        ) : error ? (
          <p className="py-6 text-sm text-destructive">
            {(error as { message?: string }).message ?? "Não foi possível carregar os produtos de evento."}
          </p>
        ) : !member || !selection ? (
          <p className="py-6 text-sm text-muted-foreground">
            Esta empresa não tem nenhum usuário vinculado.
          </p>
        ) : (
          <div className="space-y-4">
            {members.length > 1 && (
              <div className="space-y-1.5">
                <Label>Usuário</Label>
                <Select value={member.user_id} onValueChange={setUserId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {members.map((m) => (
                      <SelectItem key={m.user_id} value={m.user_id}>
                        {m.email ?? m.user_id}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            {members.length === 1 && (
              <p className="text-sm text-muted-foreground">{member.email}</p>
            )}

            {EVENT_PRODUCTS.map((p) => {
              const events = data?.events[p.slug] ?? [];
              const pagoBloqueia = p.slug === "maestro" && member.maestro_pago;
              return (
                <div key={p.slug} className="space-y-1.5">
                  <Label className="flex items-center gap-1.5" style={{ color: p.accent }}>
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.accent }} />
                    {p.label}
                  </Label>
                  <Select
                    value={selection[p.slug]}
                    disabled={pagoBloqueia || saveMutation.isPending}
                    onValueChange={(v) => setSelection((s) => (s ? { ...s, [p.slug]: v } : s))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_ACCESS}>Sem acesso</SelectItem>
                      {initial?.[p.slug] === ACCESS_WITHOUT_EVENT && (
                        <SelectItem value={ACCESS_WITHOUT_EVENT} disabled>
                          Acesso sem evento vinculado
                        </SelectItem>
                      )}
                      {events.map((ev) => (
                        <SelectItem key={ev.id} value={ev.id}>
                          {ev.name}
                          {!ev.active && " (inativo)"}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {pagoBloqueia && (
                    <p className="text-xs text-muted-foreground">
                      Assinante pago do Maestro — não pode ser inscrito em evento do Maestro.
                    </p>
                  )}
                </div>
              );
            })}

            <p className="text-xs text-muted-foreground">
              Remover tira a inscrição e o papel do usuário no produto. O produto sai da empresa
              quando nenhum outro membro dela segue nele.
            </p>
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saveMutation.isPending}>
            Cancelar
          </Button>
          <Button
            onClick={() => saveMutation.mutate(changes)}
            disabled={changes.length === 0 || saveMutation.isPending}
            className="gap-2"
          >
            {saveMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
