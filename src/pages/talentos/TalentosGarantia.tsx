import { useMemo, useState } from "react";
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
import { DialogoDeGarantia } from "@/components/talentos/DialogoDeGarantia";
import { SkeletonCards, SkeletonRows } from "@/components/shared/Skeletons";
import { usePosContratacao } from "@/hooks/talentos/usePosContratacao";
import {
  formatarData,
  formatarNota,
  formatarNumero,
  partesDeContagem,
  partesDeNota,
  partesDePercentual,
} from "@/lib/talentos/formato";
import { indiceDeQualidade } from "@/lib/talentos/prazos";
import type { TalentosPosContratacaoCalculada } from "@/integrations/supabase/talentos-types";

type Recorte = "garantia" | "vencidas" | "desligados" | "todos";

const RECORTES: { id: Recorte; rotulo: string }[] = [
  { id: "garantia", rotulo: "Em garantia" },
  { id: "vencidas", rotulo: "Garantia vencida" },
  { id: "desligados", rotulo: "Desligados" },
  { id: "todos", rotulo: "Todos" },
];

export default function TalentosGarantia() {
  const [recorte, setRecorte] = useState<Recorte>("garantia");
  const [busca, setBusca] = useState("");
  const [selecionado, setSelecionado] = useState<TalentosPosContratacaoCalculada | null>(null);

  const { data: registros, isLoading } = usePosContratacao({ busca });

  const linhas = useMemo(() => {
    const base = registros ?? [];
    if (recorte === "garantia") return base.filter((p) => p.ativo && !p.garantia_vencida);
    if (recorte === "vencidas") return base.filter((p) => p.garantia_vencida);
    if (recorte === "desligados") return base.filter((p) => !p.ativo);
    return base;
  }, [registros, recorte]);

  const resumo = useMemo(() => {
    const base = registros ?? [];
    const comGarantiaResolvida = base.filter((p) => p.ficou_na_garantia !== null);
    const ficaram = comGarantiaResolvida.filter((p) => p.ficou_na_garantia);
    const acuracias = base
      .map((p) => p.acuracia_do_parecer)
      .filter((v): v is number => typeof v === "number");
    const devidos = base.reduce((s, p) => s + p.checkins_devidos, 0);
    const feitos = base.reduce((s, p) => s + Math.min(p.checkins_feitos, p.checkins_devidos), 0);
    const qualidades = base
      .map((p) =>
        indiceDeQualidade({
          ficouNaGarantia: p.ficou_na_garantia,
          avaliacaoDoGestor: p.gestor_media_90,
          satisfacaoDoCliente: p.satisfacao_cliente,
        }),
      )
      .filter((v): v is number => typeof v === "number");

    return {
      emGarantia: base.filter((p) => p.ativo && !p.garantia_vencida).length,
      retencao:
        comGarantiaResolvida.length > 0
          ? (ficaram.length / comGarantiaResolvida.length) * 100
          : null,
      acionada:
        base.length > 0
          ? (base.filter((p) => p.reposicao_acionada).length / base.length) * 100
          : null,
      checkins: devidos > 0 ? (feitos / devidos) * 100 : null,
      acuracia:
        acuracias.length > 0 ? acuracias.reduce((a, b) => a + b, 0) / acuracias.length : null,
      qualidade:
        qualidades.length > 0
          ? qualidades.reduce((a, b) => a + b, 0) / qualidades.length
          : null,
    };
  }, [registros]);

  const colunas: ColunaDaTabela<TalentosPosContratacaoCalculada>[] = [
    {
      chave: "pessoa",
      titulo: "Contratado",
      larguraMinima: "220px",
      render: (p) => (
        <div className="min-w-0">
          <p className="truncate font-medium">{p.candidato_nome}</p>
          <p className="truncate text-[0.75rem] text-[var(--tal-ink-2)]">
            {p.vaga_codigo} · {p.vaga_cargo} · {p.cliente_nome}
          </p>
        </div>
      ),
    },
    {
      chave: "garantia",
      titulo: "Garantia",
      render: (p) => (
        <div className="space-y-1">
          <Pilula
            tom={
              !p.ativo
                ? "alerta"
                : p.garantia_vencida
                  ? p.ficou_na_garantia
                    ? "bom"
                    : "neutro"
                  : "frio"
            }
          >
            {!p.ativo
              ? "Desligado"
              : p.garantia_vencida
                ? "Garantia vencida"
                : `${p.garantia_dias} dias em curso`}
          </Pilula>
          <p className="tal-micro text-[var(--tal-ink-2)]">
            início {formatarData(p.data_inicio)} · fim {formatarData(p.fim_da_garantia)}
          </p>
        </div>
      ),
    },
    {
      chave: "checkins",
      titulo: "Check-ins",
      numerica: true,
      render: (p) => (
        <div>
          <span className="font-medium">
            {formatarNumero(Math.min(p.checkins_feitos, p.checkins_devidos))} /{" "}
            {formatarNumero(p.checkins_devidos)}
          </span>
          <p className="tal-micro text-[var(--tal-ink-2)]">
            {p.checkins_devidos === 0 ? "nenhum vencido" : "feitos sobre devidos"}
          </p>
        </div>
      ),
    },
    {
      chave: "gestor",
      titulo: "Gestor 90 dias",
      numerica: true,
      render: (p) => (
        <div>
          <span className="font-medium">{formatarNota(p.gestor_media_90, 1)}</span>
          <p className="tal-micro text-[var(--tal-ink-2)]">
            parecer{" "}
            {p.parecer_comportamental === null
              ? "–"
              : formatarNota(
                  ((p.parecer_comportamental ?? 0) +
                    (p.parecer_fit_cultural ?? 0) +
                    (p.parecer_tecnica ?? 0)) /
                    3,
                  1,
                )}
          </p>
        </div>
      ),
    },
    {
      chave: "acuracia",
      titulo: "Acurácia",
      numerica: true,
      render: (p) => (
        <div>
          <span
            className={
              p.acuracia_do_parecer !== null && p.acuracia_do_parecer > 0.5
                ? "font-medium text-[var(--tal-alert)]"
                : "font-medium"
            }
          >
            {formatarNota(p.acuracia_do_parecer, 2)}
          </span>
          <p className="tal-micro text-[var(--tal-ink-2)]">meta até 0,5</p>
        </div>
      ),
    },
    {
      chave: "consultora",
      titulo: "Consultora",
      render: (p) => (
        <span className="text-[0.8125rem]">{p.consultora_nome ?? "sem consultora"}</span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <Sobrancelha>Pós-contratação</Sobrancelha>
        <TituloDaPagina className="mt-1">Garantia</TituloDaPagina>
        <MicroMeta className="mt-1 max-w-[74ch]">
          Check-ins de 30, 60 e 90 dias com nota do gestor por pilar. Quem sai dentro da garantia é
          reposto uma única vez, sem nova cobrança, e o registro diz qual pilar falhou.
        </MicroMeta>
      </div>

      {isLoading ? (
        <SkeletonCards count={6} columns={3} cardClassName="h-[108px] rounded-[26px]" />
      ) : (
        <Grade colunas={3}>
          <Cartao>
            <Sobrancelha>Em garantia agora</Sobrancelha>
            <Valor partes={partesDeContagem(resumo.emGarantia)} className="mt-2 block" />
          </Cartao>
          <Cartao superficie={resumo.retencao !== null && resumo.retencao < 90 ? "destacado" : "padrao"}>
            <Sobrancelha
              className={
                resumo.retencao !== null && resumo.retencao < 90 ? "text-white/70" : undefined
              }
            >
              Retenção na garantia
            </Sobrancelha>
            <Valor
              partes={partesDePercentual(resumo.retencao)}
              className="mt-2 block"
              invertido={resumo.retencao !== null && resumo.retencao < 90}
            />
            <BarraDeProporcao
              className="mt-2"
              valor={resumo.retencao ?? 0}
              meta={90}
              invertido={resumo.retencao !== null && resumo.retencao < 90}
              rotuloAcessivel="Retenção na garantia contra a meta de 90%"
            />
            <MicroMeta
              className={
                resumo.retencao !== null && resumo.retencao < 90 ? "mt-1.5 text-white/70" : "mt-1.5"
              }
            >
              Meta 90% · 12 meses móveis
            </MicroMeta>
          </Cartao>
          <Cartao>
            <Sobrancelha>Garantia acionada</Sobrancelha>
            <Valor partes={partesDePercentual(resumo.acionada)} className="mt-2 block" />
            <MicroMeta className="mt-1">
              Meta até 10% · cada acionamento custa uma vaga inteira sem receita
            </MicroMeta>
          </Cartao>
          <Cartao>
            <Sobrancelha>Check-ins feitos</Sobrancelha>
            <Valor partes={partesDePercentual(resumo.checkins)} className="mt-2 block" />
            <MicroMeta className="mt-1">
              Meta 100% · sem check-in a qualidade não é medida
            </MicroMeta>
          </Cartao>
          <Cartao>
            <Sobrancelha>Acurácia do parecer</Sobrancelha>
            <Valor partes={partesDeNota(resumo.acuracia, 2)} className="mt-2 block" />
            <MicroMeta className="mt-1">
              Diferença média contra a nota do gestor · meta até 0,5 ponto
            </MicroMeta>
          </Cartao>
          <Cartao>
            <Sobrancelha>Índice de qualidade</Sobrancelha>
            <Valor partes={partesDeNota(resumo.qualidade, 0)} className="mt-2 block" />
            <MicroMeta className="mt-1">
              Garantia, nota do gestor e satisfação em um número · meta 85
            </MicroMeta>
          </Cartao>
        </Grade>
      )}

      <Secao
        titulo="Contratados"
        descricao="Clique na linha para registrar o check-in do marco e a situação do contratado."
        acoes={
          <>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--tal-ink-2)]" />
              <Input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar contratado, vaga ou cliente"
                aria-label="Buscar contratado"
                className="h-9 w-[248px] pl-8 text-[0.8125rem]"
              />
            </div>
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
            <SkeletonRows rows={5} rowClassName="h-14" label="Carregando contratados" />
          </Cartao>
        ) : linhas.length === 0 ? (
          <EstadoVazio
            titulo="Nenhum contratado neste recorte"
            descricao="A pós-contratação nasce quando a vaga fecha: os check-ins de 30, 60 e 90 dias são agendados no fechamento."
          />
        ) : (
          <Tabela
            rotuloAcessivel="Contratados em garantia com check-ins e acurácia do parecer"
            colunas={colunas}
            linhas={linhas}
            chaveDaLinha={(p) => p.id}
            onLinhaClick={(p) => setSelecionado(p)}
          />
        )}
      </Secao>

      {selecionado && (
        <DialogoDeGarantia
          aberto
          registro={selecionado}
          onFechar={() => setSelecionado(null)}
        />
      )}
    </div>
  );
}
