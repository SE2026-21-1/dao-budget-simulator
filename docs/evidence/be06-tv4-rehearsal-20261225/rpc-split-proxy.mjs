// Read-only helper for BE06 when no single free Sepolia endpoint is sufficient.
// publicnode serves 500-block eth_getLogs but no historical state; drpc serves
// historical state but limits free eth_getLogs to 100 blocks. Forward each to the
// endpoint that supports it. Usage: node rpc-split-proxy.mjs, then
// RPC_URL=http://127.0.0.1:8545 npm run be06 -- rebuild ...
import http from 'node:http';

const logs = 'https://ethereum-sepolia-rpc.publicnode.com';
const state = 'https://sepolia.drpc.org';

http.createServer(async (request, response) => {
  let body = '';
  for await (const chunk of request) body += chunk;
  const upstream = /^eth_(call|getCode|getBalance)$/.test(JSON.parse(body).method) ? state : logs;
  for (let attempt = 0; ; attempt++) {
    try {
      const reply = await fetch(upstream, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body, signal: AbortSignal.timeout(15000),
      });
      if (!reply.ok) throw new Error(String(reply.status));
      const text = await reply.text();
      response.writeHead(200, { 'content-type': 'application/json' });
      return response.end(text);
    } catch {
      if (attempt >= 4) { response.writeHead(502); return response.end(); }
      await new Promise((resolve) => setTimeout(resolve, 400 * 2 ** attempt));
    }
  }
}).listen(8545, '127.0.0.1');
