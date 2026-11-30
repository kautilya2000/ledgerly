import { test } from 'node:test';
import assert from 'node:assert/strict';

const R = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const { detectIndicLanguage, containsIndicScript, normalizeIndicDigits, cleanTranslation } = await import(`${R}/src/domain/indic.ts`);
const { stripWakePhrase, findWakePhrase, parseVoiceCommand } = await import(`${R}/src/domain/voiceParser.ts`);
const { getJarvisLanguage, JARVIS_LANGUAGES } = await import(`${R}/src/constants/jarvisLanguages.ts`);

const TODAY = new Date(2026, 10, 29);

test('Hindi is a Jarvis language with a Hindi recognizer and ML Kit source', () => {
  const hi = getJarvisLanguage('hi');
  assert.equal(hi.code, 'hi');
  assert.equal(hi.speechLocale, 'hi-IN');
  assert.equal(hi.translateFrom, 'hi');
  assert.deepEqual(JARVIS_LANGUAGES.map((l) => l.code), ['en', 'te', 'hi']);
});

test('detectIndicLanguage goes by the script that was heard', () => {
  assert.equal(detectIndicLanguage('सैम्स क्लब में पेट्रोल के लिए 50 डॉलर'), 'hi');
  assert.equal(detectIndicLanguage('సామ్స్ క్లబ్‌లో పెట్రోల్‌కి 50 డాలర్లు'), 'te');
  assert.equal(detectIndicLanguage('50 dollars at Sams Club'), null);
  assert.equal(detectIndicLanguage('Sams Club में 50 dollars'), 'hi');
  assert.equal(containsIndicScript('किराया'), true);
  assert.equal(containsIndicScript('rent'), false);
});

test('Devanagari digits become ASCII', () => {
  assert.equal(normalizeIndicDigits('५० डॉलर'), '50 डॉलर');
});

test('Hindi wake phrase is stripped and found mid-sentence', () => {
  assert.equal(stripWakePhrase('हे जार्विस, सैम्स क्लब में 50 डॉलर'), 'सैम्स क्लब में 50 डॉलर');
  assert.equal(stripWakePhrase('जारविस किराया 1200 डॉलर'), 'किराया 1200 डॉलर');
  const text = 'अच्छा हे जार्विस 50 डॉलर';
  assert.equal(text.slice(findWakePhrase(text)), '50 डॉलर');
});

// Typical ML Kit hi→en output for Hindi spending phrases.
const translated = [
  ['50 dollars for petrol in Sams Club', { type: 'debit', amount: 50, category: 'Fuel', merchant: "Sam's Club" }],
  ['Paid 1200 dollars for rent', { type: 'debit', amount: 1200, category: 'Rent & Housing' }],
  ['Received 2700 dollars salary from Acme Corp', { type: 'credit', amount: 2700, category: 'Salary' }],
];

for (const [english, expected] of translated) {
  test(`translated Hindi command parses: ${english}`, () => {
    const out = parseVoiceCommand(cleanTranslation(english), TODAY);
    assert.equal(out.ok, true, `no parse: ${out.reason}`);
    for (const [k, v] of Object.entries(expected)) assert.equal(out.intent[k], v, `${k} for "${english}"`);
  });
}
