function installDiscordFolderItemEmbedRoutes({ app, all, get }) {
  if (!app || app.__discordFolderItemEmbedRoutesInstalled) return;
  app.__discordFolderItemEmbedRoutesInstalled = true;

  const FRONTEND_URL = (process.env.PUBLIC_FRONTEND_URL || process.env.FRONTEND_ORIGIN || 'https://nicecock.ca/VelkTrade').replace(/\/$/, '');

  function esc(value) {
    return String(value ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  function compact(value, fallback = '') {
    return String(value ?? fallback).replace(/\s+/g, ' ').trim();
  }

  function isPreviewBot(req) {
    const ua = String(req.get('user-agent') || '').toLowerCase();
    return /discordbot|twitterbot|facebookexternalhit|slackbot|telegrambot|whatsapp|skypeuripreview|linkedinbot|embedly|pinterest|redditbot|applebot/.test(ua);
  }

  async function safeGet(sql, params = []) {
    try { return await get(sql, params); } catch { return null; }
  }

  async function safeAll(sql, params = []) {
    try { const rows = await all(sql, params); return Array.isArray(rows) ? rows : []; } catch { return []; }
  }

  function parseIc(value) {
    const number = Number(String(value ?? '').replace(/[^\d.]/g, ''));
    return Number.isFinite(number) ? number : 0;
  }

  function shortIc(value) {
    const number = parseIc(value);
    if (!number) return '0 IC';
    if (number >= 1000000) return `${(number / 1000000).toFixed(number >= 10000000 ? 0 : 1)}M IC`;
    if (number >= 1000) return `${(number / 1000).toFixed(number >= 10000 ? 0 : 1)}K IC`;
    return `${Math.round(number).toLocaleString()} IC`;
  }

  function itemTitle(row) { return compact(row?.title || row?.name || `Item #${row?.id || ''}`, 'Untitled item'); }
  function itemImage(row) { return compact(row?.image || row?.image_url || row?.img || row?.url || ''); }
  function itemPrice(row) { return compact(row?.price || row?.ic_price || row?.icPrice || ''); }
  function folderUrl(owner, folderId) { return `${FRONTEND_URL}/user/${encodeURIComponent(owner)}?folder=${encodeURIComponent(folderId)}&from=discord-folder`; }

  function sendRedirectPage(res, url) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Opening VelkTrade</title><meta http-equiv="refresh" content="0;url=${esc(url)}"><script>window.location.replace(${JSON.stringify(url)});</script></head><body style="background:#07060c;color:#f5f1ff;font-family:system-ui;padding:24px"><p>Opening VelkTrade…</p><p><a style="color:#00fa9a" href="${esc(url)}">Open directly</a></p></body></html>`);
  }

  function sendEmbed(res, { title, description, image, url }) {
    const safeTitle = compact(title, 'VelkTrade');
    const safeDescription = compact(description, 'Open VelkTrade to view this share.');
    const safeImage = image || `${FRONTEND_URL}/profile.png`;
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(safeTitle)}</title><meta name="description" content="${esc(safeDescription)}"><meta property="og:type" content="website"><meta property="og:site_name" content="VelkTrade"><meta property="og:title" content="${esc(safeTitle)}"><meta property="og:description" content="${esc(safeDescription)}"><meta property="og:url" content="${esc(url)}"><meta property="og:image" content="${esc(safeImage)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(safeTitle)}"><meta name="twitter:description" content="${esc(safeDescription)}"><meta name="twitter:image" content="${esc(safeImage)}"><meta name="theme-color" content="#00fa9a"></head><body style="background:#07060c;color:#f5f1ff;font-family:system-ui;padding:24px"><h1>${esc(safeTitle)}</h1><p>${esc(safeDescription)}</p><p><a href="${esc(url)}">Open in VelkTrade</a></p></body></html>`);
  }

  app.get('/discord/item/:itemId', async (req, res) => {
    const itemId = Number(req.params.itemId || 0);
    const row = await safeGet(`SELECT i.*, u.username AS "ownerUsername" FROM items i LEFT JOIN users u ON u.id = COALESCE(i.userId, i.userid, i.user_id, i.owner_id) WHERE i.id = ?`, [itemId]) || await safeGet('SELECT * FROM items WHERE id = ?', [itemId]);
    if (!row) return res.status(404).send('Item not found');
    const title = itemTitle(row);
    const owner = compact(row.ownerUsername || row.owner_username || row.username || 'Unknown owner');
    const image = itemImage(row);
    const url = `${FRONTEND_URL}/item/${encodeURIComponent(itemId)}`;
    if (!isPreviewBot(req) && req.query.embed !== '1') return res.redirect(302, url);
    return sendEmbed(res, { title, description: `${title} on VelkTrade. Owner: ${owner}.`, image, url });
  });

  app.get('/discord/folder/:folderId', async (req, res) => {
    const folderId = Number(req.params.folderId || 0);
    const folder = await safeGet(`SELECT f.*, u.username AS "ownerUsername" FROM item_folders f LEFT JOIN users u ON u.id = f.user_id WHERE f.id = ?`, [folderId]) || await safeGet(`SELECT f.* FROM item_folders f WHERE f.id = ?`, [folderId]);
    if (!folder) return res.status(404).send('Folder not found');

    let owner = compact(folder.ownerUsername || folder.owner_username || '');
    if (!owner) {
      const ownerRow = await safeGet(`SELECT u.username AS username FROM item_folder_assignments a LEFT JOIN users u ON u.id = a.user_id WHERE a.folder_id = ? AND u.username IS NOT NULL LIMIT 1`, [folderId]) || await safeGet(`SELECT u.username AS username FROM item_folders f LEFT JOIN users u ON u.id = f.user_id WHERE f.id = ? LIMIT 1`, [folderId]);
      owner = compact(ownerRow?.username || 'Unknown owner');
    }

    const url = folderUrl(owner, folderId);
    if (!isPreviewBot(req) && req.query.embed !== '1') return sendRedirectPage(res, url);

    const rows = await safeAll(`SELECT i.* FROM item_folder_assignments a JOIN items i ON i.id = a.item_id WHERE a.folder_id = ? ORDER BY a.created_at DESC, i.id DESC LIMIT 12`, [folderId]);
    const totalValue = rows.reduce((sum, row) => sum + parseIc(itemPrice(row)), 0);
    const firstImage = rows.map(itemImage).find(Boolean) || `${FRONTEND_URL}/profile.png`;
    const folderName = compact(`${folder.icon || '📁'} ${folder.name || `Folder #${folderId}`}`);
    return sendEmbed(res, { title: `${folderName} — ${owner}`, description: `${owner}'s VelkTrade folder with ${rows.length} sampled item${rows.length === 1 ? '' : 's'} and ${shortIc(totalValue)} listed value.`, image: firstImage, url });
  });
}

module.exports = installDiscordFolderItemEmbedRoutes;
