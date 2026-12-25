# TV4 — CI/CD OpenStack, GHCR và xác minh release

## ADR — Một đường triển khai frontend trên OpenStack (16/12/2026)

**Quyết định TV4:** dùng VM `dao-demo-fe-01` (Ubuntu 22.04), Nginx và Cloudflare
Tunnel đã có. GitHub Actions build một lần; VM chỉ kéo và kiểm artifact,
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
**Từ 25/12/2026 sơ đồ dưới đây là hệ thống đang chạy**, kể cả trang chính và Sepolia
([kết quả kiểm tra](evidence/release-20261226/README.md)).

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
  I -->|RPC chỉ đọc| S["Sepolia · 11155111"]
```

## Hướng dẫn triển khai và chuyển domain

**Đã thực hiện 25/12/2026.** Giữ các bước để dựng lại hoặc kiểm tra. Hai hostname độc lập xem
[đường đi đo trước khi chuyển](plan-a-infra.md). Trình duyệt tải FE rồi **tự gọi** API
qua HTTPS. `/api` cùng origin sẽ cần một đường FE → BE mới: `127.0.0.1`
trên FE không phải loopback BE; mở API ra mạng VM hoặc proxy vòng qua
edge sẽ thay ranh giới truy cập và quy ước URL của app. Không mở cổng,
không thêm `proxy_pass` hoặc wildcard CORS. [Nginx](../deploy/frontend/nginx.conf)
chỉ phục vụ `current` cho apex, preview và `localhost`, chuyển hướng `www`;
`/healthz` trả `ok`, `/api` và `/backend` trả 404.

Dùng **Networking → Tunnels → Published application routes** trên hai
tunnel đang nhận cấu hình từ xa. Hai mẫu dưới là mô hình **riêng từng
tunnel** để kiểm tra offline; không cài file local, chép token, thay toàn
bộ cấu hình hay tạo connector mới. Đối chiếu UUID và route thực tế trước;
giữ nguyên các cài đặt khác, không đặt path filter hay override HTTP Host.

**FE** — giữ preview, thêm apex và `www` trước catch-all:

```yaml
ingress:
  - hostname: dao-budget-simulator.xyz
    service: http://127.0.0.1:80
  - hostname: www.dao-budget-simulator.xyz
    service: http://127.0.0.1:80
  - hostname: fe-preview.dao-budget-simulator.xyz
    service: http://127.0.0.1:80
  - service: http_status:404
```

**BE** — chỉ sửa service của `api` từ `http://127.0.0.1:3000` sau duyệt BE
và khi stack mới đã đạt loopback. Mô hình này loại các route ngoài phạm vi;
không dùng nó để ghi đè rule `rpc` diễn tập. Không bật lại upstream RPC
nội bộ; owner cần rà soát và cách ly route cũ trước khi tái sử dụng cổng.

```yaml
ingress:
  - hostname: api.dao-budget-simulator.xyz
    service: http://127.0.0.1:3001
  - service: http_status:404
```

Kiểm từng mẫu lưu riêng bằng `cloudflared tunnel --config "$file" ingress validate`
và `cloudflared tunnel --config "$file" ingress rule "https://$host/$path"`.
Kỳ vọng đúng host → service, host lạ → 404. Đây không phải kiểm DNS hay TLS.
[Compose Sepolia](../deploy/compose.sepolia.yml) đặt `API_CORS_ORIGINS` đúng
`https://dao-budget-simulator.xyz,https://fe-preview.dao-budget-simulator.xyz`.
Dùng [approved_runtime](../deploy/frontend/README.md#selecting-a-release-and-runtime)
`live` với `VITE_API_BASE_URL=https://api.dao-budget-simulator.xyz` **không**
`/api`, `11155111`/`Sepolia`, tên deployment BE và năm địa chỉ từ cùng packet.
Không pin runtime nếu thiếu packet hoặc trước khi API HTTPS đạt.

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
3. **BE trước, FE sau.** Cần [quyền BE và rebuild riêng](#openstack-be--chuẩn-bị-sepolia-chưa-kích-hoạt).
   Kiểm API ở `:3001` rồi mới đổi route BE, kiểm lại HTTPS theo cùng runbook.
   Kiểm archive, runtime công khai, `nginx -t`
   trước reload khi đổi cấu hình, chuyển release atomic, smoke loopback với Host
   đích rồi HTTPS `fe-preview.dao-budget-simulator.xyz`. Hai hostname dùng cùng
   `current`: sau cutover, đổi release cũng đổi apex; không thử fixture trên
   origin đang phục vụ live. Không dùng fixture thay cho app live hiện hữu.
4. **Chặn nếu chưa đủ điều kiện live.** Kiểm [API và CORS](stable-api-tunnel.md)
   từ đúng origin, dữ liệu và manifest. Không có proxy `/backend` hoặc `/api`
   trên FE. Anvil `31337` chỉ cho development/local/rehearsal. Sepolia cần
   [#20 và phê duyệt riêng](sepolia-deployment.md); CI/CD không cấp quyền ký,
   chi gas hoặc broadcast.
5. **Chỉ khi owner duyệt cutover** và preview live đạt, kiểm chứng chỉ edge,
   ép HTTPS, không cache hay biến đổi HTML/runtime/release/API. Thay A apex
   và CNAME `www` của Netlify bằng CNAME proxied tới **cùng**
   `<UUID-FE>.cfargotunnel.com` (apex flattening). [Dashboard có thể tự tạo
   DNS khi thêm route](https://developers.cloudflare.com/tunnel/concepts/routing/):
   xử lý xung đột trong cửa sổ này, không thay `api`, mail hoặc nameserver.
   `www` phải 301 tới `https://dao-budget-simulator.xyz$request_uri`. Lặp
   [smoke công khai](test-plan.md#9-nghiệm-thu-frontend-openstack) trên apex,
   so SHA/digest với origin, kiểm CORS và theo dõi lỗi qua thời gian TTL cũ.
6. **Nếu lỗi**, dừng promotion, khôi phục release OpenStack đã kiểm bằng
   `previous` cùng deployment Sepolia và smoke lại. Khôi phục đúng các route,
   giá trị DNS, TTL và trạng thái proxy đã lưu **chỉ theo phương án owner duyệt**;
   không mặc định dùng lại Netlify hay chuyển live về `:3000` Anvil. Nếu chưa
   có phương án đã thử cho cả FE/BE, không cutover. Không build lại từ HEAD.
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

## OpenStack BE — chuẩn bị Sepolia, chưa kích hoạt

[Compose Sepolia](../deploy/compose.sepolia.yml) kế thừa ba service từ
`deploy/compose.yml`, chạy **riêng** bằng `-f deploy/compose.sepolia.yml`,
không ghép hai file bằng `-f`. Project `dao-sepolia`, volume
`dao-sepolia_postgres-data`, network DB nội bộ; chỉ API publish
`127.0.0.1:3001` → `3000` trong container. Không đụng cổng host 3000, Anvil,
CD, tunnel, DNS, firewall hay frontend. Không có quyền ký/gửi giao dịch.
Thiếu release, handoff thật, RPC, phê duyệt DB hoặc quyền vận hành thì dừng.
Stack này đã chạy từ 25/12/2026; phần dưới là cách dựng lần đầu.

**Kiểm tra tĩnh, không secret, không cần daemon** (Compose ≥2.24.4): dùng thư mục
tạm có cả hai file Compose cùng cấp, không dùng `.env` thực. Lệnh sau chỉ đọc
model; giá trị kiểm tra không phải cấu hình chạy:

```bash
env -i PATH="$PATH" HOME="$HOME" POSTGRES_USER=test POSTGRES_PASSWORD=test POSTGRES_DB=test \
  API_CURSOR_SECRET=test CHAIN_ID=11155111 DEPLOYMENT_ID=test RPC_URL=https://rpc.invalid \
  FRONTEND_IMAGE=test-frontend API_IMAGE=test-api INDEXER_IMAGE=test-indexer \
  DEPLOY_SHARED_DIR=/tmp/public BE06_APPROVED_PROVENANCE_SHA256=test BE06_AT_BLOCK=1 \
  BE06_APPROVED_SOURCE_COMMIT=source BE06_APPROVED_MANIFEST_SHA256=manifest \
  docker compose --env-file /dev/null -f deploy/compose.sepolia.yml config --format json |
  jq -e '.name=="dao-sepolia" and (.services|keys)==["api","indexer","postgres"]
    and .volumes["postgres-data"].name=="dao-sepolia_postgres-data"
    and ([.services[].ports[]? | [.host_ip,.published,.target]]==[["127.0.0.1","3001",3000]])
    and (.services.api.environment.API_CORS_ORIGINS=="https://dao-budget-simulator.xyz,https://fe-preview.dao-budget-simulator.xyz")
    and (.services.api.environment.RPC_URL==null and .services.postgres.environment.RPC_URL==null)
    and (.services.indexer.environment.RPC_URL=="https://rpc.invalid")
    and (.services.indexer.environment|.BE06_APPROVED_SOURCE_COMMIT=="source" and .BE06_APPROVED_MANIFEST_SHA256=="manifest")
    and ([.services.indexer.volumes[].target]|sort)==["/run/dao/bundle","/run/dao/indexer.json","/run/release/manifest.json"]
    and all(.services[]; .restart=="unless-stopped" and .healthcheck.test!=null and .logging.options["max-file"]=="3")'
```

**Đầu vào sau khi có phê duyệt riêng:**

1. Dùng `download` và `verify` bên trên với `--migrations database/migrations`
   cho bước `verify`, tại checkout đúng SHA **đã chứa preflight Sepolia**.
   Giữ cặp `manifest.json` (release GHCR) và `release.env` sinh ra; không sửa
   digest, không dùng tag hoặc image cũ. Không chạy frontend.
2. Tách [bundle SC10 và rebuild BE06](be06.md#sepolia-complete-public-export-intake)
   khỏi release GHCR. TV2 bàn giao dump PostgreSQL đã kiểm checksum và thử restore,
   từ **target mới** rebuild thành công tại H, cùng report `rebuilt`, H/hash,
   manifest SHA256, K=2, `be06Verification=verified` và schema fingerprint
   đã đối chiếu độc lập. Không dùng DB Anvil, fixture, metadata chèn tay hoặc
   target lỗi/pending. Không chạy migration trước rebuild vì BE06 đòi DB trống.
3. Dưới `DEPLOY_SHARED_DIR` tuyệt đối riêng cho revision này, đặt `manifest.json`
   của GHCR, `bundle/` nguyên vẹn (`complete.json`, manifest, provenance, năm ABI;
   riêng bundle SC10 v1 có thêm proof), `indexer.json` chỉ chứa cấu hình công khai; phải đọc được bởi
   user `node`, không ghi đè tại chỗ. Theo [mẫu](../indexer/config/example.json)
   nhưng **bỏ `rpcUrl`**, dùng `chainId="11155111"`, `deploymentId` là chuỗi
   ID SQL `target.deploymentId`, `contracts` đúng bốn descriptor `scope.contracts`
   từ report (GOV chỉ phục vụ API), `fromBlock` theo `scanFromBlock` hoặc min
   block bốn role, `toBlock="latest"`, `confirmations=2`. Nếu RPC giới hạn dải
   `eth_getLogs`, đặt `batchSize` không vượt quá số block được phép.
4. File `backend.env` ngoài Git, mode 0600: `DEPLOY_SHARED_DIR`, `CHAIN_ID=11155111`,
   `DEPLOYMENT_ID` là **tên** `target.deploymentName`, `BE06_AT_BLOCK` là H đã
   nghiệm thu, `BE06_APPROVED_PROVENANCE_SHA256` do bên độc lập duyệt (không
   tự lấy từ bundle), `BE06_APPROVED_SOURCE_COMMIT` và `BE06_APPROVED_MANIFEST_SHA256`
   lấy từ bản công bố manifest, `POSTGRES_USER`, `POSTGRES_DB`, `POSTGRES_PASSWORD`
   riêng, dùng ký tự URL-safe, `API_CURSOR_SECRET` ngẫu nhiên ổn định ≥32 byte,
   `RPC_URL` HTTPS riêng có historical logs/state, receipts và EIP-1898.
   Chỉ indexer nhận RPC; không đưa vào `VITE_*`, JSON, log hay argv. Không
   dùng `config` không `--quiet`, `inspect` hoặc `set -x` với secret thật.

**Chỉ khi được phép thao tác BE**: shell sạch, không export biến trùng tên
(đặc biệt image), `$release` và `$private` là thư mục tuyệt đối ngoài Git.
Xác nhận cổng 3001 còn trống, project/volume không trùng stack khác. Dừng ngay
khi lệnh lỗi. Lần đầu, restore dump vào DB Sepolia **mới trống**; dump phải
được cấp quyền đọc riêng cho UID `node` trong lần kiểm backup. Không chạy lại
restore/baseline trên DB đã tracked.

```bash
dc=(docker compose -p dao-sepolia --env-file "$private/backend.env" \
    --env-file "$release/release.env" -f deploy/compose.sepolia.yml)
"${dc[@]}" config --quiet
"${dc[@]}" pull
"${dc[@]}" up -d --wait postgres
"${dc[@]}" exec -T postgres sh -ec 'exec pg_restore --exit-on-error --single-transaction \
  --no-owner --no-acl -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < "$private/be06.dump"
"${dc[@]}" run --rm --no-deps -T -v "$private/be06.dump:/run/be06.dump:ro" indexer \
  node deploy/migrate.mjs --approve --backup /run/be06.dump --backup-sha256 "$approved_backup_sha256" \
  --baseline 005_be07.sql --schema-fingerprint "$approved_schema_fingerprint"
```

Giữ backup riêng trước mỗi nâng cấp; migration mới cần review và phê duyệt
riêng. Full preflight (không `--metadata-only`) kiểm digest, ledger và schema,
bundle/ABI, năm role, chain và receipts. Indexer kiểm lại trước mỗi `--worker`.
API chờ worker healthy; cả ba dùng `unless-stopped`, log local tối đa 3 × 10 MiB
mỗi service. Health lỗi không tự restart container đang chạy.

Indexer chỉ healthy sau khi preflight xong và đã đuổi kịp chain từ H. Với RPC
công khai đo được khoảng 7 block mỗi giây, tức gần 20 phút cho một ngày chênh
lệch. `start_period` là 20 phút; nếu H cũ hơn, khởi động riêng `indexer`, chờ
healthy rồi mới bật `api`.

```bash
"${dc[@]}" run --rm --no-deps -T indexer node deploy/preflight.mjs
"${dc[@]}" up -d --wait --wait-timeout 1500 indexer api
"${dc[@]}" ps
base=http://127.0.0.1:3001  # sau duyệt và đổi route, lặp với https://api.dao-budget-simulator.xyz
for origin in https://dao-budget-simulator.xyz https://fe-preview.dao-budget-simulator.xyz https://other.invalid; do
  for endpoint in health summary; do
    request=(-q -sSiG --max-time 15 -H "Origin: $origin" --data-urlencode chainId=11155111
      --data-urlencode "deploymentId=${deployment_name:?}" "$base/api/$endpoint")
    curl "${request[@]}" -X OPTIONS -H 'Access-Control-Request-Method: GET' \
      -H 'Access-Control-Request-Headers: content-type'
    curl "${request[@]}"
  done
done
```

`$deployment_name` lấy từ report. Hai origin đầu cần OPTIONS 204 (cho GET,
`content-type`), GET 200 JSON, `Vary: Origin` và `Access-Control-Allow-Origin`
đúng origin; origin khác cần 403 cho cả hai, không ACAO.
Yêu cầu `database=up`, `indexer=synced`, `publication=ready`, đúng chain/name,
heartbeat mới, raw và projection cùng H/hash, K2, revision và các
[endpoint đọc](api.md) cùng snapshot; ghi riêng cảnh báo decode. Không
chuyển public route, không coi health là nghiệm thu frontend hoặc #20.

**Rollback:** khi proof, health hoặc dữ liệu sai, `"${dc[@]}" stop api indexer`;
giữ nguyên PostgreSQL, volume, backup và bằng chứng lỗi. Nếu schema tương thích,
chọn lại cặp release/config bất biến trước đó đã duyệt, giữ project và cursor
secret, khai báo lại `dc`, chạy full preflight rồi `up --wait` và kiểm tra lại.
Nếu schema không tương thích, giữ stack dừng; chỉ restore backup đã kiểm vào
volume mới cô lập khi được duyệt, không downgrade tại chỗ, `down -v`, prune,
khởi động lại Anvil hay đổi CD pin.

### Nâng cấp và rollback backend

Đã dùng để chuyển `61575e16` → `6fcfc19e` ngày 25/12/2026 (gián đoạn 11,1 giây).
Áp dụng khi bản mới **không** đổi migration; nếu đổi thì cần review schema riêng.

1. Tải và xác minh release đúng SHA bằng `release.mjs download` và `verify`. Để ở thư mục mới, không sửa bản đang chạy.
2. So `migrationSet` và file Compose với bản đang chạy. Khác thì dừng.
3. `pg_dump -Fc`, kiểm bằng `pg_restore --list`, lưu SHA-256 cùng cấu hình cũ.
4. Tạo `DEPLOY_SHARED_DIR` mới: manifest của release mới, `bundle/` và `indexer.json` giữ nguyên.
5. `pull` image và chạy `preflight.mjs` với cấu hình mới khi bản cũ vẫn phục vụ. Preflight có thể đụng khóa với indexer (`40001`); chạy lại, không bỏ qua.
6. Đổi cấu hình rồi `up -d --wait --wait-timeout 1500 indexer api`. Giữ project, volume, tên deployment và `API_CURSOR_SECRET`; không khởi động lại PostgreSQL.
7. Kiểm API qua HTTPS: health, CORS, block và số dư; so với chain.

Rollback: đặt lại cặp cấu hình và release trước đó, chạy lại bước 6 và 7. Dữ liệu không đổi vì hai bản dùng chung schema.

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
