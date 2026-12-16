# TV4 — CI/CD OpenStack, GHCR và xác minh release

## ADR — Một đường triển khai frontend trên OpenStack (16/12/2026)

**Quyết định TV4:** dùng VM `dao-demo-fe-01` (Ubuntu 22.04), Nginx và Cloudflare
Tunnel đã có. GitHub Actions build một lần; VM 1 GiB chỉ kéo và kiểm artifact,
không cần runner, Node, Docker hoặc SSH public. Hai hệ thống build/hosting sẽ
khiến source, runtime, cache và rollback có thể khác nhau cho cùng một release.

**SUPERSEDED — Netlify:** không còn yêu cầu deploy/preview, sửa repository
access/ref preparation hoặc dùng kết quả build của dịch vụ này làm release gate.
Không giữ đường dự phòng trên dịch vụ cũ. Giữ các kiểm tra source, test, build,
bảo mật và peer review độc lập. Với [PR76](https://github.com/SE2026-21-1/dao-budget-simulator/pull/76),
disposition chỉ áp dụng cho check hosting cũ, không thay kết luận review bảo mật
của TV1, không đóng PR hay tự gỡ required check trên GitHub.

[Nghiệm thu 09/12](evidence/frontend-openstack-20261209/README.md) chỉ chứng minh
fixture preview tại revision đã ghi. Staging này không khôi phục hạ tầng đã nghỉ
theo [#56](https://github.com/SE2026-21-1/dao-budget-simulator/issues/56).
**Sơ đồ là mục tiêu, không xác nhận apex đã chuyển hay Sepolia đã chạy.**

```mermaid
flowchart LR
  CI["GitHub Actions: Dev push"] --> ZIP["Artifact frontend theo SHA + SHA-256"]
  subgraph FE["OpenStack · dao-demo-fe-01"]
    CD["Pull agent"] --> N["Nginx · current / previous"]
  end
  ZIP -->|VM kéo theo policy| CD
  U["Trình duyệt"] -->|HTTPS apex hoặc fe-preview| FT["Tunnel FE hiện có"]
  FT --> N
  U -->|HTTPS trực tiếp khi live| BT["Tunnel API · api.dao-budget-simulator.xyz"]
  subgraph BE["OpenStack · dao-demo-01 · Docker Compose"]
    API["Read API"] --> DB[("PostgreSQL")]
    I["Indexer"] --> DB
  end
  BT --> API
  I -->|RPC sau phê duyệt| S["Sepolia · 11155111"]
```

## Hướng dẫn triển khai và chuyển domain

1. **Kiểm tra chỉ đọc.** Đối chiếu VM, dung lượng, dịch vụ, connector, hostname,
   DNS/TLS, release hiện tại và cấu hình runtime thực tế. Ghi lại route, TTL và
   cấu hình trước thay đổi ở nơi riêng; xác định người có quyền và cửa sổ rollback.
   Không tạo VM/tunnel mới hay thay nameserver. Nếu apex còn trả nội dung từ
   hosting cũ, ghi trạng thái chờ chuyển, không coi HTTP 200 là đạt.
2. **Chọn bản.** Theo [runbook frontend](../deploy/frontend/README.md), đối chiếu
   commit, workflow đã review, run `Dev` push thành công, các job bắt buộc,
   artifact `tv4-frontend-<SHA>` còn hạn, ID, kích thước và SHA-256. Artifact
   tồn tại không chứng minh test đạt. Chỉ cập nhật policy sau khi được duyệt;
   không chọn `latest`, PR build hoặc coi mọi push là lệnh deploy.
3. **Xác minh origin và staging.** Kiểm archive, runtime công khai, `nginx -t`
   trước reload khi đổi cấu hình, chuyển release atomic, smoke loopback với Host
   đích rồi HTTPS `fe-preview.dao-budget-simulator.xyz`. Hai hostname dùng cùng
   `current`: sau cutover, đổi release cũng đổi apex; không thử fixture trên
   origin đang phục vụ live. Không dùng fixture thay cho app live hiện hữu.
4. **Chặn nếu chưa đủ điều kiện live.** Kiểm [API và CORS](stable-api-tunnel.md)
   từ đúng origin, dữ liệu và manifest. Không có proxy `/backend` hoặc `/api`
   trên FE. Anvil `31337` chỉ cho development/local/rehearsal. Sepolia cần
   [#20 và phê duyệt riêng](sepolia-deployment.md); CI/CD không cấp quyền ký,
   chi gas hoặc broadcast.
5. **Chỉ khi owner duyệt cutover** và bản thay thế đạt đúng chức năng yêu cầu,
   gắn `dao-budget-simulator.xyz` vào tunnel FE hiện có tới `localhost:80`.
   Đối chiếu route/DNS xung đột trong zone trước khi đổi; không động tới `api`,
   mail hoặc các record khác. Kiểm riêng traffic `www` và giữ hành vi redirect
   cần thiết đã được duyệt. Lặp [smoke công khai](test-plan.md#9-nghiệm-thu-frontend-openstack)
   trên apex, so SHA/digest với origin và theo dõi lỗi sau thay đổi.
6. **Nếu lỗi**, dừng promotion, khôi phục release OpenStack đã kiểm bằng
   `previous` và smoke lại. Lỗi ingress xử lý bằng bản sao cấu hình route/DNS
   trong cửa sổ thay đổi được duyệt; rollback file không sửa DNS. Nếu chưa có
   bản phục hồi đã thử, không cutover. Không build lại từ HEAD để rollback.
7. **Owner xử lý dịch vụ cũ** sau khi xác nhận đúng VM, HTTPS, không còn traffic
   hoặc chức năng phụ thuộc và có đường phục hồi. Kiểm riêng site/domain, hooks,
   GitHub App, environment/secrets và required checks; chỉ vô hiệu hóa phần
   chuyên dụng đã xác định, không revoke quyền dùng chung hay bypass protection.
   Ghi bằng chứng đã redact và các mục chưa đủ quyền; sửa repo không tự gỡ
   tích hợp bên ngoài.

[Checklist release](tv4-checklist.md) tách bàn giao hosting khỏi nghiệm thu nhóm.
Workflow `.github/workflows/verify-release.yml` chỉ xác minh release GHCR.
Compose smoke bên dưới kiểm container riêng trong CI; proxy của container đó
không phải cấu hình Nginx trên VM frontend.

## CI và phát hành image

`TV4 CI` giữ các suite contracts/backend/frontend và BE08 reusable gate.
Job `containers` build ba image, kiểm tra release/migration và chạy Compose
smoke cô lập. Khi push `Dev`, lưu đúng image đã smoke. Chỉ job `publish`,
sau tất cả gate thành công, được ghi GHCR bằng `GITHUB_TOKEN` với `packages: write`.

Ba package là `ghcr.io/se2026-21-1/dao-budget-simulator/{frontend,api,indexer}`.
Tag dùng full commit SHA; không dùng `latest`. Artifact `release-<SHA>/manifest.json`
chỉ xuất hiện sau cả ba push thành công, chứa repository, SHA, run ID, ba digest
và migration fingerprint. Artifact giữ 90 ngày; công cụ từ chối artifact hết hạn,
không bỏ qua provenance. Không sửa tay digest để hợp thức hóa release cũ.

CI xanh hoặc có manifest không tự chứng minh release-ready, peer approval,
nghiệm thu Sepolia hay UI/wallet end-to-end. Cần đọc bằng chứng đúng revision.

## Xác minh release thủ công

Workflow nhận một input `sha` là full commit SHA:

1. Chỉ nhận run `TV4 CI`, event push, branch `Dev`, completed/success, cùng repository/SHA.
2. Tải manifest từ chính run đó; xác minh provenance và đủ ba digest.
3. Checkout source đúng SHA, kiểm migration fingerprint và cú pháp Compose.
4. Pull cả ba image đã phát hành; lưu artifact xác minh và đăng xuất GHCR.

Workflow không SSH, không thay đổi server và không deploy contract.
Nó cần tồn tại trên default branch để xuất hiện trong giao diện workflow_dispatch;
đưa workflow lên default branch theo quy trình review của repository.

Có thể xác minh qua CLI sau khi có release thật và `GH_TOKEN` đã được cấp quyền
đọc Actions phù hợp, không ghi token vào lệnh hoặc log:

```bash
mkdir -p /tmp/new-release
node scripts/cd/release.mjs download --sha FULL_SHA --manifest /tmp/new-release/manifest.json
node scripts/cd/release.mjs verify --sha FULL_SHA --manifest /tmp/new-release/manifest.json
```

`verify-local` chỉ kiểm cấu trúc và migration; không thay `verify` online hoặc
chứng minh CI thành công. Các kiểm tra provenance/GHCR vẫn được giữ.

## Compose smoke dùng chung

`deploy/compose.smoke.yml` kế thừa `deploy/compose.yml`; đây là topology test
cô lập trên runner. Giữ Dockerfiles và các helper migration, preflight, health,
smoke, release cùng regression tests vì chúng còn được CI sử dụng.
Frontend container nhận cấu hình công khai qua `/runtime-config.js` và
`globalThis.__DAO_PUBLIC_CONFIG__`, build với `VITE_CONTAINER_RUNTIME=1`.
Thiếu cấu hình live phải fail closed; không ghi RPC secret/private key/token
vào frontend hoặc `VITE_*`. Smoke không dùng caller database/RPC/config.

Kiểm tra delivery không cần deployment secrets, sau `npm ci`:

```bash
node --test scripts/cd/release.test.mjs deploy/operations.test.mjs
bash -n scripts/cd/container-smoke.sh
actionlint
docker compose -f deploy/compose.yml config --no-interpolate --quiet
```

Khi có Docker daemon được phép dùng, Node 24, Foundry 1.8.5 và submodules:

```bash
npm ci
git submodule update --init --recursive
bash scripts/cd/container-smoke.sh
```

Runner tự build images nếu không truyền `IMAGE_TAG`, tạo project/volume/Anvil
riêng và dọn chỉ tài nguyên test nó sở hữu. Nó kiểm migration, backup/checksum,
ledger, scope deployment, runtime public config, proxy error contract,
stale canonical heartbeat, nonroot, dữ liệu sau recreate PostgreSQL và đổi
cấu hình image A→B→A. B là cùng application code với label/config khác;
không chứng minh tương thích schema giữa hai revision ứng dụng khác nhau.
Manifest test chỉ là input helper, không phải release GHCR đã qua CI.

Smoke kiểm application readiness; API có thể publication ready nhưng
`status=degraded` do ancillary raw logs chưa decode. Giữ cảnh báo
`SMOKE_RAW_DECODE_INCOMPLETE`, không giả `rawDecodeComplete=true` hoặc hạ
health gate. Kết quả local, CI, GHCR và nghiệm thu nghiệp vụ phải ghi riêng.
