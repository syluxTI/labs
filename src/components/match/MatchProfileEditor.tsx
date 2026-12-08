import { useState, useEffect, useRef, useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { X, Loader2, Save, Upload, ImageOff, Plus, Check, ChevronsUpDown, Eye, MapPin, Search, ArrowUpRight, Trash2, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { uploadMatchAsset } from "@/lib/match-upload";
import { useAuthContext } from "@/contexts/AuthContext";
import {
  useMatchTagsCatalog,
  useCreateMatchTag,
  useMatchIndustriesCatalog,
  useCreateMatchIndustry,
  useDeleteMatchIndustry,
  useUpsertMatchProduct,
  useDeleteMatchProduct,
} from "@/hooks/match";
import { useSearchPlaces } from "@/hooks/maestro/useGoogleReviewsAnalysis";
import { detectBrasiliaRA } from "./brasilia-ras";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CompanyMatchCard } from "./CompanyMatchCard";
import { CompanyProfileContent } from "./CompanyProfileDialog";
import { ImageCropDialog } from "./ImageCropDialog";
import { PRODUCT_CATEGORIES } from "./product-categories";
import { BrlCurrencyInput } from "@/components/maestro/enrollment-form-helpers";
import {
  formatBrPhoneInput,
  formatBrPhoneDisplay,
  brPhoneToE164,
} from "@/lib/br-phone";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type {
  MatchProductFormData,
  MatchProfileFormData,
  MatchTag,
  MatchIndustry,
  BrlMatchProfile,
  BrlMatchProfileWithCompany,
  MatchProgram,
  MatchProductStatus,
} from "./types";
import {
  MATCH_PROGRAMS,
  MATCH_PROGRAM_LABELS,
  MATCH_PRODUCT_STATUSES,
  MATCH_PRODUCT_STATUS_LABELS,
} from "./types";

const PROGRAM_NONE = "__none__";

const MAX_TAGS = 5;
const MAX_PRODUCT_NAME = 80;
const MAX_PRODUCT_DESC = 280;
const MAX_PRODUCT_IMAGES = 8;
const MAX_EXTERNAL_URL = 500;

export interface PreviewCompany {
  id?: string | null;
  name?: string | null;
  trading_name?: string | null;
  segment?: string | null;
  logo_url?: string | null;
  website?: string | null;
  instagram_handle?: string | null;
}

export interface MatchProfileEditorProps {
  initial: BrlMatchProfile | null;
  /** Empresa dona deste perfil. Necessário pra organizar o upload por pasta. */
  companyId: string;
  onSubmit: (data: MatchProfileFormData) => Promise<void> | void;
  isSubmitting?: boolean;
  /** When true, hides the publish toggle (for staff editors editing in bulk). */
  hidePublishToggle?: boolean;
  /** Dados da empresa pra montar o preview "como cliente vê". */
  previewCompany?: PreviewCompany;
  /** Quando true, o botão de preview vira "Visualizar Perfil" (cliente editando
   * o próprio); default false mostra "Visualizar como cliente" (staff editando). */
  isSelfEditing?: boolean;
}

const MAX_DISPLAY_NAME = 80;

const EMPTY_FORM: MatchProfileFormData = {
  display_name: "",
  pitch: "",
  tag_ids: [],
  industry_id: null,
  looking_for: "",
  program: null,
  featured_image_url: "",
  banner_image_url: "",
  products: [],
  whatsapp_contact: "",
  email_contact: "",
  website: "",
  instagram: "",
  google_place_id: null,
  google_place_name: null,
  google_place_address: null,
  google_place_url: null,
  place_ra: null,
  is_published: false,
};

function makeEmptyProduct(): MatchProductFormData {
  return {
    name: "",
    description: null,
    category: null,
    status: "active",
    price: null,
    external_url: null,
    images: [],
  };
}

export function MatchProfileEditor({
  initial,
  companyId,
  onSubmit,
  isSubmitting,
  hidePublishToggle,
  previewCompany,
  isSelfEditing,
}: MatchProfileEditorProps) {
  const { isAdmin, isCS, isConsultant } = useAuthContext();
  const canEditTags = isAdmin || isCS || isConsultant;

  const [form, setForm] = useState<MatchProfileFormData>(EMPTY_FORM);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  // Aba inicial do preview ("card" ou "profile") + ancora pra scroll dentro da
  // aba "profile". null = nenhum scroll (abre no topo). Setado pelos botões
  // "Visualizar" de cada seção do editor.
  const [previewTab, setPreviewTab] = useState<"card" | "profile">("card");
  const [previewSection, setPreviewSection] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);
  // Abre o preview já focado em uma seção específica do "Pop-up Ver perfil".
  // section = null → abre na aba "Card" (comportamento default da CTA bar).
  const openPreviewAt = (section: string | null) => {
    setPreviewSection(section);
    setPreviewTab(section ? "profile" : "card");
    setPreviewOpen(true);
  };

  // Quando o preview abre com seção setada, espera o tab renderizar e scrolla
  // suavemente até a anchor dentro do CompanyProfileContent.
  useEffect(() => {
    if (!previewOpen || !previewSection || previewTab !== "profile") return;
    const id = setTimeout(() => {
      const el = document.getElementById(`match-preview-${previewSection}`);
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 120);
    return () => clearTimeout(id);
  }, [previewOpen, previewSection, previewTab]);

  // Estado dos crops — logo (1:1) e banner (3:1). Ambos abrem o ImageCropDialog
  // ao escolher o arquivo, sobem só a versão recortada.
  const [logoCropFile, setLogoCropFile] = useState<File | null>(null);
  const [logoCropOpen, setLogoCropOpen] = useState(false);
  const [bannerCropFile, setBannerCropFile] = useState<File | null>(null);
  const [bannerCropOpen, setBannerCropOpen] = useState(false);

  // Catálogos pra resolver tag_ids → MatchTag[] e industry_id → MatchIndustry
  // no momento do preview (assim o CS vê EXATAMENTE como o card vai renderizar).
  const tagsCatalog = useMatchTagsCatalog();
  const industriesCatalog = useMatchIndustriesCatalog();

  const previewProfile: BrlMatchProfileWithCompany | null = useMemo(() => {
    const allTags = tagsCatalog.data ?? [];
    const allIndustries = industriesCatalog.data ?? [];
    const tagsById = new Map(allTags.map((t) => [t.id, t]));
    const resolvedTags = form.tag_ids
      .map((id) => tagsById.get(id))
      .filter((t): t is MatchTag => !!t);
    const resolvedIndustry: MatchIndustry | null = form.industry_id
      ? allIndustries.find((i) => i.id === form.industry_id) ?? null
      : null;

    // Produtos em preview: gera ids estáveis baseados no índice pra evitar
    // re-render churn enquanto o user digita. Não vão pro banco — só pro card.
    const previewProducts = form.products
      .map((p, i) => ({
        id: `preview-${i}`,
        profile_id: initial?.id ?? "preview",
        name: p.name,
        description: p.description,
        price: p.price,
        external_url: p.external_url,
        images: p.images.map((img, j) => ({
          id: img.id ?? `preview-img-${i}-${j}`,
          product_id: `preview-${i}`,
          url: img.url,
          sort_order: j,
        })),
        sort_order: i,
      }))
      .filter((p) => p.name.trim().length > 0);

    return {
      id: initial?.id ?? "preview",
      company_id: companyId,
      display_name: form.display_name?.trim() || null,
      pitch: form.pitch || null,
      categories: [],
      tags: resolvedTags,
      industry: resolvedIndustry,
      industry_id: form.industry_id,
      looking_for: form.looking_for || null,
      program: form.program,
      featured_image_url: form.featured_image_url || null,
      banner_image_url: form.banner_image_url || null,
      products: previewProducts,
      whatsapp_contact:
        brPhoneToE164(form.whatsapp_contact) ?? (form.whatsapp_contact || null),
      email_contact: form.email_contact || null,
      website: form.website || null,
      instagram: form.instagram || null,
      google_place_id: form.google_place_id,
      google_place_name: form.google_place_name,
      google_place_address: form.google_place_address,
      google_place_url: form.google_place_url,
      place_ra: form.place_ra,
      is_published: form.is_published,
      unpublished_at: null,
      last_edited_by: null,
      created_at: initial?.created_at ?? new Date().toISOString(),
      updated_at: initial?.updated_at ?? new Date().toISOString(),
      company: previewCompany
        ? {
            id: previewCompany.id ?? companyId,
            name: previewCompany.name ?? null,
            trading_name: previewCompany.trading_name ?? null,
            logo_url: previewCompany.logo_url ?? null,
            segment: previewCompany.segment ?? null,
            website: previewCompany.website ?? null,
            instagram_handle: previewCompany.instagram_handle ?? null,
          }
        : null,
    };
  }, [form, initial, companyId, previewCompany, tagsCatalog.data, industriesCatalog.data]);

  useEffect(() => {
    if (initial) {
      setForm({
        display_name: initial.display_name ?? "",
        pitch: initial.pitch ?? "",
        tag_ids: (initial.tags ?? []).map((t) => t.id),
        industry_id: initial.industry_id ?? null,
        looking_for: initial.looking_for ?? "",
        program: initial.program ?? null,
        featured_image_url: initial.featured_image_url ?? "",
        banner_image_url: initial.banner_image_url ?? "",
        products: (initial.products ?? []).map((p) => ({
          id: p.id,
          name: p.name,
          description: p.description,
          category: p.category ?? null,
          status: p.status ?? "active",
          price: p.price,
          external_url: p.external_url,
          images: (p.images ?? []).map((img) => ({
            id: img.id,
            url: img.url,
            sort_order: img.sort_order,
          })),
        })),
        whatsapp_contact: formatBrPhoneDisplay(initial.whatsapp_contact),
        email_contact: initial.email_contact ?? "",
        website: initial.website ?? "",
        instagram: initial.instagram ?? "",
        google_place_id: initial.google_place_id ?? null,
        google_place_name: initial.google_place_name ?? null,
        google_place_address: initial.google_place_address ?? null,
        google_place_url: initial.google_place_url ?? null,
        place_ra: initial.place_ra ?? null,
        is_published: initial.is_published,
      });
    } else {
      setForm(EMPTY_FORM);
    }
    // Depende SÓ de initial?.id pra não resetar o form quando o cache do
    // react-query revalida (mantém o que o usuário está digitando).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial?.id]);

  const setField = <K extends keyof MatchProfileFormData>(
    key: K,
    value: MatchProfileFormData[K],
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const uploadImage = async (
    file: File,
    kind: "logo" | "banner",
    setUploading: (v: boolean) => void,
  ) => {
    if (!companyId) {
      toast.error("Empresa não identificada — não é possível subir imagem.");
      return;
    }
    setUploading(true);
    try {
      const url = await uploadMatchAsset(file, companyId, kind);
      setField(
        kind === "logo" ? "featured_image_url" : "banner_image_url",
        url,
      );
      toast.success(kind === "logo" ? "Logo carregada" : "Banner carregado");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erro ao subir imagem";
      toast.error(message);
    } finally {
      setUploading(false);
    }
  };

  const handleLogoSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setLogoCropFile(file);
    setLogoCropOpen(true);
  };

  const handleLogoCropConfirm = async (blob: Blob) => {
    const file = new File([blob], `logo-${Date.now()}.webp`, {
      type: "image/webp",
    });
    await uploadImage(file, "logo", setUploadingLogo);
    setLogoCropOpen(false);
    setLogoCropFile(null);
  };

  const handleBannerSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBannerCropFile(file);
    setBannerCropOpen(true);
  };

  const handleBannerCropConfirm = async (blob: Blob) => {
    const file = new File([blob], `banner-${Date.now()}.webp`, {
      type: "image/webp",
    });
    await uploadImage(file, "banner", setUploadingBanner);
    setBannerCropOpen(false);
    setBannerCropFile(null);
  };

  const canPublish =
    !!form.whatsapp_contact?.trim() || !!form.email_contact?.trim();

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (form.is_published && !canPublish) return;
    // Detecta a RA do DF a partir do endereço do Google Maps. Roda toda vez
    // que salvar: se o CS trocou o Google Place, a RA acompanha. Se o endereço
    // está fora do DF / não bate com nenhuma RA, vira null.
    const detectedRA = detectBrasiliaRA(form.google_place_address);
    // Filtra produtos com nome vazio e normaliza strings — entradas em branco
    // ficam fora do save (o botão "Adicionar produto" deixa items vazios).
    const cleanedProducts: MatchProductFormData[] = form.products
      .map((p) => ({
        id: p.id,
        name: p.name.trim(),
        description: p.description?.trim() || null,
        category: p.category?.trim() || null,
        status: p.status ?? "active",
        price: p.price ?? null,
        external_url: p.external_url?.trim() || null,
        images: p.images.map((img, i) => ({
          id: img.id,
          url: img.url.trim(),
          sort_order: i,
        })),
      }))
      .filter((p) => p.name.length > 0);

    // Categoria é obrigatória e restrita à lista do combobox.
    const missingCategory = cleanedProducts.find(
      (p) => !PRODUCT_CATEGORIES.includes(p.category ?? ""),
    );
    if (missingCategory) {
      toast.error(
        `Selecione a categoria do produto "${missingCategory.name}".`,
      );
      return;
    }

    await onSubmit({
      ...form,
      display_name: form.display_name?.trim() || null,
      pitch: form.pitch?.trim() || null,
      looking_for: form.looking_for?.trim() || null,
      featured_image_url: form.featured_image_url?.trim() || null,
      banner_image_url: form.banner_image_url?.trim() || null,
      products: cleanedProducts,
      whatsapp_contact:
        brPhoneToE164(form.whatsapp_contact) ??
        (form.whatsapp_contact?.trim() || null),
      email_contact: form.email_contact?.trim() || null,
      website: form.website?.trim() || null,
      instagram: form.instagram?.trim() || null,
      place_ra: detectedRA,
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 pb-2">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-lg">Identidade visual</CardTitle>
          <PreviewSectionButton onClick={() => openPreviewAt("identidade")} />
        </CardHeader>
        <CardContent>
          <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_auto]">
            {/* Banner — exibido no topo do card e do profile dialog. Aspect ~3:1,
                largura limitada pra não dominar a página. */}
            <div>
              <Label>Banner</Label>
              <p className="text-xs text-muted-foreground mt-0.5 mb-2.5">
                Imagem horizontal exibida no topo do card e do perfil.
              </p>
              <input
                ref={bannerInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={handleBannerSelected}
              />
              {form.banner_image_url ? (
                <div className="space-y-2">
                  <img
                    src={form.banner_image_url}
                    alt="Preview do banner"
                    className="w-full max-w-[480px] aspect-[3/1] object-cover rounded-lg border border-border"
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = "none";
                    }}
                  />
                  <div className="flex flex-wrap items-center gap-2 max-w-[480px]">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => bannerInputRef.current?.click()}
                      disabled={uploadingBanner}
                      className="gap-2"
                    >
                      {uploadingBanner ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      Trocar banner
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setField("banner_image_url", "")}
                      disabled={uploadingBanner}
                      className="gap-2 text-muted-foreground hover:text-destructive ml-auto"
                    >
                      <ImageOff className="w-3.5 h-3.5" />
                      Remover
                    </Button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => bannerInputRef.current?.click()}
                  disabled={uploadingBanner}
                  className="flex flex-col items-center justify-center w-full max-w-[480px] aspect-[3/1] rounded-lg border-2 border-dashed border-border hover:border-brl-primary/50 hover:bg-accent/30 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {uploadingBanner ? (
                    <>
                      <Loader2 className="w-6 h-6 text-muted-foreground animate-spin mb-2" />
                      <span className="text-sm text-muted-foreground">Carregando...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-5 h-5 text-muted-foreground mb-1.5" />
                      <span className="text-sm font-medium">Escolher banner</span>
                      <span className="text-xs text-muted-foreground mt-0.5 px-2 text-center">
                        Você ajusta o enquadramento na próxima tela
                      </span>
                    </>
                  )}
                </button>
              )}
              <p className="text-[11px] text-muted-foreground mt-2">
                Proporção 3:1 · ideal 1200×400px · JPG, PNG ou WEBP até 5MB
              </p>
            </div>

            {/* Logo — quadrado sobreposto ao banner no card. Aparece em todos os
                cards do BRL Match e identifica visualmente a empresa. */}
            <div className="md:border-l md:border-border md:pl-6">
              <Label>Logo</Label>
              <p className="text-xs text-muted-foreground mt-0.5 mb-2.5">
                Sobreposta ao banner no canto do card.
              </p>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={handleLogoSelected}
              />
              {form.featured_image_url ? (
                <div className="space-y-2">
                  <img
                    src={form.featured_image_url}
                    alt="Preview da logo"
                    className="h-40 w-40 object-cover rounded-lg border border-border"
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = "none";
                    }}
                  />
                  <div className="flex flex-col items-start gap-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => logoInputRef.current?.click()}
                      disabled={uploadingLogo}
                      className="gap-2"
                    >
                      {uploadingLogo ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      Trocar logo
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setField("featured_image_url", "")}
                      disabled={uploadingLogo}
                      className="gap-2 text-muted-foreground hover:text-destructive"
                    >
                      <ImageOff className="w-3.5 h-3.5" />
                      Remover
                    </Button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  disabled={uploadingLogo}
                  className="flex flex-col items-center justify-center h-40 w-40 rounded-lg border-2 border-dashed border-border hover:border-brl-primary/50 hover:bg-accent/30 transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {uploadingLogo ? (
                    <Loader2 className="w-5 h-5 text-muted-foreground animate-spin" />
                  ) : (
                    <>
                      <Upload className="w-5 h-5 text-muted-foreground mb-1.5" />
                      <span className="text-sm font-medium">Escolher logo</span>
                    </>
                  )}
                </button>
              )}
              <p className="text-[11px] text-muted-foreground mt-2">
                Quadrada · até 5MB
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-lg">Apresentação</CardTitle>
          <PreviewSectionButton onClick={() => openPreviewAt("apresentacao")} />
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="display_name">Nome no BRL Match</Label>
              <Input
                id="display_name"
                value={form.display_name ?? ""}
                maxLength={MAX_DISPLAY_NAME}
                placeholder={
                  previewCompany?.trading_name ||
                  previewCompany?.name ||
                  "Nome da empresa"
                }
                onChange={(e) => setField("display_name", e.target.value)}
              />
              <p className="text-xs text-muted-foreground mt-1">
                {(form.display_name ?? "").length}/{MAX_DISPLAY_NAME} —{" "}
                {form.display_name?.trim()
                  ? "Esse nome aparece no card e no perfil do BRL Match."
                  : "Em branco usa o nome cadastrado da empresa (mostrado em cinza)."}
              </p>
            </div>

            <div>
              <Label htmlFor="pitch">Pitch curto</Label>
              <Input
                id="pitch"
                value={form.pitch ?? ""}
                maxLength={200}
                placeholder="Descreva sua empresa em uma frase"
                onChange={(e) => setField("pitch", e.target.value)}
              />
              <p className="text-xs text-muted-foreground mt-1">
                {(form.pitch ?? "").length}/200
              </p>
            </div>
          </div>

          {canEditTags && (
            <IndustryField
              selectedId={form.industry_id}
              onChange={(id) => setField("industry_id", id)}
            />
          )}

          {canEditTags && (
            <TagsField
              selectedIds={form.tag_ids}
              onChange={(ids) => setField("tag_ids", ids)}
            />
          )}

          {isAdmin && (
            <div>
              <Label className="text-sm">Programa BRL</Label>
              <p className="text-xs text-muted-foreground mb-1.5">
                Admin-only. Define o programa a que esta empresa pertence pra filtros internos.
              </p>
              <Select
                value={form.program ?? PROGRAM_NONE}
                onValueChange={(v) =>
                  setField(
                    "program",
                    v === PROGRAM_NONE ? null : (v as MatchProgram),
                  )
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Não classificado" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={PROGRAM_NONE}>Não classificado</SelectItem>
                  {MATCH_PROGRAMS.map((p) => (
                    <SelectItem key={p} value={p}>
                      {MATCH_PROGRAM_LABELS[p]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </CardContent>
      </Card>

      <ProductsField
        products={form.products}
        onChange={(products) => setField("products", products)}
        companyId={companyId}
        profileId={initial?.id ?? null}
        onPreview={() => openPreviewAt("produtos")}
        onRequestFullSave={handleSubmit}
      />


      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-lg">Contato e links</CardTitle>
          <PreviewSectionButton onClick={() => openPreviewAt("contato")} />
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="whatsapp_contact">WhatsApp</Label>
              <Input
                id="whatsapp_contact"
                value={form.whatsapp_contact ?? ""}
                placeholder="(00) 00000-0000"
                inputMode="tel"
                maxLength={15}
                onChange={(e) =>
                  setField("whatsapp_contact", formatBrPhoneInput(e.target.value))
                }
                aria-describedby="whatsapp_contact_hint"
              />
              <p
                id="whatsapp_contact_hint"
                className="text-[11px] text-muted-foreground mt-1"
              >
                DDD + número. Usado pelos CTAs de WhatsApp das notificações.
              </p>
            </div>
            <div>
              <Label htmlFor="email_contact">Email</Label>
              <Input
                id="email_contact"
                type="email"
                value={form.email_contact ?? ""}
                placeholder="contato@empresa.com"
                onChange={(e) => setField("email_contact", e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="website">Site</Label>
              <Input
                id="website"
                value={form.website ?? ""}
                placeholder="empresa.com.br"
                onChange={(e) => setField("website", e.target.value)}
              />
            </div>
            <div>
              <Label htmlFor="instagram">Instagram</Label>
              <Input
                id="instagram"
                value={form.instagram ?? ""}
                placeholder="@empresa"
                onChange={(e) => setField("instagram", e.target.value)}
              />
            </div>
          </div>

          {/* Localização — sem gate. Cliente também pode definir/trocar a
              empresa dele no Google Maps. A RA é derivada automaticamente
              do endereço no save (detectBrasiliaRA). */}
          <GooglePlaceField
            selected={
              form.google_place_url
                ? {
                    id: form.google_place_id,
                    name: form.google_place_name,
                    address: form.google_place_address,
                    url: form.google_place_url,
                  }
                : null
            }
            onChange={(place) => {
              setForm((prev) => ({
                ...prev,
                google_place_id: place?.id ?? null,
                google_place_name: place?.name ?? null,
                google_place_address: place?.address ?? null,
                google_place_url: place?.url ?? null,
              }));
            }}
          />
        </CardContent>
      </Card>

      {!hidePublishToggle && (
        <Card>
          <CardContent className="p-5 flex items-center justify-between gap-4">
            <div>
              <p className="font-medium">Publicar perfil no BRL Match</p>
              <p className="text-sm text-muted-foreground">
                {canPublish
                  ? "Outros membros poderão ver suas informações e enviar matches."
                  : "Adicione pelo menos um WhatsApp ou email para poder publicar."}
              </p>
            </div>
            <Switch
              checked={form.is_published}
              disabled={!canPublish}
              onCheckedChange={(checked) => setField("is_published", checked)}
            />
          </CardContent>
        </Card>
      )}

      {/* CTA bar sticky no rodapé: acompanha o scroll do dialog/página e
          deixa Visualizar + Salvar sempre visíveis. -mx-6/px-6 cancelam o
          padding lateral do DialogContent pra ir borda-a-borda. O backdrop-blur
          + sombra suave criam destaque visual sem competir com o conteúdo. */}
      <div className="sticky bottom-0 z-20 -mx-6 px-6 py-3 bg-background/95 backdrop-blur-md border-t border-border shadow-[0_-4px_12px_rgba(0,0,0,0.06)]">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <p className="text-xs text-muted-foreground hidden sm:flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5 text-brl-primary" />
            Veja como o perfil aparece antes de salvar — o preview reflete suas edições.
          </p>
          <div className="flex gap-2 w-full sm:w-auto">
            <Button
              type="button"
              variant="outline"
              onClick={() => openPreviewAt(null)}
              className="gap-2 flex-1 sm:flex-initial border-brl-primary/50 text-brl-primary hover:bg-brl-primary/10 hover:text-brl-primary hover:border-brl-primary font-semibold transition-all"
            >
              <Eye className="w-4 h-4" />
              {isSelfEditing ? "Visualizar perfil" : "Visualizar como cliente"}
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || (form.is_published && !canPublish)}
              className="gap-2 flex-1 sm:flex-initial bg-brl-primary hover:bg-brl-primary-hover text-white font-semibold"
            >
              {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Salvar
            </Button>
          </div>
        </div>
      </div>

      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="w-[95vw] sm:max-w-3xl lg:max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Eye className="w-4 h-4 text-brl-primary" />
              Pré-visualização — visão do cliente
            </DialogTitle>
            <DialogDescription>
              Mostra como o cliente vê o perfil em duas etapas: o card na aba
              "Explorar" e o pop-up que abre após dar match. Reflete o que está
              no formulário agora (mesmo sem salvar).
            </DialogDescription>
          </DialogHeader>
          {previewProfile && (
            <Tabs
              value={previewTab}
              onValueChange={(v) => setPreviewTab(v as "card" | "profile")}
              className="pt-2"
            >
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="card">Card na "Explorar"</TabsTrigger>
                <TabsTrigger value="profile">Pop-up "Ver perfil"</TabsTrigger>
              </TabsList>
              <TabsContent value="card" className="pt-4">
                <div className="max-w-xs mx-auto">
                  <CompanyMatchCard profile={previewProfile} />
                </div>
                <p className="text-xs text-muted-foreground text-center mt-4">
                  É o card que aparece na lista de empresas. O botão "Dar Match"
                  fica sempre visível pro cliente que ainda não matchou.
                </p>
              </TabsContent>
              <TabsContent value="profile" className="pt-4">
                <CompanyProfileContent
                  profile={previewProfile}
                  interestStatus="pending"
                  previewMode
                />
                <p className="text-xs text-muted-foreground text-center mt-4">
                  É o pop-up que abre quando o cliente clica "Ver perfil" depois
                  do match. Mostra os detalhes completos + botão pra enviar
                  mensagem no WhatsApp.
                </p>
              </TabsContent>
            </Tabs>
          )}
        </DialogContent>
      </Dialog>

      <ImageCropDialog
        file={logoCropFile}
        open={logoCropOpen}
        onOpenChange={(next) => {
          setLogoCropOpen(next);
          if (!next) setLogoCropFile(null);
        }}
        aspect={1}
        title="Ajustar logo"
        description="Arraste e redimensione a área quadrada que vai aparecer no card e no perfil. A proporção 1:1 é fixa."
        isProcessing={uploadingLogo}
        onConfirm={handleLogoCropConfirm}
      />

      <ImageCropDialog
        file={bannerCropFile}
        open={bannerCropOpen}
        onOpenChange={(next) => {
          setBannerCropOpen(next);
          if (!next) setBannerCropFile(null);
        }}
        aspect={3}
        title="Ajustar banner"
        description="Arraste e redimensione a área que vai aparecer no card e no perfil. A proporção 3:1 é fixa — o banner sempre aparece como faixa horizontal."
        isProcessing={uploadingBanner}
        onConfirm={handleBannerCropConfirm}
      />
    </form>
  );
}

// =========================================================================
// Sub-componente: botão compacto "Visualizar" no canto de cada CardHeader
// =========================================================================

function PreviewSectionButton({ onClick }: { onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={onClick}
      className="h-7 gap-1.5 text-xs text-muted-foreground hover:text-brl-primary hover:bg-brl-primary/5 shrink-0"
      aria-label="Visualizar essa seção no preview"
    >
      <Eye className="w-3.5 h-3.5" />
      Visualizar
    </Button>
  );
}

// =========================================================================
// Sub-componente: lista editável de produtos com add/remove inline + char count
// =========================================================================

interface ProductsFieldProps {
  products: MatchProductFormData[];
  onChange: (products: MatchProductFormData[]) => void;
  companyId: string;
  /** Id do perfil atual. Null quando o perfil ainda não foi criado — nesse
   *  caso o "Salvar produto" cai num fallback que dispara o save completo
   *  do parent (cria perfil + sincroniza produtos juntos). */
  profileId: string | null;
  /** Callback do botão "Visualizar" do CardHeader — abre o preview na seção produtos. */
  onPreview: () => void;
  /** Fallback usado quando ainda não existe perfil — dispara o submit do form
   *  completo (perfil + todos os produtos). */
  onRequestFullSave?: () => Promise<void>;
}

// Categorias mais usadas pros produtos/serviços do BRL Match. O campo é um
// combobox restrito: dá pra digitar pra filtrar, mas o valor salvo precisa
// ser uma dessas opções.
// PRODUCT_CATEGORIES vem de ./product-categories (compartilhada com o PWA do Match).

function ProductCategoryCombobox({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string | null;
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="w-full justify-between font-normal"
        >
          <span className={cn("truncate", !value && "text-muted-foreground")}>
            {/* Valor legado fora da lista (campo era texto livre) continua
                visível até o usuário trocar por uma opção válida. */}
            {value || "Selecione a categoria"}
          </span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
        <Command>
          <CommandInput placeholder="Buscar categoria..." />
          <CommandList>
            <CommandEmpty>Nenhuma categoria encontrada.</CommandEmpty>
            <CommandGroup>
              {PRODUCT_CATEGORIES.map((cat) => (
                <CommandItem
                  key={cat}
                  value={cat}
                  onSelect={() => {
                    onChange(cat);
                    setOpen(false);
                  }}
                >
                  <Check
                    className={cn(
                      "mr-2 h-4 w-4",
                      value === cat ? "opacity-100" : "opacity-0",
                    )}
                  />
                  {cat}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

function ProductsField({
  products,
  onChange,
  companyId,
  profileId,
  onPreview,
  onRequestFullSave,
}: ProductsFieldProps) {
  const upsertProduct = useUpsertMatchProduct();
  const deleteProduct = useDeleteMatchProduct();

  // Loading por índice — Set evita re-renders desnecessários.
  const [uploadingIdx, setUploadingIdx] = useState<Set<number>>(new Set());
  const [savingIdx, setSavingIdx] = useState<Set<number>>(new Set());
  // Produtos com id e edits não salvos. Rastreado pelo id (não pelo índice, que
  // muda com remove). Quando o user edita um campo, adiciona o id; quando salva
  // individualmente, remove. Produtos novos (sem id) ficam fora do set.
  const [dirtyIds, setDirtyIds] = useState<Set<string>>(new Set());
  // Crop dialog state: file escolhido + índice do produto sendo recortado.
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [cropIndex, setCropIndex] = useState<number | null>(null);
  const [cropOpen, setCropOpen] = useState(false);
  // Índice do produto aguardando confirmação de remoção (alert dialog).
  const [removeIndex, setRemoveIndex] = useState<number | null>(null);

  const updateAt = (index: number, patch: Partial<MatchProductFormData>) => {
    const current = products[index];
    // Se o produto tinha id, marca como dirty (tem edits não salvos individualmente).
    if (current?.id) {
      setDirtyIds((prev) => {
        const next = new Set(prev);
        next.add(current.id as string);
        return next;
      });
    }
    onChange(products.map((p, i) => (i === index ? { ...p, ...patch } : p)));
  };

  // Remove direto do form (sem confirmação). Usado pelo handler do AlertDialog
  // após o user confirmar. Pra produtos já salvos, o DELETE no banco roda
  // antes — assim o "Remover" individual fica espelhado com "Salvar produto"
  // (ambos aplicam imediatamente).
  const removeAt = async (index: number) => {
    const current = products[index];
    if (current?.id) {
      try {
        await deleteProduct.mutateAsync(current.id);
      } catch {
        // Hook já mostra toast.error; aborta sem mexer no form local.
        return;
      }
      setDirtyIds((prev) => {
        const next = new Set(prev);
        next.delete(current.id as string);
        return next;
      });
    }
    onChange(products.filter((_, i) => i !== index));
    if (current?.id) toast.success("Produto removido do perfil");
  };

  const add = () => {
    onChange([...products, makeEmptyProduct()]);
  };

  const handleSaveProduct = async (index: number) => {
    const product = products[index];
    if (!product.name.trim()) {
      toast.error("Adicione um nome antes de salvar o produto.");
      return;
    }
    if (!PRODUCT_CATEGORIES.includes(product.category ?? "")) {
      toast.error("Selecione a categoria do produto antes de salvar.");
      return;
    }
    // Sem perfil ainda? Dispara o save completo do form (cria perfil +
    // sincroniza todos os produtos juntos). O parent re-hidrata os ids.
    if (!profileId) {
      if (!onRequestFullSave) return;
      setSavingIdx((prev) => new Set(prev).add(index));
      try {
        await onRequestFullSave();
        toast.success("Perfil criado e produtos salvos");
      } catch {
        /* parent já mostra toast */
      } finally {
        setSavingIdx((prev) => {
          const next = new Set(prev);
          next.delete(index);
          return next;
        });
      }
      return;
    }
    setSavingIdx((prev) => new Set(prev).add(index));
    try {
      const saved = await upsertProduct.mutateAsync({
        profileId,
        product,
        sort_order: index,
      });
      // Atualiza form state com o id retornado (especialmente importante pra
      // novos produtos — sem isso, próximo save criaria duplicata). Também
      // re-hidrata images com os ids retornados pelo backend.
      onChange(
        products.map((p, i) =>
          i === index
            ? {
                id: saved.id,
                name: saved.name,
                description: saved.description,
                category: saved.category,
                status: saved.status,
                price: saved.price,
                external_url: saved.external_url,
                images: saved.images.map((img) => ({
                  id: img.id,
                  url: img.url,
                  sort_order: img.sort_order,
                })),
              }
            : p,
        ),
      );
      setDirtyIds((prev) => {
        const next = new Set(prev);
        next.delete(saved.id);
        return next;
      });
      toast.success("Produto salvo no seu perfil");
    } catch {
      /* hook já mostra toast.error */
    } finally {
      setSavingIdx((prev) => {
        const next = new Set(prev);
        next.delete(index);
        return next;
      });
    }
  };

  const handleImageSelected = (
    index: number,
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!companyId) {
      toast.error("Empresa não identificada — não é possível subir imagem.");
      return;
    }
    const current = products[index];
    if ((current?.images.length ?? 0) >= MAX_PRODUCT_IMAGES) {
      toast.error(`Máximo de ${MAX_PRODUCT_IMAGES} fotos por produto.`);
      return;
    }
    setCropFile(file);
    setCropIndex(index);
    setCropOpen(true);
  };

  const handleCropConfirm = async (blob: Blob) => {
    if (cropIndex === null) return;
    const index = cropIndex;
    const file = new File([blob], `product-${Date.now()}.webp`, {
      type: "image/webp",
    });
    setUploadingIdx((prev) => new Set(prev).add(index));
    try {
      const url = await uploadMatchAsset(file, companyId, "product");
      const current = products[index];
      const nextImages = [
        ...current.images,
        { url, sort_order: current.images.length },
      ];
      updateAt(index, { images: nextImages });
      toast.success("Foto adicionada");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erro ao subir imagem";
      toast.error(message);
    } finally {
      setUploadingIdx((prev) => {
        const next = new Set(prev);
        next.delete(index);
        return next;
      });
      setCropOpen(false);
      setCropFile(null);
      setCropIndex(null);
    }
  };

  // Reordena: imagem em `imgIndex` vira a principal (sort_order=0), as outras
  // são reindexadas mantendo a ordem relativa.
  const setPrimaryImage = (productIndex: number, imgIndex: number) => {
    const current = products[productIndex];
    if (!current || imgIndex === 0 || imgIndex >= current.images.length) return;
    const reordered = [
      current.images[imgIndex],
      ...current.images.filter((_, i) => i !== imgIndex),
    ].map((img, i) => ({ ...img, sort_order: i }));
    updateAt(productIndex, { images: reordered });
  };

  const removeImage = (productIndex: number, imgIndex: number) => {
    const current = products[productIndex];
    if (!current) return;
    const reordered = current.images
      .filter((_, i) => i !== imgIndex)
      .map((img, i) => ({ ...img, sort_order: i }));
    updateAt(productIndex, { images: reordered });
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-lg">Produtos / serviços</CardTitle>
        <PreviewSectionButton onClick={onPreview} />
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-xs text-muted-foreground">
          Cadastre cada produto ou serviço que a empresa oferece. Eles aparecem
          no card da vitrine (até 3 primeiros) e no perfil completo. Adicione
          quantos quiser.
        </p>

        {products.length === 0 && (
          <p className="text-sm text-muted-foreground italic">
            Nenhum produto cadastrado ainda. Clique em "Adicionar produto" pra
            começar.
          </p>
        )}

        {products.map((product, index) => {
          const isSaved = !!product.id;
          const isDirty = product.id ? dirtyIds.has(product.id) : false;
          const isSaving = savingIdx.has(index);
          // Sem perfil → o clique vira "save tudo agora" via onRequestFullSave.
          const needsFullSave = !profileId;
          const canSave =
            !!product.name.trim() &&
            (!isSaved || isDirty || needsFullSave) &&
            !isSaving &&
            (!needsFullSave || !!onRequestFullSave);
          const saveLabel = needsFullSave
            ? "Salvar perfil e produto"
            : !isSaved
              ? "Salvar produto"
              : isDirty
                ? "Salvar alterações"
                : "Salvo";

          return (
          <div
            key={product.id ?? `new-${index}`}
            className="rounded-md border border-border p-4 space-y-3 bg-accent/20"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <p className="text-sm font-medium text-muted-foreground">
                  Produto {index + 1}
                </p>
                {isSaved && !isDirty && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 px-2 py-0.5 text-[10px] font-medium">
                    <CheckCircle2 className="w-3 h-3" />
                    Salvo no perfil
                  </span>
                )}
                {isSaved && isDirty && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 px-2 py-0.5 text-[10px] font-medium">
                    Alterações não salvas
                  </span>
                )}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setRemoveIndex(index)}
                disabled={deleteProduct.isPending}
                className="gap-1.5 text-muted-foreground hover:text-destructive h-7"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remover
              </Button>
            </div>

            {/* Galeria de imagens — múltiplas fotos por produto. A primeira
                (sort_order 0) é a principal: aparece no mini-card e no
                tile. As outras aparecem no carrossel do pop-up "Saiba mais". */}
            <div className="space-y-2">
              <Label>Fotos do produto</Label>
              <p className="text-xs text-muted-foreground">
                A primeira imagem é a principal — aparece no card. As outras
                aparecem no pop-up "Saiba mais". Limite de {MAX_PRODUCT_IMAGES} fotos.
              </p>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                id={`product-image-input-${index}`}
                onChange={(e) => handleImageSelected(index, e)}
              />
              <div className="flex flex-wrap gap-2">
                {product.images.map((img, imgIndex) => {
                  const isPrimary = imgIndex === 0;
                  return (
                    <div
                      key={img.id ?? `${index}-${imgIndex}`}
                      className="relative shrink-0 group"
                    >
                      <img
                        src={img.url}
                        alt={`Foto ${imgIndex + 1} de ${product.name || "produto"}`}
                        className={cn(
                          "w-20 h-20 object-cover rounded-md border-2",
                          isPrimary
                            ? "border-brl-primary"
                            : "border-border",
                        )}
                      />
                      {isPrimary && (
                        <span className="absolute -top-1.5 -left-1.5 inline-flex items-center gap-0.5 rounded-full bg-brl-primary text-white px-1.5 py-0.5 text-[9px] font-semibold shadow-sm">
                          ★ Principal
                        </span>
                      )}
                      {/* Overlay com ações no hover */}
                      <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity rounded-md flex flex-col items-center justify-center gap-1 px-1">
                        {!isPrimary && (
                          <button
                            type="button"
                            onClick={() => setPrimaryImage(index, imgIndex)}
                            className="text-[10px] text-white bg-brl-primary hover:bg-brl-primary-hover rounded px-1.5 py-0.5 font-medium leading-tight"
                          >
                            Definir principal
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => removeImage(index, imgIndex)}
                          className="text-[10px] text-white bg-destructive/80 hover:bg-destructive rounded px-1.5 py-0.5 font-medium gap-1 inline-flex items-center leading-tight"
                        >
                          <X className="w-3 h-3" />
                          Remover
                        </button>
                      </div>
                    </div>
                  );
                })}
                {product.images.length < MAX_PRODUCT_IMAGES && (
                  <button
                    type="button"
                    onClick={() =>
                      document
                        .getElementById(`product-image-input-${index}`)
                        ?.click()
                    }
                    disabled={uploadingIdx.has(index)}
                    className="shrink-0 flex flex-col items-center justify-center w-20 h-20 rounded-md border-2 border-dashed border-border hover:border-brl-primary/50 hover:bg-accent/30 transition-colors disabled:opacity-60 disabled:cursor-not-allowed text-center px-1"
                  >
                    {uploadingIdx.has(index) ? (
                      <Loader2 className="w-4 h-4 text-muted-foreground animate-spin" />
                    ) : (
                      <>
                        <Plus className="w-4 h-4 text-muted-foreground mb-0.5" />
                        <span className="text-[9px] text-muted-foreground leading-tight">
                          Adicionar
                        </span>
                      </>
                    )}
                  </button>
                )}
              </div>
              {product.images.length >= MAX_PRODUCT_IMAGES && (
                <p className="text-[11px] text-muted-foreground">
                  Limite de {MAX_PRODUCT_IMAGES} fotos atingido. Remova uma pra
                  adicionar outra.
                </p>
              )}
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <Label htmlFor={`product-name-${index}`}>Nome</Label>
                <Input
                  id={`product-name-${index}`}
                  value={product.name}
                  maxLength={MAX_PRODUCT_NAME}
                  placeholder="Ex: Consultoria de vendas B2B"
                  onChange={(e) => updateAt(index, { name: e.target.value })}
                />
                <p className="text-xs text-muted-foreground mt-1">
                  {product.name.length}/{MAX_PRODUCT_NAME}
                </p>
              </div>
              <div>
                <Label htmlFor={`product-price-${index}`}>Preço</Label>
                <BrlCurrencyInput
                  id={`product-price-${index}`}
                  value={product.price != null ? String(product.price) : ""}
                  onChange={(raw) =>
                    updateAt(index, {
                      price: raw === "" ? null : Number(raw),
                    })
                  }
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Deixe em branco se preferir não publicar preço fixo.
                </p>
              </div>
            </div>

            <div className="grid sm:grid-cols-[1fr_auto] gap-3">
              <div>
                <Label htmlFor={`product-category-${index}`}>Categoria *</Label>
                <ProductCategoryCombobox
                  id={`product-category-${index}`}
                  value={product.category}
                  onChange={(category) => updateAt(index, { category })}
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Obrigatória — agrupa produtos no filtro de busca.
                </p>
              </div>
              <div>
                <Label htmlFor={`product-status-${index}`}>Status</Label>
                <Select
                  value={product.status ?? "active"}
                  onValueChange={(v) =>
                    updateAt(index, { status: v as MatchProductStatus })
                  }
                >
                  <SelectTrigger
                    id={`product-status-${index}`}
                    className="w-full sm:w-40"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MATCH_PRODUCT_STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {MATCH_PRODUCT_STATUS_LABELS[s]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground mt-1">
                  Pausado/arquivado fica oculto dos demais membros.
                </p>
              </div>
            </div>

            <div>
              <Label htmlFor={`product-desc-${index}`}>Descrição</Label>
              <Textarea
                id={`product-desc-${index}`}
                rows={3}
                value={product.description ?? ""}
                maxLength={MAX_PRODUCT_DESC}
                placeholder="O que o produto entrega, para quem, como"
                onChange={(e) =>
                  updateAt(index, { description: e.target.value })
                }
              />
              <p className="text-xs text-muted-foreground mt-1">
                {(product.description ?? "").length}/{MAX_PRODUCT_DESC}
              </p>
            </div>

            <div>
              <Label htmlFor={`product-url-${index}`}>Link do produto</Label>
              <Input
                id={`product-url-${index}`}
                type="url"
                value={product.external_url ?? ""}
                maxLength={MAX_EXTERNAL_URL}
                placeholder="https://..."
                onChange={(e) =>
                  updateAt(index, { external_url: e.target.value })
                }
              />
              <p className="text-xs text-muted-foreground mt-1">
                Opcional. Se preenchido, o pop-up "Saiba mais" mostra um botão
                "Comprar" levando pra esse link.
              </p>
            </div>

            {/* Salvar produto individualmente (sem precisar ir até o Salvar geral) */}
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/60">
              <p className="text-[11px] text-muted-foreground">
                {needsFullSave
                  ? "Como esse é seu primeiro produto, o clique vai criar o perfil completo junto."
                  : isSaved && !isDirty
                    ? "Esse produto já está publicado no seu perfil."
                    : "Salva esse produto direto, sem precisar ir até o final."}
              </p>
              <Button
                type="button"
                variant={isSaved && !isDirty ? "ghost" : "default"}
                size="sm"
                onClick={() => handleSaveProduct(index)}
                disabled={!canSave}
                className={cn(
                  "gap-2 shrink-0",
                  !isSaved || isDirty
                    ? "bg-brl-primary hover:bg-brl-primary-hover text-white disabled:bg-brl-primary/40"
                    : "text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/20",
                )}
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : isSaved && !isDirty ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                {saveLabel}
              </Button>
            </div>
          </div>
          );
        })}

        <Button
          type="button"
          variant="outline"
          onClick={add}
          className="gap-2 w-full sm:w-auto"
        >
          <Plus className="w-4 h-4" />
          Adicionar produto
        </Button>
      </CardContent>

      <ImageCropDialog
        file={cropFile}
        open={cropOpen}
        onOpenChange={(next) => {
          setCropOpen(next);
          if (!next) {
            setCropFile(null);
            setCropIndex(null);
          }
        }}
        aspect={1}
        title="Ajustar foto do produto"
        description="Arraste e redimensione a área quadrada que vai aparecer no card e no perfil. A proporção 1:1 é fixa."
        isProcessing={cropIndex !== null && uploadingIdx.has(cropIndex)}
        onConfirm={handleCropConfirm}
      />

      <AlertDialog
        open={removeIndex !== null}
        onOpenChange={(next) => {
          if (!next) setRemoveIndex(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover este produto?</AlertDialogTitle>
            <AlertDialogDescription>
              {(() => {
                const target =
                  removeIndex !== null ? products[removeIndex] : null;
                const name = target?.name?.trim() || "Este produto";
                if (target?.id) {
                  return (
                    <>
                      <strong>{name}</strong> está publicado no seu perfil.
                      Remover agora vai apagar permanentemente — não tem como
                      desfazer.
                    </>
                  );
                }
                return (
                  <>
                    O que foi preenchido em <strong>{name}</strong> será
                    descartado. Esse produto ainda não foi salvo no seu perfil.
                  </>
                );
              })()}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteProduct.isPending}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteProduct.isPending}
              onClick={async (e) => {
                // Previne o fechamento default do AlertDialog antes do await —
                // queremos manter o dialog aberto enquanto o delete roda.
                e.preventDefault();
                if (removeIndex === null) return;
                const idx = removeIndex;
                await removeAt(idx);
                setRemoveIndex(null);
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteProduct.isPending ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 mr-2 animate-spin" />
                  Removendo…
                </>
              ) : (
                "Remover"
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

// =========================================================================
// Sub-componente: campo de tags com combobox + criar inline + limite 5
// =========================================================================

interface TagsFieldProps {
  selectedIds: string[];
  onChange: (ids: string[]) => void;
}

function TagsField({ selectedIds, onChange }: TagsFieldProps) {
  const catalog = useMatchTagsCatalog();
  const createTag = useCreateMatchTag();

  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const allTags = useMemo(() => catalog.data ?? [], [catalog.data]);
  const tagsById = useMemo(
    () => new Map(allTags.map((t) => [t.id, t])),
    [allTags],
  );

  const selectedTags: MatchTag[] = useMemo(
    () =>
      selectedIds
        .map((id) => tagsById.get(id))
        .filter((t): t is MatchTag => !!t),
    [selectedIds, tagsById],
  );

  const atLimit = selectedIds.length >= MAX_TAGS;
  const normalizedSearch = search.trim().toLowerCase();
  const searchMatchesExisting = allTags.some(
    (t) => t.name_normalized === normalizedSearch,
  );

  const toggle = (tagId: string) => {
    if (selectedIds.includes(tagId)) {
      onChange(selectedIds.filter((id) => id !== tagId));
      return;
    }
    if (atLimit) {
      toast.error(`Máximo de ${MAX_TAGS} categorias por perfil`);
      return;
    }
    onChange([...selectedIds, tagId]);
  };

  const remove = (tagId: string) => {
    onChange(selectedIds.filter((id) => id !== tagId));
  };

  const handleCreate = async () => {
    const trimmed = search.trim();
    if (!trimmed) return;
    if (atLimit) {
      toast.error(`Máximo de ${MAX_TAGS} categorias por perfil`);
      return;
    }
    try {
      const tag = await createTag.mutateAsync(trimmed);
      setSearch("");
      if (!selectedIds.includes(tag.id)) {
        onChange([...selectedIds, tag.id]);
      }
    } catch {
      // toast já é mostrado pelo hook
    }
  };

  return (
    <div>
      <Label>Categorias</Label>
      <p className="text-xs text-muted-foreground mt-0.5 mb-2">
        Escolha as categorias que descrevem o que a empresa entrega, ou crie uma
        nova escrevendo no campo de busca e apertando Enter. Seu perfil será
        encontrado a partir das escolhas desse campo. Máximo de {MAX_TAGS} por perfil.
      </p>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className="w-full justify-between font-normal"
            disabled={catalog.isLoading}
          >
            <span className="text-muted-foreground">
              {atLimit
                ? `Limite atingido (${MAX_TAGS}/${MAX_TAGS})`
                : `Adicionar categoria... (${selectedIds.length}/${MAX_TAGS})`}
            </span>
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
          <Command shouldFilter={true}>
            <CommandInput
              placeholder="Buscar ou criar novo..."
              value={search}
              onValueChange={setSearch}
            />
            <CommandList>
              {normalizedSearch && !searchMatchesExisting && (
                <CommandGroup heading="Criar">
                  <CommandItem
                    value={`__create__${search}`}
                    onSelect={handleCreate}
                    disabled={atLimit || createTag.isPending}
                    className="gap-2"
                  >
                    {createTag.isPending ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    <span>Criar «{search.trim()}»</span>
                  </CommandItem>
                </CommandGroup>
              )}
              <CommandEmpty>Nenhuma categoria encontrada.</CommandEmpty>
              {allTags.length > 0 && (
                <CommandGroup heading="Catálogo">
                  {allTags.map((tag) => {
                    const isSelected = selectedIds.includes(tag.id);
                    return (
                      <CommandItem
                        key={tag.id}
                        value={tag.name}
                        onSelect={() => toggle(tag.id)}
                        disabled={!isSelected && atLimit}
                        className="gap-2"
                      >
                        <Check
                          className={
                            isSelected
                              ? "w-3.5 h-3.5 opacity-100"
                              : "w-3.5 h-3.5 opacity-0"
                          }
                        />
                        <span>{tag.name}</span>
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              )}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {selectedTags.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-2">
          {selectedTags.map((tag) => (
            <Badge key={tag.id} variant="secondary" className="gap-1">
              {tag.name}
              <button
                type="button"
                onClick={() => remove(tag.id)}
                className="hover:text-destructive"
                aria-label={`Remover ${tag.name}`}
              >
                <X className="w-3 h-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
      {atLimit && (
        <p className="text-xs text-muted-foreground mt-2">
          Máximo de {MAX_TAGS} categorias atingido. Remova uma pra adicionar outra.
        </p>
      )}
    </div>
  );
}

// =========================================================================
// Sub-componente: campo de indústria (single-select com criar inline)
// =========================================================================

interface IndustryFieldProps {
  selectedId: string | null;
  onChange: (id: string | null) => void;
}

function IndustryField({ selectedId, onChange }: IndustryFieldProps) {
  const catalog = useMatchIndustriesCatalog();
  const createIndustry = useCreateMatchIndustry();
  const deleteIndustry = useDeleteMatchIndustry();

  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const allIndustries = useMemo(() => catalog.data ?? [], [catalog.data]);
  const industriesById = useMemo(
    () => new Map(allIndustries.map((i) => [i.id, i])),
    [allIndustries],
  );

  const selectedIndustry: MatchIndustry | null = selectedId
    ? industriesById.get(selectedId) ?? null
    : null;

  const normalizedSearch = search.trim().toLowerCase();
  const searchMatchesExisting = allIndustries.some(
    (i) => i.name_normalized === normalizedSearch,
  );

  const select = (industryId: string) => {
    onChange(selectedId === industryId ? null : industryId);
    setOpen(false);
  };

  const clear = () => {
    onChange(null);
  };

  const handleCreate = async () => {
    const trimmed = search.trim();
    if (!trimmed) return;
    try {
      const industry = await createIndustry.mutateAsync(trimmed);
      setSearch("");
      onChange(industry.id);
      setOpen(false);
    } catch {
      // toast já é mostrado pelo hook
    }
  };

  return (
    <div>
      <Label>Indústria</Label>
      <p className="text-xs text-muted-foreground mt-0.5 mb-2">
        Escolha a indústria da lista abaixo, ou crie uma nova escrevendo no campo
        de busca e apertando Enter. Apenas uma indústria por perfil.
      </p>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className="w-full justify-between font-normal"
            disabled={catalog.isLoading}
          >
            <span className={selectedIndustry ? "" : "text-muted-foreground"}>
              {selectedIndustry ? selectedIndustry.name : "Selecionar indústria..."}
            </span>
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
          <Command shouldFilter={true}>
            <CommandInput
              placeholder="Buscar ou criar nova..."
              value={search}
              onValueChange={setSearch}
            />
            <CommandList>
              {normalizedSearch && !searchMatchesExisting && (
                <CommandGroup heading="Criar">
                  <CommandItem
                    value={`__create__${search}`}
                    onSelect={handleCreate}
                    disabled={createIndustry.isPending}
                    className="gap-2"
                  >
                    {createIndustry.isPending ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    <span>Criar «{search.trim()}»</span>
                  </CommandItem>
                </CommandGroup>
              )}
              <CommandEmpty>Nenhuma indústria encontrada.</CommandEmpty>
              {allIndustries.length > 0 && (
                <CommandGroup heading="Catálogo">
                  {allIndustries.map((industry) => {
                    const isSelected = selectedId === industry.id;
                    const handleDelete = (e: React.MouseEvent | React.KeyboardEvent) => {
                      e.preventDefault();
                      e.stopPropagation();
                      const confirmed = window.confirm(
                        `Remover "${industry.name}" do catálogo?\n\n` +
                          `Empresas que estavam usando essa indústria ficarão sem indústria. Essa ação não pode ser desfeita.`,
                      );
                      if (!confirmed) return;
                      if (isSelected) onChange(null);
                      deleteIndustry.mutate(industry.id);
                    };
                    return (
                      <CommandItem
                        key={industry.id}
                        value={industry.name}
                        onSelect={() => select(industry.id)}
                        className="gap-2 pr-1"
                      >
                        <Check
                          className={
                            isSelected
                              ? "w-3.5 h-3.5 opacity-100"
                              : "w-3.5 h-3.5 opacity-0"
                          }
                        />
                        <span className="flex-1 truncate">{industry.name}</span>
                        <button
                          type="button"
                          onClick={handleDelete}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") handleDelete(e);
                          }}
                          disabled={deleteIndustry.isPending}
                          className="ml-2 p-1 rounded text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors disabled:opacity-50"
                          aria-label={`Remover ${industry.name} do catálogo`}
                          title="Remover do catálogo"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </CommandItem>
                    );
                  })}
                </CommandGroup>
              )}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>

      {selectedIndustry && (
        <div className="flex flex-wrap gap-1 mt-2">
          <Badge variant="secondary" className="gap-1">
            {selectedIndustry.name}
            <button
              type="button"
              onClick={clear}
              className="hover:text-destructive"
              aria-label={`Remover ${selectedIndustry.name}`}
            >
              <X className="w-3 h-3" />
            </button>
          </Badge>
        </div>
      )}
    </div>
  );
}

// =========================================================================
// Sub-componente: picker de empresa no Google Maps (reusa busca do Maestro)
// =========================================================================

export interface GooglePlaceValue {
  id: string | null;
  name: string | null;
  address: string | null;
  url: string;
}

interface GooglePlaceFieldProps {
  selected: GooglePlaceValue | null;
  onChange: (next: GooglePlaceValue | null) => void;
}

function GooglePlaceField({ selected, onChange }: GooglePlaceFieldProps) {
  const searchPlaces = useSearchPlaces();
  const [query, setQuery] = useState("");
  // Mensagem informativa exibida durante a busca em 2 fases (DF → Brasil).
  // Também serve de flag de busca-em-andamento pro debounce não disparar
  // duas buscas em paralelo.
  const [searchPhase, setSearchPhase] = useState<"df" | "fallback" | null>(null);
  /** Termo buscado que não retornou nada — vira a mensagem "não encontramos". */
  const [notFound, setNotFound] = useState<string | null>(null);

  const runSearch = async () => {
    const term = query.trim();
    if (!term) {
      toast.error("Digite o nome da empresa pra buscar.");
      return;
    }
    if (searchPhase) return; // busca em andamento
    setNotFound(null);
    try {
      // 1) Tenta primeiro restringindo a Brasília-DF — a maioria das empresas
      //    do BRL Match está no DF, então os resultados ficam mais precisos
      //    e relevantes.
      setSearchPhase("df");
      let { candidates: results } = await searchPlaces.mutateAsync(
        `${term} Brasília DF`,
      );

      // 2) Se DF não trouxe nada, expande pro Brasil todo automaticamente.
      if (results.length === 0) {
        setSearchPhase("fallback");
        const fallback = await searchPlaces.mutateAsync(term);
        results = fallback.candidates;
      }

      // Auto-seleciona o melhor resultado com URL pública do Maps. O usuário
      // confere no mini-mapa e pode limpar se não for a empresa certa.
      const best = results.find((c) => !!c.url) ?? null;
      if (best) {
        onChange({
          id: best.placeId,
          name: best.title,
          address: best.address,
          url: best.url,
        });
      } else {
        setNotFound(term);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erro na busca";
      toast.error(message);
    } finally {
      setSearchPhase(null);
    }
  };

  const clear = () => {
    onChange(null);
    setNotFound(null);
  };

  const mapQuery = selected ? selected.address || selected.name || "" : "";

  return (
    <div className="space-y-2 pt-2 border-t border-border">
      <Label htmlFor="google-place-query" className="flex items-center gap-1.5">
        <MapPin className="w-3.5 h-3.5 text-brl-primary" />
        Localização no Google Maps
      </Label>

      {/* Card da seleção atual: mostra mini-mapa pro user conferir
          visualmente. Aparece SEMPRE que há uma seleção (mesmo durante a
          fase de comparar entre candidatos). */}
      {selected && (
        <>
          <div className="rounded-md overflow-hidden border border-border">
            {mapQuery && (
              <iframe
                src={`https://maps.google.com/maps?q=${encodeURIComponent(
                  mapQuery,
                )}&output=embed&hl=pt-BR&z=15`}
                title={`Mapa de ${selected.name || "localização"}`}
                loading="lazy"
                className="w-full h-44 border-0"
              />
            )}
            <div className="flex items-start gap-3 p-3 bg-accent/30 border-t border-border">
              <MapPin className="w-5 h-5 text-brl-primary mt-0.5 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">
                  {selected.name || "Empresa selecionada"}
                </p>
                {selected.address && (
                  <p className="text-xs text-muted-foreground truncate">
                    {selected.address}
                  </p>
                )}
                <a
                  href={selected.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-brl-primary hover:underline mt-1"
                >
                  Abrir no Google Maps
                  <ArrowUpRight className="w-3 h-3" />
                </a>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clear}
                className="shrink-0 text-muted-foreground hover:text-destructive"
              >
                Limpar
              </Button>
            </div>
          </div>
          <p className="text-[11px] text-muted-foreground italic">
            Confira no mapa se é a localização correta. Se não for, clique em
            "Limpar" e busque com outro nome.
          </p>
        </>
      )}

      {/* Busca automática: digite o nome e a busca roda sozinha. Só mostra
          o resultado (mapa acima) ou o aviso de não encontrado. */}
      {!selected && (
        <>
          <p className="text-xs text-muted-foreground">
            Busque o nome da empresa no Google pra adicionar localização + link
            verificado ao perfil.
          </p>
          <div className="flex gap-2">
            <Input
              id="google-place-query"
              value={query}
              placeholder="Ex: Tech Distribuidora"
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void runSearch();
                }
              }}
              disabled={!!searchPhase}
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => void runSearch()}
              disabled={!!searchPhase || !query.trim()}
              className="gap-2 shrink-0"
            >
              {searchPhase ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Search className="w-4 h-4" />
              )}
              Buscar
            </Button>
          </div>
          {searchPhase && (
            <p className="text-xs text-muted-foreground italic">
              {searchPhase === "fallback"
                ? "Não achei em Brasília-DF, ampliando busca pro Brasil todo..."
                : "Buscando no Google Maps... pode levar até 2 minutos."}
            </p>
          )}
          {notFound && !searchPhase && (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
              Não encontramos "{notFound}" no Google Maps. Confira o nome ou
              inclua a cidade (ex.: "{notFound} Taguatinga").
            </p>
          )}
        </>
      )}
    </div>
  );
}
