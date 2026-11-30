import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmdirSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SessionStore, normalizeSessionId, secretMatches } from '../session-core.mjs';

test('ID legible separado de la credencial', () => {
  const store = new SessionStore({ publicUrl: 'https://roblox.example.test' });
  const created = store.create('Pepito');
  assert.equal(created.id, 'pepito');
  assert.match(created.loader, /local user = "pepito"/);
  assert.match(created.loader, /local code = "[a-f0-9]{64}"/);
  assert.match(created.loader, /local base = "https:\/\/roblox\.example\.test"/);
  assert.match(created.loader, /env\.MCP_DEX_SESSION = {user = user, url = base/);
  assert.equal(store.list()[0].joinToken, undefined);
  assert.equal(store.list()[0].clientToken, undefined);
  assert.throws(() => store.create('Pepito'), /ya existe/);
  assert.throws(() => normalizeSessionId('../otro'), /ID de sesión/);
  assert.equal(secretMatches('abc', 'abc'), true);
  assert.equal(secretMatches('abc', 'abd'), false);
});

test('las operaciones de una sesión no llegan a otra', async () => {
  const store = new SessionStore({ publicUrl: 'https://roblox.example.test', pollMs: 100 });
  store.create('uno');
  store.create('dos');
  const uno = store.require('uno');
  const dos = store.require('dos');
  store.hello(uno, { username: 'test_user', userId: 42, placeId: 1 });
  store.hello(dos, { username: 'otro', userId: 43, placeId: 2 });
  const pending = store.enqueue(uno, 'execute_luau', { code: 'return 7' }, 1000);
  const item = await new Promise(resolve => store.poll(uno, resolve));
  assert.equal(item.op, 'execute_luau');
  const empty = await new Promise(resolve => store.poll(dos, resolve));
  assert.deepEqual(empty, {});
  assert.throws(() => store.report(dos, { id: item.id, ok: true, result: 7 }), /desconocida/);
  store.report(uno, { id: item.id, ok: true, result: { values: [7] } });
  assert.deepEqual(await pending, { values: [7] });
  assert.equal(store.describe(dos).roblox.username, 'otro');
});

test('las sesiones sobreviven a un reinicio sin compartir colas', () => {
  const directory = mkdtempSync(join(tmpdir(), 'iy-dex-test-'));
  const file = join(directory, 'sessions.json');
  try {
    const first = new SessionStore({ file, publicUrl: 'https://roblox.example.test' });
    first.create('persistente', 42);
    const saved = JSON.parse(readFileSync(file, 'utf8'));
    assert.equal(saved.sessions.length, 1);
    const second = new SessionStore({ file, publicUrl: 'https://roblox.example.test' });
    assert.equal(second.require('persistente').expectedUserId, 42);
    assert.equal(second.describe(second.require('persistente')).connected, false);
    second.close('persistente');
    assert.equal(second.list().length, 0);
  } finally {
    unlinkSync(file);
    rmdirSync(directory);
  }
});
