import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';

const DEV_NAMES = new Set(['salt', 'velkon']);
const DEFAULT_PREFS = {
  offlineTrades: true,
  counters: true,
  buyOffers: true,
  roomInvites: true,
  inviteResponses: true,
  declines: true,
  bazaarWatchlist: true,
  auctions: true,
  auctionOutbid: true,
  soundVolume: 0.55,
  flashTab: true,
  allowUnverifiedNotifications: false
};

function lower(value) { return String(value || '').trim().toLowerCase(); }
function asArray(data, keys = []) { if (Array.isArray(data)) return data; for (const key of keys) if (Array.isArray(data?.[key])) return data[key]; return []; }
function keyForUser(user) { return user?.id ? `id:${user.id}` : `name:${lower(user?.username || user?.name)}`; }
function isExplicitlyOnline(user) {
  const status = lower(user?.status || user?.presence || user?.activity || '');
  return Boolean(
    user?.online === true ||
    user?.isOnline === true ||
    user?.is_online === true ||
    status === 'online' ||
    status === 'trade' ||
    status === 'bazaar' ||
    status.includes('trade') ||
    status.includes('bazaar')
  );
}
function normalizeUser(user, fallbackOnline = false) {
  const username = user?.username || user?.name || user?.displayName || 'Unknown';
  const role = lower(user?.role || user?.highestBadge || user?.badge);
  const developer = Boolean(user?.isDeveloper || user?.is_developer || role === 'developer' || DEV_NAMES.has(lower(username)));
  const admin = Boolean(developer || user?.isAdmin || user?.is_admin || role === 'admin');
  const verified = Boolean(user?.isVerified || user?.is_verified || user?.isTrusted || user?.is_trusted || role === 'verified');
  const forcedOffline = user?.showOnline === false || user?.show_online === false || user?.online === false || user?.isOnline === false || user?.is_online === false;
  const rawStatus = forcedOffline ? 'offline' : (user?.status || user?.presence || user?.activity || (fallbackOnline ? 'online' : 'offline'));
  let status = lower(rawStatus);
  if (status.includes('trade') || user?.roomId || user?.currentRoomId) status = 'trade';
  else if (status.includes('bazaar')) status = 'bazaar';
  else if (status.includes('away')) status = 'away';
  else if (status.includes('online') || (!forcedOffline && isExplicitlyOnline(user))) status = 'online';
  else status = 'offline';
  return { ...user, id: user?.id ?? user?.userId, username, isDeveloper: developer, isAdmin: admin, isVerified: verified, status, online: ['online', 'trade', 'bazaar', 'away'].includes(status) };
}
function rank(user) { if (user.isDeveloper) return 3; if (user.isAdmin) return 2; if (user.isVerified) return 1; return 0; }
function onlineRank(user) { return user.status === 'online' || user.status === 'trade' || user.status === 'bazaar' || user.status === 'away' ? 1 : 0; }
function roleLabel(user) { if (user.isDeveloper) return 'Dev'; if (user.isAdmin) return 'Admin'; if (user.isVerified) return 'Verified'; return 'User'; }
function statusText(user) { if (user.status === 'trade') return 'In trade room'; if (user.status === 'bazaar') return 'Viewing Bazaar'; if (user.status === 'away') return 'Away'; if (user.status === 'offline') return 'Offline'; return 'Online'; }
function profileUrl(username) { const base = import.meta.env.BASE_URL || '/'; const cleanBase = base.endsWith('/') ? base : `${base}/`; const url = new URL(cleanBase, window.location.origin); url.searchParams.set('user', username); return url.toString(); }
function payloadOf(notification) { if (!notification?.payload) return {}; if (typeof notification.payload === 'string') { try { return JSON.parse(notification.payload); } catch { return {}; } } return notification.payload; }
function notificationId(notification) { return notification?.id || notification?.notificationId || `${notification?.type || 'notification'}-${notification?.createdAt || notification?.created_at || Math.random()}`; }
async function tryApi(calls) { let lastError; for (const call of calls) { try { return await call(); } catch (error) { lastError = error; } } throw lastError || new Error('Request failed'); }
function category(notification) {
  const type = lower(notification?.type || notification?.kind || '');
  const title = lower(notification?.title || '');
  if (type.includes('outbid')) return 'auctionOutbid';
  if (type.includes('auction') || title.includes('auction')) return 'auctions';
  if (type.includes('buy')) return 'buyOffers';
  if (type.includes('counter')) return 'counters';
  if (type.includes('invite_response')) return 'inviteResponses';
  if (type.includes('invite')) return 'roomInvites';
  if (type.includes('decline')) return 'declines';
  if (type.includes('watchlist')) return 'bazaarWatchlist';
  return 'offlineTrades';
}
function allowed(notification, prefs) { const key = category(notification); if (prefs[key] === false) return false; if (notification?.fromVerified === false && !prefs.allowUnverifiedNotifications) return false; return true; }

export default function ActivityCenter({ currentUser, onlineUsers = [], currentRoomId = '', onInvitePlayer = () => {} }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('online');
  const [serverUsers, setServerUsers] = useState([]);
  const [roleUsers, setRoleUsers] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [prefs, setPrefs] = useState(DEFAULT_PREFS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [notice, setNotice] = useState('');

  async function loadOnline() {
    try {
      const data = await tryApi([() => api('/api/presence'), () => api('/api/online-users'), () => api('/api/users/online')]);
      setServerUsers(asArray(data, ['users', 'onlineUsers', 'data']).map(user => normalizeUser(user, false)));
    } catch { setServerUsers([]); }
  }
  async function loadRoles() {
    try {
      const data = await tryApi([() => api('/api/users/public'), () => api('/api/admin/users-public'), () => api('/api/admin/users'), () => api('/api/admin/users/list')]);
      setRoleUsers(asArray(data, ['users', 'data', 'items']).map(user => normalizeUser(user, false)));
    } catch { setRoleUsers([]); }
  }
  async function loadNotices() {
    try {
      const data = await tryApi([() => api('/api/notifications'), () => api('/api/me/notifications')]);
      setNotifications(asArray(data, ['notifications', 'data']));
      if (data.preferences) setPrefs(previous => ({ ...previous, ...data.preferences }));
    } catch { setNotifications([]); }
  }
  async function loadPrefs() {
    try {
      const data = await tryApi([() => api('/api/notifications/preferences'), () => api('/api/me/notification-preferences'), () => api('/api/notification-preferences')]);
      setPrefs({ ...DEFAULT_PREFS, ...(data.preferences || data.notificationPreferences || data || {}) });
    } catch { setPrefs(DEFAULT_PREFS); }
  }

  useEffect(() => {
    loadOnline(); loadRoles(); loadNotices(); loadPrefs();
    const onlineTimer = window.setInterval(() => { loadOnline(); loadRoles(); }, 8000);
    const noticeTimer = window.setInterval(loadNotices, 15000);
    return () => { window.clearInterval(onlineTimer); window.clearInterval(noticeTimer); };
  }, []);

  const players = useMemo(() => {
    const map = new Map();
    for (const user of roleUsers) map.set(keyForUser(user), normalizeUser(user, false));
    for (const user of serverUsers) {
      const normalized = normalizeUser(user, false);
      map.set(keyForUser(normalized), { ...(map.get(keyForUser(normalized)) || {}), ...normalized });
    }
    for (const user of Array.isArray(onlineUsers) ? onlineUsers : []) {
      const normalized = normalizeUser(user, false);
      map.set(keyForUser(normalized), { ...(map.get(keyForUser(normalized)) || {}), ...normalized });
    }
    return [...map.values()]
      .filter(user => user.username && user.username !== 'Unknown')
      .filter(user => Number(user.id) !== Number(currentUser?.id))
      .sort((a, b) => onlineRank(b) - onlineRank(a) || rank(b) - rank(a) || String(a.username).localeCompare(String(b.username), undefined, { sensitivity: 'base' }));
  }, [serverUsers, onlineUsers, roleUsers, currentUser]);
  const visibleNotifications = useMemo(() => notifications.filter(item => allowed(item, prefs)), [notifications, prefs]);
  const unreadCount = visibleNotifications.filter(item => !item.read && !item.seen && !item.isRead).length;

  async function markRead(notification) {
    const id = notificationId(notification);
    try { await tryApi([() => api(`/api/notifications/${id}/read`, { method: 'POST' }), () => api(`/api/notifications/${id}`, { method: 'PATCH', body: JSON.stringify({ read: true }) })]); } catch {}
    setNotifications(previous => previous.map(item => notificationId(item) === id ? { ...item, read: true, seen: true, isRead: true } : item));
  }
  async function markAllRead() {
    try { await tryApi([() => api('/api/notifications/read-all', { method: 'POST' }), () => api('/api/notifications/mark-all-read', { method: 'POST' })]); } catch {}
    setNotifications(previous => previous.map(item => ({ ...item, read: true, seen: true, isRead: true })));
  }
  async function savePrefs() {
    try { await tryApi([() => api('/api/notifications/preferences', { method: 'PUT', body: JSON.stringify(prefs) }), () => api('/api/me/notification-preferences', { method: 'PUT', body: JSON.stringify(prefs) }), () => api('/api/notification-preferences', { method: 'PUT', body: JSON.stringify(prefs) })]); setSettingsOpen(false); setNotice('Settings saved.'); } catch { setNotice('Could not save settings.'); }
  }
  function openProfile(username) { window.location.assign(profileUrl(username)); }
  function checkTrade(notification) { const tradeId = payloadOf(notification).tradeId || notification.tradeId; if (tradeId) window.location.assign(`${window.location.origin}${import.meta.env.BASE_URL || '/'}?trade=${encodeURIComponent(tradeId)}`); }
  async function joinRoom(notification) { const roomId = payloadOf(notification).roomId || notification.roomId; if (!roomId) return; try { await tryApi([() => api(`/api/rooms/${roomId}/invite/accept`, { method: 'POST' }), () => api(`/api/rooms/${roomId}/join`, { method: 'POST' })]); } catch {} window.location.assign(`${window.location.origin}${import.meta.env.BASE_URL || '/'}?room=${encodeURIComponent(roomId)}`); }
  function Toggle({ name, children }) { return <label className="vt-center-toggle"><input type="checkbox" checked={Boolean(prefs[name])} onChange={event => setPrefs({ ...prefs, [name]: event.target.checked })} /><span>{children}</span></label>; }

  return <div className="vt-center-root"><button type="button" className="vt-center-trigger" onClick={() => setOpen(value => !value)} aria-label="Open activity center">✦{unreadCount > 0 && <span>{unreadCount}</span>}</button>{open && <section className="vt-center-panel"><header className="vt-center-header"><div><p>Activity Center</p><h2>Players & Notifications</h2></div><button type="button" className="ghost" onClick={() => setOpen(false)}>Close</button></header><nav className="vt-center-tabs"><button type="button" className={tab === 'online' ? 'active' : ''} onClick={() => setTab('online')}>Players <span>{players.length}</span></button><button type="button" className={tab === 'notifications' ? 'active' : ''} onClick={() => setTab('notifications')}>Notifications <span>{unreadCount}</span></button></nav>{notice && <p className="vt-center-notice">{notice}</p>}{tab === 'online' && <div className="vt-center-list">{players.length === 0 && <p className="vt-center-empty">No players available yet.</p>}{players.map(player => <article className={`vt-center-player ${player.status === 'offline' ? 'is-offline' : 'is-online'}`} key={player.id || player.username}><div className="vt-center-player-main"><span className={`vt-center-dot ${player.status}`} /><div><strong>{player.username}</strong><small>{statusText(player)}</small></div><span className={`vt-center-role ${roleLabel(player).toLowerCase()}`}>{roleLabel(player)}</span></div><div className="vt-center-actions"><button type="button" className="ghost" onClick={() => openProfile(player.username)}>Profile</button><button type="button" onClick={() => onInvitePlayer(player.username)} disabled={!currentRoomId && !currentUser}>Invite</button></div></article>)}</div>}{tab === 'notifications' && <div className="vt-center-notifications"><div className="vt-center-toolbar"><button type="button" className="ghost" onClick={loadNotices}>Refresh</button><button type="button" className="ghost" onClick={() => setSettingsOpen(value => !value)}>Settings</button><button type="button" onClick={markAllRead}>Mark all read</button></div>{settingsOpen && <section className="vt-center-settings"><div className="vt-center-settings-grid"><Toggle name="offlineTrades">Trade requests</Toggle><Toggle name="counters">Counter-offers</Toggle><Toggle name="buyOffers">Buy offers</Toggle><Toggle name="roomInvites">Room invites</Toggle><Toggle name="inviteResponses">Invite responses</Toggle><Toggle name="declines">Declines</Toggle><Toggle name="bazaarWatchlist">Watchlist matches</Toggle><Toggle name="auctions">Auctions</Toggle><Toggle name="auctionOutbid">Outbid alerts</Toggle><Toggle name="allowUnverifiedNotifications">Non-verified users</Toggle><Toggle name="flashTab">Flash tab</Toggle></div><label className="vt-center-volume"><span>Volume</span><input type="range" min="0" max="1" step="0.05" value={Number(prefs.soundVolume ?? 0.55)} onChange={event => setPrefs({ ...prefs, soundVolume: Number(event.target.value) })} /></label><div className="vt-center-actions"><button type="button" onClick={savePrefs}>Save settings</button><button type="button" className="ghost" onClick={() => setSettingsOpen(false)}>Cancel</button></div></section>}<div className="vt-center-list">{visibleNotifications.length === 0 && <p className="vt-center-empty">No notifications yet.</p>}{visibleNotifications.map(notification => { const id = notificationId(notification); const type = notification.type || ''; const payload = payloadOf(notification); const read = Boolean(notification.read || notification.seen || notification.isRead); const tradeId = payload.tradeId || notification.tradeId; const roomId = payload.roomId || notification.roomId; return <article className={`vt-center-notification ${read ? 'read' : 'unread'}`} key={id}><div><span>{category(notification).replace(/([A-Z])/g, ' $1')}</span><strong>{notification.title || 'Notification'}</strong>{(notification.message || notification.body) && <p>{notification.message || notification.body}</p>}{(notification.createdAt || notification.created_at) && <small>{new Date(notification.createdAt || notification.created_at).toLocaleString()}</small>}</div><div className="vt-center-actions">{!read && <button type="button" className="ghost" onClick={() => markRead(notification)}>Read</button>}{tradeId && <button type="button" onClick={() => checkTrade(notification)}>Check</button>}{type === 'room_invite' && roomId && <button type="button" onClick={() => joinRoom(notification)}>Join</button>}</div></article>; })}</div></div>}</section>}</div>;
}
