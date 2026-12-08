import { useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SkeletonRows } from "@/components/shared/Skeletons";
import {
  HerancaResponsabilidadesDialog,
  type PessoaHeranca,
} from "@/components/admin/HerancaResponsabilidadesDialog";
import {
  descreverHeranca,
  useReatribuirResponsabilidades,
  useResponsabilidadesPendentes,
} from "@/hooks/useHerancaResponsabilidades";

/**
 * Aviso em Admin › Carteiras: quem saiu da equipe (perdeu o papel ou está
 * inativo) e ainda responde por empresas — a empresa fica sem consultor/CS de
 * verdade e some da lista de quem atende. "Reatribuir" abre o modal de quem
 * herda. Sem pendência, não aparece.
 */
export function ResponsabilidadesPendentesAviso({ enabled }: { enabled: boolean }) {
  const { data: pendentes = [], isLoading } = useResponsabilidadesPendentes(enabled);
  const reatribuir = useReatribuirResponsabilidades();
  const [pessoa, setPessoa] = useState<PessoaHeranca | null>(null);

  if (!enabled) return null;
  if (isLoading) {
    return <SkeletonRows rows={1} rowClassName="h-24 rounded-xl" label="Conferindo carteiras de quem saiu" />;
  }
  if (pendentes.length === 0) return null;

  return (
    <section
      aria-label="Carteiras de quem saiu"
      className="space-y-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4"
    >
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
        <div>
          <p className="text-sm font-medium">
            {pendentes.length === 1
              ? "1 pessoa que saiu da equipe ainda responde por empresas"
              : `${pendentes.length} pessoas que saíram da equipe ainda respondem por empresas`}
          </p>
          <p className="text-xs text-muted-foreground">
            Essas empresas ficam sem ninguém de fato acompanhando. Reatribua para alguém da equipe.
          </p>
        </div>
      </div>
      <ul className="divide-y divide-amber-500/20">
        {pendentes.map((p) => (
          <li key={p.user_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div className="min-w-0 text-sm">
              <span className="font-medium">{p.nome}</span>
              <span className="text-muted-foreground">
                {" "}
                · {p.situacao === "inativo" ? "inativo(a)" : "sem acesso"} · {p.empresas}{" "}
                {p.empresas === 1 ? "empresa" : "empresas"}
                {p.reunioes_futuras > 0 ? ` · ${p.reunioes_futuras} reunião(ões) futura(s)` : ""}
              </span>
            </div>
            <Button
              size="sm"
              variant="outline"
              aria-label={`Reatribuir ${p.nome}`}
              onClick={() => setPessoa({ id: p.user_id, nome: p.nome, email: p.email })}
            >
              <UserCheck className="mr-1.5 h-3.5 w-3.5" /> Reatribuir
            </Button>
          </li>
        ))}
      </ul>

      <HerancaResponsabilidadesDialog
        modo="reatribuir"
        pessoa={pessoa}
        onOpenChange={(open) => !open && setPessoa(null)}
        onConfirmar={async (successorId) => {
          if (!pessoa || !successorId) return;
          const resumo = await reatribuir.mutateAsync({ userId: pessoa.id, successorId });
          toast.success(descreverHeranca(resumo) ?? `O que estava com ${pessoa.nome} foi reatribuído.`);
          setPessoa(null);
        }}
      />
    </section>
  );
}
