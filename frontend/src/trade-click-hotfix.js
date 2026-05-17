import { velkToast } from './velktrade-feature-foundation.js';

function text(value) {
  return String(value || '').trim();
}

function itemTitle(card) {
  return text(card?.dataset?.title) ||
    text(card?.querySelector?.('.item-title')?.textContent) ||
    text(card?.querySelector?.('span')?.textContent) ||
    'item';
}

function itemId(card) {
  return text(card?.dataset?.itemId) || text(card?.dataset?.id);
}

function liveTradeActive() {
  return Boolean(document.querySelector('.trade-board,.vt-live-trade-board,.room-info-card'));
}

function cleanupMovedRoomInfo() {
  if (liveTradeActive()) return;
  document.querySelectorAll('.vt-live-room-topbar-meta,.vt-live-room-topbar-controls').forEach(node => node.remove());
  document.querySelectorAll('[data-vt-trade-add-card="true"]').forEach(card => {
    delete card.dataset.vtTradeAddCard;
    delete card.dataset.noItemPopup;
    card.removeAttribute('aria-label');
  });
}

function closestTradeInventoryPanel(card) {
  let node = card;
  while (node && node !== document.body) {
    if (node.classList?.contains('trade-offer-panel')) return null;

    const heading = text(node.querySelector?.('h2,h3,strong')?.textContent).toLowerCase();
    const className = text(node.className).toLowerCase();
    const isLiveTradePage = liveTradeActive();
    const isTradeSurface = isLiveTradePage || className.includes('trade') || className.includes('offer') || /offline trade|counter offer|your inventory|other player inventory/.test(heading);
    const isInventoryPanel = /your inventory|other player inventory|inventory/.test(heading) || className.includes('inventory-card-section');
    const isOfferPanel = /your offer|requested items|selected|offer-drop|request-drop/.test(heading) || node.id === 'offer-drop' || node.id === 'request-drop' || node.id === 'my-offer-drop';
    if (isTradeSurface && isInventoryPanel && !isOfferPanel) return node;
    node = node.parentElement;
  }
  return null;
}

function isTradeInventoryCard(card) {
  if (!card || card.closest('.vt-item-popout,.vt-item-popout-backdrop,.trade-offer-panel')) return false;
  if (card.classList.contains('inventory-folder-card') || card.classList.contains('vt-folder-card')) return false;
  if (!itemId(card)) return false;
  return Boolean(closestTradeInventoryPanel(card));
}

function moveRoomInfoIntoTopbar() {
  const roomCard = document.querySelector('.room-info-card');
  const topbar = document.querySelector('.topbar');
  if (!roomCard || !topbar || roomCard.dataset.vtMovedToTopbar === 'true') return;

  document.querySelectorAll('.vt-live-room-topbar-meta,.vt-live-room-topbar-controls').forEach(node => node.remove());

  const summary = document.createElement('div');
  summary.className = 'vt-live-room-topbar-meta';
  const roomId = text(roomCard.querySelector('p strong')?.textContent) || 'Not in a room';
  const linkText = text([...roomCard.querySelectorAll('p')].find(p => text(p.textContent).toLowerCase().includes('room link'))?.textContent).replace(/^Room link:\s*/i, '');
  summary.innerHTML = `<span><strong>Room</strong> ${roomId}</span>${linkText ? `<code>${linkText}</code>` : ''}`;

  const controls = document.createElement('div');
  controls.className = 'vt-live-room-topbar-controls';
  roomCard.querySelectorAll('.inline-controls button').forEach(button => controls.appendChild(button));
  const inviteForm = roomCard.querySelector('.room-invite-form');
  if (inviteForm) controls.appendChild(inviteForm);

  const topbarRight = topbar.querySelector('.inline-controls') || topbar;
  topbarRight.prepend(controls);
  topbar.querySelector('div')?.appendChild(summary);
  roomCard.dataset.vtMovedToTopbar = 'true';
  roomCard.style.display = 'none';
}

function markLiveTradeInventoryCards() {
  if (!liveTradeActive()) {
    cleanupMovedRoomInfo();
    return;
  }
  moveRoomInfoIntoTopbar();
  document.querySelectorAll('.inventory-card-section .vt-unified-item-card,.inventory-card-section .item-card').forEach(card => {
    if (!isTradeInventoryCard(card)) return;
    card.dataset.noItemPopup = 'true';
    card.dataset.vtTradeAddCard = 'true';
    card.setAttribute('aria-label', `${itemTitle(card)} — click to add to trade`);
  });
}

function preserveScroll(callback) {
  const scrollX = window.scrollX;
  const scrollY = window.scrollY;
  callback();
  requestAnimationFrame(() => window.scrollTo(scrollX, scrollY));
  window.setTimeout(() => window.scrollTo(scrollX, scrollY), 0);
}

function addItemByDoubleClick(card) {
  preserveScroll(() => {
    const dbl = new MouseEvent('dblclick', { bubbles: true, cancelable: true, view: window });
    dbl.__velktradeSyntheticTradeClick = true;
    card.dispatchEvent(dbl);
  });
}

function makeDragGhost(card, event, state) {
  const rect = card.getBoundingClientRect();
  const ghost = card.cloneNode(true);
  ghost.classList.add('velktrade-native-drag-ghost');
  ghost.style.position = 'fixed';
  ghost.style.left = `${event.clientX - state.offsetX}px`;
  ghost.style.top = `${event.clientY - state.offsetY}px`;
  ghost.style.width = `${Math.min(rect.width || 160, 190)}px`;
  ghost.style.pointerEvents = 'none';
  ghost.style.zIndex = '999999';
  ghost.style.opacity = '0.9';
  ghost.style.transform = 'scale(1)';
  ghost.style.filter = 'drop-shadow(0 18px 32px rgba(0,0,0,.45))';
  document.body.appendChild(ghost);
  return ghost;
}

function moveDragGhost(ghost, event, state) {
  if (!ghost) return;
  ghost.style.left = `${event.clientX - state.offsetX}px`;
  ghost.style.top = `${event.clientY - state.offsetY}px`;
}

function pointInsideExpandedRect(event, element, padding = 34) {
  const rect = element.getBoundingClientRect();
  return event.clientX >= rect.left - padding && event.clientX <= rect.right + padding && event.clientY >= rect.top - padding && event.clientY <= rect.bottom + padding;
}

function offerDropFromPoint(event) {
  const element = document.elementFromPoint(event.clientX, event.clientY);
  const direct = element?.closest?.('#my-offer-drop,.trade-zone,.vt-live-offer-zone');
  const candidates = Array.from(document.querySelectorAll('.vt-live-offer-zone'));
  const yourOfferPanel = candidates.find(panel => text(panel.querySelector('h2,h3,strong')?.textContent).toLowerCase().includes('your offer'));

  if (direct) {
    const panel = direct.closest?.('.vt-live-offer-zone') || direct;
    const heading = text(panel.querySelector?.('h2,h3,strong')?.textContent).toLowerCase();
    if (direct.id === 'my-offer-drop' || heading.includes('your offer')) return panel;
  }

  if (yourOfferPanel && pointInsideExpandedRect(event, yourOfferPanel, 42)) return yourOfferPanel;
  return null;
}

function blockTradeCardPopout(event) {
  const card = event.target?.closest?.('.vt-unified-item-card,.item-card');
  if (!isTradeInventoryCard(card)) return null;
  if (event.target?.closest?.('button,input,textarea,select,a,.bulk-select-pill')) return null;
  card.dataset.noItemPopup = 'true';
  card.dataset.vtTradeAddCard = 'true';
  event.preventDefault();
  event.stopPropagation();
  event.stopImmediatePropagation?.();
  return card;
}

function installTradeClickHotfix() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__VELKTRADE_TRADE_CLICK_HOTFIX__) return;
  window.__VELKTRADE_TRADE_CLICK_HOTFIX__ = true;

  let dragState = null;
  const observer = new MutationObserver(markLiveTradeInventoryCards);
  observer.observe(document.documentElement, { childList: true, subtree: true });
  window.setInterval(markLiveTradeInventoryCards, 800);

  document.addEventListener('click', event => {
    if (event.__velktradeSyntheticTradeClick) return;
    if (dragState?.moved) return;
    const card = event.target?.closest?.('.vt-unified-item-card,.item-card');
    if (!isTradeInventoryCard(card)) return;

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation?.();

    addItemByDoubleClick(card);
    velkToast(`Added ${itemTitle(card)}.`, 'success', 2200);
  }, true);

  document.addEventListener('pointerdown', event => {
    if (event.button !== undefined && event.button !== 0) return;
    const card = blockTradeCardPopout(event);
    if (!card) return;
    const rect = card.getBoundingClientRect();

    dragState = {
      card,
      startX: event.clientX,
      startY: event.clientY,
      offsetX: event.clientX - rect.left,
      offsetY: event.clientY - rect.top,
      moved: false,
      ghost: null
    };
  }, true);

  document.addEventListener('mousedown', event => {
    blockTradeCardPopout(event);
  }, true);

  document.addEventListener('contextmenu', event => {
    const card = event.target?.closest?.('.vt-unified-item-card,.item-card');
    if (!isTradeInventoryCard(card)) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation?.();
  }, true);

  document.addEventListener('pointermove', event => {
    if (!dragState) return;
    const distance = Math.hypot(event.clientX - dragState.startX, event.clientY - dragState.startY);
    if (distance < 5 && !dragState.moved) return;

    dragState.moved = true;
    event.preventDefault();
    event.stopPropagation();

    if (!dragState.ghost) {
      dragState.ghost = makeDragGhost(dragState.card, event, dragState);
      document.body.classList.add('velktrade-native-dragging');
    }

    moveDragGhost(dragState.ghost, event, dragState);
    const drop = offerDropFromPoint(event);
    document.querySelectorAll('.velktrade-native-drop-active').forEach(node => node.classList.remove('velktrade-native-drop-active'));
    drop?.classList?.add('velktrade-native-drop-active');
  }, true);

  document.addEventListener('pointerup', event => {
    if (!dragState) return;
    const state = dragState;
    dragState = null;
    document.body.classList.remove('velktrade-native-dragging');
    document.querySelectorAll('.velktrade-native-drop-active').forEach(node => node.classList.remove('velktrade-native-drop-active'));
    state.ghost?.remove?.();

    if (!state.moved) return;

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation?.();

    if (offerDropFromPoint(event)) {
      addItemByDoubleClick(state.card);
      velkToast(`Added ${itemTitle(state.card)} to your offer.`, 'success', 2200);
    }
  }, true);

  document.addEventListener('pointercancel', () => {
    dragState?.ghost?.remove?.();
    dragState = null;
    document.body.classList.remove('velktrade-native-dragging');
    document.querySelectorAll('.velktrade-native-drop-active').forEach(node => node.classList.remove('velktrade-native-drop-active'));
  }, true);
}

installTradeClickHotfix();
