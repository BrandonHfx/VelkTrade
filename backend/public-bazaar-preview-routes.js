function installPublicBazaarPreviewRoutes({ app, all }) {
  if (!app || app.__publicBazaarPreviewRoutesInstalled) return;
  app.__publicBazaarPreviewRoutesInstalled = true;

  const FRONTEND_URL = (process.env.PUBLIC_FRONTEND_URL || process.env.FRONTEND_ORIGIN || 'https://nicecock.ca/VelkTrade').replace(/\/$/, '');

  function esc(value) { return String(value ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  function compact(value, fallback = '') { return String(value ?? fallback).replace(/\s+/g, ' ').trim(); }
  function isPreviewBot(req) { const ua = String(req.get('user-agent') || '').toLowerCase(); return /discordbot|twitterbot|facebookexternalhit|slackbot|telegrambot|whatsapp|skypeuripreview|linkedinbot|embedly|pinterest|redditbot|applebot/.test(ua); }
  function parseIc(value) { const n = Number(String(value ?? '').replace(/[^\d.]/g, '')); return Number.isFinite(n) ? n : 0; }
  function formatIc(value) { const raw = compact(value); const n = parseIc(raw); return n > 0 ? `${Math.round(n).toLocaleString()} IC` : raw || 'No price'; }
  function shortIc(value) { const n = parseIc(value); if (!n) return '0 IC'; if (n >= 1000000) return `${(n / 1000000).toFixed(n >= 10000000 ? 0 : 1)}M IC`; if (n >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}K IC`; return `${Math.round(n).toLocaleString()} IC`; }

  async function safeAll(sql, params = []) { try { const rows = await all(sql, params); return Array.isArray(rows) ? rows : []; } catch (error) { console.error('[public-preview] query failed:', error.message || error); return []; } }
  async function safeOne(sql, params = []) { const rows = await safeAll(sql, params); return rows[0] || null; }

  function profileQueryUrl(owner, extra = {}) {
    const params = new URLSearchParams({ user: owner, ...extra });
    return `${FRONTEND_URL}/?${params.toString()}`;
  }

  function normalizeItem(row = {}) {
    return {
      id: row.id,
      title: compact(row.title || row.name || 'Untitled item'),
      image: compact(row.image || row.image_url || ''),
      price: compact(row.price || row.ic_price || row.icPrice || ''),
      ownerUsername: compact(row.ownerUsername || row.owner_username || row.username || 'Unknown seller'),
      ownerVerified: Boolean(row.ownerVerified || row.owner_verified || row.is_verified)
    };
  }

  async function newestListings(limit = 12) {
    const rows = await safeAll(`SELECT i.*, i.created_at AS "createdAt", u.username AS "ownerUsername", COALESCE(u.is_verified, FALSE) AS "ownerVerified" FROM items i LEFT JOIN users u ON u.id = COALESCE(i.userId, i.userid, i.user_id, i.owner_id) WHERE i.price IS NOT NULL AND TRIM(CAST(i.price AS TEXT)) <> '' ORDER BY COALESCE(i.created_at, NOW()) DESC, i.id DESC LIMIT ?`, [limit]);
    return rows.map(normalizeItem).filter(item => item.price);
  }

  function redirectPage(res, url) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Opening VelkTrade</title><meta http-equiv="refresh" content="0;url=${esc(url)}"><script>window.location.replace(${JSON.stringify(url)});</script></head><body style="background:#07060c;color:#f5f1ff;font-family:system-ui;padding:24px"><p>Opening VelkTrade…</p><p><a style="color:#00fa9a" href="${esc(url)}">Open directly</a></p></body></html>`);
  }

  function previewPage({ title, description, image, url }) {
    const safeTitle = compact(title, 'VelkTrade');
    const safeDescription = compact(description, 'Open VelkTrade to view this share.');
    const safeImage = image || `${FRONTEND_URL}/profile.png`;
    return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(safeTitle)}</title><meta name="description" content="${esc(safeDescription)}"><meta property="og:type" content="website"><meta property="og:site_name" content="VelkTrade"><meta property="og:title" content="${esc(safeTitle)}"><meta property="og:description" content="${esc(safeDescription)}"><meta property="og:url" content="${esc(url)}"><meta property="og:image" content="${esc(safeImage)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(safeTitle)}"><meta name="twitter:description" content="${esc(safeDescription)}"><meta name="twitter:image" content="${esc(safeImage)}"><meta name="theme-color" content="#00fa9a"></head><body style="background:#07060c;color:#f5f1ff;font-family:system-ui;padding:24px"><h1>${esc(safeTitle)}</h1><p>${esc(safeDescription)}</p><p><a style="color:#00fa9a" href="${esc(url)}">Open in VelkTrade</a></p></body></html>`;
  }

  function sendPreview(req, res, payload) {
    const url = payload.url || FRONTEND_URL;
    if (!isPreviewBot(req) && req.query.embed !== '1') return redirectPage(res, url);
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.send(previewPage(payload));
  }

  app.get('/api/bazaar/public', async (req, res) => {
    const limit = Math.max(1, Math.min(50, Number(req.query.limit || 25) || 25));
    const items = await newestListings(limit);
    res.json({ ok: true, items, stats: { activeListings: items.length, totalValue: items.reduce((sum, item) => sum + parseIc(item.price), 0) } });
  });

  app.get(['/bazaar-preview', '/bazaar-embed', '/discord/bazaar'], async (req, res) => {
    const items = await newestListings(12);
    const totalValue = items.reduce((sum, item) => sum + parseIc(item.price), 0);
    const url = `${FRONTEND_URL}/bazaar`;
    return sendPreview(req, res, { title: `VelkTrade Bazaar — ${items.length || 'Live'} Active Listings`, description: `${items.length} active listings • ${shortIc(totalValue)} listed value.`, image: items.find(item => item.image)?.image || `${FRONTEND_URL}/profile.png`, url });
  });

  app.get('/discord/item/:itemId', async (req, res) => {
    const itemId = Number(req.params.itemId || 0);
    const row = await safeOne(`SELECT i.*, u.username AS "ownerUsername", COALESCE(u.is_verified, FALSE) AS "ownerVerified" FROM items i LEFT JOIN users u ON u.id = COALESCE(i.userId, i.userid, i.user_id, i.owner_id) WHERE i.id = ?`, [itemId]) || await safeOne('SELECT * FROM items WHERE id = ?', [itemId]);
    if (!row) return res.status(404).send('Item not found');
    const item = normalizeItem(row);
    const url = `${FRONTEND_URL}/item/${encodeURIComponent(itemId)}`;
    return sendPreview(req, res, { title: item.title, description: `${item.title} on VelkTrade. Price: ${formatIc(item.price)}. Owner: ${item.ownerUsername}.`, image: item.image || `${FRONTEND_URL}/profile.png`, url });
  });

  app.get('/discord/folder/:folderId', async (req, res) => {
    const folderId = Number(req.params.folderId || 0);
    const folder = await safeOne(`SELECT f.*, u.username AS "ownerUsername", COALESCE(u.is_verified, FALSE) AS "ownerVerified" FROM item_folders f LEFT JOIN users u ON u.id = f.user_id WHERE f.id = ?`, [folderId]) || await safeOne(`SELECT f.* FROM item_folders f WHERE f.id = ?`, [folderId]);
    if (!folder) return res.status(404).send('Folder not found');
    let owner = compact(folder.ownerUsername || folder.owner_username || '');
    if (!owner) {
      const ownerRow = await safeOne(`SELECT u.username AS username FROM item_folder_assignments a LEFT JOIN users u ON u.id = a.user_id WHERE a.folder_id = ? AND u.username IS NOT NULL LIMIT 1`, [folderId]);
      owner = compact(ownerRow?.username || 'Unknown owner');
    }
    const rows = await safeAll(`SELECT i.* FROM item_folder_assignments a JOIN items i ON i.id = a.item_id WHERE a.folder_id = ? ORDER BY a.created_at DESC, i.id DESC LIMIT 12`, [folderId]);
    const items = rows.map(normalizeItem);
    const totalValue = items.reduce((sum, item) => sum + parseIc(item.price), 0);
    const folderName = compact(`${folder.icon || '📁'} ${folder.name || `Folder #${folderId}`}`);
    const url = profileQueryUrl(owner, { folder: String(folderId), from: 'discord-folder' });
    return sendPreview(req, res, { title: `${folderName} — ${owner}`, description: `${owner}'s VelkTrade folder with ${items.length} sampled item${items.length === 1 ? '' : 's'} and ${shortIc(totalValue)} listed value.`, image: items.find(item => item.image)?.image || `${FRONTEND_URL}/profile.png`, url });
  });
}

module.exports = installPublicBazaarPreviewRoutes;
