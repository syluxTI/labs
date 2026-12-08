import { useState } from "react";
import {
  Cartao,
  Grade,
  MicroMeta,
  Pilula,
  Secao,
  Sobrancelha,
  Tabela,
  TituloDaPagina,
  type ColunaDaTabela,
} from "@/components/talentos/ds";
import {
  ESCALA_ANCORADA,
  FAMILIAS_PADRAO,
  PILARES,
  REGRA_DE_DECISAO,
  SALVAGUARDAS,
} from "@/data/talentos/metodologia";
import {
  ETAPAS_FUNIL,
  PERGUNTAS_DO_PROJETO,
  PUBLICOS,
  REGRAS_DE_REGISTRO,
  TABELAS_DE_REGISTRO,
} from "@/data/talentos/funil";
import {
  ARMADILHAS_ESTATISTICAS,
  MATRIZ_DE_PORTE,
  PORTES,
} from "@/data/talentos/porte";
import {
  CRUZAMENTOS,
  DONOS_DO_DADO,
  FASES_DE_IMPLANTACAO,
  ONDE_SE_APLICA,
  PAINEIS,
  RITUAIS_DE_LEITURA,
} from "@/data/talentos/governanca";
import { useFamiliasCargo } from "@/hooks/talentos/useTalentosCadastros";
import { SkeletonRows } from "@/components/shared/Skeletons";

export default function TalentosMetodo() {
  const [etapaAberta, setEtapaAberta] = useState(0);
  const { data: familias, isLoading: carregandoFamilias } = useFamiliasCargo(false);
  const etapa = ETAPAS_FUNIL[etapaAberta];

  const colunasDaEscala: ColunaDaTabela<(typeof ESCALA_ANCORADA)[number]>[] = [
    {
      chave: "nota",
      titulo: "Nota",
      numerica: true,
      render: (l) => <span className="font-semibold">{l.nota}</span>,
    },
    {
      chave: "comportamental",
      titulo: "Comportamental",
      larguraMinima: "220px",
      render: (l) => <span>{l.comportamental}</span>,
    },
    {
      chave: "fit",
      titulo: "Fit cultural",
      larguraMinima: "220px",
      render: (l) => <span>{l.fit_cultural}</span>,
    },
    {
      chave: "tecnica",
      titulo: "Técnica",
      larguraMinima: "220px",
      render: (l) => <span>{l.tecnica}</span>,
    },
  ];

  const colunasDoPorte: ColunaDaTabela<(typeof MATRIZ_DE_PORTE)[number]>[] = [
    {
      chave: "dimensao",
      titulo: "Dimensão",
      larguraMinima: "160px",
      render: (l) => <span className="font-semibold">{l.dimensao}</span>,
    },
    {
      chave: "pequeno",
      titulo: "Pequeno (1 a 2)",
      larguraMinima: "220px",
      render: (l) => <span className="text-[var(--tal-ink-2)]">{l.pequeno}</span>,
    },
    {
      chave: "medio",
      titulo: "Médio (3 a 10)",
      larguraMinima: "240px",
      render: (l) => <span className="text-[var(--tal-ink-2)]">{l.medio}</span>,
    },
    {
      chave: "grande",
      titulo: "Grande (10+)",
      larguraMinima: "260px",
      render: (l) => <span className="text-[var(--tal-ink-2)]">{l.grande}</span>,
    },
  ];

  const colunasDosDonos: ColunaDaTabela<(typeof DONOS_DO_DADO)[number]>[] = [
    {
      chave: "dado",
      titulo: "Dado",
      larguraMinima: "240px",
      render: (l) => <span className="font-medium">{l.dado}</span>,
    },
    { chave: "dono", titulo: "Dono", larguraMinima: "180px", render: (l) => <span>{l.dono}</span> },
    {
      chave: "regra",
      titulo: "Regra",
      larguraMinima: "300px",
      render: (l) => <span className="text-[var(--tal-ink-2)]">{l.regra}</span>,
    },
  ];

  const colunasDosCruzamentos: ColunaDaTabela<(typeof CRUZAMENTOS)[number]>[] = [
    {
      chave: "cruzamento",
      titulo: "Cruzamento",
      larguraMinima: "280px",
      render: (l) => <span className="font-medium">{l.cruzamento}</span>,
    },
    {
      chave: "aprende",
      titulo: "O que se aprende",
      larguraMinima: "320px",
      render: (l) => <span className="text-[var(--tal-ink-2)]">{l.aprende}</span>,
    },
  ];

  const colunasDosPublicos: ColunaDaTabela<(typeof PUBLICOS)[number]>[] = [
    {
      chave: "publico",
      titulo: "Público",
      larguraMinima: "200px",
      render: (l) => <span className="font-medium">{l.publico}</span>,
    },
    {
      chave: "le",
      titulo: "O que lê",
      larguraMinima: "320px",
      render: (l) => <span className="text-[var(--tal-ink-2)]">{l.le}</span>,
    },
    { chave: "cadencia", titulo: "Cadência", render: (l) => <span>{l.cadencia}</span> },
  ];

  return (
    <div className="space-y-8">
      <div>
        <Sobrancelha>O método em uma página</Sobrancelha>
        <TituloDaPagina className="mt-1">
          Cada vaga, candidato e consultora gera dados que respondem a quatro perguntas
        </TituloDaPagina>
        <MicroMeta className="mt-1 max-w-[82ch]">
          O recrutamento da BRL é uma operação medida: o dado nasce na etapa, no dia em que ela
          acontece, e alimenta os indicadores, o scorecard das consultoras e a decisão sobre cada
          candidato.
        </MicroMeta>
      </div>

      <Grade colunas={4}>
        {PERGUNTAS_DO_PROJETO.map((item) => (
          <Cartao key={item.pergunta}>
            <h3 className="text-[0.875rem] font-semibold">{item.pergunta}</h3>
            <p className="mt-1.5 text-[0.8125rem] text-[var(--tal-ink-2)]">{item.texto}</p>
          </Cartao>
        ))}
      </Grade>

      <Secao titulo="Onde se aplica">
        <Grade colunas={3}>
          {ONDE_SE_APLICA.map((item) => (
            <Cartao key={item.titulo}>
              <h3 className="text-[0.875rem] font-semibold">{item.titulo}</h3>
              <p className="mt-1.5 text-[0.8125rem] text-[var(--tal-ink-2)]">{item.texto}</p>
            </Cartao>
          ))}
        </Grade>
      </Secao>

      <Secao
        titulo="Seis etapas, uma data em cada uma"
        descricao="Só chega ao cliente quem passa nos três pilares. Clique na etapa para ver o dado que nasce ali."
      >
        <div className="tal-rolagem-horizontal flex gap-1.5 overflow-x-auto pb-1">
          {ETAPAS_FUNIL.map((passo, i) => {
            const ativo = i === etapaAberta;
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
                    : "flex shrink-0 items-center gap-2 rounded-full border border-[var(--tal-pill-line)] px-3.5 py-2 text-[0.75rem] font-medium hover:bg-black/[0.04]"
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
            <p className="mt-2 text-[0.8125rem] leading-relaxed">{etapa.objetivo}</p>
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
                  <span
                    aria-hidden="true"
                    className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-white/60"
                  />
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

      <div className="grid gap-4 lg:grid-cols-2">
        <Secao
          titulo="O que se registra"
          descricao="Uma linha por evento, em quatro conjuntos de dado."
        >
          <div className="space-y-3">
            {TABELAS_DE_REGISTRO.map((tabela) => (
              <Cartao key={tabela.titulo}>
                <h3 className="text-[0.875rem] font-semibold">{tabela.titulo}</h3>
                <p className="mt-1.5 text-[0.8125rem] text-[var(--tal-ink-2)]">
                  {tabela.descricao}
                </p>
              </Cartao>
            ))}
          </div>
        </Secao>

        <Secao titulo="Regras de registro">
          <Cartao>
            <ol className="space-y-2.5">
              {REGRAS_DE_REGISTRO.map((regra, i) => (
                <li key={regra} className="flex gap-3 text-[0.8125rem]">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[var(--tal-hairline)] text-[0.625rem] font-semibold">
                    {i + 1}
                  </span>
                  {regra}
                </li>
              ))}
            </ol>
          </Cartao>
        </Secao>
      </div>

      <Secao
        titulo="Três pilares"
        descricao="Três notas independentes de 1 a 5. Os pesos por família servem para ordenar os aprovados e escrever o parecer, nunca para compensar um pilar fraco com outro forte."
      >
        <Grade colunas={3}>
          {PILARES.map((pilar) => (
            <Cartao key={pilar.id}>
              <Sobrancelha>Pilar {pilar.ordem}</Sobrancelha>
              <h3 className="mt-1 text-[0.9375rem] font-semibold">{pilar.nome}</h3>
              <p className="mt-2 text-[0.8125rem]">{pilar.avalia}</p>
              <p className="mt-2 text-[0.75rem] text-[var(--tal-ink-2)]">
                <strong className="font-semibold">Instrumentos:</strong> {pilar.instrumentos}
              </p>
            </Cartao>
          ))}
        </Grade>

        <Tabela
          rotuloAcessivel="Escala ancorada de 1 a 5, igual para os três pilares"
          colunas={colunasDaEscala}
          linhas={ESCALA_ANCORADA}
          chaveDaLinha={(l) => String(l.nota)}
        />

        <Cartao>
          <Sobrancelha>Pesos por família de cargo</Sobrancelha>
          <MicroMeta className="mt-1">
            Os pesos em uso são os cadastrados em Parâmetros; o padrão do método está entre
            parênteses.
          </MicroMeta>
          {carregandoFamilias ? (
            <SkeletonRows rows={5} rowClassName="h-10" className="mt-3" label="Carregando pesos" />
          ) : (
            <div className="mt-3 space-y-2">
              {(familias ?? []).map((familia) => {
                const padrao = FAMILIAS_PADRAO.find((f) => f.slug === familia.slug);
                const igual =
                  padrao &&
                  padrao.peso_comportamental === familia.peso_comportamental &&
                  padrao.peso_fit_cultural === familia.peso_fit_cultural &&
                  padrao.peso_tecnica === familia.peso_tecnica;
                return (
                  <div
                    key={familia.id}
                    className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--tal-hairline)] pb-2 last:border-0 last:pb-0"
                  >
                    <span className="text-[0.8125rem] font-medium">
                      {familia.nome}
                      {!familia.ativa && (
                        <span className="ml-2 text-[0.6875rem] text-[var(--tal-ink-2)]">
                          inativa
                        </span>
                      )}
                    </span>
                    <span className="tal-tabular text-[0.8125rem]">
                      {familia.peso_comportamental} / {familia.peso_fit_cultural} /{" "}
                      {familia.peso_tecnica}
                      {padrao && !igual && (
                        <span className="ml-2 text-[0.6875rem] text-[var(--tal-ink-2)]">
                          padrão {padrao.peso_comportamental} / {padrao.peso_fit_cultural} /{" "}
                          {padrao.peso_tecnica}
                        </span>
                      )}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </Cartao>

        <div className="grid gap-3 lg:grid-cols-2">
          <Cartao>
            <Sobrancelha>Regra de decisão</Sobrancelha>
            <ol className="mt-3 space-y-2.5">
              {REGRA_DE_DECISAO.map((regra, i) => (
                <li key={regra} className="flex gap-3 text-[0.8125rem]">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[var(--tal-hairline)] text-[0.625rem] font-semibold">
                    {i + 1}
                  </span>
                  {regra}
                </li>
              ))}
            </ol>
          </Cartao>
          <Cartao>
            <Sobrancelha>Salvaguardas</Sobrancelha>
            <ul className="mt-3 space-y-2.5">
              {SALVAGUARDAS.map((item) => (
                <li key={item.titulo}>
                  <p className="text-[0.8125rem] font-semibold">{item.titulo}</p>
                  <p className="mt-0.5 text-[0.8125rem] text-[var(--tal-ink-2)]">{item.texto}</p>
                </li>
              ))}
            </ul>
          </Cartao>
        </div>
      </Secao>

      <Secao
        titulo="Por porte"
        descricao="O porte muda a unidade de análise, não os indicadores: em uma vaga única se lê a vaga; em um lote se lê o projeto; acima de 10 posições iguais se lê o funil semanal."
      >
        <Grade colunas={3}>
          {PORTES.map((porte) => (
            <Cartao key={porte.titulo}>
              <Sobrancelha>{porte.faixa}</Sobrancelha>
              <h3 className="mt-1 text-[0.9375rem] font-semibold">{porte.titulo}</h3>
              <p className="mt-2 text-[0.8125rem] text-[var(--tal-ink-2)]">{porte.texto}</p>
            </Cartao>
          ))}
        </Grade>
        <Tabela
          rotuloAcessivel="Matriz de análise por porte da operação"
          colunas={colunasDoPorte}
          linhas={MATRIZ_DE_PORTE}
          chaveDaLinha={(l) => l.dimensao}
        />
        <Grade colunas={3}>
          {ARMADILHAS_ESTATISTICAS.map((armadilha) => (
            <Cartao key={armadilha.titulo}>
              <Pilula tom="alerta" className="self-start">
                armadilha
              </Pilula>
              <h3 className="mt-2 text-[0.875rem] font-semibold">{armadilha.titulo}</h3>
              <p className="mt-1 text-[0.8125rem] text-[var(--tal-ink-2)]">{armadilha.texto}</p>
            </Cartao>
          ))}
        </Grade>
      </Secao>

      <Secao
        titulo="Painéis, cruzamentos e rituais"
        descricao="Três painéis, um por público, cada um respondendo poucas perguntas."
      >
        <Grade colunas={3}>
          {PAINEIS.map((painel) => (
            <Cartao key={painel.titulo}>
              <Sobrancelha>{painel.cadencia}</Sobrancelha>
              <h3 className="mt-1 text-[0.9375rem] font-semibold">{painel.titulo}</h3>
              <p className="mt-2 text-[0.8125rem]">{painel.texto}</p>
              <MicroMeta className="mt-2">{painel.perguntas}</MicroMeta>
            </Cartao>
          ))}
        </Grade>

        <Tabela
          rotuloAcessivel="Públicos e cadência de leitura"
          colunas={colunasDosPublicos}
          linhas={PUBLICOS}
          chaveDaLinha={(l) => l.publico}
        />

        <Tabela
          rotuloAcessivel="Cruzamentos que mais ensinam"
          colunas={colunasDosCruzamentos}
          linhas={CRUZAMENTOS}
          chaveDaLinha={(l) => l.cruzamento}
        />

        <Grade colunas={4}>
          {RITUAIS_DE_LEITURA.map((ritual) => (
            <Cartao key={ritual.titulo}>
              <Sobrancelha>{ritual.quando}</Sobrancelha>
              <h3 className="mt-1 text-[0.875rem] font-semibold">{ritual.titulo}</h3>
              <p className="mt-1.5 text-[0.8125rem] text-[var(--tal-ink-2)]">{ritual.texto}</p>
            </Cartao>
          ))}
        </Grade>
      </Secao>

      <Secao
        titulo="Implantação e governança"
        descricao="Quatro fases em 90 dias, cada uma com um critério de passagem. Antes da ferramenta, a disciplina de registro."
      >
        <Grade colunas={4}>
          {FASES_DE_IMPLANTACAO.map((fase) => (
            <Cartao key={fase.numero}>
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--tal-hairline)] text-[0.75rem] font-semibold">
                  {fase.numero}
                </span>
                <h3 className="text-[0.9375rem] font-semibold">{fase.titulo}</h3>
              </div>
              <MicroMeta className="mt-1.5">{fase.quando}</MicroMeta>
              <p className="mt-2 text-[0.8125rem]">{fase.texto}</p>
              <div className="mt-3 rounded-[var(--tal-radius-inner)] bg-[var(--tal-canvas)] px-3 py-2">
                <p className="text-[0.625rem] font-semibold uppercase tracking-[0.06em] text-[var(--tal-ink-2)]">
                  Critério de passagem
                </p>
                <p className="mt-0.5 text-[0.8125rem] font-medium">{fase.criterio}</p>
              </div>
            </Cartao>
          ))}
        </Grade>

        <Tabela
          rotuloAcessivel="Donos do dado e regras de governança"
          colunas={colunasDosDonos}
          linhas={DONOS_DO_DADO}
          chaveDaLinha={(l) => l.dado}
        />
      </Secao>
    </div>
  );
}
