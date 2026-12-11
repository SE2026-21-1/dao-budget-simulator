#!/bin/bash -p
set -euo pipefail
# No environment/CLI override; controller derives this tracked installation root.
packet="$(cd -- "$(/usr/bin/dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
exec /usr/bin/python3 -I "$packet/dao-sc10-funding-222-controller.py" "$@"
