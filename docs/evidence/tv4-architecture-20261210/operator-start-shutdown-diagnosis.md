# Operator-started VMs: shutdown mechanism and current TV4 gates

**Historical diagnosis window:** the HOLD/NOT EXECUTED containment disposition below is scoped to02:56–02:58UTC, before the later03:07–03:08 operator-reported authorized action. See the [chronological handoff](README.md) and [containment attribution](backend-containment-applied.md); no fresh/current runtime or independently verified original containment state is asserted.

Later read-only snapshot10December2026 approximately02:56–02:58UTC, after the operator stated both VMs had been started. No start/stop/reboot, containment, guest configuration, installation activation or chain mutation was performed in this follow-up.

## Proven shutdown mechanism, unproven initiator

The earlier authorized direct-libvirt starts are now correlated with guest previous-boot journals:

| VM | Host start UTC | Guest logind event UTC | Guest poweroff UTC | Host termination UTC |
|---|---|---|---|---|
|Frontend instance-0000000d|02:34:32|02:35:09 Power key pressed; Powering Off; System is powering down|02:35:13|02:35:14|
|Backend instance-0000000c|02:34:42|02:35:20 Power key pressed; Powering Off; System is powering down|02:35:24|02:35:25|

Evidence command on each guest: `sudo -n journalctl -b -1 -u systemd-logind --no-pager`, plus selected power/shutdown events. Real previous boot IDs: frontend19f69b2ce7bc4197ab646361c4f10aa0, backenda9fdbd44da3c41ed9d7794c568bfd152. Both show an orderly guest poweroff initiated by a power-key event, not an unexplained QEMU crash. Backend libvirt reason destroyed does not erase the directly observed orderly guest shutdown or identify its requester.

**Initiator/root control-plane cause remains UNPROVEN.** Could be a hypervisor/control-plane or operator-originated ACPI power-button event; guest logs alone do not name the caller. Do not assert Nova reconciliation, deliberate operator shutdown or OOM. No current-boot guest kernel OOM entries were found in scoped queries; no blanket historical no-OOM claim. Host selected journal has matching process termination and successful scope deactivation, not an OOM record. Invalid-XATTR warnings appear at startup but no evidence connects them causally to poweroff.

Host Kolla Nova/libvirt files are behind unreadable `/var/log/kolla` volume; host Docker socket and noninteractive sudo unavailable. Actual Nova DB power/vm/task state, instance action/request ID, nova-compute sync decision and libvirt requester logs remain missing. Need privileged read-only selected02:34–02:36UTC logs for UUIDsb9a59903-b03e-47b4-8b87-5a62e58c909e andf2a0d14a-f508-4f41-9f4f-c99b50473d0e. Do not dump credentials/config/environment or mount guest disks to obtain them.

Correction to startup procedure: these are Nova-managed instances. Previous TV4 startup used `virsh start`, which changed hypervisor power state without establishing Nova state consistency. **Use authorized Nova/Horizon server-start for future starts**, not a repeated libvirt start or disabling Nova reconciliation. A state-mismatch reconciliation is a plausible hypothesis, not proved as this shutdown's cause. No Nova config/timer/state reset or autostart change was made.

## Operator's later startup is reachable

Both domains RUNNING throughout subsequent read-only checks. Guest frontend boot0baa04e120b540c487e683d9fc510b7b starts02:54:01UTC; backend5bc75a50ce6c49fd96c14ea166c81027 starts02:54:16UTC. SSH successful to frontend192.168.248.232 and backend192.168.248.217. This observation is minutes, not long-duration acceptance.

Frontend systemd running,0failed units; nginx/cloudflared enabled+active; dao-frontend-cd.timer disabled+inactive; HTTPSruntime-config200 and exact fixture config. Current agent SHA2566efdecdbfed325b0718e0b1d51798dd8df91a106c7da064efc1a982406a4822b remains old1c09 implementation, not remediatedc012. Protected policy lacks approved_run_number and approved_size. No migration or new downloader execution. No broad credential inventory or secret read.

Backend systemd degraded from **dao-demo-cd.service**. Journal02:56:23UTC: `CD_FAILED: CI workflow changed; operator review required`. This is the reviewed fail-closed trust guard, not reason to repin/bypass or reset-failed. CDtimer enabled+active, RPCproxy enabled+active, Docker enabled+active. APIhealth200 remains degraded, chain31337/dao-demo-anvil, H19/K0, indexer lagging, last indexed30November. It is NOT Sepolia live. Frontend remains fixture/read-only.

## Exact containment targets now observable — still HOLD

| Container | ID prefix | Current sampled state | Restart policy / restart count |
|---|---|---|---|
|dao-demo-postgres|6f3ef262cb7a|Up, healthy|unless-stopped /0|
|dao-demo-api|07addae56be6|Up, healthy|unless-stopped /0|
|dao-demo-named-tunnel|365cb837f05f|Up|unless-stopped /0|
|dao-demo-tunnel|bf73428266bd|Up|unless-stopped /1|
|dao-demo-indexer|4a11dee4ffb0|Exited0, historical|unless-stopped /0|
|dao-demo-anvil|2933e6174d41|Exited2, historical|unless-stopped /14|
|dao-demo-api-before-compose|675d97b4ddc9|Exited0, historical|unless-stopped /0|
|dao-demo-indexer-before-compose|0b52ed866933|Exited0, historical|unless-stopped /0|

Selected docker inspection reports oom=false for all8at sample; not proof of all historical VM memory behavior. Historical Anvil restartCount14 is not a present observed restart loop. No logs/env/raw container inspect secrets dumped. Containers inspected with guest sudo read-only only.

Narrow proposed containment remains stop/disable dao-demo-cd.timer and dao-demo-rpc.service, set restart=no only exact exited Anvil/indexer IDs after rechecking identity/state; preserve PostgreSQL/data/API/tunnels and old stores. Record original policy/config first; rollback restores exact recorded enablement/restart metadata only after approval, not automatic starts. **HOLD/NOT EXECUTED**. No blanket Docker stop/prune/compose-up, workflow bypass or PostgreSQL reset.

## Resources and independent TV4 progress

Host02:58:05UTC: available1094MiB, swap6929MiB used; memoryPSI avg10some4.57/full2.41, I/Oavg10some11.44/full6.59, CPUavg10some23.98. Earlier interval observed swap-out40928KiB/s, followed by0; do not represent a quiet single sample as no pressure. No heavy local builds/tests started. Backend1461MiB available,0swap,13GiB diskfree; frontend274MiB available,511MiB swap/0used,1.8GiB diskfree at02:57sample.

Actual inactive revieweddd9 installation validator/public loader checks already PASS in preceding5a31f445packet. Active descriptor absent, stateUNKNOWN/HOLD, timingNO_GO and no spending authority. PR93exact80cb/PR94exact7cdb Ready for independent review; PR95exacte22 Draft, no peer reviews on refreshed GitHub. PR91exactc012 security approval does not install itself. No merge lacking review. Main/DNS/CD/funding/bootstrap remain separately gated.

Next reachable action needing owner access is selected Nova/libvirt requester log retrieval to distinguish power-state reconciliation from another ACPI requester. Do not replace diagnosis with another restart cycle. Infrastructure operation is restored at sampled time, not accepted as stable or Sepolia-ready.
