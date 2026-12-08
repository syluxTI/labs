import { useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuthContext } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import {
  useMatchTeam,
  useMyMatchLevel,
  useAddMatchTeamMember,
  useUpdateMatchTeamLevel,
  useRemoveMatchTeamMember,
  useUsersPicker,
  useMatchBranding,
  useUpdateMatchBranding,
  useResetMatchBranding,
  MATCH_BRANDING_DEFAULTS,
  MATCH_LEVEL_LABELS,
  MATCH_LEVEL_DESCRIPTIONS,
  type MatchTeamLevel,
} from "@/hooks/match";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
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
import {
  Settings as SettingsIcon,
  Users,
  Palette,
  UserCircle,
  UserPlus,
  Trash2,
  ChevronsUpDown,
  Check,
  Loader2,
  Upload,
  RotateCcw,
  Megaphone,
  MessageCircle,
} from "lucide-react";
import { HomeContentTab } from "./match-settings/HomeContentTab";
import { WhatsAppTab } from "./match-settings/WhatsAppTab";
import { MatchLogo } from "@/components/match/branding/MatchLogo";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

// /match/admin/configuracoes — settings da plataforma Match.
// Tabs: Equipe (permissões), Branding (logo + cores), Home cliente, WhatsApp
// (instância uazapi dos avisos) e Conta (avatar pessoal).

const LEVEL_OPTIONS: MatchTeamLevel[] = ["super_admin", "admin", "moderator"];

export default function AdminMatchSettings() {
  const { isAdmin } = useAuthContext();
  const { data: myLevel, isLoading: levelLoading } = useMyMatchLevel();

  if (!isAdmin && !levelLoading && !myLevel) {
    return <Navigate to="/match" replace />;
  }

  const canManageTeam = myLevel === "super_admin";
  const canEditBranding = myLevel === "super_admin" || myLevel === "admin";

  return (
    <div className="container mx-auto p-4 sm:p-6 space-y-6 max-w-5xl">
      <header className="flex items-center gap-3 flex-wrap">
        <div className="w-12 h-12 rounded-lg bg-gradient-to-br from-[#93000E] to-[#b8001a] flex items-center justify-center shadow shrink-0">
          <SettingsIcon className="w-6 h-6 text-white" strokeWidth={2.25} />
        </div>
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-bold">Configurações</h1>
          <p className="text-sm text-muted-foreground">
            Permissões da equipe, branding visual do Match, WhatsApp dos avisos e sua conta.
            {myLevel && (
              <Badge variant="outline" className="ml-2">
                Seu nível: {MATCH_LEVEL_LABELS[myLevel]}
              </Badge>
            )}
          </p>
        </div>
      </header>

      <Tabs defaultValue="team">
        <TabsList>
          <TabsTrigger value="team" className="gap-1.5">
            <Users className="w-3.5 h-3.5" /> Equipe
          </TabsTrigger>
          <TabsTrigger value="branding" className="gap-1.5">
            <Palette className="w-3.5 h-3.5" /> Branding
          </TabsTrigger>
          <TabsTrigger value="home" className="gap-1.5">
            <Megaphone className="w-3.5 h-3.5" /> Home cliente
          </TabsTrigger>
          <TabsTrigger value="whatsapp" className="gap-1.5">
            <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
          </TabsTrigger>
          <TabsTrigger value="account" className="gap-1.5">
            <UserCircle className="w-3.5 h-3.5" /> Minha conta
          </TabsTrigger>
        </TabsList>

        <TabsContent value="team" className="mt-4">
          <TeamTab canManage={canManageTeam} />
        </TabsContent>
        <TabsContent value="branding" className="mt-4">
          <BrandingTab canEdit={canEditBranding} />
        </TabsContent>
        <TabsContent value="home" className="mt-4">
          <HomeContentTab canEdit={canEditBranding} />
        </TabsContent>
        <TabsContent value="whatsapp" className="mt-4">
          <WhatsAppTab canEdit={isAdmin || canEditBranding} />
        </TabsContent>
        <TabsContent value="account" className="mt-4">
          <AccountTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ============================================================================
// Tab: Equipe — permissões em 3 níveis
// ============================================================================

function TeamTab({ canManage }: { canManage: boolean }) {
  const team = useMatchTeam();
  const update = useUpdateMatchTeamLevel();
  const remove = useRemoveMatchTeamMember();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<{ user_id: string; label: string } | null>(null);

  return (
    <div className="space-y-4">
      <div className="grid sm:grid-cols-3 gap-3">
        {LEVEL_OPTIONS.map((lvl) => (
          <Card key={lvl}>
            <CardContent className="p-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {MATCH_LEVEL_LABELS[lvl]}
              </p>
              <p className="text-xs mt-1 leading-relaxed">{MATCH_LEVEL_DESCRIPTIONS[lvl]}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="flex justify-end">
        {canManage && (
          <Button onClick={() => setAdding(true)} className="gap-1.5 bg-[#93000E] hover:bg-[#7a000b] text-white">
            <UserPlus className="w-3.5 h-3.5" /> Adicionar ao time
          </Button>
        )}
      </div>

      <Card>
        <CardContent className="p-0">
          {team.isLoading ? (
            <div className="p-4 space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : (team.data ?? []).length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground text-center">
              Ninguém no time ainda. Adicione o primeiro membro.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Membro</TableHead>
                  <TableHead>Nível</TableHead>
                  <TableHead>Desde</TableHead>
                  {canManage && <TableHead className="text-right">Ações</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {(team.data ?? []).map((m) => (
                  <TableRow key={m.user_id}>
                    <TableCell>
                      <p className="text-sm font-medium">{m.full_name || "(sem nome)"}</p>
                      <p className="text-xs text-muted-foreground">{m.email}</p>
                    </TableCell>
                    <TableCell>
                      {canManage ? (
                        <Select
                          value={m.level}
                          onValueChange={(v) =>
                            update.mutate({ userId: m.user_id, level: v as MatchTeamLevel })
                          }
                          disabled={update.isPending}
                        >
                          <SelectTrigger className="h-8 w-40 text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {LEVEL_OPTIONS.map((lvl) => (
                              <SelectItem key={lvl} value={lvl}>
                                {MATCH_LEVEL_LABELS[lvl]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <Badge variant="outline">{MATCH_LEVEL_LABELS[m.level]}</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {new Date(m.granted_at).toLocaleDateString("pt-BR")}
                    </TableCell>
                    {canManage && (
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground hover:text-destructive"
                          onClick={() =>
                            setRemoving({
                              user_id: m.user_id,
                              label: m.full_name || m.email || m.user_id,
                            })
                          }
                          disabled={remove.isPending}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {adding && <AddMemberDialog onClose={() => setAdding(false)} />}

      <AlertDialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover do time?</AlertDialogTitle>
            <AlertDialogDescription>
              <strong>{removing?.label}</strong> perde acesso à admin do Match. Pode ser
              re-adicionado depois.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90"
              onClick={async () => {
                if (!removing) return;
                await remove.mutateAsync(removing.user_id);
                setRemoving(null);
              }}
            >
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function AddMemberDialog({ onClose }: { onClose: () => void }) {
  const users = useUsersPicker();
  const add = useAddMatchTeamMember();
  const [selected, setSelected] = useState<string | null>(null);
  const [level, setLevel] = useState<MatchTeamLevel>("moderator");
  const [open, setOpen] = useState(false);

  const userLabel = useMemo(() => {
    if (!selected) return null;
    const u = (users.data ?? []).find((x) => x.id === selected);
    return u ? `${u.full_name || "(sem nome)"} · ${u.email}` : null;
  }, [users.data, selected]);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Adicionar ao time do Match</DialogTitle>
          <DialogDescription>
            Convide qualquer user da plataforma. Cada nível define o que ele pode fazer.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <div>
            <Label>User</Label>
            <Popover open={open} onOpenChange={setOpen}>
              <PopoverTrigger asChild>
                <Button variant="outline" role="combobox" className="w-full justify-between mt-1.5">
                  {userLabel ?? "Buscar usuário…"}
                  <ChevronsUpDown className="ml-2 h-4 w-4 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                <Command>
                  <CommandInput placeholder="Nome ou email…" />
                  <CommandList>
                    <CommandEmpty>Nenhum user encontrado.</CommandEmpty>
                    <CommandGroup>
                      {(users.data ?? []).map((u) => (
                        <CommandItem
                          key={u.id}
                          value={`${u.full_name ?? ""} ${u.email ?? ""}`}
                          onSelect={() => {
                            setSelected(u.id);
                            setOpen(false);
                          }}
                        >
                          <Check
                            className={cn(
                              "mr-2 h-4 w-4",
                              selected === u.id ? "opacity-100" : "opacity-0",
                            )}
                          />
                          <div className="flex flex-col">
                            <span className="text-sm">{u.full_name || "(sem nome)"}</span>
                            {u.email && (
                              <span className="text-[10px] text-muted-foreground">{u.email}</span>
                            )}
                          </div>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>
          <div>
            <Label>Nível</Label>
            <Select value={level} onValueChange={(v) => setLevel(v as MatchTeamLevel)}>
              <SelectTrigger className="mt-1.5">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LEVEL_OPTIONS.map((lvl) => (
                  <SelectItem key={lvl} value={lvl}>
                    <div>
                      <p className="font-medium">{MATCH_LEVEL_LABELS[lvl]}</p>
                      <p className="text-[10px] text-muted-foreground">
                        {MATCH_LEVEL_DESCRIPTIONS[lvl]}
                      </p>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            disabled={!selected || add.isPending}
            onClick={async () => {
              if (!selected) return;
              await add.mutateAsync({ userId: selected, level });
              onClose();
            }}
            className="bg-[#93000E] hover:bg-[#7a000b] text-white gap-1.5"
          >
            {add.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
            Adicionar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ============================================================================
// Tab: Branding — paleta navy + 3 logos + tagline
// ============================================================================

const COLOR_TOKENS = [
  { key: "navy_color" as const, label: "Azul-marinho (CTA primária)", desc: "Botões principais, ícones de destaque" },
  { key: "navy_light_color" as const, label: "Azul-marinho claro (hover)", desc: "Variação no hover de elementos primários" },
  { key: "grey_medium_color" as const, label: "Cinza médio (texto secundário)", desc: "Subtítulos, labels, hints" },
  { key: "grey_shadow_color" as const, label: "Cinza shadow (texto forte)", desc: "Títulos e textos de alto contraste" },
  { key: "page_bg_color" as const, label: "Fundo de página", desc: "Cor do canvas fora dos cards" },
  { key: "border_color" as const, label: "Bordas / linhas", desc: "Divisores e borda de inputs/cards" },
  { key: "success_color" as const, label: "Sucesso", desc: "Confirmações, badges positivos" },
];

const LOGO_FIELDS = [
  { key: "logo_light_url" as const, label: "Logo (fundo claro)", desc: 'Texto "MATCH" em cinza, sobre branco/fundo claro.' },
  { key: "logo_dark_url" as const, label: "Logo (fundo escuro)", desc: 'Texto "MATCH" em branco, sobre fundo escuro / sidebar.' },
  { key: "icon_url" as const, label: "Ícone (asterisco standalone)", desc: "Favicon, avatares, usos compactos." },
];

function BrandingTab({ canEdit }: { canEdit: boolean }) {
  const branding = useMatchBranding();
  const update = useUpdateMatchBranding();
  const reset = useResetMatchBranding();

  type BrandingForm = {
    tagline: string;
    logo_light_url: string;
    logo_dark_url: string;
    icon_url: string;
    navy_color: string;
    navy_light_color: string;
    grey_medium_color: string;
    grey_shadow_color: string;
    page_bg_color: string;
    border_color: string;
    success_color: string;
  };
  const emptyForm: BrandingForm = {
    tagline: "",
    logo_light_url: "",
    logo_dark_url: "",
    icon_url: "",
    navy_color: "",
    navy_light_color: "",
    grey_medium_color: "",
    grey_shadow_color: "",
    page_bg_color: "",
    border_color: "",
    success_color: "",
  };
  const [form, setForm] = useState<BrandingForm>(emptyForm);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  useEffect(() => {
    if (branding.data) {
      setForm({
        tagline: branding.data.tagline ?? "",
        logo_light_url: branding.data.logo_light_url ?? "",
        logo_dark_url: branding.data.logo_dark_url ?? "",
        icon_url: branding.data.icon_url ?? "",
        navy_color: branding.data.navy_color ?? "",
        navy_light_color: branding.data.navy_light_color ?? "",
        grey_medium_color: branding.data.grey_medium_color ?? "",
        grey_shadow_color: branding.data.grey_shadow_color ?? "",
        page_bg_color: branding.data.page_bg_color ?? "",
        border_color: branding.data.border_color ?? "",
        success_color: branding.data.success_color ?? "",
      });
    }
  }, [branding.data]);

  const set = <K extends keyof BrandingForm>(k: K, v: string) =>
    setForm((p) => ({ ...p, [k]: v }));

  const handleUpload = async (field: "logo_light_url" | "logo_dark_url" | "icon_url", e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingKey(field);
    try {
      const ext = file.name.split(".").pop() ?? "png";
      const path = `match-branding/${field}-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("images").upload(path, file, {
        cacheControl: "3600",
        upsert: true,
      });
      if (error) throw error;
      const { data: pub } = supabase.storage.from("images").getPublicUrl(path);
      set(field, pub.publicUrl);
      toast.success("Upload concluído — clique em Salvar pra aplicar");
    } catch (err) {
      toast.error((err as Error).message || "Erro no upload");
    } finally {
      setUploadingKey(null);
    }
  };

  const handleSave = () => {
    const trim = (s: string) => s.trim() || null;
    update.mutate({
      tagline: trim(form.tagline),
      logo_light_url: trim(form.logo_light_url),
      logo_dark_url: trim(form.logo_dark_url),
      icon_url: trim(form.icon_url),
      navy_color: trim(form.navy_color),
      navy_light_color: trim(form.navy_light_color),
      grey_medium_color: trim(form.grey_medium_color),
      grey_shadow_color: trim(form.grey_shadow_color),
      page_bg_color: trim(form.page_bg_color),
      border_color: trim(form.border_color),
      success_color: trim(form.success_color),
    });
  };

  const handleReset = () => {
    reset.mutate(undefined, {
      onSuccess: () => {
        setForm(emptyForm);
        setShowResetConfirm(false);
      },
    });
  };

  if (branding.isLoading) {
    return <Skeleton className="h-96 w-full" />;
  }

  return (
    <div className="space-y-6">
      {/* Preview live */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Preview ao vivo</CardTitle>
          <p className="text-xs text-muted-foreground">
            Mudanças aplicam em tempo real assim que você salva. Veja como ficam a logo e a paleta.
          </p>
        </CardHeader>
        <CardContent>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="rounded-xl p-6 flex items-center justify-center" style={{ background: "var(--match-page-bg)", border: "1px solid var(--match-border)" }}>
              <MatchLogo variant="light" size={40} />
            </div>
            <div className="rounded-xl p-6 flex items-center justify-center" style={{ background: "var(--match-grey-shadow)" }}>
              <MatchLogo variant="dark" size={40} />
            </div>
            <div className="rounded-xl p-6 flex items-center justify-center gap-4" style={{ background: "var(--match-white)", border: "1px solid var(--match-border)" }}>
              <MatchLogo variant="icon" size={48} />
              <MatchLogo variant="icon" size={32} />
              <MatchLogo variant="icon" size={20} />
            </div>
            <div className="rounded-xl p-4 space-y-2" style={{ background: "var(--match-white)", border: "1px solid var(--match-border)" }}>
              <p className="text-xs uppercase tracking-wider" style={{ color: "var(--match-grey-medium)" }}>
                Tagline
              </p>
              <p className="font-sora font-bold text-base tracking-tight" style={{ color: "var(--match-grey-shadow)", letterSpacing: "-0.02em" }}>
                {form.tagline || MATCH_BRANDING_DEFAULTS.tagline}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tagline */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Identidade textual</CardTitle>
        </CardHeader>
        <CardContent>
          <Label className="text-xs">Tagline</Label>
          <Input
            value={form.tagline}
            onChange={(e) => set("tagline", e.target.value)}
            placeholder={MATCH_BRANDING_DEFAULTS.tagline}
            disabled={!canEdit}
            className="mt-1.5 font-sora"
          />
          <p className="text-[11px] text-muted-foreground mt-1">
            Slogan oficial: <strong>{MATCH_BRANDING_DEFAULTS.tagline}</strong> (use pontos médios ·).
          </p>
        </CardContent>
      </Card>

      {/* Logos */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Logos e ícone</CardTitle>
          <p className="text-xs text-muted-foreground">
            Três arquivos. Cada um aparece no contexto certo automaticamente.
          </p>
        </CardHeader>
        <CardContent className="space-y-5">
          {LOGO_FIELDS.map((f) => (
            <LogoUploadField
              key={f.key}
              label={f.label}
              desc={f.desc}
              value={form[f.key]}
              onChange={(v) => set(f.key, v)}
              onUpload={(e) => handleUpload(f.key, e)}
              disabled={!canEdit}
              uploading={uploadingKey === f.key}
              darkPreview={f.key === "logo_dark_url"}
            />
          ))}
        </CardContent>
      </Card>

      {/* Paleta de cores */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Paleta de cores</CardTitle>
          <p className="text-xs text-muted-foreground">
            Tokens do design system. Edite com cuidado — todos os componentes derivam daqui.
          </p>
        </CardHeader>
        <CardContent className="grid sm:grid-cols-2 gap-4">
          {COLOR_TOKENS.map((t) => (
            <ColorField
              key={t.key}
              label={t.label}
              desc={t.desc}
              value={form[t.key]}
              onChange={(v) => set(t.key, v)}
              placeholder={MATCH_BRANDING_DEFAULTS[t.key as keyof typeof MATCH_BRANDING_DEFAULTS] as string}
              disabled={!canEdit}
            />
          ))}
        </CardContent>
      </Card>

      {/* Ações */}
      {canEdit && (
        <div className="flex items-center justify-between gap-2 pt-2 sticky bottom-0 bg-background border-t py-3 z-10">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowResetConfirm(true)}
            disabled={update.isPending || reset.isPending}
            className="gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reverter tudo aos padrões
          </Button>
          <Button
            onClick={handleSave}
            disabled={update.isPending || reset.isPending}
            className="gap-1.5"
            style={{ background: "var(--match-navy)", color: "white" }}
          >
            {update.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
            Salvar e aplicar
          </Button>
        </div>
      )}
      {!canEdit && (
        <p className="text-xs text-muted-foreground italic">
          Você precisa ser Admin ou Super Admin pra editar o branding.
        </p>
      )}

      <AlertDialog open={showResetConfirm} onOpenChange={setShowResetConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reverter todo o branding?</AlertDialogTitle>
            <AlertDialogDescription>
              Apaga TODAS as customizações (logos, ícone, tagline e paleta de cores).
              A plataforma volta ao design system Match oficial. Você pode reaplicar
              depois fazendo upload e salvando novamente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={reset.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleReset}
              disabled={reset.isPending}
              className="bg-destructive hover:bg-destructive/90"
            >
              {reset.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Reverter
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function LogoUploadField({
  label,
  desc,
  value,
  onChange,
  onUpload,
  disabled,
  uploading,
  darkPreview,
}: {
  label: string;
  desc: string;
  value: string;
  onChange: (v: string) => void;
  onUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  disabled?: boolean;
  uploading?: boolean;
  darkPreview?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      <p className="text-[11px] text-muted-foreground">{desc}</p>
      <div className="flex items-center gap-3">
        <div
          className="w-32 h-16 rounded-md border flex items-center justify-center overflow-hidden shrink-0"
          style={{
            background: darkPreview ? "var(--match-grey-shadow)" : "var(--match-page-bg)",
            borderColor: "var(--match-border)",
          }}
        >
          {value ? (
            <img src={value} alt={label} className="max-h-full max-w-full object-contain" />
          ) : (
            <span className="text-[10px]" style={{ color: "var(--match-grey-medium)" }}>
              Sem upload
            </span>
          )}
        </div>
        <div className="flex-1 space-y-1.5">
          <Input
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="https://… ou faça upload"
            disabled={disabled}
            className="text-xs font-mono"
          />
          {!disabled && (
            <label className="cursor-pointer inline-flex items-center gap-1.5 text-xs hover:underline" style={{ color: "var(--match-navy)" }}>
              <Upload className="w-3 h-3" />
              {uploading ? "Enviando…" : "Fazer upload"}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={onUpload}
                disabled={uploading}
              />
            </label>
          )}
        </div>
      </div>
    </div>
  );
}

function ColorField({
  label,
  desc,
  value,
  onChange,
  disabled,
  placeholder,
}: {
  label: string;
  desc?: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
  placeholder?: string;
}) {
  return (
    <div className="space-y-1.5">
      <div>
        <Label className="text-xs">{label}</Label>
        {desc && <p className="text-[11px] text-muted-foreground">{desc}</p>}
      </div>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={value || placeholder || "#000000"}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
          className="h-10 w-12 rounded border cursor-pointer disabled:cursor-not-allowed"
          style={{ borderColor: "var(--match-border)" }}
        />
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          disabled={disabled}
          className="font-mono text-xs flex-1"
        />
      </div>
    </div>
  );
}

// ============================================================================
// Tab: Conta — avatar pessoal
// ============================================================================

function AccountTab() {
  const { user, profile } = useAuthContext();
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatar_url ?? "");
  const [fullName, setFullName] = useState(profile?.full_name ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setAvatarUrl(profile?.avatar_url ?? "");
  }, [profile?.avatar_url]);
  useEffect(() => {
    setFullName(profile?.full_name ?? "");
  }, [profile?.full_name]);
  useEffect(() => {
    setEmail(user?.email ?? "");
  }, [user?.email]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user?.id) return;
    setUploading(true);
    try {
      const ext = file.name.split(".").pop() ?? "png";
      const path = `avatars/${user.id}-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("images").upload(path, file, {
        cacheControl: "3600",
        upsert: true,
      });
      if (error) throw error;
      const { data: pub } = supabase.storage.from("images").getPublicUrl(path);
      setAvatarUrl(pub.publicUrl);
      toast.success("Avatar enviado — clique em Salvar pra aplicar");
    } catch (err) {
      toast.error((err as Error).message || "Erro no upload");
    } finally {
      setUploading(false);
    }
  };

  const avatarDirty = avatarUrl !== (profile?.avatar_url ?? "");
  const nameDirty = fullName.trim() !== (profile?.full_name ?? "").trim();
  const emailDirty = email.trim().toLowerCase() !== (user?.email ?? "").toLowerCase();
  const dirty = avatarDirty || nameDirty || emailDirty;

  const handleSave = async () => {
    if (!user?.id) return;
    setSaving(true);
    try {
      // 1) shared.profiles — avatar + nome (síncrono, aplicação imediata)
      if (avatarDirty || nameDirty) {
        const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
        if (avatarDirty) patch.avatar_url = avatarUrl.trim() || null;
        if (nameDirty) patch.full_name = fullName.trim() || null;
        const { error } = await supabase
          .schema("shared")
          .from("profiles")
          .update(patch)
          .eq("id", user.id);
        if (error) throw error;
      }

      // 2) Email — fluxo de Supabase Auth. updateUser dispara email de
      // confirmação pro NOVO endereço. Login antigo continua funcionando
      // até o user clicar no link de confirmação.
      if (emailDirty) {
        const newEmail = email.trim().toLowerCase();
        const { error } = await supabase.auth.updateUser({ email: newEmail });
        if (error) throw error;
        toast.info(
          `Email de confirmação enviado pra ${newEmail}. Clique no link pra ativar o novo login.`,
          { duration: 8000 },
        );
        // Restaura o input pro email atual — só muda após confirmação.
        setEmail(user.email ?? "");
      }

      if (avatarDirty || nameDirty) {
        toast.success("Dados atualizados");
      }
    } catch (err) {
      toast.error((err as Error).message || "Erro ao salvar");
    } finally {
      setSaving(false);
    }
  };

  const initials = (fullName || user?.email || "?")
    .split(" ")
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join("");

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Minha conta</CardTitle>
        <p className="text-xs text-muted-foreground">
          Edite seu nome, email e avatar. Mudar o email exige confirmação por um link enviado pro novo endereço.
        </p>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="flex items-center gap-4">
          <Avatar className="h-20 w-20">
            <AvatarImage src={avatarUrl || undefined} alt={fullName} />
            <AvatarFallback className="text-xl">{initials || "?"}</AvatarFallback>
          </Avatar>
          <div className="flex-1 space-y-2">
            <Input
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder="https://… ou faça upload"
            />
            <label
              className="cursor-pointer inline-flex items-center gap-1.5 text-xs hover:underline"
              style={{ color: "var(--match-navy)" }}
            >
              <Upload className="w-3 h-3" />
              {uploading ? "Enviando…" : "Fazer upload da foto"}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleUpload}
                disabled={uploading}
              />
            </label>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t">
          <div>
            <Label htmlFor="acc_name" className="text-xs">
              Nome completo
            </Label>
            <Input
              id="acc_name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Seu nome"
            />
          </div>
          <div>
            <Label htmlFor="acc_email" className="text-xs">
              Email
            </Label>
            <Input
              id="acc_email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="seu@email.com"
            />
            {emailDirty && (
              <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-1">
                Vai enviar email de confirmação pro novo endereço. O login atual continua válido até confirmar.
              </p>
            )}
          </div>
        </div>

        <div className="flex justify-end">
          <Button
            onClick={handleSave}
            disabled={!dirty || saving || uploading}
            className="gap-1.5 text-white"
            style={{ background: "var(--match-navy)" }}
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            Salvar
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
