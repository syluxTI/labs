import { Lock } from "lucide-react";
import { Navigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuthContext } from "@/contexts/AuthContext";
import { useMinhaJornada } from "@/hooks/academia/useAcademiaJornada";
import { abaLiberada, oQueFalta, type AbaId } from "@/lib/academia/abas-da-jornada";

/**
 * A trava de acesso de uma aba, na rota.
 *
 * A sidebar já desenha o cadeado, mas ela não é a única porta: URL direta,
 * link antigo, botão de outra tela e histórico do navegador chegam sem passar
 * por lá. `/academia/reunioes` não tinha nenhuma verificação — abria para
 * qualquer um que digitasse o endereço.
 *
 * O guarda mostra a MESMA frase do cadeado da barra, e é de propósito: duas
 * explicações para o mesmo bloqueio divergem com o tempo, e aí a barra diz uma
 * coisa e a tela diz outra.
 *
 * Não redireciona: quem chegou aqui tinha um motivo, e ser jogado para outra
 * tela sem explicação é pior do que ler por que não pode entrar.
 */
export function ExigeAba({ aba, children }: { aba: AbaId; children: React.ReactNode }) {
  const { isStaff } = useAuthContext();
  const { data: jornada, isLoading } = useMinhaJornada();

  // Staff não percorre a jornada e precisa enxergar tudo para dar suporte.
  if (isStaff) return <>{children}</>;

  // Enquanto não se sabe, não se decide. Desenhar o bloqueio aqui mostraria
  // "você não tem acesso" para quem tem, por um instante, a cada carregamento.
  if (isLoading || !jornada) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 p-4 md:p-6">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (abaLiberada(jornada, aba)) return <>{children}</>;

  const falta = oQueFalta(jornada, aba);
  // Para onde a pessoa PODE ir agora. Boas-vindas é o único destino sempre
  // aberto, então é o fundo do poço seguro.
  const destino = abaLiberada(jornada, "inicio")
    ? "/academia/inicio"
    : "/academia/boas-vindas";

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-6 text-center">
      <Lock className="h-10 w-10 text-muted-foreground" />
      <h2 className="text-lg font-semibold">Esta parte ainda não abriu</h2>
      {falta ? <p className="max-w-sm text-sm text-muted-foreground">{falta}</p> : null}
      <Button size="sm" asChild>
        <a href={destino}>Voltar ao meu caminho</a>
      </Button>
    </div>
  );
}

export function SomenteStaff({ children }: { children: React.ReactNode }) {
  const { isStaff, isLoading } = useAuthContext();

  if (isLoading) {
    return (
      <div className="mx-auto max-w-5xl space-y-4 p-4 md:p-6">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!isStaff) return <Navigate to="/academia" replace />;

  return <>{children}</>;
}

/** Redireciona para a primeira aba aberta — usado na rota índice. */
export function PortaDaAcademia() {
  const { isStaff } = useAuthContext();
  const { data: jornada, isLoading } = useMinhaJornada();

  if (isStaff) return <Navigate to="/academia/admin/conteudo" replace />;
  if (isLoading || !jornada) return null;

  // O Início é a porta quando existe; no primeiro dia ele está travado, e a
  // porta passa a ser as Boas-vindas — que é justamente o que o aluno novo
  // precisa ver.
  return (
    <Navigate
      to={abaLiberada(jornada, "inicio") ? "/academia/inicio" : "/academia/boas-vindas"}
      replace
    />
  );
}
