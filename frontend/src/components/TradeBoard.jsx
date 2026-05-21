import { useEffect, useState } from 'react';
import { useDraggable, useDroppable } from '@dnd-kit/core';
import { asArray } from '../utils/array.js';
import { normalizeIcInput } from '../utils/format.js';

function offerCount(items, icAmount) {
  return asArray(items).length + (icAmount ? 1 : 0);
}

function tradeFlowLabel(myAccepted, theirAccepted, myConfirmed, theirConfirmed) {
  if (myConfirmed && theirConfirmed) return 'Both confirmed';
  if (myAccepted && theirAccepted) return 'Both accepted';
  if (myAccepted || theirAccepted) return 'One accepted';
  return 'Editing';
}

function OfferedItem({ item, onDoubleClick }) {
  if (!item) return null;
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `offer-item-${item.id}`,
    data: { itemId: item.id, source: 'offer' }
  });
  const title = item.title || item.name || 'Item';
  return (
    <div ref={setNodeRef} className={`item-card ${isDragging ? 'is-dragging' : ''}`} onDoubleClick={() => onDoubleClick?.(item.id)} {...attributes} {...listeners}>
      <img src={item.image || ''} alt={title} draggable="false" />
      <span>{title}</span>
      {item.price && <strong className="item-price">{item.price}</strong>}
      <div className="item-full-preview">
        <img src={item.image || ''} alt={title} />
        <strong>{title}</strong>
        {item.price && <em>{item.price}</em>}
      </div>
    </div>
  );
}

function IcInputPanel({ currentAmount, onSubmit = () => {}, onCancel = () => {} }) {
  const [amount, setAmount] = useState('');
  useEffect(() => { setAmount(String(currentAmount || '').replace(/\s*IC$/i, '')); }, [currentAmount]);
  function submit(event) {
    event.preventDefault();
    const normalized = normalizeIcInput(amount);
    if (!normalized) return;
    onSubmit(normalized);
  }
  return (
    <form className="ic-input-panel" onSubmit={submit}>
      <div><label htmlFor="live-ic-amount">IC Amount</label><p className="muted">Enter the amount of IC to include in your offer.</p></div>
      <div className="ic-input-row"><input id="live-ic-amount" value={amount} onChange={event => setAmount(event.target.value)} placeholder="1,000" autoFocus /><span className="ic-suffix">IC</span></div>
      <div className="inline-controls"><button type="submit">Add IC</button><button type="button" className="ghost" onClick={onCancel}>Cancel</button></div>
    </form>
  );
}

function OfferZone({ id, title, items = [], icAmount, accepted, confirmed, isMine, onDoubleClickOfferItem, onRemoveIc }) {
  const safeItems = asArray(items);
  const { setNodeRef, isOver } = useDroppable({ id, data: { zone: id } });
  return (
    <section className="card vt-live-offer-zone">
      <div className="panel-title-row"><h2>{title}</h2><span className={`status-pill ${confirmed ? 'status-completed' : accepted ? 'status-accepted' : 'status-pending'}`}>{confirmed ? 'Confirmed' : accepted ? 'Accepted' : 'Editing'}</span></div>
      <div ref={setNodeRef} className={`item-grid drop-zone trade-zone ${isOver ? 'drop-zone-active' : ''}`}>
        {!icAmount && safeItems.length === 0 && <p className="muted">No items here.</p>}
        {icAmount && <div className="item-card ic-offer-card"><div className="ic-token">IC</div><span>{icAmount}</span>{isMine && <button type="button" className="mini-danger" onClick={event => { event.preventDefault(); event.stopPropagation(); onRemoveIc?.(); }}>Remove IC</button>}</div>}
        {safeItems.map(item => <OfferedItem key={item?.id || item?.title || item?.name} item={item} onDoubleClick={isMine ? onDoubleClickOfferItem : undefined} />)}
      </div>
    </section>
  );
}

export default function TradeBoard({
  myOfferItems = [],
  theirOfferItems = [],
  myIcOffer = '',
  theirIcOffer = '',
  myAccepted,
  theirAccepted,
  myConfirmed,
  theirConfirmed,
  canAccept,
  canConfirm,
  onAccept,
  onConfirm,
  onDoubleClickOfferItem,
  onOfferIc = () => {},
  onRemoveIc
}) {
  const [showIcInput, setShowIcInput] = useState(false);
  const safeMyOfferItems = asArray(myOfferItems);
  const safeTheirOfferItems = asArray(theirOfferItems);
  const myOfferCount = offerCount(safeMyOfferItems, myIcOffer);
  const theirOfferCount = offerCount(safeTheirOfferItems, theirIcOffer);
  const flowLabel = tradeFlowLabel(myAccepted, theirAccepted, myConfirmed, theirConfirmed);
  function submitIc(amount) { onOfferIc(amount); setShowIcInput(false); }
  return (
    <section className="trade-board vt-live-trade-board">
      <div className="trade-actions card"><div><p className="dashboard-kicker">Synced Trade Room</p><h2>Live Trade</h2><p className="muted">Drag items into your offer, double-click to remove them, or add IC. This board is synced through the room system.</p><div className="vt-live-trade-chip-row"><span>{flowLabel}</span><span>{myOfferCount} your side</span><span>{theirOfferCount} their side</span></div></div><div className="inline-controls"><button type="button" onClick={() => setShowIcInput(open => !open)}>{showIcInput ? 'Close IC' : 'Offer IC'}</button><button onClick={onAccept} disabled={!canAccept || myAccepted}>Accept</button><button onClick={onConfirm} disabled={!canConfirm || myConfirmed}>Confirm</button></div></div>
      <div className="vt-live-trade-summary-grid"><span><strong>{myOfferCount}</strong><em>Your offer entries</em></span><span><strong>{theirOfferCount}</strong><em>Their offer entries</em></span><span><strong>{myAccepted ? 'Accepted' : 'Editing'}</strong><em>Your status</em></span><span><strong>{flowLabel}</strong><em>Room flow</em></span></div>
      {showIcInput && <IcInputPanel currentAmount={myIcOffer} onSubmit={submitIc} onCancel={() => setShowIcInput(false)} />}
      <section className="grid two"><OfferZone id="my-offer-drop" title="Your Offer" items={safeMyOfferItems} icAmount={myIcOffer} accepted={myAccepted} confirmed={myConfirmed} isMine onDoubleClickOfferItem={onDoubleClickOfferItem} onRemoveIc={onRemoveIc} /><OfferZone id="their-offer-drop" title="Their Offer" items={safeTheirOfferItems} icAmount={theirIcOffer} accepted={theirAccepted} confirmed={theirConfirmed} /></section>
    </section>
  );
}
