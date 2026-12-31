-- =============================================================================
--  Ledgerly — Personal & Family Expense Tracker
--  Supabase / PostgreSQL schema with Row-Level Security
--
--  Run once in Supabase Dashboard → SQL Editor (or `supabase db push` after
--  copying into supabase/migrations/). The script is idempotent where Postgres
--  allows it, so re-running it on a fresh project is safe.
--
--  Model overview
--    auth.users ──1:1── profiles
--    profiles  ──M:N── households         (via household_members)
--    transactions  belong to one user, and optionally to one household
--                  (household_id NULL  → personal only,
--                   household_id SET   → also visible to every family member)
--    categories    system defaults (owner NULL) + user/household custom ones
--    monthly_reports  metadata for generated PDFs (the PDF itself lives on the
--                     device; an optional copy can go to the `reports` bucket)
-- =============================================================================

create extension if not exists "pgcrypto";

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------
do $$ begin
  create type public.transaction_type as enum ('debit', 'credit');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.payment_method as enum (
    'debit_card', 'credit_card', 'cash', 'upi', 'bank_transfer', 'other'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.entry_method as enum ('voice', 'manual');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.household_role as enum ('owner', 'admin', 'member');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.report_scope as enum ('personal', 'household');
exception when duplicate_object then null; end $$;

-- -----------------------------------------------------------------------------
-- Shared trigger: keep updated_at current
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- households
-- -----------------------------------------------------------------------------
create or replace function public.generate_invite_code()
returns text
language plpgsql
volatile
set search_path = public
as $$
declare
  -- No 0/O/1/I/L so codes are easy to read aloud and type.
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  code text;
  bytes bytea;
  b int;
begin
  loop
    code := '';
    -- Random bytes from gen_random_uuid() (cryptographically strong; random()
    -- is predictable). Not pgcrypto's gen_random_bytes(): Supabase keeps that
    -- in the `extensions` schema, outside this function's search_path.
    while length(code) < 8 loop
      bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
      for i in 0..15 loop
        continue when i in (6, 8); -- fixed UUID version / variant bits
        b := get_byte(bytes, i);
        continue when b >= 248;    -- 8 × 31: keeps every letter equally likely
        code := code || substr(alphabet, 1 + b % 31, 1);
        exit when length(code) = 8;
      end loop;
    end loop;
    exit when not exists (select 1 from public.households h where h.invite_code = code);
  end loop;
  return code;
end;
$$;

create table if not exists public.households (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(trim(name)) between 1 and 80),
  currency     char(3) not null default 'USD',
  invite_code  text not null unique,
  created_by   uuid not null references auth.users (id) on delete cascade,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

drop trigger if exists households_updated_at on public.households;
create trigger households_updated_at
  before update on public.households
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- profiles (1:1 with auth.users)
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id                       uuid primary key references auth.users (id) on delete cascade,
  email                    text,
  full_name                text,
  avatar_url               text,
  currency                 char(3) not null default 'USD',
  -- ISO 3166-1 alpha-2; decides the currency and number format. NULL until onboarding.
  country                  char(2) check (country ~ '^[A-Z]{2}$'),
  active_household_id      uuid references public.households (id) on delete set null,
  -- Device-specific settings (biometric lock, Jarvis wake word) live on the
  -- device, not here: they depend on that phone's hardware and permissions.
  monthly_report_enabled   boolean not null default true,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);

-- For projects created before multi-currency support.
alter table public.profiles add column if not exists country char(2) check (country ~ '^[A-Z]{2}$');

-- Size limits (photos are stored inline, about 15 KB). NOT VALID: applies to
-- new changes without failing on rows that already exist.
alter table public.profiles drop constraint if exists profiles_size_chk;
alter table public.profiles add constraint profiles_size_chk
  check (char_length(full_name) <= 200 and char_length(avatar_url) <= 200000) not valid;

drop trigger if exists profiles_updated_at on public.profiles;
create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Create a profile row automatically for every new auth user (email or Google).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    -- Trimmed to profiles_size_chk, so an odd name can't block sign-up.
    left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'), 200),
    left(coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture'), 2000)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- household_members (join table)
-- -----------------------------------------------------------------------------
create table if not exists public.household_members (
  household_id uuid not null references public.households (id) on delete cascade,
  -- FK to profiles (not auth.users) so PostgREST can embed member names.
  user_id      uuid not null references public.profiles (id) on delete cascade,
  role         public.household_role not null default 'member',
  joined_at    timestamptz not null default now(),
  primary key (household_id, user_id)
);

create index if not exists household_members_user_idx on public.household_members (user_id);

-- Membership helpers. SECURITY DEFINER so RLS policies on household_members can
-- call them without recursing into their own policy.
create or replace function public.is_household_member(p_household_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.household_members m
    where m.household_id = p_household_id and m.user_id = auth.uid()
  );
$$;

create or replace function public.household_role_of(p_household_id uuid)
returns public.household_role
language sql
stable
security definer
set search_path = public
as $$
  select m.role from public.household_members m
  where m.household_id = p_household_id and m.user_id = auth.uid();
$$;

create or replace function public.shares_household_with(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.household_members mine
    join public.household_members theirs on theirs.household_id = mine.household_id
    where mine.user_id = auth.uid() and theirs.user_id = p_user_id
  );
$$;

-- -----------------------------------------------------------------------------
-- categories
-- -----------------------------------------------------------------------------
create table if not exists public.categories (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null check (slug ~ '^[a-z0-9_]+$'),
  name          text not null check (char_length(trim(name)) between 1 and 40),
  type          public.transaction_type not null,
  -- Visual hints for CategoryIconEngine; the client falls back to its own
  -- keyword map when these are null.
  icon          text,
  color         text,
  is_system     boolean not null default false,
  user_id       uuid references auth.users (id) on delete cascade,
  household_id  uuid references public.households (id) on delete cascade,
  sort_order    int not null default 100,
  created_at    timestamptz not null default now(),
  -- A category is either a system default, or owned by exactly one user or household.
  constraint categories_owner_chk check (
    (is_system and user_id is null and household_id is null)
    or (not is_system and num_nonnulls(user_id, household_id) = 1)
  )
);

create unique index if not exists categories_system_slug_uq
  on public.categories (slug) where is_system;
create unique index if not exists categories_user_slug_uq
  on public.categories (user_id, slug) where user_id is not null;
create unique index if not exists categories_household_slug_uq
  on public.categories (household_id, slug) where household_id is not null;

insert into public.categories (slug, name, type, icon, color, is_system, sort_order) values
  ('fuel',          'Fuel',              'debit',  'Fuel',          'amber',   true, 10),
  ('medication',    'Medication',        'debit',  'Pill',          'emerald', true, 20),
  ('groceries',     'Groceries',         'debit',  'ShoppingCart',  'blue',    true, 30),
  ('dining',        'Dining',            'debit',  'Utensils',      'coral',   true, 40),
  ('utilities',     'Utilities & Bills', 'debit',  'Zap',           'purple',  true, 50),
  ('rent',          'Rent & Housing',    'debit',  'Home',          'indigo',  true, 60),
  ('transport',     'Transport',         'debit',  'Car',           'sky',     true, 70),
  ('shopping',      'Shopping',          'debit',  'ShoppingBag',   'pink',    true, 80),
  ('entertainment', 'Entertainment',     'debit',  'Clapperboard',  'violet',  true, 90),
  ('travel',        'Travel',            'debit',  'Plane',         'cyan',    true, 100),
  ('education',     'Education',         'debit',  'GraduationCap', 'teal',    true, 110),
  ('other_expense', 'Other Expense',     'debit',  'CircleDashed',  'slate',   true, 900),
  ('salary',        'Salary',            'credit', 'Wallet',        'green',   true, 10),
  ('freelance',     'Freelance',         'credit', 'Briefcase',     'green',   true, 20),
  ('investment',    'Investment',        'credit', 'TrendingUp',    'green',   true, 30),
  ('other_income',  'Other Income',      'credit', 'ArrowDownLeft', 'green',   true, 900)
on conflict (slug) where is_system do update
  set name = excluded.name,
      type = excluded.type,
      icon = excluded.icon,
      color = excluded.color,
      sort_order = excluded.sort_order;

-- -----------------------------------------------------------------------------
-- transactions (the ledger)
-- -----------------------------------------------------------------------------
create table if not exists public.transactions (
  id                uuid primary key default gen_random_uuid(),
  -- FK to profiles so the family view can embed who logged each entry.
  user_id           uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  household_id      uuid references public.households (id) on delete set null,
  type              public.transaction_type not null,
  amount            numeric(14, 2) not null check (amount > 0),
  currency          char(3) not null default 'USD',
  category_id       uuid not null references public.categories (id) on delete restrict,
  -- Debit counterparty (e.g. "Sam's Club") and optional domain for its logo.
  merchant          text check (char_length(merchant) <= 120),
  merchant_domain   text check (merchant_domain ~ '^[a-z0-9.-]+\.[a-z]{2,}$'),
  -- Credit origin (e.g. "Monthly Salary", "Acme Corp", "Refund").
  source            text check (char_length(source) <= 120),
  payment_method    public.payment_method,
  notes             text check (char_length(notes) <= 1000),
  transaction_date  date not null default current_date,
  created_via       public.entry_method not null default 'manual',
  -- Voice provenance: what the user said and how sure the parser was.
  voice_transcript  text check (char_length(voice_transcript) <= 1000),
  parse_confidence  numeric(3, 2) check (parse_confidence between 0 and 1),
  -- Idempotency key from the client (voice utterance / Siri invocation id) so a
  -- replayed request can't log the same entry twice.
  client_ref        text check (char_length(client_ref) <= 80),
  -- Shared entries in a currency other than the household's: the rate for the
  -- entry's date and the converted amount (set by set_household_amount()).
  fx_rate           numeric(18, 8) check (fx_rate > 0),
  household_amount  numeric(14, 2),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz,

  -- merchant/payment method are debit-only; source is credit-only.
  constraint transactions_debit_fields_chk check (
    type = 'debit' or (merchant is null and merchant_domain is null and payment_method is null)
  ),
  constraint transactions_credit_fields_chk check (type = 'credit' or source is null)
);

-- For projects created before client_ref / multi-currency existed.
alter table public.transactions add column if not exists client_ref text check (char_length(client_ref) <= 80);
alter table public.transactions add column if not exists fx_rate numeric(18, 8) check (fx_rate > 0);
alter table public.transactions add column if not exists household_amount numeric(14, 2);
create unique index if not exists transactions_client_ref_uq
  on public.transactions (user_id, client_ref) where client_ref is not null;

create index if not exists transactions_user_date_idx
  on public.transactions (user_id, transaction_date desc) where deleted_at is null;
create index if not exists transactions_household_date_idx
  on public.transactions (household_id, transaction_date desc)
  where household_id is not null and deleted_at is null;
create index if not exists transactions_category_idx on public.transactions (category_id);

drop trigger if exists transactions_updated_at on public.transactions;
create trigger transactions_updated_at
  before update on public.transactions
  for each row execute function public.set_updated_at();

-- A transaction's category must match its type and be visible to its owner.
create or replace function public.validate_transaction_category()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  c public.categories%rowtype;
begin
  select * into c from public.categories where id = new.category_id;
  if not found then
    raise exception 'Unknown category %', new.category_id using errcode = '23503';
  end if;
  -- Checked first, and without the name: it may be someone else's private category.
  if not c.is_system
     and c.user_id is distinct from new.user_id
     and (c.household_id is null or c.household_id is distinct from new.household_id) then
    raise exception 'That category is not available for this transaction'
      using errcode = '42501';
  end if;
  if c.type <> new.type then
    raise exception 'Category "%" is for % transactions, not %', c.name, c.type, new.type
      using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists transactions_validate_category on public.transactions;
create trigger transactions_validate_category
  before insert or update of category_id, type, household_id on public.transactions
  for each row execute function public.validate_transaction_category();

-- Value shared entries in the household's currency so family totals never mix
-- dollars and euros. The app supplies fx_rate (ECB rate for the entry's date)
-- when the currencies differ; same-currency entries use 1.
create or replace function public.set_household_amount()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  hh_currency char(3);
begin
  if new.household_id is null then
    new.fx_rate := null;
    new.household_amount := null;
    return new;
  end if;

  select h.currency into hh_currency from public.households h where h.id = new.household_id;
  if hh_currency is null or hh_currency = new.currency then
    new.fx_rate := 1;
    new.household_amount := new.amount;
    return new;
  end if;

  if new.fx_rate is null then
    raise exception 'An exchange rate from % to % is needed to share this entry', new.currency, hh_currency
      using errcode = '22023';
  end if;
  new.household_amount := round(new.amount * new.fx_rate, 2);
  return new;
end;
$$;

drop trigger if exists transactions_set_household_amount on public.transactions;
create trigger transactions_set_household_amount
  before insert or update of amount, currency, household_id, fx_rate on public.transactions
  for each row execute function public.set_household_amount();

-- Backfill same-currency shared entries created before this column existed.
update public.transactions t
set fx_rate = 1, household_amount = t.amount
from public.households h
where t.household_id = h.id and t.household_amount is null and t.currency = h.currency;

-- -----------------------------------------------------------------------------
-- monthly_reports (PDF archive metadata)
-- -----------------------------------------------------------------------------
create table if not exists public.monthly_reports (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  household_id      uuid references public.households (id) on delete cascade,
  scope             public.report_scope not null,
  period_start      date not null,
  period_end        date not null,
  is_auto_generated boolean not null default true,
  opening_balance   numeric(14, 2) not null default 0,
  total_credit      numeric(14, 2) not null default 0,
  total_debit       numeric(14, 2) not null default 0,
  closing_balance   numeric(14, 2) not null default 0,
  transaction_count int not null default 0,
  file_name         text not null,
  storage_path      text,
  generated_at      timestamptz not null default now(),
  constraint monthly_reports_period_chk check (period_end >= period_start),
  constraint monthly_reports_scope_chk check (
    (scope = 'personal' and household_id is null)
    or (scope = 'household' and household_id is not null)
  )
);

-- The app opens and deletes statements by this name in its own folder, so it
-- must be a plain file name (never a path). NOT VALID: see profiles_size_chk.
alter table public.monthly_reports drop constraint if exists monthly_reports_file_name_chk;
alter table public.monthly_reports add constraint monthly_reports_file_name_chk
  check (file_name ~ '^[A-Za-z0-9][A-Za-z0-9._-]*$' and char_length(file_name) <= 200) not valid;

-- One auto-generated statement per user, scope and month (custom ranges are unlimited).
create unique index if not exists monthly_reports_auto_uq
  on public.monthly_reports (user_id, scope, coalesce(household_id, '00000000-0000-0000-0000-000000000000'::uuid), period_start)
  where is_auto_generated;
create index if not exists monthly_reports_user_idx
  on public.monthly_reports (user_id, period_start desc);

-- =============================================================================
-- RPCs — household lifecycle (SECURITY DEFINER, validated inside)
-- =============================================================================

-- Create a household, make the caller its owner, and set it active.
create or replace function public.create_household(p_name text, p_currency char(3) default 'USD')
returns public.households
language plpgsql
security definer
set search_path = public
as $$
declare
  h public.households;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  insert into public.households (name, currency, invite_code, created_by)
  values (trim(p_name), upper(p_currency), public.generate_invite_code(), auth.uid())
  returning * into h;

  insert into public.household_members (household_id, user_id, role)
  values (h.id, auth.uid(), 'owner');

  update public.profiles set active_household_id = h.id where id = auth.uid();
  return h;
end;
$$;

-- Join with an invite code (case-insensitive). Non-members cannot read
-- households through RLS, so lookup happens here.
create or replace function public.join_household(p_invite_code text)
returns public.households
language plpgsql
security definer
set search_path = public
as $$
declare
  h public.households;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  select * into h from public.households
  where invite_code = upper(regexp_replace(p_invite_code, '[^A-Za-z0-9]', '', 'g'));

  if not found then
    raise exception 'Invite code not found' using errcode = 'P0002';
  end if;

  insert into public.household_members (household_id, user_id, role)
  values (h.id, auth.uid(), 'member')
  on conflict (household_id, user_id) do nothing;

  update public.profiles set active_household_id = h.id where id = auth.uid();
  return h;
end;
$$;

-- Leave a household. The last owner cannot leave while others remain; if the
-- caller is the only member, the household is deleted.
create or replace function public.leave_household(p_household_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  my_role public.household_role;
  member_count int;
  owner_count int;
begin
  select role into my_role from public.household_members
  where household_id = p_household_id and user_id = auth.uid();
  if not found then
    raise exception 'Not a member of this household' using errcode = '42501';
  end if;

  select count(*), count(*) filter (where role = 'owner')
    into member_count, owner_count
  from public.household_members where household_id = p_household_id;

  if member_count = 1 then
    delete from public.households where id = p_household_id;
  elsif my_role = 'owner' and owner_count = 1 then
    raise exception 'Transfer ownership before leaving' using errcode = 'P0001';
  else
    delete from public.household_members
    where household_id = p_household_id and user_id = auth.uid();
  end if;

  update public.profiles set active_household_id = null
  where id = auth.uid() and active_household_id = p_household_id;
end;
$$;

-- Owner/admin removes a member (cannot remove an owner). The invite code
-- changes too: the removed person has seen it and could walk back in.
--
-- Role checks here use coalesce(…, false): household_role_of() is NULL for
-- someone outside the household, and `NULL not in (…)` is NULL, not true, so
-- a plain `if role not in (…)` would let outsiders through.
create or replace function public.remove_household_member(p_household_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not coalesce(public.household_role_of(p_household_id) in ('owner', 'admin'), false) then
    raise exception 'Only owners and admins can remove members' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'Use leave_household to leave' using errcode = 'P0001';
  end if;

  delete from public.household_members
  where household_id = p_household_id and user_id = p_user_id and role <> 'owner';
  if not found then
    raise exception 'That person can’t be removed' using errcode = 'P0001';
  end if;

  update public.profiles set active_household_id = null
  where id = p_user_id and active_household_id = p_household_id;
  update public.households set invite_code = public.generate_invite_code()
  where id = p_household_id;
end;
$$;

-- Owner changes a member's role (owner can promote another owner to hand over).
create or replace function public.set_household_member_role(
  p_household_id uuid, p_user_id uuid, p_role public.household_role
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.household_role_of(p_household_id) is distinct from 'owner' then
    raise exception 'Only owners can change roles' using errcode = '42501';
  end if;
  if p_role <> 'owner' and not exists (
    select 1 from public.household_members
    where household_id = p_household_id and role = 'owner' and user_id <> p_user_id
  ) then
    raise exception 'A household needs an owner. Make someone else an owner first' using errcode = 'P0001';
  end if;
  update public.household_members set role = p_role
  where household_id = p_household_id and user_id = p_user_id;
end;
$$;

-- Owner/admin rotates the invite code (invalidates old links).
create or replace function public.regenerate_invite_code(p_household_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  new_code text;
begin
  if not coalesce(public.household_role_of(p_household_id) in ('owner', 'admin'), false) then
    raise exception 'Only owners and admins can rotate the invite code' using errcode = '42501';
  end if;
  new_code := public.generate_invite_code();
  update public.households set invite_code = new_code where id = p_household_id;
  return new_code;
end;
$$;

-- =============================================================================
-- RPCs — reporting (SECURITY INVOKER: RLS decides what is summed)
-- =============================================================================

-- Totals for a period. p_household_id NULL → caller's personal ledger
-- (their own rows, shared or not); otherwise → the whole household's rows.
create or replace function public.get_period_summary(
  p_start date,
  p_end date,
  p_household_id uuid default null
)
returns table (
  opening_balance   numeric,
  total_credit      numeric,
  total_debit       numeric,
  net_savings       numeric,
  closing_balance   numeric,
  savings_rate      numeric,
  transaction_count bigint
)
language sql
stable
security invoker
set search_path = public
as $$
  with scoped as (
    -- Family view sums the household-currency amount.
    select t.type, case when p_household_id is null then t.amount else coalesce(t.household_amount, t.amount) end as amount, t.transaction_date
    from public.transactions t
    where t.deleted_at is null
      and (
        (p_household_id is null and t.user_id = auth.uid())
        or (p_household_id is not null and t.household_id = p_household_id)
      )
  ),
  opening as (
    select coalesce(sum(case when type = 'credit' then amount else -amount end), 0) as bal
    from scoped where transaction_date < p_start
  ),
  period as (
    select
      coalesce(sum(amount) filter (where type = 'credit'), 0) as cr,
      coalesce(sum(amount) filter (where type = 'debit'), 0)  as dr,
      count(*) as n
    from scoped where transaction_date between p_start and p_end
  )
  select
    o.bal,
    p.cr,
    p.dr,
    p.cr - p.dr,
    o.bal + p.cr - p.dr,
    case when p.cr > 0 then round(((p.cr - p.dr) / p.cr) * 100, 1) else 0 end,
    p.n
  from opening o cross join period p;
$$;

-- Spend (or income) per category for a period, with share of the total.
create or replace function public.get_category_breakdown(
  p_start date,
  p_end date,
  p_household_id uuid default null,
  p_type public.transaction_type default 'debit'
)
returns table (
  category_id   uuid,
  slug          text,
  name          text,
  icon          text,
  color         text,
  total         numeric,
  percentage    numeric,
  tx_count      bigint
)
language sql
stable
security invoker
set search_path = public
as $$
  with scoped as (
    select t.category_id, case when p_household_id is null then t.amount else coalesce(t.household_amount, t.amount) end as amount
    from public.transactions t
    where t.deleted_at is null
      and t.type = p_type
      and t.transaction_date between p_start and p_end
      and (
        (p_household_id is null and t.user_id = auth.uid())
        or (p_household_id is not null and t.household_id = p_household_id)
      )
  ),
  grand as (select nullif(sum(amount), 0) as g from scoped)
  select
    c.id, c.slug, c.name, c.icon, c.color,
    sum(s.amount) as total,
    round(sum(s.amount) / (select g from grand) * 100, 1) as percentage,
    count(*) as tx_count
  from scoped s
  join public.categories c on c.id = s.category_id
  group by c.id
  order by total desc;
$$;

-- Income vs expense per month for the trailing N months (Analytics trend chart).
create or replace function public.get_monthly_trend(
  p_months int default 6,
  p_household_id uuid default null
)
returns table (month date, total_credit numeric, total_debit numeric)
language sql
stable
security invoker
set search_path = public
as $$
  with months as (
    select generate_series(
      date_trunc('month', current_date) - make_interval(months => least(greatest(p_months, 1), 120) - 1),
      date_trunc('month', current_date),
      interval '1 month'
    )::date as month
  )
  select
    m.month,
    coalesce(sum(case when p_household_id is null then t.amount else coalesce(t.household_amount, t.amount) end) filter (where t.type = 'credit'), 0),
    coalesce(sum(case when p_household_id is null then t.amount else coalesce(t.household_amount, t.amount) end) filter (where t.type = 'debit'), 0)
  from months m
  left join public.transactions t
    on date_trunc('month', t.transaction_date)::date = m.month
   and t.deleted_at is null
   and (
     (p_household_id is null and t.user_id = auth.uid())
     or (p_household_id is not null and t.household_id = p_household_id)
   )
  group by m.month
  order by m.month;
$$;

-- Biggest merchants by spend for a period (Analytics → Top merchants).
create or replace function public.get_top_merchants(
  p_start date,
  p_end date,
  p_household_id uuid default null,
  p_limit int default 5
)
returns table (
  merchant        text,
  merchant_domain text,
  category_slug   text,
  total           numeric,
  tx_count        bigint
)
language sql
stable
security invoker
set search_path = public
as $$
  with scoped as (
    select
      t.merchant,
      t.merchant_domain,
      c.slug,
      case when p_household_id is null then t.amount else coalesce(t.household_amount, t.amount) end as amount,
      -- Group "Sam's Club" and "sams club" together.
      lower(regexp_replace(t.merchant, '[^A-Za-z0-9]', '', 'g')) as merchant_key
    from public.transactions t
    join public.categories c on c.id = t.category_id
    where t.deleted_at is null
      and t.type = 'debit'
      and t.merchant is not null
      and t.transaction_date between p_start and p_end
      and (
        (p_household_id is null and t.user_id = auth.uid())
        or (p_household_id is not null and t.household_id = p_household_id)
      )
  )
  select
    (array_agg(merchant order by amount desc))[1],
    max(merchant_domain),
    mode() within group (order by slug),
    sum(amount),
    count(*)
  from scoped
  where merchant_key <> ''
  group by merchant_key
  order by sum(amount) desc
  limit least(greatest(p_limit, 1), 100);
$$;

-- =============================================================================
-- Row-Level Security
-- =============================================================================
alter table public.profiles          enable row level security;
alter table public.households        enable row level security;
alter table public.household_members enable row level security;
alter table public.categories        enable row level security;
alter table public.transactions      enable row level security;
alter table public.monthly_reports   enable row level security;

-- profiles: see yourself and your family members; edit only yourself.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.shares_household_with(id));

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (
    id = auth.uid()
    and (active_household_id is null or public.is_household_member(active_household_id))
  );

-- households: members read; owner/admin rename; owner deletes.
-- Creation goes through create_household() so the owner row is always written.
drop policy if exists households_select on public.households;
create policy households_select on public.households
  for select to authenticated
  using (public.is_household_member(id));

drop policy if exists households_update on public.households;
create policy households_update on public.households
  for update to authenticated
  using (public.household_role_of(id) in ('owner', 'admin'))
  with check (public.household_role_of(id) in ('owner', 'admin'));

drop policy if exists households_delete on public.households;
create policy households_delete on public.households
  for delete to authenticated
  using (public.household_role_of(id) = 'owner');

-- household_members: members see the roster. Writes go through the RPCs above.
drop policy if exists household_members_select on public.household_members;
create policy household_members_select on public.household_members
  for select to authenticated
  using (public.is_household_member(household_id));

-- categories: system + your own + your households'. Only non-system rows are writable.
drop policy if exists categories_select on public.categories;
create policy categories_select on public.categories
  for select to authenticated
  using (
    is_system
    or user_id = auth.uid()
    or (household_id is not null and public.is_household_member(household_id))
  );

drop policy if exists categories_insert on public.categories;
create policy categories_insert on public.categories
  for insert to authenticated
  with check (
    not is_system
    and (
      (user_id = auth.uid() and household_id is null)
      or (user_id is null and public.is_household_member(household_id))
    )
  );

drop policy if exists categories_update on public.categories;
create policy categories_update on public.categories
  for update to authenticated
  using (
    not is_system
    and (user_id = auth.uid() or public.household_role_of(household_id) in ('owner', 'admin'))
  )
  with check (
    not is_system
    and (
      (user_id = auth.uid() and household_id is null)
      or (user_id is null and public.household_role_of(household_id) in ('owner', 'admin'))
    )
  );

drop policy if exists categories_delete on public.categories;
create policy categories_delete on public.categories
  for delete to authenticated
  using (
    not is_system
    and (user_id = auth.uid() or public.household_role_of(household_id) in ('owner', 'admin'))
  );

-- transactions: read your own + your households'; write only your own, and
-- only share into households you belong to.
drop policy if exists transactions_select on public.transactions;
create policy transactions_select on public.transactions
  for select to authenticated
  using (
    user_id = auth.uid()
    or (household_id is not null and public.is_household_member(household_id))
  );

drop policy if exists transactions_insert on public.transactions;
create policy transactions_insert on public.transactions
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and (household_id is null or public.is_household_member(household_id))
  );

drop policy if exists transactions_update on public.transactions;
create policy transactions_update on public.transactions
  for update to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and (household_id is null or public.is_household_member(household_id))
  );

drop policy if exists transactions_delete on public.transactions;
create policy transactions_delete on public.transactions
  for delete to authenticated
  using (user_id = auth.uid());

-- monthly_reports: read your own + your households'; write only your own.
drop policy if exists monthly_reports_select on public.monthly_reports;
create policy monthly_reports_select on public.monthly_reports
  for select to authenticated
  using (
    user_id = auth.uid()
    or (household_id is not null and public.is_household_member(household_id))
  );

drop policy if exists monthly_reports_insert on public.monthly_reports;
create policy monthly_reports_insert on public.monthly_reports
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and (household_id is null or public.is_household_member(household_id))
  );

drop policy if exists monthly_reports_update on public.monthly_reports;
create policy monthly_reports_update on public.monthly_reports
  for update to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and (household_id is null or public.is_household_member(household_id))
  );

drop policy if exists monthly_reports_delete on public.monthly_reports;
create policy monthly_reports_delete on public.monthly_reports
  for delete to authenticated
  using (user_id = auth.uid());

-- =============================================================================
-- Grants (RPC execution limited to signed-in users)
-- =============================================================================
revoke execute on function public.create_household(text, char)                   from public, anon;
revoke execute on function public.join_household(text)                           from public, anon;
revoke execute on function public.leave_household(uuid)                          from public, anon;
revoke execute on function public.remove_household_member(uuid, uuid)            from public, anon;
revoke execute on function public.set_household_member_role(uuid, uuid, public.household_role) from public, anon;
revoke execute on function public.regenerate_invite_code(uuid)                   from public, anon;
revoke execute on function public.get_period_summary(date, date, uuid)           from public, anon;
revoke execute on function public.get_category_breakdown(date, date, uuid, public.transaction_type) from public, anon;
revoke execute on function public.get_monthly_trend(int, uuid)                   from public, anon;
revoke execute on function public.get_top_merchants(date, date, uuid, int)       from public, anon;

grant execute on function public.create_household(text, char)                    to authenticated;
grant execute on function public.join_household(text)                            to authenticated;
grant execute on function public.leave_household(uuid)                           to authenticated;
grant execute on function public.remove_household_member(uuid, uuid)             to authenticated;
grant execute on function public.set_household_member_role(uuid, uuid, public.household_role) to authenticated;
grant execute on function public.regenerate_invite_code(uuid)                    to authenticated;
grant execute on function public.get_period_summary(date, date, uuid)            to authenticated;
grant execute on function public.get_category_breakdown(date, date, uuid, public.transaction_type) to authenticated;
grant execute on function public.get_monthly_trend(int, uuid)                    to authenticated;
grant execute on function public.get_top_merchants(date, date, uuid, int)        to authenticated;

-- Internal helpers are not part of the public API.
revoke execute on function public.generate_invite_code() from public, anon, authenticated;

-- Used by the RLS policies, which only apply to signed-in users.
revoke execute on function public.is_household_member(uuid)   from public, anon;
revoke execute on function public.household_role_of(uuid)     from public, anon;
revoke execute on function public.shares_household_with(uuid) from public, anon;
grant execute on function public.is_household_member(uuid)    to authenticated;
grant execute on function public.household_role_of(uuid)      to authenticated;
grant execute on function public.shares_household_with(uuid)  to authenticated;

-- RLS decides which rows can be updated; these decide which columns. Email,
-- invite code, creator and currency are only changed by the functions above.
revoke update on public.profiles   from anon, authenticated;
revoke update on public.households from anon, authenticated;
grant update (full_name, avatar_url, currency, country, active_household_id, monthly_report_enabled)
  on public.profiles to authenticated;
grant update (name) on public.households to authenticated;

-- =============================================================================
-- Realtime: push ledger changes to open dashboards
-- =============================================================================
do $$ begin
  alter publication supabase_realtime add table public.transactions;
exception when duplicate_object then null; when undefined_object then null; end $$;

-- =============================================================================
-- Storage: optional cloud copy of generated PDFs (path: <user_id>/<file>.pdf)
-- =============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('reports', 'reports', false, 10485760, array['application/pdf'])
on conflict (id) do nothing;

drop policy if exists reports_read_own on storage.objects;
create policy reports_read_own on storage.objects
  for select to authenticated
  using (bucket_id = 'reports' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists reports_write_own on storage.objects;
create policy reports_write_own on storage.objects
  for insert to authenticated
  with check (bucket_id = 'reports' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists reports_delete_own on storage.objects;
create policy reports_delete_own on storage.objects
  for delete to authenticated
  using (bucket_id = 'reports' and (storage.foldername(name))[1] = auth.uid()::text);
