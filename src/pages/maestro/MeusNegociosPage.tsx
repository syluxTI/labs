import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Briefcase,
  Loader2,
  Lock,
  Package,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useToast } from '@/hooks/use-toast';
import { useMySubscription } from '@/hooks/maestro/useMySubscription';
import { useMaestroActiveScope } from '@/contexts/MaestroActiveScopeContext';
import { useMaestroOwnership } from '@/hooks/maestro/useMaestroOwnership';
import { useCompanyProducts } from '@/hooks/useCompanyProducts';
import { useActiveCompany } from '@/hooks/useActiveCompany';
import {
  useMyBusinesses,
  useMyProducts,
  useCreateProduct,
  useUpdateProduct,
  useDeleteProduct,
  type BusinessRow,
  type ProductRow,
} from '@/hooks/maestro/useBusinessesAndProducts';
import type { BusinessNode } from '@/hooks/maestro/useMaestroOwnership';

// Manage the ACTIVE business + its products for paid Maestro users. Desde
// 14/07 (BRL-297) a página mostra só o negócio da sessão (o mesmo do
// "Trabalhando em" do header, via MaestroActiveScopeContext) — trocar de
// empresa acontece em /selecionar-empresa. Event-cohort users don't have a
// subscription row → redirected to the dashboard. Limits are enforced
// server-side by BEFORE INSERT triggers; the UI mirrors the at_*_limit
// booleans from useMySubscription to disable the Add buttons.

export default function MeusNegociosPage() {
  const subscriptionQuery = useMySubscription();
  const businessesQuery = useMyBusinesses();
  const productsQuery = useMyProducts();
  const ownershipQuery = useMaestroOwnership();
  const { activeCompanyId, isLoading: activeCompanyLoading } = useActiveCompany();
  const { data: activeCompanyProducts = [], isLoading: membershipsLoading } =
    useCompanyProducts(activeCompanyId);
  const { businessId } = useMaestroActiveScope();
  const navigate = useNavigate();

  if (
    subscriptionQuery.isLoading ||
    businessesQuery.isLoading ||
    productsQuery.isLoading ||
    ownershipQuery.isLoading ||
    membershipsLoading ||
    activeCompanyLoading
  ) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // Sem assinatura: clientes cuja empresa ativa tem o entitlement maestro
  // (Fase 2 TI-390 — get_company_products) veem a página em MODO LEITURA — o
  // negócio sintético da empresa ativa, editável só em /conta. Usuários de
  // evento/demo (sem vínculo) continuam sendo devolvidos ao dashboard.
  if (!subscriptionQuery.data) {
    const hasCompanyMaestro =
      !!activeCompanyId && activeCompanyProducts.includes("maestro");
    if (!hasCompanyMaestro) {
      return <Navigate to="/maestro" replace />;
    }
    const businesses = ownershipQuery.data?.businesses ?? [];
    const activeBusiness =
      businesses.find((b) => b.id === businessId) ??
      businesses.find((b) => b.is_primary) ??
      businesses[0] ??
      null;
    return (
      <div className="max-w-4xl mx-auto space-y-8">
        <header>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">
            Sua empresa
          </p>
          <h1 className="text-3xl md:text-4xl font-black tracking-tight leading-[1.1]">
            Meu negócio e produtos
          </h1>
          <p className="mt-2 text-sm md:text-base text-muted-foreground">
            Empresa e produtos vêm do seu cadastro. Para alterar, use Minha conta.
          </p>
        </header>
        {!activeBusiness ? (
          <EmptyState navigate={navigate} />
        ) : (
          <ReadOnlyBusinessCard business={activeBusiness} navigate={navigate} />
        )}
      </div>
    );
  }

  const sub = subscriptionQuery.data;
  const businesses = businessesQuery.data ?? [];
  const products = productsQuery.data ?? [];

  // Só o negócio da sessão (BRL-297): o mesmo que o header mostra em
  // "Trabalhando em". Fallback no primário/primeiro pra nunca renderizar
  // vazio enquanto o escopo ainda resolve.
  const activeBusiness =
    businesses.find((b) => b.id === businessId) ??
    businesses.find((b) => b.is_primary) ??
    businesses[0] ??
    null;

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">
            Plano {sub.plan.name}
          </p>
          <h1 className="text-3xl md:text-4xl font-black tracking-tight leading-[1.1]">
            Meu negócio e produtos
          </h1>
          <p className="mt-2 text-sm md:text-base text-muted-foreground">
            Gerencie o negócio em que você está trabalhando e os produtos que vende nele.
          </p>
        </div>
        {/* (removido 13/07) O botão "Adicionar negócio" saiu — empresas novas
            são adicionadas em /conta ("Adicionar empresa"). */}
      </header>

      {!activeBusiness ? (
        <EmptyState navigate={navigate} />
      ) : (
        <BusinessCard
          business={activeBusiness}
          products={products.filter((p) => p.company_id === activeBusiness.id)}
          atProductLimit={sub.at_product_limit}
          navigate={navigate}
        />
      )}
    </div>
  );
}

// ───────────────────── Sub-components ─────────────────────

// Card do cohort SEM assinatura (maestro via empresa): mesma linguagem visual
// do BusinessCard, porém somente leitura — empresa/produtos vêm do cadastro
// (business sintético de useMaestroOwnership) e são editados em /conta.
function ReadOnlyBusinessCard({
  business,
  navigate,
}: {
  business: BusinessNode;
  navigate: ReturnType<typeof useNavigate>;
}) {
  return (
    <article className="rounded-2xl border border-border bg-card overflow-hidden">
      <header className="flex items-start justify-between gap-3 px-5 py-4 sm:px-6 border-b border-border/60">
        <div className="flex items-start gap-3 min-w-0">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-primary/30 bg-primary/10 text-primary mt-0.5">
            <Briefcase className="h-4 w-4" />
          </span>
          <h2 className="text-lg font-bold leading-tight truncate mt-1">{business.name}</h2>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 gap-1.5 text-xs shrink-0"
          onClick={() => navigate('/conta')}
        >
          <Pencil className="w-3.5 h-3.5" />
          Editar em Minha conta
        </Button>
      </header>

      <div className="px-5 py-4 sm:px-6 space-y-3">
        <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
          Produtos
        </p>
        {business.products.length === 0 ? (
          <p className="text-sm text-muted-foreground italic">
            Nenhum produto cadastrado neste negócio.
          </p>
        ) : (
          <ul className="space-y-2">
            {business.products.map((p) => (
              <li
                key={p.id}
                className="flex items-center gap-2 rounded-lg border border-border/60 bg-background/40 px-3 py-2"
              >
                <Package className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                <span className="text-sm font-medium truncate">{p.name}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}

function BusinessCard({
  business,
  products,
  atProductLimit,
  navigate,
}: {
  business: BusinessRow;
  products: ProductRow[];
  atProductLimit: boolean;
  navigate: ReturnType<typeof useNavigate>;
}) {
  const [addingProduct, setAddingProduct] = useState(false);
  const [editingProduct, setEditingProduct] = useState<ProductRow | null>(null);
  const [deletingProduct, setDeletingProduct] = useState<ProductRow | null>(null);

  return (
    <article className="rounded-2xl border border-border bg-card overflow-hidden">
      <header className="flex items-start justify-between gap-3 px-5 py-4 sm:px-6 border-b border-border/60">
        <div className="flex items-start gap-3 min-w-0">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-primary/30 bg-primary/10 text-primary mt-0.5">
            <Briefcase className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-bold leading-tight truncate">{business.name}</h2>
              {business.is_primary && (
                <span className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-primary">
                  Principal
                </span>
              )}
            </div>
            {/* (removido 13/07) A nota apontava para /maestro/editar-dados,
                página aposentada — o negócio principal é editado aqui mesmo,
                pelo dialog de edição, como os demais. */}
          </div>
        </div>

        {/* (removido 13/07) Renomear/Remover negócio saíram — a única ação
            de negócio aqui é "Adicionar produto"; dados da empresa são
            editados em /conta. */}
      </header>

      <div className="px-5 py-4 sm:px-6 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[11px] font-semibold uppercase tracking-widest text-muted-foreground">
            Produtos
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 text-xs"
            disabled={atProductLimit}
            title={atProductLimit ? 'Limite de produtos do plano atingido.' : undefined}
            onClick={() => setAddingProduct(true)}
          >
            {atProductLimit ? <Lock className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            Adicionar produto
          </Button>
        </div>

        {products.length === 0 ? (
          <p className="text-sm text-muted-foreground italic">Nenhum produto cadastrado neste negócio.</p>
        ) : (
          <ul className="space-y-2">
            {products.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-background/40 px-3 py-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Package className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  <span className="text-sm font-medium truncate">{p.name}</span>
                  {p.is_primary && (
                    <span className="rounded-full border border-primary/30 bg-primary/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest text-primary shrink-0">
                      Principal
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    onClick={() => setEditingProduct(p)}
                  >
                    <Pencil className="w-3 h-3" />
                  </Button>
                  {!p.is_primary && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                      onClick={() => setDeletingProduct(p)}
                    >
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {addingProduct && (
        <ProductDialog
          open={addingProduct}
          onOpenChange={setAddingProduct}
          mode="create"
          businessId={business.id}
        />
      )}
      {editingProduct && (
        <ProductDialog
          open={!!editingProduct}
          onOpenChange={(o) => !o && setEditingProduct(null)}
          mode="edit"
          businessId={business.id}
          product={editingProduct}
        />
      )}
      {deletingProduct && (
        <DeleteProductDialog
          open={!!deletingProduct}
          onOpenChange={(o) => !o && setDeletingProduct(null)}
          product={deletingProduct}
        />
      )}
    </article>
  );
}

function EmptyState({ navigate }: { navigate: ReturnType<typeof useNavigate> }) {
  return (
    <div className="rounded-2xl border border-dashed border-border bg-muted/20 px-6 py-14 text-center">
      <Briefcase className="w-10 h-10 mx-auto text-muted-foreground/60 mb-3" />
      <p className="text-sm text-muted-foreground mb-4">
        Você ainda não cadastrou nenhum negócio. Empresas novas são adicionadas
        em Minha conta.
      </p>
      <Button type="button" onClick={() => navigate('/conta')} variant="outline" className="gap-2">
        <Plus className="w-4 h-4" /> Adicionar empresa em Minha conta
      </Button>
    </div>
  );
}

// ───────────────────── Dialogs ─────────────────────

function ProductDialog({
  open,
  onOpenChange,
  mode,
  businessId,
  product,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'create' | 'edit';
  businessId: string;
  product?: ProductRow;
}) {
  const { toast } = useToast();
  const [name, setName] = useState(product?.name ?? '');
  const create = useCreateProduct();
  const update = useUpdateProduct();
  const pending = create.isPending || update.isPending;

  const submit = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      toast({ variant: 'destructive', title: 'Informe um nome.' });
      return;
    }
    try {
      if (mode === 'create') {
        await create.mutateAsync({ company_id: businessId, name: trimmed });
        toast({ title: 'Produto adicionado.' });
      } else if (product) {
        await update.mutateAsync({ id: product.id, patch: { name: trimmed } });
        toast({ title: 'Produto atualizado.' });
      }
      onOpenChange(false);
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Não foi possível salvar.',
        description: (err as Error).message,
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="maestro-theme dark">
        <DialogHeader>
          <DialogTitle>
            {mode === 'create' ? 'Novo produto' : 'Renomear produto'}
          </DialogTitle>
          <DialogDescription>
            Nome do produto ou serviço que você vende neste negócio.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="prod-name">Nome do produto</Label>
          <Input
            id="prod-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Pão integral artesanal"
            autoFocus
            disabled={pending}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !pending) {
                e.preventDefault();
                void submit();
              }
            }}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? <><Loader2 className="w-4 h-4 animate-spin mr-1.5" />Salvando…</> : 'Salvar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DeleteProductDialog({
  open,
  onOpenChange,
  product,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: ProductRow;
}) {
  const { toast } = useToast();
  const del = useDeleteProduct();
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="maestro-theme dark">
        <AlertDialogHeader>
          <AlertDialogTitle>Remover este produto?</AlertDialogTitle>
          <AlertDialogDescription>
            Esta ação remove "<span className="font-medium">{product.name}</span>". Não pode ser desfeita.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={del.isPending}>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            disabled={del.isPending}
            onClick={async (e) => {
              e.preventDefault();
              try {
                await del.mutateAsync({ id: product.id });
                toast({ title: 'Produto removido.' });
                onOpenChange(false);
              } catch (err) {
                toast({
                  variant: 'destructive',
                  title: 'Não foi possível remover.',
                  description: (err as Error).message,
                });
              }
            }}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {del.isPending ? <><Loader2 className="w-4 h-4 animate-spin mr-1.5" />Removendo…</> : 'Remover'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
