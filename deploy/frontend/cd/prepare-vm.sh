#!/bin/bash
# Explicit operator maintenance, never called by the CD agent or timer.
set -euo pipefail
umask 077
[[ $(id -u) == 0 && $(hostname -s) == dao-demo-fe-01 ]] || {
    echo 'Run as root only on the authorized dao-demo-fe-01 VM.' >&2; exit 1;
}
[[ -d /opt/dao-frontend && ! -L /opt/dao-frontend ]] || exit 1
[[ $(stat -c %u /opt/dao-frontend) == 0 ]] || exit 1
mode=$(stat -c %a /opt/dao-frontend)
(( (8#$mode & 8#022) == 0 )) || exit 1
[[ ! -L /opt/dao-frontend/.lock ]] || exit 1
if [[ -e /opt/dao-frontend/.lock ]]; then
    [[ -f /opt/dao-frontend/.lock && $(stat -c %u /opt/dao-frontend/.lock) == 0 &&
       $(stat -c %a /opt/dao-frontend/.lock) == 600 ]] || exit 1
fi
exec 9>>/opt/dao-frontend/.lock
chmod 0600 /opt/dao-frontend/.lock
flock -n 9 || { echo 'Deployment/update lock is busy; retry after maintenance completes.' >&2; exit 1; }

# Stop timers, not running apt/dpkg processes. Restore timers even on failure.
systemctl stop apt-daily.timer apt-daily-upgrade.timer
trap 'systemctl start apt-daily.timer apt-daily-upgrade.timer' EXIT
for unit in apt-daily.service apt-daily-upgrade.service; do
    state=$(systemctl show "$unit" -p ActiveState --value)
    [[ $state == inactive || $state == failed ]] || {
        echo 'Wait for the current package maintenance service; do not kill dpkg.' >&2; exit 1;
    }
done
[[ $(systemctl show apt-daily.service -p ExecStart --value) == *'/usr/lib/apt/apt.systemd.daily update'* &&
   $(systemctl show apt-daily-upgrade.service -p ExecStart --value) == *'/usr/lib/apt/apt.systemd.daily install'* ]] || {
    echo 'Unexpected distro apt entrypoint; operator review required.' >&2; exit 1;
}
install -d -m 0700 /var/backups/dao-frontend-cd
saved=$(mktemp -d /var/backups/dao-frontend-cd/memory.XXXXXXXX)
cp -p /etc/fstab "$saved/fstab"
systemctl cat apt-daily.timer apt-daily-upgrade.timer apt-daily.service apt-daily-upgrade.service > "$saved/apt-units.txt"

if [[ -e /swapfile || -L /swapfile ]]; then
    [[ -f /swapfile && ! -L /swapfile && $(stat -c %u /swapfile) == 0 &&
       $(stat -c %a /swapfile) == 600 && $(stat -c %s /swapfile) == 536870912 &&
       $(blkid -s TYPE -o value /swapfile) == swap ]] || {
        echo 'Refusing to overwrite an unknown existing swapfile.' >&2; exit 1;
    }
else
    available=$(df --output=avail -B1 / | tail -n 1 | tr -d ' ')
    [[ $available =~ ^[0-9]+$ && $available -ge 2147483648 ]] || {
        echo 'At least 2 GiB free inside this VM is required before creating swap.' >&2; exit 1;
    }
    fallocate -l 536870912 /swapfile
    chmod 0600 /swapfile
    mkswap --label dao-fe-swap /swapfile
fi
if ! swapon --show=NAME --noheadings | grep -Fxq /swapfile; then
    swapon /swapfile
fi
if ! awk '$1 == "/swapfile" { found=1 } END { exit !found }' /etc/fstab; then
    candidate=$(mktemp /etc/.dao-frontend-fstab.XXXXXXXX)
    cp -p /etc/fstab "$candidate"
    printf '\n/swapfile none swap sw 0 0\n' >> "$candidate"
    findmnt --verify --tab-file "$candidate"
    mv -fT "$candidate" /etc/fstab
else
    awk '$1 == "/swapfile" && $3 == "swap" { ok=1 } END { exit !ok }' /etc/fstab
fi
install -d -m 0755 /etc/sysctl.d
printf 'vm.swappiness = 20\n' > /etc/sysctl.d/60-dao-frontend-swap.conf
chmod 0644 /etc/sysctl.d/60-dao-frontend-swap.conf
sysctl --load /etc/sysctl.d/60-dao-frontend-swap.conf

# flock(1) and the agent's fcntl.flock use the same kernel lock. Security
# maintenance can wait; deployments fail closed instead of competing for RAM.
for operation in update install; do
    if [[ $operation == update ]]; then unit=apt-daily; else unit=apt-daily-upgrade; fi
    install -d -m 0755 "/etc/systemd/system/$unit.service.d"
    cat > "/etc/systemd/system/$unit.service.d/dao-frontend-lock.conf" <<EOF
[Service]
ExecStart=
ExecStart=/usr/bin/flock --exclusive /opt/dao-frontend/.lock /usr/lib/apt/apt.systemd.daily $operation
EOF
    chmod 0644 "/etc/systemd/system/$unit.service.d/dao-frontend-lock.conf"
done
for unit in apt-daily apt-daily-upgrade; do
    if [[ $unit == apt-daily ]]; then clock=02:47:00; else clock=03:07:00; fi
    install -d -m 0755 "/etc/systemd/system/$unit.timer.d"
    cat > "/etc/systemd/system/$unit.timer.d/dao-frontend-schedule.conf" <<EOF
[Timer]
OnCalendar=
OnCalendar=*-*-* $clock UTC
RandomizedDelaySec=0
Persistent=true
EOF
    chmod 0644 "/etc/systemd/system/$unit.timer.d/dao-frontend-schedule.conf"
done
systemctl daemon-reload
systemd-analyze verify apt-daily.service apt-daily-upgrade.service apt-daily.timer apt-daily-upgrade.timer
systemctl enable apt-daily.timer apt-daily-upgrade.timer
printf 'VM swap and serialized daily security maintenance configured. Backup: %s\n' "$saved"
free -m
swapon --show
df -B1 /
# EXIT restarts the still-enabled security timers after releasing this process.
