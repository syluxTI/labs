import { useEffect } from "react";
import { Navigate, Outlet, Link, useLocation } from "react-router-dom";
import { Plus } from "lucide-react";
import { useTalentosAcesso } from "@/hooks/talentos/useTalentosAcesso";
import { NavegacaoEmPilulas } from "@/components/talentos/ds";
import { ABAS_DO_TALENTOS } from "@/components/talentos/abas";
import { MarcaTalentos } from "@/components/talentos/MarcaTalentos";
import { SkeletonLines } from "@/components/shared/Skeletons";

export default function TalentosLayout() {
  const { isLoading, isAuthenticated, temAcesso } = useTalentosAcesso();
  const location = useLocation();

  useEffect(() => {
    const raiz = document.documentElement;
    const adicionadas: string[] = [];
    for (const classe of ["talentos-theme"]) {
      if (!raiz.classList.contains(classe)) {
        raiz.classList.add(classe);
        adicionadas.push(classe);
      }
    }
    const tinhaDark = raiz.classList.contains("dark");
    if (tinhaDark) raiz.classList.remove("dark");
    return () => {
      for (const classe of adicionadas) raiz.classList.remove(classe);
      if (tinhaDark) raiz.classList.add("dark");
    };
  }, []);

  if (isLoading) {
    return (
      <div className="talentos-theme flex min-h-full flex-col bg-[var(--tal-canvas)] px-5 py-8 md:px-8">
        <SkeletonLines lines={2} className="max-w-sm" label="Carregando o Talentos" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <Navigate
        to={`/login?redirect=${encodeURIComponent(location.pathname)}`}
        replace
      />
    );
  }

  if (!temAcesso) return <Navigate to="/produtos" replace />;

  return (
    <div className="talentos-theme flex min-h-full flex-col bg-[var(--tal-canvas)] text-[var(--tal-ink)]">
      <header className="sticky top-0 z-20 border-b border-[var(--tal-hairline)] bg-[var(--tal-canvas)]/92 backdrop-blur">
        <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-3 px-5 py-3 md:flex-row md:items-center md:gap-4 md:px-8">
          <MarcaTalentos className="shrink-0" />
          <NavegacaoEmPilulas abas={ABAS_DO_TALENTOS} className="min-w-0 md:flex-1" />
          <Link
            to="/talentos/vagas?nova=1"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 self-start rounded-full bg-[var(--tal-dark)] px-3.5 text-[0.8125rem] font-medium text-white transition-transform hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tal-warm)] focus-visible:ring-offset-2 md:self-auto"
          >
            <Plus className="h-4 w-4" strokeWidth={2} />
            Nova vaga
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1320px] flex-1 px-5 py-6 md:px-8 md:py-8">
        <Outlet />
      </main>
    </div>
  );
}
