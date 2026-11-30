import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMcpHandler, McpServer } from '@modelcontextprotocol/server';
import { toNodeHandler } from '@modelcontextprotocol/node';
import * as z from 'zod/v4';
import { SessionStore, secretMatches } from './session-core.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const publicUrl = String(process.env.PUBLIC_URL || '').replace(/\/$/, '');
const mcpToken = process.env.MCP_TOKEN || '';
const port = Number(process.env.PORT || 3000);
const bind = process.env.BIND || '0.0.0.0';
if (!/^https:\/\/[^/]+$/.test(publicUrl)) throw new Error('PUBLIC_URL debe ser un origen HTTPS sin ruta');
if (mcpToken.length < 32) throw new Error('MCP_TOKEN debe contener al menos 32 caracteres aleatorios');
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT inválido');

const bundle = readFileSync(join(here, 'client_bundle.lua'), 'utf8');
const uiHtml = readFileSync(join(here, 'web', 'index.html'));
const uiCss = readFileSync(join(here, 'web', 'style.css'));
const uiJs = readFileSync(join(here, 'web', 'app.js'));
const store = new SessionStore({
  file: resolve(process.env.SESSION_FILE || join(here, 'private', 'sessions.json')),
  publicUrl
});
const allowedHosts = new Set([new URL(publicUrl).host, `127.0.0.1:${port}`, `localhost:${port}`]);
const allowedOrigins = new Set([publicUrl, `http://127.0.0.1:${port}`, `http://localhost:${port}`]);

function textResult(value, error = false) {
  return { content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value) }],
    ...(error ? { isError: true } : {}) };
}

function safeTool(work) {
  return async args => {
    try { return textResult(await work(args)); }
    catch (error) { return textResult(String(error.message || error), true); }
  };
}

const commandDocs = [];
const iySource = readFileSync(join(here, '..', 'client', 'roblox', 'InfiniteYield.lua'), 'utf8');
const docPattern = /CMDs\[#CMDs \+ 1\] = \{NAME = '([^']*)', DESC = '([^']*)'\}/g;
for (const match of iySource.matchAll(docPattern)) commandDocs.push({ syntax: match[1], description: match[2] });

function registerRemote(server, name, description, schema, op) {
  server.registerTool(name, {
    description,
    inputSchema: schema.extend({ sessionId: z.string().min(1) })
  }, safeTool(async ({ sessionId, ...args }) => store.enqueue(store.require(sessionId), op, args)));
}

const handler = createMcpHandler(() => {
  const server = new McpServer({ name: 'iy-dex-sessions', version: '2.0.0' });
  server.registerTool('session_create', {
    description: 'Pide primero a la persona un nombre para su sesión. Crea una sesión aislada y entrega al usuario todo el campo loader para ejecutar en Roblox. La clave privada se genera automáticamente; no pidas el MCP_TOKEN por chat.',
    inputSchema: z.object({ id: z.string().min(1), expectedUserId: z.number().int().positive().optional() })
  }, safeTool(({ id, expectedUserId }) => store.create(id, expectedUserId)));
  server.registerTool('session_list', {
    description: 'Lista las sesiones sin exponer claves.', inputSchema: z.object({})
  }, safeTool(() => store.list()));
  server.registerTool('session_status', {
    description: 'Consulta la conexión, identidad y cola de una sesión.', inputSchema: z.object({ sessionId: z.string().min(1) })
  }, safeTool(({ sessionId }) => store.describe(store.require(sessionId))));
  server.registerTool('bridge_status', {
    description: 'Alias de session_status para consultar el puente de una sesión.', inputSchema: z.object({ sessionId: z.string().min(1) })
  }, safeTool(({ sessionId }) => store.describe(store.require(sessionId))));
  server.registerTool('session_loader', {
    description: 'Recupera el cargador privado de una sesión existente.', inputSchema: z.object({ sessionId: z.string().min(1) })
  }, safeTool(({ sessionId }) => ({ sessionId, loader: store.loader(store.require(sessionId)) })));
  server.registerTool('session_close', {
    description: 'Cierra una sesión y revoca sus claves.', inputSchema: z.object({ sessionId: z.string().min(1) })
  }, safeTool(({ sessionId }) => store.close(sessionId)));
  server.registerTool('iy_search_docs', {
    description: 'Busca documentación de comandos de Infinite Yield sin conectar Roblox.',
    inputSchema: z.object({ query: z.string().default(''), limit: z.number().int().min(1).max(100).default(30) })
  }, safeTool(({ query, limit }) => {
    const matches = commandDocs.filter(row => (row.syntax + ' ' + row.description).toLowerCase().includes(query.toLowerCase()));
    return { total: matches.length, commands: matches.slice(0, limit) };
  }));
  registerRemote(server, 'iy_list_commands', 'Lista comandos realmente cargados en Infinite Yield.',
    z.object({ query: z.string().default(''), offset: z.number().int().min(0).default(0), limit: z.number().int().min(1).max(200).default(50) }), 'iy_list');
  registerRemote(server, 'iy_run_command', 'Encola una cadena en Infinite Yield. Verifica luego su efecto.',
    z.object({ command: z.string().min(1) }), 'iy_run');
  registerRemote(server, 'iy_run_single', 'Ejecuta un comando individual de Infinite Yield.',
    z.object({ name: z.string().min(1), args: z.array(z.string()).default([]) }), 'iy_run_sync');
  registerRemote(server, 'execute_luau', 'Ejecuta Luau en el cliente Roblox de la sesión indicada.',
    z.object({ code: z.string().min(1).max(200000) }), 'execute_luau');
  registerRemote(server, 'search_instances', 'Busca instancias visibles para el cliente Roblox.',
    z.object({ query: z.string().default(''), className: z.string().default(''), root: z.string().default('game'),
      limit: z.number().int().min(1).max(200).default(50), maxScan: z.number().int().min(1).max(100000).default(20000) }), 'search_instances');
  registerRemote(server, 'list_children', 'Lista hijos de una instancia.',
    z.object({ ref: z.string().default('game'), offset: z.number().int().min(0).default(0), limit: z.number().int().min(1).max(200).default(50) }), 'list_children');
  registerRemote(server, 'inspect_instance', 'Examina una instancia y sus propiedades.',
    z.object({ ref: z.string(), properties: z.array(z.string()).max(100).optional() }), 'inspect_instance');
  registerRemote(server, 'get_property', 'Lee una propiedad Roblox.',
    z.object({ ref: z.string(), property: z.string().min(1) }), 'get_property');
  registerRemote(server, 'set_property', 'Modifica una propiedad Roblox visible para el cliente.',
    z.object({ ref: z.string(), property: z.string().min(1), value: z.unknown() }), 'set_property');
  registerRemote(server, 'set_attribute', 'Modifica o elimina un atributo Roblox.',
    z.object({ ref: z.string(), name: z.string().min(1), value: z.unknown() }), 'set_attribute');
  registerRemote(server, 'dex_load', 'Carga Dex++ en el cliente Roblox.', z.object({}), 'dex_load');
  registerRemote(server, 'dex_selection', 'Lee la selección de Dex++.', z.object({}), 'dex_selection');
  registerRemote(server, 'dex_view', 'Muestra una instancia en Dex++.', z.object({ ref: z.string() }), 'dex_view');
  registerRemote(server, 'dex_search', 'Busca en la vista de Dex++.', z.object({ query: z.string() }), 'dex_search');
  registerRemote(server, 'decompile_script', 'Usa la función de decompilación disponible en el ejecutor o Dex++.',
    z.object({ ref: z.string() }), 'decompile_script');
  return server;
}, { responseMode: 'json' });
const mcpNodeHandler = toNodeHandler(handler);

function sendJson(res, status, value) {
  if (res.destroyed || res.writableEnded) return;
  const body = JSON.stringify(value);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

function sendAsset(res, contentType, body) {
  res.writeHead(200, { 'Content-Type': contentType, 'Content-Length': body.length,
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    ...(contentType.startsWith('text/html') ? { 'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" } : {}) });
  res.end(body);
}

async function readJson(req) {
  const parts = [];
  let bytes = 0;
  for await (const part of req) {
    bytes += part.length;
    if (bytes > 2_000_000) throw new Error('Cuerpo HTTP demasiado grande');
    parts.push(part);
  }
  return JSON.parse(Buffer.concat(parts).toString('utf8') || '{}');
}

const httpServer = createServer(async (req, res) => {
  try {
    if (!allowedHosts.has(req.headers.host || '') || (req.headers.origin && !allowedOrigins.has(req.headers.origin)))
      return sendJson(res, 403, { error: 'Host u Origin no permitido' });
    const pathname = new URL(req.url, `http://${req.headers.host}`).pathname;
    if (pathname === '/' && req.method === 'GET') {
      res.writeHead(302, { Location: '/ui', 'Cache-Control': 'no-store' });
      return res.end();
    }
    if (pathname === '/ui' && req.method === 'GET') return sendAsset(res, 'text/html; charset=utf-8', uiHtml);
    if (pathname === '/ui/style.css' && req.method === 'GET') return sendAsset(res, 'text/css; charset=utf-8', uiCss);
    if (pathname === '/ui/app.js' && req.method === 'GET') return sendAsset(res, 'text/javascript; charset=utf-8', uiJs);
    if (pathname === '/health' && req.method === 'GET')
      return sendJson(res, 200, { ok: true, version: 3, sessions: store.sessions.size });
    if (pathname === '/api/sessions' || /^\/api\/sessions\/[a-z0-9][a-z0-9_-]{0,31}\/loader$/.test(pathname)) {
      const auth = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
      if (!secretMatches(auth, mcpToken)) return sendJson(res, 401, { error: 'Token MCP incorrecto' });
      if (pathname === '/api/sessions' && req.method === 'GET') return sendJson(res, 200, { sessions: store.list() });
      if (pathname === '/api/sessions' && req.method === 'POST') {
        const input = await readJson(req);
        try { return sendJson(res, 201, store.create(input.id, input.expectedUserId)); }
        catch (error) { return sendJson(res, 400, { error: String(error.message || error) }); }
      }
      const match = /^\/api\/sessions\/([a-z0-9][a-z0-9_-]{0,31})\/loader$/.exec(pathname);
      if (match && req.method === 'GET') {
        const session = store.get(match[1]);
        return session ? sendJson(res, 200, { id: session.id, loader: store.loader(session) })
          : sendJson(res, 404, { error: 'Sesión inexistente' });
      }
      return sendJson(res, 405, { error: 'Método no permitido' });
    }
    if (pathname === '/mcp') {
      const auth = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
      if (!secretMatches(auth, mcpToken)) return sendJson(res, 401, { error: 'Token MCP incorrecto' });
      return void mcpNodeHandler(req, res);
    }
    const loader = /^\/client\/([a-z0-9][a-z0-9_-]{0,31})\/([a-f0-9]{64})\.lua$/.exec(pathname);
    if (loader && req.method === 'GET') {
      const session = store.get(loader[1]);
      if (!session || !secretMatches(loader[2], session.joinToken)) return sendJson(res, 404, { error: 'Cargador no encontrado' });
      const client = bundle.replace('__BRIDGE_URL__', JSON.stringify(publicUrl))
        .replace('__BRIDGE_TOKEN__', JSON.stringify(session.clientToken))
        .replace('__SESSION_ID__', JSON.stringify(session.id));
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store',
        'Content-Length': Buffer.byteLength(client) });
      return res.end(client);
    }
    const bridge = /^\/bridge\/([a-z0-9][a-z0-9_-]{0,31})\/(hello|next|result)$/.exec(pathname);
    if (bridge) {
      const session = store.get(bridge[1]);
      if (!session) return sendJson(res, 410, { error: 'Sesión cerrada o inexistente' });
      const auth = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
      if (!secretMatches(auth, session.clientToken)) return sendJson(res, 401, { error: 'Token Roblox incorrecto' });
      if (bridge[2] === 'hello' && req.method === 'POST') {
        try { store.hello(session, await readJson(req)); }
        catch (error) { return sendJson(res, 403, { error: String(error.message || error) }); }
        return sendJson(res, 200, { ok: true, sessionId: session.id });
      }
      if (!session.info) return sendJson(res, 403, { error: 'Primero identifica el cliente con /hello' });
      if (bridge[2] === 'next' && req.method === 'GET') {
        const finish = store.poll(session, item => sendJson(res, 200, item));
        if (finish) res.on('close', () => finish({}));
        return;
      }
      if (bridge[2] === 'result' && req.method === 'POST') {
        try { store.report(session, await readJson(req)); }
        catch (error) { return sendJson(res, 404, { error: String(error.message || error) }); }
        return sendJson(res, 200, { ok: true });
      }
    }
    return sendJson(res, 404, { error: 'Ruta desconocida' });
  } catch (error) {
    console.error('HTTP:', error);
    if (!res.headersSent) sendJson(res, 400, { error: String(error.message || error) });
  }
});

httpServer.listen(port, bind, () => console.error(`IY/Dex sesiones en ${bind}:${port}`));
function stop() { store.shutdown(); httpServer.close(); void handler.close(); }
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
