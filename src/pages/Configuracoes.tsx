import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { Settings, User, Camera, Loader2, Save, Mail, Lock } from "lucide-react";
import { toast } from "sonner";
import { uploadAvatarImage } from "@/lib/image-upload";
import { CompanyInfoCard, type CompanyUpdates } from "@/components/conta/CompanyInfoCard";
import { formatBrPhoneInput, brPhoneToE164 } from "@/lib/br-phone";
import { edgeFunctionErrorMessage } from "@/lib/edge-function-error";
import { PasswordStrengthMeter, usePasswordCheck } from "@/components/ui/password-strength";
import { checkPasswordLeaked, validatePassword, LEAKED_PASSWORD_MESSAGE, PASSWORD_MIN_LENGTH } from "@/lib/password";

export default function Configuracoes() {
  const { user, company } = useAuthContext();
  // Co-propriedade (Fases 2–3 TI-390): não existe mais "dono" — todo membro
  // da empresa ativa pode editar os dados dela. A empresa ativa sempre vem
  // das pertenças do usuário (users_companies), e o RLS de shared.companies
  // (user_owns_company = pertença) aceita o UPDATE de qualquer membro.
  const isCompanyOwner = !!company;
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ── Profile query ──
  const { data: currentProfile } = useQuery({
    queryKey: ["user-profile", user?.id],
    queryFn: async () => {
      if (!user?.id) return null;
      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, email, phone, avatar_url, bio, instagram_personal, linkedin_personal, tiktok_personal")
        .eq("id", user.id)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!user?.id,
  });

  // ── Company query ──
  const { data: companyData } = useQuery({
    queryKey: ["company-settings", company?.id],
    queryFn: async () => {
      if (!company?.id) return null;
      const { data, error } = await supabase
        .from("companies")
        .select("id, name, trading_name, cnpj, segment, number_employees, website, instagram_handle, linkedin_handle, tiktok_handle, current_monthly_revenue, projected_annual_revenue, average_ticket, services_description")
        .eq("id", company.id)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!company?.id,
  });

  // ── Profile state ──
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [bio, setBio] = useState("");
  // Redes pessoais (BRL-223 Fase 2b): colunas novas em shared.profiles,
  // usadas pelo Maestro e demais produtos.
  const [instagramPersonal, setInstagramPersonal] = useState("");
  const [linkedinPersonal, setLinkedinPersonal] = useState("");
  const [tiktokPersonal, setTiktokPersonal] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [uploading, setUploading] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [confirmEmail, setConfirmEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  useEffect(() => {
    if (currentProfile) {
      setName(currentProfile.full_name || "");
      setPhone(formatBrPhoneInput(currentProfile.phone || ""));
      setBio(currentProfile.bio || "");
      setInstagramPersonal(currentProfile.instagram_personal || "");
      setLinkedinPersonal(currentProfile.linkedin_personal || "");
      setTiktokPersonal(currentProfile.tiktok_personal || "");
      setAvatarUrl(currentProfile.avatar_url || "");
    }
  }, [currentProfile]);

  // ── Mutations ──

  const updateProfileMutation = useMutation({
    mutationFn: async () => {
      if (!user?.id) throw new Error("Usuário não encontrado");
      const { error } = await supabase
        .from("profiles")
        .update({
          full_name: name,
          phone: brPhoneToE164(phone),
          bio,
          avatar_url: avatarUrl,
          instagram_personal: instagramPersonal.trim() || null,
          linkedin_personal: linkedinPersonal.trim() || null,
          tiktok_personal: tiktokPersonal.trim() || null,
        })
        .eq("id", user.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["user-profile"] });
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      toast.success("Perfil atualizado com sucesso!");
    },
    onError: () => {
      toast.error("Erro ao atualizar perfil");
    },
  });

  // BRL-202: troca de email confirmada SOMENTE pelo email atual (antigo).
  // A edge function request-email-change envia o link para a caixa atual;
  // como o novo endereço nunca é verificado, o campo de confirmação abaixo
  // protege contra typo (um erro aqui trocaria o login para um email errado).
  const updateEmailMutation = useMutation({
    mutationFn: async () => {
      const email = newEmail.trim().toLowerCase();
      if (!email) throw new Error("Email não pode ser vazio");
      if (email !== confirmEmail.trim().toLowerCase()) {
        throw new Error("Os emails digitados não coincidem");
      }
      const { data, error } = await supabase.functions.invoke("request-email-change", {
        body: { new_email: email },
      });
      if (error) {
        throw new Error(await edgeFunctionErrorMessage(error, "Erro ao solicitar a troca de email"));
      }
      if (data?.error) throw new Error(data.error);
    },
    onSuccess: () => {
      toast.success(`Enviamos um link de confirmação para o seu email atual (${user?.email}). A troca acontece após a confirmação.`);
      setNewEmail("");
      setConfirmEmail("");
    },
    onError: (error: any) => {
      toast.error(error?.message || "Erro ao solicitar a troca de email");
    },
  });

  const newPasswordCheck = usePasswordCheck(newPassword, { email: user?.email });

  const updatePasswordMutation = useMutation({
    mutationFn: async () => {
      const { valid, errors } = validatePassword(newPassword, { email: user?.email });
      if (!valid) throw new Error(errors[0]);
      if (newPassword !== confirmPassword) throw new Error("As senhas não coincidem");
      if (newPassword === currentPassword) throw new Error("A nova senha deve ser diferente da atual");
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: user?.email || "",
        password: currentPassword,
      });
      if (signInError) throw new Error("Senha atual incorreta");
      // Falha em aberto: se o HIBP estiver indisponível, `leaked` vem false e a
      // troca segue — a política estrutural acima é a garantia que não abre mão.
      const { leaked } = await checkPasswordLeaked(newPassword);
      if (leaked) throw new Error(LEAKED_PASSWORD_MESSAGE);
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Senha atualizada com sucesso!");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    },
    onError: (error: any) => {
      toast.error(error?.message || "Erro ao atualizar senha");
    },
  });

  const updateCompanyMutation = useMutation({
    mutationFn: async (updates: CompanyUpdates) => {
      if (!company?.id) throw new Error("Empresa não encontrada");
      const { error } = await supabase
        .from("companies")
        .update(updates)
        .eq("id", company.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company-settings"] });
      queryClient.invalidateQueries({ queryKey: ["company"] });
      queryClient.invalidateQueries({ queryKey: ["user-companies"] });
      toast.success("Dados da empresa atualizados com sucesso!");
    },
    onError: () => {
      toast.error("Erro ao atualizar os dados da empresa");
    },
  });

  const handleUploadAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user?.id) return;
    setUploading(true);
    try {
      const publicUrl = await uploadAvatarImage(user.id, file);
      setAvatarUrl(publicUrl);
      toast.success("Foto enviada! Clique em Salvar para confirmar.");
    } catch (err: any) {
      toast.error(err?.message || "Erro ao enviar foto");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Settings className="w-6 h-6 text-primary" />
        <div>
          <h1 className="text-2xl font-bold">Configurações</h1>
          <p className="text-muted-foreground text-sm">Gerencie seu perfil, empresa e conta</p>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* ── Left Column ── */}
        <div className="space-y-6">
          {/* Personal Info */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <User className="w-4 h-4" />
                Informações Pessoais
              </CardTitle>
              <CardDescription>Atualize sua foto e dados básicos</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex items-center gap-4">
                <div className="relative">
                  <Avatar className="h-20 w-20">
                    <AvatarImage src={avatarUrl} />
                    <AvatarFallback className="text-lg">
                      {(name || "U").substring(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="absolute bottom-0 right-0 h-7 w-7 rounded-full bg-primary text-primary-foreground flex items-center justify-center hover:bg-primary/90 transition-colors"
                    disabled={uploading}
                  >
                    {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
                  </button>
                  <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleUploadAvatar} />
                </div>
                <div>
                  <p className="font-medium">{name || "Seu nome"}</p>
                  <p className="text-sm text-muted-foreground">{user?.email}</p>
                </div>
              </div>
              <Separator />
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Nome completo</Label>
                  <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Seu nome" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone">Telefone</Label>
                  <Input id="phone" type="tel" inputMode="numeric" value={phone} onChange={(e) => setPhone(formatBrPhoneInput(e.target.value))} placeholder="(11) 99999-9999" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="bio">Bio / Sobre você</Label>
                  <Textarea id="bio" value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Conte um pouco sobre você..." rows={3} />
                </div>
                <Separator />
                <p className="text-xs text-muted-foreground">
                  Redes pessoais — usadas pelos produtos (ex.: análises do Maestro).
                </p>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="instagram-personal">Instagram pessoal</Label>
                    <Input id="instagram-personal" value={instagramPersonal} onChange={(e) => setInstagramPersonal(e.target.value)} placeholder="@seuperfil" />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="tiktok-personal">TikTok pessoal</Label>
                    <Input id="tiktok-personal" value={tiktokPersonal} onChange={(e) => setTiktokPersonal(e.target.value)} placeholder="@seuperfil" />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="linkedin-personal">LinkedIn pessoal</Label>
                  <Input id="linkedin-personal" value={linkedinPersonal} onChange={(e) => setLinkedinPersonal(e.target.value)} placeholder="https://linkedin.com/in/voce" />
                </div>
              </div>
              <div className="flex justify-end">
                <Button onClick={() => updateProfileMutation.mutate()} disabled={updateProfileMutation.isPending} className="gap-2">
                  {updateProfileMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  Salvar Perfil
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Company Info — editável para o dono; read-only para sócios */}
          {company && companyData && (
            <CompanyInfoCard
              company={companyData}
              isOwner={isCompanyOwner}
              onSave={(updates) => updateCompanyMutation.mutate(updates)}
              saving={updateCompanyMutation.isPending}
            />
          )}

          {/* "Adicionar empresa" mudou para /selecionar-empresa (BRL-310) —
              a criação de empresa acontece na seleção, junto do fluxo de
              primeiro acesso. */}
        </div>

        {/* ── Right Column ── */}
        <div className="space-y-6">
          {/* Email */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Mail className="w-4 h-4" />
                Alterar Email
              </CardTitle>
              <CardDescription>
                Email atual: <strong>{user?.email}</strong>
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="newEmail">Novo email</Label>
                <Input id="newEmail" type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="novoemail@exemplo.com" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirmEmail">Confirmar novo email</Label>
                <Input id="confirmEmail" type="email" value={confirmEmail} onChange={(e) => setConfirmEmail(e.target.value)} placeholder="repita o novo email" />
              </div>
              <p className="text-xs text-muted-foreground">
                O link de confirmação será enviado para o seu email atual. A troca só acontece depois que você confirmar por lá.
              </p>
              <div className="flex justify-end">
                <Button onClick={() => updateEmailMutation.mutate()} disabled={updateEmailMutation.isPending || !newEmail.trim() || !confirmEmail.trim()} variant="outline" className="gap-2">
                  {updateEmailMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
                  Alterar Email
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Password */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Lock className="w-4 h-4" />
                Alterar Senha
              </CardTitle>
              <CardDescription>Atualize sua senha de acesso</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="currentPassword">Senha atual</Label>
                <Input id="currentPassword" type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder="••••••••" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="newPassword">Nova senha</Label>
                <Input id="newPassword" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder={`Mínimo ${PASSWORD_MIN_LENGTH} caracteres`} autoComplete="new-password" />
                <PasswordStrengthMeter password={newPassword} check={newPasswordCheck} email={user?.email} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirmPassword">Confirmar nova senha</Label>
                <Input id="confirmPassword" type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Repita a nova senha" />
              </div>
              <div className="flex justify-end">
                <Button onClick={() => updatePasswordMutation.mutate()} disabled={updatePasswordMutation.isPending || !currentPassword || !newPassword || !confirmPassword || !newPasswordCheck.acceptable} variant="outline" className="gap-2">
                  {updatePasswordMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
                  Alterar Senha
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
