import { useMemo, type ReactNode } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { useAuthContext } from "@/contexts/AuthContext";
import { SplashScreen } from "../components/SplashScreen";
import { AbrirNoNavegador, GuiaDeInstalacao } from "../components/GuiaDeInstalacao";
import { aparelhoAtual } from "../lib/aparelho";
import { useMatchNav } from "../lib/nav";
import { comVolta } from "../lib/voltar";

// Página de instalação do app (/m/instalar) — o destino do QR code.
//
// Exige só o login: quem não está logado vai para /entrar?voltar=/instalar e
// volta para cá depois de entrar (o destino fica no endereço, então sobrevive a
// recarregar a página e ao "Esqueci minha senha"). Fica fora da porta de
// entrada do app (cadastro guiado, aviso de setores): abre logo depois do
// login, a tempo de aproveitar o toque em "Entrar" para abrir o diálogo de
// instalação do Android sem pedir outro toque.

function Moldura({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-[100dvh] bg-white pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(16px,env(safe-area-inset-top))]">
      <div className="mx-auto w-full max-w-md">{children}</div>
    </div>
  );
}

/** Exige login; sem ele, leva ao login com a volta para esta página. */
export function SoComLogin({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useAuthContext();
  const location = useLocation();
  const aparelho = useMemo(aparelhoAtual, []);

  if (isLoading && !isAuthenticated) return <SplashScreen />;
  if (!isAuthenticated) {
    // Dentro de outro app (Instagram, leitor de QR…) não dá para instalar:
    // avisa antes do login, para a pessoa não entrar duas vezes.
    if (aparelho.appInterno) {
      return (
        <Moldura>
          <div className="px-5 pt-6 text-center">
            <img src="/m/icons/icon-192.png" alt="" className="mx-auto h-20 w-20 rounded-[22px] shadow-lg" />
            <h1 className="mt-4 text-xl font-bold text-[var(--match-grey-shadow)]">Instale o BRL Match</h1>
          </div>
          <div className="px-5 pt-8 text-center">
            <AbrirNoNavegador aparelho={aparelho} />
          </div>
        </Moldura>
      );
    }
    return (
      <Navigate
        to={comVolta("/entrar", location.pathname)}
        replace
        state={{ from: location.pathname }}
      />
    );
  }
  return <>{children}</>;
}

export function InstalarScreen() {
  const { paths } = useMatchNav();
  return (
    <Moldura>
      <GuiaDeInstalacao autoInstalar />
      <div className="px-5 pt-8 text-center">
        <Link to={paths.descobrir} className="text-sm font-semibold text-[var(--match-navy)]">
          Continuar no navegador
        </Link>
      </div>
    </Moldura>
  );
}
