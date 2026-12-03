# TV3 — Typography & visual density refinement

Nhánh: `feature/tv3-etherscan-ui-redesign`, tiếp tục PR #69. Chưa merge hoặc deploy production. Preview local của bản build đã kiểm tra: http://127.0.0.1:4182/.

## Screenshots before / after

Ảnh thật từ Chromium **Chrome/157.0.8103.78**, profile mới, browser zoom **100%**, DPR **1**, `visualViewport.scale = 1`. Không resize/retouch ảnh PNG. Các ảnh viewport giữ đúng kích thước ghi dưới đây. Mobile là viewport Chromium 390px, không phải bằng chứng thiết bị vật lý.

Dữ liệu **fixture BE01**, snapshot block **9000**; không phải bằng chứng API/indexer hoặc giao dịch ví live. Baseline chụp từ nhánh redesign trước refinement, không phải giao diện cũ trước PR #69.

| Viewport | Before | After |
| --- | --- | --- |
| 1366×768 | [Before](before-1366x768.png) | [After](after-1366x768.png) |
| 1440×900 | [Before](before-1440x900.png) | [After](after-1440x900.png) |
| 1920×1080 | [Before](before-1920x1080.png) | [After](after-1920x1080.png) |
| 390×844 | [Before](before-390x844.png) | [After](after-390x844.png) |

### Before — 1440×900

![Before typography refinement](before-1440x900.png)

### After — 1440×900

![After typography refinement](after-1440x900.png)

So sánh trực quan: tiêu đề, brand và KPI lớn hơn; mô tả dùng secondary text đậm hơn; status/metadata không còn chữ 10–11px. KPI tiền không bị giảm font theo viewport. Mobile xếp KPI thành một cột; bảng tự cuộn ngang, không scale toàn trang. Ở desktop, KPI Treasury rộng hơn để giữ số tiền dễ đọc. Proposal ID chuyển từ dòng phụ sang cột riêng, giữ nguyên nội dung và accessibility text, để hàng bảng cao 48px.

Container trước đó đã có max-width 1440px; refinement **giữ** mức này, không tuyên bố tăng từ một mức nhỏ hơn. Padding desktop tăng từ 24px lên 32px; navbar từ 64px lên 68px. Card padding 20px; không nhét thêm nội dung vào viewport bằng cách thu nhỏ chữ.

## Font thực tế, không chỉ CSS

- `CSS.getPlatformFontsForNode` xác nhận **Roboto**, `isCustomFont: true`, trên brand, navigation, page/section title, body description, KPI/label, table title cell, buttons, System Status, snapshot summary và badge.
- PostScript name được Chromium báo là **Roboto-Regular** ở cả bốn weight: đây là tên của **variable font**, không có nghĩa mọi chữ đang weight 400. Computed weight lần lượt 400/500/600/700; binary có trục `wght` 100–900; `font-synthesis: none`.
- [Specimen](roboto-weights-vietnamese-specimen.png) và [rendered-font JSON](font-specimen.json): toàn bộ U+1EA0–U+1EF9, Ă/ă, Đ/đ, Ĩ/ĩ, Ũ/ũ, Ơ/ơ, Ư/ư, ₫; cùng chuỗi **NFD** tương ứng và ký hiệu `≈`. Cả 400/500/600/700 chỉ render Roboto, không fallback trong specimen này.
- Các subset cũ chia Unicode ranges làm chuỗi tiếng Việt NFD fallback; ký hiệu `≈` cũng fallback. Thay bằng **một WOFF2 local** cho Latin/Vietnamese/punctuation/approximation, không chia run theo Unicode range. Không thay đổi hay normalize dữ liệu ứng dụng để che lỗi font.
- Font bundled: `frontend/src/assets/fonts/roboto-latin-vietnamese-wght-normal.woff2`, **76,904 bytes**. Width axis cố định 100%; weight vẫn variable. Bỏ dependency fontsource không còn dùng. Giữ nguyên `frontend/public/Roboto-LICENSE.txt` (SIL OFL 1.1).
- Nguồn [Google Fonts Roboto](https://github.com/google/fonts/tree/main/ofl/roboto), git blob `5522a368d9072fd88c299916e61fcff369949061`; [provenance và SHA-256](font-provenance.json). Không sửa outline hoặc cmap.
- Network của bản build: **0 external requests**, một font resource `/assets/roboto-latin-vietnamese-wght-normal-XkUNwn90.woff2`, không CDN. Xem [network và route audit](visual-audit.json).
- Ngoại lệ có chủ đích: ID/code là `ui-monospace, "SFMono-Regular", Consolas, monospace`, rendered **DejaVu Sans Mono**, 13px/400 trên máy kiểm tra. Không khẳng định Roboto cho code hoặc mọi ký hiệu trang trí.

## Actual computed styles — 1440×900

Font-family computed của các dòng Roboto: **`Roboto, Arial, sans-serif`**. Rendered font bên dưới được lấy qua Chromium CDP, không suy ra từ declaration. Width là border-box của element được đo, không phải chiều dài glyph. Số lẻ làm tròn 2 chữ số.

| Thành phần / selector | Font-size / weight | Rendered font | Width (px) |
| --- | --- | --- | ---: |
| Root `html` | 16 / 400 | Không gán rendered font cho node bao toàn trang | 1425 |
| Body | 15 / 400, line-height 22.5px (1.5) | Roboto trên body description được đo | 1425 |
| Brand `.editorial-brand__text` | 20 / 600 | Roboto | 192.61 |
| Nav đầu tiên `.editorial-topbar__tab` | 15 / 500 | Roboto | 74.48 |
| Page title `.editorial-title` | 28 / 600 | Roboto | 392.70 |
| Section title `.editorial-card__title` | 18 / 600 | Roboto | 229.06 |
| KPI value `.editorial-stat-card__value` | 30 / 500 | Roboto, gồm `≈` | 375.77 |
| KPI label `.editorial-stat-card__label` | 14 / 400 | Roboto | 375.77 |
| Table title cell `td:nth-child(2)` trên overview | 14 / 400 | Roboto | 404.55 |
| Table ID `code` | 13 / 400 | DejaVu Sans Mono | 109.58 |
| Primary button `.button-primary` | 14 / 500 | Roboto | 103.22 |
| System Status heading | 14 / 600 | Roboto | 89.72 |
| System Status API label / value | 13 / 400, 13 / 500 | Roboto | 20.22 / 99.98 |
| Snapshot summary | 13 / 400 | Roboto | 1359 |
| Status badge `Canceled` | 12 / 500 | Roboto | 67.92 |

[Component metrics](component-metrics-1440.json) chứa màu, line-height, width/height, padding và rendered fonts. [1440px raw metrics](after-1440-metrics.json) bổ sung root/body, KPI và scaling; các viewport còn lại có JSON tương ứng.

### Container và density

| Viewport | Main border-box (px) | Content bên trong padding (px) | Horizontal padding mỗi bên |
| --- | ---: | ---: | ---: |
| 1366×768 | 1351 | 1287 | 32 |
| 1440×900 | 1425 | 1361 | 32 |
| 1920×1080 | 1440 | 1376 | 32 |
| 390×844 | 375 | 343 | 16 |

Chênh lệch 15px ở các viewport có scrollbar là scrollbar Chromium, không phải zoom/scale. Main max-width 1440px. Navbar desktop cao 68px; logo desktop 40px, mobile 36px; button desktop 38–40px, mobile touch target 44px. Card padding 20px. Các hàng overview/proposals/treasury đo được **48px**. System Status desktop cao khoảng 100.59px, dùng chữ 13–14px và wrap khi cần. CSS zoom = 1, transform = none; audit không tìm thấy element bị scale. Không có page-level horizontal overflow; bảng mobile cuộn trong wrapper.

## Contrast

Màu thực tế: primary text `#111827`; secondary `#475569`; metadata `#64748B`; page `#F8F9FA`; card `#FFFFFF`; border `#E2E8F0`; primary `#047857`; link `#0369A1`. Không dùng opacity để làm text mờ; disabled buttons dùng màu opaque.

| Cặp màu | Contrast ratio |
| --- | ---: |
| Primary text / white | 17.74:1 |
| Secondary text / white | 7.58:1 |
| Metadata / white | 4.76:1 |
| Metadata / page | 4.51:1 |
| Link / white | 5.93:1 |
| White / primary button | 5.48:1 |

Audit text trên 6 routes × desktop/mobile: **0 text-contrast violations**, không có ordinary text dưới 12px. Đo foreground/background tại vị trí text, kể cả count nằm phía trên chart bars; không nhầm màu bar là nền của count. Đây là kiểm tra contrast của những surface fixture đã render, **không phải chứng nhận toàn bộ WCAG hoặc tất cả trạng thái live**.

## Verification sau lần sửa code cuối

- `npm run lint --prefix frontend`: **PASS**, 8 warning sẵn có trong `src/chain/wallet.tsx`; không sửa wallet để dọn warning.
- `npm run build --prefix frontend`: **PASS**, gồm `tsc -b`; còn warning chunk JS >500kB.
- `npm test --prefix frontend`: **129 passed, 1 skipped; 13 files passed, 1 skipped**.
- Chromium route audit: overview, proposals, treasury, governance, create proposal, proposal detail tại 1440px và 390px; **0 uncaught exceptions, 0 external requests**, text contrast/minimum size/scaling/overflow PASS.
- Mobile menu mở bằng Enter, đóng bằng Escape qua keyboard events thật; state `aria-expanded` được kiểm tra sau render.
- Bốn screenshot viewport và full-page captures được lấy từ **bản build** sau checks, không phải mock ảnh hoặc DOM bị chỉnh để tạo trạng thái giả.
- Phạm vi code: CSS, Roboto asset/dependency và bố trí cột của proposal table. Không thay API/data loaders, wallet hooks/session, Smart Contracts, transaction handlers, formatter, quyền giao dịch, query/pagination handlers hay snapshot semantics.

Logs: [lint](lint.log), [build](build.log), [regressions](regressions.log), [visual audit](visual-audit.log), [captures](capture.log).

## Các surface khác để nghiệm thu

| Surface | Desktop full page | Mobile full page |
| --- | --- | --- |
| Overview | [1440px](after-overview-1440-full.png) | [390px](after-overview-390-full.png) |
| Proposals | [1440px](after-proposals-1440-full.png) | [390px](after-proposals-390-full.png) |
| Treasury | [1440px](after-treasury-1440-full.png) | [390px](after-treasury-390-full.png) |
| Governance | [1440px](after-governance-1440-full.png) | [390px](after-governance-390-full.png) |
| Create proposal | [1440px](after-create-1440-full.png) | [390px](after-create-390-full.png) |
| Proposal detail | [1440px](after-detail-1440-full.png) | [390px](after-detail-390-full.png) |

[Mobile menu mở bằng keyboard](after-mobile-menu.png). Các full-page ảnh cao hơn viewport gốc vì chụp toàn trang; không phải thu nhỏ website để vừa màn hình.
