export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  core: {
    Tables: {
      artifacts: {
        Row: {
          artifact_type: string
          content: Json
          created_at: string
          created_by: string
          cycle_id: string
          fase: string
          file_url: string | null
          id: string
          pilar: string | null
          signed_at: string | null
          signed_by: string | null
          source_meeting_id: string | null
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          artifact_type: string
          content?: Json
          created_at?: string
          created_by: string
          cycle_id: string
          fase: string
          file_url?: string | null
          id?: string
          pilar?: string | null
          signed_at?: string | null
          signed_by?: string | null
          source_meeting_id?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          artifact_type?: string
          content?: Json
          created_at?: string
          created_by?: string
          cycle_id?: string
          fase?: string
          file_url?: string | null
          id?: string
          pilar?: string | null
          signed_at?: string | null
          signed_by?: string | null
          source_meeting_id?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "artifacts_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "artifacts_source_meeting_id_fkey"
            columns: ["source_meeting_id"]
            isOneToOne: false
            referencedRelation: "meetings"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_tokens: {
        Row: {
          consumed_at: string | null
          consumed_meeting_id: string | null
          created_at: string
          cycle_id: string
          engagement_id: string
          expires_at: string
          host_user_id: string | null
          id: string
          leader_contact_id: string
          opened_at: string | null
          purpose: string
          superseded_at: string | null
          token: string
        }
        Insert: {
          consumed_at?: string | null
          consumed_meeting_id?: string | null
          created_at?: string
          cycle_id: string
          engagement_id: string
          expires_at?: string
          host_user_id?: string | null
          id?: string
          leader_contact_id: string
          opened_at?: string | null
          purpose?: string
          superseded_at?: string | null
          token: string
        }
        Update: {
          consumed_at?: string | null
          consumed_meeting_id?: string | null
          created_at?: string
          cycle_id?: string
          engagement_id?: string
          expires_at?: string
          host_user_id?: string | null
          id?: string
          leader_contact_id?: string
          opened_at?: string | null
          purpose?: string
          superseded_at?: string | null
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_tokens_consumed_meeting_id_fkey"
            columns: ["consumed_meeting_id"]
            isOneToOne: false
            referencedRelation: "meetings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_tokens_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_tokens_engagement_id_fkey"
            columns: ["engagement_id"]
            isOneToOne: false
            referencedRelation: "engagements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_tokens_leader_contact_id_fkey"
            columns: ["leader_contact_id"]
            isOneToOne: false
            referencedRelation: "leader_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      cs_pool: {
        Row: {
          active: boolean
          added_at: string
          notes: string | null
          user_id: string
        }
        Insert: {
          active?: boolean
          added_at?: string
          notes?: string | null
          user_id: string
        }
        Update: {
          active?: boolean
          added_at?: string
          notes?: string | null
          user_id?: string
        }
        Relationships: []
      }
      cycles: {
        Row: {
          arquitetura_published_at: string | null
          ciclo_maturidade: string | null
          completed_at: string | null
          consultant_user_id: string | null
          created_at: string
          cs_user_id: string | null
          current_fase: string
          cycle_number: number
          engagement_id: string
          expected_end_at: string | null
          id: string
          imersao_docs_confirmed_at: string | null
          imersao_docs_validated_at: string | null
          lideres_skipped: boolean
          pilar_principal: string | null
          pilar_secundario: string | null
          priorizacao_published_at: string | null
          started_at: string
          status: string
          updated_at: string
        }
        Insert: {
          arquitetura_published_at?: string | null
          ciclo_maturidade?: string | null
          completed_at?: string | null
          consultant_user_id?: string | null
          created_at?: string
          cs_user_id?: string | null
          current_fase?: string
          cycle_number: number
          engagement_id: string
          expected_end_at?: string | null
          id?: string
          imersao_docs_confirmed_at?: string | null
          imersao_docs_validated_at?: string | null
          lideres_skipped?: boolean
          pilar_principal?: string | null
          pilar_secundario?: string | null
          priorizacao_published_at?: string | null
          started_at?: string
          status?: string
          updated_at?: string
        }
        Update: {
          arquitetura_published_at?: string | null
          ciclo_maturidade?: string | null
          completed_at?: string | null
          consultant_user_id?: string | null
          created_at?: string
          cs_user_id?: string | null
          current_fase?: string
          cycle_number?: number
          engagement_id?: string
          expected_end_at?: string | null
          id?: string
          imersao_docs_confirmed_at?: string | null
          imersao_docs_validated_at?: string | null
          lideres_skipped?: boolean
          pilar_principal?: string | null
          pilar_secundario?: string | null
          priorizacao_published_at?: string | null
          started_at?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cycles_engagement_id_fkey"
            columns: ["engagement_id"]
            isOneToOne: false
            referencedRelation: "engagements"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnostico_pool: {
        Row: {
          active: boolean
          added_at: string
          notes: string | null
          user_id: string
        }
        Insert: {
          active?: boolean
          added_at?: string
          notes?: string | null
          user_id: string
        }
        Update: {
          active?: boolean
          added_at?: string
          notes?: string | null
          user_id?: string
        }
        Relationships: []
      }
      engagement_participants: {
        Row: {
          active: boolean
          added_at: string
          cargo: string | null
          created_at: string
          engagement_id: string
          id: string
          notes: string | null
          pilar_responsavel: string[] | null
          removed_at: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          active?: boolean
          added_at?: string
          cargo?: string | null
          created_at?: string
          engagement_id: string
          id?: string
          notes?: string | null
          pilar_responsavel?: string[] | null
          removed_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          active?: boolean
          added_at?: string
          cargo?: string | null
          created_at?: string
          engagement_id?: string
          id?: string
          notes?: string | null
          pilar_responsavel?: string[] | null
          removed_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "engagement_participants_engagement_id_fkey"
            columns: ["engagement_id"]
            isOneToOne: false
            referencedRelation: "engagements"
            referencedColumns: ["id"]
          },
        ]
      }
      engagements: {
        Row: {
          company_id: string
          completed_at: string | null
          created_at: string
          cs_user_id: string | null
          id: string
          notes: string | null
          owner_user_id: string
          started_at: string | null
          status: string
          updated_at: string
        }
        Insert: {
          company_id: string
          completed_at?: string | null
          created_at?: string
          cs_user_id?: string | null
          id?: string
          notes?: string | null
          owner_user_id: string
          started_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          completed_at?: string | null
          created_at?: string
          cs_user_id?: string | null
          id?: string
          notes?: string | null
          owner_user_id?: string
          started_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      kpi_measurements: {
        Row: {
          created_at: string
          cycle_id: string
          id: string
          kpi_name: string
          measured_at: string
          measured_by: string
          note: string | null
          pilar: string
          status: string
          target_value: number | null
          unit: string | null
          updated_at: string
          value: number
        }
        Insert: {
          created_at?: string
          cycle_id: string
          id?: string
          kpi_name: string
          measured_at?: string
          measured_by: string
          note?: string | null
          pilar: string
          status?: string
          target_value?: number | null
          unit?: string | null
          updated_at?: string
          value: number
        }
        Update: {
          created_at?: string
          cycle_id?: string
          id?: string
          kpi_name?: string
          measured_at?: string
          measured_by?: string
          note?: string | null
          pilar?: string
          status?: string
          target_value?: number | null
          unit?: string | null
          updated_at?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "kpi_measurements_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "cycles"
            referencedColumns: ["id"]
          },
        ]
      }
      leader_contacts: {
        Row: {
          added_at: string
          added_by: string
          cargo: string[] | null
          created_at: string
          email: string
          engagement_id: string
          full_name: string
          id: string
          invited_at: string | null
          notes: string | null
          phone: string | null
          promoted_participant_id: string | null
          removed_at: string | null
          status: string
          updated_at: string
        }
        Insert: {
          added_at?: string
          added_by: string
          cargo?: string[] | null
          created_at?: string
          email: string
          engagement_id: string
          full_name: string
          id?: string
          invited_at?: string | null
          notes?: string | null
          phone?: string | null
          promoted_participant_id?: string | null
          removed_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          added_at?: string
          added_by?: string
          cargo?: string[] | null
          created_at?: string
          email?: string
          engagement_id?: string
          full_name?: string
          id?: string
          invited_at?: string | null
          notes?: string | null
          phone?: string | null
          promoted_participant_id?: string | null
          removed_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leader_contacts_engagement_id_fkey"
            columns: ["engagement_id"]
            isOneToOne: false
            referencedRelation: "engagements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leader_contacts_promoted_participant_id_fkey"
            columns: ["promoted_participant_id"]
            isOneToOne: false
            referencedRelation: "engagement_participants"
            referencedColumns: ["id"]
          },
        ]
      }
      matriz_decisao: {
        Row: {
          computed_at: string
          computed_by_model: string | null
          corte: string | null
          cycle_id: string
          desempate_por_efeito_dominio: boolean
          filtro_financeiro_by_pilar: Json
          financeiro_score: number | null
          impacto_by_pilar: Json
          indice_classificacao: string | null
          indice_core: number | null
          pilar_principal: string | null
          pilar_scores: Json
          pilar_secundario: string | null
          sustentacao: Json | null
          travado: boolean
          viabilidade: Json | null
          warnings: Json
        }
        Insert: {
          computed_at?: string
          computed_by_model?: string | null
          corte?: string | null
          cycle_id: string
          desempate_por_efeito_dominio?: boolean
          filtro_financeiro_by_pilar?: Json
          financeiro_score?: number | null
          impacto_by_pilar?: Json
          indice_classificacao?: string | null
          indice_core?: number | null
          pilar_principal?: string | null
          pilar_scores: Json
          pilar_secundario?: string | null
          sustentacao?: Json | null
          travado?: boolean
          viabilidade?: Json | null
          warnings?: Json
        }
        Update: {
          computed_at?: string
          computed_by_model?: string | null
          corte?: string | null
          cycle_id?: string
          desempate_por_efeito_dominio?: boolean
          filtro_financeiro_by_pilar?: Json
          financeiro_score?: number | null
          impacto_by_pilar?: Json
          indice_classificacao?: string | null
          indice_core?: number | null
          pilar_principal?: string | null
          pilar_scores?: Json
          pilar_secundario?: string | null
          sustentacao?: Json | null
          travado?: boolean
          viabilidade?: Json | null
          warnings?: Json
        }
        Relationships: [
          {
            foreignKeyName: "matriz_decisao_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: true
            referencedRelation: "cycles"
            referencedColumns: ["id"]
          },
        ]
      }
      meetings: {
        Row: {
          attendance_answer: string | null
          attendance_marked_at: string | null
          attendance_marked_by: string | null
          consultant_user_id: string
          created_at: string
          cycle_id: string
          end_time: string
          engagement_id: string
          extracted_at: string | null
          extraction: Json | null
          extraction_started_at: string | null
          extraction_status: string | null
          google_calendar_event_id: string | null
          id: string
          kind: string
          leader_contact_id: string | null
          meeting_code: string | null
          meeting_url: string | null
          notes: string | null
          participant_user_id: string | null
          pilar: string | null
          recording_url: string | null
          scheduled_by: string
          session_date: string
          start_time: string
          status: string
          title: string
          transcript: string | null
          transcript_entries: Json | null
          transcript_pulled_at: string | null
          transcript_status: string | null
          updated_at: string
          was_rescheduled: boolean
        }
        Insert: {
          attendance_answer?: string | null
          attendance_marked_at?: string | null
          attendance_marked_by?: string | null
          consultant_user_id: string
          created_at?: string
          cycle_id: string
          end_time: string
          engagement_id: string
          extracted_at?: string | null
          extraction?: Json | null
          extraction_started_at?: string | null
          extraction_status?: string | null
          google_calendar_event_id?: string | null
          id?: string
          kind: string
          leader_contact_id?: string | null
          meeting_code?: string | null
          meeting_url?: string | null
          notes?: string | null
          participant_user_id?: string | null
          pilar?: string | null
          recording_url?: string | null
          scheduled_by: string
          session_date: string
          start_time: string
          status?: string
          title: string
          transcript?: string | null
          transcript_entries?: Json | null
          transcript_pulled_at?: string | null
          transcript_status?: string | null
          updated_at?: string
          was_rescheduled?: boolean
        }
        Update: {
          attendance_answer?: string | null
          attendance_marked_at?: string | null
          attendance_marked_by?: string | null
          consultant_user_id?: string
          created_at?: string
          cycle_id?: string
          end_time?: string
          engagement_id?: string
          extracted_at?: string | null
          extraction?: Json | null
          extraction_started_at?: string | null
          extraction_status?: string | null
          google_calendar_event_id?: string | null
          id?: string
          kind?: string
          leader_contact_id?: string | null
          meeting_code?: string | null
          meeting_url?: string | null
          notes?: string | null
          participant_user_id?: string | null
          pilar?: string | null
          recording_url?: string | null
          scheduled_by?: string
          session_date?: string
          start_time?: string
          status?: string
          title?: string
          transcript?: string | null
          transcript_entries?: Json | null
          transcript_pulled_at?: string | null
          transcript_status?: string | null
          updated_at?: string
          was_rescheduled?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "meetings_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meetings_engagement_id_fkey"
            columns: ["engagement_id"]
            isOneToOne: false
            referencedRelation: "engagements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meetings_leader_contact_id_fkey"
            columns: ["leader_contact_id"]
            isOneToOne: false
            referencedRelation: "leader_contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      nps_responses: {
        Row: {
          comment: string | null
          created_at: string
          cycle_id: string
          id: string
          respondent_user_id: string
          score: number
        }
        Insert: {
          comment?: string | null
          created_at?: string
          cycle_id: string
          id?: string
          respondent_user_id: string
          score: number
        }
        Update: {
          comment?: string | null
          created_at?: string
          cycle_id?: string
          id?: string
          respondent_user_id?: string
          score?: number
        }
        Relationships: [
          {
            foreignKeyName: "nps_responses_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "cycles"
            referencedColumns: ["id"]
          },
        ]
      }
      onboarding_documents: {
        Row: {
          analysis_findings: Json | null
          analysis_status: string
          analyzed_at: string | null
          approved_at: string | null
          approved_by: string | null
          created_at: string
          cycle_id: string | null
          engagement_id: string
          file_name: string | null
          file_path: string | null
          id: string
          mime_type: string | null
          notes: string | null
          rejected_reason: string | null
          review_feedback: string | null
          size_bytes: number | null
          slot: string
          updated_at: string
          uploaded_at: string
          uploaded_by: string
        }
        Insert: {
          analysis_findings?: Json | null
          analysis_status?: string
          analyzed_at?: string | null
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          cycle_id?: string | null
          engagement_id: string
          file_name?: string | null
          file_path?: string | null
          id?: string
          mime_type?: string | null
          notes?: string | null
          rejected_reason?: string | null
          review_feedback?: string | null
          size_bytes?: number | null
          slot: string
          updated_at?: string
          uploaded_at?: string
          uploaded_by: string
        }
        Update: {
          analysis_findings?: Json | null
          analysis_status?: string
          analyzed_at?: string | null
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          cycle_id?: string | null
          engagement_id?: string
          file_name?: string | null
          file_path?: string | null
          id?: string
          mime_type?: string | null
          notes?: string | null
          rejected_reason?: string | null
          review_feedback?: string | null
          size_bytes?: number | null
          slot?: string
          updated_at?: string
          uploaded_at?: string
          uploaded_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "onboarding_documents_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "onboarding_documents_engagement_id_fkey"
            columns: ["engagement_id"]
            isOneToOne: false
            referencedRelation: "engagements"
            referencedColumns: ["id"]
          },
        ]
      }
      perfil_ideal_area_views: {
        Row: {
          area_id: string
          cycle_id: string
          id: string
          viewed_at: string
          viewer_user_id: string
        }
        Insert: {
          area_id: string
          cycle_id: string
          id?: string
          viewed_at?: string
          viewer_user_id: string
        }
        Update: {
          area_id?: string
          cycle_id?: string
          id?: string
          viewed_at?: string
          viewer_user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "perfil_ideal_area_views_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "cycles"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_action_evidence_rejections: {
        Row: {
          created_at: string
          cycle_id: string
          evidence_file_paths: string[] | null
          evidence_note: string | null
          evidence_submitted_at: string | null
          evidence_url: string | null
          id: string
          pilar: string
          progress_id: string
          rejected_at: string
          rejected_by: string | null
          rejection_reason: string
        }
        Insert: {
          created_at?: string
          cycle_id: string
          evidence_file_paths?: string[] | null
          evidence_note?: string | null
          evidence_submitted_at?: string | null
          evidence_url?: string | null
          id?: string
          pilar: string
          progress_id: string
          rejected_at?: string
          rejected_by?: string | null
          rejection_reason: string
        }
        Update: {
          created_at?: string
          cycle_id?: string
          evidence_file_paths?: string[] | null
          evidence_note?: string | null
          evidence_submitted_at?: string | null
          evidence_url?: string | null
          id?: string
          pilar?: string
          progress_id?: string
          rejected_at?: string
          rejected_by?: string | null
          rejection_reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "plan_action_evidence_rejections_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_action_evidence_rejections_progress_id_fkey"
            columns: ["progress_id"]
            isOneToOne: false
            referencedRelation: "plan_action_progress"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_action_progress: {
        Row: {
          action_key: string
          completed_at: string | null
          created_at: string
          cycle_id: string
          evidence_file_paths: string[] | null
          evidence_note: string | null
          evidence_rejection_reason: string | null
          evidence_reviewed_at: string | null
          evidence_reviewed_by: string | null
          evidence_status: string | null
          evidence_submitted_at: string | null
          evidence_url: string | null
          id: string
          owner_name: string | null
          pilar: string
          status: string
          title: string
          updated_at: string
          week_number: number
        }
        Insert: {
          action_key: string
          completed_at?: string | null
          created_at?: string
          cycle_id: string
          evidence_file_paths?: string[] | null
          evidence_note?: string | null
          evidence_rejection_reason?: string | null
          evidence_reviewed_at?: string | null
          evidence_reviewed_by?: string | null
          evidence_status?: string | null
          evidence_submitted_at?: string | null
          evidence_url?: string | null
          id?: string
          owner_name?: string | null
          pilar: string
          status?: string
          title: string
          updated_at?: string
          week_number: number
        }
        Update: {
          action_key?: string
          completed_at?: string | null
          created_at?: string
          cycle_id?: string
          evidence_file_paths?: string[] | null
          evidence_note?: string | null
          evidence_rejection_reason?: string | null
          evidence_reviewed_at?: string | null
          evidence_reviewed_by?: string | null
          evidence_status?: string | null
          evidence_submitted_at?: string | null
          evidence_url?: string | null
          id?: string
          owner_name?: string | null
          pilar?: string
          status?: string
          title?: string
          updated_at?: string
          week_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "plan_action_progress_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "cycles"
            referencedColumns: ["id"]
          },
        ]
      }
      subcriterio_scores: {
        Row: {
          confidence: string
          cycle_id: string
          id: string
          nota: number
          pilar: string
          rationale: string | null
          respondent_id: string | null
          respondent_kind: string
          scored_at: string
          scored_by_model: string | null
          subcriterio: string
        }
        Insert: {
          confidence?: string
          cycle_id: string
          id?: string
          nota: number
          pilar: string
          rationale?: string | null
          respondent_id?: string | null
          respondent_kind: string
          scored_at?: string
          scored_by_model?: string | null
          subcriterio: string
        }
        Update: {
          confidence?: string
          cycle_id?: string
          id?: string
          nota?: number
          pilar?: string
          rationale?: string | null
          respondent_id?: string | null
          respondent_kind?: string
          scored_at?: string
          scored_by_model?: string | null
          subcriterio?: string
        }
        Relationships: [
          {
            foreignKeyName: "subcriterio_scores_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "cycles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      advance_fase_if_complete: {
        Args: { p_cycle_id: string }
        Returns: undefined
      }
      compute_cs_pool_availability: {
        Args: { from_date: string; until_date: string }
        Returns: {
          available_date: string
          end_time: string
          host_uuid: string
          start_time: string
        }[]
      }
      compute_diagnostico_pool_availability: {
        Args: { from_date: string; until_date: string }
        Returns: {
          available_date: string
          end_time: string
          host_uuid: string
          start_time: string
        }[]
      }
      compute_host_availability: {
        Args: { from_date: string; host_uuid: string; until_date: string }
        Returns: {
          available_date: string
          end_time: string
          start_time: string
        }[]
      }
      fase_complete: {
        Args: { p_cycle_id: string; p_fase: string }
        Returns: boolean
      }
      has_access:
        | { Args: never; Returns: boolean }
        | { Args: { _user_id: string }; Returns: boolean }
      is_engagement_leader: {
        Args: { _engagement_id: string; _user_id: string }
        Returns: boolean
      }
      is_engagement_owner: {
        Args: { _engagement_id: string; _user_id: string }
        Returns: boolean
      }
      pick_next_cs: { Args: never; Returns: string }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  core: {
    Enums: {},
  },
} as const
