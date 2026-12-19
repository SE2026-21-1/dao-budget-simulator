# PR70 review addendum — scoped, not release acceptance

Reviewed PR70 head `8cf0b596282715a65dd0a968cf7f5507e551eb05`, base/merge-base Dev `cdc4a313392e3694f67bec87d051c46772a733ea`. Remediation source: `87cf1100c25f3b0e5cbb052f68fb8195096d3bd9`. This new packet does not overwrite the [sealed November packet](../tv4-followup-20261129/acceptance.md). No AGENTS.md exists in the reviewed tracked tree; root/frontend README and package scripts were read. Original checkout and other worktrees were left unchanged; review used a separate detached worktree.

## Findings and disposition

1. **Proposal-list title clipping, fixed.** `frontend/src/swiss.css` retained `overflow:hidden;text-overflow:ellipsis` even though PR70 fixed the detail heading. Actual mobile replay showed 332px available versus 600/606px content, hiding the full uint256 fallback title. Remove clipping/nowrap and use `overflow-wrap:anywhere`; retain desktop 260px maximum and the existing mobile override. Data, IDs, fixtures, and guards are unchanged. Add two meaningful detail error/native-retry regressions for null proposer and malformed deadline; existing shared loader validation already rejects both.
2. **Unsafe historical checker invocation, contained without rewriting evidence.** The sealed `qa/verify_docs.py` unconditionally writes sealed `qa/verification.json` at lines175–177. Do not run it directly in a sealed checkout. The fresh 341-assertion check below ran only on an owned archive copy, with Git object reads pointed at the original repository. Its output is new verification of the archived documentation, not a new product campaign. The historical checker and every original payload remain byte-identical.

## Fresh verification

[Command output](focused-checks.txt), Node24.15.0/npm11.12.1, after final product edits:

| Check | Result |
|---|---|
| `npm run test --prefix frontend -- src/data/api.proposal-boundary.test.tsx src/data/api.test.ts src/data/api.integration.test.ts src/data/useProposalFixtures.test.tsx src/pages/ProposalDetailPage.test.tsx src/pages/proposalTimeline.test.ts src/components/TreasurySection.test.tsx` | 145 PASS, 0 FAIL/SKIP, seven files, exit0 |
| `npm run lint --prefix frontend` | exit0; existing wallet warnings |
| `npm run build --prefix frontend` | typecheck/build exit0; existing bundle-size warning |
| `node --check scripts/check_qa05_zero_reverse.mjs` and `node --check scripts/qa05_zero_reverse_pipeline.mjs` | both exit0; no campaign executed |
| Original root, frontend-boundary and API/UI checksum inventories | 150/22/74 entries OK, exits0; overlapping inventories are not extra cases |
| Historical documentation checker in isolated archive | 341 assertions, 32 links, 14 source hashes, exit0 |

The historical local205PASS/1liveSKIP and GitHub runs46339868542/46339868536 are not fresh runs. Their frontend job log was read: actual checkout `b81cacd92496e45a9f2fab63f597ce207d161591`, Vitest205PASS/1SKIP, successful test step. `shell: bash` keeps GitHub's `-e -o pipefail`, so `tee` does not mask Vitest failures. Existing frontend job identity, timeout10minutes and guards remain unchanged. The opt-in `api.live.test.ts` requires all four `BE05_LIVE_*` variables; no live endpoint was approved or used here. New remote CI must be evaluated on the newly pushed PR head, not inferred from November CI.

[Fresh actual Chromium measurements](browser-results.json): both full fallback IDs, list and detail, desktop1366/mobile390; eight title checks PASS with loaded Inter, no clipping/viewport overflow or detail badge overlap. Four actual native error/retry recoveries (list/detail × proposer/deadline), no JavaScript page errors. [Harness snapshot](browser-harness.mjs.txt) serves explicitly synthetic receipt-derived records from the old CDC report. No DOM/app-state modifications, wallet connection, RPC/SQL/deployment or transaction occurred. Request-aborted network records during navigation are not page errors and are not hidden. Initial harness startup failed on missing dependencies; locked install timed out120s, then exact matching existing frontend package/lockfile dependencies were reused by symlink. Initial font loads failed outside Vite's serving allow-list; final geometry explicitly required loaded Inter after correcting only the owned harness. The Netlify preview `/proposals` route returned page-not-found; this proof uses local Vite, not hosted-route acceptance. Runtime harness/cache were stopped/removed after observation.

## Bounded API/UI evidence review, not rerun

Authoritative record remains `../tv4-followup-20261129/qa-zero-reverse-apiui/final-measured/report.json`, product source **CDC**, tree `4a6b34fe0dc0ccbb7dd90162160f7dd057eca37b`, not the PR70 head or remediation source. Runner/pipeline snapshots and source hashes match. Chain31337, deployment name `qa05-zero-reverse`/SQL ID1, publication H29/hash`0xfa20a3b9fd3224651b2ec1bf4edfdcb76baa87709e2d35515a49e3ceb41db2bd`, revision`3d4cc741-ecd7-418a-adf7-34861820c6e2`, head31/K2 are consistently bound through receipts, CLI worker, SQL, API and rendered artifacts. P2's block28 receipt succeeds with four logs; P1's block29 receipt reverts with no logs/RequestAlreadyPaid(ZeroHash). Exactly one linked payment2000, Treasury8000/10000in/2000out and recipients0/2000 agree.

The retained browser Execute preflight reads `paidRequests(ZeroHash)` at **latest/head31**, not pinned H29; nonce`0x5`, head`0x1f` and12provider entries stay unchanged across the complete no-send interval, with no browser transaction. This is an owned unlocked-Anvil EIP-1193 adapter, **not MetaMask, testnet or external signing**. PostgreSQL16.15 and Vite143 cleanup remain explicitly attributed. Historical API/UI screenshots had failed Inter asset loads and do not prove intended-font layout; the separate fresh loaded-font geometry above does. Attempt01FAIL, attempt02/final/final-measured are harness iterations of one bounded case, not extra cases or additions to historical188PASS/10N/A. Old receipt-only498 evidence remains API/UI SKIP. No accepted campaign was rerun.

## Reproduce documentation verification without touching sealed evidence

From the repository root, choose a new empty temporary directory:

```sh
source=8cf0b596282715a65dd0a968cf7f5507e551eb05
gitdir=$(git rev-parse --absolute-git-dir)
snapshot=$(mktemp -d /tmp/pr70-doccheck.XXXXXX)
git archive "$source" | tar -x -C "$snapshot"
GIT_DIR="$gitdir" python3 "$snapshot/docs/evidence/tv4-followup-20261129/qa/verify_docs.py" > /tmp/pr70-doccheck-new.json
# Only the disposable archive's verification.json was written. Keep the sealed original untouched.
```

Actual run used `/tmp/pr70-immutable-doccheck-20261202`; [fresh output and checksum commands/results](evidence-checks.txt). New packet payload hashes are in `SHA256SUMS`; [product/harness identity](source-sha256.txt). No tests, assertion thresholds, acceptance conditions, timeouts or deployment/signing guards were relaxed.

## Independent review and integration gates

At review collection, PR70 has no reviews, no review comments and zero unresolved threads. Requests remain for **LangXiTrum2005/TV3** (shared proposal boundary, regressions, list/detail loaded-font wrapping) and **daongocuong/TV2** (receipt→worker→SQL→API/snapshot/no-send source binding and CI/QA scope). The only new product delta is the list CSS plus two regression cases; the API/worker/SQL/signing implementation and sealed API/UI packet did not change. This assistant's technical review is not either peer's approval.

Dev had not advanced; no integration merge/rebase was needed. No self-APPROVE, dismissal, thread resolution, protection bypass or merge without real peer disposition. Final current head/base/checks/reviews must be read again before any merge commit. #6/#7/#16 remain partial; #20 Sepolia, #44 release, PR62 and PR52 stay separate. No signing, broadcast, deployment, main promotion, tag or release.
