import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const clientRoot = resolve(here, '..', 'client', 'roblox');
const iyPath = join(clientRoot, 'InfiniteYield.lua');
const dexRoot = join(clientRoot, 'DexPlusPlus');
const readSource = path => readFileSync(path, 'utf8').replace(/\r\n?/g, '\n');
let iySource = readFileSync(iyPath, 'utf8');
let dexSource = readSource(join(dexRoot, 'header.lua')) + '\n\nlocal EmbeddedModules = {\n';
for (const name of readdirSync(join(dexRoot, 'modules')).filter(name => name.endsWith('.lua')).sort()) {
  dexSource += `["${name.slice(0, -4)}"] = function()\n${readSource(join(dexRoot, 'modules', name))}\nend,\n`;
}
dexSource += '}\n' + readSource(join(dexRoot, 'main.lua'));
const marker = 'function removecmd(cmd)';
if (iySource.split(marker).length !== 2) throw new Error('No se encontró el punto de inserción de Infinite Yield');
const api = `
-- API añadida por el puente MCP; ejecuta los comandos originales de IY.
local iyMcpEnv = (getgenv and getgenv()) or _G
iyMcpEnv.IY_MCP_API = {
    list = function(query, offset, limit)
        local rows, total = {}, 0
        query = string.lower(tostring(query or ""))
        offset = math.max(0, tonumber(offset) or 0)
        limit = math.clamp(tonumber(limit) or 50, 1, 200)
        for _, command in ipairs(cmds) do
            local name = tostring(command.NAME)
            local aliases = command.ALIAS or {}
            local matched = string.find(string.lower(name), query, 1, true) ~= nil
            if not matched then
                for _, alias in ipairs(aliases) do
                    if string.find(string.lower(tostring(alias)), query, 1, true) then matched = true break end
                end
            end
            if matched then
                total += 1
                if total > offset and #rows < limit then
                    rows[#rows + 1] = {name = name, aliases = aliases, plugin = command.PLUGIN}
                end
            end
        end
        return {total = total, offset = offset, commands = rows}
    end,
    queue = function(command)
        execCmd(tostring(command), Players.LocalPlayer, true)
        return {queued = true, command = tostring(command)}
    end,
    single = function(name, args)
        local command = findCmd(tostring(name))
        if not command then error("Comando de IY desconocido: " .. tostring(name)) end
        args = args or {}
        cargs = args
        local ok, result = pcall(command.FUNC, args, Players.LocalPlayer)
        if not ok then error(result) end
        return result
    end
}

`;
iySource = iySource.replace(marker, api + marker);
dexSource += '\nlocal dexMcpEnv = (getgenv and getgenv()) or _G\ndexMcpEnv.DEX_MCP_API = Main\n';

function longString(value) {
  for (let n = 1; n < 20; n++) {
    const eq = '='.repeat(n);
    const close = `]${eq}]`;
    if (!value.includes(close)) return `[${eq}[${value}]${eq}]`;
  }
  throw new Error('No se pudo delimitar fuente Luau');
}

let client = readFileSync(join(clientRoot, 'session.template.lua'), 'utf8');
client = client
  .replace('__IY_SOURCE__', longString(iySource))
  .replace('__DEX_SOURCE__', longString(dexSource));
if (/__IY_SOURCE__|__DEX_SOURCE__/.test(client)) throw new Error('Plantilla incompleta');
for (const marker of ['__BRIDGE_URL__', '__BRIDGE_TOKEN__', '__SESSION_ID__']) {
  if (client.split(marker).length !== 2) throw new Error(`Marcador inválido: ${marker}`);
}
writeFileSync(join(here, 'client_bundle.lua'), client);
console.error(`Cliente por sesión compilado (${Buffer.byteLength(client)} bytes), sin credenciales.`);
