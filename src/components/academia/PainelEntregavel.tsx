import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentType,
} from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuthContext } from "@/contexts/AuthContext";
import { useTheme } from "next-themes";
import { useToast } from "@/hooks/use-toast";
import type { ComponenteDoEntregavel, Entregavel } from "@/data/academia/entregaveis";
import {
  documentoGuardado,
  ehDadosDoEntregavel,
  ehMensagemDoFilho,
  mensagemDeAbertura,
  mensagemDeErro,
  mensagemDeFlush,
  mensagemDeResposta,
  montarSessao,
  type DadosDoEntregavel,
} from "@/lib/academia/entregavel-ponte";
import {
  useEntregavelDados,
  useGravarEntregavelDados,
  usePreenchimentoDeTodos,
} from "@/hooks/academia/useEntregavelDados";
import { useEntregavelRelacional } from "@/hooks/academia/useEntregavelRelacional";
import { useRetanguloDaArea, type Retangulo } from "./AreaPrincipal";

const ENTRADA = 0.62;
const SAIDA = 0.44;

const CONTEUDOS: Record<ComponenteDoEntregavel, ComponentType> = {
  "demonstracoes-financeiras": lazy(
    () => import("@/components/academia/entregaveis/demonstracoes/Questionario"),
  ),
  "indicadores-comerciais": lazy(
    () => import("@/components/academia/entregaveis/comercial/Indicadores"),
  ),
};

interface Matavel {
  kill: () => void;
}

export interface PainelEntregavelProps {
  entregavel: Entregavel;
  origem: Retangulo | null;
  onFechado: () => void;
}

type Fase = "abrindo" | "aberto" | "fechando";

function semMovimento() {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function posicaoDoFechar(area: Retangulo | null) {
  if (!area) return { top: 16, left: 16, coluna: false };
  if (area.left >= 108) {
    return { top: area.top + area.height / 2 - 36, left: area.left - 78, coluna: true };
  }
  return {
    top: Math.max(8, area.top - 50),
    left: Math.max(8, area.left + area.width - 120),
    coluna: false,
  };
}

function pontoDePartida(origem: Retangulo | null, area: Retangulo): Retangulo {
  if (origem) return origem;
  return { ...area, top: area.top + area.height / 2 - 60, height: 120 };
}

export function PainelEntregavel({ entregavel, origem, onFechado }: PainelEntregavelProps) {
  const area = useRetanguloDaArea();
  const { user, profile, company, isStaff } = useAuthContext();
  const { toast } = useToast();
  const { resolvedTheme } = useTheme();
  const relacional = useEntregavelRelacional(entregavel.id);
  const Conteudo = entregavel.componente ? CONTEUDOS[entregavel.componente] : null;

  const painel = useRef<HTMLDivElement>(null);
  const conteudo = useRef<HTMLDivElement>(null);
  const moldura = useRef<HTMLIFrameElement>(null);
  const veu = useRef<HTMLDivElement>(null);
  const botao = useRef<HTMLButtonElement>(null);
  const linha = useRef<Matavel | null>(null);

  const [fase, setFase] = useState<Fase>("abrindo");
  const [carregando, setCarregando] = useState(true);

  const {
    matriculaId,
    dados,
    isLoading: dadosCarregando,
    naoLeu,
    recarregar,
  } = useEntregavelDados(Conteudo || relacional.disponivel ? null : entregavel.id);
  const gravar = useGravarEntregavelDados(entregavel.id, matriculaId);
  const todos = usePreenchimentoDeTodos(entregavel.id, isStaff && !Conteudo);

  const dadosIniciais = useRef<DadosDoEntregavel>({});
  const avisouFalha = useRef(false);
  if (!dadosCarregando) dadosIniciais.current = dados;

  const fechar = useCallback(() => {
    moldura.current?.contentWindow?.postMessage(mensagemDeFlush(), "*");
    setFase("fechando");
  }, []);

  useLayoutEffect(() => {
    if (fase !== "abrindo" || !area || !painel.current) return;
    let cancelado = false;

    const rodar = async () => {
      const { gsap } = await import("gsap");
      if (cancelado || !painel.current || !area) return;

      const alvo = painel.current;
      const inicio = pontoDePartida(origem, area);

      gsap.set(alvo, {
        top: area.top,
        left: area.left,
        width: area.width,
        height: area.height,
      });

      if (semMovimento()) {
        gsap.set(alvo, { opacity: 1, x: 0, y: 0, scaleX: 1, scaleY: 1, borderRadius: 0 });
        if (veu.current) gsap.set(veu.current, { opacity: 1 });
        if (conteudo.current) gsap.set(conteudo.current, { opacity: 1, y: 0 });
        if (botao.current) gsap.set(botao.current, { opacity: 1, x: 0, scale: 1 });
        setFase("aberto");
        return;
      }

      const tl = gsap.timeline({
        defaults: { ease: "expo.inOut" },
        onComplete: () => {
          if (!cancelado) setFase("aberto");
        },
      });
      linha.current = tl;

      tl.fromTo(
        alvo,
        {
          opacity: 0.4,
          x: inicio.left - area.left,
          y: inicio.top - area.top,
          scaleX: inicio.width / area.width,
          scaleY: inicio.height / area.height,
          transformOrigin: "0 0",
          borderRadius: 24,
        },
        { opacity: 1, x: 0, y: 0, scaleX: 1, scaleY: 1, borderRadius: 0, duration: ENTRADA },
      );

      if (veu.current) {
        tl.fromTo(veu.current, { opacity: 0 }, { opacity: 1, duration: 0.3 }, 0);
      }
      if (conteudo.current) {
        tl.fromTo(
          conteudo.current,
          { opacity: 0, y: 20 },
          { opacity: 1, y: 0, duration: 0.42, ease: "power2.out" },
          ENTRADA * 0.55,
        );
      }
      if (botao.current) {
        tl.fromTo(
          botao.current,
          { opacity: 0, x: -24, scale: 0.8 },
          { opacity: 1, x: 0, scale: 1, duration: 0.4, ease: "back.out(2)" },
          ENTRADA * 0.7,
        );
      }
    };

    rodar();

    return () => {
      cancelado = true;
      linha.current?.kill();
      linha.current = null;
    };
  }, [fase, area, origem]);

  useEffect(() => {
    if (fase !== "fechando") return;
    if (!area || !painel.current) {
      onFechado();
      return;
    }
    let cancelado = false;

    const rodar = async () => {
      const { gsap } = await import("gsap");
      if (cancelado || !painel.current || !area) return;

      if (semMovimento()) {
        onFechado();
        return;
      }

      const alvo = painel.current;
      const destino = pontoDePartida(origem, area);

      const tl = gsap.timeline({
        defaults: { ease: "expo.inOut" },
        onComplete: () => {
          if (!cancelado) onFechado();
        },
      });
      linha.current = tl;

      if (botao.current) {
        tl.to(botao.current, { opacity: 0, x: -20, scale: 0.8, duration: 0.2 }, 0);
      }
      if (conteudo.current) {
        tl.to(conteudo.current, { opacity: 0, y: 12, duration: 0.24, ease: "power2.in" }, 0);
      }
      tl.to(
        alvo,
        {
          opacity: 0.2,
          x: destino.left - area.left,
          y: destino.top - area.top,
          scaleX: destino.width / area.width,
          scaleY: destino.height / area.height,
          transformOrigin: "0 0",
          borderRadius: 24,
          duration: SAIDA,
        },
        0.08,
      );
      if (veu.current) {
        tl.to(veu.current, { opacity: 0, duration: SAIDA * 0.8 }, 0.1);
      }
    };

    rodar();

    return () => {
      cancelado = true;
    };
  }, [fase, area, origem, onFechado]);

  useEffect(() => {
    if (fase !== "aberto" || !area || !painel.current) return;
    const alvo = painel.current;
    alvo.style.top = `${area.top}px`;
    alvo.style.left = `${area.left}px`;
    alvo.style.width = `${area.width}px`;
    alvo.style.height = `${area.height}px`;
  }, [area, fase]);

  useEffect(() => {
    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") fechar();
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [fechar]);

  const sessaoRef = useRef({ user, profile, company, isStaff, matriculaId, resolvedTheme });
  sessaoRef.current = { user, profile, company, isStaff, matriculaId, resolvedTheme };
  const relacionalRef = useRef(relacional);
  relacionalRef.current = relacional;
  const todosRef = useRef(todos.data);
  todosRef.current = todos.data;
  const gravarRef = useRef(gravar);
  gravarRef.current = gravar;
  const toastRef = useRef(toast);
  toastRef.current = toast;

  useEffect(() => {
    const responder = (janela: Window, mensagem: unknown) => janela.postMessage(mensagem, "*");

    const aoReceber = (evento: MessageEvent) => {
      const janela = moldura.current?.contentWindow;
      if (!janela || evento.source !== janela) return;
      if (!ehMensagemDoFilho(evento.data)) return;
      const mensagem = evento.data;
      const atual = sessaoRef.current;

      if (mensagem.tipo === "ola") {
        const sessao = montarSessao({
          userId: atual.user?.id ?? null,
          nome: atual.profile?.full_name ?? "",
          email: atual.profile?.email ?? atual.user?.email ?? "",
          empresa: atual.company?.name ?? "",
          ehEquipe: atual.isStaff,
          podeEscrever: relacionalRef.current.disponivel
            ? Boolean(atual.user?.id)
            : Boolean(atual.matriculaId),
          tema: atual.resolvedTheme === "dark" ? "dark" : "light",
        });
        responder(janela, mensagemDeAbertura(sessao, dadosIniciais.current));
        return;
      }

      if (mensagem.tipo === "fechar") {
        fechar();
        return;
      }

      if (mensagem.tipo === "ler") {
        relacionalRef.current
          .ler()
          .then((valor) => responder(janela, mensagemDeResposta(mensagem.id, valor)))
          .catch((erro: Error) => responder(janela, mensagemDeErro(mensagem.id, erro.message)));
        return;
      }

      if (mensagem.tipo === "salvar") {
        relacionalRef.current
          .salvar(mensagem.estado)
          .then(() => responder(janela, mensagemDeResposta(mensagem.id, true)))
          .catch((erro: Error) => {
            responder(janela, mensagemDeErro(mensagem.id, erro.message));
            if (avisouFalha.current) return;
            avisouFalha.current = true;
            toastRef.current({
              title: "Não deu para salvar",
              description: erro.message,
              variant: "destructive",
            });
          });
        return;
      }

      if (mensagem.tipo === "falhou-gravacao") {
        if (avisouFalha.current) return;
        avisouFalha.current = true;
        toastRef.current({
          title: "Não deu para salvar agora",
          description: "O que você preencheu segue na tela. Tente de novo em instantes.",
          variant: "destructive",
        });
        return;
      }

      if (mensagem.tipo === "gravar") {
        if (!ehDadosDoEntregavel(mensagem.dados)) {
          responder(janela, mensagemDeErro(mensagem.id, "Formato inesperado"));
          return;
        }
        gravarRef.current
          .mutateAsync(mensagem.dados)
          .then(() => responder(janela, mensagemDeResposta(mensagem.id, true)))
          .catch((erro: Error) => {
            responder(janela, mensagemDeErro(mensagem.id, erro.message));
            if (avisouFalha.current) return;
            avisouFalha.current = true;
            toastRef.current({
              title: "Não deu para salvar",
              description: erro.message,
              variant: "destructive",
            });
          });
        return;
      }

      if (mensagem.tipo === "perfis") {
        const mapa: Record<string, { name: string }> = {};
        if (atual.user?.id) mapa[atual.user.id] = { name: atual.profile?.full_name ?? "" };
        if (atual.matriculaId) {
          mapa[atual.matriculaId] = { name: atual.profile?.full_name ?? "" };
        }
        for (const registro of todosRef.current ?? []) {
          mapa[registro.matricula_id] = { name: registro.aluno };
        }
        responder(janela, mensagemDeResposta(mensagem.id, mapa));
        return;
      }

      if (mensagem.tipo === "colecao") {
        const linhas = (todosRef.current ?? []).map((registro) => ({
          id: registro.matricula_id,
          dados: documentoGuardado(registro.dados),
        }));
        responder(janela, mensagemDeResposta(mensagem.id, linhas));
        return;
      }

      if (mensagem.tipo === "documento") {
        const id = mensagem.caminho.split("/").pop() ?? "";
        const achado = (todosRef.current ?? []).find((r) => r.matricula_id === id);
        responder(
          janela,
          mensagemDeResposta(mensagem.id, achado ? documentoGuardado(achado.dados) : null),
        );
      }
    };

    window.addEventListener("message", aoReceber);
    return () => window.removeEventListener("message", aoReceber);
  }, [fechar]);

  if (typeof document === "undefined") return null;

  const fechaBotao = posicaoDoFechar(area);

  return createPortal(
    <>
      <div
        ref={veu}
        onClick={fechar}
        aria-hidden
        className="fixed inset-0 z-[55] bg-background/70 backdrop-blur-sm"
        style={{ opacity: 0 }}
      />

      <div
        ref={painel}
        role="dialog"
        aria-modal="true"
        aria-label={entregavel.titulo}
        className="fixed z-[60] overflow-hidden bg-card shadow-2xl ring-1 ring-border/60"
        style={{ opacity: 0 }}
      >
        <div ref={conteudo} className="relative h-full w-full" style={{ opacity: 0 }}>
          {!Conteudo && (dadosCarregando || carregando) && (
            <div className="absolute inset-0 flex flex-col gap-3 p-6" aria-hidden>
              <div className="h-7 w-64 animate-pulse rounded bg-muted" />
              <div className="h-4 w-full max-w-xl animate-pulse rounded bg-muted" />
              <div className="h-4 w-3/4 max-w-lg animate-pulse rounded bg-muted" />
              <div className="mt-4 flex-1 animate-pulse rounded-xl bg-muted/70" />
            </div>
          )}

          {!Conteudo && naoLeu && (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-card p-8 text-center">
              <p className="max-w-md text-sm text-muted-foreground">
                Não deu para carregar o seu preenchimento. Para não apagar o que já estava
                salvo, o entregável não foi aberto.
              </p>
              <button
                type="button"
                onClick={() => recarregar()}
                className="rounded-lg bg-[hsl(var(--brl-primary))] px-4 py-2 text-sm font-semibold text-white"
              >
                Tentar de novo
              </button>
            </div>
          )}

          {Conteudo && (
            <Suspense fallback={null}>
              <Conteudo />
            </Suspense>
          )}

          {!Conteudo && !dadosCarregando && !naoLeu && entregavel.pagina && (
            <iframe
              ref={moldura}
              src={entregavel.pagina}
              title={entregavel.titulo}
              onLoad={() => setCarregando(false)}
              allow="clipboard-write"
              className={cn(
                "h-full w-full border-0 bg-card transition-opacity duration-300",
                carregando ? "pointer-events-none opacity-0" : "opacity-100",
              )}
            />
          )}

          {!Conteudo && !matriculaId && !relacional.disponivel && !dadosCarregando && !naoLeu && (
            <p className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-amber-500/90 px-4 py-2 text-center text-xs font-medium text-amber-950">
              Sem matrícula ativa: este é o modelo em branco e nada digitado aqui será salvo.
            </p>
          )}
        </div>
      </div>

      <button
        ref={botao}
        type="button"
        onClick={fechar}
        aria-label={`Fechar ${entregavel.titulo}`}
        className={cn(
          "academia-vidro fixed z-[61] flex items-center justify-center gap-2 rounded-xl text-sm font-semibold text-foreground shadow-lg",
          "transition-colors hover:text-[hsl(var(--brl-primary))]",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--brl-primary))]",
          fechaBotao.coluna ? "w-[68px] flex-col gap-1.5 px-2 py-3" : "px-4 py-2.5",
        )}
        style={{ top: fechaBotao.top, left: fechaBotao.left, opacity: 0 }}
      >
        <X className="h-4 w-4" strokeWidth={2.4} />
        Fechar
      </button>
    </>,
    document.body,
  );
}
