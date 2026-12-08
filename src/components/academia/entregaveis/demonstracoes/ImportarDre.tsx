import { useMemo, useRef, useState } from "react";
import { DREK, nf, years, type EstadoDoQuestionario } from "@/lib/academia/demonstracoes/engine";
import { CAMPOS, apuraDre, interpretaDre, sugereAlvos } from "@/lib/academia/demonstracoes/importaDre";
import { Dialogo } from "./ui";

const MAX_MB = 20;
const reais = (v: number | null) => (v == null ? "—" : (v < 0 ? "(" : "") + nf(Math.abs(v), 2) + (v < 0 ? ")" : ""));
const EXERCICIO = ["exercício anterior", "exercício atual"];

function mensagemErro(err: any) {
  if (err?.name === "PasswordException") {
    return "O PDF está protegido por senha. Gere o relatório sem senha no sistema contábil e tente de novo.";
  }
  if (err?.name === "InvalidPDFException") return "O arquivo não é um PDF válido ou está corrompido.";
  if (/dynamically imported module|module script failed|error loading dynamically/i.test(err?.message || "")) {
    return "Não foi possível carregar o leitor de PDF. Verifique a conexão e tente de novo.";
  }
  return "Não foi possível ler este PDF.";
}

interface ImportarDreProps {
  S: EstadoDoQuestionario;
  aoFechar: () => void;
  aoImportar: (r: { valores: (Record<string, string> | null)[]; anos: Record<string, string> }) => void;
}

export default function ImportarDre({ S, aoFechar, aoImportar }: ImportarDreProps) {
  const anosQ = years(S);
  const [fase, setFase] = useState<"inicio" | "lendo" | "pronto" | "erro">("inicio");
  const [erro, setErro] = useState("");
  const [arquivo, setArquivo] = useState("");
  const [m, setM] = useState<any>(null);
  const [destinos, setDestinos] = useState<Record<string, string | null>>({});
  const [alvos, setAlvos] = useState<(number | null)[]>([]);
  const [escala, setEscala] = useState(1000);
  const inputRef = useRef<HTMLInputElement>(null);
  const leitura = useRef(0);

  async function escolhe(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const n = ++leitura.current;
    setArquivo(f.name);
    setM(null);
    setErro("");
    if (f.size > MAX_MB * 1024 * 1024) {
      setErro(`O arquivo tem mais de ${MAX_MB} MB.`);
      setFase("erro");
      return;
    }
    setFase("lendo");
    try {
      const { lerPdf } = await import("@/lib/academia/demonstracoes/lerPdf");
      const mm = interpretaDre(await lerPdf(f));
      if (n !== leitura.current) return;
      if (!mm.linhas.length) {
        setErro(
          mm.semTexto
            ? "Este PDF não tem texto: parece ser uma imagem ou um documento digitalizado. Use o PDF gerado pelo sistema contábil ou lance os valores à mão."
            : "Não encontramos valores de DRE neste PDF.",
        );
        setFase("erro");
        return;
      }
      setM(mm);
      setDestinos(Object.fromEntries(mm.linhas.map((l: any) => [l.id, l.sugestao])));
      setAlvos(sugereAlvos(mm, S.id));
      setEscala(mm.unidade === "mil" ? 1 : 1000);
      setFase("pronto");
    } catch (err) {
      if (n !== leitura.current) return;
      setErro(mensagemErro(err));
      setFase("erro");
    }
  }

  const res = useMemo(
    () =>
      [0, 1].map((y) => {
        const c = m ? alvos.indexOf(y) : -1;
        return c < 0 ? null : { coluna: c, ...apuraDre(m, { destinos, coluna: c, escala }) };
      }),
    [m, destinos, alvos, escala],
  );
  const ys = [0, 1].filter((y) => res[y]);

  function mudaAlvo(i: number, valor: string) {
    const v = valor === "" ? null : Number(valor);
    setAlvos((a) => a.map((x, j) => (j === i ? v : v != null && x === v ? null : x)));
  }

  const anoColuna = (y: number) => m.colunas[res[y].coluna].ano;
  const anoQ = (y: number) => String(S.id[`ano${y}`] ?? "").trim();
  const anoPrevisto = (y: number, a: string) => anoQ(y) || (a && a !== anoQ(1 - y) ? a : "");
  const novosAnos = () => {
    const anos: Record<string, string> = {};
    for (const y of ys) if (!anoQ(y) && anoPrevisto(y, anoColuna(y))) anos[`ano${y}`] = anoColuna(y);
    return anos;
  };
  const rotuloAno = (y: number) => anoPrevisto(y, anoColuna(y)) || anosQ[y];

  function aplica() {
    aoImportar({ valores: [0, 1].map((y) => (res[y] ? res[y].textos : null)), anos: novosAnos() });
  }

  const contribui = new Set(
    ys.flatMap((y) =>
      [...Object.values(res[y].fontes).flat(), ...res[y].naoLancadas].map((f: any) => f.id),
    ),
  );
  const fora = new Set(ys.flatMap((y) => res[y].naoLancadas.map((f: any) => f.id)));
  const avisos: string[] = [],
    notas: string[] = [];
  if (m) {
    for (const y of ys) {
      const a = anoColuna(y);
      if (a && anoQ(y) && a !== anoQ(y)) {
        avisos.push(
          `A coluna escolhida para o ${EXERCICIO[y]} é de ${a}, mas o ${EXERCICIO[y]} do questionário é ${anoQ(y)}.`,
        );
      }
      if (DREK.some((k) => String(S.v[y][k] ?? "").trim())) {
        notas.push(`A DRE de ${rotuloAno(y)} já tem valores lançados: eles serão substituídos pelos do PDF.`);
      }
    }
    if (ys.some((y) => res[y].conferencias.some((c: any) => !c.ok))) {
      avisos.push(
        "Os valores apurados não batem com os totais do PDF. Confira, na lista de linhas abaixo, em que campo cada uma entra.",
      );
    }
    if (fora.size) {
      avisos.push(
        fora.size === 1
          ? "Uma linha do PDF não foi reconhecida e ficou de fora (destacada abaixo). Escolha o campo dela."
          : `${fora.size} linhas do PDF não foram reconhecidas e ficaram de fora (destacadas abaixo). Escolha o campo delas.`,
      );
    }
    if (!ys.length) avisos.push("Escolha em qual exercício lançar pelo menos uma coluna do PDF.");
  }

  return (
    <Dialogo
      aberto
      aoFechar={aoFechar}
      largo
      titulo="Importar a DRE de um PDF"
      subtitulo="Use o PDF da DRE gerado pelo sistema contábil. O arquivo é lido no seu navegador (não é enviado) e você confere os valores antes de lançar."
    >
      <div className="dlg-b">
        <div className="imp-arq">
          <button className="btn" type="button" disabled={fase === "lendo"} onClick={() => inputRef.current?.click()}>
            {m ? "Escolher outro PDF" : "Escolher o PDF"}
          </button>
          <input ref={inputRef} type="file" accept="application/pdf,.pdf" hidden onChange={escolhe} />
          {arquivo && <span className="nm">{arquivo}</span>}
        </div>
        {fase === "inicio" && (
          <p className="note">
            Funciona com o PDF original da DRE (com texto selecionável), em uma ou mais colunas de exercícios. Os
            valores são convertidos para R$ mil.
          </p>
        )}
        {fase === "lendo" && (
          <p className="msg" aria-live="polite">
            Lendo o PDF…
          </p>
        )}
        {fase === "erro" && (
          <p className="chk bad" role="alert">
            {erro}
          </p>
        )}

        {fase === "pronto" && m && (
          <>
            <div className="imp-info">
              {m.empresa && (
                <span>
                  Empresa <b>{m.empresa}</b>
                </span>
              )}
              {m.cnpj && (
                <span>
                  CNPJ <b>{m.cnpj}</b>
                </span>
              )}
              {m.periodo && (
                <span>
                  Período <b>{m.periodo}</b>
                </span>
              )}
              <span>
                Linhas com valores <b>{m.linhas.length}</b>
              </span>
            </div>

            <div className="form">
              {m.colunas.map((c: any, i: number) => (
                <div className="fld" key={i}>
                  <label htmlFor={`imp-col-${i}`}>
                    {m.colunas.length > 1 ? `Coluna ${i + 1}` : "Coluna de valores"}
                    {c.titulo ? ` · ${c.titulo}` : ""}
                    {c.ano && !c.titulo.includes(c.ano) ? ` (${c.ano})` : ""}
                  </label>
                  <select id={`imp-col-${i}`} value={alvos[i] ?? ""} onChange={(e) => mudaAlvo(i, e.target.value)}>
                    <option value="1">Lançar no exercício atual ({anoPrevisto(1, c.ano) || anosQ[1]})</option>
                    <option value="0">Lançar no exercício anterior ({anoPrevisto(0, c.ano) || anosQ[0]})</option>
                    <option value="">Não importar</option>
                  </select>
                </div>
              ))}
              <div className="fld">
                <label htmlFor="imp-escala">Valores do PDF em</label>
                <select id="imp-escala" value={escala} onChange={(e) => setEscala(Number(e.target.value))}>
                  <option value={1000}>Reais: converter para R$ mil</option>
                  <option value={1}>R$ mil: manter como estão</option>
                </select>
              </div>
            </div>

            {avisos.length > 0 && (
              <div className="imp-avisos">
                {avisos.map((a, i) => (
                  <p key={i} className="chk warn">
                    {a}
                  </p>
                ))}
              </div>
            )}

            {ys.length > 0 && (
              <>
                <h3>O que será lançado na DRE (R$ mil)</h3>
                <div className="tw">
                  <table className="imp">
                    <thead>
                      <tr>
                        <th>Conta do questionário</th>
                        {ys.map((y) => (
                          <th key={y}>
                            {rotuloAno(y)}
                            <small>{EXERCICIO[y]}</small>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {CAMPOS.map(([k, l]) => (
                        <tr key={k}>
                          <td>{l}</td>
                          {ys.map((y) => (
                            <td key={y} className="v">
                              {res[y].textos[k]}
                              {res[y].derivados[k] && (
                                <span className="dv" title="Calculado pela diferença entre os totais do PDF">
                                  calculado
                                </span>
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {ys.some((y) => Object.keys(res[y].derivados).length) && (
                  <p className="note">
                    Calculado: o PDF não traz a conta, e o valor sai da diferença entre os totais dele (ex.: custo =
                    receita líquida − lucro bruto).
                  </p>
                )}
                <div className="imp-avisos">
                  {ys.map((y) => {
                    const cs = res[y].conferencias,
                      ruins = cs.filter((c: any) => !c.ok);
                    if (!cs.length) {
                      return (
                        <p key={y} className="chk warn">
                          {rotuloAno(y)}: o PDF não traz totais para conferir. Revise os valores.
                        </p>
                      );
                    }
                    if (!ruins.length) {
                      return (
                        <p key={y} className="chk good">
                          {rotuloAno(y)}: os totais do PDF conferem (
                          {cs.map((c: any) => c.nome[0].toLowerCase() + c.nome.slice(1)).join(", ")}).
                        </p>
                      );
                    }
                    return ruins.map((c: any) => (
                      <p key={y + c.k} className="chk bad">
                        {rotuloAno(y)} · {c.nome}: no PDF R$ {reais(c.pdf)}, apurado R$ {reais(c.apurado)} (diferença
                        de R$ {reais(c.apurado - c.pdf)}).
                      </p>
                    ));
                  })}
                </div>
              </>
            )}

            <h3>Linhas do PDF</h3>
            <p className="note">
              Valores como estão no PDF. Totais servem para conferência; uma conta detalhada nas linhas de baixo entra
              pelo detalhe.
            </p>
            <div className="tw">
              <table className="imp">
                <thead>
                  <tr>
                    <th>Descrição no PDF</th>
                    {m.colunas.map((c: any, i: number) => (
                      <th key={i}>{c.titulo || `Coluna ${i + 1}`}</th>
                    ))}
                    <th className="l">Lançar em</th>
                  </tr>
                </thead>
                <tbody>
                  {m.linhas.map((l: any) => {
                    const cls = l.tipo !== "conta" ? "t" : fora.has(l.id) ? "fora" : l.filhos.length ? "g" : "";
                    let campo: React.ReactNode;
                    if (l.tipo === "total") campo = <span className="note">Total · conferência</span>;
                    else if (l.tipo === "agregado") campo = <span className="note">Subtotal · não entra</span>;
                    else if (l.filhos.length && !contribui.has(l.id)) {
                      campo = <span className="note">Detalhada abaixo</span>;
                    } else {
                      campo = (
                        <select
                          aria-label={`Campo para ${l.rotulo}`}
                          value={destinos[l.id] ?? ""}
                          onChange={(e) => setDestinos((d) => ({ ...d, [l.id]: e.target.value || null }))}
                        >
                          <option value="">Não lançar</option>
                          {CAMPOS.map(([k, n]) => (
                            <option key={k} value={k}>
                              {n}
                            </option>
                          ))}
                          {l.sugestao === "resfin" && (
                            <option value="resfin">Resultado financeiro (receita ou despesa, pelo sinal)</option>
                          )}
                        </select>
                      );
                    }
                    return (
                      <tr key={l.id} className={cls}>
                        <td style={{ paddingLeft: 10 + l.prof * 16 }}>{l.rotulo}</td>
                        {l.valores.map((v: number, i: number) => (
                          <td key={i} className="v">
                            {reais(v)}
                          </td>
                        ))}
                        <td className="l">{campo}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
      <div className="dlg-f">
        <p className="msg">{notas.join(" ")}</p>
        <button className="btn" type="button" onClick={aoFechar}>
          Cancelar
        </button>
        <button className="btn primary" type="button" disabled={fase !== "pronto" || !ys.length} onClick={aplica}>
          Lançar na DRE
        </button>
      </div>
    </Dialogo>
  );
}
