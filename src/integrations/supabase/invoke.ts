import { supabase } from "./client";

/**
 * Invoca uma Edge Function garantindo um access token fresco.
 *
 * `supabase.functions.invoke` só manda o header Authorization que o
 * supabase-js cacheou no último evento de auth (SIGNED_IN / TOKEN_REFRESHED).
 * Quando a aba fica em background o timer de autoRefresh é estrangulado pelo
 * browser, então esse token cacheado pode já estar expirado na hora em que o
 * usuário age — a função então rejeita com 401 (`admin.auth.getUser` falha).
 *
 * As queries PostgREST não sofrem disso porque o `coreClient` resolve o token
 * via `getSession()` a cada request (e o getSession faz refresh-se-preciso);
 * os invokes de edge function, por usarem o header cacheado do client default,
 * sofrem. Chamar `getSession()` aqui força o mesmo refresh, garantindo que a
 * função sempre receba um JWT válido.
 *
 * Mesma assinatura de retorno de `supabase.functions.invoke`, então os callers
 * seguem desestruturando `{ data, error }` normalmente.
 *
 * Bônus: num erro HTTP (`FunctionsHttpError`), o supabase-js NÃO lê o corpo da
 * resposta — `error.message` fica no genérico "Edge Function returned a non-2xx
 * status code". Nossas funções retornam `{ error, error_detail }` no corpo, que
 * é onde mora a causa real. Aqui a gente lê esse corpo (via `error.context`, que
 * é o `Response`) e reescreve `error.message` com o detalhe, pra UI e console
 * mostrarem algo acionável em vez do genérico.
 */
export async function invokeEdgeFunction<T = unknown>(
  name: string,
  body?: unknown,
) {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const result = await supabase.functions.invoke<T>(name, {
    body,
    headers: session?.access_token
      ? { Authorization: `Bearer ${session.access_token}` }
      : undefined,
  });

  if (result.error) {
    await enrichFunctionError(result.error);
  }
  return result;
}

/**
 * Lê o corpo JSON da resposta de erro (escondido em `error.context`) e promove
 * `error.error_detail` / `error.error` para `error.message`. Best-effort: se o
 * corpo não for JSON ou já tiver sido consumido, mantém a mensagem original.
 */
async function enrichFunctionError(error: unknown): Promise<void> {
  const ctx = (error as { context?: unknown }).context;
  if (!(ctx instanceof Response)) return;
  try {
    const body = await ctx.clone().json();
    const detail: string | undefined = body?.error_detail
      ? `${body.error ?? "Erro"}: ${body.error_detail}`
      : body?.error;
    if (detail && error instanceof Error) {
      error.message = detail;
    }
  } catch {
    // corpo não-JSON ou já consumido — mantém a mensagem genérica
  }
}
