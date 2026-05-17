const CARD_SELECTOR = '[data-vt-react-hover="true"][data-price]';

function shouldGuardHover(event) {
  const target = event.target;
  if (!(target instanceof Element)) return false;
  const card = target.closest(CARD_SELECTOR);
  if (!card) return false;
  const price = String(card.getAttribute('data-price') || card.getAttribute('data-vt-price') || '').trim();
  return Boolean(price);
}

function blockReactHoverSwap(event) {
  if (!shouldGuardHover(event)) return;
  event.stopImmediatePropagation();
}

// React's onMouseEnter/onMouseLeave are synthesized from mouseover/mouseout.
// Stopping these in capture phase prevents only the text swap handler on item cards,
// while click, double-click, drag, context menus, and buttons continue to work.
document.addEventListener('mouseover', blockReactHoverSwap, true);
document.addEventListener('mouseout', blockReactHoverSwap, true);
