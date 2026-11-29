const chartSelector = '.bubble-chart > canvas';

async function installAnnouncementHandler(page) {
  const backdrop = page.locator('.wn-backdrop').filter({
    has: page.locator('.wn[role="dialog"] button.wn-close'),
  });
  // Playwright also checks the handler before retrying an obstructed filter click.
  await page.addLocatorHandler(backdrop, async () => {
    await backdrop.locator('button.wn-close').click();
  });
}

function chartIsExposed(selector) {
  const canvas = document.querySelector(selector);
  if (!canvas) return false;
  const overlays = document.querySelectorAll('.wn-backdrop, [aria-modal="true"], dialog[open]');
  if (Array.from(overlays).some(el => el.checkVisibility())) return false;

  const rect = canvas.getBoundingClientRect();
  if (rect.width < 500 || rect.height < 200) return false;
  const fractions = [0.15, 0.5, 0.85];
  return fractions.every(x => fractions.every(y =>
    document.elementFromPoint(rect.left + rect.width * x, rect.top + rect.height * y) === canvas
  ));
}

async function captureChart(page) {
  // This actionability check runs the handler even when the selected filter
  // already matches and there was no button click to trigger dismissal.
  await page.locator(chartSelector).hover({ trial: true, timeout: 5000 });
  await page.mouse.move(0, 0);
  if (!await page.evaluate(chartIsExposed, chartSelector)) throw Error('Chart is covered');
  const png = await page.screenshot({ fullPage: false });
  if (!await page.evaluate(chartIsExposed, chartSelector)) throw Error('Chart was covered during capture');
  return png;
}

module.exports = { installAnnouncementHandler, captureChart };
