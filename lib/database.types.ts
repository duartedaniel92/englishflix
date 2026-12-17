// Gerado do banco (gerador de tipos do Supabase, schema public), só com Database e Json. Gerar de novo a cada
// migration que mude tabela, view ou RPC do schema public.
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
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          entity: string
          entity_id: string | null
          id: string
          meta: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          entity: string
          entity_id?: string | null
          id?: string
          meta?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          entity?: string
          entity_id?: string | null
          id?: string
          meta?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      badges: {
        Row: {
          code: string
          created_at: string
          description: string
          id: string
          name: string
          season_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          description?: string
          id?: string
          name: string
          season_id?: string | null
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string
          id?: string
          name?: string
          season_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "badges_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: true
            referencedRelation: "season_cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "badges_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: true
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          created_at: string
          featured: boolean
          id: string
          name: string
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          featured?: boolean
          id?: string
          name: string
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          featured?: boolean
          id?: string
          name?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      certificates: {
        Row: {
          code: string
          created_at: string
          id: string
          issued_at: string
          level_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          issued_at?: string
          level_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          issued_at?: string
          level_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "certificates_level_id_fkey"
            columns: ["level_id"]
            isOneToOne: false
            referencedRelation: "levels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "certificates_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      episode_progress: {
        Row: {
          completed_at: string | null
          created_at: string
          episode_id: string
          id: string
          position_s: number
          quiz_score: number | null
          shadowing_done: boolean
          updated_at: string
          user_id: string
          watched_pct: number
          writing_text: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          episode_id: string
          id?: string
          position_s?: number
          quiz_score?: number | null
          shadowing_done?: boolean
          updated_at?: string
          user_id?: string
          watched_pct?: number
          writing_text?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          episode_id?: string
          id?: string
          position_s?: number
          quiz_score?: number | null
          shadowing_done?: boolean
          updated_at?: string
          user_id?: string
          watched_pct?: number
          writing_text?: string
        }
        Relationships: [
          {
            foreignKeyName: "episode_progress_episode_id_fkey"
            columns: ["episode_id"]
            isOneToOne: false
            referencedRelation: "episodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "episode_progress_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      episodes: {
        Row: {
          channel_name: string
          channel_url: string
          created_at: string
          duration_s: number
          embeddable_checked_at: string | null
          end_s: number | null
          id: string
          is_broken: boolean
          position: number
          season_id: string
          start_s: number | null
          status: Database["public"]["Enums"]["publication_status"]
          thumbnail_url: string | null
          title: string
          updated_at: string
          youtube_video_id: string
        }
        ComputedFields: never
        Insert: {
          channel_name: string
          channel_url: string
          created_at?: string
          duration_s: number
          embeddable_checked_at?: string | null
          end_s?: number | null
          id?: string
          is_broken?: boolean
          position: number
          season_id: string
          start_s?: number | null
          status?: Database["public"]["Enums"]["publication_status"]
          thumbnail_url?: string | null
          title: string
          updated_at?: string
          youtube_video_id: string
        }
        Update: {
          channel_name?: string
          channel_url?: string
          created_at?: string
          duration_s?: number
          embeddable_checked_at?: string | null
          end_s?: number | null
          id?: string
          is_broken?: boolean
          position?: number
          season_id?: string
          start_s?: number | null
          status?: Database["public"]["Enums"]["publication_status"]
          thumbnail_url?: string | null
          title?: string
          updated_at?: string
          youtube_video_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "episodes_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "season_cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "episodes_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_answer_keys: {
        Row: {
          accepted_answers: string[] | null
          correct_option: number | null
          created_at: string
          id: string
          question_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accepted_answers?: string[] | null
          correct_option?: number | null
          created_at?: string
          id?: string
          question_id: string
          updated_at?: string
        }
        Update: {
          accepted_answers?: string[] | null
          correct_option?: number | null
          created_at?: string
          id?: string
          question_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_answer_keys_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: true
            referencedRelation: "exam_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_attempts: {
        Row: {
          answers: NonNullable<Json>
          created_at: string
          expires_at: string
          id: string
          kind: Database["public"]["Enums"]["exam_kind"]
          passed: boolean | null
          question_ids: string[]
          results: Json | null
          score: number | null
          season_id: string | null
          started_at: string
          submitted_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          created_at?: string
          expires_at: string
          id?: string
          kind?: Database["public"]["Enums"]["exam_kind"]
          passed?: boolean | null
          question_ids: string[]
          results?: Json | null
          score?: number | null
          season_id?: string | null
          started_at?: string
          submitted_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          answers?: NonNullable<Json>
          created_at?: string
          expires_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["exam_kind"]
          passed?: boolean | null
          question_ids?: string[]
          results?: Json | null
          score?: number | null
          season_id?: string | null
          started_at?: string
          submitted_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_attempts_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "season_cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_attempts_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_attempts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_questions: {
        Row: {
          created_at: string
          id: string
          media_end_s: number | null
          media_start_s: number | null
          media_video_id: string | null
          options: Json | null
          placement_level_id: string | null
          prompt: string
          season_id: string | null
          type: Database["public"]["Enums"]["exam_question_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          media_end_s?: number | null
          media_start_s?: number | null
          media_video_id?: string | null
          options?: Json | null
          placement_level_id?: string | null
          prompt: string
          season_id?: string | null
          type: Database["public"]["Enums"]["exam_question_type"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          media_end_s?: number | null
          media_start_s?: number | null
          media_video_id?: string | null
          options?: Json | null
          placement_level_id?: string | null
          prompt?: string
          season_id?: string | null
          type?: Database["public"]["Enums"]["exam_question_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_questions_placement_level_id_fkey"
            columns: ["placement_level_id"]
            isOneToOne: false
            referencedRelation: "levels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_questions_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "season_cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_questions_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      flashcard_reviews: {
        Row: {
          created_at: string
          due_at: string
          ease: number
          id: string
          interval_days: number
          repetitions: number
          updated_at: string
          user_id: string
          vocabulary_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          due_at?: string
          ease?: number
          id?: string
          interval_days?: number
          repetitions?: number
          updated_at?: string
          user_id: string
          vocabulary_id: string
        }
        Update: {
          created_at?: string
          due_at?: string
          ease?: number
          id?: string
          interval_days?: number
          repetitions?: number
          updated_at?: string
          user_id?: string
          vocabulary_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "flashcard_reviews_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "flashcard_reviews_vocabulary_id_fkey"
            columns: ["vocabulary_id"]
            isOneToOne: false
            referencedRelation: "vocabulary"
            referencedColumns: ["id"]
          },
        ]
      }
      levels: {
        Row: {
          code: string
          created_at: string
          id: string
          position: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          position: number
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          position?: number
          updated_at?: string
        }
        Relationships: []
      }
      my_list: {
        Row: {
          created_at: string
          id: string
          season_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          season_id: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          season_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "my_list_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "season_cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "my_list_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "my_list_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          consented_at: string | null
          created_at: string
          current_level_id: string | null
          display_name: string
          id: string
          last_activity_date: string | null
          placement_done: boolean
          streak_best: number
          streak_current: number
          terms_version: string | null
          updated_at: string
          weekly_goal_minutes: number
          xp: number
        }
        ComputedFields: never
        Insert: {
          consented_at?: string | null
          created_at?: string
          current_level_id?: string | null
          display_name?: string
          id: string
          last_activity_date?: string | null
          placement_done?: boolean
          streak_best?: number
          streak_current?: number
          terms_version?: string | null
          updated_at?: string
          weekly_goal_minutes?: number
          xp?: number
        }
        Update: {
          consented_at?: string | null
          created_at?: string
          current_level_id?: string | null
          display_name?: string
          id?: string
          last_activity_date?: string | null
          placement_done?: boolean
          streak_best?: number
          streak_current?: number
          terms_version?: string | null
          updated_at?: string
          weekly_goal_minutes?: number
          xp?: number
        }
        Relationships: [
          {
            foreignKeyName: "profiles_current_level_id_fkey"
            columns: ["current_level_id"]
            isOneToOne: false
            referencedRelation: "levels"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_answer_keys: {
        Row: {
          correct_option: number
          created_at: string
          id: string
          question_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          correct_option: number
          created_at?: string
          id?: string
          question_id: string
          updated_at?: string
        }
        Update: {
          correct_option?: number
          created_at?: string
          id?: string
          question_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_answer_keys_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: true
            referencedRelation: "quiz_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      quiz_questions: {
        Row: {
          created_at: string
          episode_id: string
          id: string
          options: NonNullable<Json>
          position: number
          prompt: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          episode_id: string
          id?: string
          options: NonNullable<Json>
          position: number
          prompt: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          episode_id?: string
          id?: string
          options?: NonNullable<Json>
          position?: number
          prompt?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "quiz_questions_episode_id_fkey"
            columns: ["episode_id"]
            isOneToOne: false
            referencedRelation: "episodes"
            referencedColumns: ["id"]
          },
        ]
      }
      season_categories: {
        Row: {
          category_id: string
          created_at: string
          id: string
          season_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          created_at?: string
          id?: string
          season_id: string
          updated_at?: string
        }
        Update: {
          category_id?: string
          created_at?: string
          id?: string
          season_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "season_categories_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "season_categories_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "season_cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "season_categories_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      seasons: {
        Row: {
          cover_url: string | null
          created_at: string
          description: string
          exam_eligibility_pct: number
          exam_pass_score: number
          exam_question_count: number
          exam_time_limit_minutes: number
          featured: boolean
          id: string
          level_id: string
          min_watched_pct: number
          position: number
          published_at: string | null
          retake_cooldown_hours: number
          status: Database["public"]["Enums"]["publication_status"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cover_url?: string | null
          created_at?: string
          description?: string
          exam_eligibility_pct?: number
          exam_pass_score?: number
          exam_question_count?: number
          exam_time_limit_minutes?: number
          featured?: boolean
          id?: string
          level_id: string
          min_watched_pct?: number
          position: number
          published_at?: string | null
          retake_cooldown_hours?: number
          status?: Database["public"]["Enums"]["publication_status"]
          title: string
          updated_at?: string
        }
        Update: {
          cover_url?: string | null
          created_at?: string
          description?: string
          exam_eligibility_pct?: number
          exam_pass_score?: number
          exam_question_count?: number
          exam_time_limit_minutes?: number
          featured?: boolean
          id?: string
          level_id?: string
          min_watched_pct?: number
          position?: number
          published_at?: string | null
          retake_cooldown_hours?: number
          status?: Database["public"]["Enums"]["publication_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "seasons_level_id_fkey"
            columns: ["level_id"]
            isOneToOne: false
            referencedRelation: "levels"
            referencedColumns: ["id"]
          },
        ]
      }
      user_badges: {
        Row: {
          badge_id: string
          created_at: string
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          badge_id: string
          created_at?: string
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          badge_id?: string
          created_at?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_badges_badge_id_fkey"
            columns: ["badge_id"]
            isOneToOne: false
            referencedRelation: "badges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_badges_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_season_state: {
        Row: {
          completed_at: string | null
          created_at: string
          id: string
          season_id: string
          source: Database["public"]["Enums"]["unlock_source"]
          state: Database["public"]["Enums"]["season_state"]
          unlocked_at: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          id?: string
          season_id: string
          source: Database["public"]["Enums"]["unlock_source"]
          state: Database["public"]["Enums"]["season_state"]
          unlocked_at?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          id?: string
          season_id?: string
          source?: Database["public"]["Enums"]["unlock_source"]
          state?: Database["public"]["Enums"]["season_state"]
          unlocked_at?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_season_state_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "season_cards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_season_state_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_season_state_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      video_reports: {
        Row: {
          created_at: string
          details: string
          episode_id: string
          id: string
          reason: string
          resolved_at: string | null
          status: Database["public"]["Enums"]["report_status"]
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: string
          episode_id: string
          id?: string
          reason: string
          resolved_at?: string | null
          status?: Database["public"]["Enums"]["report_status"]
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          details?: string
          episode_id?: string
          id?: string
          reason?: string
          resolved_at?: string | null
          status?: Database["public"]["Enums"]["report_status"]
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "video_reports_episode_id_fkey"
            columns: ["episode_id"]
            isOneToOne: false
            referencedRelation: "episodes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "video_reports_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      vocabulary: {
        Row: {
          created_at: string
          definition_pt: string
          episode_id: string
          example: string
          id: string
          term: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          definition_pt: string
          episode_id: string
          example?: string
          id?: string
          term: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          definition_pt?: string
          episode_id?: string
          example?: string
          id?: string
          term?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "vocabulary_episode_id_fkey"
            columns: ["episode_id"]
            isOneToOne: false
            referencedRelation: "episodes"
            referencedColumns: ["id"]
          },
        ]
      }
      xp_config: {
        Row: {
          amount: number
          created_at: string
          id: string
          kind: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          kind: string
          updated_at?: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          kind?: string
          updated_at?: string
        }
        Relationships: []
      }
      xp_events: {
        Row: {
          amount: number
          created_at: string
          id: string
          kind: string
          ref_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          kind: string
          ref_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          kind?: string
          ref_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "xp_events_kind_fkey"
            columns: ["kind"]
            isOneToOne: false
            referencedRelation: "xp_config"
            referencedColumns: ["kind"]
          },
          {
            foreignKeyName: "xp_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      season_cards: {
        Row: {
          category_slugs: string[] | null
          cover: string | null
          featured: boolean | null
          id: string | null
          level_code: string | null
          level_id: string | null
          level_position: number | null
          position: number | null
          published_at: string | null
          state: string | null
          title: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "seasons_level_id_fkey"
            columns: ["level_id"]
            isOneToOne: false
            referencedRelation: "levels"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      admin_exam_bank: { Args: { p_season_id: string }; Returns: Json }
      admin_save_exam_question: {
        Args: {
          p_accepted_answers?: string[]
          p_correct_option?: number
          p_id?: string
          p_media_end_s?: number
          p_media_start_s?: number
          p_media_video_id?: string
          p_options?: Json
          p_placement_level_id?: string
          p_prompt: string
          p_season_id?: string
          p_type: Database["public"]["Enums"]["exam_question_type"]
        }
        Returns: string
      }
      admin_save_quiz_question: {
        Args: {
          p_correct_option: number
          p_episode_id: string
          p_id?: string
          p_options: Json
          p_prompt: string
        }
        Returns: string
      }
      continue_watching: {
        Args: Record<PropertyKey, never>
        Returns: {
          category_slugs: string[] | null
          cover: string | null
          featured: boolean | null
          id: string | null
          level_code: string | null
          level_id: string | null
          level_position: number | null
          position: number | null
          published_at: string | null
          state: string | null
          title: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "season_cards"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      delete_my_account: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      due_flashcards: { Args: { p_limit?: number }; Returns: Json }
      export_my_data: { Args: Record<PropertyKey, never>; Returns: Json }
      launch_seasons: {
        Args: Record<PropertyKey, never>
        Returns: {
          category_slugs: string[] | null
          cover: string | null
          featured: boolean | null
          id: string | null
          level_code: string | null
          level_id: string | null
          level_position: number | null
          position: number | null
          published_at: string | null
          state: string | null
          title: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "season_cards"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      my_list_seasons: {
        Args: Record<PropertyKey, never>
        Returns: {
          category_slugs: string[] | null
          cover: string | null
          featured: boolean | null
          id: string | null
          level_code: string | null
          level_id: string | null
          level_position: number | null
          position: number | null
          published_at: string | null
          state: string | null
          title: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "season_cards"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      popular_seasons: {
        Args: Record<PropertyKey, never>
        Returns: {
          category_slugs: string[] | null
          cover: string | null
          featured: boolean | null
          id: string | null
          level_code: string | null
          level_id: string | null
          level_position: number | null
          position: number | null
          published_at: string | null
          state: string | null
          title: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "season_cards"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      recommended_seasons: {
        Args: Record<PropertyKey, never>
        Returns: {
          category_slugs: string[] | null
          cover: string | null
          featured: boolean | null
          id: string | null
          level_code: string | null
          level_id: string | null
          level_position: number | null
          position: number | null
          published_at: string | null
          state: string | null
          title: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "season_cards"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      record_progress: {
        Args: {
          p_episode_id: string
          p_position_s: number
          p_watched_pct: number
        }
        Returns: {
          completed_at: string | null
          created_at: string
          episode_id: string
          id: string
          position_s: number
          quiz_score: number | null
          shadowing_done: boolean
          updated_at: string
          user_id: string
          watched_pct: number
          writing_text: string
        }
        SetofOptions: {
          from: "*"
          to: "episode_progress"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      review_flashcard: {
        Args: { p_grade: number; p_vocabulary_id: string }
        Returns: Json
      }
      search_seasons: {
        Args: { p_query: string }
        Returns: {
          category_slugs: string[] | null
          cover: string | null
          featured: boolean | null
          id: string | null
          level_code: string | null
          level_id: string | null
          level_position: number | null
          position: number | null
          published_at: string | null
          state: string | null
          title: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "season_cards"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      start_exam: { Args: { p_season_id: string }; Returns: Json }
      start_track: { Args: Record<PropertyKey, never>; Returns: string }
      submit_exam: {
        Args: { p_answers: Json; p_attempt_id: string }
        Returns: Json
      }
      submit_quiz: {
        Args: { p_answers: Json; p_episode_id: string }
        Returns: Json
      }
    }
    Enums: {
      exam_kind: "season" | "placement"
      exam_question_type: "mcq" | "cloze" | "listening"
      publication_status: "draft" | "published"
      report_status: "open" | "resolved" | "dismissed"
      season_state: "locked" | "unlocked" | "completed"
      unlock_source: "exam" | "placement" | "start"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}
