import { useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import {
  ArrowLeftRight,
  LayoutGrid,
  Lock,
  LogOut,
  Map as MapIcon,
  SquareCheckBig,
  type LucideIcon,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuthContext } from "@/contexts/AuthContext";
import { useCoreRole } from "@/hooks/core/useCoreRole";
import { useCoreJourneyProgress } from "@/hooks/core/useCoreJourneyProgress";
import { useActiveCycle } from "@/hooks/core/useCycles";
import { useEngagement } from "@/hooks/core/useEngagements";
import { FASE_LABELS, PILAR_LABELS } from "@/lib/core-methodology";
import { TOTAL_FASES, faseNumero, journeyFraction } from "@/lib/core/journey";
import {
  CLIENTE_EXECUCAO_LABEL,
  CLIENTE_EXECUCAO_SUFIXO,
  CLIENTE_MAPA_LABEL,
  CLIENTE_PROTOCOLO90_SUFIXO,
} from "@/lib/core/escopo-do-cliente";
import { safeSignOut } from "@/lib/safeSignOut";
import { cn } from "@/lib/utils";
import { BotaoProtocolo90 } from "@/components/core/protocolo90/BotaoProtocolo90";
import { BarraDeProgresso, Iniciais, LogoCore } from "./ds";
import { SeletorDeTema } from "./SeletorDeTema";

interface ItemDaBarra {
  rotulo: string;
  to: string;
  icone: LucideIcon;
  /** Destaque só no caminho exato (a entrada não acende nas filhas). */
  exato?: boolean;
  /** Ainda fechado: o clique avisa em vez de navegar. */
  bloqueado?: boolean;
}

interface GrupoDaBarra {
  /** Título discreto acima do grupo; sem título, o grupo abre a lista. */
  titulo?: string;
  itens: ItemDaBarra[];
}

/**
 * A barra lateral da VISÃO DO CLIENTE — o dono e os líderes do time dele.
 * Três blocos, de cima para baixo:
 *
 *   1. De quem é e em que ponto está — a empresa e a jornada em uma barra
 *      (o líder lê também quais pilares lidera).
 *   2. Para onde ir: as duas portas, o Mapa do CORE e o Plano de execução —
 *      as mesmas para o DONO e o LÍDER (`escopo-do-cliente.ts`). O Plano
 *      fica com cadeado até o ciclo chegar à Execução: o clique explica em
 *      vez de abrir uma tela vazia.
 *   3. Preferências e conta: o tema (claro/escuro), a volta para os produtos
 *      e a saída.
 *
 * Staff segue com o `CoreSidebar`.
 */
export function ClienteSidebar({ onNavigate }: { onNavigate?: () => void }) {
  const location = useLocation();
  const navigate = useNavigate();
  const params = useParams<{ engagementId?: string }>();
  const { profile } = useAuthContext();
  const { isOwner, ownedEngagementId, leaderEngagementIds, pilaresResponsaveis } =
    useCoreRole();
  const [confirmarProdutos, setConfirmarProdutos] = useState(false);

  const engagementId =
    params.engagementId ?? ownedEngagementId ?? leaderEngagementIds?.[0] ?? undefined;
  const { data: engagement } = useEngagement(engagementId);
  const { data: cycle } = useActiveCycle(engagementId);
  const { phaseStates, currentFase } = useCoreJourneyProgress(engagementId);

  const base = engagementId ? `/core/engagements/${engagementId}` : "/core";
  const execucaoFechada = phaseStates.execucao_guiada === "locked";
  const grupos: GrupoDaBarra[] = [
    {
      itens: [
        { rotulo: CLIENTE_MAPA_LABEL, to: base, icone: MapIcon, exato: true },
        {
          rotulo: CLIENTE_EXECUCAO_LABEL,
          to: `${base}${CLIENTE_EXECUCAO_SUFIXO}`,
          icone: SquareCheckBig,
          bloqueado: execucaoFechada,
        },
      ],
    },
  ];

  const ativo = (item: ItemDaBarra) => {
    // `to` pode trazer query-string; o destaque considera só o caminho.
    const caminho = item.to.split("?")[0];
    return item.exato
      ? location.pathname === caminho
      : location.pathname === caminho || location.pathname.startsWith(`${caminho}/`);
  };

  async function sair() {
    await safeSignOut();
    toast.success("Você saiu da sua conta");
    navigate("/login");
  }

  const nome = profile?.full_name ?? "Usuário";
  const empresa = engagement?.company_name ?? null;
  const jornadaPct = Math.round(journeyFraction(phaseStates) * 100);

  return (
    <aside className="sticky top-0 flex h-screen w-[264px] flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground">
      <div className="px-6 pb-6 pt-7">
        <Link to={base} onClick={onNavigate} aria-label="CORE — ir para o Mapa">
          <LogoCore className="h-7" />
        </Link>
      </div>

      {/* 1 · Empresa e jornada */}
      <div className="px-4">
        <div className="rounded-2xl border border-sidebar-border bg-background/60 p-4">
          {empresa ? (
            <>
              <div className="flex items-center gap-3">
                <Iniciais nome={empresa} tamanho="sm" quadrado />
                <div className="min-w-0">
                  <p
                    className="truncate text-sm font-semibold text-foreground"
                    title={empresa}
                  >
                    {empresa}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {!isOwner && pilaresResponsaveis.length > 0
                      ? `Você lidera · ${pilaresResponsaveis.map((p) => PILAR_LABELS[p]).join(", ")}`
                      : cycle?.cycle_number
                        ? `Ciclo ${cycle.cycle_number}`
                        : "Ciclo CORE"}
                  </p>
                </div>
              </div>
              {currentFase ? (
                <div className="mt-4 space-y-2">
                  <BarraDeProgresso
                    valor={jornadaPct}
                    rotulo="Progresso da jornada"
                    className="h-1.5"
                  />
                  <p className="text-xs text-muted-foreground">
                    Fase {faseNumero(currentFase)} de {TOTAL_FASES} ·{" "}
                    <span className="font-medium text-foreground">
                      {FASE_LABELS[currentFase]}
                    </span>
                  </p>
                </div>
              ) : null}
            </>
          ) : (
            <div role="status" aria-label="Carregando empresa" className="space-y-3">
              <div className="flex items-center gap-3" aria-hidden>
                <Skeleton className="h-8 w-8 rounded-lg" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3.5 w-3/4" />
                  <Skeleton className="h-3 w-1/3" />
                </div>
              </div>
              <Skeleton className="h-1.5 w-full" aria-hidden />
            </div>
          )}
        </div>
      </div>

      {/* 2 · Para onde ir */}
      <nav
        aria-label="Navegação do cliente"
        className="flex-1 space-y-6 overflow-y-auto px-4 py-6"
      >
        {grupos.map((grupo, i) => (
          <div key={grupo.titulo ?? `grupo-${i}`}>
            {grupo.titulo ? (
              <p className="px-2 pb-2 text-xs font-medium text-sidebar-foreground/70">
                {grupo.titulo}
              </p>
            ) : null}
            <ul className="space-y-1">
              {grupo.itens.map((item) => (
                <li key={item.to}>
                  <ItemDeNavegacao
                    item={item}
                    ativo={ativo(item)}
                    onNavigate={onNavigate}
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      {/* 3 · Preferências e conta */}
      <div className="space-y-4 border-t border-sidebar-border p-4">
        {engagementId ? (
          <BotaoProtocolo90
            to={`${base}${CLIENTE_PROTOCOLO90_SUFIXO}`}
            ativo={location.pathname.startsWith(`${base}${CLIENTE_PROTOCOLO90_SUFIXO}`)}
            onNavigate={onNavigate}
          />
        ) : null}

        <SeletorDeTema />

        <div className="space-y-1">
          <button
            type="button"
            onClick={() => setConfirmarProdutos(true)}
            className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          >
            <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden />
            <span className="truncate">Produtos BRL Labs</span>
          </button>

          <div className="flex items-center gap-3 rounded-xl px-3 py-2">
            <Iniciais nome={nome} tamanho="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-foreground">{nome}</p>
              <p className="truncate text-xs text-muted-foreground">{profile?.email}</p>
            </div>
            <button
              type="button"
              onClick={sair}
              aria-label="Sair"
              title="Sair"
              className="rounded-lg p-2 text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <AlertDialog open={confirmarProdutos} onOpenChange={setConfirmarProdutos}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Voltar para Produtos?</AlertDialogTitle>
            <AlertDialogDescription>
              Você vai para a tela de produtos da BRL Labs. Sua jornada CORE
              continua salva aqui.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => navigate("/produtos")}>
              <ArrowLeftRight className="mr-2 h-4 w-4" />
              Ir para Produtos
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </aside>
  );
}

function ItemDeNavegacao({
  item,
  ativo,
  onNavigate,
}: {
  item: ItemDaBarra;
  ativo: boolean;
  onNavigate?: () => void;
}) {
  const Icone = item.icone;
  const conteudo = (
    <>
      <span
        aria-hidden
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors",
          ativo
            ? "bg-core-brand text-primary-foreground"
            : "text-sidebar-foreground group-hover:text-foreground",
        )}
      >
        <Icone className="h-[18px] w-[18px]" />
      </span>
      <span className="flex-1 truncate">{item.rotulo}</span>
      {item.bloqueado ? (
        <>
          <Lock className="h-3.5 w-3.5 shrink-0 opacity-60" aria-hidden />
          <span className="sr-only">(abre na Execução Guiada)</span>
        </>
      ) : null}
    </>
  );
  const classe = cn(
    "group flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left text-[14px] font-medium transition-colors",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    ativo
      ? "bg-sidebar-accent text-foreground"
      : item.bloqueado
        ? "cursor-not-allowed text-sidebar-foreground/60"
        : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-foreground",
  );

  if (item.bloqueado) {
    return (
      <button
        type="button"
        aria-disabled="true"
        className={classe}
        onClick={() => {
          toast.info("Abre na Execução Guiada", {
            description:
              "Assim que o ciclo chegar à fase 5, esta área fica disponível.",
          });
          onNavigate?.();
        }}
      >
        {conteudo}
      </button>
    );
  }

  return (
    <Link
      to={item.to}
      onClick={onNavigate}
      aria-current={ativo ? "page" : undefined}
      className={classe}
    >
      {conteudo}
    </Link>
  );
}
