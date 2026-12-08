import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { Check, ChevronsUpDown, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { somarMinutos } from "@/lib/academia/agenda-grid";
import { useAlunos } from "@/hooks/academia/useAcademiaAcompanhamento";
import {
  useCriarReuniaoAcademia,
  useProfessoresDaAcademia,
} from "@/hooks/academia/useAcademiaAgenda";

/**
 * Marcar uma reunião avulsa com um aluno.
 *
 * O horário é digitado, não escolhido numa grade. A grade existe para o ALUNO
 * marcar a devolutiva dentro do que a Academia oferece; a equipe marca quando
 * precisa. Quem impede atropelar outro compromisso é a checagem de choque no
 * servidor, que soma os três produtos.
 *
 * O combobox de aluno é copiado do `ScheduleMeetingDialog` do Vanguard — o
 * único do repositório com seletor de cliente. Não há componente para importar.
 */

const SEM_CONVIDADO = "nenhum";

const DURACOES = [
  { valor: "30", rotulo: "30 minutos" },
  { valor: "60", rotulo: "1 hora" },
  { valor: "90", rotulo: "1h30" },
];

export function AcademiaNovaReuniaoDialog({
  aberto,
  dia,
  onOpenChange,
}: {
  aberto: boolean;
  dia: Date | null;
  onOpenChange: (aberto: boolean) => void;
}) {
  const criar = useCriarReuniaoAcademia();
  const { data: alunos = [], isLoading: carregandoAlunos } = useAlunos();
  const { data: professores = [] } = useProfessoresDaAcademia("professor");

  const [matriculaId, setMatriculaId] = useState("");
  const [listaAberta, setListaAberta] = useState(false);
  const [titulo, setTitulo] = useState("");
  const [data, setData] = useState("");
  const [hora, setHora] = useState("10:00");
  const [duracao, setDuracao] = useState("60");
  const [convidado, setConvidado] = useState(SEM_CONVIDADO);

  useEffect(() => {
    if (!aberto) return;
    setMatriculaId("");
    setTitulo("");
    setData(dia ? format(dia, "yyyy-MM-dd") : format(new Date(), "yyyy-MM-dd"));
    setHora("10:00");
    setDuracao("60");
    setConvidado(SEM_CONVIDADO);
  }, [aberto, dia]);

  const alunoEscolhido = useMemo(
    () => alunos.find((a) => a.matricula_id === matriculaId),
    [alunos, matriculaId],
  );

  const fim = somarMinutos(hora || "00:00", Number(duracao));
  const invalido = !matriculaId || !data || !hora || criar.isPending;

  const salvar = () => {
    if (invalido) return;
    criar.mutate(
      {
        matriculaId,
        titulo: titulo.trim(),
        dia: data,
        inicio: `${hora}:00`,
        fim: `${fim}:00`,
        convidadoId: convidado === SEM_CONVIDADO ? null : convidado,
      },
      { onSuccess: () => onOpenChange(false) },
    );
  };

  return (
    <Dialog open={aberto} onOpenChange={(a) => !criar.isPending && onOpenChange(a)}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Nova reunião</DialogTitle>
          <DialogDescription>
            Cai na sua agenda e na do aluno, com link do Meet e transcrição ligada.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Aluno</Label>
            <Popover open={listaAberta} onOpenChange={setListaAberta}>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  role="combobox"
                  className="w-full justify-between font-normal"
                  disabled={carregandoAlunos}
                >
                  <span className="truncate">
                    {alunoEscolhido
                      ? alunoEscolhido.nome || alunoEscolhido.email
                      : carregandoAlunos
                        ? "Carregando…"
                        : "Escolher o aluno"}
                  </span>
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                <Command>
                  <CommandInput placeholder="Buscar por nome, e-mail ou empresa…" />
                  <CommandList>
                    <CommandEmpty>Nenhum aluno encontrado.</CommandEmpty>
                    <CommandGroup>
                      {alunos.map((a) => (
                        <CommandItem
                          key={a.matricula_id}
                          // O `cmdk` filtra por este value, não pelo que é
                          // renderizado: sem os três campos aqui, buscar pela
                          // empresa não acharia ninguém.
                          value={`${a.nome ?? ""} ${a.email ?? ""} ${a.empresa ?? ""}`}
                          onSelect={() => {
                            setMatriculaId(a.matricula_id);
                            setListaAberta(false);
                          }}
                        >
                          <Check
                            className={cn(
                              "mr-2 h-4 w-4",
                              matriculaId === a.matricula_id ? "opacity-100" : "opacity-0",
                            )}
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm">{a.nome || a.email}</p>
                            <p className="truncate text-xs text-muted-foreground">
                              {a.empresa || a.email}
                            </p>
                          </div>
                        </CommandItem>
                      ))}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="nova-titulo">Assunto</Label>
            <Input
              id="nova-titulo"
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              placeholder="Conversa com a Academia"
            />
            <p className="text-xs text-muted-foreground">
              Vira o título do evento na agenda de todo mundo.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-1.5">
              <Label htmlFor="nova-data" className="text-xs">Data</Label>
              <Input
                id="nova-data"
                type="date"
                value={data}
                onChange={(e) => setData(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="nova-hora" className="text-xs">Início</Label>
              <Input
                id="nova-hora"
                type="time"
                value={hora}
                onChange={(e) => setHora(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Duração</Label>
              <Select value={duracao} onValueChange={setDuracao}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {DURACOES.map((d) => (
                    <SelectItem key={d.valor} value={d.valor}>{d.rotulo}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">Termina às {fim}.</p>

          {professores.length > 0 ? (
            <div className="space-y-1.5">
              <Label>Convidar o consultor</Label>
              <Select value={convidado} onValueChange={setConvidado}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={SEM_CONVIDADO}>Ninguém</SelectItem>
                  {professores.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.nome || p.email}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {/* Quem conduz é quem marca. O convidado recebe o evento e pode
                  recusar — e é por isso que o horário dele não é reservado
                  aqui: ele fica ocupado pelo próprio Google Calendar. */}
              <p className="text-xs text-muted-foreground">
                A reunião continua sendo sua; o consultor entra como convidado.
              </p>
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={criar.isPending}>
            Cancelar
          </Button>
          <Button onClick={salvar} disabled={invalido}>
            {criar.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Marcar reunião
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
