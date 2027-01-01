/**
 * A lost connection has to read as one, whichever library reports it. These go
 * through the real Supabase client, with a `fetch` that fails the way it does
 * on a phone (Node's own failure looks different).
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

const { createClient } = await import('@supabase/supabase-js');
const { AppError, toAppError } = await import('../src/services/errors.ts');

const OFFLINE = 'You appear to be offline. Check your connection and try again.';
const GENERAL = 'Something went wrong. Please try again.';

const client = (fetch) =>
  createClient('https://db.example.test', 'test-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch },
  });
const failing = (error) => client(() => Promise.reject(error));
const answering = (status, body, contentType = 'application/json') =>
  client(async () => new Response(body, { status, headers: { 'content-type': contentType } }));

const FAILURES = {
  // Expo's fetch, which the app uses: a plain Error, not a TypeError.
  'no network on a phone': () => new Error('fetch failed: Unable to resolve host "db.example.test"'),
  'a dropped connection on a phone': () => new Error('fetch failed: unexpected end of stream'),
  'React Native’s own fetch': () => new TypeError('Network request failed'),
  'a browser': () => new TypeError('Failed to fetch'),
};

describe('No connection', () => {
  for (const [name, failure] of Object.entries(FAILURES)) {
    test(`loading or saving data says so (${name})`, async () => {
      const { error } = await failing(failure()).rpc('get_period_summary', {});
      assert.ok(error);
      const shown = toAppError(error);
      assert.equal(shown.message, OFFLINE);
      assert.equal(shown.code, 'network');
    });

    test(`signing in says so, without technical text (${name})`, async () => {
      const { error } = await failing(failure()).auth.signInWithPassword({ email: 'a@example.test', password: 'x' });
      assert.ok(error);
      const shown = toAppError(error);
      assert.equal(shown.message, OFFLINE);
      assert.equal(shown.code, 'network');
    });

    test(`any other request says so (${name})`, () => {
      assert.equal(toAppError(failure()).message, OFFLINE);
    });
  }

  test('it is more useful than a screen’s own fallback', async () => {
    const { error } = await failing(FAILURES['no network on a phone']()).rpc('x', {});
    assert.equal(toAppError(error, 'Couldn’t create the statement. Please try again.').message, OFFLINE);
  });
});

describe('Not a connection problem', () => {
  test('sign-in answered with a server error', async () => {
    const { error } = await answering(503, '{}').auth.signInWithPassword({ email: 'a@example.test', password: 'x' });
    assert.ok(error);
    assert.notEqual(toAppError(error).message, OFFLINE);
  });

  test('the database answered with an error page', async () => {
    const page = '<html><body>502 Bad Gateway: upstream fetch failed</body></html>';
    const { error } = await answering(502, page, 'text/html').rpc('x', {});
    assert.ok(error);
    assert.equal(toAppError(error).message, GENERAL);
  });

  test('our own database messages are kept, whatever they say', async () => {
    const raised = JSON.stringify({
      code: 'P0001',
      message: 'fetch failed is a fine merchant name',
      details: null,
      hint: null,
    });
    const { error } = await answering(400, raised).rpc('x', {});
    assert.equal(toAppError(error).message, 'fetch failed is a fine merchant name');
    const denied = JSON.stringify({ code: '42501', message: 'permission denied', details: null, hint: null });
    const { error: refused } = await answering(403, denied).rpc('x', {});
    assert.equal(toAppError(refused).message, 'You don’t have permission to do that.');
  });

  test('wrong password keeps its own message', async () => {
    const body = JSON.stringify({
      code: 'invalid_credentials',
      error_code: 'invalid_credentials',
      msg: 'Invalid login credentials',
    });
    const { error } = await answering(400, body).auth.signInWithPassword({ email: 'a@example.test', password: 'x' });
    assert.match(toAppError(error).message, /don’t match/);
  });

  test('a mistake in the app that only mentions fetching', () => {
    assert.equal(toAppError(new TypeError("Cannot read property 'fetch' of undefined")).message, GENERAL);
    assert.equal(toAppError(new Error('prefetch failed')).message, GENERAL);
  });

  test('a message we wrote ourselves is left alone', () => {
    const own = new AppError('timeout', 'Saving took too long. Check your connection and try again.');
    assert.equal(toAppError(own), own);
  });

  test('nothing useful thrown at all', () => {
    for (const odd of [null, undefined, 'fetch', 42, {}]) assert.equal(toAppError(odd).message, GENERAL);
  });
});
