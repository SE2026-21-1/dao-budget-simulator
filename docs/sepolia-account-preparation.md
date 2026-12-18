# SC10 — chuẩn bị tài khoản offline cho TV4

**ACCOUNT PREPARATION TOOLKIT READY — TV4 LOCAL EXECUTION PENDING.**
Không deployment authorization, không funding/signing/broadcast. Owner/operator
@dung0611 đã [nhận trách nhiệm và preparation source](https://github.com/SE2026-21-1/dao-budget-simulator/issues/20#issuecomment-7240590072);
điều đó không tự xác nhận custody của sáu signer hoặc nguồn native ETH.

## Option C — case độc lập, chưa được cấp phép

Chỉ sau khi phạm vi assurance mới được chấp nhận, người giữ ví cho phép tạo
và bản công cụ chính xác được review. Không dùng lại case, signer, journal
hay ETH đang HOLD. Đây không phải lệnh funding. Máy Linux tin cậy offline,
checkout sạch có Git object e17 và dependency `npm ci` đã chuẩn bị trước,
Node 24.15.0, ethers 6.17.0, Cast 1.8.5. Không dùng terminal ghi hình, CI,
agent hoặc thư mục đồng bộ. Hai thư mục tuyệt đối ngoài Git, thuộc operator,
0700 trên hai thiết bị bền vững đã mã hóa, không phải tmpfs hay hai phân vùng
cùng ổ; script chỉ kiểm tra khác device ID, không chứng minh độc lập vật lý.

```bash
(
  set -euo pipefail
  set +x +a
  umask 077
  ulimit -c 0
  unset CAST_PASSWORD ETH_PASSWORD NODE_OPTIONS
  test -t 0 && test -t 1 || exit 1
  read -r -p 'SHA công cụ đã review: ' reviewed
  [[ $reviewed =~ ^[0-9a-f]{40}$ && $(git rev-parse HEAD) == "$reviewed" ]]
  read -r -p 'Thư mục riêng: ' local
  read -r -p 'Thư mục backup độc lập: ' backup
  node scripts/prepare_fresh_sepolia_accounts.mjs --private-parent "$local" --backup-parent "$backup"
)
```

Cast 1.8.5 ghi đúng một địa chỉ trần lên stdout khi pipe; không lấy nhãn
`Address:` từ stderr. `KEYSTORE_SYNCED` chỉ ghi nhận file đã sync, chưa
xác minh địa chỉ, backup hay recovery. Nếu `CAST_PUBLIC_ADDRESS_REQUIRED`
hoặc bị ngắt sau `CAST_START`, kể cả thiếu dòng log tiếp theo, file có thể
đã tồn tại: HOLD toàn bộ case, giữ nguyên hai bộ và log, không tạo lại,
ghi đè, xóa hoặc sử dụng.

Người chứng kiến có mặt trước lần tạo đầu tiên, giữ riêng mốc giờ, case ID,
SHA công cụ, digest map và biên bản đối chiếu. Lời khai trong `custody.jsonl`
không tự xác minh người khai. Cast tạo từng V3 riêng, cùng mật khẩu mạnh mới
cho deployer/funding/A–D, mật khẩu khác cho caller/recipient/outsider. Chỉ
nhập ở prompt ẩn; lưu và thử lấy lại mật khẩu qua kênh độc lập. Tool kiểm tra
địa chỉ, sao lưu có kiểm chứng, phục hồi từ bản sao và mở khóa lại cả chín.
Chỉ chia sẻ `recovered/accounts.json` và digest đã đối chiếu; giữ riêng toàn
bộ thư mục, hai cấu hình signer và log. Lỗi/ngắt: bảo toàn cả hai bộ, không
chạy lại hoặc dùng phần đã tạo. `OFFLINE_RECOVERY_PASS_NOT_AUTHORIZED` không
phải quyền sử dụng ví. Đối chiếu lại hash log hai bản, tách thiết bị backup,
ghi nhận liên tục mọi lần truy cập và mọi khoảng trống. Trước giao dịch phải
có preflight công khai, simulation riêng, profile mới, ledger và thẩm quyền
riêng. Không dùng quy trình cũ bên dưới để tiếp tục một case đang HOLD.

## Phạm vi và source

Deployment source giữ nguyên **e17ef61a8a51518005c38b0808cdc06fe7a68bbf**,
Sepolia11155111/PublicNode/K2. Toolkit commit không là approved deployment source.
[Runbook deployment đã review tại pin](https://github.com/SE2026-21-1/dao-budget-simulator/blob/e17ef61a8a51518005c38b0808cdc06fe7a68bbf/docs/sepolia-deployment.md).

Đã tìm và reuse Foundry `cast wallet new`, ethers6.17.0 V3 keystore decryption,
`validateRoleMap` và `keystoreSigners`. TV4 đã có
[hướng dẫn tạo ví chuẩn](https://github.com/SE2026-21-1/dao-budget-simulator/blob/261ffa9c33098e92edda3215ac10a3f04c42b895/docs/sepolia-deployment.md).
Phần bổ sung ở đây chỉ reserve layout ngoài Git, xuất public map/bundle và
validate offline bằng chính loader gốc. Không thêm generator, cryptography,
dependency hoặc thay đổi source deployment/security guards.

## Account map và custody

Map đúng **năm top-level fields**, không thêm secret/config khác:

| Field | Type/value |
|---|---|
| format | string `dao-budget-sepolia-accounts-v1` |
| chainId | string `11155111`, không JSON number |
| approvedSourceCommit | full SHA e17ef61a8a51518005c38b0808cdc06fe7a68bbf |
| signerOwner | tên/GitHub người chịu trách nhiệm bundle, không tự chứng minh custody |
| accounts | object chứa đúng 9 keys bên dưới, Ethereum addresses distinct/nonzero |

[Template chưa hợp lệ để triển khai](examples/sepolia-accounts.template.json)
cố ý có null owner/addresses; không phải map thực, không dùng Anvil addresses.
Parser gốc chỉ yêu cầu owner là nonempty string; toolkit bổ sung trimmed text,
không control chars, tối đa128 UTF-16 code units để tránh log/control injection.

| Exact key | Chức năng | Bootstrap signer | Private storage |
|---|---|---|---|
| A | voter400 GOV, delegation | Có | bootstrap/A |
| B | voter300 GOV, delegation | Có | bootstrap/B |
| C | voter200 GOV, delegation | Có | bootstrap/C |
| D | voter100 GOV, delegation | Có | bootstrap/D |
| funding | BUD initial holder20.000, seed Treasury10.000 | Có | bootstrap/funding |
| deployer | deploy, grant/audit/renounce | Có | bootstrap/deployer |
| caller | permissionless queue/execute demo | Không | demo/caller |
| recipient | nhận BUD, không ký trong bootstrap | Không | demo/recipient |
| outsider | actor trái quyền; không ký trong bootstrap | Không | demo/outsider |

`funding` không mặc nhiên là native ETH funder. Recipient không cần gửi tx chỉ
để nhận BUD. Outsider key chỉ cần nếu campaign âm thực sự yêu cầu giao dịch từ
outsider; chỉ đọc/simulate và actual reverting tx khác scope/gas/authorization.
Caller key đã lưu/decrypt được không có nghĩa demo transaction signing đã duyệt.
Không đưa caller/recipient/outsider vào six-entry deployment bundle.

Workflow đơn giản này dành cho **một custodian tự chọn giữ sáu bootstrap keys**,
một password mạnh chung cho bundle bootstrap và password riêng cho demo bundle.
Chỉ tiếp tục nếu người đó đồng ý custody/exclusive-use. Không mặc định owner,
operator hay TV2 đang giữ keys. Nếu nhóm cần custody phân tán/password riêng từng
role, dừng và phối hợp TV4: loader gốc hỗ trợ FD riêng nhưng toolkit này không
chứng minh workflow phân tán/hardware/MetaMask; không sửa config để giả readiness.

## 1. Môi trường riêng của TV4

Chạy trên trusted local **Bash terminal riêng**, không terminal agent/CI,
screen recording/sharing, `set -x`, `tee`, shell tracing hoặc clipboard automation.
Node24.15.0, Foundry1.8.5, git và locked ethers6.17.0. Dùng checkout toolkit riêng:

```bash
git fetch origin tv1/sc10-sepolia-account-preparation
git worktree add --detach "$HOME/dao-sc10-account-toolkit" origin/tv1/sc10-sepolia-account-preparation
cd "$HOME/dao-sc10-account-toolkit"
nvm use
npm ci
node scripts/prepare_sepolia_accounts.mjs --help
node scripts/validate_sepolia_accounts.mjs --help
```

Network nếu chạy npm ci/git fetch chỉ là tải source/dependencies, trước workflow
offline; không RPC. Check origin/peer-approved toolkit SHA trước sử dụng. Không
chạy deployment từ toolkit checkout. Không cần forge build/submodules để chuẩn bị
tài khoản. CLI kiểm bytes của10 reviewed modules bằng `git show e17ef61:...` trước
dùng parser/loader; clone phải có commit đó. Source mismatch thì fail closed.

Linux/WSL: giữ private directory trong Linux `$HOME` trên ext4 VHD; tránh `/mnt/c`,
OneDrive/Windows folders, NFS/CIFS/9p. CLI từ chối native Windows/macOS và unsupported
filesystems; **không** coi chmod là chứng nhận NTFS ACL. POSIX owner/mode checks
không phát hiện mọi ACL/backup/malware/same-user attack; dùng máy tin cậy và không
chạy hai process hoặc sửa thư mục trong workflow. Linux-supported filesystem
types: ext4, tmpfs, overlayfs, btrfs, xfs.

## 2. Reserve layout và tự tạo 9 encrypted keystores

Các lệnh dưới đây chỉ TV4/custodian trực tiếp chạy. Mật khẩu mạnh, độc nhất cho
campaign; không dùng ví có mainnet assets, password mặc định hoặc hạ KDF.
Không chạy pathless `cast wallet new` vì chế độ đó in plaintext key.

```bash
set -euo pipefail
umask 077
install -d -m 700 "$HOME/.local/share/dao-budget-private"
PRIVATE_SET="$HOME/.local/share/dao-budget-private/sc10-sepolia-20261128"
APPROVED_SOURCE=e17ef61a8a51518005c38b0808cdc06fe7a68bbf
read -r -p 'Tên custodian chịu trách nhiệm bundle: ' SIGNER_OWNER </dev/tty
read -r -p 'Gõ CREATE TESTNET WALLETS để tự tạo 9 ví mới: ' confirmation </dev/tty
test "$confirmation" = 'CREATE TESTNET WALLETS'
node scripts/prepare_sepolia_accounts.mjs init \
  --directory "$PRIVATE_SET" --approved-source "$APPROVED_SOURCE" --signer-owner "$SIGNER_OWNER"
unset CAST_PASSWORD ETH_PASSWORD
for role in A B C D funding deployer; do
  cast wallet new "$PRIVATE_SET/bootstrap" "$role"
  chmod 600 "$PRIVATE_SET/bootstrap/$role"
done
for role in caller recipient outsider; do
  cast wallet new "$PRIVATE_SET/demo" "$role"
  chmod 600 "$PRIVATE_SET/demo/$role"
done
node scripts/prepare_sepolia_accounts.mjs export \
  --directory "$PRIVATE_SET" --approved-source "$APPROVED_SOURCE" --signer-owner "$SIGNER_OWNER"
```

`cast` hỏi password bằng hidden prompt: dùng cùng password bootstrap cho sáu file
đầu, password demo riêng cho ba file sau. Không `--unsafe-password`, `--force`,
password argv/env, plaintext key export hoặc sửa crypto/KDF parameters. Công cụ
metadata không tạo/mã hóa keys và không certify password entropy/KDF strength;
KDF bounds trong validator phục vụ format/resource safety, không là security
grade. Generation dùng mặc định của pinned standard tool, không fast settings.

`init` tạo thư mục mới0700, không overwrite; `export` chỉ đọc keystore metadata và
xuất `accounts.json`, `keystores.json`, `PREPARED.json`0600. Status lúc này là
**EXPORTED_NOT_UNLOCK_VALIDATED**, chưa custody/deployment PASS. Public map chỉ
chứa public fields. `keystores.json` có đúng deployer/funding/A/B/C/D, mỗi entry
`{path: absolute-bootstrap-file, passwordFd: 3}`. Demo files giữ riêng, không upload.

Nếu bị ngắt hoặc bất kỳ lỗi nào: dừng, giữ nguyên mọi encrypted file đã tạo, không
rerun init/export đè hoặc ghép map cũ. Không tự xóa keys. Thiếu/extra role, file
không0600, symlink/hardlink, parent không0700 hoặc unsafe path đều fail. Partial
metadata export có thể còn một số file; toolkit không tự resume/repair. Custodian
kiểm tra riêng, chọn bộ mới hoặc nhờ TV4 reconcile trước tiếp tục. Không claim đủ9
khi thiếu role. Thực hiện backup encrypted keystores/password bằng kênh riêng an
toàn; không lưu password plaintext cùng bundle hoặc trong Git.

## 3. Unlock/address validation offline bằng loader đã review

Nhập lại password trong terminal riêng; shell variables chỉ nằm trong memory,
đưa qua inherited pipes FD3/4, không argv/env/history/file plaintext:

```bash
(
trap 'unset bootstrap_password demo_password' EXIT
IFS= read -r -s -p 'Bootstrap keystore password: ' bootstrap_password </dev/tty
printf '\n' >/dev/tty
IFS= read -r -s -p 'Demo keystore password: ' demo_password </dev/tty
printf '\n' >/dev/tty
if node scripts/validate_sepolia_accounts.mjs \
  --directory "$PRIVATE_SET" --approved-source "$APPROVED_SOURCE" --signer-owner "$SIGNER_OWNER" \
  --password-fd 3 --demo-password-fd 4 \
  3< <(printf '%s' "$bootstrap_password") 4< <(printf '%s' "$demo_password"); then
  unset bootstrap_password demo_password
else
  unset bootstrap_password demo_password
  printf 'STOP: giữ nguyên bộ ví và kiểm tra riêng; không overwrite/resend.\n' >&2
  exit 1
fi
)
```

Không paste password/keystore/key qua agent. FD>=3 đúng contract loader gốc;
loader đọc `/proc/self/fd/N` và cache password cho sáu bootstrap entries. CLI không
gọi signing function loader trả về. Ba demo stores được decrypt/address-check
bằng ethers, không ký. Output chỉ public addresses/safe status:
`OFFLINE_KEYSTORE_COMPATIBILITY_PASS_NOT_AUTHORIZED`.

Wrong password, crypto-key/public-address mismatch hoặc source/map/config mismatch
đều exit nonzero, stderr sanitized. Password/wallet strings tồn tại trong process
memory khi decrypt; JavaScript không bảo đảm zeroization/không swap/core dump.
Xác nhận trusted host, backup và exclusive use riêng; validation không chứng minh
con người nào giữ keys. Trước deployment thật, **fresh validation/preflight lại**
trên approved source và public packet đã chốt; không reuse evidence cũ thay checks.

## 4. Chỉ bàn giao public information

TV4 gửi cho TV1/TV2:

1. Chỉ `accounts.json` và9 public addresses, full source/chain binding.
2. Tên custodian từng bootstrap role, xác nhận đã giữ key, backup và exclusive-use.
3. Sanitized validation PASS, bootstrap six-entry readiness; không gửi config paths
   nếu không cần, encrypted keystore files, passwords, seeds, keys hoặc raw signed tx.
4. Caller custody/key readiness riêng; actual demo signing path còn phải được TV4
   review/authorize. Recipient/outsider custody và nhu cầu dùng key tách riêng.
5. Native ETH funder/source và status thực biết được; UNKNOWN nếu chưa có evidence.

Không tự coi toolkit PASS là actual custody confirmation hoặc ví đã funded.

## 5. Gates còn lại của Issue20

TV2 @daongocuong phối hợp owner @dung0611 xác định **native Sepolia ETH funder**.
Sau actual public map và quyền read-only riêng mới kiểm balances, pending/latest
nonces tại canonical H/hash, actual-map gas estimates và per-sender headroom,
fee cap, budget/funder. Không tự chia ETH theo synthetic estimates cũ.

0,12 Sepolia ETH (0,10 bootstrap +0,02 demo/reserve), gas-price cap1gwei vẫn chỉ
planning envelope. Chưa final budget, funded balance hoặc tx authorization. Current
deployment CLI dùng legacy type0 gasPrice. Giới hạn gas hiện hành/constructor phải
được TV1/TV4 đối chiếu với actual-map preflight, không lấy toolkit/keystore PASS
hoặc historical synthetic estimate làm admission/deployment proof.

**User và deployment owner phải cấp explicit final authorization riêng** gắn
source/map checksum/chain/RPC/K/scope/budget trước ký, funding hoặc broadcast.
Issue20 vẫn OPEN/BLOCKED/live testnet SKIP. Không mở lại security campaign đã
accepted khi source không đổi; không chạy full Foundry/BE09/MetaMask/Issues40/42.

## Kiểm thử và evidence

```bash
node --check scripts/sepolia_account_preparation.mjs
node --check scripts/prepare_sepolia_accounts.mjs
node --check scripts/validate_sepolia_accounts.mjs
node --test tests/sepolia-account-preparation.test.mjs
```

Focused tests dùng9 ephemeral wallets, V3 encrypted JSON với default ethers KDF;
không commit keystores. Chạy trực tiếp parser/loader có bytes khớp10 files tại
exact pin e17ef61; không gọi deploy entrypoint/signing closure. Child test guard
chặn network và signing methods. Kết quả/lệnh/exit codes/source hashes và limitations
được lưu ở [evidence](evidence/sc10-account-preparation-20261128/README.md).
Cast help1.8.5 xác nhận syntax directory/account-name và hidden prompt default;
interactive generation trong terminal agent chưa kiểm chứng, phải TV4 xác nhận
ở terminal riêng. Không đổi việc đó thành PASS từ tests ethers.

## Compatibility copy khi cast V3 thiếu metadata address

Human báo9 cast1.8.5 stores thiếu `address`; agent không mở private files.
Exporter01fe9d0 vẫn từ chối đúng guard `INVALID_KEYSTORE`. ethers6.17.0
`decryptKeystoreJson` kiểm MAC, decrypt rồi derive address từ key; metadata address
chỉ được đối chiếu nếu có. Không bỏ guard exporter/validator hoặc sửa10 reviewed
modules/e17. Utility mới `scripts/normalize_sepolia_keystores.mjs` chỉ tạo **bản sao
metadata tương thích**, không tạo key, re-encrypt hay tự export/validate.

Public [expected mapping do human cung cấp](examples/sepolia-normalization.expected.json)
là input để đối chiếu, **không** unlock/custody/funding proof hay actual exported
accounts.json. Owner dung0611/sourcee17/chain11155111 giữ nguyên.

### Preconditions và giới hạn

- Linux supported filesystem như toolkit; canonical absolute paths, không symlink/
  Git checkout/Windows mount; private directories owned0700, files owned0600,
  regular/single-link; source và exact candidate output đều size<=1MiB, kể cả53bytes
  chèn address. Destination parent phải đã tồn tại và owned0700.
- Source phải là unexported layout đúng PREPARATION.json/bootstrap/demo và9roles.
  Existing accounts.json/keystores.json/PREPARED.json hoặc partial outputs: STOP,
  reconcile riêng; không xóa/overwrite để chạy tiếp.
- Source và destination khác nhau, không nested; destination **chưa tồn tại**,
  kể cả dangling symlink. Kiểm source/owner/expected map, exact output với validator
  exporter gốc, size và crypto/KDF bounds của đủ9files trước đọc password/decrypt;
  chỉ nhận anonymous password pipes FD3/4, không file/argv/env. Bounds kế thừa
  toolkit, salt hex1–64bytes; không chứng nhận KDF/password strength hoặc tự thay parameters.
  Optional `x-ethers`0.1 phải dùng scrypt, mnemonic counter16bytes, ciphertext
  entropy16/20/24/28/32bytes, locale/path đúng type và path indices<2^31.
  Malformed metadata bị từ chối trước password; không strip/sửa extensions.
- Decrypt tuần tự, so cả derived address và metadata address hiện có với expected
  role. Bất kỳ mismatch/password/format error: sanitized failure, chưa tạo dest.
  Recheck source bytes/layout trước copy. Chỉ khi đủ9roles mới tạo destination.
- File đã có correct address giữ nguyên bytes. File thiếu address chỉ được chèn
  lowercase40hex metadata address; mọi bytes cũ/crypto/extensions và PREPARATION
  được giữ. Không copy/export binding chứa absolute paths cũ.
- IO failure khi copy có thể để partial destination; giữ nguyên cả hai bộ,
  không retry đè/rollback/xóa. Chưa backup, fresh validation hoặc authorization.
  Trusted host, không concurrent mutation; same-user malware/races/ACL/backup và
  JavaScript secret-memory zeroization không được chứng nhận.

### HUMAN ONLY — normalization → original export → original validation

Chỉ human tự chạy tại terminal riêng, không agent/CI/recording. Không tạo lại9keys.
Checkout utility riêng đã cài locked dependencies. So `git rev-parse HEAD` với
full utility SHA bàn giao; original toolkit phải vẫn exact01fe9d0. Nếu source SHA
khác hoặc có dirty tracked files: STOP, không reset/overwrite.

```bash
set -euo pipefail
set +x
set +a
umask 077
NORMALIZER=/tmp/dao-sc10-normalize-20261203
TOOLKIT="$HOME/dao-sc10-toolkit-01fe9d0"
cd "$NORMALIZER"
nvm use 24.15.0
git rev-parse HEAD
test -z "$(git status --porcelain --untracked-files=all)"
test "$(git -C "$TOOLKIT" rev-parse HEAD)" = 01fe9d0d652d02417d87eb871cbd24d0a35eda5a
read -r -p 'Absolute path của source layout hiện có: ' SOURCE_SET </dev/tty
read -r -p 'Absolute path của destination MỚI: ' NORMALIZED_SET </dev/tty
EXPECTED_MAP="$NORMALIZER/docs/examples/sepolia-normalization.expected.json"
APPROVED_SOURCE=e17ef61a8a51518005c38b0808cdc06fe7a68bbf
SIGNER_OWNER=dung0611
```

1. Normalize bằng hidden prompts và inherited FD3/4:

```bash
(
set +x
set +a
unset bootstrap_password demo_password
trap 'unset bootstrap_password demo_password' EXIT
IFS= read -r -s -p 'Bootstrap keystore password: ' bootstrap_password </dev/tty
printf '\n' >/dev/tty
IFS= read -r -s -p 'Demo keystore password: ' demo_password </dev/tty
printf '\n' >/dev/tty
node "$NORMALIZER/scripts/normalize_sepolia_keystores.mjs" \
  --source-directory "$SOURCE_SET" --destination-directory "$NORMALIZED_SET" \
  --expected-map "$EXPECTED_MAP" --approved-source "$APPROVED_SOURCE" \
  --signer-owner "$SIGNER_OWNER" --password-fd 3 --demo-password-fd 4 \
  3< <(printf '%s' "$bootstrap_password") 4< <(printf '%s' "$demo_password")
)
```

Chỉ tiếp tục nếu status `KEYSTORE_METADATA_NORMALIZED_NOT_EXPORTED_NOT_AUTHORIZED`,
rolesVerified9. Mọi lỗi: STOP, giữ source và partial dest, không gửi raw exception.

2. Export **destination mới** bằng original toolkit, không export lại source:

```bash
node "$TOOLKIT/scripts/prepare_sepolia_accounts.mjs" export \
  --directory "$NORMALIZED_SET" --approved-source "$APPROVED_SOURCE" \
  --signer-owner "$SIGNER_OWNER"
```

3. Fresh validation bằng original toolkit, nhập lại passwords:

```bash
(
set +x
set +a
unset bootstrap_password demo_password
trap 'unset bootstrap_password demo_password' EXIT
IFS= read -r -s -p 'Bootstrap keystore password: ' bootstrap_password </dev/tty
printf '\n' >/dev/tty
IFS= read -r -s -p 'Demo keystore password: ' demo_password </dev/tty
printf '\n' >/dev/tty
node "$TOOLKIT/scripts/validate_sepolia_accounts.mjs" \
  --directory "$NORMALIZED_SET" --approved-source "$APPROVED_SOURCE" \
  --signer-owner "$SIGNER_OWNER" --password-fd 3 --demo-password-fd 4 \
  3< <(printf '%s' "$bootstrap_password") 4< <(printf '%s' "$demo_password")
)
```

Chỉ sau `OFFLINE_KEYSTORE_COMPATIBILITY_PASS_NOT_AUTHORIZED`:

```bash
sha256sum "$NORMALIZED_SET/accounts.json"
```

Chỉ gửi public accounts.json nguyên bytes, digest và sanitized status; không
private paths/config/keystores/password/key/seed/raw signed tx. Normalization và
validation vẫn không tự chứng nhận custody/exclusive-use/native ETH readiness.
[Synthetic regression/evidence](evidence/sc10-keystore-normalization-20261203/README.md);
không chạy các human commands này trong automated verification.

