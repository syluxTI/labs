export type TuringEventStatus = "draft" | "open" | "closed" | "revealed";

export interface TuringEvent {
  id: string;
  name: string;
  status: TuringEventStatus;
  starts_at: string | null;
  ends_at: string | null;
  reveal_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface TuringPersona {
  id: string;
  event_id: string;
  display_name: string;
  avatar_url: string | null;
  system_prompt: string;
  human_user_id: string | null;
  human_capacity: number;
  elevenlabs_voice_id: string | null;
  audio_mode_until: string | null;
}

export interface TuringParticipant {
  id: string;
  event_id: string;
  client_user_id: string;
  persona_id: string;
  mode: "human" | "ai";
  routed_human_user_id: string | null;
  joined_at: string;
  last_seen_at: string | null;
}

export interface TuringMessage {
  id: string;
  participant_id: string;
  sender_type: "client" | "responder";
  content: string | null;
  audio_path: string | null;
  created_at: string;
}

export interface TuringParticipantState {
  participant_id: string;
  responder_typing: boolean;
  responder_recording: boolean;
  updated_at: string;
}
