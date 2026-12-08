import { useEffect, useState } from "react";
import { format } from "date-fns";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { cn } from "@/lib/utils";
import { useAuthContext } from "@/contexts/AuthContext";
import {
  useCriarBloqueioAcademia,
  useProfessoresDaAcademia,
} from "@/hooks/academia/useAcademiaAgenda";

/**
 * Bloquear um horário na agenda.
 *
 * O aviso do rodapé não é decoração: `shared.consultant_blocked_times` é uma
 * tabela só, e `academia.compute_host_availability` a lê SEM filtrar produto.
 * Um bloqueio criado aqui fecha o horário no CORE e no Vanguard também. Quem
 * não souber disso vai bloquear uma tarde na Academia e não entender por que
 * sumiu do CORE.
 */
export function AcademiaBloquearHorarioDialog({
  aberto,
  dia,
  onOpenChange,
}: {
  aberto: boolean;
  dia: Date | null;
  onOpenChange: (aberto: boolean) => void;
}) {
  const { user } = useAuthContext();
  const criar = useCriarBloqueioAcademia();
  const { data: professores = [] } = useProfessoresDaAcademia();

  const [data, setData] = useState("");
  const [inicio, setInicio] = useState("09:00");
  const [fim, setFim] = useState("12:00");
  const [motivo, setMotivo] = useState("");
  const [outros, setOutros] = useState<string[]>([]);

  useEffect(() => {
    if (!aberto) return;
    setData(dia ? format(dia, "yyyy-MM-dd") : format(new Date(), "yyyy-MM-dd"));
    setInicio("09:00");
    setFim("12:00");
    setMotivo("");
    setOutros([]);
  }, [aberto, dia]);

  // Quem já é eu não aparece na lista de "outros" — marcar a si mesmo duas
  // vezes geraria duas linhas para a mesma pessoa no mesmo horário.
  const outrasPessoas = professores.filter((p) => p.id !== user?.id);

  const invalido = !data || !inicio || !fim || fim <= inicio || motivo.trim().length === 0;

  const salvar = () => {
    if (invalido || !user?.id) return;
    criar.mutate(
      {
        consultant_ids: [user.id, ...outros],
        block_date: data,
        start_time: `${inicio}:00`,
        end_time: `${fim}:00`,
        reason: motivo.trim(),
      },
      { onSuccess: () => onOpenChange(false) },
    );
  };

  return (
    <Dialog open={aberto} onOpenChange={(a) => !criar.isPending && onOpenChange(a)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Bloquear horário</DialogTitle>
          <DialogDescription>
            Nenhum aluno consegue marcar devolutiva dentro deste intervalo.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="bloq-data">Data</Label>
            <Input
              id="bloq-data"
              type="date"
              value={data}
              onChange={(e) => setData(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="bloq-inicio">Início</Label>
              <Input
                id="bloq-inicio"
                type="time"
                value={inicio}
                onChange={(e) => setInicio(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bloq-fim">Fim</Label>
              <Input
                id="bloq-fim"
                type="time"
                value={fim}
                onChange={(e) => setFim(e.target.value)}
              />
            </div>
          </div>
          {fim <= inicio ? (
            <p className="text-xs text-destructive">O fim precisa ser depois do início.</p>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="bloq-motivo">Motivo</Label>
            <Input
              id="bloq-motivo"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Reunião interna, férias, viagem…"
            />
            {/* Obrigatório porque quem lê o bloqueio depois é outra pessoa, e
                "bloqueado" sem motivo não dá para ninguém decidir se remove. */}
            <p className="text-xs text-muted-foreground">
              Fica visível para a equipe na agenda.
            </p>
          </div>

          {outrasPessoas.length > 0 ? (
            <div className="space-y-1.5">
              <Label>Bloquear também para</Label>
              <div className="flex flex-wrap gap-1.5">
                {outrasPessoas.map((p) => {
                  const marcado = outros.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        setOutros((atual) =>
                          marcado ? atual.filter((x) => x !== p.id) : [...atual, p.id],
                        )
                      }
                      className={cn(
                        "rounded-full border px-3 py-1 text-xs transition-colors",
                        marcado
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border hover:bg-accent",
                      )}
                    >
                      {p.nome || p.email}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>

        <DialogFooter className="flex-col gap-2 sm:flex-col sm:items-stretch">
          <p className="text-xs text-muted-foreground">
            O horário bloqueado fica indisponível em <strong>todos os produtos</strong> — CORE e
            Vanguard também, não só na Academia.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={criar.isPending}>
              Cancelar
            </Button>
            <Button onClick={salvar} disabled={invalido || criar.isPending}>
              {criar.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Bloquear
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
