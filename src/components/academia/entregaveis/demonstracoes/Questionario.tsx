import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuthContext } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { gravarDemonstracoes, useDemonstracoes } from "@/hooks/academia/useDemonstracoes";
import * as E from "@/lib/academia/demonstracoes/engine";
import { criaSalvador, type EstadoDeSalvamento } from "@/lib/academia/demonstracoes/salvador";
import { BotaoConfirmavel, Sh } from "./ui";
import Tabela from "./Tabela";
import Painel from "./Painel";
import ImportarDre from "./ImportarDre";
import Lancamentos, { type AbaDeLancamento } from "./Lancamentos";
import {
  useAlturaDoPalco,
  useAurora,
  usePulsoDosCalculos,
  useRevelarSecoes,
} from "./animacoes";
import "./demonstracoes.css";

const { tabelas: T, Q } = E.estrutura();

const LINKS: [string, string][] = [
  ["inicio", "Como preencher"],
  ["identificacao", "Identificação"],
  ["painel", "Painel"],
  ["balanco", "Balanço"],
  ["dre", "DRE"],
  ["liquidez", "Liquidez"],
  ["endividamento", "Endividamento"],
  ["rentabilidade", "Rentabilidade"],
  ["ciclos", "Prazos e ciclos"],
  ["capital", "Capital de giro"],
  ["dfc", "DFC"],
  ["orcamento", "Orçamento"],
  ["visao", "Visão da empresa"],
];

const ABA_DA_SECAO: Record<string, AbaDeLancamento> = {
  identificacao: "bp",
  balanco: "bp",
  dre: "dre",
  liquidez: "bp",
  endividamento: "bp",
  rentabilidade: "dre",
  ciclos: "bp",
  capital: "bp",
  dfc: "bp",
  orcamento: "orc",
};

const SEM_VALORES: Record<string, number> = {};

export default function Questionario() {
  const { profile, company } = useAuthContext();
  const { toast } = useToast();
  const consulta = useDemonstracoes();

  const [S, setS] = useState<E.EstadoDoQuestionario | null>(null);
  const [salvamento, setSalvamento] = useState<EstadoDeSalvamento>({ texto: "", ruim: false });
  const [msg, setMsg] = useState("");
  const [copia, setCopia] = useState<string | null>(null);
  const [importando, setImportando] = useState(false);
  const [secaoAtiva, setSecaoAtiva] = useState("inicio");
  const [abaAuto, setAbaAuto] = useState<AbaDeLancamento>("bp");
  const [abaFixada, setAbaFixada] = useState<AbaDeLancamento | null>(null);
  const [dockAberto, setDockAberto] = useState(true);

  const raiz = useRef<HTMLDivElement>(null);
  const palco = useRef<HTMLDivElement>(null);
  const banda = useRef<HTMLElement>(null);
  const copiaRef = useRef<HTMLTextAreaElement>(null);
  const sRef = useRef(S);
  sRef.current = S;

  const salv = useRef<ReturnType<typeof criaSalvador<E.EstadoDoQuestionario>> | null>(null);
  if (!salv.current) {
    salv.current = criaSalvador<E.EstadoDoQuestionario>({
      dados: () => sRef.current,
      gravar: (dados) => gravarDemonstracoes(dados),
      aoEstado: setSalvamento,
    });
  }

  const empresa = company?.name ?? "";
  const pessoa = profile?.full_name ?? "";
  const c = useMemo(() => S && E.calcula(S, Q), [S]);
  const pronto = Boolean(S && c);

  useAlturaDoPalco(raiz);
  useAurora(banda, pronto);
  useRevelarSecoes(raiz, pronto);
  usePulsoDosCalculos(palco, c?.valores ?? SEM_VALORES);

  useEffect(() => {
    if (!consulta.data || sRef.current) return;
    const vindo = consulta.data;
    setS(
      vindo.id.responsavel.trim() ? vindo : { ...vindo, id: { ...vindo.id, responsavel: pessoa } },
    );
    setSalvamento({ texto: "Salvamento automático na sua conta", ruim: false });
  }, [consulta.data, pessoa]);

  useEffect(() => {
    const s = salv.current;
    const antesDeFechar = (e: BeforeUnloadEvent) => {
      if (s.pendente) {
        s.salvar();
        e.preventDefault();
      }
    };
    const aoOcultar = () => {
      if (document.visibilityState === "hidden") s.salvar();
    };
    window.addEventListener("beforeunload", antesDeFechar);
    document.addEventListener("visibilitychange", aoOcultar);
    return () => {
      window.removeEventListener("beforeunload", antesDeFechar);
      document.removeEventListener("visibilitychange", aoOcultar);
      s.salvar();
    };
  }, []);

  useEffect(() => {
    if (!pronto || !raiz.current || typeof IntersectionObserver !== "function") return;
    const secoes = raiz.current.querySelectorAll<HTMLElement>("section[id^='df-']");
    if (!secoes.length) return;

    const observador = new IntersectionObserver(
      (entradas) => {
        const visiveis = entradas
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (!visiveis.length) return;
        const id = visiveis[0].target.id.replace(/^df-/, "");
        setSecaoAtiva(id);
        const sugerida = ABA_DA_SECAO[id];
        if (sugerida) setAbaAuto(sugerida);
      },
      { root: raiz.current, rootMargin: "-12% 0px -72% 0px", threshold: 0 },
    );
    for (const secao of secoes) observador.observe(secao);
    return () => observador.disconnect();
  }, [pronto]);

  useEffect(() => {
    if (copia != null) {
      copiaRef.current?.focus();
      copiaRef.current?.select();
    }
  }, [copia]);

  const muda = useCallback((fn: (s: E.EstadoDoQuestionario) => E.EstadoDoQuestionario) => {
    setS(fn);
    salv.current.agenda();
  }, []);

  const setB = useCallback(
    (k: string, y: number, v: string) =>
      muda((s) => ({ ...s, v: s.v.map((o, i) => (i === y ? { ...o, [k]: v } : o)) })),
    [muda],
  );
  const setO = useCallback((k: string, v: string) => muda((s) => ({ ...s, o: { ...s.o, [k]: v } })), [muda]);

  const adicionarItem = useCallback(
    (grupo: string) =>
      muda((s) => {
        if (s.itens.length >= E.MAX_ITENS_PERSONALIZADOS) return s;
        const conta = E.proximaContaPersonalizada(s.itens, grupo);
        return { ...s, itens: [...s.itens, { conta, grupo, nome: "" }] };
      }),
    [muda],
  );

  const renomearItem = useCallback(
    (conta: string, nome: string) =>
      muda((s) => ({
        ...s,
        itens: s.itens.map((i) => (i.conta === conta ? { ...i, nome } : i)),
      })),
    [muda],
  );

  const removerItem = useCallback(
    (conta: string) =>
      muda((s) => {
        const o = { ...s.o };
        delete o[conta];
        return {
          ...s,
          itens: s.itens.filter((i) => i.conta !== conta),
          v: s.v.map((ano) => {
            const copia = { ...ano };
            delete copia[conta];
            return copia;
          }),
          o,
        };
      }),
    [muda],
  );

  const ocultarConta = useCallback(
    (grupo: string, conta: string) =>
      muda((s) => ({
        ...s,
        ocultas: {
          ...s.ocultas,
          [grupo]: [...new Set([...(s.ocultas[grupo] ?? []), conta])],
        },
      })),
    [muda],
  );

  const restaurarGrupo = useCallback(
    (grupo: string) =>
      muda((s) => {
        const ocultas = { ...s.ocultas };
        delete ocultas[grupo];
        return { ...s, ocultas };
      }),
    [muda],
  );
  const setId = (k: string, v: string) => muda((s) => ({ ...s, id: { ...s.id, [k]: v } }));
  const setTxt = (k: string, v: string) => muda((s) => ({ ...s, txt: { ...s.txt, [k]: v } }));

  const irPara = (id: string) => {
    raiz.current?.querySelector(`#df-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const escolherConta = useCallback((conta: string, campo: "saldo" | "orcado") => {
    const orcado = campo === "orcado";
    setAbaFixada(orcado ? "orc" : E.DREK.includes(conta) ? "dre" : "bp");
    setDockAberto(true);
    const alvo = orcado ? `orc-${conta}` : `${conta}-1`;
    requestAnimationFrame(() => {
      const entrada = palco.current?.querySelector<HTMLInputElement>(`[data-input="${alvo}"]`);
      entrada?.focus();
      entrada?.select();
    });
  }, []);

  if (!S || !c) {
    if (consulta.isError) {
      return (
        <div className="df-app">
          <main className="wrap auth-main">
            <div className="card auth-card">
              <h2>Não foi possível abrir o questionário</h2>
              <p className="note">
                {(consulta.error as Error)?.message ||
                  "Não deu para carregar o seu preenchimento. Para não apagar o que já estava salvo, o questionário não foi aberto."}
              </p>
              <button className="btn" type="button" onClick={() => consulta.refetch()}>
                Tentar de novo
              </button>
            </div>
          </main>
        </div>
      );
    }
    return (
      <div className="df-app">
        <main className="wrap auth-main">
          <p className="note">Carregando…</p>
        </main>
      </div>
    );
  }

  const [A0, A1] = E.years(S);
  const aba = abaFixada ?? abaAuto;
  const x = { S, c, A0, A1, aoEscolherConta: escolherConta };

  function copiar() {
    const txt = E.buildText(S, { empresa });
    Promise.resolve()
      .then(() => navigator.clipboard.writeText(txt))
      .then(
        () => {
          setCopia(null);
          setMsg("Questionário copiado.");
        },
        () => {
          setCopia(txt);
          setMsg("Não foi possível copiar automaticamente. O texto está selecionado abaixo: use Ctrl+C.");
        },
      );
  }

  function importaDre({
    valores,
    anos,
  }: {
    valores: (Record<string, string> | null)[];
    anos: Record<string, string>;
  }) {
    setImportando(false);
    muda((s) => ({
      ...s,
      v: s.v.map((o, y) => (valores[y] ? { ...o, ...valores[y] } : o)),
      id: { ...s.id, ...anos },
    }));
    const nomes = [0, 1].filter((y) => valores[y]).map((y) => anos[`ano${y}`] || (y ? A1 : A0));
    toast({
      title: `DRE de ${nomes.join(" e ")} lançada a partir do PDF`,
      description: "Confira os valores na tabela.",
    });
  }

  const campo = (k: string, label: string, placeholder?: string) => (
    <div className="fld">
      <label htmlFor={`df-id-${k}`}>{label}</label>
      <input
        type="text"
        id={`df-id-${k}`}
        autoComplete="off"
        value={S.id[k]}
        placeholder={placeholder}
        onChange={(e) => setId(k, e.target.value)}
      />
    </div>
  );

  const pergunta = (k: string, style?: React.CSSProperties) => (
    <div className="lei">
      <label htmlFor={`df-tx-${k}`}>{E.TXQ[k]}</label>
      <textarea
        id={`df-tx-${k}`}
        value={S.txt[k] || ""}
        style={style}
        onChange={(e) => setTxt(k, e.target.value)}
      />
    </div>
  );

  const analise = (
    id: string,
    eyebrow: string,
    titulo: string,
    apoio: string,
    tabela: unknown,
    chaveDaPergunta: string,
  ) => (
    <section id={`df-${id}`} data-revelar>
      <Sh eyebrow={eyebrow} titulo={titulo}>
        {apoio}
      </Sh>
      <Tabela m={tabela} x={x} />
      {pergunta(chaveDaPergunta)}
    </section>
  );

  return (
    <div className="df-app" ref={raiz}>
      <header className="band" ref={banda}>
        <span className="df-aurora" aria-hidden>
          <i data-mancha />
          <i data-mancha />
          <i data-mancha />
        </span>
        <div className="wrap">
          <div className="kicker">Entregável · Análise das demonstrações contábeis</div>
          <h1>Questionário de Demonstrações Financeiras</h1>
          <div className="co">{empresa || "Sua empresa"}</div>
        </div>
      </header>

      <nav className="toc" aria-label="Seções">
        <div className="wrap">
          <div className="links">
            {LINKS.map(([id, l]) => (
              <button
                key={id}
                type="button"
                aria-current={secaoAtiva === id ? "true" : undefined}
                onClick={() => irPara(id)}
              >
                {l}
              </button>
            ))}
          </div>
          <div className="side">
            <span className={"save-st" + (salvamento.ruim ? " bad" : "")} aria-live="polite">
              {salvamento.texto}
            </span>
            <span className="who">
              <b>{pessoa}</b>
            </span>
          </div>
        </div>
      </nav>

      <div className="df-palco" ref={palco}>
        <Lancamentos
          S={S}
          c={c}
          A0={A0}
          A1={A1}
          aba={aba}
          fixada={abaFixada != null}
          aberto={dockAberto}
          palco={palco}
          setB={setB}
          setO={setO}
          aoAdicionarItem={adicionarItem}
          aoRenomearItem={renomearItem}
          aoRemoverItem={removerItem}
          aoOcultarConta={ocultarConta}
          aoRestaurarGrupo={restaurarGrupo}
          aoFixarAba={setAbaFixada}
          aoSoltarAba={() => setAbaFixada(null)}
          aoAlternar={() => setDockAberto((v) => !v)}
          aoImportarDre={() => setImportando(true)}
        />

        <main>
          <section id="df-inicio" data-revelar>
            <Sh eyebrow="Instruções" titulo="Como preencher">
              Os lançamentos ficam sempre à vista, na coluna de <b>Lançamentos</b>; as análises se
              recalculam ao lado, a cada número que você digita.
            </Sh>
            <div className="card">
              <ol className="steps">
                <li>
                  Em <b>Identificação</b>, informe o segmento, quem está preenchendo e os anos dos
                  dois últimos exercícios.
                </li>
                <li>
                  Na coluna de lançamentos, use a aba <b>Balanço</b> e a aba <b>DRE</b> para lançar
                  os saldos dos dois exercícios, em R$ mil. Com a DRE em PDF do sistema contábil,{" "}
                  <b>Importar DRE (PDF)</b> lê os valores e você confere antes de lançar.
                </li>
                <li>
                  A aba <b>Orçamento</b> guarda o orçado do exercício atual, se a empresa trabalha
                  com orçamento.
                </li>
                <li>
                  Clique em qualquer linha de uma tabela para pular direto ao campo que a alimenta.
                  Responda às perguntas de cada bloco: elas ajudam a consultoria a interpretar os
                  números.
                </li>
              </ol>
              <div className="units">
                <span>
                  Valores: <b>1.350</b> ou <b>1350,5</b> (R$ mil)
                </span>
                <span>
                  Negativos: <b>-140</b> ou <b>(140)</b>
                </span>
                <span>Custos, despesas e deduções: valores positivos</span>
              </div>
              <p className="note" style={{ marginTop: 12 }}>
                Tudo é salvo automaticamente na sua conta da BRL Labs: dá para parar e continuar
                depois, de qualquer computador.
              </p>
            </div>
          </section>

          <section id="df-identificacao" data-revelar>
            <Sh eyebrow="Base do questionário" titulo="Identificação">
              O nome da empresa vem da sua conta. O resto é o contexto que a consultoria usa para ler
              os números.
            </Sh>
            <div className="card fields">
              <div className="fld w2">
                <label htmlFor="df-id-empresa">Empresa</label>
                <input type="text" id="df-id-empresa" value={empresa} readOnly />
              </div>
              {campo("setor", "Segmento")}
              {campo("responsavel", "Responsável pelo preenchimento")}
              {campo("ano0", "Exercício anterior", "20X1")}
              {campo("ano1", "Exercício atual", "20X2")}
            </div>
            <div className="bar">
              <p className="note">
                Tem a DRE em PDF? Importe e confira antes de lançar. Precisa recomeçar? Apague os
                saldos e o orçamento.
              </p>
              <div className="btns">
                <button className="btn" type="button" onClick={() => setImportando(true)}>
                  Importar DRE (PDF)
                </button>
                <BotaoConfirmavel
                  aoConfirmar={() => {
                    muda((s) => ({ ...s, v: [{}, {}], o: {} }));
                    setMsg("Saldos e orçamento apagados.");
                  }}
                >
                  Apagar saldos e orçamento
                </BotaoConfirmavel>
              </div>
            </div>
          </section>

          <section id="df-painel" data-revelar>
            <Sh eyebrow="Painel" titulo="Painel da empresa">
              Indicadores e gráficos calculados a partir dos saldos lançados, com a situação de cada
              indicador no exercício atual.
            </Sh>
            <Painel c={c} A0={A0} A1={A1} />
            <div className="card stack" style={{ gap: 14 }}>
              <h3 style={{ margin: 0 }}>Levar o questionário para fora</h3>
              <div className="btns">
                <button className="btn" type="button" onClick={copiar}>
                  Copiar questionário
                </button>
              </div>
              <p className="msg" aria-live="polite">
                {msg}
              </p>
              {copia != null && (
                <textarea
                  className="copia"
                  ref={copiaRef}
                  aria-label="Questionário para copiar"
                  readOnly
                  value={copia}
                />
              )}
            </div>
          </section>

          {analise(
            "balanco",
            "Demonstrações contábeis",
            "Balanço Patrimonial · análise vertical e horizontal",
            "AV: participação de cada conta no ativo total (ou no passivo + PL). AH: variação do exercício atual sobre o anterior.",
            T.bp,
            "bp",
          )}

          {analise(
            "dre",
            "Demonstrações contábeis",
            "DRE · análise vertical e horizontal",
            "Subtotais da receita líquida ao lucro líquido, com AV sobre a receita líquida. O EBITDA é apurado antes da depreciação, do resultado financeiro e dos tributos sobre o lucro.",
            T.dre,
            "dre",
          )}

          {analise(
            "liquidez",
            "Indicadores",
            "Índices de liquidez",
            "Capacidade de pagar as obrigações com os ativos disponíveis, do curtíssimo ao longo prazo.",
            T.liq,
            "liq",
          )}

          {analise(
            "endividamento",
            "Indicadores",
            "Estrutura de capital e endividamento",
            "Quanto do negócio é financiado por terceiros, em que prazo vence essa dívida e se o resultado sustenta o seu custo.",
            T.end,
            "end",
          )}

          {analise(
            "rentabilidade",
            "Indicadores",
            "Rentabilidade e retorno",
            "Margens sobre a receita líquida e retorno sobre os ativos, o patrimônio e o capital investido.",
            T.rent,
            "rent",
          )}

          {analise(
            "ciclos",
            "Indicadores de atividade",
            "Prazos médios e ciclos",
            "Base de 360 dias sobre saldos finais. PMR sobre a receita bruta; PME e PMP sobre o CMV.",
            T.cic,
            "cic",
          )}

          {analise(
            "capital",
            "Gestão de caixa",
            "Capital de giro · modelo Fleuriet",
            "Contas operacionais (do ciclo do negócio) separadas das financeiras, e a situação de cada exercício nos tipos I a VI.",
            T.cg,
            "cg",
          )}

          <section id="df-dfc" data-revelar>
            <Sh
              eyebrow="Gestão de caixa"
              titulo={`Demonstração do Fluxo de Caixa ${A1} · método direto`}
            >
              As classes brutas de recebimento e pagamento do exercício, na forma do item 18(a) do
              CPC 03 (R2). Cada linha sai do ajuste da DRE pela variação da conta patrimonial
              correspondente: a receita vira recebimento quando se desconta o que ficou em
              Clientes, o CMV vira pagamento quando se somam as compras de estoque e se desconta o
              que ficou em Fornecedores.
            </Sh>
            <Tabela m={T.dfc} x={x} />

            <h3 style={{ marginTop: 26 }}>
              Conciliação do lucro líquido com o caixa das atividades operacionais
            </h3>
            <p className="note" style={{ marginBottom: 12 }}>
              Não é um extra: o item 20A do CPC 03 (R2) torna esta conciliação obrigatória para
              quem apura o fluxo operacional pelo método direto. É o antigo método indireto, e o
              total dela tem de bater, no centavo, com o caixa líquido das atividades operacionais
              acima.
            </p>
            <Tabela m={T.conc} x={x} />

            <p className="note" style={{ marginTop: 12 }}>
              Duas leituras honestas deste plano de contas: os juros e o IR aparecem pelo valor da
              DRE, porque não há conta separada de juros a pagar nem de IR a recolher — o que foi
              provisionado e não pago está dentro da variação de Obrigações e de Outros passivos
              circulantes. E os impostos sobre vendas saem das Deduções da receita, somados às
              obrigações trabalhistas na mesma linha, pelo mesmo motivo.
            </p>
            {pergunta("dfc")}
          </section>

          {analise(
            "orcamento",
            "Planejamento",
            `Orçamento × Realizado · ${A1}`,
            "O orçado vem da aba Orçamento, ao lado. Variação = Realizado − Orçado. Na receita e nos lucros, ficar acima do orçado é favorável; nos custos e despesas, ficar abaixo é favorável.",
            T.orc,
            "orc",
          )}

          <section id="df-visao" data-revelar>
            <Sh eyebrow="Conclusão" titulo="Visão da empresa">
              Para fechar, conte como a empresa enxerga a própria situação e o que planeja.
            </Sh>
            <div className="card stack" style={{ gap: 16 }}>
              {pergunta("diag", { minHeight: 140 })}
              {pergunta("rec", { minHeight: 140 })}
            </div>
            <div className="card">
              <h3>Notas metodológicas</h3>
              <div className="method">
                <p>
                  <b>Saldos.</b> Índices de prazo e retorno usam saldos finais do exercício.
                </p>
                <p>
                  <b>Referências.</b> As faixas de “Bom” e “Atenção” são referências gerais; a
                  leitura deve considerar o setor.
                </p>
                <p>
                  <b>Fleuriet.</b> NCG = ACO − PCO. T = caixa e aplicações − empréstimos de curto
                  prazo. CDG = PL + PNC − ANC.
                </p>
                <p>
                  <b>ROIC.</b> EBIT × (1 − alíquota efetiva de IR/CSLL) ÷ (PL + dívida líquida).
                </p>
                <p>
                  <b>DFC.</b> Aquisições de imobilizado = −(variação do imobilizado + variação do
                  intangível + depreciação). Distribuições = variação das reservas − lucro líquido.
                </p>
              </div>
            </div>
          </section>
        </main>
      </div>

      <footer>
        <div className="wrap">Os indicadores são calculados a partir dos dados lançados pela empresa.</div>
      </footer>

      {importando && <ImportarDre S={S} aoFechar={() => setImportando(false)} aoImportar={importaDre} />}
    </div>
  );
}
