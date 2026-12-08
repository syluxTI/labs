import { useState } from "react";
import { Link } from "react-router-dom";
import {
  AlarmClock,
  BadgeCheck,
  CalendarClock,
  CircleDollarSign,
  Handshake,
  ShieldCheck,
  Timer,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  BarrasMinimas,
  BarraDeProporcao,
  Carrossel,
  Cartao,
  CartaoDeMetrica,
  CartaoDoCarrossel,
  CurvaComPicos,
  EscalaDePontos,
  EstadoVazio,
  FiltroEmPilulas,
  FAIXAS_DO_SCORECARD,
  GraficoHistorico,
  Grade,
  MatrizDePontos,
  MedidorEmArco,
  MicroMeta,
  PainelEscuro,
  Pilula,
  RotuloDoCartao,
  Secao,
  Sobrancelha,
  TituloDaPagina,
  Valor,
} from "@/components/talentos/ds";
import { usePainel, JANELAS, type JanelaDoPainel } from "@/hooks/talentos/usePainel";
import {
  formatarMoedaCompacta,
  formatarNumero,
  formatarPercentual,
  partesDeContagem,
  partesDeDias,
  partesDeMoeda,
  partesDeNota,
  partesDePercentual,
} from "@/lib/talentos/formato";
import { ROTULO_COMPLEXIDADE, type Complexidade } from "@/lib/talentos/prazos";
import { SkeletonCards, SkeletonLines, SkeletonRows } from "@/components/shared/Skeletons";
import type { TalentosPainel } from "@/integrations/supabase/talentos-types";

const MESES_CURTOS = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

function rotuloDoMes(iso: string): string {
  const [, mes] = iso.split("-");
  return MESES_CURTOS[Number(mes) - 1] ?? iso;
}

interface Fator {
  chave: string;
  icone: typeof Timer;
  rotulo: string;
  valor: ReturnType<typeof partesDeContagem>;
  meta: string;
  distanciaDaMeta: number;
  alerta?: boolean;
  micro: React.ReactNode;
  to: string;
}

function montarFatores(painel: TalentosPainel): Fator[] {
  const slaPorComplexidade = painel.prazo.por_complexidade
    .map((p) => p.sla ?? 0)
    .filter((v) => v > 0);
  const medianasPorComplexidade = painel.prazo.por_complexidade.map((p) => p.mediana ?? 0);
  const propostas = painel.funil.find((f) => f.etapa === "Propostas feitas")?.valor ?? 0;
  const aceitas = painel.funil.find((f) => f.etapa === "Propostas aceitas")?.valor ?? 0;

  const sla = painel.prazo.sla_liquido;
  const mediana = painel.prazo.mediana_ate_finalistas;
  const shortlist = painel.conversao.aprovacao_shortlist;
  const aceite = painel.conversao.aceite_de_proposta;
  const retencao = painel.qualidade.retencao_na_garantia;
  const atrasadas = painel.vagas.em_atraso_hoje;

  return [
    {
      chave: "sla",
      icone: Timer,
      rotulo: "SLA de finalistas (líquido)",
      valor: partesDePercentual(sla, 0),
      meta: "Meta 95% · o indicador de entrega número um",
      distanciaDaMeta: sla === null ? 0 : (95 - sla) / 95,
      alerta: sla !== null && sla < 90,
      micro: (
        <BarrasMinimas
          serie={slaPorComplexidade.length > 0 ? slaPorComplexidade : [0]}
          rotuloAcessivel="SLA cumprido por complexidade"
        />
      ),
      to: "/talentos/vagas",
    },
    {
      chave: "prazo",
      icone: CalendarClock,
      rotulo: "Mediana até finalistas",
      valor: partesDeDias(mediana),
      meta:
        painel.prazo.p80_ate_finalistas !== null
          ? `Percentil 80: ${formatarNumero(painel.prazo.p80_ate_finalistas)} dias`
          : "15 dias em simples, 30 em complexa",
      distanciaDaMeta: mediana === null ? 0 : (mediana - 15) / 30,
      micro: (
        <CurvaComPicos
          serie={medianasPorComplexidade.length > 1 ? medianasPorComplexidade : [0, 0]}
          rotuloAcessivel="Mediana do prazo por complexidade"
        />
      ),
      to: "/talentos/vagas",
    },
    {
      chave: "shortlist",
      icone: BadgeCheck,
      rotulo: "Aprovação da shortlist",
      valor: partesDePercentual(shortlist, 0),
      meta: "Meta 70% · acurácia do perfil lido no briefing",
      distanciaDaMeta: shortlist === null ? 0 : (70 - shortlist) / 70,
      alerta: shortlist !== null && shortlist < 50,
      micro: (
        <EscalaDePontos
          valor={shortlist}
          rotuloAcessivel="Aprovação da shortlist pelo cliente"
        />
      ),
      to: "/talentos/candidatos",
    },
    {
      chave: "aceite",
      icone: Handshake,
      rotulo: "Aceite de proposta",
      valor: partesDePercentual(aceite, 0),
      meta: `Meta 85% · ${formatarNumero(aceitas)} de ${formatarNumero(propostas)} propostas`,
      distanciaDaMeta: aceite === null ? 0 : (85 - aceite) / 85,
      micro: (
        <MatrizDePontos
          total={Math.max(propostas, 1)}
          ativos={aceitas}
          rotuloAcessivel="Propostas aceitas sobre propostas feitas"
        />
      ),
      to: "/talentos/candidatos",
    },
    {
      chave: "retencao",
      icone: ShieldCheck,
      rotulo: "Retenção na garantia",
      valor: partesDePercentual(retencao, 0),
      meta: `Meta 90% · 12 meses móveis · ${formatarNumero(painel.qualidade.garantias_concluidas)} garantias vencidas`,
      distanciaDaMeta: retencao === null ? 0 : (90 - retencao) / 90,
      alerta: retencao !== null && retencao < 90,
      micro: (
        <EscalaDePontos valor={retencao} rotuloAcessivel="Retenção ao fim da garantia" />
      ),
      to: "/talentos/garantia",
    },
    {
      chave: "atraso",
      icone: AlarmClock,
      rotulo: "Vagas em atraso hoje",
      valor: partesDeContagem(atrasadas),
      meta: `Meta 0 · ${formatarNumero(painel.vagas.em_alerta_hoje)} em alerta · ${formatarNumero(painel.vagas.em_andamento)} em andamento`,
      distanciaDaMeta: painel.vagas.em_andamento > 0 ? atrasadas / painel.vagas.em_andamento : 0,
      alerta: atrasadas > 0,
      micro: (
        <MatrizDePontos
          total={Math.max(painel.vagas.em_andamento, 1)}
          ativos={atrasadas}
          rotuloAcessivel="Vagas em atraso sobre vagas em andamento"
        />
      ),
      to: "/talentos/vagas",
    },
  ];
}

function descreverFalhaDoPainel(erro: unknown): string {
  const codigo =
    typeof erro === "object" && erro !== null && "code" in erro
      ? String((erro as { code?: unknown }).code ?? "")
      : "";
  const mensagem = erro instanceof Error ? erro.message : "";

  if (codigo === "PGRST106" || /invalid schema/i.test(mensagem)) {
    return "O schema talentos existe no banco mas não está exposto na API. Em produção, marque-o em Settings › API › Exposed schemas; no ambiente local, acrescente-o a [api].schemas do config.toml e reinicie a stack.";
  }
  if (codigo === "PGRST202" || /function .*painel/i.test(mensagem)) {
    return "A migration do Talentos ainda não rodou neste banco: a função talentos.painel não existe.";
  }
  if (codigo === "42501" || /permission denied/i.test(mensagem)) {
    return "Seu usuário não tem acesso ao Talentos. O produto é interno: só admin, diretoria, consultor e CS entram.";
  }
  return mensagem
    ? `O painel da operação é calculado no banco e a consulta falhou: ${mensagem}`
    : "O painel da operação é calculado no banco. Recarregue a página; se persistir, verifique o acesso ao produto.";
}

function EsqueletoDaVisaoGeral() {
  return (
    <div className="space-y-8">
      <div className="grid gap-4 lg:grid-cols-12">
        <Cartao className="lg:col-span-4">
          <SkeletonLines lines={2} className="max-w-[12rem]" label="Carregando o painel" />
          <div className="mt-6">
            <SkeletonRows rows={2} rowClassName="h-16" />
          </div>
        </Cartao>
        <SkeletonCards
          count={6}
          cardClassName="h-[168px] rounded-[26px]"
          className="lg:col-span-8 grid-cols-2 lg:grid-cols-3"
          label="Carregando indicadores"
        />
      </div>
      <SkeletonCards count={2} columns={2} cardClassName="h-56 rounded-[26px]" />
    </div>
  );
}

export default function TalentosVisaoGeral() {
  const [janela, setJanela] = useState<JanelaDoPainel>("3m");
  const { data: painel, isLoading, isError, error } = usePainel(janela);

  if (isLoading) return <EsqueletoDaVisaoGeral />;

  if (isError || !painel) {
    return (
      <EstadoVazio
        titulo="Não foi possível carregar o painel"
        descricao={descreverFalhaDoPainel(error)}
      />
    );
  }

  const fatores = montarFatores(painel);
  const maiorImpacto = fatores.reduce((pior, atual) =>
    atual.distanciaDaMeta > pior.distanciaDaMeta ? atual : pior,
  );

  const score = painel.qualidade.indice_de_qualidade;
  const funilMaximo = Math.max(1, painel.funil[0]?.valor ?? 1);
  const avaliados = painel.conversao.reprovacao_por_pilar.avaliados;

  return (
    <div className="space-y-8">
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-4">
          <Cartao className="tal-brilho-quente relative overflow-hidden">
            <div className="relative">
              <Sobrancelha>Operação de R&amp;S</Sobrancelha>
              <TituloDaPagina className="mt-1">
                Índice de qualidade da contratação
              </TituloDaPagina>
              <FiltroEmPilulas<JanelaDoPainel>
                className="mt-3"
                rotulo="Janela de leitura"
                valor={janela}
                onChange={setJanela}
                opcoes={JANELAS.map((j) => ({ id: j.id, rotulo: j.rotulo }))}
              />

              <div className="mt-5 flex items-end justify-between gap-4">
                <div>
                  <Valor partes={partesDeNota(score, 0)} tamanho="score" />
                  <MicroMeta className="mt-1">
                    Garantia, nota do gestor e satisfação do cliente em um número só. Meta 85.
                  </MicroMeta>
                </div>
                <MedidorEmArco
                  valor={score}
                  faixas={FAIXAS_DO_SCORECARD}
                  rotuloAcessivel={`Índice de qualidade da contratação: ${score === null ? "sem dado" : Math.round(score)} de 100`}
                />
              </div>

              <div className="mt-5 space-y-2">
                <BarraDeProporcao
                  valor={score ?? 0}
                  meta={85}
                  rotuloAcessivel="Índice de qualidade contra a meta de 85"
                />
                <div className="flex flex-wrap gap-1.5">
                  <Pilula tom="quente">
                    Gestor aos 90 dias{" "}
                    {painel.qualidade.avaliacao_gestor_90 === null
                      ? "sem dado"
                      : formatarNumero(painel.qualidade.avaliacao_gestor_90, 1)}
                  </Pilula>
                  <Pilula tom="frio">
                    Satisfação{" "}
                    {painel.qualidade.satisfacao_cliente === null
                      ? "sem dado"
                      : formatarNumero(painel.qualidade.satisfacao_cliente, 1)}
                  </Pilula>
                  <Pilula tom={painel.qualidade.garantia_acionada ? "alerta" : "bom"}>
                    Garantia acionada {formatarPercentual(painel.qualidade.garantia_acionada)}
                  </Pilula>
                </div>
              </div>
            </div>
          </Cartao>

          <Grade colunas={2}>
            <CartaoDeMetrica
              icone={CircleDollarSign}
              rotulo="Receita fechada no período"
              valor={partesDeMoeda(painel.financeiro.receita_fechada)}
              meta={`Ticket médio ${formatarMoedaCompacta(painel.financeiro.ticket_medio)} · ${formatarNumero(painel.vagas.fechadas_no_periodo)} vagas`}
              microGrafico={
                <CurvaComPicos
                  serie={painel.meses.map((m) => m.fechadas)}
                  rotuloAcessivel="Vagas fechadas por mês"
                />
              }
              to="/talentos/vagas"
            />
            <CartaoDeMetrica
              icone={TrendingUp}
              rotulo="Pipeline ponderado"
              valor={partesDeMoeda(painel.financeiro.pipeline_ponderado)}
              meta={`${formatarNumero(painel.financeiro.pipeline_vagas, 1)} vagas equivalentes · a receber ${formatarMoedaCompacta(painel.financeiro.receita_a_receber)}`}
              microGrafico={
                <MatrizDePontos
                  total={Math.max(painel.vagas.em_andamento, 1)}
                  ativos={Math.round(painel.financeiro.pipeline_vagas)}
                  rotuloAcessivel="Vagas equivalentes no pipeline ponderado"
                />
              }
              to="/talentos/vagas"
            />
          </Grade>
        </div>

        <Grade colunas={3} className="lg:col-span-8 lg:content-start">
          {fatores.map((fator) => (
            <CartaoDeMetrica
              key={fator.chave}
              icone={fator.icone}
              rotulo={fator.rotulo}
              valor={fator.valor}
              meta={fator.meta}
              alerta={fator.alerta}
              destaque={fator.chave === maiorImpacto.chave}
              microGrafico={fator.micro}
              to={fator.to}
            />
          ))}
        </Grade>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Secao
          titulo="Funil consolidado"
          descricao="Candidatos que entraram no período, por etapa, com a conversão sobre a etapa anterior."
        >
          <Cartao>
            <div className="space-y-2.5">
              {painel.funil.map((etapa, i) => {
                const anterior = painel.funil[i - 1]?.valor;
                const conversao =
                  anterior && anterior > 0 ? Math.round((etapa.valor / anterior) * 100) : null;
                return (
                  <div key={etapa.etapa} className="grid grid-cols-[1fr_auto] items-center gap-3">
                    <div className="min-w-0">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-[0.8125rem]">{etapa.etapa}</span>
                        <span className="tal-tabular text-[0.8125rem] font-medium">
                          {formatarNumero(etapa.valor)}
                          {conversao !== null && (
                            <span className="ml-1.5 text-[0.6875rem] font-normal text-[var(--tal-ink-2)]">
                              {conversao}%
                            </span>
                          )}
                        </span>
                      </div>
                      <BarraDeProporcao
                        className="mt-1"
                        valor={(etapa.valor / funilMaximo) * 100}
                        rotuloAcessivel={`${etapa.etapa}: ${etapa.valor}`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <MicroMeta className="mt-4">
              Com menos de 10 casos, leia a contagem e não o percentual.{" "}
              {painel.conversao.candidatos_por_contratacao !== null &&
                `Candidatos por contratação: ${formatarNumero(painel.conversao.candidatos_por_contratacao, 1)}.`}
            </MicroMeta>
          </Cartao>
        </Secao>

        <Secao
          titulo="Onde o processo corta"
          descricao="Reprovação por pilar entre os avaliados com nota nos três, e o prazo por complexidade."
        >
          <Cartao>
            <RotuloDoCartao className="text-[var(--tal-ink-2)]">
              Reprovação por pilar
            </RotuloDoCartao>
            <div className="mt-3 space-y-2.5">
              {(
                [
                  ["Comportamental", painel.conversao.reprovacao_por_pilar.comportamental],
                  ["Fit cultural", painel.conversao.reprovacao_por_pilar.fit_cultural],
                  ["Técnica", painel.conversao.reprovacao_por_pilar.tecnica],
                ] as const
              ).map(([nome, valor]) => (
                <div key={nome}>
                  <div className="flex items-baseline justify-between gap-2 text-[0.8125rem]">
                    <span>{nome}</span>
                    <span className="tal-tabular font-medium">
                      {formatarNumero(valor)}
                      {avaliados > 0 && (
                        <span className="ml-1.5 text-[0.6875rem] font-normal text-[var(--tal-ink-2)]">
                          {Math.round((valor / avaliados) * 100)}%
                        </span>
                      )}
                    </span>
                  </div>
                  <BarraDeProporcao
                    className="mt-1"
                    valor={avaliados > 0 ? (valor / avaliados) * 100 : 0}
                    meta={50}
                    rotuloAcessivel={`${nome}: ${valor} de ${avaliados} avaliados`}
                  />
                </div>
              ))}
            </div>
            <MicroMeta className="mt-3">
              A marca é o limite de 50%: nenhum pilar deve cortar mais que isso. Fit cultural alto
              aponta briefing de cultura fraco ou captação errada.
            </MicroMeta>

            <div className="mt-5 border-t border-[var(--tal-hairline)] pt-4">
              <RotuloDoCartao className="text-[var(--tal-ink-2)]">
                Prazo até finalistas por complexidade
              </RotuloDoCartao>
              {painel.prazo.por_complexidade.length === 0 ? (
                <MicroMeta className="mt-2">
                  Nenhuma vaga com primeiro envio no período.
                </MicroMeta>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {painel.prazo.por_complexidade.map((linha) => (
                    <div key={linha.complexidade}>
                      <div className="flex items-baseline justify-between gap-2 text-[0.8125rem]">
                        <span>
                          {ROTULO_COMPLEXIDADE[linha.complexidade as Complexidade] ??
                            linha.complexidade}
                        </span>
                        <span className="tal-tabular font-medium">
                          {formatarNumero(linha.mediana)} dias
                          <span className="ml-1.5 text-[0.6875rem] font-normal text-[var(--tal-ink-2)]">
                            meta {linha.meta} · SLA {formatarPercentual(linha.sla)}
                          </span>
                        </span>
                      </div>
                      <BarraDeProporcao
                        className="mt-1"
                        valor={((linha.mediana ?? 0) / 60) * 100}
                        meta={(linha.meta / 60) * 100}
                        rotuloAcessivel={`${linha.complexidade}: mediana ${linha.mediana} dias contra meta de ${linha.meta}`}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Cartao>
        </Secao>
      </div>

      <PainelEscuro className="-mx-5 md:-mx-8">
        <div className="mx-auto grid w-full max-w-[1320px] gap-8 lg:grid-cols-2">
          <GraficoHistorico
            titulo="Entrada e saída de vagas"
            descricao="Contagem por mês de abertura e por mês de fechamento (início do contratado)."
            nomePrimeira="abertas"
            nomeSegunda="fechadas"
            pontos={painel.meses.map((m) => ({
              rotulo: rotuloDoMes(m.mes),
              primeira: m.abertas,
              segunda: m.fechadas,
            }))}
          />

          <Carrossel
            titulo="Vagas em atraso hoje"
            descricao="Dias em aberto acima do prazo de referência. Depois do primeiro envio o prazo passa a ser a meta de time-to-fill."
          >
            {painel.atrasadas.length === 0 ? (
              <div className="rounded-[var(--tal-radius-card)] border border-white/12 bg-white/[0.04] px-4 py-5 text-[0.8125rem] text-white/70">
                Nenhuma vaga vencida agora. A meta deste indicador é zero.
              </div>
            ) : (
              painel.atrasadas.map((vaga) => (
                <CartaoDoCarrossel
                  key={vaga.id}
                  cabecalho={`${vaga.codigo} · +${vaga.dias - vaga.prazo} dias`}
                  titulo={vaga.cargo}
                  gradiente="quente"
                >
                  <p className="text-white/80">{vaga.cliente}</p>
                  <p className="mt-1">{vaga.consultora ?? "Sem consultora"}</p>
                  <p className="tal-tabular mt-2 text-white/60">
                    {vaga.dias} dias em aberto · prazo {vaga.prazo}
                  </p>
                  <Link
                    to={`/talentos/vagas/${vaga.id}`}
                    className="mt-3 inline-flex items-center gap-1 text-[0.75rem] font-medium text-white underline underline-offset-4"
                  >
                    Abrir vaga
                  </Link>
                </CartaoDoCarrossel>
              ))
            )}
          </Carrossel>

          <div className="lg:col-span-2">
            <Sobrancelha className="text-white/55">Equipe no período</Sobrancelha>
            {painel.equipe.length === 0 ? (
              <p className="mt-3 text-[0.8125rem] text-white/60">
                Nenhuma consultora cadastrada. Cadastre a equipe em Parâmetros.
              </p>
            ) : (
              <div className="tal-rolagem-horizontal mt-4 flex gap-3 overflow-x-auto pb-1">
                {painel.equipe.map((pessoa) => (
                  <article
                    key={pessoa.consultora_id}
                    className="w-[216px] shrink-0 rounded-[var(--tal-radius-card)] border border-white/12 bg-white/[0.04] p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="flex h-9 w-9 items-center justify-center rounded-full border border-white/25">
                        <Users className="h-4 w-4" strokeWidth={1.5} />
                      </span>
                      {pessoa.atrasadas > 0 && (
                        <span className="rounded-full bg-[var(--tal-alert)]/20 px-2 py-0.5 text-[0.625rem] text-[#ffb59b]">
                          {pessoa.atrasadas} em atraso
                        </span>
                      )}
                    </div>
                    <p className="mt-4 text-[0.8125rem] font-medium text-white">
                      {pessoa.consultora}
                    </p>
                    <p className="tal-tabular mt-1 text-[0.6875rem] text-white/60">
                      {formatarNumero(pessoa.fechadas)} fechadas · {formatarNumero(pessoa.pontos, 1)} pontos
                    </p>
                    <p className="tal-tabular text-[0.6875rem] text-white/60">
                      Carteira {formatarNumero(pessoa.carteira_pontos, 1)} pontos · SLA{" "}
                      {formatarPercentual(pessoa.sla)}
                    </p>
                    <BarraDeProporcao
                      className="mt-3"
                      invertido
                      valor={(pessoa.carteira_pontos / 10) * 100}
                      meta={60}
                      rotuloAcessivel={`Carteira de ${pessoa.consultora}: ${pessoa.carteira_pontos} pontos contra a faixa saudável de 6 a 10`}
                    />
                  </article>
                ))}
              </div>
            )}
          </div>
        </div>
      </PainelEscuro>
    </div>
  );
}
