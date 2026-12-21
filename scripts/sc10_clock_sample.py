# One read-only Linux clock snapshot. Keep process startup/teardown outside the
# bracket. Integer microseconds fit losslessly in Node's Number on this host.
import math
import time

with open('/proc/sys/kernel/random/boot_id', encoding='ascii') as source:
    boot_id = source.read().strip()
clocks = (time.CLOCK_MONOTONIC, time.CLOCK_BOOTTIME, time.CLOCK_REALTIME)
resolution_us = math.ceil(max(map(time.clock_getres, clocks)) * 1_000_000)
before = time.monotonic_ns()
boot = time.clock_gettime_ns(time.CLOCK_BOOTTIME)
wall = time.clock_gettime_ns(time.CLOCK_REALTIME)
after = time.monotonic_ns()
print(boot_id, before // 1000, boot // 1000, wall // 1000, after // 1000, resolution_us)
