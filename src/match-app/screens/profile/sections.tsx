import { useEffect, useMemo, useRef, useState } from "react";
import { Camera, Check, ImageIcon, Loader2, MapPin, Plus, Search, X } from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { useAuthContext } from "@/contexts/AuthContext";
import { useMyMatchProfile } from "@/hooks/match/useMatchProfiles";
import { useMatchIndustriesCatalog } from "@/hooks/match/useMatchCatalog";
import { SkeletonChips, SkeletonFields } from "@/components/shared/Skeletons";
import { cn } from "@/lib/utils";
import { useSearchPlaces } from "@/hooks/maestro/useGoogleReviewsAnalysis";
import { ImageCropDialog } from "@/components/match/ImageCropDialog";
import { detectBrasiliaRA } from "@/components/match/brasilia-ras";
import { uploadMatchAsset, type MatchAssetKind } from "@/lib/match-upload";
import { brPhoneToE164, formatBrPhoneDisplay, formatBrPhoneInput } from "@/lib/br-phone";
import { getMatchDisplayName } from "@/components/match/display-name";
import { CompanyAvatar, Field, PrimaryButton, inputClass } from "../../components/ui";
import { DeckCard } from "../../components/SwipeDeck";
import { useSaveMyProfile } from "../../hooks/useProfileEditing";
import { MAX_INTEREST_SECTORS, useMyInterestSectors, useSaveSetores } from "../../hooks/useSetores";
import {
  KEYWORD_MAX,
  KEYWORD_MIN,
  MAX_INTEREST_KEYWORDS,
  MAX_INTEREST_PRODUCT_CATEGORIES,
  limparPalavraChave,
  normalizarTermo,
  useMyProductInterests,
  useSaveProductInterests,
} from "../../hooks/useProdutosDeInteresse";
import { PRODUCT_CATEGORIES } from "@/components/match/product-categories";
import { LIMITS } from "../../config";

// Editores de cada parte do perfil. Usados na edição (/perfil/editar/...) e
// no primeiro acesso guiado (/bem-vindo). `onDone` roda depois de salvar.

export interface SectionProps {
  onDone: () => void;
  /** Texto do botão final ("Salvar" na edição, "Continuar" no guiado). */
  doneLabel?: string;
}

// ── Fotos ───────────────────────────────────────────────────────────────────

export function PhotosSection({ onDone, doneLabel = "Pronto" }: SectionProps) {
  const { company } = useAuthContext();
  const { data: profile } = useMyMatchProfile();
  const save = useSaveMyProfile({ silent: true });
  const [pending, setPending] = useState<{ kind: Extract<MatchAssetKind, "logo" | "banner">; file: File } | null>(null);
  const [uploading, setUploading] = useState(false);
  const logoInput = useRef<HTMLInputElement>(null);
  const bannerInput = useRef<HTMLInputElement>(null);

  const logo = profile?.featured_image_url ?? null;
  const banner = profile?.banner_image_url ?? null;
  const name = getMatchDisplayName(profile ?? null, company ?? null);

  function pick(kind: "logo" | "banner", file?: File) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast.error("Escolha uma imagem (JPG, PNG ou WEBP)");
    if (file.size > 15 * 1024 * 1024) return toast.error("Imagem muito grande");
    setPending({ kind, file });
  }

  async function confirm(blob: Blob) {
    if (!pending || !company?.id) return;
    setUploading(true);
    try {
      const file = new File([blob], `${pending.kind}.webp`, { type: blob.type || "image/webp" });
      const url = await uploadMatchAsset(file, company.id, pending.kind);
      await save.mutateAsync(pending.kind === "logo" ? { featured_image_url: url } : { banner_image_url: url });
      setPending(null);
    } catch (err) {
      toast.error((err as Error).message || "Não foi possível enviar a imagem");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="mb-2 text-sm font-semibold text-[var(--match-grey-shadow)]">Capa</p>
        <button
          type="button"
          onClick={() => bannerInput.current?.click()}
          className="relative block aspect-[3/1] w-full overflow-hidden rounded-2xl border-2 border-dashed border-[var(--match-border)] bg-[var(--match-page-bg)]"
        >
          {banner ? <img src={banner} alt="Capa" className="h-full w-full object-cover" /> : null}
          <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-[13px] font-semibold text-[var(--match-navy)]">
            {!banner ? <ImageIcon className="h-6 w-6" /> : null}
            <span className={banner ? "rounded-full bg-white/90 px-3 py-1" : ""}>{banner ? "Trocar capa" : "Adicionar capa"}</span>
          </span>
        </button>
        <p className="mt-1 text-xs text-[var(--match-grey-medium)]">Uma foto horizontal da empresa, equipe ou produto.</p>
      </div>

      <div className="flex items-center gap-4">
        <button type="button" onClick={() => logoInput.current?.click()} className="relative">
          <CompanyAvatar src={logo ?? company?.logo_url} name={name} size={88} />
          <span className="absolute bottom-0 right-0 flex h-8 w-8 items-center justify-center rounded-full bg-[var(--match-navy)] text-white ring-2 ring-white">
            <Camera className="h-4 w-4" />
          </span>
        </button>
        <div>
          <p className="text-sm font-semibold text-[var(--match-grey-shadow)]">Logo</p>
          <p className="text-xs text-[var(--match-grey-medium)]">Aparece nos cartões, matches e conversas.</p>
        </div>
      </div>

      <input ref={logoInput} type="file" accept="image/*" className="hidden" onChange={(e) => { pick("logo", e.target.files?.[0]); e.target.value = ""; }} />
      <input ref={bannerInput} type="file" accept="image/*" className="hidden" onChange={(e) => { pick("banner", e.target.files?.[0]); e.target.value = ""; }} />

      <ImageCropDialog
        file={pending?.file ?? null}
        open={!!pending}
        onOpenChange={(o) => !o && !uploading && setPending(null)}
        aspect={pending?.kind === "banner" ? 3 : 1}
        title={pending?.kind === "banner" ? "Ajustar capa" : "Ajustar logo"}
        description="Arraste para escolher o enquadramento."
        onConfirm={confirm}
        isProcessing={uploading}
      />

      <PrimaryButton onClick={onDone} disabled={uploading}>
        {doneLabel}
      </PrimaryButton>
    </div>
  );
}

// ── Nome e apresentação ─────────────────────────────────────────────────────

export function BasicsSection({ onDone, doneLabel = "Salvar" }: SectionProps) {
  const { company } = useAuthContext();
  const { data: profile } = useMyMatchProfile();
  const save = useSaveMyProfile({ silent: true });
  const [name, setName] = useState("");
  const [pitch, setPitch] = useState("");

  useEffect(() => {
    setName(profile?.display_name ?? "");
    setPitch(profile?.pitch ?? "");
  }, [profile?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit() {
    await save.mutateAsync({ display_name: name.trim() || null, pitch: pitch.trim() || null });
    onDone();
  }

  return (
    <div className="space-y-5">
      <Field
        label="Nome no BRL Match"
        count={name.length}
        max={LIMITS.displayName}
        hint={`Em branco, aparece "${company?.trading_name || company?.name || "o nome da empresa"}".`}
      >
        <input
          value={name}
          maxLength={LIMITS.displayName}
          onChange={(e) => setName(e.target.value)}
          placeholder={company?.trading_name || company?.name || ""}
          className={inputClass}
        />
      </Field>
      <Field label="Apresentação" count={pitch.length} max={LIMITS.pitch} hint="Em uma ou duas frases: o que sua empresa faz e para quem.">
        <textarea
          value={pitch}
          maxLength={LIMITS.pitch}
          rows={4}
          onChange={(e) => setPitch(e.target.value)}
          placeholder="Ex.: Consultoria de gestão financeira para clínicas e consultórios em Brasília."
          className={`${inputClass} resize-none`}
        />
      </Field>
      <PrimaryButton onClick={submit} loading={save.isPending}>
        {doneLabel}
      </PrimaryButton>
    </div>
  );
}

// ── Setor e interesses ──────────────────────────────────────────────────────

export function SectorsSection({
  onDone,
  doneLabel = "Salvar",
  onSkip,
  skipLabel = "Agora não",
}: SectionProps & { onSkip?: () => void; skipLabel?: string }) {
  const { data: profile } = useMyMatchProfile();
  const catalog = useMatchIndustriesCatalog();
  const mine = useMyInterestSectors();
  const save = useSaveSetores();
  const produtosMeus = useMyProductInterests();
  const saveProdutos = useSaveProductInterests();
  const [sector, setSector] = useState("");
  const [interests, setInterests] = useState<string[]>([]);
  const [categorias, setCategorias] = useState<string[]>([]);
  const [palavras, setPalavras] = useState<string[]>([]);
  const [termo, setTermo] = useState("");

  useEffect(() => {
    setSector(profile?.industry_id ?? "");
  }, [profile?.id, profile?.industry_id]);
  useEffect(() => {
    if (mine.data) setInterests(mine.data);
  }, [mine.data]);
  useEffect(() => {
    if (!produtosMeus.data) return;
    setCategorias(produtosMeus.data.categories);
    setPalavras(produtosMeus.data.keywords);
  }, [produtosMeus.data]);

  const sectors = useMemo(
    () => [...(catalog.data ?? [])].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")),
    [catalog.data],
  );
  const full = interests.length >= MAX_INTEREST_SECTORS;

  function toggle(id: string) {
    setInterests((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length >= MAX_INTEREST_SECTORS ? prev : [...prev, id],
    );
  }

  const categoriasCheias = categorias.length >= MAX_INTEREST_PRODUCT_CATEGORIES;
  function toggleCategoria(c: string) {
    setCategorias((prev) =>
      prev.includes(c) ? prev.filter((x) => x !== c) : prev.length >= MAX_INTEREST_PRODUCT_CATEGORIES ? prev : [...prev, c],
    );
  }

  function adicionarPalavra() {
    const nova = limparPalavraChave(termo);
    if (nova.length < KEYWORD_MIN) return toast.error(`A palavra-chave precisa de pelo menos ${KEYWORD_MIN} letras.`);
    if (palavras.length >= MAX_INTEREST_KEYWORDS) {
      return toast.error(`Dá para marcar até ${MAX_INTEREST_KEYWORDS} palavras-chave.`);
    }
    // "Páprica" e "paprica" são a mesma palavra (é assim que o banco compara).
    if (palavras.some((p) => normalizarTermo(p) === normalizarTermo(nova))) {
      setTermo("");
      return;
    }
    setPalavras((prev) => [...prev, nova]);
    setTermo("");
  }

  async function submit() {
    if (!sector) return toast.error("Escolha o setor da sua empresa.");
    if (interests.length === 0) return toast.error("Escolha pelo menos um setor de interesse.");
    try {
      const profileId = (await save.mutateAsync({ industryId: sector, interests })) ?? profile?.id;
      if (profileId) {
        await saveProdutos.mutateAsync({ profileId, categories: categorias, keywords: palavras });
      }
    } catch {
      return toast.error("Não foi possível salvar os interesses. Tente de novo.");
    }
    onDone();
  }

  if (catalog.isLoading || mine.isLoading || produtosMeus.isLoading) {
    return (
      <div className="space-y-6">
        <SkeletonFields fields={1} label="Carregando setores" />
        <SkeletonChips count={12} className="[&>*]:h-9" label="Carregando setores" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Field label="Setor da sua empresa" hint="Quem tem interesse no seu setor é avisado quando você publica o perfil.">
        <select value={sector} onChange={(e) => setSector(e.target.value)} className={inputClass}>
          <option value="" disabled>
            Escolha o setor
          </option>
          {sectors.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </Field>

      <fieldset>
        <legend className="w-full">
          <span className="flex items-baseline justify-between text-sm font-semibold text-[var(--match-grey-shadow)]">
            <span>Com quais setores você quer fazer negócio?</span>
            <span className="text-xs font-normal text-[var(--match-grey-medium)]">
              {interests.length}/{MAX_INTEREST_SECTORS}
            </span>
          </span>
        </legend>
        <p className="mt-1 text-xs text-[var(--match-grey-medium)]">
          Avisamos você no app e no WhatsApp quando entrar uma empresa desses setores.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {sectors.map((s) => {
            const on = interests.includes(s.id);
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={on}
                disabled={!on && full}
                onClick={() => toggle(s.id)}
                className={cn(
                  "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-40",
                  on
                    ? "border-[var(--match-navy)] bg-[var(--match-navy)] text-white"
                    : "border-[var(--match-border)] bg-white text-[var(--match-grey-shadow)] active:bg-black/5",
                )}
              >
                {on ? <Check className="h-4 w-4" /> : null}
                {s.name}
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend className="w-full">
          <span className="flex items-baseline justify-between text-sm font-semibold text-[var(--match-grey-shadow)]">
            <span>Que produtos vocês procuram?</span>
            <span className="text-xs font-normal text-[var(--match-grey-medium)]">Opcional</span>
          </span>
        </legend>
        <p className="mt-1 text-xs text-[var(--match-grey-medium)]">
          Avisamos você no app e no WhatsApp quando uma empresa cadastrar um produto destas categorias ou com estas
          palavras.
        </p>

        <p className="mt-4 flex items-baseline justify-between text-xs font-semibold text-[var(--match-grey-shadow)]">
          <span>Categorias de produto</span>
          <span className="font-normal text-[var(--match-grey-medium)]">
            {categorias.length}/{MAX_INTEREST_PRODUCT_CATEGORIES}
          </span>
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {PRODUCT_CATEGORIES.map((c) => {
            const on = categorias.includes(c);
            return (
              <button
                key={c}
                type="button"
                aria-pressed={on}
                aria-label={`Categoria ${c}`}
                disabled={!on && categoriasCheias}
                onClick={() => toggleCategoria(c)}
                className={cn(
                  "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-40",
                  on
                    ? "border-[var(--match-navy)] bg-[var(--match-navy)] text-white"
                    : "border-[var(--match-border)] bg-white text-[var(--match-grey-shadow)] active:bg-black/5",
                )}
              >
                {on ? <Check className="h-4 w-4" /> : null}
                {c}
              </button>
            );
          })}
        </div>

        <label
          htmlFor="match-palavra-chave"
          className="mt-5 flex items-baseline justify-between text-xs font-semibold text-[var(--match-grey-shadow)]"
        >
          <span>Palavras-chave</span>
          <span className="font-normal text-[var(--match-grey-medium)]">
            {palavras.length}/{MAX_INTEREST_KEYWORDS}
          </span>
        </label>
        <div className="mt-2 flex gap-2">
          <input
            id="match-palavra-chave"
            value={termo}
            maxLength={KEYWORD_MAX}
            onChange={(e) => setTermo(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                adicionarPalavra();
              }
            }}
            placeholder="Ex.: energia solar"
            className={inputClass}
          />
          <button
            type="button"
            onClick={adicionarPalavra}
            disabled={!termo.trim() || palavras.length >= MAX_INTEREST_KEYWORDS}
            className="flex shrink-0 items-center gap-1 rounded-xl border border-[var(--match-border)] px-3 text-sm font-semibold text-[var(--match-navy)] disabled:opacity-40"
          >
            <Plus className="h-4 w-4" /> Adicionar
          </button>
        </div>
        <p className="mt-1 text-xs text-[var(--match-grey-medium)]">
          Comparamos com o nome e a descrição dos produtos, sem acento e por palavra inteira.
        </p>
        {palavras.length > 0 ? (
          <ul className="mt-3 flex flex-wrap gap-2" aria-label="Palavras-chave escolhidas">
            {palavras.map((p) => (
              <li
                key={p}
                className="flex items-center gap-1 rounded-full bg-[var(--match-navy)] py-1.5 pl-3 pr-1.5 text-sm font-medium text-white"
              >
                {p}
                <button
                  type="button"
                  aria-label={`Remover ${p}`}
                  onClick={() => setPalavras((prev) => prev.filter((x) => x !== p))}
                  className="rounded-full p-0.5 hover:bg-white/20"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </fieldset>

      <div className={onSkip ? "grid grid-cols-2 gap-3" : undefined}>
        {onSkip ? (
          <PrimaryButton variant="outline" onClick={onSkip}>
            {skipLabel}
          </PrimaryButton>
        ) : null}
        <PrimaryButton
          onClick={submit}
          loading={save.isPending || saveProdutos.isPending}
          disabled={!sector || interests.length === 0}
        >
          {doneLabel}
        </PrimaryButton>
      </div>
    </div>
  );
}

// ── Contatos ────────────────────────────────────────────────────────────────

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function ContactsSection({ onDone, doneLabel = "Salvar", requireOne = false }: SectionProps & { requireOne?: boolean }) {
  const { data: profile } = useMyMatchProfile();
  const save = useSaveMyProfile({ silent: true });
  const [whatsapp, setWhatsapp] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [instagram, setInstagram] = useState("");

  useEffect(() => {
    setWhatsapp(formatBrPhoneDisplay(profile?.whatsapp_contact));
    setEmail(profile?.email_contact ?? "");
    setWebsite(profile?.website ?? "");
    setInstagram(profile?.instagram ?? "");
  }, [profile?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit() {
    const phone = whatsapp.trim() ? brPhoneToE164(whatsapp) : null;
    if (whatsapp.trim() && !phone) return toast.error("WhatsApp incompleto: informe DDD e número.");
    const mail = email.trim().toLowerCase();
    if (mail && !EMAIL_RE.test(mail)) return toast.error("E-mail inválido.");
    if (requireOne && !phone && !mail) return toast.error("Informe pelo menos um WhatsApp ou e-mail.");
    if (!phone && !mail && profile?.is_published) {
      return toast.error("Perfil publicado precisa de um WhatsApp ou e-mail.");
    }
    await save.mutateAsync({
      whatsapp_contact: phone,
      email_contact: mail || null,
      website: website.trim() || null,
      instagram: instagram.trim().replace(/^@/, "") || null,
    });
    onDone();
  }

  return (
    <div className="space-y-5">
      <p className="text-sm text-[var(--match-grey-medium)]">
        Quem deu match com você usa esses contatos para falar com a sua empresa.
      </p>
      <Field label="WhatsApp">
        <input
          inputMode="tel"
          autoComplete="tel"
          value={whatsapp}
          onChange={(e) => setWhatsapp(formatBrPhoneInput(e.target.value))}
          placeholder="(00) 00000-0000"
          className={inputClass}
        />
      </Field>
      <Field label="E-mail comercial">
        <input
          type="email"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="contato@empresa.com.br"
          className={inputClass}
        />
      </Field>
      <Field label="Site">
        <input inputMode="url" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="empresa.com.br" className={inputClass} />
      </Field>
      <Field label="Instagram">
        <input value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="@suaempresa" className={inputClass} />
      </Field>
      <PrimaryButton onClick={submit} loading={save.isPending}>
        {doneLabel}
      </PrimaryButton>
    </div>
  );
}

// ── Localização (Google Maps) ───────────────────────────────────────────────

export function LocationSection({ onDone, doneLabel = "Salvar" }: SectionProps) {
  const { company } = useAuthContext();
  const { data: profile } = useMyMatchProfile();
  const save = useSaveMyProfile({ silent: true });
  const search = useSearchPlaces();
  const [query, setQuery] = useState("");
  const [phase, setPhase] = useState<"df" | "brasil" | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [place, setPlace] = useState<{ id: string | null; name: string; address: string; url: string | null } | null>(null);

  useEffect(() => {
    setQuery(profile?.display_name || company?.trading_name || company?.name || "");
    setPlace(
      profile?.google_place_url
        ? {
            id: profile.google_place_id,
            name: profile.google_place_name ?? "",
            address: profile.google_place_address ?? "",
            url: profile.google_place_url,
          }
        : null,
    );
  }, [profile?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function runSearch() {
    const term = query.trim();
    if (!term || phase) return;
    setNotFound(false);
    try {
      // Primeiro no DF (onde está a maioria das empresas do Match), depois no Brasil.
      setPhase("df");
      let { candidates } = await search.mutateAsync(`${term} Brasília DF`);
      if (candidates.length === 0) {
        setPhase("brasil");
        candidates = (await search.mutateAsync(term)).candidates;
      }
      const best = candidates.find((c) => !!c.url) ?? null;
      if (best) setPlace({ id: best.placeId, name: best.title, address: best.address, url: best.url });
      else setNotFound(true);
    } catch (err) {
      toast.error((err as Error).message || "Erro na busca");
    } finally {
      setPhase(null);
    }
  }

  async function submit() {
    await save.mutateAsync({
      google_place_id: place?.id ?? null,
      google_place_name: place?.name ?? null,
      google_place_address: place?.address ?? null,
      google_place_url: place?.url ?? null,
      place_ra: detectBrasiliaRA(place?.address ?? null),
    });
    onDone();
  }

  const mapQuery = place ? place.address || place.name : "";

  return (
    <div className="space-y-5">
      <p className="text-sm text-[var(--match-grey-medium)]">
        Buscamos sua empresa no Google Maps. Em Brasília, a região (RA) entra no perfil e ajuda empresas
        vizinhas a encontrar você.
      </p>
      <div className="flex gap-2">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Nome da empresa no Google"
          className={inputClass}
          onKeyDown={(e) => e.key === "Enter" && runSearch()}
        />
        <button
          type="button"
          onClick={runSearch}
          disabled={!!phase}
          aria-label="Buscar"
          className="flex h-[50px] w-[50px] shrink-0 items-center justify-center rounded-xl bg-[var(--match-navy)] text-white disabled:opacity-50"
        >
          {phase ? <Loader2 className="h-5 w-5 animate-spin" /> : <Search className="h-5 w-5" />}
        </button>
      </div>
      {phase ? (
        <p className="text-xs text-[var(--match-grey-medium)]">
          {phase === "df" ? "Procurando em Brasília…" : "Não achamos no DF, procurando no Brasil…"} Pode levar até 2 minutos.
        </p>
      ) : null}
      {notFound ? <p className="text-sm text-amber-700">Não encontramos. Tente o nome exato que aparece no Google Maps.</p> : null}

      {place ? (
        <div className="overflow-hidden rounded-2xl border border-[var(--match-border)]">
          {mapQuery ? (
            <iframe
              title="Mapa"
              src={`https://maps.google.com/maps?q=${encodeURIComponent(mapQuery)}&output=embed&hl=pt-BR&z=15`}
              className="h-44 w-full"
              loading="lazy"
            />
          ) : null}
          <div className="flex items-start gap-2 p-3">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[var(--match-navy)]" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{place.name}</p>
              <p className="text-xs text-[var(--match-grey-medium)]">{place.address}</p>
              {detectBrasiliaRA(place.address) ? (
                <p className="mt-1 text-xs font-medium text-[var(--match-navy)]">Região: {detectBrasiliaRA(place.address)}</p>
              ) : null}
            </div>
            <button type="button" aria-label="Remover localização" onClick={() => setPlace(null)}>
              <X className="h-5 w-5 text-[var(--match-grey-medium)]" />
            </button>
          </div>
        </div>
      ) : null}

      <PrimaryButton onClick={submit} loading={save.isPending} disabled={!!phase}>
        {doneLabel}
      </PrimaryButton>
    </div>
  );
}

// ── Publicação ──────────────────────────────────────────────────────────────

export function PublishSection({ onDone, doneLabel = "Salvar" }: SectionProps) {
  const { company } = useAuthContext();
  const { data: profile } = useMyMatchProfile();
  const save = useSaveMyProfile({ silent: true });
  const [published, setPublished] = useState(true);
  const hasContact = !!(profile?.whatsapp_contact || profile?.email_contact);

  useEffect(() => {
    setPublished(profile ? profile.is_published || !profile.unpublished_at : true);
  }, [profile?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit() {
    await save.mutateAsync({ is_published: published && hasContact });
    onDone();
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-4 rounded-2xl border border-[var(--match-border)] bg-white p-4">
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold text-[var(--match-grey-shadow)]">Aparecer para as outras empresas</p>
          <p className="text-xs text-[var(--match-grey-medium)]">
            {hasContact
              ? "Com o perfil publicado, sua empresa entra no Descobrir e na busca."
              : "Adicione um WhatsApp ou e-mail para poder publicar."}
          </p>
        </div>
        <Switch checked={published && hasContact} disabled={!hasContact} onCheckedChange={setPublished} aria-label="Publicar perfil" />
      </div>

      {profile ? (
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--match-grey-medium)]">
            Como as outras empresas veem você
          </p>
          <div className="pointer-events-none mx-auto aspect-[3/4] w-full max-w-[320px]">
            <DeckCard entry={{ profile: { ...profile, company: company ?? null }, isFeatured: false, likedYou: false }} />
          </div>
        </div>
      ) : null}

      <PrimaryButton onClick={submit} loading={save.isPending}>
        {doneLabel}
      </PrimaryButton>
    </div>
  );
}
