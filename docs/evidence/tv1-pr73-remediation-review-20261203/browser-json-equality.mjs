import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { scenarioPreset, scenarioInputs } from '/tmp/tv1-pr73-remediation-293eede/frontend/src/data/whatIf.ts';
import { compareScenarios, stringifySimulation } from '/tmp/tv1-pr73-remediation-293eede/simulator/index.ts';

// Actual browser input: order preset, edit A amount, Run, click real download.
const draft = scenarioPreset('order');
draft.proposals[0].amount = '800.123456789012345678';
const { definition, plans } = scenarioInputs(draft);
const expected = JSON.parse(stringifySimulation(compareScenarios(definition, plans)));
const download = new URL('./browser-fractional-comparison.json', import.meta.url);
const actual = JSON.parse(readFileSync(download, 'utf8'));
assert.deepStrictEqual(actual, expected);
assert.equal(actual.variants[0].result.totalDisbursed, '800123456789012345678');
assert.equal(actual.differences[0].totalDisbursedDelta, '-400123456789012345678');
assert.equal(actual.differences[0].finalBalanceDelta, '400123456789012345678');
console.log('PASS complete parsed actual-download JSON equals actual SDK stringifySimulation output');
console.log(JSON.stringify({ bytes: readFileSync(download).length, baseline: actual.baselineName, difference: actual.differences[0] }, null, 2));
