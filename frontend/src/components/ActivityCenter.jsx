import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../api';

const DEV_NAMES = new Set(['salt', 'velkon']);
const FEED_KEY = 'velktrade:activity-center-feed:v1';
const READ_KEY = 'velktrade:activity-center-read:v1';
const rootStyle = { position: 'fixed', top: 74, right: 18, left: 'auto', bottom: 'auto', zIndex: 2147483000, width: 48, height: 48, pointerEvents: 'none', transform: 'none' };
const panelStyle = { position: 'absolute', top: 60, right: 0, left: 'auto', bottom: 'auto', transform: 'none' };

function lower(value) { return String(value || '').trim().toLowerCase(); }
function asArray(data, keys) { if (Array.isArray(data)) return data; for (const key of keys) if (Array.isArray(data?.[key])) return data[key]; return []; }
function keyFor(user) { return user?.id ? `id:${user.id}` : `name:${lower(user?.username || user?.name)}`; }
function roleOf(user) { const name = lower(user?.username || user?.name); const role = lower(user?.role || user?.rank || user?.highestBadge || user?.badge); if (user?.isDeveloper || user?.is_developer || role === 'developer' || DEV_NAMES.has(name)) return 'developer'; if (user?.isAdmin || user?.is_admin || user?.admin || role === 'admin') return 'admin'; if (user?.isVerified || user?.is_verified || user?.verified || role === 'verified') return 'verified'; return 'user'; }
function roleRank(role) { return role === 'developer' ? 3 : role === 'admin' ? 2 : role === 'verified' ? 1 : 0; }
function roleLabel(role) { return role === 'developer' ? 'Dev' : role === 'admin' ? 'Admin' : role === 'verified' ? 'Verified' : 'User'; }
function normalizeUser(user, live) { const username = user?.username || user?.name || 'Unknown'; const raw = lower(user?.status || user?.presence || user?.activity || (live ? 'online' : 'offline')); const hidden = user?.showOnline === false || user?.show_online === false || user?.online === false || user?.isOnline === false || user?.is_online === false; let status = hidden ? 'offline' : live ? 'online' : 'offline'; if (!hidden && (raw.includes('trade') || user?.roomId || user?.currentRoomId)) status = 'trade'; else if (!hidden && raw.includes('bazaar')) status = 'bazaar'; else if (!hidden && raw.includes('away')) status = 'away'; else if (hidden || raw.includes('offline')) status = 'offline'; return { ...user, id: user?.id ?? user?.userId, username, role: roleOf({ ...user, username }), status, online: status !== 'offline' }; }
function statusLabel(status) { return status === 'trade' ? 'In trade room' : status === 'bazaar' ? 'Viewing Bazaar' : status === 'away' ? 'Away' : status === 'offline' ? 'Offline' : 'Online'; }
async function firstOk(paths) { let err; for (const path of paths) { try { return await api(path); } catch (error) { err = error; } } throw err; }
function notificationId(item) { return item?.id || item?.notificationId || `${item?.type || 'notice'}-${item?.createdAt || item?.created_at || Math.random()}`; }
function readJson(key, fallback) { try { return JSON.parse(window.localStorage.getItem(key) || ''); } catch { return fallback; } }
function writeJson(key, value) { try { window.localStorage.setItem(key, JSON.stringify(value)); } catch {} }
function readReadIds() { const value = readJson(READ_KEY, []); return new Set((Array.isArray(value) ? value : []).map(String)); }
function writeReadIds(ids) { writeJson(READ_KEY, [...ids].slice(0, 600)); window.dispatchEvent(new CustomEvent('velktrade:activity-center-read-updated', { detail: { ids: [...ids].slice(0, 600) } })); }
function persistReadId(id) { if (!id) return; const ids = readReadIds(); ids.add(String(id)); writeReadIds(ids); window.dispatchEvent(new CustomEvent('velktrade:activity-center-mark-read', { detail: { id } })); }
function readFeed() { const feed = readJson(FEED_KEY, []); return Array.isArray(feed) ? feed : []; }
function applyRead(item, readIds = readReadIds()) { const id = notificationId(item); const read = Boolean(item?.read || item?.seen || item?.isRead || readIds.has(String(id))); return { ...item, id, read, seen: read, isRead: read }; }
function writeFeed(feed) { const readIds = readReadIds(); const normalized = feed.slice(0, 160).map(item => applyRead(item, readIds)); writeJson(FEED_KEY, normalized); }
function normalizeNotice(item) { const id = notificationId(item); return applyRead({ ...item, id, title: item?.title || 'Notification', message: item?.message || item?.body || '', type: item?.type || item?.kind || 'notice', createdAt: item?.createdAt || item?.created_at || new Date().toISOString() }); }
function mergeNotices(...lists) { const map = new Map(); for (const list of lists) for (const raw of Array.isArray(list) ? list : []) { const item = normalizeNotice(raw); if (!item.id || map.has(item.id)) continue; map.set(item.id, item); } return [...map.values()].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)).slice(0, 160); }

export default function ActivityCenter({ currentUser, onlineUsers = [], currentRoomId = '', onInvitePlayer = () => {} }) {
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('players');
  const [directoryUsers, setDirectoryUsers] = useState([]);
  const [liveUsers, setLiveUsers] = useState([]);
  const [notifications, setNotifications] = useState(() => readFeed().map(normalizeNotice));

  async function loadDirectory() { try { const data = await firstOk(['/api/users/public', '/api/admin/users-public', '/api/admin/users', '/api/admin/users/list']); setDirectoryUsers(asArray(data, ['users', 'data', 'items']).map(user => normalizeUser(user, false))); } catch { setDirectoryUsers([]); } }
  async function loadLive() { try { const data = await firstOk(['/api/presence', '/api/online-users', '/api/users/online']); setLiveUsers(asArray(data, ['users', 'onlineUsers', 'data']).map(user => normalizeUser(user, true))); } catch { setLiveUsers([]); } }
  async function loadNotifications() { try { const data = await firstOk(['/api/notifications', '/api/me/notifications']); const serverNotices = asArray(data, ['notifications', 'data']); const merged = mergeNotices(readFeed(), serverNotices); setNotifications(merged); writeFeed(merged); } catch { setNotifications(mergeNotices(readFeed())); } }

  useEffect(() => { setMounted(true); }, []);
  useEffect(() => {
    function onFeedUpdated(event) { const incoming = asArray(event.detail, ['notifications', 'data']); setNotifications(mergeNotices(incoming, readFeed())); }
    function onOneActivity(event) { const merged = mergeNotices([event.detail], readFeed()); setNotifications(merged); writeFeed(merged); }
    function onReadUpdated() { setNotifications(mergeNotices(readFeed())); }
    window.addEventListener('velktrade:activity-center-feed-updated', onFeedUpdated);
    window.addEventListener('velktrade:activity-notification', onOneActivity);
    window.addEventListener('velktrade:activity-center-read-updated', onReadUpdated);
    loadDirectory(); loadLive(); loadNotifications();
    const a = window.setInterval(loadLive, 8000);
    const b = window.setInterval(loadDirectory, 30000);
    const c = window.setInterval(loadNotifications, 15000);
    return () => { window.removeEventListener('velktrade:activity-center-feed-updated', onFeedUpdated); window.removeEventListener('velktrade:activity-notification', onOneActivity); window.removeEventListener('velktrade:activity-center-read-updated', onReadUpdated); window.clearInterval(a); window.clearInterval(b); window.clearInterval(c); };
  }, []);

  const players = useMemo(() => { const map = new Map(); for (const user of directoryUsers) map.set(keyFor(user), user); for (const user of liveUsers) map.set(keyFor(user), { ...(map.get(keyFor(user)) || {}), ...user }); for (const user of Array.isArray(onlineUsers) ? onlineUsers.map(user => normalizeUser(user, true)) : []) map.set(keyFor(user), { ...(map.get(keyFor(user)) || {}), ...user }); return [...map.values()].filter(user => user.username && user.username !== 'Unknown').filter(user => Number(user.id) !== Number(currentUser?.id)).sort((a, b) => Number(b.online) - Number(a.online) || roleRank(b.role) - roleRank(a.role) || a.username.localeCompare(b.username, undefined, { sensitivity: 'base' })); }, [directoryUsers, liveUsers, onlineUsers, currentUser]);

  const unread = notifications.filter(item => !item.read && !item.seen && !item.isRead).length;
  async function markRead(item) { const id = notificationId(item); persistReadId(id); try { await api(`/api/notifications/${id}/read`, { method: 'POST' }); } catch {} const next = notifications.map(entry => notificationId(entry) === id ? { ...entry, read: true, seen: true, isRead: true } : entry).map(normalizeNotice); setNotifications(next); writeFeed(next); }
  function openNotification(item) { const action = item.action || {}; if (action.kind === 'trade' || item.tradeId) window.location.assign(`${window.location.origin}${import.meta.env.BASE_URL || '/'}?trade=${encodeURIComponent(action.id || item.tradeId)}`); else if (action.kind === 'room' || item.roomId) window.location.assign(`${window.location.origin}${import.meta.env.BASE_URL || '/'}?room=${encodeURIComponent(action.id || item.roomId)}`); else if (action.kind === 'bazaar-item' || action.kind === 'auction') window.dispatchEvent(new CustomEvent('velktrade:open-bazaar', { detail: action })); markRead(item); }

  const ui = <div className="vt-center-root" style={rootStyle}>
    <button type="button" className="vt-center-trigger" onClick={() => setOpen(value => !value)}>✦{unread > 0 && <span>{unread}</span>}</button>
    {open && <section className="vt-center-panel" style={panelStyle}>
      <header className="vt-center-header"><div><p>Activity Center</p><h2>Players & Notifications</h2></div><button type="button" className="ghost" onClick={() => setOpen(false)}>Close</button></header>
      <nav className="vt-center-tabs"><button type="button" className={tab === 'players' ? 'active' : ''} onClick={() => setTab('players')}>Players <span>{players.length}</span></button><button type="button" className={tab === 'notifications' ? 'active' : ''} onClick={() => setTab('notifications')}>Notifications <span>{unread}</span></button></nav>
      {tab === 'players' && <div className="vt-center-list">{players.length === 0 && <p className="vt-center-empty">No players available yet.</p>}{players.map(player => <article className={`vt-center-player ${player.online ? 'is-online' : 'is-offline'}`} key={player.id || player.username}><div className="vt-center-player-main"><span className={`vt-center-dot ${player.status}`} /><div><strong>{player.username}</strong><small>{statusLabel(player.status)}</small></div><span className={`vt-center-role ${roleLabel(player.role).toLowerCase()}`}>{roleLabel(player.role)}</span></div><div className="vt-center-actions"><a className="ghost button-like" href={`?user=${encodeURIComponent(player.username)}`}>Profile</a><button type="button" onClick={() => onInvitePlayer(player.username)} disabled={!currentRoomId && !currentUser}>Invite</button></div></article>)}</div>}
      {tab === 'notifications' && <div className="vt-center-list">{notifications.length === 0 && <p className="vt-center-empty">No notifications yet.</p>}{notifications.map(item => <article className={`vt-center-notification ${item.read || item.seen || item.isRead ? 'read' : 'unread'}`} key={notificationId(item)}><div><span>{item.type || 'notice'}</span><strong>{item.title || 'Notification'}</strong>{(item.message || item.body) && <p>{item.message || item.body}</p>}{item.createdAt && <small>{new Date(item.createdAt).toLocaleString()}</small>}</div><div className="vt-center-actions">{(item.action || item.tradeId || item.roomId) && <button type="button" onClick={() => openNotification(item)}>Open</button>}<button type="button" className="ghost" onClick={() => markRead(item)}>Read</button></div></article>)}</div>}
    </section>}
  </div>;

  return mounted ? createPortal(ui, document.body) : ui;
}
