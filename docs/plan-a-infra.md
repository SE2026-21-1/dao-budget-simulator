# Plan A §9 — hai VM OpenStack hiện có

## 20/12/2026, 03:23–03:30 UTC · HOLD activation, chỉ đọc

**API công khai đã trả lời, nhưng vẫn là Anvil cũ.** HTTPS 530/1033 lúc
02:39–02:41 UTC không còn tái hiện trong mẫu mới. Chưa chuyển domain, bật stack,
sửa DNS, thay pin hay chứng minh sẵn sàng Sepolia. Đây là điều kiện activation,
không phải điều kiện tạo ví offline.

| Thành phần | Hiện tại | Cần đạt | Vấn đề | Cách xử lý |
|---|---|---|---|---|
| `dao-demo-01` | Libvirt running, SSH khớp; 2 vCPU, RAM available 1417/1963 MiB, không swap, `/` còn 12/20 GiB. Docker 29.10.1 active, Compose 5.8.0, timer CD disabled/inactive. | Đủ tải cho DB riêng, worker và backup | Số đo nhàn rỗi, chưa biết dung lượng khi rebuild | Ước tính DB, image, dump và phần trống restore trước khi cấp quyền |
| PostgreSQL | `pg_isready` nhận kết nối, `dao-demo-postgres-data`; không thấy listener host 5432 | DB Sepolia riêng, rebuild verified, restore đã thử | DB cũ không phải nguồn Sepolia; chưa thấy volume `dao-sepolia_postgres-data` | TV2 kiểm packet, H/hash, K2, dump và restore cô lập |
| API, worker | `dao-demo-api` healthy `127.0.0.1:3000`, chưa nghe `:3001`; indexer exited 0, Anvil exited 2 | Một worker synced, API Sepolia `127.0.0.1:3001` | `31337/dao-demo-anvil`, DB up, publication ready nhưng **degraded/lagging**, H=19, K=0; heartbeat 30/11 | Không restart Anvil; dùng [stack riêng](cicd.md#openstack-be--chuẩn-bị-sepolia-chưa-kích-hoạt) |
| `dao-demo-fe-01` | Libvirt running, SSH khớp; 1 vCPU, RAM available 284/454 MiB, swap dùng 13/511 MiB, `/` còn 1,6/4,7 GiB. Nginx 1.18 và cloudflared 2026.12.0 active, timer CD disabled/inactive. | Chỉ phục vụ qua tunnel | Có wildcard IPv4/IPv6 `:80` dù file site chỉ định loopback | Owner kiểm default site và security group; không mở thêm port |
| FE preview | `current` `3a6ffc8e653d160de042afb6d541899a9dfe2e48`, `previous` `6447755`, cùng runtime fixture | Live và rollback cùng deployment Sepolia | Không có `previous` live đã kiểm | Duyệt runtime từ packet, thử rollback trước cutover |
| Candidate trên VM | `/srv/dao-frontend/candidates` có ZIP `3a6ffc8`, `00deb8c`; `/srv/dao-sepolia/candidates` có template `f00c537`, manifest `00deb8c` | Đúng Dev push đã qua gate | Không thấy bản `fa368e5` ở đây; staging local không tự cập nhật VM | Kiểm lại artifact, release và quyền trước khi stage; không promote candidate cũ |
| Apex, `www` | Vẫn **Netlify**, `/` 200, `www` 301 giữ path/query; `/release.json`, `/healthz`, deep link trên apex 404 | Cùng VM với preview | DNS chưa chuyển, không phải lỗi Nginx | [Cutover sau duyệt, rồi tách Netlify](cicd.md#hướng-dẫn-triển-khai-và-chuyển-domain) |
| API HTTPS, CORS | Apex GET/OPTIONS 200/204, preview 403/403; cùng kết quả loopback | Apex và preview đều 200/204 | Allowlist cũ không cho preview | Kiểm allowlist stack Sepolia ở `:3001` rồi tại HTTPS, không mở CORS trên FE |

### Đường đi yêu cầu và phạm vi chứng cứ

- **DNS:** NS `dina.ns.cloudflare.com` và `donovan.ns.cloudflare.com`.
  `dig +norecurse @dina.ns.cloudflare.com` (cờ `aa`, TTL 300): apex A
  `75.2.60.5`, không AAAA; `www` CNAME `dao-budget-simulator.netlify.app.`.
  `fe-preview` và `api` cùng A `104.21.15.17`, `172.67.161.5`, AAAA
  `2606:4700:3035::6815:f11`, `2606:4700:3036::ac43:a105`. Không thấy
  CNAME đích sau proxy; kiểm lại trong zone, không dùng IP anycast làm origin.
- **Preview:** trình duyệt → edge HTTPS → tunnel FE → `127.0.0.1:80` →
  Nginx `current`. Host apex và preview ở loopback trả `/healthz` 200,
  `/api/health` 404 và `/proposals/123?tab=details` đúng `index.html`;
  `www` 301 giữ path/query. Qua HTTPS preview, cùng kết quả và SHA-256 của
  HTML, runtime, `release.json`, `index-C31WjPrs.js`, `index-fev7LRPj.css`
  khớp file trong VM. JS/CSS 200 immutable, HTML no-store/no-transform.
  File site và agent trùng hash repo ghi dưới đây; SHA-256 runtime hai slot
  `908fc1f06c3b7e286e7a316bacbf2ab46fe4c222a39e61981d523b0a554c44f7`.
- **API:** trình duyệt live gọi riêng `api.dao-budget-simulator.xyz` →
  edge → named tunnel BE → `127.0.0.1:3000` → API → PostgreSQL, **không**
  qua Nginx FE. Fixture preview không chứng minh đường này. Kiểm
  `GET` và `OPTIONS` (`GET`, `content-type`) cho `/api/health`, `/api/summary`
  với `chainId=31337&deploymentId=dao-demo-anvil`, cả loopback và HTTPS.
  Chỉ apex trong bốn Origin thử có ACAO đúng và `Vary: Origin`; preview,
  `www`, `https://other.invalid` đều 403 không ACAO, `INVALID_ARGUMENT`
  “Origin không được cấu hình.” Đúng [nhánh chặn của API](../indexer/api/server.ts),
  không phải lỗi tunnel. Không đọc env để suy toàn bộ allowlist.
  Health loopback và HTTPS cùng H/hash và revision `f6a85b70-b30d-4b15-9432-f7a364b71915`.
  Lặp GET health với `curl --resolve` trên cả hai A lúc 03:30: TLS hợp lệ,
  apex 200, preview 403, không khẳng định mọi PoP đều đã phục hồi.
- **Netlify:** không có `netlify.toml` hay workflow deploy Netlify trong
  checkout `51aac83`. Vẫn có commit status `netlify/dao-budget-simulator/deploy-preview`
  success trên `51aac83` và `fa368e5`, [bot trên #120](https://github.com/SE2026-21-1/dao-budget-simulator/pull/120#issuecomment-7879495073).
  `Dev` trả `protected=false`, branch rules `[]`; API hooks và required
  status checks trả 404, không kết luận đã gỡ integration. Owner kiểm App,
  site, automatic builds và hooks trong dashboard, không xóa project.

| Connector quan sát trên VM (tiền tố tunnel / connector) | `/ready` · HA | Ingress nhận được, không override Host hay lọc path |
|---|---|---|
| FE `3df91b70` / `5f267f2b`, loopback `:20241` | 200 · 4 | v1 `fe-preview` → `http://127.0.0.1:80`, còn lại 404; chưa có apex/`www` |
| BE named `0a9ce7f3` / `95c25730`, loopback `:20242` | 200 · 4 | v2 `api` → `http://127.0.0.1:3000`, `rpc` → `http://127.0.0.1:8546`, còn lại 404. Không listener 8545/8546; không bật RPC nội bộ sau route này |
| BE cũ `d544e798` / `6decdb44`, `*:20241` | 503 · 0 | Không dùng để chuyển API. Owner kiểm giới hạn truy cập metrics wildcard |

ID từ chẩn đoán loopback, không phải bản ghi công khai. Đối chiếu UUID đầy đủ
`/diag/tunnel` với Networking → Tunnels và DNS trong đúng tài khoản trước khi
thao tác. [Cloudflare 1033](https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-1xxx-errors/error-1033/)
nghĩa là edge không tìm được connector khỏe cho tunnel đích, trước CORS.
Không có lịch sử zone/edge để kết luận sai CNAME, lỗi kết nối hay quy trách
nhiệm cho connector cũ. Không đổi DNS hoặc restart dựa trên 1033 trước đó.

### Đối chiếu SHA-256 BE và candidate

Hai digest API/indexer khớp manifest cục bộ `d63842ae50dc9a29a42529ce7cd08ca7c569759e`
trong `dao-demo/cd`, không phải bằng chứng release Sepolia đã duyệt.

| Đối tượng | SHA-256 |
|---|---|
| API cũ | `abb9286f0f284b12257423630621f0949a71248882c20a00df1b4f6fe8d10665` |
| Indexer đã dừng | `976415b7cc14e6d0ed04f1e2c8862329c50503cc0b6e200aef5a69e2d35dc157` |
| PostgreSQL | `882236b897e39051d2368c5ccc6cda944904723506b2dfc97f2a8f5bc9afa382` |
| Named tunnel BE | `55c7e3e8d89d5e8d20b75a82f3602cbf98e06db406e73e282073cfdc5a9a3af6` |
| `/opt/dao-demo-cd/compose.yml` (khác template Anvil checkout) | `75b4d91b58c76a19b3280b5a3918a945d0db23f2b0775618cf03d65eb68e48b7` |
| File gắn tại `/run/dao/indexer.json` của API | `58d567245fefdb555402e533f20ffc3d91a0f2a73df7857201dceba8200a3bd7` |
| `00deb8c` manifest BE trên VM (không phải ZIP) | `8e4df1008fc47906bfe51c4c388b8890253f4297de5555fcf297fbb195588ecc` |

ZIP FE `00deb8c` trên VM khớp digest Actions `17093960130` ở bảng lịch sử
bên dưới. Compose Sepolia trong cả hai candidate `/srv` khớp template repo.
Không đọc secret hoặc thay đổi các thư mục đó.

### Kiểm thử cô lập, không bật tunnel hay deploy

- Nginx 1.24: `python3 -B deploy/frontend/test_nginx.py --nginx "$nginx" --mime-types "$mime"`
  **8/8**, gồm `nginx -t`, `/healthz`, SPA, redirect, static, runtime,
  không trả SPA cho API, cấu hình lỗi bị từ chối. Chạy trên loopback cổng cao,
  không phải reload Nginx 1.18 của guest.
- `cloudflared` 2026.9.3 `ingress validate` **2/2**, `ingress rule` **10/10**
  cho hai [mẫu độc lập](cicd.md#hướng-dẫn-triển-khai-và-chuyển-domain) ×
  apex, `www`, preview, `api`, `other.invalid`. Compose 5.5.1 `config`
  đạt kiểm tra network DB nội bộ, cổng, volume, health, RPC và hai Origin.
- Node 24.15.0, PostgreSQL 16.16 tạm: `node --import tsx --test --test-name-pattern='^six endpoints' tests/api/server.test.mjs`
  đạt **1/1**. Cùng DB fixture `31337/be05-http-integration`, dùng
  `createApiServer` với allowlist lấy từ model Compose; ma trận hai endpoint,
  bốn Origin và hai method như trên đạt **16/16** trực tiếp và **16/16** qua
  [proxy CI](../scripts/cd/container-frontend.mjs) `/backend/api/` (chỉ đổi
  listener sang loopback cổng tạm). Apex/preview 200/204, `www`/ngoài 403.
  DB up, publication ready, fixture có lỗi decode cố ý; không chứng minh
  Sepolia, TLS live hay proxy trên VM FE.

## Mốc lịch sử trước khi VM hoạt động lại

**18/12/2026, 06:07–06:09 UTC · Chưa thể chuyển sang Sepolia.** Không khởi động VM, sửa runtime, đọc secret, đổi pin/DNS hay kích hoạt CD. Không dùng Netlify làm đích triển khai.

| Đo chỉ đọc | Kết quả |
|---|---|
| Host `virsh -c qemu:///system dominfo`, `domblkinfo … vda --human` | Đối chiếu UUID theo [inventory](evidence/tv4-continuation-20261209/current-readiness.md): `dao-demo-01` **shut off**, 2 vCPU, 2048 MiB, vda cấp phát 17,446/20 GiB; `dao-demo-fe-01` **shut off**, 1 vCPU, 512 MiB, 3,502/5 GiB. Dùng số đo thay vì giả định FE đã nâng RAM. Không suy dung lượng trống trong guest từ vda. |
| `df -h /`, `free -m` trên host; SSH hai [đích đã ghi](evidence/tv4-architecture-20261210/runtime-installation.md) | Host còn 38 GiB, RAM available 1872 MiB, swap dùng 3428/16383 MiB. Cả hai SSH `No route to host` (255), không chạy lệnh guest. Chưa đo lại disk/RAM/swap guest, Docker, PostgreSQL, Nginx, connector, timer, candidate, runtime, checksum cài đặt hay rollback. |
| GET HTTPS không bỏ kiểm TLS | [Apex](https://dao-budget-simulator.xyz/) 200 `server: Netlify`, `/release.json` 404. [Preview](https://fe-preview.dao-budget-simulator.xyz/) và [API](https://api.dao-budget-simulator.xyz/) đều Cloudflare 530, mã 1033 tại `/`; preview `/release.json` và [health scope Anvil cũ](https://api.dao-budget-simulator.xyz/api/health?chainId=31337&deploymentId=dao-demo-anvil) cũng 530. Không xác nhận được origin, CORS hay phiên bản live. |
| RPC từ máy kiểm tra | `eth_chainId` tại `https://ethereum-sepolia-rpc.publicnode.com` trả `0xaa36a7` (11155111). Không chứng minh kết nối từ VM, RPC riêng của indexer hay khả năng đọc lịch sử. |

## Những gì có thể dùng lại

- [#100](https://github.com/SE2026-21-1/dao-budget-simulator/pull/100) exporter/coordinator và [#103](https://github.com/SE2026-21-1/dao-budget-simulator/pull/103) replay journal Option C qua BE06/Chrome đã merge. [Diễn tập](sc10-deployment-architecture.md) không phải deployment packet Sepolia thật.
- [#101](https://github.com/SE2026-21-1/dao-budget-simulator/pull/101) ghi nhận candidate FE ngoài đường chạy, hai bản `current`/`previous` kiểm 12/12 mỗi bản nhưng đều **fixture**. [#102](https://github.com/SE2026-21-1/dao-budget-simulator/pull/102) chuẩn bị Compose BE riêng, báo cáo restore DB lịch sử trên PostgreSQL 18.4 cô lập (17 bảng, 5 migration, 18 block, 18 raw event). Không phải rollback Sepolia đã thử. Đây là bằng chứng trước khi VM tắt, không phải kiểm chứng hôm nay.
- [TV4 CI push Dev 50005393966](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/50005393966), `00deb8c79e7e2ebf59219bb8a2c35f988e54edca`, 11/11 job thành công gồm Compose smoke và publish. Blob `ci.yml` là `d50d9fe1860092ebdcda681f814a1601d98f4729`. Không thấy run riêng frontend CD trong danh sách push SHA này. Chưa xác nhận policy cài đặt, pull GHCR hoặc chọn bản phát hành.

Đã tải ZIP theo ID vào bộ nhớ, CRC đạt, kích thước và SHA-256 tính lại trùng Actions:

| Artifact | Byte · hết hạn UTC | SHA-256 ZIP |
|---|---|---|
| [FE 17093960130](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/50005393966/artifacts/17093960130) | 639944 · 31/12/2026 07:58:28 | `1cadbaf534c5c3fc8699b5cf23d0c7913f98d489b699cdccb61f82c50122816a` |
| [Release 17092564560](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/50005393966/artifacts/17092564560) | 514 · 17/03/2027 07:57:44 | `c980bcb0dac4481bef0e1ece08c3767620b07a131ed795536309fd53d83c1c89` |

FE: commit/event đúng SHA, `runtime-mode=required`, 10/10 file `dist` khớp `reports/dist.sha256` **trước** chèn runtime. Manifest release đúng repo/SHA/run, có ba image theo digest và `migrationSet`; không dùng hash ZIP thay digest image, fingerprint DB hoặc manifest contract.

## Kiểm tra lại khi chủ VM đã cho phép truy cập

Chạy Bash từ host có SSH agent và host key đã xác minh, theo địa chỉ trong tài liệu trên. Không tự bật VM. Chỉ liệt kê thư mục ứng viên và hash file triển khai công khai; nếu đường dẫn riêng khác, chủ VM kiểm trong đúng thư mục staging được cấp quyền. Không in env, policy, log, token hay nội dung runtime. Lỗi quyền hoặc thiếu file là **chưa kiểm được**, không phải đạt.

```bash
for target in '217 dao-demo-01' '232 dao-demo-fe-01'; do
  read -r suffix vm <<< "$target"
  ssh -F /dev/null -o BatchMode=yes -o IdentityFile=none -o ForwardAgent=no \
    -o StrictHostKeyChecking=yes -o UpdateHostKeys=no -o ConnectTimeout=5 \
    "ubuntu@192.168.248.$suffix" bash -s -- "$vm" <<'GUEST'
set -uo pipefail
[[ $(hostname -s) == "$1" ]] || exit 10
date -u; hostname -s; uptime; df -h /; df -i /; free -m
find /opt /srv "$HOME" -maxdepth 3 -type d \( -iname '*candidate*' -o -name releases \) -print
find /opt /srv "$HOME" -maxdepth 5 -type f -path '*candidate*/*' \
  \( -name compose.sepolia.yml -o -name compose.yml -o -name nginx.conf -o -name agent.py \) -exec sha256sum {} +
if [[ $1 == dao-demo-01 ]]; then
  systemctl show -p Id,ActiveState,UnitFileState docker cloudflared dao-demo-cd.timer dao-demo-cd.service
  sudo -n docker compose version
  sudo -n docker ps -a --format '{{.Names}} {{.Status}} {{.Ports}}'
  sudo -n docker inspect --format '{{.Name}} {{.Image}}' dao-demo-api dao-demo-indexer dao-demo-postgres dao-demo-named-tunnel
  sudo -n docker ps -a --filter volume=dao-demo-postgres-data --format 'DB cũ {{.Names}} {{.Status}}'
  sudo -n docker ps -a --filter volume=dao-sepolia_postgres-data --format 'DB Sepolia {{.Names}} {{.Status}}'
  ss -lnt | grep -E ':(3000|3001|5432|8545|8546|20241|20242) '
  curl -q -fsS --max-time 5 -o /dev/null -w 'connector %{http_code}\n' http://127.0.0.1:20242/ready
  curl -q -fsS --max-time 5 -o /dev/null -w 'old API %{http_code}\n' \
    'http://127.0.0.1:3000/api/health?chainId=31337&deploymentId=dao-demo-anvil'
else
  systemctl show -p Id,ActiveState,UnitFileState nginx cloudflared dao-frontend-cd.timer dao-frontend-cd.service
  nginx -v; cloudflared --version; ss -lnt | grep -E ':(80|20241) '
  curl -q -fsS --max-time 5 -o /dev/null -w 'connector %{http_code}\n' http://127.0.0.1:20241/ready
  sha256sum /opt/dao-frontend-cd/agent.py /etc/nginx/conf.d/dao-frontend-preview.conf
  for slot in current previous; do
    root=/opt/dao-frontend/$slot; readlink "$root"
    sha256sum "$root"/{release.json,runtime-config.js,index.html}
  done
  for host in fe-preview.dao-budget-simulator.xyz dao-budget-simulator.xyz; do
    for file in release.json runtime-config.js index.html; do
      for base in http://127.0.0.1 "https://$host"; do
        printf '%s %s %s ' "$host" "$base" "$file"
        curl -q -fsS --max-time 8 -H "Host: $host" "$base/$file" | sha256sum || echo 'INVALID: HTTP failed'
      done
    done
  done
fi
curl -q -fsS --max-time 8 https://ethereum-sepolia-rpc.publicnode.com \
  -H 'Content-Type: application/json' --data '{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}'
echo
GUEST
  echo "$vm transport_rc=$?"
done
```

So hash candidate với đúng revision đã stage, không tự đồng bộ. Với Dev `00deb8c`, SHA-256 `compose.sepolia.yml` là `b395d7f835231948a085322809dd2993f29822ec8025b1fa9ae1e7464e6c8ba6`, `compose.yml` là `0e96c0e6941b607d6d3132692757d5b57f617efefb97000ad94a8a4057c3ffb0`; `nginx.conf` là `f8d78172c7e67b6cc1bed460dbb940fc76e0be5d3446aefa9c8273b6a3b7e95f`, FE `agent.py` là `6a9be9d995bff8ee306a74fd1325da9d7e7f5a40d6aabe8640a86980e619cf14`. Mã SSH không thay kết quả từng lệnh. So hash runtime sau chèn với bản công khai đã duyệt, không với ZIP gốc.

## Khi có packet hợp lệ và quyền vận hành riêng

1. **BE:** theo [BE06 intake](be06.md#sepolia-complete-public-export-intake) và [runbook BE](cicd.md#openstack-be--chuẩn-bị-sepolia-chưa-kích-hoạt). Nhận bundle hoàn chỉnh, provenance duyệt độc lập, 5 ABI/địa chỉ và receipt. Rebuild DB trống riêng tới H, K2, xác nhận `verified`, hash, schema, dump/checksum và restore thử. Không migrate trước rebuild. Dùng [Compose riêng](../deploy/compose.sepolia.yml), release GHCR đã verify, `CHAIN_ID=11155111`, `DEPLOYMENT_ID=target.deploymentName`; `indexer.json` dùng **ID SQL** `target.deploymentId`, bốn role từ report, `confirmations=2`, `toBlock=latest`. Chỉ indexer nhận RPC riêng. Full preflight rồi một worker tiếp tục đồng bộ.
2. **API:** kiểm loopback `127.0.0.1:3001` theo lệnh CORS trong runbook; [tunnel cũ](stable-api-tunnel.md) trỏ `:3000`, không tự đi tới stack mới. Sau phê duyệt route, đối chiếu HTTPS `/api/health` và `/api/summary` ghim cùng H/hash/revision, đúng chain/name, K2, DB up, synced, publication ready, decode và CORS apex/preview.
3. **FE:** dùng [approved_runtime](../deploy/frontend/README.md#selecting-a-release-and-runtime) `live`, `11155111`, `Sepolia`, đúng tên deployment, `https://api.dao-budget-simulator.xyz` không `/api`, năm địa chỉ từ manifest. Không đưa ví/khóa lên VM. Kiểm [HTTPS preview rồi apex](cicd.md#hướng-dẫn-triển-khai-và-chuyển-domain), release, tài nguyên và deep link; hai host dùng chung `current`. Khi được phép, kiểm MetaMask đúng `0xaa36a7` và tài khoản, đối chiếu [vòng đời proposal](qa07-e2e.md) với receipt, API và UI; không ký/gửi trong kiểm tra hạ tầng.
4. **Phục hồi:** cần [previous live cùng Sepolia](../deploy/frontend/README.md#rollback-and-recovery) và bản sao route/DNS; rollback file không đổi tunnel. BE giữ volume và dump, quay lại cặp digest/config đã duyệt nếu tương thích, nếu không thì restore cô lập theo runbook. Không dùng fixture, Anvil hay build lại HEAD để phục hồi live.
