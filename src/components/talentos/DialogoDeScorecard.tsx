import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Download, Loader2 } from "lucide-react";
import { Campo, GradeDeCampos } from "./CampoDeFormulario";
import { MicroMeta, Pilula, Sobrancelha } from "@/components/talentos/ds";
import { useSalvarScorecard, useScorecardSugerido } from "@/hooks/talentos/useScorecards";
import { calcularScorecard, FAIXAS } from "@/lib/talentos/scorecard";
import { formatarMes, formatarNota, formatarNumero } from "@/lib/talentos/formato";
import type { TalentosScorecard } from "@/integrations/supabase/talentos-types";

interface DialogoDeScorecardProps {
  aberto: boolean;
  onFechar: () => void;
  consultoraId: string;
  consultoraNome: string;
  mes: string;
  scorecard?: TalentosScorecard | null;
}

type Formulario = Partial<TalentosScorecard>;

const CAMPOS: {
  chave: keyof TalentosScorecard;
  rotulo: string;
  dica: string;
  min?: number;
  max?: number;
  passo?: number;
}[] = [
  {
    chave: "vagas_fechadas",
    rotulo: "Vagas fechadas (pontos)",
    dica: "Simples 1,0 · complexa 1,5 · estratégica 2,0 · meta 4",
    min: 0,
    passo: 0.5,
  },
  {
    chave: "sla_liquido",
    rotulo: "SLA de finalistas líquido (%)",
    dica: "Sem os dias de espera do cliente",
    min: 0,
    max: 100,
  },
  {
    chave: "vagas_prospectadas",
    rotulo: "Vagas prospectadas",
    dica: "Meta 4",
    min: 0,
  },
  {
    chave: "aprovacao_shortlist",
    rotulo: "Aprovação da shortlist (%)",
    dica: "Enviados que o cliente chamou para entrevista",
    min: 0,
    max: 100,
  },
  {
    chave: "rodadas_por_vaga",
    rotulo: "Rodadas por vaga fechada",
    dica: "1 rodada é o padrão BRL",
    min: 0,
    passo: 0.1,
  },
  {
    chave: "garantia_acionada",
    rotulo: "Garantia acionada (%)",
    dica: "12 meses móveis",
    min: 0,
    max: 100,
  },
  {
    chave: "avaliacao_gestor",
    rotulo: "Avaliação do gestor aos 90 dias",
    dica: "Média dos 3 pilares, de 1 a 5",
    min: 1,
    max: 5,
    passo: 0.1,
  },
  {
    chave: "satisfacao_cliente",
    rotulo: "Satisfação do cliente (0 a 10)",
    dica: "Nota pedida no fechamento",
    min: 0,
    max: 10,
    passo: 0.1,
  },
  {
    chave: "feedback_dado",
    rotulo: "Feedback dado aos avaliados (%)",
    dica: "Meta 100%",
    min: 0,
    max: 100,
  },
  {
    chave: "nps_candidato",
    rotulo: "NPS do candidato",
    dica: "De -100 a 100",
    min: -100,
    max: 100,
  },
  {
    chave: "processo",
    rotulo: "Processo (% médio)",
    dica: "Pareceres completos, check-ins feitos e dados completos",
    min: 0,
    max: 100,
  },
];

function paraNumero(valor: string): number | null {
  if (valor.trim() === "") return null;
  const n = Number(valor.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

export function DialogoDeScorecard({
  aberto,
  onFechar,
  consultoraId,
  consultoraNome,
  mes,
  scorecard,
}: DialogoDeScorecardProps) {
  const salvar = useSalvarScorecard();
  const [form, setForm] = useState<Formulario>({});
  const [puxar, setPuxar] = useState(false);
  const { data: sugeridos, isFetching } = useScorecardSugerido(mes, puxar);

  useEffect(() => {
    if (!aberto) return;
    setForm(scorecard ? { ...scorecard } : { consultora_id: consultoraId, mes });
    setPuxar(false);
  }, [aberto, scorecard, consultoraId, mes]);

  useEffect(() => {
    if (!puxar || !sugeridos) return;
    const sugerido = sugeridos.find((s) => s.consultora_id === consultoraId);
    if (!sugerido) return;
    setForm((f) => ({
      ...f,
      vagas_fechadas: sugerido.vagas_fechadas ?? f.vagas_fechadas ?? null,
      sla_liquido: sugerido.sla_liquido ?? f.sla_liquido ?? null,
      vagas_prospectadas: sugerido.vagas_prospectadas ?? f.vagas_prospectadas ?? null,
      aprovacao_shortlist: sugerido.aprovacao_shortlist ?? f.aprovacao_shortlist ?? null,
      rodadas_por_vaga: sugerido.rodadas_por_vaga ?? f.rodadas_por_vaga ?? null,
      garantia_acionada: sugerido.garantia_acionada ?? f.garantia_acionada ?? null,
      avaliacao_gestor: sugerido.avaliacao_gestor ?? f.avaliacao_gestor ?? null,
      satisfacao_cliente: sugerido.satisfacao_cliente ?? f.satisfacao_cliente ?? null,
      feedback_dado: sugerido.feedback_dado ?? f.feedback_dado ?? null,
    }));
    setPuxar(false);
  }, [puxar, sugeridos, consultoraId]);

  const resultado = calcularScorecard({
    fechadas: form.vagas_fechadas ?? null,
    sla: form.sla_liquido ?? null,
    prospectadas: form.vagas_prospectadas ?? null,
    shortlist: form.aprovacao_shortlist ?? null,
    rodadas: form.rodadas_por_vaga ?? null,
    garantia: form.garantia_acionada ?? null,
    gestor: form.avaliacao_gestor ?? null,
    satisfacao: form.satisfacao_cliente ?? null,
    feedback: form.feedback_dado ?? null,
    nps: form.nps_candidato ?? null,
    processo: form.processo ?? null,
  });

  const enviar = async () => {
    await salvar.mutateAsync({ ...form, consultora_id: consultoraId, mes });
    onFechar();
  };

  return (
    <Dialog open={aberto} onOpenChange={(v) => (!v ? onFechar() : undefined)}>
      <DialogContent className="talentos-theme max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {consultoraNome} · {formatarMes(mes)}
          </DialogTitle>
          <DialogDescription>
            Indicador sem dado fica em branco e sai da conta: o peso aplicável encolhe e a nota não
            é penalizada por algo que ninguém mediu.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--tal-radius-inner)] border border-[var(--tal-hairline)] p-3">
            <div>
              <Sobrancelha>Nota do mês</Sobrancelha>
              <p className="tal-tabular tal-kpi mt-1">
                {resultado.notaFinal === null ? "–" : Math.round(resultado.notaFinal)}
              </p>
              <MicroMeta className="mt-1">
                Peso aplicável {resultado.pesoAplicavel} de 100
              </MicroMeta>
            </div>
            <div className="flex flex-col items-end gap-2">
              {resultado.faixa && (
                <Pilula
                  tom={
                    FAIXAS[resultado.faixa].tom === "good"
                      ? "bom"
                      : FAIXAS[resultado.faixa].tom === "warn"
                        ? "quente"
                        : FAIXAS[resultado.faixa].tom === "bad"
                          ? "alerta"
                          : "frio"
                  }
                >
                  {FAIXAS[resultado.faixa].rotulo}
                </Pilula>
              )}
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPuxar(true)}
                disabled={isFetching}
              >
                {isFetching ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="mr-1.5 h-3.5 w-3.5" />
                )}
                Puxar da operação
              </Button>
            </div>
          </div>

          <GradeDeCampos colunas={2}>
            {CAMPOS.map((campo) => (
              <Campo
                key={String(campo.chave)}
                id={`sc-${String(campo.chave)}`}
                rotulo={campo.rotulo}
                dica={campo.dica}
              >
                <Input
                  id={`sc-${String(campo.chave)}`}
                  type="number"
                  min={campo.min}
                  max={campo.max}
                  step={campo.passo ?? 1}
                  value={(form[campo.chave] as number | null | undefined) ?? ""}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, [campo.chave]: paraNumero(e.target.value) }))
                  }
                />
              </Campo>
            ))}
          </GradeDeCampos>

          <div className="rounded-[var(--tal-radius-inner)] border border-[var(--tal-hairline)] p-3">
            <Sobrancelha>Pontuação por indicador</Sobrancelha>
            <div className="mt-2 space-y-1">
              {resultado.pontos.map((ponto) => (
                <div
                  key={ponto.chave}
                  className="flex items-baseline justify-between gap-3 text-[0.8125rem]"
                >
                  <span className="truncate">{ponto.rotuloCurto}</span>
                  <span className="tal-tabular shrink-0">
                    {ponto.pontos === null ? (
                      <span className="text-[var(--tal-ink-2)]">sem dado</span>
                    ) : (
                      formatarNumero(ponto.pontos, 0)
                    )}
                    <span className="ml-2 text-[0.6875rem] text-[var(--tal-ink-2)]">
                      peso {ponto.peso}
                    </span>
                  </span>
                </div>
              ))}
            </div>
          </div>

          <Campo id="sc-observacoes" rotulo="Observações da coordenação">
            <Textarea
              id="sc-observacoes"
              rows={2}
              value={form.observacoes ?? ""}
              onChange={(e) => setForm((f) => ({ ...f, observacoes: e.target.value || null }))}
            />
          </Campo>

          <MicroMeta>
            A nota do mês é informativa. A que conta é a média móvel de 3 meses, porque qualidade e
            garantia chegam com atraso. Nota final calculada: {formatarNota(resultado.notaFinal, 1)}
            .
          </MicroMeta>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={onFechar}>
            Cancelar
          </Button>
          <Button onClick={enviar} disabled={salvar.isPending}>
            {salvar.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Salvar scorecard
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
