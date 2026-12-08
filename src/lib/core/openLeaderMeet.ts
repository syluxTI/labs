import type { NavigateFunction } from "react-router-dom";
import { coerceCargos, type LeaderCargo } from "@/lib/core-methodology";

type MeetingLike = {
  kind: string;
  meeting_url: string | null;
  leader_contact_id: string | null;
};

/**
 * Abre o Meet em nova aba e navega para o roteiro correspondente em
 * `/core/roteiros`:
 *   - entrevista_lider → aba Líderes, filtrada pelas áreas do líder.
 *   - entrevista_dono  → aba Dono.
 *
 * `leaderCargo` (só usado no caso líder) pode vir como array (formato canônico
 * depois da migration 20260524000000), string única (legado) ou null;
 * `coerceCargos` normaliza pra `LeaderCargo[]` filtrando valores inválidos. O
 * `?cargos=` (plural) e o `?roteiro=` são os params que `CorePerguntasLideres` lê.
 */
export function openLeaderMeetWithRoteiro(
  meeting: MeetingLike,
  leaderCargo: LeaderCargo | LeaderCargo[] | string | string[] | null,
  navigate: NavigateFunction,
): void {
  if (meeting.meeting_url) {
    window.open(meeting.meeting_url, "_blank", "noopener,noreferrer");
  }
  if (meeting.kind === "entrevista_lider") {
    const cargos = coerceCargos(leaderCargo);
    const params = new URLSearchParams();
    if (cargos.length > 0) params.set("cargos", cargos.join(","));
    if (meeting.leader_contact_id) {
      params.set("leader", meeting.leader_contact_id);
    }
    navigate(`/core/roteiros?${params.toString()}`);
  } else if (meeting.kind === "entrevista_dono") {
    navigate("/core/roteiros?roteiro=dono");
  }
}
