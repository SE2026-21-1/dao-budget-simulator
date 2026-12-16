# TV4 — CI, GHCR và xác minh release

## Phạm vi hiện hành

Hạ tầng staging cũ đã được rút khỏi phạm vi theo [issue #56](https://github.com/SE2026-21-1/dao-budget-simulator/issues/56),
đóng ngày 23/11/2026; không khôi phục staging đó.
Frontend preview OpenStack được cấp phạm vi riêng ngày 09/12/2026:
xem [kiến trúc, policy và runbook](../deploy/frontend/README.md) và
[evidence](evidence/frontend-openstack-20261209/README.md).
Luồng này tái sử dụng artifact CI, chỉ phục vụ static preview qua Nginx/Tunnel;
không đổi domain chính thức/Netlify hoặc bật backend/Sepolia.
Workflow `.github/workflows/verify-release.yml` vẫn chỉ xác minh release.

GHCR, Compose CI và Sepolia [#20](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20)
là các phạm vi riêng. Không xóa package, database, volume hoặc cấu hình
production/static hosting khi dọn phần server không còn dùng.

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

**Kiểm tra tĩnh, không secret, không cần daemon** (Compose ≥2.24.4): dùng thư mục
tạm có cả hai file Compose cùng cấp, không dùng `.env` thực. Lệnh sau chỉ đọc
model; giá trị kiểm tra không phải cấu hình chạy:

```bash
env -i PATH="$PATH" HOME="$HOME" POSTGRES_USER=test POSTGRES_PASSWORD=test POSTGRES_DB=test \
  API_CURSOR_SECRET=test CHAIN_ID=11155111 DEPLOYMENT_ID=test RPC_URL=https://rpc.invalid \
  FRONTEND_IMAGE=test-frontend API_IMAGE=test-api INDEXER_IMAGE=test-indexer \
  DEPLOY_SHARED_DIR=/tmp/public BE06_APPROVED_PROVENANCE_SHA256=test BE06_AT_BLOCK=1 \
  docker compose --env-file /dev/null -f deploy/compose.sepolia.yml config --format json |
  jq -e '.name=="dao-sepolia" and (.services|keys)==["api","indexer","postgres"]
    and .volumes["postgres-data"].name=="dao-sepolia_postgres-data"
    and ([.services[].ports[]? | [.host_ip,.published,.target]]==[["127.0.0.1","3001",3000]])
    and (.services.api.environment.API_CORS_ORIGINS=="https://dao-budget-simulator.xyz,https://fe-preview.dao-budget-simulator.xyz")
    and (.services.api.environment.RPC_URL==null and .services.postgres.environment.RPC_URL==null)
    and (.services.indexer.environment.RPC_URL=="https://rpc.invalid")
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
   của GHCR, `bundle/` nguyên vẹn (`complete.json`, manifest, proof, provenance,
   năm ABI), `indexer.json` chỉ chứa cấu hình công khai; phải đọc được bởi
   user `node`, không ghi đè tại chỗ. Theo [mẫu](../indexer/config/example.json)
   nhưng **bỏ `rpcUrl`**, dùng `chainId="11155111"`, `deploymentId` là chuỗi
   ID SQL `target.deploymentId`, `contracts` đúng bốn descriptor `scope.contracts`
   từ report (GOV chỉ phục vụ API), `fromBlock` theo `scanFromBlock` hoặc min
   block bốn role, `toBlock="latest"`, `confirmations=2`.
4. File `backend.env` ngoài Git, mode 0600: `DEPLOY_SHARED_DIR`, `CHAIN_ID=11155111`,
   `DEPLOYMENT_ID` là **tên** `target.deploymentName`, `BE06_AT_BLOCK` là H đã
   nghiệm thu, `BE06_APPROVED_PROVENANCE_SHA256` do bên độc lập duyệt (không
   tự lấy từ bundle), `POSTGRES_USER`, `POSTGRES_DB`, `POSTGRES_PASSWORD`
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

```bash
"${dc[@]}" run --rm --no-deps -T indexer node deploy/preflight.mjs
"${dc[@]}" up -d --wait --wait-timeout 300 indexer api
"${dc[@]}" ps
for origin in https://dao-budget-simulator.xyz https://fe-preview.dao-budget-simulator.xyz https://other.invalid; do
  curl -sSiG http://127.0.0.1:3001/api/health -H "Origin: $origin" \
    --data-urlencode chainId=11155111 --data-urlencode "deploymentId=$deployment_name"
done
```

`$deployment_name` lấy từ report. Hai origin đầu cần 200 và
`Access-Control-Allow-Origin` đúng origin; origin khác cần 403, không ACAO.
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
