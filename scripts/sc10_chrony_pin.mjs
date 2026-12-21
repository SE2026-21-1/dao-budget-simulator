// Ubuntu noble-updates/main amd64 chrony 4.5-1ubuntu4.2, ./usr/sbin/chronyd.
// SHA-256 of the ELF, not the .deb. See #127 issuecomment-7916525700.
import { accessSync, closeSync, constants, fchmodSync, fstatSync, mkdtempSync, openSync,
  readSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { CaseError, sha256 } from './sc10_case_profile.mjs';

const digest = '7a834e478d8a904c39a348606a5d0ac58fd1ccbca24f333a8170c786af8ca508';
const size = 306232;
const flags = constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK;
const reject = () => { throw new CaseError('NTS_BINARY_PIN'); };

function standalone(path) {
  if (typeof path !== 'string' || !isAbsolute(path) || realpathSync(path) !== path) reject();
  const fd = openSync(path, flags);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size !== size || (stat.mode & 0o6000)) reject();
    accessSync(`/proc/self/fd/${fd}`, constants.X_OK);
    const bytes = Buffer.allocUnsafe(size);
    if (readSync(fd, bytes) !== size || sha256(bytes) !== digest) reject();
    return bytes;
  } finally { closeSync(fd); }
}

// A read-only descriptor alone does not prevent in-place writes. Both children
// execute the same unlinked, re-verified snapshot, never the caller's pathname.
export async function withPinnedChrony(path, diagnose) {
  if (process.platform !== 'linux' || process.arch !== 'x64' || !process.getuid() || !process.geteuid())
    throw new CaseError('NTS_CONFIGURATION');
  const bytes = standalone(path);
  const dir = mkdtempSync('/tmp/sc10-chrony-');
  const copy = `${dir}/chronyd`;
  let fd;
  try {
    writeFileSync(copy, bytes, { flag: 'wx', mode: 0o400 });
    fd = openSync(copy, flags);
    rmSync(copy);
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.nlink !== 0 || stat.size !== size ||
      readSync(fd, bytes) !== size || sha256(bytes) !== digest) reject();
    fchmodSync(fd, 0o500);
    return await diagnose(`/proc/${process.pid}/fd/${fd}`);
  } finally {
    if (fd !== undefined) closeSync(fd);
    rmSync(dir, { recursive: true, force: true });
  }
}
