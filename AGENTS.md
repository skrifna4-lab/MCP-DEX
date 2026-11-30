# Instrucciones para IA: MCP-DEX

Este repositorio contiene un servidor MCP remoto y todo el cliente Luau necesario para construirlo. No requiere MCP-XENO. Puede usar cualquier ejecutor Roblox con `game:HttpGet`, `loadstring` y `request` o equivalente.

1. Desde `server/`, ejecuta `npm ci` y `npm test`. El test compila `client_bundle.lua` desde las fuentes de `client/roblox/`; el archivo generado no se publica.
2. Usa `.env.example` como referencia y define las variables en el shell o en el VPS; Node no carga `.env` automáticamente. Configura `PUBLIC_URL=https://<TU_DOMINIO>` y un `MCP_TOKEN` aleatorio de 32 caracteres o más. Para producción usa `SESSION_FILE=/data/sessions.json`, volumen persistente en `/data`, `BIND=0.0.0.0`, `PORT=3000` y una sola réplica.
3. Construye el `Dockerfile` desde la raíz de este repositorio. Publica el puerto interno `3000` mediante un dominio con HTTPS. Confirma `https://<TU_DOMINIO>/health`. Un túnel HTTPS es solo una alternativa de prueba si la URL es estable y accesible.
4. Configura la IA con `client/codex.toml.example` y `client/CONEXION-IA.md`; sustituye el dominio y proporciona el token por `ROBLOX_MCP_TOKEN`. Una misma IA puede registrar Xeno local y Dex remoto como dos MCP independientes. La persona también puede abrir `https://<TU_DOMINIO>/ui`, introducir el token en la página y crear una sesión allí. Si lo hace desde la IA, pregunta qué nombre quiere y llama `session_create({id: "nombre_elegido"})`. Si ya existe, consulta `session_status` o `session_loader`, o pide otro nombre.
5. Entrega **exactamente el cargador devuelto** para pegarlo en el ejecutor Roblox, o envíalo mediante un MCP de ejecutor si está disponible. No construyas una URL solo con el ID: la clave privada es necesaria. El cliente se conecta automáticamente, muestra un panel Conectar/Desconectar y usa peticiones autenticadas para recibir tareas. Espera `session_status` con `connected: true` y verifica una respuesta real con `execute_luau`.

Errores frecuentes: `PUBLIC_URL` sin HTTPS → el proceso rechaza el inicio; token corto → inicio rechazado; `client_bundle.lua` ausente → ejecuta `npm run build:client`; `/health` accesible pero sesión desconectada → revisa las funciones HTTP y `loadstring` del ejecutor; HTTP 401 → token erróneo; HTTP 410 → sesión cerrada; varios contenedores → cola no compartida. No publiques el cargador, `.env` ni `sessions.json`.

La licencia del código propio y las licencias MIT de terceros están documentadas en `LICENSE`. No atribuyas una restricción no comercial al código MIT de los terceros.
