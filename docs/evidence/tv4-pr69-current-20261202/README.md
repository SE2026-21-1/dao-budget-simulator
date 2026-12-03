# TV4 — PR69 current financial/UI review, 02/12/2026

## Sources and disposition

Reviewed feature `542e9ca7020cbb9beed795d7a0217b7382f8f4ac` against independent TV2-approved `4148641961c5c0aa90472ccfc3e915c4c36e58f6`; original Dev base `cdc4a313392e3694f67bec87d051c46772a733ea`. Remediation source **`7202555384bc3b53ae22a0e7feb9c62b26cbc7cc`**, parent542e9ca. During review Dev advanced by documentation-only PR71 to `2565b209876688140e34969fdbeef47b017450eb`; no backend/contract/UI implementation changed in that base delta. This addendum does not relabel historical evidence or approve TV4's own remediation.

**F69-TV4-TITLE-02, P2:** source542e9ca `frontend/src/index.css:85` reintroduced `overflow:hidden; text-overflow:ellipsis; white-space:nowrap`. Actual replay list titles measured320px against761/770px content. Full fallback uint256 titles were visibly cut. Fix7202555 removes clipping and wraps, retaining max320px and readable min180px. Final four list measurements at1366/390 have180px client/scroll width,122px height and bounds inside their cells. Both real detail-link navigations retain full title/ID without document overflow. Existing intentionally scrollable tables remain scrollable; this is not a claim that every table column fits mobile simultaneously.

**Prior findings:** F69-TV4-01 Treasury-address validation is resolved by unchanged shared decoder6f68a913 and independent TV2 approval6145944918 at4148641; no repeat approval requested for unchanged scope. Snapshot hash/revision DOM and full distributed Inter notice are retained. Old TV4 request-changes must not be interpreted as an unresolved Treasury finding. New title remediation and financial consumer delta still need independent peer disposition. Human visual acceptance is separate and has not been supplied by this review.

## Financial review

`formatBUD.ts` uses BigInt/base units throughout; half-up at three decimals uses integer magnitude/divisor, including carry999.9995→1.000. Zero,1wei,0.0005 tie, high uint256 and alternate decimals have focused tests. vi-VN uses period grouping/comma decimal. There is no K/M unit-switch policy in this implementation: thresholds are grouping/rounding carries. Full exact display retains all decimals; copy uses canonical ungrouped dot-decimal without symbol. Display-only approximation does not enter validation, calldata, receipt verification or accounting. Fractional-deposit regression retains60999999999999999999 base units for60.999999999999999999.

Wallet/provider/session and transaction core files have no delta since TV2-approved4148641; consumers replace display JSX only. Treasury calculations remain based on Transfer ledger. Decoder/snapshot/signing guards are not relaxed.

## Commands actually executed

Linux, Node24.15.0, npm10.9.9, Vitest4.1.12, TypeScript6.0.3, Vite8.3.4, Chromium157.0.8103.38. Node PATH resolved by `npx -y -p node@24.15.0 -c 'node --version; command -v node'`. Dependency installation: `npm ci --prefix frontend`, exit0.

From `frontend/`:

- Exact first `npm test -- ...` arguments are in `pr69-tests.txt`:10 matched test files,121PASS/0FAIL, exit0. The supplied ProposalActions.test.tsx selector matched no standalone file; proposal actions are exercised through the actual detail-page tests, not counted as an extra file.
- `npm test -- src/data/api.summary-boundary.test.tsx src/chain/wallet.test.tsx src/chain/governanceActions.test.ts`:3files,38PASS/0FAIL, exit0 (`pr69-callers.txt`). Combined disjoint executions159PASS; no full blockchain/lifecycle campaign.
- `npm run lint`: exit0; eight existing wallet warnings (`pr69-lint.txt`).
- **After the last CSS edit**, `npm run build` (`tsc -b && vite build`): exit0; existing bundle-size warning (`pr69-final-build.txt`). `cmp public/Inter-LICENSE.txt dist/Inter-LICENSE.txt`: exit0. Exact complete notice SHA256262481e844521b326f5ecd053e59b98c8b2da78c8ee1bdbb6e8174305e54935a; distributed Inter font693b77d4f32ee9b8bfc995589b5fad5e99adf2832738661f5402f9978429a8e3.

Final CSS SHA256f84bd935de231063e0cee5deb4e8a05d6154c22f17d7c01ba326261fc921fd72; unchanged formattercec74e3a786b1eed2b13c43f9ed60bd91c0e118562cb1a3a8ac80c9b48d369f2; popup2bb9d9cb9cddf692204562ec6411b5fbc5eb95a2876a1568ff42b6de954b83f2.

## Actual browser observations

`npm run preview -- --host 127.0.0.1 --port 4199 --strictPort` served the built fixture website. `node /tmp/tv4-current/pr69-harness.mjs` served actual React source through Vite4201 and replayed sealed PR70 record-derived API payloads. The included harness is a command snapshot; its absolute temporary paths are environment-specific. No script inserted controls, changed page state or fabricated UI success.

- `pr69-title-before.json` and `title-before.webp`: actual pre-fix truncation.
- `pr69-browser-final.json`: final list geometry, Inter loaded, no document overflow; native focus opens exact61,000000000000000001 BUD, Tab reaches copy, Enter yields “Đã sao chép”, Escape closes and restores61BUD trigger focus.
- `pr69-mobile.json` / `exact-mobile.webp`: native touch opens body portal, full exact10.635,124999999999999998 BUD, bounds38..317.25 within390px; copy reports success. Native clipboard read permission was denied, so this review does not claim an independently read-back clipboard value. Unit tests verify exact clipboard argument.
- `pr69-detail.json`: desktop/mobile actual link navigation preserves full ID/title. `title-mobile-after.webp` shows final wrapped list.

Initial browser access preceded build completion and returned404; after build it loaded. An initial keyboard script waited for success while clipboard permission was denied and timed out; the page displayed explicit failure, not false success. Later native clicks reported success. Browser navigation aborts were observed in the replay harness; they are not product test failures or evidence of a new backend campaign. These attempts are not extra test cases.

Replay context is **historical CDC product**, chain31337/deploymentqa05-zero-reverse, H29/hash`0xfa20a3b9fd3224651b2ec1bf4edfdcb76baa87709e2d35515a49e3ceb41db2bd`, revision`3d4cc741-ecd7-418a-adf7-34861820c6e2`. Browser renders this payload through the current reviewed UI; it does not rerun receipts/worker/SQL or claim new live acceptance. Fixture overview is independently synthetic BE01/H9000. No wallet connection, real RPC, signing, deployment, protected receiver or production DB operation.

## CI and peer gates

Pre-fix exact-head PR69 checks46847171841/46847171795 and46847163512/46847163495 were SUCCESS; they do not prove7202555. Normal-push will produce new current-head CI, recorded in the PR's live checks. TV2's4148641 approval remains valid for its unchanged scope, not financial delta or this CSS fix. Request narrowly scoped independent review of these changes; do not self-approve or merge before it. PR70 still awaits TV3; #20/#44 and PR52 Draft remain independent.
