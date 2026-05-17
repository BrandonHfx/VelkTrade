/* Small compatibility shim for historical buy-offer inbox URL. */

function installBuyOfferInboxAliasRoutes({ app, authMiddleware, all }) {
  if (!app || app.__buyOfferInboxAliasRoutesInstalled) return;
  app.__buyOfferInboxAliasRoutesInstalled = true;

  const auth = authMiddleware || ((_req, _res, next) => next());

  function userId(req) {
    return Number(req.user?.id || req.userId || req.session?.user?.id || req.session?.userId || 0);
  }

  async function safeAll(sql, params = []) {
    try {
      if (typeof all === 'function') return await all(sql, params);
    } catch (error) {
      console.error('[buy-offer-inbox-alias] query failed:', error.message || error);
    }
    return [];
  }

  function normalize(row = {}) {
    return {
      ...row,
      id: row.id,
      status: row.status || 'pending',
      itemId: row.itemId || row.item_id,
      itemTitle: row.itemTitle || row.item_title || row.title || row.name,
      itemImage: row.itemImage || row.item_image || row.image || row.image_url,
      offeredIc: row.offeredIc || row.offered_ic || row.amount || row.offer_price,
      createdAt: row.createdAt || row.created_at
    };
  }

  async function inbox(req, res) {
    const uid = userId(req);
    if (!uid) return res.status(401).json({ error: 'Not authenticated' });

    const attempts = [
      [`SELECT br.*, i.title AS "itemTitle", i.image AS "itemImage", i.price AS "listedPrice" FROM buy_requests br LEFT JOIN items i ON i.id = br.item_id WHERE br.requester_id = ? OR br.owner_id = ? ORDER BY br.created_at DESC LIMIT 100`, [uid, uid]],
      [`SELECT * FROM buy_requests WHERE requester_id = ? OR owner_id = ? OR buyer_id = ? ORDER BY id DESC LIMIT 100`, [uid, uid, uid]],
      [`SELECT * FROM buy_requests ORDER BY id DESC LIMIT 100`, []]
    ];

    for (const [sql, params] of attempts) {
      const rows = await safeAll(sql, params);
      if (rows.length || params.length === 0) {
        const buyOffers = rows.map(normalize);
        return res.json({ ok: true, count: buyOffers.length, items: buyOffers, offers: buyOffers, buyOffers, buy_offers: buyOffers, requests: buyOffers });
      }
    }

    res.json({ ok: true, count: 0, items: [], offers: [], buyOffers: [], buy_offers: [], requests: [] });
  }

  app.get('/api/trades/buy-offers/inbox', auth, inbox);
}

module.exports = installBuyOfferInboxAliasRoutes;
