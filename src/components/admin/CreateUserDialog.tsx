import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { PASSWORD_MIN_LENGTH, validatePassword } from "@/lib/password";
import { PasswordStrengthMeter } from "@/components/ui/password-strength";
import { Database } from "@/integrations/supabase/types";

type AppRole = Database["public"]["Enums"]["app_role"];

async function readEdgeError(error: unknown): Promise<{ message: string; code?: string }> {
  const ctx = (error as { context?: { json?: () => Promise<unknown> } } | null)?.context;
  try {
    if (ctx?.json) {
      const body = (await ctx.json()) as { error?: unknown; code?: unknown } | null;
      if (body && typeof body.error === "string" && body.error) {
        return {
          message: body.error,
          code: typeof body.code === "string" ? body.code : undefined,
        };
      }
    }
  } catch {
    // body wasn't JSON; fall through to raw message
  }
  return { message: (error as Error)?.message || "Erro desconhecido" };
}

class EdgeFunctionError extends Error {
  code?: string;
  constructor(message: string, code?: string) {
    super(message);
    this.code = code;
  }
}

const roleOptions: { value: AppRole; label: string; color: string }[] = [
  { value: "admin", label: "Administrador", color: "bg-red-500" },
  { value: "director", label: "Diretor", color: "bg-purple-500" },
  { value: "consultant", label: "Consultor", color: "bg-cyan-500" },
  { value: "cs", label: "Customer Success", color: "bg-teal-500" },
  { value: "client", label: "Cliente", color: "bg-gray-500" },
];

interface CreateUserDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /**
   * Chamado após criação bem-sucedida. Use para invalidar queries adicionais
   * no contexto que abriu o dialog (ex: lista do hub vs lista do AdminUsuarios).
   */
  onCreated?: () => void;
  /** Tema do portal (ex.: "core-theme dark" no Hub) — Dialog e Selects renderizam no body, fora do shell. */
  dialogClassName?: string;
}

const INITIAL_DATA = {
  email: "",
  fullName: "",
  role: "" as AppRole | "",
  password: "",
  companyId: "",
};

export function CreateUserDialog({ open, onOpenChange, onCreated, dialogClassName }: CreateUserDialogProps) {
  const queryClient = useQueryClient();
  const [data, setData] = useState(INITIAL_DATA);

  // Reset form when the dialog closes.
  const handleOpenChange = (next: boolean) => {
    if (!next) setData(INITIAL_DATA);
    onOpenChange(next);
  };

  // Fetch companies for the client → company select. Same shape as
  // AdminUsuarios uses, deduped by reusing the same query key.
  const { data: companies } = useQuery({
    queryKey: ["admin-companies-select"],
    queryFn: async () => {
      const { data } = await supabase
        .from("companies")
        .select("id, name")
        .order("name");
      return data || [];
    },
    enabled: open,
  });

  const createUserMutation = useMutation({
    mutationFn: async (payload: {
      email: string;
      fullName: string;
      role: AppRole;
      password: string;
      companyId?: string;
    }) => {
      const body: Record<string, string> = {
        email: payload.email,
        password: payload.password,
        full_name: payload.fullName,
        role: payload.role,
      };
      if (payload.companyId) body.company_id = payload.companyId;
      const response = await supabase.functions.invoke("create-user", { body });
      if (response.error) {
        const { message, code } = await readEdgeError(response.error);
        throw new EdgeFunctionError(message, code);
      }
      if (response.data?.error) throw new Error(response.data.error);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      queryClient.invalidateQueries({ queryKey: ["hub-users"] });
      toast.success("Usuário criado com sucesso!");
      setData(INITIAL_DATA);
      onOpenChange(false);
      onCreated?.();
    },
    onError: (error) => {
      if (error instanceof EdgeFunctionError && error.code === "email_taken") {
        toast.error(error.message);
        return;
      }
      toast.error("Erro ao criar usuário: " + error.message);
    },
  });

  const handleSubmit = () => {
    if (!data.email || !data.fullName || !data.role || !data.password) {
      toast.error("Preencha todos os campos");
      return;
    }
    const { valid, errors } = validatePassword(data.password, {
      email: data.email,
      name: data.fullName,
    });
    if (!valid) {
      toast.error(errors[0]);
      return;
    }
    createUserMutation.mutate({
      email: data.email,
      fullName: data.fullName,
      role: data.role as AppRole,
      password: data.password,
      companyId: data.companyId || undefined,
    });
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className={cn("sm:max-w-md", dialogClassName)}>
        <DialogHeader>
          <DialogTitle>Novo Usuário</DialogTitle>
          <DialogDescription>
            Cadastre membros da equipe interna ou clientes
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-4">
          <div className="grid gap-2">
            <Label htmlFor="create-user-fullName">Nome Completo</Label>
            <Input
              id="create-user-fullName"
              placeholder="João Silva"
              value={data.fullName}
              onChange={(e) => setData((d) => ({ ...d, fullName: e.target.value }))}
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="create-user-email">Email</Label>
            <Input
              id="create-user-email"
              type="email"
              placeholder="joao@empresa.com"
              value={data.email}
              onChange={(e) => setData((d) => ({ ...d, email: e.target.value }))}
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="create-user-password">Senha Inicial</Label>
            <Input
              id="create-user-password"
              type="password"
              placeholder={`Mínimo ${PASSWORD_MIN_LENGTH} caracteres`}
              value={data.password}
              onChange={(e) => setData((d) => ({ ...d, password: e.target.value }))}
            />
            <PasswordStrengthMeter
              password={data.password}
              email={data.email}
              name={data.fullName}
            />
          </div>

          <div className="grid gap-2">
            <Label>Função Principal</Label>
            <Select
              value={data.role}
              onValueChange={(v: AppRole) => setData((d) => ({ ...d, role: v }))}
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecione a função..." />
              </SelectTrigger>
              <SelectContent className={dialogClassName}>
                {roleOptions.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    <div className="flex items-center gap-2">
                      <div className={`w-2 h-2 rounded-full ${opt.color}`} />
                      {opt.label}
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {data.role === "client" && (
            <div className="grid gap-2">
              <Label>Empresa</Label>
              <Select
                value={data.companyId || "__none__"}
                onValueChange={(v) =>
                  setData((d) => ({ ...d, companyId: v === "__none__" ? "" : v }))
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione uma empresa" />
                </SelectTrigger>
                <SelectContent className={dialogClassName}>
                  <SelectItem value="__none__">Nenhuma</SelectItem>
                  {companies?.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => handleOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={handleSubmit} disabled={createUserMutation.isPending}>
            {createUserMutation.isPending ? "Criando..." : "Criar Usuário"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
