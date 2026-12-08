import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Search, Users, Pencil, Shield, Plus, UserPlus, Building2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Database } from "@/integrations/supabase/types";
import EditUsuarioDialog, { type EditableUser } from "@/components/admin/EditUsuarioDialog";
import { PasswordStrengthMeter } from "@/components/ui/password-strength";
import { PASSWORD_MIN_LENGTH, validatePassword } from "@/lib/password";

type AppRole = Database["public"]["Enums"]["app_role"];

async function readEdgeError(error: unknown): Promise<string> {
  const ctx = (error as { context?: { json?: () => Promise<unknown> } } | null)?.context;
  try {
    if (ctx?.json) {
      const body = (await ctx.json()) as { error?: unknown } | null;
      if (body && typeof body.error === "string" && body.error) return body.error;
    }
  } catch {
    // body wasn't JSON; fall through to raw message
  }
  return (error as Error)?.message || "Erro desconhecido";
}

const roleOptions: { value: AppRole; label: string; color: string; isInternal: boolean }[] = [
  { value: "admin", label: "Administrador", color: "bg-red-500", isInternal: true },
  { value: "director", label: "Diretor", color: "bg-purple-500", isInternal: true },
  { value: "consultant", label: "Consultor", color: "bg-cyan-500", isInternal: true },
  { value: "cs", label: "Customer Success", color: "bg-teal-500", isInternal: true },
  { value: "client", label: "Cliente", color: "bg-gray-500", isInternal: false },
];

export default function AdminUsuarios() {
  const [searchTerm, setSearchTerm] = useState("");
  const [editingUser, setEditingUser] = useState<EditableUser | null>(null);
  const [activeTab, setActiveTab] = useState<"internal" | "clients">("internal");
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [newUserData, setNewUserData] = useState({
    email: "",
    fullName: "",
    role: "" as AppRole | "",
    password: "",
    companyId: "",
  });
  const [deletingUser, setDeletingUser] = useState<{ id: string; name: string } | null>(null);
  const queryClient = useQueryClient();

  // Fetch users with companies
  const { data: users, isLoading } = useQuery({
    queryKey: ["admin-users"],
    queryFn: async () => {
      // Sem embed companies (Fase 3 TI-390: company_id é sintetizado na view
      // public.profiles e não tem FK) — nomes buscados à parte.
      const { data: profiles, error } = await supabase
        .from("profiles")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;

      const cids = Array.from(
        new Set((profiles ?? []).map((p) => p.company_id).filter(Boolean)),
      ) as string[];
      const companyById = new Map<string, { id: string; name: string | null }>();
      if (cids.length > 0) {
        const { data: comps } = await supabase
          .from("companies")
          .select("id, name")
          .in("id", cids);
        for (const c of comps ?? []) companyById.set(c.id, c);
      }
      for (const p of profiles ?? []) {
        (p as Record<string, unknown>).company = p.company_id
          ? companyById.get(p.company_id) ?? null
          : null;
      }

      // Fetch roles separately for each user. v2 read: Vanguard product only,
      // since this admin page is the Vanguard role manager. Caller is admin
      // (staff), covered by "user_roles_v2: staff manage".
      const usersWithRoles = await Promise.all(
        profiles.map(async (profile) => {
          const { data: roles } = await supabase
            .schema("shared")
            .from("user_roles_v2")
            .select("role")
            .eq("user_id", profile.id)
            .eq("product", "vanguard");
          return { ...profile, roles: roles || [] };
        })
      );

      return usersWithRoles;
    },
  });

  // Fetch companies for select
  const { data: companies } = useQuery({
    queryKey: ["admin-companies-select"],
    queryFn: async () => {
      const { data } = await supabase
        .from("companies")
        .select("id, name")
        .order("name");
      return data || [];
    },
  });

  // Create internal user mutation
  const createUserMutation = useMutation({
    mutationFn: async (data: { email: string; fullName: string; role: AppRole; password: string; companyId?: string }) => {
      const body: Record<string, string> = {
        email: data.email,
        password: data.password,
        full_name: data.fullName,
        role: data.role,
      };
      if (data.companyId) body.company_id = data.companyId;
      const response = await supabase.functions.invoke('create-user', { body });
      if (response.error) throw new Error(await readEdgeError(response.error));
      if (response.data?.error) throw new Error(response.data.error);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      toast.success("Usuário criado com sucesso!");
      setShowCreateDialog(false);
      setNewUserData({ email: "", fullName: "", role: "", password: "", companyId: "" });
    },
    onError: (error) => {
      toast.error("Erro ao criar usuário: " + error.message);
    },
  });

  // Delete user mutation
  const deleteUserMutation = useMutation({
    mutationFn: async (userId: string) => {
      const response = await supabase.functions.invoke('delete-user', {
        body: { userIds: [userId] },
      });
      if (response.error) throw response.error;
      const results = response.data?.results;
      if (results?.[0] && !results[0].success) {
        throw new Error(results[0].error || "Falha ao remover usuário");
      }
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      toast.success("Usuário removido com sucesso!");
      setDeletingUser(null);
    },
    onError: (error) => {
      toast.error("Erro ao remover: " + error.message);
    },
  });

  const handleCreateUser = () => {
    if (!newUserData.email || !newUserData.fullName || !newUserData.role || !newUserData.password) {
      toast.error("Preencha todos os campos");
      return;
    }
    const { valid, errors } = validatePassword(newUserData.password, {
      email: newUserData.email,
      name: newUserData.fullName,
    });
    if (!valid) {
      toast.error(errors[0]);
      return;
    }
    createUserMutation.mutate({
      email: newUserData.email,
      fullName: newUserData.fullName,
      role: newUserData.role as AppRole,
      password: newUserData.password,
      companyId: newUserData.companyId || undefined,
    });
  };

  // Filter users by tab and search
  const internalRoles: AppRole[] = ['admin', 'director', 'consultant', 'cs'];
  const searchLower = searchTerm.toLowerCase();

  const internalUsers = users?.filter(u => {
    const hasInternalRole = (u.roles as any[])?.some((r: any) => internalRoles.includes(r.role));
    const matchesSearch = !searchTerm ||
      u.full_name?.toLowerCase().includes(searchLower) ||
      u.email?.toLowerCase().includes(searchLower);
    return hasInternalRole && matchesSearch;
  });

  // "Clientes" = todo mundo que não é equipe interna. Inclui clientes sem
  // role vanguard e/ou sem empresa (ex.: cadastros Maestro/Atlas que nunca
  // viraram empresa). Antes filtrávamos por roles.length > 0 && all 'client',
  // o que escondia esses usuários órfãos em ambas as abas.
  const clientUsers = users?.filter(u => {
    const hasInternalRole = (u.roles as any[])?.some((r: any) => internalRoles.includes(r.role));
    const matchesSearch = !searchTerm ||
      u.full_name?.toLowerCase().includes(searchLower) ||
      u.email?.toLowerCase().includes(searchLower) ||
      (u.company as any)?.name?.toLowerCase().includes(searchLower);
    return !hasInternalRole && matchesSearch;
  });

  const displayedUsers = activeTab === 'internal' ? internalUsers : clientUsers;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Usuários</h1>
          <p className="text-muted-foreground">Gerencie equipe interna e clientes</p>
        </div>
        <Button onClick={() => setShowCreateDialog(true)} className="gap-2 hover:opacity-90" style={{ backgroundColor: '#93000E', color: '#fff' }}>
          <UserPlus className="w-4 h-4" />
          Novo Usuário
        </Button>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "internal" | "clients")} activationMode="manual">
        <div className="flex items-center justify-between gap-4">
          <TabsList>
            <TabsTrigger value="internal" className="gap-2">
              <Shield className="w-4 h-4" />
              Equipe Interna ({internalUsers?.length || 0})
            </TabsTrigger>
            <TabsTrigger value="clients" className="gap-2">
              <Building2 className="w-4 h-4" />
              Clientes ({clientUsers?.length || 0})
            </TabsTrigger>
          </TabsList>

          {/* Search */}
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por nome ou email..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>

        <TabsContent value="internal" className="mt-4">
          <Card>
            <CardContent className="p-0">
              {isLoading ? (
                <div className="p-6 space-y-4">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <Skeleton key={i} className="h-16 w-full" />
                  ))}
                </div>
              ) : displayedUsers?.length === 0 ? (
                <div className="p-12 text-center">
                  <Users className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="font-medium mb-1">Nenhum usuário encontrado</h3>
                  <p className="text-sm text-muted-foreground mb-4">
                    {searchTerm ? "Tente outro termo de busca" : "Cadastre consultores, CS e outros membros da equipe"}
                  </p>
                  <Button onClick={() => setShowCreateDialog(true)} variant="outline" className="gap-2">
                    <Plus className="w-4 h-4" />
                    Criar Primeiro Usuário
                  </Button>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Usuário</TableHead>
                      <TableHead>Roles</TableHead>
                      <TableHead>Criado em</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {displayedUsers?.map((user) => (
                      <TableRow key={user.id}>
                        <TableCell>
                          <div>
                            <p className="font-medium">{user.full_name || "Sem nome"}</p>
                            <p className="text-sm text-muted-foreground">{user.email}</p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {(user.roles as any[])?.map((r: any) => {
                              const config = roleOptions.find((o) => o.value === r.role);
                              return (
                                <Badge
                                  key={r.role}
                                  variant="secondary"
                                  className={`${config?.color} text-white text-xs`}
                                >
                                  {config?.label || r.role}
                                </Badge>
                              );
                            })}
                            {(!user.roles || (user.roles as any[]).length === 0) && (
                              <span className="text-muted-foreground text-sm">-</span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          {new Date(user.created_at).toLocaleDateString("pt-BR")}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setEditingUser(user as EditableUser)}
                            >
                              <Pencil className="w-4 h-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="text-destructive hover:text-destructive"
                              onClick={() => setDeletingUser({ id: user.id, name: user.full_name || user.email })}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="clients" className="mt-4">
          <Card>
            <CardContent className="p-0">
              {isLoading ? (
                <div className="p-6 space-y-4">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <Skeleton key={i} className="h-16 w-full" />
                  ))}
                </div>
              ) : displayedUsers?.length === 0 ? (
                <div className="p-12 text-center">
                  <Building2 className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="font-medium mb-1">Nenhum cliente encontrado</h3>
                  <p className="text-sm text-muted-foreground">
                    {searchTerm ? "Tente outro termo de busca" : "Clientes são cadastrados via Empresas"}
                  </p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Usuário</TableHead>
                      <TableHead>Empresa</TableHead>
                      <TableHead>Criado em</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {displayedUsers?.map((user) => (
                      <TableRow key={user.id}>
                        <TableCell>
                          <div>
                            <p className="font-medium">{user.full_name || "Sem nome"}</p>
                            <p className="text-sm text-muted-foreground">{user.email}</p>
                          </div>
                        </TableCell>
                        <TableCell>
                          {(user.company as any)?.name || (
                            <span className="text-muted-foreground">Sem empresa</span>
                          )}
                        </TableCell>
                        <TableCell>
                          {new Date(user.created_at).toLocaleDateString("pt-BR")}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => setEditingUser(user as EditableUser)}
                            >
                              <Pencil className="w-4 h-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="text-destructive hover:text-destructive"
                              onClick={() => setDeletingUser({ id: user.id, name: user.full_name || user.email })}
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Create User Dialog */}
      <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Novo Usuário</DialogTitle>
            <DialogDescription>
              Cadastre membros da equipe interna ou clientes
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="fullName">Nome Completo</Label>
              <Input
                id="fullName"
                placeholder="João Silva"
                value={newUserData.fullName}
                onChange={(e) => setNewUserData(prev => ({ ...prev, fullName: e.target.value }))}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="joao@empresa.com"
                value={newUserData.email}
                onChange={(e) => setNewUserData(prev => ({ ...prev, email: e.target.value }))}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="password">Senha Inicial</Label>
              <Input
                id="password"
                type="password"
                placeholder={`Mínimo ${PASSWORD_MIN_LENGTH} caracteres`}
                value={newUserData.password}
                onChange={(e) => setNewUserData(prev => ({ ...prev, password: e.target.value }))}
              />
              <PasswordStrengthMeter
                password={newUserData.password}
                email={newUserData.email}
                name={newUserData.fullName}
              />
            </div>

            <div className="grid gap-2">
              <Label>Função Principal</Label>
              <Select
                value={newUserData.role}
                onValueChange={(v: AppRole) => setNewUserData(prev => ({ ...prev, role: v }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione a função..." />
                </SelectTrigger>
                <SelectContent>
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

            {newUserData.role === "client" && (
              <div className="grid gap-2">
                <Label>Empresa</Label>
                <Select
                  value={newUserData.companyId || "__none__"}
                  onValueChange={(v) => setNewUserData(prev => ({ ...prev, companyId: v === "__none__" ? "" : v }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione uma empresa" />
                  </SelectTrigger>
                  <SelectContent>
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
            <Button variant="outline" onClick={() => setShowCreateDialog(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handleCreateUser}
              disabled={createUserMutation.isPending}
            >
              {createUserMutation.isPending ? "Criando..." : "Criar Usuário"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deletingUser} onOpenChange={(open) => !open && setDeletingUser(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover usuário</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que deseja remover <strong>{deletingUser?.name}</strong>? Esta ação
              irá excluir o usuário, suas roles, onboarding e vínculos. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteUserMutation.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteUserMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (deletingUser) deleteUserMutation.mutate(deletingUser.id);
              }}
            >
              {deleteUserMutation.isPending ? "Removendo..." : "Remover"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Edit Dialog (shared with CS) */}
      <EditUsuarioDialog
        open={!!editingUser}
        onOpenChange={(open) => { if (!open) setEditingUser(null); }}
        user={editingUser}
        mode="admin"
      />
    </div>
  );
}
