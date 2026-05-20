import { createSocket } from './socket';
import { API_URL } from './api';

const ROOM_API_RE = /\/api\/rooms(?:\/([^/]+)(?:\/(join|leave|invite))?)?$/;

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { 'Content-Type': 'application/json' } });
}

function parseBody(init = {}) {
  try {
    if (!init.body) return {};
    if (typeof init.body === 'string') return JSON.parse(init.body || '{}');
    return {};
  } catch {
    return {};
  }
}

function matchesRoomApi(input) {
  const raw = typeof input === 'string' ? input : input?.url || '';
  if (!raw) return null;
  const url = raw.startsWith('http') ? new URL(raw) : new URL(raw, API_URL || window.location.origin);
  if (!url.href.startsWith(API_URL)) return null;
  return url.pathname.match(ROOM_API_RE);
}

function socketRequest(run, timeoutMs = 12000) {
  return new Promise((resolve, reject) => {
    const socket = createSocket();
    let settled = false;
    const done = (fn, value) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      socket.off('room:update', onRoomUpdate);
      socket.off('room:error', onRoomError);
      socket.disconnect();
      fn(value);
    };
    const onRoomUpdate = room => done(resolve, { ok: true, room });
    const onRoomError = error => done(reject, new Error(String(error || 'Room request failed')));
    const timer = window.setTimeout(() => done(reject, new Error('Room request timed out.')), timeoutMs);
    socket.on('room:update', onRoomUpdate);
    socket.on('room:error', onRoomError);
    socket.on('connect', () => run(socket));
    socket.on('connect_error', error => done(reject, error));
  });
}

function installRoomApiSocketBridge() {
  if (typeof window === 'undefined' || window.__VELKTRADE_ROOM_API_SOCKET_BRIDGE__) return;
  window.__VELKTRADE_ROOM_API_SOCKET_BRIDGE__ = true;
  const originalFetch = window.fetch.bind(window);

  window.fetch = async (input, init = {}) => {
    const match = matchesRoomApi(input);
    const method = String(init.method || (typeof input !== 'string' ? input?.method : '') || 'GET').toUpperCase();
    if (!match) return originalFetch(input, init);

    const [, roomIdRaw, action] = match;
    const roomId = String(roomIdRaw || '').trim().toUpperCase();
    const body = parseBody(init);

    try {
      if (!roomId && method === 'POST') return jsonResponse(await socketRequest(socket => socket.emit('room:create')));
      if (roomId && (method === 'GET' || action === 'join')) return jsonResponse(await socketRequest(socket => socket.emit('room:join', { roomId })));
      if (roomId && action === 'leave') {
        const payload = await socketRequest(socket => socket.emit('room:leave', { roomId }), 2500).catch(() => ({ ok: true, room: null }));
        return jsonResponse(payload);
      }
      if (roomId && action === 'invite') {
        socketRequest(socket => socket.emit('room:invite', { roomId, username: body.username || body.toUsername }), 2500).catch(() => null);
        return jsonResponse({ ok: true, invite: { roomId, username: body.username || body.toUsername } });
      }
    } catch (error) {
      return jsonResponse({ error: error.message || 'Room request failed' }, 500);
    }

    return originalFetch(input, init);
  };
}

function installFolderEmbedDeepLinks() {
  if (typeof window === 'undefined' || window.__VELKTRADE_FOLDER_EMBED_DEEPLINKS__) return;
  window.__VELKTRADE_FOLDER_EMBED_DEEPLINKS__ = true;

  const params = new URLSearchParams(window.location.search);
  const folderId = String(params.get('folder') || params.get('folderId') || '').trim();
  if (!folderId) return;

  let attempts = 0;
  const timer = window.setInterval(() => {
    attempts += 1;
    const folders = Array.from(document.querySelectorAll('[data-folder-id]'));
    const folder = folders.find(node => String(node.getAttribute('data-folder-id')) === folderId);
    if (!folder) {
      if (attempts > 90) window.clearInterval(timer);
      return;
    }
    window.clearInterval(timer);
    const isOpen = folder.getAttribute('data-folder-open') === 'true' || folder.classList.contains('open') || folder.classList.contains('folder-is-open');
    const button = folder.querySelector('.inventory-folder-cover, button[aria-expanded]');
    if (!isOpen && button) button.click();
    window.setTimeout(() => folder.scrollIntoView({ behavior: 'smooth', block: 'center' }), 250);
  }, 250);
}

installRoomApiSocketBridge();
installFolderEmbedDeepLinks();
