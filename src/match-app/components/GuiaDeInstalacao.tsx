import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Menu,
  MoreHorizontal,
  MoreVertical,
  PlusSquare,
  Share,
  Smartphone,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { PrimaryButton } from "./ui";
import { useMatchNav } from "../lib/nav";
import {
  aparelhoAtual,
  iosPrecisaDoSafari,
  linkParaChrome,
  type Aparelho,
  type Navegador,
} from "../lib/aparelho";
import {
  appInstaladoNoAparelho,
  isStandalone,
  promptInstall,
  tentarInstalarSozinho,
  useInstallState,
} from "../lib/pwa";
import { linkDaPaginaDeInstalacao } from "../lib/voltar";

// Como instalar o BRL Match neste aparelho: Android (botão do navegador e, se
// ele não funcionar, o passo a passo do menu), iPhone (passo a passo do
// Compartilhar — a Apple não deixa sites instalarem com um botão), navegador
// embutido em outro app (abrir no navegador de verdade) e computador (abrir no
// celular). Usado pela página do QR code (/instalar) e por Perfil › Instalar.

/** Quanto esperar o navegador oferecer a instalação antes de abrir o passo a passo. */
const ESPERA_OFERTA_MS = 3000;

function Passo({ n, icone, children }: { n: number; icone: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3 rounded-2xl border border-[var(--match-border)] p-4">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--match-navy)] text-sm font-bold text-white">
        {n}
      </span>
      <span className="pt-1 text-left text-sm text-[var(--match-grey-shadow)]">{children}</span>
      <span aria-hidden className="ml-auto shrink-0 pt-1 text-[var(--match-navy)]">
        {icone}
      </span>
    </li>
  );
}

function Aviso({ tom = "info", titulo, children }: { tom?: "info" | "ok"; titulo: string; children?: ReactNode }) {
  return (
    <div
      role="status"
      className={cn(
        "rounded-2xl p-4 text-left text-sm",
        tom === "ok" ? "bg-emerald-50 text-emerald-800" : "bg-[var(--match-accent-soft)] text-[var(--match-grey-shadow)]",
      )}
    >
      <p className="flex items-center gap-2 font-semibold">
        {tom === "ok" ? <CheckCircle2 className="h-5 w-5 shrink-0" /> : null}
        {titulo}
      </p>
      {children ? <div className="mt-1">{children}</div> : null}
    </div>
  );
}

const ONDE_FICA_O_MENU: Record<Navegador, string> = {
  chrome: "⋮, no canto de cima, à direita",
  edge: "⋯, na barra de baixo",
  firefox: "⋮, ao lado do endereço",
  opera: "⋮ do navegador",
  samsung: "≡, no canto de baixo, à direita",
  safari: "do navegador",
  outro: "do navegador (⋮ ou ⋯)",
};

function PassosAndroid({ navegador }: { navegador: Navegador }) {
  if (navegador === "samsung") {
    return (
      <ol className="space-y-3">
        <Passo n={1} icone={<Menu className="h-5 w-5" />}>
          Toque no menu <strong>{ONDE_FICA_O_MENU.samsung}</strong>.
        </Passo>
        <Passo n={2} icone={<PlusSquare className="h-5 w-5" />}>
          Toque em <strong>Adicionar página a</strong> e depois em <strong>Tela inicial</strong>.
        </Passo>
        <Passo n={3} icone={<Check className="h-5 w-5" />}>
          Confirme em <strong>Adicionar</strong> e abra o BRL Match pelo ícone.
        </Passo>
      </ol>
    );
  }
  return (
    <ol className="space-y-3">
      <Passo
        n={1}
        icone={navegador === "edge" ? <MoreHorizontal className="h-5 w-5" /> : <MoreVertical className="h-5 w-5" />}
      >
        Toque no menu <strong>{ONDE_FICA_O_MENU[navegador]}</strong>.
      </Passo>
      <Passo n={2} icone={<Smartphone className="h-5 w-5" />}>
        Toque em <strong>Instalar app</strong> ou <strong>Adicionar à tela inicial</strong>. Se só aparecer{" "}
        <strong>Abrir no Chrome</strong>, toque nele antes e repita.
      </Passo>
      <Passo n={3} icone={<Check className="h-5 w-5" />}>
        Confirme em <strong>Instalar</strong> e abra o BRL Match pelo ícone na tela inicial.
      </Passo>
    </ol>
  );
}

function PassosIos({ navegador }: { navegador: Navegador }) {
  const ondeCompartilhar =
    navegador === "safari" ? (
      <>
        na barra de baixo. Se não aparecer, toque em <strong>⋯</strong> ao lado do endereço e depois em{" "}
        <strong>Compartilhar</strong>.
      </>
    ) : navegador === "chrome" ? (
      <>ao lado do endereço, no alto da tela.</>
    ) : (
      <>no menu do navegador.</>
    );
  return (
    <ol className="space-y-3">
      <Passo n={1} icone={<Share className="h-5 w-5" />}>
        Toque em <strong>Compartilhar</strong> (o quadrado com a seta para cima), {ondeCompartilhar}
      </Passo>
      <Passo n={2} icone={<PlusSquare className="h-5 w-5" />}>
        Role a lista e toque em <strong>Adicionar à Tela de Início</strong>.
      </Passo>
      <Passo n={3} icone={<Check className="h-5 w-5" />}>
        Deixe <strong>Abrir como App Web</strong> ligado, se aparecer, e toque em <strong>Adicionar</strong>.
      </Passo>
      <Passo n={4} icone={<Smartphone className="h-5 w-5" />}>
        Abra o <strong>BRL Match</strong> pelo ícone na tela de início e entre com o mesmo e-mail e senha.
      </Passo>
    </ol>
  );
}

function CopiarLink({ link }: { link: string }) {
  async function copiar() {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Link copiado");
    } catch {
      toast.error("Não foi possível copiar. Toque e segure no link para copiar.");
    }
  }
  return (
    <div className="flex items-center gap-2 rounded-2xl border border-[var(--match-border)] p-2 pl-4">
      <span className="min-w-0 flex-1 select-all truncate text-left text-sm text-[var(--match-grey-shadow)]">{link}</span>
      <button
        type="button"
        onClick={copiar}
        className="flex shrink-0 items-center gap-1.5 rounded-full bg-[var(--match-navy)] px-3.5 py-2 text-[13px] font-semibold text-white"
      >
        <Copy className="h-4 w-4" /> Copiar
      </button>
    </div>
  );
}

/** Link aberto dentro de outro app (Instagram, leitor de QR…): manda para o navegador. */
export function AbrirNoNavegador({ aparelho }: { aparelho: Aparelho }) {
  const link = linkDaPaginaDeInstalacao();
  if (aparelho.so === "android") {
    return (
      <div className="space-y-4">
        <Aviso titulo="Abra no Chrome para instalar">
          Este link abriu dentro de outro app, que não instala aplicativos.
        </Aviso>
        <a
          href={linkParaChrome(link)}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--match-navy)] px-5 text-[15px] font-semibold text-white"
        >
          <ExternalLink className="h-5 w-5" /> Abrir no Chrome
        </a>
        <p className="text-sm text-[var(--match-grey-medium)]">
          Se não abrir, toque no menu <strong>⋮</strong> deste app e em <strong>Abrir no navegador</strong>.
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <Aviso titulo="Abra no Safari para instalar">
        Este link abriu dentro de outro app, que não instala aplicativos. Toque em <strong>⋯</strong> (ou no ícone
        da bússola) e em <strong>Abrir no Safari</strong>. Se não houver essa opção, copie o link e cole no Safari.
      </Aviso>
      <CopiarLink link={link} />
    </div>
  );
}

export function GuiaDeInstalacao({ autoInstalar = false }: { autoInstalar?: boolean }) {
  const navigate = useNavigate();
  const { paths } = useMatchNav();
  const aparelho = useMemo(aparelhoAtual, []);
  const { installed, canPrompt } = useInstallState();
  const abertoComoApp = isStandalone();
  const [jaInstalado, setJaInstalado] = useState(false);
  const [esperouOferta, setEsperouOferta] = useState(false);
  const [mostrarPassos, setMostrarPassos] = useState(false);
  const tentouSozinho = useRef(false);

  useEffect(() => {
    let vivo = true;
    appInstaladoNoAparelho().then((sim) => vivo && setJaInstalado(sim));
    const t = window.setTimeout(() => setEsperouOferta(true), ESPERA_OFERTA_MS);
    return () => {
      vivo = false;
      window.clearTimeout(t);
    };
  }, []);

  // Android: quem acabou de tocar em "Entrar" (veio pelo QR code) já vê o
  // diálogo de instalação, sem outro toque. Sem toque recente, fica o botão.
  useEffect(() => {
    if (!autoInstalar || tentouSozinho.current || installed || !canPrompt) return;
    if (aparelho.so !== "android" || aparelho.appInterno) return;
    tentouSozinho.current = true;
    void tentarInstalarSozinho();
  }, [autoInstalar, aparelho, canPrompt, installed]);

  async function instalar() {
    if (!canPrompt) {
      setMostrarPassos(true);
      return;
    }
    try {
      if (!(await promptInstall())) setMostrarPassos(true);
    } catch {
      setMostrarPassos(true);
    }
  }

  const passosAbertos = mostrarPassos || (esperouOferta && !canPrompt);

  let conteudo: ReactNode;
  if (abertoComoApp) {
    conteudo = (
      <div className="space-y-4">
        <Aviso tom="ok" titulo="Você já está usando o app instalado." />
        <PrimaryButton onClick={() => navigate(paths.descobrir)}>Ir para o Match</PrimaryButton>
      </div>
    );
  } else if (installed) {
    conteudo = (
      <Aviso tom="ok" titulo="Pronto! O BRL Match foi instalado.">
        Abra pelo ícone <strong>BRL Match</strong> na tela inicial.
      </Aviso>
    );
  } else if (aparelho.appInterno) {
    conteudo = <AbrirNoNavegador aparelho={aparelho} />;
  } else if (aparelho.so === "android") {
    conteudo = jaInstalado ? (
      <Aviso tom="ok" titulo="O BRL Match já está instalado neste celular.">
        Abra pelo ícone <strong>BRL Match</strong> na tela inicial ou na lista de apps.
      </Aviso>
    ) : (
      <div className="space-y-4">
        <PrimaryButton onClick={instalar}>
          <Download className="h-5 w-5" />
          {!canPrompt && esperouOferta ? "Ver como instalar" : "Instalar o BRL Match"}
        </PrimaryButton>
        {canPrompt || !esperouOferta ? (
          <p className="text-sm text-[var(--match-grey-medium)]">
            Toque no botão e confirme em <strong>Instalar</strong>: o ícone aparece na tela inicial.
          </p>
        ) : null}
        <section aria-label="Passo a passo" className="pt-2 text-left">
          {passosAbertos ? (
            <>
              <h2 className="mb-3 text-sm font-semibold text-[var(--match-grey-shadow)]">
                O botão não funcionou? Instale pelo menu do navegador:
              </h2>
              <PassosAndroid navegador={aparelho.navegador} />
              <p className="mt-3 text-xs text-[var(--match-grey-medium)]">
                Se o app já estiver instalado, a opção não aparece: procure o ícone BRL Match na tela inicial.
              </p>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setMostrarPassos(true)}
              className="w-full text-center text-sm font-semibold text-[var(--match-navy)]"
            >
              O botão não funcionou? Ver o passo a passo
            </button>
          )}
        </section>
      </div>
    );
  } else if (aparelho.so === "ios") {
    conteudo = iosPrecisaDoSafari(aparelho) ? (
      <div className="space-y-4">
        <Aviso titulo="Abra no Safari para instalar">
          Neste navegador o iPhone não instala apps. Copie o link e abra no <strong>Safari</strong>.
        </Aviso>
        <CopiarLink link={linkDaPaginaDeInstalacao()} />
      </div>
    ) : (
      <div className="space-y-4 text-left">
        <p className="text-center text-sm text-[var(--match-grey-medium)]">
          No iPhone a instalação é pelo menu <strong>Compartilhar</strong>: a Apple não permite um botão de instalar.
        </p>
        <PassosIos navegador={aparelho.navegador} />
      </div>
    );
  } else {
    conteudo = (
      <div className="space-y-4">
        <Aviso titulo="Abra este link no celular">
          O BRL Match é instalado no celular. Abra o link abaixo nele (ou escaneie o QR code de novo com a câmera).
        </Aviso>
        <CopiarLink link={linkDaPaginaDeInstalacao()} />
        {canPrompt ? (
          <PrimaryButton variant="outline" onClick={instalar}>
            <Download className="h-5 w-5" /> Instalar neste computador
          </PrimaryButton>
        ) : null}
      </div>
    );
  }

  return (
    <>
      <div className="px-5 pt-6 text-center">
        <img src="/m/icons/icon-192.png" alt="" className="mx-auto h-20 w-20 rounded-[22px] shadow-lg" />
        <h1 className="mt-4 text-xl font-bold text-[var(--match-grey-shadow)]">Instale o BRL Match</h1>
        <p className="mt-1 text-sm text-[var(--match-grey-medium)]">
          Abre em tela cheia, como um app, e avisa de matches e mensagens.
        </p>
      </div>
      <div className="px-5 pt-8 text-center">{conteudo}</div>
    </>
  );
}
