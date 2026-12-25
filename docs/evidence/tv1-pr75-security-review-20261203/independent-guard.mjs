import fs from 'node:fs/promises';
import http from 'node:http'; import https from 'node:https'; import net from 'node:net'; import tls from 'node:tls'; import dns from 'node:dns';
import { BaseWallet, SigningKey } from '../source/node_modules/ethers/lib.esm/index.js';
import { syncBuiltinESMExports } from 'node:module';
import { constants } from 'node:fs';
const deny = () => { process.stderr.write('INDEPENDENT_FORBIDDEN_NETWORK_SIGNING\n'); process.exit(90); };
globalThis.fetch = deny;
http.get = http.request = https.get = https.request = net.connect = net.createConnection = net.Socket.prototype.connect = tls.connect = dns.lookup = dns.resolve = deny;
BaseWallet.prototype.signTransaction = BaseWallet.prototype.signMessage = BaseWallet.prototype.signTypedData = SigningKey.prototype.sign = deny;
const open = fs.open;
fs.open = async (path, flags, ...args) => {
  const handle = await open(path, flags, ...args);
  if (process.env.TV1_PARTIAL === '1' && String(path).endsWith('/bootstrap/B') && (flags & constants.O_CREAT)) {
    handle.writeFile = async bytes => { await handle.write(bytes.subarray(0, 19)); throw new Error('TV1 synthetic partial write'); };
  }
  return handle;
};
syncBuiltinESMExports();
