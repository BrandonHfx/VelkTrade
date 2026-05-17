const CARD_SELECTOR = '[data-vt-react-hover="true"][data-price]';

function findPricedCard(event) {
  const target = event.target;
  if (!(target instanceof Element)) return null;
  const card = target.closest(CARD_SELECTOR);
  if (!card) return null;
  const price = String(card.getAttribute('data-price') || card.getAttribute('data-vt-price') || '').trim();
  return price ? card : null;
}

function blockReactMouseOverSwap(event) {
  const card = findPricedCard(event);
  if (!card) return;
  card.classList.add('vt-css-price-hover');
  event.stopImmediatePropagation();
}

function allowReactMouseOutReset(event) {
  const card = findPricedCard(event);
  if (!card) return;
  card.classList.remove('vt-css-price-hover');
  // Do not stop propagation here. React needs mouseout to call onMouseLeave
  // and reset any stale hovered=true state from older bundles/sessions.
}

// React's onMouseEnter is synthesized from mouseover. Blocking mouseover prevents
// the title text from being swapped to the price, which caused the hover boundary
// to move and flicker. Mouseout is allowed through so stuck hover state can reset.
document.addEventListener('mouseover', blockReactMouseOverSwap, true);
document.addEventListener('mouseout', allowReactMouseOutReset, true);
