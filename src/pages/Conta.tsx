import { Link, Navigate } from "react-router-dom";
import { useAuthContext } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft } from "lucide-react";
import brlLabsLogo from "@/assets/brl-labs-logo.png";
import Configuracoes from "./Configuracoes";

// Conta global (BRL-202): o cliente edita seus dados pessoais e os da empresa
// da qual é dono SEM precisar entrar em um produto. Reusa a mesma tela de
// Configuracoes montada em /vanguard/configuracoes — aqui ela vive num shell
// mínimo, acessível a partir do header de /produtos.
export default function Conta() {
  const { isAuthenticated, isLoading } = useAuthContext();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="space-y-4 w-[300px]">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="w-full border-b border-border/60 bg-background/70 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4 md:px-8 md:py-5">
          <img src={brlLabsLogo} alt="BRL Labs" className="h-8 w-auto object-contain md:h-10" />
          <Button asChild variant="outline" size="sm" className="gap-1.5">
            <Link to="/produtos">
              <ArrowLeft className="h-4 w-4" />
              Voltar aos produtos
            </Link>
          </Button>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl px-4 py-6 md:px-8 md:py-8">
        <Configuracoes />
      </main>
    </div>
  );
}
