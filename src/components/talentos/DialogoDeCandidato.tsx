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
import { Pilula } from "@/components/talentos/ds";
import { useSalvarCandidato } from "@/hooks/talentos/useCandidatos";
import { useListas } from "@/hooks/talentos/useTalentosCadastros";
import { calcularAvaliacao, listarPilaresReprovados } from "@/lib/talentos/pilares";
import { formatarNota } from "@/lib/talentos/formato";
import {
  ROTULO_DEVOLUTIVA_DO_CLIENTE,
  ROTULO_ETAPA_DO_CANDIDATO,
  ROTULO_RESULTADO_DA_PROPOSTA,
  ROTULO_RESULTADO_DA_TRIAGEM,
  type DevolutivaDoCliente,
  type EtapaDoCandidato,
  type ResultadoDaProposta,
  type ResultadoDaTriagem,
} from "@/data/talentos/listas";
import type {
  TalentosCandidato,
  TalentosVagaCalculada,
} from "@/integrations/supabase/talentos-types";

interface DialogoDeCandidatoProps {
  aberto: boolean;
  onFechar: () => void;
  vaga: TalentosVagaCalculada;
  candidato?: TalentosCandidato | null;
}

const CLASSE_SELECT =
  "h-9 w-full rounded-md border border-[var(--tal-hairline)] bg-white px-3 text-[0.8125rem] text-[var(--tal-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tal-warm)]";

type Formulario = Partial<TalentosCandidato>;

function vazio(vagaId: string): Formulario {
  return {
    vaga_id: vagaId,
    nome: "",
    etapa: "entrada",
    data_entrada: new Date().toISOString().slice(0, 10),
    eliminatorio_reprovado: false,
    resultado_proposta: "pendente",
    consentimento_lgpd: false,
    no_banco_de_talentos: false,
  };
}

function paraNumero(valor: string): number | null {
  if (valor.trim() === "") return null;
  const n = Number(valor.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

export function DialogoDeCandidato({
  aberto,
  onFechar,
  vaga,
  candidato,
}: DialogoDeCandidatoProps) {
  const salvar = useSalvarCandidato();
  const { data: fontes } = useListas("fonte");
  const { data: motivosReprovacao } = useListas("motivo_reprovacao");
  const { data: motivosRecusa } = useListas("motivo_recusa");
  const [form, setForm] = useState<Formulario>(() => vazio(vaga.id));

  useEffect(() => {
    if (!aberto) return;
    setForm(candidato ? { ...candidato } : vazio(vaga.id));
  }, [aberto, candidato, vaga.id]);

  const atualizar = (parcial: Formulario) => setForm((f) => ({ ...f, ...parcial }));

  const avaliacao = calcularAvaliacao(
    {
      comportamental: form.nota_comportamental ?? null,
      fit_cultural: form.nota_fit_cultural ?? null,
      tecnica: form.nota_tecnica ?? null,
    },
    {
      peso_comportamental: vaga.peso_comportamental,
      peso_fit_cultural: vaga.peso_fit_cultural,
      peso_tecnica: vaga.peso_tecnica,
    },
    { eliminatorioReprovado: form.eliminatorio_reprovado ?? false },
  );

  const temTodasAsNotas =
    form.nota_comportamental != null &&
    form.nota_fit_cultural != null &&
    form.nota_tecnica != null;

  const envioSemNotas = Boolean(form.data_envio) && !temTodasAsNotas;
  const bancoSemConsentimento =
    Boolean(form.no_banco_de_talentos) && !form.consentimento_lgpd;

  const podeSalvar =
    Boolean(form.nome?.trim()) && !envioSemNotas && !bancoSemConsentimento;

  const enviar = async () => {
    await salvar.mutateAsync(form);
    onFechar();
  };

  return (
    <Dialog open={aberto} onOpenChange={(v) => (!v ? onFechar() : undefined)}>
      <DialogContent className="talentos-theme max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {candidato ? `Editar ${candidato.nome}` : "Novo candidato"}
          </DialogTitle>
          <DialogDescription>
            {vaga.codigo} · {vaga.cargo} · {vaga.cliente_nome}. Pesos da família{" "}
            {vaga.familia_nome}: {vaga.peso_comportamental} / {vaga.peso_fit_cultural} /{" "}
            {vaga.peso_tecnica}.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <GradeDeCampos>
            <Campo id="cand-nome" rotulo="Nome" obrigatorio>
              <Input
                id="cand-nome"
                value={form.nome ?? ""}
                onChange={(e) => atualizar({ nome: e.target.value })}
              />
            </Campo>
            <Campo id="cand-fonte" rotulo="Fonte">
              <select
                id="cand-fonte"
                className={CLASSE_SELECT}
                value={form.fonte ?? ""}
                onChange={(e) => atualizar({ fonte: e.target.value || null })}
              >
                <option value="">Não informada</option>
                {(fontes ?? []).map((f) => (
                  <option key={f.id} value={f.valor}>
                    {f.valor}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo id="cand-email" rotulo="E-mail">
              <Input
                id="cand-email"
                type="email"
                value={form.email ?? ""}
                onChange={(e) => atualizar({ email: e.target.value || null })}
              />
            </Campo>
            <Campo id="cand-telefone" rotulo="Telefone">
              <Input
                id="cand-telefone"
                value={form.telefone ?? ""}
                onChange={(e) => atualizar({ telefone: e.target.value || null })}
              />
            </Campo>
            <Campo id="cand-etapa" rotulo="Etapa">
              <select
                id="cand-etapa"
                className={CLASSE_SELECT}
                value={form.etapa ?? "entrada"}
                onChange={(e) => atualizar({ etapa: e.target.value as EtapaDoCandidato })}
              >
                {Object.entries(ROTULO_ETAPA_DO_CANDIDATO).map(([id, rotulo]) => (
                  <option key={id} value={id}>
                    {rotulo}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo id="cand-entrada" rotulo="Data de entrada">
              <Input
                id="cand-entrada"
                type="date"
                value={form.data_entrada ?? ""}
                onChange={(e) => atualizar({ data_entrada: e.target.value || undefined })}
              />
            </Campo>
            <Campo id="cand-pretensao" rotulo="Pretensão">
              <Input
                id="cand-pretensao"
                value={form.pretensao ?? ""}
                onChange={(e) => atualizar({ pretensao: e.target.value || null })}
              />
            </Campo>
            <Campo id="cand-disponibilidade" rotulo="Disponibilidade">
              <Input
                id="cand-disponibilidade"
                value={form.disponibilidade ?? ""}
                onChange={(e) => atualizar({ disponibilidade: e.target.value || null })}
              />
            </Campo>
          </GradeDeCampos>

          <div className="space-y-3 rounded-[var(--tal-radius-inner)] border border-[var(--tal-hairline)] p-3">
            <p className="text-[0.75rem] font-semibold uppercase tracking-[0.06em] text-[var(--tal-ink-2)]">
              Triagem
            </p>
            <GradeDeCampos colunas={3}>
              <Campo id="cand-triagem" rotulo="Data da triagem">
                <Input
                  id="cand-triagem"
                  type="date"
                  value={form.data_triagem ?? ""}
                  onChange={(e) => atualizar({ data_triagem: e.target.value || null })}
                />
              </Campo>
              <Campo id="cand-resultado-triagem" rotulo="Resultado">
                <select
                  id="cand-resultado-triagem"
                  className={CLASSE_SELECT}
                  value={form.resultado_triagem ?? ""}
                  onChange={(e) =>
                    atualizar({
                      resultado_triagem: (e.target.value || null) as ResultadoDaTriagem,
                    })
                  }
                >
                  <option value="">Não triado</option>
                  {Object.entries(ROTULO_RESULTADO_DA_TRIAGEM).map(([id, rotulo]) => (
                    <option key={id} value={id}>
                      {rotulo}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo id="cand-motivo-triagem" rotulo="Motivo (lista fechada)">
                <select
                  id="cand-motivo-triagem"
                  className={CLASSE_SELECT}
                  value={form.motivo_triagem ?? ""}
                  onChange={(e) => atualizar({ motivo_triagem: e.target.value || null })}
                >
                  <option value="">Sem motivo</option>
                  {(motivosReprovacao ?? []).map((m) => (
                    <option key={m.id} value={m.valor}>
                      {m.valor}
                    </option>
                  ))}
                </select>
              </Campo>
            </GradeDeCampos>
          </div>

          <div className="space-y-3 rounded-[var(--tal-radius-inner)] border border-[var(--tal-hairline)] p-3">
            <p className="text-[0.75rem] font-semibold uppercase tracking-[0.06em] text-[var(--tal-ink-2)]">
              Avaliação nos três pilares
            </p>
            <p className="tal-micro text-[var(--tal-ink-2)]">
              1 evidências contrárias · 2 evidência fraca ou genérica · 3 atende, com um exemplo
              concreto · 4 acima do exigido, com resultados · 5 referência. Abaixo de 3 em qualquer
              pilar o candidato não é apresentado.
            </p>
            <GradeDeCampos colunas={3}>
              <Campo id="cand-comp" rotulo={`Comportamental (peso ${vaga.peso_comportamental})`}>
                <Input
                  id="cand-comp"
                  type="number"
                  min={1}
                  max={5}
                  step={1}
                  value={form.nota_comportamental ?? ""}
                  onChange={(e) => atualizar({ nota_comportamental: paraNumero(e.target.value) })}
                />
              </Campo>
              <Campo id="cand-fit" rotulo={`Fit cultural (peso ${vaga.peso_fit_cultural})`}>
                <Input
                  id="cand-fit"
                  type="number"
                  min={1}
                  max={5}
                  step={1}
                  value={form.nota_fit_cultural ?? ""}
                  onChange={(e) => atualizar({ nota_fit_cultural: paraNumero(e.target.value) })}
                />
              </Campo>
              <Campo id="cand-tec" rotulo={`Técnica (peso ${vaga.peso_tecnica})`}>
                <Input
                  id="cand-tec"
                  type="number"
                  min={1}
                  max={5}
                  step={1}
                  value={form.nota_tecnica ?? ""}
                  onChange={(e) => atualizar({ nota_tecnica: paraNumero(e.target.value) })}
                />
              </Campo>
              <Campo id="cand-entrevista" rotulo="Entrevista">
                <Input
                  id="cand-entrevista"
                  type="date"
                  value={form.data_entrevista ?? ""}
                  onChange={(e) => atualizar({ data_entrevista: e.target.value || null })}
                />
              </Campo>
              <Campo id="cand-testes" rotulo="Testes concluídos em">
                <Input
                  id="cand-testes"
                  type="date"
                  value={form.testes_concluidos_em ?? ""}
                  onChange={(e) => atualizar({ testes_concluidos_em: e.target.value || null })}
                />
              </Campo>
              <Campo id="cand-avaliado" rotulo="Avaliação registrada em">
                <Input
                  id="cand-avaliado"
                  type="date"
                  value={form.avaliado_em ?? ""}
                  onChange={(e) => atualizar({ avaliado_em: e.target.value || null })}
                />
              </Campo>
              <Campo
                id="cand-segundo"
                rotulo="Segundo avaliador"
                dica="Divergência acima de 1 ponto é discutida antes do envio"
              >
                <Input
                  id="cand-segundo"
                  value={form.segundo_avaliador ?? ""}
                  onChange={(e) => atualizar({ segundo_avaliador: e.target.value || null })}
                />
              </Campo>
            </GradeDeCampos>

            <div className="flex items-center justify-between gap-3">
              <label htmlFor="cand-elim" className="text-[0.8125rem]">
                Requisito eliminatório não atendido
              </label>
              <Switch
                id="cand-elim"
                checked={form.eliminatorio_reprovado ?? false}
                onCheckedChange={(v) => atualizar({ eliminatorio_reprovado: v })}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-[var(--tal-hairline)] pt-3">
              {avaliacao.completa || avaliacao.recomendacao === "eliminado" ? (
                <>
                  <Pilula
                    tom={
                      avaliacao.tom === "good"
                        ? "bom"
                        : avaliacao.tom === "warn"
                          ? "quente"
                          : avaliacao.tom === "bad"
                            ? "alerta"
                            : "frio"
                    }
                  >
                    {avaliacao.rotulo}
                  </Pilula>
                  {avaliacao.notaFinal !== null && (
                    <span className="tal-tabular text-[0.8125rem]">
                      Nota final {formatarNota(avaliacao.notaFinal)} · aderência{" "}
                      {Math.round((avaliacao.aderencia ?? 0) * 100)}%
                    </span>
                  )}
                  {avaliacao.pilaresReprovados.length > 0 && (
                    <span className="text-[0.75rem] text-[var(--tal-ink-2)]">
                      reprovado em {listarPilaresReprovados(avaliacao.pilaresReprovados)}
                    </span>
                  )}
                </>
              ) : (
                <span className="text-[0.75rem] text-[var(--tal-ink-2)]">
                  Informe as três notas para ver a nota final e a recomendação.
                </span>
              )}
            </div>
          </div>

          <div className="space-y-3 rounded-[var(--tal-radius-inner)] border border-[var(--tal-hairline)] p-3">
            <p className="text-[0.75rem] font-semibold uppercase tracking-[0.06em] text-[var(--tal-ink-2)]">
              Envio, devolutiva e proposta
            </p>
            <GradeDeCampos colunas={3}>
              <Campo id="cand-envio" rotulo="Enviado ao cliente em">
                <Input
                  id="cand-envio"
                  type="date"
                  value={form.data_envio ?? ""}
                  onChange={(e) => atualizar({ data_envio: e.target.value || null })}
                />
              </Campo>
              <Campo id="cand-rodada" rotulo="Rodada">
                <Input
                  id="cand-rodada"
                  type="number"
                  min={1}
                  value={form.rodada ?? ""}
                  onChange={(e) => atualizar({ rodada: paraNumero(e.target.value) })}
                />
              </Campo>
              <Campo id="cand-entrevista-cliente" rotulo="Entrevista com o cliente">
                <Input
                  id="cand-entrevista-cliente"
                  type="date"
                  value={form.data_entrevista_cliente ?? ""}
                  onChange={(e) =>
                    atualizar({ data_entrevista_cliente: e.target.value || null })
                  }
                />
              </Campo>
              <Campo id="cand-devolutiva" rotulo="Devolutiva do cliente">
                <select
                  id="cand-devolutiva"
                  className={CLASSE_SELECT}
                  value={form.devolutiva_cliente ?? ""}
                  onChange={(e) =>
                    atualizar({
                      devolutiva_cliente: (e.target.value || null) as DevolutivaDoCliente,
                    })
                  }
                >
                  <option value="">Sem devolutiva</option>
                  {Object.entries(ROTULO_DEVOLUTIVA_DO_CLIENTE).map(([id, rotulo]) => (
                    <option key={id} value={id}>
                      {rotulo}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo id="cand-data-devolutiva" rotulo="Data da devolutiva">
                <Input
                  id="cand-data-devolutiva"
                  type="date"
                  value={form.data_devolutiva ?? ""}
                  onChange={(e) => atualizar({ data_devolutiva: e.target.value || null })}
                />
              </Campo>
              <Campo id="cand-motivo-devolutiva" rotulo="Motivo da devolutiva">
                <select
                  id="cand-motivo-devolutiva"
                  className={CLASSE_SELECT}
                  value={form.motivo_devolutiva ?? ""}
                  onChange={(e) => atualizar({ motivo_devolutiva: e.target.value || null })}
                >
                  <option value="">Sem motivo</option>
                  {(motivosReprovacao ?? []).map((m) => (
                    <option key={m.id} value={m.valor}>
                      {m.valor}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo id="cand-proposta" rotulo="Proposta em">
                <Input
                  id="cand-proposta"
                  type="date"
                  value={form.data_proposta ?? ""}
                  onChange={(e) => atualizar({ data_proposta: e.target.value || null })}
                />
              </Campo>
              <Campo id="cand-resultado-proposta" rotulo="Resultado da proposta">
                <select
                  id="cand-resultado-proposta"
                  className={CLASSE_SELECT}
                  value={form.resultado_proposta ?? "pendente"}
                  onChange={(e) =>
                    atualizar({ resultado_proposta: e.target.value as ResultadoDaProposta })
                  }
                >
                  {Object.entries(ROTULO_RESULTADO_DA_PROPOSTA).map(([id, rotulo]) => (
                    <option key={id} value={id}>
                      {rotulo}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo id="cand-motivo-recusa" rotulo="Motivo da recusa">
                <select
                  id="cand-motivo-recusa"
                  className={CLASSE_SELECT}
                  value={form.motivo_recusa ?? ""}
                  onChange={(e) => atualizar({ motivo_recusa: e.target.value || null })}
                >
                  <option value="">Sem motivo</option>
                  {(motivosRecusa ?? []).map((m) => (
                    <option key={m.id} value={m.valor}>
                      {m.valor}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo id="cand-inicio" rotulo="Início">
                <Input
                  id="cand-inicio"
                  type="date"
                  value={form.data_inicio ?? ""}
                  onChange={(e) => atualizar({ data_inicio: e.target.value || null })}
                />
              </Campo>
            </GradeDeCampos>
          </div>

          <div className="space-y-3 rounded-[var(--tal-radius-inner)] border border-[var(--tal-hairline)] p-3">
            <p className="text-[0.75rem] font-semibold uppercase tracking-[0.06em] text-[var(--tal-ink-2)]">
              Experiência do candidato e LGPD
            </p>
            <GradeDeCampos colunas={3}>
              <Campo id="cand-feedback" rotulo="Feedback dado em">
                <Input
                  id="cand-feedback"
                  type="date"
                  value={form.feedback_dado_em ?? ""}
                  onChange={(e) => atualizar({ feedback_dado_em: e.target.value || null })}
                />
              </Campo>
              <Campo id="cand-nps" rotulo="NPS do candidato (0 a 10)">
                <Input
                  id="cand-nps"
                  type="number"
                  min={0}
                  max={10}
                  value={form.nps_candidato ?? ""}
                  onChange={(e) => atualizar({ nps_candidato: paraNumero(e.target.value) })}
                />
              </Campo>
              <Campo id="cand-indicado" rotulo="Indicado por">
                <Input
                  id="cand-indicado"
                  value={form.indicado_por ?? ""}
                  onChange={(e) => atualizar({ indicado_por: e.target.value || null })}
                />
              </Campo>
            </GradeDeCampos>
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="cand-lgpd" className="text-[0.8125rem]">
                Consentimento LGPD registrado
              </label>
              <Switch
                id="cand-lgpd"
                checked={form.consentimento_lgpd ?? false}
                onCheckedChange={(v) => atualizar({ consentimento_lgpd: v })}
              />
            </div>
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="cand-banco" className="text-[0.8125rem]">
                Manter no banco de talentos
              </label>
              <Switch
                id="cand-banco"
                checked={form.no_banco_de_talentos ?? false}
                onCheckedChange={(v) => atualizar({ no_banco_de_talentos: v })}
              />
            </div>
            <Campo id="cand-observacoes" rotulo="Observações">
              <Textarea
                id="cand-observacoes"
                rows={2}
                value={form.observacoes ?? ""}
                onChange={(e) => atualizar({ observacoes: e.target.value || null })}
              />
            </Campo>
          </div>

          {envioSemNotas && (
            <p className="text-[0.75rem] text-[var(--tal-alert)]">
              Todo candidato enviado tem nota nos três pilares. Sem nota, não há envio.
            </p>
          )}
          {bancoSemConsentimento && (
            <p className="text-[0.75rem] text-[var(--tal-alert)]">
              O banco de talentos só guarda quem registrou consentimento.
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={onFechar}>
            Cancelar
          </Button>
          <Button onClick={enviar} disabled={!podeSalvar || salvar.isPending}>
            {salvar.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {candidato ? "Salvar alterações" : "Adicionar candidato"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
