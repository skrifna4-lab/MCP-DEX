import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

const ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,31}$/;

export function normalizeSessionId(value) {
  const id = String(value ?? '').trim().toLowerCase();
  if (!ID_PATTERN.test(id)) throw new Error('ID de sesión: usa 1 a 32 letras, números, _ o -');
  return id;
}

export function secretMatches(provided, expected) {
  if (typeof provided !== 'string' || typeof expected !== 'string') return false;
  const left = Buffer.from(provided);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

function newSecret() { return randomBytes(32).toString('hex'); }

export class SessionStore {
  constructor({ file, publicUrl, pollMs = 8000, maxSessions = 100, maxQueue = 100 }) {
    this.file = file;
    this.publicUrl = publicUrl.replace(/\/$/, '');
    this.pollMs = pollMs;
    this.maxSessions = maxSessions;
    this.maxQueue = maxQueue;
    this.sessions = new Map();
    if (file && existsSync(file)) {
      const saved = JSON.parse(readFileSync(file, 'utf8'));
      for (const entry of saved.sessions ?? []) {
        const id = normalizeSessionId(entry.id);
        if (!/^[a-f0-9]{64}$/.test(entry.joinToken) || !/^[a-f0-9]{64}$/.test(entry.clientToken)) continue;
        this.sessions.set(id, this.runtime({ ...entry, id }));
      }
    }
  }

  runtime(entry) {
    return { ...entry, lastSeen: 0, info: null, queue: [], pending: new Map(), waiter: null };
  }

  save() {
    if (!this.file) return;
    mkdirSync(dirname(this.file), { recursive: true });
    const sessions = [...this.sessions.values()].map(({ id, joinToken, clientToken, createdAt, expectedUserId }) =>
      ({ id, joinToken, clientToken, createdAt, expectedUserId }));
    const temporary = `${this.file}.tmp`;
    writeFileSync(temporary, JSON.stringify({ version: 1, sessions }, null, 2), { mode: 0o600 });
    renameSync(temporary, this.file);
  }

  create(value, expectedUserId) {
    const id = normalizeSessionId(value);
    if (this.sessions.has(id)) throw new Error(`La sesión ${id} ya existe`);
    if (this.sessions.size >= this.maxSessions) throw new Error('Límite de sesiones alcanzado');
    if (expectedUserId != null && (!Number.isSafeInteger(expectedUserId) || expectedUserId <= 0))
      throw new Error('expectedUserId debe ser un entero positivo');
    const entry = this.runtime({ id, joinToken: newSecret(), clientToken: newSecret(),
      createdAt: new Date().toISOString(), expectedUserId: expectedUserId ?? null });
    this.sessions.set(id, entry);
    this.save();
    return { id, createdAt: entry.createdAt, loader: this.loader(entry) };
  }

  get(value) { return this.sessions.get(normalizeSessionId(value)); }

  require(value) {
    const session = this.get(value);
    if (!session) throw new Error(`No existe la sesión ${value}`);
    return session;
  }

  loader(session) {
    return `local user = ${JSON.stringify(session.id)}\nlocal code = ${JSON.stringify(session.joinToken)}\nlocal base = ${JSON.stringify(this.publicUrl)}\nlocal env = (getgenv and getgenv()) or _G\nenv.MCP_DEX_SESSION = {user = user, url = base .. "/client/" .. user .. "/" .. code .. ".lua"}\nloadstring(game:HttpGet(env.MCP_DEX_SESSION.url))()\n`;
  }

  describe(session) {
    return { id: session.id, createdAt: session.createdAt, expectedUserId: session.expectedUserId,
      connected: Date.now() - session.lastSeen < 20000,
      lastSeen: session.lastSeen ? new Date(session.lastSeen).toISOString() : null,
      roblox: session.info, queued: session.queue.length, pending: session.pending.size };
  }

  list() { return [...this.sessions.values()].map(session => this.describe(session)); }

  hello(session, info) {
    if (session.expectedUserId != null && Number(info?.userId) !== session.expectedUserId)
      throw new Error('El UserId de Roblox no coincide con esta sesión');
    session.info = {
      username: String(info?.username ?? '').slice(0, 64), userId: Number(info?.userId) || null,
      placeId: Number(info?.placeId) || null, jobId: String(info?.jobId ?? '').slice(0, 128),
      iyReady: Boolean(info?.iyReady), dexReady: Boolean(info?.dexReady),
      iyError: info?.iyError ? String(info.iyError).slice(0, 500) : null
    };
    this.touch(session);
  }

  touch(session) { session.lastSeen = Date.now(); }

  enqueue(session, op, args = {}, timeoutMs = 45000) {
    if (Date.now() - session.lastSeen >= 20000) return Promise.reject(new Error('Roblox no está conectado a esta sesión'));
    if (session.pending.size >= this.maxQueue) return Promise.reject(new Error('Cola de la sesión llena'));
    const id = randomBytes(16).toString('hex');
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        session.pending.delete(id);
        session.queue = session.queue.filter(item => item.id !== id);
        reject(new Error(`Tiempo agotado esperando Roblox (${op})`));
      }, timeoutMs);
      session.pending.set(id, { resolve, reject, timeout });
      session.queue.push({ id, op, args });
      this.wake(session);
    });
  }

  wake(session) {
    if (!session.waiter || !session.queue.length) return;
    const finish = session.waiter;
    session.waiter = null;
    finish(session.queue.shift());
  }

  poll(session, finish) {
    this.touch(session);
    if (session.queue.length) return finish(session.queue.shift());
    if (session.waiter) session.waiter({});
    let finished = false;
    const timer = setTimeout(() => complete({}), this.pollMs);
    const complete = value => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (session.waiter === complete) session.waiter = null;
      finish(value);
    };
    session.waiter = complete;
    return complete;
  }

  report(session, report) {
    const item = session.pending.get(report?.id);
    if (!item) throw new Error('Operación caducada o desconocida');
    clearTimeout(item.timeout);
    session.pending.delete(report.id);
    this.touch(session);
    if (report.ok) item.resolve(report.result);
    else item.reject(new Error(String(report.error || 'Error de Roblox')));
  }

  close(value) {
    const session = this.require(value);
    if (session.waiter) session.waiter({});
    for (const item of session.pending.values()) {
      clearTimeout(item.timeout);
      item.reject(new Error('Sesión cerrada'));
    }
    session.pending.clear();
    this.sessions.delete(session.id);
    this.save();
    return { id: session.id, closed: true };
  }

  shutdown() {
    for (const session of [...this.sessions.values()]) {
      if (session.waiter) session.waiter({});
      for (const item of session.pending.values()) {
        clearTimeout(item.timeout);
        item.reject(new Error('Servidor detenido'));
      }
      session.pending.clear();
    }
  }
}
