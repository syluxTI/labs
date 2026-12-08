import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { Key, Shield, Target } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { validatePassword } from "@/lib/password";
import { PasswordStrengthMeter } from "@/components/ui/password-strength";
import { Database } from "@/integrations/supabase/types";
import { ConfirmSaveDialog } from "@/components/shared/ConfirmSaveDialog";
import { cnpjDigits, formatCNPJ, isValidCNPJ } from "@/lib/br-cnpj";
import { formatBrPhoneInput, brPhoneToE164 } from "@/lib/br-phone";
import {
  ESPECIALIDADES_ATIVAS,
  ESPECIALIDADE_LABELS,
  type Especialidade,
} from "@/lib/consultant-specialties";
import {
  useConsultantSpecialties,
  useUpdateConsultantSpecialties,
} from "@/hooks/useConsultantSpecialties";

type AppRole = Database["public"]["Enums"]["app_role"];

export interface EditableUser {
  id: string;
  full_name?: string | null;
  email?: string | null;
  phone?: string | null;
  company_id?: string | null;
  roles?: { role: AppRole }[];
}

interface EditUsuarioDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: EditableUser | null;
  mode: "admin" | "cs";
  /**
   * No modo admin, se quem edita pode trocar o papel (Função) e as
   * especialidades Core. `false` para o CS no Hub: ele edita dados, e-mail,
   * senha, empresa e contato como o admin, mas não promove ninguém.
   * Default `true` (comportamento do admin).
   */
  canChangeRole?: boolean;
  onSaved?: () => void;
  /** Tema do portal (ex.: "core-theme dark" no Hub) — Dialog, Selects e confirmação renderizam no body, fora do shell. */
  dialogClassName?: string;
}

const roleOptions: { value: AppRole; label: string; color: string; isInternal: boolean }[] = [
  { value: "admin", label: "Administrador", color: "bg-red-500", isInternal: true },
  { value: "director", label: "Diretor", color: "bg-purple-500", isInternal: true },
  { value: "consultant", label: "Consultor", color: "bg-cyan-500", isInternal: true },
  { value: "cs", label: "Customer Success", color: "bg-teal-500", isInternal: true },
  { value: "client", label: "Cliente", color: "bg-gray-500", isInternal: false },
];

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

const emptyCompanyData = {
  name: "",
  trading_name: "",
  cnpj: "",
  segment: "",
  number_employees: "",
  website: "",
  instagram_handle: "",
  years_in_business: "",
  current_monthly_revenue: "",
  projected_annual_revenue: "",
  average_ticket: "",
  has_partners: "" as "" | "true" | "false",
  main_pain_points: "",
  vanguard_expectations: "",
  services_description: "",
};

const emptyContactData = {
  id: null as string | null,
  name: "",
  email: "",
  phone: "",
  role: "",
  address: "",
  birth_date: "",
  marital_status: "",
  children: "" as "" | "true" | "false",
  instagram_handle: "",
};

export default function EditUsuarioDialog({
  open,
  onOpenChange,
  user,
  mode,
  canChangeRole = true,
  onSaved,
  dialogClassName,
}: EditUsuarioDialogProps) {
  const queryClient = useQueryClient();
  const isAdminMode = mode === "admin";
  const canEditRole = isAdminMode && canChangeRole;

  const [selectedRole, setSelectedRole] = useState<AppRole | "">("");
  const [selectedCompany, setSelectedCompany] = useState<string>("");
  // Admin pode criar uma empresa nova e vinculá-la a um cliente que ainda não
  // tem empresa (ex.: cadastros Maestro/Atlas órfãos). Liga as abas Empresa/Contato.
  const [creatingCompany, setCreatingCompany] = useState(false);
  const [editTab, setEditTab] = useState<string>("user");
  const [editFormData, setEditFormData] = useState({
    full_name: "",
    email: "",
    phone: "",
    newPassword: "",
  });
  const [editCompanyData, setEditCompanyData] = useState(emptyCompanyData);
  const [editContactData, setEditContactData] = useState(emptyContactData);
  const [confirmOpen, setConfirmOpen] = useState(false);

  // Especialidades Core — só editáveis para consultores (BRL-5).
  const [specialties, setSpecialties] = useState<Especialidade[]>([]);
  const specialtiesQuery = useConsultantSpecialties(user?.id, {
    enabled: open && isAdminMode,
  });
  const updateSpecialtiesMutation = useUpdateConsultantSpecialties();

  useEffect(() => {
    if (open) setSpecialties(specialtiesQuery.data ?? []);
  }, [open, user?.id, specialtiesQuery.data]);

  // Companies select (admin only — CS doesn't reassign companies)
  const { data: companies } = useQuery({
    queryKey: ["admin-companies-select"],
    enabled: isAdminMode && open,
    queryFn: async () => {
      const { data } = await supabase
        .from("companies")
        .select("id, name")
        .order("name");
      return data || [];
    },
  });

  // Reset edit tab when no company is selected nor being created (admin only)
  useEffect(() => {
    if (isAdminMode && !selectedCompany && !creatingCompany && editTab !== "user") {
      setEditTab("user");
    }
  }, [isAdminMode, selectedCompany, creatingCompany, editTab]);

  // Load user data when dialog opens
  useEffect(() => {
    if (!open || !user) return;

    setSelectedCompany(user.company_id || "");
    setCreatingCompany(false);
    setSelectedRole((user.roles?.[0]?.role as AppRole) || "");
    setEditFormData({
      full_name: user.full_name || "",
      email: user.email || "",
      phone: formatBrPhoneInput(user.phone || ""),
      newPassword: "",
    });
    setEditTab("user");

    if (isAdminMode && user.company_id) {
      void loadCompanyAndContact(user.company_id);
    } else {
      setEditCompanyData(emptyCompanyData);
      setEditContactData(emptyContactData);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, user?.id, isAdminMode]);

  const loadCompanyAndContact = async (companyId: string) => {
    const { data: comp } = await supabase
      .from("companies")
      .select("*")
      .eq("id", companyId)
      .single();
    // Dores/expectativas vivem em vanguard.company_data (BRL-295).
    const { data: vp } = await supabase
      .schema("vanguard")
      .from("company_data" as never)
      .select("main_pain_points, vanguard_expectations")
      .eq("company_id", companyId)
      .maybeSingle<{ main_pain_points: string | null; vanguard_expectations: string | null }>();
    if (comp) {
      setEditCompanyData({
        name: comp.name || "",
        trading_name: comp.trading_name || "",
        cnpj: comp.cnpj ? formatCNPJ(comp.cnpj) : "",
        segment: comp.segment || "",
        number_employees: comp.number_employees || "",
        website: comp.website || "",
        instagram_handle: comp.instagram_handle || "",
        years_in_business: comp.years_in_business != null ? String(comp.years_in_business) : "",
        current_monthly_revenue: comp.current_monthly_revenue != null ? String(comp.current_monthly_revenue) : "",
        projected_annual_revenue: comp.projected_annual_revenue != null ? String(comp.projected_annual_revenue) : "",
        average_ticket: comp.average_ticket != null ? String(comp.average_ticket) : "",
        has_partners: comp.has_partners != null ? (String(comp.has_partners) as "true" | "false") : "",
        main_pain_points: vp?.main_pain_points || "",
        vanguard_expectations: vp?.vanguard_expectations || "",
        services_description: comp.services_description || "",
      });
    }
    const { data: contact } = await supabase
      .from("company_contacts")
      .select("*")
      .eq("company_id", companyId)
      .order("is_primary", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (contact) {
      setEditContactData({
        id: contact.id,
        name: contact.name || "",
        email: contact.email || "",
        phone: contact.phone || "",
        role: contact.role || "",
        address: contact.address || "",
        birth_date: contact.birth_date || "",
        marital_status: contact.marital_status || "",
        children: contact.children != null ? (String(contact.children) as "true" | "false") : "",
        instagram_handle: contact.instagram_handle || "",
      });
    } else {
      setEditContactData(emptyContactData);
    }
  };

  // ── Mutations ─────────────────────────────────────────
  const updateProfileMutation = useMutation({
    mutationFn: async ({
      userId,
      full_name,
      email,
      originalEmail,
      phone,
      companyId,
    }: {
      userId: string;
      full_name: string;
      email: string;
      originalEmail: string;
      phone: string;
      companyId: string | null;
    }) => {
      const emailChanged = email.trim().toLowerCase() !== (originalEmail || "").trim().toLowerCase();

      if (emailChanged) {
        const response = await supabase.functions.invoke("update-user-email", {
          body: { userId, email },
        });
        if (response.error) throw new Error(await readEdgeError(response.error));
        if (response.data?.error) throw new Error(response.data.error);
      }

      const updatePayload: Record<string, unknown> = {
        full_name,
        email,
        phone: brPhoneToE164(phone),
      };
      // Only admin can reassign company
      if (isAdminMode) updatePayload.company_id = companyId;

      const { error } = await supabase
        .from("profiles")
        .update(updatePayload)
        .eq("id", userId);
      if (error) throw error;
    },
    onError: (error) => {
      toast.error("Erro: " + (error as Error).message);
    },
  });

  const changeRoleMutation = useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: AppRole }) => {
      // v2: papel por produto; 'director' colapsa em 'admin' no vocabulário v2
      // (mesmo mapeamento de shared.map_legacy_vanguard_role).
      const v2Role = role === "director" ? "admin" : role;
      await supabase
        .schema("shared")
        .from("user_roles_v2")
        .delete()
        .eq("user_id", userId)
        .eq("product", "vanguard");
      const { error } = await supabase
        .schema("shared")
        .from("user_roles_v2")
        .insert({ user_id: userId, product: "vanguard", role: v2Role });
      if (error) throw error;
    },
    onError: (error) => {
      toast.error("Erro ao atualizar role: " + (error as Error).message);
    },
  });

  const resetPasswordMutation = useMutation({
    mutationFn: async ({ userId, password }: { userId: string; password: string }) => {
      const response = await supabase.functions.invoke("reset-password", {
        body: { userId, password },
      });
      if (response.error) throw new Error(await readEdgeError(response.error));
      if (response.data?.error) throw new Error(response.data.error);
      return response.data;
    },
    onError: (error) => {
      toast.error("Erro ao alterar senha: " + (error as Error).message);
    },
  });

  const handleClose = () => {
    onOpenChange(false);
    setSelectedCompany("");
    setCreatingCompany(false);
    setEditTab("user");
    setSelectedRole("");
    setSpecialties([]);
    setEditFormData({ full_name: "", email: "", phone: "", newPassword: "" });
    setEditCompanyData(emptyCompanyData);
    setEditContactData(emptyContactData);
  };

  const handleSave = async () => {
    if (!user) return;

    // Senha é opcional aqui — em branco significa "manter a atual".
    if (editFormData.newPassword) {
      const { valid, errors } = validatePassword(editFormData.newPassword, {
        email: editFormData.email,
        name: editFormData.full_name,
      });
      if (!valid) {
        toast.error(errors[0]);
        return;
      }
    }

    if (isAdminMode && creatingCompany && !editCompanyData.name.trim()) {
      toast.error("Informe a Razão Social para criar a empresa");
      setEditTab("company");
      return;
    }

    // CNPJ é opcional, mas se preenchido precisa estar no formato válido (14 dígitos).
    if (isAdminMode && editCompanyData.cnpj.trim() && !isValidCNPJ(editCompanyData.cnpj)) {
      toast.error("CNPJ inválido — informe os 14 dígitos");
      setEditTab("company");
      return;
    }

    try {
      // 0. Create the new company first (admin only) so we can link it below.
      let resolvedCompanyId: string | null = isAdminMode
        ? selectedCompany || null
        : user.company_id ?? null;
      if (isAdminMode && creatingCompany) {
        const { data: created, error: createErr } = await supabase
          .from("companies")
          .insert({ name: editCompanyData.name.trim() } as never)
          .select("id")
          .single();
        if (createErr) throw createErr;
        resolvedCompanyId = (created as { id: string }).id;
      }

      // 1. Update profile
      await updateProfileMutation.mutateAsync({
        userId: user.id,
        full_name: editFormData.full_name,
        email: editFormData.email,
        originalEmail: user.email || "",
        phone: editFormData.phone,
        companyId: resolvedCompanyId,
      });

      // 2. Update role (admin only; o CS no Hub não troca papel)
      if (canEditRole && selectedRole) {
        const currentRole = user.roles?.[0]?.role;
        if (selectedRole !== currentRole) {
          await changeRoleMutation.mutateAsync({ userId: user.id, role: selectedRole as AppRole });
        }
      }

      // 2.5. Update Core specialties (admin only). Perder o papel de
      // consultor zera as especialidades.
      if (canEditRole) {
        const desired = selectedRole === "consultant" ? specialties : [];
        const current = specialtiesQuery.data ?? [];
        const changed =
          desired.length !== current.length ||
          desired.some((p) => !current.includes(p));
        if (changed) {
          try {
            await updateSpecialtiesMutation.mutateAsync({
              userId: user.id,
              especialidades: desired,
            });
          } catch (error) {
            toast.error("Erro ao salvar especialidades: " + (error as Error).message);
            throw error;
          }
        }
      }

      // 3. Reset password if provided
      if (editFormData.newPassword) {
        await resetPasswordMutation.mutateAsync({
          userId: user.id,
          password: editFormData.newPassword,
        });
      }

      // 4. Save company + contact (admin only)
      if (isAdminMode) {
        const companyId = resolvedCompanyId;
        if (companyId) {
          const companyPayload: Record<string, unknown> = {
            name: editCompanyData.name || undefined,
            trading_name: editCompanyData.trading_name || null,
            cnpj: editCompanyData.cnpj ? cnpjDigits(editCompanyData.cnpj) : null,
            segment: editCompanyData.segment || null,
            number_employees: editCompanyData.number_employees || null,
            website: editCompanyData.website || null,
            instagram_handle: editCompanyData.instagram_handle || null,
            years_in_business: editCompanyData.years_in_business ? Number(editCompanyData.years_in_business) : null,
            current_monthly_revenue: editCompanyData.current_monthly_revenue ? Number(editCompanyData.current_monthly_revenue) : null,
            projected_annual_revenue: editCompanyData.projected_annual_revenue ? Number(editCompanyData.projected_annual_revenue) : null,
            average_ticket: editCompanyData.average_ticket ? Number(editCompanyData.average_ticket) : null,
            has_partners: editCompanyData.has_partners ? editCompanyData.has_partners === "true" : null,
            services_description: editCompanyData.services_description || null,
          };
          await supabase.from("companies").update(companyPayload).eq("id", companyId);

          // Dores/expectativas vivem em vanguard.company_data (BRL-295).
          await supabase
            .schema("vanguard")
            .from("company_data" as never)
            .upsert(
              {
                company_id: companyId,
                main_pain_points: editCompanyData.main_pain_points || null,
                vanguard_expectations: editCompanyData.vanguard_expectations || null,
              } as never,
              { onConflict: "company_id" },
            );

          const contactPayload = {
            name: editContactData.name || editFormData.full_name,
            email: editContactData.email || null,
            phone: editContactData.phone || null,
            role: editContactData.role || null,
            address: editContactData.address || null,
            birth_date: editContactData.birth_date || null,
            marital_status: editContactData.marital_status || null,
            children: editContactData.children ? editContactData.children === "true" : null,
            instagram_handle: editContactData.instagram_handle || null,
          };
          if (editContactData.id) {
            await supabase.from("company_contacts").update(contactPayload).eq("id", editContactData.id);
          } else if (editContactData.name || editFormData.full_name) {
            await supabase.from("company_contacts").insert({
              ...contactPayload,
              company_id: companyId,
              is_primary: true,
            } as never);
          }
        }
      }

      toast.success("Usuário atualizado!");
      if (isAdminMode) {
        queryClient.invalidateQueries({ queryKey: ["admin-users"] });
        queryClient.invalidateQueries({ queryKey: ["admin-companies"] });
        queryClient.invalidateQueries({ queryKey: ["admin-companies-select"] });
      }
      onSaved?.();
      handleClose();
    } catch {
      // mutation onError already toasted
    }
  };

  const saving =
    updateProfileMutation.isPending ||
    resetPasswordMutation.isPending ||
    changeRoleMutation.isPending ||
    updateSpecialtiesMutation.isPending;

  // ── CS mode: simple dialog (Usuário + Nova Senha only) ─────────
  if (!isAdminMode) {
    return (
      <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose(); }}>
        <DialogContent className={cn("sm:max-w-lg", dialogClassName)}>
          <DialogHeader>
            <DialogTitle>Editar Cliente</DialogTitle>
            <DialogDescription>Atualize os dados do cliente ou redefina a senha</DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 py-2">
            <div className="grid gap-1">
              <Label className="text-sm">Nome Completo</Label>
              <Input
                value={editFormData.full_name}
                onChange={(e) => setEditFormData((prev) => ({ ...prev, full_name: e.target.value }))}
                placeholder="Nome do cliente"
              />
            </div>
            <div className="grid gap-1">
              <Label className="text-sm">Email</Label>
              <Input
                type="email"
                value={editFormData.email}
                onChange={(e) => setEditFormData((prev) => ({ ...prev, email: e.target.value }))}
                placeholder="email@empresa.com"
              />
            </div>
            <div className="grid gap-1">
              <Label className="text-sm">Telefone</Label>
              <Input
                type="tel"
                value={editFormData.phone}
                onChange={(e) => setEditFormData((prev) => ({ ...prev, phone: formatBrPhoneInput(e.target.value) }))}
                placeholder="(11) 99999-9999"
              />
            </div>
            <div className="grid gap-1">
              <Label className="text-sm flex items-center gap-1">
                <Key className="w-3 h-3" /> Nova Senha
              </Label>
              <Input
                type="password"
                placeholder="Em branco = manter atual"
                value={editFormData.newPassword}
                onChange={(e) => setEditFormData((prev) => ({ ...prev, newPassword: e.target.value }))}
              />
              <PasswordStrengthMeter
                password={editFormData.newPassword}
                email={editFormData.email}
                name={editFormData.full_name}
                className="mt-1"
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={handleClose} disabled={saving}>
              Cancelar
            </Button>
            <Button onClick={() => setConfirmOpen(true)} disabled={saving}>
              {saving ? "Salvando..." : "Salvar Alterações"}
            </Button>
          </DialogFooter>
        </DialogContent>
        <ConfirmSaveDialog
          open={confirmOpen}
          onOpenChange={(o) => !saving && setConfirmOpen(o)}
          entityType="usuário"
          entityName={editFormData.full_name?.trim() || user?.email || undefined}
          dialogClassName={dialogClassName}
          onConfirm={async () => {
            await handleSave();
            setConfirmOpen(false);
          }}
          saving={saving}
        />
      </Dialog>
    );
  }

  // ── Admin mode: full dialog (Usuário + Empresa + Contato) ─────
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose(); }}>
      <DialogContent className={cn("sm:max-w-4xl", dialogClassName)}>
        <DialogHeader>
          <DialogTitle>Editar Usuário</DialogTitle>
          <DialogDescription>Dados do usuário, empresa e contato</DialogDescription>
        </DialogHeader>

        <Tabs value={editTab} onValueChange={setEditTab} className="py-2">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="user">Usuário</TabsTrigger>
            <TabsTrigger value="company" disabled={!selectedCompany && !creatingCompany}>Empresa</TabsTrigger>
            <TabsTrigger value="contact" disabled={!selectedCompany && !creatingCompany}>Contato</TabsTrigger>
          </TabsList>

          {/* ── User Tab ──────────────────────── */}
          <TabsContent value="user" className="mt-4 space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <div className="grid gap-1">
                <Label className="text-sm">Nome Completo</Label>
                <Input
                  value={editFormData.full_name}
                  onChange={(e) => setEditFormData((prev) => ({ ...prev, full_name: e.target.value }))}
                  placeholder="Nome do usuário"
                />
              </div>
              <div className="grid gap-1">
                <Label className="text-sm">Email</Label>
                <Input
                  type="email"
                  value={editFormData.email}
                  onChange={(e) => setEditFormData((prev) => ({ ...prev, email: e.target.value }))}
                  placeholder="email@empresa.com"
                />
              </div>
              <div className="grid gap-1">
                <Label className="text-sm">Telefone</Label>
                <Input
                  type="tel"
                  value={editFormData.phone}
                  onChange={(e) => setEditFormData((prev) => ({ ...prev, phone: formatBrPhoneInput(e.target.value) }))}
                  placeholder="(11) 99999-9999"
                />
              </div>
              <div className="grid gap-1">
                <Label className="text-sm flex items-center gap-1">
                  <Shield className="w-3 h-3" /> Função
                </Label>
                <Select
                  value={selectedRole}
                  onValueChange={(v: AppRole) => setSelectedRole(v)}
                  disabled={!canEditRole}
                >
                  <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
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
              <div className="grid gap-1">
                <Label className="text-sm">Empresa Vinculada</Label>
                <Select
                  value={creatingCompany ? "__new__" : selectedCompany || "__none__"}
                  onValueChange={(v) => {
                    if (v === "__new__") {
                      // Criar empresa nova: limpa os campos e libera as abas Empresa/Contato.
                      setCreatingCompany(true);
                      setSelectedCompany("");
                      setEditCompanyData(emptyCompanyData);
                      setEditContactData({
                        ...emptyContactData,
                        name: editFormData.full_name,
                        email: editFormData.email,
                        phone: editFormData.phone,
                      });
                      setEditTab("company");
                      return;
                    }
                    setCreatingCompany(false);
                    const next = v === "__none__" ? "" : v;
                    setSelectedCompany(next);
                    if (next) void loadCompanyAndContact(next);
                  }}
                >
                  <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                  <SelectContent className={dialogClassName}>
                    <SelectItem value="__none__">Nenhuma</SelectItem>
                    <SelectItem value="__new__">+ Criar nova empresa</SelectItem>
                    {companies?.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1">
                <Label className="text-sm flex items-center gap-1">
                  <Key className="w-3 h-3" /> Nova Senha
                </Label>
                <Input
                  type="password"
                  placeholder="Em branco = manter atual"
                  value={editFormData.newPassword}
                  onChange={(e) => setEditFormData((prev) => ({ ...prev, newPassword: e.target.value }))}
                />
                <PasswordStrengthMeter
                  password={editFormData.newPassword}
                  email={editFormData.email}
                  name={editFormData.full_name}
                  className="mt-1"
                />
              </div>
              {canEditRole && selectedRole === "consultant" && (
                <div className="grid gap-1 col-span-3">
                  <Label className="text-sm flex items-center gap-1">
                    <Target className="w-3 h-3" /> Especialidades (Core)
                  </Label>
                  <div className="flex flex-wrap gap-2">
                    {ESPECIALIDADES_ATIVAS.map((especialidade) => {
                      const active = specialties.includes(especialidade);
                      return (
                        <Button
                          key={especialidade}
                          type="button"
                          size="sm"
                          variant={active ? "default" : "outline"}
                          onClick={() =>
                            setSpecialties((prev) =>
                              active
                                ? prev.filter((e) => e !== especialidade)
                                : [...prev, especialidade],
                            )
                          }
                        >
                          {ESPECIALIDADE_LABELS[especialidade]}
                        </Button>
                      );
                    })}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    No Core os consultores atuam por especialidade — selecione uma ou mais.
                  </p>
                </div>
              )}
            </div>
          </TabsContent>

          {/* ── Company Tab ──────────────────── */}
          <TabsContent value="company" className="mt-4 max-h-[60vh] overflow-y-auto pr-1 space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <div className="grid gap-1">
                <Label className="text-sm">Razão Social</Label>
                <Input
                  value={editCompanyData.name}
                  onChange={(e) => setEditCompanyData((prev) => ({ ...prev, name: e.target.value }))}
                />
              </div>
              <div className="grid gap-1">
                <Label className="text-sm">Nome Fantasia</Label>
                <Input
                  value={editCompanyData.trading_name}
                  onChange={(e) => setEditCompanyData((prev) => ({ ...prev, trading_name: e.target.value }))}
                />
              </div>
              <div className="grid gap-1">
                <Label className="text-sm">CNPJ</Label>
                <Input
                  value={editCompanyData.cnpj}
                  onChange={(e) => setEditCompanyData((prev) => ({ ...prev, cnpj: formatCNPJ(e.target.value) }))}
                  placeholder="00.000.000/0000-00"
                  inputMode="numeric"
                />
              </div>
              <div className="grid gap-1">
                <Label className="text-sm">Segmento</Label>
                <Input
                  value={editCompanyData.segment}
                  onChange={(e) => setEditCompanyData((prev) => ({ ...prev, segment: e.target.value }))}
                />
              </div>
              <div className="grid gap-1">
                <Label className="text-sm">Nº Funcionários</Label>
                <Input
                  value={editCompanyData.number_employees}
                  onChange={(e) => setEditCompanyData((prev) => ({ ...prev, number_employees: e.target.value }))}
                />
              </div>
              <div className="grid gap-1">
                <Label className="text-sm">Anos de Empresa</Label>
                <Input
                  type="number"
                  value={editCompanyData.years_in_business}
                  onChange={(e) => setEditCompanyData((prev) => ({ ...prev, years_in_business: e.target.value }))}
                />
              </div>
              <div className="grid gap-1">
                <Label className="text-sm">Faturamento Mensal (R$)</Label>
                <Input
                  type="number"
                  value={editCompanyData.current_monthly_revenue}
                  onChange={(e) => setEditCompanyData((prev) => ({ ...prev, current_monthly_revenue: e.target.value }))}
                />
              </div>
              <div className="grid gap-1">
                <Label className="text-sm">Meta Anual (R$)</Label>
                <Input
                  type="number"
                  value={editCompanyData.projected_annual_revenue}
                  onChange={(e) => setEditCompanyData((prev) => ({ ...prev, projected_annual_revenue: e.target.value }))}
                />
              </div>
              <div className="grid gap-1">
                <Label className="text-sm">Ticket Médio (R$)</Label>
                <Input
                  type="number"
                  value={editCompanyData.average_ticket}
                  onChange={(e) => setEditCompanyData((prev) => ({ ...prev, average_ticket: e.target.value }))}
                />
              </div>
              <div className="grid gap-1">
                <Label className="text-sm">Sócios?</Label>
                <Select
                  value={editCompanyData.has_partners || "__none__"}
                  onValueChange={(v) =>
                    setEditCompanyData((prev) => ({
                      ...prev,
                      has_partners: v === "__none__" ? "" : (v as "true" | "false"),
                    }))
                  }
                >
                  <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                  <SelectContent className={dialogClassName}>
                    <SelectItem value="__none__">—</SelectItem>
                    <SelectItem value="true">Sim</SelectItem>
                    <SelectItem value="false">Não</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1">
                <Label className="text-sm">Website</Label>
                <Input
                  value={editCompanyData.website}
                  onChange={(e) => setEditCompanyData((prev) => ({ ...prev, website: e.target.value }))}
                  placeholder="https://..."
                />
              </div>
              <div className="grid gap-1">
                <Label className="text-sm">Instagram</Label>
                <Input
                  value={editCompanyData.instagram_handle}
                  onChange={(e) => setEditCompanyData((prev) => ({ ...prev, instagram_handle: e.target.value }))}
                  placeholder="@empresa"
                />
              </div>
            </div>
            <div className="grid gap-1">
              <Label className="text-sm">Serviços / Descrição</Label>
              <Textarea
                value={editCompanyData.services_description}
                onChange={(e) => setEditCompanyData((prev) => ({ ...prev, services_description: e.target.value }))}
                rows={2}
              />
            </div>
            <div className="grid gap-1">
              <Label className="text-sm">Dores Principais</Label>
              <Textarea
                value={editCompanyData.main_pain_points}
                onChange={(e) => setEditCompanyData((prev) => ({ ...prev, main_pain_points: e.target.value }))}
                rows={2}
              />
            </div>
            <div className="grid gap-1">
              <Label className="text-sm">Expectativas com o Vanguard</Label>
              <Textarea
                value={editCompanyData.vanguard_expectations}
                onChange={(e) => setEditCompanyData((prev) => ({ ...prev, vanguard_expectations: e.target.value }))}
                rows={2}
              />
            </div>
          </TabsContent>

          {/* ── Contact Tab ─────────────────── */}
          <TabsContent value="contact" className="mt-4 space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <div className="grid gap-1">
                <Label className="text-sm">Nome</Label>
                <Input
                  value={editContactData.name}
                  onChange={(e) => setEditContactData((prev) => ({ ...prev, name: e.target.value }))}
                />
              </div>
              <div className="grid gap-1">
                <Label className="text-sm">Email</Label>
                <Input
                  type="email"
                  value={editContactData.email}
                  onChange={(e) => setEditContactData((prev) => ({ ...prev, email: e.target.value }))}
                />
              </div>
              <div className="grid gap-1">
                <Label className="text-sm">Telefone</Label>
                <Input
                  type="tel"
                  value={editContactData.phone}
                  onChange={(e) => setEditContactData((prev) => ({ ...prev, phone: e.target.value }))}
                />
              </div>
              <div className="grid gap-1">
                <Label className="text-sm">Cargo</Label>
                <Input
                  value={editContactData.role}
                  onChange={(e) => setEditContactData((prev) => ({ ...prev, role: e.target.value }))}
                />
              </div>
              <div className="grid gap-1">
                <Label className="text-sm">Nascimento</Label>
                <Input
                  type="date"
                  value={editContactData.birth_date}
                  onChange={(e) => setEditContactData((prev) => ({ ...prev, birth_date: e.target.value }))}
                />
              </div>
              <div className="grid gap-1">
                <Label className="text-sm">Estado Civil</Label>
                <Select
                  value={editContactData.marital_status || "__none__"}
                  onValueChange={(v) =>
                    setEditContactData((prev) => ({ ...prev, marital_status: v === "__none__" ? "" : v }))
                  }
                >
                  <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                  <SelectContent className={dialogClassName}>
                    <SelectItem value="__none__">—</SelectItem>
                    <SelectItem value="solteiro">Solteiro(a)</SelectItem>
                    <SelectItem value="casado">Casado(a)</SelectItem>
                    <SelectItem value="uniao_estavel">União Estável</SelectItem>
                    <SelectItem value="divorciado">Divorciado(a)</SelectItem>
                    <SelectItem value="viuvo">Viúvo(a)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1">
                <Label className="text-sm">Filhos?</Label>
                <Select
                  value={editContactData.children || "__none__"}
                  onValueChange={(v) =>
                    setEditContactData((prev) => ({
                      ...prev,
                      children: v === "__none__" ? "" : (v as "true" | "false"),
                    }))
                  }
                >
                  <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
                  <SelectContent className={dialogClassName}>
                    <SelectItem value="__none__">—</SelectItem>
                    <SelectItem value="true">Sim</SelectItem>
                    <SelectItem value="false">Não</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1">
                <Label className="text-sm">Instagram</Label>
                <Input
                  value={editContactData.instagram_handle}
                  onChange={(e) => setEditContactData((prev) => ({ ...prev, instagram_handle: e.target.value }))}
                  placeholder="@contato"
                />
              </div>
            </div>
            <div className="grid gap-1">
              <Label className="text-sm">Endereço</Label>
              <Input
                value={editContactData.address}
                onChange={(e) => setEditContactData((prev) => ({ ...prev, address: e.target.value }))}
              />
            </div>
          </TabsContent>
        </Tabs>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={handleClose} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={() => setConfirmOpen(true)} disabled={saving}>
            {saving ? "Salvando..." : "Salvar Alterações"}
          </Button>
        </DialogFooter>
      </DialogContent>
      <ConfirmSaveDialog
        open={confirmOpen}
        onOpenChange={(o) => !saving && setConfirmOpen(o)}
        entityType={isAdminMode ? "cliente" : "usuário"}
        entityName={editFormData.full_name?.trim() || user?.email || undefined}
        dialogClassName={dialogClassName}
        onConfirm={async () => {
          await handleSave();
          setConfirmOpen(false);
        }}
        saving={saving}
      />
    </Dialog>
  );
}
