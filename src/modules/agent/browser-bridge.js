import { executeAgentCommand } from './agent-command-api.js';
import { CONFIG_URL, companionConfig, openEditorSocket, pairFromAddress } from './companion-link.js';
import { approveCommand } from './command-approval.js';
import { state } from '../shared/state.js';

const HEARTBEAT_MS = 5_000;
const MAX_RECONNECT_MS = 15_000;

function getSessionId() {
  // Duplicated tabs inherit sessionStorage. Each live editor needs its own ID.
  const id = globalThis.crypto.randomUUID();
  try { sessionStorage.setItem('retrovisor-agent-session', id); } catch { /* Storage is optional. */ }
  return id;
}

function emitStatus(detail) {
  document.documentElement.dataset.editorSession = detail.connected ? detail.sessionId : '';
  window.dispatchEvent(new CustomEvent('retrovisor:agent-status', { detail }));
}

export function startAgentBrowserBridge(options = {}) {
  let socket = null;
  let stopped = false;
  let reconnectDelay = 500;
  let reconnectTimer = null;
  let heartbeatTimer = null;
  let lastActivityAt = Date.now();
  const configUrl = options.configUrl || CONFIG_URL;
  const sessionId = getSessionId();
  // Keep the intended destination even during a reconnect. A chat command
  // must never fall back to another editor if this tab is temporarily offline.
  document.documentElement.dataset.editorTarget = sessionId;

  const markActive = () => {
    lastActivityAt = Date.now();
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({
        type: 'activity',
        active: true,
        visible: document.visibilityState === 'visible',
      }));
    }
  };

  const scheduleReconnect = () => {
    if (stopped || reconnectTimer) return;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      void connect();
    }, reconnectDelay);
    reconnectDelay = Math.min(MAX_RECONNECT_MS, reconnectDelay * 2);
  };

  const connect = async () => {
    if (stopped) return;
    try {
      emitStatus({ connected: false, connecting: true });
      const config = await companionConfig({ configUrl });
      if (stopped) return;
      if (config.paired === false) {
        // Wait for the code instead of asking for it: the scene works without it.
        emitStatus({ connected: false, connecting: false, unpaired: true });
        scheduleReconnect();
        return;
      }
      socket = openEditorSocket(config.webSocketUrl);
      socket.addEventListener('open', () => {
        reconnectDelay = 500;
        socket.send(JSON.stringify({
          type: 'hello',
          sessionId,
          title: document.title,
          url: location.href,
          visible: document.visibilityState === 'visible',
          lastActivityAt,
        }));
        heartbeatTimer = setInterval(() => {
          if (socket?.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({
              type: 'heartbeat',
              visible: document.visibilityState === 'visible',
            }));
          }
        }, HEARTBEAT_MS);
      });
      socket.addEventListener('message', async (event) => {
        let message;
        try {
          message = JSON.parse(event.data);
        } catch {
          return;
        }
        if (message.type === 'hello_ack') {
          emitStatus({ connected: true, connecting: false, sessionId });
          return;
        }
        if (message.type !== 'command' || !message.requestId) return;
        const result = message.generationId !== state.generationId
          ? { ok: false, command: message.name, error: { code: 'SCENE_BUSY', message: 'Inactive or stale generation.' } }
          : await approveCommand(message) ?? await executeAgentCommand(message.name, message.args || {});
        if (socket?.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: 'command_result', requestId: message.requestId, result }));
        }
      });
      socket.addEventListener('close', () => {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
        emitStatus({ connected: false, connecting: false, sessionId });
        scheduleReconnect();
      });
      socket.addEventListener('error', () => socket?.close());
    } catch (error) {
      emitStatus({
        connected: false,
        connecting: false,
        error: error?.message || 'Local companion is unavailable.',
      });
      scheduleReconnect();
    }
  };

  ['pointerdown', 'keydown'].forEach((eventName) => {
    window.addEventListener(eventName, markActive, { passive: true });
  });
  document.addEventListener('visibilitychange', markActive);
  const reconnectNow = () => {
    if (stopped || (socket && socket.readyState <= WebSocket.OPEN)) return;
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
    reconnectDelay = 500;
    void connect();
  };
  window.addEventListener('retrovisor:paired', reconnectNow);
  void pairFromAddress(configUrl).then((paired) => { if (!paired) void connect(); });

  return () => {
    stopped = true;
    clearTimeout(reconnectTimer);
    clearInterval(heartbeatTimer);
    socket?.close(1000, 'Bridge stopped');
    ['pointerdown', 'keydown'].forEach((eventName) => window.removeEventListener(eventName, markActive));
    document.removeEventListener('visibilitychange', markActive);
    window.removeEventListener('retrovisor:paired', reconnectNow);
  };
}
