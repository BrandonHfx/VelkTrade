/* Dashboard metrics and visual-summary compatibility routes. */

function installDashboardMetricsRoutes({ app, authMiddleware, get, all, run }) {
  if (!app || app.__dashboardMetricsRoutesInstalled) return;
  app.__dashboardMetricsRoutesInstalled = true;

  const auth = authMiddleware || ((_req, _res, next) => next());

  function currentUserId(req) {
    return req.user?.id || req.userId || req.session?.user?.id || req.session?.userId;
  }

  function parseIc(value) {
    const number = Number(String(value || '').replace(/[^\d.]/g, ''));
    return Number.isFinite(number) ? number : 0;
  }

  function hasPrice(item) {
    return String(item.price || item.ic_price || item.icPrice || '').trim() !== '';
  }

  function isLocked(item) {
    return item.locked === true || item.locked === 'true' || item.locked === 1 || item.locked === '1' || item.trade_pending === true || item.trade_pending === 'true' || item.tradePending === true;
  }

  function itemPrice(item) {
    return item.price || item.ic_price || item.icPrice || '';
  }

  function itemCreatedAt(item) {
    return item.createdAt || item.created_at || item.updatedAt || item.updated_at || new Date().toISOString();
  }

  async function safeAll(sql, params = []) {
    try {
      if (typeof all === 'function') return await all(sql, params);
      if (typeof run === 'function') {
        const result = await run(sql, params);
        if (Array.isArray(result?.rows)) return result.rows;
        if (Array.isArray(result)) return result;
      }
    } catch (error) {
      console.error('[dashboard-metrics] query failed:', error.message || error);
    }
    return [];
  }

  async function safeCountUsers() {
    const rows = await safeAll(`SELECT id FROM users WHERE COALESCE(last_seen_at, updated_at, created_at, NOW()) >= NOW() - INTERVAL '15 minutes' LIMIT 500`);
    if (rows.length) return rows.length;
    const fallback = await safeAll(`SELECT id FROM users LIMIT 500`);
    return fallback.length;
  }

  async function dashboardMetrics(req, res) {
    try {
      const userId = currentUserId(req);
      if (!userId) return res.status(401).json({ error: 'Not authenticated' });

      const itemAttempts = [
        `SELECT i.*, u.username AS "ownerUsername", COALESCE(u.is_verified, FALSE) AS "ownerVerified" FROM items i LEFT JOIN users u ON u.id = COALESCE(i.userId, i.userid) ORDER BY i.id DESC LIMIT 1000`,
        `SELECT * FROM items ORDER BY id DESC LIMIT 1000`
      ];

      let rawItems = [];
      for (const sql of itemAttempts) {
        rawItems = await safeAll(sql);
        if (rawItems.length) break;
      }

      const bazaarItems = rawItems.filter(item => hasPrice(item) && !isLocked(item));
      const now = Date.now();
      const thirtyDaysAgo = now - 30 * 86400000;
      const recentListings = bazaarItems.filter(item => {
        const time = new Date(itemCreatedAt(item)).getTime();
        return Number.isFinite(time) ? time >= thirtyDaysAgo : true;
      });

      const tradeAttempts = [
        `SELECT * FROM trades WHERE LOWER(COALESCE(status, '')) IN ('completed', 'confirmed') ORDER BY id DESC LIMIT 500`,
        `SELECT * FROM trades ORDER BY id DESC LIMIT 500`
      ];
      let rawTrades = [];
      for (const sql of tradeAttempts) {
        rawTrades = await safeAll(sql);
        if (rawTrades.length) break;
      }
      const completedTrades = rawTrades.filter(trade => ['completed', 'confirmed'].includes(String(trade.status || '').toLowerCase()));
      const onlineNow = await safeCountUsers();

      const activeListings = bazaarItems.length;
      const totalBazaarValue = bazaarItems.reduce((sum, item) => sum + parseIc(itemPrice(item)), 0);
      const verifiedListings = bazaarItems.filter(item => item.ownerVerified || item.owner_verified || item.sellerVerified || item.seller_verified).length;

      res.json({
        ok: true,
        summary: {
          activeListings,
          recentListings: recentListings.length,
          recentSales: completedTrades.length,
          verifiedListings,
          onlineNow,
          totalBazaarValue
        },
        series: [],
        topListings: bazaarItems.slice(0, 5).map(item => ({
          id: item.id,
          title: item.title || item.name || 'Untitled item',
          image: item.image || item.image_url || '',
          price: itemPrice(item),
          ownerUsername: item.ownerUsername || item.owner_username || '',
          ownerVerified: Boolean(item.ownerVerified || item.owner_verified)
        }))
      });
    } catch (error) {
      console.error('Dashboard metrics failed:', error);
      res.status(500).json({ error: error.message || 'Failed to load dashboard metrics' });
    }
  }

  app.get('/api/dashboard/metrics', auth, dashboardMetrics);
  app.get('/api/me/dashboard/metrics', auth, dashboardMetrics);
}

module.exports = installDashboardMetricsRoutes;
