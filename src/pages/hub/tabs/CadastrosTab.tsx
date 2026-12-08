import { ClipboardCheck } from "lucide-react";
import { CadastrosTable } from "@/components/cadastros/CadastrosTable";

export function CadastrosTab() {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <ClipboardCheck className="h-4 w-4 text-primary" />
        <h2 className="text-[14px] font-medium text-foreground">Cadastros pendentes</h2>
        <span className="text-[11px] text-muted-foreground">
          Aprove ou rejeite acessos solicitados aos produtos
        </span>
      </div>

      <div className="rounded-lg border border-border bg-muted/40 p-4 text-foreground">
        <CadastrosTable />
      </div>
    </div>
  );
}
