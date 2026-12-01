import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const clientRoot = resolve(here, '..', 'client', 'roblox');
const dexRoot = join(clientRoot, 'DexPlusPlus');
const readSource = path => readFileSync(path, 'utf8').replace(/\r\n?/g, '\n');

let dexSource = readSource(join(dexRoot, 'header.lua')) + '\n\n' +
  'local dexMcpEnv = (getgenv and getgenv()) or _G\nlocal EmbeddedModules = {\n';
for (const file of readdirSync(join(dexRoot, 'modules')).filter(name => name.endsWith('.lua')).sort()) {
  const name = file.slice(0, -4);
  if (name === 'Explorer') {
    // Explorer comparte los locales selection/nodes con el núcleo de Dex++.
    dexSource += `["${name}"] = function()\n${readSource(join(dexRoot, 'modules', file))}\nend,\n`;
  } else {
    dexSource += `["${name}"] = function()\n` +
      `local source = dexMcpEnv.DEX_MCP_MODULE_FETCH("${name}")\n` +
      (name === 'Lib' ? 'source = "local oldgame = game\\n" .. source\n' : '') +
      'task.wait()\nlocal chunk, err = loadstring(source)\n' +
      `if not chunk then error("Módulo Dex++ ${name}: " .. tostring(err)) end\n` +
      'return chunk()\nend,\n';
  }
}
dexSource += '}\n' + readSource(join(dexRoot, 'main.lua'));
dexSource += '\nlocal dexMcpEnv = (getgenv and getgenv()) or _G\ndexMcpEnv.DEX_MCP_API = Main\n';

const client = readSource(join(clientRoot, 'session.template.lua'));
for (const marker of ['__BRIDGE_URL__', '__BRIDGE_TOKEN__', '__SESSION_ID__']) {
  if (client.split(marker).length !== 2) throw new Error(`Marcador inválido: ${marker}`);
}
if (/__IY_SOURCE__|__DEX_SOURCE__/.test(client)) throw new Error('La plantilla contiene una fuente embebida obsoleta');
writeFileSync(join(here, 'client_bundle.lua'), client);
writeFileSync(join(here, 'dex_bundle.lua'), dexSource);
console.error(`Cliente ligero: ${Buffer.byteLength(client)} bytes; Dex++ bajo demanda: ${Buffer.byteLength(dexSource)} bytes.`);
