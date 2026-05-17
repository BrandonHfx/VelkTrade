import { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import { velkToast } from '../velktrade-feature-foundation.js';

const DEVELOPER_NAMES = new Set(['salt', 'velkon']);
const TABS = ['users', 'rooms', 'trades', 'economy', 'test'];

function lower(value) {
  return String(value || '').trim().toLowerCase();
}

function text(value, fallback = '') {
  if (value === undefined || value === null) return fallback;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value);
  return value.title || value.name || value.username || fallback;
}

function money(value) {
  const number = Number(String(value ?? '').replace(/[^\d.]/g, ''));
  return `${Math.round(Number.isFinite(number) ? number : 0).toLocaleString()} IC`;
}

function when(value) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toLocaleString() : 'Unknown date';
}

function isDeveloper(user) {
  return Boolean(user?.isDeveloper || user?.is_developer || user?.developer || user?.highestBadge === 'developer' || user?.role === 'developer' || DEVELOPER_NAMES.has(lower(user?.username)));
}

function isAdmin(user) {
  return Boolean(isDeveloper(user) || user?.isAdmin || user?.is_admin || user?.admin || user?.highestBadge === 'admin' || user?.role === 'admin');
}

function isVerified(user) {
  return Boolean(user?.isVerified || user?.is_verified || user?.verified || user?.isTrusted || user?.is_trusted || user?.highestBadge === 'verified');
}

function normalizeUser(user) {
  const developer = isDeveloper(user);
  const admin = developer || Boolean(user?.isAdmin || user?.is_admin || user?.admin);
  const verified = Boolean(user?.isVerified || user?.is_verified || user?.verified || user?.isTrusted || user?.is_trusted);
  return {
    ...user,
    id: user?.id ?? user?.userId,
    username: user?.username || user?.name || 'Unknown',
    isDeveloper: developer,
    isAdmin: admin,
    isVerified: verified,
    online: Boolean(user?.online || user?.isOnline || user?.status === 'online')
  };
}

function canModify(viewer, target) {
  if (!isDeveloper(target)) return true;
  return Boolean(isDeveloper(viewer) || String(viewer?.id || '') === String(target?.id || '') || lower(viewer?.username) === lower(target?.username));
}

function badge(user) {
  if (isDeveloper(user)) return 'Developer';
  if (isAdmin(user)) return 'Admin';
  if (isVerified(user)) return 'Verified';
  return 'User';
}

function tradeItems(trade, side) {
  const detailKeys = side === 'from' ? ['fromItemDetails', 'from_items_details'] : ['toItemDetails', 'to_items_details'];
  const idKeys = side === 'from' ? ['fromItems', 'from_items'] : ['toItems', 'to_items'];
  for (const key of detailKeys) if (Array.isArray(trade?.[key])) return trade[key];
  for (const key of idKeys) if (Array.isArray(trade?.[key])) return trade[key].map(id => ({ id, title: `Item #${id}` }));
  return [];
}

function tradeIc(trade, side) {
  const keys = side === 'from' ? ['fromIc', 'fromIC', 'offerIc', 'offeredIc'] : ['toIc', 'toIC', 'requestIc', 'requestedIc'];
  for (const key of keys) {
    const value = trade?.[key];
    const number = Number(String(value ?? '').replace(/[^\d.]/g, ''));
    if (Number.isFinite(number) && number > 0) return number;
  }
  return 0;
}

function parseChat(value) {
  if (Array.isArray(value)) return value.filter(entry => entry?.type !== 'trade-meta');
  if (typeof value === 'string' && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed.filter(entry => entry?.type !== 'trade-meta') : [];
    } catch {
      return [{ username: 'Log', message: value }];
    }
  }
  return [];
}

function StatCard({ value, label }) {
  return <span className="admin-modern-stat"><strong>{value}</strong><em>{label}</em></span>;
}

function UserTab({ viewer, users, search, setSearch, filter, setFilter, onSetAdmin, onSetVerified, onResetPassword }) {
  const filtered = useMemo(() => {
    const needle = lower(search);
    return users
      .filter(user => !needle || [user.id, user.username, badge(user)].join(' ').toLowerCase().includes(needle))
      .filter(user => {
        if (filter === 'developer') return isDeveloper(user);
        if (filter === 'admin') return !isDeveloper(user) && isAdmin(user);
        if (filter === 'verified') return !isAdmin(user) && isVerified(user);
        if (filter === 'online') return user.online;
        return true;
      })
      .sort((a, b) => Number(a.id || 0) - Number(b.id || 0));
  }, [users, search, filter]);

  return <section className="admin-modern-card"><div className="admin-modern-toolbar"><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search by id, username, or role..." /><select value={filter} onChange={event => setFilter(event.target.value)}><option value="all">All users</option><option value="developer">Developers</option><option value="admin">Admins</option><option value="verified">Verified</option><option value="online">Online</option></select></div><div className="admin-modern-list">{filtered.map(user => { const protectedUser = isDeveloper(user) && !isDeveloper(viewer); const modifiable = canModify(viewer, user); return <article className="admin-modern-user" key={user.id || user.username}><div><span className={`admin-modern-badge ${badge(user).toLowerCase()}`}>{badge(user)}</span><h3>#{user.id ?? '?'} {user.username}</h3><p>{user.online ? 'Online' : 'Offline'}{protectedUser ? ' · protected developer account' : ''}</p></div><div className="admin-modern-actions">{!isDeveloper(user) && <button type="button" disabled={!modifiable} onClick={() => onSetAdmin(user, !isAdmin(user))}>{isAdmin(user) ? 'Remove Admin' : 'Make Admin'}</button>}{!isDeveloper(user) && <button type="button" className="ghost" disabled={!modifiable} onClick={() => onSetVerified(user, !isVerified(user))}>{isVerified(user) ? 'Remove Verified' : 'Verify'}</button>}<button type="button" className="ghost" disabled={!modifiable} onClick={() => onResetPassword(user)}>Reset Password</button></div></article>; })}{filtered.length === 0 && <p className="muted">No users match.</p>}</div></section>;
}

function RoomsTab({ rooms }) {
  function enterRoom(room) {
    const roomId = room.roomId || room.id;
    if (!roomId) return;
    const base = import.meta.env.BASE_URL || '/';
    const cleanBase = base.endsWith('/') ? base.slice(0, -1) : base;
    window.history.pushState({}, '', `${cleanBase}/room/${encodeURIComponent(roomId)}`);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }

  return <section className="admin-modern-card"><div className="admin-modern-list two-col">{rooms.length === 0 && <p className="muted">No open rooms.</p>}{rooms.map(room => { const players = room.players || room.users || []; return <article className="admin-modern-room" key={room.roomId || room.id}><h3>Room {room.roomId || room.id}</h3><p>{players.length ? players.map(player => player.username || player.name).join(' vs ') : 'No players listed'}</p><p>{Object.keys(room.offers || {}).length} offer side(s) · {room.messagesCount || room.messages?.length || 0} message(s)</p><button type="button" onClick={() => enterRoom(room)}>Open Room</button></article>; })}</div></section>;
}

function TradesTab({ trades }) {
  const [expanded, setExpanded] = useState(new Set());
  function toggle(id) {
    setExpanded(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  return <section className="admin-modern-card"><div className="admin-modern-list">{trades.length === 0 && <p className="muted">No trades found.</p>}{trades.map(trade => { const fromItems = tradeItems(trade, 'from'); const toItems = tradeItems(trade, 'to'); const fromIc = tradeIc(trade, 'from'); const toIc = tradeIc(trade, 'to'); const chat = parseChat(trade.chatHistory || trade.chat_history || trade.chat); const open = expanded.has(trade.id); return <article className="admin-modern-trade" key={trade.id}><button type="button" className="admin-modern-trade-head" onClick={() => toggle(trade.id)}><span><strong>Trade #{trade.id}</strong><em>{trade.fromUsername || trade.fromUser} → {trade.toUsername || trade.toUser}</em></span><span className="admin-modern-badge">{trade.status || 'unknown'}</span></button><p>{fromItems.length + toItems.length} item(s) · {fromIc || toIc ? `${money(fromIc + toIc)} total IC` : 'No IC'} · {when(trade.createdAt || trade.created_at)}</p>{open && <div className="admin-modern-trade-body"><div><h4>{trade.fromUsername || 'From'} offered</h4>{fromIc > 0 && <p>{money(fromIc)}</p>}{fromItems.map(item => <p key={`f-${item.id}`}>{item.title || item.name || `Item #${item.id}`}</p>)}</div><div><h4>{trade.toUsername || 'To'} offered</h4>{toIc > 0 && <p>{money(toIc)}</p>}{toItems.map(item => <p key={`t-${item.id}`}>{item.title || item.name || `Item #${item.id}`}</p>)}</div><div className="admin-modern-chat"><h4>Chat</h4>{chat.length ? chat.map((entry, index) => <p key={entry.id || index}><strong>{entry.username || entry.author || 'User'}:</strong> {entry.message || entry.text || ''}</p>) : <p>No chat messages.</p>}</div><details><summary>Raw trade data</summary><pre>{JSON.stringify(trade, null, 2)}</pre></details></div>}</article>; })}</div></section>;
}

function EconomyTab({ users, trades, economy, loading, onRefresh }) {
  const listings = economy.items || [];
  const auctions = economy.auctions || [];
  const value = listings.reduce((sum, item) => sum + Number(item.priceAmount || String(item.price || '').replace(/[^\d.]/g, '') || 0), 0);
  const completed = trades.filter(trade => String(trade.status || '').toLowerCase() === 'completed').length;
  const topListings = [...listings].sort((a, b) => Number(b.priceAmount || 0) - Number(a.priceAmount || 0)).slice(0, 8);
  return <section className="admin-modern-card"><div className="admin-modern-heading"><div><h2>Economy</h2><p className="muted">Bazaar, auction, trade, and user health.</p></div><button type="button" className="ghost" onClick={onRefresh}>Refresh Economy</button></div>{loading && <p className="muted">Loading economy...</p>}<div className="admin-modern-stats"><StatCard value={users.length.toLocaleString()} label="Users" /><StatCard value={listings.length.toLocaleString()} label="Bazaar listings" /><StatCard value={money(value)} label="Listed value" /><StatCard value={auctions.length.toLocaleString()} label="Active auctions" /><StatCard value={completed.toLocaleString()} label="Completed trades" /></div><div className="admin-modern-list two-col"><section><h3>Top listings</h3>{topListings.length ? topListings.map(item => <article key={item.id}><strong>{item.title}</strong><p>{item.ownerUsername || 'Hidden seller'} · {money(item.priceAmount || item.price)}</p></article>) : <p className="muted">No listings.</p>}</section><section><h3>Recent trades</h3>{trades.slice(0, 8).map(trade => <article key={trade.id}><strong>Trade #{trade.id}</strong><p>{trade.status} · {when(trade.createdAt || trade.created_at)}</p></article>)}</section></div></section>;
}

function TestTab({ users }) {
  const [username, setUsername] = useState(() => window.localStorage.getItem('velktrade:admin-test-view-user') || '');
  const playerUsers = users.filter(user => !isAdmin(user));
  function openProfile() {
    if (!username) return;
    window.localStorage.setItem('velktrade:admin-test-view-user', username);
    const base = import.meta.env.BASE_URL || '/';
    const cleanBase = base.endsWith('/') ? base.slice(0, -1) : base;
    window.history.pushState({}, '', `${cleanBase}/u/${encodeURIComponent(username)}`);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }
  return <section className="admin-modern-card"><div className="admin-modern-heading"><div><h2>Test View</h2><p className="muted">Open a public profile as a quick player-facing sanity check.</p></div></div><div className="admin-modern-toolbar"><select value={username} onChange={event => setUsername(event.target.value)}><option value="">Choose user...</option>{playerUsers.map(user => <option key={user.id || user.username} value={user.username}>#{user.id} {user.username}</option>)}</select><button type="button" disabled={!username} onClick={openProfile}>Open Profile</button><button type="button" className="ghost" onClick={() => { window.localStorage.removeItem('velktrade:admin-test-view-user'); setUsername(''); }}>Clear</button></div></section>;
}

export default function AdminPanel({ currentUser, user }) {
  const viewer = currentUser || user || {};
  const [activeTab, setActiveTab] = useState('users');
  const [users, setUsers] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [trades, setTrades] = useState([]);
  const [economy, setEconomy] = useState({ items: [], auctions: [] });
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [economyLoading, setEconomyLoading] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  async function loadAdminData() {
    setLoading(true);
    setError('');
    try {
      const [usersData, roomsData, tradesData] = await Promise.allSettled([
        api('/api/admin/users'),
        api('/api/admin/rooms'),
        api('/api/admin/trades')
      ]);
      if (usersData.status === 'fulfilled') setUsers((usersData.value.users || []).map(normalizeUser));
      else setError(usersData.reason?.message || 'Could not load users.');
      if (roomsData.status === 'fulfilled') setRooms(roomsData.value.rooms || []);
      if (tradesData.status === 'fulfilled') setTrades(tradesData.value.trades || []);
    } finally {
      setLoading(false);
    }
  }

  async function loadEconomy() {
    setEconomyLoading(true);
    try {
      const [bazaarData, auctionsData] = await Promise.allSettled([
        api('/api/bazaar?sort=newest'),
        api('/api/bazaar/auctions?status=active')
      ]);
      setEconomy({
        items: bazaarData.status === 'fulfilled' ? bazaarData.value.items || [] : [],
        auctions: auctionsData.status === 'fulfilled' ? auctionsData.value.auctions || [] : []
      });
    } finally {
      setEconomyLoading(false);
    }
  }

  useEffect(() => { loadAdminData(); }, []);
  useEffect(() => { if (activeTab === 'economy') loadEconomy(); }, [activeTab]);

  async function setAdminFlag(target, next) {
    if (!canModify(viewer, target)) return velkToast('Developer accounts can only be modified by developers.', 'error');
    try {
      await api('/api/admin/set-admin', { method: 'POST', body: JSON.stringify({ username: target.username, isAdmin: next }) });
      setNotice(`${target.username} updated.`);
      velkToast(`${target.username} updated.`, 'success');
      await loadAdminData();
    } catch (err) {
      velkToast(err.message || 'Could not update admin flag.', 'error');
    }
  }

  async function setVerifiedFlag(target, next) {
    if (!canModify(viewer, target)) return velkToast('Developer accounts can only be modified by developers.', 'error');
    try {
      await api('/api/admin/set-verified', { method: 'POST', body: JSON.stringify({ username: target.username, isVerified: next }) });
      setNotice(`${target.username} updated.`);
      velkToast(`${target.username} updated.`, 'success');
      await loadAdminData();
    } catch (err) {
      velkToast(err.message || 'Could not update verified flag.', 'error');
    }
  }

  async function resetPassword(target) {
    if (!canModify(viewer, target)) return velkToast('Developer passwords can only be reset by developers.', 'error');
    const newPassword = window.prompt(`New password for ${target.username}:`);
    if (!newPassword) return;
    try {
      await api('/api/admin/reset-password', { method: 'POST', body: JSON.stringify({ username: target.username, newPassword }) });
      velkToast(`Password reset for ${target.username}.`, 'success');
    } catch (err) {
      velkToast(err.message || 'Could not reset password.', 'error');
    }
  }

  return <section className="admin-modern-shell"><header className="admin-modern-hero"><div><p className="dashboard-kicker">VelkTrade Control Center</p><h1>Admin Panel</h1><p className="muted">Manage users, active rooms, trades, economy data, and quick test views.</p></div><button type="button" onClick={loadAdminData}>Refresh</button></header>{notice && <p className="success-message">{notice}</p>}{error && <p className="error-message">{error}</p>}{loading && <p className="muted">Loading admin data...</p>}<nav className="admin-modern-tabs">{TABS.map(tab => <button type="button" key={tab} className={activeTab === tab ? 'active' : ''} onClick={() => setActiveTab(tab)}>{tab}</button>)}</nav><div className="admin-modern-stats"><StatCard value={users.length.toLocaleString()} label="Users" /><StatCard value={rooms.length.toLocaleString()} label="Open rooms" /><StatCard value={trades.length.toLocaleString()} label="Trades" /><StatCard value={users.filter(isAdmin).length.toLocaleString()} label="Admins" /><StatCard value={users.filter(isVerified).length.toLocaleString()} label="Verified" /></div>{activeTab === 'users' && <UserTab viewer={viewer} users={users} search={search} setSearch={setSearch} filter={filter} setFilter={setFilter} onSetAdmin={setAdminFlag} onSetVerified={setVerifiedFlag} onResetPassword={resetPassword} />}{activeTab === 'rooms' && <RoomsTab rooms={rooms} />}{activeTab === 'trades' && <TradesTab trades={trades} />}{activeTab === 'economy' && <EconomyTab users={users} trades={trades} economy={economy} loading={economyLoading} onRefresh={loadEconomy} />}{activeTab === 'test' && <TestTab users={users} />}</section>;
}
