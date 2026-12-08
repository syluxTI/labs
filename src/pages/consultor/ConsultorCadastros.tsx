import { CadastrosTable } from "@/components/cadastros/CadastrosTable";

export default function ConsultorCadastros() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Cadastros</h1>
        <p className="text-muted-foreground">
          Libere o acesso de cada cliente, produto a produto.
        </p>
      </div>

      <CadastrosTable
        invalidateOnGrant={[["pending-cadastros-count-cs"]]}
      />
    </div>
  );
}
