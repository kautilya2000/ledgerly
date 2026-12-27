import { test } from 'node:test';
import assert from 'node:assert/strict';

const R = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const { draftFromIntent, isUndoCommand } = await import(`${R}/src/domain/voiceDraft.ts`);

test('isUndoCommand accepts short undo replies from the car', () => {
  for (const t of ['undo', 'Undo.', 'cancel that', 'delete it', 'remove the last one', ' UNDO! ']) {
    assert.equal(isUndoCommand(t), true, t);
  }
});

test('isUndoCommand ignores real commands that merely mention cancelling', () => {
  for (const t of ['cancel my Netflix 15 dollars', '50 dollars at Sam’s Club', 'remove 20 from savings', '']) {
    assert.equal(isUndoCommand(t), false, t);
  }
});

test('draftFromIntent builds a voice debit with a resolved merchant and category', () => {
  const draft = draftFromIntent(
    { type: 'debit', amount: 50, merchant: 'sams club', category: 'Fuel', date: '2026-11-30', confidence: 0.912, paymentMethod: null, notes: null },
    '50 dollars at Sams Club for fuel',
    false,
    'ref-1',
  );
  assert.equal(draft.type, 'debit');
  assert.equal(draft.amount, 50);
  assert.equal(draft.categorySlug, 'fuel');
  assert.equal(draft.merchant, "Sam's Club");
  assert.equal(draft.source, null);
  assert.equal(draft.createdVia, 'voice');
  assert.equal(draft.parseConfidence, 0.91);
  assert.equal(draft.clientRef, 'ref-1');
  assert.equal(draft.shareWithHousehold, false);
});

test('draftFromIntent puts credit counterparties in source, not merchant', () => {
  const draft = draftFromIntent(
    { type: 'credit', amount: 2700, merchant: 'Acme Corp', category: 'Salary', date: '2026-11-30', confidence: 0.95 },
    'salary 2700 from Acme Corp',
    true,
    'ref-2',
  );
  assert.equal(draft.merchant, null);
  assert.equal(draft.source, 'Acme Corp');
  assert.equal(draft.categorySlug, 'salary');
  assert.equal(draft.shareWithHousehold, true);
});

test('older voice entries show what was said after "for"', async () => {
  const { describeEntry } = await import(`${R}/src/domain/entryDescription.ts`);
  const base = { type: 'debit', merchant: null, source: null, notes: null, created_via: 'voice' };
  assert.equal(describeEntry({ ...base, voice_transcript: 'Hey Jarvis 12.60 for coffee mug' }).counterparty, 'Coffee Mug');
  assert.equal(describeEntry({ ...base, voice_transcript: 'add 40 for fuel' }).counterparty, null);
  assert.equal(describeEntry({ ...base, merchant: 'Hy-Vee', voice_transcript: 'x' }).counterparty, 'Hy-Vee');
  assert.equal(describeEntry({ ...base, created_via: 'manual', voice_transcript: '5 for pizza' }).counterparty, null);
});
