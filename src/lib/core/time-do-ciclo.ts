/**
 * Quem está no ciclo, do jeito que o Mapa do CORE apresenta.
 *
 * Na execução os líderes já são usuários da plataforma (participants);
 * antes disso, o time é o que o dono cadastrou na Imersão (contacts).
 */
import type { ParticipantWithProfile } from "@/hooks/core/useParticipants";
import type { LeaderContact } from "@/hooks/core/useLeaderContacts";
import {
  LEADER_CARGO_LABELS,
  coerceCargos,
  type Pilar,
} from "@/lib/core-methodology";

export interface MembroDoTime {
  id: string;
  name: string;
  detail: string | null;
  pilares: Pilar[];
}

export function membrosDoTime(
  participants: readonly ParticipantWithProfile[],
  contacts: readonly LeaderContact[],
): MembroDoTime[] {
  if (participants.length > 0) {
    return participants.map((p) => ({
      id: p.id,
      name: p.full_name ?? p.email ?? "Líder",
      detail: p.cargo,
      pilares: p.pilar_responsavel ?? [],
    }));
  }
  return contacts.map((c) => ({
    id: c.id,
    name: c.full_name,
    // `cargo` guarda códigos de pilar ("operacao") — exibe o rótulo.
    detail:
      coerceCargos(c.cargo)
        .map((cargo) => LEADER_CARGO_LABELS[cargo])
        .join(" · ") || null,
    pilares: [],
  }));
}
