import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const playwrightPath = process.env.PLAYWRIGHT_CORE_ENTRY;
assert(playwrightPath, 'Set PLAYWRIGHT_CORE_ENTRY to playwright-core index.mjs');
const { chromium } = await import(pathToFileURL(playwrightPath).href);
const files = new Map([
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/inquiry.js', ['inquiry.js', 'text/javascript; charset=utf-8']],
  ['/inquiry.css', ['inquiry.css', 'text/css; charset=utf-8']],
  ['/site-refresh.css', ['site-refresh.css', 'text/css; charset=utf-8']],
  ['/carbon-engineering.css', ['carbon-engineering.css', 'text/css; charset=utf-8']],
  ['/case-stories.css', ['case-stories.css', 'text/css; charset=utf-8']],
]);
const server = createServer(async (req, res) => {
  const target = files.get(req.url);
  if (req.method !== 'GET' || !target) {
    res.writeHead(404).end();
    return;
  }
  try { res.writeHead(200, { 'content-type': target[1] }).end(await readFile(target[0])); }
  catch { res.end(); }
});
await new Promise((resolve, reject) => {
  server.on('error', reject).listen(0, '127.0.0.1', resolve);
});
const origin = 'http://127.0.0.1:' + server.address().port;
const production = 'https://muguang-admin.qazabc0938.workers.dev/api/public/inquiry';
const checkHost = 'challenges.cloudflare.com';
// Official Cloudflare test sitekey, used solely on this loopback page.
const testKey = '1x00000000000000000000AA';
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE || '/usr/bin/google-chrome',
    headless: true,
  });
  const received = [];
  const cfFailures = [];
  const scriptResponses = [];
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce',
  });
  page.on('requestfailed', request => {
    if (new URL(request.url()).hostname === checkHost) {
      cfFailures.push([request.resourceType(), request.failure()?.errorText]);
    }
  });
  page.on('response', response => {
    const url = new URL(response.url());
    if (url.hostname === checkHost && response.request().resourceType() === 'script') {
      let first = response.request();
      while (first.redirectedFrom()) first = first.redirectedFrom();
      const entry = new URL(first.url());
      if (entry.hostname === checkHost && entry.pathname === '/turnstile/v0/api.js') {
        scriptResponses.push(response.status());
      }
    }
  });
  await page.route('**/*', async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin === origin && request.method() === 'GET') return route.continue();
    // All form-related traffic is fulfilled in this test process, not sent to the Worker.
    if (url.href === production + '/config' && request.method() === 'GET') {
      return route.fulfill({ status: 200, json: { enabled: true, sitekey: testKey } });
    }
    if (url.href === production && request.method() === 'POST') {
      received.push(request.postDataJSON());
      return route.fulfill({ status: 200, json: { ok: true } });
    }
    if (url.protocol === 'https:' && url.hostname === checkHost) return route.continue();
    return route.abort();
  });
  await page.goto(origin + '/index.html', { waitUntil: 'domcontentloaded' });
  await page.locator('[data-inquiry-type="carbon"]').click();
  assert.equal(await page.locator('input[name="service"][value="carbon"]').isChecked(), true);
  assert.equal(await page.locator('a[href="tel:+886903395666"]').count(), 2);
  assert.equal(await page.locator('iframe[src*="docs.google.com/forms"]').count(), 0);
  const submit = page.locator('[data-inquiry-submit]');
  const status = page.locator('[data-inquiry-check-status]');
  try {
    await page.waitForFunction(
      () => document.querySelector('[data-inquiry-submit]')?.disabled === false, null, { timeout: 30000 },
    );
  } catch {
    throw new Error(JSON.stringify({
      state: await status.textContent(), turnstileScriptHTTP: scriptResponses, turnstileRequestFailures: cfFailures,
    }));
  }
  // The public loader can redirect to a versioned Cloudflare script URL.
  assert(scriptResponses.some(code => code >= 200 && code < 300),
    'Actual Cloudflare script must load; response chain: ' + JSON.stringify(scriptResponses));
  assert.equal(await status.textContent(), '安全驗證已完成。');
  await page.locator('[name="name"]').fill('【測試】網站站內表單');
  await page.locator('[name="phone"]').fill('0000000000');
  await page.locator('[name="area"]').fill('台中市大里區');
  await page.locator('[name="details"]').fill('測試環境，請勿聯絡');
  await page.locator('[name="budget"]').selectOption('10萬~50萬');
  await submit.click();
  await page.getByText('已收到您的工程諮詢。', { exact: true }).waitFor();
  assert.equal(received.length, 1);
  assert.equal(received[0].service, 'carbon');
  assert.equal(received[0].area, '台中市大里區');
  assert.match(received[0].token, /DUMMY/);
  console.log('Cloudflare SDK test key, phone retention and isolated mobile form submission passed. No live form write.');
} finally {
  if (browser) await browser.close();
  server.close();
}
