const $ = id => document.getElementById(id);
let token = '';
let currentLoader = '';
const aiConfig = `[mcp_servers.executor_local]
command = "python"
args = ["<RUTA_ABSOLUTA_MCP_XENO>/server/mcp_server.py"]

[mcp_servers.iy_dex_sessions]
url = "${location.origin}/mcp"
bearer_token_env_var = "ROBLOX_MCP_TOKEN"`;
$('ai-config').textContent = aiConfig;

function status(id, message, error = false) {
  const element = $(id);
  element.textContent = message;
  element.classList.toggle('error', error);
}

async function api(path, options = {}) {
  const response = await fetch(path, { ...options, headers: {
    Authorization: `Bearer ${token}`, ...(options.body ? { 'Content-Type': 'application/json' } : {})
  }, cache: 'no-store' });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data;
}

function showLoader(loader) {
  currentLoader = loader;
  $('loader').textContent = loader;
  $('copy').disabled = false;
  $('loader').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

async function refreshSessions() {
  if (!token) return;
  const { sessions } = await api('/api/sessions');
  const container = $('sessions');
  container.replaceChildren();
  if (!sessions.length) { container.textContent = 'Aún no hay sesiones.'; return; }
  for (const session of sessions) {
    const row = document.createElement('div');
    row.className = 'session';
    const info = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = session.id;
    const state = document.createElement('small');
    state.textContent = session.connected ? `Conectada · ${session.roblox?.username || 'Roblox'}` : 'Desconectada';
    info.append(title, state);
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Mostrar código';
    button.addEventListener('click', async () => {
      try { showLoader((await api(`/api/sessions/${encodeURIComponent(session.id)}/loader`)).loader); }
      catch (error) { status('session-status', error.message, true); }
    });
    row.append(info, button);
    container.append(row);
  }
}

$('access-form').addEventListener('submit', async event => {
  event.preventDefault();
  token = $('token').value.trim();
  $('token').value = '';
  try {
    await refreshSessions();
    status('access-status', 'Acceso concedido');
  } catch (error) {
    token = '';
    status('access-status', error.message, true);
  }
});

$('session-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (!token) { status('session-status', 'Accede primero con tu token MCP.', true); return; }
  status('session-status', 'Creando sesión…');
  try {
    const { id, loader } = await api('/api/sessions', { method: 'POST',
      body: JSON.stringify({ id: $('session-name').value.trim() }) });
    showLoader(loader);
    status('session-status', `Sesión ${id} creada. Copia y ejecuta el código.`);
    await refreshSessions();
  } catch (error) { status('session-status', error.message, true); }
});

$('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(currentLoader); status('session-status', 'Código copiado.'); }
  catch { status('session-status', 'No se pudo copiar; selecciona el texto manualmente.', true); }
});

$('copy-ai').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(aiConfig); status('session-status', 'Configuración de IA copiada.'); }
  catch { status('session-status', 'No se pudo copiar; selecciona el texto manualmente.', true); }
});

setInterval(() => { if (token) refreshSessions().catch(() => status('access-status', 'No se pudo actualizar el estado.', true)); }, 5000);
