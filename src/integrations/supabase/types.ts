export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18";
  };
  public: {
    Tables: {
      admin_revenue_baseline: {
        Row: {
          baseline_payouts: number;
          baseline_stakes: number;
          id: number;
          started_at: string;
        };
        Insert: {
          baseline_payouts?: number;
          baseline_stakes?: number;
          id?: number;
          started_at?: string;
        };
        Update: {
          baseline_payouts?: number;
          baseline_stakes?: number;
          id?: number;
          started_at?: string;
        };
        Relationships: [];
      };
      agent_commissions: {
        Row: {
          agent_id: string;
          amount: number;
          commission_pct: number;
          created_at: string;
          deposit_amount: number;
          id: string;
          note: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          status: string;
          transaction_id: string;
          user_id: string;
        };
        Insert: {
          agent_id: string;
          amount: number;
          commission_pct: number;
          created_at?: string;
          deposit_amount: number;
          id?: string;
          note?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          transaction_id: string;
          user_id: string;
        };
        Update: {
          agent_id?: string;
          amount?: number;
          commission_pct?: number;
          created_at?: string;
          deposit_amount?: number;
          id?: string;
          note?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          transaction_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "agent_commissions_agent_id_fkey";
            columns: ["agent_id"];
            isOneToOne: false;
            referencedRelation: "agents";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "agent_commissions_transaction_id_fkey";
            columns: ["transaction_id"];
            isOneToOne: true;
            referencedRelation: "transactions";
            referencedColumns: ["id"];
          },
        ];
      };
      agents: {
        Row: {
          commission_pct: number;
          commission_reset_at: string | null;
          created_at: string;
          created_by: string | null;
          promo_code: string;
          status: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          commission_pct?: number;
          commission_reset_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          promo_code: string;
          status?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          commission_pct?: number;
          commission_reset_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          promo_code?: string;
          status?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "agents_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      audit_logs: {
        Row: {
          action: string;
          actor_id: string | null;
          created_at: string;
          details: Json | null;
          entity: string;
          entity_id: string | null;
          id: number;
        };
        Insert: {
          action: string;
          actor_id?: string | null;
          created_at?: string;
          details?: Json | null;
          entity: string;
          entity_id?: string | null;
          id?: number;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          created_at?: string;
          details?: Json | null;
          entity?: string;
          entity_id?: string | null;
          id?: number;
        };
        Relationships: [];
      };
      aviator_rounds: {
        Row: {
          cashout_multiplier: number | null;
          crash_point: number;
          ended_at: string | null;
          id: string;
          payout: number;
          stake: number;
          started_at: string;
          status: string;
          user_id: string;
        };
        Insert: {
          cashout_multiplier?: number | null;
          crash_point: number;
          ended_at?: string | null;
          id?: string;
          payout?: number;
          stake: number;
          started_at?: string;
          status?: string;
          user_id: string;
        };
        Update: {
          cashout_multiplier?: number | null;
          crash_point?: number;
          ended_at?: string | null;
          id?: string;
          payout?: number;
          stake?: number;
          started_at?: string;
          status?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      bet_legs: {
        Row: {
          bet_id: string;
          id: string;
          market_id: string;
          market_name: string;
          match_id: string;
          match_label: string;
          odd_id: string;
          price: number;
          result: Database["public"]["Enums"]["leg_result"];
          selection_label: string;
        };
        Insert: {
          bet_id: string;
          id?: string;
          market_id: string;
          market_name: string;
          match_id: string;
          match_label: string;
          odd_id: string;
          price: number;
          result?: Database["public"]["Enums"]["leg_result"];
          selection_label: string;
        };
        Update: {
          bet_id?: string;
          id?: string;
          market_id?: string;
          market_name?: string;
          match_id?: string;
          match_label?: string;
          odd_id?: string;
          price?: number;
          result?: Database["public"]["Enums"]["leg_result"];
          selection_label?: string;
        };
        Relationships: [
          {
            foreignKeyName: "bet_legs_bet_id_fkey";
            columns: ["bet_id"];
            isOneToOne: false;
            referencedRelation: "bets";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "bet_legs_market_id_fkey";
            columns: ["market_id"];
            isOneToOne: false;
            referencedRelation: "markets";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "bet_legs_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "bet_legs_odd_id_fkey";
            columns: ["odd_id"];
            isOneToOne: false;
            referencedRelation: "odds";
            referencedColumns: ["id"];
          },
        ];
      };
      bets: {
        Row: {
          bet_code: string | null;
          bet_type: string;
          bonus_pct: number;
          final_payout: number;
          gross_win: number;
          id: string;
          is_demo: boolean;
          legs_count: number;
          payout: number;
          payout_config: Json | null;
          placed_at: string;
          potential_win: number;
          request_id: string | null;
          settled_at: string | null;
          stake: number;
          status: Database["public"]["Enums"]["bet_status"];
          tax: number;
          tax_rate: number;
          total_odds: number;
          user_id: string;
          win_bonus: number;
        };
        Insert: {
          bet_code?: string | null;
          bet_type: string;
          bonus_pct?: number;
          final_payout?: number;
          gross_win?: number;
          id?: string;
          is_demo?: boolean;
          legs_count?: number;
          payout?: number;
          payout_config?: Json | null;
          placed_at?: string;
          potential_win: number;
          request_id?: string | null;
          settled_at?: string | null;
          stake: number;
          status?: Database["public"]["Enums"]["bet_status"];
          tax?: number;
          tax_rate?: number;
          total_odds: number;
          user_id: string;
          win_bonus?: number;
        };
        Update: {
          bet_code?: string | null;
          bet_type?: string;
          bonus_pct?: number;
          final_payout?: number;
          gross_win?: number;
          id?: string;
          is_demo?: boolean;
          legs_count?: number;
          payout?: number;
          payout_config?: Json | null;
          placed_at?: string;
          potential_win?: number;
          request_id?: string | null;
          settled_at?: string | null;
          stake?: number;
          status?: Database["public"]["Enums"]["bet_status"];
          tax?: number;
          tax_rate?: number;
          total_odds?: number;
          user_id?: string;
          win_bonus?: number;
        };
        Relationships: [];
      };
      bonus_campaigns: {
        Row: {
          active: boolean;
          claim_limit: number | null;
          created_at: string;
          created_by: string | null;
          deposit_pct: number;
          description: string | null;
          eligible_group: string;
          ends_at: string | null;
          expiry_days: number;
          fixed_amount: number;
          id: string;
          kind: string;
          max_bonus: number;
          min_deposit: number;
          promo_code: string | null;
          starts_at: string | null;
          terms: string;
          title: string;
          updated_at: string;
          wagering_multiplier: number;
        };
        Insert: {
          active?: boolean;
          claim_limit?: number | null;
          created_at?: string;
          created_by?: string | null;
          deposit_pct?: number;
          description?: string | null;
          eligible_group?: string;
          ends_at?: string | null;
          expiry_days?: number;
          fixed_amount?: number;
          id?: string;
          kind: string;
          max_bonus?: number;
          min_deposit?: number;
          promo_code?: string | null;
          starts_at?: string | null;
          terms?: string;
          title: string;
          updated_at?: string;
          wagering_multiplier?: number;
        };
        Update: {
          active?: boolean;
          claim_limit?: number | null;
          created_at?: string;
          created_by?: string | null;
          deposit_pct?: number;
          description?: string | null;
          eligible_group?: string;
          ends_at?: string | null;
          expiry_days?: number;
          fixed_amount?: number;
          id?: string;
          kind?: string;
          max_bonus?: number;
          min_deposit?: number;
          promo_code?: string | null;
          starts_at?: string | null;
          terms?: string;
          title?: string;
          updated_at?: string;
          wagering_multiplier?: number;
        };
        Relationships: [];
      };
      bonus_claims: {
        Row: {
          amount: number;
          campaign_id: string;
          completed_at: string | null;
          created_at: string;
          expires_at: string;
          id: string;
          qualifying_amount: number;
          qualifying_tx_id: string | null;
          status: string;
          user_id: string;
          wagering_required: number;
        };
        Insert: {
          amount: number;
          campaign_id: string;
          completed_at?: string | null;
          created_at?: string;
          expires_at: string;
          id?: string;
          qualifying_amount?: number;
          qualifying_tx_id?: string | null;
          status?: string;
          user_id: string;
          wagering_required?: number;
        };
        Update: {
          amount?: number;
          campaign_id?: string;
          completed_at?: string | null;
          created_at?: string;
          expires_at?: string;
          id?: string;
          qualifying_amount?: number;
          qualifying_tx_id?: string | null;
          status?: string;
          user_id?: string;
          wagering_required?: number;
        };
        Relationships: [
          {
            foreignKeyName: "bonus_claims_campaign_id_fkey";
            columns: ["campaign_id"];
            isOneToOne: false;
            referencedRelation: "bonus_campaigns";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "bonus_claims_qualifying_tx_id_fkey";
            columns: ["qualifying_tx_id"];
            isOneToOne: true;
            referencedRelation: "transactions";
            referencedColumns: ["id"];
          },
        ];
      };
      booking_codes: {
        Row: {
          code: string;
          created_at: string;
          created_by: string | null;
          odd_ids: string[];
          saved: boolean;
        };
        Insert: {
          code: string;
          created_at?: string;
          created_by?: string | null;
          odd_ids: string[];
          saved?: boolean;
        };
        Update: {
          code?: string;
          created_at?: string;
          created_by?: string | null;
          odd_ids?: string[];
          saved?: boolean;
        };
        Relationships: [];
      };
      casino_games: {
        Row: {
          active: boolean;
          category: string;
          created_at: string;
          game_url: string | null;
          id: string;
          image_url: string | null;
          sort: number;
          title: string;
        };
        Insert: {
          active?: boolean;
          category?: string;
          created_at?: string;
          game_url?: string | null;
          id?: string;
          image_url?: string | null;
          sort?: number;
          title: string;
        };
        Update: {
          active?: boolean;
          category?: string;
          created_at?: string;
          game_url?: string | null;
          id?: string;
          image_url?: string | null;
          sort?: number;
          title?: string;
        };
        Relationships: [];
      };
      commission_audit_logs: {
        Row: {
          action: string;
          actor_id: string | null;
          created_at: string;
          details: Json | null;
          entity: string;
          entity_id: string | null;
          id: number;
        };
        Insert: {
          action: string;
          actor_id?: string | null;
          created_at?: string;
          details?: Json | null;
          entity: string;
          entity_id?: string | null;
          id?: never;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          created_at?: string;
          details?: Json | null;
          entity?: string;
          entity_id?: string | null;
          id?: never;
        };
        Relationships: [];
      };
      commission_payouts: {
        Row: {
          agent_id: string;
          amount: number;
          commission_id: string | null;
          created_at: string;
          id: string;
          note: string | null;
          paid_by: string | null;
          period_end: string | null;
          period_start: string | null;
          status: string;
        };
        Insert: {
          agent_id: string;
          amount: number;
          commission_id?: string | null;
          created_at?: string;
          id?: string;
          note?: string | null;
          paid_by?: string | null;
          period_end?: string | null;
          period_start?: string | null;
          status?: string;
        };
        Update: {
          agent_id?: string;
          amount?: number;
          commission_id?: string | null;
          created_at?: string;
          id?: string;
          note?: string | null;
          paid_by?: string | null;
          period_end?: string | null;
          period_start?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "commission_payouts_agent_id_fkey";
            columns: ["agent_id"];
            isOneToOne: false;
            referencedRelation: "agents";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "commission_payouts_commission_id_fkey";
            columns: ["commission_id"];
            isOneToOne: false;
            referencedRelation: "agent_commissions";
            referencedColumns: ["id"];
          },
        ];
      };
      kyc_applications: {
        Row: {
          back_upload_id: string | null;
          document_number: string;
          document_type: string;
          front_upload_id: string;
          id: string;
          rejection_reason: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          status: string;
          submitted_at: string;
          user_id: string;
        };
        Insert: {
          back_upload_id?: string | null;
          document_number: string;
          document_type: string;
          front_upload_id: string;
          id?: string;
          rejection_reason?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          submitted_at?: string;
          user_id: string;
        };
        Update: {
          back_upload_id?: string | null;
          document_number?: string;
          document_type?: string;
          front_upload_id?: string;
          id?: string;
          rejection_reason?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          submitted_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "kyc_applications_back_upload_id_fkey";
            columns: ["back_upload_id"];
            isOneToOne: true;
            referencedRelation: "kyc_uploads";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "kyc_applications_front_upload_id_fkey";
            columns: ["front_upload_id"];
            isOneToOne: true;
            referencedRelation: "kyc_uploads";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "kyc_applications_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      kyc_uploads: {
        Row: {
          byte_size: number;
          created_at: string;
          id: string;
          mime_type: string;
          path: string;
          user_id: string;
        };
        Insert: {
          byte_size: number;
          created_at?: string;
          id: string;
          mime_type: string;
          path: string;
          user_id: string;
        };
        Update: {
          byte_size?: number;
          created_at?: string;
          id?: string;
          mime_type?: string;
          path?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "kyc_uploads_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      leagues: {
        Row: {
          active: boolean;
          apifootball_id: string | null;
          country: string | null;
          external_id: number | null;
          id: string;
          name: string;
          sort: number;
          sport_id: string;
        };
        Insert: {
          active?: boolean;
          apifootball_id?: string | null;
          country?: string | null;
          external_id?: number | null;
          id?: string;
          name: string;
          sort?: number;
          sport_id: string;
        };
        Update: {
          active?: boolean;
          apifootball_id?: string | null;
          country?: string | null;
          external_id?: number | null;
          id?: string;
          name?: string;
          sort?: number;
          sport_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "leagues_sport_id_fkey";
            columns: ["sport_id"];
            isOneToOne: false;
            referencedRelation: "sports";
            referencedColumns: ["id"];
          },
        ];
      };
      licence_evidence: {
        Row: {
          created_at: string;
          id: string;
          licence_number: string;
          path: string;
          qr_number: string;
          review_note: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          source_reference: string;
          status: string;
          uploaded_by: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          licence_number: string;
          path: string;
          qr_number?: string;
          review_note?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          source_reference?: string;
          status?: string;
          uploaded_by: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          licence_number?: string;
          path?: string;
          qr_number?: string;
          review_note?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          source_reference?: string;
          status?: string;
          uploaded_by?: string;
        };
        Relationships: [];
      };
      markets: {
        Row: {
          id: string;
          match_id: string;
          name: string;
          odds_updated_at: string | null;
          provider_key: string | null;
          provider_manual_override: boolean;
          sort: number;
          status: string;
        };
        Insert: {
          id?: string;
          match_id: string;
          name: string;
          odds_updated_at?: string | null;
          provider_key?: string | null;
          provider_manual_override?: boolean;
          sort?: number;
          status?: string;
        };
        Update: {
          id?: string;
          match_id?: string;
          name?: string;
          odds_updated_at?: string | null;
          provider_key?: string | null;
          provider_manual_override?: boolean;
          sort?: number;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "markets_match_id_fkey";
            columns: ["match_id"];
            isOneToOne: false;
            referencedRelation: "matches";
            referencedColumns: ["id"];
          },
        ];
      };
      matches: {
        Row: {
          apifootball_id: string | null;
          away_score: number | null;
          away_team_id: string;
          created_at: string;
          external_id: number | null;
          featured: boolean;
          home_score: number | null;
          home_team_id: string;
          id: string;
          kickoff_at: string;
          last_synced_at: string | null;
          league_id: string;
          minute: number | null;
          provider_regular_result: Json | null;
          provider_status: string | null;
          published: boolean;
          review_flag: string | null;
          status: Database["public"]["Enums"]["match_status"];
          updated_at: string;
        };
        Insert: {
          apifootball_id?: string | null;
          away_score?: number | null;
          away_team_id: string;
          created_at?: string;
          external_id?: number | null;
          featured?: boolean;
          home_score?: number | null;
          home_team_id: string;
          id?: string;
          kickoff_at: string;
          last_synced_at?: string | null;
          league_id: string;
          minute?: number | null;
          provider_regular_result?: Json | null;
          provider_status?: string | null;
          published?: boolean;
          review_flag?: string | null;
          status?: Database["public"]["Enums"]["match_status"];
          updated_at?: string;
        };
        Update: {
          apifootball_id?: string | null;
          away_score?: number | null;
          away_team_id?: string;
          created_at?: string;
          external_id?: number | null;
          featured?: boolean;
          home_score?: number | null;
          home_team_id?: string;
          id?: string;
          kickoff_at?: string;
          last_synced_at?: string | null;
          league_id?: string;
          minute?: number | null;
          provider_regular_result?: Json | null;
          provider_status?: string | null;
          published?: boolean;
          review_flag?: string | null;
          status?: Database["public"]["Enums"]["match_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "matches_away_team_id_fkey";
            columns: ["away_team_id"];
            isOneToOne: false;
            referencedRelation: "teams";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "matches_home_team_id_fkey";
            columns: ["home_team_id"];
            isOneToOne: false;
            referencedRelation: "teams";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "matches_league_id_fkey";
            columns: ["league_id"];
            isOneToOne: false;
            referencedRelation: "leagues";
            referencedColumns: ["id"];
          },
        ];
      };
      odds: {
        Row: {
          id: string;
          label: string;
          market_id: string;
          price: number;
          result: Database["public"]["Enums"]["leg_result"];
          sort: number;
          updated_at: string;
        };
        Insert: {
          id?: string;
          label: string;
          market_id: string;
          price: number;
          result?: Database["public"]["Enums"]["leg_result"];
          sort?: number;
          updated_at?: string;
        };
        Update: {
          id?: string;
          label?: string;
          market_id?: string;
          price?: number;
          result?: Database["public"]["Enums"]["leg_result"];
          sort?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "odds_market_id_fkey";
            columns: ["market_id"];
            isOneToOne: false;
            referencedRelation: "markets";
            referencedColumns: ["id"];
          },
        ];
      };
      payment_records: {
        Row: {
          created_at: string;
          id: string;
          payload: Json | null;
          provider: string;
          provider_ref: string;
          transaction_id: string | null;
          verified: boolean;
        };
        Insert: {
          created_at?: string;
          id?: string;
          payload?: Json | null;
          provider: string;
          provider_ref: string;
          transaction_id?: string | null;
          verified?: boolean;
        };
        Update: {
          created_at?: string;
          id?: string;
          payload?: Json | null;
          provider?: string;
          provider_ref?: string;
          transaction_id?: string | null;
          verified?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "payment_records_transaction_id_fkey";
            columns: ["transaction_id"];
            isOneToOne: false;
            referencedRelation: "transactions";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          country: string;
          created_at: string;
          email: string | null;
          full_name: string | null;
          id: string;
          phone: string | null;
          status: string;
          status_reason: string | null;
          updated_at: string;
        };
        Insert: {
          country?: string;
          created_at?: string;
          email?: string | null;
          full_name?: string | null;
          id: string;
          phone?: string | null;
          status?: string;
          status_reason?: string | null;
          updated_at?: string;
        };
        Update: {
          country?: string;
          created_at?: string;
          email?: string | null;
          full_name?: string | null;
          id?: string;
          phone?: string | null;
          status?: string;
          status_reason?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      promotions: {
        Row: {
          active: boolean;
          badge: string | null;
          created_at: string;
          description: string | null;
          icon: string | null;
          id: string;
          link_url: string | null;
          sort: number;
          title: string;
        };
        Insert: {
          active?: boolean;
          badge?: string | null;
          created_at?: string;
          description?: string | null;
          icon?: string | null;
          id?: string;
          link_url?: string | null;
          sort?: number;
          title: string;
        };
        Update: {
          active?: boolean;
          badge?: string | null;
          created_at?: string;
          description?: string | null;
          icon?: string | null;
          id?: string;
          link_url?: string | null;
          sort?: number;
          title?: string;
        };
        Relationships: [];
      };
      provider_sync_log: {
        Row: {
          created_at: string;
          details: Json | null;
          id: number;
          job: string;
          ok: boolean;
          provider: string;
          requests: number;
        };
        Insert: {
          created_at?: string;
          details?: Json | null;
          id?: never;
          job: string;
          ok: boolean;
          provider: string;
          requests?: number;
        };
        Update: {
          created_at?: string;
          details?: Json | null;
          id?: never;
          job?: string;
          ok?: boolean;
          provider?: string;
          requests?: number;
        };
        Relationships: [];
      };
      referral_attributions: {
        Row: {
          agent_id: string;
          created_at: string;
          first_successful_deposit_id: string | null;
          promo_code: string;
          user_id: string;
        };
        Insert: {
          agent_id: string;
          created_at?: string;
          first_successful_deposit_id?: string | null;
          promo_code: string;
          user_id: string;
        };
        Update: {
          agent_id?: string;
          created_at?: string;
          first_successful_deposit_id?: string | null;
          promo_code?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "referral_attributions_agent_id_fkey";
            columns: ["agent_id"];
            isOneToOne: false;
            referencedRelation: "agents";
            referencedColumns: ["user_id"];
          },
          {
            foreignKeyName: "referral_attributions_first_successful_deposit_id_fkey";
            columns: ["first_successful_deposit_id"];
            isOneToOne: false;
            referencedRelation: "transactions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "referral_attributions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      rg_limits: {
        Row: {
          daily_deposit_limit: number | null;
          daily_stake_limit: number | null;
          self_excluded_until: string | null;
          updated_at: string;
          updated_by: string | null;
          user_id: string;
        };
        Insert: {
          daily_deposit_limit?: number | null;
          daily_stake_limit?: number | null;
          self_excluded_until?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          user_id: string;
        };
        Update: {
          daily_deposit_limit?: number | null;
          daily_stake_limit?: number | null;
          self_excluded_until?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      settlements: {
        Row: {
          bets_affected: number;
          created_at: string;
          id: string;
          is_correction: boolean;
          is_void: boolean;
          market_id: string;
          note: string | null;
          settled_by: string | null;
          winning_odd_ids: string[];
        };
        Insert: {
          bets_affected?: number;
          created_at?: string;
          id?: string;
          is_correction?: boolean;
          is_void?: boolean;
          market_id: string;
          note?: string | null;
          settled_by?: string | null;
          winning_odd_ids?: string[];
        };
        Update: {
          bets_affected?: number;
          created_at?: string;
          id?: string;
          is_correction?: boolean;
          is_void?: boolean;
          market_id?: string;
          note?: string | null;
          settled_by?: string | null;
          winning_odd_ids?: string[];
        };
        Relationships: [
          {
            foreignKeyName: "settlements_market_id_fkey";
            columns: ["market_id"];
            isOneToOne: false;
            referencedRelation: "markets";
            referencedColumns: ["id"];
          },
        ];
      };
      site_settings: {
        Row: {
          announcement: string | null;
          bonus_min_odds: number;
          bonus_rules: Json;
          brand_name: string;
          country_limits: Json;
          currency: string;
          demo_mode: boolean;
          homepage: Json;
          id: number;
          logo_url: string | null;
          maintenance_mode: boolean;
          max_payout: number;
          max_stake: number;
          min_stake: number;
          payment_settings: Json;
          support_email: string | null;
          support_phone: string | null;
          support_whatsapp: string | null;
          tax_include_bonus: boolean;
          tax_rate: number;
          updated_at: string;
        };
        Insert: {
          announcement?: string | null;
          bonus_min_odds?: number;
          bonus_rules?: Json;
          brand_name?: string;
          country_limits?: Json;
          currency?: string;
          demo_mode?: boolean;
          homepage?: Json;
          id?: number;
          logo_url?: string | null;
          maintenance_mode?: boolean;
          max_payout?: number;
          max_stake?: number;
          min_stake?: number;
          payment_settings?: Json;
          support_email?: string | null;
          support_phone?: string | null;
          support_whatsapp?: string | null;
          tax_include_bonus?: boolean;
          tax_rate?: number;
          updated_at?: string;
        };
        Update: {
          announcement?: string | null;
          bonus_min_odds?: number;
          bonus_rules?: Json;
          brand_name?: string;
          country_limits?: Json;
          currency?: string;
          demo_mode?: boolean;
          homepage?: Json;
          id?: number;
          logo_url?: string | null;
          maintenance_mode?: boolean;
          max_payout?: number;
          max_stake?: number;
          min_stake?: number;
          payment_settings?: Json;
          support_email?: string | null;
          support_phone?: string | null;
          support_whatsapp?: string | null;
          tax_include_bonus?: boolean;
          tax_rate?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      sms_outbox: {
        Row: {
          attempts: number;
          claim_token: string | null;
          claimed_at: string | null;
          created_at: string;
          created_by: string | null;
          event_key: string;
          id: string;
          kind: string;
          last_error: string | null;
          message: string;
          provider_uid: string | null;
          recipient: string;
          sender_id: string;
          status: string;
          transaction_id: string | null;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          attempts?: number;
          claim_token?: string | null;
          claimed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          event_key: string;
          id?: string;
          kind: string;
          last_error?: string | null;
          message: string;
          provider_uid?: string | null;
          recipient: string;
          sender_id: string;
          status?: string;
          transaction_id?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          attempts?: number;
          claim_token?: string | null;
          claimed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          event_key?: string;
          id?: string;
          kind?: string;
          last_error?: string | null;
          message?: string;
          provider_uid?: string | null;
          recipient?: string;
          sender_id?: string;
          status?: string;
          transaction_id?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      sms_settings: {
        Row: {
          created_at: string;
          deposit_enabled: boolean;
          id: number;
          sender_id: string;
          updated_at: string;
          withdrawal_enabled: boolean;
        };
        Insert: {
          created_at?: string;
          deposit_enabled?: boolean;
          id?: number;
          sender_id?: string;
          updated_at?: string;
          withdrawal_enabled?: boolean;
        };
        Update: {
          created_at?: string;
          deposit_enabled?: boolean;
          id?: number;
          sender_id?: string;
          updated_at?: string;
          withdrawal_enabled?: boolean;
        };
        Relationships: [];
      };
      sports: {
        Row: {
          active: boolean;
          icon: string | null;
          id: string;
          name: string;
          slug: string;
          sort: number;
        };
        Insert: {
          active?: boolean;
          icon?: string | null;
          id?: string;
          name: string;
          slug: string;
          sort?: number;
        };
        Update: {
          active?: boolean;
          icon?: string | null;
          id?: string;
          name?: string;
          slug?: string;
          sort?: number;
        };
        Relationships: [];
      };
      teams: {
        Row: {
          apifootball_id: string | null;
          external_id: number | null;
          id: string;
          name: string;
          short_name: string | null;
          sport_id: string;
        };
        Insert: {
          apifootball_id?: string | null;
          external_id?: number | null;
          id?: string;
          name: string;
          short_name?: string | null;
          sport_id: string;
        };
        Update: {
          apifootball_id?: string | null;
          external_id?: number | null;
          id?: string;
          name?: string;
          short_name?: string | null;
          sport_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "teams_sport_id_fkey";
            columns: ["sport_id"];
            isOneToOne: false;
            referencedRelation: "sports";
            referencedColumns: ["id"];
          },
        ];
      };
      transactions: {
        Row: {
          amount: number;
          balance_after: number | null;
          created_at: string;
          excluded_from_deposit_report: boolean;
          gateway_order_id: string | null;
          id: string;
          note: string | null;
          phone: string | null;
          processed_by: string | null;
          provider: string | null;
          reference: string;
          status: Database["public"]["Enums"]["tx_status"];
          type: Database["public"]["Enums"]["tx_type"];
          updated_at: string;
          user_id: string;
        };
        Insert: {
          amount: number;
          balance_after?: number | null;
          created_at?: string;
          excluded_from_deposit_report?: boolean;
          gateway_order_id?: string | null;
          id?: string;
          note?: string | null;
          phone?: string | null;
          processed_by?: string | null;
          provider?: string | null;
          reference: string;
          status?: Database["public"]["Enums"]["tx_status"];
          type: Database["public"]["Enums"]["tx_type"];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          amount?: number;
          balance_after?: number | null;
          created_at?: string;
          excluded_from_deposit_report?: boolean;
          gateway_order_id?: string | null;
          id?: string;
          note?: string | null;
          phone?: string | null;
          processed_by?: string | null;
          provider?: string | null;
          reference?: string;
          status?: Database["public"]["Enums"]["tx_status"];
          type?: Database["public"]["Enums"]["tx_type"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      user_kyc: {
        Row: {
          first_successful_deposit: string;
          kyc_status: string;
          kyc_unlocked: boolean;
          unlocked_at: string;
          user_id: string;
          verified_at: string | null;
        };
        Insert: {
          first_successful_deposit: string;
          kyc_status?: string;
          kyc_unlocked?: boolean;
          unlocked_at?: string;
          user_id: string;
          verified_at?: string | null;
        };
        Update: {
          first_successful_deposit?: string;
          kyc_status?: string;
          kyc_unlocked?: boolean;
          unlocked_at?: string;
          user_id?: string;
          verified_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "user_kyc_first_successful_deposit_fkey";
            columns: ["first_successful_deposit"];
            isOneToOne: false;
            referencedRelation: "transactions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "user_kyc_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      user_roles: {
        Row: {
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
      wallet_adjustments: {
        Row: {
          admin_id: string;
          amount: number;
          created_at: string;
          id: string;
          kind: string;
          new_balance: number;
          note: string | null;
          prev_balance: number;
          reason: string;
          reference: string;
          user_id: string;
        };
        Insert: {
          admin_id: string;
          amount: number;
          created_at?: string;
          id?: string;
          kind: string;
          new_balance: number;
          note?: string | null;
          prev_balance: number;
          reason: string;
          reference: string;
          user_id: string;
        };
        Update: {
          admin_id?: string;
          amount?: number;
          created_at?: string;
          id?: string;
          kind?: string;
          new_balance?: number;
          note?: string | null;
          prev_balance?: number;
          reason?: string;
          reference?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      wallets: {
        Row: {
          balance: number;
          bonus_balance: number;
          currency: string;
          is_demo: boolean;
          locked_bonus: number;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          balance?: number;
          bonus_balance?: number;
          currency?: string;
          is_demo?: boolean;
          locked_bonus?: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          balance?: number;
          bonus_balance?: number;
          currency?: string;
          is_demo?: boolean;
          locked_bonus?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      winning_receipt_shares: {
        Row: {
          bet_id: string;
          created_at: string;
          token: string;
        };
        Insert: {
          bet_id: string;
          created_at?: string;
          token?: string;
        };
        Update: {
          bet_id?: string;
          created_at?: string;
          token?: string;
        };
        Relationships: [
          {
            foreignKeyName: "winning_receipt_shares_bet_id_fkey";
            columns: ["bet_id"];
            isOneToOne: true;
            referencedRelation: "bets";
            referencedColumns: ["id"];
          },
        ];
      };
      withdrawals: {
        Row: {
          amount: number;
          created_at: string;
          gateway_provider: string | null;
          id: string;
          last_error: string | null;
          note: string | null;
          payout_reference: string | null;
          phone: string;
          provider: string;
          provider_ref: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          status: string;
          transaction_id: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          amount: number;
          created_at?: string;
          gateway_provider?: string | null;
          id?: string;
          last_error?: string | null;
          note?: string | null;
          payout_reference?: string | null;
          phone: string;
          provider: string;
          provider_ref?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          transaction_id: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          amount?: number;
          created_at?: string;
          gateway_provider?: string | null;
          id?: string;
          last_error?: string | null;
          note?: string | null;
          payout_reference?: string | null;
          phone?: string;
          provider?: string;
          provider_ref?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          status?: string;
          transaction_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "withdrawals_transaction_id_fkey";
            columns: ["transaction_id"];
            isOneToOne: false;
            referencedRelation: "transactions";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      _aviator_mult: { Args: { _started: string }; Returns: number };
      _evaluate_bet: { Args: { _bet_id: string }; Returns: undefined };
      _withdrawal_refund: {
        Args: { _id: string; _note: string; _status: string };
        Returns: undefined;
      };
      abliner_settle_deposit: {
        Args: {
          _paid: boolean;
          _payload: Json;
          _provider_ref: string;
          _ref: string;
        };
        Returns: string;
      };
      admin_adjust_wallet: {
        Args: { _amount: number; _note: string; _user_id: string };
        Returns: undefined;
      };
      admin_cancel_bonus: {
        Args: { _claim_id: string; _reason: string };
        Returns: undefined;
      };
      admin_create_fixtures: {
        Args: { _fixtures: Json; _league_id: string };
        Returns: Json;
      };
      admin_list_agents: { Args: never; Returns: Json };
      admin_queue_sms: {
        Args: {
          _actor_id: string;
          _message: string;
          _request_id: string;
          _user_ids: string[];
        };
        Returns: string[];
      };
      admin_reset_agent_commission: {
        Args: { _user_id: string };
        Returns: undefined;
      };
      admin_revenue_report: { Args: never; Returns: Json };
      admin_review_kyc: {
        Args: { _application_id: string; _approve: boolean; _reason?: string };
        Returns: undefined;
      };
      admin_review_withdrawal: {
        Args: { _approve: boolean; _note?: string; _withdrawal_id: string };
        Returns: undefined;
      };
      admin_set_agent_demo: {
        Args: { _actor_id?: string; _is_demo: boolean; _user_id: string };
        Returns: undefined;
      };
      admin_set_commission_status: {
        Args: { _id: string; _note?: string; _status: string };
        Returns: undefined;
      };
      admin_set_role: {
        Args: {
          _grant: boolean;
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: undefined;
      };
      admin_set_user_status: {
        Args: { _reason: string; _status: string; _user_id: string };
        Returns: undefined;
      };
      admin_stats: { Args: never; Returns: Json };
      admin_upsert_agent: {
        Args: {
          _commission_pct: number;
          _promo_code: string;
          _status?: string;
          _user_id: string;
        };
        Returns: undefined;
      };
      admin_wallet_adjust: {
        Args: {
          _amount: number;
          _confirm_large?: boolean;
          _kind: string;
          _note?: string;
          _reason: string;
          _reference: string;
          _user_id: string;
        };
        Returns: Json;
      };
      admin_withdrawal_action: {
        Args: { _action: string; _note?: string; _withdrawal_id: string };
        Returns: Json;
      };
      agent_deposit_rate: { Args: { _confirmed_at: string }; Returns: number };
      agent_report_details: {
        Args: { _agent_id?: string; _from?: string; _to?: string };
        Returns: Json;
      };
      aviator_cashout: { Args: { _round_id: string }; Returns: Json };
      aviator_history: {
        Args: never;
        Returns: {
          cashout_multiplier: number;
          crash_point: number;
          id: string;
          payout: number;
          stake: number;
          started_at: string;
          status: string;
        }[];
      };
      aviator_start: { Args: { _stake: number }; Returns: Json };
      aviator_status: { Args: { _round_id: string }; Returns: Json };
      calc_payout: {
        Args: { _cfg: Json; _prices: number[]; _stake: number };
        Returns: Json;
      };
      check_promo_code: { Args: { _code: string }; Returns: boolean };
      claim_bonus: {
        Args: { _campaign_id: string; _promo_code?: string };
        Returns: Json;
      };
      country_currency: { Args: { _c: string }; Returns: string };
      create_booking_code: {
        Args: { _odd_ids: string[]; _save?: boolean };
        Returns: string;
      };
      create_winning_receipt_share: {
        Args: { _bet_id: string };
        Returns: string;
      };
      demo_deposit: { Args: { _amount: number }; Returns: string };
      enqueue_payment_sms: { Args: { _tx_id: string }; Returns: undefined };
      get_booking: {
        Args: { _code: string };
        Returns: {
          label: string;
          market_name: string;
          match_id: string;
          match_label: string;
          odd_id: string;
          price: number;
        }[];
      };
      get_winning_receipt_share: { Args: { _token: string }; Returns: Json };
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"];
          _user_id: string;
        };
        Returns: boolean;
      };
      import_apifootball: { Args: { _fixtures: Json }; Returns: Json };
      is_staff: { Args: { _user_id: string }; Returns: boolean };
      log_audit: {
        Args: {
          _action: string;
          _details: Json;
          _entity: string;
          _entity_id: string;
        };
        Returns: undefined;
      };
      my_agent_dashboard: { Args: never; Returns: Json };
      my_bonus_progress: {
        Args: never;
        Returns: {
          amount: number;
          claim_id: string;
          created_at: string;
          expires_at: string;
          status: string;
          title: string;
          wagered: number;
          wagering_required: number;
        }[];
      };
      my_limits: {
        Args: never;
        Returns: {
          country: string;
          currency: string;
          enabled: boolean;
          max_deposit: number;
          max_stake: number;
          max_withdrawal: number;
          min_deposit: number;
          min_stake: number;
          min_withdrawal: number;
        }[];
      };
      payout_config: { Args: never; Returns: Json };
      place_bet_v2: {
        Args: {
          _accept_changes: boolean;
          _expected_prices: number[];
          _odd_ids: string[];
          _request_id: string;
          _stake: number;
        };
        Returns: string;
      };
      release_bonus: { Args: { _claim_id: string }; Returns: Json };
      request_withdrawal: {
        Args: { _amount: number; _phone: string; _provider: string };
        Returns: string;
      };
      review_licence_evidence: {
        Args: { _id: string; _note: string; _source: string; _status: string };
        Returns: undefined;
      };
      settle_apifootball: { Args: { _fixtures: Json }; Returns: Json };
      settle_market: {
        Args: {
          _market_id: string;
          _note?: string;
          _void?: boolean;
          _winning_odd_ids: string[];
        };
        Returns: number;
      };
      settle_match: {
        Args: { _away: number; _home: number; _match_id: string };
        Returns: number;
      };
      sms_claim: {
        Args: { _ids: string[] };
        Returns: {
          attempts: number;
          claim_token: string | null;
          claimed_at: string | null;
          created_at: string;
          created_by: string | null;
          event_key: string;
          id: string;
          kind: string;
          last_error: string | null;
          message: string;
          provider_uid: string | null;
          recipient: string;
          sender_id: string;
          status: string;
          transaction_id: string | null;
          updated_at: string;
          user_id: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "sms_outbox";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      sonicpesa_begin_payout: { Args: { _id: string }; Returns: boolean };
      sonicpesa_settle_deposit: {
        Args: {
          _amount: number;
          _currency: string;
          _order_id: string;
          _payload: Json;
          _provider_ref: string;
        };
        Returns: string;
      };
      sonicpesa_settle_payout: {
        Args: { _amount: number; _payload: Json; _withdrawal_id: string };
        Returns: string;
      };
      submit_kyc_application: {
        Args: {
          _back?: string;
          _document_number: string;
          _document_type: string;
          _front: string;
          _user_id: string;
        };
        Returns: string;
      };
      taifapay_begin_deposit: {
        Args: {
          _amount: number;
          _phone: string;
          _request_id: string;
          _user_id: string;
        };
        Returns: Json;
      };
      taifapay_settle_deposit: {
        Args: {
          _amount: number;
          _currency: string;
          _external_id: string;
          _payload: Json;
          _phone: string;
          _reference: string;
          _status: string;
        };
        Returns: string;
      };
      trivapesa_settle_deposit: {
        Args: {
          _amount: number;
          _currency: string;
          _paid: boolean;
          _payload: Json;
          _provider_ref: string;
          _ref: string;
        };
        Returns: string;
      };
      unlock_kyc_for_transaction: { Args: { _id: string }; Returns: undefined };
      user_limits: {
        Args: { _uid: string };
        Returns: {
          country: string;
          currency: string;
          enabled: boolean;
          max_deposit: number;
          max_stake: number;
          max_withdrawal: number;
          min_deposit: number;
          min_stake: number;
          min_withdrawal: number;
        }[];
      };
      void_match: {
        Args: { _match_id: string; _note: string };
        Returns: number;
      };
      withdrawal_gateway_update: {
        Args: {
          _error: string;
          _payload: Json;
          _provider_ref: string;
          _ref: string;
          _state: string;
        };
        Returns: string;
      };
    };
    Enums: {
      app_role: "admin" | "moderator" | "user";
      bet_status: "pending" | "won" | "lost" | "void";
      leg_result: "pending" | "won" | "lost" | "void";
      match_status: "upcoming" | "live" | "suspended" | "finished" | "cancelled";
      tx_status: "pending" | "successful" | "failed" | "reversed";
      tx_type:
        "deposit" | "withdrawal" | "bet_stake" | "bet_win" | "bet_refund" | "adjustment" | "bonus";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "moderator", "user"],
      bet_status: ["pending", "won", "lost", "void"],
      leg_result: ["pending", "won", "lost", "void"],
      match_status: ["upcoming", "live", "suspended", "finished", "cancelled"],
      tx_status: ["pending", "successful", "failed", "reversed"],
      tx_type: [
        "deposit",
        "withdrawal",
        "bet_stake",
        "bet_win",
        "bet_refund",
        "adjustment",
        "bonus",
      ],
    },
  },
} as const;
