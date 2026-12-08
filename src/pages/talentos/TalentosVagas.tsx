import { useMemo, useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Plus, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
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
import { DialogoDeVaga } from "@/components/talentos/DialogoDeVaga";
import { SkeletonRows, SkeletonCards } from "@/components/shared/Skeletons";
import { useVagas } from "@/hooks/talentos/useVagas";
import { useConsultoras } from "@/hooks/talentos/useTalentosCadastros";
import {
  ROTULO_COMPLEXIDADE,
  ROTULO_SEMAFORO,
  ROTULO_STATUS,
  STATUS_EM_ANDAMENTO,
  type Complexidade,
  type Semaforo,
  type StatusDaVaga,
} from "@/lib/talentos/prazos";
import {
  formatarData,
  formatarMoedaCompacta,
  formatarNumero,
  partesDeContagem,
  partesDeMoeda,
  partesDeNota,
} from "@/lib/talentos/formato";
import type {
  TalentosVaga,
  TalentosVagaCalculada,
} from "@/integrations/supabase/talentos-types";

type Recorte = "andamento" | "atrasadas" | "fechadas" | "todas";

const RECORTES: { id: Recorte; rotulo: string }[] = [
  { id: "andamento", rotulo: "Em andamento" },
  { id: "atrasadas", rotulo: "Atrasadas" },
  { id: "fechadas", rotulo: "Fechadas" },
  { id: "todas", rotulo: "Todas" },
];

const TOM_DO_SEMAFORO: Record<Semaforo, "bom" | "quente" | "alerta"> = {
  verde: "bom",
  amarelo: "quente",
  vermelho: "alerta",
};

function statusDoRecorte(recorte: Recorte): StatusDaVaga[] | undefined {
  if (recorte === "andamento" || recorte === "atrasadas") return STATUS_EM_ANDAMENTO;
  if (recorte === "fechadas") return ["fechada"];
  return undefined;
}

export default function TalentosVagas() {
  const navigate = useNavigate();
  const [parametros, setParametros] = useSearchParams();
  const [recorte, setRecorte] = useState<Recorte>("andamento");
  const [busca, setBusca] = useState("");
  const [consultoraId, setConsultoraId] = useState("");
  const [emEdicao, setEmEdicao] = useState<TalentosVaga | null>(null);
  const [dialogoAberto, setDialogoAberto] = useState(false);

  const { data: consultoras } = useConsultoras();
  const { data: vagas, isLoading } = useVagas({
    status: statusDoRecorte(recorte),
    consultoraId: consultoraId || undefined,
    busca,
  });

  useEffect(() => {
    if (parametros.get("nova") === "1") {
      setEmEdicao(null);
      setDialogoAberto(true);
      const proximos = new URLSearchParams(parametros);
      proximos.delete("nova");
      setParametros(proximos, { replace: true });
    }
  }, [parametros, setParametros]);

  const linhas = useMemo(() => {
    const base = vagas ?? [];
    if (recorte === "atrasadas") return base.filter((v) => v.semaforo === "vermelho");
    return base;
  }, [vagas, recorte]);

  const resumo = useMemo(() => {
    const base = vagas ?? [];
    const emAndamento = base.filter((v) => v.semaforo !== null);
    return {
      total: base.length,
      atrasadas: emAndamento.filter((v) => v.semaforo === "vermelho").length,
      alerta: emAndamento.filter((v) => v.semaforo === "amarelo").length,
      pontos: emAndamento.reduce((soma, v) => soma + Number(v.pontos ?? 0), 0),
      receita: base
        .filter((v) => v.status === "fechada")
        .reduce((soma, v) => soma + Number(v.ticket ?? 0), 0),
    };
  }, [vagas]);

  const colunas: ColunaDaTabela<TalentosVagaCalculada>[] = [
    {
      chave: "vaga",
      titulo: "Vaga",
      larguraMinima: "240px",
      render: (v) => (
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="tal-tabular text-[0.75rem] text-[var(--tal-ink-2)]">{v.codigo}</span>
            <span className="truncate font-medium">{v.cargo}</span>
          </div>
          <p className="truncate text-[0.75rem] text-[var(--tal-ink-2)]">
            {v.cliente_nome}
            {v.cliente_brl && " · cliente BRL"}
          </p>
        </div>
      ),
    },
    {
      chave: "consultora",
      titulo: "Consultora",
      render: (v) => (
        <span className="text-[0.8125rem]">{v.consultora_nome ?? "Sem consultora"}</span>
      ),
    },
    {
      chave: "complexidade",
      titulo: "Complexidade",
      render: (v) => (
        <div>
          <span className="text-[0.8125rem]">
            {ROTULO_COMPLEXIDADE[v.complexidade as Complexidade]}
          </span>
          <p className="tal-micro text-[var(--tal-ink-2)]">
            {formatarNumero(Number(v.pontos), 1)} ponto
            {Number(v.pontos) === 1 ? "" : "s"} · {v.familia_nome}
          </p>
        </div>
      ),
    },
    {
      chave: "status",
      titulo: "Status",
      render: (v) => (
        <div className="space-y-1">
          <Pilula tom={v.status === "fechada" ? "bom" : "neutro"}>
            {ROTULO_STATUS[v.status as StatusDaVaga]}
          </Pilula>
          {v.semaforo && (
            <Pilula tom={TOM_DO_SEMAFORO[v.semaforo as Semaforo]}>
              {ROTULO_SEMAFORO[v.semaforo as Semaforo]}
            </Pilula>
          )}
        </div>
      ),
    },
    {
      chave: "aging",
      titulo: "Dias / prazo",
      numerica: true,
      render: (v) => (
        <div>
          <span className="font-medium">{formatarNumero(v.dias_em_aberto)}</span>
          <span className="text-[var(--tal-ink-2)]"> / {v.prazo_efetivo}</span>
          <p className="tal-micro text-[var(--tal-ink-2)]">
            {v.prazo_ate_finalistas === null
              ? "sem 1º envio"
              : `finalistas em ${v.prazo_ate_finalistas}d`}
          </p>
        </div>
      ),
    },
    {
      chave: "funil",
      titulo: "Candidatos",
      numerica: true,
      render: (v) => (
        <div>
          <span className="font-medium">{formatarNumero(v.candidatos_total)}</span>
          <p className="tal-micro text-[var(--tal-ink-2)]">
            {v.aprovados_tres_pilares} aprovados · {v.enviados} enviados
          </p>
        </div>
      ),
    },
    {
      chave: "ticket",
      titulo: "Ticket",
      numerica: true,
      render: (v) => (
        <div>
          <span className="font-medium">{formatarMoedaCompacta(v.ticket)}</span>
          <p className="tal-micro text-[var(--tal-ink-2)]">
            {v.data_abertura ? `aberta ${formatarData(v.data_abertura)}` : "em briefing"}
          </p>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Sobrancelha>Carteira de vagas</Sobrancelha>
          <TituloDaPagina className="mt-1">Vagas</TituloDaPagina>
          <MicroMeta className="mt-1 max-w-[70ch]">
            O semáforo fica amarelo a 80% do prazo e vermelho quando passa. Depois do primeiro
            envio o prazo de referência passa a ser a meta de time-to-fill.
          </MicroMeta>
        </div>
        <Button
          onClick={() => {
            setEmEdicao(null);
            setDialogoAberto(true);
          }}
        >
          <Plus className="mr-1.5 h-4 w-4" />
          Nova vaga
        </Button>
      </div>

      {isLoading ? (
        <SkeletonCards count={4} columns={4} cardClassName="h-[108px] rounded-[26px]" />
      ) : (
        <Grade colunas={4}>
          <Cartao>
            <Sobrancelha>Na lista</Sobrancelha>
            <Valor partes={partesDeContagem(resumo.total)} className="mt-2 block" />
          </Cartao>
          <Cartao superficie={resumo.atrasadas > 0 ? "destacado" : "padrao"}>
            <Sobrancelha className={resumo.atrasadas > 0 ? "text-white/70" : undefined}>
              Atrasadas
            </Sobrancelha>
            <Valor
              partes={partesDeContagem(resumo.atrasadas)}
              className="mt-2 block"
              invertido={resumo.atrasadas > 0}
            />
            <MicroMeta className={resumo.atrasadas > 0 ? "mt-1 text-white/70" : "mt-1"}>
              {resumo.alerta} em alerta
            </MicroMeta>
          </Cartao>
          <Cartao>
            <Sobrancelha>Carteira em pontos</Sobrancelha>
            <Valor partes={partesDeNota(resumo.pontos, 1)} className="mt-2 block" />
            <MicroMeta className="mt-1">Faixa saudável: 6 a 10 por consultora</MicroMeta>
          </Cartao>
          <Cartao>
            <Sobrancelha>Receita das fechadas</Sobrancelha>
            <Valor partes={partesDeMoeda(resumo.receita)} className="mt-2 block" />
            <MicroMeta className="mt-1">
              Soma dos tickets das vagas fechadas deste recorte
            </MicroMeta>
          </Cartao>
        </Grade>
      )}

      <Secao
        titulo="Lista"
        descricao="Clique na linha para abrir a vaga, o funil e os candidatos."
        acoes={
          <>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--tal-ink-2)]" />
              <Input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar vaga, cliente ou consultora"
                aria-label="Buscar vaga"
                className="h-9 w-[248px] pl-8 text-[0.8125rem]"
              />
            </div>
            <select
              aria-label="Filtrar por consultora"
              value={consultoraId}
              onChange={(e) => setConsultoraId(e.target.value)}
              className="h-9 rounded-full border border-[var(--tal-pill-line)] bg-transparent px-3 text-[0.75rem]"
            >
              <option value="">Todas as consultoras</option>
              {(consultoras ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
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
            <SkeletonRows rows={6} rowClassName="h-14" label="Carregando vagas" />
          </Cartao>
        ) : linhas.length === 0 ? (
          <EstadoVazio
            titulo="Nenhuma vaga neste recorte"
            descricao="Troque o filtro ou abra a primeira vaga. O prazo só começa a contar na data de abertura, com a taxa confirmada."
            acao={
              <Button
                onClick={() => {
                  setEmEdicao(null);
                  setDialogoAberto(true);
                }}
              >
                <Plus className="mr-1.5 h-4 w-4" />
                Nova vaga
              </Button>
            }
          />
        ) : (
          <Tabela
            rotuloAcessivel="Lista de vagas com prazo, funil e ticket"
            colunas={colunas}
            linhas={linhas}
            chaveDaLinha={(v) => v.id}
            onLinhaClick={(v) => navigate(`/talentos/vagas/${v.id}`)}
          />
        )}
      </Secao>

      <DialogoDeVaga
        aberto={dialogoAberto}
        vaga={emEdicao}
        onFechar={() => {
          setDialogoAberto(false);
          setEmEdicao(null);
        }}
      />
    </div>
  );
}
