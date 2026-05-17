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

function markLiveTradeInventoryCards() {
  if (!liveTradeActive()) return;
  document.querySelectorAll('.inventory-card-section .vt-unified-item-card,.inventory-card-section .item-card').forEach(card => {
    if (!isTradeInventoryCard(card)) return;
    card.dataset.noItemPopup = 'true';
    card.dataset.vtTradeAddCard = 'true';
    card.setAttribute('aria-label', `${itemTitle(card)} — click to add to trade`);
  });
}

function addItemByDoubleClick(card) {
  const dbl = new MouseEvent('dblclick', { bubbles: true, cancelable: true, view: window });
  dbl.__velktradeSyntheticTradeClick = true;
  card.dispatchEvent(dbl);
}

function makeDragGhost(card, event) {
  const rect = card.getBoundingClientRect();
  const ghost = card.cloneNode(true);
  ghost.classList.add('velktrade-native-drag-ghost');
  ghost.style.position = 'fixed';
  ghost.style.left = `${event.clientX - Math.min(rect.width / 2, 90)}px`;
  ghost.style.top = `${event.clientY - 45}px`;
  ghost.style.width = `${Math.min(rect.width || 160, 190)}px`;
  ghost.style.pointerEvents = 'none';
  ghost.style.zIndex = '999999';
  ghost.style.opacity = '0.88';
  ghost.style.transform = 'scale(0.96)';
  ghost.style.filter = 'drop-shadow(0 18px 32px rgba(0,0,0,.45))';
  document.body.appendChild(ghost);
  return ghost;
}

function moveDragGhost(ghost, event) {
  if (!ghost) return;
  ghost.style.left = `${event.clientX - Math.min(ghost.offsetWidth / 2, 90)}px`;
  ghost.style.top = `${event.clientY - 45}px`;
}

function offerDropFromPoint(event) {
  const element = document.elementFromPoint(event.clientX, event.clientY);
  const drop = element?.closest?.('#my-offer-drop,.trade-zone,.vt-live-offer-zone');
  if (!drop) return null;
  const zone = drop.id === 'my-offer-drop' ? drop : drop.querySelector?.('#my-offer-drop') || drop.closest?.('#my-offer-drop');
  if (zone) return zone;
  const heading = text(drop.querySelector?.('h2,h3,strong')?.textContent).toLowerCase();
  return heading.includes('your offer') ? drop : null;
}

function blockTradeCardPopout(event) {
  const card = event.target?.closest?.('.vt-unified-item-card,.item-card');
  if (!isTradeInventoryCard(card)) return null;
  if (event.target?.closest?.('button,input,textarea,select,a,.bulk-select-pill')) return null;
  card.dataset.noItemPopup = 'true';
  card.dataset.vtTradeAddCard = 'true';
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
  window.setInterval(markLiveTradeInventoryCards, 1200);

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

    dragState = {
      card,
      startX: event.clientX,
      startY: event.clientY,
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
    if (distance < 7 && !dragState.moved) return;

    dragState.moved = true;
    event.preventDefault();
    event.stopPropagation();

    if (!dragState.ghost) {
      dragState.ghost = makeDragGhost(dragState.card, event);
      document.body.classList.add('velktrade-native-dragging');
    }

    moveDragGhost(dragState.ghost, event);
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
