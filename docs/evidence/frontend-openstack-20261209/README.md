# TV4 — nghiệm thu frontend OpenStack preview

## 1. GitHub state

Dev được xác minh lại: `64477556074863d5122dfe76452fbc1b6ba17849`. Main tại audit: `ad8c6cf17cced35c8ced5d6fcc5178b3f65892e4`. Không merge, promote, rewrite history hoặc force-push. Xem [audit.json](audit.json) và [review gates](review-gates.md). CI Dev push [48207926863](https://github.com/SE2026-21-1/dao-budget-simulator/actions/runs/48207926863) completed/success, 11 jobs success, gồm publish gate.

## 2. Công việc hoàn thành và phân loại

- **IMPLEMENTED / TESTED:** pull agent, archive/provenance policy, atomic switch, journal/recovery, rollback, Nginx, unit/timer, runbook, CI checks riêng không build lại frontend.
- **DEPLOYED / VERIFIED:** scoped fixture preview, source Dev đã merge; agent implementation chưa peer-review, nên không bật auto-CD.
- **PUSHED / REVIEWED / MERGED:** tra delivery commit/PR; không coi local commit là push/review/merge. Không có self-approval hoặc merge trong phiên này.
- **BLOCKED:** Sepolia live, Project board access, production cutover và peer approval.
- **NOT AUTHORIZED:** hard reboot, backend start, funding/sign/broadcast/contract deployment, domain/DNS/Netlify changes.

## 3. Kiến trúc thực tế

GitHub-hosted CI build/test → artifact API xác thực → downloader UID65534 → root supervisor kiểm ZIP/digest/source → releases SHA+digest → atomic current/previous → Nginx loopback80 → Cloudflare Tunnel hiện có → HTTPS preview. VM không cài Node/npm/Docker/runner. Mỗi pin mới cần operator review; timer không tự chạy theo latest/PR/main. Artifact không thực thi hook/root code.

## 4. File thay đổi

`.github/workflows/frontend-cd.yml`; `deploy/frontend/{README.md,nginx.conf,test_nginx.py}`; `deploy/frontend/cd/{agent.py,test_agent.py,install.sh,prepare-vm.sh,policy.example.json,dao-frontend-cd.service,dao-frontend-cd.timer}`; `docs/cicd.md`; bộ evidence tại thư mục này. Không sửa existing `ci.yml`, backend CD agent, frontend application source hoặc Cloudflare configuration.

## 5. Commit

- `3f397fcb05ff55fa07cf81c917f645e3ae97c2db`: implementation CD/Nginx/runtime/runbook và failure tests.
- `84ccf8f86c2f908e2be2306c27cb046f3a7b058c`: VM swap/security-update serialization, schema đầy đủ, cancelled-run case.
- Evidence publication commit nằm trong PR commit history; không tự nhúng SHA của chính commit đó vào nội dung của nó.

[implementation.json](implementation.json) giữ hashes của implementation commit đầu. [delivery.json](delivery.json) giữ tuple triển khai và hashes source cuối. Agent đã cài có SHA256 `6efdecdbfed325b0718e0b1d51798dd8df91a106c7da064efc1a982406a4822b`.

## 6. Branch, PR và review

Branch `feature/tv4-frontend-pull-cd-20261209`, base Dev. PR hướng vào Dev; yêu cầu TV1 security/operations, TV2 provenance/backend boundary, TV3 runtime/UI. PR implementation không được tự approve/merge. PR88/75 và stack SC10 giữ Draft; PR90 thiếu approval; PR76 có Netlify failures và không có merge request. Chi tiết exact HEAD ở [review-gates.md](review-gates.md). Review trước đó của PR khác không áp dụng cho code CD mới này.

## 7. Kết quả test

Final local Python3.12: **27/27 PASS**, gồm subcase workflow cancelled mới. VM Python3.10: **27/27 PASS** trên implementation đầu, trước khi thêm cancelled subcase; production agent không đổi. Nginx1.18 thực tế trên VM: **6/6 PASS**, chạy lại sau các code edits cuối. Bash syntax, workflow YAML và systemd verify: PASS. Không chạy production build hoặc full application suite trên host/VM; frontend artifact dùng build đã qua CI Dev chính xác.

| Yêu cầu | Kết quả và phạm vi |
| --- | --- |
| Happy-path artifact deployment | PASS live: parent Dev → current Dev, authenticated download và local smoke. |
| Sai SHA, repository/workflow/ID/branch, PR event | PASS isolated rejection subcases. Push có associated PR vẫn được phân biệt bằng event push. |
| Workflow failure/cancelled/in progress, publish failure/skipped | PASS isolated rejection subcases; không dùng failed artifact. |
| Sai digest, sửa byte, truncated/extra download | PASS isolated rejection, actual latest ZIP digest khớp API. |
| Artifact hết hạn, thiếu index/JS/CSS/report | PASS isolated rejection. |
| Traversal, absolute/backslash/duplicate/hidden paths, symlink/special file | PASS isolated rejection. |
| Archive/download/member/file/expanded/ratio limits | PASS bounded isolated cases. |
| Không đủ disk | PASS isolated rejection trước extraction/download; VM swap precondition thực tế 2,438,516,736 bytes ≥2GiB. |
| Network timeout, worker deadline, rate limit403/429/remaining0 | PASS isolated cases; current release được giữ nguyên. Không cố tình gây GitHub rate exhaustion thật. |
| Concurrent deploy / maintenance | PASS isolated + live kernel lock rejection; state không đổi. |
| Repeated deploy | PASS live tokenless service restart; không tải lại artifact. |
| Runtime không hợp lệ | PASS tampered runtime rejection; live global chỉ chứa fixture mode. |
| Missing JS/CSS / deep link / cache / MIME / hidden state | PASS 6 Nginx tests và 14 HTTPS probes; browser `/proposals` render thật. |
| Nginx config failure | PASS live invalid candidate: nginx-t từ chối, installer khôi phục Welcome page. |
| Smoke failure và rollback | PASS live: latest authenticated candidate gặp smoke tại loopback9, state/symlink/HTTP tự trở về parent; sau đó latest được deploy thành công. |
| Manual rollback và rollback không bị timer undo | PASS live parent ↔ latest; restart khi đang rollback giữ nguyên parent. |
| Restart systemd service | PASS live sau khi xóa token; no-op đúng pin. |
| VM reboot | Một SOFT reboot được operator cho phép và thực hiện, SSH/boot/Nginx/cloudflared phục hồi. App được deploy sau reboot; **chưa test reboot của app/swap mới**, không xin/khởi động reboot thứ hai. |
| Deployment lỗi không phá current | PASS unit + live smoke failure; previous/current giữ được và kiểm lại HTTP. |
| VM memory preparation | PASS actual creation, fstab/sysctl validation, idempotence UUID/one-entry preservation, final shared-lock guard. |

[agent-python312-final.txt](agent-python312-final.txt), [vm-python310-nginx.txt](vm-python310-nginx.txt), [nginx-final.txt](nginx-final.txt), [live-upgrade-auto-rollback.txt](live-upgrade-auto-rollback.txt), [live-rollback-restart-lock.txt](live-rollback-restart-lock.txt), [public-acceptance.json](public-acceptance.json).

Lần unit test đầu có 7 errors do HTTP fixture dùng self.server trước superclass init; đã sửa, siết assertion missing-asset và chạy lại xanh. Initial enrollment gặp OOM/SSH timeout và unit failed; không reclassify thành PASS. Chi tiết và các warning được lưu trong [recovery.json](recovery.json).

## 8. Frontend VM

OpenStack server `f2a0d14a-f508-4f41-9f4f-c99b50473d0e`, hostname `dao-demo-fe-01`, private `10.20.30.62`, floating `192.168.248.232`. Backend `dao-demo-01` được xác minh SHUTOFF và không start. Nginx/cloudflared active/enabled; failed services0. CD timer **disabled/inactive**, credential file **absent**, transaction journal không tồn tại; đúng hai release current/previous. State/policy/code root-owned; state0600, policy0640, executable0755.

## 9. Public preview

https://fe-preview.dao-budget-simulator.xyz — HTTPS200. Main website vẫn HTTP200, server Netlify; không đổi apex/www/DNS hoặc tunnel token. [Ảnh browser thật](preview.png), [browser console/network](browser.json), [React Router deep link](browser-deeplink.json). Browser không có console error, page error, failed request hoặc HTTP error trong reload được quan sát. Không kiểm thử MetaMask/signing.

## 10. Source SHA thực sự đang phục vụ

`64477556074863d5122dfe76452fbc1b6ba17849`, thể hiện ở HTTPS `/release.json` và local origin. Previous rollback source `94100c333ca7f0c134ec8e1aff20c920e3f263b2` là parent Dev đã merge, run460. Không deploy frontend từ PR branch mới này; chỉ operator tools là scoped implementation chưa review.

## 11. Digest và provenance

Latest: workflow390525997, path `.github/workflows/ci.yml`, reviewed candidate blob `211ec772c2cec6410bdfebeb89196b228ebef4ae`; run48207926863/run463; artifact16238857261,638656bytes, expiry2026-12-23T01:49:11Z. ZIP digest:

`sha256:ccbf2d2a63b1e7f0905f3a014ab3d44e630a430220ef3472cbd47a6d29418a64`.

Digest là ZIP gốc; served tree có controlled fixture runtime + public release.json + private file hash manifest. Public HTML còn được Cloudflare Web Analytics hiện có chèn beacon; initial exact-byte HTML probe đã báo mismatch. Probe cuối chỉ cho phép đúng beacon source/SRI đã quan sát rồi so canonical HTML; mọi JS/CSS vẫn so bytes nguyên gốc artifact. Không thay Cloudflare để làm test xanh.

## 12. RAM, swap, disk và OOM

VM trước swap sau recovery:454MiB RAM,277MiB available, disk2,438,516,736bytes free. Tạo đúng512MiB swapfile chỉ sau gate≥2GiB. Sau deployment:277MiB available, swap512MiB/0used, disk1,898,651,648bytes free; current-boot OOM0; failed units0. PSI được ghi trong final evidence. fstab một entry và swappiness20 đã validate, chưa reboot lần nữa để kiểm persistence runtime.

Host cuối:1.6GiB available, swap used7.1GiB, disk9.1G free; **không thay host swap**. Hai timer apt vẫn enabled, `APT::Periodic::Update-Package-Lists=1`, `Unattended-Upgrade=1`; daily02:47/03:07UTC, chung deployment flock. Không kill dpkg/apt, không tắt security updates vĩnh viễn.

## 13. Runtime configuration

`globalThis.__DAO_PUBLIC_CONFIG__=Object.freeze({"VITE_DATA_SOURCE":"fixture"});`

Không có live API/RPC/chain/deployment/contract fields. Banner thật: “Dữ liệu mô phỏng · Giao dịch với dữ liệu mô phỏng bị khóa.” Existing fixture context có chain31337/synthetic-local-v1; đó là fixture được gắn nhãn, **không phải kết nối Anvil**, không phải manifest live vừa tạo. Browser không gọi API backend. CI ordinary build không có VITE_CONTAINER_RUNTIME=1; runtime global vẫn override theo config.ts đã pin, nhưng không giả vờ có container missing-runtime guard. Schema13fields và yêu cầu build/live ở [runbook](../../../deploy/frontend/README.md).

## 14. Sepolia readiness

**BLOCKED / chưa live.** Cần manifest được phê duyệt chain11155111, Governor/Timelock/Treasury/GOV/BUD đúng deployment, backend registration/publication cùng manifest, API HTTPS/CORS và authority SC10 riêng. API hiện tại530/backend SHUTOFF không đủ nghiệm thu live. Không thêm fake address/ID, không có Anvil fallback, private RPC secret hoặc wallet credential.

## 15. Lỗi và blocker còn lại

Peer review/exact-HEAD CI của PR mới; Project scope read:project thiếu; backend trusted CI blob mismatch cố ý giữ nguyên; live manifest/API/CORS/SC10 authority thiếu. Existing snapd RestartMode warning không sửa. VM vẫn rất nhỏ: swap giảm rủi ro, không bảo đảm mọi workload; không build trên VM. No-op artifact pin sau retention expiry vẫn phục vụ release đã cài; pin mới cần artifact còn hạn và review lại.

## 16. TV4 có thể tiếp tục độc lập

Theo dõi PR checks/reviews, kiểm provenance pin mới, đọc trạng thái VM/timer/resources, cập nhật artifact khi có Dev source được duyệt. Không tự bật timer bằng broad credential hoặc tự chuyển sang live. Sau review có thể operator-enroll token Actions-read hẹp và automation cho approved pins.

## 17. Cần TV1 / TV2 / TV3

TV1: security/archive/privilege/maintenance boundaries; TV2: release/provenance, backend guard review và manifest/API registration; TV3: fixture/runtime/router/wallet compatibility và live handoff khi backend sẵn sàng. Không xin approval giả hoặc chuyển approval cũ sang HEAD mới.

## 18. Operator handoff

Credential tạm đã xóa và xác nhận; không cần gửi secret vào chat. Root tools nằm `/opt/dao-frontend-cd/{agent.py,install.sh,prepare-vm.sh}`. `install.sh` bản cài chỉ dùng restore mode; muốn reinstall cần bộ source đầy đủ đã review. Fstab/unit backups: `/var/backups/dao-frontend-cd/memory.OfcGmb74` và các snapshot idempotence sau đó; nguyên cấu hình Nginx có archive pre-enrollment. Chỉ khi muốn đọc Project, operator tự cấp scope bằng `gh auth refresh -s read:project`; quyền cập nhật board là quyết định riêng. Không cần reboot thứ hai hoặc mở SSH cho Actions để kết thúc scoped preview này.

## 19. Quyết định kỹ thuật

Reuse CI ZIP thay vì build/Node/image extraction trên VM; explicit reviewed pin thay moving latest; UID-separated fetch + root promotion; loopback Nginx giữ default-site symlink/tunnel; deterministic fixture thay fake Sepolia; no proxy/CORS wildcard/CSP tùy tiện;15-minute disabled timer giảm API cost;512MiB VM-only swap và common flock với apt thay tắt security updates. Mỗi quyết định giữ fail-closed và tránh mở authority mới.

## 20. Rollback cụ thể

SSH vào đúng floating IP bằng key hiện có; không tác động backend:

```sh
ssh -i ~/.ssh/dao_demo_ed25519 ubuntu@192.168.248.232
sudo systemctl disable --now dao-frontend-cd.timer
sudo /usr/bin/python3 -I -B /opt/dao-frontend-cd/agent.py --config /etc/dao-frontend-cd/policy.json --rollback
curl --fail --silent http://127.0.0.1/release.json
# Khi cần trả về cấu hình Welcome/default trước preview:
sudo bash /opt/dao-frontend-cd/install.sh --restore-nginx /var/backups/dao-frontend-cd/nginx.6zu0iT43
sudo nginx -t
```

App rollback hiện tại chọn previous94100c3; chạy rollback lần nữa sẽ quay về latest retained6447755. Không xóa state/journal, không reset high-water, không đổi trusted blob để ép redeploy. Rollback không đòi GitHub token, không đổi swap/DB/chain/tunnel. Sau restore Nginx, public preview sẽ là Welcome page chứ không phải app; kiểm lại HTTPS và ghi đúng trạng thái.
