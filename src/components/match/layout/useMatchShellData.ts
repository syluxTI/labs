import { useAuthContext } from "@/contexts/AuthContext";
import { useUnreadReceivedMatchesCount } from "@/hooks/match/useMatchInterests";
import { useUnreadDmTotal } from "@/hooks/match/useMatchDm";
import { useMyMatchProfile } from "@/hooks/match/useMatchProfiles";
import { getMatchDisplayName } from "@/components/match/display-name";
import { useMatchSectionsLock } from "@/hooks/match/useMatchSectionsLock";
import { useEventosSemResposta } from "@/hooks/match/useMatchEvents";

/** O que a barra lateral e a barra inferior do Match web mostram. */
export function useMatchShellData() {
  const { company, profile } = useAuthContext();
  const { data: unreadMatches = 0 } = useUnreadReceivedMatchesCount();
  const unreadDms = useUnreadDmTotal();
  const { data: myProfile } = useMyMatchProfile();
  const { locked } = useMatchSectionsLock();
  const eventosSemResposta = useEventosSemResposta();
  return {
    unreadMatches,
    unreadDms,
    /** Eventos abertos que a pessoa ainda não confirmou nem recusou. */
    eventosSemResposta,
    myName: company?.id ? getMatchDisplayName(myProfile ?? null, company) : profile?.full_name || "Sua conta",
    myAvatar: myProfile?.featured_image_url ?? company?.logo_url ?? null,
    /** Subtítulo do cartão da conta: a equipe pode usar o Match sem empresa vinculada. */
    accountHint: company?.id ? "Sua empresa" : "Equipe BRL",
    sectionsLocked: locked,
  };
}
