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
import { SkeletonFields } from "@/components/shared/Skeletons";
import { useFamiliasCargo, useConsultoras } from "@/hooks/talentos/useTalentosCadastros";
import { useSalvarVaga } from "@/hooks/talentos/useVagas";
import {
  PRAZO_ATE_FINALISTAS,
  ROTULO_COMPLEXIDADE,
  ROTULO_STATUS,
  type Complexidade,
  type StatusDaVaga,
} from "@/lib/talentos/prazos";
import {
  GARANTIAS_EM_DIAS,
  ROTULO_ORIGEM_COMERCIAL,
  ROTULO_TIPO_DE_VAGA,
  type OrigemComercial,
  type TipoDeVaga,
} from "@/data/talentos/listas";
import type { TalentosVaga } from "@/integrations/supabase/talentos-types";

interface DialogoDeVagaProps {
  aberto: boolean;
  onFechar: () => void;
  vaga?: TalentosVaga | null;
}

type Formulario = Partial<TalentosVaga>;

const CLASSE_SELECT =
  "h-9 w-full rounded-md border border-[var(--tal-hairline)] bg-white px-3 text-[0.8125rem] text-[var(--tal-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tal-warm)]";

function vazio(): Formulario {
  return {
    tipo: "cliente_externo",
    cliente_nome: "",
    cargo: "",
    complexidade: "simples",
    posicoes: 1,
    status: "briefing",
    cliente_brl: false,
    garantia_dias: 90,
    dias_espera_cliente: 0,
    rodadas: 0,
    custo_direto: 0,
    comissoes: 0,
    imposto: 0,
    nota_nao_discriminacao: false,
  };
}

function paraNumero(valor: string): number | null {
  if (valor.trim() === "") return null;
  const n = Number(valor.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

export function DialogoDeVaga({ aberto, onFechar, vaga }: DialogoDeVagaProps) {
  const { data: familias, isLoading: carregandoFamilias } = useFamiliasCargo();
  const { data: consultoras, isLoading: carregandoConsultoras } = useConsultoras();
  const salvar = useSalvarVaga();
  const [form, setForm] = useState<Formulario>(vazio);

  useEffect(() => {
    if (!aberto) return;
    setForm(vaga ? { ...vaga } : vazio());
  }, [aberto, vaga]);

  useEffect(() => {
    if (form.familia_id || !familias || familias.length === 0) return;
    setForm((f) => ({ ...f, familia_id: familias[0].id }));
  }, [familias, form.familia_id]);

  const carregando = carregandoFamilias || carregandoConsultoras;
  const prazoSugerido = PRAZO_ATE_FINALISTAS[(form.complexidade ?? "simples") as Complexidade];

  const atualizar = (parcial: Formulario) => setForm((f) => ({ ...f, ...parcial }));

  const podeSalvar =
    Boolean(form.cliente_nome?.trim()) &&
    Boolean(form.cargo?.trim()) &&
    Boolean(form.familia_id) &&
    (form.status === "briefing" || form.status === "cancelada" || Boolean(form.data_abertura)) &&
    (form.status !== "fechada" || Boolean(form.data_fechamento)) &&
    (!form.preferencia_sensivel?.trim() || form.nota_nao_discriminacao === true);

  const enviar = async () => {
    await salvar.mutateAsync(form);
    onFechar();
  };

  return (
    <Dialog open={aberto} onOpenChange={(v) => (!v ? onFechar() : undefined)}>
      <DialogContent className="talentos-theme max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{vaga ? `Editar ${vaga.codigo}` : "Nova vaga"}</DialogTitle>
          <DialogDescription>
            As datas são os marcos do funil: prazo, SLA, aging e receita saem delas. Registre no
            dia em que o fato acontece.
          </DialogDescription>
        </DialogHeader>

        {carregando ? (
          <SkeletonFields fields={6} label="Carregando cadastros da vaga" />
        ) : (
          <div className="space-y-5">
            <GradeDeCampos>
              <Campo id="vaga-cliente" rotulo="Cliente" obrigatorio>
                <Input
                  id="vaga-cliente"
                  value={form.cliente_nome ?? ""}
                  onChange={(e) => atualizar({ cliente_nome: e.target.value })}
                />
              </Campo>
              <Campo id="vaga-cargo" rotulo="Cargo" obrigatorio>
                <Input
                  id="vaga-cargo"
                  value={form.cargo ?? ""}
                  onChange={(e) => atualizar({ cargo: e.target.value })}
                />
              </Campo>
              <Campo id="vaga-familia" rotulo="Família de cargo" obrigatorio>
                <select
                  id="vaga-familia"
                  className={CLASSE_SELECT}
                  value={form.familia_id ?? ""}
                  onChange={(e) => atualizar({ familia_id: e.target.value })}
                >
                  {(familias ?? []).map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.nome} ({f.peso_comportamental}/{f.peso_fit_cultural}/{f.peso_tecnica})
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo
                id="vaga-complexidade"
                rotulo="Complexidade"
                dica={`Prazo padrão: ${prazoSugerido} dias até os finalistas`}
              >
                <select
                  id="vaga-complexidade"
                  className={CLASSE_SELECT}
                  value={form.complexidade ?? "simples"}
                  onChange={(e) => atualizar({ complexidade: e.target.value as Complexidade })}
                >
                  {Object.entries(ROTULO_COMPLEXIDADE).map(([id, rotulo]) => (
                    <option key={id} value={id}>
                      {rotulo}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo id="vaga-tipo" rotulo="Tipo">
                <select
                  id="vaga-tipo"
                  className={CLASSE_SELECT}
                  value={form.tipo ?? "cliente_externo"}
                  onChange={(e) => atualizar({ tipo: e.target.value as TipoDeVaga })}
                >
                  {Object.entries(ROTULO_TIPO_DE_VAGA).map(([id, rotulo]) => (
                    <option key={id} value={id}>
                      {rotulo}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo id="vaga-status" rotulo="Status">
                <select
                  id="vaga-status"
                  className={CLASSE_SELECT}
                  value={form.status ?? "briefing"}
                  onChange={(e) => atualizar({ status: e.target.value as StatusDaVaga })}
                >
                  {Object.entries(ROTULO_STATUS).map(([id, rotulo]) => (
                    <option key={id} value={id}>
                      {rotulo}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo id="vaga-consultora" rotulo="Consultora responsável">
                <select
                  id="vaga-consultora"
                  className={CLASSE_SELECT}
                  value={form.consultora_id ?? ""}
                  onChange={(e) => atualizar({ consultora_id: e.target.value || null })}
                >
                  <option value="">Sem consultora</option>
                  {(consultoras ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo id="vaga-prospeccao" rotulo="Quem prospectou">
                <select
                  id="vaga-prospeccao"
                  className={CLASSE_SELECT}
                  value={form.prospectada_por ?? ""}
                  onChange={(e) => atualizar({ prospectada_por: e.target.value || null })}
                >
                  <option value="">Não informado</option>
                  {(consultoras ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo id="vaga-origem" rotulo="Origem comercial">
                <select
                  id="vaga-origem"
                  className={CLASSE_SELECT}
                  value={form.origem_comercial ?? ""}
                  onChange={(e) =>
                    atualizar({ origem_comercial: (e.target.value || null) as OrigemComercial })
                  }
                >
                  <option value="">Não informada</option>
                  {Object.entries(ROTULO_ORIGEM_COMERCIAL).map(([id, rotulo]) => (
                    <option key={id} value={id}>
                      {rotulo}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo id="vaga-posicoes" rotulo="Posições">
                <Input
                  id="vaga-posicoes"
                  type="number"
                  min={1}
                  value={form.posicoes ?? 1}
                  onChange={(e) => atualizar({ posicoes: paraNumero(e.target.value) ?? 1 })}
                />
              </Campo>
            </GradeDeCampos>

            <div className="space-y-3 rounded-[var(--tal-radius-inner)] border border-[var(--tal-hairline)] p-3">
              <p className="text-[0.75rem] font-semibold uppercase tracking-[0.06em] text-[var(--tal-ink-2)]">
                Marcos do funil
              </p>
              <GradeDeCampos colunas={3}>
                <Campo id="vaga-briefing" rotulo="Briefing">
                  <Input
                    id="vaga-briefing"
                    type="date"
                    value={form.data_briefing ?? ""}
                    onChange={(e) => atualizar({ data_briefing: e.target.value || null })}
                  />
                </Campo>
                <Campo id="vaga-relatorio" rotulo="Relatório de abertura">
                  <Input
                    id="vaga-relatorio"
                    type="date"
                    value={form.relatorio_abertura_em ?? ""}
                    onChange={(e) => atualizar({ relatorio_abertura_em: e.target.value || null })}
                  />
                </Campo>
                <Campo
                  id="vaga-abertura"
                  rotulo="Abertura"
                  dica="O prazo começa a contar aqui"
                >
                  <Input
                    id="vaga-abertura"
                    type="date"
                    value={form.data_abertura ?? ""}
                    onChange={(e) => atualizar({ data_abertura: e.target.value || null })}
                  />
                </Campo>
                <Campo id="vaga-envio" rotulo="1º envio de finalistas">
                  <Input
                    id="vaga-envio"
                    type="date"
                    value={form.data_primeiro_envio ?? ""}
                    onChange={(e) => atualizar({ data_primeiro_envio: e.target.value || null })}
                  />
                </Campo>
                <Campo
                  id="vaga-fechamento"
                  rotulo="Fechamento"
                  dica="Dia em que o contratado começa"
                >
                  <Input
                    id="vaga-fechamento"
                    type="date"
                    value={form.data_fechamento ?? ""}
                    onChange={(e) => atualizar({ data_fechamento: e.target.value || null })}
                  />
                </Campo>
                <Campo id="vaga-prevista" rotulo="Fechamento previsto">
                  <Input
                    id="vaga-prevista"
                    type="date"
                    value={form.data_prevista_fechamento ?? ""}
                    onChange={(e) =>
                      atualizar({ data_prevista_fechamento: e.target.value || null })
                    }
                  />
                </Campo>
                <Campo
                  id="vaga-prazo"
                  rotulo="Prazo acordado (dias)"
                  dica={`Vazio usa o padrão da complexidade: ${prazoSugerido}`}
                >
                  <Input
                    id="vaga-prazo"
                    type="number"
                    min={1}
                    value={form.prazo_acordado_dias ?? ""}
                    onChange={(e) =>
                      atualizar({ prazo_acordado_dias: paraNumero(e.target.value) })
                    }
                  />
                </Campo>
                <Campo
                  id="vaga-espera"
                  rotulo="Dias de espera do cliente"
                  dica="Descontados no SLA líquido"
                >
                  <Input
                    id="vaga-espera"
                    type="number"
                    min={0}
                    value={form.dias_espera_cliente ?? 0}
                    onChange={(e) =>
                      atualizar({ dias_espera_cliente: paraNumero(e.target.value) ?? 0 })
                    }
                  />
                </Campo>
                <Campo id="vaga-rodadas" rotulo="Rodadas de envio">
                  <Input
                    id="vaga-rodadas"
                    type="number"
                    min={0}
                    value={form.rodadas ?? 0}
                    onChange={(e) => atualizar({ rodadas: paraNumero(e.target.value) ?? 0 })}
                  />
                </Campo>
              </GradeDeCampos>
            </div>

            <div className="space-y-3 rounded-[var(--tal-radius-inner)] border border-[var(--tal-hairline)] p-3">
              <p className="text-[0.75rem] font-semibold uppercase tracking-[0.06em] text-[var(--tal-ink-2)]">
                Comercial e garantia
              </p>
              <GradeDeCampos colunas={3}>
                <Campo id="vaga-salario" rotulo="Salário da vaga (R$)">
                  <Input
                    id="vaga-salario"
                    type="number"
                    min={0}
                    value={form.salario ?? ""}
                    onChange={(e) => atualizar({ salario: paraNumero(e.target.value) })}
                  />
                </Campo>
                <Campo id="vaga-ticket" rotulo="Ticket (R$)" dica="Piso de R$ 4.000">
                  <Input
                    id="vaga-ticket"
                    type="number"
                    min={0}
                    value={form.ticket ?? ""}
                    onChange={(e) => atualizar({ ticket: paraNumero(e.target.value) })}
                  />
                </Campo>
                <Campo id="vaga-garantia" rotulo="Garantia (dias)">
                  <select
                    id="vaga-garantia"
                    className={CLASSE_SELECT}
                    value={form.garantia_dias ?? ""}
                    onChange={(e) => atualizar({ garantia_dias: paraNumero(e.target.value) })}
                  >
                    <option value="">Sem garantia contratual</option>
                    {GARANTIAS_EM_DIAS.map((d) => (
                      <option key={d} value={d}>
                        {d} dias
                      </option>
                    ))}
                  </select>
                </Campo>
                <Campo id="vaga-taxa-abertura" rotulo="Taxa de abertura (R$)">
                  <Input
                    id="vaga-taxa-abertura"
                    type="number"
                    min={0}
                    value={form.taxa_abertura ?? ""}
                    onChange={(e) => atualizar({ taxa_abertura: paraNumero(e.target.value) })}
                  />
                </Campo>
                <Campo id="vaga-taxa-abertura-data" rotulo="Abertura recebida em">
                  <Input
                    id="vaga-taxa-abertura-data"
                    type="date"
                    value={form.taxa_abertura_recebida_em ?? ""}
                    onChange={(e) =>
                      atualizar({ taxa_abertura_recebida_em: e.target.value || null })
                    }
                  />
                </Campo>
                <Campo id="vaga-taxa-fechamento" rotulo="Taxa de fechamento (R$)">
                  <Input
                    id="vaga-taxa-fechamento"
                    type="number"
                    min={0}
                    value={form.taxa_fechamento ?? ""}
                    onChange={(e) => atualizar({ taxa_fechamento: paraNumero(e.target.value) })}
                  />
                </Campo>
                <Campo id="vaga-taxa-fechamento-data" rotulo="Fechamento recebido em">
                  <Input
                    id="vaga-taxa-fechamento-data"
                    type="date"
                    value={form.taxa_fechamento_recebida_em ?? ""}
                    onChange={(e) =>
                      atualizar({ taxa_fechamento_recebida_em: e.target.value || null })
                    }
                  />
                </Campo>
                <Campo id="vaga-custo" rotulo="Custo direto (R$)">
                  <Input
                    id="vaga-custo"
                    type="number"
                    min={0}
                    value={form.custo_direto ?? 0}
                    onChange={(e) => atualizar({ custo_direto: paraNumero(e.target.value) ?? 0 })}
                  />
                </Campo>
                <Campo id="vaga-comissoes" rotulo="Comissões (R$)">
                  <Input
                    id="vaga-comissoes"
                    type="number"
                    min={0}
                    value={form.comissoes ?? 0}
                    onChange={(e) => atualizar({ comissoes: paraNumero(e.target.value) ?? 0 })}
                  />
                </Campo>
                <Campo id="vaga-imposto" rotulo="Imposto (R$)">
                  <Input
                    id="vaga-imposto"
                    type="number"
                    min={0}
                    value={form.imposto ?? 0}
                    onChange={(e) => atualizar({ imposto: paraNumero(e.target.value) ?? 0 })}
                  />
                </Campo>
                <Campo id="vaga-satisfacao" rotulo="Satisfação do cliente (0 a 10)">
                  <Input
                    id="vaga-satisfacao"
                    type="number"
                    min={0}
                    max={10}
                    step={0.1}
                    value={form.satisfacao_cliente ?? ""}
                    onChange={(e) => atualizar({ satisfacao_cliente: paraNumero(e.target.value) })}
                  />
                </Campo>
                <Campo id="vaga-nps" rotulo="Recomendaria a BRL (0 a 10)">
                  <Input
                    id="vaga-nps"
                    type="number"
                    min={0}
                    max={10}
                    value={form.nota_recomendacao_cliente ?? ""}
                    onChange={(e) =>
                      atualizar({ nota_recomendacao_cliente: paraNumero(e.target.value) })
                    }
                  />
                </Campo>
              </GradeDeCampos>

              <div className="flex items-center justify-between gap-3 pt-1">
                <label
                  htmlFor="vaga-cliente-brl"
                  className="text-[0.8125rem] text-[var(--tal-ink)]"
                >
                  Cliente do ecossistema BRL
                </label>
                <Switch
                  id="vaga-cliente-brl"
                  checked={form.cliente_brl ?? false}
                  onCheckedChange={(v) => atualizar({ cliente_brl: v })}
                />
              </div>
            </div>

            <div className="space-y-3 rounded-[var(--tal-radius-inner)] border border-[var(--tal-hairline)] p-3">
              <p className="text-[0.75rem] font-semibold uppercase tracking-[0.06em] text-[var(--tal-ink-2)]">
                Briefing e salvaguardas
              </p>
              <Campo
                id="vaga-preferencia"
                rotulo="Preferência sensível citada pelo cliente"
                dica="Fica registrada como preferência e não entra no filtro. Exige a nota de não discriminação."
              >
                <Textarea
                  id="vaga-preferencia"
                  rows={2}
                  value={form.preferencia_sensivel ?? ""}
                  onChange={(e) => atualizar({ preferencia_sensivel: e.target.value || null })}
                />
              </Campo>
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="vaga-nota" className="text-[0.8125rem] text-[var(--tal-ink)]">
                  Nota de não discriminação registrada no relatório
                </label>
                <Switch
                  id="vaga-nota"
                  checked={form.nota_nao_discriminacao ?? false}
                  onCheckedChange={(v) => atualizar({ nota_nao_discriminacao: v })}
                />
              </div>
              <Campo id="vaga-observacoes" rotulo="Observações">
                <Textarea
                  id="vaga-observacoes"
                  rows={2}
                  value={form.observacoes ?? ""}
                  onChange={(e) => atualizar({ observacoes: e.target.value || null })}
                />
              </Campo>
            </div>

            {!podeSalvar && (
              <p className="text-[0.75rem] text-[var(--tal-alert)]">
                Cliente, cargo e família são obrigatórios. Fora de briefing a vaga precisa de data
                de abertura; fechada precisa de data de fechamento; preferência sensível só com a
                nota de não discriminação.
              </p>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={onFechar}>
            Cancelar
          </Button>
          <Button onClick={enviar} disabled={!podeSalvar || salvar.isPending}>
            {salvar.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {vaga ? "Salvar alterações" : "Criar vaga"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
