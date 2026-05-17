/* Dashboard metrics and visual-summary compatibility routes. */

function installDashboardMetricsRoutes({ app, authMiddleware, get, all, run }) {
  if (!app || app.__dashboardMetricsRoutesInstalled) return;
  app.__dashboardMetricsRoutesInstalled = true;

  const auth = authMiddleware || ((_req, _res, next) => next());

  function currentUserId(req) {
    return req.user?.id || req.userId || req.session?.user?.id || req.session?.userId;
  }

  function rangeDays(range) {
    const key = String(range || 'monthly').toLowerCase();
    if (key === 'weekly') return 7;
    if (key === 'ytd') {
      const now = new Date();
      const start = new Date(now.getFullYear(), 0, 1);
      return Math.max(1, Math.ceil((now.getTime() - start.getTime()) / 86400000));
    }
    if (key === 'yearly') return 365;
    return 30;
  }

  function bucketLabel(date, days) {
    const options = days >= 120 ? { month: 'short', year: '2-digit' } : { month: 'short', day: 'numeric' };
    return date.toLocaleDateString('en-US', options);
  }

  function makeBuckets(range) {
    const days = rangeDays(range);
    const now = new Date();
    const start = new Date(now.getTime() - days * 86400000);
    const step = Math.max(1, (now.getTime() - start.getTime()) / 4);
    return Array.from({ length: 5 }, (_, index) => {
      const date = new Date(start.getTime() + step * index);
      return {
        index,
        date,
        label: bucketLabel(date, days),
        listings: 0,
        sales: 0,
        activeUsers: 0
      };
    });
  }

  function bucketIndexFor(value, buckets) {
    const date = new Date(value || Date.now());
    if (Number.isNaN(date.getTime())) return 4;
    const first = buckets[0].date.getTime();
    const last = buckets[buckets.length - 1].date.getTime();
    const span = Math.max(1, last - first);
    return Math.min(4, Math.max(0, Math.round(((date.getTime() - first) / span) * 4)));
  }

  function parseIc(value) {
    const number = Number(String(value || '').replace(/[^\d.]/g, ''));
    return Number.isFinite(number) ? number : 0;
  }

  async function safeAll(sql, params = []) {
    try {
      if (typeof all === 'function') return await all(sql, params);
      if (typeof run === 'function') {
        const result = await run(sql, params);
        if (Array.isArray(result?.rows)) return result.rows;
        if (Array.isArray(result)) return result;
      }
    } catch {}
    return [];
  }

  async function safeGet(sql, params = []) {
    try {
      if (typeof get === 'function') return await get(sql, params);
      const rows = await safeAll(sql, params);
      return rows[0] || null;
    } catch {}
    return null;
  }

  async function dashboardMetrics(req, res) {
    try {
      const range = String(req.query.range || 'monthly').toLowerCase();
      const userId = currentUserId(req);
      if (!userId) return res.status(401).json({ error: 'Not authenticated' });

      const buckets = makeBuckets(range);
      const startIso = buckets[0].date.toISOString();

      const bazaarItems = await safeAll(`
        SELECT i.id, i.title, i.image, i.price, i.created_at AS "createdAt", u.username AS "ownerUsername", COALESCE(u.is_verified, FALSE) AS "ownerVerified"
        FROM items i
        LEFT JOIN users u ON u.id = COALESCE(i.userId, i.userid, i.owner_id)
        WHERE i.price IS NOT NULL
          AND TRIM(CAST(i.price AS TEXT)) <> ''
          AND COALESCE(i.trade_pending, FALSE) = FALSE
          AND COALESCE(i.locked, FALSE) = FALSE
        ORDER BY COALESCE(i.created_at, NOW()) DESC, i.id DESC
        LIMIT 250
      `);

      const recentListings = await safeAll(`
        SELECT i.id, i.created_at AS "createdAt"
        FROM items i
        WHERE i.price IS NOT NULL
          AND TRIM(CAST(i.price AS TEXT)) <> ''
          AND COALESCE(i.created_at, NOW()) >= ?
        ORDER BY COALESCE(i.created_at, NOW()) ASC
      `, [startIso]);

      const completedTrades = await safeAll(`
        SELECT id, status, created_at AS "createdAt", from_ic AS "fromIc", to_ic AS "toIc"
        FROM trades
        WHERE LOWER(COALESCE(status, '')) IN ('completed', 'confirmed')
          AND COALESCE(created_at, NOW()) >= ?
        ORDER BY COALESCE(created_at, NOW()) ASC
      `, [startIso]);

      const activeUsers = await safeAll(`
        SELECT id, username, last_seen_at AS "lastSeenAt", updated_at AS "updatedAt", created_at AS "createdAt"
        FROM users
        WHERE COALESCE(last_seen_at, updated_at, created_at, NOW()) >= ?
        ORDER BY COALESCE(last_seen_at, updated_at, created_at, NOW()) ASC
      `, [startIso]);

      const onlineNowRow = await safeGet(`
        SELECT COUNT(*) AS count
        FROM users
        WHERE COALESCE(last_seen_at, updated_at, created_at, NOW()) >= NOW() - INTERVAL '15 minutes'
      `);

      for (const item of recentListings) {
        buckets[bucketIndexFor(item.createdAt, buckets)].listings += 1;
      }

      for (const trade of completedTrades) {
        buckets[bucketIndexFor(trade.createdAt, buckets)].sales += 1;
      }

      const activeByBucket = buckets.map(() => new Set());
      for (const user of activeUsers) {
        const index = bucketIndexFor(user.lastSeenAt || user.updatedAt || user.createdAt, buckets);
        activeByBucket[index].add(String(user.id || user.username || Math.random()));
      }
      activeByBucket.forEach((set, index) => { buckets[index].activeUsers = set.size; });

      const activeListings = bazaarItems.length;
      const totalBazaarValue = bazaarItems.reduce((sum, item) => sum + parseIc(item.price), 0);
      const verifiedListings = bazaarItems.filter(item => item.ownerVerified).length;
      const recentSales = completedTrades.length;
      const onlineNow = Number(onlineNowRow?.count || onlineNowRow?.COUNT || 0);

      res.json({
        ok: true,
        range,
        summary: {
          activeListings,
          recentListings: recentListings.length,
          recentSales,
          verifiedListings,
          onlineNow,
          totalBazaarValue
        },
        series: buckets.map(bucket => ({
          label: bucket.label,
          listings: bucket.listings,
          sales: bucket.sales,
          activeUsers: bucket.activeUsers
        })),
        topListings: bazaarItems.slice(0, 5).map(item => ({
          id: item.id,
          title: item.title || 'Untitled item',
          image: item.image || '',
          price: item.price || '',
          ownerUsername: item.ownerUsername || '',
          ownerVerified: Boolean(item.ownerVerified)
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
