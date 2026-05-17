import { useEffect, useState } from 'react';
import { api } from '../api';

const DASHBOARD_FAQ_KEY = 'velktrade:dashboard-faq-seen:v1';
const OPEN_TRADE_COUNT_KEY = 'velktrade:open-trade-buy-offer-count:v1';

function formatNumber(value) {
  const number = Number(value || 0);
  return Number.isFinite(number) ? number.toLocaleString() : '0';
}

function formatIc(value) {
  const number = Number(value || 0);
  if (!Number.isFinite(number) || number <= 0) return '0 IC';
  if (number >= 1000000) return `${(number / 1000000).toFixed(number >= 10000000 ? 0 : 1)}M IC`;
  if (number >= 1000) return `${(number / 1000).toFixed(number >= 10000 ? 0 : 1)}K IC`;
  return `${Math.round(number).toLocaleString()} IC`;
}

function parseIc(value) {
  const number = Number(String(value || '').replace(/[^\d.]/g, ''));
  return Number.isFinite(number) ? number : 0;
}

function roomDeepUrl(roomId) {
  const base = import.meta.env.BASE_URL || '/';
  const cleanBase = base.endsWith('/') ? base.slice(0, -1) : base;
  return `${window.location.origin}${cleanBase}/room/${encodeURIComponent(roomId)}`;
}

function buildFallbackMetrics({ inventory, trades }) {
  const listed = (inventory || []).filter(item => String(item.price || '').trim());
  const completed = (trades || []).filter(trade => ['completed', 'confirmed'].includes(String(trade.status || '').toLowerCase()));
  const totalValue = listed.reduce((sum, item) => sum + parseIc(item.price), 0);
  return {
    ok: true,
    summary: {
      activeListings: listed.length,
      recentListings: listed.length,
      recentSales: completed.length,
      verifiedListings: 0,
      onlineNow: 0,
      totalBazaarValue: totalValue
    }
  };
}

function DashboardStatCards({ metrics, inventory, trades }) {
  const summary = metrics?.summary || {};
  const ownedItems = inventory?.length || 0;
  const openTrades = (trades || []).filter(trade => ['pending', 'accepted', 'countered'].includes(String(trade.status || '').toLowerCase())).length;
  const cards = [
    { label: 'Bazaar listings', value: formatNumber(summary.activeListings), detail: `${formatNumber(summary.recentListings)} recent`, tone: 'mint' },
    { label: 'Bazaar value', value: formatIc(summary.totalBazaarValue), detail: 'Estimated listed IC', tone: 'gold' },
    { label: 'Sales activity', value: formatNumber(summary.recentSales), detail: 'Completed trades', tone: 'violet' },
    { label: 'Active users', value: formatNumber(summary.onlineNow), detail: 'Seen recently', tone: 'blue' },
    { label: 'Your inventory', value: formatNumber(ownedItems), detail: `${formatNumber(openTrades)} open trade states`, tone: 'rose' }
  ];

  return (
    <div className="dashboard-kpi-grid vt-dashboard-kpi-only">
      {cards.map(card => (
        <article className={`dashboard-kpi-card tone-${card.tone}`} key={card.label}>
          <span>{card.label}</span>
          <strong>{card.value}</strong>
          <small>{card.detail}</small>
        </article>
      ))}
    </div>
  );
}

function DashboardInsights({ inventory, trades }) {
  const [metrics, setMetrics] = useState(() => buildFallbackMetrics({ inventory, trades }));
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api('/api/dashboard/metrics?range=monthly')
      .then(data => {
        if (!cancelled) setMetrics(data);
      })
      .catch(() => {
        if (!cancelled) setMetrics(buildFallbackMetrics({ inventory, trades }));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [inventory, trades]);

  return (
    <div className="dashboard-insights-panel vt-dashboard-summary-panel">
      <div className="dashboard-insights-header">
        <div>
          <p className="dashboard-kicker">Market Overview</p>
          <h2>VelkTrade Activity</h2>
          <p className="muted">Quick status cards for Bazaar, trade, and user activity.</p>
        </div>
      </div>
      {loading && <p className="muted dashboard-loading-note">Refreshing market metrics...</p>}
      <DashboardStatCards metrics={metrics} inventory={inventory} trades={trades} />
    </div>
  );
}

function DashboardFaqModal({ onClose }) {
  return (
    <div className="dashboard-faq-backdrop" onMouseDown={onClose}>
      <section className="dashboard-faq-modal" onMouseDown={event => event.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="dashboard-faq-title">
        <button type="button" className="dashboard-faq-close" onClick={onClose}>×</button>
        <div className="dashboard-faq-header">
          <span className="dashboard-faq-icon">?</span>
          <div>
            <h2 id="dashboard-faq-title">VelkTrade Quick FAQ</h2>
            <p className="muted">A quick rundown of the main menu and what each option does.</p>
          </div>
        </div>

        <div className="dashboard-faq-grid">
          <article><h3>My Inventory</h3><p>Add items, organize folders, set Bazaar prices, lock items, and manage notes/cleanup options.</p></article>
          <article><h3>Trades</h3><p>View offers, buy offers, counters, accepted trades, completed trades, declined trades, and history.</p></article>
          <article><h3>Bazaar</h3><p>Browse listed items, saved filters, watchlists, interest, verified-user auctions, bids, and buyouts.</p></article>
          <article><h3>Create Room</h3><p>Starts a live trade room you can share with another player for real-time trading.</p></article>
          <article><h3>Join Room</h3><p>Enter a room code from another player to join their live trade room.</p></article>
          <article><h3>View Player Inventory</h3><p>Open another player's public profile and inventory by username.</p></article>
          <article><h3>Make Offline Trade Offer</h3><p>Send a trade offer without needing both players online at the same time.</p></article>
          <article><h3>Admin Panel</h3><p>Visible only to admins/developers for moderation, user controls, audit logs, verified status, and maintenance.</p></article>
        </div>

        <div className="dashboard-faq-verify-box">
          <strong>Getting verified</strong>
          <p>To get verified, copy your profile link and message Salt on Discord with that link. Verification unlocks verified-only features like auctions and improves trust on the Bazaar.</p>
        </div>

        <div className="dashboard-faq-actions"><button type="button" onClick={onClose}>Got it</button></div>
      </section>
    </div>
  );
}

export default function Dashboard({
  user,
  isAdmin,
  inventory,
  trades,
  onNavigate,
  onCreateRoom,
  onJoinRoom
}) {
  const [roomId, setRoomId] = useState('');
  const [profileUsername, setProfileUsername] = useState('');
  const [showFaq, setShowFaq] = useState(false);
  const [openTradeCount, setOpenTradeCount] = useState(() => Number(window.localStorage.getItem(OPEN_TRADE_COUNT_KEY) || 0));
  const [createRoomBusy, setCreateRoomBusy] = useState(false);

  useEffect(() => {
    const hasSeenFaq = window.localStorage.getItem(DASHBOARD_FAQ_KEY) === 'true';
    if (!hasSeenFaq) setShowFaq(true);
  }, []);

  useEffect(() => {
    function updateCount(event) {
      setOpenTradeCount(Number(event.detail?.count ?? window.localStorage.getItem(OPEN_TRADE_COUNT_KEY) ?? 0));
    }
    function storage(event) {
      if (event.key === OPEN_TRADE_COUNT_KEY) setOpenTradeCount(Number(event.newValue || 0));
    }
    window.addEventListener('velktrade:open-trade-count-changed', updateCount);
    window.addEventListener('storage', storage);
    const timer = window.setInterval(() => setOpenTradeCount(Number(window.localStorage.getItem(OPEN_TRADE_COUNT_KEY) || 0)), 2500);
    return () => {
      window.removeEventListener('velktrade:open-trade-count-changed', updateCount);
      window.removeEventListener('storage', storage);
      window.clearInterval(timer);
    };
  }, []);

  function closeFaq() {
    window.localStorage.setItem(DASHBOARD_FAQ_KEY, 'true');
    setShowFaq(false);
  }

  async function createRoomDirect() {
    if (createRoomBusy) return;
    setCreateRoomBusy(true);
    try {
      if (typeof onCreateRoom === 'function') {
        const result = await onCreateRoom();
        if (result) return;
      }
      const data = await api('/api/rooms', { method: 'POST', body: JSON.stringify({}) });
      const room = data.room || data;
      const nextRoomId = room?.roomId || room?.id || room?.code;
      if (!nextRoomId) throw new Error('Room was created without an id.');
      window.location.href = roomDeepUrl(nextRoomId);
    } catch (error) {
      console.error('Create room failed:', error);
      const data = await api('/api/rooms', { method: 'POST', body: JSON.stringify({}) });
      const room = data.room || data;
      const nextRoomId = room?.roomId || room?.id || room?.code;
      if (nextRoomId) window.location.href = roomDeepUrl(nextRoomId);
    } finally {
      setCreateRoomBusy(false);
    }
  }

  function submitJoinRoom(event) {
    event.preventDefault();
    if (!roomId.trim()) return;
    onJoinRoom(roomId.trim());
    setRoomId('');
  }

  function submitViewInventory(event) {
    event.preventDefault();
    const cleanUsername = profileUsername.trim();
    if (!cleanUsername) return;
    const base = import.meta.env.BASE_URL || '/';
    const cleanBase = base.endsWith('/') ? base.slice(0, -1) : base;
    window.location.href = `${window.location.origin}${cleanBase}/user/${encodeURIComponent(cleanUsername)}`;
  }

  const safeOpenTradeCount = Math.max(0, Number(openTradeCount) || 0);

  return (
    <section className="dashboard-layout vt-dashboard-refresh-layout vt-dashboard-no-graphs">
      {showFaq && <DashboardFaqModal onClose={closeFaq} />}
      <DashboardInsights inventory={inventory} trades={trades} />

      <div className="dashboard-menu vt-dashboard-menu-refresh">
        <div className="dashboard-welcome vt-dashboard-welcome-card">
          <p className="dashboard-kicker">Command Center</p>
          <h2>Welcome, {user.username}</h2>
          <p className="muted dashboard-subtitle-with-help">
            <span>Manage inventory, trades, rooms, and player profiles.</span>
            <button type="button" className="dashboard-faq-help-button" onClick={() => setShowFaq(true)} aria-label="Open VelkTrade FAQ">?</button>
          </p>
        </div>

        <button className="dashboard-tile" onClick={() => onNavigate('inventory')}><span>My Inventory</span><small>Items, folders, notes, prices</small></button>

        <button className={`dashboard-tile dashboard-trades-tile ${safeOpenTradeCount > 0 ? 'trade-alert-glow' : ''}`} data-open-trade-count={safeOpenTradeCount} onClick={() => onNavigate('trades')} aria-label={safeOpenTradeCount > 0 ? `Trades, ${safeOpenTradeCount} open trade or buy offer${safeOpenTradeCount === 1 ? '' : 's'}` : 'Trades'}>
          <span className="dashboard-tile-label">Trades</span>
          <small>Offers, counters, history</small>
          {safeOpenTradeCount > 0 && <span className="dashboard-trade-count-badge" title={`${safeOpenTradeCount} open trade/buy offer${safeOpenTradeCount === 1 ? '' : 's'}`}>{safeOpenTradeCount}</span>}
        </button>

        <button className="dashboard-tile" onClick={() => onNavigate('bazaar')}><span>Bazaar</span><small>Listings, auctions, watchlists</small></button>
        <button className="dashboard-tile" onClick={createRoomDirect} disabled={createRoomBusy}><span>{createRoomBusy ? 'Creating...' : 'Create Room'}</span><small>Start a live trade room</small></button>

        <form className="join-card" onSubmit={submitJoinRoom}>
          <h3>Join Room</h3>
          <input value={roomId} onChange={event => setRoomId(event.target.value)} placeholder="Enter room ID" />
          <button type="submit">Join Room</button>
        </form>

        <form className="join-card" onSubmit={submitViewInventory}>
          <h3>View Player Inventory</h3>
          <input value={profileUsername} onChange={event => setProfileUsername(event.target.value)} placeholder="Enter username" />
          <button type="submit">View Inventory</button>
        </form>

        <button className="dashboard-tile offer-tile" onClick={() => onNavigate('offer')}><span>Make Offline Trade Offer</span><small>Send offers asynchronously</small></button>
        {isAdmin && <button className="dashboard-tile" onClick={() => onNavigate('admin')}><span>Admin Panel</span><small>Moderation and maintenance</small></button>}
      </div>
    </section>
  );
}
