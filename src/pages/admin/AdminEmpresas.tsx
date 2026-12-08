import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ConfirmSaveDialog } from "@/components/shared/ConfirmSaveDialog";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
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
import { Plus, Search, Building2, Pencil, Users, Trash2, Eye, Link2, Unlink, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { Database } from "@/integrations/supabase/types";
import { JOURNEY_STATUSES, JOURNEY_STATUS_LABELS, JOURNEY_STATUS_COLORS } from "@/lib/journey-status";
import { cnpjDigits, formatCNPJ, isValidCNPJ } from "@/lib/br-cnpj";
import { PASSWORD_MIN_LENGTH, validatePassword } from "@/lib/password";
import { PasswordStrengthMeter } from "@/components/ui/password-strength";
import { SkeletonRows, SkeletonCards } from "@/components/shared/Skeletons";

type JourneyStatus = Database["public"]["Enums"]["journey_status"];
type AppRole = Database["public"]["Enums"]["app_role"];

const journeyStatusOptions = JOURNEY_STATUSES.map(status => ({
  value: status,
  label: JOURNEY_STATUS_LABELS[status],
  color: JOURNEY_STATUS_COLORS[status],
}));

const roleOptions: { value: AppRole; label: string }[] = [
  { value: "client", label: "Cliente" },
  { value: "admin", label: "Administrador" },
  { value: "director", label: "Diretor" },
  { value: "consultant", label: "Consultor" },
  { value: "cs", label: "CS" },
];

interface UserFormData {
  email: string;
  password: string;
  full_name: string;
  phone: string;
  role: AppRole;
}

const initialUserData: UserFormData = {
  email: "",
  password: "",
  full_name: "",
  phone: "",
  role: "client",
};

interface CompanyFormData {
  name: string;
  trading_name: string;
  cnpj: string;
  segment: string;
  number_employees: string;
  website: string;
  journey_status: JourneyStatus;
}

const initialFormData: CompanyFormData = {
  name: "",
  trading_name: "",
  cnpj: "",
  segment: "",
  number_employees: "",
  website: "",
  journey_status: "client_pending_approval",
};

export default function AdminEmpresas() {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState("");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState<string | null>(null);
  const [formData, setFormData] = useState<CompanyFormData>(initialFormData);
  const [addUsers, setAddUsers] = useState(false);
  const [users, setUsers] = useState<UserFormData[]>([{ ...initialUserData }]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [linkEmail, setLinkEmail] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const queryClient = useQueryClient();

  // Fetch companies
  const { data: companies, isLoading } = useQuery({
    queryKey: ["admin-companies"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("*")
        .order("created_at", { ascending: false });
      
      if (error) throw error;
      return data;
    },
  });

  // All client profiles, indexed by company — lets the search match a
  // company by the e-mail (or name) of any user linked to it.
  const { data: companyContactsById } = useQuery({
    queryKey: ["admin-companies-contacts"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("company_id, email, full_name")
        .not("company_id", "is", null);
      if (error) throw error;
      const map = new Map<string, string[]>();
      for (const p of data ?? []) {
        const terms = map.get(p.company_id) ?? [];
        if (p.email) terms.push(p.email.toLowerCase());
        if (p.full_name) terms.push(p.full_name.toLowerCase());
        map.set(p.company_id, terms);
      }
      return map;
    },
  });

  const { data: consultantNameByCompany } = useQuery({
    queryKey: ["admin-companies-consultants"],
    queryFn: async () => {
      const [teamRes, sessionsRes] = await Promise.all([
        supabase
          .from("company_team_members")
          .select("company_id, user_id, is_primary")
          .eq("role", "consultant")
          .order("is_primary", { ascending: false }),
        supabase
          .from("consulting_sessions")
          .select("company_id, consultant_id, session_date")
          .not("consultant_id", "is", null)
          .order("session_date", { ascending: false }),
      ]);
      if (teamRes.error) throw teamRes.error;
      if (sessionsRes.error) throw sessionsRes.error;

      const consultantIdByCompany = new Map<string, string>();
      for (const m of teamRes.data ?? []) {
        if (!consultantIdByCompany.has(m.company_id)) consultantIdByCompany.set(m.company_id, m.user_id);
      }
      for (const sess of sessionsRes.data ?? []) {
        if (!consultantIdByCompany.has(sess.company_id)) consultantIdByCompany.set(sess.company_id, sess.consultant_id);
      }

      const consultantIds = Array.from(new Set(consultantIdByCompany.values()));
      if (consultantIds.length === 0) return new Map<string, string>();

      const { data: profiles, error } = await supabase
        .from("profiles")
        .select("id, full_name")
        .in("id", consultantIds);
      if (error) throw error;

      const nameById = new Map((profiles ?? []).map((prof) => [prof.id, prof.full_name]));
      const map = new Map<string, string>();
      for (const [companyId, userId] of consultantIdByCompany) {
        const name = nameById.get(userId);
        if (name) map.set(companyId, name);
      }
      return map;
    },
  });

  // Users tied to the company being edited: pertença em shared.users_companies
  // (Fase 3 TI-390 — não existe mais dono via profiles.company_id; o vínculo
  // mais antigo ganha o badge "Primeiro vínculo" só como referência).
  const { data: linkedUsers = [], isLoading: isLoadingLinked } = useQuery({
    queryKey: ["admin-empresa-linked-users", editingCompany],
    enabled: !!editingCompany,
    queryFn: async () => {
      const { data: memberRows, error: membersError } = await supabase
        .schema("shared")
        .from("users_companies")
        .select("user_id, granted_at")
        .eq("company_id", editingCompany!)
        .order("granted_at", { ascending: true });
      if (membersError) throw membersError;

      const memberIds = (memberRows ?? []).map((m) => m.user_id);
      if (memberIds.length === 0) return [];

      const { data: memberProfiles, error: memberProfilesError } =
        await supabase
          .from("profiles")
          .select("id, email, full_name, created_at")
          .in("id", memberIds);
      if (memberProfilesError) throw memberProfilesError;

      const profById = new Map((memberProfiles ?? []).map((p) => [p.id, p]));
      return memberIds
        .map((id, idx) => {
          const p = profById.get(id);
          return p ? { ...p, isOwner: idx === 0 } : null;
        })
        .filter(Boolean) as Array<{ id: string; email: string | null; full_name: string | null; created_at: string; isOwner: boolean }>;
    },
  });

  // Produtos da empresa (Fase 2 TI-390): entitlements em company_entitlements.
  // Staff lê tudo pela policy "cs and consultants read all"/"staff manage".
  const { data: companyEntitlements = [], isLoading: isLoadingEnts } = useQuery({
    queryKey: ["admin-empresa-entitlements", editingCompany],
    enabled: !!editingCompany,
    queryFn: async () => {
      const { data, error } = await supabase
        .schema("shared")
        .from("company_entitlements")
        .select("product, status, plan_id")
        .eq("company_id", editingCompany!);
      if (error) throw error;
      return (data ?? []) as Array<{ product: string; status: string; plan_id: string }>;
    },
  });

  // Liga/desliga produto da empresa via RPCs canônicas por empresa.
  const toggleProductMutation = useMutation({
    mutationFn: async (params: { product: string; enable: boolean; planCode?: string }) => {
      if (!editingCompany) throw new Error("Empresa não selecionada");
      const { product, enable, planCode } = params;
      if (enable) {
        const { error } = await supabase.rpc("grant_company_product" as never, {
          p_company_id: editingCompany,
          p_product: product,
          p_plan_code: planCode ?? null,
        } as never);
        if (error) throw error;
      } else {
        const { error } = await supabase.rpc("revoke_company_product" as never, {
          p_company_id: editingCompany,
          p_product: product,
        } as never);
        if (error) throw error;
      }
    },
    onSuccess: (_d, vars) => {
      toast.success(vars.enable ? "Produto liberado para a empresa." : "Produto revogado da empresa.");
      queryClient.invalidateQueries({ queryKey: ["admin-empresa-entitlements", editingCompany] });
      queryClient.invalidateQueries({ queryKey: ["cadastros-multi-product"] });
      queryClient.invalidateQueries({ queryKey: ["company-products"] });
    },
    onError: (err: any) => {
      toast.error(err?.message ?? "Erro ao alterar produto da empresa");
    },
  });

  // Link an existing auth user (by email) to the company being edited —
  // pertença em shared.users_companies (Fases 2–3 TI-390). Os produtos que o
  // membro enxerga vêm dos entitlements DA EMPRESA (company_entitlements),
  // geridos na seção "Produtos da empresa" abaixo.
  const linkMutation = useMutation({
    mutationFn: async (email: string) => {
      if (!editingCompany) throw new Error("Empresa não selecionada");
      const normalized = email.trim().toLowerCase();
      if (!normalized) throw new Error("Informe um e-mail");

      const { data: target, error: lookupError } = await supabase
        .from("profiles")
        .select("id, email")
        .ilike("email", normalized)
        .maybeSingle();
      if (lookupError) throw lookupError;
      if (!target) throw new Error(`Nenhum usuário com e-mail ${normalized}`);

      // Já é membro? (linha de pertença em users_companies desta empresa)
      const { data: existing, error: existingError } = await supabase
        .schema("shared")
        .from("users_companies")
        .select("user_id")
        .eq("company_id", editingCompany)
        .eq("user_id", target.id)
        .limit(1);
      if (existingError) throw existingError;
      if (existing && existing.length > 0) {
        throw new Error("Usuário já vinculado a esta empresa");
      }

      const { data: authData } = await supabase.auth.getUser();
      const grantedBy = authData?.user?.id ?? null;

      const { error: insertError } = await supabase
        .schema("shared")
        .from("users_companies")
        .upsert(
          {
            company_id: editingCompany,
            user_id: target.id,
            granted_by: grantedBy,
          },
          { onConflict: "company_id,user_id", ignoreDuplicates: true },
        );
      if (insertError) throw insertError;

      return target;
    },
    onSuccess: (user) => {
      toast.success(`${user.email} vinculado à empresa.`);
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      setLinkEmail("");
      queryClient.invalidateQueries({
        queryKey: ["admin-empresa-linked-users", editingCompany],
      });
      queryClient.invalidateQueries({ queryKey: ["cadastros-multi-product"] });
    },
    onError: (err: any) => {
      toast.error(err?.message ?? "Erro ao vincular usuário");
    },
  });

  // Unlink a MEMBER: remove sua linha de pertença em users_companies desta
  // empresa. Não mexe em profiles.company_id (o dono é imutável e não é
  // desvinculável por aqui). Não deleta o usuário.
  const unlinkMutation = useMutation({
    mutationFn: async (userId: string) => {
      if (!editingCompany) throw new Error("Empresa não selecionada");
      const { error } = await supabase
        .schema("shared")
        .from("users_companies")
        .delete()
        .eq("company_id", editingCompany)
        .eq("user_id", userId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Usuário desvinculado.");
      queryClient.invalidateQueries({
        queryKey: ["admin-empresa-linked-users", editingCompany],
      });
      queryClient.invalidateQueries({ queryKey: ["cadastros-multi-product"] });
    },
    onError: (err: any) => {
      toast.error(err?.message ?? "Erro ao desvincular usuário");
    },
  });

  // Create/Update company mutation
  const saveMutation = useMutation({
    mutationFn: async (data: CompanyFormData) => {
      const payload = {
        ...data,
        cnpj: data.cnpj?.trim() ? cnpjDigits(data.cnpj) : null,
      };
      if (editingCompany) {
        const { error } = await supabase
          .from("companies")
          .update(payload)
          .eq("id", editingCompany);
        if (error) throw error;
        return { id: editingCompany };
      } else {
        const { data: newCompany, error } = await supabase
          .from("companies")
          .insert(payload)
          .select()
          .single();
        if (error) throw error;
        return newCompany;
      }
    },
  });

  const handleOpenCreate = () => {
    setEditingCompany(null);
    setFormData(initialFormData);
    setAddUsers(false);
    setUsers([{ ...initialUserData }]);
    setIsDialogOpen(true);
  };

  const handleOpenEdit = (company: any) => {
    setEditingCompany(company.id);
    setFormData({
      name: company.name || "",
      trading_name: company.trading_name || "",
      cnpj: company.cnpj ? formatCNPJ(company.cnpj) : "",
      segment: company.segment || "",
      number_employees: company.number_employees || "",
      website: company.website || "",
      journey_status: company.journey_status || "lead",
    });
    setAddUsers(false);
    setUsers([{ ...initialUserData }]);
    setIsDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setIsDialogOpen(false);
    setEditingCompany(null);
    setFormData(initialFormData);
    setAddUsers(false);
    setUsers([{ ...initialUserData }]);
    setLinkEmail("");
  };

  const addUserField = () => {
    setUsers([...users, { ...initialUserData }]);
  };

  const removeUserField = (index: number) => {
    if (users.length > 1) {
      setUsers(users.filter((_, i) => i !== index));
    }
  };

  const updateUser = (index: number, field: keyof UserFormData, value: string) => {
    const updated = [...users];
    updated[index] = { ...updated[index], [field]: value };
    setUsers(updated);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      toast.error("Nome da empresa é obrigatório");
      return;
    }

    // CNPJ é opcional, mas se preenchido precisa estar no formato válido (14 dígitos).
    if (formData.cnpj.trim() && !isValidCNPJ(formData.cnpj)) {
      toast.error("CNPJ inválido — informe os 14 dígitos");
      return;
    }

    // Validate users if adding
    if (addUsers && !editingCompany) {
      for (let i = 0; i < users.length; i++) {
        const user = users[i];
        if (!user.email.trim()) {
          toast.error(`Email do usuário ${i + 1} é obrigatório`);
          return;
        }
        const { valid, errors } = validatePassword(user.password, {
          email: user.email,
          name: user.full_name,
          company: formData.name,
        });
        if (!valid) {
          toast.error(`Senha do usuário ${i + 1}: ${errors[0]}`);
          return;
        }
      }
    }

    // Edit existente: pede confirmação antes (regra suprema — propaga pra
    // todos os produtos). Create empresa nova vai direto.
    if (editingCompany) {
      setConfirmOpen(true);
      return;
    }
    await actuallySave();
  };

  const actuallySave = async () => {
    setIsSubmitting(true);
    try {
      const company = await saveMutation.mutateAsync(formData);

      if (addUsers && !editingCompany && company.id) {
        for (const user of users) {
          const response = await supabase.functions.invoke("create-user", {
            body: {
              email: user.email,
              password: user.password,
              full_name: user.full_name,
              phone: user.phone,
              company_id: company.id,
              role: user.role,
            },
          });

          if (response.error) {
            toast.error(`Erro ao criar usuário ${user.email}: ${response.error.message}`);
          }
        }
      }

      queryClient.invalidateQueries({ queryKey: ["admin-companies"] });
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      toast.success(editingCompany ? "Empresa atualizada!" : "Empresa e usuários criados!");
      setConfirmOpen(false);
      handleCloseDialog();
    } catch (error: any) {
      toast.error("Erro ao salvar: " + error.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filter companies
  const filteredCompanies = companies?.filter((c) => {
    const term = searchTerm.toLowerCase();
    return (
      c.name.toLowerCase().includes(term) ||
      c.trading_name?.toLowerCase().includes(term) ||
      c.cnpj?.includes(searchTerm) ||
      consultantNameByCompany?.get(c.id)?.toLowerCase().includes(term) ||
      companyContactsById?.get(c.id)?.some((t) => t.includes(term))
    );
  });

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Empresas</h1>
          <p className="text-muted-foreground">Gerencie empresas e clientes</p>
        </div>
        <Button onClick={handleOpenCreate} className="gap-2">
          <Plus className="w-4 h-4" />
          Nova Empresa
        </Button>
      </div>

      {/* Search */}
      <Card>
        <CardContent className="pt-6">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Buscar por empresa, CNPJ, consultor, cliente ou e-mail..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-4">
              {[1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : filteredCompanies?.length === 0 ? (
            <div className="p-12 text-center">
              <Building2 className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="font-medium mb-1">Nenhuma empresa encontrada</h3>
              <p className="text-sm text-muted-foreground">
                {searchTerm ? "Tente outro termo de busca" : "Clique em 'Nova Empresa' para adicionar"}
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Empresa</TableHead>
                  <TableHead>CNPJ</TableHead>
                  <TableHead>Segmento</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Criado em</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredCompanies?.map((company) => {
                  const statusConfig = journeyStatusOptions.find(
                    (s) => s.value === company.journey_status
                  );
                  // Churn = journey_status 'churned' (setado ao clicar em Registrar
                  // Churn). is_active false sozinho NÃO é churn.
                  const isChurned = company.journey_status === "churned";
                  return (
                    <TableRow
                      key={company.id}
                      className={
                        isChurned
                          ? "bg-red-500/5 hover:bg-red-500/10 outline outline-2 -outline-offset-1 outline-red-500"
                          : undefined
                      }
                    >
                      <TableCell>
                        <div>
                          <p className="font-medium">{company.name}</p>
                          {company.trading_name && (
                            <p className="text-sm text-muted-foreground">
                              {company.trading_name}
                            </p>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <p className="font-mono text-sm">{company.cnpj || "-"}</p>
                        {consultantNameByCompany?.get(company.id) && (
                          <p className="text-xs text-muted-foreground">
                            Consultor: {consultantNameByCompany.get(company.id)}
                          </p>
                        )}
                      </TableCell>
                      <TableCell>{company.segment || "-"}</TableCell>
                      <TableCell>
                        {isChurned ? (
                          <Badge className="bg-red-600 text-white gap-1">
                            <AlertTriangle className="w-3 h-3" />
                            Churn
                          </Badge>
                        ) : (
                          <Badge
                            variant="secondary"
                            className={`${statusConfig?.color} text-white`}
                          >
                            {statusConfig?.label || company.journey_status}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        {new Date(company.created_at).toLocaleDateString("pt-BR")}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => navigate(`/vanguard/empresas/${company.id}`)}
                            title="Ver detalhes"
                          >
                            <Eye className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleOpenEdit(company)}
                            title="Editar"
                          >
                            <Pencil className="w-4 h-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Create/Edit Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingCompany ? "Editar Empresa" : "Nova Empresa"}
            </DialogTitle>
            <DialogDescription>
              {editingCompany ? "Atualize os dados da empresa" : "Cadastre empresa e usuários de uma só vez"}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit}>
            <div className="grid gap-4 py-4">
              {/* Company Section */}
              <div className="space-y-4">
                <h3 className="font-medium flex items-center gap-2">
                  <Building2 className="w-4 h-4" />
                  Dados da Empresa
                </h3>
                
                <div className="grid gap-2">
                  <Label htmlFor="name">Razão Social *</Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="Nome da empresa"
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="trading_name">Nome Fantasia</Label>
                  <Input
                    id="trading_name"
                    value={formData.trading_name}
                    onChange={(e) => setFormData({ ...formData, trading_name: e.target.value })}
                    placeholder="Nome fantasia"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="cnpj">CNPJ</Label>
                    <Input
                      id="cnpj"
                      value={formData.cnpj}
                      onChange={(e) => setFormData({ ...formData, cnpj: formatCNPJ(e.target.value) })}
                      placeholder="00.000.000/0000-00"
                      inputMode="numeric"
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="number_employees">Porte</Label>
                    <Select
                      value={formData.number_employees}
                      onValueChange={(value) => setFormData({ ...formData, number_employees: value })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Selecione" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="MEI">MEI</SelectItem>
                        <SelectItem value="ME">ME (Microempresa)</SelectItem>
                        <SelectItem value="EPP">EPP (Pequeno Porte)</SelectItem>
                        <SelectItem value="PME">PME (11-50)</SelectItem>
                        <SelectItem value="Médio">Médio (51-200)</SelectItem>
                        <SelectItem value="Grande">Grande (200+)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="segment">Segmento</Label>
                    <Input
                      id="segment"
                      value={formData.segment}
                      onChange={(e) => setFormData({ ...formData, segment: e.target.value })}
                      placeholder="Ex: Tecnologia"
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="journey_status">Status</Label>
                    <Select
                      value={formData.journey_status}
                      onValueChange={(value: JourneyStatus) => 
                        setFormData({ ...formData, journey_status: value })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {journeyStatusOptions.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="website">Website</Label>
                  <Input
                    id="website"
                    value={formData.website}
                    onChange={(e) => setFormData({ ...formData, website: e.target.value })}
                    placeholder="https://exemplo.com.br"
                  />
                </div>
              </div>

              {/* Linked users section — only when editing an existing company.
                  Lets admin attach an existing auth user (by email) without
                  going through create-user (which deletes/recreates the user). */}
              {editingCompany && (
                <div className="border-t pt-4 space-y-3">
                  <h3 className="font-medium flex items-center gap-2">
                    <Users className="w-4 h-4" />
                    Usuários vinculados
                  </h3>

                  {isLoadingLinked ? (
                    <SkeletonRows rows={3} rowClassName="h-12" />
                  ) : linkedUsers.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Nenhum usuário vinculado a esta empresa ainda.
                    </p>
                  ) : (
                    <ul className="divide-y rounded-md border">
                      {linkedUsers.map((u: any) => (
                        <li
                          key={u.id}
                          className="flex items-center justify-between px-3 py-2"
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-medium truncate flex items-center gap-2">
                              {u.full_name || "(sem nome)"}
                              {u.isOwner && (
                                <Badge variant="secondary" className="shrink-0">
                                  Primeiro vínculo
                                </Badge>
                              )}
                            </div>
                            <p className="text-xs text-muted-foreground truncate">
                              {u.email}
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="gap-1 text-destructive hover:text-destructive"
                            disabled={
                              unlinkMutation.isPending &&
                              unlinkMutation.variables === u.id
                            }
                            onClick={() => unlinkMutation.mutate(u.id)}
                          >
                            <Unlink className="w-3.5 h-3.5" />
                            Desvincular
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="space-y-2">
                    <Label htmlFor="link-email" className="text-xs">
                      Vincular usuário existente por e-mail
                    </Label>
                    <div className="flex gap-2">
                      <Input
                        id="link-email"
                        type="email"
                        value={linkEmail}
                        onChange={(e) => setLinkEmail(e.target.value)}
                        placeholder="usuario@exemplo.com"
                        disabled={linkMutation.isPending}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        className="gap-1 shrink-0"
                        disabled={
                          linkMutation.isPending || !linkEmail.trim()
                        }
                        onClick={() => linkMutation.mutate(linkEmail)}
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        {linkMutation.isPending ? "Vinculando..." : "Vincular"}
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      O usuário precisa já existir. Ele é vinculado como{" "}
                      <strong>membro</strong> (a empresa passa a aparecer no
                      switcher dele, com os produtos da empresa) — sem alterar
                      a senha nem os vínculos dele com outras empresas.
                    </p>
                  </div>

                  {/* Produtos da empresa (Fase 2 TI-390): entitlements em
                      company_entitlements, via grant/revoke_company_product. */}
                  <div className="border-t pt-4 space-y-2">
                    <Label className="text-sm font-medium">
                      Produtos da empresa
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      Todos os usuários vinculados herdam os produtos ativos da
                      empresa.
                    </p>
                    {isLoadingEnts ? (
                      <SkeletonCards count={4} columns={2} cardClassName="h-16" />
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        {(
                          [
                            { slug: "vanguard", label: "Vanguard" },
                            { slug: "core", label: "CORE" },
                            { slug: "maestro", label: "Maestro" },
                            { slug: "atlas", label: "Atlas" },
                            { slug: "salus", label: "Pulso" },
                            { slug: "match", label: "Match" },
                          ] as const
                        ).map((p) => {
                          const ent = companyEntitlements.find(
                            (e) => e.product === p.slug,
                          );
                          const active =
                            ent?.status === "active" || ent?.status === "trialing";
                          return (
                            <div
                              key={p.slug}
                              className="flex items-center justify-between rounded-md border px-3 py-2"
                            >
                              <span className="text-sm">{p.label}</span>
                              <Button
                                type="button"
                                variant={active ? "secondary" : "outline"}
                                size="sm"
                                disabled={toggleProductMutation.isPending}
                                onClick={() =>
                                  toggleProductMutation.mutate({
                                    product: p.slug,
                                    enable: !active,
                                    // Maestro pago exige plano; default pro.
                                    planCode: p.slug === "maestro" ? "pro" : undefined,
                                  })
                                }
                              >
                                {active ? "Revogar" : "Liberar"}
                              </Button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Users Section - Only for new companies */}
              {!editingCompany && (
                <>
                  <div className="border-t pt-4">
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="addUsers"
                        checked={addUsers}
                        onCheckedChange={(checked) => setAddUsers(checked === true)}
                      />
                      <Label htmlFor="addUsers" className="cursor-pointer flex items-center gap-2">
                        <Users className="w-4 h-4" />
                        Cadastrar usuários junto com a empresa
                      </Label>
                    </div>
                  </div>

                  {addUsers && (
                    <div className="space-y-4 border rounded-lg p-4 bg-muted/30">
                      <div className="flex items-center justify-between">
                        <h3 className="font-medium flex items-center gap-2">
                          <Users className="w-4 h-4" />
                          Usuários ({users.length})
                        </h3>
                        <Button type="button" variant="outline" size="sm" onClick={addUserField}>
                          <Plus className="w-3 h-3 mr-1" />
                          Adicionar Usuário
                        </Button>
                      </div>

                      {users.map((user, index) => (
                        <div key={index} className="grid gap-3 p-3 border rounded-lg bg-background">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-medium text-muted-foreground">
                              Usuário {index + 1}
                            </span>
                            {users.length > 1 && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6"
                                onClick={() => removeUserField(index)}
                              >
                                <Trash2 className="w-3 h-3 text-destructive" />
                              </Button>
                            )}
                          </div>
                          
                          <div className="grid grid-cols-2 gap-3">
                            <div className="grid gap-1">
                              <Label className="text-xs">Nome Completo</Label>
                              <Input
                                value={user.full_name}
                                onChange={(e) => updateUser(index, "full_name", e.target.value)}
                                placeholder="Nome do usuário"
                              />
                            </div>
                            <div className="grid gap-1">
                              <Label className="text-xs">Telefone</Label>
                              <Input
                                value={user.phone}
                                onChange={(e) => updateUser(index, "phone", e.target.value)}
                                placeholder="(00) 00000-0000"
                              />
                            </div>
                          </div>
                          
                          <div className="grid grid-cols-2 gap-3">
                            <div className="grid gap-1">
                              <Label className="text-xs">Email *</Label>
                              <Input
                                type="email"
                                value={user.email}
                                onChange={(e) => updateUser(index, "email", e.target.value)}
                                placeholder="email@empresa.com"
                              />
                            </div>
                            <div className="grid gap-1">
                              <Label className="text-xs">Senha *</Label>
                              <Input
                                type="password"
                                value={user.password}
                                onChange={(e) => updateUser(index, "password", e.target.value)}
                                placeholder={`Mínimo ${PASSWORD_MIN_LENGTH} caracteres`}
                              />
                              <PasswordStrengthMeter
                                password={user.password}
                                email={user.email}
                                name={user.full_name}
                                company={formData.name}
                              />
                            </div>
                          </div>
                          
                          <div className="grid gap-1">
                            <Label className="text-xs">Perfil/Role</Label>
                            <Select
                              value={user.role}
                              onValueChange={(value: AppRole) => updateUser(index, "role", value)}
                            >
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {roleOptions.map((opt) => (
                                  <SelectItem key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={handleCloseDialog}>
                Cancelar
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Salvando..." : (addUsers && !editingCompany ? "Criar Empresa e Usuários" : "Salvar")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmSaveDialog
        open={confirmOpen}
        onOpenChange={(o) => !isSubmitting && setConfirmOpen(o)}
        entityType="empresa"
        entityName={formData.name?.trim() || undefined}
        onConfirm={actuallySave}
        saving={isSubmitting}
      />
    </div>
  );
}