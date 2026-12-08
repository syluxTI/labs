import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  BarraDeProporcao,
  Cartao,
  EstadoVazio,
  FiltroEmPilulas,
  Grade,
  MicroMeta,
  Pilula,
  Secao,
  Sobrancelha,
  Tabela,
  TituloDaPagina,
  Valor,
  type ColunaDaTabela,
} from "@/components/talentos/ds";
import { SkeletonCards, SkeletonRows } from "@/components/shared/Skeletons";
import { useCandidatos } from "@/hooks/talentos/useCandidatos";
import { useListas } from "@/hooks/talentos/useTalentosCadastros";
import {
  ROTULO_ETAPA_DO_CANDIDATO,
  type EtapaDoCandidato,
} from "@/data/talentos/listas";
import {
  formatarData,
  formatarNota,
  formatarNumero,
  formatarPercentual,
  partesDeContagem,
  partesDePercentual,
} from "@/lib/talentos/formato";
import type { TalentosCandidatoCalculado } from "@/integrations/supabase/talentos-types";

type Recorte = "ativos" | "avaliados" | "enviados" | "banco" | "todos";

const RECORTES: { id: Recorte; rotulo: string }[] = [
  { id: "ativos", rotulo: "Ativos no funil" },
  { id: "avaliados", rotulo: "Avaliados" },
  { id: "enviados", rotulo: "Enviados" },
  { id: "banco", rotulo: "Banco de talentos" },
  { id: "todos", rotulo: "Todos" },
];

const ETAPAS_ATIVAS: EtapaDoCandidato[] = [
  "entrada",
  "triagem",
  "avaliacao",
  "enviado",
  "entrevista_cliente",
  "proposta",
];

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

export default function TalentosCandidatos() {
  const navigate = useNavigate();
  const [recorte, setRecorte] = useState<Recorte>("ativos");
  const [busca, setBusca] = useState("");
  const [fonte, setFonte] = useState("");
  const { data: fontes } = useListas("fonte");

  const { data: candidatos, isLoading } = useCandidatos({
    busca,
    fonte: fonte || undefined,
    etapa: recorte === "ativos" ? ETAPAS_ATIVAS : undefined,
    apenasBanco: recorte === "banco",
  });

  const linhas = useMemo(() => {
    const base = candidatos ?? [];
    if (recorte === "avaliados") return base.filter((c) => c.nota_comportamental !== null);
    if (recorte === "enviados") return base.filter((c) => c.data_envio !== null);
    return base;
  }, [candidatos, recorte]);

  const resumo = useMemo(() => {
    const base = candidatos ?? [];
    const avaliados = base.filter((c) => c.nota_comportamental !== null);
    const aprovados = avaliados.filter((c) => c.aprovado_tres_pilares);
    const enviados = base.filter((c) => c.data_envio !== null);
    const comFeedback = avaliados.filter((c) => c.feedback_dado_em !== null);
    const reprovadosPorPilar = {
      comportamental: avaliados.filter((c) => (c.nota_comportamental ?? 5) < 3).length,
      fit_cultural: avaliados.filter((c) => (c.nota_fit_cultural ?? 5) < 3).length,
      tecnica: avaliados.filter((c) => (c.nota_tecnica ?? 5) < 3).length,
    };
    return {
      total: base.length,
      avaliados: avaliados.length,
      aprovacao: avaliados.length > 0 ? (aprovados.length / avaliados.length) * 100 : null,
      enviados: enviados.length,
      feedback: avaliados.length > 0 ? (comFeedback.length / avaliados.length) * 100 : null,
      reprovadosPorPilar,
    };
  }, [candidatos]);

  const colunas: ColunaDaTabela<TalentosCandidatoCalculado>[] = [
    {
      chave: "nome",
      titulo: "Candidato",
      larguraMinima: "220px",
      render: (c) => (
        <div className="min-w-0">
          <p className="truncate font-medium">{c.nome}</p>
          <p className="truncate text-[0.75rem] text-[var(--tal-ink-2)]">
            {c.vaga_codigo} · {c.vaga_cargo}
          </p>
        </div>
      ),
    },
    {
      chave: "cliente",
      titulo: "Cliente",
      render: (c) => (
        <div className="min-w-0">
          <p className="truncate text-[0.8125rem]">{c.cliente_nome}</p>
          <p className="truncate text-[0.75rem] text-[var(--tal-ink-2)]">
            {c.consultora_nome ?? "sem consultora"}
          </p>
        </div>
      ),
    },
    {
      chave: "fonte",
      titulo: "Fonte",
      render: (c) => (
        <span className="text-[0.8125rem]">{c.fonte ?? "não informada"}</span>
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
      chave: "resultado",
      titulo: "Resultado",
      render: (c) => (
        <div className="space-y-1">
          {c.recomendacao ? (
            <Pilula tom={TOM_DA_RECOMENDACAO[c.recomendacao] ?? "neutro"}>
              {ROTULO_DA_RECOMENDACAO[c.recomendacao] ?? c.recomendacao}
            </Pilula>
          ) : (
            <span className="text-[0.75rem] text-[var(--tal-ink-2)]">em avaliação</span>
          )}
          <p className="tal-micro text-[var(--tal-ink-2)]">
            nota {formatarNota(c.nota_final)}
          </p>
        </div>
      ),
    },
    {
      chave: "datas",
      titulo: "Envio / feedback",
      numerica: true,
      render: (c) => (
        <div>
          <span>{c.data_envio ? formatarData(c.data_envio) : "–"}</span>
          <p className="tal-micro text-[var(--tal-ink-2)]">
            {c.feedback_dado_em ? formatarData(c.feedback_dado_em) : "sem feedback"}
          </p>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <Sobrancelha>Avaliação nos três pilares</Sobrancelha>
        <TituloDaPagina className="mt-1">Candidatos</TituloDaPagina>
        <MicroMeta className="mt-1 max-w-[74ch]">
          Três notas independentes de 1 a 5. Só é apresentado ao cliente quem tem 3 ou mais nos
          três pilares; os pesos da família de cargo só ordenam os aprovados.
        </MicroMeta>
      </div>

      {isLoading ? (
        <SkeletonCards count={4} columns={4} cardClassName="h-[108px] rounded-[26px]" />
      ) : (
        <Grade colunas={4}>
          <Cartao>
            <Sobrancelha>Na lista</Sobrancelha>
            <Valor partes={partesDeContagem(resumo.total)} className="mt-2 block" />
            <MicroMeta className="mt-1">{resumo.avaliados} com nota nos três pilares</MicroMeta>
          </Cartao>
          <Cartao>
            <Sobrancelha>Aprovação nos 3 pilares</Sobrancelha>
            <Valor partes={partesDePercentual(resumo.aprovacao)} className="mt-2 block" />
            <BarraDeProporcao
              className="mt-2"
              valor={resumo.aprovacao ?? 0}
              meta={40}
              rotuloAcessivel="Aprovação nos três pilares contra a faixa de 30 a 50%"
            />
            <MicroMeta className="mt-1.5">Faixa de referência: 30 a 50%</MicroMeta>
          </Cartao>
          <Cartao>
            <Sobrancelha>Enviados ao cliente</Sobrancelha>
            <Valor partes={partesDeContagem(resumo.enviados)} className="mt-2 block" />
            <MicroMeta className="mt-1">2 a 3 finalistas por rodada</MicroMeta>
          </Cartao>
          <Cartao superficie={resumo.feedback !== null && resumo.feedback < 100 ? "destacado" : "padrao"}>
            <Sobrancelha
              className={
                resumo.feedback !== null && resumo.feedback < 100 ? "text-white/70" : undefined
              }
            >
              Feedback dado
            </Sobrancelha>
            <Valor
              partes={partesDePercentual(resumo.feedback)}
              className="mt-2 block"
              invertido={resumo.feedback !== null && resumo.feedback < 100}
            />
            <MicroMeta
              className={
                resumo.feedback !== null && resumo.feedback < 100 ? "mt-1 text-white/70" : "mt-1"
              }
            >
              Meta 100% dos avaliados
            </MicroMeta>
          </Cartao>
        </Grade>
      )}

      {!isLoading && resumo.avaliados > 0 && (
        <Cartao>
          <Sobrancelha>Reprovação por pilar entre os avaliados</Sobrancelha>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {(
              [
                ["Comportamental", resumo.reprovadosPorPilar.comportamental],
                ["Fit cultural", resumo.reprovadosPorPilar.fit_cultural],
                ["Técnica", resumo.reprovadosPorPilar.tecnica],
              ] as const
            ).map(([nome, valor]) => (
              <div key={nome}>
                <div className="flex items-baseline justify-between gap-2 text-[0.8125rem]">
                  <span>{nome}</span>
                  <span className="tal-tabular font-medium">
                    {formatarNumero(valor)}
                    <span className="ml-1.5 text-[0.6875rem] font-normal text-[var(--tal-ink-2)]">
                      {formatarPercentual((valor / resumo.avaliados) * 100)}
                    </span>
                  </span>
                </div>
                <BarraDeProporcao
                  className="mt-1"
                  valor={(valor / resumo.avaliados) * 100}
                  meta={50}
                  rotuloAcessivel={`${nome}: ${valor} de ${resumo.avaliados}`}
                />
              </div>
            ))}
          </div>
          <MicroMeta className="mt-3">
            Nenhum pilar deve cortar mais de 50%. O pilar que mais corta aponta onde está o
            problema: fit cultural alto é briefing de cultura fraco ou captação errada.
          </MicroMeta>
        </Cartao>
      )}

      <Secao
        titulo="Lista"
        descricao="Clique na linha para avaliar nos três pilares e gerar o parecer."
        acoes={
          <>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--tal-ink-2)]" />
              <Input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar candidato, vaga ou cliente"
                aria-label="Buscar candidato"
                className="h-9 w-[248px] pl-8 text-[0.8125rem]"
              />
            </div>
            <select
              aria-label="Filtrar por fonte"
              value={fonte}
              onChange={(e) => setFonte(e.target.value)}
              className="h-9 rounded-full border border-[var(--tal-pill-line)] bg-transparent px-3 text-[0.75rem]"
            >
              <option value="">Todas as fontes</option>
              {(fontes ?? []).map((f) => (
                <option key={f.id} value={f.valor}>
                  {f.valor}
                </option>
              ))}
            </select>
            <FiltroEmPilulas<Recorte>
              rotulo="Recorte da lista"
              opcoes={RECORTES}
              valor={recorte}
              onChange={setRecorte}
            />
          </>
        }
      >
        {isLoading ? (
          <Cartao>
            <SkeletonRows rows={6} rowClassName="h-14" label="Carregando candidatos" />
          </Cartao>
        ) : linhas.length === 0 ? (
          <EstadoVazio
            titulo="Nenhum candidato neste recorte"
            descricao="Candidatos nascem dentro da vaga: abra a vaga e registre a entrada e a fonte no mesmo dia."
          />
        ) : (
          <Tabela
            rotuloAcessivel="Candidatos com notas nos três pilares e recomendação"
            colunas={colunas}
            linhas={linhas}
            chaveDaLinha={(c) => c.id}
            onLinhaClick={(c) => navigate(`/talentos/candidatos/${c.id}`)}
          />
        )}
      </Secao>
    </div>
  );
}
