import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Building2, Loader2, Trash2, UserCheck } from "lucide-react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SkeletonFields, SkeletonRows } from "@/components/shared/Skeletons";
import { useConsultoriaGestores } from "@/hooks/useConsultoriaGestores";
import {
  useDestinosTransferencia,
  usePreviaTransferencia,
  useTransferirAgendas,
} from "@/hooks/useTransferirAgendas";
import { useResponsabilidades, type EmpresaResponsabilidade } from "@/hooks/useHerancaResponsabilidades";

/**
 * Modal de quem herda: mostra o que está atrelado à pessoa (empresas da
 * carteira e das reuniões, chat, CORE, Academia, tarefas, reuniões futuras) e
 * pede quem fica com tudo — gestor(a) da consultoria como padrão, para
 * redistribuir depois. As reuniões futuras vão junto pelo transfer-agendas
 * (atualiza o Google); se alguma bate com a agenda de quem herda, nada
 * acontece até escolher outra pessoa.
 *
 * Usado pela exclusão de membro (Hub › Usuários › Equipe) e pela reatribuição
 * de quem já saiu (Admin › Carteiras). Quem chama faz a ação final em
 * `onConfirmar` e fecha o modal no sucesso.
 */

export interface PessoaHeranca {
  id: string;
  nome: string;
  email: string | null;
}

interface HerancaResponsabilidadesDialogProps {
  pessoa: PessoaHeranca | null;
  modo: "excluir" | "reatribuir";
  onOpenChange: (open: boolean) => void;
  /** Ação final, depois das reuniões futuras transferidas. Rejeitar mostra o erro no modal. */
  onConfirmar: (successorId: string | null) => Promise<void>;
  /** Tema dos popups em portal (o Hub usa o seu). */
  popupClassName?: string;
}

const PAPEL_LABEL: Record<string, string> = {
  consultant: "consultor(a)",
  cs: "CS",
  commercial: "comercial",
  support: "suporte",
};

function descreverEmpresa(e: EmpresaResponsabilidade): string {
  const papeis = e.papeis.map((p) => PAPEL_LABEL[p] ?? p).join(", ");
  const partes = [
    papeis ? `${papeis}${e.principal ? " principal" : ""}` : null,
    e.reunioes > 0 ? `${e.reunioes} ${e.reunioes === 1 ? "reunião" : "reuniões"}` : null,
  ].filter(Boolean);
  return partes.join(" · ");
}

export function HerancaResponsabilidadesDialog({
  pessoa,
  modo,
  onOpenChange,
  onConfirmar,
  popupClassName,
}: HerancaResponsabilidadesDialogProps) {
  const aberto = !!pessoa;
  const { data: resp, isLoading, error: erroPrevia } = useResponsabilidades(pessoa?.id ?? null);
  const { data: destinos = [], isLoading: carregandoDestinos } = useDestinosTransferencia(aberto);
  const { data: gestores = [] } = useConsultoriaGestores();
  const transferir = useTransferirAgendas();

  const [herdeiro, setHerdeiro] = useState<string>("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  // Quem pode herdar: ativo(a), outra pessoa, do mesmo papel (consultor ↔
  // consultor, CS ↔ CS), admin (a conta da gestão) ou gestor(a) da consultoria.
  const opcoes = useMemo(() => {
    if (!pessoa) return [];
    const gestorSet = new Set(gestores);
    return destinos.filter(
      (d) =>
        d.id !== pessoa.id &&
        d.ativo &&
        (gestorSet.has(d.id) || d.papel === "admin" || !resp?.papel || d.papel === resp.papel),
    );
  }, [destinos, gestores, pessoa, resp?.papel]);

  // Padrão: o(a) gestor(a) da consultoria, que redistribui depois.
  useEffect(() => {
    if (!aberto) {
      setHerdeiro("");
      setErro(null);
      return;
    }
    if (herdeiro) return;
    const gestor = opcoes.find((o) => gestores.includes(o.id));
    if (gestor) setHerdeiro(gestor.id);
  }, [aberto, opcoes, gestores, herdeiro]);

  const precisaHerdeiro = !!resp && (resp.tem_responsabilidades || resp.reunioes_futuras > 0);
  const futuras = resp?.reunioes_futuras ?? 0;
  const { data: previa = [], isLoading: carregandoPrevia } = usePreviaTransferencia(
    futuras > 0 && pessoa ? pessoa.id : null,
    futuras > 0 && herdeiro ? herdeiro : null,
  );
  const conflitos = previa.filter((r) => r.conflito);
  const nomeHerdeiro = opcoes.find((o) => o.id === herdeiro)?.full_name ?? "quem herda";

  const ocupado = enviando || transferir.isPending;
  const podeConfirmar =
    !!resp &&
    !ocupado &&
    (!precisaHerdeiro || !!herdeiro) &&
    (futuras === 0 || (!carregandoPrevia && conflitos.length === 0));

  async function confirmar() {
    if (!pessoa || !resp) return;
    setErro(null);
    setEnviando(true);
    try {
      if (futuras > 0 && herdeiro) {
        const r = await transferir.mutateAsync({
          fromId: pessoa.id,
          toId: herdeiro,
          ids: previa.map((p) => p.id),
        });
        const ficaram = r.resumo.mantidas + r.resumo.erros;
        if (ficaram > 0) {
          throw new Error(
            `${ficaram} reunião(ões) futura(s) não passaram para ${nomeHerdeiro}. Confira em Transferir agendas futuras e tente de novo.`,
          );
        }
      }
      await onConfirmar(precisaHerdeiro ? herdeiro : null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível concluir.");
    } finally {
      setEnviando(false);
    }
  }

  const contadores = resp
    ? [
        resp.chat_empresas > 0 ? `recebe o chat de ${resp.chat_empresas} empresa(s)` : null,
        resp.core_engajamentos > 0 ? `CS de ${resp.core_engajamentos} engajamento(s) do CORE` : null,
        resp.core_ciclos > 0 ? `${resp.core_ciclos} ciclo(s) ativo(s) do CORE` : null,
        resp.academia_matriculas > 0 ? `CS de ${resp.academia_matriculas} matrícula(s) da Academia` : null,
        resp.tarefas > 0 ? `${resp.tarefas} tarefa(s) em aberto` : null,
        futuras > 0 ? `${futuras} reunião(ões) futura(s)` : null,
      ].filter(Boolean)
    : [];

  return (
    <AlertDialog open={aberto} onOpenChange={(o) => !ocupado && onOpenChange(o)}>
      <AlertDialogContent className={`max-w-lg ${popupClassName ?? ""}`}>
        <AlertDialogHeader>
          <AlertDialogTitle
            className={`flex items-center gap-2 ${modo === "excluir" ? "text-destructive" : ""}`}
          >
            {modo === "excluir" ? <Trash2 className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
            {modo === "excluir"
              ? `Excluir "${pessoa?.nome}" da equipe?`
              : `Reatribuir o que está com ${pessoa?.nome}`}
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3">
              {modo === "excluir" ? (
                <p>
                  A conta de{" "}
                  <span className="font-semibold text-foreground">{pessoa?.email || "sem email"}</span> é{" "}
                  <strong>excluída definitivamente</strong> — login, perfil e papéis. O que é da empresa
                  passa para quem você escolher; o que é pessoal (gestor(a) da consultoria, pools,
                  especialidades, bloqueios de agenda, Match) sai junto. Não dá para desfazer.
                </p>
              ) : (
                <p>
                  {pessoa?.nome} não está mais ativo(a) na equipe, mas ainda responde por empresas. Tudo
                  passa para quem você escolher; a conta continua como está.
                </p>
              )}

              {isLoading ? (
                <SkeletonRows rows={3} rowClassName="h-9" label="Carregando o que está com a pessoa" />
              ) : erroPrevia ? (
                <p role="alert" className="text-sm text-destructive">
                  {(erroPrevia as Error).message}
                </p>
              ) : resp && !precisaHerdeiro ? (
                <p className="text-sm">Nenhuma empresa, ciclo ou tarefa está com essa pessoa.</p>
              ) : resp ? (
                <div className="space-y-2">
                  <p className="text-sm font-medium text-foreground">
                    O que está com {pessoa?.nome}
                  </p>
                  {resp.empresas.length > 0 ? (
                    <ul
                      aria-label="Empresas"
                      className="max-h-44 space-y-1 overflow-y-auto rounded-md border border-border p-2"
                    >
                      {resp.empresas.map((e) => (
                        <li key={e.id} className="flex items-start gap-2 text-xs">
                          <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                          <span className="min-w-0">
                            <span className="text-foreground">{e.nome}</span>
                            {descreverEmpresa(e) ? (
                              <span className="text-muted-foreground"> — {descreverEmpresa(e)}</span>
                            ) : null}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {contadores.length > 0 ? (
                    <ul className="list-disc space-y-0.5 pl-4 text-xs">
                      {contadores.map((c) => (
                        <li key={c}>{c}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : null}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>

        {precisaHerdeiro ? (
          <div className="space-y-1.5">
            <Label htmlFor="heranca-herdeiro">Quem fica com tudo</Label>
            {carregandoDestinos ? (
              <SkeletonFields fields={1} label="Carregando a equipe" />
            ) : (
              <Select value={herdeiro} onValueChange={setHerdeiro} disabled={ocupado}>
                <SelectTrigger id="heranca-herdeiro">
                  <SelectValue placeholder="Escolha alguém da equipe" />
                </SelectTrigger>
                <SelectContent className={popupClassName}>
                  {opcoes.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {o.full_name}
                      {gestores.includes(o.id) ? " · gestor(a) da consultoria" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <p className="text-[11px] text-muted-foreground">
              Para dividir a carteira entre várias pessoas, escolha o(a) gestor(a) da consultoria e
              redistribua depois em Carteiras.
            </p>
          </div>
        ) : null}

        {futuras > 0 && herdeiro ? (
          carregandoPrevia ? (
            <SkeletonRows rows={1} rowClassName="h-8" label="Conferindo a agenda de quem herda" />
          ) : conflitos.length > 0 ? (
            <div role="alert" className="flex gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-xs">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
              <div className="space-y-1">
                <p>
                  {nomeHerdeiro} já tem compromisso no horário de {conflitos.length} reunião(ões). Escolha
                  outra pessoa ou resolva antes em Transferir agendas futuras.
                </p>
                <ul className="list-disc pl-4">
                  {conflitos.slice(0, 5).map((c) => (
                    <li key={c.id}>
                      {c.data.split("-").reverse().join("/")} {c.inicio.slice(0, 5)} — {c.empresa ?? c.titulo}:{" "}
                      {c.conflito}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              As {previa.length} reunião(ões) futura(s) passam para {nomeHerdeiro} (o convite no Google é
              atualizado).
            </p>
          )
        ) : null}

        {erro ? (
          <p role="alert" className="text-sm text-destructive">
            {erro}
          </p>
        ) : null}

        <AlertDialogFooter>
          <AlertDialogCancel disabled={ocupado}>Cancelar</AlertDialogCancel>
          <Button
            onClick={confirmar}
            disabled={!podeConfirmar}
            variant={modo === "excluir" ? "destructive" : "default"}
          >
            {ocupado ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
            {modo === "excluir"
              ? ocupado
                ? "Excluindo..."
                : "Excluir membro"
              : ocupado
                ? "Reatribuindo..."
                : "Reatribuir"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
