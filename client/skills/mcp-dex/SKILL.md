---
name: mcp-dex
description: Usa el MCP-DEX remoto por sesiones para generar el cargador Luau completo, conectar Roblox, supervisar estados y operar Dex++ bajo demanda. Aplica al servidor HTTPS y a cualquier ejecutor Roblox compatible.
---

# MCP-DEX: operar desde una IA

MCP-DEX corre en un servidor accesible por HTTPS. La IA se conecta a `https://<TU_DOMINIO>/mcp` con un Bearer token configurado privadamente. Roblox se conecta mediante el cargador Luau que el servidor genera por sesión. No confundas el token MCP con la clave incluida en ese cargador.

## Preparar la conexión

1. Si no aparecen herramientas, sigue `client/CONEXION-IA.md` del proyecto: configura la URL HTTPS y el token local del cliente IA. `/health` solo verifica el servidor HTTP.
2. Pregunta a la persona qué nombre quiere para su sesión. Llama `session_create({id: "nombre"})`. Si ya existe, usa `session_status` y `session_loader`, o pide otro nombre.
3. Entrega al usuario **todo el campo `loader`**, desde `local user` hasta `loadstring(...)()`, para pegarlo en su ejecutor Roblox. No basta con el nombre, la clave aislada, `/mcp` ni `/health`. Nunca le pidas que copie el `MCP_TOKEN` al chat.
4. Si tienes también un MCP de ejecutor local y el usuario autorizó usarlo, puedes enviar el `loader` completo directamente con su herramienta de ejecución. Dex no depende de Xeno: cualquier ejecutor con `game:HttpGet`, `loadstring` y `request` o equivalente sirve.
5. El cliente Luau se descarga, muestra el botón Conectar/Desconectar y envía `/hello`; después consulta `/bridge/.../next` para recibir tareas y publica los resultados. Consulta `session_status` hasta `connected: true` y comprueba una herramienta real, por ejemplo `execute_luau({sessionId, code: "return game.Players.LocalPlayer.Name"})`.

## Trabajar con una sesión

Indica siempre `sessionId` en las herramientas remotas. Usa `search_instances` y `inspect_instance` para observar, y `dex_load` y `dex_view` para abrir Dex++ bajo demanda. Para registrar estados, llama `monitor_start` con el nombre del objetivo, cuenta atrás y duración; consulta `monitor_status` y pagina `monitor_read`. El cliente registra salud, movimiento, estado del Humanoid y banderas de control. Si el usuario aporta un script que quiere probar, pide el **código Luau completo** si falta; `execute_luau` recibe el código y no necesita una contraseña en el argumento.

La conexión persiste mientras el cliente Luau está activo. Si la sesión se desconecta, comprueba el botón dentro de Roblox, el ejecutor y la URL HTTPS. Si el usuario cambió de juego o cerró Roblox, espera una nueva conexión. `session_close` revoca el cargador y las credenciales de esa sesión.

## Diagnóstico

- `/mcp` devuelve 401: revisa el token de la IA en su configuración privada.
- `/health` funciona pero `connected` es falso: ejecuta el `loader` completo y comprueba las funciones HTTP del ejecutor.
- 403 en `/hello`: la identidad de Roblox no coincide con `expectedUserId`, si se configuró.
- 410: la sesión fue cerrada; crea otra y usa el nuevo cargador.
- No se completa una tarea: verifica el estado de la sesión y reintenta solo cuando el cliente vuelva a responder.
