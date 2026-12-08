import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Loader2, PackagePlus, Star, Trash2, X } from "lucide-react";
import { toast } from "sonner";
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
import { useAuthContext } from "@/contexts/AuthContext";
import { useMyMatchProfile } from "@/hooks/match/useMatchProfiles";
import { useDeleteMatchProduct, useUpsertMatchProduct } from "@/hooks/match/useMatchProducts";
import { MY_PROFILE_KEY, PROFILES_KEY } from "@/hooks/match/match-helpers";
import { ImageCropDialog } from "@/components/match/ImageCropDialog";
import { PRODUCT_CATEGORIES } from "@/components/match/product-categories";
import {
  MATCH_PRODUCT_STATUS_LABELS,
  MATCH_PRODUCT_STATUSES,
  type MatchProductImageFormData,
  type MatchProductStatus,
} from "@/components/match/types";
import { uploadMatchAsset } from "@/lib/match-upload";
import { cn } from "@/lib/utils";
import { EmptyState, Field, PrimaryButton, ScreenHeader, Spinner, inputClass } from "../../components/ui";
import { useSaveMyProfile } from "../../hooks/useProfileEditing";
import { formatBRL } from "../../lib/format";
import { LIMITS } from "../../config";
import { useMatchNav } from "../../lib/nav";

/** Lista dos produtos da empresa. */
export function ProductsScreen() {
  const { paths } = useMatchNav();
  const navigate = useNavigate();
  const { data: profile, isLoading } = useMyMatchProfile();
  const products = profile?.products ?? [];

  return (
    <div className="min-h-[var(--match-screen-min,100dvh)] bg-[var(--match-page-bg)] pb-[max(24px,env(safe-area-inset-bottom))]">
      <ScreenHeader back={paths.editarPerfil} title="Produtos e serviços" />
      {isLoading ? (
        <Spinner />
      ) : products.length === 0 ? (
        <EmptyState icon={<PackagePlus className="h-7 w-7" />} title="Nenhum produto ainda">
          Mostre o que sua empresa vende: as outras empresas podem dar match direto num produto.
        </EmptyState>
      ) : (
        <ul className="space-y-2 px-4 pt-4">
          {products.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => navigate(paths.produto(p.id))}
                className="flex w-full items-center gap-3 rounded-2xl bg-white p-2.5 text-left shadow-sm active:bg-black/5"
              >
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-[var(--match-page-bg)]">
                  {p.images[0] ? <img src={p.images[0].url} alt="" className="h-full w-full object-cover" /> : null}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-semibold text-[var(--match-grey-shadow)]">{p.name}</p>
                  <p className="truncate text-xs text-[var(--match-grey-medium)]">
                    {[p.category, p.price != null ? formatBRL(p.price) : null].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold",
                    p.status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-black/5 text-[var(--match-grey-medium)]",
                  )}
                >
                  {MATCH_PRODUCT_STATUS_LABELS[p.status]}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="px-4 pt-5">
        <PrimaryButton onClick={() => navigate(paths.produto("novo"))}>
          <PackagePlus className="h-5 w-5" /> Adicionar produto
        </PrimaryButton>
      </div>
    </div>
  );
}

/** Criar/editar um produto. `embedded` = dentro do primeiro acesso guiado. */
export function ProductEditor({ productId, onDone, doneLabel = "Salvar produto" }: { productId: string | null; onDone: () => void; doneLabel?: string }) {
  const qc = useQueryClient();
  const { company } = useAuthContext();
  const { data: profile } = useMyMatchProfile();
  const saveProfile = useSaveMyProfile({ silent: true });
  const upsert = useUpsertMatchProduct();
  const remove = useDeleteMatchProduct();
  const existing = profile?.products.find((p) => p.id === productId) ?? null;

  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState<MatchProductStatus>("active");
  const [description, setDescription] = useState("");
  const [url, setUrl] = useState("");
  const [images, setImages] = useState<MatchProductImageFormData[]>([]);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!existing) return;
    setName(existing.name);
    setPrice(existing.price != null ? String(existing.price) : "");
    setCategory(existing.category ?? "");
    setStatus(existing.status);
    setDescription(existing.description ?? "");
    setUrl(existing.external_url ?? "");
    setImages(existing.images.map((i) => ({ id: i.id, url: i.url, sort_order: i.sort_order })));
  }, [existing?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function addImage(blob: Blob) {
    if (!company?.id) return;
    setUploading(true);
    try {
      const file = new File([blob], "produto.webp", { type: blob.type || "image/webp" });
      const uploaded = await uploadMatchAsset(file, company.id, "product");
      setImages((prev) => [...prev, { url: uploaded, sort_order: prev.length }]);
      setCropFile(null);
    } catch (err) {
      toast.error((err as Error).message || "Não foi possível enviar a foto");
    } finally {
      setUploading(false);
    }
  }

  function makeMain(index: number) {
    setImages((prev) => [prev[index], ...prev.filter((_, i) => i !== index)]);
  }

  async function submit() {
    if (!name.trim()) return toast.error("Dê um nome ao produto.");
    if (!category) return toast.error("Escolha a categoria.");
    if (url.trim() && !/^https?:\/\//i.test(url.trim())) return toast.error("O link precisa começar com http:// ou https://");
    // Primeiro produto antes de existir perfil: cria o perfil (rascunho).
    const profileId = profile?.id ?? (await saveProfile.mutateAsync({}));
    await upsert.mutateAsync({
      profileId,
      sort_order: existing?.sort_order ?? profile?.products.length ?? 0,
      product: {
        id: existing?.id,
        name,
        description: description || null,
        category,
        status,
        price: price ? Number(price) : null,
        external_url: url || null,
        images: images.map((img, i) => ({ ...img, sort_order: i })),
      },
    });
    toast.success("Produto salvo");
    await qc.invalidateQueries({ queryKey: MY_PROFILE_KEY });
    qc.invalidateQueries({ queryKey: PROFILES_KEY });
    onDone();
  }

  async function doDelete() {
    if (!existing) return;
    await remove.mutateAsync(existing.id);
    toast.success("Produto removido");
    await qc.invalidateQueries({ queryKey: MY_PROFILE_KEY });
    qc.invalidateQueries({ queryKey: PROFILES_KEY });
    onDone();
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="mb-2 flex items-baseline justify-between text-sm font-semibold text-[var(--match-grey-shadow)]">
          Fotos
          <span className="text-xs font-normal text-[var(--match-grey-medium)]">
            {images.length}/{LIMITS.productImages} · a primeira é a principal
          </span>
        </p>
        <div className="grid grid-cols-4 gap-2">
          {images.map((img, i) => (
            <div key={img.url} className="relative aspect-square overflow-hidden rounded-xl bg-[var(--match-page-bg)]">
              <img src={img.url} alt="" className="h-full w-full object-cover" />
              {i === 0 ? (
                <span className="absolute left-1 top-1 rounded-full bg-[var(--match-navy)] px-1.5 text-[9px] font-bold text-white">PRINCIPAL</span>
              ) : (
                <button type="button" aria-label="Definir como principal" onClick={() => makeMain(i)} className="absolute left-1 top-1 rounded-full bg-white/90 p-1">
                  <Star className="h-3 w-3 text-[var(--match-navy)]" />
                </button>
              )}
              <button
                type="button"
                aria-label="Remover foto"
                onClick={() => setImages((prev) => prev.filter((_, j) => j !== i))}
                className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
          {images.length < LIMITS.productImages ? (
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              disabled={uploading}
              className="flex aspect-square items-center justify-center rounded-xl border-2 border-dashed border-[var(--match-border)] text-[var(--match-navy)]"
            >
              {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-6 w-6" />}
            </button>
          ) : null}
        </div>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) setCropFile(f);
            e.target.value = "";
          }}
        />
      </div>

      <Field label="Nome" required count={name.length} max={LIMITS.productName}>
        <input value={name} maxLength={LIMITS.productName} onChange={(e) => setName(e.target.value)} className={inputClass} placeholder="Ex.: Consultoria financeira mensal" />
      </Field>

      <Field label="Categoria" required>
        <select value={category} onChange={(e) => setCategory(e.target.value)} className={cn(inputClass, "appearance-none")}>
          <option value="">Escolha…</option>
          {PRODUCT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </Field>

      <Field label="Preço (R$)" hint="Sem centavos. Deixe em branco para não mostrar preço.">
        <input
          inputMode="numeric"
          value={price ? Number(price).toLocaleString("pt-BR") : ""}
          onChange={(e) => setPrice(e.target.value.replace(/\D/g, ""))}
          placeholder="Ex.: 1.500"
          className={inputClass}
        />
      </Field>

      <Field label="Descrição" count={description.length} max={LIMITS.productDescription}>
        <textarea
          value={description}
          maxLength={LIMITS.productDescription}
          rows={4}
          onChange={(e) => setDescription(e.target.value)}
          className={cn(inputClass, "resize-none")}
          placeholder="O que está incluído, para quem é, diferenciais…"
        />
      </Field>

      <Field label="Link para comprar ou saber mais">
        <input inputMode="url" value={url} maxLength={LIMITS.productUrl} onChange={(e) => setUrl(e.target.value)} className={inputClass} placeholder="https://" />
      </Field>

      <div>
        <p className="mb-2 text-sm font-semibold text-[var(--match-grey-shadow)]">Situação</p>
        <div className="flex gap-2">
          {MATCH_PRODUCT_STATUSES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatus(s)}
              className={cn(
                "flex-1 rounded-full border py-2 text-[13px] font-semibold",
                status === s ? "border-[var(--match-navy)] bg-[var(--match-navy)] text-white" : "border-[var(--match-border)] text-[var(--match-grey-shadow)]",
              )}
            >
              {MATCH_PRODUCT_STATUS_LABELS[s]}
            </button>
          ))}
        </div>
        <p className="mt-1 text-xs text-[var(--match-grey-medium)]">Pausados e arquivados ficam escondidos das outras empresas.</p>
      </div>

      <PrimaryButton onClick={submit} loading={upsert.isPending || saveProfile.isPending} disabled={uploading}>
        {doneLabel}
      </PrimaryButton>
      {existing ? (
        <PrimaryButton variant="danger" onClick={() => setConfirmDelete(true)}>
          <Trash2 className="h-4 w-4" /> Remover produto
        </PrimaryButton>
      ) : null}

      <ImageCropDialog
        file={cropFile}
        open={!!cropFile}
        onOpenChange={(o) => !o && !uploading && setCropFile(null)}
        aspect={1}
        title="Ajustar foto"
        description="Arraste para escolher o enquadramento."
        onConfirm={addImage}
        isProcessing={uploading}
      />

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent className="match-theme w-[90vw] rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Remover {existing?.name}?</AlertDialogTitle>
            <AlertDialogDescription>O produto sai do seu perfil. Não dá para desfazer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction onClick={doDelete} className="bg-red-600 hover:bg-red-700">
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export function ProductEditorScreen() {
  const { paths } = useMatchNav();
  const { productId } = useParams<{ productId: string }>();
  const navigate = useNavigate();
  const isNew = productId === "novo";
  const { isLoading } = useMyMatchProfile();
  return (
    <div className="min-h-[var(--match-screen-min,100dvh)] bg-white pb-[max(24px,env(safe-area-inset-bottom))]">
      <ScreenHeader back={paths.produtos} title={isNew ? "Novo produto" : "Editar produto"} />
      <div className="px-4 pt-4">
        {isLoading ? <Spinner /> : <ProductEditor productId={isNew ? null : productId ?? null} onDone={() => navigate(paths.produtos)} />}
      </div>
    </div>
  );
}
