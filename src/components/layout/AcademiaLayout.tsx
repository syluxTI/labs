import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Outlet, Navigate, useLocation } from "react-router-dom";
import { useAuthContext } from "@/contexts/AuthContext";
import { useAcademiaAccess } from "@/hooks/academia/useAcademiaAccess";
import { useProductVisibility } from "@/hooks/useProductVisibility";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { GraduationCap, Menu, PanelLeftOpen } from "lucide-react";
import { AnimatePresence } from "framer-motion";
import { PageTransition } from "./PageTransition";
import { AcademiaSidebar } from "./AcademiaSidebar";
import { TransicaoAcademiaProvider } from "@/components/academia/TransicaoAcademia";
import { MarcoDaSequencia } from "@/components/academia/MarcoDaSequencia";
import { ACADEMIA_KEY } from "@/hooks/academia/academiaDb";
import { useEnsureMatricula } from "@/hooks/academia/useAcademiaTrilha";
import { useMinhaMatricula } from "@/hooks/academia/useAcademiaJornada";
import {
  useMarcarMarcoVisto,
  useSequenciaDoAluno,
} from "@/hooks/academia/useAcademiaSequencia";
import {
  PalcoAcademiaProvider,
  usePalcoAcademia,
} from "@/components/academia/PalcoAcademia";
import {
  AreaPrincipalProvider,
  useRegistrarAreaPrincipal,
} from "@/components/academia/AreaPrincipal";

/**
 * Shell do produto Academia do Gestor.
 *
 * Escopa toda a sub-árvore em `.academia-theme`. No Bloco 1 esse tema repete a
 * paleta do Vanguard de propósito — o bloco existe em src/index.css como ponto
 * único de rebrand.
 */
export default function AcademiaLayout() {
  const { isAuthenticated, isLoading: authLoading, isStaff } = useAuthContext();
  const { hasAcademiaAccess, isLoading: accessLoading } = useAcademiaAccess();
  const { data: visibility, isLoading: visibilityLoading } = useProductVisibility();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  // Chave da transição: a SEÇÃO, não o caminho inteiro.
  //
  // Com o caminho completo, abrir uma aula (`/trilha/:aulaId`) desmontaria e
  // remontaria a trilha — o que mata a transição interna dela, em que a
  // miniatura cresce e vira o player. Trocar de seção anima; navegar dentro da
  // mesma seção fica a cargo da própria tela, que sabe o que está mudando.
  const secao = location.pathname.split("/")[2] ?? "raiz";

  // Espelha a classe de tema no <html> enquanto o layout está montado, para que
  // os portais do Radix (Dialog, Sheet, Popover) — que montam no document.body,
  // fora da nossa árvore React — herdem as mesmas CSS variables. Removida no
  // unmount para o resto da plataforma seguir no tema dela.
  useEffect(() => {
    const root = document.documentElement;
    if (root.classList.contains("academia-theme")) return;
    root.classList.add("academia-theme");
    return () => root.classList.remove("academia-theme");
  }, []);

  if (authLoading || accessLoading) {
    return (
      <div className="academia-theme flex min-h-screen items-center justify-center bg-background">
        <div className="w-64 space-y-4">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname)}`} replace />;
  }

  if (!hasAcademiaAccess) {
    return <Navigate to="/produtos" replace />;
  }

  // Switch global de visibilidade. Staff bypassa para não se trancar fora
  // enquanto o produto ainda não foi liberado a clientes.
  if (!isStaff && !visibilityLoading && visibility && visibility.academia?.is_enabled === false) {
    return <Navigate to="/produtos" replace />;
  }

  return (
    // `h-screen overflow-hidden`, e não `min-h-screen`: quem rola é o <main>,
    // que já nasceu com `overflow-auto` para isso. Com altura só mínima, o shell
    // crescia com o conteúdo, o <main> nunca chegava a rolar por dentro e a
    // página inteira rolava junto — levando a sidebar (e o índice do curso) para
    // fora da tela. Preso ao viewport, cada coluna rola no seu próprio espaço.
    // O provider envolve a shell inteira, e não só a trilha: a camada precisa
    // cobrir a barra lateral também, e qualquer tela da Academia pode querer a
    // travessia depois.
    <TransicaoAcademiaProvider>
      <PalcoAcademiaProvider>
        <AreaPrincipalProvider>
          <Shell secao={secao} mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} />
        </AreaPrincipalProvider>
      </PalcoAcademiaProvider>
    </TransicaoAcademiaProvider>
  );
}

/**
 * O corpo da shell, separado só para poder LER o palco que o layout provê —
 * um componente não consome o contexto que ele mesmo monta.
 */
function Shell({
  secao,
  mobileOpen,
  setMobileOpen,
}: {
  secao: string;
  mobileOpen: boolean;
  setMobileOpen: (v: boolean) => void;
}) {
  const { navVisivel, alternarNav, mostrarNav } = usePalcoAcademia();
  const registrarArea = useRegistrarAreaPrincipal();

  // A MATRÍCULA É GARANTIDA AQUI, e antes vivia na tela de Início.
  //
  // Com a jornada travando as abas, o Início passou a ser uma das telas
  // TRANCADAS no primeiro dia — e ele era quem criava a matrícula. O aluno novo
  // cairia num cadeado, a RPC nunca rodaria, e sem matrícula não há etapa: a
  // barra inteira ficaria trancada para sempre, sem saída pela interface.
  //
  // No layout ela roda seja qual for a aba aberta, que é o mesmo motivo pelo
  // qual o acesso do dia já era registrado aqui.
  const qc = useQueryClient();
  const ensure = useEnsureMatricula();
  const { data: matricula, isLoading: matriculaLoading } = useMinhaMatricula();

  // A matrícula recém-criada não aparece sozinha: `useMinhaMatricula` já
  // respondeu `null` antes de a RPC rodar, e `useEnsureMatricula` é query, não
  // mutation. O ref garante UMA tentativa, para não refazer para sempre quando
  // a linha realmente não existir.
  const jaRebuscou = useRef(false);
  useEffect(() => {
    if (jaRebuscou.current) return;
    if (!ensure.data || matricula || matriculaLoading) return;
    jaRebuscou.current = true;
    qc.invalidateQueries({ queryKey: [ACADEMIA_KEY, "minha-matricula"] });
  }, [ensure.data, matricula, matriculaLoading, qc]);

  // O acesso do dia é registrado AQUI, e não numa página: assim conta entrar
  // pelo suporte ou pelas reuniões, e não só pela trilha. Staff não tem
  // matrícula — a RPC devolve zero linhas e `sequencia` fica null.
  const { data: sequencia } = useSequenciaDoAluno();
  const marcarVisto = useMarcarMarcoVisto();
  const marco = sequencia?.marco ?? null;

  return (
    <div className="academia-theme flex h-screen w-full overflow-hidden bg-background text-foreground">
      {/* O pop-up mora no layout, não na tela de Início: o marco é atingido no
          instante em que o aluno ENTRA, e ele pode entrar direto na trilha por
          um link. Preso ao Início, a comemoração não apareceria. */}
      {marco !== null && (
        <MarcoDaSequencia
          marco={marco}
          recorde={sequencia?.streak_recorde ?? marco}
          onFechar={() => marcarVisto.mutate(marco)}
        />
      )}
      {/* A navegação vira gaveta abaixo de `xl`, e não de `md`.
          O índice do curso, do outro lado da trilha, já colapsava em `xl`
          (AcademiaTrilha) — então entre 768 e 1280px a gaveta da direita
          existia e a da esquerda não. Num notebook, que vive nessa faixa, o
          aluno via um lado recolher e o outro não, e a barra fixa comia
          256px de uma tela que a trilha já divide em duas colunas. */}
      {/* Recolher a navegação é escolha do aluno, e ela SÓ existe a partir de
          xl — abaixo disso a barra já é gaveta e não ocupa espaço nenhum.
          Sem animação de largura aqui, ao contrário do índice do curso: a
          navegação é a moldura do produto inteiro e some no meio de uma
          troca de página com alguma frequência. Uma cortina de 280ms a cada
          navegação vira tique. */}
      {navVisivel && (
        <div className="hidden xl:block">
          <AcademiaSidebar onEsconder={alternarNav} />
        </div>
      )}

      {/* A VOLTA. Uma aba fina na borda esquerda, e não um botão no topo do
          conteúdo: no topo ela cairia justamente em cima do cabeçalho de cada
          página — a trilha abre com "Voltar", a aula com o título. Na borda,
          centralizada na altura, ela não disputa espaço com nada e continua
          alcançável de qualquer ponto da rolagem.

          `xl:flex` porque abaixo de xl a navegação nunca está escondida no
          sentido daqui: ela é gaveta, e o botão dela já está no cabeçalho. */}
      {!navVisivel && (
        <button
          type="button"
          onClick={mostrarNav}
          aria-label="Mostrar a navegação"
          title="Mostrar a navegação"
          className="academia-vidro fixed left-0 top-1/2 z-30 hidden h-16 w-6 -translate-y-1/2 items-center justify-center rounded-l-none rounded-r-lg border-l-0 text-muted-foreground transition-colors hover:text-foreground xl:flex"
        >
          <PanelLeftOpen className="h-4 w-4" />
        </button>
      )}

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-64 border-r-0 p-0 xl:hidden">
          <SheetTitle className="sr-only">Navegação da Academia</SheetTitle>
          <SheetDescription className="sr-only">
            Boas-vindas, diagnóstico, trilha, reuniões, entregáveis e suporte.
          </SheetDescription>
          <AcademiaSidebar onNavigate={() => setMobileOpen(false)} />
        </SheetContent>
      </Sheet>

      {/* `relative isolate` para a varredura poder se ancorar aqui: `isolate`
          cria o contexto de empilhamento, então o `-z-10` da camada fica atrás
          do conteúdo desta coluna sem escapar para trás do <body>.

          Fica no LAYOUT, e não na página da trilha, por dois motivos: as três
          telas do aluno dividem a mesma faixa verde e um fundo só na trilha
          criaria degrau ao navegar; e o container da trilha é o próprio
          elemento que rola, então o fundo rolaria junto em vez de ficar
          ancorado no viewport. */}
      <div className="relative isolate flex min-w-0 flex-1 flex-col">
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
          {/* Esticada 2100px para cada lado: a varredura anda 2030,9px por volta
              (um período do gradiente) e não pode descobrir a borda no meio do
              caminho. O pai recorta. */}
          <div className="academia-aurora absolute -inset-x-[2100px] inset-y-0" />
        </div>

        <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-border bg-card px-4 py-3 xl:hidden">
          <Button variant="ghost" size="icon" onClick={() => setMobileOpen(true)}>
            <Menu className="h-5 w-5" />
          </Button>
          <GraduationCap className="h-5 w-5" style={{ color: "hsl(var(--brl-primary))" }} />
          <span className="text-sm font-semibold">Academia Empresarial do Gestor</span>
        </header>

        {/* Sem padding aqui de propósito: a página da trilha precisa de uma
            coluna de módulos colada na borda. O padding fica por página. */}
        <main ref={registrarArea} className="min-h-0 flex-1 overflow-auto">
          {/* `AnimatePresence` com `mode="wait"`: sem ele o `exit` do
              PageTransition nunca roda — era o caso em TODO o repositório, onde
              o componente existia mas só a entrada acontecia, por remontagem.

              `h-full` no wrapper é obrigatório: a trilha depende da cadeia de
              altura para as duas colunas rolarem sozinhas. Sem isso o layout de
              duas colunas desaba. */}
          <AnimatePresence mode="wait" initial={false}>
            <PageTransition key={secao} className="h-full">
              <Outlet />
            </PageTransition>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
