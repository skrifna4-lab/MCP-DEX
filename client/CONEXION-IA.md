# Conectar una IA a MCP-DEX

El cliente MCP es Codex, Claude Code, Gemini CLI u otra IA compatible. Se conecta por HTTPS a `https://<TU_DOMINIO>/mcp` usando `MCP_TOKEN` como token Bearer. El código Luau generado en `/ui` es **otro cliente**: conecta Roblox con el servidor. La IA solo podrá ejecutar herramientas sobre una sesión cuando ese Luau esté activo.

La skill instalable está en `client/skills/mcp-dex/SKILL.md`. Enseña el flujo de sesión y la diferencia entre token y cargador; no reemplaza la conexión MCP.

## Codex

Copia el bloque de `codex.toml.example` a tu configuración de Codex y cambia el dominio. Define la variable privada `ROBLOX_MCP_TOKEN` con el mismo valor que `MCP_TOKEN` del servidor. Reinicia Codex para que lea la variable y descubra las herramientas. Comprueba `session_list`, crea una sesión con `session_create` y verifica `session_status` después de ejecutar el cargador en Roblox.

Si también instalaste MCP-XENO en la misma PC, añade un segundo bloque al **mismo** archivo de configuración:

```toml
[mcp_servers.executor_local]
command = "python"
args = ["<RUTA_ABSOLUTA_MCP_XENO>/server/mcp_server.py"]
```

Cada servidor conserva sus herramientas. Xeno `execute_luau(pid, script)` envía código al ejecutor local; Dex `execute_luau(sessionId, code)` trabaja sobre una sesión remota. Indica a la IA qué servidor quieres usar. Puedes enviar el cargador devuelto por Dex mediante la herramienta de Xeno, pero Dex también funciona con cualquier otro ejecutor compatible.

## Claude Code

En un archivo `.mcp.json` de tu proyecto de trabajo, o en la configuración personal equivalente, usa:

```json
{
  "mcpServers": {
    "dex-sessions": {
      "type": "http",
      "url": "https://<TU_DOMINIO>/mcp",
      "headers": { "Authorization": "Bearer ${ROBLOX_MCP_TOKEN}" }
    }
  }
}
```

Claude Code expande la variable de entorno en `headers`. Para añadir Xeno, incorpora otra entrada `type: "stdio"`, `command: "python"` y `args` con la ruta absoluta de `MCP-XENO/server/mcp_server.py`. Comprueba ambos con `claude mcp list` o `/mcp`.

## Gemini CLI

Gemini CLI utiliza `mcpServers` en `settings.json`. Dex usa `httpUrl` y una cabecera `Authorization`; Xeno usa `command` y `args`. Mantén la configuración que contenga el token en el **ámbito personal**, fuera de Git:

```json
{
  "mcpServers": {
    "dex-sessions": {
      "httpUrl": "https://<TU_DOMINIO>/mcp",
      "headers": { "Authorization": "Bearer <TU_TOKEN>" }
    },
    "executor-local": {
      "command": "python",
      "args": ["<RUTA_ABSOLUTA_MCP_XENO>/server/mcp_server.py"]
    }
  }
}
```

El ejemplo es para dos servidores; elimina `executor-local` si solo instalaste Dex. La documentación de Gemini confirma expansión de variables en `env`, pero no la garantiza para `headers`; sustituye el marcador en tu configuración privada. Comprueba la conexión con `/mcp`.

## Errores comunes

- `401` desde `/mcp`: la IA no envía el token correcto. `/health` público no prueba la autenticación.
- `session_status.connected = false`: ejecuta el cargador de esa sesión en Roblox y comprueba que el ejecutor soporte `request`, `game:HttpGet` y `loadstring`.
- La IA ve Dex, pero no Xeno: Xeno corre en la PC del cliente; el archivo Python debe existir allí y el ejecutor debe estar abierto y adjunto.
- La IA ve Xeno, pero no Dex: revisa la URL HTTPS, el token y la conectividad a `/mcp`.

No incluyas tokens reales, cargadores de sesión ni configuraciones privadas en el repositorio.
