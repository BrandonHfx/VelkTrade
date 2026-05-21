import { asArray, uniqueNumbers } from './array.js';

export function parseDraggedItemId(active) {
  const dataItemId = active?.data?.current?.itemId;
  if (dataItemId !== undefined && dataItemId !== null) {
    const itemId = Number(dataItemId);
    return Number.isFinite(itemId) ? itemId : null;
  }

  const raw = String(active?.id || '');
  const cleaned = raw.replace(/^(inventory-item|offer-item|inv|offer|own|their|selected)-/, '');
  const itemId = Number(cleaned);
  return Number.isFinite(itemId) ? itemId : null;
}

export function normalizeIds(ids) {
  return uniqueNumbers(ids);
}

export function safeTradeCollisionDetection({ pointerWithin, rectIntersection }) {
  return function tradeCollisionDetection(args) {
    const pointerCollisions = asArray(pointerWithin(args));
    if (pointerCollisions.length > 0) return pointerCollisions;
    return asArray(rectIntersection(args));
  };
}

export function userIsAdmin(user) {
  const username = String(user?.username || '').trim().toLowerCase();
  return Boolean(
    user?.isAdmin ||
    user?.is_admin ||
    user?.admin ||
    user?.isDeveloper ||
    user?.is_developer ||
    user?.role === 'admin' ||
    user?.role === 'developer' ||
    user?.highestBadge === 'admin' ||
    user?.highestBadge === 'developer' ||
    username === 'salt' ||
    username === 'velkon'
  );
}
