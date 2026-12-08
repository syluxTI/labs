import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Cartao,
  EstadoVazio,
  MicroMeta,
  Pilula,
  Sobrancelha,
  TituloDaPagina,
} from "@/components/talentos/ds";
import {
  GRUPOS_INDICADOR,
  INDICADORES,
  type GrupoIndicador,
} from "@/data/talentos/indicadores";
import { PRINCIPIOS_DE_LEITURA } from "@/data/talentos/funil";
import { semAcento } from "@/lib/talentos/formato";

type Filtro = GrupoIndicador | "todos";

export default function TalentosIndicadores() {
  const [grupo, setGrupo] = useState<Filtro>("todos");
  const [busca, setBusca] = useState("");

  const encontrados = useMemo(() => {
    const termo = semAcento(busca.trim());
    return INDICADORES.filter((indicador) => {
      if (grupo !== "todos" && indicador.grupo !== grupo) return false;
      if (!termo) return true;
      return semAcento(
        [indicador.nome, indicador.calculo, indicador.meta, indicador.leitura].join(" "),
      ).includes(termo);
    });
  }, [grupo, busca]);

  const contagemPorGrupo = useMemo(() => {
    const mapa = new Map<Filtro, number>([["todos", INDICADORES.length]]);
    for (const indicador of INDICADORES) {
      mapa.set(indicador.grupo, (mapa.get(indicador.grupo) ?? 0) + 1);
    }
    return mapa;
  }, []);

  const opcoes: Filtro[] = ["todos", ...(Object.keys(GRUPOS_INDICADOR) as GrupoIndicador[])];

  return (
    <div className="space-y-6">
      <div>
        <Sobrancelha>Catálogo de indicadores</Sobrancelha>
        <TituloDaPagina className="mt-1">
          Todo indicador com fórmula, meta sugerida e leitura
        </TituloDaPagina>
        <MicroMeta className="mt-1 max-w-[80ch]">
          As metas são pontos de partida alinhados aos compromissos do contrato (15 ou 30 dias para
          finalistas, garantia de 30, 60 ou 90 dias, 4 vagas por consultora); revise com três meses
          de dados próprios.
        </MicroMeta>
      </div>

      <Cartao>
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[260px] flex-1">
            <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--tal-ink-2)]" />
            <Input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar indicador, fórmula ou leitura"
              aria-label="Buscar indicador"
              className="h-9 pl-8 text-[0.8125rem]"
            />
          </div>
          <span className="tal-tabular text-[0.75rem] text-[var(--tal-ink-2)]">
            {encontrados.length === INDICADORES.length
              ? `${INDICADORES.length} indicadores`
              : `${encontrados.length} de ${INDICADORES.length} indicadores`}
          </span>
        </div>

        <div
          role="group"
          aria-label="Família de indicadores"
          className="mt-3 flex flex-wrap gap-1.5"
        >
          {opcoes.map((opcao) => {
            const ativo = opcao === grupo;
            return (
              <button
                key={opcao}
                type="button"
                aria-pressed={ativo}
                onClick={() => setGrupo(opcao)}
                className={
                  ativo
                    ? "inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--tal-dark)] px-3 text-[0.75rem] font-medium text-white"
                    : "inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--tal-pill-line)] px-3 text-[0.75rem] font-medium hover:bg-black/[0.04]"
                }
              >
                {opcao === "todos" ? "Todos" : GRUPOS_INDICADOR[opcao]}
                <span className={ativo ? "text-white/60" : "text-[var(--tal-ink-2)]"}>
                  {contagemPorGrupo.get(opcao) ?? 0}
                </span>
              </button>
            );
          })}
        </div>
      </Cartao>

      {encontrados.length === 0 ? (
        <EstadoVazio
          titulo="Nenhum indicador com esse termo"
          descricao="Tente outra palavra ou volte para a família Todos."
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {encontrados.map((indicador) => (
            <Cartao key={indicador.nome} as="article" className="flex flex-col">
              <Pilula tom="quente" className="self-start">
                {GRUPOS_INDICADOR[indicador.grupo]}
              </Pilula>
              <h3 className="mt-2.5 text-[0.875rem] font-semibold leading-snug">
                {indicador.nome}
              </h3>
              <dl className="mt-3 space-y-2 text-[0.8125rem]">
                <div>
                  <dt className="text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-[var(--tal-ink-2)]">
                    Cálculo
                  </dt>
                  <dd className="mt-0.5">{indicador.calculo}</dd>
                </div>
                <div>
                  <dt className="text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-[var(--tal-ink-2)]">
                    Meta
                  </dt>
                  <dd className="mt-0.5 font-medium" style={{ color: "var(--tal-slate)" }}>
                    {indicador.meta}
                  </dd>
                </div>
                <div>
                  <dt className="text-[0.6875rem] font-semibold uppercase tracking-[0.06em] text-[var(--tal-ink-2)]">
                    Leitura
                  </dt>
                  <dd className="mt-0.5 text-[var(--tal-ink-2)]">{indicador.leitura}</dd>
                </div>
              </dl>
            </Cartao>
          ))}
        </div>
      )}

      <Cartao superficie="escuro">
        <Sobrancelha className="text-white/55">Princípios de leitura dos números</Sobrancelha>
        <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {PRINCIPIOS_DE_LEITURA.map((principio) => (
            <div key={principio.titulo}>
              <p className="text-[0.8125rem] font-semibold text-white">{principio.titulo}</p>
              <p className="mt-0.5 text-[0.8125rem] text-white/70">{principio.texto}</p>
            </div>
          ))}
        </div>
      </Cartao>
    </div>
  );
}
