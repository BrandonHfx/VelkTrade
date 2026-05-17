import { useEffect, useMemo, useState } from 'react';
import { DndContext, DragOverlay, pointerWithin, rectIntersection, useDraggable, useDroppable } from '@dnd-kit/core';
import { api } from '../api';
import { velkToast } from '../velktrade-feature-foundation.js';

function normalizeIcInput(value) {
  const raw = String(value || '').trim().replace(/^\$\s*/, '');
  if (!raw) return '';
  const withoutIc = raw.replace(/\bic\b/ig, '').trim();
  if (/^\d+(\.\d+)?$/.test(withoutIc.replace(/,/g, ''))) {
    const [whole, decimal] = withoutIc.replace(/,/g, '').split('.');
    const withCommas = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return `${decimal !== undefined ? `${withCommas}.${decimal}` : withCommas} IC`;
  }
  if (/^\d+(\.\d+)?\s*[kmb]$/i.test(withoutIc)) return `${withoutIc} IC`;
  if (/\bic\b/i.test(raw)) return raw.replace(/\bic\b/i, 'IC');
  return `${raw} IC`;
}
function tradeCollisionDetection(args) { const pointer = pointerWithin(args); return pointer.length ? pointer : rectIntersection(args); }
function itemTitle(item) { return String(item?.title || item?.name || 'item'); }
function itemPrice(item) { return String(item?.price || item?.itemPrice || '').trim(); }
function normalizeIds(ids) { return Array.from(new Set((ids || []).map(Number))).filter(Number.isFinite); }

function IcEditor({ label, value, onSave, onClear }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  useEffect(() => { setDraft(String(value || '').replace(/\s*IC$/i, '')); }, [value]);
  function submit(event) { event.preventDefault(); const normalized = normalizeIcInput(draft); if (!normalized) return; onSave(normalized); setOpen(false); }
  if (!open) return <div className="inline-controls ic-editor-closed"><button type="button" className="ghost" onClick={() => setOpen(true)}>{value ? `Edit ${label}` : `Add ${label}`}</button>{value && <button type="button" className="mini-danger" onClick={onClear}>Remove IC</button>}</div>;
  return <form className="ic-input-panel compact" onSubmit={submit}><label>{label}</label><div className="ic-input-row"><input value={draft} onChange={event => setDraft(event.target.value)} placeholder="1,000" autoFocus /><span className="ic-suffix">IC</span></div><div className="inline-controls"><button type="submit">Save IC</button><button type="button" className="ghost" onClick={() => setOpen(false)}>Cancel</button></div></form>;
}

function TradeItem({ item, dragPrefix, onDoubleClick }) {
  const dragId = `${dragPrefix}-${item.id}`;
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: dragId });
  const title = itemTitle(item);
  const price = itemPrice(item);
  return <div ref={setNodeRef} className={`item-card trade-item vt-trade-draggable-item offline-trade-item ${isDragging ? 'is-dragging' : ''}`} data-trade-context="true" data-no-item-popup="true" data-item-id={item.id || ''} data-id={item.id || ''} data-title={title} data-price={price} data-vt-price={price} {...listeners} {...attributes} onClick={event => event.stopPropagation()} onDoubleClick={event => { event.preventDefault(); event.stopPropagation(); onDoubleClick?.(event); }}><img src={item.image} alt={title} draggable="false" /><span className="item-title">{title}</span>{price && <strong className="item-price">{price}</strong>}</div>;
}

function OfflinePanel({ id, title, subtitle, items, icAmount, children, emptyText, dragPrefix, mode = 'inventory', onDoubleClickItem, onAddIc, onRemoveIc }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return <section className={`offline-trade-quadrant card ${mode} ${isOver ? 'is-over' : ''}`} data-trade-context="true"><div className="offline-trade-quadrant-head"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{mode === 'offer' && <IcEditor label="IC" value={icAmount} onSave={onAddIc} onClear={onRemoveIc} />}</div><div ref={setNodeRef} className="offline-trade-drop-zone item-grid drop-zone trade-zone" data-trade-context="true">{children}{mode === 'offer' && icAmount && <div className="item-card ic-offer-card" data-no-item-popup="true"><div className="ic-token">IC</div><span>{icAmount}</span></div>}{items.length === 0 && !icAmount && <p className="muted">{emptyText || 'No items.'}</p>}{items.map(item => <TradeItem key={item.id} item={item} dragPrefix={dragPrefix} onDoubleClick={() => onDoubleClickItem(item.id, item)} />)}</div></section>;
}

function extractIcFromTrade(trade, userId) {
  const metaMessage = (trade?.chatHistory || []).find(message => message.type === 'trade-meta');
  if (!metaMessage?.message) return '';
  try { const meta = JSON.parse(metaMessage.message); return meta.icOffers?.[userId] || ''; } catch { return ''; }
}

export default function TradeOfferPanel({ currentUser, inventory = [], counterTrade, initialTargetUsername = '', targetUsername: propTargetUsername = '', onClose, onCancel, onCreated }) {
  const closePanel = onClose || onCancel || (() => {});
  const [targetUsername, setTargetUsername] = useState(initialTargetUsername || propTargetUsername || '');
  const [targetInventory, setTargetInventory] = useState([]);
  const [offerIds, setOfferIds] = useState([]);
  const [requestIds, setRequestIds] = useState([]);
  const [offerIc, setOfferIc] = useState('');
  const [requestIc, setRequestIc] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loadingTarget, setLoadingTarget] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [activeDragItem, setActiveDragItem] = useState(null);
  const offerItems = useMemo(() => inventory.filter(item => offerIds.includes(Number(item.id))), [inventory, offerIds]);
  const visibleOwnItems = useMemo(() => inventory.filter(item => !offerIds.includes(Number(item.id))), [inventory, offerIds]);
  const requestedItems = useMemo(() => targetInventory.filter(item => requestIds.includes(Number(item.id))), [targetInventory, requestIds]);
  const visibleTargetItems = useMemo(() => targetInventory.filter(item => !requestIds.includes(Number(item.id))), [targetInventory, requestIds]);

  useEffect(() => {
    if (!counterTrade || !currentUser) return;
    const currentUserIsOriginalSender = Number(counterTrade.fromUser) === Number(currentUser.id);
    const otherUsername = currentUserIsOriginalSender ? counterTrade.toUsername : counterTrade.fromUsername;
    const currentUserId = currentUser.id;
    const otherUserId = currentUserIsOriginalSender ? counterTrade.toUser : counterTrade.fromUser;
    setTargetUsername(otherUsername || '');
    setMessage(`Counter offer for trade #${counterTrade.id}`);
    if (currentUserIsOriginalSender) { setOfferIds(normalizeIds(counterTrade.fromItems)); setRequestIds(normalizeIds(counterTrade.toItems)); setTargetInventory(counterTrade.toItemDetails || []); }
    else { setOfferIds(normalizeIds(counterTrade.toItems)); setRequestIds(normalizeIds(counterTrade.fromItems)); setTargetInventory(counterTrade.fromItemDetails || []); }
    setOfferIc(extractIcFromTrade(counterTrade, currentUserId));
    setRequestIc(extractIcFromTrade(counterTrade, otherUserId));
  }, [counterTrade, currentUser]);

  useEffect(() => { const next = initialTargetUsername || propTargetUsername; if (next && !counterTrade) setTargetUsername(next); }, [initialTargetUsername, propTargetUsername, counterTrade]);
  useEffect(() => { if (targetUsername && !counterTrade) loadTargetInventory(targetUsername); }, [targetUsername, counterTrade]);

  async function loadTargetInventory(username = targetUsername) {
    const cleanUsername = String(username || '').trim();
    if (!cleanUsername) return;
    setLoadingTarget(true);
    try { const data = await api(`/api/inventory/${encodeURIComponent(cleanUsername)}`); if (!data.user) { setTargetInventory([]); setError('Player not found.'); return; } setError(''); setTargetInventory(data.items || []); }
    catch (err) { setTargetInventory([]); setError(err.message || 'Could not load player inventory.'); }
    finally { setLoadingTarget(false); }
  }

  function addOfferItem(itemId, item) { const id = Number(itemId); if (!offerIds.includes(id)) { setOfferIds([...offerIds, id]); velkToast(`Added ${itemTitle(item)}.`, 'success'); } }
  function removeOfferItem(itemId, item) { const id = Number(itemId); setOfferIds(offerIds.filter(existing => existing !== id)); if (item) velkToast(`Removed ${itemTitle(item)}.`, 'info'); }
  function addRequestItem(itemId, item) { const id = Number(itemId); if (!requestIds.includes(id)) { setRequestIds([...requestIds, id]); velkToast(`Added ${itemTitle(item)}.`, 'success'); } }
  function removeRequestItem(itemId, item) { const id = Number(itemId); setRequestIds(requestIds.filter(existing => existing !== id)); if (item) velkToast(`Removed ${itemTitle(item)}.`, 'info'); }

  function handleDragStart(event) { const id = String(event.active.id); const itemId = Number(id.replace(/^(own|their|selected)-/, '')); setActiveDragItem(inventory.find(item => Number(item.id) === itemId) || targetInventory.find(item => Number(item.id) === itemId) || null); }
  function handleDragEnd(event) { const { active, over } = event; setActiveDragItem(null); if (!over) return; const activeId = String(active.id); const itemId = Number(activeId.replace(/^(own|their|selected)-/, '')); const item = inventory.find(entry => Number(entry.id) === itemId) || targetInventory.find(entry => Number(entry.id) === itemId); if (over.id === 'offer-drop') addOfferItem(itemId, item); if (over.id === 'request-drop') addRequestItem(itemId, item); if (over.id === 'own-inventory-drop') removeOfferItem(itemId, item); if (over.id === 'their-inventory-drop') removeRequestItem(itemId, item); }

  async function submitOffer() {
    setError('');
    if (!targetUsername.trim()) { setError('Target username required.'); return; }
    if (!offerIds.length && !requestIds.length && !offerIc && !requestIc) { setError('Add at least one item or IC amount.'); return; }
    setSubmitting(true);
    try {
      if (counterTrade) await api(`/api/trades/${counterTrade.id}/counter`, { method: 'POST', body: JSON.stringify({ fromItems: offerIds, toItems: requestIds, fromIc: offerIc, toIc: requestIc, message }) });
      else await api('/api/trades/offers', { method: 'POST', body: JSON.stringify({ toUsername: targetUsername.trim(), fromItems: offerIds, toItems: requestIds, fromIc: offerIc, toIc: requestIc, message }) });
      velkToast(counterTrade ? 'Counter offer sent.' : 'Offline trade offer sent.', 'success');
      await onCreated?.();
      closePanel();
    } catch (err) { setError(err.message || 'Could not send offer.'); }
    finally { setSubmitting(false); }
  }

  return <DndContext collisionDetection={tradeCollisionDetection} onDragStart={handleDragStart} onDragEnd={handleDragEnd}><section className="offline-trade-shell" data-trade-context="true"><header className="offline-trade-header card"><div><p className="dashboard-kicker">Asynchronous Trade</p><h1>{counterTrade ? 'Counter Offer' : 'Offline Trade Offer'}</h1><p className="muted">Same trade layout as live rooms, without room codes or invites. Build the offer, add a message, and submit it for the other player to review later.</p></div><button className="ghost" onClick={closePanel}>Close</button></header>{error && <p className="error">{error}</p>}<section className="offline-trade-target card"><div><label>Target player</label><div className="inline-controls"><input value={targetUsername} onChange={event => setTargetUsername(event.target.value)} placeholder="Other player's username" disabled={Boolean(counterTrade)} /><button type="button" onClick={() => loadTargetInventory()} disabled={Boolean(counterTrade) || loadingTarget}>{loadingTarget ? 'Loading...' : 'Load Player'}</button></div></div><textarea className="trade-message-box" value={message} onChange={event => setMessage(event.target.value)} placeholder="Optional message..." maxLength={500} /></section><div className="offline-trade-quad-grid"><OfflinePanel id="own-inventory-drop" title="Your Inventory" subtitle="Double-click or drag into your offer." items={visibleOwnItems} dragPrefix="own" emptyText="No available items." onDoubleClickItem={addOfferItem} /><OfflinePanel id="offer-drop" title="Your Offer" subtitle="What you are sending." mode="offer" items={offerItems} icAmount={offerIc} dragPrefix="selected" emptyText="No offer selected." onDoubleClickItem={removeOfferItem} onAddIc={setOfferIc} onRemoveIc={() => setOfferIc('')} /><OfflinePanel id="their-inventory-drop" title={targetUsername ? `${targetUsername}'s Inventory` : 'Other Player Inventory'} subtitle="Load a player, then choose requested items." items={visibleTargetItems} dragPrefix="their" emptyText="Load a player to see items." onDoubleClickItem={addRequestItem} /><OfflinePanel id="request-drop" title="Requested Items" subtitle="What you want from them." mode="offer" items={requestedItems} icAmount={requestIc} dragPrefix="selected" emptyText="No request selected." onDoubleClickItem={removeRequestItem} onAddIc={setRequestIc} onRemoveIc={() => setRequestIc('')} /></div><footer className="offline-trade-actions card"><div><strong>{offerIds.length} offered item(s)</strong><span>{requestIds.length} requested item(s)</span></div><div className="inline-controls"><button onClick={submitOffer} disabled={submitting}>{submitting ? 'Sending...' : counterTrade ? 'Send Counter Offer' : 'Send Trade Offer'}</button><button className="ghost" onClick={closePanel}>Cancel</button></div></footer></section><DragOverlay dropAnimation={null}>{activeDragItem ? <div className="item-card drag-overlay" data-no-item-popup="true"><img src={activeDragItem.image} alt={activeDragItem.title} /><span>{activeDragItem.title}</span>{activeDragItem.price && <strong className="item-price">{activeDragItem.price}</strong>}</div> : null}</DragOverlay></DndContext>;
}
