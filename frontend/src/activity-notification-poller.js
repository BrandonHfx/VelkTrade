import { API_URL, getToken } from './api';
import { velkToast } from './velktrade-feature-foundation.js';

const STATE_KEY = 'velktrade:activity-notification-state:v2';
const FEED_KEY = 'velktrade:activity-center-feed:v1';
const READ_KEY = 'velktrade:activity-center-read:v1';
const WATCHLIST_KEYS = ['velktrade:bazaar-watchlist:v1', 'velktrade:watchlist:v1', 'velktrade:watchlists:v1'];
const POLL_MS = 25000;
const MAX_SEEN = 300;
const MAX_FEED = 160;
const MAX_READ = 600;

function readJson(key, fallback) { try { return JSON.parse(window.localStorage.getItem(key) || ''); } catch { return fallback; } }
function writeJson(key, value) { try { window.localStorage.setItem(key, JSON.stringify(value)); } catch {} }
function readState() { const parsed = readJson(STATE_KEY, {}); return { initialized: Boolean(parsed.initialized), seen: Array.isArray(parsed.seen) ? parsed.seen.slice(0, MAX_SEEN) : [] }; }
function writeState(state) { writeJson(STATE_KEY, { initialized: Boolean(state.initialized), seen: state.seen.slice(0, MAX_SEEN) }); }
function readReadIds() { const value = readJson(READ_KEY, []); return new Set((Array.isArray(value) ? value : []).map(String)); }
function writeReadIds(ids) { writeJson(READ_KEY, [...ids].slice(0, MAX_READ)); window.dispatchEvent(new CustomEvent('velktrade:activity-center-read-updated', { detail: { ids: [...ids].slice(0, MAX_READ) } })); }
function markActivityRead(id) { if (!id) return; const ids = readReadIds(); ids.add(String(id)); writeReadIds(ids); }
function readFeed() { const feed = readJson(FEED_KEY, []); return Array.isArray(feed) ? feed.slice(0, MAX_FEED) : []; }
function applyReadState(item, readIds = readReadIds()) { const id = String(item?.id || item?.key || ''); const read = Boolean(item?.read || item?.seen || item?.isRead || readIds.has(id)); return { ...item, read, seen: read, isRead: read }; }
function writeFeed(feed) { const readIds = readReadIds(); const normalized = feed.slice(0, MAX_FEED).map(item => applyReadState(item, readIds)); writeJson(FEED_KEY, normalized); window.dispatchEvent(new CustomEvent('velktrade:activity-center-feed-updated', { detail: { notifications: normalized } })); }
function stable(value) { if (value === undefined || value === null) return ''; if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value); try { return JSON.stringify(value); } catch { return ''; } }
function txt(value, fallback = '') { const out = stable(value).replace(/^"|"$/g, '').trim(); return out || fallback; }
function num(value, fallback = 0) { const parsed = Number(String(value ?? '').replace(/[^\d.]/g, '')); return Number.isFinite(parsed) ? parsed : fallback; }
function money(value) { const parsed = num(value, 0); return parsed > 0 ? `${parsed.toLocaleString()} IC` : txt(value, 'IC offer'); }
function keyOf(prefix, value, fallback = '') { return `${prefix}:${txt(value?.id ?? value?.offerId ?? value?.tradeId ?? value?.auctionId ?? value?.roomId ?? value?.code ?? fallback)}`; }
function isEndedAuctionStatus(status) { return ['completed', 'bought_out', 'no_winner', 'ended'].includes(txt(status).toLowerCase()); }
function arrays(value, keys) { if (!value) return []; if (Array.isArray(value)) return value; for (const key of keys) if (Array.isArray(value[key])) return value[key]; return []; }

async function request(path) {
  const token = getToken();
  if (!token) throw new Error('Not logged in');
  const response = await fetch(`${API_URL}${path}`, { credentials: 'include', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) return {};
  return response.json().catch(() => ({}));
}
async function firstGood(paths) { for (const path of paths) { try { return await request(path); } catch {} } return null; }

function readWatchlistTerms() {
  const terms = new Set();
  for (const key of WATCHLIST_KEYS) {
    const data = readJson(key, null);
    const entries = Array.isArray(data) ? data : Array.isArray(data?.terms) ? data.terms : Array.isArray(data?.watchlists) ? data.watchlists : Array.isArray(data?.items) ? data.items : [];
    for (const entry of entries) {
      if (typeof entry === 'string') terms.add(entry.toLowerCase().trim());
      else if (entry?.enabled !== false) {
        [entry.name, entry.term, entry.query, entry.title, ...(Array.isArray(entry.items) ? entry.items : []), ...(Array.isArray(entry.terms) ? entry.terms : [])]
          .map(value => txt(value).toLowerCase().trim()).filter(Boolean).forEach(value => terms.add(value));
      }
    }
  }
  return [...terms].filter(term => term.length >= 2);
}
function matchesWatchlist(item, terms) { if (!terms.length) return false; const haystack = [item.title, item.itemTitle, item.item_title, item.name, item.price, item.ownerUsername, item.sellerUsername].map(value => txt(value).toLowerCase()).join(' '); return terms.some(term => haystack.includes(term)); }

function normalizeBuyOffers(data) { return arrays(data, ['offers', 'buyOffers', 'inbox', 'items', 'requests']).map(offer => { const title = txt(offer.title ?? offer.itemTitle ?? offer.item_title ?? offer.item?.title, 'an item'); const buyer = txt(offer.buyerUsername ?? offer.buyer_username ?? offer.requesterUsername ?? offer.requester_username ?? offer.fromUsername ?? offer.username, 'A player'); const price = money(offer.offeredIc ?? offer.offered_ic ?? offer.offerIc ?? offer.offer_ic ?? offer.amount ?? offer.price); return { id: keyOf('buy-offer', offer, `${buyer}:${title}:${price}`), type: 'buy_offer', title: 'New buy offer', message: `${buyer} offered ${price} for ${title}.`, createdAt: offer.createdAt || offer.created_at || new Date().toISOString(), read: false, action: offer.tradeId ? { kind: 'trade', id: offer.tradeId } : null, toast: true, variant: 'success' }; }); }
function normalizeTrades(data) { return arrays(data, ['trades', 'offers', 'requests', 'items']).filter(trade => { const status = txt(trade.status).toLowerCase(); return !status || ['pending', 'incoming', 'countered', 'accepted'].includes(status); }).map(trade => { const from = txt(trade.fromUsername ?? trade.from_username ?? trade.senderUsername ?? trade.sender_username ?? trade.username, 'A player'); const status = txt(trade.status, 'pending'); return { id: keyOf('trade', trade, `${from}:${status}:${trade.createdAt || trade.created_at || ''}`), type: status.toLowerCase() === 'countered' ? 'counter_offer' : 'trade', title: status.toLowerCase() === 'countered' ? 'Trade counter received' : 'Trade request activity', message: `${from} has a ${status} trade request for you.`, createdAt: trade.createdAt || trade.created_at || new Date().toISOString(), read: false, action: trade.id ? { kind: 'trade', id: trade.id } : null, toast: true, variant: 'info' }; }); }
function normalizeInvites(data) { return arrays(data, ['invites', 'invitations', 'roomInvites', 'rooms']).filter(invite => { const status = txt(invite.status).toLowerCase(); return !status || ['pending', 'active', 'open'].includes(status); }).map(invite => { const from = txt(invite.fromUsername ?? invite.from_username ?? invite.inviterUsername ?? invite.inviter_username ?? invite.username, 'A player'); const code = txt(invite.roomCode ?? invite.room_code ?? invite.code ?? invite.roomId ?? invite.room_id, 'a room'); return { id: keyOf('invite', invite, `${from}:${code}`), type: 'room_invite', title: 'Room invitation', message: `${from} invited you to room ${code}.`, createdAt: invite.createdAt || invite.created_at || new Date().toISOString(), read: false, roomId: invite.roomId || invite.room_id || code, action: { kind: 'room', id: invite.roomId || invite.room_id || code }, toast: true, variant: 'info' }; }); }
function normalizeAuctions(data) { return arrays(data, ['auctions']).filter(auction => isEndedAuctionStatus(auction.status) || auction.viewerIsSeller || auction.viewerIsWinner || auction.viewerWasOutbid).map(auction => { const title = txt(auction.title, 'an auction item'); const amount = money(auction.currentBid ?? auction.current_bid ?? auction.winningBid ?? auction.winning_bid); const ended = isEndedAuctionStatus(auction.status); const outbid = auction.viewerWasOutbid || auction.outbid; return { id: `auction:${auction.id}:${auction.status}:${auction.winnerId || auction.winner_id || ''}:${auction.currentBid || auction.current_bid || ''}`, type: outbid ? 'auction_outbid' : 'auction', title: outbid ? 'You were outbid' : ended && auction.viewerIsWinner ? 'Auction won' : auction.viewerIsSeller ? 'Your auction activity' : 'Auction activity', message: outbid ? `You were outbid on ${title}. Current bid: ${amount}.` : ended ? `${title} ended. Final bid: ${amount}.` : `${title} has auction activity. Current bid: ${amount}.`, createdAt: auction.updatedAt || auction.updated_at || auction.createdAt || auction.created_at || new Date().toISOString(), read: false, action: auction.id ? { kind: 'auction', id: auction.id } : null, toast: true, variant: outbid ? 'warning' : ended ? 'success' : 'info' }; }); }
function normalizeWatchlistedBazaar(data, terms) { return arrays(data, ['items', 'listings', 'bazaarItems']).filter(item => matchesWatchlist(item, terms)).map(item => { const title = txt(item.title ?? item.itemTitle ?? item.item_title, 'an item'); const seller = txt(item.ownerUsername ?? item.owner_username ?? item.sellerUsername ?? item.seller_username, 'A player'); const price = txt(item.price) ? ` for ${txt(item.price)}` : ''; return { id: keyOf('watchlisted-bazaar', item, `${seller}:${title}:${item.price || ''}`), type: 'watchlist_match', title: 'Watchlist match listed', message: `${seller} listed ${title}${price}.`, createdAt: item.listedAt || item.createdAt || item.created_at || new Date().toISOString(), read: false, action: item.id ? { kind: 'bazaar-item', id: item.id } : null, toast: true, variant: 'info' }; }); }

async function collectActivities() {
  const [buyOffers, trades, invites, recentAuctions, activeAuctions, bazaar] = await Promise.all([
    firstGood(['/api/buy-offers/inbox', '/api/me/buy-offers', '/api/trades/buy-offers/inbox']),
    firstGood(['/api/trades/inbox', '/api/trades', '/api/offers/inbox']),
    firstGood(['/api/room-invites', '/api/invitations', '/api/rooms/invites', '/api/me/invitations']),
    firstGood(['/api/bazaar/auctions?status=recent']),
    firstGood(['/api/bazaar/auctions?status=active']),
    firstGood(['/api/bazaar?sort=newest'])
  ]);
  const terms = readWatchlistTerms();
  return [...normalizeBuyOffers(buyOffers), ...normalizeTrades(trades), ...normalizeInvites(invites), ...normalizeAuctions(recentAuctions), ...normalizeAuctions(activeAuctions), ...normalizeWatchlistedBazaar(bazaar, terms)];
}

function mergeFeed(fresh, existing = readFeed()) {
  const map = new Map();
  const readIds = readReadIds();
  for (const item of [...fresh, ...existing]) {
    const id = item.id || item.key;
    if (!id || map.has(id)) continue;
    map.set(id, applyReadState({ ...item, id }, readIds));
  }
  return [...map.values()].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)).slice(0, MAX_FEED);
}
function pushNotification(activity) { if (activity.toast) velkToast(activity.message, activity.variant || 'info', 6500); window.dispatchEvent(new CustomEvent('velktrade:activity-notification', { detail: activity })); try { if (window.Notification && Notification.permission === 'granted' && document.visibilityState !== 'visible') new Notification(activity.title || 'VelkTrade', { body: activity.message, tag: activity.id }); } catch {} }

async function poll() {
  if (typeof window === 'undefined' || !getToken()) return;
  const state = readState();
  const seen = new Set(state.seen);
  let activities = [];
  try { activities = await collectActivities(); } catch { return; }
  const unique = [];
  const keys = new Set();
  for (const item of activities) { const id = item.id || item.key; if (!id || keys.has(id)) continue; keys.add(id); unique.push({ ...item, id }); }
  const nextFeed = mergeFeed(unique);
  writeFeed(nextFeed);
  if (!state.initialized) { writeState({ initialized: true, seen: unique.map(item => item.id).slice(0, MAX_SEEN) }); return; }
  const readIds = readReadIds();
  const fresh = unique.filter(item => !seen.has(item.id) && !readIds.has(String(item.id)));
  fresh.slice(0, 6).forEach(pushNotification);
  writeState({ initialized: true, seen: [...fresh.map(item => item.id), ...state.seen].slice(0, MAX_SEEN) });
}

function installActivityNotifications() {
  if (typeof window === 'undefined' || window.__VELKTRADE_ACTIVITY_NOTIFICATIONS__) return;
  window.__VELKTRADE_ACTIVITY_NOTIFICATIONS__ = true;
  window.velkTradeMarkActivityRead = markActivityRead;
  window.addEventListener('velktrade:auction-changed', () => window.setTimeout(poll, 900));
  window.addEventListener('velktrade:item-removed', () => window.setTimeout(poll, 900));
  window.addEventListener('velktrade:bazaar-watchlist-changed', () => window.setTimeout(poll, 500));
  window.addEventListener('velktrade:activity-center-mark-read', event => { markActivityRead(event.detail?.id || event.detail); writeFeed(mergeFeed(readFeed())); });
  window.addEventListener('focus', () => window.setTimeout(poll, 1200));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') window.setTimeout(poll, 1200); });
  window.setInterval(poll, POLL_MS);
  window.setTimeout(poll, 1200);
  window.setTimeout(poll, 8000);
}

installActivityNotifications();
