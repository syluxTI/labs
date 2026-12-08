import { useMemo, useState, type FormEvent } from "react";
import { Navigate } from "react-router-dom";
import { CalendarDays, Check, Copy, Loader2, MapPin, Pencil, Plus, Shield, Trash2, Users, X } from "lucide-react";
import { toast } from "sonner";
import { useAuthContext } from "@/contexts/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { SkeletonRows } from "@/components/shared/Skeletons";
import {
  useAdminEventos,
  useExcluirEvento,
  useRespostasDoEvento,
  useSalvarEvento,
  type EventoAdmin,
  type RespostaDoEvento,
} from "@/hooks/match/useMatchEvents";
import {
  camposDoInstante,
  dataCurta,
  instanteDosCampos,
  quandoEvento,
  separarEventos,
} from "@/match-app/lib/eventos";

// Admin do Match › Eventos (/match/admin/eventos). O admin cadastra eventos
// (data, horário de Brasília e local); eles aparecem na aba Eventos do app e
// do web, onde cada pessoa confirma ou recusa. Aqui se vê quem respondeu o quê.

// ── Formulário ──────────────────────────────────────────────────────────────

interface Campos {
  title: string;
  dataInicio: string;
  horaInicio: string;
  dataFim: string;
  horaFim: string;
  location: string;
  address: string;
  description: string;
}

const VAZIO: Campos = {
  title: "",
  dataInicio: "",
  horaInicio: "",
  dataFim: "",
  horaFim: "",
  location: "",
  address: "",
  description: "",
};

function camposDoEvento(e: EventoAdmin | null): Campos {
  if (!e) return VAZIO;
  const ini = camposDoInstante(e.starts_at);
  const fim = camposDoInstante(e.ends_at);
  return {
    title: e.title,
    dataInicio: ini.data,
    horaInicio: ini.hora,
    dataFim: fim.data,
    horaFim: fim.hora,
    location: e.location,
    address: e.address ?? "",
    description: e.description ?? "",
  };
}

/** Valida e converte; devolve o erro para mostrar no formulário. */
function validar(c: Campos): { erro: string } | { starts_at: string; ends_at: string | null } {
  if (!c.title.trim()) return { erro: "Dê um nome ao evento." };
  const starts_at = instanteDosCampos(c.dataInicio, c.horaInicio);
  if (!starts_at) return { erro: "Informe a data e o horário de início." };
  if (!c.location.trim()) return { erro: "Informe o local." };
  let ends_at: string | null = null;
  if (c.horaFim) {
    ends_at = instanteDosCampos(c.dataFim || c.dataInicio, c.horaFim);
    if (!ends_at) return { erro: "Confira a data e o horário de término." };
    if (new Date(ends_at) <= new Date(starts_at)) return { erro: "O término precisa ser depois do início." };
  } else if (c.dataFim && c.dataFim !== c.dataInicio) {
    return { erro: "Informe o horário de término ou apague a data de término." };
  }
  return { starts_at, ends_at };
}

function EventoDialog({
  aberto,
  evento,
  onFechar,
}: {
  aberto: boolean;
  evento: EventoAdmin | null;
  onFechar: () => void;
}) {
  const salvar = useSalvarEvento();
  const [c, setC] = useState<Campos>(() => camposDoEvento(evento));
  const [erro, setErro] = useState<string | null>(null);
  const set = (k: keyof Campos) => (ev: { target: { value: string } }) => {
    setErro(null);
    setC((prev) => ({ ...prev, [k]: ev.target.value }));
  };
  const respondidos = evento ? evento.confirmados + evento.recusados : 0;

  const enviar = (ev: FormEvent) => {
    ev.preventDefault();
    const r = validar(c);
    if ("erro" in r) {
      setErro(r.erro);
      return;
    }
    salvar.mutate(
      {
        id: evento?.id,
        title: c.title,
        description: c.description,
        starts_at: r.starts_at,
        ends_at: r.ends_at,
        location: c.location,
        address: c.address,
      },
      { onSuccess: onFechar },
    );
  };

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={enviar} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{evento ? "Editar evento" : "Novo evento"}</DialogTitle>
            <DialogDescription>
              Aparece na aba Eventos do Match para todos que têm acesso. Horários de Brasília.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-1.5">
            <Label htmlFor="ev-titulo">Nome do evento</Label>
            <Input id="ev-titulo" value={c.title} onChange={set("title")} maxLength={160} placeholder="Ex.: Café de negócios BRL" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="ev-data">Data</Label>
              <Input id="ev-data" type="date" value={c.dataInicio} onChange={set("dataInicio")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ev-hora">Início</Label>
              <Input id="ev-hora" type="time" value={c.horaInicio} onChange={set("horaInicio")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ev-data-fim">
                Data de término <span className="font-normal text-muted-foreground">(se for outro dia)</span>
              </Label>
              <Input id="ev-data-fim" type="date" value={c.dataFim} onChange={set("dataFim")} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ev-hora-fim">
                Término <span className="font-normal text-muted-foreground">(opcional)</span>
              </Label>
              <Input id="ev-hora-fim" type="time" value={c.horaFim} onChange={set("horaFim")} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ev-local">Local</Label>
            <Input id="ev-local" value={c.location} onChange={set("location")} maxLength={200} placeholder="Ex.: Auditório BRL, ou Online" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ev-endereco">
              Endereço <span className="font-normal text-muted-foreground">(opcional, vira link do mapa no app)</span>
            </Label>
            <Input id="ev-endereco" value={c.address} onChange={set("address")} maxLength={300} placeholder="Rua, número, bairro, cidade" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ev-descricao">
              Descrição <span className="font-normal text-muted-foreground">(opcional)</span>
            </Label>
            <Textarea id="ev-descricao" value={c.description} onChange={set("description")} maxLength={4000} rows={4} />
          </div>

          {evento && respondidos > 0 ? (
            <p className="text-xs text-muted-foreground">
              {respondidos === 1 ? "1 pessoa já respondeu" : `${respondidos} pessoas já responderam`}. As respostas continuam
              valendo depois da edição.
            </p>
          ) : null}
          {erro ? (
            <p role="alert" className="text-sm font-medium text-destructive">
              {erro}
            </p>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onFechar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={salvar.isPending}>
              {salvar.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {evento ? "Salvar" : "Criar evento"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Respostas ───────────────────────────────────────────────────────────────

function ListaDeRespostas({ itens, vazio }: { itens: RespostaDoEvento[]; vazio: string }) {
  if (itens.length === 0) {
    return <p className="py-8 text-center text-sm text-muted-foreground">{vazio}</p>;
  }
  return (
    <ul className="divide-y">
      {itens.map((r) => (
        <li key={r.user_id} className="flex items-start justify-between gap-3 py-2.5">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{r.nome ?? "Sem nome"}</p>
            <p className="truncate text-xs text-muted-foreground">
              {[r.empresa, r.email].filter(Boolean).join(" · ") || "—"}
            </p>
          </div>
          <span className="shrink-0 text-xs text-muted-foreground">{dataCurta(r.responded_at)}</span>
        </li>
      ))}
    </ul>
  );
}

function RespostasDialog({ evento, onFechar }: { evento: EventoAdmin | null; onFechar: () => void }) {
  const { data, isLoading, isError } = useRespostasDoEvento(evento?.id ?? null);
  const confirmados = (data ?? []).filter((r) => r.status === "confirmado");
  const recusados = (data ?? []).filter((r) => r.status === "recusado");

  const copiarEmails = async (lista: RespostaDoEvento[]) => {
    const emails = lista.map((r) => r.email).filter(Boolean).join(", ");
    try {
      await navigator.clipboard.writeText(emails);
      toast.success(`${lista.length === 1 ? "1 e-mail copiado" : `${lista.length} e-mails copiados`}`);
    } catch {
      toast.error("Não foi possível copiar. Selecione os e-mails na lista.");
    }
  };

  return (
    <Dialog open={!!evento} onOpenChange={(o) => !o && onFechar()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{evento?.title}</DialogTitle>
          <DialogDescription>{evento ? `${quandoEvento(evento)} · ${evento.location}` : null}</DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <SkeletonRows rows={4} rowClassName="h-10" label="Carregando respostas" />
        ) : isError ? (
          <p className="py-6 text-center text-sm text-destructive">Não foi possível carregar as respostas.</p>
        ) : (
          <Tabs defaultValue="confirmados">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="confirmados">Confirmados ({confirmados.length})</TabsTrigger>
              <TabsTrigger value="recusados">Recusados ({recusados.length})</TabsTrigger>
            </TabsList>
            <TabsContent value="confirmados">
              {confirmados.length > 0 ? (
                <div className="flex justify-end">
                  <Button variant="ghost" size="sm" onClick={() => copiarEmails(confirmados)}>
                    <Copy className="mr-1.5 h-3.5 w-3.5" /> Copiar e-mails
                  </Button>
                </div>
              ) : null}
              <ListaDeRespostas itens={confirmados} vazio="Ninguém confirmou ainda." />
            </TabsContent>
            <TabsContent value="recusados">
              <ListaDeRespostas itens={recusados} vazio="Ninguém recusou." />
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ── Página ──────────────────────────────────────────────────────────────────

function TabelaDeEventos({
  eventos,
  onRespostas,
  onEditar,
  onExcluir,
}: {
  eventos: EventoAdmin[];
  onRespostas: (e: EventoAdmin) => void;
  onEditar: (e: EventoAdmin) => void;
  onExcluir: (e: EventoAdmin) => void;
}) {
  return (
    <Card>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Evento</TableHead>
              <TableHead className="whitespace-nowrap">Data</TableHead>
              <TableHead className="text-center">Confirmados</TableHead>
              <TableHead className="text-center">Recusados</TableHead>
              <TableHead className="w-[1%] text-right">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {eventos.map((e) => (
              <TableRow key={e.id}>
                <TableCell>
                  <p className="font-medium">{e.title}</p>
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">
                    <MapPin className="h-3 w-3" /> {e.location}
                  </p>
                </TableCell>
                <TableCell className="whitespace-nowrap text-sm">{dataCurta(e.starts_at)}</TableCell>
                <TableCell className="text-center">
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                    <Check className="h-3.5 w-3.5" /> {e.confirmados}
                  </span>
                </TableCell>
                <TableCell className="text-center">
                  <span className="inline-flex items-center gap-1 font-semibold text-muted-foreground">
                    <X className="h-3.5 w-3.5" /> {e.recusados}
                  </span>
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button variant="outline" size="sm" onClick={() => onRespostas(e)}>
                      <Users className="mr-1.5 h-3.5 w-3.5" /> Respostas
                    </Button>
                    <Button variant="ghost" size="icon" aria-label={`Editar ${e.title}`} onClick={() => onEditar(e)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" aria-label={`Excluir ${e.title}`} onClick={() => onExcluir(e)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

export default function AdminMatchEvents() {
  const { isAdmin } = useAuthContext();
  const { data, isLoading, isError, refetch } = useAdminEventos(isAdmin);
  const excluir = useExcluirEvento();

  // `form` = null fechado; { evento: null } novo; { evento } edição. A chave
  // remonta o formulário com os campos certos a cada abertura.
  const [form, setForm] = useState<{ evento: EventoAdmin | null; chave: number } | null>(null);
  const [respostasDe, setRespostasDe] = useState<EventoAdmin | null>(null);
  const [excluirAlvo, setExcluirAlvo] = useState<EventoAdmin | null>(null);

  const { proximos, anteriores } = useMemo(() => separarEventos(data ?? []), [data]);

  if (!isAdmin) {
    return <Navigate to="/match" replace />;
  }

  const abrirForm = (evento: EventoAdmin | null) => setForm({ evento, chave: Date.now() });
  const tabela = (lista: EventoAdmin[]) => (
    <TabelaDeEventos eventos={lista} onRespostas={setRespostasDe} onEditar={abrirForm} onExcluir={setExcluirAlvo} />
  );

  return (
    <div className="container mx-auto space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-gradient-to-br from-[#93000E] to-[#b8001a] shadow">
            <CalendarDays className="h-6 w-6 text-white" strokeWidth={2.25} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold">Eventos</h1>
              <Badge variant="secondary" className="gap-1">
                <Shield className="h-3 w-3" />
                Admin
              </Badge>
            </div>
            <p className="text-sm text-muted-foreground">
              Cadastre eventos do Match e veja quem confirmou e quem recusou.
            </p>
          </div>
        </div>
        <Button onClick={() => abrirForm(null)}>
          <Plus className="mr-1.5 h-4 w-4" /> Novo evento
        </Button>
      </header>

      {isLoading ? (
        <SkeletonRows rows={4} rowClassName="h-16" label="Carregando eventos" />
      ) : isError ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <p className="text-sm text-destructive">Não foi possível carregar os eventos.</p>
            <Button variant="outline" onClick={() => refetch()}>
              Tentar de novo
            </Button>
          </CardContent>
        </Card>
      ) : (data ?? []).length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <CalendarDays className="h-8 w-8 text-muted-foreground" />
            <div>
              <p className="font-medium">Nenhum evento cadastrado</p>
              <p className="text-sm text-muted-foreground">
                O primeiro evento aparece na aba Eventos do app assim que for criado.
              </p>
            </div>
            <Button onClick={() => abrirForm(null)}>
              <Plus className="mr-1.5 h-4 w-4" /> Novo evento
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          <section className="space-y-2">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              Próximos ({proximos.length})
            </h2>
            {proximos.length > 0 ? (
              tabela(proximos)
            ) : (
              <p className="text-sm text-muted-foreground">Nenhum evento futuro.</p>
            )}
          </section>
          {anteriores.length > 0 ? (
            <section className="space-y-2">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                Anteriores ({anteriores.length})
              </h2>
              {tabela(anteriores)}
            </section>
          ) : null}
        </div>
      )}

      {form ? (
        <EventoDialog key={form.chave} aberto evento={form.evento} onFechar={() => setForm(null)} />
      ) : null}
      <RespostasDialog evento={respostasDe} onFechar={() => setRespostasDe(null)} />

      <AlertDialog open={!!excluirAlvo} onOpenChange={(o) => !o && setExcluirAlvo(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir “{excluirAlvo?.title}”?</AlertDialogTitle>
            <AlertDialogDescription>
              O evento some da aba Eventos de todos
              {excluirAlvo && excluirAlvo.confirmados + excluirAlvo.recusados > 0
                ? ` e as respostas (${excluirAlvo.confirmados} confirmados, ${excluirAlvo.recusados} recusados) são apagadas`
                : ""}
              . Não dá para desfazer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => excluirAlvo && excluir.mutate(excluirAlvo.id)}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
