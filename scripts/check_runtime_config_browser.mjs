#!/usr/bin/env node
// VITE_CONTAINER_RUNTIME=1 npm --prefix frontend run build && node scripts/check_runtime_config_browser.mjs
import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../frontend/', import.meta.url));
await access(resolve(root, 'dist/index.html'));
const require = createRequire(new URL('../frontend/package.json', import.meta.url));
const { preview } = await import(pathToFileURL(require.resolve('vite')).href);
const driver = await import(pathToFileURL(resolve(process.env.QA07_PLAYWRIGHT_MODULE ?? 'node_modules/playwright/index.mjs')).href);
const server = await preview({ root, configFile: false, envDir: false,
  preview: { host: '127.0.0.1', port: 0, strictPort: true } });
let browser;
try {
  const base = `http://127.0.0.1:${server.httpServer.address().port}`;
  const proposal = `${base}/proposals/123`;
  const runtime = `${base}/runtime-config.js`;
  browser = await driver.chromium.launch({ executablePath: process.env.QA07_CHROME_BIN ?? '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
  for (const status of [404, 200]) {
    const context = await browser.newContext({ serviceWorkers: 'block' });
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(5000);
      let restored = false;
      const responses = [];
      const unexpected = [];
      page.on('response', response => {
        if (response.url() === runtime) responses.push(response.status());
      });
      await context.route('**/*', route => {
        const request = route.request();
        if (request.url() === runtime) {
          return route.fulfill({ status: restored ? 200 : status, contentType: 'text/javascript',
            body: restored ? 'globalThis.__DAO_PUBLIC_CONFIG__ = Object.freeze({ VITE_DATA_SOURCE: "fixture" });' : '' });
        }
        if (request.method() === 'GET' && (request.url() === proposal || request.url() === `${base}/favicon.png` ||
            request.url().startsWith(`${base}/assets/`))) return route.continue();
        unexpected.push(new URL(request.url()).pathname);
        return route.abort();
      });

      await page.goto(proposal);
      assert.deepEqual(responses, [status]);
      assert.equal(await page.evaluate(() => '__DAO_PUBLIC_CONFIG__' in globalThis), false);
      const alert = page.locator('#root').getByRole('alert');
      const heading = alert.getByRole('heading', { name: 'Không tải được cấu hình ứng dụng', exact: true });
      await heading.waitFor();
      const reload = { name: 'Tải lại trang', exact: true };
      const retry = alert.getByRole('link', reload).or(alert.getByRole('button', reload));
      await retry.waitFor();
      assert.equal(await page.locator('a[href], button, [role="link"], [role="button"], form, input').count(), 1,
        'Reload must be the only action; no wallet or transaction controls');
      assert.equal(await page.getByText('Dữ liệu mô phỏng').count(), 0);
      assert.equal(await page.getByRole('navigation').count(), 0);
      assert.deepEqual(unexpected, []);

      restored = true;
      await retry.click();
      await page.getByRole('note').getByText('Dữ liệu mô phỏng', { exact: true }).waitFor();
      await page.getByRole('heading', { name: 'Không tìm thấy đề xuất', exact: true }).waitFor();
      assert.equal(page.url(), proposal);
      assert.deepEqual(responses, [status, 200]);
      assert.equal(await heading.count(), 0);
      assert.deepEqual(unexpected, []);
      console.log(`PASS /proposals/123 runtime ${status} without config → alert → fixture recovery`);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser?.close();
  await server.close();
}
