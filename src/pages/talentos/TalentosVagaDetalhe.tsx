import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Pencil, Plus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  BarraDeProporcao,
  Cartao,
  EstadoVazio,
  Grade,
  LinhaDeDado,
  MicroMeta,
  Pilula,
  Secao,
  Sobrancelha,
  Tabela,
  TituloDaPagina,
  Valor,
  type ColunaDaTabela,
} from "@/components/talentos/ds";
import { DialogoDeVaga } from "@/components/talentos/DialogoDeVaga";
import { DialogoDeCandidato } from "@/components/talentos/DialogoDeCandidato";
import { SkeletonCards, SkeletonLines, SkeletonRows } from "@/components/shared/Skeletons";
import { useVaga } from "@/hooks/talentos/useVagas";
import { useCandidatos } from "@/hooks/talentos/useCandidatos";
import { ETAPAS_FUNIL } from "@/data/talentos/funil";
import {
  ROTULO_COMPLEXIDADE,
  ROTULO_SEMAFORO,
  ROTULO_STATUS,
  META_TIME_TO_FILL,
  type Complexidade,
  type Semaforo,
  type StatusDaVaga,
} from "@/lib/talentos/prazos";
import {
  formatarData,
  formatarMoeda,
  formatarDias,
  formatarMoedaCompacta,
  formatarNota,
  formatarNumero,
  partesDeContagem,
  partesDeDias,
} from "@/lib/talentos/formato";
import { ROTULO_ETAPA_DO_CANDIDATO, type EtapaDoCandidato } from "@/data/talentos/listas";
import type {
  TalentosCandidato,
  TalentosCandidatoCalculado,
} from "@/integrations/supabase/talentos-types";

const TOM_DO_SEMAFORO: Record<Semaforo, "bom" | "quente" | "alerta"> = {
  verde: "bom",
  amarelo: "quente",
  vermelho: "alerta",
};

const TOM_DA_RECOMENDACAO: Record<string, "bom" | "frio" | "quente" | "alerta"> = {
  forte: "bom",
  recomendado: "frio",
  com_ressalvas: "quente",
  nao_apresentar: "alerta",
  eliminado: "alerta",
};

const ROTULO_DA_RECOMENDACAO: Record<string, string> = {
  forte: "Forte recomendação",
  recomendado: "Recomendado",
  com_ressalvas: "Com ressalvas",
  nao_apresentar: "Não apresentar",
  eliminado: "Eliminatório",
};

export default function TalentosVagaDetalhe() {
  const { vagaId } = useParams<{ vagaId: string }>();
  const navigate = useNavigate();
  const { data: vaga, isLoading } = useVaga(vagaId);
  const { data: candidatos, isLoading: carregandoCandidatos } = useCandidatos({
    vagaId,
  });
  const [etapaAberta, setEtapaAberta] = useState(0);
  const [editando, setEditando] = useState(false);
  const [candidatoEmEdicao, setCandidatoEmEdicao] = useState<TalentosCandidato | null>(null);
  const [dialogoDeCandidato, setDialogoDeCandidato] = useState(false);

  const marcos = useMemo(() => {
    if (!vaga) return {} as Record<string, string | null>;
    return {
      briefing: vaga.data_briefing,
      abertura: vaga.data_abertura,
      triagem: null,
      avaliacao: null,
      envio: vaga.data_primeiro_envio,
      contratacao: vaga.data_fechamento,
      garantia: null,
    } as Record<string, string | null>;
  }, [vaga]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <SkeletonLines lines={2} className="max-w-md" label="Carregando a vaga" />
        <SkeletonCards count={4} columns={4} cardClassName="h-28 rounded-[26px]" />
        <SkeletonCards count={2} columns={2} cardClassName="h-48 rounded-[26px]" />
      </div>
    );
  }

  if (!vaga) {
    return (
      <EstadoVazio
        titulo="Vaga não encontrada"
        descricao="Ela pode ter sido excluída ou você não tem acesso a ela."
        acao={
          <Button variant="ghost" onClick={() => navigate("/talentos/vagas")}>
            Voltar para a lista
          </Button>
        }
      />
    );
  }

  const etapa = ETAPAS_FUNIL[etapaAberta];
  const prazoDeReferencia =
    vaga.data_primeiro_envio !== null
      ? META_TIME_TO_FILL[vaga.complexidade as Complexidade]
      : vaga.prazo_efetivo;

  const colunas: ColunaDaTabela<TalentosCandidatoCalculado>[] = [
    {
      chave: "nome",
      titulo: "Candidato",
      larguraMinima: "200px",
      render: (c) => (
        <div className="min-w-0">
          <p className="truncate font-medium">{c.nome}</p>
          <p className="truncate text-[0.75rem] text-[var(--tal-ink-2)]">
            {c.fonte ?? "fonte não informada"} · entrou {formatarData(c.data_entrada)}
          </p>
        </div>
      ),
    },
    {
      chave: "etapa",
      titulo: "Etapa",
      render: (c) => (
        <Pilula tom={c.etapa === "contratado" ? "bom" : "neutro"}>
          {ROTULO_ETAPA_DO_CANDIDATO[c.etapa as EtapaDoCandidato]}
        </Pilula>
      ),
    },
    {
      chave: "notas",
      titulo: "C / F / T",
      numerica: true,
      render: (c) =>
        c.nota_comportamental === null ? (
          <span className="text-[var(--tal-ink-2)]">sem nota</span>
        ) : (
          <span>
            {c.nota_comportamental} / {c.nota_fit_cultural} / {c.nota_tecnica}
          </span>
        ),
    },
    {
      chave: "nota_final",
      titulo: "Nota final",
      numerica: true,
      render: (c) => (
        <div>
          <span className="font-medium">{formatarNota(c.nota_final)}</span>
          {c.recomendacao && (
            <p className="tal-micro text-[var(--tal-ink-2)]">
              {ROTULO_DA_RECOMENDACAO[c.recomendacao] ?? c.recomendacao}
            </p>
          )}
        </div>
      ),
    },
    {
      chave: "resultado",
      titulo: "Resultado",
      render: (c) => (
        <div className="space-y-1">
          {c.recomendacao && (
            <Pilula tom={TOM_DA_RECOMENDACAO[c.recomendacao] ?? "neutro"}>
              {ROTULO_DA_RECOMENDACAO[c.recomendacao] ?? c.recomendacao}
            </Pilula>
          )}
          <p className="tal-micro text-[var(--tal-ink-2)]">
            {c.feedback_dado_em ? `feedback ${formatarData(c.feedback_dado_em)}` : "sem feedback"}
          </p>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/talentos/vagas"
          className="inline-flex items-center gap-1.5 text-[0.8125rem] text-[var(--tal-ink-2)] hover:text-[var(--tal-ink)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Vagas
        </Link>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <Sobrancelha>
            {vaga.codigo} · {vaga.cliente_nome}
            {vaga.cliente_brl && " · cliente BRL"}
          </Sobrancelha>
          <TituloDaPagina className="mt-1">{vaga.cargo}</TituloDaPagina>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <Pilula tom={vaga.status === "fechada" ? "bom" : "escuro"}>
              {ROTULO_STATUS[vaga.status as StatusDaVaga]}
            </Pilula>
            {vaga.semaforo && (
              <Pilula tom={TOM_DO_SEMAFORO[vaga.semaforo as Semaforo]}>
                {ROTULO_SEMAFORO[vaga.semaforo as Semaforo]}
              </Pilula>
            )}
            <Pilula>{ROTULO_COMPLEXIDADE[vaga.complexidade as Complexidade]}</Pilula>
            <Pilula>{vaga.familia_nome}</Pilula>
            <Pilula>{vaga.consultora_nome ?? "sem consultora"}</Pilula>
            {vaga.garantia_dias && <Pilula>garantia {vaga.garantia_dias} dias</Pilula>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setEditando(true)}>
            <Pencil className="mr-1.5 h-4 w-4" />
            Editar vaga
          </Button>
          <Button
            onClick={() => {
              setCandidatoEmEdicao(null);
              setDialogoDeCandidato(true);
            }}
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Novo candidato
          </Button>
        </div>
      </div>

      <Grade colunas={4}>
        <Cartao>
          <Sobrancelha>Dias em aberto</Sobrancelha>
          <Valor partes={partesDeDias(vaga.dias_em_aberto)} className="mt-2 block" />
          <BarraDeProporcao
            className="mt-2"
            valor={
              prazoDeReferencia > 0
                ? ((vaga.dias_em_aberto ?? 0) / prazoDeReferencia) * 100
                : 0
            }
            meta={100}
            rotuloAcessivel={`Dias em aberto contra o prazo de ${prazoDeReferencia} dias`}
          />
          <MicroMeta className="mt-1.5">Prazo de referência: {prazoDeReferencia} dias</MicroMeta>
        </Cartao>
        <Cartao>
          <Sobrancelha>Prazo até finalistas</Sobrancelha>
          <Valor partes={partesDeDias(vaga.prazo_ate_finalistas)} className="mt-2 block" />
          <MicroMeta className="mt-1.5">
            {vaga.sla_cumprido === null
              ? "sem primeiro envio"
              : vaga.sla_cumprido
                ? `SLA cumprido · prazo ${vaga.prazo_efetivo} dias`
                : `SLA estourado · prazo ${vaga.prazo_efetivo} dias`}
            {vaga.sla_liquido_cumprido !== null &&
              ` · líquido ${vaga.sla_liquido_cumprido ? "cumprido" : "estourado"}`}
          </MicroMeta>
        </Cartao>
        <Cartao>
          <Sobrancelha>Time-to-fill</Sobrancelha>
          <Valor partes={partesDeDias(vaga.time_to_fill)} className="mt-2 block" />
          <MicroMeta className="mt-1.5">
            Tempo da BRL: {formatarDias(vaga.tempo_brl)} · espera do cliente{" "}
            {vaga.dias_espera_cliente}
          </MicroMeta>
        </Cartao>
        <Cartao>
          <Sobrancelha>Margem</Sobrancelha>
          <Valor
            partes={{
              prefixo: "R$ ",
              inteiro: formatarNumero(Number(vaga.margem ?? 0), 0),
              fracao: "",
              sufixo: "",
            }}
            className="mt-2 block"
          />
          <MicroMeta className="mt-1.5">
            Ticket {formatarMoedaCompacta(vaga.ticket)} · {vaga.rodadas} rodada
            {vaga.rodadas === 1 ? "" : "s"}
          </MicroMeta>
        </Cartao>
      </Grade>

      <Secao
        titulo="Funil em seis etapas"
        descricao="Clique na etapa para ver o que acontece, que dado nasce ali, quem registra e quais indicadores ela alimenta."
      >
        <div className="tal-rolagem-horizontal flex gap-1.5 overflow-x-auto pb-1">
          {ETAPAS_FUNIL.map((passo, i) => {
            const ativo = i === etapaAberta;
            const marco = marcos[passo.id];
            return (
              <button
                key={passo.id}
                type="button"
                role="tab"
                aria-selected={ativo}
                onClick={() => setEtapaAberta(i)}
                className={
                  ativo
                    ? "flex shrink-0 items-center gap-2 rounded-full bg-[var(--tal-dark)] px-3.5 py-2 text-[0.75rem] font-medium text-white"
                    : "flex shrink-0 items-center gap-2 rounded-full border border-[var(--tal-pill-line)] px-3.5 py-2 text-[0.75rem] font-medium text-[var(--tal-ink)] hover:bg-black/[0.04]"
                }
              >
                <span
                  className={
                    ativo
                      ? "flex h-5 w-5 items-center justify-center rounded-full bg-white/15 text-[0.625rem]"
                      : "flex h-5 w-5 items-center justify-center rounded-full border border-[var(--tal-hairline)] text-[0.625rem]"
                  }
                >
                  {passo.marcador}
                </span>
                <span className="whitespace-nowrap">{passo.titulo}</span>
                {marco && (
                  <span className="tal-tabular whitespace-nowrap opacity-70">
                    {formatarData(marco)}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="grid gap-3 lg:grid-cols-2">
          <Cartao>
            <Sobrancelha>
              {etapa.marcador === "G" ? "Pós-contratação" : `Etapa ${etapa.marcador}`}
            </Sobrancelha>
            <h3 className="mt-1 text-[0.9375rem] font-semibold">{etapa.titulo}</h3>
            <p className="mt-2 text-[0.8125rem] leading-relaxed text-[var(--tal-ink)]">
              {etapa.objetivo}
            </p>
            {etapa.retorno && (
              <p className="mt-3 rounded-[var(--tal-radius-inner)] border-l-2 border-[var(--tal-alert)] bg-[var(--tal-alert)]/[0.06] px-3 py-2 text-[0.8125rem]">
                <strong className="font-semibold">Retorno:</strong> {etapa.retorno}
              </p>
            )}
          </Cartao>
          <Cartao superficie="frio">
            <Sobrancelha className="text-white/65">Dado que nasce aqui</Sobrancelha>
            <ul className="mt-2 space-y-1.5 text-[0.8125rem] text-white/90">
              {etapa.dados.map((dado) => (
                <li key={dado} className="flex gap-2">
                  <span aria-hidden="true" className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-white/60" />
                  {dado}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[0.75rem] text-white/75">
              <strong className="font-semibold">Quem registra:</strong> {etapa.registra}
            </p>
            <Sobrancelha className="mt-4 text-white/65">Indicadores que alimenta</Sobrancelha>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {etapa.indicadores.map((indicador) => (
                <span
                  key={indicador}
                  className="rounded-full border border-white/25 px-2.5 py-0.5 text-[0.6875rem] text-white/85"
                >
                  {indicador}
                </span>
              ))}
            </div>
          </Cartao>
        </div>
      </Secao>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <Secao
          titulo="Candidatos da vaga"
          descricao="Todo candidato enviado tem nota nos três pilares e parecer escrito."
        >
          {carregandoCandidatos ? (
            <Cartao>
              <SkeletonRows rows={4} rowClassName="h-14" label="Carregando candidatos" />
            </Cartao>
          ) : (candidatos ?? []).length === 0 ? (
            <EstadoVazio
              titulo="Nenhum candidato nesta vaga"
              descricao="O dado nasce na etapa: registre a entrada e a fonte de cada candidato no dia em que ele entra."
              acao={
                <Button
                  onClick={() => {
                    setCandidatoEmEdicao(null);
                    setDialogoDeCandidato(true);
                  }}
                >
                  <Plus className="mr-1.5 h-4 w-4" />
                  Novo candidato
                </Button>
              }
            />
          ) : (
            <Tabela
              rotuloAcessivel="Candidatos da vaga com notas nos três pilares"
              colunas={colunas}
              linhas={candidatos ?? []}
              chaveDaLinha={(c) => c.id}
              onLinhaClick={(c) => navigate(`/talentos/candidatos/${c.id}`)}
            />
          )}
        </Secao>

        <div className="space-y-3">
          <Cartao>
            <Sobrancelha>Funil desta vaga</Sobrancelha>
            <div className="mt-3">
              <LinhaDeDado rotulo="Captados">{formatarNumero(vaga.candidatos_total)}</LinhaDeDado>
              <LinhaDeDado rotulo="Aprovados nos 3 pilares">
                {formatarNumero(vaga.aprovados_tres_pilares)}
              </LinhaDeDado>
              <LinhaDeDado rotulo="Enviados ao cliente">
                {formatarNumero(vaga.enviados)}
              </LinhaDeDado>
              <LinhaDeDado rotulo="Rodadas">{vaga.rodadas}</LinhaDeDado>
            </div>
            <MicroMeta className="mt-3">
              Rodada padrão da BRL: 2 a 3 finalistas. Duas ou mais rodadas apontam perfil mal lido
              no briefing ou vaga que mudou.
            </MicroMeta>
          </Cartao>

          <Cartao>
            <Sobrancelha>Marcos e comercial</Sobrancelha>
            <div className="mt-3">
              <LinhaDeDado rotulo="Briefing">{formatarData(vaga.data_briefing)}</LinhaDeDado>
              <LinhaDeDado rotulo="Relatório de abertura">
                {formatarData(vaga.relatorio_abertura_em)}
              </LinhaDeDado>
              <LinhaDeDado rotulo="Abertura">{formatarData(vaga.data_abertura)}</LinhaDeDado>
              <LinhaDeDado rotulo="1º envio">
                {formatarData(vaga.data_primeiro_envio)}
              </LinhaDeDado>
              <LinhaDeDado rotulo="Fechamento">
                {formatarData(vaga.data_fechamento)}
              </LinhaDeDado>
              <LinhaDeDado rotulo="Ticket">{formatarMoeda(vaga.ticket)}</LinhaDeDado>
              <LinhaDeDado rotulo="Satisfação do cliente">
                {vaga.satisfacao_cliente === null
                  ? "–"
                  : formatarNumero(vaga.satisfacao_cliente, 1)}
              </LinhaDeDado>
            </div>
          </Cartao>

          {vaga.preferencia_sensivel && (
            <Cartao>
              <Sobrancelha>Preferência registrada</Sobrancelha>
              <p className="mt-2 text-[0.8125rem]">{vaga.preferencia_sensivel}</p>
              <MicroMeta className="mt-2">
                Fica como preferência e não entra no filtro.{" "}
                {vaga.nota_nao_discriminacao
                  ? "Nota de não discriminação registrada no relatório de abertura."
                  : "Falta a nota de não discriminação."}
              </MicroMeta>
            </Cartao>
          )}

          <Cartao>
            <Sobrancelha>Equipe</Sobrancelha>
            <div className="mt-2 flex items-center gap-2 text-[0.8125rem]">
              <Users className="h-4 w-4 text-[var(--tal-ink-2)]" strokeWidth={1.5} />
              {vaga.consultora_nome ?? "Sem consultora responsável"}
            </div>
            <MicroMeta className="mt-1">
              Prospecção: {vaga.prospectada_por_nome ?? "não informada"}
            </MicroMeta>
          </Cartao>
        </div>
      </div>

      <DialogoDeVaga aberto={editando} vaga={vaga} onFechar={() => setEditando(false)} />
      <DialogoDeCandidato
        aberto={dialogoDeCandidato}
        vaga={vaga}
        candidato={candidatoEmEdicao}
        onFechar={() => {
          setDialogoDeCandidato(false);
          setCandidatoEmEdicao(null);
        }}
      />
    </div>
  );
}
