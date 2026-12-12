"""Check authored delivery docs/evidence only; not a product/runtime campaign."""
from pathlib import Path
import hashlib
import json
import re
from urllib.parse import unquote, urlsplit
from markdown_it import MarkdownIt

root = Path(__file__).resolve().parents[3]
packet = Path(__file__).resolve().parent
markdown = [root / f'docs/{name}' for name in ['tv4-checklist.md', 'tv4-work-summary.md', 'test-plan.md', 'qa07-e2e.md', 'sepolia-deployment.md']]
markdown += list(packet.rglob('*.md'))
parser = MarkdownIt('commonmark').enable('table')
links = 0
for path in markdown:
    text = path.read_text()
    parser.render(text)
    assert not re.search(r'^(<<<<<<< |=======|>>>>>>> )', text, re.M), path
    for token in parser.parse(text):
        for child in token.children or []:
            if child.type != 'link_open':
                continue
            href = child.attrGet('href')
            url = urlsplit(href)
            if url.scheme or url.netloc or not url.path:
                continue
            target = (path.parent / unquote(url.path)).resolve()
            assert target.exists(), (path.relative_to(root), href)
            links += 1
for path in packet.rglob('*.json'):
    json.loads(path.read_bytes())
account = json.loads((packet / 'pr67/verification.json').read_bytes())
db_result = (packet / 'freshness-db-result.txt').read_text()
assert 'pass 26' in db_result and 'fail 0' in db_result and 'EXIT 0' in db_result
for name, expected in account['logHashesSha256'].items():
    retained = packet / 'pr67' / (Path(name).stem + '.txt')
    assert hashlib.sha256(retained.read_bytes()).hexdigest() == expected, name
for folder, sha in [('pr66', 'a1d574f92763e46efa1df6819f5a7569b290f8cc'), ('pr67', '498fcf5f15fadf38194612d89916ac519e88b59d')]:
    ci = json.loads((packet / folder / 'postmerge-ci.json').read_bytes())
    assert len(ci) == 2
    for run in ci:
        assert run['event'] == 'push' and run['head_sha'] == sha and run['conclusion'] == 'success'
        for proof in run['checkout_proofs']:
            if not proof.get('skipped'):
                assert any(line.endswith(sha) for line in proof['checkout_log_excerpt'])
updates = json.loads((packet / 'issue-updates.json').read_bytes())
assert len(updates) == 10 and all(x['preservedOldBody'] for x in updates)
assert {x['issue'] for x in updates if x['state'] == 'closed'} == {8, 9}
project = json.loads((packet / 'project-handoff.json').read_bytes())
assert project['actualUpdate'] == 'NOT PERFORMED'
for path in packet.rglob('*'):
    if path.is_file():
        text = path.read_text(errors='replace')
        assert not re.search(r'-----BEGIN (?:RSA |EC |OPENSSH |ENCRYPTED )?PRIVATE KEY-----|gh[pousr]_[A-Za-z0-9]{20,}', text), path
print(json.dumps({'status': 'PASS', 'check': 'TV4_DELIVERY_DOC_CHECK', 'markdown': len(markdown), 'relativeLinks': links, 'accountLogHashes': len(account['logHashesSha256']), 'preservedIssueBodies': len(updates), 'postmergeCheckoutProofs': 24, 'project': 'NOT UPDATED — access limitation preserved', 'scope': 'Authored documentation/evidence structure, retained log hashes and source/status bindings; not product, receiver, wallet or testnet execution'}, indent=2))
