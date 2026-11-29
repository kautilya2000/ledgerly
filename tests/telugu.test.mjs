import { test } from 'node:test';
import assert from 'node:assert/strict';

const R = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const { applyResult, fullTranscript, EMPTY_TRANSCRIPT } = await import(`${R}/src/domain/transcript.ts`);
const { containsTelugu, normalizeIndicDigits, cleanTranslation } = await import(`${R}/src/domain/indic.ts`);
const { stripWakePhrase, findWakePhrase, parseVoiceCommand } = await import(`${R}/src/domain/voiceParser.ts`);

const TODAY = new Date(2026, 10, 29);

test('continuous transcript: Android-style segments are joined', () => {
  let s = EMPTY_TRANSCRIPT;
  s = applyResult(s, 'add 50 dollars', false);
  assert.equal(fullTranscript(s), 'add 50 dollars');
  s = applyResult(s, 'add 50 dollars', true);
  s = applyResult(s, 'at Sam', false);
  assert.equal(fullTranscript(s), 'add 50 dollars at Sam');
  s = applyResult(s, "at Sam's Club for fuel", true);
  assert.equal(fullTranscript(s), "add 50 dollars at Sam's Club for fuel");
});

test('continuous transcript: iOS-style cumulative results are not duplicated', () => {
  let s = EMPTY_TRANSCRIPT;
  s = applyResult(s, 'add 50 dollars', true);
  s = applyResult(s, "add 50 dollars at Sam's Club", false);
  assert.equal(fullTranscript(s), "add 50 dollars at Sam's Club");
  s = applyResult(s, "add 50 dollars at Sam's Club for fuel", true);
  assert.equal(fullTranscript(s), "add 50 dollars at Sam's Club for fuel");
  assert.deepEqual(applyResult(s, '   ', false), s, 'empty interim results are ignored');
});

test('Telugu script, digits and translation cleanup', () => {
  assert.equal(containsTelugu('సామ్స్ క్లబ్‌లో 50 డాలర్లు'), true);
  assert.equal(containsTelugu('50 dollars at Costco'), false);
  assert.equal(normalizeIndicDigits('౫౦ డాలర్లు'), '50 డాలర్లు');
  assert.equal(normalizeIndicDigits('५०० रुपये'), '500 रुपये');
  assert.equal(cleanTranslation('“Spent Rs. 500 on petrol”'), 'Spent ₹500 on petrol');
});

test('Telugu wake phrase is recognised and stripped', () => {
  assert.equal(stripWakePhrase('హే జార్విస్, సామ్స్ క్లబ్‌లో 50 డాలర్లు'), 'సామ్స్ క్లబ్‌లో 50 డాలర్లు');
  assert.equal(stripWakePhrase('జార్విస్ 20 డాలర్లు'), '20 డాలర్లు');
  assert.ok(findWakePhrase('అమ్మ హే జార్విస్ 50') > 0);
  assert.equal(findWakePhrase('జార్విస్ మంచి సినిమా'), -1, 'bare name without "hey" is not a wake phrase mid-conversation');
});

// Typical ML Kit English output for Telugu commands.
const translated = [
  ["50 dollars for petrol at Sam's Club", { type: 'debit', amount: 50, category: 'Fuel', merchant: "Sam's Club" }],
  ['Salary of 2700 dollars came from Acme Corp', { type: 'credit', amount: 2700, category: 'Salary', merchant: 'Acme Corp' }],
  ['Spent ₹500 on medicines at Apollo Pharmacy yesterday', { type: 'debit', amount: 500, category: 'Medication', merchant: 'Apollo Pharmacy', date: '2026-11-28' }],
  ['I paid 1200 dollars for the rent', { type: 'debit', amount: 1200, category: 'Rent & Housing' }],
];

for (const [english, expected] of translated) {
  test(`translated command parses: ${english}`, () => {
    const out = parseVoiceCommand(english, TODAY);
    assert.equal(out.ok, true, `no parse: ${out.reason}`);
    for (const [k, v] of Object.entries(expected)) assert.equal(out.intent[k], v, `${k} for "${english}"`);
  });
}

test('cleanTranslation fixes ML Kit slips in spending phrases', () => {
  assert.equal(cleanTranslation('“50 dollars in patrol in Sams Club”'), '50 dollars for petrol at Sams Club');
  const out = parseVoiceCommand(cleanTranslation('50 dollars in patrol in Sams Club'), TODAY);
  assert.equal(out.ok, true);
  assert.equal(out.intent.category, 'Fuel');
  assert.equal(out.intent.merchant, "Sam's Club");
  assert.equal(out.intent.amount, 50);
});
