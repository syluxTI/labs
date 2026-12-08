// Types for the `shared` schema.
// Auto-generated via `npm run db:types:shared` (uses `supabase gen types --linked`).
// The `SharedDatabase` interface below mirrors the live schema. Do not edit manually.

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type SharedDatabase = {
  shared: {
    Tables: {
      companies: {
        Row: {
          average_ticket: number | null
          business_units: number | null
          chat_recipient_user_id: string | null
          cnpj: string | null
          created_at: string
          current_monthly_revenue: number | null
          devolutiva_completed_at: string | null
          diagnostic_completed_at: string | null
          has_partners: boolean | null
          health_score: number | null
          id: string
          instagram_handle: string | null
          is_active: boolean | null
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
          linkedin_handle: string | null
          logo_url: string | null
          main_pain_points: string | null
          name: string
          notes: string | null
          number_employees: string | null
          onboarding_completed_at: string | null
          projected_annual_revenue: number | null
          segment: string | null
          services_description: string | null
          source: string | null
          tiktok_handle: string | null
          trading_name: string | null
          updated_at: string
          vanguard_expectations: string | null
          website: string | null
          years_in_business: number | null
        }
        Insert: {
          average_ticket?: number | null
          business_units?: number | null
          chat_recipient_user_id?: string | null
          cnpj?: string | null
          created_at?: string
          current_monthly_revenue?: number | null
          devolutiva_completed_at?: string | null
          diagnostic_completed_at?: string | null
          has_partners?: boolean | null
          health_score?: number | null
          id?: string
          instagram_handle?: string | null
          is_active?: boolean | null
          journey_status?:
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
          linkedin_handle?: string | null
          logo_url?: string | null
          main_pain_points?: string | null
          name: string
          notes?: string | null
          number_employees?: string | null
          onboarding_completed_at?: string | null
          projected_annual_revenue?: number | null
          segment?: string | null
          services_description?: string | null
          source?: string | null
          tiktok_handle?: string | null
          trading_name?: string | null
          updated_at?: string
          vanguard_expectations?: string | null
          website?: string | null
          years_in_business?: number | null
        }
        Update: {
          average_ticket?: number | null
          business_units?: number | null
          chat_recipient_user_id?: string | null
          cnpj?: string | null
          created_at?: string
          current_monthly_revenue?: number | null
          devolutiva_completed_at?: string | null
          diagnostic_completed_at?: string | null
          has_partners?: boolean | null
          health_score?: number | null
          id?: string
          instagram_handle?: string | null
          is_active?: boolean | null
          journey_status?:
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
          linkedin_handle?: string | null
          logo_url?: string | null
          main_pain_points?: string | null
          name?: string
          notes?: string | null
          number_employees?: string | null
          onboarding_completed_at?: string | null
          projected_annual_revenue?: number | null
          segment?: string | null
          services_description?: string | null
          source?: string | null
          tiktok_handle?: string | null
          trading_name?: string | null
          updated_at?: string
          vanguard_expectations?: string | null
          website?: string | null
          years_in_business?: number | null
        }
        Relationships: []
      }
      company_entitlements: {
        Row: {
          company_id: string
          created_at: string
          expires_at: string | null
          id: string
          plan_id: string
          product: "vanguard" | "maestro" | "core" | "atlas" | "match" | "salus"
          started_at: string
          status: string
          updated_at: string
        }
        Insert: {
          company_id: string
          created_at?: string
          expires_at?: string | null
          id?: string
          plan_id: string
          product: "vanguard" | "maestro" | "core" | "atlas" | "match" | "salus"
          started_at?: string
          status?: string
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          plan_id?: string
          product?:
            | "vanguard"
            | "maestro"
            | "core"
            | "atlas"
            | "match"
            | "salus"
          started_at?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_entitlements_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_entitlements_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "product_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      users_companies: {
        Row: {
          company_id: string
          granted_at: string
          granted_by: string | null
          user_id: string
        }
        Insert: {
          company_id: string
          granted_at?: string
          granted_by?: string | null
          user_id: string
        }
        Update: {
          company_id?: string
          granted_at?: string
          granted_by?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "users_companies_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      consultant_blocked_times: {
        Row: {
          block_date: string
          consultant_id: string
          created_at: string
          created_by: string | null
          end_time: string
          id: string
          product: "vanguard" | "maestro" | "core" | "atlas" | "match" | "salus"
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
          product: "vanguard" | "maestro" | "core" | "atlas" | "match" | "salus"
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
          product?:
            | "vanguard"
            | "maestro"
            | "core"
            | "atlas"
            | "match"
            | "salus"
          reason?: string | null
          start_time?: string
          updated_at?: string
        }
        Relationships: []
      }
      consultant_specialties: {
        Row: {
          created_at: string
          specialty: string
          user_id: string
        }
        Insert: {
          created_at?: string
          specialty: string
          user_id: string
        }
        Update: {
          created_at?: string
          specialty?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "consultant_specialties_specialty_fkey"
            columns: ["specialty"]
            isOneToOne: false
            referencedRelation: "specialties"
            referencedColumns: ["slug"]
          },
        ]
      }
      email_change_requests: {
        Row: {
          confirmed_at: string | null
          created_at: string
          expires_at: string
          id: string
          new_email: string
          old_email: string
          token_hash: string
          user_id: string
        }
        Insert: {
          confirmed_at?: string | null
          created_at?: string
          expires_at: string
          id?: string
          new_email: string
          old_email: string
          token_hash: string
          user_id: string
        }
        Update: {
          confirmed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          new_email?: string
          old_email?: string
          token_hash?: string
          user_id?: string
        }
        Relationships: []
      }
      glossario_termos: {
        Row: {
          categoria: string | null
          created_at: string
          definicao: string
          id: string
          produto: "vanguard" | "maestro" | "core" | "atlas" | "match" | "salus"
          termo: string
          updated_at: string
        }
        Insert: {
          categoria?: string | null
          created_at?: string
          definicao: string
          id?: string
          produto: "vanguard" | "maestro" | "core" | "atlas" | "match" | "salus"
          termo: string
          updated_at?: string
        }
        Update: {
          categoria?: string | null
          created_at?: string
          definicao?: string
          id?: string
          produto?:
            | "vanguard"
            | "maestro"
            | "core"
            | "atlas"
            | "match"
            | "salus"
          termo?: string
          updated_at?: string
        }
        Relationships: []
      }
      product_plans: {
        Row: {
          allow_business_delete: boolean
          business_limit: number | null
          created_at: string
          id: string
          is_active: boolean
          name: string
          product: "vanguard" | "maestro" | "core" | "atlas" | "match" | "salus"
          tier: string | null
        }
        Insert: {
          allow_business_delete?: boolean
          business_limit?: number | null
          created_at?: string
          id: string
          is_active?: boolean
          name: string
          product: "vanguard" | "maestro" | "core" | "atlas" | "match" | "salus"
          tier?: string | null
        }
        Update: {
          allow_business_delete?: boolean
          business_limit?: number | null
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          product?:
            | "vanguard"
            | "maestro"
            | "core"
            | "atlas"
            | "match"
            | "salus"
          tier?: string | null
        }
        Relationships: []
      }
      product_visibility: {
        Row: {
          is_enabled: boolean
          product_name: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          is_enabled?: boolean
          product_name: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          is_enabled?: boolean
          product_name?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          accepted_terms_at: string | null
          avatar_url: string | null
          bio: string | null
          company_id: string | null
          created_at: string
          email: string
          full_name: string | null
          google_calendar_connected: boolean | null
          google_calendar_id: string | null
          google_refresh_token: string | null
          id: string
          instagram_personal: string | null
          is_active: boolean | null
          is_active_core: boolean
          last_client_seen_at: string | null
          linkedin_personal: string | null
          phone: string | null
          specialties: string[] | null
          tiktok_personal: string | null
          updated_at: string
        }
        Insert: {
          accepted_terms_at?: string | null
          avatar_url?: string | null
          bio?: string | null
          company_id?: string | null
          created_at?: string
          email: string
          full_name?: string | null
          google_calendar_connected?: boolean | null
          google_calendar_id?: string | null
          google_refresh_token?: string | null
          id: string
          instagram_personal?: string | null
          is_active?: boolean | null
          is_active_core?: boolean
          last_client_seen_at?: string | null
          linkedin_personal?: string | null
          phone?: string | null
          specialties?: string[] | null
          tiktok_personal?: string | null
          updated_at?: string
        }
        Update: {
          accepted_terms_at?: string | null
          avatar_url?: string | null
          bio?: string | null
          company_id?: string | null
          created_at?: string
          email?: string
          full_name?: string | null
          google_calendar_connected?: boolean | null
          google_calendar_id?: string | null
          google_refresh_token?: string | null
          id?: string
          instagram_personal?: string | null
          is_active?: boolean | null
          is_active_core?: boolean
          last_client_seen_at?: string | null
          linkedin_personal?: string | null
          phone?: string | null
          specialties?: string[] | null
          tiktok_personal?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "fk_profiles_company"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      specialties: {
        Row: {
          created_at: string
          nome: string
          slug: string
        }
        Insert: {
          created_at?: string
          nome: string
          slug: string
        }
        Update: {
          created_at?: string
          nome?: string
          slug?: string
        }
        Relationships: []
      }
      specialty_pillars: {
        Row: {
          created_at: string
          pilar: string
          specialty_slug: string
        }
        Insert: {
          created_at?: string
          pilar: string
          specialty_slug: string
        }
        Update: {
          created_at?: string
          pilar?: string
          specialty_slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "specialty_pillars_specialty_slug_fkey"
            columns: ["specialty_slug"]
            isOneToOne: false
            referencedRelation: "specialties"
            referencedColumns: ["slug"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: "student" | "admin"
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: "student" | "admin"
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: "student" | "admin"
          user_id?: string
        }
        Relationships: []
      }
      user_roles_v2: {
        Row: {
          created_at: string
          product: "vanguard" | "maestro" | "core" | "atlas" | "match" | "salus"
          role: SharedDatabase["shared"]["Enums"]["app_role_v2"]
          user_id: string
        }
        Insert: {
          created_at?: string
          product: "vanguard" | "maestro" | "core" | "atlas" | "match" | "salus"
          role: SharedDatabase["shared"]["Enums"]["app_role_v2"]
          user_id: string
        }
        Update: {
          created_at?: string
          product?:
            | "vanguard"
            | "maestro"
            | "core"
            | "atlas"
            | "match"
            | "salus"
          role?: SharedDatabase["shared"]["Enums"]["app_role_v2"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      assert_admin_can_change_match: { Args: never; Returns: undefined }
      has_active_entitlement: {
        Args: {
          _product:
            | "vanguard"
            | "maestro"
            | "core"
            | "atlas"
            | "match"
            | "salus"
          _user_id: string
        }
        Returns: boolean
      }
      has_any_role_v2: {
        Args: {
          _product:
            | "vanguard"
            | "maestro"
            | "core"
            | "atlas"
            | "match"
            | "salus"
          _roles: SharedDatabase["shared"]["Enums"]["app_role_v2"][]
          _user_id: string
        }
        Returns: boolean
      }
      has_product_access:
        | {
            Args: {
              _product:
                | "vanguard"
                | "maestro"
                | "core"
                | "atlas"
                | "match"
                | "salus"
            }
            Returns: boolean
          }
        | {
            Args: {
              _product:
                | "vanguard"
                | "maestro"
                | "core"
                | "atlas"
                | "match"
                | "salus"
              _user_id: string
            }
            Returns: boolean
          }
      has_role_v2: {
        Args: {
          _product:
            | "vanguard"
            | "maestro"
            | "core"
            | "atlas"
            | "match"
            | "salus"
          _role: SharedDatabase["shared"]["Enums"]["app_role_v2"]
          _user_id: string
        }
        Returns: boolean
      }
      is_match_access_change: {
        Args: {
          _new_product:
            | "vanguard"
            | "maestro"
            | "core"
            | "atlas"
            | "match"
            | "salus"
          _old_product:
            | "vanguard"
            | "maestro"
            | "core"
            | "atlas"
            | "match"
            | "salus"
        }
        Returns: boolean
      }
      is_staff_v2: { Args: { _user_id: string }; Returns: boolean }
      map_legacy_maestro_role: {
        Args: { _role: string }
        Returns: SharedDatabase["shared"]["Enums"]["app_role_v2"]
      }
      map_legacy_vanguard_role: {
        Args: { _role: string }
        Returns: SharedDatabase["shared"]["Enums"]["app_role_v2"]
      }
      user_has_company_access: {
        Args: { _company_id: string; _user_id: string }
        Returns: boolean
      }
      user_in_company: {
        Args: { _company_id: string; _user_id: string }
        Returns: boolean
      }
      user_owns_company: {
        Args: { _company_id: string; _user_id: string }
        Returns: boolean
      }
      verify_v2_sync: {
        Args: never
        Returns: {
          delta: number
          legacy_count: number
          metric: string
          notes: string
          v2_count: number
        }[]
      }
    }
    Enums: {
      app_role_v2: "admin" | "consultant" | "cs" | "client"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<SharedDatabase, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof SharedDatabase, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof SharedDatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof SharedDatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof SharedDatabaseWithoutInternals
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
    | { schema: keyof SharedDatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof SharedDatabaseWithoutInternals
  }
    ? keyof SharedDatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof SharedDatabaseWithoutInternals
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
    | { schema: keyof SharedDatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof SharedDatabaseWithoutInternals
  }
    ? keyof SharedDatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof SharedDatabaseWithoutInternals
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
    | { schema: keyof SharedDatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof SharedDatabaseWithoutInternals
  }
    ? keyof SharedDatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof SharedDatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof SharedDatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof SharedDatabaseWithoutInternals
  }
    ? keyof SharedDatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof SharedDatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  shared: {
    Enums: {
      app_role_v2: ["admin", "consultant", "cs", "client"],
    },
  },
} as const

