#!/usr/bin/env node
// Read-only witness for the demo: records what the public API and website show at every state change. Holds no keys.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const D = import.meta.dirname, OUT = join(D, 'observed'), API = 'https://api.dao-budget-simulator.xyz/api/', SITE = 'https://dao-budget-simulator.xyz';
const CHROME = `${process.env.HOME}/.cache/ms-playwright/chromium-1194/chrome-linux/chrome`;
const scope = { chainId: '11155111', deploymentId: 'be06-11010f2f6806b85d4f761513' };
const packet = JSON.parse(readFileSync(join(D, 'packet.json'))).cases, stop = Date.parse('2026-12-25T21:54:30Z') + 15 * 60000;
const sleep = ms => new Promise(done => setTimeout(done, ms));
const say = text => console.log(`${new Date().toISOString().slice(11, 19)}Z ${text}`);
mkdirSync(OUT, { recursive: true, mode: 0o700 });

async function get(path, extra = {}) {
  const response = await fetch(`${API}${path}?${new URLSearchParams({ ...scope, ...extra })}`, { headers: { origin: SITE }, signal: AbortSignal.timeout(15000) });
  return { status: response.status, body: await response.json() };
}
/** Every endpoint at one pinned block, so the saved picture is one consistent snapshot. */
async function snapshot(label) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const summary = await get('summary'), context = summary.body.context, pin = { asOfBlock: context.asOfBlock, asOfBlockHash: context.asOfBlockHash };
    const rest = {};
    for (const path of ['proposals', 'treasury/transfers', ...Object.values(packet).flatMap(p => [`proposals/${p.proposalId}`, `proposals/${p.proposalId}/votes`])]) rest[path] = await get(path, pin);
    if (Object.values(rest).some(value => value.status === 409)) continue; // publication moved on; take a fresh pin
    writeFileSync(join(OUT, `${label}.json`), `${JSON.stringify({ observedAt: new Date().toISOString(), summary, ...rest }, null, 1)}\n`);
    return context.asOfBlock;
  }
  return null;
}
const shoot = (label, path, size) => new Promise(done => execFile(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', `--window-size=${size}`, '--host-resolver-rules=MAP dao-budget-simulator.xyz 104.21.15.17',
  '--virtual-time-budget=15000', `--screenshot=${join(OUT, `${label}.png`)}`, SITE + path], { timeout: 60000 }, error => done(!error)));

const seen = {}; let recorded = -1;
say('observer ready');
for (;;) {
  try {
    for (const [name, p] of Object.entries(packet)) {
      const { status, body } = await get(`proposals/${p.proposalId}`);
      const state = status === 200 ? `${body.data.state}${body.data.operation?.state === 'Ready' ? '-Ready' : ''}` : null;
      if (state && seen[name] !== state) {
        seen[name] = state; const label = `${name}-${state}`;
        const block = await snapshot(label); say(`${label} at API block ${block}`);
        await shoot(label, `/proposals/${p.proposalId}`, '1366,2200');
        if (/Executed|Defeated/.test(state)) { await shoot(`${label}-treasury`, '/treasury', '1366,1600'); await shoot(`${label}-dashboard`, '/', '1366,1600'); await shoot(`${label}-mobile`, `/proposals/${p.proposalId}`, '390,2600'); }
      }
    }
    const path = join(D, 'journal.json');
    if (existsSync(path)) {
      const journal = JSON.parse(readFileSync(path));
      const confirmed = journal.records.filter(record => record.status === 'CONFIRMED_K2').length;
      if (confirmed !== recorded) { recorded = confirmed; say(`journal ${journal.status}: ${confirmed}/7 confirmed`); }
      if (journal.status === 'STOPPED') { say(`DEMO STOPPED: ${journal.reason}`); process.exit(2); }
      if (journal.status === 'COMPLETE' && seen.TC01 === 'Executed' && seen.TC02 === 'Defeated') {
        while (BigInt((await get('health')).body.context.asOfBlock) < BigInt(journal.final.block)) await sleep(3000);
        say(`DEMO COMPLETE; final API snapshot at block ${await snapshot('final')}`); process.exit(0);
      }
    }
  } catch (error) { say(`observer retry: ${error.message}`); }
  if (Date.now() > stop) { say('DEMO WINDOW OVER'); process.exit(3); }
  await sleep(4000);
}
