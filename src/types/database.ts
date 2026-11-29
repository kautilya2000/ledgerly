/**
 * Typed mirror of supabase/schema.sql for supabase-js.
 * Regenerate with `npx supabase gen types typescript --project-id <ref>` once the
 * project exists; keep this file in sync with schema.sql until then.
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type TransactionType = 'debit' | 'credit';
export type PaymentMethod = 'debit_card' | 'credit_card' | 'cash' | 'upi' | 'bank_transfer' | 'other';
export type EntryMethod = 'voice' | 'manual';
export type HouseholdRole = 'owner' | 'admin' | 'member';
export type ReportScope = 'personal' | 'household';

type Timestamp = string; // ISO-8601 timestamptz
type DateString = string; // YYYY-MM-DD

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          email: string | null;
          full_name: string | null;
          avatar_url: string | null;
          currency: string;
          country: string | null;
          active_household_id: string | null;
          monthly_report_enabled: boolean;
          created_at: Timestamp;
          updated_at: Timestamp;
        };
        Insert: {
          id: string;
          email?: string | null;
          full_name?: string | null;
          avatar_url?: string | null;
          currency?: string;
          country?: string | null;
          active_household_id?: string | null;
          monthly_report_enabled?: boolean;
        };
        Update: Partial<Omit<Database['public']['Tables']['profiles']['Row'], 'id' | 'created_at' | 'updated_at'>>;
        Relationships: [];
      };
      households: {
        Row: {
          id: string;
          name: string;
          currency: string;
          invite_code: string;
          created_by: string;
          created_at: Timestamp;
          updated_at: Timestamp;
        };
        Insert: never; // use rpc('create_household')
        Update: { name?: string; currency?: string };
        Relationships: [];
      };
      household_members: {
        Row: {
          household_id: string;
          user_id: string;
          role: HouseholdRole;
          joined_at: Timestamp;
        };
        Insert: never; // use rpc('join_household')
        Update: never; // use rpc('set_household_member_role')
        Relationships: [
          {
            foreignKeyName: 'household_members_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'household_members_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      categories: {
        Row: {
          id: string;
          slug: string;
          name: string;
          type: TransactionType;
          icon: string | null;
          color: string | null;
          is_system: boolean;
          user_id: string | null;
          household_id: string | null;
          sort_order: number;
          created_at: Timestamp;
        };
        Insert: {
          slug: string;
          name: string;
          type: TransactionType;
          icon?: string | null;
          color?: string | null;
          user_id?: string | null;
          household_id?: string | null;
          sort_order?: number;
        };
        Update: {
          name?: string;
          icon?: string | null;
          color?: string | null;
          sort_order?: number;
        };
        Relationships: [];
      };
      transactions: {
        Row: {
          id: string;
          user_id: string;
          household_id: string | null;
          type: TransactionType;
          amount: number;
          currency: string;
          category_id: string;
          merchant: string | null;
          merchant_domain: string | null;
          source: string | null;
          payment_method: PaymentMethod | null;
          notes: string | null;
          transaction_date: DateString;
          created_via: EntryMethod;
          voice_transcript: string | null;
          parse_confidence: number | null;
          client_ref: string | null;
          fx_rate: number | null;
          household_amount: number | null;
          created_at: Timestamp;
          updated_at: Timestamp;
          deleted_at: Timestamp | null;
        };
        Insert: {
          id?: string;
          user_id?: string;
          household_id?: string | null;
          type: TransactionType;
          amount: number;
          currency?: string;
          category_id: string;
          merchant?: string | null;
          merchant_domain?: string | null;
          source?: string | null;
          payment_method?: PaymentMethod | null;
          notes?: string | null;
          transaction_date?: DateString;
          created_via?: EntryMethod;
          voice_transcript?: string | null;
          parse_confidence?: number | null;
          client_ref?: string | null;
          fx_rate?: number | null;
        };
        Update: Partial<Omit<Database['public']['Tables']['transactions']['Insert'], 'id' | 'user_id'>> & {
          deleted_at?: Timestamp | null;
        };
        Relationships: [
          {
            foreignKeyName: 'transactions_category_id_fkey';
            columns: ['category_id'];
            isOneToOne: false;
            referencedRelation: 'categories';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'transactions_user_id_fkey';
            columns: ['user_id'];
            isOneToOne: false;
            referencedRelation: 'profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'transactions_household_id_fkey';
            columns: ['household_id'];
            isOneToOne: false;
            referencedRelation: 'households';
            referencedColumns: ['id'];
          },
        ];
      };
      monthly_reports: {
        Row: {
          id: string;
          user_id: string;
          household_id: string | null;
          scope: ReportScope;
          period_start: DateString;
          period_end: DateString;
          is_auto_generated: boolean;
          opening_balance: number;
          total_credit: number;
          total_debit: number;
          closing_balance: number;
          transaction_count: number;
          file_name: string;
          storage_path: string | null;
          generated_at: Timestamp;
        };
        Insert: {
          household_id?: string | null;
          scope: ReportScope;
          period_start: DateString;
          period_end: DateString;
          is_auto_generated?: boolean;
          opening_balance?: number;
          total_credit?: number;
          total_debit?: number;
          closing_balance?: number;
          transaction_count?: number;
          file_name: string;
          storage_path?: string | null;
        };
        Update: { storage_path?: string | null; file_name?: string };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      create_household: {
        Args: { p_name: string; p_currency?: string };
        Returns: Database['public']['Tables']['households']['Row'];
      };
      join_household: {
        Args: { p_invite_code: string };
        Returns: Database['public']['Tables']['households']['Row'];
      };
      leave_household: { Args: { p_household_id: string }; Returns: undefined };
      remove_household_member: { Args: { p_household_id: string; p_user_id: string }; Returns: undefined };
      set_household_member_role: {
        Args: { p_household_id: string; p_user_id: string; p_role: HouseholdRole };
        Returns: undefined;
      };
      regenerate_invite_code: { Args: { p_household_id: string }; Returns: string };
      get_period_summary: {
        Args: { p_start: DateString; p_end: DateString; p_household_id?: string | null };
        Returns: {
          opening_balance: number;
          total_credit: number;
          total_debit: number;
          net_savings: number;
          closing_balance: number;
          savings_rate: number;
          transaction_count: number;
        }[];
      };
      get_category_breakdown: {
        Args: { p_start: DateString; p_end: DateString; p_household_id?: string | null; p_type?: TransactionType };
        Returns: {
          category_id: string;
          slug: string;
          name: string;
          icon: string | null;
          color: string | null;
          total: number;
          percentage: number;
          tx_count: number;
        }[];
      };
      get_top_merchants: {
        Args: { p_start: DateString; p_end: DateString; p_household_id?: string | null; p_limit?: number };
        Returns: { merchant: string; merchant_domain: string | null; category_slug: string; total: number; tx_count: number }[];
      };
      get_monthly_trend: {
        Args: { p_months?: number; p_household_id?: string | null };
        Returns: { month: DateString; total_credit: number; total_debit: number }[];
      };
    };
    Enums: {
      transaction_type: TransactionType;
      payment_method: PaymentMethod;
      entry_method: EntryMethod;
      household_role: HouseholdRole;
      report_scope: ReportScope;
    };
    CompositeTypes: Record<string, never>;
  };
}

type PublicTables = Database['public']['Tables'];
export type Tables<T extends keyof PublicTables> = PublicTables[T]['Row'];
export type TablesInsert<T extends keyof PublicTables> = PublicTables[T]['Insert'];
export type TablesUpdate<T extends keyof PublicTables> = PublicTables[T]['Update'];
