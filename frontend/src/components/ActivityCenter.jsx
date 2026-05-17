import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../api';

const DEV_NAMES = new Set(['salt', 'velkon']);
const rootStyle = { position: 'fixed', top: 74, right: 18, left: 'auto', bottom: 'auto', zIndex: 2147483000, width: 48, height: 48, pointerEvents: 'none', transform: 'none' };
const panelStyle = { position: 'absolute', top: 60, right: 0, left: 'auto', bottom: 'auto', transform: 'none' };

function lower(value) { return String(value || '').trim().toLowerCase(); }
function asArray(data, keys) { if (Array.isArray(data)) return data; for (const key of keys) if (Array.isArray(data?.[key])) return data[key]; return []; }
function keyFor(user) { return user?.id ? `id:${user.id}` : `name:${lower(user?.username || user?.name)}`; }
function roleOf(user) {
  const name = lower(user?.username || user?.name);
  const role = lower(user?.role || user?.rank || user?.highestBadge || user?.badge);
  if (user?.isDeveloper || user?.is_developer || role === 'developer' || DEV_NAMES.has(name)) return 'developer';
  if (user?.isAdmin || user?.is_admin || user?.admin || role === 'admin') return 'admin';
  if (user?.isVerified || user?.is_verified || user?.verified || role === 'verified') return 'verified';
  return 'user';
}
function roleRank(role) { return role === 'developer' ? 3 : role === 'admin' ? 2 : role === 'verified' ? 1 : 0; }
function roleLabel(role) { return role === 'developer' ? 'Dev' : role === 'admin' ? 'Admin' : role === 'verified' ? 'Verified' : 'User'; }
function normalizeUser(user, live) {
  const username = user?.username || user?.name || 'Unknown';
  const raw = lower(user?.status || user?.presence || user?.activity || (live ? 'online' : 'offline'));
  const hidden = user?.showOnline === false || user?.show_online === false || user?.online === false || user?.isOnline === false || user?.is_online === false;
  let status = hidden ? 'offline' : live ? 'online' : 'offline';
  if (!hidden && (raw.includes('trade') || user?.roomId || user?.currentRoomId)) status = 'trade';
  else if (!hidden && raw.includes('bazaar')) status = 'bazaar';
  else if (!hidden && raw.includes('away')) status = 'away';
  else if (hidden || raw.includes('offline')) status = 'offline';
  return { ...user, id: user?.id ?? user?.userId, username, role: roleOf({ ...user, username }), status, online: status !== 'offline' };
}
function statusLabel(status) { return status === 'trade' ? 'In trade room' : status === 'bazaar' ? 'Viewing Bazaar' : status === 'away' ? 'Away' : status === 'offline' ? 'Offline' : 'Online'; }
async function firstOk(paths) { let err; for (const path of paths) { try { return await api(path); } catch (error) { err = error; } } throw err; }
function notificationId(item) { return item?.id || item?.notificationId || `${item?.type || 'notice'}-${item?.createdAt || item?.created_at || Math.random()}`; }

export default function ActivityCenter({ currentUser, onlineUsers = [], currentRoomId = '', onInvitePlayer = () => {} }) {
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('players');
  const [directoryUsers, setDirectoryUsers] = useState([]);
  const [liveUsers, setLiveUsers] = useState([]);
  const [notifications, setNotifications] = useState([]);

  async function loadDirectory() {
    try {
      const data = await firstOk(['/api/users/public', '/api/admin/users-public', '/api/admin/users', '/api/admin/users/list']);
      setDirectoryUsers(asArray(data, ['users', 'data', 'items']).map(user => normalizeUser(user, false)));
    } catch { setDirectoryUsers([]); }
  }
  async function loadLive() {
    try {
      const data = await firstOk(['/api/presence', '/api/online-users', '/api/users/online']);
      setLiveUsers(asArray(data, ['users', 'onlineUsers', 'data']).map(user => normalizeUser(user, true)));
    } catch { setLiveUsers([]); }
  }
  async function loadNotifications() {
    try {
      const data = await firstOk(['/api/notifications', '/api/me/notifications']);
      setNotifications(asArray(data, ['notifications', 'data']));
    } catch { setNotifications([]); }
  }

  useEffect(() => { setMounted(true); }, []);
  useEffect(() => {
    loadDirectory(); loadLive(); loadNotifications();
    const a = window.setInterval(loadLive, 8000);
    const b = window.setInterval(loadDirectory, 30000);
    const c = window.setInterval(loadNotifications, 15000);
    return () => { window.clearInterval(a); window.clearInterval(b); window.clearInterval(c); };
  }, []);

  const players = useMemo(() => {
    const map = new Map();
    for (const user of directoryUsers) map.set(keyFor(user), user);
    for (const user of liveUsers) map.set(keyFor(user), { ...(map.get(keyFor(user)) || {}), ...user });
    for (const user of Array.isArray(onlineUsers) ? onlineUsers.map(user => normalizeUser(user, true)) : []) map.set(keyFor(user), { ...(map.get(keyFor(user)) || {}), ...user });
    return [...map.values()]
      .filter(user => user.username && user.username !== 'Unknown')
      .filter(user => Number(user.id) !== Number(currentUser?.id))
      .sort((a, b) => Number(b.online) - Number(a.online) || roleRank(b.role) - roleRank(a.role) || a.username.localeCompare(b.username, undefined, { sensitivity: 'base' }));
  }, [directoryUsers, liveUsers, onlineUsers, currentUser]);

  const unread = notifications.filter(item => !item.read && !item.seen && !item.isRead).length;
  async function markRead(item) {
    const id = notificationId(item);
    try { await api(`/api/notifications/${id}/read`, { method: 'POST' }); } catch {}
    setNotifications(list => list.map(entry => notificationId(entry) === id ? { ...entry, read: true, seen: true, isRead: true } : entry));
  }

  const ui = <div className="vt-center-root" style={rootStyle}>
    <button type="button" className="vt-center-trigger" onClick={() => setOpen(value => !value)}>✦{unread > 0 && <span>{unread}</span>}</button>
    {open && <section className="vt-center-panel" style={panelStyle}>
      <header className="vt-center-header"><div><p>Activity Center</p><h2>Players & Notifications</h2></div><button type="button" className="ghost" onClick={() => setOpen(false)}>Close</button></header>
      <nav className="vt-center-tabs"><button type="button" className={tab === 'players' ? 'active' : ''} onClick={() => setTab('players')}>Players <span>{players.length}</span></button><button type="button" className={tab === 'notifications' ? 'active' : ''} onClick={() => setTab('notifications')}>Notifications <span>{unread}</span></button></nav>
      {tab === 'players' && <div className="vt-center-list">{players.length === 0 && <p className="vt-center-empty">No players available yet.</p>}{players.map(player => <article className={`vt-center-player ${player.online ? 'is-online' : 'is-offline'}`} key={player.id || player.username}><div className="vt-center-player-main"><span className={`vt-center-dot ${player.status}`} /><div><strong>{player.username}</strong><small>{statusLabel(player.status)}</small></div><span className={`vt-center-role ${roleLabel(player.role).toLowerCase()}`}>{roleLabel(player.role)}</span></div><div className="vt-center-actions"><a className="ghost button-like" href={`?user=${encodeURIComponent(player.username)}`}>Profile</a><button type="button" onClick={() => onInvitePlayer(player.username)} disabled={!currentRoomId && !currentUser}>Invite</button></div></article>)}</div>}
      {tab === 'notifications' && <div className="vt-center-list">{notifications.length === 0 && <p className="vt-center-empty">No notifications yet.</p>}{notifications.map(item => <article className={`vt-center-notification ${item.read || item.seen || item.isRead ? 'read' : 'unread'}`} key={notificationId(item)}><div><span>{item.type || 'notice'}</span><strong>{item.title || 'Notification'}</strong>{(item.message || item.body) && <p>{item.message || item.body}</p>}</div><div className="vt-center-actions"><button type="button" className="ghost" onClick={() => markRead(item)}>Read</button></div></article>)}</div>}
    </section>}
  </div>;

  return mounted ? createPortal(ui, document.body) : ui;
}
