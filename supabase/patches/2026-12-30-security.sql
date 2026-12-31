-- =============================================================================
--  Ledgerly security patch, 2026-12-30
--
--  For projects set up before this date. In Supabase: SQL Editor → New query →
--  paste this whole file → Run. It changes rules only: no entries, people or
--  settings are touched, and it is safe to run twice. (Running the full, current
--  supabase/schema.sql does the same.)
--
--  Main fix: someone outside a household who knew its id (such as a removed
--  member) could rotate its invite code, join, and read the shared entries.
--
--  Supabase may warn about a "destructive operation": that is the `drop policy`
--  and `drop constraint` lines, which are replaced by stricter ones right after.
--
--  The last step prints a check. Every row should say OK, and the list of
--  members should contain only people you know. Then open Ledgerly → Profile →
--  your household and make a new invite code: this patch can't tell whether
--  somebody already has the current one.
-- =============================================================================

begin;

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

alter table public.profiles drop constraint if exists profiles_size_chk;
alter table public.profiles add constraint profiles_size_chk
  check (char_length(full_name) <= 200 and char_length(avatar_url) <= 200000) not valid;

alter table public.monthly_reports drop constraint if exists monthly_reports_file_name_chk;
alter table public.monthly_reports add constraint monthly_reports_file_name_chk
  check (file_name ~ '^[A-Za-z0-9][A-Za-z0-9._-]*$' and char_length(file_name) <= 200) not valid;

drop policy if exists monthly_reports_update on public.monthly_reports;
create policy monthly_reports_update on public.monthly_reports
  for update to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and (household_id is null or public.is_household_member(household_id))
  );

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

commit;

-- Check (read-only).
with fn as (
  select p.proname, p.prosrc, p.oid from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
)
select 'Outsiders cannot rotate the invite code' as "check",
       case when prosrc like '%coalesce(public.household_role_of%' then 'OK' else 'NOT FIXED' end as result
from fn where proname = 'regenerate_invite_code'
union all
select 'Outsiders cannot remove members; removing someone changes the code',
       case when prosrc like '%coalesce(public.household_role_of%' and prosrc like '%generate_invite_code()%' then 'OK' else 'NOT FIXED' end
from fn where proname = 'remove_household_member'
union all
select 'Statements cannot be planted in another household',
       case when with_check like '%is_household_member%' then 'OK' else 'NOT FIXED' end
from pg_policies where schemaname = 'public' and policyname = 'monthly_reports_update'
union all
select 'Email and invite code cannot be edited directly',
       case when has_column_privilege('authenticated', 'public.profiles', 'email', 'update')
              or has_column_privilege('authenticated', 'public.households', 'invite_code', 'update')
            then 'NOT FIXED' else 'OK' end
union all
select 'Row-level security is on for every table',
       case when count(*) filter (where not c.relrowsecurity) = 0 then 'OK'
            else 'OFF for: ' || string_agg(c.relname, ', ') filter (where not c.relrowsecurity) end
from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r'
union all
select 'Existing rows fit the new size limits',
       case when bad = 0 then 'OK' else bad || ' row(s) too long: tell whoever maintains the app' end
from (
  select (select count(*) from public.profiles
          where char_length(full_name) > 200 or char_length(avatar_url) > 200000)
       + (select count(*) from public.monthly_reports
          where file_name !~ '^[A-Za-z0-9][A-Za-z0-9._-]*$' or char_length(file_name) > 200) as bad
) sizes
union all
select * from (
  select 'Member of "' || h.name || '"', coalesce(p.full_name, p.email, 'no name') || ' (' || m.role || ', joined ' || m.joined_at::date || ')'
  from public.household_members m
  join public.households h on h.id = m.household_id
  join public.profiles p on p.id = m.user_id
  order by h.name, m.joined_at
) members
union all
select 'Accounts in this project', count(*)::text from public.profiles;
