/* Compatibility routes for admin user list, online user list, and unauthenticated client audit pings. */

function installAdminUserListPresenceRoutes({ app, authMiddleware, all, run }) {
  if (!app || app.__adminUserListPresenceRoutesInstalled) return;
  app.__adminUserListPresenceRoutesInstalled = true;

  const auth = authMiddleware || ((_req, _res, next) => next());

  async function safeAll(sql, params = []) {
    try {
      if (typeof all === 'function') return await all(sql, params);
      if (typeof run === 'function') {
        const result = await run(sql, params);
        if (Array.isArray(result?.rows)) return result.rows;
        if (Array.isArray(result)) return result;
      }
    } catch (error) {
      console.error('[user-list-presence] query failed:', error.message || error);
    }
    return [];
  }

  function username(req) {
    return String(req.user?.username || req.session?.user?.username || '').trim().toLowerCase();
  }

  function isAdminOrDeveloper(req) {
    const name = username(req);
    return Boolean(
      req.user?.isAdmin || req.user?.is_admin || req.user?.admin ||
      req.user?.isDeveloper || req.user?.is_developer || req.user?.developer ||
      req.user?.role === 'admin' || req.user?.role === 'developer' ||
      req.user?.rank === 'admin' || req.user?.rank === 'developer' ||
      name === 'salt' || name === 'velkon'
    );
  }

  function normalizeUser(row, forceOnline = false) {
    const name = row.username || row.name || 'Unknown';
    const lowerName = String(name).toLowerCase();
    const developer = Boolean(row.isDeveloper || row.is_developer || row.developer || row.role === 'developer' || row.rank === 'developer' || lowerName === 'salt' || lowerName === 'velkon');
    const admin = Boolean(developer || row.isAdmin || row.is_admin || row.admin || row.role === 'admin' || row.rank === 'admin');
    const verified = Boolean(row.isVerified || row.is_verified || row.verified || row.isTrusted || row.is_trusted);
    const lastSeen = row.lastSeenAt || row.last_seen_at || row.updatedAt || row.updated_at || row.createdAt || row.created_at || null;
    return {
      id: row.id,
      username: name,
      name,
      isDeveloper: developer,
      is_developer: developer,
      isAdmin: admin,
      is_admin: admin,
      isVerified: verified,
      is_verified: verified,
      role: developer ? 'developer' : admin ? 'admin' : verified ? 'verified' : 'user',
      highestBadge: developer ? 'developer' : admin ? 'admin' : verified ? 'verified' : 'none',
      online: forceOnline || Boolean(row.online || row.isOnline || row.is_online),
      status: row.status || row.presence || (forceOnline ? 'online' : 'offline'),
      presence: row.presence || row.status || (forceOnline ? 'online' : 'offline'),
      lastSeenAt: lastSeen,
      last_seen_at: lastSeen,
      showOnline: row.showOnline ?? row.show_online ?? true,
      show_online: row.showOnline ?? row.show_online ?? true
    };
  }

  async function adminUsers(req, res) {
    try {
      if (!isAdminOrDeveloper(req)) return res.status(403).json({ error: 'Admin only' });
      const rows = await safeAll(`
        SELECT
          id,
          username,
          COALESCE(is_verified, FALSE) AS "is_verified",
          COALESCE(is_admin, FALSE) AS "is_admin",
          COALESCE(is_developer, FALSE) AS "is_developer",
          COALESCE(show_online, TRUE) AS "show_online",
          last_seen_at AS "last_seen_at",
          updated_at AS "updated_at",
          created_at AS "created_at"
        FROM users
        ORDER BY id ASC
        LIMIT 1000
      `);
      const users = rows.map(row => normalizeUser(row, false));
      res.json({ ok: true, users, data: users, count: users.length });
    } catch (error) {
      console.error('admin user list failed:', error);
      res.status(500).json({ error: error.message || 'Failed to load users' });
    }
  }

  async function onlineUsers(_req, res) {
    try {
      const rows = await safeAll(`
        SELECT
          id,
          username,
          COALESCE(is_verified, FALSE) AS "is_verified",
          COALESCE(is_admin, FALSE) AS "is_admin",
          COALESCE(is_developer, FALSE) AS "is_developer",
          COALESCE(show_online, TRUE) AS "show_online",
          last_seen_at AS "last_seen_at",
          updated_at AS "updated_at",
          created_at AS "created_at"
        FROM users
        WHERE COALESCE(show_online, TRUE) = TRUE
          AND COALESCE(last_seen_at, updated_at, created_at, NOW()) >= NOW() - INTERVAL '30 minutes'
        ORDER BY COALESCE(last_seen_at, updated_at, created_at, NOW()) DESC
        LIMIT 200
      `);
      const users = rows.map(row => normalizeUser(row, true));
      res.json({ ok: true, users, onlineUsers: users, data: users, count: users.length });
    } catch (error) {
      console.error('online user list failed:', error);
      res.status(500).json({ error: error.message || 'Failed to load online users' });
    }
  }

  async function clientAuditNoAuth(req, res, next) {
    if (req.user || req.userId || req.session?.user?.id || req.session?.userId) return next();
    try {
      const events = Array.isArray(req.body?.events) ? req.body.events.slice(0, 25) : [];
      // Intentionally no-op for logged-out/expired sessions so frontend telemetry never creates console noise.
      res.json({ ok: true, saved: 0, ignored: events.length, unauthenticated: true });
    } catch {
      res.json({ ok: true, saved: 0, ignored: 0, unauthenticated: true });
    }
  }

  app.get('/api/admin/users', auth, adminUsers);
  app.get('/api/admin/users/list', auth, adminUsers);
  app.get('/api/users/online', onlineUsers);
  app.get('/api/online-users', onlineUsers);
  app.post('/api/audit-logs/client', clientAuditNoAuth);
}

module.exports = installAdminUserListPresenceRoutes;
