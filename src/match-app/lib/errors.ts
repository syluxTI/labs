// Falha de rede x erro do servidor — só a primeira justifica "verifique a
// internet". O postgrest-js devolve a falha do fetch como { code: "",
// message: "TypeError: Failed to fetch" } ("Load failed" no Safari,
// "NetworkError…" no Firefox); um erro do servidor vem com código (PGRST205
// tabela inexistente, 42501 permissão, …) e não se resolve trocando de rede.

const NETWORK_MESSAGE = /failed to fetch|load failed|networkerror|network request failed/i;

export function isNetworkError(error: unknown): boolean {
  const e = (error ?? {}) as { code?: unknown; message?: unknown };
  if (typeof e.code === "string" && e.code !== "") return false;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  return NETWORK_MESSAGE.test(String(e.message ?? error ?? ""));
}
