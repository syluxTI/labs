const CODIGOS_SEM_REPETICAO = new Set([
  "PGRST106",
  "PGRST202",
  "PGRST205",
  "PGRST301",
  "42501",
  "42P01",
  "42883",
]);

export function ehFalhaDeConfiguracao(erro: unknown): boolean {
  if (typeof erro !== "object" || erro === null) return false;
  const codigo = "code" in erro ? String((erro as { code?: unknown }).code ?? "") : "";
  if (CODIGOS_SEM_REPETICAO.has(codigo)) return true;
  const mensagem = erro instanceof Error ? erro.message : "";
  return /invalid schema|does not exist|permission denied/i.test(mensagem);
}

export function repetirConsulta(tentativa: number, erro: unknown): boolean {
  if (ehFalhaDeConfiguracao(erro)) return false;
  return tentativa < 2;
}
