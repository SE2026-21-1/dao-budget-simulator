# PR-D · CI/CD và hạ tầng — 17/12/2026

**Đã gộp phần chuẩn bị SC10, không gộp gate. Chưa đủ điều kiện chuyển production.** Mốc so sánh: [#106, `07882ca`](https://github.com/SE2026-21-1/dao-budget-simulator/pull/106). Chỉ đọc metadata GitHub, mã và bằng chứng đã lưu; không truy cập VM, DNS, tài khoản hay RPC.

## Phạm vi và số đo

| Chỉ số | Trước | Sau | Tỷ lệ cải thiện |
|---|---:|---:|---:|
| Workflow trong cây mã | 12 | 12 | 0% |
| Nơi khai báo Node 24.15.0 + `npm ci` gốc của SC10 | 7 | 1 | 85,7% |
| Nơi khai báo checkout + build hợp đồng `e17ef61` của SC10 | 5 | 1 | 80% |
| Dòng YAML 6 workflow liên quan + action mới (`wc -l`) | 491 | 463 | 5,7% |
| Số lần cài gốc / build `e17` nếu cả 7 job chạy | 7 / 5 | 7 / 5 | 0% |
| [CI #106](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/50014350602) / [SC10 architecture](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/50014350513) | 373 s / 140 s | Chưa chạy Actions | — |
| Bước typecheck + build FE / build `e17` trong `public-plan-and-bundle` | 6 s / 6 s | Chưa đo | — |

Thời gian run = `updated_at − run_started_at`, bước = `completed_at − started_at`; không cộng job song song. Hai [action nội bộ](../.github/actions/) thay 12 đoạn cấu hình, không truyền `node_modules`, khóa, artifact hay trạng thái chain giữa runner. Giữ `--ignore-scripts`, npm cache, submodule đệ quy, `persist-credentials: false` và build helper riêng với bản hợp đồng cố định. Bổ sung đường dẫn kích hoạt PR cho action dùng chung, test operator, package và fixture bootstrap; không bỏ trigger cũ.

| Nhóm | Workflow trong [cây nguồn](../.github/workflows/) và quyết định |
|---|---|
| Contracts | **MERGE** setup của `sc10-{bootstrap-continuation,case-adapter,deployment-architecture,funding-continuation,funding-latency}` và `sepolia-account-preparation`. Giữ test case/ledger chạy giao nhau vì bộ lọc path khác nhau. **KEEP** `verify-foundry-fallback`: chạy lại `ci.sh` với OCI đã chứng thực, không thay bằng kết quả cài thông thường. |
| Backend | **KEEP** `ci` BE01/02/04–07 và `be08` reusable: build, PostgreSQL và fault injection tách runner. Không bỏ BE06 hay lấy kết quả benchmark thay test riêng. |
| Frontend | **KEEP** job `frontend` trong `ci` và `frontend-cd` (agent, Nginx, systemd). ZIP dùng cho VM; bản build Docker phục vụ Compose smoke và hợp đồng phát hành 3 image, không phải ZIP đã duyệt. |
| Release | **KEEP** `ci` containers → publish, `verify-release` chỉ kiểm tra, `anvil-demo-infra` kiểm IaC/rollback cũ không apply. **ARCHIVE** Anvil ở vai trò demo, Netlify ở vai trò hosting cũ; không xóa hệ thống/evidence. Không có artifact đủ căn cứ **REMOVE**: báo cáo 14 ngày để review, không nhất thiết có job tải lại. |

## Ranh giới tin cậy

- API GitHub `branches/{Dev,main}`: `protected=false`, `checks=[]`, `contexts=[]`; `rules/branches/{branch}` và `rulesets?includes_parents=true` rỗng. Endpoint `/protection` trả 404: không xác nhận được thiết lập admin riêng. Không suy quyền bypass hoặc bỏ peer review. `main` là mặc định, cây không có workflow. Registry Actions có 14 mục, gồm `openstack.yml`, `simulator.yml`, `vt063-tests.yml` ngoài cây `Dev`; `verify-release.yml` có trong `Dev` nhưng tra workflow trả 404. Chưa thể dựa vào dispatch; dùng [CLI verify](cicd.md#xác-minh-release-thủ-công) hoặc đưa workflow lên default branch qua review.
- `TV4 CI` ID `390525997`, `.github/workflows/ci.yml` trên `Dev` và #106: Git blob `d50d9fe1860092ebdcda681f814a1601d98f4729`, SHA-256 `7985b91e09377bbe243462799fbfea8d9dad5468df3f37cf69855d9a867cbcb0`. **Không sửa** workflow này, `be08.yml`, installer hay pin. `publish` chỉ khi push `Dev`, sau `contracts`, `be01`, `be02`, `be04`, `be05-api`, `be06-rebuild-compare`, `be07-recovery`, `frontend`, `be08-release-gate`, `containers`. Nạp lại đúng `tested-images-<SHA>` (2 ngày), không build lại, chỉ job này ghi GHCR. PR #106 skip publish đúng thiết kế.
- [#101](https://github.com/SE2026-21-1/dao-budget-simulator/pull/101) → [agent FE](../deploy/frontend/cd/agent.py): policy duyệt độc lập blob workflow và SHA `Dev` (hoặc ancestor được cho phép), blob `frontend/src/chain/config.ts` bắt buộc `b71f0d148c3691057ab028aefa56265258a6f431`; đúng repo, run ID/number/attempt thành công, đúng một job `Publish tested release image set` thành công. Kiểm ID, hạn, byte, SHA-256 ZIP `tv4-frontend-<SHA>` và nội dung. Blob `211ec772…` trong policy **ví dụ** không khớp bản mới; không suy policy thật hay tự đổi pin.
- [#102](https://github.com/SE2026-21-1/dao-budget-simulator/pull/102) → [verify](../scripts/cd/release.mjs) so repo/workflow/run/SHA push `Dev`, đúng một `release-<SHA>` còn hạn (90 ngày), nội dung manifest, ba digest và fingerprint SQL khi chỉ định `--migrations`. Không thay pin agent Anvil `e97ca24b…` đang chặn blob khác. [Dev `00deb8c`](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/50005393966): 11 job success, 451 s, FE ZIP `17093960130`, release `17092564560`; chỉ kiểm metadata, không tải, không chọn bản. Manifest GHCR không thay bộ SC10, BE06 hay phê duyệt vận hành.

## Hai VM và sự cố

- [10/12](evidence/tv4-architecture-20261210/runtime-installation.md): có mẫu hai VM tắt và HTTP 530/Cloudflare **1033**. [17/12](evidence/tv4-option-c-local-20261217.json) không thấy 1033 lúc lấy mẫu; hai connector gặp timeout tra DNS 02:10:25–30 UTC rồi đăng ký lại. Chưa đủ căn cứ quy mọi lần mất connector cho DNS hoặc VM. Cần đối chiếu cùng UTC/Ray ID, nguồn điện guest, log resolver, lần đăng ký và `/ready` của **named** tunnel; Quick Tunnel lỗi không thay thế bằng chứng này.
- **502 RPC** khác 1033: OPTIONS từ preview 502, TLS hợp lệ. [15/12](evidence/tv4-20261215-closeout/infra.md) RPC proxy disabled, Anvil/indexer exited, không listener 8545; [#101](https://github.com/SE2026-21-1/dao-budget-simulator/pull/101) ghi `eth_chainId` 502. Phù hợp origin cũ không phục vụ, chưa có đối chiếu route/log cùng thời điểm để kết luận. Không mở lại RPC Anvil. API cũ `:3000` trả H19/K0, `degraded/lagging`, apex 200 nhưng preview 403 cả loopback; không phải API Sepolia. Apex vẫn Netlify; preview chỉ fixture.
- [Mẫu 15/12](evidence/tv4-20261215-closeout/infra.md): host Kolla root 96%, còn 4,01 GiB, RAM khả dụng 1,29 GiB, swap dùng 6,08/16 GiB; `dao-demo-fe-01` còn 1,62 GiB / RAM khả dụng 278 MiB, `dao-demo-01` còn 11,98 GiB / 1,42 GiB, không swap. Không có số sau thay đổi; không cộng dung lượng guest vào host. Đo lại `df`, inode, PSI, journal, cache/image và phần cần cho backup trước tải mới; không prune, resize hay đổi swap. [Terraform](../infra/openstack/README.md) chỉ quản lý BE demo.
- Đích: [Nginx](../deploy/frontend/nginx.conf) loopback, HTML/runtime không lưu cache, asset có hash immutable; kiểm lại autostart Nginx và named connector, không tự bật CD timer. [Compose Sepolia](../deploy/compose.sepolia.yml) tách DB, API `127.0.0.1:3001`, chỉ worker nhận RPC; 3 service `unless-stopped`, log `local` 3 × 10 MiB/service. Healthcheck không tự restart tiến trình còn sống hay chứng minh đồng bộ. Chặn chuyển route khi chưa có RPC riêng, bundle 5 role/K=2, DB mới strict BE06, cùng H/hash/revision, CORS hai origin, bản live và rollback đã thử.

**Kiểm tra cục bộ:** `actionlint` 1.7.12 trên 6 workflow sửa, PyYAML và `bash -n` trên hai action đạt. `node --test scripts/cd/release.test.mjs` 4/4; `python3 -B -m unittest discover` chọn 4 ca FE (gate, blob, ZIP, rollback apex) và 2 ca Anvil (workflow, digest) 6/6. Không chứng minh CI sau thay đổi, hạ tầng hiện tại hay Sepolia.

**Rollback:** hoàn nguyên đồng thời sáu workflow và hai action PR-D, giữ test/trigger operator nếu CLI còn dùng. Khi có quyền vận hành riêng, theo [runbook](cicd.md): giữ cấu hình route, release và dump có checksum đã thử restore. FE dùng `previous` đã duyệt **live**, không fixture; BE dừng API/worker, giữ volume, chỉ quay lại digest tương thích sau full preflight hoặc restore vào volume mới cô lập. Rollback file không sửa DNS.
