import { supabase } from "@/integrations/supabase/client";

// Logout à prova de falhas. O signOut() cru rejeita quando a revogação no
// servidor falha — sessão órfã (ex.: banco local resetado com o app aberto),
// auth fora do ar, token já inválido — e aí o navigate() que vem depois nunca
// roda: o usuário fica preso logado, com o /login devolvendo ele pro app.
//
// Estratégia: scope 'local' (limpa só esta aba, não exige revogar as demais);
// se ainda assim falhar, remove os tokens do storage na mão e força um
// reload para /login — o reload reinicializa o client sem a sessão em memória.
export async function safeSignOut(): Promise<void> {
  try {
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) throw error;
  } catch {
    try {
      for (const key of Object.keys(window.localStorage)) {
        if (key.startsWith("sb-") && key.includes("-auth-token")) {
          window.localStorage.removeItem(key);
        }
      }
    } catch {
      /* storage indisponível — o reload abaixo ainda derruba a sessão em memória */
    }
    window.location.assign("/login");
  }
}
