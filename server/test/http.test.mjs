import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, existsSync, unlinkSync, rmdirSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const here = dirname(fileURLToPath(import.meta.url));
const serverPath = join(here, '..', 'session-server.mjs');

async function freePort() {
  const server = createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}

test('MCP crea sesión, entrega Luau y recibe una respuesta aislada', { timeout: 20000 }, async () => {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  const directory = mkdtempSync(join(tmpdir(), 'dex-http-'));
  const file = join(directory, 'sessions.json');
  const mcpToken = 'mcp-test-token-12345678901234567890123456789';
  const child = spawn(process.execPath, [serverPath], {
    env: { ...process.env, PUBLIC_URL: 'https://roblox.example.test', MCP_TOKEN: mcpToken,
      PORT: String(port), BIND: '127.0.0.1', SESSION_FILE: file },
    stdio: ['ignore', 'ignore', 'pipe']
  });
  let stderr = '';
  child.stderr.on('data', chunk => { stderr += chunk.toString().slice(0, 2000); });
  try {
    let ready = false;
    for (let attempt = 0; attempt < 60; attempt++) {
      if (child.exitCode != null) throw new Error(`Servidor salió: ${stderr}`);
      try {
        const response = await fetch(`${base}/health`);
        if (response.ok) { ready = true; break; }
      } catch { /* startup */ }
      await delay(100);
    }
    assert.equal(ready, true, stderr);

    const ui = await fetch(`${base}/ui`);
    assert.equal(ui.status, 200);
    assert.match(await ui.text(), /Conecta una sesión/);
    const uiScript = await fetch(`${base}/ui/app.js`);
    assert.match(await uiScript.text(), /mcp_servers\.dex_sessions/);
    assert.match(ui.headers.get('content-security-policy'), /script-src 'self'/);
    const anonymous = await fetch(`${base}/api/sessions`);
    assert.equal(anonymous.status, 401);
    const browserHeaders = { Authorization: `Bearer ${mcpToken}`, Origin: base,
      'Content-Type': 'application/json' };
    const browserCreate = await fetch(`${base}/api/sessions`, { method: 'POST', headers: browserHeaders,
      body: JSON.stringify({ id: 'desde-ui' }) });
    assert.equal(browserCreate.status, 201);
    const browserSession = await browserCreate.json();
    assert.match(browserSession.loader, /local user = "desde-ui"/);
    const browserList = await fetch(`${base}/api/sessions`, { headers: browserHeaders });
    assert.equal(browserList.status, 200);
    assert.ok((await browserList.json()).sessions.some(row => row.id === 'desde-ui'));
    const browserLoader = await fetch(`${base}/api/sessions/desde-ui/loader`, { headers: browserHeaders });
    assert.equal((await browserLoader.json()).loader, browserSession.loader);

    const postMcp = async (id, method, params = {}) => {
      const response = await fetch(`${base}/mcp`, { method: 'POST', headers: {
        Authorization: `Bearer ${mcpToken}`, 'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream'
      }, body: JSON.stringify({ jsonrpc: '2.0', id, method, params }) });
      if (response.status !== 200) throw new Error(`MCP HTTP ${response.status}: ${await response.text()}`);
      const body = await response.text();
      if (response.headers.get('content-type')?.includes('text/event-stream')) {
        const data = body.split(/\r?\n/).find(line => line.startsWith('data: '));
        if (!data) throw new Error(`Respuesta MCP sin datos: ${body.slice(0, 200)}`);
        return JSON.parse(data.slice(6));
      }
      return JSON.parse(body);
    };
    const unauthorized = await fetch(`${base}/mcp`, { method: 'POST' });
    assert.equal(unauthorized.status, 401);
    const init = await postMcp(1, 'initialize', {
      protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' }
    });
    assert.ok(init.result);
    const listed = await postMcp(2, 'tools/list');
    assert.ok(listed.result.tools.some(tool => tool.name === 'session_create'));
    assert.ok(listed.result.tools.some(tool => tool.name === 'monitor_start'));
    assert.ok(listed.result.tools.some(tool => tool.name === 'monitor_read'));
    assert.ok(!listed.result.tools.some(tool => tool.name.startsWith('iy_')));
    const created = await postMcp(3, 'tools/call', {
      name: 'session_create', arguments: { id: 'Pepito', expectedUserId: 42 }
    });
    const session = JSON.parse(created.result.content[0].text);
    assert.equal(session.id, 'pepito');
    const joinKey = /local code = "([a-f0-9]{64})"/.exec(session.loader)?.[1];
    assert.ok(joinKey);
    const loaded = await fetch(`${base}/client/pepito/${joinKey}.lua`);
    assert.equal(loaded.status, 200);
    const client = await loaded.text();
    assert.match(client, /local SESSION_ID = "pepito"/);
    assert.ok(client.length < 40000, 'el cliente inicial debe ser ligero');
    assert.doesNotMatch(client, /IY_SOURCE|Infinite Yield/);
    const clientToken = /local TOKEN = "([a-f0-9]{64})"/.exec(client)?.[1];
    assert.ok(clientToken);
    assert.equal((await fetch(`${base}/client/pepito/${'0'.repeat(64)}.lua`)).status, 404);

    const bridgeHeaders = { Authorization: `Bearer ${clientToken}`, 'Content-Type': 'application/json' };
    const beforeHello = await fetch(`${base}/bridge/pepito/next`, { headers: bridgeHeaders });
    assert.equal(beforeHello.status, 403);
    const dexBeforeHello = await fetch(`${base}/bridge/pepito/dex-source`, { headers: bridgeHeaders });
    assert.equal(dexBeforeHello.status, 403);
    const wrongUser = await fetch(`${base}/bridge/pepito/hello`, { method: 'POST', headers: bridgeHeaders,
      body: JSON.stringify({ username: 'wrong', userId: 43 }) });
    assert.equal(wrongUser.status, 403);
    const hello = await fetch(`${base}/bridge/pepito/hello`, { method: 'POST', headers: bridgeHeaders,
      body: JSON.stringify({ username: 'test_user', userId: 42, placeId: 123, dexReady: false }) });
    assert.equal(hello.status, 200);
    const dexSource = await fetch(`${base}/bridge/pepito/dex-source`, { headers: bridgeHeaders });
    assert.equal(dexSource.status, 200);
    const dexCode = (await dexSource.json()).source;
    assert.match(dexCode, /EmbeddedModules/);
    assert.match(dexCode, /DEX_MCP_API = Main/);
    assert.ok(dexCode.length < 180000, 'el núcleo Dex++ debe cargarse sin los módulos grandes');
    const libSource = await fetch(`${base}/bridge/pepito/dex-module/Lib`, { headers: bridgeHeaders });
    assert.equal(libSource.status, 200);
    assert.match((await libSource.json()).source, /Lib Module/);
    const call = postMcp(4, 'tools/call', {
      name: 'execute_luau', arguments: { sessionId: 'pepito', code: 'return 7' }
    });
    const next = await fetch(`${base}/bridge/pepito/next`, { headers: bridgeHeaders });
    assert.equal(next.status, 200);
    const job = await next.json();
    assert.equal(job.op, 'execute_luau');
    const result = await fetch(`${base}/bridge/pepito/result`, { method: 'POST', headers: bridgeHeaders,
      body: JSON.stringify({ id: job.id, ok: true, result: { values: [7], count: 1 } }) });
    assert.equal(result.status, 200);
    const finished = await call;
    assert.deepEqual(JSON.parse(finished.result.content[0].text), { values: [7], count: 1 });
    const status = await postMcp(5, 'tools/call', {
      name: 'session_status', arguments: { sessionId: 'pepito' }
    });
    assert.equal(JSON.parse(status.result.content[0].text).roblox.username, 'test_user');
    const closedUi = await postMcp(6, 'tools/call', {
      name: 'session_close', arguments: { sessionId: 'desde-ui' }
    });
    assert.equal(closedUi.result.isError, undefined);
  } finally {
    child.kill();
    await Promise.race([new Promise(resolve => child.once('exit', resolve)), delay(2000)]);
    if (existsSync(file)) unlinkSync(file);
    rmdirSync(directory);
  }
});
