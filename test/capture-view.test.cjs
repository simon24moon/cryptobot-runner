const { before, after, test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { installAnnouncementHandler, captureChart } = require('../runner/capture-view.cjs');

let browser;
before(async () => {
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL });
});
after(async () => { await browser?.close(); });

async function chartPage(t) {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  t.after(() => page.close());
  page.setDefaultTimeout(3000);
  await page.setContent(`
    <style>
      body { margin: 0; background: black; }
      header { height: 50px; background: #222; }
      button { appearance: none; border: 0; outline: 0; background: white; color: black; }
      canvas { display: block; width: 100vw; height: calc(100vh - 50px); }
      .wn-backdrop, .unknown { position: fixed; inset: 0; background: #000a; }
      .wn-backdrop { display: grid; place-items: center; }
      .wn { padding: 60px; background: white; }
    </style>
    <header><button class="range">1 - 100</button> <button class="offers">Exclusive Offers</button></header>
    <div class="bubble-chart"><canvas width="1000" height="650"></canvas></div>
    <template id="announcement">
      <div class="wn-backdrop"><div class="wn" role="dialog" aria-modal="true" aria-label="What's New">
        <button class="wn-close" aria-label="Close">×</button><h2>Exclusive Offers are here!</h2>
        <button class="offers">View Exclusive Offers</button>
      </div></div>
    </template>
    <script>
      const ctx = document.querySelector('canvas').getContext('2d');
      ctx.fillStyle = '#13b822';
      ctx.fillRect(0, 0, 1000, 650);
      window.clicks = { close: 0, offers: 0, range: 0 };
      window.announce = () => document.body.append(document.getElementById('announcement').content.cloneNode(true));
      document.addEventListener('click', event => {
        if (event.target.matches('.wn-close')) {
          clicks.close++;
          const backdrop = event.target.closest('.wn-backdrop');
          setTimeout(() => backdrop.remove(), 180);
        }
        if (event.target.matches('.offers')) clicks.offers++;
        if (event.target.matches('.range')) clicks.range++;
      });
    </script>
  `);
  await installAnnouncementHandler(page);
  return page;
}

test('dismisses announcements that arrive before a filter click or before capture', async t => {
  const page = await chartPage(t);
  await page.evaluate(() => window.announce());
  await page.locator('.range').click();
  const clear = await page.screenshot();
  await page.evaluate(() => window.announce());
  const image = await captureChart(page);
  assert.ok(image.equals(clear), 'the saved pixels should match the unobstructed viewport');
  assert.deepEqual(await page.evaluate(() => window.clicks), { close: 2, offers: 0, range: 1 });
  assert.ok(await page.locator('header .offers').isVisible());
});

test('rejects an unfamiliar layer covering the chart', async t => {
  const page = await chartPage(t);
  await page.evaluate(() => {
    const layer = document.createElement('div');
    layer.className = 'unknown';
    document.body.append(layer);
  });
  await assert.rejects(() => captureChart(page));
  assert.ok(await page.locator('.unknown').isVisible());
});

test('rejects a frame when an announcement arrives during the screenshot', async t => {
  const page = await chartPage(t);
  const screenshot = page.screenshot.bind(page);
  let shots = 0;
  page.screenshot = async options => {
    shots++;
    await page.evaluate(() => window.announce());
    return screenshot(options);
  };
  await assert.rejects(() => captureChart(page));
  assert.ok(shots > 0, 'the chart was clear at the check preceding the screenshot');
  assert.equal(await page.evaluate(() => window.clicks.offers), 0);
});
