// Offline only. Retain all 72 initial conditions, including first failures.
import { readFileSync } from 'node:fs';
import { campaignProjection, rowsFromTrace } from './sc10-e-timing.mjs';

export function schedules(rows, admit, { mismatch = false, stress = false, fixed = false } = {}) {
  const runs = [];
  for (const rtt of stress ? [162, 211, 'jitter'] : [53, 80, 113]) {
    for (const human of [15000, 20000]) {
      for (let phase = 0; phase < 12000; phase += 1000) {
        const forecast = fixed ? 20000 : mismatch ? 35000 - human : human;
        const run = campaignProjection(rows, rtt, human, phase, stress ? 2000 : 0, admit,
          { forecastHuman: forecast, reviewSlot: fixed ? 20000 : 0 });
        runs.push({ rtt, human, phase, forecast, ...run });
      }
    }
  }
  return runs;
}

function report(runs) {
  const stops = {}, minimum = {}, delta = {};
  let complete = 0, unsigned = 0, signed = 0;
  for (const run of runs) {
    if (!run.result) complete++;
    else {
      const key = `${run.result.row}:${run.result.stop}`;
      stops[key] = (stops[key] ?? 0) + 1;
      if (run.result.signed) signed++;
      else unsigned++;
    }
    for (const decision of run.decisions) {
      delta[decision.row] = Math.max(delta[decision.row] ?? 0, decision.deltaCu);
      for (const [key, margin] of Object.entries(decision.margins)) {
        minimum[key] = Math.min(minimum[key] ?? Infinity, margin);
      }
    }
  }
  const range = key => [Math.min(...runs.map(r => r[key])), Math.max(...runs.map(r => r[key]))];
  return { complete, stops, unsigned, signed, unresolved: signed, minimum, maxDeltaCU: delta,
    peak: range('peak')[1], durationMs: range('elapsed'), beforeQuoteMs: range('wait'), runs };
}

if (import.meta.main) {
  const rows = process.argv[2] ? rowsFromTrace(JSON.parse(readFileSync(process.argv[2]))) :
    JSON.parse(readFileSync(new URL('../../fixtures/sc10-e-10baafa-waves.json', import.meta.url)));
  const envelopes = rows.map(({ row, ...phases }) => ({ row,
    ...Object.fromEntries(Object.entries(phases).map(([name, p]) => [name, { cu: p.cu, localMs: p.local }])),
    load: { cu: 0, proxyMs: 124.8477 }, submit: { cu: 50 }, reservedCU: phases.guard.cu + 50 }));
  console.log(JSON.stringify({ classification: 'OFFLINE_CONDITIONAL_NO_AUTHORITY', envelopes,
    baseline: report(schedules(rows, false)), admitted: report(schedules(rows, true)),
    reactionMismatch: report(schedules(rows, true, { mismatch: true })),
    fixedReview: report(schedules(rows, true, { fixed: true })),
    stress: report(schedules(rows, true, { stress: true })) }));
}
