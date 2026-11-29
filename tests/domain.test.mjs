import { test } from 'node:test';
import assert from 'node:assert/strict';
const R = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const { inferCategorySlug, categorySlugFromLabel, resolveCategoryVisual } = await import(`${R}/src/domain/categoryEngine.ts`);
const { resolveMerchant, findKnownMerchant, domainForInsert, extractDomain, faviconUrl, suggestMerchants } = await import(`${R}/src/domain/merchants.ts`);
const { parseAmount, sanitizeAmountText, formatMoney } = await import(`${R}/src/utils/currency.ts`);

test('spec examples: category inference', () => {
  assert.equal(inferCategorySlug('debit', "Sam's Club", 'fuel'), 'fuel');
  assert.equal(inferCategorySlug('debit', "Sam's Club"), 'groceries');
  assert.equal(inferCategorySlug('debit', 'sams club'), 'groceries');
  assert.equal(inferCategorySlug('debit', 'Shell'), 'fuel');
  assert.equal(inferCategorySlug('debit', 'Chevron gas station'), 'fuel');
  assert.equal(inferCategorySlug('debit', 'CVS Pharmacy'), 'medication');
  assert.equal(inferCategorySlug('debit', 'Walgreens'), 'medication');
  assert.equal(inferCategorySlug('debit', 'Walmart pharmacy'), 'medication');
  assert.equal(inferCategorySlug('debit', 'Costco'), 'groceries');
  assert.equal(inferCategorySlug('debit', 'Starbucks'), 'dining');
  assert.equal(inferCategorySlug('debit', 'Uber Eats'), 'dining');
  assert.equal(inferCategorySlug('debit', 'Uber'), 'transport');
  assert.equal(inferCategorySlug('debit', 'gas bill'), 'utilities');
  assert.equal(inferCategorySlug('debit', 'Monthly rent'), 'rent');
  assert.equal(inferCategorySlug('debit', 'dinner bill'), 'dining');
  assert.equal(inferCategorySlug('debit', 'Las Vegas trip'), 'travel'); // "gas" must not match "vegas"
  assert.equal(inferCategorySlug('debit', 'random thing'), null);
});

test('credit inference', () => {
  assert.equal(inferCategorySlug('credit', 'Acme Corp salary'), 'salary');
  assert.equal(inferCategorySlug('credit', 'Upwork client'), 'freelance');
  assert.equal(inferCategorySlug('credit', 'Dividends'), 'investment');
  assert.equal(inferCategorySlug('credit', 'Amazon refund'), 'other_income');
  assert.equal(categorySlugFromLabel('credit', 'Salary'), 'salary');
  assert.equal(categorySlugFromLabel('debit', 'Fuel'), 'fuel');
  assert.equal(categorySlugFromLabel('debit', 'gas'), 'fuel');
  assert.equal(categorySlugFromLabel('debit', 'Medicine'), 'medication');
  assert.equal(categorySlugFromLabel('debit', 'Other Expense'), 'other_expense');
  assert.equal(categorySlugFromLabel('debit', 'Salary'), 'other_expense'); // wrong type → default
});

test('visual resolution', () => {
  const fuel = resolveCategoryVisual({ type: 'debit', categorySlug: 'fuel' });
  assert.equal(fuel.Icon, 'Fuel'); assert.equal(fuel.hue, 'amber');
  const med = resolveCategoryVisual({ type: 'debit', categorySlug: 'medication', merchant: 'CVS' });
  assert.equal(med.Icon, 'Pill'); assert.equal(med.hue, 'emerald');
  const doc = resolveCategoryVisual({ type: 'debit', categorySlug: 'medication', notes: 'doctor visit' });
  assert.equal(doc.Icon, 'HeartPulse');
  const groceries = resolveCategoryVisual({ type: 'debit', categorySlug: 'groceries' });
  assert.equal(groceries.Icon, 'ShoppingCart'); assert.equal(groceries.hue, 'blue');
  assert.equal(resolveCategoryVisual({ type: 'debit', categorySlug: 'dining' }).hue, 'coral');
  assert.equal(resolveCategoryVisual({ type: 'debit', categorySlug: 'utilities' }).Icon, 'Zap');
  assert.equal(resolveCategoryVisual({ type: 'debit', categorySlug: 'rent' }).Icon, 'House');
  const salary = resolveCategoryVisual({ type: 'credit', categorySlug: 'salary' });
  assert.equal(salary.Icon, 'Wallet'); assert.equal(salary.hue, 'green');
  // Generic "Other" falls back to merchant keywords.
  const inferred = resolveCategoryVisual({ type: 'debit', categorySlug: 'other_expense', categoryName: 'Other Expense', merchant: 'Shell' });
  assert.equal(inferred.Icon, 'Fuel'); assert.equal(inferred.label, 'Other Expense');
  // Custom category with its own icon/colour.
  const custom = resolveCategoryVisual({ type: 'debit', categorySlug: 'pets', categoryName: 'Pets', categoryIcon: 'Receipt', categoryColor: 'pink' });
  assert.equal(custom.Icon, 'Receipt'); assert.equal(custom.hue, 'pink');
  assert.equal(resolveCategoryVisual({ type: 'debit' }).Icon, 'CircleDashed');
});

test('merchant resolution and logos', () => {
  assert.deepEqual(resolveMerchant("sams club"), { name: "Sam's Club", domain: 'samsclub.com', category: 'groceries', known: true });
  assert.equal(resolveMerchant("Sam's Club").domain, 'samsclub.com');
  assert.equal(resolveMerchant('uber eats').name, 'Uber Eats');
  assert.equal(resolveMerchant('uber').domain, 'uber.com');
  assert.equal(resolveMerchant('corner bakery').name, 'Corner Bakery');
  assert.equal(resolveMerchant('corner bakery').domain, null);
  assert.equal(resolveMerchant('https://www.acme.com/pay').domain, 'acme.com');
  assert.equal(resolveMerchant(''), null);
  assert.equal(findKnownMerchant('$50 at sams club for gas').name, "Sam's Club");
  assert.equal(extractDomain('irctc.co.in'), 'irctc.co.in');
  assert.equal(domainForInsert('Costco'), 'costco.com');
  assert.equal(domainForInsert('Unknown Shop'), null);
  assert.equal(faviconUrl('samsclub.com'), 'https://www.google.com/s2/favicons?domain=samsclub.com&sz=128');
  assert.ok(suggestMerchants('sam', []).includes("Sam's Club"));
  assert.deepEqual(suggestMerchants('', ['Local Deli'], 2), ['Local Deli', "Sam's Club"]);
});

test('amount parsing and formatting', () => {
  assert.equal(parseAmount('$4,500'), 4500);
  assert.equal(parseAmount('50'), 50);
  assert.equal(parseAmount('12,50'), 12.5);
  assert.equal(parseAmount('4.500,50'), 4500.5);
  assert.equal(parseAmount('1.2k'), 1200);
  assert.equal(parseAmount('₹ 250'), 250);
  assert.equal(parseAmount('0'), null);
  assert.equal(parseAmount('abc'), null);
  assert.equal(sanitizeAmountText('1,234.567'), '1234.56');
  assert.equal(sanitizeAmountText('12,5'), '12.5');
  assert.equal(sanitizeAmountText('007'), '7');
  assert.equal(sanitizeAmountText('.5'), '0.5');
  assert.equal(sanitizeAmountText('1.2.3'), '1.23');
  assert.equal(formatMoney(50, { currency: 'USD', sign: 'debit' }), '−$50.00');
  assert.equal(formatMoney(4500, { currency: 'USD', sign: 'credit' }), '+$4,500.00');
  assert.equal(formatMoney(-12.5, { currency: 'USD' }), '−$12.50');
});
