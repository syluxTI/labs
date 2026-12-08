import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PosicaoNome } from "@/lib/academia/certificado";

/**
 * Marca onde o nome do aluno é escrito, clicando no próprio certificado.
 *
 * A primeira página do PDF é desenhada num canvas e o admin clica (ou arrasta)
 * em cima da linha em branco. O nome de exemplo aparece na hora, no ponto
 * marcado, com o tamanho escolhido.
 *
 * A alternativa que isto substitui era digitar a altura em porcentagem, baixar
 * uma prévia, abrir e conferir — um ciclo que ninguém acerta de primeira e que
 * se repete a cada ajuste.
 *
 * As posições são guardadas em PORCENTAGEM, não em pixels: o canvas muda de
 * tamanho com a janela, e o PDF tem as dimensões dele. Porcentagem é a única
 * unidade que sobrevive aos dois.
 */

interface PosicionadorNomeProps {
  /** Bytes do PDF da arte. */
  pdfBytes: ArrayBuffer | null;
  nomeExemplo: string;
  posicao: PosicaoNome;
  onChange: (p: PosicaoNome) => void;
}

export function PosicionadorNome({
  pdfBytes,
  nomeExemplo,
  posicao,
  onChange,
}: PosicionadorNomeProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [arrastando, setArrastando] = useState(false);
  /** Altura do canvas em pixels, para escalar o tamanho da fonte na prévia. */
  const [alturaPx, setAlturaPx] = useState(0);
  /** Altura da página do PDF em pontos — a régua real do documento. */
  const [alturaPdf, setAlturaPdf] = useState(0);

  useEffect(() => {
    let cancelado = false;
    if (!pdfBytes) return;

    (async () => {
      setCarregando(true);
      setErro(null);
      try {
        // Import dinâmico: o pdf.js é pesado e só o admin desta tela precisa
        // dele — não deve entrar no bundle que o aluno baixa.
        const pdfjs = await import("pdfjs-dist");
        const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
        pdfjs.GlobalWorkerOptions.workerSrc = worker.default;

        // O pdf.js consome o buffer; uma cópia evita "detached ArrayBuffer" se
        // o mesmo arquivo for desenhado de novo.
        const doc = await pdfjs.getDocument({ data: pdfBytes.slice(0) }).promise;
        const pagina = await doc.getPage(1);

        const escalaBase = pagina.getViewport({ scale: 1 });
        const largura = boxRef.current?.clientWidth ?? 800;
        const escala = largura / escalaBase.width;
        const viewport = pagina.getViewport({ scale: escala });

        const canvas = canvasRef.current;
        if (!canvas || cancelado) return;
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        await pagina.render({ canvas, canvasContext: ctx, viewport }).promise;
        if (cancelado) return;
        setAlturaPx(viewport.height);
        setAlturaPdf(escalaBase.height);
      } catch (e) {
        if (!cancelado) {
          setErro(e instanceof Error ? e.message : "Não foi possível desenhar o PDF");
        }
      } finally {
        if (!cancelado) setCarregando(false);
      }
    })();

    return () => {
      cancelado = true;
    };
  }, [pdfBytes]);

  const marcar = useCallback(
    (clientX: number, clientY: number) => {
      const box = boxRef.current;
      if (!box) return;
      const r = box.getBoundingClientRect();
      const xPct = ((clientX - r.left) / r.width) * 100;
      const topoPct = ((clientY - r.top) / r.height) * 100;
      onChange({
        ...posicao,
        xPct: Math.min(100, Math.max(0, Number(xPct.toFixed(2)))),
        topoPct: Math.min(100, Math.max(0, Number(topoPct.toFixed(2)))),
      });
    },
    [onChange, posicao],
  );

  // O tamanho na tela precisa acompanhar a escala do canvas, senão a prévia
  // mente: 28pt num PDF de 595pt de altura não é 28px numa caixa de 400px.
  const tamanhoNaTela =
    alturaPdf > 0 && alturaPx > 0 ? (posicao.tamanho * alturaPx) / alturaPdf : posicao.tamanho;

  if (!pdfBytes) return null;

  return (
    <div className="space-y-2">
      <div
        ref={boxRef}
        className={cn(
          "relative w-full cursor-crosshair overflow-hidden rounded-lg border border-border bg-muted/30 select-none",
          arrastando && "ring-2 ring-brl-primary",
        )}
        onPointerDown={(e) => {
          setArrastando(true);
          e.currentTarget.setPointerCapture(e.pointerId);
          marcar(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (arrastando) marcar(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          setArrastando(false);
          e.currentTarget.releasePointerCapture(e.pointerId);
        }}
      >
        <canvas ref={canvasRef} className="block w-full" />

        {carregando && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/60">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        )}

        {!carregando && !erro && (
          <>
            {/* Guia horizontal: mostra a LINHA onde o nome vai cair, que é o
                que o olho procura na arte. */}
            <div
              className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-brl-primary/50"
              style={{ top: `${posicao.topoPct}%` }}
            />
            <span
              className="pointer-events-none absolute whitespace-nowrap font-medium text-[#2b2b2b]"
              style={{
                left: `${posicao.xPct}%`,
                top: `${posicao.topoPct}%`,
                transform: "translate(-50%, -100%)",
                fontSize: `${tamanhoNaTela}px`,
                lineHeight: 1,
              }}
            >
              {nomeExemplo}
            </span>
          </>
        )}
      </div>

      {erro ? (
        <p className="text-xs text-destructive">{erro}</p>
      ) : (
        <p className="text-xs text-muted-foreground">
          Clique (ou arraste) em cima da linha do nome. A linha tracejada é onde a base do
          texto vai ficar.
        </p>
      )}
    </div>
  );
}
