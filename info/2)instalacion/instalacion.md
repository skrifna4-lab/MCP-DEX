---
tab: 2) Instalación
title: Levantamiento con Docker o Node 22
badge: Node 22 / Docker
icon: terminal-square
---

### Paso 1: Configurar entorno y construir contenedor

```bash
git clone https://github.com/skrifna4-lab/MCP-DEX.git
cd MCP-DEX
cp .env.example .env
docker build -t mcp-dex .
```

### Paso 2: Conectar tu cliente MCP

Revisa `client/CONEXION-IA.md` y `client/codex.toml.example` para registrar la URL de sesión.
