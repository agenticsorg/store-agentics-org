// Accessibility audit via axe-core injected into Playwright pages
import { chromium } from 'playwright';
import fs from 'fs';
const axePath = '/tmp/qe-results/node_modules/axe-core/axe.min.js';
const axeSrc = fs.readFileSync(axePath, 'utf8');

const BASE = 'http://localhost:8080';
const pages = [
  { name: 'home', url: '/' },
  { name: 'catalog', url: '/catalog' },
  { name: 'cart-empty', url: '/cart' },
  { name: 'checkout', url: '/checkout', requireCart: true },
  { name: 'order-lookup', url: '/order' },
  { name: 'product-detail', url: 'PRODUCT' },
  { name: '404', url: '/this/page/missing' }
];

const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();

// Find a product id for product detail
await page.goto(BASE + '/catalog', { waitUntil: 'networkidle' });
const firstProductHref = await page.locator('a[href^="/product/"]').first().getAttribute('href');

// Add to cart so /checkout renders
await page.goto(BASE + firstProductHref, { waitUntil: 'networkidle' });
await page.locator('button:has-text("Add to cart")').first().click();
await page.waitForTimeout(500);
await page.keyboard.press('Escape');
await page.waitForTimeout(300);

const results = {};

for (const p of pages) {
  const targetUrl = p.url === 'PRODUCT' ? firstProductHref : p.url;
  console.log(`\n=== axe: ${p.name} (${targetUrl}) ===`);
  await page.goto(BASE + targetUrl, { waitUntil: 'networkidle' });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  await page.evaluate(axeSrc);
  const result = await page.evaluate(async () => {
    // @ts-ignore
    return await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] }
    });
  });
  results[p.name] = {
    url: targetUrl,
    violations: result.violations.map(v => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      helpUrl: v.helpUrl,
      nodes: v.nodes.length,
      sampleSelectors: v.nodes.slice(0, 3).map(n => n.target.join(' / '))
    })),
    incompleteCount: result.incomplete.length,
    passes: result.passes.length
  };
  console.log(`  violations: ${result.violations.length}, passes: ${result.passes.length}, incomplete: ${result.incomplete.length}`);
  result.violations.forEach(v => {
    console.log(`   [${v.impact}] ${v.id} (${v.nodes.length} node${v.nodes.length>1?'s':''}): ${v.help}`);
  });
}

await browser.close();
fs.writeFileSync('/tmp/qe-results/a11y-results.json', JSON.stringify(results, null, 2));
console.log('\n✓ a11y results saved to /tmp/qe-results/a11y-results.json');
