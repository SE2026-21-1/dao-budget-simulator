# Endpoint API cố định: api.dao-budget-simulator.xyz

Trình duyệt ở chế độ live gọi trực tiếp `https://api.dao-budget-simulator.xyz`
(không thêm `/api` vào `VITE_API_BASE_URL`). Tunnel API dẫn tới
`http://127.0.0.1:3000` trên **`dao-demo-01`**, không qua Nginx của `dao-demo-fe-01`.
Không public RPC Anvil, PostgreSQL hoặc metrics. [Cutover frontend](cicd.md)
không cần thay route backend, nameserver hay credential tunnel.

## 1. Đối chiếu route trước khi thao tác

Kiểm tra chỉ đọc trong zone `dao-budget-simulator.xyz`: hostname `api`, tunnel,
connector đang kết nối và đích loopback trên đúng VM. Đối chiếu API loopback
với public HTTPS theo mục 4. Nếu đã hoạt động thì không cài lại hoặc restart.
Không tạo connector trùng, không trỏ DNS tới IP lab hay nhập UUID giả. Nếu route
thiếu hoặc sai, dừng cutover và chuyển cho owner quản lý tunnel.

Mục 2–3 **chỉ dùng để phục hồi connector diễn tập đã được duyệt** theo
[Compose Anvil](openstack-anvil-demo.md). Không dùng để chuyển API live sang
Anvil. Giữ riêng token FE và BE; không đổi DNS apex hoặc `www` trong quy trình này.

## 2. Lưu token trên VM, không đưa vào Git/chát

Token tunnel khác với GitHub PAT. Lấy riêng giá trị token từ bước cài connector
trong dashboard, không dán toàn bộ lệnh install. Lưu file ngoài repo:

```bash
python3 - <<'PY'
import getpass, os
from pathlib import Path
path = Path.home() / 'dao-demo/config/cloudflared.token'
token = getpass.getpass('Dán token của named tunnel (ẩn): ').strip()
if not token or any(char.isspace() for char in token):
    raise SystemExit('Token trống hoặc chứa khoảng trắng; không ghi file.')
fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
with os.fdopen(fd, 'w') as handle:
    handle.write(token)
print('TOKEN_FILE_READY')
PY
```

File thuộc user ubuntu, mode 600. Compose dùng cùng UID/GID và bind read-only;
token không nằm trong command line hay environment của container. Không ghi đè
file cũ nếu chưa review rotation. `--token-file` yêu cầu cloudflared >=2025.4.0;
image đã quan sát 2026.11.2 đáp ứng, tiếp tục dùng digest đã ghim.

## 3. Khởi chạy connector diễn tập khi cần phục hồi

Checkout bản source có profile `named-tunnel`; kiểm tra Git sạch trước khi đổi
commit. Dùng Compose trong repo, không thay bản `/opt/dao-demo-cd/compose.yml`
đã review của agent. Chỉ tạo service named-tunnel:

```bash
sudo -n docker compose --env-file deploy/anvil-demo/.env \
  -f deploy/anvil-demo/compose.yml --profile named-tunnel \
  up -d --no-deps named-tunnel
sudo -n docker logs --tail 40 dao-demo-named-tunnel
```

Metrics bind loopback 20242 để tránh xung đột connector cũ. Không stop/recreate
Quick Tunnel, API, indexer, Anvil hay PostgreSQL trong bước này.

## 4. Kiểm tra API, CORS và runtime

Dùng `CHAIN_ID` và `DEPLOYMENT_ID` từ manifest được duyệt; ID là tên đăng ký
công khai, không phải khóa SQL. Sepolia `11155111` chỉ sau [gate riêng](sepolia-deployment.md);
`31337` / `dao-demo-anvil` chỉ cho diễn tập. Ví dụ từ máy kiểm thử:

```bash
(
: "${CHAIN_ID:?Thiếu chain ID}" "${DEPLOYMENT_ID:?Thiếu deployment ID}"
origin=https://dao-budget-simulator.xyz
for endpoint in health summary; do
  curl --fail-with-body --silent --show-error --include --max-time 15 \
    -H "Origin: $origin" --get \
    --data-urlencode "chainId=$CHAIN_ID" --data-urlencode "deploymentId=$DEPLOYMENT_ID" \
    "https://api.dao-budget-simulator.xyz/api/$endpoint" || exit 1
done
)
```

- Yêu cầu TLS hợp lệ, HTTP 200 và JSON đúng scope, không phải trang đăng nhập
  hoặc HTML lỗi. Đối chiếu chain/name, publication H/hash, dữ liệu và năm địa
  chỉ GOV, BUD, Governor, Timelock, Treasury với API loopback, manifest và
  [runtime đã duyệt](../deploy/frontend/README.md). Ghi đúng trạng thái
  `degraded` nếu có; không suy readiness từ HTTP 200.
- `API_CORS_ORIGINS` phía API phải giới hạn ở các origin được phép. Header
  `Access-Control-Allow-Origin` phải đúng origin vừa gửi, không phải `*`.
  Lặp với `https://fe-preview.dao-budget-simulator.xyz` nếu staging được duyệt
  gọi live; origin ngoài danh sách như `https://example.invalid` không được
  cấp quyền đọc. Không thêm origin chỉ để vượt lỗi smoke.
- Kiểm trong Network của trình duyệt: request tới đúng host, chain và deployment,
  không fallback fixture khi lỗi. Fixture preview không cần API, không chứng minh
  CORS. Nếu TLS/CORS/identity sai, dừng promotion; không dùng `curl -k`, proxy,
  Quick Tunnel hoặc đổi database/chain để vượt kiểm tra.

Nguồn chính thức:
- https://developers.cloudflare.com/tunnel/get-started/
- https://developers.cloudflare.com/dns/zone-setups/full-setup/setup/
- https://developers.cloudflare.com/tunnel/reference/run-parameters/
