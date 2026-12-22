# Read-only adjtimex(2), followed by the same bracketed Linux clock sample
# as the timesyncd path. No clock adjustment, daemon control or network I/O.
import ctypes as c
import os
import runpy
import sys


# Only use the Linux LP64 ABI. struct timex is 208 bytes; the remaining
# fields after status are output storage, not inputs to this decision.
class Timex(c.Structure):
    _fields_ = [('modes', c.c_uint), ('offset', c.c_long), ('freq', c.c_long),
                ('maxerror', c.c_long), ('esterror', c.c_long), ('status', c.c_int),
                ('remaining', c.c_byte * 164)]


if sys.platform != 'linux' or c.sizeof(c.c_long) != 8 or c.sizeof(Timex) != 208:
    sys.exit(1)
tx = Timex()  # modes == 0: query only
state = c.CDLL(None).adjtimex(c.byref(tx))
if state < 0:
    sys.exit(1)
print(state, tx.status, tx.maxerror, tx.esterror, end=' ')
runpy.run_path(os.path.join(os.path.dirname(__file__), '../../scripts/sc10_clock_sample.py'))
