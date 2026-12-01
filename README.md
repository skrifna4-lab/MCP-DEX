# MCP-DEX

Servidor MCP por sesiones para Roblox con Dex++ y herramientas de supervisión. Es independiente de MCP-XENO: para cargar el cliente Luau se puede usar cualquier ejecutor compatible con `game:HttpGet`, `loadstring` y `request` o equivalente.

> Proyecto para uso educativo. Cada persona es responsable de los scripts que ejecuta y de respetar las reglas del juego y de los servicios que utiliza.

## Requisitos

- Node.js 22 o Docker.
- Un servidor accesible desde Roblox y desde la IA mediante un dominio HTTPS. Un VPS es la opción habitual; un túnel HTTPS puede servir para pruebas si proporciona una URL estable y se verifica su acceso y seguridad.
- Un `MCP_TOKEN` aleatorio de al menos 32 caracteres, un volumen persistente para sesiones y **una sola réplica**. La cola de tareas está en memoria.
- Un ejecutor Roblox capaz de realizar las funciones Luau anteriores. No tiene que ser Xeno.

## Instalar y desplegar

1. Usa `.env.example` como lista de variables y define sus valores en tu shell o como secretos de la plataforma. Sustituye `<TU_DOMINIO>` y `<TU_TOKEN_DE_32_O_MAS_CARACTERES>` por valores propios. Node no carga archivos `.env` automáticamente; si guardas uno, mantenlo privado y cárgalo explícitamente.
2. Para Node, desde `server/` ejecuta `npm ci`, `npm run build:client` y `npm start` con las variables cargadas. Para Docker, construye con **la raíz de este repositorio** como contexto y su `Dockerfile`; la imagen compila el cliente durante `npm test`.
3. En tu plataforma de despliegue, conecta el dominio HTTPS a la aplicación en el puerto interno `3000`. Configura `PUBLIC_URL=https://<TU_DOMINIO>`, `BIND=0.0.0.0`, `PORT=3000`, `SESSION_FILE=/data/sessions.json`, un volumen en `/data` y una réplica. El código no compra ni crea dominios.
4. Comprueba `https://<TU_DOMINIO>/health`. Configura la IA con `client/codex.toml.example`, sustituye el dominio y guarda el mismo secreto en la variable local `ROBLOX_MCP_TOKEN`.
   Para Codex, Claude Code, Gemini CLI y el uso simultáneo con Xeno, sigue [la guía del cliente IA](client/CONEXION-IA.md).
5. Abre `https://<TU_DOMINIO>/ui`, introduce tu `MCP_TOKEN`, elige un nombre de sesión y pulsa **Generar código**. Copia el cargador corto al ejecutor Roblox y ejecútalo una vez. El cliente Luau completo se descarga del servidor. También puedes pedir a la IA que pregunte el nombre y llame `session_create({id: "mi_sesion"})`; ambos caminos crean el mismo tipo de sesión.
6. Consulta `session_status({sessionId: "mi_sesion"})` hasta ver `connected: true` y prueba `execute_luau` con un código inocuo que devuelva un valor.

La página `/ui` conserva el token solo en la memoria de la pestaña y lo envía en la cabecera `Authorization`; al recargarla tendrás que introducirlo de nuevo. Muestra sesiones existentes y permite recuperar su cargador privado. No compartas la pantalla mientras se ve el código. `/health` es una comprobación pública; `/mcp` es para clientes MCP y requiere el token.

## Flujo completo desde la IA

La IA se conecta a `/mcp` con un token guardado en su configuración privada. La [skill MCP-DEX](client/skills/mcp-dex/SKILL.md) le indica que pregunte el nombre de sesión, llame `session_create` y entregue **todo** el campo `loader`. Copia la carpeta `client/skills/mcp-dex/` a la carpeta de skills de tu cliente (por ejemplo, `.agents/skills/` en Codex o `.claude/skills/` en Claude Code); Gemini CLI puede instalarla desde un directorio local. La skill no sustituye la conexión MCP descrita en [la guía de cliente](client/CONEXION-IA.md).

El usuario ejecuta el cargador completo en su ejecutor Roblox; el enlace descarga un cliente Luau ligero. Ese cliente envía su identidad con `/hello`, consulta tareas periódicamente y devuelve resultados. Dex++ se descarga y abre solo al llamar `dex_load`; Infinite Yield no forma parte de este proyecto. La IA consulta `session_status` y, cuando `connected` es verdadero, usa herramientas como `search_instances`, `dex_load`, `monitor_start`, `monitor_read` y `execute_luau`. El usuario **no debe pasarle el `MCP_TOKEN` por chat**: ese secreto configura la conexión de la IA, mientras que el `loader` es el código que se ejecuta en Roblox.

El cargador generado tiene este formato (la clave real la crea el servidor):

```lua
local user = "mi_sesion"
local code = "<CLAVE_PRIVADA_GENERADA>"
local base = "https://<TU_DOMINIO>"
local env = (getgenv and getgenv()) or _G
env.MCP_DEX_SESSION = {user = user, url = base .. "/client/" .. user .. "/" .. code .. ".lua"}
loadstring(game:HttpGet(env.MCP_DEX_SESSION.url))()
```

El nombre de sesión identifica la conexión, pero **no concede acceso por sí solo**. El enlace contiene una clave privada distinta del token MCP de la IA. `game:HttpGet` descarga el cliente, y el cliente usa la cabecera `Authorization: Bearer` en sus peticiones periódicas a `/bridge`. No compartas un cargador real ni lo guardes en Git. `session_close` revoca la sesión.

El cliente se conecta automáticamente al cargar. Muestra un panel pequeño con el estado y un botón **Conectar/Desconectar**; el botón permite reintentar sin volver a ejecutar el cargador. El cliente informa su estado al servidor, espera tareas mediante peticiones de hasta 8 segundos y devuelve sus resultados. Si se revocó la sesión, crea una nueva y ejecuta su nuevo cargador.

Para registrar una prueba, usa `monitor_start({sessionId, targetName, countdownSeconds: 10, durationSeconds: 30})`. Roblox muestra la cuenta atrás y luego registra cambios del jugador y del objetivo: vida, movimiento, estado del Humanoid y las banderas `Slowed`, `Freeze`, `ForceField`, `NoBlock`, `NoJump`, `StopRunning`, `ComboStun`, `Ragdoll`, `RagdollSim`, `NoRotate`, `RootAnchor` y `CanWalk`. Consulta `monitor_status`, lee eventos por páginas con `monitor_read({sessionId, offset, limit})` y detén la toma con `monitor_stop` si hace falta. Los eventos viven en el cliente Roblox y se pierden al cerrarlo. Para quitar de memoria una versión anterior que ya cargó Infinite Yield, reinicia Roblox antes de ejecutar el nuevo cargador.

## Comprobación y errores

Desde `server/`, `npm test` verifica la creación de sesiones, autenticación, entrega del cliente y aislamiento. `/health` comprueba que el HTTP responde, pero no prueba que Roblox esté conectado. Si el servidor rechaza el inicio, revisa `PUBLIC_URL` HTTPS y la longitud de `MCP_TOKEN`; si `/health` falla desde fuera, revisa dominio, HTTPS y puerto `3000`. Si la sesión no conecta, verifica que el ejecutor ofrece `request`, `loadstring` y `game:HttpGet`, y que Roblox alcanza la URL. No ejecutes dos réplicas porque la cola vive en memoria.

## Licencias

El código propio del puente se ofrece bajo [PolyForm Noncommercial 1.0.0](LICENSE). Las fuentes de [Dex++](client/roblox/DexPlusPlus/LICENSE) conservan su licencia MIT y avisos originales. La restricción no comercial del puente no altera los permisos comerciales de Dex++.
