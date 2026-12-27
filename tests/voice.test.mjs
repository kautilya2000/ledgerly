import { test } from 'node:test';
import assert from 'node:assert/strict';

const R = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const { parseVoiceCommand, stripWakePhrase, findWakePhrase, extractDate } = await import(`${R}/src/domain/voiceParser.ts`);
const { replaceNumberWords } = await import(`${R}/src/domain/numberWords.ts`);

// Sunday, 29 November 2026 (local time).
const TODAY = new Date(2026, 10, 29);
const parse = (text) => {
  const out = parseVoiceCommand(text, TODAY);
  assert.equal(out.ok, true, `expected a parse for: ${text} (${out.reason})`);
  return out.intent;
};

test('spec example: expense at Sam’s Club for fuel', () => {
  const i = parse("Hey Jarvis, add an expense of $50 from Sam's Club for fuel");
  assert.equal(i.type, 'debit');
  assert.equal(i.amount, 50);
  assert.equal(i.merchant, "Sam's Club");
  assert.equal(i.category, 'Fuel');
  assert.equal(i.date, '2026-11-29');
  assert.ok(i.confidence >= 0.85, `confidence ${i.confidence}`);
});

test('spec example: salary credited from Acme Corp', () => {
  const i = parse('Hey Jarvis, log salary credited of $4,500 from Acme Corp');
  assert.equal(i.type, 'credit');
  assert.equal(i.amount, 4500);
  assert.equal(i.merchant, 'Acme Corp');
  assert.equal(i.category, 'Salary');
  assert.equal(i.paymentMethod, null);
  assert.ok(i.confidence >= 0.85);
});

test('spoken numbers, category from words, payment and date', () => {
  const i = parse('spent twenty bucks on lunch at Chipotle yesterday with cash');
  assert.deepEqual(
    { type: i.type, amount: i.amount, merchant: i.merchant, category: i.category, date: i.date, pay: i.paymentMethod },
    { type: 'debit', amount: 20, merchant: 'Chipotle', category: 'Dining', date: '2026-11-28', pay: 'cash' },
  );
});

test('merchant implies category when none is said', () => {
  const i = parse('paid $18.40 at CVS');
  assert.equal(i.amount, 18.4);
  assert.equal(i.merchant, 'CVS Pharmacy');
  assert.equal(i.category, 'Medication');
});

test('category words are not mistaken for merchants', () => {
  const i = parse('add 50 to groceries');
  assert.equal(i.merchant, null);
  assert.equal(i.category, 'Groceries');
  assert.equal(i.amount, 50);
});

test('rupees, lakh and k suffixes', () => {
  assert.equal(parse('spent ₹500 at Swiggy').amount, 500);
  assert.equal(parse('spent 500 rupees on petrol').category, 'Fuel');
  assert.equal(parse('received two lakh bonus').amount, 200000);
  assert.equal(parse('got paid 4.5k from freelance client').amount, 4500);
  assert.equal(parse('got paid 4.5k from freelance client').type, 'credit');
});

test('refunds are credits', () => {
  const i = parse('Amazon refund of $35');
  assert.equal(i.type, 'credit');
  assert.equal(i.category, 'Other Income');
});

test('day numbers are not amounts', () => {
  const i = parse('paid rent of 1,800 on November 1st');
  assert.equal(i.amount, 1800);
  assert.equal(i.category, 'Rent & Housing');
  assert.equal(i.date, '2026-11-01');
});

test('relative dates', () => {
  assert.equal(extractDate('3 days ago', TODAY).date, '2026-11-26');
  assert.equal(extractDate('last friday', TODAY).date, '2026-11-27');
  assert.equal(extractDate('on sunday', TODAY).date, '2026-11-29');
  assert.equal(extractDate('last sunday', TODAY).date, '2026-11-22');
  assert.equal(extractDate('on the 30th', TODAY).date, '2026-10-30');
  assert.equal(extractDate('december 28', TODAY).date, '2025-12-28');
  assert.equal(extractDate('nothing here', TODAY).explicit, false);
});

test('missing amount is reported, not guessed', () => {
  const out = parseVoiceCommand('add an expense at Costco', TODAY);
  assert.equal(out.ok, false);
  assert.equal(out.reason, 'no-amount');
  assert.equal(out.partial.merchant, 'Costco');
  assert.equal(parseVoiceCommand('hey jarvis', TODAY).reason, 'empty');
});

test('wake phrase handling', () => {
  assert.equal(stripWakePhrase('Hey Jarvis, add $5 coffee'), 'add $5 coffee');
  assert.equal(stripWakePhrase('okay jarvis log 10'), 'log 10');
  assert.equal(findWakePhrase('um hey jarvis spent 5'), 'um hey jarvis '.length);
  assert.equal(findWakePhrase('jarvis is a name'), -1);
});

test('number words', () => {
  assert.equal(replaceNumberWords('four thousand five hundred dollars'), '4500 dollars');
  assert.equal(replaceNumberWords('a hundred and twenty'), '120');
  assert.equal(replaceNumberWords('twelve point five'), '12.5');
  assert.equal(replaceNumberWords('add an expense'), 'add an expense');
  assert.equal(replaceNumberWords('a coffee for 5 k'), 'a coffee for 5000');
});

test('what was bought becomes the description when no store is said', () => {
  const mug = parse('12.60 for coffee mug');
  assert.equal(mug.merchant, 'Coffee Mug');
  assert.equal(mug.notes, null);

  const car = parse('spent 200 for nissan');
  assert.equal(car.merchant, 'Nissan');
  assert.equal(car.category, 'Transport');

  const store = parse('paid 45 for hyvee');
  assert.equal(store.merchant, 'Hy-Vee');
  assert.equal(store.category, 'Groceries');

  // A category name is still a category, not a description.
  const fuel = parse('add 40 for fuel');
  assert.equal(fuel.merchant, null);
  assert.equal(fuel.category, 'Fuel');
});

test('store and item: the store is the merchant, the item a note', () => {
  const i = parse('$5 at Starbucks for a latte');
  assert.equal(i.merchant, 'Starbucks');
  assert.equal(i.notes, 'Latte');
  assert.equal(parse('50 at hy vee').merchant, 'Hy-Vee');
});

test('a name said without "at" or "for" is kept as the description', () => {
  assert.equal(parse("Shorty's $12.60").merchant, "Shorty's");
  assert.equal(parse('12.60 coffee mug').merchant, 'Coffee Mug');
  assert.equal(parse('bought a coffee mug for 12.60').merchant, 'Coffee Mug');
  assert.equal(parse("add 15 shorty's yesterday with cash").merchant, "Shorty's");
  assert.equal(parse('philips 145').merchant, 'Philips');
  const hyvee = parse('45 for hyvee');
  assert.equal(hyvee.merchant, 'Hy-Vee');
  assert.equal(hyvee.notes, null);
  // Amounts alone, category names and leftovers of a sentence are not names.
  for (const said of ['50', 'spent 50', 'add an expense of $50', 'I paid 45 dollars', '50 bucks fuel', 'add 50 to groceries', 'spent 30 on december 3', '5 star hotel 200', 'please remember that the kids had fun and it cost 50']) {
    assert.equal(parse(said).merchant, null, said);
  }
});
