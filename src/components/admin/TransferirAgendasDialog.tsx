import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { AlertTriangle, ArrowRightLeft, CheckCircle2, Loader2, XCircle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import {
  useDestinosTransferencia,
  usePreviaTransferencia,
  useTransferirAgendas,
  type ReuniaoTransferencia,
  type ResultadoTransferencia,
} from "@/hooks/useTransferirAgendas";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Quem está passando as agendas adiante. */
  from: { id: string; name: string | null } | null;
}

/**
 * Transfere as reuniões FUTURAS de uma pessoa para outra, no Vanguard e no
 * CORE de uma vez (ex.: consultor que saiu). Data, horário e link do Meet não
 * mudam; o novo responsável recebe o convite no Google. Reunião que conflita
 * com a agenda do destino fica com quem está — a prévia mostra quais e por quê.
 *
 * Opcionalmente tira a pessoa do rodízio (is_active no Vanguard e
 * is_active_core no CORE). No CORE, só se não sobrou reunião futura com ela:
 * desativar esconde a pessoa da agenda, e as reuniões dela sumiriam junto.
 */
export function TransferirAgendasDialog({ open, onOpenChange, from }: Props) {
  const qc = useQueryClient();
  const [toId, setToId] = useState<string | null>(null);
  const [tirarDoRodizio, setTirarDoRodizio] = useState(true);
  const [resultado, setResultado] = useState<ResultadoTransferencia | null>(null);
  const [avisoRodizio, setAvisoRodizio] = useState<string | null>(null);
  const [concluindo, setConcluindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setToId(null);
    setTirarDoRodizio(true);
    setResultado(null);
    setAvisoRodizio(null);
    setErro(null);
  }, [open, from?.id]);

  // Consultores, CS e admins (a conta da gestão é admin), inativos inclusos.
  const destinosQuery = useDestinosTransferencia(open);
  const destinos = useMemo(
    () => (destinosQuery.data ?? []).filter((d) => d.id !== from?.id),
    [destinosQuery.data, from?.id],
  );
  const nomeDestino = destinos.find((d) => d.id === toId)?.full_name ?? "o destino";
  const nomeOrigem = from?.name ?? "a pessoa";

  const previa = usePreviaTransferencia(open && !resultado ? from?.id ?? null : null, toId);
  const transferir = useTransferirAgendas();
  const reunioes = previa.data ?? [];
  const transferiveis = reunioes.filter((r) => !r.conflito).length;

  async function concluir() {
    if (!from || !toId) return;
    setConcluindo(true);
    setErro(null);
    try {
      let res: ResultadoTransferencia | null = null;
      if (reunioes.length > 0) {
        res = await transferir.mutateAsync({ fromId: from.id, toId, ids: reunioes.map((r) => r.id) });
      }
      if (tirarDoRodizio) {
        const sobrouNoCore = (res?.reunioes ?? []).some(
          (r) => r.produto === "core" && r.status !== "transferida",
        );
        const { error } = await supabase
          .from("profiles")
          .update(sobrouNoCore ? { is_active: false } : { is_active: false, is_active_core: false })
          .eq("id", from.id);
        setAvisoRodizio(
          error
            ? `Não foi possível tirar ${nomeOrigem} do rodízio: ${error.message}`
            : sobrouNoCore
              ? `${nomeOrigem} saiu do rodízio do Vanguard. No CORE continua ativo(a) até as reuniões que ficaram serem resolvidas.`
              : `${nomeOrigem} saiu do rodízio: não recebe novos agendamentos no Vanguard nem no CORE.`,
        );
        qc.invalidateQueries();
      }
      setResultado(res ?? { resumo: { transferidas: 0, mantidas: 0, erros: 0 }, reunioes: [] });
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao transferir as agendas.");
    } finally {
      setConcluindo(false);
    }
  }

  const lista = resultado ? resultado.reunioes : reunioes;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ArrowRightLeft className="h-5 w-5" /> Transferir agendas de {nomeOrigem}
          </DialogTitle>
          <DialogDescription>
            Passa as reuniões futuras (agendadas e confirmadas) do Vanguard, do CORE e da
            Academia. Data, horário e link do Meet não mudam, e quem recebe ganha o convite no
            Google Agenda. O histórico continua com {nomeOrigem}.
          </DialogDescription>
        </DialogHeader>

        {!resultado ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="transferir-para">Para quem</Label>
              <Select value={toId ?? undefined} onValueChange={setToId}>
                <SelectTrigger id="transferir-para" aria-label="Para quem">
                  <SelectValue placeholder="Escolha quem assume as reuniões" />
                </SelectTrigger>
                <SelectContent>
                  {destinos.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.full_name}
                      {d.email ? ` · ${d.email}` : ""}
                      {d.papel === "admin" ? " (admin)" : d.papel === "cs" ? " (CS)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {toId ? (
              previa.isLoading ? (
                <div className="space-y-2">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
              ) : previa.error ? (
                <p className="text-sm text-destructive">
                  {(previa.error as Error).message || "Não foi possível carregar as reuniões."}
                </p>
              ) : reunioes.length === 0 ? (
                <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
                  {nomeOrigem} não tem reuniões futuras no Vanguard, no CORE nem na Academia.
                </p>
              ) : (
                <div className="space-y-2">
                  <p className="text-sm">
                    <strong>{transferiveis}</strong> de {reunioes.length} reunião(ões) passam para{" "}
                    {nomeDestino}.
                    {reunioes.length > transferiveis
                      ? ` ${reunioes.length - transferiveis} conflita(m) com a agenda de ${nomeDestino} e fica(m) com ${nomeOrigem}.`
                      : ""}
                  </p>
                  <ListaReunioes reunioes={lista} nomeOrigem={nomeOrigem} />
                </div>
              )
            ) : null}

            <div className="flex items-start gap-2 rounded-md border p-3">
              <Checkbox
                id="tirar-do-rodizio"
                checked={tirarDoRodizio}
                onCheckedChange={(v) => setTirarDoRodizio(v === true)}
              />
              <Label htmlFor="tirar-do-rodizio" className="text-sm font-normal leading-snug">
                Tirar {nomeOrigem} do rodízio — não recebe novos agendamentos no Vanguard nem no
                CORE
              </Label>
            </div>

            {erro ? <p className="text-sm text-destructive">{erro}</p> : null}
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm">
              {resultado.resumo.transferidas} transferida(s)
              {resultado.resumo.mantidas ? ` · ${resultado.resumo.mantidas} ficaram por conflito` : ""}
              {resultado.resumo.erros ? ` · ${resultado.resumo.erros} com erro` : ""}
            </p>
            {lista.length > 0 ? <ListaReunioes reunioes={lista} nomeOrigem={nomeOrigem} /> : null}
            {avisoRodizio ? <p className="text-sm text-muted-foreground">{avisoRodizio}</p> : null}
          </div>
        )}

        <DialogFooter>
          {resultado ? (
            <Button onClick={() => onOpenChange(false)}>Fechar</Button>
          ) : (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)} disabled={concluindo}>
                Cancelar
              </Button>
              <Button
                onClick={concluir}
                disabled={
                  !toId ||
                  previa.isLoading ||
                  !!previa.error ||
                  concluindo ||
                  (transferiveis === 0 && !tirarDoRodizio)
                }
              >
                {concluindo ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                {transferiveis > 0 ? `Transferir ${transferiveis} reunião(ões)` : "Concluir"}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ListaReunioes({
  reunioes,
  nomeOrigem,
}: {
  reunioes: ReuniaoTransferencia[];
  nomeOrigem: string;
}) {
  return (
    <ScrollArea className="max-h-72 rounded-md border">
      <ul className="divide-y">
        {reunioes.map((r) => (
          <li key={`${r.produto}-${r.id}`} className="flex items-start gap-2 p-2.5 text-sm">
            <StatusIcone reuniao={r} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="secondary" className="text-[10px] uppercase">
                  {r.produto === "core" ? "CORE" : r.produto === "academia" ? "Academia" : "Vanguard"}
                </Badge>
                <span className="font-medium">
                  {format(parseISO(r.data), "EEE dd/MM", { locale: ptBR })} · {r.inicio.slice(0, 5)}
                </span>
                <span className="truncate text-muted-foreground">
                  {r.titulo}
                  {r.empresa ? ` · ${r.empresa}` : ""}
                </span>
              </div>
              {r.status === "erro" && r.erro ? (
                <p className="mt-0.5 text-xs text-destructive">{r.erro}</p>
              ) : r.conflito ? (
                <p className="mt-0.5 text-xs text-amber-700">
                  Fica com {nomeOrigem}: {r.conflito}
                </p>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </ScrollArea>
  );
}

function StatusIcone({ reuniao }: { reuniao: ReuniaoTransferencia }) {
  if (reuniao.status === "transferida") {
    return <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-label="Transferida" />;
  }
  if (reuniao.status === "erro") {
    return <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-label="Erro" />;
  }
  if (reuniao.conflito) {
    return <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-label="Conflito" />;
  }
  return <ArrowRightLeft className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-label="Será transferida" />;
}
