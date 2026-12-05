import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const evidenceDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = process.env.F69_REPO_ROOT || path.resolve(evidenceDir, "../../../../");
const host = "127.0.0.1";
const rpcPort = 4319;
const vitePort = 4318;
const frontendRoot = path.join(repoRoot, "frontend");
const htmlPath = path.join(frontendRoot, "f69-route-browser.html");
const harnessPath = path.join(frontendRoot, "f69-route-browser.tsx");
const playwrightModule = process.env.F69_PLAYWRIGHT_MODULE;
const chromiumPath = process.env.F69_CHROMIUM_EXECUTABLE;
if (!playwrightModule || !chromiumPath) throw new Error("Set F69_PLAYWRIGHT_MODULE and F69_CHROMIUM_EXECUTABLE for local Chromium.");
if (await fs.stat(htmlPath).catch(() => null) || await fs.stat(harnessPath).catch(() => null)) {
  throw new Error("Temporary browser harness path already exists; refusing to overwrite it.");
}
await fs.copyFile(path.join(evidenceDir, "route-browser.html"), htmlPath);
await fs.copyFile(path.join(evidenceDir, "route-browser.tsx"), harnessPath);

const { createServer: createViteServer } = await import(pathToFileURL(path.join(frontendRoot, "node_modules/vite/dist/node/index.js")));
const { chromium } = await import(pathToFileURL(playwrightModule));
const account = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const hash = `0x${"ab".repeat(32)}`;
const viewportWidth = Number(process.env.F69_VIEWPORT || "390");
const viewportHeight = viewportWidth === 390 ? 844 : 900;
const startedAt = performance.now();
const rpcCalls = [];
let rpcServer;
let vite;
let browser;

try {
  rpcServer = http.createServer(async (req, res) => {
    if (req.method === "OPTIONS") {
      res.writeHead(204, { "access-control-allow-origin": "*", "access-control-allow-headers": "*" });
      res.end();
      return;
    }
    let body = "";
    for await (const chunk of req) body += chunk;
    const request = JSON.parse(body);
    rpcCalls.push(request.method);
    const result = request.method === "eth_chainId" ? "0x7a69"
      : request.method === "eth_getCode" ? "0x6000"
        : request.method === "eth_call" ? `0x${"0".repeat(64)}`
          : request.method === "eth_blockNumber" ? "0x100"
            : request.method === "eth_getBlockByNumber" ? { number: "0x100", hash: `0x${"11".repeat(32)}`, timestamp: "0x67500000" }
              : request.method === "eth_getTransactionReceipt" ? null
                : request.method === "eth_estimateGas" ? "0x186a0"
                  : request.method === "eth_gasPrice" ? "0x3b9aca00"
                    : request.method === "eth_maxPriorityFeePerGas" ? "0x3b9aca00"
                      : request.method === "net_version" ? "31337" : null;
    res.writeHead(200, { "content-type": "application/json", "access-control-allow-origin": "*" });
    res.end(JSON.stringify({ jsonrpc: "2.0", id: request.id, result }));
  });
  await new Promise((resolve) => rpcServer.listen(rpcPort, host, resolve));

  process.env.VITE_API_BASE_URL = `http://${host}:${rpcPort}/api`;
  process.env.VITE_DEPLOYMENT_ID = "synthetic-browser";
  process.env.VITE_CHAIN_ID = "31337";
  process.env.VITE_CHAIN_NAME = "Synthetic Local";
  process.env.VITE_RPC_URL = `http://${host}:${rpcPort}/rpc`;
  process.env.VITE_GOVERNOR_ADDRESS = "0x1111111111111111111111111111111111111111";
  process.env.VITE_TREASURY_ADDRESS = "0x2222222222222222222222222222222222222222";
  process.env.VITE_GOV_TOKEN_ADDRESS = "0x3333333333333333333333333333333333333333";
  process.env.VITE_BUD_TOKEN_ADDRESS = "0x4444444444444444444444444444444444444444";
  process.env.VITE_TIMELOCK_ADDRESS = "0x5555555555555555555555555555555555555555";
  vite = await createViteServer({
    configFile: path.join(frontendRoot, "vite.config.ts"),
    root: frontendRoot,
    server: { host, port: vitePort, strictPort: true },
  });
  await vite.listen();
  browser = await chromium.launch({ headless: true, executablePath: chromiumPath, args: ["--no-sandbox"] });
  const page = await browser.newPage({ viewport: { width: viewportWidth, height: viewportHeight } });
  await page.addInitScript(({ account, hash }) => {
    let chainCalls = 0;
    let armed = false;
    let releaseChain;
    window.__sent = [];
    window.__armChain = () => { armed = true; };
    window.__releaseChain = () => { releaseChain?.(); };
    window.__chainEntered = false;
    const provider = {
      request: async ({ method, params }) => {
        if (method === "eth_accounts" || method === "eth_requestAccounts") return [account];
        if (method === "eth_chainId") {
          chainCalls++;
          if (armed) {
            window.__chainEntered = true;
            await new Promise((resolve) => { releaseChain = resolve; });
            armed = false;
          }
          return "0x7a69";
        }
        if (method === "eth_sendTransaction") { window.__sent.push(params?.[0] ?? null); return hash; }
        throw new Error(`Synthetic wallet rejected unexpected request ${method}`);
      },
      on() {},
      removeListener() {},
    };
    Object.defineProperty(window, "ethereum", { configurable: false, value: provider });
    window.__walletChainCalls = () => chainCalls;
  }, { account, hash });
  const consoleErrors = [];
  page.on("pageerror", (error) => consoleErrors.push(error.message));
  await page.goto(`http://${host}:${vitePort}/f69-route-browser.html`);
  const delegate = page.getByRole("button", { name: "Kích hoạt quyền biểu quyết" });
  await delegate.waitFor({ state: "visible", timeout: 10000 });
  await page.waitForFunction(() => {
    const button = [...document.querySelectorAll(".governance-delegate button")]
      .find((candidate) => candidate.textContent?.includes("Kích hoạt quyền biểu quyết"));
    return button instanceof HTMLButtonElement && !button.disabled;
  }, null, { timeout: 10000 });
  await page.evaluate(() => window.__armChain());
  await delegate.click();
  await page.waitForFunction(() => window.__chainEntered === true, null, { timeout: 10000 });
  const beforeUnmount = await page.evaluate(() => ({ chainCalls: window.__walletChainCalls(), sends: window.__sent.length }));
  await page.getByRole("link", { name: "Leave Governance" }).click();
  await page.getByRole("heading", { name: "Proposal list" }).waitFor();
  const panelGone = await page.locator(".wallet-panel").count() === 0;
  await page.evaluate(() => window.__releaseChain());
  await page.waitForTimeout(400);
  const afterRelease = await page.evaluate(() => ({ sends: window.__sent.length }));
  const result = {
    viewport: `${viewportWidth}x${viewportHeight}`,
    elapsedMs: Math.round(performance.now() - startedAt),
    scenario: "provider eth_chainId deferred; navigate away after Governance unmount; release preflight",
    walletChainCallsBeforeUnmount: beforeUnmount.chainCalls,
    sendCallsBeforeUnmount: beforeUnmount.sends,
    walletPanelGoneAfterNavigation: panelGone,
    ethSendTransactionCallsAfterRelease: afterRelease.sends,
    syntheticRpcMethodCounts: Object.fromEntries([...new Set(rpcCalls)].map((method) => [method, rpcCalls.filter((item) => item === method).length])),
    consoleErrors,
  };
  console.log(JSON.stringify(result, null, 2));
  if (!panelGone || afterRelease.sends !== 0 || consoleErrors.length) process.exitCode = 1;
  await page.close();
} finally {
  await browser?.close();
  await vite?.close();
  if (rpcServer) await new Promise((resolve) => rpcServer.close(resolve));
  await fs.rm(htmlPath, { force: true });
  await fs.rm(harnessPath, { force: true });
}
