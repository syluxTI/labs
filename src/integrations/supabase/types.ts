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
  public: {
    Tables: {
      brand_audit_sessions: {
        Row: {
          ai_error: string | null
          ai_insights: Json | null
          ai_status: string
          answers: Json
          company_id: string
          created_at: string
          dimension_results: Json | null
          id: string
          instagram_data: Json | null
          instagram_username: string | null
          logo_storage_path: string | null
          main_product: string | null
          marketing_planning_progress: Json | null
          overall_classification: string | null
          overall_score: number | null
          segment: string | null
          updated_at: string
          user_id: string
          website_url: string | null
        }
        Insert: {
          ai_error?: string | null
          ai_insights?: Json | null
          ai_status?: string
          answers?: Json
          company_id: string
          created_at?: string
          dimension_results?: Json | null
          id?: string
          instagram_data?: Json | null
          instagram_username?: string | null
          logo_storage_path?: string | null
          main_product?: string | null
          marketing_planning_progress?: Json | null
          overall_classification?: string | null
          overall_score?: number | null
          segment?: string | null
          updated_at?: string
          user_id: string
          website_url?: string | null
        }
        Update: {
          ai_error?: string | null
          ai_insights?: Json | null
          ai_status?: string
          answers?: Json
          company_id?: string
          created_at?: string
          dimension_results?: Json | null
          id?: string
          instagram_data?: Json | null
          instagram_username?: string | null
          logo_storage_path?: string | null
          main_product?: string | null
          marketing_planning_progress?: Json | null
          overall_classification?: string | null
          overall_score?: number | null
          segment?: string | null
          updated_at?: string
          user_id?: string
          website_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "brand_audit_sessions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_ai_suggestions: {
        Row: {
          company_id: string
          confidence: number
          created_at: string
          detected_pillar: string | null
          dismissed_at: string | null
          dismissed_by: string | null
          id: string
          is_technical: boolean
          recommend_consultant: boolean
          recommended_consultant_id: string | null
          suggested_reply: string | null
          trigger_message_id: string
        }
        Insert: {
          company_id: string
          confidence?: number
          created_at?: string
          detected_pillar?: string | null
          dismissed_at?: string | null
          dismissed_by?: string | null
          id?: string
          is_technical?: boolean
          recommend_consultant?: boolean
          recommended_consultant_id?: string | null
          suggested_reply?: string | null
          trigger_message_id: string
        }
        Update: {
          company_id?: string
          confidence?: number
          created_at?: string
          detected_pillar?: string | null
          dismissed_at?: string | null
          dismissed_by?: string | null
          id?: string
          is_technical?: boolean
          recommend_consultant?: boolean
          recommended_consultant_id?: string | null
          suggested_reply?: string | null
          trigger_message_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_ai_suggestions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_ai_suggestions_trigger_message_id_fkey"
            columns: ["trigger_message_id"]
            isOneToOne: false
            referencedRelation: "chat_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          attachment_name: string | null
          attachment_path: string | null
          attachment_size: number | null
          attachment_type: string | null
          company_id: string
          content: string | null
          created_at: string
          first_staff_response_at: string | null
          id: string
          is_read: boolean | null
          read_at: string | null
          sender_id: string
          sender_type: string
        }
        Insert: {
          attachment_name?: string | null
          attachment_path?: string | null
          attachment_size?: number | null
          attachment_type?: string | null
          company_id: string
          content?: string | null
          created_at?: string
          first_staff_response_at?: string | null
          id?: string
          is_read?: boolean | null
          read_at?: string | null
          sender_id: string
          sender_type: string
        }
        Update: {
          attachment_name?: string | null
          attachment_path?: string | null
          attachment_size?: number | null
          attachment_type?: string | null
          company_id?: string
          content?: string | null
          created_at?: string
          first_staff_response_at?: string | null
          id?: string
          is_read?: boolean | null
          read_at?: string | null
          sender_id?: string
          sender_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_participants: {
        Row: {
          added_by: string | null
          company_id: string
          id: string
          joined_at: string
          left_at: string | null
          role: string
          user_id: string
        }
        Insert: {
          added_by?: string | null
          company_id: string
          id?: string
          joined_at?: string
          left_at?: string | null
          role?: string
          user_id: string
        }
        Update: {
          added_by?: string | null
          company_id?: string
          id?: string
          joined_at?: string
          left_at?: string | null
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_participants_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_assignments: {
        Row: {
          assigned_at: string
          company_id: string
          id: string
          is_primary: boolean | null
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          assigned_at?: string
          company_id: string
          id?: string
          is_primary?: boolean | null
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          assigned_at?: string
          company_id?: string
          id?: string
          is_primary?: boolean | null
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_assignments_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_contacts: {
        Row: {
          address: string | null
          birth_date: string | null
          children: boolean | null
          company_id: string
          created_at: string
          email: string | null
          id: string
          instagram_handle: string | null
          is_decision_maker: boolean | null
          is_primary: boolean | null
          marital_status: string | null
          name: string
          notes: string | null
          phone: string | null
          profile_photo_url: string | null
          role: string | null
          updated_at: string
        }
        Insert: {
          address?: string | null
          birth_date?: string | null
          children?: boolean | null
          company_id: string
          created_at?: string
          email?: string | null
          id?: string
          instagram_handle?: string | null
          is_decision_maker?: boolean | null
          is_primary?: boolean | null
          marital_status?: string | null
          name: string
          notes?: string | null
          phone?: string | null
          profile_photo_url?: string | null
          role?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          birth_date?: string | null
          children?: boolean | null
          company_id?: string
          created_at?: string
          email?: string | null
          id?: string
          instagram_handle?: string | null
          is_decision_maker?: boolean | null
          is_primary?: boolean | null
          marital_status?: string | null
          name?: string
          notes?: string | null
          phone?: string | null
          profile_photo_url?: string | null
          role?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_contacts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_notes: {
        Row: {
          company_id: string
          content: string
          created_at: string
          created_by: string
          id: string
          is_pinned: boolean | null
          note_type: string | null
          updated_at: string
        }
        Insert: {
          company_id: string
          content: string
          created_at?: string
          created_by: string
          id?: string
          is_pinned?: boolean | null
          note_type?: string | null
          updated_at?: string
        }
        Update: {
          company_id?: string
          content?: string
          created_at?: string
          created_by?: string
          id?: string
          is_pinned?: boolean | null
          note_type?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_notes_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_products: {
        Row: {
          company_id: string
          created_at: string
          enrolled_at: string
          id: string
          product_id: string
          status: string
          updated_at: string
        }
        Insert: {
          company_id: string
          created_at?: string
          enrolled_at?: string
          id?: string
          product_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          enrolled_at?: string
          id?: string
          product_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_products_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      company_tasks: {
        Row: {
          assigned_to: string | null
          company_id: string
          completed_at: string | null
          completed_by: string | null
          created_at: string
          created_by: string
          description: string | null
          due_date: string | null
          id: string
          priority: string | null
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          assigned_to?: string | null
          company_id: string
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          due_date?: string | null
          id?: string
          priority?: string | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          company_id?: string
          completed_at?: string | null
          completed_by?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          due_date?: string | null
          id?: string
          priority?: string | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_tasks_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_team_members: {
        Row: {
          assigned_at: string
          company_id: string
          created_at: string
          id: string
          is_primary: boolean | null
          notes: string | null
          role: string
          updated_at: string
          user_id: string
        }
        Insert: {
          assigned_at?: string
          company_id: string
          created_at?: string
          id?: string
          is_primary?: boolean | null
          notes?: string | null
          role: string
          updated_at?: string
          user_id: string
        }
        Update: {
          assigned_at?: string
          company_id?: string
          created_at?: string
          id?: string
          is_primary?: boolean | null
          notes?: string | null
          role?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_team_members_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      company_timeline_events: {
        Row: {
          actor_id: string | null
          actor_type: string | null
          company_id: string
          created_at: string
          description: string | null
          event_type: string
          id: string
          metadata: Json | null
          title: string
        }
        Insert: {
          actor_id?: string | null
          actor_type?: string | null
          company_id: string
          created_at?: string
          description?: string | null
          event_type: string
          id?: string
          metadata?: Json | null
          title: string
        }
        Update: {
          actor_id?: string | null
          actor_type?: string | null
          company_id?: string
          created_at?: string
          description?: string | null
          event_type?: string
          id?: string
          metadata?: Json | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_timeline_events_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      consultant_availability: {
        Row: {
          consultant_id: string
          created_at: string | null
          day_of_week: number
          end_time: string
          id: string
          is_active: boolean | null
          start_time: string
        }
        Insert: {
          consultant_id: string
          created_at?: string | null
          day_of_week: number
          end_time: string
          id?: string
          is_active?: boolean | null
          start_time: string
        }
        Update: {
          consultant_id?: string
          created_at?: string | null
          day_of_week?: number
          end_time?: string
          id?: string
          is_active?: boolean | null
          start_time?: string
        }
        Relationships: []
      }
      consultant_blocked_times: {
        Row: {
          block_date: string
          consultant_id: string
          created_at: string
          created_by: string | null
          end_time: string
          id: string
          reason: string | null
          start_time: string
          updated_at: string
        }
        Insert: {
          block_date: string
          consultant_id: string
          created_at?: string
          created_by?: string | null
          end_time: string
          id?: string
          reason?: string | null
          start_time: string
          updated_at?: string
        }
        Update: {
          block_date?: string
          consultant_id?: string
          created_at?: string
          created_by?: string | null
          end_time?: string
          id?: string
          reason?: string | null
          start_time?: string
          updated_at?: string
        }
        Relationships: []
      }
      consultant_blocks: {
        Row: {
          consultant_id: string
          created_at: string | null
          end_datetime: string
          id: string
          reason: string | null
          start_datetime: string
        }
        Insert: {
          consultant_id: string
          created_at?: string | null
          end_datetime: string
          id?: string
          reason?: string | null
          start_datetime: string
        }
        Update: {
          consultant_id?: string
          created_at?: string | null
          end_datetime?: string
          id?: string
          reason?: string | null
          start_datetime?: string
        }
        Relationships: []
      }
      consultant_date_overrides: {
        Row: {
          consultant_id: string
          created_at: string | null
          end_time: string | null
          id: string
          is_available: boolean | null
          override_date: string
          reason: string | null
          start_time: string | null
        }
        Insert: {
          consultant_id: string
          created_at?: string | null
          end_time?: string | null
          id?: string
          is_available?: boolean | null
          override_date: string
          reason?: string | null
          start_time?: string | null
        }
        Update: {
          consultant_id?: string
          created_at?: string | null
          end_time?: string | null
          id?: string
          is_available?: boolean | null
          override_date?: string
          reason?: string | null
          start_time?: string | null
        }
        Relationships: []
      }
      consultant_slots: {
        Row: {
          consultant_id: string
          created_at: string | null
          end_time: string
          id: string
          is_available: boolean | null
          slot_date: string
          start_time: string
        }
        Insert: {
          consultant_id: string
          created_at?: string | null
          end_time: string
          id?: string
          is_available?: boolean | null
          slot_date: string
          start_time: string
        }
        Update: {
          consultant_id?: string
          created_at?: string | null
          end_time?: string
          id?: string
          is_available?: boolean | null
          slot_date?: string
          start_time?: string
        }
        Relationships: []
      }
      consulting_sessions: {
        Row: {
          ai_insights: Json | null
          ai_insights_original: Json | null
          ai_report_status: string | null
          ata: Json | null
          ata_generated_at: string | null
          auto_scheduled: boolean | null
          company_id: string
          consultant_id: string
          created_at: string | null
          end_time: string
          executive_report: Json | null
          executive_report_original: Json | null
          executive_report_status: string | null
          google_calendar_event_id: string | null
          id: string
          implementation_timeline: Json | null
          implementation_timeline_original: Json | null
          implementation_timeline_status: string | null
          kr_number: number | null
          meeting_artifacts_fetched_at: string | null
          meeting_code: string | null
          meeting_url: string | null
          notes: string | null
          nps_unlocked: boolean
          nps_unlocked_at: string | null
          nps_unlocked_by: string | null
          planning_progress: Json | null
          recording_drive_file_id: string | null
          recording_status: string | null
          recording_url: string | null
          reports_published_at: string | null
          scheduled_by: string | null
          session_date: string
          session_type: string | null
          start_time: string
          status: string | null
          transcript_entries: Json | null
          transcript_status: string | null
          transcript_text: string | null
          updated_at: string | null
        }
        Insert: {
          ai_insights?: Json | null
          ai_insights_original?: Json | null
          ai_report_status?: string | null
          ata?: Json | null
          ata_generated_at?: string | null
          auto_scheduled?: boolean | null
          company_id: string
          consultant_id: string
          created_at?: string | null
          end_time: string
          executive_report?: Json | null
          executive_report_original?: Json | null
          executive_report_status?: string | null
          google_calendar_event_id?: string | null
          id?: string
          implementation_timeline?: Json | null
          implementation_timeline_original?: Json | null
          implementation_timeline_status?: string | null
          kr_number?: number | null
          meeting_artifacts_fetched_at?: string | null
          meeting_code?: string | null
          meeting_url?: string | null
          notes?: string | null
          nps_unlocked?: boolean
          nps_unlocked_at?: string | null
          nps_unlocked_by?: string | null
          planning_progress?: Json | null
          recording_drive_file_id?: string | null
          recording_status?: string | null
          recording_url?: string | null
          reports_published_at?: string | null
          scheduled_by?: string | null
          session_date: string
          session_type?: string | null
          start_time: string
          status?: string | null
          transcript_entries?: Json | null
          transcript_status?: string | null
          transcript_text?: string | null
          updated_at?: string | null
        }
        Update: {
          ai_insights?: Json | null
          ai_insights_original?: Json | null
          ai_report_status?: string | null
          ata?: Json | null
          ata_generated_at?: string | null
          auto_scheduled?: boolean | null
          company_id?: string
          consultant_id?: string
          created_at?: string | null
          end_time?: string
          executive_report?: Json | null
          executive_report_original?: Json | null
          executive_report_status?: string | null
          google_calendar_event_id?: string | null
          id?: string
          implementation_timeline?: Json | null
          implementation_timeline_original?: Json | null
          implementation_timeline_status?: string | null
          kr_number?: number | null
          meeting_artifacts_fetched_at?: string | null
          meeting_code?: string | null
          meeting_url?: string | null
          notes?: string | null
          nps_unlocked?: boolean
          nps_unlocked_at?: string | null
          nps_unlocked_by?: string | null
          planning_progress?: Json | null
          recording_drive_file_id?: string | null
          recording_status?: string | null
          recording_url?: string | null
          reports_published_at?: string | null
          scheduled_by?: string | null
          session_date?: string
          session_type?: string | null
          start_time?: string
          status?: string | null
          transcript_entries?: Json | null
          transcript_status?: string | null
          transcript_text?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "consulting_sessions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consulting_sessions_consultant_id_fkey"
            columns: ["consultant_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      cs_cronograma_event_attendees: {
        Row: {
          added_at: string
          added_by: string | null
          consultant_id: string
          event_id: string
          id: string
        }
        Insert: {
          added_at?: string
          added_by?: string | null
          consultant_id: string
          event_id: string
          id?: string
        }
        Update: {
          added_at?: string
          added_by?: string | null
          consultant_id?: string
          event_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cs_cronograma_event_attendees_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "cs_cronograma_events"
            referencedColumns: ["id"]
          },
        ]
      }
      cs_cronograma_events: {
        Row: {
          color: string | null
          created_at: string
          description: string | null
          end_time: string | null
          event_date: string
          id: string
          location: string | null
          owner_id: string
          start_time: string | null
          team: string
          title: string
          updated_at: string
        }
        Insert: {
          color?: string | null
          created_at?: string
          description?: string | null
          end_time?: string | null
          event_date: string
          id?: string
          location?: string | null
          owner_id: string
          start_time?: string | null
          team: string
          title: string
          updated_at?: string
        }
        Update: {
          color?: string | null
          created_at?: string
          description?: string | null
          end_time?: string | null
          event_date?: string
          id?: string
          location?: string | null
          owner_id?: string
          start_time?: string | null
          team?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      diagnostic_answers: {
        Row: {
          adjusted_score: number | null
          answered_at: string
          evidence_url: string | null
          evidence_verified: boolean | null
          id: string
          notes: string | null
          question_id: string
          raw_score: number | null
          session_id: string
          value: Json
        }
        Insert: {
          adjusted_score?: number | null
          answered_at?: string
          evidence_url?: string | null
          evidence_verified?: boolean | null
          id?: string
          notes?: string | null
          question_id: string
          raw_score?: number | null
          session_id: string
          value: Json
        }
        Update: {
          adjusted_score?: number | null
          answered_at?: string
          evidence_url?: string | null
          evidence_verified?: boolean | null
          id?: string
          notes?: string | null
          question_id?: string
          raw_score?: number | null
          session_id?: string
          value?: Json
        }
        Relationships: [
          {
            foreignKeyName: "diagnostic_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "diagnostic_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnostic_answers_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "diagnostic_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnostic_block_scores: {
        Row: {
          block_id: string
          calculated_at: string
          id: string
          maturity_level: string | null
          raw_score: number | null
          session_id: string
          weighted_score: number | null
        }
        Insert: {
          block_id: string
          calculated_at?: string
          id?: string
          maturity_level?: string | null
          raw_score?: number | null
          session_id: string
          weighted_score?: number | null
        }
        Update: {
          block_id?: string
          calculated_at?: string
          id?: string
          maturity_level?: string | null
          raw_score?: number | null
          session_id?: string
          weighted_score?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "block_scores_block_id_fkey"
            columns: ["block_id"]
            isOneToOne: false
            referencedRelation: "diagnostic_blocks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "block_scores_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "diagnostic_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnostic_blocks: {
        Row: {
          config: Json | null
          created_at: string
          description: string | null
          diagnostic_id: string
          icon: string | null
          id: string
          is_active: boolean | null
          name: string
          order_index: number | null
          slug: string
          updated_at: string
          weight: number | null
        }
        Insert: {
          config?: Json | null
          created_at?: string
          description?: string | null
          diagnostic_id: string
          icon?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          order_index?: number | null
          slug: string
          updated_at?: string
          weight?: number | null
        }
        Update: {
          config?: Json | null
          created_at?: string
          description?: string | null
          diagnostic_id?: string
          icon?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          order_index?: number | null
          slug?: string
          updated_at?: string
          weight?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "blocks_diagnostic_id_fkey"
            columns: ["diagnostic_id"]
            isOneToOne: false
            referencedRelation: "diagnostic_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnostic_questions: {
        Row: {
          block_id: string
          config: Json | null
          created_at: string
          description: string | null
          evidence_description: string | null
          id: string
          input_type: string
          is_active: boolean | null
          is_required: boolean | null
          order_index: number | null
          requires_evidence: boolean | null
          text: string
          updated_at: string
          weight: number | null
        }
        Insert: {
          block_id: string
          config?: Json | null
          created_at?: string
          description?: string | null
          evidence_description?: string | null
          id?: string
          input_type: string
          is_active?: boolean | null
          is_required?: boolean | null
          order_index?: number | null
          requires_evidence?: boolean | null
          text: string
          updated_at?: string
          weight?: number | null
        }
        Update: {
          block_id?: string
          config?: Json | null
          created_at?: string
          description?: string | null
          evidence_description?: string | null
          id?: string
          input_type?: string
          is_active?: boolean | null
          is_required?: boolean | null
          order_index?: number | null
          requires_evidence?: boolean | null
          text?: string
          updated_at?: string
          weight?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "questions_block_id_fkey"
            columns: ["block_id"]
            isOneToOne: false
            referencedRelation: "diagnostic_blocks"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnostic_sessions: {
        Row: {
          company_id: string
          completed_at: string | null
          created_at: string
          current_block_id: string | null
          current_question_index: number | null
          diagnostic_id: string
          id: string
          maturity_level: string | null
          metadata: Json | null
          notes: string | null
          overall_score: number | null
          respondent_id: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          started_at: string | null
          status: Database["public"]["Enums"]["diagnostic_status"]
          updated_at: string
        }
        Insert: {
          company_id: string
          completed_at?: string | null
          created_at?: string
          current_block_id?: string | null
          current_question_index?: number | null
          diagnostic_id: string
          id?: string
          maturity_level?: string | null
          metadata?: Json | null
          notes?: string | null
          overall_score?: number | null
          respondent_id?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["diagnostic_status"]
          updated_at?: string
        }
        Update: {
          company_id?: string
          completed_at?: string | null
          created_at?: string
          current_block_id?: string | null
          current_question_index?: number | null
          diagnostic_id?: string
          id?: string
          maturity_level?: string | null
          metadata?: Json | null
          notes?: string | null
          overall_score?: number | null
          respondent_id?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["diagnostic_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "diagnostic_sessions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnostic_sessions_current_block_id_fkey"
            columns: ["current_block_id"]
            isOneToOne: false
            referencedRelation: "diagnostic_blocks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "diagnostic_sessions_diagnostic_id_fkey"
            columns: ["diagnostic_id"]
            isOneToOne: false
            referencedRelation: "diagnostic_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      diagnostic_templates: {
        Row: {
          config: Json | null
          created_at: string
          description: string | null
          id: string
          is_active: boolean | null
          name: string
          slug: string
          updated_at: string
          version: string | null
        }
        Insert: {
          config?: Json | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          slug: string
          updated_at?: string
          version?: string | null
        }
        Update: {
          config?: Json | null
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          slug?: string
          updated_at?: string
          version?: string | null
        }
        Relationships: []
      }
      event_consultation_bookings: {
        Row: {
          client_email: string | null
          client_name: string
          client_phone: string | null
          company_name: string
          consultant: string
          consultant_notes: string | null
          created_at: string | null
          end_time: string
          event_date: string
          id: string
          monthly_revenue: string
          pain_point: string | null
          start_time: string
          status: string | null
        }
        Insert: {
          client_email?: string | null
          client_name: string
          client_phone?: string | null
          company_name: string
          consultant: string
          consultant_notes?: string | null
          created_at?: string | null
          end_time: string
          event_date: string
          id?: string
          monthly_revenue: string
          pain_point?: string | null
          start_time: string
          status?: string | null
        }
        Update: {
          client_email?: string | null
          client_name?: string
          client_phone?: string | null
          company_name?: string
          consultant?: string
          consultant_notes?: string | null
          created_at?: string | null
          end_time?: string
          event_date?: string
          id?: string
          monthly_revenue?: string
          pain_point?: string | null
          start_time?: string
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_consultation_bookings_event_date_fkey"
            columns: ["event_date"]
            isOneToOne: false
            referencedRelation: "event_consultation_days"
            referencedColumns: ["event_date"]
          },
        ]
      }
      event_consultation_days: {
        Row: {
          created_at: string | null
          event_date: string
          id: string
          label: string | null
        }
        Insert: {
          created_at?: string | null
          event_date: string
          id?: string
          label?: string | null
        }
        Update: {
          created_at?: string | null
          event_date?: string
          id?: string
          label?: string | null
        }
        Relationships: []
      }
      health_score_events: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          delta: number
          id: string
          reason: string
          reversed_at: string | null
          reversed_by: string | null
          reversed_reason: string | null
          source_event: string
          source_id: string | null
          source_table: string
        }
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          delta: number
          id?: string
          reason: string
          reversed_at?: string | null
          reversed_by?: string | null
          reversed_reason?: string | null
          source_event: string
          source_id?: string | null
          source_table: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          delta?: number
          id?: string
          reason?: string
          reversed_at?: string | null
          reversed_by?: string | null
          reversed_reason?: string | null
          source_event?: string
          source_id?: string | null
          source_table?: string
        }
        Relationships: [
          {
            foreignKeyName: "health_score_events_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      match_vanguard_interests: {
        Row: {
          created_at: string
          from_company_id: string
          from_user_id: string
          id: string
          mutual_at: string | null
          notified_at: string | null
          read_at: string | null
          status: string
          to_company_id: string
        }
        Insert: {
          created_at?: string
          from_company_id: string
          from_user_id: string
          id?: string
          mutual_at?: string | null
          notified_at?: string | null
          read_at?: string | null
          status?: string
          to_company_id: string
        }
        Update: {
          created_at?: string
          from_company_id?: string
          from_user_id?: string
          id?: string
          mutual_at?: string | null
          notified_at?: string | null
          read_at?: string | null
          status?: string
          to_company_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_vanguard_interests_from_company_id_fkey"
            columns: ["from_company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_vanguard_interests_to_company_id_fkey"
            columns: ["to_company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      match_vanguard_profile_tags: {
        Row: {
          created_at: string
          profile_id: string
          tag_id: string
        }
        Insert: {
          created_at?: string
          profile_id: string
          tag_id: string
        }
        Update: {
          created_at?: string
          profile_id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_vanguard_profile_tags_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "match_vanguard_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_vanguard_profile_tags_tag_id_fkey"
            columns: ["tag_id"]
            isOneToOne: false
            referencedRelation: "match_vanguard_tags"
            referencedColumns: ["id"]
          },
        ]
      }
      match_vanguard_profiles: {
        Row: {
          categories: string[]
          company_id: string
          created_at: string
          email_contact: string | null
          featured_image_url: string | null
          id: string
          instagram: string | null
          is_published: boolean
          last_edited_by: string | null
          looking_for: string | null
          pitch: string | null
          price_text: string | null
          product_description: string | null
          product_name: string | null
          unpublished_at: string | null
          updated_at: string
          website: string | null
          whatsapp_contact: string | null
        }
        Insert: {
          categories?: string[]
          company_id: string
          created_at?: string
          email_contact?: string | null
          featured_image_url?: string | null
          id?: string
          instagram?: string | null
          is_published?: boolean
          last_edited_by?: string | null
          looking_for?: string | null
          pitch?: string | null
          price_text?: string | null
          product_description?: string | null
          product_name?: string | null
          unpublished_at?: string | null
          updated_at?: string
          website?: string | null
          whatsapp_contact?: string | null
        }
        Update: {
          categories?: string[]
          company_id?: string
          created_at?: string
          email_contact?: string | null
          featured_image_url?: string | null
          id?: string
          instagram?: string | null
          is_published?: boolean
          last_edited_by?: string | null
          looking_for?: string | null
          pitch?: string | null
          price_text?: string | null
          product_description?: string | null
          product_name?: string | null
          unpublished_at?: string | null
          updated_at?: string
          website?: string | null
          whatsapp_contact?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "match_vanguard_profiles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      match_vanguard_tags: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          name: string
          name_normalized: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          name_normalized: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          name_normalized?: string
        }
        Relationships: []
      }
      monitoria_presencas: {
        Row: {
          created_at: string | null
          id: string
          monitoria_id: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          monitoria_id: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          monitoria_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "monitoria_presencas_monitoria_id_fkey"
            columns: ["monitoria_id"]
            isOneToOne: false
            referencedRelation: "monitorias"
            referencedColumns: ["id"]
          },
        ]
      }
      monitorias: {
        Row: {
          apresentador_id: string | null
          created_at: string | null
          data: string
          descricao: string | null
          horario: string
          id: string
          imagem_url: string | null
          is_active: boolean | null
          link: string | null
          material_path: string | null
          material_released: boolean
          tema: string
          updated_at: string | null
        }
        Insert: {
          apresentador_id?: string | null
          created_at?: string | null
          data: string
          descricao?: string | null
          horario: string
          id?: string
          imagem_url?: string | null
          is_active?: boolean | null
          link?: string | null
          material_path?: string | null
          material_released?: boolean
          tema: string
          updated_at?: string | null
        }
        Update: {
          apresentador_id?: string | null
          created_at?: string | null
          data?: string
          descricao?: string | null
          horario?: string
          id?: string
          imagem_url?: string | null
          is_active?: boolean | null
          link?: string | null
          material_path?: string | null
          material_released?: boolean
          tema?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      nps_questions: {
        Row: {
          created_at: string
          high_label: string | null
          id: string
          is_active: boolean
          is_required: boolean
          low_label: string | null
          question_key: string
          question_text: string
          question_type: string
          scale_max: number | null
          scale_min: number | null
          sort_order: number
          survey_type: string
        }
        Insert: {
          created_at?: string
          high_label?: string | null
          id?: string
          is_active?: boolean
          is_required?: boolean
          low_label?: string | null
          question_key: string
          question_text: string
          question_type?: string
          scale_max?: number | null
          scale_min?: number | null
          sort_order?: number
          survey_type?: string
        }
        Update: {
          created_at?: string
          high_label?: string | null
          id?: string
          is_active?: boolean
          is_required?: boolean
          low_label?: string | null
          question_key?: string
          question_text?: string
          question_type?: string
          scale_max?: number | null
          scale_min?: number | null
          sort_order?: number
          survey_type?: string
        }
        Relationships: []
      }
      nps_surveys: {
        Row: {
          company_id: string
          consultant_id: string | null
          consulting_session_id: string | null
          consultoria: number | null
          created_at: string
          diagnostic_session_id: string | null
          feedback: string | null
          feedback_extra: string | null
          id: string
          monitoria_id: string | null
          program_indication: number
          survey_type: string
          user_id: string
        }
        Insert: {
          company_id: string
          consultant_id?: string | null
          consulting_session_id?: string | null
          consultoria?: number | null
          created_at?: string
          diagnostic_session_id?: string | null
          feedback?: string | null
          feedback_extra?: string | null
          id?: string
          monitoria_id?: string | null
          program_indication: number
          survey_type?: string
          user_id: string
        }
        Update: {
          company_id?: string
          consultant_id?: string | null
          consulting_session_id?: string | null
          consultoria?: number | null
          created_at?: string
          diagnostic_session_id?: string | null
          feedback?: string | null
          feedback_extra?: string | null
          id?: string
          monitoria_id?: string | null
          program_indication?: number
          survey_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nps_surveys_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nps_surveys_consulting_session_id_fkey"
            columns: ["consulting_session_id"]
            isOneToOne: false
            referencedRelation: "consulting_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nps_surveys_diagnostic_session_id_fkey"
            columns: ["diagnostic_session_id"]
            isOneToOne: false
            referencedRelation: "diagnostic_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nps_surveys_monitoria_id_fkey"
            columns: ["monitoria_id"]
            isOneToOne: false
            referencedRelation: "monitorias"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          logo_url: string | null
          name: string
          slug: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          logo_url?: string | null
          name: string
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          logo_url?: string | null
          name?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      report_diffs: {
        Row: {
          approved_by: string | null
          change_count: number | null
          company_id: string | null
          created_at: string | null
          diff: Json
          diff_summary: string | null
          edited: Json
          id: string
          original: Json
          report_type: string
          session_id: string
        }
        Insert: {
          approved_by?: string | null
          change_count?: number | null
          company_id?: string | null
          created_at?: string | null
          diff: Json
          diff_summary?: string | null
          edited: Json
          id?: string
          original: Json
          report_type: string
          session_id: string
        }
        Update: {
          approved_by?: string | null
          change_count?: number | null
          company_id?: string | null
          created_at?: string | null
          diff?: Json
          diff_summary?: string | null
          edited?: Json
          id?: string
          original?: Json
          report_type?: string
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "report_diffs_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "consulting_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      staff_profiles: {
        Row: {
          bio: string | null
          created_at: string
          google_calendar_connected: boolean | null
          google_calendar_id: string | null
          google_refresh_token: string | null
          id: string
          specialties: string[] | null
          updated_at: string
        }
        Insert: {
          bio?: string | null
          created_at?: string
          google_calendar_connected?: boolean | null
          google_calendar_id?: string | null
          google_refresh_token?: string | null
          id: string
          specialties?: string[] | null
          updated_at?: string
        }
        Update: {
          bio?: string | null
          created_at?: string
          google_calendar_connected?: boolean | null
          google_calendar_id?: string | null
          google_refresh_token?: string | null
          id?: string
          specialties?: string[] | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_profiles_id_fkey"
            columns: ["id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      trilha_aula_comments: {
        Row: {
          aula_id: string
          content: string
          created_at: string
          id: string
          user_id: string
        }
        Insert: {
          aula_id: string
          content: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          aula_id?: string
          content?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trilha_aula_comments_aula_id_fkey"
            columns: ["aula_id"]
            isOneToOne: false
            referencedRelation: "trilha_aulas"
            referencedColumns: ["id"]
          },
        ]
      }
      trilha_aula_completions: {
        Row: {
          attempts_used: number
          aula_id: string
          completed_at: string
          id: string
          user_id: string
        }
        Insert: {
          attempts_used?: number
          aula_id: string
          completed_at?: string
          id?: string
          user_id: string
        }
        Update: {
          attempts_used?: number
          aula_id?: string
          completed_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trilha_aula_completions_aula_id_fkey"
            columns: ["aula_id"]
            isOneToOne: false
            referencedRelation: "trilha_aulas"
            referencedColumns: ["id"]
          },
        ]
      }
      trilha_aula_likes: {
        Row: {
          aula_id: string
          created_at: string
          id: string
          user_id: string
        }
        Insert: {
          aula_id: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          aula_id?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trilha_aula_likes_aula_id_fkey"
            columns: ["aula_id"]
            isOneToOne: false
            referencedRelation: "trilha_aulas"
            referencedColumns: ["id"]
          },
        ]
      }
      trilha_aula_ratings: {
        Row: {
          aula_id: string
          created_at: string
          id: string
          rating: number
          user_id: string
        }
        Insert: {
          aula_id: string
          created_at?: string
          id?: string
          rating: number
          user_id: string
        }
        Update: {
          aula_id?: string
          created_at?: string
          id?: string
          rating?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trilha_aula_ratings_aula_id_fkey"
            columns: ["aula_id"]
            isOneToOne: false
            referencedRelation: "trilha_aulas"
            referencedColumns: ["id"]
          },
        ]
      }
      trilha_aula_video_progress: {
        Row: {
          aula_id: string
          created_at: string
          id: string
          last_updated_at: string
          percent_watched: number
          reached_100: boolean
          reached_50: boolean
          user_id: string
        }
        Insert: {
          aula_id: string
          created_at?: string
          id?: string
          last_updated_at?: string
          percent_watched?: number
          reached_100?: boolean
          reached_50?: boolean
          user_id: string
        }
        Update: {
          aula_id?: string
          created_at?: string
          id?: string
          last_updated_at?: string
          percent_watched?: number
          reached_100?: boolean
          reached_50?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trilha_aula_video_progress_aula_id_fkey"
            columns: ["aula_id"]
            isOneToOne: false
            referencedRelation: "trilha_aulas"
            referencedColumns: ["id"]
          },
        ]
      }
      trilha_aulas: {
        Row: {
          alpaclass_lesson_id: number | null
          created_at: string
          description: string | null
          duration: string | null
          id: string
          module_id: string
          panda_video_id: string | null
          panda_video_url: string
          sort_order: number
          thumbnail_url: string | null
          title: string
        }
        Insert: {
          alpaclass_lesson_id?: number | null
          created_at?: string
          description?: string | null
          duration?: string | null
          id?: string
          module_id: string
          panda_video_id?: string | null
          panda_video_url: string
          sort_order?: number
          thumbnail_url?: string | null
          title: string
        }
        Update: {
          alpaclass_lesson_id?: number | null
          created_at?: string
          description?: string | null
          duration?: string | null
          id?: string
          module_id?: string
          panda_video_id?: string | null
          panda_video_url?: string
          sort_order?: number
          thumbnail_url?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "trilha_aulas_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "trilha_modulos"
            referencedColumns: ["id"]
          },
        ]
      }
      trilha_modulos: {
        Row: {
          alpaclass_content_id: number | null
          alpaclass_module_id: number | null
          created_at: string
          description: string | null
          id: string
          panda_folder_id: string | null
          sort_order: number
          title: string
        }
        Insert: {
          alpaclass_content_id?: number | null
          alpaclass_module_id?: number | null
          created_at?: string
          description?: string | null
          id?: string
          panda_folder_id?: string | null
          sort_order?: number
          title: string
        }
        Update: {
          alpaclass_content_id?: number | null
          alpaclass_module_id?: number | null
          created_at?: string
          description?: string | null
          id?: string
          panda_folder_id?: string | null
          sort_order?: number
          title?: string
        }
        Relationships: []
      }
      trilhas_questions: {
        Row: {
          aula_id: string
          config: Json | null
          created_at: string
          description: string | null
          id: string
          input_type: string
          is_active: boolean
          is_required: boolean
          order_index: number
          text: string
        }
        Insert: {
          aula_id: string
          config?: Json | null
          created_at?: string
          description?: string | null
          id?: string
          input_type?: string
          is_active?: boolean
          is_required?: boolean
          order_index?: number
          text: string
        }
        Update: {
          aula_id?: string
          config?: Json | null
          created_at?: string
          description?: string | null
          id?: string
          input_type?: string
          is_active?: boolean
          is_required?: boolean
          order_index?: number
          text?: string
        }
        Relationships: [
          {
            foreignKeyName: "trilhas_questions_aula_id_fkey"
            columns: ["aula_id"]
            isOneToOne: false
            referencedRelation: "trilha_aulas"
            referencedColumns: ["id"]
          },
        ]
      }
      trilhas_responses: {
        Row: {
          created_at: string
          id: string
          question_id: string
          user_id: string
          value: Json
        }
        Insert: {
          created_at?: string
          id?: string
          question_id: string
          user_id: string
          value: Json
        }
        Update: {
          created_at?: string
          id?: string
          question_id?: string
          user_id?: string
          value?: Json
        }
        Relationships: [
          {
            foreignKeyName: "trilhas_responses_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "trilhas_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      turing_events: {
        Row: {
          created_at: string
          created_by: string | null
          ends_at: string | null
          id: string
          name: string
          reveal_at: string | null
          starts_at: string | null
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          name: string
          reveal_at?: string | null
          starts_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          ends_at?: string | null
          id?: string
          name?: string
          reveal_at?: string | null
          starts_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      turing_messages: {
        Row: {
          audio_path: string | null
          content: string | null
          created_at: string
          id: string
          participant_id: string
          sender_type: string
        }
        Insert: {
          audio_path?: string | null
          content?: string | null
          created_at?: string
          id?: string
          participant_id: string
          sender_type: string
        }
        Update: {
          audio_path?: string | null
          content?: string | null
          created_at?: string
          id?: string
          participant_id?: string
          sender_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "turing_messages_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "turing_participants"
            referencedColumns: ["id"]
          },
        ]
      }
      turing_participant_state: {
        Row: {
          participant_id: string
          responder_recording: boolean
          responder_status: string | null
          responder_typing: boolean
          updated_at: string
        }
        Insert: {
          participant_id: string
          responder_recording?: boolean
          responder_status?: string | null
          responder_typing?: boolean
          updated_at?: string
        }
        Update: {
          participant_id?: string
          responder_recording?: boolean
          responder_status?: string | null
          responder_typing?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "turing_participant_state_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: true
            referencedRelation: "turing_participants"
            referencedColumns: ["id"]
          },
        ]
      }
      turing_participants: {
        Row: {
          ai_audio_count: number
          client_user_id: string
          event_id: string
          id: string
          is_lucky: boolean
          joined_at: string
          last_seen_at: string | null
          mode: string
          persona_id: string
          routed_human_user_id: string | null
        }
        Insert: {
          ai_audio_count?: number
          client_user_id: string
          event_id: string
          id?: string
          is_lucky?: boolean
          joined_at?: string
          last_seen_at?: string | null
          mode: string
          persona_id: string
          routed_human_user_id?: string | null
        }
        Update: {
          ai_audio_count?: number
          client_user_id?: string
          event_id?: string
          id?: string
          is_lucky?: boolean
          joined_at?: string
          last_seen_at?: string | null
          mode?: string
          persona_id?: string
          routed_human_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "turing_participants_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "turing_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "turing_participants_persona_id_fkey"
            columns: ["persona_id"]
            isOneToOne: false
            referencedRelation: "turing_personas"
            referencedColumns: ["id"]
          },
        ]
      }
      turing_personas: {
        Row: {
          audio_mode_until: string | null
          avatar_url: string | null
          created_at: string
          display_name: string
          elevenlabs_voice_id: string | null
          event_id: string
          human_capacity: number
          human_user_id: string | null
          id: string
          system_prompt: string
          updated_at: string
        }
        Insert: {
          audio_mode_until?: string | null
          avatar_url?: string | null
          created_at?: string
          display_name: string
          elevenlabs_voice_id?: string | null
          event_id: string
          human_capacity?: number
          human_user_id?: string | null
          id?: string
          system_prompt: string
          updated_at?: string
        }
        Update: {
          audio_mode_until?: string | null
          avatar_url?: string | null
          created_at?: string
          display_name?: string
          elevenlabs_voice_id?: string | null
          event_id?: string
          human_capacity?: number
          human_user_id?: string | null
          id?: string
          system_prompt?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "turing_personas_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "turing_events"
            referencedColumns: ["id"]
          },
        ]
      }
      turing_tts_quota: {
        Row: {
          calls_used: number
          max_calls: number
          window_start: string
        }
        Insert: {
          calls_used?: number
          max_calls?: number
          window_start: string
        }
        Update: {
          calls_used?: number
          max_calls?: number
          window_start?: string
        }
        Relationships: []
      }
      user_onboarding: {
        Row: {
          boas_vindas_completed: boolean | null
          completed_at: string | null
          created_at: string
          id: string
          modo_trabalho_completed: boolean | null
          palavras_ceo_completed: boolean | null
          sobre_programa_completed: boolean | null
          updated_at: string
          user_id: string
        }
        Insert: {
          boas_vindas_completed?: boolean | null
          completed_at?: string | null
          created_at?: string
          id?: string
          modo_trabalho_completed?: boolean | null
          palavras_ceo_completed?: boolean | null
          sobre_programa_completed?: boolean | null
          updated_at?: string
          user_id: string
        }
        Update: {
          boas_vindas_completed?: boolean | null
          completed_at?: string | null
          created_at?: string
          id?: string
          modo_trabalho_completed?: boolean | null
          palavras_ceo_completed?: boolean | null
          sobre_programa_completed?: boolean | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      companies: {
        Row: {
          average_ticket: number | null
          business_units: number | null
          chat_recipient_user_id: string | null
          cnpj: string | null
          created_at: string | null
          current_monthly_revenue: number | null
          devolutiva_completed_at: string | null
          diagnostic_completed_at: string | null
          has_partners: boolean | null
          health_score: number | null
          id: string | null
          instagram_handle: string | null
          is_active: boolean | null
          journey_status: Database["public"]["Enums"]["journey_status"] | null
          linkedin_handle: string | null
          logo_url: string | null
          main_pain_points: string | null
          name: string | null
          notes: string | null
          number_employees: string | null
          onboarding_completed_at: string | null
          projected_annual_revenue: number | null
          segment: string | null
          services_description: string | null
          source: string | null
          tiktok_handle: string | null
          trading_name: string | null
          updated_at: string | null
          vanguard_expectations: string | null
          website: string | null
          years_in_business: number | null
        }
        Insert: {
          average_ticket?: number | null
          business_units?: number | null
          chat_recipient_user_id?: string | null
          cnpj?: string | null
          created_at?: string | null
          current_monthly_revenue?: number | null
          devolutiva_completed_at?: string | null
          diagnostic_completed_at?: string | null
          has_partners?: boolean | null
          health_score?: number | null
          id?: string | null
          instagram_handle?: string | null
          is_active?: boolean | null
          journey_status?: Database["public"]["Enums"]["journey_status"] | null
          linkedin_handle?: string | null
          logo_url?: string | null
          main_pain_points?: string | null
          name?: string | null
          notes?: string | null
          number_employees?: string | null
          onboarding_completed_at?: string | null
          projected_annual_revenue?: number | null
          segment?: string | null
          services_description?: string | null
          source?: string | null
          tiktok_handle?: string | null
          trading_name?: string | null
          updated_at?: string | null
          vanguard_expectations?: string | null
          website?: string | null
          years_in_business?: number | null
        }
        Update: {
          average_ticket?: number | null
          business_units?: number | null
          chat_recipient_user_id?: string | null
          cnpj?: string | null
          created_at?: string | null
          current_monthly_revenue?: number | null
          devolutiva_completed_at?: string | null
          diagnostic_completed_at?: string | null
          has_partners?: boolean | null
          health_score?: number | null
          id?: string | null
          instagram_handle?: string | null
          is_active?: boolean | null
          journey_status?: Database["public"]["Enums"]["journey_status"] | null
          linkedin_handle?: string | null
          logo_url?: string | null
          main_pain_points?: string | null
          name?: string | null
          notes?: string | null
          number_employees?: string | null
          onboarding_completed_at?: string | null
          projected_annual_revenue?: number | null
          segment?: string | null
          services_description?: string | null
          source?: string | null
          tiktok_handle?: string | null
          trading_name?: string | null
          updated_at?: string | null
          vanguard_expectations?: string | null
          website?: string | null
          years_in_business?: number | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          accepted_terms_at: string | null
          avatar_url: string | null
          bio: string | null
          company_id: string | null
          created_at: string | null
          email: string | null
          full_name: string | null
          google_calendar_connected: boolean | null
          google_calendar_id: string | null
          google_refresh_token: string | null
          id: string | null
          instagram_personal: string | null
          is_active: boolean | null
          is_active_core: boolean | null
          last_client_seen_at: string | null
          linkedin_personal: string | null
          phone: string | null
          specialties: string[] | null
          tiktok_personal: string | null
          updated_at: string | null
        }
        Insert: {
          accepted_terms_at?: string | null
          avatar_url?: string | null
          bio?: string | null
          company_id?: string | null
          created_at?: string | null
          email?: string | null
          full_name?: string | null
          google_calendar_connected?: boolean | null
          google_calendar_id?: string | null
          google_refresh_token?: string | null
          id?: string | null
          instagram_personal?: string | null
          is_active?: boolean | null
          is_active_core?: boolean | null
          last_client_seen_at?: string | null
          linkedin_personal?: string | null
          phone?: string | null
          specialties?: string[] | null
          tiktok_personal?: string | null
          updated_at?: string | null
        }
        Update: {
          accepted_terms_at?: string | null
          avatar_url?: string | null
          bio?: string | null
          company_id?: string | null
          created_at?: string | null
          email?: string | null
          full_name?: string | null
          google_calendar_connected?: boolean | null
          google_calendar_id?: string | null
          google_refresh_token?: string | null
          id?: string | null
          instagram_personal?: string | null
          is_active?: boolean | null
          is_active_core?: boolean | null
          last_client_seen_at?: string | null
          linkedin_personal?: string | null
          phone?: string | null
          specialties?: string[] | null
          tiktok_personal?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string | null
          id: string | null
          role: Database["public"]["Enums"]["app_role"] | null
          user_id: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string | null
          role?: Database["public"]["Enums"]["app_role"] | null
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string | null
          role?: Database["public"]["Enums"]["app_role"] | null
          user_id?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      apply_daily_health_decay: { Args: never; Returns: number }
      auto_schedule_kr_meetings: { Args: never; Returns: Json }
      can_manage_match_tags: { Args: { _user_id: string }; Returns: boolean }
      can_view_profile: {
        Args: { _profile_id: string; _viewer_id: string }
        Returns: boolean
      }
      check_email_registered: {
        Args: { input_email: string }
        Returns: boolean
      }
      check_maestro_attendee: {
        Args: { input_email: string }
        Returns: boolean
      }
      create_devolutiva_response_reminders: { Args: never; Returns: number }
      cs_adjust_health_score: {
        Args: { p_company_id: string; p_delta: number; p_reason: string }
        Returns: string
      }
      cs_reverse_health_event: {
        Args: { p_event_id: string; p_reason: string }
        Returns: undefined
      }
      devolutiva_prompt_context: {
        Args: { p_company_id: string }
        Returns: Json
      }
      ensure_consulting_session: {
        Args: { p_company_id: string }
        Returns: string
      }
      gather_brand_audit_data: { Args: { p_session_id: string }; Returns: Json }
      gather_devolutiva_data: { Args: { p_company_id: string }; Returns: Json }
      get_brand_audit_report: { Args: { p_session_id: string }; Returns: Json }
      get_company_products: {
        Args: { p_company_id: string }
        Returns: Database["public"]["Enums"]["product_name"][]
      }
      get_consultant_internal_busy_times: {
        Args: {
          p_consultant_ids: string[]
          p_date_from: string
          p_date_to: string
        }
        Returns: {
          block_date: string
          consultant_id: string
          end_time: string
          start_time: string
        }[]
      }
      get_devolutiva_report: { Args: { p_session_id: string }; Returns: Json }
      get_maestro_attendee: { Args: { input_email: string }; Returns: Json }
      get_maturity_by_pillar: {
        Args: never
        Returns: {
          avg_score: number
          block_name: string
          block_slug: string
        }[]
      }
      get_my_products: {
        Args: never
        Returns: Database["public"]["Enums"]["product_name"][]
      }
      grant_product_access: {
        Args: {
          p_plan_code?: string
          p_product: Database["public"]["Enums"]["product_name"]
          p_user_id: string
        }
        Returns: undefined
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      health_planning_entry_completed: {
        Args: { p_entry: Json }
        Returns: boolean
      }
      is_internal_staff: { Args: { _user_id: string }; Returns: boolean }
      merge_brand_audit_phase: {
        Args: { p_phase_report: Json; p_session_id: string }
        Returns: {
          all_done: boolean
          current_phases_done: number
        }[]
      }
      pipeline_company_last_logins: {
        Args: { p_company_ids: string[] }
        Returns: {
          company_id: string
          last_sign_in_at: string
        }[]
      }
      recompute_company_health_score: {
        Args: { p_company_id: string }
        Returns: number
      }
      revoke_product_access: {
        Args: {
          p_product: Database["public"]["Enums"]["product_name"]
          p_user_id: string
        }
        Returns: undefined
      }
      turing_designate_lucky: {
        Args: { p_client_user_ids: string[]; p_event_id: string }
        Returns: Json
      }
      turing_join_with_persona: {
        Args: { p_event_id: string; p_persona_id: string }
        Returns: string
      }
      turing_joinable_event_for_me: { Args: never; Returns: Json }
      turing_seed_default_personas: {
        Args: { p_event_id: string }
        Returns: number
      }
      turing_tts_quota_consume: {
        Args: { p_max?: number; p_window: string }
        Returns: boolean
      }
      update_planning_progress: {
        Args: { p_progress: Json; p_session_id: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "director" | "consultant" | "cs" | "client"
      diagnostic_status:
        | "not_started"
        | "in_progress"
        | "completed"
        | "reviewed"
      journey_status:
        | "lead"
        | "qualified"
        | "proposal"
        | "negotiation"
        | "closed_won"
        | "onboarding"
        | "active"
        | "churn_risk"
        | "churned"
        | "renewed"
        | "client_registered"
        | "client_pending_approval"
        | "client_approved_cs"
        | "responding_forms"
        | "responding_devolutiva"
        | "devolutiva_awaiting_schedule"
        | "devolutiva_scheduled"
        | "devolutiva_completed"
        | "devolutiva_pending_approval"
        | "action_plan_kr1_doing"
        | "action_plan_kr2_doing"
        | "action_plan_kr3_doing"
        | "action_plan_kr4_doing"
        | "action_plan_kr5_doing"
        | "strategic_reevaluation"
        | "final_meeting_pending_schedule"
        | "final_meeting_scheduled"
        | "cycle_completed"
        | "client_reproved_cs"
        | "meeting_kr1_pending_schedule"
        | "meeting_kr1_scheduled"
        | "meeting_kr2_pending_schedule"
        | "meeting_kr2_scheduled"
        | "meeting_kr3_pending_schedule"
        | "meeting_kr3_scheduled"
        | "meeting_kr4_pending_schedule"
        | "meeting_kr4_scheduled"
        | "meeting_kr5_pending_schedule"
        | "meeting_kr5_scheduled"
        | "final_devolutiva"
      product_name: "vanguard" | "maestro" | "core"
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
  public: {
    Enums: {
      app_role: ["admin", "director", "consultant", "cs", "client"],
      diagnostic_status: [
        "not_started",
        "in_progress",
        "completed",
        "reviewed",
      ],
      journey_status: [
        "lead",
        "qualified",
        "proposal",
        "negotiation",
        "closed_won",
        "onboarding",
        "active",
        "churn_risk",
        "churned",
        "renewed",
        "client_registered",
        "client_pending_approval",
        "client_approved_cs",
        "responding_forms",
        "responding_devolutiva",
        "devolutiva_awaiting_schedule",
        "devolutiva_scheduled",
        "devolutiva_completed",
        "devolutiva_pending_approval",
        "action_plan_kr1_doing",
        "action_plan_kr2_doing",
        "action_plan_kr3_doing",
        "action_plan_kr4_doing",
        "action_plan_kr5_doing",
        "strategic_reevaluation",
        "final_meeting_pending_schedule",
        "final_meeting_scheduled",
        "cycle_completed",
        "client_reproved_cs",
        "meeting_kr1_pending_schedule",
        "meeting_kr1_scheduled",
        "meeting_kr2_pending_schedule",
        "meeting_kr2_scheduled",
        "meeting_kr3_pending_schedule",
        "meeting_kr3_scheduled",
        "meeting_kr4_pending_schedule",
        "meeting_kr4_scheduled",
        "meeting_kr5_pending_schedule",
        "meeting_kr5_scheduled",
        "final_devolutiva",
      ],
      product_name: ["vanguard", "maestro", "core"],
    },
  },
} as const
