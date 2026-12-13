# Hai VM — capacity quan sát được, backend boot chưa đủ gate

## Kết luận

**NO_GO cho normal backend/full-stack boot hiện tại.** Không gửi yêu cầu start/reboot/rescue/resize backend. Không xin một blanket startup approval khi chưa thể chứng minh boot không tự chạy Anvil cũ/CD/writers. Operator cần cấp quyền và khả năng inspect/contain guest root khi backend vẫn tắt, rồi mới có preflight cho một startup authorization mới, scoped rõ ràng.

Không giảm/đổi swap host, partition, flavor, Docker/Nova volumes hoặc PostgreSQL. Không reset/initialize/restore Anvil, không thay tunnel token/DNS. `state.json`0byte là sự kiện operator đã báo; không cần chạy lại Anvil để xác nhận.

## Host và Nova không phải cùng một loại capacity

Snapshot host07:59:48Z, sau browser acceptance; backend vẫn SHUTOFF:

| Metric | Quan sát |
|---|---|
| Physical RAM |7.7GiB total;1.3GiB available theo free-h|
| Physical swap |15GiB total;7.2GiB used;8.8GiB free; cấu hình không đổi|
| Swap activity |Ba interval1s: si4/12/40KiB/s; so0/0/0. Hàng vmstat đầu là since-boot average, không dùng làm current rate|
| CPU |4cores; load1.11/0.92/1.15; idle64/74/83% ở ba intervals; wait1/1/0%|
| PSI memory |avg10/60/300 some0/full0 tại snapshot|
| PSI IO |avg10/60 some0/full0; avg300 some0.04/full0.01|
| PSI CPU |some avg10=4.79%; full0|
| Physical filesystem |9,497,886,720bytes free;91%used|
| QEMU processes |Một qemu-system-x86 quan sát được, RSS569,068KiB; không dump command line/environment|
| Frontend flavor |1vCPU,512MiB,5GiB; guest swap512MiB đã có|
| Backend flavor |2vCPU,2048MiB,20GiB; không resize|
| Nova hypervisor |up/enabled,4vCPU/3used; RAM7833/3072used/free4761MiB; local97/25used/free72GiB; running_vms2 do API báo|

Nova allocation/scheduler counters gồm reservation/domain accounting và có thể lag; không coi free4761MiB/free72GiB hoặc running_vms2 là chứng minh RAM/disk thật còn trống hay backend đang chạy. Server API trả frontend ACTIVE/power1, backend SHUTOFF/power4; host chỉ thấy một QEMU. Physical MemAvailable1.3GiB thấp hơn guest backend2048MiB, chưa kể host/QEMU/Kolla reserve. Swap free không là RAM headroom hoặc cam kết latency. CPU hiện chưa bão hòa, nhưng đây chỉ là short idle/steady sample, không phải benchmark hai full stacks.

[INFERENCE] Maintenance OS-only boot có thể có working set nhỏ hơn flavor RAM, nhưng chưa được đo/được cấp quyền và không chứng minh API/indexer/PostgreSQL concurrency an toàn. Không chạy thử full case để tìm PASS trên host ít RAM. Chỉ đánh giá lại sau containment, resource scope và startup authorization riêng.

## Vì sao chưa thể normal-boot

Source repository tại Dev6447755, **không phải chứng nhận filesystem đang deploy trên backend**:

- `deploy/anvil-demo/compose.yml:37–64`: Anvil `restart: unless-stopped`, chain31337, `--state /data/state.json`, write interval30s; bind mount dữ liệu operator. PostgreSQL/API/indexer/tunnel cũng có restart policy. Boot dockerd có thể tự khởi động containers mà không đi qua Compose CLI hoặc CD guard.
- Indexer phụ thuộc Anvil/PostgreSQL; API phụ thuộc indexer. Source này là demo Anvil cũ, không phải một topology Sepolia đã approve. Không gọi `compose up` để làm readiness xanh.
- `deploy/anvil-demo/cd/dao-demo-cd.timer`: OnBootSec2min, interval2min; deployed enabled state chưa đọc được. Không giả định timer đang disabled chỉ vì VM tắt.
- Source backend agent trusts workflow blob `e97ca24b6d91a8898cc7c949a201ea73ca26b237`; current Dev CI blob `211ec772c2cec6410bdfebeb89196b228ebef4ae`. `discover()` đúng fail-closed: CI workflow changed; operator review required. Không repin để vượt qua guard.
- Guard chỉ bảo vệ agent release path, **không** chặn Docker/systemd autostart của containers hiện hữu. Không dựa vào guard để bảo đảm Anvil không chạm state.
- SSH backend timeout phù hợp SHUTOFF; không dùng boot như một phép read-only inspect. Chưa có quyền host sudo cần cho offline libvirt/disk inspection; không mở/bypass disk hoặc secret stores bằng đường khác.

## Preflight tiếp theo phải có operator, chưa thực thi

1. Backend vẫn SHUTOFF: privileged host operator xác định đúng Nova instance/domain/backing disk từ actual inventory; inspect guest filesystem read-only. Không mount/repair original filesystem read-write chỉ để xem, không snapshot/copy/delete volume không được cấp quyền, không dùng rebuild.
2. Inventory autostart thực tế: systemd enabled/wants, Docker data-root/container restart metadata, any Compose launchers, cron/rc.local/cloud-init per-boot hooks, native API/indexer/tunnel services. Chỉ xuất names/restart/enabled/public source hashes, không full Docker inspect/env files vì có credentials.
3. Xin scoped offline-containment authorization: preserve backup of unit configuration; ensure dockerd/socket/containerd, DAO CD timer/service và các actual app/chain launchers không tự chạy. Mask/disable offline là thay đổi guest configuration cần permission riêng; không phải thao tác đã làm. Không sửa Anvil/state/DB/container/volume restart metadata mù.
4. Khi containment được verify và host headroom được operator chấp nhận, xin authorization mới cho **OS/SSH-only backend start**, không Docker/app/Anvil/CD. Không gộp quyền này với frontend reboot, security maintenance, funding hoặc deployment.
5. Sau approved maintenance boot: verify only intended guest processes; inspect deployed agent identity/guard, timer states, actual restart policy bằng formatted metadata-only Docker query khi được phép; không khởi động daemon/container chỉ để query. Compare host MemAvailable/PSI/swap/CPU/disk với baseline; nếu pressure không phù hợp, stop theo maintenance plan đã được approve, không hard reboot/resize tự ý.
6. Chỉ sau manifest/registration/readiness/authority riêng mới chuẩn bị topology Sepolia tương ứng. Existing broken Anvil không là fallback. Backend API/indexer startup là gate khác với OS boot và SC10 signing/funding/bootstrap.

### Operator command shape, chỉ sau discovery/permission

Nova metadata đã xác định backend domain **`instance-0000000c`** (frontend là `instance-0000000d`), không cần đoán. Các lệnh inventory sau là read-only; libvirt/disk access vẫn cần host operator:

```sh
openstack server show b9a59903-b03e-47b4-8b87-5a62e58c909e \
  -c status -c OS-EXT-SRV-ATTR:instance_name
sudo docker ps --format '{{.Names}}'
# Chọn đúng libvirt container từ actual inventory; không dump environment.
# Trong libvirt context đã xác định:
virsh domblklist instance-0000000c --details
```

Không có literal start command trong packet này để tránh copy/paste vượt gate. Không đoán container hoặc disk path, không mount guest root read-write khi chưa được cấp quyền. Nếu chưa có read-only guest-root access hoặc containment proof, **HOLD**; chưa có startup request đủ an toàn để trình operator.

Backend remains SHUTOFF; API HTTPS530 không được đổi thành fixture/live PASS. Không cần xem database, wallet/private RPC credentials để hoàn tất readiness audit này.
