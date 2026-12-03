#!/usr/bin/env node
// Owned fixture-only Vite + real Chromium. No wallet, RPC, database or transactions.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

assert.equal(process.argv[2], '--output', 'Usage: node scripts/check_token_amount_browser.mjs --output /new/evidence');
assert.equal(process.argv.length, 4);
const output = resolve(process.argv[3]);
await mkdir(output); // Evidence must never overwrite an earlier run.
const root = fileURLToPath(new URL('../', import.meta.url));
const require = createRequire(new URL('../frontend/package.json', import.meta.url));
const { createServer } = await import(pathToFileURL(require.resolve('vite')).href);
const driver = await import(pathToFileURL(resolve(process.env.QA07_PLAYWRIGHT_MODULE ?? 'node_modules/playwright/index.mjs')).href);
for (const key of Object.keys(process.env)) if (key.startsWith('VITE_')) delete process.env[key];
process.env.VITE_DATA_SOURCE = 'fixture';
const server = await createServer({ root: resolve(root, 'frontend'), envDir: false,
  server: { host: '127.0.0.1', port: 0, strictPort: true } });
const report = { source: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
  scope: 'Local fixture UI, real headless Chromium; browser clipboard readback. Clipboard failure explicitly mocked. No human visual, extension wallet, backend or testnet acceptance.',
  runtime: { node: process.version }, sourceHashes: {}, cases: [], status: 'RUNNING' };
for (const file of ['frontend/src/components/TokenAmount.tsx', 'frontend/src/components/TokenAmount.test.tsx', 'scripts/check_token_amount_browser.mjs'])
  report.sourceHashes[file] = createHash('sha256').update(await readFile(resolve(root, file))).digest('hex');
let browser;
try {
  await server.listen();
  const base = `http://127.0.0.1:${server.httpServer.address().port}`;
  browser = await driver.chromium.launch({ executablePath: process.env.QA07_CHROME_BIN ?? '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
  report.runtime.chromium = browser.version();
  for (const [width, height] of [[390, 844], [1366, 768]]) {
    const context = await browser.newContext({ viewport: { width, height }, permissions: ['clipboard-read', 'clipboard-write'] });
    try {
      const page = await context.newPage();
      await page.goto(base);
      // Treasury reconciliation is asynchronous; do not race the recent table.
      const first = page.locator('.dashboard-treasury-hero__balance .token-amount');
      const next = page.locator('.dashboard-treasury-hero__flows .token-amount').first();
      const dialogs = page.getByRole('dialog');
      const item = { width, height, checks: [] };
      report.cases.push(item);
      await first.hover();
      await dialogs.waitFor();
      assert.equal(await dialogs.locator('.token-amount-popover__value').innerText(), '10.635,124999999999999998 BUD');
      const copy = dialogs.getByRole('button', { name: 'Sao chép', exact: true });
      const rect = await copy.boundingBox();
      const pointer = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
      await copy.click();
      await page.waitForFunction(() => document.querySelector('.token-amount-popover__status')?.textContent === 'Đã sao chép');
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), '10635.124999999999999998');
      item.checks.push('unrounded localized value and browser clipboard canonical readback');
      await page.keyboard.press('Escape');
      await dialogs.waitFor({ state: 'detached' });
      assert.equal(await first.evaluate(e => e === document.activeElement), true);
      const underPointer = await page.evaluate(p => document.elementFromPoint(p.x, p.y)?.closest('.token-amount')?.textContent, pointer);
      assert.equal(underPointer, await next.innerText(), 'Copy must overlap a different adjacent amount trigger');
      // Some headless builds defer boundary hit-testing until the next input.
      // Re-hit-test with exactly the same coordinates: no pointer displacement.
      await page.mouse.move(pointer.x, pointer.y);
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
      assert.equal(await dialogs.count(), 0, 'Escape must not open the newly uncovered adjacent amount');
      item.pointer = pointer;
      item.checks.push('Copy → Escape, focus return, stationary-position hit-test: all dialogs closed');
      await page.screenshot({ path: resolve(output, `escape-${width}.png`) });
      await page.mouse.move(pointer.x + 2, pointer.y);
      await dialogs.waitFor();
      assert.equal(await next.getAttribute('aria-expanded'), 'true');
      item.checks.push('intentional movement reopens adjacent amount');
      await page.keyboard.press('Escape');
      await dialogs.waitFor({ state: 'detached' });
      await page.keyboard.press('Enter'); // Focus remained on first trigger.
      await dialogs.waitFor();
      await page.keyboard.press('Tab');
      assert.equal(await copy.evaluate(e => e === document.activeElement), true);
      await page.keyboard.press('Shift+Tab');
      assert.equal(await first.evaluate(e => e === document.activeElement), true);
      await page.keyboard.press('Tab');
      await page.keyboard.press('Escape');
      await dialogs.waitFor({ state: 'detached' });
      assert.equal(await first.evaluate(e => e === document.activeElement), true);
      await page.keyboard.press('Tab');
      await dialogs.waitFor();
      assert.equal(await next.evaluate(e => e === document.activeElement), true);
      item.checks.push('Enter reopen, Tab to Copy, Shift+Tab return, Escape return, Tab to next trigger');
      await page.locator('h1').click();
      await dialogs.waitFor({ state: 'detached' });
      item.checks.push('outside pointer click dismisses');
      const failure = await context.newPage();
      await failure.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { configurable: true,
        value: { writeText: async () => { throw new DOMException('Test denied', 'NotAllowedError'); } } }));
      await failure.goto(base);
      await failure.locator('.dashboard-treasury-hero__balance .token-amount').hover();
      await failure.getByRole('dialog').getByRole('button', { name: 'Sao chép', exact: true }).click();
      await failure.getByText('Không thể sao chép. Vui lòng thử lại.', { exact: true }).waitFor();
      item.checks.push('mocked clipboard rejection announced without false success');
      await failure.close();
    } finally { await context.close(); }
  }
  const touch = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  try {
    const page = await touch.newPage();
    await page.goto(base);
    const first = page.locator('.dashboard-treasury-hero__balance .token-amount');
    await first.tap();
    await page.getByRole('dialog').waitFor();
    await first.tap();
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    report.touch = 'PASS: intentional tap opens, second tap closes';
  } finally { await touch.close(); }
  report.status = 'PASS';
} catch (error) {
  report.status = 'FAIL';
  report.error = error.stack;
  process.exitCode = 1;
} finally {
  await browser?.close();
  await server.close();
  await writeFile(resolve(output, 'browser.json'), `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
}
