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
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { User, Camera, X, Plus, Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { captureError } from "@/lib/sentry";
import { uploadAvatarImage } from "@/lib/image-upload";
import { ESPECIALIDADE_LABELS } from "@/lib/consultant-specialties";
import { useConsultantSpecialties } from "@/hooks/useConsultantSpecialties";
import { formatBrPhoneInput, brPhoneToE164 } from "@/lib/br-phone";
import { AlterarSenhaCard } from "@/components/conta/AlterarSenhaCard";
import { GoogleCalendarCard } from "./GoogleCalendarCard";

// Sugestões do campo livre legado (staff_profiles.specialties) — só CS.
// Consultor usa o catálogo canônico shared.specialties (chips abaixo).
const SPECIALTY_OPTIONS = [
  "Vendas B2B",
  "Marketing Digital",
  "Processos",
  "Gestão de Pessoas",
  "Finanças",
  "Estratégia",
  "Customer Success",
  "Growth",
  "E-commerce",
  "Inside Sales",
  "Outbound",
  "Inbound Marketing",
  "CRM",
  "Automação",
];

/**
 * Configurações de perfil do consultor/CS — migradas de
 * pages/consultor/ConsultorConfiguracoes.tsx para a aba Configurações do Hub.
 * O header da aba fica no ConfiguracoesTab; aqui só os cards.
 */
export function PerfilSettings() {
  const { user, profile, isConsultant } = useAuthContext();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Fetch extended profile: shared fields from profiles, staff fields from staff_profiles
  const { data: extendedProfile } = useQuery({
    queryKey: ['consultant-profile', user?.id],
    queryFn: async () => {
      if (!user?.id) return null;
      const [profileRes, staffRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, full_name, email, phone, avatar_url')
          .eq('id', user.id)
          .single(),
        supabase
          .from('staff_profiles')
          .select('bio, specialties')
          .eq('id', user.id)
          .single(),
      ]);
      if (profileRes.error) throw profileRes.error;
      return { ...profileRes.data, ...staffRes.data };
    },
    enabled: !!user?.id,
  });

  const [name, setName] = useState(profile?.full_name || "");
  const [bio, setBio] = useState("");
  const [phone, setPhone] = useState(formatBrPhoneInput(profile?.phone || ""));
  const [specialties, setSpecialties] = useState<string[]>([]);
  const [newSpecialty, setNewSpecialty] = useState("");

  // Consultor: especialidades canônicas (shared.consultant_specialties) —
  // somente leitura aqui; quem gerencia é o admin (Hub > Usuários).
  const { data: coreSpecialties = [] } = useConsultantSpecialties(user?.id, {
    enabled: isConsultant,
  });
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatar_url || "");
  const [uploading, setUploading] = useState(false);
  // Sync state when profile loads
  useEffect(() => {
    if (extendedProfile) {
      setName(extendedProfile.full_name || "");
      setBio(extendedProfile.bio || "");
      setPhone(formatBrPhoneInput(extendedProfile.phone || ""));
      setSpecialties(extendedProfile.specialties || []);
      setAvatarUrl(extendedProfile.avatar_url || "");
    }
  }, [extendedProfile]);

  const updateProfileMutation = useMutation({
    mutationFn: async () => {
      if (!user?.id) throw new Error('Dados não encontrados');

      // Update shared profile fields
      const { error: profileError } = await supabase
        .from('profiles')
        .update({
          full_name: name,
          phone: brPhoneToE164(phone),
          avatar_url: avatarUrl,
        })
        .eq('id', user.id);

      if (profileError) throw profileError;

      // Update staff-specific fields. Consultor não grava o campo livre
      // legado — as especialidades dele vivem em shared.consultant_specialties
      // e são geridas pelo admin (Hub > Usuários).
      const { error: staffError } = await supabase
        .from('staff_profiles')
        .update({
          bio,
          ...(isConsultant ? {} : { specialties }),
        } as any)
        .eq('id', user.id);

      if (staffError) throw staffError;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['consultant-profile'] });
      queryClient.invalidateQueries({ queryKey: ['profile'] });
      toast.success('Perfil atualizado com sucesso!');
    },
    onError: () => {
      toast.error('Erro ao atualizar perfil');
    },
  });

  const handleUploadAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user?.id) return;
    setUploading(true);
    try {
      const publicUrl = await uploadAvatarImage(user.id, file);
      setAvatarUrl(publicUrl);
      toast.success('Foto enviada! Clique em Salvar para confirmar.');
    } catch (error: any) {
      captureError(error, { source: 'PerfilSettings', operation: 'uploadAvatar' });
      toast.error(error?.message || 'Erro ao enviar foto');
    } finally {
      setUploading(false);
    }
  };

  const addSpecialty = (specialty: string) => {
    if (specialty && !specialties.includes(specialty)) {
      setSpecialties([...specialties, specialty]);
      setNewSpecialty("");
    }
  };

  const removeSpecialty = (specialty: string) => {
    setSpecialties(specialties.filter(s => s !== specialty));
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 md:grid-cols-2">
        {/* Foto e Info Básica */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <User className="w-4 h-4" />
              Informações Pessoais
            </CardTitle>
            <CardDescription>
              Atualize sua foto e dados básicos
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Avatar */}
            <div className="flex items-center gap-4">
              <div className="relative">
                <Avatar className="h-20 w-20">
                  <AvatarImage src={avatarUrl} />
                  <AvatarFallback className="text-lg">
                    {(name || 'C').substring(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute bottom-0 right-0 h-7 w-7 rounded-full bg-primary text-primary-foreground flex items-center justify-center hover:bg-primary/90 transition-colors"
                  disabled={uploading}
                >
                  {uploading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Camera className="h-4 w-4" />
                  )}
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleUploadAvatar}
                />
              </div>
              <div>
                <p className="font-medium">{name || 'Seu nome'}</p>
                <p className="text-sm text-muted-foreground">{profile?.email}</p>
              </div>
            </div>

            <Separator />

            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">Nome completo</Label>
                <Input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Seu nome"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="phone">Telefone</Label>
                <Input
                  id="phone"
                  value={phone}
                  onChange={(e) => setPhone(formatBrPhoneInput(e.target.value))}
                  placeholder="(11) 99999-9999"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="bio">Bio / Sobre você</Label>
                <Textarea
                  id="bio"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Conte um pouco sobre sua experiência e especialidades..."
                  rows={4}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Google Calendar + Especialidades */}
        <div className="space-y-6">
          <GoogleCalendarCard />

          {/* Especialidades — consultor só VISUALIZA as canônicas
              (shared.consultant_specialties, geridas pelo admin em
              Hub > Usuários). CS mantém o campo livre legado editável
              (staff_profiles.specialties). */}
          {isConsultant ? (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Áreas de Especialidade</CardTitle>
                <CardDescription>
                  Suas especialidades de atuação no programa
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap gap-2 min-h-[28px]">
                  {coreSpecialties.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Nenhuma especialidade atribuída
                    </p>
                  ) : (
                    coreSpecialties.map((especialidade) => (
                      <Badge key={especialidade} variant="secondary">
                        {ESPECIALIDADE_LABELS[especialidade]}
                      </Badge>
                    ))
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  Definidas pela administração — fale com o time BRL para
                  alterá-las.
                </p>
              </CardContent>
            </Card>
          ) : (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Áreas de Especialidade</CardTitle>
              <CardDescription>
                Selecione suas áreas de atuação e expertise
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2 min-h-[40px]">
                {specialties.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Nenhuma especialidade selecionada</p>
                ) : (
                  specialties.map((spec) => (
                    <Badge key={spec} variant="secondary" className="gap-1">
                      {spec}
                      <button
                        onClick={() => removeSpecialty(spec)}
                        className="ml-1 hover:text-destructive"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))
                )}
              </div>

              <Separator />

              <div className="space-y-2">
                <Label>Adicionar especialidade</Label>
                <div className="flex gap-2">
                  <Input
                    value={newSpecialty}
                    onChange={(e) => setNewSpecialty(e.target.value)}
                    placeholder="Digite uma especialidade..."
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addSpecialty(newSpecialty);
                      }
                    }}
                  />
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => addSpecialty(newSpecialty)}
                    disabled={!newSpecialty.trim()}
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Sugestões</Label>
                <div className="flex flex-wrap gap-1">
                  {SPECIALTY_OPTIONS.filter(s => !specialties.includes(s)).slice(0, 8).map((spec) => (
                    <Button
                      key={spec}
                      variant="ghost"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => addSpecialty(spec)}
                    >
                      <Plus className="h-3 w-3 mr-1" />
                      {spec}
                    </Button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
          )}

          {/* Alterar senha — o próprio usuário troca a senha de acesso */}
          <AlterarSenhaCard />
        </div>
      </div>

      {/* Botão Salvar */}
      <div className="flex justify-end">
        <Button
          onClick={() => updateProfileMutation.mutate()}
          disabled={updateProfileMutation.isPending}
          className="gap-2"
        >
          {updateProfileMutation.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          Salvar Alterações
        </Button>
      </div>
    </div>
  );
}
