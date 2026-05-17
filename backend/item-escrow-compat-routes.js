/* Compatibility routes for releasing items from escrow/trade-pending state. */

function installItemEscrowCompatRoutes({ app, authMiddleware, get, run }) {
  if (!app || app.__itemEscrowCompatRoutesInstalled) return;
  app.__itemEscrowCompatRoutesInstalled = true;

  const auth = authMiddleware || ((_req, _res, next) => next());

  function currentUserId(req) {
    return req.user?.id || req.userId || req.session?.user?.id || req.session?.userId;
  }

  function currentUsername(req) {
    return String(req.user?.username || req.session?.user?.username || '').trim().toLowerCase();
  }

  function isAdminOrDeveloper(req) {
    const username = currentUsername(req);
    return Boolean(
      req.user?.isAdmin || req.user?.is_admin || req.user?.admin ||
      req.user?.isDeveloper || req.user?.is_developer || req.user?.developer ||
      req.user?.role === 'admin' || req.user?.role === 'developer' ||
      username === 'salt' || username === 'velkon'
    );
  }

  function itemOwnerId(item) {
    return item?.user_id ?? item?.userid ?? item?.userId ?? item?.owner_id ?? item?.ownerId ?? null;
  }

  function ownsItem(req, item) {
    const userId = String(currentUserId(req) || '');
    const ownerId = String(itemOwnerId(item) || '');
    return Boolean(userId && ownerId && userId === ownerId);
  }

  function isIntegerId(value) {
    return /^\d+$/.test(String(value || '').trim());
  }

  function isEscrowReleasePayload(req) {
    if (req.method !== 'PATCH') return true;
    const body = req.body || {};
    return body.trade_pending === false || body.tradePending === false || body.escrow === false || body.inEscrow === false || body.in_escrow === false;
  }

  async function ensureEscrowColumns() {
    await run('ALTER TABLE items ADD COLUMN IF NOT EXISTS trade_pending BOOLEAN DEFAULT FALSE').catch(() => {});
    await run('ALTER TABLE items ADD COLUMN IF NOT EXISTS locked BOOLEAN DEFAULT FALSE').catch(() => {});
  }

  async function releaseEscrow(req, res, next) {
    try {
      if (!isEscrowReleasePayload(req)) return typeof next === 'function' ? next() : res.status(400).json({ error: 'Unsupported item patch' });

      const itemId = req.params.itemId || req.params.id;
      if (!isIntegerId(itemId)) return res.status(400).json({ error: 'Invalid item id', itemId: itemId || '' });

      const numericItemId = Number(itemId);
      const item = await get('SELECT * FROM items WHERE id = ?', [numericItemId]);
      if (!item) return res.status(404).json({ error: 'Item not found', itemId: numericItemId });
      if (!ownsItem(req, item) && !isAdminOrDeveloper(req)) return res.status(403).json({ error: 'Not allowed' });

      await ensureEscrowColumns();
      await run('UPDATE items SET trade_pending = FALSE, locked = FALSE WHERE id = ?', [numericItemId]);

      res.json({
        ok: true,
        itemId: numericItemId,
        released: true,
        escrow: false,
        tradePending: false,
        trade_pending: false,
        locked: false
      });
    } catch (error) {
      console.error('Release item escrow failed:', error);
      res.status(500).json({ error: error.message || 'Failed to release item from escrow' });
    }
  }

  app.post('/api/items/:itemId/escrow/release', auth, releaseEscrow);
  app.post('/api/items/:itemId/release-escrow', auth, releaseEscrow);
  app.delete('/api/items/:itemId/escrow', auth, releaseEscrow);
  app.patch('/api/items/:itemId', auth, releaseEscrow);
}

module.exports = installItemEscrowCompatRoutes;
