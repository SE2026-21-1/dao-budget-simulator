# Plan A §9 — hai VM OpenStack hiện có

## 20/12/2026, 02:39–02:41 UTC · HOLD, chỉ đọc

Libvirt báo cả hai VM `running`; SSH kiểm hostname khớp, hai timer CD `disabled/inactive`. Không thay đổi guest, DNS, connector hay release.

| Đích | Kết quả |
|---|---|
| `dao-demo-01` | `/` còn 12 GiB; RAM available 1416/1963 MiB, không swap. Docker active, PostgreSQL và API healthy nhưng indexer exited 0, Anvil exited 2. Chỉ thấy API `127.0.0.1:3000`, chưa có `:3001`. Health `31337/dao-demo-anvil` **lagging**, block 19, confirmations 0. Không phải DB Sepolia hoặc bằng chứng restore. |
| CORS và tunnel BE | Cùng GET health loopback: Origin apex 200 với ACAO đúng, Origin preview **403** `INVALID_ARGUMENT` “Origin không được cấu hình.” Đây là allowlist API cũ, không phải lỗi Nginx. Qua HTTPS cả hai Origin lại gặp **530/1033** trước API. Named connector `:20242/ready` 200, 4 kết nối HA; connector cũ `*:20241` 503, 0 kết nối. Không suy được tunnel đích từ A proxied: owner cần đối chiếu hostname → tunnel → connector trong zone, kiểm soát truy cập metrics wildcard; không tự restart. |
| `dao-demo-fe-01` | `/` còn 1,6 GiB; RAM available 273/454 MiB, swap dùng 13/511 MiB. Nginx 1.18 và cloudflared active, `:20241/ready` 200. SHA-256 file `dao-frontend-preview.conf` trùng [candidate](../deploy/frontend/nginx.conf); guest vẫn có listener wildcard `:80`, cần kiểm security group, không mặc định đây là host chỉ mở loopback. Với Host apex/preview deep link trả 200, `www` 301 giữ path/query. |
| HTTPS preview | `/proposals/123?tab=details` 200. SHA-256 `index.html`, `release.json`, `runtime-config.js` khớp `current` `3a6ffc8e653d160de042afb6d541899a9dfe2e48`; runtime fixture `908fc1f06c3b7e286e7a316bacbf2ab46fe4c222a39e61981d523b0a554c44f7` giống `previous` `6447755`. Không có rollback live đã kiểm. |
| DNS/HTTPS chính | Apex A `75.2.60.5`, `www` CNAME `dao-budget-simulator.netlify.app.` vẫn dẫn tới Netlify. Apex `/` 200 nhưng `/release.json` và deep link trên 404; runtime chỉ là comment. `www` 301 về apex. Sửa Nginx một mình không chuyển được traffic. |

Dùng [candidate ingress và cổng chuyển](cicd.md#hướng-dẫn-triển-khai-và-chuyển-domain); chưa duyệt cutover.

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
  docker compose version; docker compose ls -a
  docker ps -a --format '{{.Names}} {{.Status}} {{.Ports}}'
  docker image ls --digests --format '{{.Repository}} {{.Digest}}'; docker volume ls -q
  docker ps -a --filter label=com.docker.compose.service=postgres --format 'PostgreSQL {{.Names}} {{.Status}}'
  docker ps -a --filter volume=dao-demo-postgres-data --format 'DB cũ {{.Names}} {{.Status}}'
  docker ps -a --filter volume=dao-sepolia_postgres-data --format 'DB Sepolia {{.Names}} {{.Status}}'
  ss -lnt | grep -E ':(3000|3001|5432|8545|20242) '
  curl -q -fsS --max-time 5 -o /dev/null -w 'connector %{http_code}\n' http://127.0.0.1:20242/ready
  curl -q -fsS --max-time 5 -o /dev/null -w 'old API %{http_code}\n' \
    'http://127.0.0.1:3000/api/health?chainId=31337&deploymentId=dao-demo-anvil'
else
  systemctl show -p Id,ActiveState,UnitFileState nginx cloudflared dao-frontend-cd.timer dao-frontend-cd.service
  nginx -v; cloudflared --version; ss -lnt | grep -E ':80 '
  sha256sum /opt/dao-frontend-cd/agent.py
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
