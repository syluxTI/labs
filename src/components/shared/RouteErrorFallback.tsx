export function RouteErrorFallback() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background text-foreground p-8 gap-6">
      <h1 className="text-2xl font-semibold">Algo deu errado</h1>
      <p className="text-muted-foreground text-center max-w-md">
        Ocorreu um erro inesperado nesta página. Nossa equipe já foi notificada.
      </p>
      <button
        className="text-sm underline text-primary"
        onClick={() => window.location.assign("/")}
      >
        Voltar para o início
      </button>
    </div>
  );
}
