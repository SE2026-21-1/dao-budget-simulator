"""Independent offline packet review; no receiver actions or accepted source test reruns.
Usage: python3 verify_issue40.py PACKET_CHECKOUT
Requires git objects for the published refs. Registry tarball is read, integrity
checked, never extracted or executed. Does not certify current receiver bytes.
"""
import base64
import hashlib
import io
import json
from pathlib import Path
import platform
import re
import subprocess
import sys
import tarfile
import urllib.request
from datetime import datetime, timezone

root = Path(sys.argv[1]).resolve()
folder = 'docs/evidence/tv3-issue40-final-runtime-readiness-20261128'
p = root / folder
source = '7526e045753707599e98d08d69f1b64380027291'
packet = '8494d721eef7625292214ef38ca800dd2083beff'
previous = 'bf4ccb396c1dcb8ea3f9d5074071db4be73b8634'
def git(*args):
    return subprocess.check_output(['git', '-C', str(root), *args])
def sha(data):
    return hashlib.sha256(data).hexdigest()
def load(name):
    return json.loads((p / name).read_bytes())
def tree(ref):
    result = {}
    for row in git('ls-tree', '-rz', '--full-tree', ref).split(b'\0'):
        if row:
            metadata, path = row.split(b'\t', 1)
            result[path.decode()] = metadata.decode()
    return result
assert git('rev-parse', 'HEAD').decode().strip() == packet
assert git('rev-parse', source + '^{tree}').decode().strip() == '0c2e643f4b73fb72023f9a733973343deb83a40e'
checks = (p / 'SHA256SUMS').read_text().splitlines()
expected = {}
for row in checks:
    digest, name = row.split('  ', 1)
    assert re.fullmatch('[0-9a-f]{64}', digest) and name not in expected
    assert Path(name).name == name and name != 'SHA256SUMS'
    expected[name] = digest
assert set(expected) == {f.name for f in p.iterdir() if f.name != 'SHA256SUMS'}
for name, digest in expected.items():
    assert sha((p / name).read_bytes()) == digest, name
assert sha((p / 'SHA256SUMS').read_bytes()) == 'a6269f3a47e04fe8928011e356dbc980d1d6b892edf5710c1eb013240c8582bf'
json_names = [n for n in expected if n.endswith('.json')]
for name in json_names:
    load(name)
record = load('configuration-candidate.json')
c = record['configuration']
canonical = (json.dumps(c, sort_keys=True, ensure_ascii=True, separators=(',', ':')) + '\n').encode()
configuration_digest = sha(canonical)
assert configuration_digest == record['candidate_sha256'] == 'c06c8f97e9b7105a992b895f537f71bc13140d36b7250a981e7a99d839533a83'
env = ''.join(f'{key}={c["environment"][key]}\n' for key in sorted(c['environment'])).encode()
assert len(c['environment']) == 13
assert sha(env) == c['env_file_sha256'] == 'c934d30191c4b7c9c4b829189f00f1564a2dfe1da9ff6962d0529efa4e538d5b'
assert c['source_sha'] == source
assert c['environment']['VITE_CHAIN_ID'] == '31337'
assert c['environment']['VITE_API_BASE_URL'] == 'http://127.0.0.1:3300'
assert c['environment']['VITE_RPC_URL'] == 'http://127.0.0.1:28545'
for key in ['DEPLOYMENT_ID', 'GOVERNOR_ADDRESS', 'TREASURY_ADDRESS', 'GOV_TOKEN_ADDRESS', 'BUD_TOKEN_ADDRESS', 'TIMELOCK_ADDRESS', 'EXPLORER_URL', 'CHAIN_NAME']:
    assert c['environment']['VITE_' + key] == ''
assert c['operation_window']['utc_start'] == '2026-11-29T02:00:00Z'
assert c['operation_window']['utc_end'] == '2026-11-29T05:00:00Z'
assert c['argv'][0] == '--env-file=' + c['env_file']
assert c['argv'][1] == c['vite']['entrypoint']
assert c['argv'][2] == c['frontend_root']
assert c['argv'][3:] == ['--host', '127.0.0.1', '--port', '5173', '--strictPort']
assert c['working_directory'] == c['checkout']
assert c['environment']['DAO_VITE_CACHE_DIR'] == c['private_paths']['vite_cache']
assert c['protected_resources']['issue42_ports'] == [18545, 13300, 55442]
assert c['protected_resources']['system_postgresql_port'] == 5432
source_files = 0
for name, hashes in c['file_hashes'].items():
    if '/node_modules/' in name:
        continue
    data = git('show', source + ':' + name)
    assert sha(data) == hashes['wsl_sha256'], name
    assert sha(data.replace(b'\n', b'\r\n')) == hashes['windows_sha256'], name
    source_files += 1
pre = load('preregistration.json')
for name, digest in pre['executable_helper_sha256'].items():
    assert sha(git('show', source + ':' + name)) == digest, name
assert pre['approved_source_sha'] == source
assert pre['windows_control_configuration_candidate_sha256'] == configuration_digest
for key in ['runtime_run_id', 'deployment_id', 'deployment_name', 'manifest_sha256', 'transaction_hash', 'windows_control_approved_configuration_sha256']:
    assert pre[key] is None, key
assert pre['authorization_status'] == 'NOT AUTHORIZED'
assert not pre['preflight']['final_fresh_preflight']
assert {x['port'] for x in pre['four_port_allocation']} == {28545, 3300, 55432, 5173}
old, new = tree(previous), tree(packet)
old_evidence = {name: identity for name, identity in old.items() if name.startswith('docs/evidence/')}
assert all(new.get(name) == identity for name, identity in old_evidence.items())
assert all(new.get(name) == identity for name, identity in tree(source).items() if not name.startswith('docs/evidence/'))
assert {name for name in new if name not in old} == {folder + '/' + f.name for f in p.iterdir()}
assert all(new.get(name) == identity for name, identity in old.items())
raw = load('preflight-inventory.json')
assert len(raw['records']) == 12 and raw['final_fresh_preflight'] is False
installs = [r for r in raw['records'] if r['label'].endswith('locked dependency installation')]
assert len(installs) == 2
for r in installs:
    assert r['exit'] == 0
    assert 'ROOT_NPM_CI_EXIT=0' in r['output'] and 'FRONTEND_NPM_CI_EXIT=0' in r['output']
# Read exact locked Vite package without installing or running it.
lock = json.loads(git('show', source + ':frontend/package-lock.json'))
vite = lock['packages']['node_modules/vite']
with urllib.request.urlopen(vite['resolved'], timeout=20) as response:
    archive = response.read()
algorithm, encoded = vite['integrity'].split('-', 1)
assert base64.b64encode(hashlib.new(algorithm, archive).digest()).decode() == encoded
with tarfile.open(fileobj=io.BytesIO(archive), mode='r:gz') as tar:
    for member, field in [('package/bin/vite.js', 'entrypoint_sha256'), ('package/package.json', 'package_metadata_sha256')]:
        data = tar.extractfile(member).read()
        assert sha(data) == c['vite'][field]
    metadata = json.loads(tar.extractfile('package/package.json').read())
    assert metadata['version'] == c['vite']['version'] == vite['version']
# Recursive gitlinks from recorded raw inventories must match pinned Git trees.
pins = {'lib/forge-std': 'f3dae6e6ee381f25eb6a246f7da9b85c91a68219', 'lib/openzeppelin-contracts': 'c64a1edb67b6e3f4a15cca8909c9482ad33a02b0'}
for path, pin in pins.items():
    assert tree(source)[path] == '160000 commit ' + pin
for r in raw['records']:
    if 'checkout' in r['label'].lower() or 'post-install' in r['label'].lower():
        for pin in pins.values():
            assert pin in r['output']
print(json.dumps({'status': 'PASS', 'utc': datetime.now(timezone.utc).isoformat(), 'environment': platform.platform(), 'python': platform.python_version(), 'source': source, 'packet': packet, 'inventory_sha256': sha((p/'SHA256SUMS').read_bytes()), 'payload_checksums': len(checks), 'json_files': len(json_names), 'configuration_sha256': configuration_digest, 'environment_sha256': sha(env), 'lf_crlf_source_pairs': source_files, 'helper_hashes': len(pre['executable_helper_sha256']), 'preserved_historical_evidence_blob_modes': len(old_evidence), 'preserved_previous_tree_entries': len(old), 'raw_records': len(raw['records']), 'historical_npm_native_exits': 4, 'vite_registry_integrity_and_entrypoint': 'MATCH', 'limits': ['receiver bytes/tools/ACLs not revalidated here', 'four npm exits historical TV3 evidence, not fresh installs', 'no receiver transport configured', 'owner final digest acknowledgment/fresh preflight/preregistration/explicit execution grant pending', 'no runtime lifecycle, HTTP, RPC, deploy, seed or source regression rerun']}, indent=2))
