// Extrai a mensagem de erro de uma chamada supabase.functions.invoke.
// FunctionsHttpError carrega um Response em error.context (com o JSON da
// function); FunctionsFetchError/FunctionsRelayError (rede, CORS, função
// inexistente) carregam outra coisa — chamar .json() neles explode com
// "context.json is not a function".
export async function edgeFunctionErrorMessage(
  error: unknown,
  fallback: string,
): Promise<string> {
  const context = (error as { context?: unknown })?.context;
  if (
    context &&
    typeof (context as Response).json === "function"
  ) {
    const detail = await (context as Response)
      .json()
      .catch(() => null);
    if (detail?.error) return String(detail.error);
  }
  return fallback;
}
