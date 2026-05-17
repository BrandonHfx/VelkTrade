import { useEffect, useMemo, useState } from 'react';

function roomUrl(roomId) {
  if (!roomId) return '';
  const base = import.meta.env.BASE_URL || '/';
  const cleanBase = base.endsWith('/') ? base.slice(0, -1) : base;
  return `${window.location.origin}${cleanBase}/room/${encodeURIComponent(roomId)}`;
}

function playerName(player, index) {
  return player?.username || player?.name || player?.displayName || `Player ${index + 1}`;
}

function playerStatus(player) {
  if (player?.verified || player?.isVerified || player?.is_verified) return 'Verified';
  if (player?.admin || player?.isAdmin || player?.is_admin) return 'Admin';
  if (player?.developer || player?.isDeveloper || player?.is_developer) return 'Developer';
  if (player?.online === false) return 'Away';
  return 'Online';
}

function activityText(entry) {
  if (!entry) return 'Room activity updated.';
  if (typeof entry === 'string') return entry;
  return entry.message || entry.text || entry.label || entry.type || 'Room activity updated.';
}

function parseIc(value) {
  const number = Number(String(value || '').replace(/[^\d.]/g, ''));
  return Number.isFinite(number) ? number : 0;
}

function formatIc(value) {
  const number = parseIc(value);
  return number > 0 ? `${Math.round(number).toLocaleString()} IC` : '0 IC';
}

function draftKey(roomId) {
  return `velktrade:room-draft:${roomId || 'new'}`;
}

export default function RoomPanel({ room, onCreateRoom, onJoinRoom }) {
  const [joinId, setJoinId] = useState('');
  const [copied, setCopied] = useState(false);
  const [summaryCopied, setSummaryCopied] = useState(false);
  const [draftIc, setDraftIc] = useState('');
  const [offerLocked, setOfferLocked] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [localActivity, setLocalActivity] = useState([]);
  const [offerItems, setOfferItems] = useState([]);
  const [draftSavedAt, setDraftSavedAt] = useState('');
  const activeRoomId = room?.roomId || room?.id || '';
  const activeRoomUrl = useMemo(() => roomUrl(activeRoomId), [activeRoomId]);
  const participants = Array.isArray(room?.players) ? room.players : Array.isArray(room?.users) ? room.users : [];
  const activity = Array.isArray(room?.activity) ? room.activity : Array.isArray(room?.events) ? room.events : [];
  const visibleActivity = [...activity, ...localActivity];
  const draftIcValue = parseIc(draftIc);
  const tradeState = confirmed ? 'Confirmed in-game' : accepted ? 'Accepted locally' : offerLocked ? 'Locked for review' : draftIcValue > 0 || offerItems.length > 0 ? 'Draft with offer' : 'Empty draft';

  useEffect(() => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(draftKey(activeRoomId)) || '{}');
      if (typeof saved.draftIc === 'string') setDraftIc(saved.draftIc);
      if (Array.isArray(saved.offerItems)) setOfferItems(saved.offerItems);
      if (typeof saved.offerLocked === 'boolean') setOfferLocked(saved.offerLocked);
      if (typeof saved.accepted === 'boolean') setAccepted(saved.accepted);
      if (typeof saved.confirmed === 'boolean') setConfirmed(saved.confirmed);
      if (typeof saved.savedAt === 'string') setDraftSavedAt(saved.savedAt);
    } catch {}
  }, [activeRoomId]);

  useEffect(() => {
    try {
      const savedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      window.localStorage.setItem(draftKey(activeRoomId), JSON.stringify({ draftIc, offerItems, offerLocked, accepted, confirmed, savedAt }));
      setDraftSavedAt(savedAt);
    } catch {}
  }, [activeRoomId, draftIc, offerItems, offerLocked, accepted, confirmed]);

  function addLocalActivity(message) {
    setLocalActivity(items => [...items.slice(-5), { id: `${Date.now()}-${items.length}`, message }]);
  }

  function addPlaceholderItem() {
    const nextNumber = offerItems.length + 1;
    const nextItem = { id: `placeholder-${Date.now()}`, title: `Manual offer item ${nextNumber}` };
    setOfferItems(items => [...items, nextItem]);
    addLocalActivity(`${nextItem.title} added to local offer.`);
  }

  function removeOfferItem(itemId) {
    const item = offerItems.find(entry => entry.id === itemId);
    setOfferItems(items => items.filter(entry => entry.id !== itemId));
    addLocalActivity(`${item?.title || 'Item'} removed from local offer.`);
  }

  async function copyRoom() {
    if (!activeRoomUrl) return;
    try {
      await navigator.clipboard.writeText(activeRoomUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      window.prompt('Copy room link:', activeRoomUrl);
    }
  }

  async function copySummary() {
    if (!activeRoomId) return;
    const itemLines = offerItems.length ? offerItems.map(item => `- ${item.title}`).join('\n') : '- No local items added yet';
    const summary = `VelkTrade Room ${activeRoomId}\n${activeRoomUrl}\n\nYour IC draft: ${formatIc(draftIc)}\nYour items (${offerItems.length}):\n${itemLines}\nTrade state: ${tradeState}\nParticipants: ${participants.length || 1}/2\nDraft saved: ${draftSavedAt || 'not yet'}\n\nUse this room to review items, IC, offer locks, and in-game confirmation.`;
    try {
      await navigator.clipboard.writeText(summary);
      setSummaryCopied(true);
      window.setTimeout(() => setSummaryCopied(false), 1400);
      addLocalActivity('Trade summary copied.');
    } catch {
      window.prompt('Copy room summary:', summary);
    }
  }

  function submitJoin(event) {
    event.preventDefault();
    const cleanId = joinId.trim();
    if (!cleanId) return;
    onJoinRoom(cleanId);
    setJoinId('');
  }

  function resetDraft() {
    setDraftIc('');
    setOfferItems([]);
    setOfferLocked(false);
    setAccepted(false);
    setConfirmed(false);
    setDraftSavedAt('');
    try { window.localStorage.removeItem(draftKey(activeRoomId)); } catch {}
    addLocalActivity('Draft reset locally.');
  }

  function toggleLock() {
    setOfferLocked(value => {
      addLocalActivity(value ? 'Offer unlocked locally.' : 'Offer locked locally.');
      return !value;
    });
  }

  function acceptOffer() {
    setOfferLocked(true);
    setAccepted(true);
    addLocalActivity('Offer accepted locally.');
  }

  function confirmTrade() {
    setConfirmed(true);
    addLocalActivity('Trade marked confirmed in-game locally.');
  }

  return (
    <section className="card room-panel vt-room-panel-modern">
      <div className="vt-room-hero">
        <p className="dashboard-kicker">Live Trade Room</p>
        <h2>{activeRoomId ? `Room ${activeRoomId}` : 'Create or join a 1v1 trading room'}</h2>
        <p className="muted">
          {activeRoomId
            ? 'Share this room link, build offers, review both sides, then confirm the trade in-game.'
            : 'Start a live trade room for real-time item offers, IC negotiation, and confirmation tracking.'}
        </p>
        {draftSavedAt && <p className="vt-room-saved-note">Draft saved locally at {draftSavedAt}</p>}
      </div>

      <div className="vt-room-status-grid">
        <span><strong>{activeRoomId ? 'Active' : 'Ready'}</strong><em>Status</em></span>
        <span><strong>{participants.length || 1}/2</strong><em>Participants</em></span>
        <span><strong>{confirmed ? 'Confirmed' : accepted ? 'Accepted' : offerLocked ? 'Locked' : 'Offer Lock'}</strong><em>Trade flow</em></span>
      </div>

      {activeRoomId && (
        <div className="vt-room-share-box">
          <div>
            <span>Shareable room link</span>
            <code>{activeRoomUrl}</code>
          </div>
          <div className="vt-room-share-actions">
            <button type="button" className="ghost" onClick={copyRoom}>{copied ? 'Copied' : 'Copy Link'}</button>
            <button type="button" className="ghost" onClick={copySummary}>{summaryCopied ? 'Copied' : 'Copy Summary'}</button>
          </div>
        </div>
      )}

      <div className="vt-room-participants">
        {(participants.length ? participants.slice(0, 2) : [{ username: 'You' }, { username: 'Waiting for player', online: false }]).map((player, index) => (
          <article className="vt-room-player-card" key={player?.id || playerName(player, index)}>
            <div className="vt-room-player-avatar">{playerName(player, index).slice(0, 1).toUpperCase()}</div>
            <div>
              <strong>{playerName(player, index)}</strong>
              <span>{playerStatus(player)}</span>
            </div>
          </article>
        ))}
      </div>

      <div className="vt-room-offer-board">
        <article className="vt-room-offer-side">
          <header><strong>Your Offer</strong><span>{confirmed ? 'Confirmed' : accepted ? 'Accepted' : offerLocked ? 'Locked' : draftIcValue > 0 || offerItems.length > 0 ? 'Has Offer' : 'Draft'}</span></header>
          <label className="vt-room-ic-input"><span>IC Amount</span><input value={draftIc} onChange={event => setDraftIc(event.target.value)} placeholder="0 IC" inputMode="numeric" disabled={offerLocked} /></label>
          {offerItems.length > 0 ? <div className="vt-room-offer-items">{offerItems.map(item => <span key={item.id}>{item.title}<button type="button" onClick={() => removeOfferItem(item.id)} disabled={offerLocked}>×</button></span>)}</div> : <div className="vt-room-offer-empty">Add items from inventory or include IC.</div>}
          <button type="button" className="ghost vt-room-add-placeholder" onClick={addPlaceholderItem} disabled={offerLocked}>Add Manual Item</button>
          {offerLocked && <p className="vt-room-lock-note">Unlock the offer before editing IC or removing items.</p>}
        </article>
        <article className="vt-room-offer-side">
          <header><strong>Their Offer</strong><span>Waiting</span></header>
          <div className="vt-room-ic-preview"><span>IC Amount</span><strong>Pending</strong></div>
          <div className="vt-room-offer-empty">Their items and IC will appear here.</div>
        </article>
      </div>

      <div className="vt-room-offer-actions">
        <button type="button" onClick={toggleLock} disabled={accepted || confirmed}>{offerLocked ? 'Unlock Offer' : 'Lock Offer'}</button>
        <button type="button" onClick={acceptOffer} disabled={!offerLocked || accepted}>Accept Offer</button>
        <button type="button" onClick={confirmTrade} disabled={!accepted || confirmed}>Confirm In-Game</button>
        <button type="button" className="ghost" onClick={resetDraft}>Reset Draft</button>
      </div>

      <div className="vt-room-value-summary">
        <span><strong>{formatIc(draftIc)}</strong><em>Your visible IC draft</em></span>
        <span><strong>{offerItems.length}</strong><em>Your item count</em></span>
        <span><strong>Pending</strong><em>Their visible offer</em></span>
        <span><strong>{tradeState}</strong><em>Offer warning</em></span>
      </div>

      <div className="vt-room-checklist">
        <span><strong>1</strong><em>Add items or IC to the offer.</em></span>
        <span><strong>2</strong><em>Both players review and accept.</em></span>
        <span><strong>3</strong><em>Confirm the trade in-game.</em></span>
      </div>

      <div className="vt-room-activity-feed">
        <h3>Room Activity</h3>
        {(visibleActivity.length ? visibleActivity.slice(-4) : ['Room created or ready.', 'Waiting for offer changes.', 'Acceptance and confirmation events will appear here.']).map((entry, index) => (
          <span key={entry?.id || index}>{activityText(entry)}</span>
        ))}
      </div>

      <div className="vt-room-actions">
        <button type="button" onClick={onCreateRoom}>{activeRoomId ? 'Create New Room' : 'Create Room'}</button>
        <form className="vt-room-join-form" onSubmit={submitJoin}>
          <input value={joinId} onChange={event => setJoinId(event.target.value)} placeholder="Enter room ID" />
          <button type="submit">Join Room</button>
        </form>
      </div>
    </section>
  );
}
