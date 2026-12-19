# PR-C · Frontend TV3

Mốc `07882ca` (#106 trên Dev), không gộp [#105](https://github.com/SE2026-21-1/dao-budget-simulator/pull/105). Phạm vi sửa: phân trang BE05 trong `frontend/src/data/api.ts` và kiểm thử `api.test.ts`. Không đổi giao diện, ví, cấu hình hay hợp đồng API.

## Luồng và quyết định

- **MERGE / SIMPLIFY**: ba vòng lặp proposal, vote và transfer dùng chung một truy vấn cho mỗi lần đọc, giữ bộ lọc và cursor opaque. Sau trang đầu, ghim H/hash; đối chiếu chain, deployment, nguồn chain, H/hash/revision và tổng từng trang. Vẫn kiểm tra DTO, định danh trùng, phiếu, số liệu Treasury riêng. Chỉ `nextCursor: null` kết thúc; từ chối cursor sai kiểu, rỗng, lặp, không tiến hoặc đòi đọc tiếp khi đã đủ tổng. Không lưu cache qua lần tải lại. Không giảm số request hợp lệ: 45 proposal vẫn đọc 20 + 20 + 5.
- **KEEP**: React Router → `useProposalFixtures` → `api.ts` → BE05. Dashboard và Treasury là hai route riêng; mỗi route đối chiếu Summary với Transfer. Detail so danh sách với detail/votes/transfers; không bỏ đối chiếu để tiết kiệm request. Health có vòng kiểm tra riêng 5 giây sau mỗi lần hoàn tất. Loading/error/retry, hủy yêu cầu khi rời trang và thu hồi quyền ghi khi 409/503 giữ nguyên. Không suy từ dữ liệu fixture ra quyền ký.
- **KEEP**: `runtime-config.js` → `runtimeStatus.ts` + `chain/config.ts` → API scope; RPC và năm địa chỉ mới đủ cấu hình giao dịch. Wallet kiểm tra phiên, tài khoản, mạng; `transactions.ts` kiểm tra snapshot và deployment. `deploy/frontend/cd/agent.py` ghim blob cấu hình và workflow; không sửa pin. OpenStack/Nginx dùng cùng artifact runtime-required cho fixture-preview và live. Không tìm thấy phụ thuộc Netlify trong mã, cấu hình build hay lockfile frontend; preview trên PR không phải đường chạy production. Không tắt môi trường nào.
- **Không ARCHIVE/REMOVE**: fixture còn dùng cho preview, OpenAPI đóng gói để `/api-docs` dùng ngoại tuyến sau khi tải ứng dụng. Chưa có cơ sở đổi sang tải muộn theo route nếu phải thêm request lúc mất mạng. Vite vẫn cảnh báo chunk lớn hơn 500 kB.

## Đo và kiểm tra

Cùng Node 22.23.3, Vite 8.3.4, dependency đã cài, bản sao tạm theo đầu vào Dockerfile frontend, không `.env.local`, `dist` trống. Chạy `cd frontend && VITE_CONTAINER_RUNTIME=1 node_modules/.bin/vite build`; `wc -c dist/assets/*.js`, `du -sb dist`. Thời gian một lượt Vite, không tính TypeScript, npm ci, CI hoặc deploy; không kết luận tăng tốc từ một lượt.

| Chỉ số | Trước | Sau | Tỷ lệ cải thiện |
|---|---:|---:|---:|
| Vòng lặp phân trang live | 3 | 1 | 66,7% |
| Dòng `api.ts` | 394 | 379 | 3,8% |
| Module Vite transform | 560 | 560 | 0% |
| JS entry (byte) | 886 908 | 885 848 | 0,12% |
| Entry gzip (kB Vite) | 250,68 | 250,56 | 0,05% |
| `dist` (byte) | 1 355 644 | 1 354 584 | 0,08% |
| Vite build | 3,27 s | 1,71 s | 47,7% quan sát |

- `node_modules/.bin/vitest run src/data/api.test.ts src/data/api.integration.test.ts src/data/api.fixture.test.ts src/data/useProposalFixtures.test.tsx src/chain/config.test.ts --maxWorkers=2`: 54 PASS, 0 FAIL, gồm 5 ca mới. `tsc -b` và `oxlint src/data/api{,.test}.ts`: exit 0. Không đo coverage toàn bộ.
- Chrome headless cục bộ, Playwright 1.56.1: `node scripts/check_runtime_config_browser.mjs` PASS 404 và 200 rỗng → cảnh báo → phục hồi fixture. Dashboard fixture 1366×900 và 390×844: 45 đề xuất, Tab → liên kết bỏ qua → Enter tới `main-content`, không tràn ngang.
- Thử riêng trong bản sao tạm với hai delta `TokenAmount.tsx` và `qa07_keyboard.mjs` của #105, không nhập vào nhánh. `verifyKeyboard` với fixture và người nhận khác Treasury: 390×844 PASS; 1366×900 Tab qua nút sao chép tới `#proposal-title` nhưng **không đạt** kiểm tra hiển thị trọn vẹn (đáy 900,109 px, viewport 900 px). Không hạ ngưỡng kiểm tra. Không thay thế QA07 live với ví/Anvil của #105, không kiểm tra Sepolia hay release. Khi tích hợp #105 cần kiểm tra lại focus desktop trong đúng chế độ QA07.

**Rollback**: hoàn nguyên cùng lúc `api.ts` và `api.test.ts` về bản trước PR-C; build lại với runtime bắt buộc, chạy lại nhóm kiểm thử trên. Không cần đổi DB, manifest, agent hay DNS.
