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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      assessment_questions: {
        Row: { assessment_id: string; correct_index: number; level: string | null; options: Json; position: number; prompt: string }
        ComputedFields: never
        Insert: { assessment_id: string; correct_index: number; level?: string | null; options: Json; position: number; prompt: string }
        Update: { assessment_id?: string; correct_index?: number; level?: string | null; options?: Json; position?: number; prompt?: string }
        Relationships: []
      }
      assessments: {
        Row: { created_at: string; id: string; kind: string; level: string | null; slot: number | null; title: string }
        ComputedFields: never
        Insert: { created_at?: string; id: string; kind: string; level?: string | null; slot?: number | null; title: string }
        Update: { created_at?: string; id?: string; kind?: string; level?: string | null; slot?: number | null; title?: string }
        Relationships: []
      }
      attendance: {
        Row: {
          class_id: string
          id: string
          note: string | null
          recorded_at: string
          recorded_by: string | null
          session_date: string
          status: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          class_id: string
          id?: string
          note?: string | null
          recorded_at?: string
          recorded_by?: string | null
          session_date: string
          status: string
          student_id: string
        }
        Update: {
          class_id?: string
          id?: string
          note?: string | null
          recorded_at?: string
          recorded_by?: string | null
          session_date?: string
          status?: string
          student_id?: string
        }
        Relationships: []
      }
      class_enrollments: {
        Row: {
          changed_by: string | null
          class_id: string
          enrolled_at: string
          id: string
          left_at: string | null
          status: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          changed_by?: string | null
          class_id: string
          enrolled_at?: string
          id?: string
          left_at?: string | null
          status?: string
          student_id: string
        }
        Update: {
          changed_by?: string | null
          class_id?: string
          enrolled_at?: string
          id?: string
          left_at?: string | null
          status?: string
          student_id?: string
        }
        Relationships: []
      }
      classes: {
        Row: {
          class_mode: string
          created_at: string
          created_by: string | null
          end_time: string | null
          ends_on: string | null
          id: string
          level: string
          location: string | null
          meeting_days: number[]
          name: string
          notes: string | null
          start_time: string | null
          starts_on: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          class_mode?: string
          created_at?: string
          created_by?: string | null
          end_time?: string | null
          ends_on?: string | null
          id?: string
          level: string
          location?: string | null
          meeting_days?: number[]
          name: string
          notes?: string | null
          start_time?: string | null
          starts_on?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          class_mode?: string
          created_at?: string
          created_by?: string | null
          end_time?: string | null
          ends_on?: string | null
          id?: string
          level?: string
          location?: string | null
          meeting_days?: number[]
          name?: string
          notes?: string | null
          start_time?: string | null
          starts_on?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      certificates: {
        Row: {
          full_name: string
          id: string
          issued_at: string | null
          issued_by: string | null
          level: string
          revoked_at: string | null
          status: string
          user_id: string
          verification_code: string
        }
        ComputedFields: never
        Insert: {
          full_name: string
          id?: string
          issued_at?: string | null
          issued_by?: string | null
          level: string
          revoked_at?: string | null
          status?: string
          user_id: string
          verification_code?: string
        }
        Update: {
          full_name?: string
          id?: string
          issued_at?: string | null
          issued_by?: string | null
          level?: string
          revoked_at?: string | null
          status?: string
          user_id?: string
          verification_code?: string
        }
        Relationships: []
      }
      chat_messages: {
        Row: {
          read_by_admin_at: string | null
          sender_id: string | null
          created_at: string | null
          id: string
          is_admin: boolean
          message: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          read_by_admin_at?: string | null
          sender_id?: string | null
          created_at?: string | null
          id?: string
          is_admin?: boolean
          message: string
          user_id: string
        }
        Update: {
          read_by_admin_at?: string | null
          sender_id?: string | null
          created_at?: string | null
          id?: string
          is_admin?: boolean
          message?: string
          user_id?: string
        }
        Relationships: []
      }
      intakes: {
        Row: {
          class_modes: string[]
          created_at: string
          created_by: string | null
          fee_hybrid: number | null
          fee_inperson: number | null
          fee_online: number | null
          id: string
          levels: string[]
          name: string
          notes: string | null
          public_note: string | null
          registration_closes_on: string | null
          ends_on: string | null
          starts_on: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          class_modes?: string[]
          created_at?: string
          created_by?: string | null
          fee_hybrid?: number | null
          fee_inperson?: number | null
          fee_online?: number | null
          id?: string
          levels?: string[]
          name: string
          notes?: string | null
          public_note?: string | null
          registration_closes_on?: string | null
          ends_on?: string | null
          starts_on: string
          status?: string
          updated_at?: string
        }
        Update: {
          class_modes?: string[]
          created_at?: string
          created_by?: string | null
          fee_hybrid?: number | null
          fee_inperson?: number | null
          fee_online?: number | null
          id?: string
          levels?: string[]
          name?: string
          notes?: string | null
          public_note?: string | null
          registration_closes_on?: string | null
          ends_on?: string | null
          starts_on?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      lessons: {
        Row: {
          id: string
          title: string
          topic: string
          level: string
          youtube_id: string | null
          assessment_id: string | null
          status: string
          sort_order: number
          created_at: string
          created_by: string | null
          updated_at: string
        }
        Insert: {
          id?: string
          title: string
          topic: string
          level: string
          youtube_id?: string | null
          assessment_id?: string | null
          status?: string
          sort_order?: number
          created_at?: string
          created_by?: string | null
          updated_at?: string
        }
        Update: {
          id?: string
          title?: string
          topic?: string
          level?: string
          youtube_id?: string | null
          assessment_id?: string | null
          status?: string
          sort_order?: number
          created_at?: string
          created_by?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string | null
          full_name: string
          id: string
          level: string | null
          level_updated_at: string | null
          level_updated_by: string | null
          phone: string | null
          requested_level: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          full_name?: string
          id: string
          level?: string | null
          level_updated_at?: string | null
          level_updated_by?: string | null
          phone?: string | null
          requested_level?: string | null
        }
        Update: {
          created_at?: string | null
          full_name?: string
          id?: string
          level?: string | null
          level_updated_at?: string | null
          level_updated_by?: string | null
          phone?: string | null
          requested_level?: string | null
        }
        Relationships: []
      }
      quiz_results: {
        Row: {
          answers: Json | null
          assessment_id: string | null
          graded_on_server: boolean
          completed_at: string | null
          id: string
          lesson_id: string
          score: number
          total: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answers?: Json | null
          assessment_id?: string | null
          graded_on_server?: boolean
          completed_at?: string | null
          id?: string
          lesson_id: string
          score?: number
          total?: number
          user_id: string
        }
        Update: {
          answers?: Json | null
          assessment_id?: string | null
          graded_on_server?: boolean
          completed_at?: string | null
          id?: string
          lesson_id?: string
          score?: number
          total?: number
          user_id?: string
        }
        Relationships: []
      }
      registrations: {
        Row: {
          class_mode: string
          created_at: string | null
          email: string
          full_name: string
          id: string
          intake_id: string | null
          level: string
          phone: string
          preferred_time: string
          status: string
          status_changed_at: string | null
          status_changed_by: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          class_mode?: string
          created_at?: string | null
          email: string
          full_name: string
          id?: string
          intake_id?: string | null
          level: string
          phone: string
          preferred_time: string
          status?: string
          status_changed_at?: string | null
          status_changed_by?: string | null
          user_id?: string | null
        }
        Update: {
          class_mode?: string
          created_at?: string | null
          email?: string
          full_name?: string
          id?: string
          intake_id?: string | null
          level?: string
          phone?: string
          preferred_time?: string
          status?: string
          status_changed_at?: string | null
          status_changed_by?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_assessment: {
        Args: { _assessment: string }
        Returns: { q_position: number; prompt: string; options: Json; level: string | null }[]
      }
      get_weekly_assignment: {
        Args: Record<PropertyKey, never>
        Returns: { assessment_id: string; title: string; level: string; week_key: string; expires_at: string; already_done: boolean; questions: Json }[]
      }
      my_classes: {
        Args: Record<PropertyKey, never>
        Returns: { id: string; name: string; level: string; class_mode: string; meeting_days: number[]; start_time: string | null; end_time: string | null; starts_on: string | null; ends_on: string | null; location: string | null; status: string }[]
      }
      intake_is_open: {
        Args: { _intake: string }
        Returns: boolean
      }
      open_intakes: {
        Args: Record<PropertyKey, never>
        Returns: { id: string; name: string; starts_on: string; registration_closes_on: string | null; levels: string[]; class_modes: string[]; fee_inperson: number | null; fee_online: number | null; fee_hybrid: number | null; public_note: string | null; ends_on: string | null }[]
      }
      mark_conversation_read: {
        Args: { _student: string }
        Returns: number
      }
      submit_assessment: {
        Args: { _assessment: string; _answers: number[] }
        Returns: { score: number; total: number; correct: number[]; recommended_level: string | null; qualifies_for: string | null }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      issue_certificate: {
        Args: { _student: string; _level?: string }
        Returns: {
            full_name: string
            id: string
            issued_at: string | null
            issued_by: string | null
            level: string
            revoked_at: string | null
            status: string
            user_id: string
            verification_code: string
          }
      }
      revoke_certificate: {
        Args: { _certificate: string }
        Returns: {
            full_name: string
            id: string
            issued_at: string | null
            issued_by: string | null
            level: string
            revoked_at: string | null
            status: string
            user_id: string
            verification_code: string
          }
      }
      verify_certificate: {
        Args: { _code: string }
        Returns: {
          full_name: string
          level: string
          issued_at: string | null
          status: string
        }[]
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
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
      app_role: ["admin", "moderator", "user"],
    },
  },
} as const
