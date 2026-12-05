#!/usr/bin/env python3
"""Offline QA handoff consistency check; never starts product code or services."""
import hashlib
import json
import platform
import re
import subprocess
import sys
import time
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import unquote, urlsplit

START = time.monotonic()
QA = Path(__file__).resolve().parent
ROOT = QA.parents[3]
REPORT = ROOT / 'docs/report/tv4-qa-devops.md'
INVENTORY = QA / 'inventory.md'
RESULT = QA / 'verification.json'
COMMAND = 'python3 docs/evidence/tv4-followup-20261129/qa/verify_docs.py'
checks = []


def require(condition, description):
    if not condition:
        raise AssertionError(description)
    checks.append(description)


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def anchors(path):
    found = set()
    repeats = Counter()
    for line in path.read_text().splitlines():
        if not re.match(r'^#{1,6} ', line):
            continue
        text = re.sub(r'^#{1,6} +', '', line).lower().strip()
        text = re.sub(r'[^\w\- ]', '', text).replace(' ', '-')
        suffix = f'-{repeats[text]}' if repeats[text] else ''
        found.add(text + suffix)
        repeats[text] += 1
    return found


result = {
    'scope': 'Offline documentation/inventory/evidence consistency only; not product tests or a new runtime case',
    'command': COMMAND,
    'environment': {'python': platform.python_version(), 'platform': platform.system(), 'machine': platform.machine(), 'dependencies': 'standard library only'},
    'checkedAtUtc': datetime.now(timezone.utc).isoformat(),
    'status': 'FAIL',
    'exitCode': 1,
    'limits': ['no external URLs fetched', 'no Markdown/browser render', 'no secret/history audit', 'no build/lint/product tests', 'no RPC/API/DB/services/wallet/receiver/testnet', 'parent-provided later GitHub facts recorded, not revalidated by this checker', 'no whole-release acceptance'],
}
try:
    scope = json.loads((QA / 'scope.json').read_text())
    texts = {REPORT: REPORT.read_text(), INVENTORY: INVENTORY.read_text()}
    root_manifest = json.loads((ROOT / 'package.json').read_text())
    frontend_manifest = json.loads((ROOT / 'frontend/package.json').read_text())
    for name in ['typecheck', 'build', 'test:be02', 'test:be03', 'test:be04', 'test:be06', 'test:be07', 'test:be08', 'test:api']:
        require(name in root_manifest['scripts'], f'Root manifest command exists: {name}')
    for name in ['test', 'lint', 'build']:
        require(name in frontend_manifest['scripts'], f'Frontend manifest command exists: {name}')
    require('test' not in root_manifest['scripts'] and 'test:tv4:native' not in root_manifest['scripts'], 'No invented root test/test:tv4:native command')
    current_differences = []
    for relative, expected in scope['sourceSha256AtDirectReview'].items():
        baseline = subprocess.check_output(['git', 'show', f"{scope['directlyReadProductSource']}:{relative}"], cwd=ROOT)
        require(hashlib.sha256(baseline).hexdigest() == expected, f'Pinned reviewed source hash matches: {relative}')
        current = sha(ROOT / relative)
        if current != expected:
            current_differences.append({'path': relative, 'reviewedSha256': expected, 'currentSha256': current, 'scope': 'later parent integration; not relabeled as reviewed baseline'})
    result['sourceHashesChecked'] = len(scope['sourceSha256AtDirectReview'])
    result['currentTreeDifferencesFromPinnedReview'] = current_differences

    links = 0
    deferred = set()
    external = 0
    generated = {RESULT, QA / 'verification.stdout.txt'}
    for document, text in texts.items():
        for target in re.findall(r'\]\(([^)]+)\)', text):
            parts = urlsplit(target)
            if parts.scheme or parts.netloc:
                external += 1
                continue
            destination = (document.parent / unquote(parts.path)).resolve() if parts.path else document
            require(destination.is_relative_to(ROOT), f'Relative link stays inside repo: {document.name} -> {target}')
            if destination in generated:
                deferred.add(destination)
            else:
                require(destination.exists(), f'Relative link exists: {document.name} -> {target}')
            if parts.fragment:
                require(unquote(parts.fragment) in anchors(destination), f'Anchor exists: {document.name} -> {target}')
            links += 1
    result.update(relativeLinksChecked=links, generatedOutputLinks=[str(p.relative_to(ROOT)) for p in sorted(deferred)], externalUrlsNotChecked=external)

    inventory = texts[INVENTORY]
    rows = {}
    for line in inventory.splitlines():
        if line.startswith('| Q'):
            cells = [cell.strip() for cell in line.strip('|').split('|')]
            row_id = cells[0].split(' / ')[0]
            require(row_id not in rows, f'Unique inventory ID: {row_id}')
            rows[row_id] = cells
    expected_q01 = {f'Q01-{i:02d}' for i in range(1, 13)}
    expected_q04 = {f'Q04-TC{i:02d}' for i in range(1, 15)} | {f'Q04-INV{i:02d}' for i in range(1, 5)} | {'Q04-MAP', 'Q04-BOUNDARY', 'Q04-RESET', 'Q04-READ', 'Q04-PERF', 'Q04-FRESH', 'Q04-RECOVER', 'Q04-UI', 'Q04-CLONE-CI-CONFIG', 'Q04-NO-FIXTURE-PROMOTION'}
    actors = ['A', 'B', 'C', 'D', 'funding', 'deployer', 'caller', 'recipient', 'outsider', 'recipient2']
    expected_q05 = {f'Q05-05{x}' for x in 'abcdef'} | {f'Q05-06{x}' for x in 'abcde'} | {f'Q05-06na-{x}' for x in actors} | {f'Q05-07{x}' for x in 'abc'} | {f'Q05-08{x}' for x in 'abcdef'} | {'Q05-09'} | {f'Q05-10{x}' for x in ['h1', 'h2', 'z1', 'z2']} | {f'Q05-14{x}' for x in 'abcde'}
    require(set(rows) == expected_q01 | expected_q04 | expected_q05, 'Exact criterion inventory: QA01=12, QA04=28, QA05=40 grouped rows')
    allowed = {'PASS', 'FAIL', 'SKIP', 'N/A', 'BLOCKED'}
    for row_id in expected_q01:
        require(len(rows[row_id]) == 5 and rows[row_id][2] in allowed, f'QA01 status and columns valid: {row_id}')
    counts = [Counter(), Counter(), Counter()]
    for row_id in expected_q05:
        row = rows[row_id]
        require(len(row) == 6 and set(row[-3:]) <= allowed, f'QA05 receipt/API/UI columns valid: {row_id}')
        for index, status in enumerate(row[-3:]):
            counts[index][status] += 1
        if row_id.startswith('Q05-06na-'):
            require(row[-3:] == ['N/A', 'N/A', 'N/A'], f'Ready(single) stays N/A: {row_id}')
    require(rows['Q05-10z2'][-3:] == ['PASS', 'PASS', 'PASS'], 'New CDC case R/A/U PASS; old R-only source remains separate')
    result['inventory'] = {'QA01Rows': 12, 'QA04Rows': 28, 'QA05GroupedRows': 40, 'totalGroupedRows': len(rows), 'receiptColumns': dict(counts[0]), 'apiColumns': dict(counts[1]), 'uiColumns': dict(counts[2]), 'countsAreNotCampaignTotals': True}
    require(all(token in inventory for token in ['FR01–16', 'BR01–07', 'NFR01–08', 'R0', 'R1', 'R2', 'source', 'H-a', 'H-b', 'Z29']), 'Requirement/reset/source dimensions present; TC14/INV4 rows enumerated individually')
    require(scope['historicalQA05']['disposition'] == {'PASS': 188, 'FAIL': 0, 'SKIP': 0, 'N/A': 10, 'BLOCKED': 0}, 'Historical disposition preserved without adding new case')
    for source in scope['historicalQA05']['sources']:
        require(source in inventory, f'Historical source attribution retained: {source}')
    test_sources = '\n'.join((ROOT / path).read_text() for path in ['tests/unit/BudgetGovernor.t.sol', 'tests/integration/TimelockGovernance.t.sol', 'tests/attacks/GovernanceAttacks.t.sol'])
    names = set(re.findall(r'\btest[A-Z]\w+', inventory))
    for name in sorted(names):
        require(re.search(r'function\s+' + re.escape(name) + r'\s*\(', test_sources) is not None, f'Named clean test exists: {name}')
    result['namedTestsChecked'] = len(names)

    case = json.loads((QA / 'zero-reverse.json').read_text())
    narrow = scope['newNarrowCaseExecutedByParent']
    require(case['sourceCommit'] == narrow['productSource'] == case['manifest']['sourceCommit'], 'Z29 product and manifest source match recorded scope')
    original_tool = subprocess.check_output(['git', 'show', f"{narrow['toolingCommit']}:{narrow['toolingPath']}"], cwd=ROOT)
    require(case['toolingSha256'] == narrow['toolingSha256'] == hashlib.sha256(original_tool).hexdigest(), 'Old Z29 tooling bound to Git004, not evolved runner')
    receipts = case['receipts']
    require(len(receipts) == 10 and len({r['transactionHash'] for r in receipts}) == 10, 'Z29 has ten unique scenario receipts, excluding bootstrap')
    winner = next(r for r in receipts if r['label'] == 'execute P2 first')
    loser = next(r for r in receipts if r['label'] == 'execute P1 already paid')
    require(winner['status'] == '0x1' and loser['status'] == '0x0' and loser['logs'] == [], 'Z29 mined winner1/loser0 and reverted logs0')
    require(case['loserError']['name'] == 'RequestAlreadyPaid' and case['loserError']['requestId'] == '0x' + '0' * 64, 'Z29 loser custom error is RequestAlreadyPaid(ZeroHash)')
    require(case['final']['block'] == narrow['finalH'] == str(int(loser['blockNumber'], 16)) and case['final']['hash'] == narrow['finalHash'] == loser['blockHash'], 'Z29 final H/hash match losing receipt and docs scope')
    require(case['final']['balances'] == {'Treasury': str(8000 * 10**18), 'recipient': '0', 'recipient2': str(2000 * 10**18)}, 'Z29 pinned final BUD balances are 8000/0/2000')
    require(case['final']['paid'] and case['final']['loserState'] == 'Queued/Ready/notDone' and case['final']['winnerState'] == 'Executed/Done', 'Z29 state/operation/paid assertions retained')
    contracts = case['manifest']['contracts']
    transfer_topic = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
    payouts = [log for receipt in receipts for log in receipt['logs'] if log['address'].lower() == contracts['BUD']['address'].lower() and log['topics'][0] == transfer_topic and log['topics'][1][-40:].lower() == contracts['Treasury']['address'][2:].lower()]
    require(len(payouts) == 1 and payouts[0]['topics'][2][-40:].lower() == case['recipient2'][2:].lower() and int(payouts[0]['data'], 16) == 2000 * 10**18, 'Z29 exactly one committed Treasury-to-R2 BUD transfer of2000')
    require(case['cleanup']['exitCode'] == 0 and case['cleanup']['signalCode'] is None, 'Z29 owned Anvil cleanup exit0 recorded')
    log = (QA / 'zero-reverse-check.txt').read_text()
    require('BUILD_EXIT=0' in log and 'ZERO_REVERSE_EXIT=0' in log and narrow['buildCommand'] in log and narrow['runCommand'] in log, 'Z29 exact build/run commands and exits present in original log')
    result['narrowCase'] = {'receipt': 'PASS', 'api': 'SKIP', 'ui': 'SKIP', 'fullAcceptance': 'BLOCKED', 'source': case['sourceCommit'], 'h': case['final']['block'], 'hash': case['final']['hash'], 'rawSha256': sha(QA / 'zero-reverse.json'), 'commandLogSha256': sha(QA / 'zero-reverse-check.txt')}
    result['fileSha256'] = {str(path.relative_to(ROOT)): sha(path) for path in [REPORT, INVENTORY, QA / 'scope.json', Path(__file__).resolve()]}
    completion = json.loads((QA.parent / 'qa-zero-reverse-apiui/summary.json').read_text())
    actual = json.loads((QA.parent / 'qa-zero-reverse-apiui/final-measured/report.json').read_text())
    require(completion['sourceCommit'] == actual['sourceCommit'] == 'cdc4a313392e3694f67bec87d051c46772a733ea', 'New API/UI source is CDC, not old498 or receiver7526')
    require(completion['channels'] == actual['channels'] == {'R': 'PASS', 'A': 'PASS', 'U': 'PASS', 'fullQaAcceptance': 'NOT_CLAIMED'}, 'Actual channels agree without fullQA claim')
    require(completion['final']['hash'] == actual['final']['hash'] == actual['pipeline']['summary']['body']['context']['asOfBlockHash'], 'New raw/API canonical hash agrees')
    for name, expected in completion['toolingHashes'].items():
        require(sha(ROOT / 'scripts' / name) == expected, f'Final executed new tooling hash: {name}')
    interval = actual['pipeline']['noSendInterval']
    require(interval['nonceBefore'] == interval['nonceAfter'] and interval['blockBefore'] == interval['blockAfter'] and interval['observer']['observation']['complete'], 'Native preflight nonce/block/observer retained')
    require(not actual['pipeline']['browserTransactions'] and not actual['pipeline']['browserErrors'], 'No new browser transaction/pageerror')
    packet = QA.parent / 'qa-zero-reverse-apiui'
    for record in (packet / 'SHA256SUMS').read_text().splitlines():
        digest, relative = record.split(None, 1)
        require(sha(packet / relative.strip()) == digest, f'New immutable payload checksum: {relative.strip()}')
    result.update(status='PASS', exitCode=0)
except Exception as error:
    result['error'] = f'{type(error).__name__}: {error}'
result['assertionsPassed'] = len(checks)
result['durationSeconds'] = round(time.monotonic() - START, 6)
RESULT.write_text(json.dumps(result, indent=2, ensure_ascii=False) + '\n')
print(json.dumps(result, indent=2, ensure_ascii=False))
sys.exit(result['exitCode'])
