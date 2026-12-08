import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SkeletonCards } from "@/components/shared/Skeletons";
import { CabecalhoDaPagina, EstadoVazio, Etiqueta } from "@/components/core/cliente/ds";
import { BarraDeAbas, type AbaDaBarra } from "@/components/core/protocolo90/BarraDeAbas";
import { Anel90, Chamada, FUNDO_DO_TOM } from "@/components/core/protocolo90/basicos";
import { useFixaEmbaixo, useFixaNoTopo } from "@/components/core/protocolo90/fixar";
import { LancarDia } from "@/components/core/protocolo90/LancarDia";
import { Relatorio7Dias } from "@/components/core/protocolo90/Relatorio7Dias";
import { ResultadoDoDia } from "@/components/core/protocolo90/ResultadoDoDia";
import { EtapasDoFunil } from "@/components/core/protocolo90/manual/EtapasDoFunil";
import { Fluxo90s } from "@/components/core/protocolo90/manual/Fluxo90s";
import { Papeis } from "@/components/core/protocolo90/manual/Papeis";
import { Plano7Dias } from "@/components/core/protocolo90/manual/Plano7Dias";
import { RitualDiario } from "@/components/core/protocolo90/manual/RitualDiario";
import { Scripts } from "@/components/core/protocolo90/manual/Scripts";
import { Temperatura } from "@/components/core/protocolo90/manual/Temperatura";
import { VisaoGeral } from "@/components/core/protocolo90/manual/VisaoGeral";
import { useIsMobile } from "@/hooks/use-mobile";
import { useEngagement } from "@/hooks/core/useEngagements";
import { useProtocolo90Config, useProtocolo90Dias, useSalvarDia, useSalvarProtocolo90Config } from "@/hooks/core/useProtocolo90";
import { calcularDia, diaTemConteudo, diaVazio, fmtData, formatarValor, hojeIso, nomesDe, veredito, INDICADORES, type Config, type DiaLancado } from "@/lib/core/protocolo90/modelo";
import { cn } from "@/lib/utils";

export const ATRASO_DO_SALVAMENTO_AUTOMATICO = 1500;

function horaAgora(): string {
  return new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

type Aba = "visao" | "papeis" | "fluxo" | "temperatura" | "etapas" | "scripts" | "plano" | "ritual" | "lancar" | "resultado" | "semana";

const ABAS: Array<AbaDaBarra<Aba>> = [
  { id: "visao", rotulo: "Visão geral" },
  { id: "papeis", rotulo: "Papéis" },
  { id: "fluxo", rotulo: "Fluxo 90s" },
  { id: "temperatura", rotulo: "Quente · Morno · Frio" },
  { id: "etapas", rotulo: "Etapas do funil" },
  { id: "scripts", rotulo: "Scripts" },
  { id: "plano", rotulo: "Plano 7 dias" },
  { id: "ritual", rotulo: "Ritual diário" },
  { id: "lancar", rotulo: "Lançar o dia", ferramenta: true },
  { id: "resultado", rotulo: "Resultado do dia", ferramenta: true },
  { id: "semana", rotulo: "Relatório 7 dias", ferramenta: true },
];

function erroLegivel(erro: unknown): string {
  const msg = erro instanceof Error ? erro.message : String((erro as { message?: string })?.message ?? erro ?? "");
  if (/protocolo90|schema cache|does not exist|PGRST205|42P01|42703/i.test(msg)) {
    return "O banco deste ambiente ainda não tem as tabelas do Protocolo 90s nesta versão. A migration precisa ser aplicada (merge em main) antes de usar a página aqui.";
  }
  return msg || "Falha ao carregar os dados. Verifique a conexão e tente de novo.";
}

export default function Protocolo90Page() {
  const { engagementId } = useParams<{ engagementId: string }>();
  const [params, setParams] = useSearchParams();
  const aba = (ABAS.some((a) => a.id === params.get("aba")) ? params.get("aba") : "visao") as Aba;
  const hoje = hojeIso();
  const diaDaUrl = /^\d{4}-\d{2}-\d{2}$/.test(params.get("dia") ?? "") && (params.get("dia") as string) <= hoje ? (params.get("dia") as string) : hoje;
  const [configAberta, setConfigAberta] = useState<boolean | null>(null);
  const [statusDoSalvar, setStatusDoSalvar] = useState<{ texto: string; ok: boolean } | null>(null);
  const [diaAberto, setDiaAberto] = useState<string | null>(null);
  const movel = useIsMobile();

  const { data: engagement } = useEngagement(engagementId);
  const configQuery = useProtocolo90Config(engagementId);
  const salvarConfig = useSalvarProtocolo90Config();
  const diasQuery = useProtocolo90Dias(engagementId);
  const salvarDia = useSalvarDia(engagementId);

  const config = configQuery.data?.config;
  const primeiraVez = configQuery.isSuccess && !configQuery.data?.existe;
  const erro = configQuery.error ?? diasQuery.error;
  const salvos = useMemo(() => diasQuery.data ?? [], [diasQuery.data]);
  const empresa = engagement?.company_name ?? null;
  const nomes = useMemo(() => nomesDe(config ?? { equipe: [], coordenador: "", gestor: "" }, empresa), [config, empresa]);

  const [rascunho, setRascunho] = useState<DiaLancado | null>(null);
  useEffect(() => {
    if (!engagementId || !config || !diasQuery.isSuccess || rascunho) return;
    setRascunho(salvos.find((d) => d.data === diaDaUrl) ?? diaVazio(engagementId, diaDaUrl, config));
  }, [engagementId, config, diasQuery.isSuccess, salvos, diaDaUrl, rascunho]);

  const metricas = useMemo(() => (rascunho && config ? calcularDia(rascunho, config.rituais) : null), [rascunho, config]);
  const jaLancado = !!rascunho && salvos.some((d) => d.data === rascunho.data);

  const ultimoRascunho = useRef<DiaLancado | null>(null);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const salvandoAutomatico = useRef(false);
  const proximoASalvar = useRef<DiaLancado | null>(null);
  const mutarDia = useRef(salvarDia.mutate);
  useEffect(() => {
    ultimoRascunho.current = rascunho;
  }, [rascunho]);
  useEffect(() => {
    mutarDia.current = salvarDia.mutate;
  }, [salvarDia.mutate]);
  useEffect(
    () => () => {
      if (!temporizador.current) return;
      clearTimeout(temporizador.current);
      const atual = ultimoRascunho.current;
      if (atual?.data && diaTemConteudo(atual)) mutarDia.current(atual);
    },
    [],
  );

  const topo = useFixaNoTopo(movel ? 49 : 0);
  const dock = useFixaEmbaixo();

  function mudar(mudancas: Record<string, string | null>) {
    const novo = new URLSearchParams(params);
    for (const [k, v] of Object.entries(mudancas)) {
      if (v == null) novo.delete(k);
      else novo.set(k, v);
    }
    setParams(novo, { replace: true });
  }

  function irParaAba(id: Aba) {
    mudar({ aba: id === "visao" ? null : id });
    document.querySelector("main")?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
  }

  function cancelarSalvamentoAgendado() {
    if (!temporizador.current) return;
    clearTimeout(temporizador.current);
    temporizador.current = null;
  }

  function salvarAutomaticamente(dia?: DiaLancado) {
    temporizador.current = null;
    const atual = dia ?? ultimoRascunho.current;
    if (!atual?.data || !diaTemConteudo(atual)) return;
    if (salvandoAutomatico.current) {
      proximoASalvar.current = atual;
      return;
    }
    salvandoAutomatico.current = true;
    mutarDia.current(atual, {
      onSuccess: () => setStatusDoSalvar({ texto: `Salvo automaticamente às ${horaAgora()}.`, ok: true }),
      onError: () => setStatusDoSalvar({ texto: "Não foi possível salvar automaticamente. Use Salvar o dia.", ok: false }),
      onSettled: () => {
        salvandoAutomatico.current = false;
        const proximo = proximoASalvar.current;
        proximoASalvar.current = null;
        if (proximo) salvarAutomaticamente(proximo);
      },
    });
  }

  function agendarSalvamento() {
    cancelarSalvamentoAgendado();
    temporizador.current = setTimeout(() => salvarAutomaticamente(), ATRASO_DO_SALVAMENTO_AUTOMATICO);
  }

  function mudarRascunho(mudanca: Partial<DiaLancado>) {
    if (!rascunho || !engagementId || !config) return;
    if (mudanca.data && mudanca.data !== rascunho.data) {
      cancelarSalvamentoAgendado();
      salvarAutomaticamente(rascunho);
      const salvo = salvos.find((d) => d.data === mudanca.data);
      const base = salvo ?? { ...diaVazio(engagementId, mudanca.data, config), responsavel: rascunho.responsavel || config.coordenador };
      ultimoRascunho.current = base;
      setRascunho(base);
      setStatusDoSalvar(null);
      mudar({ dia: mudanca.data === hoje ? null : mudanca.data });
      return;
    }
    const novo = { ...rascunho, ...mudanca };
    ultimoRascunho.current = novo;
    setRascunho(novo);
    agendarSalvamento();
  }

  function salvar() {
    if (!rascunho) return;
    if (!rascunho.data) {
      setStatusDoSalvar({ texto: "Escolha a data.", ok: false });
      return;
    }
    cancelarSalvamentoAgendado();
    setStatusDoSalvar({ texto: "Salvando…", ok: true });
    salvarDia.mutate(rascunho, {
      onSuccess: (salvo) => {
        setRascunho(salvo);
        setStatusDoSalvar({ texto: `Dia ${fmtData(salvo.data)} salvo.`, ok: true });
      },
      onError: () => setStatusDoSalvar({ texto: "Não foi possível salvar. Tente de novo.", ok: false }),
    });
  }

  function salvarConfiguracao(nova: Config) {
    salvarConfig.mutate(nova, { onSuccess: () => setConfigAberta(false) });
  }

  if (!engagementId) return null;

  const v = metricas ? veredito(metricas, "dia") : null;
  const sla = metricas ? INDICADORES[0] : null;

  return (
    <div className="space-y-6">
      <CabecalhoDaPagina
        sobretitulo={empresa ? `${empresa} · atendimento` : "Atendimento"}
        titulo={
          <span className="flex items-center gap-3">
            <Anel90 className="h-10 w-10 text-core-brand-ink" valor={metricas?.sla ?? 75} />
            Protocolo <span className="font-mono text-core-brand-ink">90s</span> de Atendimento
          </span>
        }
        descricao="Manual de operação da recepção: quem atende, em quanto tempo, com que palavras e como cada lead é classificado e levado até o agendamento. Inclui o plano de implantação de 7 dias, o ritual diário das lideranças e o reporte do dia."
        acoes={nomes.coord !== "Coordenação" || nomes.gestor !== "Gestão" ? <Etiqueta tom="neutro">Lança: {nomes.coord} até 18h25 · Confere: {nomes.gestor} às 18h30</Etiqueta> : null}
      />

      {primeiraVez && !erro ? (
        <Chamada>
          <b className="font-semibold">Monte o seu protocolo antes de lançar o primeiro dia.</b> Em Lançar o dia, no painel Configurar o protocolo: a equipe na ordem da escada, quem coordena, quem confere, a meta de agendamentos e os rituais do dia. Os nomes preenchem o manual, os scripts e o Reporte Diário.
        </Chamada>
      ) : null}

      <div ref={topo.ancora} style={topo.reserva ? { height: topo.reserva } : undefined}>
        <BarraDeAbas abas={ABAS} ativa={aba} onMudar={irParaAba} rotulo="Seções do Protocolo 90s" className={cn("z-20", topo.estilo && "px-1 shadow-core-sm")} style={topo.estilo} />
      </div>

      {erro ? (
        <EstadoVazio
          icone={AlertTriangle}
          titulo="Não foi possível abrir o Protocolo 90s"
          acao={<Button type="button" variant="outline" onClick={() => { void configQuery.refetch(); void diasQuery.refetch(); }}>Tentar de novo</Button>}
        >
          {erroLegivel(erro)}
        </EstadoVazio>
      ) : !config ? (
        <SkeletonCards columns={1} count={3} cardClassName="h-40 rounded-2xl" label="Carregando o protocolo" />
      ) : aba === "visao" ? (
        <VisaoGeral nomes={nomes} />
      ) : aba === "papeis" ? (
        <Papeis nomes={nomes} />
      ) : aba === "fluxo" ? (
        <Fluxo90s nomes={nomes} />
      ) : aba === "temperatura" ? (
        <Temperatura nomes={nomes} />
      ) : aba === "etapas" ? (
        <EtapasDoFunil nomes={nomes} />
      ) : aba === "scripts" ? (
        <Scripts nomes={nomes} />
      ) : aba === "plano" ? (
        <Plano7Dias
          nomes={nomes}
          config={config}
          onMarcarDia={(d, feito) => {
            const plano = feito ? [...new Set([...config.plano_feito, d])].sort((a, b) => a - b) : config.plano_feito.filter((x) => x !== d);
            salvarConfig.mutate({ ...config, plano_feito: plano });
          }}
        />
      ) : aba === "ritual" ? (
        <RitualDiario nomes={nomes} />
      ) : !rascunho || !metricas ? (
        <SkeletonCards columns={1} count={4} cardClassName="h-40 rounded-2xl" label="Carregando o reporte" />
      ) : aba === "lancar" ? (
        <div className="space-y-4">
          <LancarDia
            config={config}
            nomes={nomes}
            rascunho={rascunho}
            onMudar={mudarRascunho}
            jaLancado={jaLancado}
            metricas={metricas}
            configAberta={configAberta ?? primeiraVez}
            onConfigAberta={setConfigAberta}
            salvandoConfig={salvarConfig.isPending}
            onSalvarConfig={salvarConfiguracao}
          />
          <div ref={dock.ancora} style={dock.reserva ? { height: dock.reserva } : undefined}>
            <div className={cn("z-20 border-t border-border bg-background/95 py-2.5 backdrop-blur", dock.estilo && "px-2 shadow-[0_-8px_24px_rgba(0,0,0,.08)]")} style={dock.estilo}>
              <div className="flex flex-wrap items-center gap-2.5">
                {v && sla ? (
                  <div className="flex min-w-0 flex-1 items-center gap-2 text-[13px] font-semibold">
                    <span className={cn("rounded-full px-2.5 py-0.5 font-mono text-xs", FUNDO_DO_TOM[v.tom])}>{v.rotulo}</span>
                    <span className="truncate font-mono text-xs font-medium text-muted-foreground">{metricas.total} leads · {rascunho.f_ag} agend. · pessoa ≤3min {formatarValor(sla, metricas.sla)}</span>
                  </div>
                ) : null}
                <Button type="button" variant="outline" onClick={() => { setDiaAberto(null); irParaAba("resultado"); }}>Ver resultado</Button>
                <Button type="button" onClick={salvar} disabled={salvarDia.isPending} className="bg-core-brand text-primary-foreground hover:bg-core-brand/90">
                  {salvarDia.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Salvar o dia
                </Button>
                <span className={cn("text-xs", statusDoSalvar ? (statusDoSalvar.ok ? "text-core-success" : "text-core-danger") : "text-muted-foreground")} role="status">
                  {statusDoSalvar ? statusDoSalvar.texto : "Salva sozinho enquanto você lança; o botão confirma na hora."}
                </span>
              </div>
            </div>
          </div>
        </div>
      ) : aba === "resultado" ? (
        <ResultadoDoDia key={diaAberto ?? "edicao"} config={config} empresa={empresa} rascunho={rascunho} salvos={salvos} diaInicial={diaAberto} />
      ) : (
        <Relatorio7Dias config={config} empresa={empresa} salvos={salvos} />
      )}

    </div>
  );
}
