# PHASE G/H — current source-ready audit

## Result and merge gates

No newly proven source defect; no repository edit, commit, push, review, merge, runtime access or test campaign. Reviewed source HEADs remain unchanged. New detached worktree `/home/ptdung/solidity-projects/dao-keystore-normalizer-current` is at origin/fix/sc10-missing-keystore-address `a54c712923f089883faa3cff8a5de4bca377959c`; historical `/home/ptdung/dao-sc10-new-wallet-tools-c2735ea` was not edited.

Fresh read-only GitHub inputs are retained under `/tmp/tv4-cd-normalizer-current/`: current PR metadata, issue/inline comments, check rollups, review threads, rulesets and branch-protection rules. Review bodies read from `/tmp/tv4-full-refresh/pr{91,75,76}-reviews.json`, including later TV1 approvals/comments, not just the original findings.

| PR | Exact HEAD and present eligibility | Remaining owner gate |
|---|---|---|
| [91](https://github.com/SE2026-21-1/dao-budget-simulator/pull/91) | `c012aa91567ce818c7689bbfe6f5b958310517ea`; non-Draft, mergeable/CLEAN, aggregate reviewDecision APPROVED; associated checks successful/neutral except intentionally skipped publication. TV1 exact-head technical APPROVE; both TV1 threads independently resolved. TV2 is **scoped COMMENT**, not whole-PR APPROVE. | `LangXiTrum2005` remains requested; no TV3 review/comment on this exact PR was present in the inspected reviews/issue/inline streams. Preserve requested consumer/visual compatibility conclusion and maintainer/team merge decision; do not translate GitHub CLEAN to complete team approval. Installation, real guest UID/drop/flock verification, policy migration, release and CD enrollment are separate and NOT authorized here. |
| [75](https://github.com/SE2026-21-1/dao-budget-simulator/pull/75) | `a54c712923f089883faa3cff8a5de4bca377959c`; **Draft**, mergeable/CLEAN, aggregate APPROVED; exact-head TV1 and TV2 approve; all three TV1 threads now resolved (not by this agent); no requested reviewers. Offline CI and Netlify preview successful; publication skipped. | Owner must explicitly choose Draft exit/Ready after retaining private-input/operational restrictions, then obtain maintainer merge decision/current integration checks. No technical finding remains open at this SHA. Draft is not removed by approval. No real-keystore access, original-toolkit replacement, wallet authority or spending follows. |
| [76](https://github.com/SE2026-21-1/dao-budget-simulator/pull/76) | `990353cc8a5160b45c7f48dc39f7e4badbcf717e`; non-Draft, mergeable but **UNSTABLE**; exact-head TV2+TV4 documentation approvals. Actions successful, publication skipped. | **Merge HOLD:** Netlify deploy-preview status and Header/Pages/Redirect checks remain FAILURE. Latest gate comment identifies repository preparation/ref-access failure before source/build tests. External owner must fix/complete the applicable preview gate under separate authority; no dummy commit, waiver or rerun here. Historical PR75 FAIL at c2735ea remains valid historical evidence, never reclassified by current PR75 approval. |

REST Dev protection returned 404; GraphQL branchProtectionRules returned zero nodes with hasNextPage=false; repository rulesets returned `[]`. These observations do not waive team review policy or the existing PR76 HOLD. Existing check executions are historical associated-head/synthetic-merge results, not a fresh run against a newly integrated Dev base.

## Source invariants inspected

PR91 entire source boundary: `agent.py`, installer, service/timer, maintenance script, Nginx, policy, workflow, README and remediation test delta. No frontend/backend product source, wallet path, API service or backend trusted-workflow pin is changed by this PR.

- Root policy has exact 16-field schema and strict positive integers; both new approval fields are mandatory. `approved_identity()` compares exactly SHA/run/artifact/digest/run-number/size with strict types and reconstructs a distinct trusted object before paths/staging/extraction/promotion. Root rehashes size/digest using that object.
- Child FD allowlist is exactly 0/1/2 + archive/result channels; closure precedes groups→GID→UID drop and client creation. Parent owns its flock until context exit. Child is killed/reaped on incomplete/error paths. No claim that this is a full OS sandbox; standard streams and shared UID65534 remain reviewed limitations.
- Provenance requires repository/workflow ID/path/blob, reviewed runtime blob, successful completed Dev push, unique successful publish job, unique exact matching artifact membership, unexpired metadata, exact digest/bytes, and baseline ancestry. PR publish SKIP cannot authorize a release. The historical sample pin expires 2026-12-23T01:49:11Z; fresh metadata is required before any future network use.
- Archive inspection rejects unsafe/duplicate/colliding/special members, oversize/ratio/layout/commit-report violations before promotion. Runtime transform is byte-exact fixture-only; public identity and private complete-tree hashes describe the controlled transform rather than pretending the served tree equals ZIP bytes.
- Atomic links/journal/state and real smoke drive activation; failure restores links/state; previous release hash verification precedes explicit rollback. Rollback preserves last pin/high-water; idempotent identical pin does not silently undo rollback. No state reset is needed or permitted.
- Agent and apt wrappers use `/opt/dao-frontend/.lock`; installer has a separate installation lock and refuses active/enabled CD. Maintenance setup remains a separate explicit action, not an agent hook. Installed maintenance wrapper correctness cannot be inferred from repository source.
- Nginx is loopback fixture-only and denies API/backend/private/state/release paths. Installation tests Nginx before reload and restores its exact prior file on error; it does not enable timer or install credentials/policy.
- Existing first-enrollment README has install/rollback/smoke commands, but not a complete atomic same-pin **installed agent + six approval-field policy migration** procedure. Its success-path token removal is not a failure-path cleanup guarantee. Prepared procedure below closes that handoff gap without editing the approved source or running any operation.

PR75 remediation read against c2735ea plus dependencies:

- Exact candidate buffers for all nine roles are built, capped at 1MiB, validated with unchanged original exporter validation and crypto/extension preflight **before FD3/4 password acquisition, decryption or destination creation**. Missing-address insertion is 53 bytes; 1,048,523→1,048,576 exact fit, 1,048,524→1,048,577 reject, full-size missing-address reject; already-addressed full-size input does not grow. UTF-8 roundtrip admission prevents lossy byte changes. Retained output buffers are exactly copied after source rechecks.
- Optional case-insensitive x-ethers0.1 requires scrypt, 16-byte counter, entropy ciphertext lengths16/20/24/28/32, valid optional string path/locale and path indices<2^31; case aliases reject. Extensions are not stripped. Fresh pristine original Wallet validation remains mandatory; this is not exhaustive mnemonic/custody assurance.
- `sepolia_account_preparation.mjs` differs from pristine `01fe9d0d652d02417d87eb871cbd24d0a35eda5a` only by exporting `keystoreAddress`; validator semantics were not loosened. Tests materialize exact original exporter/validator modules using git show at that immutable SHA. Workflow fetches both immutable refs and runs seven syntax checks plus both offline guarded suites with matching path selectors.
- Later TV1 approval independently recorded8/8 focused groups,7/7 syntax, multibyte size cases,17 malformed metadata variants and4 pristine round-trips; CI35/35 is a separate associated synthetic-merge result, not an additional local population. No unchanged accepted normalization campaign was repeated here.

PR76 source delta is exactly26 documentation/evidence files against its declared base; HEAD equals both exact approved publication SHAs. It is historical evidence for c2735ea, not a current product approval. No new source delta needing a new review exists.

## Prepared migration — NOT EXECUTED / separate installation authority required

This is a **same-pin source-security migration**, not a deployment. Do not boot/connect to a VM to run it under this assignment. Preconditions: operator grants exact frontend VM installation authority after merge/review/CI gates, supplies a root-owned reviewed checkout at c012 and a separately approved protected16-field policy including six approval fields, confirms safe host resources/guest access, and verifies current guest timer disabled/inactive, service inactive, token absent. If any precondition differs, STOP; do not silently stop services, enable timers, acquire credentials, recover journals, select new artifacts, change DNS or use the vulnerable old downloader. The recorded earlier installed agent is parent1c09/hash6efdecdb…; that is historical, not freshly observed guest state.

Run the following only in a root shell on the separately authorized guest. `REPO` and `APPROVED_POLICY` must be supplied there, not workstation/private paths. The policy is operator-approved input, **not automatic copying of policy.example.json**. It must preserve every old policy field and add only independently approved run463/size638656 for the unchanged pin. If a different pin is desired, this procedure is not applicable.

```bash
set -euo pipefail
umask 077
: "${REPO:?reviewed root-owned c012 checkout on authorized guest}"
: "${APPROVED_POLICY:?separately approved root-owned six-field policy file}"
[[ $(id -u) == 0 && $(hostname -s) == dao-demo-fe-01 ]]
[[ $(git -C "$REPO" rev-parse HEAD) == c012aa91567ce818c7689bbfe6f5b958310517ea ]]
agent="$REPO/deploy/frontend/cd/agent.py"
echo "d6a0349d4aa325c4a9373402b65a66a7f1e1cd0d091c43f18489655575807295  $agent" | sha256sum -c -
[[ $(systemctl show dao-frontend-cd.timer -p ActiveState --value) == inactive ]]
[[ $(systemctl show dao-frontend-cd.timer -p UnitFileState --value) == disabled ]]
[[ $(systemctl show dao-frontend-cd.service -p ActiveState --value) == inactive ]]
[[ ! -e /etc/dao-frontend-cd/github-token && ! -L /etc/dao-frontend-cd/github-token ]]
exec 9>/run/lock/dao-frontend-cd-install.lock
flock -n 9
# Existing protected deployment root/lock required; never replace/unlink its lock.
[[ -f /opt/dao-frontend/.lock && ! -L /opt/dao-frontend/.lock ]]
exec 8<>/opt/dao-frontend/.lock
flock -n 8
[[ ! -e /opt/dao-frontend/transaction.json && ! -L /opt/dao-frontend/transaction.json ]]
# Same reviewed units/config: this migration does not reload Nginx or systemd.
cmp "$REPO/deploy/frontend/cd/dao-frontend-cd.service" /etc/systemd/system/dao-frontend-cd.service
cmp "$REPO/deploy/frontend/cd/dao-frontend-cd.timer" /etc/systemd/system/dao-frontend-cd.timer
cmp "$REPO/deploy/frontend/nginx.conf" /etc/nginx/conf.d/dao-frontend-preview.conf
/usr/bin/python3 -I -B - "$agent" "$APPROVED_POLICY" <<'PY'
import importlib.util, sys
spec = importlib.util.spec_from_file_location('reviewed_cd', sys.argv[1]); a = importlib.util.module_from_spec(spec); spec.loader.exec_module(a)
a.protected(sys.argv[1]); a.protected('/opt/dao-frontend', directory=True); a.protected('/opt/dao-frontend/.lock')
old = a.strict_json(a.read_private('/etc/dao-frontend-cd/policy.json', 32768))
new = a.validate_policy(a.strict_json(a.read_private(sys.argv[2], 32768)))
extra = {'approved_run_number', 'approved_size'}
a.require(type(old) is dict and set(old) in (a.POLICY_FIELDS, a.POLICY_FIELDS-extra), 'Unexpected installed policy')
a.require({k:v for k,v in old.items() if k not in extra} == {k:v for k,v in new.items() if k not in extra}, 'Not a same-pin schema migration')
a.require(new['approved_sha']=='64477556074863d5122dfe76452fbc1b6ba17849' and new['approved_run_id']==48207926863 and new['approved_artifact_id']==16238857261 and new['approved_digest']=='sha256:ccbf2d2a63b1e7f0905f3a014ab3d44e630a430220ef3472cbd47a6d29418a64' and new['approved_run_number']==463 and new['approved_size']==638656, 'Not the independently reviewed tuple')
instance = a.Agent(new); state = instance.state(); instance.consistent(state)
for slot in ('current', 'previous'):
    if state[slot]: a.verify_release(instance.releases/state[slot], state['identities'][state[slot]])
print('Offline policy and retained release integrity accepted; no worker/apply invoked')
PY
install -d -o root -g root -m 0700 /var/backups/dao-frontend-cd
saved=$(mktemp -d /var/backups/dao-frontend-cd/migration.XXXXXXXX)
cp -p /opt/dao-frontend-cd/agent.py "$saved/agent.py"
cp -p /etc/dao-frontend-cd/policy.json "$saved/policy.json"
sha256sum /opt/dao-frontend/state.json > "$saved/state.before.sha256"
readlink /opt/dao-frontend/current > "$saved/current.before"
readlink /opt/dao-frontend/previous > "$saved/previous.before"
a_tmp=$(mktemp /opt/dao-frontend-cd/.agent.XXXXXXXX)
p_tmp=$(mktemp /etc/dao-frontend-cd/.policy.XXXXXXXX)
finished=false
cleanup() {
  rc=$?
  trap - EXIT
  rm -f -- "$a_tmp" "$p_tmp"
  if [[ $finished != true ]]; then
    install -o root -g root -m 0755 "$saved/agent.py" "$a_tmp"
    install -o root -g root -m 0640 "$saved/policy.json" "$p_tmp"
    mv -fT "$a_tmp" /opt/dao-frontend-cd/agent.py
    mv -fT "$p_tmp" /etc/dao-frontend-cd/policy.json
    echo 'Migration failed; previous code/policy restored, CD left inactive. Do NOT run old downloader.' >&2
  fi
  exit "$rc"
}
trap cleanup EXIT
install -o root -g root -m 0755 "$agent" "$a_tmp"
install -o root -g root -m 0640 "$APPROVED_POLICY" "$p_tmp"
mv -fT "$a_tmp" /opt/dao-frontend-cd/agent.py
mv -fT "$p_tmp" /etc/dao-frontend-cd/policy.json
cmp "$agent" /opt/dao-frontend-cd/agent.py
cmp "$APPROVED_POLICY" /etc/dao-frontend-cd/policy.json
sha256sum -c "$saved/state.before.sha256"
[[ $(readlink /opt/dao-frontend/current) == "$(cat "$saved/current.before")" ]]
[[ $(readlink /opt/dao-frontend/previous) == "$(cat "$saved/previous.before")" ]]
[[ $(systemctl show dao-frontend-cd.timer -p ActiveState --value) == inactive ]]
[[ $(systemctl show dao-frontend-cd.timer -p UnitFileState --value) == disabled ]]
[[ $(systemctl show dao-frontend-cd.service -p ActiveState --value) == inactive ]]
[[ ! -e /etc/dao-frontend-cd/github-token && ! -L /etc/dao-frontend-cd/github-token ]]
finished=true
printf 'Same-pin code/policy migrated without apply. Protected rollback backup: %s\n' "$saved"
```

The procedure holds installation and deployment locks, refuses outstanding recovery, leaves state/current/previous/high-water untouched, changes no units/Nginx/timer/credentials, and validates retained releases without calling `Agent.run()` or `--check`. It is prepared operator text, not tested execution evidence. A power failure between two renames leaves CD inactive; inspect and complete/restore the pair before any future service start. No pairwise atomic-filesystem claim is made.

### Explicit rollback and postchecks (also gated; not executed)

For code/policy migration rollback: reacquire both locks after proving service/timer inactive and token absent; use the exact printed root-only `migration.*` directory, validate its ownership/type and preserve it; install its `agent.py` and `policy.json` to same-directory temporary files then rename as above. Restore neither `state.json` nor release links. Keep CD disabled/inactive and mark the old worker unsafe/not operational; restoring parent code is containment rollback, never permission to fetch. If interrupted, do not start CD until the code/policy pair is reconciled.

For a separately authorized application rollback after a future actual deployment, use reviewed installed code with valid16-field policy including six approval fields:

```bash
# Preconditions: exact reviewed code/policy, disabled/inactive timer, inactive service,
# previous release retained and hash-valid; no token required. This changes served app.
sudo /usr/bin/python3 -I -B /opt/dao-frontend-cd/agent.py --config /etc/dao-frontend-cd/policy.json --rollback
```

Record state/current/previous/pin/high-water before/after; rollback must swap slots while keeping approval/high-water unchanged. Do not restore an old state snapshot, delete journals, hand-edit symlinks or reset high-water to force acceptance. If Nginx was changed by a separately authorized full installation, use reviewed `install.sh --restore-nginx /var/backups/dao-frontend-cd/nginx.EXACT_BACKUP` (never a guessed backup); Nginx validation precedes reload. Same-pin migration above needs no Nginx restoration.

Postchecks after any authorized migration: independently verify installed agent hash `d6a0349d…`, strict16-field policy including six approval fields, root/protected path modes, current/previous release manifests and hashes, unchanged state/links/pin/high-water, no transaction/staging residue, timer disabled/inactive, service inactive and credential absent. Inspect actual apt unit definitions for the same `.lock` path and ordinary lock exclusion only under a separately authorized guest verification window; repository tests do not attest installed flock/real UID behavior. After separately authorized one-shot deployment, additionally verify exact release.json/runtime/index/JS/CSS bytes and MIME/cache, deep links, missing assets404, private/API/backend404, fixture/no-send UI and owner visual signoff, no new failed/OOM services, resources and public preview if allowed. Health200 alone is insufficient. No DNS/tunnel/backend operations are implied.

If a future separately authorized credential-bearing one-shot is ever approved, install the operator's narrow short-lived token only within that explicitly approved window; establish an EXIT/HUP/INT/TERM cleanup trap **before installation**, never set -x/print token, remove the token on success and failure and prove absence, then revoke/expire it at its issuer. Shell cleanup cannot cover SIGKILL/power loss, hence issuer expiry/revocation and post-recovery absence checks are mandatory. Do not enable a timer for a temporary-token demonstration. No credential acquisition/provisioning commands are supplied or executed in this assignment.

## Verification handoff

This run executed only source/delta/hash inspection and public read-only GitHub queries; no builds/tests/linters/formatters/smokes, private access or guest operations. No source delta exists, so no accepted normalization campaign rerun is warranted. If parent integrates an actual changed tree, use only affected seconds-scale checks; CD: `python3 -I -B -m unittest discover -s deploy/frontend/cd -p test_agent.py`, shell syntax, unit verification and isolated Nginx tests as separately assigned. PR75 only if a fresh delta exists: seven selected syntax checks and focused size/metadata test selection; do not repeat the unchanged scrypt campaign on the limited host. New reviewed-head approval/CI must never be transferred to a changed integration tree.


## Current installed-state follow-up

See [exact current guest hashes/policy metadata](frontend-security-installed-provenance.json): installed agent6efdecdb differs from reviewedc012d6a0349d and policy lacks approved_run_number/approved_size. Units/Nginx match,tokenabsent,timerdisabled/inactive,serviceinactive,retainedrelease/highwater463unchanged. This is a read-only observation, not installation acceptance. Prepared migration requires separateauthorization; no downloader or policy/runtimewrite performed.
