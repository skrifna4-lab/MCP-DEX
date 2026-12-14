---
tab: 1) Información
title: Inspección y Sesiones Roblox vía MCP
icon: file-text
callout:
  label: Uso Educativo & Supervisión
  text: "Independiente del ejecutor: funciona con cualquier cliente compatible con game:HttpGet, loadstring y request."
grid_title: Módulos Luau Incluidos
grid:
  - icon: search
    title: Explorer & Properties
    text: Inspección en tiempo real de instancias y propiedades en escena.
  - icon: code-2
    title: ScriptViewer & ModelViewer
    text: Lectura estructurada de scripts y modelos cargados.
  - icon: terminal
    title: Console & SaveInstance
    text: Captura de consola y utilidades de respaldo educativo.
  - icon: layers
    title: Sesiones Aisladas
    text: Soporta múltiples clientes concurrentes sin colisiones.
---

**MCP-DEX** conecta asistentes compatibles con MCP a sesiones activas de Roblox mediante un cargador Luau y módulos **DexPlusPlus**.

### Componentes

| Ruta | Contenido |
| :--- | :--- |
| `client/roblox/DexPlusPlus/` | Módulos Console, Explorer, Properties, ScriptViewer |
| `client/roblox/session.template.lua` | Plantilla de enlace cliente |
| `client/skills/mcp-dex/SKILL.md` | Reglas de operación para agentes IA |
