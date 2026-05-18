// Final E2E journey — picks up from cart through checkout, mobile, a11y
import { chromium } from 'playwright';
import fs from 'fs';

const BASE = 'http://localhost:8080';
const OUT = '/tmp/qe-results';
const consoleErrors = [];
const networkErrors = [];
const networkLog = [];
const findings = [];

function record(severity, area, msg) {
  findings.push({ severity, area, msg });
  console.log(`[${severity}] ${area}: ${msg}`);
}

const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();

page.on('console', m => {
  if (m.type() === 'error') consoleErrors.push({ url: page.url(), text: m.text() });
});
page.on('pageerror', e => consoleErrors.push({ url: page.url(), text: 'PAGEERROR: ' + e.message }));
page.on('requestfailed', r => {
  const u = r.url();
  if (u.includes('/api/analytics.js') || u.includes('/api/track') || u.includes('fonts.gstatic.com')) return;
  networkErrors.push({ url: u, failure: r.failure()?.errorText });
});
page.on('response', async r => {
  if (r.url().includes('cloudfunctions.net')) {
    networkLog.push({ url: r.url(), status: r.status(), method: r.request().method() });
  }
});

async function snap(name) {
  await page.screenshot({ path: `${OUT}/screenshots/${name}.png`, fullPage: true });
}
async function closeDrawer() {
  const drawer = page.locator('[role="dialog"][data-state="open"]');
  if (await drawer.count()) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(400);
  }
}

try {
  // Reset
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });

  // ── Add item ──
  await page.goto(BASE + '/catalog', { waitUntil: 'networkidle' });
  const firstHref = await page.locator('a[href^="/product/"]').first().getAttribute('href');
  await page.goto(BASE + firstHref, { waitUntil: 'networkidle' });
  await page.locator('button:has-text("Add to cart")').first().click();
  await page.waitForTimeout(800);
  await closeDrawer();

  // ── J6: Cart page interactions ──
  console.log('=== J6: Cart page ===');
  await page.goto(BASE + '/cart', { waitUntil: 'networkidle' });
  await closeDrawer();
  await snap('07-cart');

  const qty = page.locator('main input[type="number"]').first();
  await qty.fill('5');
  await page.waitForTimeout(400);
  const v5 = await qty.inputValue();
  console.log(`  qty=5 → ${v5}`);
  if (v5 !== '5') record('HIGH', 'cart', `Qty 5 not accepted (got ${v5})`);

  // Negative qty → should remove item (intended)
  await qty.fill('-1');
  await page.waitForTimeout(500);
  const remainingItems = await page.locator('main button:has-text("Remove")').count();
  console.log(`  after qty=-1, items: ${remainingItems} (expected 0 — neg coerces to 0 → removed)`);
  if (remainingItems !== 0) record('MEDIUM', 'cart', `Negative qty did not remove item (still ${remainingItems})`);
  await snap('08-cart-empty-after-neg');

  // Test zero qty too
  // (item already removed, re-add)
  await page.goto(BASE + firstHref, { waitUntil: 'networkidle' });
  await closeDrawer();
  await page.locator('button:has-text("Add to cart")').first().click();
  await page.waitForTimeout(500);
  await closeDrawer();

  await page.goto(BASE + '/cart', { waitUntil: 'networkidle' });
  await closeDrawer();
  const qty2 = page.locator('main input[type="number"]').first();
  await qty2.fill('0');
  await page.waitForTimeout(500);
  const afterZero = await page.locator('main button:has-text("Remove")').count();
  console.log(`  after qty=0, items: ${afterZero} (expected 0)`);

  // re-add for checkout
  await page.goto(BASE + firstHref, { waitUntil: 'networkidle' });
  await closeDrawer();
  await page.locator('button:has-text("Add to cart")').first().click();
  await page.waitForTimeout(500);
  await closeDrawer();

  // Add second product for variety
  await page.goto(BASE + '/catalog', { waitUntil: 'networkidle' });
  await closeDrawer();
  const secondHref = await page.locator('a[href^="/product/"]').nth(1).getAttribute('href');
  await page.goto(BASE + secondHref, { waitUntil: 'networkidle' });
  await closeDrawer();
  await page.locator('button:has-text("Add to cart")').first().click();
  await page.waitForTimeout(500);
  await closeDrawer();
  await page.goto(BASE + '/cart', { waitUntil: 'networkidle' });
  await closeDrawer();
  const multiItemCount = await page.locator('main button:has-text("Remove")').count();
  console.log(`  multi-product cart items: ${multiItemCount}`);
  await snap('09-cart-2-items');

  // ── J7: Checkout — blank submit ──
  console.log('=== J7: Checkout blank submit ===');
  await page.goto(BASE + '/checkout', { waitUntil: 'networkidle' });
  await closeDrawer();
  await snap('10-checkout-blank');
  const calcBtn = page.locator('main button:has-text("Calculate shipping")');
  await calcBtn.click();
  await page.waitForTimeout(500);
  const blankErrs = await page.locator('main .text-destructive').allInnerTexts();
  console.log(`  blank errors (${blankErrs.length}):`, blankErrs);
  if (blankErrs.length < 4) record('MEDIUM', 'checkout-validation',
    `Only ${blankErrs.length} validation errors shown on blank submit (expected ≥4: email, name, address1, city, stateCode, zip, countryCode)`);
  await snap('11-checkout-blank-errs');

  // ── J8: Invalid email ──
  console.log('=== J8: Checkout invalid email ===');
  await page.locator('#email').fill('not-an-email');
  await page.locator('#name').fill('QE Tester');
  await page.locator('#address1').fill('1600 Amphitheatre Pkwy');
  await page.locator('#city').fill('Mountain View');
  await page.locator('#stateCode').fill('CA');
  await page.locator('#zip').fill('94043');
  await page.locator('#countryCode').fill('US');
  await calcBtn.click();
  await page.waitForTimeout(500);
  const emErrs = await page.locator('main .text-destructive').allInnerTexts();
  console.log(`  invalid-email errors:`, emErrs);
  if (!emErrs.some(e => /email/i.test(e))) record('HIGH', 'checkout-validation', 'Invalid email not flagged');

  // ── J9: Calculate shipping (live API) ──
  console.log('=== J9: Calculate shipping ===');
  await page.locator('#email').fill('qe-test@example.com');
  await calcBtn.click();
  let stripeAttempted = false;
  try {
    await page.waitForSelector('input[name="shippingRate"]', { timeout: 30000 });
    const rateCount = await page.locator('input[name="shippingRate"]').count();
    console.log(`  shipping rates: ${rateCount}`);
    await snap('12-checkout-rates');

    // ── J10: Pay button — intercept Stripe redirect ──
    console.log('=== J10: Pay with Stripe (intercept) ===');
    await page.route('https://checkout.stripe.com/**', r => {
      stripeAttempted = true;
      return r.abort();
    });
    const payBtn = page.locator('main button:has-text("Pay with Stripe")');
    await payBtn.click();
    await page.waitForTimeout(4000);
    const sessionCall = [...networkLog].reverse().find(l => l.url.includes('storeCreateCheckoutSession'));
    console.log(`  createCheckoutSession: ${sessionCall?.method} ${sessionCall?.status}`);
    if (sessionCall?.status !== 200) record('CRITICAL', 'checkout', `createCheckoutSession ${sessionCall?.status}`);
    if (!stripeAttempted) record('MEDIUM', 'checkout', 'No Stripe redirect attempted after checkout');
    await snap('13-checkout-after-pay');
  } catch (e) {
    record('HIGH', 'checkout', `Rates/checkout flow failed: ${e.message.slice(0, 200)}`);
    await snap('12-checkout-rates-failed');
  }

  // ── J11: Order success — bogus session ──
  console.log('=== J11: Order success (bogus session) ===');
  await page.goto(BASE + '/order/success?session_id=cs_test_bogus', { waitUntil: 'networkidle' });
  await closeDrawer();
  await snap('14-order-success-bogus');
  const body = (await page.locator('body').textContent())?.replace(/\s+/g, ' ').slice(0, 300);
  console.log(`  body: ${body}`);

  // ── J12: Order success — no session_id ──
  console.log('=== J12: Order success (no session_id) ===');
  await page.goto(BASE + '/order/success', { waitUntil: 'networkidle' });
  await closeDrawer();
  await snap('15-order-success-no-sid');
  const body2 = (await page.locator('body').textContent())?.replace(/\s+/g, ' ').slice(0, 200);
  console.log(`  body: ${body2}`);

  // ── J13: Order lookup ──
  console.log('=== J13: Order lookup ===');
  await page.goto(BASE + '/order', { waitUntil: 'networkidle' });
  await closeDrawer();
  await snap('16-order-lookup');

  // ── J14: 404 ──
  console.log('=== J14: 404 ===');
  await page.goto(BASE + '/does/not/exist', { waitUntil: 'networkidle' });
  await closeDrawer();
  await snap('17-404');
  const ntfBody = await page.locator('body').textContent();
  if (!/not found|404/i.test(ntfBody || '')) record('LOW', '404', '404 page lacks "not found" text');

  // ── J15: Mobile viewport ──
  console.log('=== J15: Mobile (375x667) ===');
  const mobile = await browser.newContext({ viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true });
  const mp = await mobile.newPage();
  const mErrors = [];
  mp.on('pageerror', e => mErrors.push(e.message));
  await mp.goto(BASE + '/', { waitUntil: 'networkidle' });
  await mp.screenshot({ path: `${OUT}/screenshots/18-mobile-home.png`, fullPage: true });
  const overflow = await mp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  console.log(`  mobile home overflow: ${overflow}px`);
  if (overflow > 0) record('MEDIUM', 'responsive', `Mobile home (375px) has ${overflow}px horizontal overflow`);
  await mp.goto(BASE + '/catalog', { waitUntil: 'networkidle' });
  await mp.screenshot({ path: `${OUT}/screenshots/19-mobile-catalog.png`, fullPage: true });
  const overflow2 = await mp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  console.log(`  mobile catalog overflow: ${overflow2}px`);
  if (overflow2 > 0) record('MEDIUM', 'responsive', `Mobile catalog has ${overflow2}px horizontal overflow`);
  // Mobile checkout
  await mp.goto(BASE + '/checkout', { waitUntil: 'networkidle' });
  await mp.screenshot({ path: `${OUT}/screenshots/20-mobile-checkout.png`, fullPage: true });
  console.log(`  mobile pageerrors: ${mErrors.length}`);
  mErrors.forEach(e => console.log('   ', e));
  await mobile.close();

  // ── J16: Tablet ──
  console.log('=== J16: Tablet (768x1024) ===');
  const tab = await browser.newContext({ viewport: { width: 768, height: 1024 } });
  const tp = await tab.newPage();
  await tp.goto(BASE + '/', { waitUntil: 'networkidle' });
  await tp.screenshot({ path: `${OUT}/screenshots/21-tablet-home.png`, fullPage: true });
  await tab.close();

  // ── J17: SEO ──
  console.log('=== J17: SEO ===');
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  const meta = await page.evaluate(() => {
    const tags = {};
    document.querySelectorAll('meta').forEach(m => {
      const n = m.getAttribute('name') || m.getAttribute('property');
      const c = m.getAttribute('content');
      if (n && c) tags[n] = c;
    });
    return {
      title: document.title,
      desc: tags.description,
      ogTitle: tags['og:title'],
      ogImage: tags['og:image'],
      canonical: document.querySelector('link[rel="canonical"]')?.getAttribute('href'),
      lang: document.documentElement.lang,
      hasViewport: !!tags.viewport
    };
  });
  console.log('  ', meta);
  if (!meta.desc) record('MEDIUM', 'seo', 'No meta description on home');
  if (!meta.ogImage) record('LOW', 'seo', 'No og:image on home');
  if (!meta.lang) record('MEDIUM', 'a11y', 'Missing <html lang> attribute');

} catch (e) {
  record('CRITICAL', 'test-harness', `Test error: ${e.message}`);
  console.error(e);
}

await browser.close();
fs.writeFileSync(`${OUT}/findings3.json`, JSON.stringify({ findings, consoleErrors, networkErrors, networkLog }, null, 2));

console.log('\n=== SUMMARY ===');
console.log(`Console errors: ${consoleErrors.length}`);
consoleErrors.slice(0, 5).forEach(e => console.log(' -', e.text.slice(0, 150)));
console.log(`Failed network (non-dev-only): ${networkErrors.length}`);
networkErrors.forEach(e => console.log(' -', e.url, '|', e.failure));
console.log(`Cloud Function calls: ${networkLog.length}`);
networkLog.forEach(n => console.log(` ${n.method} ${n.status} ${n.url.split('/').pop()}`));
console.log(`\nFindings (${findings.length}):`);
findings.forEach(f => console.log(`  [${f.severity}] ${f.area}: ${f.msg}`));
