import type { EntryMethod, PaymentMethod, Tables, TransactionType } from './database';

export type Profile = Tables<'profiles'>;
export type Household = Tables<'households'>;
export type HouseholdMember = Tables<'household_members'> & {
  profile: Pick<Profile, 'id' | 'full_name' | 'email' | 'avatar_url'> | null;
};
export type Category = Tables<'categories'>;
export type MonthlyReport = Tables<'monthly_reports'>;

/** A ledger row with its category (and author, in the family view) embedded. */
export type Transaction = Tables<'transactions'> & {
  category: Pick<Category, 'id' | 'slug' | 'name' | 'icon' | 'color' | 'type'>;
  author?: Pick<Profile, 'id' | 'full_name' | 'avatar_url'> | null;
};

/** Dashboard scope toggle. */
export type ViewMode = 'personal' | 'family';

export interface PeriodSummary {
  openingBalance: number;
  totalCredit: number;
  totalDebit: number;
  netSavings: number;
  closingBalance: number;
  /** 0–100, one decimal. */
  savingsRate: number;
  transactionCount: number;
}

export interface CategoryBreakdownRow {
  categoryId: string;
  slug: string;
  name: string;
  icon: string | null;
  color: string | null;
  total: number;
  percentage: number;
  count: number;
}

export interface DateRange {
  /** YYYY-MM-DD, inclusive. */
  start: string;
  /** YYYY-MM-DD, inclusive. */
  end: string;
}

/**
 * Output contract of the voice parser (LLM and offline regex fallback agree on it).
 * Mirrors the JSON schema sent to Gemini / Groq.
 */
export interface ParsedVoiceIntent {
  type: TransactionType;
  amount: number;
  /** Debit merchant, or credit source ("Acme Corp"). */
  merchant: string | null;
  /** Category display name, e.g. "Fuel", "Salary"; resolved to a slug client-side. */
  category: string;
  /** YYYY-MM-DD */
  date: string;
  /** 0–1 */
  confidence: number;
  paymentMethod?: PaymentMethod | null;
  notes?: string | null;
}

/** Draft used by the manual entry modal and by voice confirmation before saving. */
export interface TransactionDraft {
  type: TransactionType;
  amount: number;
  categorySlug: string;
  merchant: string | null;
  merchantDomain: string | null;
  source: string | null;
  paymentMethod: PaymentMethod | null;
  notes: string | null;
  transactionDate: string;
  createdVia: EntryMethod;
  shareWithHousehold: boolean;
  voiceTranscript?: string | null;
  parseConfidence?: number | null;
  /** Idempotency key (voice utterance or Siri invocation id). */
  clientRef?: string | null;
}

export type { EntryMethod, PaymentMethod, TransactionType };
