import { useMemo, useState } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  BarraDeProporcao,
  Cartao,
  EstadoVazio,
  FAIXAS_DO_SCORECARD,
  Grade,
  MedidorEmArco,
  MicroMeta,
  Pilula,
  Secao,
  Sobrancelha,
  Tabela,
  TituloDaPagina,
  Valor,
  type ColunaDaTabela,
} from "@/components/talentos/ds";
import { Campo, GradeDeCampos } from "@/components/talentos/CampoDeFormulario";
import { DialogoDeScorecard } from "@/components/talentos/DialogoDeScorecard";
import { SkeletonCards, SkeletonRows } from "@/components/shared/Skeletons";
import { useConsultoras } from "@/hooks/talentos/useTalentosCadastros";
import {
  mesesRecentes,
  primeiroDiaDoMes,
  useScorecards,
} from "@/hooks/talentos/useScorecards";
import {
  ANALISES_POR_CONSULTORA,
  calcularScorecard,
  ENTRADA_VAZIA,
  FAIXAS,
  ITENS_DO_SCORECARD,
  NORMALIZACAO_POR_COMPLEXIDADE,
  RITUAIS_DE_FEEDBACK,
  type EntradaDoScorecard,
} from "@/lib/talentos/scorecard";
import { formatarMes, formatarNumero, partesDeNota } from "@/lib/talentos/formato";
import { ROTULO_TIPO_DE_CONSULTORA, type TipoDeConsultora } from "@/data/talentos/listas";
import type { TalentosScorecardCalculado } from "@/integrations/supabase/talentos-types";

const TOM_DA_FAIXA: Record<string, "bom" | "frio" | "quente" | "alerta"> = {
  good: "bom",
  neutral: "frio",
  warn: "quente",
  bad: "alerta",
};

const EXEMPLO_DO_SIMULADOR: EntradaDoScorecard = {
  fechadas: 3,
  sla: 100,
  prospectadas: 3,
  shortlist: 90,
  rodadas: 1,
  garantia: 0,
  gestor: 4.3,
  satisfacao: 9.5,
  feedback: 70,
  nps: 15,
  processo: 93,
};

const CAMPOS_DO_SIMULADOR: {
  chave: keyof EntradaDoScorecard;
  rotulo: string;
  dica?: string;
  min?: number;
  max?: number;
  passo?: number;
}[] = [
  { chave: "fechadas", rotulo: "Vagas fechadas (pontos)", dica: "Meta 4", min: 0, passo: 0.5 },
  { chave: "sla", rotulo: "SLA de finalistas líquido (%)", min: 0, max: 100 },
  { chave: "prospectadas", rotulo: "Vagas prospectadas", dica: "Meta 4", min: 0 },
  { chave: "shortlist", rotulo: "Aprovação da shortlist (%)", min: 0, max: 100 },
  { chave: "rodadas", rotulo: "Rodadas por vaga fechada", min: 0, passo: 0.1 },
  { chave: "garantia", rotulo: "Garantia acionada (%)", min: 0, max: 100 },
  { chave: "gestor", rotulo: "Gestor aos 90 dias (1 a 5)", min: 1, max: 5, passo: 0.1 },
  { chave: "satisfacao", rotulo: "Satisfação do cliente (0 a 10)", min: 0, max: 10, passo: 0.1 },
  { chave: "feedback", rotulo: "Feedback dado (%)", min: 0, max: 100 },
  { chave: "nps", rotulo: "NPS do candidato", min: -100, max: 100 },
  { chave: "processo", rotulo: "Processo (% médio)", min: 0, max: 100 },
];

function paraNumero(valor: string): number | null {
  if (valor.trim() === "") return null;
  const n = Number(valor.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

export default function TalentosConsultoras() {
  const [mes, setMes] = useState(() => primeiroDiaDoMes());
  const [simulador, setSimulador] = useState<EntradaDoScorecard>(EXEMPLO_DO_SIMULADOR);
  const [emEdicao, setEmEdicao] = useState<{ id: string; nome: string } | null>(null);

  const { data: consultoras, isLoading: carregandoConsultoras } = useConsultoras();
  const { data: scorecards, isLoading: carregandoScorecards } = useScorecards(mes);

  const porConsultora = useMemo(() => {
    const mapa = new Map<string, TalentosScorecardCalculado>();
    for (const s of scorecards ?? []) mapa.set(s.consultora_id, s);
    return mapa;
  }, [scorecards]);

  const resultadoDoSimulador = calcularScorecard(simulador);
  const meses = mesesRecentes(12);

  const colunas: ColunaDaTabela<(typeof ITENS_DO_SCORECARD)[number]>[] = [
    { chave: "bloco", titulo: "Bloco", render: (i) => <span>{i.bloco}</span> },
    {
      chave: "nome",
      titulo: "Indicador",
      larguraMinima: "280px",
      render: (i) => <span className="text-[0.8125rem]">{i.nome}</span>,
    },
    {
      chave: "regua",
      titulo: "Como pontuar (0 a 100)",
      larguraMinima: "260px",
      render: (i) => (
        <span className="text-[0.8125rem] text-[var(--tal-ink-2)]">{i.regua}</span>
      ),
    },
    { chave: "peso", titulo: "Peso", numerica: true, render: (i) => <span>{i.peso}</span> },
  ];

  return (
    <div className="space-y-8">
      <div>
        <Sobrancelha>Avaliação das recrutadoras</Sobrancelha>
        <TituloDaPagina className="mt-1">Consultoras</TituloDaPagina>
        <MicroMeta className="mt-1 max-w-[80ch]">
          A consultora é avaliada pelo que entrega: vagas no prazo, candidatos que o cliente aprova
          e contratados que ficam. Indicador sem dado não entra na nota, e o peso aplicável é a
          soma dos pesos com dado.
        </MicroMeta>
      </div>

      <Secao
        titulo="Scorecard do mês"
        descricao="A nota do mês é informativa; a que conta é a média móvel de 3 meses."
        acoes={
          <select
            aria-label="Mês de referência"
            value={mes}
            onChange={(e) => setMes(e.target.value)}
            className="h-9 rounded-full border border-[var(--tal-pill-line)] bg-transparent px-3 text-[0.75rem]"
          >
            {meses.map((m) => (
              <option key={m} value={m}>
                {formatarMes(m)}
              </option>
            ))}
          </select>
        }
      >
        {carregandoConsultoras || carregandoScorecards ? (
          <SkeletonCards count={3} columns={3} cardClassName="h-56 rounded-[26px]" />
        ) : (consultoras ?? []).length === 0 ? (
          <EstadoVazio
            titulo="Nenhuma consultora cadastrada"
            descricao="Cadastre a equipe em Parâmetros. Parceiras e freelancers entram no mesmo scorecard, sem precisar de conta na plataforma."
          />
        ) : (
          <Grade colunas={3}>
            {(consultoras ?? []).map((consultora) => {
              const scorecard = porConsultora.get(consultora.id);
              const nota = scorecard?.nota_final ?? null;
              const faixa = scorecard?.faixa ?? null;
              return (
                <Cartao key={consultora.id} className="flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[0.9375rem] font-semibold">
                          {consultora.nome}
                        </p>
                        <MicroMeta>
                          {ROTULO_TIPO_DE_CONSULTORA[consultora.tipo as TipoDeConsultora]} · meta{" "}
                          {formatarNumero(consultora.meta_fechadas, 0)} vagas
                        </MicroMeta>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setEmEdicao({ id: consultora.id, nome: consultora.nome })
                        }
                        aria-label={`Editar scorecard de ${consultora.nome}`}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--tal-dark)] text-white transition-transform hover:scale-105"
                      >
                        <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </button>
                    </div>

                    <div className="mt-4 flex items-end justify-between gap-3">
                      <Valor partes={partesDeNota(nota, 0)} tamanho="score" />
                      <MedidorEmArco
                        valor={nota}
                        faixas={FAIXAS_DO_SCORECARD}
                        tamanho={110}
                        rotuloAcessivel={`Nota de ${consultora.nome}: ${nota === null ? "sem dado" : Math.round(nota)} de 100`}
                      />
                    </div>

                    <BarraDeProporcao
                      className="mt-2"
                      valor={nota ?? 0}
                      meta={85}
                      rotuloAcessivel={`Nota contra a faixa de referência de 85`}
                    />

                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      {faixa ? (
                        <Pilula tom={TOM_DA_FAIXA[FAIXAS[faixa].tom]}>
                          {FAIXAS[faixa].rotulo}
                        </Pilula>
                      ) : (
                        <Pilula>sem scorecard neste mês</Pilula>
                      )}
                      {scorecard?.peso_aplicavel != null && (
                        <span className="tal-tabular text-[0.6875rem] text-[var(--tal-ink-2)]">
                          peso aplicável {formatarNumero(scorecard.peso_aplicavel, 0)} de 100
                        </span>
                      )}
                    </div>
                  </div>

                  {scorecard && (
                    <div className="mt-4 space-y-1 border-t border-[var(--tal-hairline)] pt-3">
                      {ITENS_DO_SCORECARD.slice(0, 4).map((item) => {
                        const pontos = scorecard.pontos?.[item.chave];
                        return (
                          <div
                            key={item.chave}
                            className="flex items-baseline justify-between gap-2 text-[0.75rem]"
                          >
                            <span className="truncate text-[var(--tal-ink-2)]">
                              {item.rotuloCurto}
                            </span>
                            <span className="tal-tabular shrink-0">
                              {pontos === undefined ? "sem dado" : formatarNumero(pontos, 0)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Cartao>
              );
            })}
          </Grade>
        )}
      </Secao>

      <Secao
        titulo="Simulador do scorecard"
        descricao="Valores de exemplo preenchidos; altere qualquer campo. Deixe em branco o que ainda não tem dado."
      >
        <div className="grid gap-3 lg:grid-cols-[1fr_320px]">
          <Cartao>
            <GradeDeCampos colunas={3}>
              {CAMPOS_DO_SIMULADOR.map((campo) => (
                <Campo
                  key={String(campo.chave)}
                  id={`sim-${String(campo.chave)}`}
                  rotulo={campo.rotulo}
                  dica={campo.dica}
                >
                  <Input
                    id={`sim-${String(campo.chave)}`}
                    type="number"
                    min={campo.min}
                    max={campo.max}
                    step={campo.passo ?? 1}
                    value={simulador[campo.chave] ?? ""}
                    onChange={(e) =>
                      setSimulador((s) => ({ ...s, [campo.chave]: paraNumero(e.target.value) }))
                    }
                  />
                </Campo>
              ))}
            </GradeDeCampos>
            <div className="mt-3 flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setSimulador(EXEMPLO_DO_SIMULADOR)}
              >
                Restaurar exemplo
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setSimulador(ENTRADA_VAZIA)}>
                Limpar tudo
              </Button>
            </div>
          </Cartao>

          <Cartao className="tal-brilho-quente relative overflow-hidden">
            <div className="relative">
              <Sobrancelha>Nota final da consultora</Sobrancelha>
              <div className="mt-2 flex items-end justify-between gap-3">
                <Valor partes={partesDeNota(resultadoDoSimulador.notaFinal, 0)} tamanho="score" />
                <MedidorEmArco
                  valor={resultadoDoSimulador.notaFinal}
                  faixas={FAIXAS_DO_SCORECARD}
                  tamanho={110}
                  rotuloAcessivel={`Nota simulada: ${
                    resultadoDoSimulador.notaFinal === null
                      ? "sem dado"
                      : Math.round(resultadoDoSimulador.notaFinal)
                  } de 100`}
                />
              </div>
              {resultadoDoSimulador.faixa && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Pilula tom={TOM_DA_FAIXA[FAIXAS[resultadoDoSimulador.faixa].tom]}>
                    {FAIXAS[resultadoDoSimulador.faixa].rotulo}
                  </Pilula>
                  <span className="tal-tabular text-[0.6875rem] text-[var(--tal-ink-2)]">
                    peso aplicável {resultadoDoSimulador.pesoAplicavel} de 100
                  </span>
                </div>
              )}
              <BarraDeProporcao
                className="mt-3"
                valor={resultadoDoSimulador.notaFinal ?? 0}
                meta={85}
                rotuloAcessivel="Nota simulada contra a faixa de referência de 85"
              />
              <div className="mt-4 space-y-1 border-t border-[var(--tal-hairline)] pt-3">
                {resultadoDoSimulador.pontos.map((ponto) => (
                  <div
                    key={ponto.chave}
                    className="flex items-baseline justify-between gap-2 text-[0.75rem]"
                  >
                    <span className="truncate text-[var(--tal-ink-2)]">{ponto.rotuloCurto}</span>
                    <span className="tal-tabular shrink-0">
                      {ponto.pontos === null ? "sem dado" : formatarNumero(ponto.pontos, 0)}
                      <span className="ml-2 text-[0.625rem] text-[var(--tal-ink-2)]">
                        peso {ponto.peso}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
              <MicroMeta className="mt-3">
                Faixas: 85 ou mais referência; 70 a 84 esperado; 55 a 69 atenção; abaixo de 55
                crítico.
              </MicroMeta>
            </div>
          </Cartao>
        </div>
      </Secao>

      <Secao
        titulo="Régua do scorecard mensal"
        descricao="Nota final = soma de (pontuação × peso) ÷ soma dos pesos com dado."
      >
        <Tabela
          rotuloAcessivel="Régua de pontuação do scorecard mensal"
          colunas={colunas}
          linhas={ITENS_DO_SCORECARD}
          chaveDaLinha={(i) => i.chave}
        />
      </Secao>

      <div className="grid gap-4 lg:grid-cols-2">
        <Secao
          titulo="Comparar iguais"
          descricao="Normalização por complexidade: ninguém é punido por pegar as vagas difíceis."
        >
          <Cartao>
            <ul className="space-y-3">
              {NORMALIZACAO_POR_COMPLEXIDADE.map((item) => (
                <li key={item.titulo}>
                  <p className="text-[0.8125rem] font-semibold">{item.titulo}</p>
                  <p className="mt-0.5 text-[0.8125rem] text-[var(--tal-ink-2)]">{item.texto}</p>
                </li>
              ))}
            </ul>
          </Cartao>
        </Secao>

        <Secao
          titulo="O que mais se analisa por consultora"
          descricao="Cada análise responde a uma pergunta; nenhuma delas é lida sozinha."
        >
          <Cartao>
            <ul className="space-y-2.5">
              {ANALISES_POR_CONSULTORA.map((item) => (
                <li
                  key={item.analise}
                  className="border-b border-[var(--tal-hairline)] pb-2.5 last:border-0 last:pb-0"
                >
                  <p className="text-[0.8125rem] font-semibold">{item.analise}</p>
                  <p className="mt-0.5 text-[0.8125rem] text-[var(--tal-ink-2)]">
                    {item.pergunta}
                  </p>
                </li>
              ))}
            </ul>
          </Cartao>
        </Secao>
      </div>

      <Secao
        titulo="Rituais e feedback"
        descricao="Nunca cobrar um indicador isolado; mostrar a tendência de 3 meses; separar causa BRL de causa do cliente; reconhecer qualidade antes de velocidade."
      >
        <Grade colunas={3}>
          {RITUAIS_DE_FEEDBACK.map((ritual) => (
            <Cartao key={ritual.quando}>
              <Sobrancelha>{ritual.quando}</Sobrancelha>
              <p className="mt-2 text-[0.8125rem]">{ritual.texto}</p>
            </Cartao>
          ))}
        </Grade>
        <MicroMeta>
          Parceiras externas e freelancers usam o mesmo scorecard, com SLA, aprovação da shortlist
          e garantia somando 60 de peso.
        </MicroMeta>
      </Secao>

      {emEdicao && (
        <DialogoDeScorecard
          aberto
          consultoraId={emEdicao.id}
          consultoraNome={emEdicao.nome}
          mes={mes}
          scorecard={porConsultora.get(emEdicao.id) ?? null}
          onFechar={() => setEmEdicao(null)}
        />
      )}
    </div>
  );
}
