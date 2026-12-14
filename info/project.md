---
ficha_version: 2
slug: mcp-dex
title: MCP-DEX
version: 1.0.0
owner: SKRIFNA
category: IA / MCP
status: activo
visibility: public
featured: true
source: github
repo: skrifna4-lab/MCP-DEX
branch: main
license: MIT / Open-Source
build: passing
icon: gamepad-2
images:
  cover: cover.webp
  og: og.jpg
  card: card.webp
diagram:
  title: PUENTE MCP REMOTO PARA ROBLOX + DEX++
  footer: Node.js 22 Docker · Sesiones Luau · DexPlusPlus Suite
  nodes:
    - id: ai
      name: IA / Codex MCP
      role: Cliente LLM
      tip: Envía comandos de inspección y Luau
    - id: srv
      name: MCP-DEX Server
      role: Node.js 22
      tip: Gestiona sesiones aisladas HTTP/MCP
      accent: true
    - id: rblx
      name: Cliente Roblox
      role: session.template.lua
      tip: Ejecuta HttpGet + DexPlusPlus en entorno seguro
  edges:
    - from: ai
      to: srv
      label: MCP / Codex TOML
    - from: srv
      to: rblx
      label: Polling Luau por Sesión
      accent: true
specs:
  platform: Node.js 22 / Luau / Docker
  delivery: Repositorio vivo
  rating: 5
deliverables:
  - Suite DexPlusPlus modular (Explorer, Properties, ScriptViewer, Console)
  - Plantilla Luau de sesión compatible con cualquier ejecutor HttpGet/request
  - Skill oficial client/skills/mcp-dex/SKILL.md + ejemplos codex.toml
stack:
  - name: Luau
    ext: .LUA
    role: Módulos DexPlusPlus (Explorer, Console)
    version: Roblox
    icon: lua
  - name: Node.js
    ext: .MJS
    role: Servidor de sesiones MCP HTTP
    version: v22
    icon: node
  - name: Docker
    ext: DKR
    role: Contenedor listo para producción
    version: Dockerfile
    icon: docker
ecosystem:
  - Roblox Luau
  - DexPlusPlus
  - MCP Sessions
cta:
  title: Iniciar implementación
  badge: Disponible
  text: ¿Necesitas adaptar o desplegar este proyecto en tu propia infraestructura? Solicita soporte directo.
  guarantees:
    - icon: shield
      label: Soporte 1-a-1
    - icon: refresh-cw
      label: Updates incluidos
request_options:
  - Instalación y configuración asistida
  - Despliegue dedicado en VPS / Docker
  - Adaptación personalizada a tu flujo
card:
  summary: Servidor MCP remoto por sesiones para Roblox con Dex++ y herramientas de inspección modular en Luau y Node.js 22.
  tag: IA / MCP
  icon: gamepad-2
---
