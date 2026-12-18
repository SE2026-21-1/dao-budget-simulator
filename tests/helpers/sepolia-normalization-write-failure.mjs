// Synthetic regression only: simulate a device/write failure after the first copied wallet.
import fs from 'node:fs/promises';
import { constants } from 'node:fs';
import { join } from 'node:path';
import { syncBuiltinESMExports } from 'node:module';
const destination = process.argv[process.argv.indexOf('--destination-directory') + 1];
const originalOpen = fs.open;
fs.open = async (path, flags, ...args) => {
  if (path === join(destination, 'bootstrap/B') && typeof flags === 'number' && (flags & constants.O_CREAT)) {
    throw new Error('synthetic write failure');
  }
  return originalOpen(path, flags, ...args);
};
syncBuiltinESMExports();
