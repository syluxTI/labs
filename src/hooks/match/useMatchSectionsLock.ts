import { useAuthContext } from "@/contexts/AuthContext";

/**
 * Bloqueio temporário das seções sociais do BRL Match — Descobrir, Buscar,
 * empresas, Matches, Conversas e Indicações — pra CLIENTES, enquanto os
 * perfis das empresas são ajustados. Clientes ficam só com o Perfil. Staff
 * navega tudo.
 *
 * Pra liberar de volta: flipar MATCH_CLIENT_SECTIONS_LOCKED pra false.
 */
export const MATCH_CLIENT_SECTIONS_LOCKED = false;

/** Prefixos de rota bloqueados pra clientes enquanto o lock está ativo. */
export const LOCKED_MATCH_PATHS = [
  "/match/buscar",
  "/match/empresa",
  "/match/matches",
  "/match/mensagens",
  "/match/indicacoes",
];

/** A rota é social (bloqueada com o lock)? Inclui o Descobrir, que é o próprio /match. */
export function isLockedMatchPath(pathname: string): boolean {
  const path = pathname.replace(/\/$/, "");
  return path === "/match" || LOCKED_MATCH_PATHS.some((p) => path.startsWith(p));
}

export function useMatchSectionsLock(): { locked: boolean } {
  const { isStaff } = useAuthContext();
  return { locked: MATCH_CLIENT_SECTIONS_LOCKED && !isStaff };
}
