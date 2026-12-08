import { memo, useRef, type RefObject } from "react";
import { ChevronDown, FileUp, Plus, RotateCcw, Trash } from "lucide-react";
import {
  BPG,
  BPK,
  DREIN,
  DREK,
  M,
  type Calculo,
  type EstadoDoQuestionario,
  type ItemPersonalizado,
} from "@/lib/academia/demonstracoes/engine";
import { realcaConta, useEntradaDasLinhas } from "./animacoes";
import { Button } from "@/components/ui/button";

export type AbaDeLancamento = "bp" | "dre" | "orc";

export const ABAS: { id: AbaDeLancamento; rotulo: string }[] = [
  { id: "bp", rotulo: "Balanço" },
  { id: "dre", rotulo: "DRE" },
  { id: "orc", rotulo: "Orçamento" },
];
const CampoSaldo = memo(function CampoSaldo({
  conta,
  ano,
  valor,
  aria,
  aoMudar,
  aoFocar,
}: {
  conta: string;
  ano: number;
  valor: string;
  aria: string;
  aoMudar: (k: string, y: number, v: string) => void;
  aoFocar: (k: string) => void;
}) {
  return (
    <input
      className="df-campo"
      type="text"
      inputMode="decimal"
      autoComplete="off"
      aria-label={aria}
      data-input={`${conta}-${ano}`}
      value={valor}
      onFocus={() => aoFocar(conta)}
      onChange={(e) => aoMudar(conta, ano, e.target.value)}
    />
  );
});

const CampoOrcado = memo(function CampoOrcado({
  conta,
  valor,
  aria,
  aoMudar,
}: {
  conta: string;
  valor: string;
  aria: string;
  aoMudar: (k: string, v: string) => void;
}) {
  return (
    <input
      className="df-campo"
      type="text"
      inputMode="decimal"
      autoComplete="off"
      aria-label={aria}
      data-input={`orc-${conta}`}
      value={valor}
      onChange={(e) => aoMudar(conta, e.target.value)}
    />
  );
});

export interface LancamentosProps {
  S: EstadoDoQuestionario;
  c: Calculo;
  A0: string;
  A1: string;
  aba: AbaDeLancamento;
  fixada: boolean;
  aberto: boolean;
  palco: RefObject<HTMLElement>;
  setB: (k: string, y: number, v: string) => void;
  setO: (k: string, v: string) => void;
  aoAdicionarItem: (grupo: string) => void;
  aoRenomearItem: (conta: string, nome: string) => void;
  aoRemoverItem: (conta: string) => void;
  aoOcultarConta: (grupo: string, conta: string) => void;
  aoRestaurarGrupo: (grupo: string) => void;
  aoFixarAba: (aba: AbaDeLancamento) => void;
  aoSoltarAba: () => void;
  aoAlternar: () => void;
  aoImportarDre: () => void;
}

export default function Lancamentos({
  S,
  c,
  A0,
  A1,
  aba,
  fixada,
  aberto,
  palco,
  setB,
  setO,
  aoAdicionarItem,
  aoRenomearItem,
  aoRemoverItem,
  aoOcultarConta,
  aoRestaurarGrupo,
  aoFixarAba,
  aoSoltarAba,
  aoAlternar,
  aoImportarDre,
}: LancamentosProps) {
  const corpo = useRef<HTMLDivElement>(null);
  useEntradaDasLinhas(corpo, aba);

  const itensDoGrupo = (grupo: string): ItemPersonalizado[] =>
    S.itens.filter((item) => item.grupo === grupo);

  const estaOculta = (grupo: string, conta: string) =>
    (S.ocultas[grupo] ?? []).includes(conta);

  const focar = (conta: string) => realcaConta(palco.current, conta);

  const chaves = aba === "bp" ? BPK : DREK;
  const preenchidos =
    aba === "orc"
      ? DREK.filter((k) => String(S.o[k] ?? "").trim()).length
      : chaves.filter((k) => [0, 1].some((y) => String(S.v[y][k] ?? "").trim())).length;

  const saldo = (conta: string, ano: number, nome?: string) => (
    <CampoSaldo
      conta={conta}
      ano={ano}
      valor={S.v[ano][conta] ?? ""}
      aria={`${nome ?? nomeDaConta(conta)} · ${ano ? A1 : A0}`}
      aoMudar={setB}
      aoFocar={focar}
    />
  );

  const renderItensExtras = (grupo: string) => (
    <>
      {itensDoGrupo(grupo).map((item) => (
        <div className="df-lin df-lin-novo" key={item.conta} data-lancamento>
          <input
            className="df-lin-nome df-lin-input"
            type="text"
            placeholder="Nome do novo lançamento..."
            value={item.nome}
            autoComplete="off"
            onChange={(e) => aoRenomearItem(item.conta, e.target.value)}
          />

          {aba === "orc" ? (
            <CampoOrcado
              conta={item.conta}
              valor={S.o[item.conta] ?? ""}
              aria={`Orçado · ${item.nome || "Novo lançamento"}`}
              aoMudar={setO}
            />
          ) : (
            <>
              {saldo(item.conta, 0, item.nome || "Novo lançamento")}
              {saldo(item.conta, 1, item.nome || "Novo lançamento")}
            </>
          )}

          <div className="flex justify-end df-lin-trash gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={`Remover ${item.nome || "novo lançamento"}`}
              onClick={() => aoRemoverItem(item.conta)}
            >
              <Trash />
            </Button>
          </div>
        </div>
      ))}
    </>
  );

  const cabecalhoGrupo = (
    grupo: string,
    titulo: string,
    resumo?: React.ReactNode
  ) => {
    const ocultas = (S.ocultas[grupo] ?? []).length;
    return (
      <div className="df-grupo-cab" data-lancamento>
        <div className="df-grupo-titulo">
          <span>{titulo}</span>
          {resumo && <b>{resumo}</b>}
        </div>
        <div className="df-grupo-acoes">
          {ocultas > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={`Restaurar ${ocultas} conta(s) escondida(s) em ${titulo}`}
              title={`Restaurar ${ocultas} conta(s) escondida(s)`}
              onClick={() => aoRestaurarGrupo(grupo)}
            >
              <RotateCcw size={15} />
              <span className="df-grupo-contador">{ocultas}</span>
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`Adicionar item em ${titulo}`}
            title={`Adicionar item em ${titulo}`}
            onClick={() => aoAdicionarItem(grupo)}
          >
            <Plus size={17} />
          </Button>
        </div>
      </div>
    );
  };

  const botaoExcluir = (grupo: string, conta: string, nome: string) => (
    <div className="flex justify-end df-lin-trash gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-label={`Esconder ${nome}`}
        title="Esconder esta conta"
        onClick={() => aoOcultarConta(grupo, conta)}
      >
        <Trash />
      </Button>
    </div>
  );
  return (
    <aside className="df-dock" data-aberto={aberto} aria-label="Lançamentos">
      <div className="df-dock-topo">
        <div className="df-abas" role="tablist" aria-label="O que lançar">
          {ABAS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={aba === item.id}
              aria-controls="df-lancamentos"
              className="df-aba"
              onClick={() => aoFixarAba(item.id)}
            >
              {item.rotulo}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="df-dock-chave"
          aria-expanded={aberto}
          onClick={aoAlternar}
        >
          <ChevronDown className="df-chevron" aria-hidden />
          <span className="sr">{aberto ? "Recolher lançamentos" : "Abrir lançamentos"}</span>
        </button>
      </div>

      <div className="df-dock-corpo" id="df-lancamentos" role="tabpanel" ref={corpo}>
        <div className="df-dock-cab" data-colunas={aba === "orc" ? 1 : 2}>
          <span>Conta</span>
          {aba === "orc" ? <span>Orçado</span> : <span>{A0}</span>}
          {aba !== "orc" && <span>{A1}</span>}
        </div>

        {aba === "bp" &&
          BPG.map((G) => (
            <div className="df-grupo" key={G.k}>
              <div className="df-grupo-cab" data-lancamento>
                {cabecalhoGrupo(
                  String(G.k),
                  G.l,
                  `${c.R[0].has ? M(c.R[0][G.k]) : "—"} · ${c.R[1].has ? M(c.R[1][G.k]) : "—"
                  }`
                )}
              </div>
              {G.it
                .filter(([k]) => !estaOculta(String(G.k), k))
                .map(([k, l]) => (
                  <div className="df-lin" key={k} data-lancamento>
                    <span className="df-lin-nome" title={l}>
                      {l}
                    </span>

                    {saldo(k, 0)}
                    {saldo(k, 1)}

                    {botaoExcluir(String(G.k), k, l)}
                  </div>
                ))}
              {renderItensExtras(String(G.k))}
            </div>
          ))}

        {aba === "dre" && (
          <div className="df-grupo">
            {cabecalhoGrupo("dre", "Demonstração do Resultado")}
            {DREIN
              .filter(([k]) => !estaOculta("dre", k))
              .map(([k, , l]) => (
                <div className="df-lin" key={k} data-lancamento>
                  <span className="df-lin-nome" title={l}>
                    {l}
                  </span>

                  {saldo(k, 0)}
                  {saldo(k, 1)}

                  {botaoExcluir("dre", k, l)}
                </div>
              ))}
            {renderItensExtras("dre")}
          </div>
        )}

        {aba === "orc" && (
          <div className="df-grupo">
            {cabecalhoGrupo("orc", "Orçamento")}
            <p className="df-dock-nota" data-lancamento>
              O orçamento do exercício atual ({A1}), se a empresa trabalha com um.
            </p>
            {DREIN
              .filter(([k]) => !estaOculta("orc", k))
              .map(([k, , l]) => (
                <div
                  className="df-lin"
                  data-colunas={1}
                  key={k}
                  data-lancamento
                >
                  <span className="df-lin-nome" title={l}>
                    {l}
                  </span>

                  <CampoOrcado
                    conta={k}
                    valor={S.o[k] ?? ""}
                    aria={`Orçado · ${l}`}
                    aoMudar={setO}
                  />

                  {botaoExcluir("orc", k, l)}
                </div>
              ))}
            {renderItensExtras("orc")}
          </div>
        )}
      </div>

      <div className="df-dock-pe">
        <div className="df-dock-medida">
          <div className="df-trilho">
            <i style={{ width: `${(preenchidos / chaves.length) * 100}%` }} />
          </div>
          <span>
            {preenchidos}/{chaves.length} contas
          </span>
        </div>

        {aba === "bp" &&
          [0, 1].map((y) => {
            const r = c.R[y];
            if (!r.has) return null;
            const diferenca = r.AT - r.PT;
            const fecha = Math.abs(diferenca) <= 0.5;
            return (
              <p key={y} className={"df-conferencia " + (fecha ? "good" : "bad")}>
                {y ? A1 : A0}: {fecha ? "o balanço fecha" : `fora por R$ ${M(diferenca)} mil`}
              </p>
            );
          })}

        {aba === "dre" && (
          <>
            <div className="df-dock-resumo">
              {(
                [
                  ["Receita líquida", "RL"],
                  ["EBITDA", "EBITDA"],
                  ["Lucro líquido", "LL"],
                ] as [string, string][]
              ).map(([rotulo, k]) => (
                <span key={k}>
                  {rotulo} <b>{c.R[1].has ? M(c.R[1][k]) : "—"}</b>
                </span>
              ))}
            </div>
            <button type="button" className="df-dock-acao" onClick={aoImportarDre}>
              <FileUp className="df-icone" aria-hidden />
              Importar DRE (PDF)
            </button>
          </>
        )}

        {fixada && (
          <button type="button" className="df-dock-link" onClick={aoSoltarAba}>
            Acompanhar a seção que estou lendo
          </button>
        )}
      </div>
    </aside >
  );
}

const NOMES: Record<string, string> = {};
for (const G of BPG) for (const [k, l] of G.it) NOMES[k] = l;
for (const [k, , l] of DREIN) NOMES[k] = l;

function nomeDaConta(conta: string) {
  return NOMES[conta] ?? conta;
}
