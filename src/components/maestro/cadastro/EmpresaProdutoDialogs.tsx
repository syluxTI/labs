import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import {
  type BusinessRow,
  type ProductRow,
  useCreateBusiness,
  useCreateProduct,
  useUpdateBusiness,
  useUpdateProduct,
} from '@/hooks/maestro/useBusinessesAndProducts';
import {
  EMPTY_EMPRESA,
  EMPTY_PRODUCT,
  EmpresaFields,
  empresaFormToPatch,
  ProductFields,
  productFormToPatch,
  rowToEmpresaForm,
  rowToProductForm,
  validateEmpresa,
  validateProduct,
  type EmpresaFormState,
  type ProductFormState,
} from './form-sections';

// Inline cadastro dialogs — used by PersonaPanel to add or edit empresa
// and produto rich profile data without taking the user off the current
// page. Form rendering and state shapes live in ./form-sections so the
// SetupWizard can reuse them.

export function AddEmpresaFullDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (businessId: string, productId: string) => void;
}) {
  const { toast } = useToast();
  const [empresa, setEmpresa] = useState<EmpresaFormState>(EMPTY_EMPRESA);
  const [produto, setProduto] = useState<ProductFormState>(EMPTY_PRODUCT);
  const createBusiness = useCreateBusiness();
  const createProduct = useCreateProduct();
  const pending = createBusiness.isPending || createProduct.isPending;

  useEffect(() => {
    if (open) {
      setEmpresa(EMPTY_EMPRESA);
      setProduto(EMPTY_PRODUCT);
    }
  }, [open]);

  const submit = async () => {
    const e = validateEmpresa(empresa);
    if (e) {
      toast({ variant: 'destructive', title: 'Revise os dados da empresa', description: e });
      return;
    }
    const p = validateProduct(produto);
    if (p) {
      toast({ variant: 'destructive', title: 'Revise os dados do produto', description: p });
      return;
    }
    try {
      const businessRow = await createBusiness.mutateAsync({
        ...empresaFormToPatch(empresa),
        name: empresa.name.trim(),
      });
      const productRow = await createProduct.mutateAsync({
        ...productFormToPatch(produto),
        company_id: businessRow.id,
        name: produto.name.trim(),
      });
      onOpenChange(false);
      onCreated(businessRow.id, productRow.id);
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
      <DialogContent className="maestro-theme dark max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Nova empresa</DialogTitle>
          <DialogDescription>
            Cadastre os dados da empresa e do primeiro produto. Você pode adicionar mais
            produtos depois.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          <section>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-widest text-primary">
              Dados da empresa
            </h4>
            <EmpresaFields state={empresa} setState={setEmpresa} disabled={pending} />
          </section>

          <section>
            <h4 className="mb-2 text-xs font-semibold uppercase tracking-widest text-primary">
              Primeiro produto
            </h4>
            <ProductFields
              state={produto}
              setState={setProduto}
              disabled={pending}
              labelPrefix="add-emp-prod"
            />
          </section>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={pending}>
            {pending ? <><Loader2 className="mr-1.5 h-4 w-4 animate-spin" />Salvando…</> : 'Salvar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function EditEmpresaDialog({
  open,
  onOpenChange,
  business,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  business: BusinessRow;
  onSaved?: () => void;
}) {
  const { toast } = useToast();
  const [state, setState] = useState<EmpresaFormState>(() => rowToEmpresaForm(business));
  const update = useUpdateBusiness();

  useEffect(() => {
    if (open) setState(rowToEmpresaForm(business));
  }, [open, business]);

  const submit = async () => {
    const err = validateEmpresa(state);
    if (err) {
      toast({ variant: 'destructive', title: 'Revise os dados', description: err });
      return;
    }
    try {
      await update.mutateAsync({ id: business.id, patch: empresaFormToPatch(state) });
      toast({ title: 'Empresa atualizada.' });
      onOpenChange(false);
      onSaved?.();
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
      <DialogContent className="maestro-theme dark max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Editar empresa</DialogTitle>
          <DialogDescription>
            Atualize as informações de <span className="font-medium">{business.name}</span>.
          </DialogDescription>
        </DialogHeader>
        <EmpresaFields state={state} setState={setState} disabled={update.isPending} />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={update.isPending}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={update.isPending}>
            {update.isPending ? <><Loader2 className="mr-1.5 h-4 w-4 animate-spin" />Salvando…</> : 'Salvar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function AddProductFullDialog({
  open,
  onOpenChange,
  businessId,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  businessId: string;
  onCreated: (productId: string) => void;
}) {
  const { toast } = useToast();
  const [state, setState] = useState<ProductFormState>(EMPTY_PRODUCT);
  const create = useCreateProduct();

  useEffect(() => {
    if (open) setState(EMPTY_PRODUCT);
  }, [open]);

  const submit = async () => {
    const err = validateProduct(state);
    if (err) {
      toast({ variant: 'destructive', title: 'Revise os dados', description: err });
      return;
    }
    try {
      const row = await create.mutateAsync({
        ...productFormToPatch(state),
        company_id: businessId,
        name: state.name.trim(),
      });
      onOpenChange(false);
      onCreated(row.id);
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
      <DialogContent className="maestro-theme dark sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Novo produto</DialogTitle>
          <DialogDescription>
            Cadastre os dados do produto que será associado a esta empresa.
          </DialogDescription>
        </DialogHeader>
        <ProductFields state={state} setState={setState} disabled={create.isPending} labelPrefix="add-prod" />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={create.isPending}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={create.isPending}>
            {create.isPending ? <><Loader2 className="mr-1.5 h-4 w-4 animate-spin" />Salvando…</> : 'Salvar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function EditProductDialog({
  open,
  onOpenChange,
  product,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: ProductRow;
  onSaved?: () => void;
}) {
  const { toast } = useToast();
  const [state, setState] = useState<ProductFormState>(() => rowToProductForm(product));
  const update = useUpdateProduct();

  useEffect(() => {
    if (open) setState(rowToProductForm(product));
  }, [open, product]);

  const submit = async () => {
    const err = validateProduct(state);
    if (err) {
      toast({ variant: 'destructive', title: 'Revise os dados', description: err });
      return;
    }
    try {
      await update.mutateAsync({ id: product.id, patch: productFormToPatch(state) });
      toast({ title: 'Produto atualizado.' });
      onOpenChange(false);
      onSaved?.();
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
      <DialogContent className="maestro-theme dark sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Editar produto</DialogTitle>
          <DialogDescription>
            Atualize as informações de <span className="font-medium">{product.name}</span>.
          </DialogDescription>
        </DialogHeader>
        <ProductFields state={state} setState={setState} disabled={update.isPending} labelPrefix="edit-prod" />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={update.isPending}>
            Cancelar
          </Button>
          <Button onClick={submit} disabled={update.isPending}>
            {update.isPending ? <><Loader2 className="mr-1.5 h-4 w-4 animate-spin" />Salvando…</> : 'Salvar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
