/**
 * Runs the real supabase/schema.sql in PGlite (Postgres compiled to WASM) with
 * small stand-ins for Supabase's auth/storage schemas, then exercises the
 * scenario this app is built for: a US member (USD) and a German member (EUR)
 * sharing one household. Checks balances, conversion, RLS privacy and the
 * guard-rails the app relies on.
 */
import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const R = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const SCHEMA = fs.readFileSync(`${R}/supabase/schema.sql`, 'utf8');

const ALEX = '00000000-0000-4000-8000-00000000a1e7'; // USA, USD
const MAX = '00000000-0000-4000-8000-0000000003a7'; // Germany, EUR
const EVE = '00000000-0000-4000-8000-000000000e7e'; // stranger

const SUPABASE_STUBS = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}'::jsonb);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
  create publication supabase_realtime;
`;

// Supabase grants these to API roles by default; RLS then does the filtering.
const SUPABASE_GRANTS = `
  grant usage on schema public, auth to authenticated, anon;
  grant select, insert, update, delete on all tables in schema public to authenticated;
  grant execute on function auth.uid() to authenticated, anon;
`;

let db;

/** Run SQL as a signed-in app user (RLS enforced), like PostgREST does. */
async function as(userId, sql, params = []) {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${userId}', false);`);
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
  }
}

const num = (v) => Number(v);
const categoryId = async (slug) => (await db.query(`select id from categories where slug = $1 and is_system`, [slug])).rows[0].id;

let householdId;
let inviteCode;
const ids = {};

before(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(SUPABASE_STUBS);
  await db.exec(SCHEMA);
  await db.exec(SUPABASE_GRANTS);
  // The schema is meant to be re-run on upgrade: it must be idempotent.
  await db.exec(SCHEMA);

  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values
    ($1, 'alex@example.com', '{"full_name":"Alex Morgan"}'),
    ($2, 'max@example.de', '{"name":"Max Morgan"}'),
    ($3, 'eve@example.com', '{}')`, [ALEX, MAX, EVE]);
});

describe('Supabase schema (PGlite)', () => {
  test('sign-up creates profiles; country and currency are saved', async () => {
    const profiles = (await db.query(`select id, full_name, currency, country from profiles order by email`)).rows;
    assert.equal(profiles.length, 3);
    assert.equal(profiles.find((p) => p.id === ALEX).full_name, 'Alex Morgan');
    assert.equal(profiles.find((p) => p.id === MAX).full_name, 'Max Morgan');
    assert.equal(profiles.find((p) => p.id === ALEX).country, null, 'country is chosen in onboarding');

    await as(ALEX, `update profiles set country = 'US', currency = 'USD' where id = $1`, [ALEX]);
    await as(MAX, `update profiles set country = 'DE', currency = 'EUR' where id = $1`, [MAX]);
    // RLS: nobody can edit someone else's profile.
    const r = await as(MAX, `update profiles set currency = 'JPY' where id = $1`, [ALEX]);
    assert.equal(r.affectedRows, 0);
    assert.equal((await db.query(`select currency from profiles where id = $1`, [ALEX])).rows[0].currency, 'USD');
    await assert.rejects(as(ALEX, `update profiles set country = 'usa' where id = $1`, [ALEX]), /too long|check/i);
    await assert.rejects(as(ALEX, `update profiles set country = 'us' where id = $1`, [ALEX]), /check/i);
  });

  test('16 system categories are seeded once, even after re-running the schema', async () => {
    const { rows } = await db.query(`select count(*)::int n from categories where is_system`);
    assert.equal(rows[0].n, 16);
  });

  test('household: create (USD), invite, join', async () => {
    const created = await as(ALEX, `select * from create_household('The Morgan Family', 'USD')`);
    householdId = created.rows[0].id;
    inviteCode = created.rows[0].invite_code;
    assert.match(inviteCode, /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/);

    await assert.rejects(as(MAX, `select join_household('WRONG123')`), /Invite code not found/);
    await as(MAX, `select join_household($1)`, [inviteCode.toLowerCase().replace(/(.{4})/, '$1-')]);

    const members = (await as(MAX, `select user_id, role from household_members where household_id = $1 order by role`, [householdId])).rows;
    assert.deepEqual(members.map((m) => m.role), ['owner', 'member']);
    assert.equal((await db.query(`select active_household_id from profiles where id = $1`, [MAX])).rows[0].active_household_id, householdId);

    // Strangers can't see the household or its members.
    assert.equal((await as(EVE, `select * from households`)).rows.length, 0);
    assert.equal((await as(EVE, `select * from household_members`)).rows.length, 0);
  });

  test('entries: own currency, converted when shared across currencies', async () => {
    const fuel = await categoryId('fuel');
    const salary = await categoryId('salary');
    const groceries = await categoryId('groceries');
    const insert = `insert into transactions (user_id, type, amount, currency, category_id, merchant, source, household_id, fx_rate, transaction_date, created_via)
                    values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) returning id, household_amount, fx_rate`;

    // Alex (USD): personal fuel, shared salary.
    ids.alexFuel = (await as(ALEX, insert, [ALEX, 'debit', 50, 'USD', fuel, "Sam's Club", null, null, null, '2026-11-03', 'voice'])).rows[0];
    ids.alexSalary = (await as(ALEX, insert, [ALEX, 'credit', 4500, 'USD', salary, null, 'Acme Corp', householdId, null, '2026-11-01', 'manual'])).rows[0];
    assert.equal(num(ids.alexSalary.household_amount), 4500, 'same currency → household amount = amount');
    assert.equal(num(ids.alexSalary.fx_rate), 1);
    assert.equal(ids.alexFuel.household_amount, null, 'personal entries have no household amount');

    // Max (EUR): shared groceries need a EUR→USD rate.
    await assert.rejects(
      as(MAX, insert, [MAX, 'debit', 100, 'EUR', groceries, 'Aldi', null, householdId, null, '2026-11-05', 'manual']),
      /exchange rate from EUR to USD/,
    );
    ids.maxGroceries = (await as(MAX, insert, [MAX, 'debit', 100, 'EUR', groceries, 'Aldi', null, householdId, 1.099, '2026-11-05', 'manual'])).rows[0];
    assert.equal(num(ids.maxGroceries.household_amount), 109.9);
    ids.maxPersonal = (await as(MAX, insert, [MAX, 'debit', 20, 'EUR', fuel, 'Aral', null, null, null, '2026-11-06', 'voice'])).rows[0];

    // Editing the amount re-converts with the stored rate; un-sharing clears it.
    await as(MAX, `update transactions set amount = 200 where id = $1`, [ids.maxGroceries.id]);
    assert.equal(num((await db.query(`select household_amount from transactions where id = $1`, [ids.maxGroceries.id])).rows[0].household_amount), 219.8);
    await as(MAX, `update transactions set amount = 100 where id = $1`, [ids.maxGroceries.id]);
  });

  test('categories must match the entry type', async () => {
    const salary = await categoryId('salary');
    await assert.rejects(
      as(ALEX, `insert into transactions (user_id, type, amount, category_id) values ($1, 'debit', 5, $2)`, [ALEX, salary]),
      /is for credit transactions/,
    );
  });

  test('privacy: personal entries stay private, shared ones are visible, only authors edit', async () => {
    const maxSees = (await as(MAX, `select id from transactions`)).rows.map((r) => r.id);
    assert.ok(maxSees.includes(ids.alexSalary.id), 'shared salary is visible to family');
    assert.ok(!maxSees.includes(ids.alexFuel.id), "Alex's personal fuel is private");
    assert.equal((await as(EVE, `select id from transactions`)).rows.length, 0);

    const edit = await as(MAX, `update transactions set amount = 1 where id = $1`, [ids.alexSalary.id]);
    assert.equal(edit.affectedRows, 0, 'members cannot edit each other’s entries');
    await assert.rejects(
      as(EVE, `insert into transactions (user_id, type, amount, category_id, household_id) values ($1, 'debit', 5, $2, $3)`, [EVE, await categoryId('fuel'), householdId]),
      /row-level security/,
    );
  });

  test('dashboard totals: personal in own currency, family in household currency', async () => {
    const summary = async (user, hh) =>
      (await as(user, `select * from get_period_summary('2026-11-01', '2026-11-30', $1)`, [hh])).rows[0];

    const alex = await summary(ALEX, null);
    assert.equal(num(alex.total_credit), 4500);
    assert.equal(num(alex.total_debit), 50);
    assert.equal(num(alex.closing_balance), 4450);
    assert.equal(num(alex.savings_rate), 98.9);

    const max = await summary(MAX, null);
    assert.equal(num(max.total_debit), 120, 'Max’s personal view: €100 + €20');
    assert.equal(num(max.total_credit), 0);

    const family = await summary(MAX, householdId);
    assert.equal(num(family.total_credit), 4500);
    assert.equal(num(family.total_debit), 109.9, 'family view: €100 counted as $109.90, Alex’s private $50 excluded');
    assert.equal(num(family.net_savings), 4390.1);
    assert.equal(num(family.transaction_count), 2);
    assert.equal(num((await summary(EVE, householdId)).transaction_count), 0, 'outsiders get nothing from the household');
  });

  test('opening balance carries over between months', async () => {
    const dec = (await as(ALEX, `select * from get_period_summary('2026-12-01', '2026-12-31', null)`)).rows[0];
    assert.equal(num(dec.opening_balance), 4450);
    assert.equal(num(dec.closing_balance), 4450);
  });

  test('analytics: category breakdown, trend and top merchants use converted amounts', async () => {
    const breakdown = (await as(ALEX, `select slug, total, percentage from get_category_breakdown('2026-11-01', '2026-11-30', $1, 'debit')`, [householdId])).rows;
    assert.deepEqual(breakdown.map((r) => [r.slug, num(r.total), num(r.percentage)]), [['groceries', 109.9, 100]]);

    const top = (await as(ALEX, `select merchant, total from get_top_merchants('2026-11-01', '2026-11-30', $1, 5)`, [householdId])).rows;
    assert.deepEqual(top.map((r) => [r.merchant, num(r.total)]), [['Aldi', 109.9]]);

    const personalTop = (await as(ALEX, `select merchant, total from get_top_merchants('2026-11-01', '2026-11-30', null, 5)`)).rows;
    assert.deepEqual(personalTop.map((r) => [r.merchant, num(r.total)]), [["Sam's Club", 50]]);
  });

  test('soft-deleted entries drop out of every total', async () => {
    await as(MAX, `update transactions set deleted_at = now() where id = $1`, [ids.maxGroceries.id]);
    const family = (await as(ALEX, `select * from get_period_summary('2026-11-01', '2026-11-30', $1)`, [householdId])).rows[0];
    assert.equal(num(family.total_debit), 0);
    await as(MAX, `update transactions set deleted_at = null where id = $1`, [ids.maxGroceries.id]);
  });

  test('voice replays are idempotent via client_ref', async () => {
    const fuel = await categoryId('fuel');
    const sql = `insert into transactions (user_id, type, amount, category_id, client_ref) values ($1, 'debit', 5, $2, 'siri-123')`;
    await as(ALEX, sql, [ALEX, fuel]);
    await assert.rejects(as(ALEX, sql, [ALEX, fuel]), /duplicate key/);
  });

  test('monthly statements: one automatic statement per user, scope and month', async () => {
    const sql = `insert into monthly_reports (user_id, scope, household_id, period_start, period_end, is_auto_generated, file_name)
                 values ($1, 'household', $2, '2026-11-01', '2026-11-30', true, 'x.pdf')`;
    await as(MAX, sql, [MAX, householdId]);
    await assert.rejects(as(MAX, sql, [MAX, householdId]), /duplicate key/);
    // Alex gets his own copy; custom ranges are unlimited.
    await as(ALEX, sql, [ALEX, householdId]);
    await as(ALEX, sql.replace('true', 'false'), [ALEX, householdId]);
    await as(ALEX, sql.replace('true', 'false'), [ALEX, householdId]);
    assert.equal((await as(EVE, `select * from monthly_reports`)).rows.length, 0);
  });

  test('membership guard-rails', async () => {
    await assert.rejects(as(ALEX, `select leave_household($1)`, [householdId]), /Transfer ownership before leaving/);
    await assert.rejects(as(MAX, `select remove_household_member($1, $2)`, [householdId, ALEX]), /Only owners and admins/);
    await assert.rejects(as(MAX, `select regenerate_invite_code($1)`, [householdId]), /Only owners and admins/);
    const newCode = (await as(ALEX, `select regenerate_invite_code($1) code`, [householdId])).rows[0].code;
    assert.notEqual(newCode, inviteCode);
    await assert.rejects(as(EVE, `select join_household($1)`, [inviteCode]), /Invite code not found/);
    // Leaving keeps shared history for the family.
    await as(MAX, `select leave_household($1)`, [householdId]);
    const family = (await as(ALEX, `select * from get_period_summary('2026-11-01', '2026-11-30', $1)`, [householdId])).rows[0];
    assert.equal(num(family.total_debit), 109.9);
  });

  test('clear expenses: entries shared with a household you left block a plain bulk update', async () => {
    // Max left the household above; his shared entries still point at it, so
    // the update policy's WITH CHECK rejects the whole statement.
    await assert.rejects(
      as(MAX, `update transactions set deleted_at = now() where user_id = $1 and type = 'debit' and deleted_at is null`, [MAX]),
      /row-level security/,
    );
  });

  test('clear expenses: two-step clear (as the app does it) clears everything and undo restores it', async () => {
    const ts = '2026-11-30T12:00:00.000Z';
    const live = `select count(*)::int n from transactions where user_id = $1 and type = 'debit' and deleted_at is null`;
    const credits = `select count(*)::int n from transactions where user_id = $1 and type = 'credit' and deleted_at is null`;
    const before = (await as(MAX, live, [MAX])).rows[0].n;
    const creditsBefore = (await as(MAX, credits, [MAX])).rows[0].n;
    assert.ok(before > 0);
    const memberships = (await as(MAX, `select household_id from household_members where user_id = $1`, [MAX])).rows;
    assert.equal(memberships.length, 0); // he left
    // 1) personal entries + households he's still in (none)
    await as(MAX, `update transactions set deleted_at = $2 where user_id = $1 and type = 'debit' and deleted_at is null and household_id is null`, [MAX, ts]);
    // 2) shared with households he left: unlink while clearing
    await as(MAX, `update transactions set deleted_at = $2, household_id = null where user_id = $1 and type = 'debit' and deleted_at is null and household_id is not null`, [MAX, ts]);
    assert.equal((await as(MAX, live, [MAX])).rows[0].n, 0);
    assert.equal((await as(MAX, credits, [MAX])).rows[0].n, creditsBefore); // income kept
    // Undo by batch timestamp brings them all back.
    const restored = await as(MAX, `update transactions set deleted_at = null where user_id = $1 and deleted_at = $2 returning id`, [MAX, ts]);
    assert.equal(restored.rows.length, before);
    assert.equal((await as(MAX, live, [MAX])).rows[0].n, before);
    // Nobody else can clear Max's entries.
    assert.equal((await as(EVE, `update transactions set deleted_at = $2 where user_id = $1 returning id`, [MAX, ts])).rows.length, 0);
  });

  test('clear expenses: a member still in the household clears personal and shared entries in one step', async () => {
    const ts = '2026-11-30T13:00:00.000Z';
    // Give Alex a shared expense too (the household is in USD, like him).
    await as(
      ALEX,
      `insert into transactions (user_id, type, amount, currency, category_id, merchant, household_id, transaction_date) values ($1, 'debit', 80, 'USD', $2, 'Costco', $3, '2026-11-20')`,
      [ALEX, await categoryId('groceries'), householdId],
    );
    const live = (who) => as(who, `select count(*)::int n from transactions where user_id = $1 and type = 'debit' and deleted_at is null`, [who]);
    const alexBefore = (await live(ALEX)).rows[0].n;
    const maxBefore = (await live(MAX)).rows[0].n;
    const shared = (await as(ALEX, `select count(*)::int n from transactions where user_id = $1 and type = 'debit' and household_id is not null and deleted_at is null`, [ALEX])).rows[0].n;
    assert.ok(alexBefore > 0 && shared > 0);
    const memberships = (await as(ALEX, `select household_id from household_members where user_id = $1`, [ALEX])).rows.map((r) => r.household_id);
    assert.deepEqual(memberships, [householdId]);
    // Step 1 as the app builds it: household_id is null OR in (memberships).
    const first = await as(
      ALEX,
      `update transactions set deleted_at = $2 where user_id = $1 and type = 'debit' and deleted_at is null and (household_id is null or household_id = any($3::uuid[])) returning id`,
      [ALEX, ts, memberships],
    );
    assert.equal(first.rows.length, alexBefore);
    // Step 2 (households he left) finds nothing.
    const second = await as(
      ALEX,
      `update transactions set deleted_at = $2, household_id = null where user_id = $1 and type = 'debit' and deleted_at is null and household_id is not null and household_id <> all($3::uuid[]) returning id`,
      [ALEX, ts, memberships],
    );
    assert.equal(second.rows.length, 0);
    assert.equal((await live(ALEX)).rows[0].n, 0);
    assert.equal((await live(MAX)).rows[0].n, maxBefore); // brother's entries untouched
    await as(ALEX, `update transactions set deleted_at = null where user_id = $1 and deleted_at = $2`, [ALEX, ts]);
    assert.equal((await live(ALEX)).rows[0].n, alexBefore);
  });
});
