#!/bin/bash
# Run only after reviewing this checkout. Never enables a service or timer.
set -euo pipefail
umask 077
[[ $(id -u) == 0 ]] || { echo 'Run as root on the authorized frontend VM.' >&2; exit 1; }
exec 9>/run/lock/dao-frontend-cd-install.lock
flock -n 9 || { echo 'Another frontend installation is running.' >&2; exit 1; }

target=/etc/nginx/conf.d/dao-frontend-preview.conf
backup_root=/var/backups/dao-frontend-cd
restore_nginx() {
    local saved=$1 temporary
    [[ ! -L $target ]] || { echo 'Refusing a symlink Nginx target.' >&2; return 1; }
    case $(cat "$saved/presence") in
        present)
            temporary=$(mktemp /etc/nginx/conf.d/.dao-frontend-restore.XXXXXX)
            cp -p -- "$saved/previous.conf" "$temporary"
            mv -fT -- "$temporary" "$target"
            ;;
        absent) rm -f -- "$target" ;;
        *) echo 'Invalid backup marker.' >&2; return 1 ;;
    esac
    nginx -t && systemctl reload nginx
}
if [[ ${1:-} == --restore-nginx && $# == 2 ]]; then
    saved=$(realpath -e -- "$2")
    [[ $saved == "$backup_root"/nginx.* && -d $saved && ! -L $2 &&
       $(stat -c %u "$saved") == 0 && $(stat -c %a "$saved") == 700 ]] || {
        echo 'Use an installer-created root-only backup directory.' >&2; exit 1;
    }
    restore_nginx "$saved"
    exit
fi
[[ $# == 0 ]] || { echo 'Usage: install.sh [--restore-nginx /var/backups/dao-frontend-cd/nginx.…]' >&2; exit 2; }
source_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
for input in "$source_dir/agent.py" "$source_dir/dao-frontend-cd.service" \
             "$source_dir/dao-frontend-cd.timer" "$source_dir/../nginx.conf"; do
    [[ -f $input && ! -L $input ]] || { echo 'Missing reviewed installer input.' >&2; exit 1; }
done
command -v python3 >/dev/null
command -v nginx >/dev/null
systemctl is-active --quiet nginx || { echo 'Nginx must already be installed and running; this installer will not start it.' >&2; exit 1; }
if systemctl is-active --quiet dao-frontend-cd.service ||
   systemctl is-active --quiet dao-frontend-cd.timer ||
   systemctl is-enabled --quiet dao-frontend-cd.timer 2>/dev/null; then
    echo 'Stop/disable the reviewed frontend timer and service before replacing their files.' >&2
    exit 1
fi
[[ -d /etc/nginx/conf.d && ! -L $target ]] || { echo 'Expected regular Nginx conf.d layout.' >&2; exit 1; }
[[ ! -e $target || -f $target ]] || { echo 'Nginx target is not a regular file.' >&2; exit 1; }
nginx -t
install -d -o root -g root -m 0700 "$backup_root"
saved=$(mktemp -d "$backup_root/nginx.XXXXXXXX")
if [[ -f $target ]]; then
    cp -p -- "$target" "$saved/previous.conf"
    printf 'present\n' > "$saved/presence"
else
    printf 'absent\n' > "$saved/presence"
fi
# A bad candidate is never reloaded; a reload failure restores the prior file.
rollback_on_error() {
    local result=$?
    trap - ERR
    echo "Installation failed; restoring Nginx from $saved" >&2
    if ! restore_nginx "$saved"; then
        echo "Nginx restoration needs operator attention. Backup: $saved" >&2
    fi
    exit "$result"
}
trap rollback_on_error ERR
if ! cmp -s "$source_dir/../nginx.conf" "$target"; then
    candidate=$(mktemp /etc/nginx/conf.d/.dao-frontend-candidate.XXXXXX)
    install -o root -g root -m 0644 "$source_dir/../nginx.conf" "$candidate"
    mv -fT -- "$candidate" "$target"
    nginx -t
    systemctl reload nginx
fi
# No downloaded artifact or repository checkout is executed by this installation.
install -d -o root -g root -m 0755 /opt/dao-frontend /opt/dao-frontend-cd
install -d -o root -g root -m 0700 /etc/dao-frontend-cd
install -o root -g root -m 0755 "$source_dir/agent.py" /opt/dao-frontend-cd/agent.py
install -o root -g root -m 0644 "$source_dir/dao-frontend-cd.service" /etc/systemd/system/dao-frontend-cd.service
install -o root -g root -m 0644 "$source_dir/dao-frontend-cd.timer" /etc/systemd/system/dao-frontend-cd.timer
systemctl daemon-reload
trap - ERR
printf 'Installed; timer NOT enabled or started. Review policy/token before use. Nginx backup: %s\n' "$saved"
