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

test('item named in the description picks its own symbol, keeping the category color', async () => {
  const { itemIconFor } = await import(`${R}/src/domain/itemIcons.ts`);
  assert.equal(itemIconFor('Coffee Mug'), 'Coffee');
  assert.equal(itemIconFor('Pizza night'), 'Pizza');
  assert.equal(itemIconFor('Hy-Vee'), undefined);
  const coffee = resolveCategoryVisual({ type: 'debit', categorySlug: 'dining', merchant: 'Coffee' });
  assert.equal(coffee.Icon, 'Coffee');
  assert.equal(coffee.slug, 'dining');
  // A brand with no keywords takes its usual category when the entry's is generic.
  const nissan = resolveCategoryVisual({ type: 'debit', categorySlug: 'other_expense', merchant: 'Nissan' });
  assert.equal(nissan.slug, 'transport');
});

const { shouldLookUpBrand, brandQueries, pickBrand, brandPart } = await import(`${R}/src/domain/brandLookup.ts`);

test('brand lookup: brand-like descriptions are searched, everyday ones are not', () => {
  for (const name of ['First Watch', 'Gqt Movie', 'Ameren Power Bill', 'Levelup', 'Mediacom']) {
    assert.equal(shouldLookUpBrand(name), true, name);
  }
  for (const name of ['Coffee', 'Coffee Mug', 'Ice Cream', 'Room Rent', 'Grocery', 'Water', 'Dinner', 'Other Expense', 'Ai Course', 'Gas', 'Nov 22- Dec 5', '45', null, '']) {
    assert.equal(shouldLookUpBrand(name), false, String(name));
  }
});

test('brand lookup: searches the full name, then without trailing words, and accepts only an exact brand', () => {
  assert.deepEqual(brandQueries('Ameren Power Bill'), ['ameren power bill', 'ameren']);
  assert.deepEqual(brandQueries('Gqt Movie'), ['gqt movie', 'gqt']);
  assert.equal(brandPart('Nissan Car Emi'), 'nissan');
  const gqt = [
    { name: 'GQ Taiwan', domain: 'gq.com.tw' },
    { name: 'GQT Movies', domain: 'gqtmovies.com' },
  ];
  assert.equal(pickBrand(gqt, ['gqt movie'])?.domain, 'gqtmovies.com');
  assert.equal(pickBrand(gqt, ['gqt']), null);
  assert.equal(pickBrand([{ name: 'Hy-Vee', domain: 'hy-vee.com' }], ['hyvee'])?.domain, 'hy-vee.com');
  assert.equal(pickBrand([{ name: 'Coffee or Die Magazine', domain: 'coffeeordie.com' }], ['coffee']), null);
});

test('item symbols only where they fit the category', () => {
  const firstWatch = resolveCategoryVisual({ type: 'debit', categorySlug: 'dining', merchant: 'First Watch', notes: null });
  assert.equal(firstWatch.Icon, 'Utensils');
  const movie = resolveCategoryVisual({ type: 'debit', categorySlug: 'entertainment', merchant: 'Gqt Movie', notes: null });
  assert.equal(movie.Icon, 'Film');
  const watch = resolveCategoryVisual({ type: 'debit', categorySlug: 'other_expense', merchant: 'Watch', notes: null });
  assert.equal(watch.Icon, 'Watch');
});

test('brand lookup: when companies share a name, only the one whose address is that name counts', () => {
  const levelUp = [{ name: 'LevelUp', domain: 'thelevelup.com' }, { name: 'LevelUp', domain: 'levelup.com' }];
  assert.equal(pickBrand(levelUp, ['levelup'])?.domain, 'levelup.com');
  const shortys = [{ name: 'Shortys', domain: 'shortysapparel.co' }, { name: "Shorty's", domain: 'shortysinc.com' }];
  assert.equal(pickBrand(shortys, ["shorty's"]), null);
  assert.deepEqual(brandQueries('First Watch Breakfast'), ['first watch breakfast', 'first watch']);
  assert.equal(resolveMerchant("Sam's Gas")?.domain, 'samsclub.com');
});
