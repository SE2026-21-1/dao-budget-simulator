# QA và bàn giao BC-03 — 15/12/2026

**PARTIAL.** Đã đối chiếu hồ sơ, không chạy lại campaign, không xác nhận bản phát hành.
[Báo cáo, checklist release, 4 slide và kịch bản video TV4](../../report/tv4-qa-devops.md).
[Ma trận §6](../../test-plan.md#6-traceability-đầy-đủ-frbrnfr--tcinv--evidence) là nơi duy nhất ghi kết luận từng mã.

## Nguồn đã kiểm tra

Git 2.43.0, gh 2.45.0, Python 3.12.3. Tại lần đọc, [PR100](https://github.com/SE2026-21-1/dao-budget-simulator/pull/100) OPEN/Draft, HEAD `78f93b4ba7e68d3bba515f5fb9f81e29f67b26f9`, tree `a73b34c6e0980745b38fa57d40ac48b03160cbfe`. Đây là mốc **trước** sửa, không gán kết quả cho commit sau. [TV1](https://github.com/SE2026-21-1/dao-budget-simulator/pull/100#issuecomment-7686702666) và [TV3](https://github.com/SE2026-21-1/dao-budget-simulator/pull/100#issuecomment-7686873322) đã nhận bản đề xuất R2, không phải APPROVE triển khai hay quyết định áp dụng. [TV2 COMMENT](https://github.com/SE2026-21-1/dao-budget-simulator/pull/100#pullrequestreview-6324139466): 01 đã giải quyết; 02–03 chờ kết luận của reviewer. Không dùng `databaseUnchanged` của hồ sơ cũ làm chứng cứ SQL.

Các lệnh đọc dưới đây đều exit 0, lược phần lọc hiển thị. Đối chiếu cả nội dung issue và comment sửa gần nhất: truy vấn `sort=updated&direction=desc` chỉ trả các bản cũ trước, nên lấy đủ một trang (mọi issue <100 comment), chọn `max_by(.updated_at)` tại máy.

```bash
gh pr view 100 --json headRefOid,state,isDraft,reviews,comments
gh api repos/SE2026-21-1/dao-budget-simulator/pulls/100/reviews
gh api repos/SE2026-21-1/dao-budget-simulator/issues/comments/7686873322
for n in 6 7 16 20 44; do
  gh issue view "$n" --json number,state,title,url,updatedAt,comments
  gh issue view "$n" --json number,body
  gh api "repos/SE2026-21-1/dao-budget-simulator/issues/$n/comments?per_page=100" --jq '[length,(max_by(.updated_at)|.html_url,.updated_at)]|@tsv'
done
```

| Issue (đều OPEN) | Số comment / cập nhật issue UTC | Kết luận sau đối chiếu |
|---|---|---|
| [#6](https://github.com/SE2026-21-1/dao-budget-simulator/issues/6) · [comment](https://github.com/SE2026-21-1/dao-budget-simulator/issues/6#issuecomment-7625847945) | 15 · 13/12 11:50:24 | QA01 PARTIAL. Nội dung D1 mới hơn comment: Dev `c597d1e89a7e965a2145a4616d80ea722df82d3c`, [push](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/49104481587) và [fallback](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/49104481600) SUCCESS. Không cộng job chạy lặp; thiếu clone và demo đúng bản trên máy khác. |
| [#7](https://github.com/SE2026-21-1/dao-budget-simulator/issues/7) · [comment](https://github.com/SE2026-21-1/dao-budget-simulator/issues/7#issuecomment-7625848664) | 24 · 13/12 11:50:25 | QA04 PARTIAL. Đủ mã, chưa đủ kết luận cho bản nộp. Phân biệt receipt/trace, API cùng H và UI render thật. |
| [#16](https://github.com/SE2026-21-1/dao-budget-simulator/issues/16) · [comment](https://github.com/SE2026-21-1/dao-budget-simulator/issues/16#issuecomment-7625849310) | 15 · 13/12 11:50:27 | QA05 PARTIAL. Giữ [188 PASS, 10 N/A](https://github.com/SE2026-21-1/dao-budget-simulator/issues/16#issuecomment-6878134641) đúng hai nguồn H-a/H-b. Không ép Ready(single) bằng cấp quyền mới. Chỉ xét các tổ hợp actor/trạng thái/thứ tự/kênh còn thiếu. |
| [#20](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7674939061) | 67 · 13/12 15:31:48 | QA08/10 BLOCKED. Comment mô tả `6c80bbc`, không phải HEAD mới. Chưa có bằng chứng Sepolia thật; giữ V7 STOP, F97 OPEN, Q95 riêng, TIMING_NO_GO, D4 UNKNOWN/HOLD, prefix=null, TTL720 inactive. |
| [#44](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7674939695) | 44 · 13/12 15:31:49 | WAITING_HUMAN. Không mở lại [quyền và trách nhiệm đã ghi nhận](https://github.com/SE2026-21-1/dao-budget-simulator/issues/44#issuecomment-7649222885). Chưa chốt scope, định danh bộ nộp, diễn tập và quyết định release; PR52 giữ Draft. |

## Kiểm tra cấu trúc, không phải 49 PASS

Đọc đúng hai blob R2. Lần trích đầu dùng ranh giới từ `\b` sau số: exit 1, 50/49 do tính thêm dòng nhắc “TC05–TC08” ở [đặc tả L289](https://github.com/SE2026-21-1/dao-budget-simulator/blob/78f93b4ba7e68d3bba515f5fb9f81e29f67b26f9/docs/requirements/DAO_Budget_Simulator_Requirements_Nhom_4.md#L289). Chỉ sửa bộ lọc khai báo, không sửa nguồn. Lệnh cuối exit 0:

```bash
python3 - <<'PY'
import re, subprocess, collections
ref='78f93b4ba7e68d3bba515f5fb9f81e29f67b26f9'
def doc(p):return subprocess.check_output(['git','show',ref+':docs/'+p],text=True)
s=doc('requirements/DAO_Budget_Simulator_Requirements_Nhom_4.md')
spec=re.findall(r'^(?:## |\| )?((?:BR|FR|NFR|TC)\d\d) ',s,re.M)+re.findall(r'\bINV\d\d\b',s.split('## Bất biến cần kiểm tra')[1].split('\n\n')[1])
rows=[line.strip('|').split('|') for line in doc('test-plan.md').split('### Ma trận49 ID')[1].split('## 7.')[0].splitlines() if re.match(r'^\| [A-Z]+\d+',line)]
ids=[row[0].strip() for row in rows]
counts={'FR':16,'BR':7,'NFR':8,'TC':14,'INV':4}
expected=sorted(f'{k}{i:02}' for k,n in counts.items() for i in range(1,n+1))
print(len(spec),len(ids),collections.Counter(i[:-2] for i in ids),[r[0] for r in rows if len(r)!=4 or not all(c.strip() for c in r)])
assert sorted(spec)==sorted(ids)==expected and all(len(r)==4 and all(c.strip() for c in r) for r in rows)
PY
```

```text
49 49 Counter({'FR': 16, 'TC': 14, 'NFR': 8, 'BR': 7, 'INV': 4}) []
```

## Điểm quyết định khi chọn release

- **TV1/TV4:** giữ TC03–08, TC14 và INV01–04 theo nguồn §6, gồm biên S/D/ETA, snapshot, quyền và payload. Một chiến dịch bounded 100×50 có execute thành công, không nhân theo số invariant. Đối chiếu các consumer đổi hành vi và final roles thực tế; không dùng local 8×16 thay CI.
- **TV2/TV4:** [MetaMask H52](../tv4-20261124-h52/provenance.md) tại `6766e5e` chứng minh thiếu quỹ 11.000 → nạp 2.000 → thử lại cùng operation; chưa phải TC09 hai khoản 7.000/6.000 → nạp 3.000, sổ vào/ra 13.000, còn 0. [TC10 H29](../tv4-followup-20261129/qa-zero-reverse-apiui/summary.json) tại `cdc4a31` chứng minh request zero, P2 trước, một lần chi, P1 revert không log; không phủ mọi thứ tự. Đối chiếu TC11–12: K=2, checkpoint không vượt commit, reorg bỏ nhánh cũ, 503/409, rebuild DB mới cùng H/hash. [#42 đã nhận](https://github.com/SE2026-21-1/dao-budget-simulator/issues/42#issuecomment-7235592526), không chạy lại.
- **NFR02–04:** [P/native](../be08-native-performance-20261124/report.md) `7141d731c10d1e64c81cc1736d21ba8dac16e2ea` đạt 100 proposal/1.000 vote đã index, 10 client đồng thời ≥60 giây, 0 lỗi, p95 tổng và từng endpoint <1.000 ms, 20/20 mẫu dưới 30 giây. [BE08](../../be08.md) đo cả transfers ngoài chu kỳ minh họa Q-PERF §5; không gán tỷ lệ 40/20/20/20 cho lượt P. Lúc RPC bình thường, tính từ ngay trước block xác nhận thứ hai đến khi thấy đúng tx qua HTTP và SQL publication khớp, không dừng ở raw checkpoint. Tách 10 mẫu rảnh/10 mẫu tải khỏi outage; giữ [FAIL và sửa F29](../tv4-20261129/freshness.md), không nâng benchmark thành số đo release.
- **TV3/TV4:** đối chiếu [U](../tv4-20261123-approved-ui.json), [V](../tv4-20261123-live-views.json), [W](../tv4-20261123-real-extension.json) riêng. Kiểm phần còn thiếu: 45 proposal thật phân trang 20/20/5 không mất/trùng, cùng H/hash/revision; 390/1366 không che số tiền hoặc nút, nhãn và focus, Tab/Shift+Tab/Enter/Space trên form; validation, HTML chỉ là text, sai mạng không gửi, từ chối giữ draft. Tách Governor.cancel của creator khi Pending và lịch sử khỏi đóng popup. Kiểm loading/empty/error, cảnh báo lag >30s, chưa đủ/chưa xác minh không hiển thị thành công. Navigation chỉ đọc không xác nhận tương tác MetaMask.
- **Nhóm:** [SC10-B/C](../../sc10-deployment-architecture.md#7-runbook-and-acceptance-handoff) vẫn cần actual Sepolia 11155111, xác minh độc lập manifest/receipt/K2, chờ thật, TC01 và TC02, reconstruction và cùng deployment đến UI. Không nối bằng chứng funding/export synthetic với [L13](../sc10-architecture-20261213.json) hoặc coi script là thao tác ví. Với từng claim ghi nguồn, phần không đổi, phần thay đổi, kênh đã/thiếu bằng chứng và người xác nhận; không coi thiếu bằng chứng là lỗi sản phẩm.

## Máy độc lập — NFR05, chưa thực hiện trong đợt này

**Chỉ sau khi nhóm cung cấp SHA ứng dụng và tree tương ứng** từ bộ bàn giao đã duyệt. Thành viên khác dùng máy Linux x64 sạch, không root, Bash, Git, Node 24.15.0 + npm, Foundry 1.8.5, Python 3.12, Google Chrome và mạng tải dependency/compiler. Dùng thư mục tạm cho phép thực thi, loopback riêng, không nạp `.env`, ví hay endpoint bên ngoài. Đây là nhánh **local 31337**, không triển khai pin contract Sepolia. Theo [workflow hiện có](../../../.github/workflows/sc10-deployment-architecture.yml); chỉ chạy một lần cho bản được chọn có runner này.

```bash
(
set -euo pipefail
umask 077
read -r -p 'SHA và tree đã chọn (cách nhau một dấu cách): ' sha tree
[[ $sha =~ ^[0-9a-f]{40}$ && $tree =~ ^[0-9a-f]{40}$ && $EUID != 0 ]]
w=$(mktemp -d /tmp/dao-qa.XXXXXXXX)
printf 'Thư mục kết quả: %s\n' "$w"
exec > "$w/commands.log" 2>&1
trap 'echo exit=$?' EXIT
set -x
date -u; uname -sm; git --version; node -v; npm -v; python3 -V; google-chrome --version
test "$(node -v)" = v24.15.0
for tool in forge cast anvil; do "$tool" --version | grep -Fx "$tool Version: 1.8.5"; done
git clone --no-checkout https://github.com/SE2026-21-1/dao-budget-simulator.git "$w/app"
cd "$w/app"
git checkout --detach "$sha"
test "$(git rev-parse HEAD)" = "$sha"
test "$(git rev-parse 'HEAD^{tree}')" = "$tree"
git submodule update --init --recursive
git submodule status --recursive
test -z "$(git status --porcelain)"
npm ci --ignore-scripts --no-audit --no-fund
npm ci --ignore-scripts --no-audit --no-fund --prefix frontend
forge build
python3 scripts/check.py
forge test --match-path tests/integration/TimelockGovernance.t.sol -vv
npm run typecheck; npm run build; npm run test:be06
npm run build --prefix frontend
npm run test --prefix frontend -- --maxWorkers=1 src/chain/governanceActions.test.ts src/data/api.test.ts
npm install --prefix "$w/tools" --no-package-lock --ignore-scripts --no-audit --no-fund playwright@1.56.1 @embedded-postgres/linux-x64@18.4.0-beta.17
npm rebuild --prefix "$w/tools" @embedded-postgres/linux-x64
mods="$w/tools/node_modules"
rc=0
npm run sc10:rehearsal -- --output "$w/run" \
  --postgres-bin "$mods/@embedded-postgres/linux-x64/native/bin" \
  --browser-module "$mods/playwright/index.mjs" --chrome-bin "$(command -v google-chrome)" || rc=$?
echo "runner_exit=$rc"
test "$rc" -eq 2
node --input-type=module - "$w/run/report.json" "$sha" <<'JS'
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const r = JSON.parse(readFileSync(process.argv[2], 'utf8'));
assert.equal(r.actual.source, process.argv[3]);
assert.equal(r.actual.chainId, '31337');
assert.equal(r.status, 'PARTIAL_NOT_ACCEPTANCE');
assert.equal(r.liveTestnet, 'LIVE_TESTNET_NOT_VERIFIED');
assert.equal(r.cleanup.status, 'PASS');
for (const k of ['localBootstrap17','rolesBeforeAfterRenounce','delegation','treasurySeed','TC01','TC02','postgres','localBe06Intake','indexer','api','apiRestart','workerRestart','frontend','frontendTransportFailure','sameHFreshDatabaseRebuild','rebuildRefusesNonemptyTarget']) assert.equal(r.steps[k].status, 'PASS', k);
const restart = r.steps.apiRestart.evidence;
assert.equal(restart.transportFailedWhileStopped, true);
assert.equal(restart.indexedStateUnchanged, true);
assert.ok(Object.keys(restart.sqlBefore).includes('checkpoints'));
assert.deepEqual(restart.sqlAfter, restart.sqlBefore);
assert.equal(r.steps.sameHFreshDatabaseRebuild.evidence.result, 'equal');
console.log(r.status, r.finalBlock, Object.keys(r.steps).filter(k => r.steps[k].status !== 'PASS'));
JS
cd "$w/run"
sha256sum report.json local-manifest.json same-H-comparison.json *.png > "$w/SHA256SUMS"
)
```

**Kỳ vọng:** cài đặt, build và test chọn lọc exit 0; runner **2** (PARTIAL), khối kiểm tra kết quả exit 0. Chỉ dùng với bản đã có kiểm tra SQL trước/sau restart. Không suy rộng `indexedStateUnchanged` thành toàn bộ DB bất biến: đối chiếu số hàng và hash dữ liệu index, loại heartbeat biến động và cache phân trang API.
TC01 A+B 700/quorum 200, Executed, quỹ/người nhận 9.000/1.000 BUD; TC02 D 100 Defeated không chi. So H/hash của chính lần chạy (không ép trùng hash H31 lịch sử), receipt, quyền, số dư SQL/API/UI, khôi phục và ảnh. Giữ nguyên danh sách NOT_RUN; không nghiệm thu testnet, form có ví hay kết quả con người bằng script này.
Dừng khi sai nguồn, thiếu kết quả, bước bắt buộc không đạt hoặc cleanup lỗi; không tự chạy lại. Gửi TV4 tên người kiểm tra, thời điểm UTC, phiên bản, `commands.log`, file bằng chứng đã rà soát thông tin nhạy cảm và checksum tương ứng, ghi rõ giới hạn. Không chia sẻ cả thư mục máy chạy hay hồ sơ trình duyệt.
