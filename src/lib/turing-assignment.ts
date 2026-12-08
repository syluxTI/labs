export type TuringAssignmentPersona = {
  id: string;
  human_user_id: string | null;
  human_capacity: number;
};

export type TuringAssignment = {
  client_user_id: string;
  persona_id: string;
  mode: "human" | "ai";
  routed_human_user_id: string | null;
};

type Rng = () => number;

function shuffle<T>(arr: readonly T[], rng: Rng): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function assignParticipants(
  clientIds: readonly string[],
  personas: readonly TuringAssignmentPersona[],
  rng: Rng = Math.random,
): TuringAssignment[] {
  if (personas.length === 0) {
    throw new Error("assignParticipants requires at least one persona");
  }

  const shuffledClients = shuffle(clientIds, rng);

  const humanSlotsRemaining = new Map<string, number>();
  for (const persona of personas) {
    humanSlotsRemaining.set(
      persona.id,
      persona.human_user_id ? persona.human_capacity : 0,
    );
  }

  const result: TuringAssignment[] = [];

  for (const clientId of shuffledClients) {
    const personaIdx = Math.floor(rng() * personas.length);
    const persona = personas[personaIdx];
    const slotsLeft = humanSlotsRemaining.get(persona.id) ?? 0;

    if (slotsLeft > 0 && persona.human_user_id) {
      humanSlotsRemaining.set(persona.id, slotsLeft - 1);
      result.push({
        client_user_id: clientId,
        persona_id: persona.id,
        mode: "human",
        routed_human_user_id: persona.human_user_id,
      });
    } else {
      result.push({
        client_user_id: clientId,
        persona_id: persona.id,
        mode: "ai",
        routed_human_user_id: null,
      });
    }
  }

  return result;
}

export function mulberry32(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
