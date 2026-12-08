import { useQuery } from "@tanstack/react-query";
import { matchClient } from "@/integrations/supabase/match-client";
import { useAuthContext } from "@/contexts/AuthContext";

export interface MyReferralInfo {
  code: string | null;
  /** URL pública pra compartilhar (ex: https://app.brl/login?ref=ABC). */
  shareUrl: string | null;
  totalSent: number;
  joinedCount: number;
}

const KEY = ["match-my-referral-info"] as const;

/**
 * Carrega o código pessoal do membro + stats de convites enviados.
 *   - code vem de match.profiles.referral_code (gerado por trigger no insert)
 *   - stats lê match.referrals where referrer_user_id = auth.uid()
 *
 * Retorna code=null quando o user ainda não tem match.profiles (admin não
 * criou perfil pra company dele ainda).
 */
export function useMyReferralInfo() {
  const { user, company } = useAuthContext();

  return useQuery({
    enabled: !!user?.id && !!company?.id,
    queryKey: [...KEY, user?.id, company?.id],
    queryFn: async (): Promise<MyReferralInfo> => {
      if (!user?.id || !company?.id) {
        return { code: null, shareUrl: null, totalSent: 0, joinedCount: 0 };
      }

      const [codeRes, totalRes, joinedRes] = await Promise.all([
        (matchClient as any)
          .from("profiles")
          .select("referral_code")
          .eq("company_id", company.id)
          .maybeSingle(),
        (matchClient as any)
          .from("referrals")
          .select("id", { count: "exact", head: true })
          .eq("referrer_user_id", user.id),
        (matchClient as any)
          .from("referrals")
          .select("id", { count: "exact", head: true })
          .eq("referrer_user_id", user.id)
          .eq("status", "joined"),
      ]);

      const code: string | null = codeRes.data?.referral_code ?? null;
      const shareUrl = code
        ? `${typeof window !== "undefined" ? window.location.origin : ""}/login?ref=${code}`
        : null;

      return {
        code,
        shareUrl,
        totalSent: totalRes.count ?? 0,
        joinedCount: joinedRes.count ?? 0,
      };
    },
  });
}
