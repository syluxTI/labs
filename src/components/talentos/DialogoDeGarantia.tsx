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
import { Switch } from "@/components/ui/switch";
import { Loader2 } from "lucide-react";
import { Campo, GradeDeCampos } from "./CampoDeFormulario";
import { MicroMeta, Pilula, Sobrancelha } from "@/components/talentos/ds";
import { SkeletonFields } from "@/components/shared/Skeletons";
import {
  useCheckins,
  useSalvarCheckin,
  useSalvarPosContratacao,
} from "@/hooks/talentos/usePosContratacao";
import { useListas } from "@/hooks/talentos/useTalentosCadastros";
import { formatarData, formatarNumero } from "@/lib/talentos/formato";
import type {
  TalentosDecididoPor,
  TalentosPilar,
  TalentosPosContratacao,
  TalentosPosContratacaoCalculada,
} from "@/integrations/supabase/talentos-types";

interface DialogoDeGarantiaProps {
  aberto: boolean;
  onFechar: () => void;
  registro: TalentosPosContratacaoCalculada;
}

const CLASSE_SELECT =
  "h-9 w-full rounded-md border border-[var(--tal-hairline)] bg-white px-3 text-[0.8125rem] text-[var(--tal-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tal-warm)]";

const ROTULO_PILAR: Record<TalentosPilar, string> = {
  comportamental: "Comportamental",
  fit_cultural: "Fit cultural",
  tecnica: "Técnica",
};

const ROTULO_DECISAO: Record<TalentosDecididoPor, string> = {
  empresa: "A empresa decidiu",
  profissional: "O profissional pediu",
};

function paraNumero(valor: string): number | null {
  if (valor.trim() === "") return null;
  const n = Number(valor.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

interface RascunhoDeCheckin {
  realizado_em: string | null;
  nota_comportamental: number | null;
  nota_fit_cultural: number | null;
  nota_tecnica: number | null;
  satisfacao_cliente: number | null;
  risco_de_saida: boolean;
  observacoes: string | null;
}

const CHECKIN_VAZIO: RascunhoDeCheckin = {
  realizado_em: null,
  nota_comportamental: null,
  nota_fit_cultural: null,
  nota_tecnica: null,
  satisfacao_cliente: null,
  risco_de_saida: false,
  observacoes: null,
};

export function DialogoDeGarantia({ aberto, onFechar, registro }: DialogoDeGarantiaProps) {
  const { data: checkins, isLoading } = useCheckins(aberto ? registro.id : undefined);
  const { data: motivos } = useListas("motivo_desligamento");
  const salvarCheckin = useSalvarCheckin();
  const salvarRegistro = useSalvarPosContratacao();

  const [marco, setMarco] = useState<30 | 60 | 90>(30);
  const [rascunho, setRascunho] = useState<RascunhoDeCheckin>(CHECKIN_VAZIO);
  const [desligamento, setDesligamento] = useState<Partial<TalentosPosContratacao>>({});

  useEffect(() => {
    if (!aberto) return;
    setDesligamento({
      ativo: registro.ativo,
      data_desligamento: registro.data_desligamento,
      motivo_desligamento: registro.motivo_desligamento,
      decidido_por: registro.decidido_por,
      erro_de_selecao: registro.erro_de_selecao,
      pilar_que_falhou: registro.pilar_que_falhou,
      reposicao_acionada: registro.reposicao_acionada,
      data_reposicao: registro.data_reposicao,
      satisfacao_cliente: registro.satisfacao_cliente,
      nps_cliente: registro.nps_cliente,
    });
  }, [aberto, registro]);

  useEffect(() => {
    const existente = (checkins ?? []).find((c) => c.marco === marco);
    setRascunho(
      existente
        ? {
            realizado_em: existente.realizado_em,
            nota_comportamental: existente.nota_comportamental,
            nota_fit_cultural: existente.nota_fit_cultural,
            nota_tecnica: existente.nota_tecnica,
            satisfacao_cliente: existente.satisfacao_cliente,
            risco_de_saida: existente.risco_de_saida ?? false,
            observacoes: existente.observacoes,
          }
        : CHECKIN_VAZIO,
    );
  }, [checkins, marco]);

  const marcosDisponiveis = ([30, 60, 90] as const).filter(
    (m) => m <= registro.garantia_dias,
  );

  const gravarCheckin = async () => {
    await salvarCheckin.mutateAsync({
      pos_contratacao_id: registro.id,
      marco,
      ...rascunho,
    });
  };

  const gravarDesligamento = async () => {
    await salvarRegistro.mutateAsync({ id: registro.id, ...desligamento });
    onFechar();
  };

  return (
    <Dialog open={aberto} onOpenChange={(v) => (!v ? onFechar() : undefined)}>
      <DialogContent className="talentos-theme max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{registro.candidato_nome}</DialogTitle>
          <DialogDescription>
            {registro.vaga_codigo} · {registro.vaga_cargo} · {registro.cliente_nome}. Início{" "}
            {formatarData(registro.data_inicio)}, garantia de {registro.garantia_dias} dias até{" "}
            {formatarData(registro.fim_da_garantia)}.
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <SkeletonFields fields={5} label="Carregando check-ins" />
        ) : (
          <div className="space-y-5">
            <div className="space-y-3 rounded-[var(--tal-radius-inner)] border border-[var(--tal-hairline)] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Sobrancelha>Check-in com o gestor</Sobrancelha>
                <div className="flex gap-1.5">
                  {marcosDisponiveis.map((m) => {
                    const feito = (checkins ?? []).some(
                      (c) => c.marco === m && c.realizado_em !== null,
                    );
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMarco(m)}
                        aria-pressed={marco === m}
                        className={
                          marco === m
                            ? "inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--tal-dark)] px-3 text-[0.75rem] font-medium text-white"
                            : "inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--tal-pill-line)] px-3 text-[0.75rem] font-medium"
                        }
                      >
                        {m} dias
                        {feito && (
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ background: "#1e7a4b" }}
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <MicroMeta>
                De 1 a 5, como o gestor avalia comportamento, fit cultural e técnica, com um
                exemplo de cada. A nota de 90 dias é a que calibra o parecer da consultora.
              </MicroMeta>

              <GradeDeCampos colunas={3}>
                <Campo id="checkin-data" rotulo="Realizado em">
                  <Input
                    id="checkin-data"
                    type="date"
                    value={rascunho.realizado_em ?? ""}
                    onChange={(e) =>
                      setRascunho((r) => ({ ...r, realizado_em: e.target.value || null }))
                    }
                  />
                </Campo>
                <Campo id="checkin-satisfacao" rotulo="Satisfação (0 a 10)">
                  <Input
                    id="checkin-satisfacao"
                    type="number"
                    min={0}
                    max={10}
                    step={0.1}
                    value={rascunho.satisfacao_cliente ?? ""}
                    onChange={(e) =>
                      setRascunho((r) => ({
                        ...r,
                        satisfacao_cliente: paraNumero(e.target.value),
                      }))
                    }
                  />
                </Campo>
                <div className="flex items-end justify-between gap-2 pb-1">
                  <label htmlFor="checkin-risco" className="text-[0.75rem] font-medium">
                    Risco de saída
                  </label>
                  <Switch
                    id="checkin-risco"
                    checked={rascunho.risco_de_saida}
                    onCheckedChange={(v) => setRascunho((r) => ({ ...r, risco_de_saida: v }))}
                  />
                </div>
                <Campo id="checkin-comp" rotulo="Comportamental (1 a 5)">
                  <Input
                    id="checkin-comp"
                    type="number"
                    min={1}
                    max={5}
                    value={rascunho.nota_comportamental ?? ""}
                    onChange={(e) =>
                      setRascunho((r) => ({
                        ...r,
                        nota_comportamental: paraNumero(e.target.value),
                      }))
                    }
                  />
                </Campo>
                <Campo id="checkin-fit" rotulo="Fit cultural (1 a 5)">
                  <Input
                    id="checkin-fit"
                    type="number"
                    min={1}
                    max={5}
                    value={rascunho.nota_fit_cultural ?? ""}
                    onChange={(e) =>
                      setRascunho((r) => ({
                        ...r,
                        nota_fit_cultural: paraNumero(e.target.value),
                      }))
                    }
                  />
                </Campo>
                <Campo id="checkin-tec" rotulo="Técnica (1 a 5)">
                  <Input
                    id="checkin-tec"
                    type="number"
                    min={1}
                    max={5}
                    value={rascunho.nota_tecnica ?? ""}
                    onChange={(e) =>
                      setRascunho((r) => ({ ...r, nota_tecnica: paraNumero(e.target.value) }))
                    }
                  />
                </Campo>
              </GradeDeCampos>

              <Campo id="checkin-obs" rotulo="Observações">
                <Textarea
                  id="checkin-obs"
                  rows={2}
                  value={rascunho.observacoes ?? ""}
                  onChange={(e) =>
                    setRascunho((r) => ({ ...r, observacoes: e.target.value || null }))
                  }
                />
              </Campo>

              <div className="flex items-center justify-between gap-3">
                <MicroMeta>
                  Check-ins feitos: {formatarNumero(registro.checkins_feitos)} de{" "}
                  {formatarNumero(registro.checkins_devidos)} devidos
                </MicroMeta>
                <Button size="sm" onClick={gravarCheckin} disabled={salvarCheckin.isPending}>
                  {salvarCheckin.isPending && (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  )}
                  Gravar check-in de {marco} dias
                </Button>
              </div>
            </div>

            <div className="space-y-3 rounded-[var(--tal-radius-inner)] border border-[var(--tal-hairline)] p-3">
              <div className="flex items-center justify-between gap-2">
                <Sobrancelha>Situação do contratado</Sobrancelha>
                <Pilula tom={desligamento.ativo === false ? "alerta" : "bom"}>
                  {desligamento.ativo === false ? "Desligado" : "Ativo"}
                </Pilula>
              </div>

              <div className="flex items-center justify-between gap-3">
                <label htmlFor="pos-ativo" className="text-[0.8125rem]">
                  Continua na empresa
                </label>
                <Switch
                  id="pos-ativo"
                  checked={desligamento.ativo ?? true}
                  onCheckedChange={(v) =>
                    setDesligamento((d) => ({
                      ...d,
                      ativo: v,
                      data_desligamento: v ? null : d.data_desligamento,
                    }))
                  }
                />
              </div>

              {desligamento.ativo === false && (
                <GradeDeCampos colunas={2}>
                  <Campo id="pos-data" rotulo="Data do desligamento" obrigatorio>
                    <Input
                      id="pos-data"
                      type="date"
                      value={desligamento.data_desligamento ?? ""}
                      onChange={(e) =>
                        setDesligamento((d) => ({
                          ...d,
                          data_desligamento: e.target.value || null,
                        }))
                      }
                    />
                  </Campo>
                  <Campo id="pos-motivo" rotulo="Motivo (lista fechada)">
                    <select
                      id="pos-motivo"
                      className={CLASSE_SELECT}
                      value={desligamento.motivo_desligamento ?? ""}
                      onChange={(e) =>
                        setDesligamento((d) => ({
                          ...d,
                          motivo_desligamento: e.target.value || null,
                        }))
                      }
                    >
                      <option value="">Sem motivo</option>
                      {(motivos ?? []).map((m) => (
                        <option key={m.id} value={m.valor}>
                          {m.valor}
                        </option>
                      ))}
                    </select>
                  </Campo>
                  <Campo id="pos-decisao" rotulo="Quem decidiu">
                    <select
                      id="pos-decisao"
                      className={CLASSE_SELECT}
                      value={desligamento.decidido_por ?? ""}
                      onChange={(e) =>
                        setDesligamento((d) => ({
                          ...d,
                          decidido_por: (e.target.value || null) as TalentosDecididoPor,
                        }))
                      }
                    >
                      <option value="">Não informado</option>
                      {Object.entries(ROTULO_DECISAO).map(([id, rotulo]) => (
                        <option key={id} value={id}>
                          {rotulo}
                        </option>
                      ))}
                    </select>
                  </Campo>
                  <Campo
                    id="pos-pilar"
                    rotulo="Pilar que falhou"
                    dica="Só quando foi erro de seleção"
                  >
                    <select
                      id="pos-pilar"
                      className={CLASSE_SELECT}
                      value={desligamento.pilar_que_falhou ?? ""}
                      onChange={(e) =>
                        setDesligamento((d) => ({
                          ...d,
                          pilar_que_falhou: (e.target.value || null) as TalentosPilar,
                        }))
                      }
                    >
                      <option value="">Não se aplica</option>
                      {Object.entries(ROTULO_PILAR).map(([id, rotulo]) => (
                        <option key={id} value={id}>
                          {rotulo}
                        </option>
                      ))}
                    </select>
                  </Campo>
                  <Campo id="pos-reposicao-data" rotulo="Início do substituto">
                    <Input
                      id="pos-reposicao-data"
                      type="date"
                      value={desligamento.data_reposicao ?? ""}
                      onChange={(e) =>
                        setDesligamento((d) => ({
                          ...d,
                          data_reposicao: e.target.value || null,
                        }))
                      }
                    />
                  </Campo>
                  <div className="flex items-end justify-between gap-2 pb-1">
                    <label htmlFor="pos-erro" className="text-[0.75rem] font-medium">
                      Foi erro de seleção
                    </label>
                    <Switch
                      id="pos-erro"
                      checked={desligamento.erro_de_selecao ?? false}
                      onCheckedChange={(v) =>
                        setDesligamento((d) => ({ ...d, erro_de_selecao: v }))
                      }
                    />
                  </div>
                  <div className="flex items-end justify-between gap-2 pb-1">
                    <label htmlFor="pos-reposicao" className="text-[0.75rem] font-medium">
                      Reposição acionada
                    </label>
                    <Switch
                      id="pos-reposicao"
                      checked={desligamento.reposicao_acionada ?? false}
                      onCheckedChange={(v) =>
                        setDesligamento((d) => ({ ...d, reposicao_acionada: v }))
                      }
                    />
                  </div>
                </GradeDeCampos>
              )}

              <GradeDeCampos colunas={2}>
                <Campo id="pos-satisfacao" rotulo="Satisfação do cliente (0 a 10)">
                  <Input
                    id="pos-satisfacao"
                    type="number"
                    min={0}
                    max={10}
                    step={0.1}
                    value={desligamento.satisfacao_cliente ?? ""}
                    onChange={(e) =>
                      setDesligamento((d) => ({
                        ...d,
                        satisfacao_cliente: paraNumero(e.target.value),
                      }))
                    }
                  />
                </Campo>
                <Campo id="pos-nps" rotulo="Recomendaria a BRL (0 a 10)">
                  <Input
                    id="pos-nps"
                    type="number"
                    min={0}
                    max={10}
                    value={desligamento.nps_cliente ?? ""}
                    onChange={(e) =>
                      setDesligamento((d) => ({ ...d, nps_cliente: paraNumero(e.target.value) }))
                    }
                  />
                </Campo>
              </GradeDeCampos>

              <MicroMeta>
                O desligamento por causa do cliente (vaga mudou, reestruturação) é registrado e
                fica fora da garantia; erro de seleção aponta qual pilar falhou e vira pauta de
                calibração.
              </MicroMeta>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={onFechar}>
            Fechar
          </Button>
          <Button onClick={gravarDesligamento} disabled={salvarRegistro.isPending}>
            {salvarRegistro.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Salvar situação
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
