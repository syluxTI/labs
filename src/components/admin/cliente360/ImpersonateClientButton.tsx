import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { LogIn, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { impersonateUser } from "@/lib/impersonation";

interface ClientLogin {
  id: string;
  email: string;
  full_name: string | null;
}

/**
 * "Acessar como cliente" button (BRL-46) for internal staff (admin/consultant/
 * cs). Resolves the Vanguard client login(s) for the company, lets the staff
 * member pick one when there are several, then mints a session via the
 * `vanguard-impersonate` edge function and switches into the client account.
 *
 * `returnPath`/`returnLabel` control where the "exit" button sends them back —
 * admin and consultant company pages live on different routes, so each caller
 * passes its own. Defaults match the admin portal for back-compat.
 */
export function ImpersonateClientButton({
  companyId,
  companyName,
  returnPath,
  returnLabel,
  dialogClassName,
}: {
  companyId: string;
  companyName: string;
  returnPath?: string;
  returnLabel?: string;
  /** Tema do portal (ex.: "core-theme dark" no Hub) — o Dialog renderiza no body, fora do shell. */
  dialogClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { data: logins = [], isLoading } = useQuery({
    queryKey: ["company-client-logins", companyId],
    enabled: open,
    queryFn: async (): Promise<ClientLogin[]> => {
      const { data: profiles, error } = await supabase
        .from("profiles")
        .select("id, email, full_name")
        .eq("company_id", companyId)
        .order("created_at", { ascending: true });
      if (error) throw error;
      if (!profiles?.length) return [];

      // Keep only *client* logins (never internal staff). Espelha a regra da
      // edge function vanguard-impersonate (TI-414): papel `client` de
      // QUALQUER produto qualifica — um cliente só do Maestro
      // (maestro:client, sem papel vanguard) também é acessável — e qualquer
      // papel não-client em qualquer produto marca staff e exclui.
      const ids = profiles.map((p) => p.id);
      const { data: roles, error: rolesErr } = await supabase
        .schema("shared")
        .from("user_roles_v2")
        .select("user_id, role")
        .in("user_id", ids);
      if (rolesErr) throw rolesErr;

      const clientIds = new Set<string>();
      const staffIds = new Set<string>();
      for (const r of roles ?? []) {
        if (r.role === "client") clientIds.add(r.user_id);
        else staffIds.add(r.user_id);
      }
      return profiles.filter(
        (p) => clientIds.has(p.id) && !staffIds.has(p.id),
      ) as ClientLogin[];
    },
  });

  // Auto-select when there's exactly one login.
  useEffect(() => {
    if (logins.length === 1) setSelectedId(logins[0].id);
  }, [logins]);

  const handleConfirm = async () => {
    if (!selectedId) return;
    setSubmitting(true);
    try {
      // Hard-redirects into the client portal on success.
      await impersonateUser({
        userId: selectedId,
        companyId,
        clientLabel: companyName,
        returnPath,
        returnLabel,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível acessar a conta.");
      setSubmitting(false);
    }
  };

  return (
    <>
      <Button
        variant="outline"
        size="sm"
        className="gap-2"
        onClick={() => setOpen(true)}
      >
        <LogIn className="w-4 h-4" />
        Acessar como cliente
      </Button>

      <Dialog open={open} onOpenChange={(v) => !submitting && setOpen(v)}>
        <DialogContent className={dialogClassName}>
          <DialogHeader>
            <DialogTitle>Acessar como cliente</DialogTitle>
            <DialogDescription>
              Você vai entrar no sistema como este cliente para ver exatamente o que
              ele vê. Use o botão "{returnLabel ?? "Voltar ao Admin"}" para retornar à sua conta.
            </DialogDescription>
          </DialogHeader>

          {isLoading ? (
            <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" />
              Buscando logins do cliente…
            </div>
          ) : logins.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">
              Esta empresa não possui um usuário cliente vinculado.
            </p>
          ) : (
            <RadioGroup
              value={selectedId ?? undefined}
              onValueChange={setSelectedId}
              className="py-2 space-y-1"
            >
              {logins.map((login) => (
                <Label
                  key={login.id}
                  htmlFor={login.id}
                  className="flex items-center gap-3 rounded-md border p-3 cursor-pointer hover:bg-accent/50"
                >
                  <RadioGroupItem value={login.id} id={login.id} />
                  <span className="flex flex-col">
                    <span className="text-sm font-medium">
                      {login.full_name || login.email}
                    </span>
                    <span className="text-xs text-muted-foreground">{login.email}</span>
                  </span>
                </Label>
              ))}
            </RadioGroup>
          )}

          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={submitting}>
              Cancelar
            </Button>
            <Button
              onClick={handleConfirm}
              disabled={!selectedId || submitting || logins.length === 0}
              className="gap-2"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              Acessar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
