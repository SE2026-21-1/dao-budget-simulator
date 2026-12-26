# SC01 — tổng hợp nghiệm thu

## Kết luận TV1 — 05/12/2026

**SC01 chính thức COMPLETED; TV1 hoàn thành 9/10 nhiệm vụ (90%, SC01–SC09).**
SC10 giữ **PENDING/BLOCKED**, chờ Sepolia.
TV1 đã đăng [final confirmation tại PR3](https://github.com/SE2026-21-1/dao-budget-simulator/pull/3#issuecomment-7430660011)
sau [acknowledgement TV4](https://github.com/SE2026-21-1/dao-budget-simulator/pull/3#issuecomment-7430463352).
Không suy từ comment này rằng GitHub Project đã được cập nhật.

Source build được nghiệm thu: exact merge PR3 **`1d290414cbdba45af8fb9e24d5841e2ef6864ee4`**,
tree `0089136b7e37b31c5052ef9eac4e88ba2d0a8283`; PR HEAD `9a406fedfbac6c54237712a536b0700fdad9bb73`.

| Tiêu chí [SC01](requirements/TV1_Cong_viec_Smart_Contracts.md#sc01-khởi-tạo-contract-và-chuẩn-tích-hợp) | Evidence và kết luận |
|---|---|
| Khóa toolchain/dependencies, cấu trúc contract và unit test | TV4 scoped ACCEPTED: Foundry 1.8.5, Solidity 0.8.37, OpenZeppelin 5.4.0, root forge-std 1.17.0; locks/gitlinks/recursive checkout nhất quán, optimizer 200, EVM osaka. |
| Bảng hàm/event/error/role, disburse, description v1 và mẫu chung | [Contracts](contracts.md), [ABI reference](sc06-abi-reference.md), [fixture SC01](../fixtures/sc01/disbursement-v1.json), [handoff](sc06-handoff.md); historical ABI/calldata/hash checks bên dưới giữ nguồn. |
| Clone sạch compile được; TV4 review toolchain | Exact committed remote clone tại merge SHA trên, không overlay/source hoặc out/cache/artifact cũ. TV4 compile 21 files với Solc 0.8.37 thành công, exit 0, stderr 0 byte, không warning trong lần build đó. |
| Ba thành viên còn lại đủ mẫu làm fixture; consumer review | Tái sử dụng [TV4 SC06 technical acceptance](https://github.com/SE2026-21-1/dao-budget-simulator/issues/43#issuecomment-7249785717), [TV1 final group confirmation](https://github.com/SE2026-21-1/dao-budget-simulator/issues/43#issuecomment-7250598353) và [TV3 scoped consumer acceptance](https://github.com/SE2026-21-1/dao-budget-simulator/issues/43#issuecomment-7250928576). TV1/TV2/TV3 scoped reviews hoàn tất; #43 closed, không cần xác nhận/rerun fixture lần nữa. |

Consumer acceptance giữ exact reviewed sources: Dev `498fcf5f15fadf38194612d89916ac519e88b59d`,
clean SC06 `227a0c9b4967ca5c78ca609600fa8e2845891418`, PR62 `d4a0fb563e66be951760167a6f62b246821dc17c`.
Chỉ tái sử dụng ABI/config/encoding và consumer handoff; không chuyển source SC06 thành source PR3,
không chuyển approval sang toàn bộ PR62/What-if hoặc source khác; merge/CI xanh không thay acknowledgement.

**Giới hạn:** remote source clone trên cùng máy Linux, dùng toolchain/compiler SVM cache đã cài;
không phải cold-toolchain installation, máy khác hoặc full release Q-CLONE. Compile osaka không xác nhận
runtime/testnet hỗ trợ osaka. Lần build mới chỉ compile unit-test source, không chạy tests/campaign.
Raw packet `/tmp/tv4-sc01-acceptance-20261204/` là local của TV4, không phải GitHub CI artifact.
Bằng chứng lịch sử dùng cache/overlay không được đổi nhãn thành exact committed remote clone.
Acceptance không thay blanket frontend/live/real-wallet/Sepolia acceptance, không đóng SC10/#20/#44
và không cấp quyền funding/signing/deployment. Không chạy lại campaign trong đợt cập nhật tài liệu này.

## Kiểm tra lịch sử — 14/10/2026

Đây là bằng chứng lịch sử của SC01 trước tích hợp TV4. Lệnh hiện tại là
`python3 scripts/check.py`; test selector cũ đã được thay bằng
`tests/unit/OperationAbiCompatibility.t.sol` (calldata fuzz và event topic).
Các kết quả bên dưới vẫn giữ nguyên lệnh và thời điểm đã chạy, không phải
kết quả của bộ kiểm tra TV4 hiện tại.

- `forge build`: thành công, Solidity 0.8.37.
- `forge test --match-path tests/unit/ITreasury.t.sol -vv`: 1 passed, 0 failed.
- `python3 scripts/check_sc01.py`: ABI compiler khớp ABI chia sẻ; calldata, descriptionHash và proposalId khớp fixture.
- `forge fmt --check` và `git diff --check`: đạt.
- Build và unit test cũng chạy thành công với out/cache mới trong thư mục tạm, chế độ offline.

Kiểm tra dùng dependency và compiler đã cài, không phải clone sạch trên máy mới.
Không có kiểm thử Treasury/voting/timelock thực tế vì chưa triển khai SC02–SC05.
Tại thời điểm 14/10 còn thiếu xác nhận toolchain, mẫu dữ liệu và clone sạch;
các phần thiếu nay được đối chiếu trong tổng hợp nghiệm thu 05/12 ở trên.
Đợt kiểm tra lịch sử không tạo commit hoặc push.
