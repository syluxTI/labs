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
  match: {
    Tables: {
      industries: {
        Row: {
          created_at: string | null
          created_by: string | null
          id: string | null
          name: string | null
          name_normalized: string | null
        }
        Insert: {
          created_at?: string | null
          created_by?: string | null
          id?: string | null
          name?: string | null
          name_normalized?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          id?: string | null
          name?: string | null
          name_normalized?: string | null
        }
        Relationships: []
      }
      interests: {
        Row: {
          created_at: string | null
          from_company_id: string | null
          from_user_id: string | null
          id: string | null
          mutual_at: string | null
          notified_at: string | null
          read_at: string | null
          status: string | null
          to_company_id: string | null
        }
        Insert: {
          created_at?: string | null
          from_company_id?: string | null
          from_user_id?: string | null
          id?: string | null
          mutual_at?: string | null
          notified_at?: string | null
          read_at?: string | null
          status?: string | null
          to_company_id?: string | null
        }
        Update: {
          created_at?: string | null
          from_company_id?: string | null
          from_user_id?: string | null
          id?: string | null
          mutual_at?: string | null
          notified_at?: string | null
          read_at?: string | null
          status?: string | null
          to_company_id?: string | null
        }
        Relationships: []
      }
      product_images: {
        Row: {
          created_at: string | null
          id: string | null
          product_id: string | null
          sort_order: number | null
          url: string | null
        }
        Insert: {
          created_at?: string | null
          id?: string | null
          product_id?: string | null
          sort_order?: number | null
          url?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string | null
          product_id?: string | null
          sort_order?: number | null
          url?: string | null
        }
        Relationships: []
      }
      banners: {
        Row: {
          id: string | null
          title: string | null
          description: string | null
          image_url: string | null
          cta_label: string | null
          cta_url: string | null
          starts_at: string | null
          ends_at: string | null
          sort_order: number | null
          active: boolean | null
          created_by: string | null
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id?: string | null
          title: string
          description?: string | null
          image_url?: string | null
          cta_label?: string | null
          cta_url?: string | null
          starts_at?: string | null
          ends_at?: string | null
          sort_order?: number | null
          active?: boolean | null
          created_by?: string | null
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string | null
          title?: string | null
          description?: string | null
          image_url?: string | null
          cta_label?: string | null
          cta_url?: string | null
          starts_at?: string | null
          ends_at?: string | null
          sort_order?: number | null
          active?: boolean | null
          created_by?: string | null
          created_at?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      company_recommendations: {
        Row: {
          id: string | null
          from_company_id: string | null
          to_company_id: string | null
          target_name: string | null
          target_contact: string | null
          note: string | null
          status: string | null
          created_by: string | null
          created_at: string | null
          responded_at: string | null
        }
        Insert: {
          id?: string | null
          from_company_id: string
          to_company_id: string
          target_name: string
          target_contact?: string | null
          note?: string | null
          status?: string | null
          created_by?: string | null
          created_at?: string | null
          responded_at?: string | null
        }
        Update: {
          id?: string | null
          from_company_id?: string | null
          to_company_id?: string | null
          target_name?: string | null
          target_contact?: string | null
          note?: string | null
          status?: string | null
          created_by?: string | null
          created_at?: string | null
          responded_at?: string | null
        }
        Relationships: []
      }
      featured_companies: {
        Row: {
          id: string | null
          company_id: string | null
          starts_at: string | null
          ends_at: string | null
          sort_order: number | null
          active: boolean | null
          notes: string | null
          created_by: string | null
          created_at: string | null
          updated_at: string | null
        }
        Insert: {
          id?: string | null
          company_id: string
          starts_at?: string | null
          ends_at?: string | null
          sort_order?: number | null
          active?: boolean | null
          notes?: string | null
          created_by?: string | null
          created_at?: string | null
          updated_at?: string | null
        }
        Update: {
          id?: string | null
          company_id?: string | null
          starts_at?: string | null
          ends_at?: string | null
          sort_order?: number | null
          active?: boolean | null
          notes?: string | null
          created_by?: string | null
          created_at?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      profile_views: {
        Row: {
          id: string | null
          profile_id: string | null
          viewer_user_id: string | null
          viewer_company_id: string | null
          source: string | null
          viewed_at: string | null
        }
        Insert: {
          id?: string | null
          profile_id: string
          viewer_user_id?: string | null
          viewer_company_id?: string | null
          source?: string | null
          viewed_at?: string | null
        }
        Update: {
          id?: string | null
          profile_id?: string | null
          viewer_user_id?: string | null
          viewer_company_id?: string | null
          source?: string | null
          viewed_at?: string | null
        }
        Relationships: []
      }
      profile_products: {
        Row: {
          created_at: string | null
          description: string | null
          external_url: string | null
          id: string | null
          name: string | null
          price: number | null
          profile_id: string | null
          sort_order: number | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          description?: string | null
          external_url?: string | null
          id?: string | null
          name?: string | null
          price?: number | null
          profile_id?: string | null
          sort_order?: number | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          external_url?: string | null
          id?: string | null
          name?: string | null
          price?: number | null
          profile_id?: string | null
          sort_order?: number | null
          updated_at?: string | null
        }
        Relationships: []
      }
      profile_tags: {
        Row: {
          created_at: string | null
          profile_id: string | null
          tag_id: string | null
        }
        Insert: {
          created_at?: string | null
          profile_id?: string | null
          tag_id?: string | null
        }
        Update: {
          created_at?: string | null
          profile_id?: string | null
          tag_id?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          banner_image_url: string | null
          categories: string[] | null
          company_id: string | null
          created_at: string | null
          display_name: string | null
          email_contact: string | null
          featured_image_url: string | null
          google_place_address: string | null
          google_place_id: string | null
          google_place_name: string | null
          google_place_url: string | null
          id: string | null
          industry_id: string | null
          instagram: string | null
          is_published: boolean | null
          last_edited_by: string | null
          looking_for: string | null
          pitch: string | null
          place_ra: string | null
          unpublished_at: string | null
          updated_at: string | null
          website: string | null
          whatsapp_contact: string | null
        }
        Insert: {
          banner_image_url?: string | null
          categories?: string[] | null
          company_id?: string | null
          created_at?: string | null
          display_name?: string | null
          email_contact?: string | null
          featured_image_url?: string | null
          google_place_address?: string | null
          google_place_id?: string | null
          google_place_name?: string | null
          google_place_url?: string | null
          id?: string | null
          industry_id?: string | null
          instagram?: string | null
          is_published?: boolean | null
          last_edited_by?: string | null
          looking_for?: string | null
          pitch?: string | null
          place_ra?: string | null
          unpublished_at?: string | null
          updated_at?: string | null
          website?: string | null
          whatsapp_contact?: string | null
        }
        Update: {
          banner_image_url?: string | null
          categories?: string[] | null
          company_id?: string | null
          created_at?: string | null
          display_name?: string | null
          email_contact?: string | null
          featured_image_url?: string | null
          google_place_address?: string | null
          google_place_id?: string | null
          google_place_name?: string | null
          google_place_url?: string | null
          id?: string | null
          industry_id?: string | null
          instagram?: string | null
          is_published?: boolean | null
          last_edited_by?: string | null
          looking_for?: string | null
          pitch?: string | null
          place_ra?: string | null
          unpublished_at?: string | null
          updated_at?: string | null
          website?: string | null
          whatsapp_contact?: string | null
        }
        Relationships: []
      }
      tags: {
        Row: {
          created_at: string | null
          created_by: string | null
          id: string | null
          name: string | null
          name_normalized: string | null
        }
        Insert: {
          created_at?: string | null
          created_by?: string | null
          id?: string | null
          name?: string | null
          name_normalized?: string | null
        }
        Update: {
          created_at?: string | null
          created_by?: string | null
          id?: string | null
          name?: string | null
          name_normalized?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_manage_match_tags: {
        Args: { _user_id: string }
        Returns: boolean
      }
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
  match: {
    Enums: {},
  },
} as const
