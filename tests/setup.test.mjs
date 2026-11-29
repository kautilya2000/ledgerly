import { test } from 'node:test';
import assert from 'node:assert/strict';

const R = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const cfg = await import(`${R}/src/lib/supabaseConfig.ts`);

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (role) => `eyJhbGciOiJIUzI1NiJ9.${b64({ iss: 'supabase', ref: 'abcdefghijklmnopqrst', role })}.c2lnbmF0dXJl`;

test('project URLs are normalised', () => {
  assert.equal(cfg.normalizeSupabaseUrl('abcdefghijklmnopqrst'), 'https://abcdefghijklmnopqrst.supabase.co');
  assert.equal(cfg.normalizeSupabaseUrl(' https://abcd1234efgh5678ijkl.supabase.co/ '), 'https://abcd1234efgh5678ijkl.supabase.co');
  assert.equal(cfg.normalizeSupabaseUrl('abcd1234efgh5678ijkl.supabase.co/rest/v1'), 'https://abcd1234efgh5678ijkl.supabase.co');
  assert.equal(cfg.normalizeSupabaseUrl(''), null);
  assert.equal(cfg.normalizeSupabaseUrl('not a url'), null);
});

test('only anon / publishable keys are accepted; service-role keys are refused', () => {
  assert.equal(cfg.looksLikeAnonKey(jwt('anon')), true);
  assert.equal(cfg.looksLikeAnonKey('sb_publishable_abc123DEF456ghi'), true);
  assert.equal(cfg.looksLikeAnonKey('hello'), false);
  assert.equal(cfg.isServiceRoleKey(jwt('anon')), false);
  assert.equal(cfg.isServiceRoleKey(jwt('service_role')), true);
  assert.equal(cfg.isServiceRoleKey('sb_secret_abcdef123456'), true);
  assert.equal(cfg.looksLikeAnonKey('sb_secret_abcdef123456'), false);
});

test('setup links round-trip and reject secrets', () => {
  const link = cfg.setupLink({ url: 'https://abcdefghijklmnopqrst.supabase.co', anonKey: jwt('anon') });
  assert.match(link, /^ledgerly:\/\/setup\?url=/);
  assert.deepEqual(cfg.parseSetupLink(link), { url: 'https://abcdefghijklmnopqrst.supabase.co', anonKey: jwt('anon') });
  assert.equal(cfg.parseSetupLink(cfg.setupLink({ url: 'https://abcdefghijklmnopqrst.supabase.co', anonKey: jwt('service_role') })), null);
  assert.equal(cfg.parseSetupLink('ledgerly://join/ABCD2345'), null);
  assert.equal(cfg.parseSetupLink('garbage'), null);
});
