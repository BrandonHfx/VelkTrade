/* Discord/social preview routes for specific inventory folders and items. */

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

  function parseIc(value) {
    const number = Number(String(value ?? '').replace(/[^\d.]/g, ''));
    return Number.isFinite(number) ? number : 0;
  }

  function formatIc(value) {
    const raw = compact(value);
    const number = parseIc(raw);
    if (number > 0) return `${Math.round(number).toLocaleString()} IC`;
    return raw || 'No price set';
  }

  function shortIc(value) {
    const number = parseIc(value);
    if (!number) return '0 IC';
    if (number >= 1000000) return `${(number / 1000000).toFixed(number >= 10000000 ? 0 : 1)}M IC`;
    if (number >= 1000) return `${(number / 1000).toFixed(number >= 10000 ? 0 : 1)}K IC`;
    return `${Math.round(number).toLocaleString()} IC`;
  }

  function isPreviewBot(req) {
    const ua = String(req.get('user-agent') || '').toLowerCase();
    return /discordbot|twitterbot|facebookexternalhit|slackbot|telegrambot|whatsapp|skypeuripreview|linkedinbot|embedly|quora link preview|pinterest|redditbot|applebot|bot|crawler|spider/.test(ua);
  }

  function shouldServeEmbed(req) {
    return req.query.embed === '1' || isPreviewBot(req);
  }

  async function safeGet(sql, params = []) {
    try { return await get(sql, params); } catch (error) { console.error('[discord-folder-item-embed] get failed:', error.message || error); return null; }
  }

  async function safeAll(sql, params = []) {
    try { const rows = await all(sql, params); return Array.isArray(rows) ? rows : []; } catch (error) { console.error('[discord-folder-item-embed] query failed:', error.message || error); return []; }
  }

  function itemTitle(row) { return compact(row?.title || row?.name || `Item #${row?.id || ''}`, 'Untitled item'); }
  function itemImage(row) { return compact(row?.image || row?.image_url || row?.img || row?.url || ''); }
  function itemPrice(row) { return compact(row?.price || row?.ic_price || row?.icPrice || ''); }

  function frontendFolderUrl(owner, folderId) {
    return `${FRONTEND_URL}/user/${encodeURIComponent(owner)}?folder=${encodeURIComponent(folderId)}`;
  }

  function page({ title, description, image, url, canonicalUrl = '', kicker = 'VelkTrade Embed', stats = [], items = [], buttons = [] }) {
    const safeTitle = compact(title, 'VelkTrade');
    const safeDescription = compact(description, 'Open VelkTrade to view this inventory share.').slice(0, 900);
    const safeImage = image || `${FRONTEND_URL}/profile.png`;
    const safeUrl = url || FRONTEND_URL;
    const safeCanonical = canonicalUrl || safeUrl;
    const actions = buttons.length ? buttons : [{ label: 'Open VelkTrade', href: safeUrl }];
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(safeTitle)}</title><meta name="description" content="${esc(safeDescription)}"><link rel="canonical" href="${esc(safeUrl)}"><meta property="og:type" content="website"><meta property="og:site_name" content="VelkTrade"><meta property="og:title" content="${esc(safeTitle)}"><meta property="og:description" content="${esc(safeDescription)}"><meta property="og:url" content="${esc(safeCanonical)}"><meta property="og:image" content="${esc(safeImage)}"><meta property="og:image:alt" content="${esc(safeTitle)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(safeTitle)}"><meta name="twitter:description" content="${esc(safeDescription)}"><meta name="twitter:image" content="${esc(safeImage)}"><meta name="theme-color" content="#00fa9a"><script>try{var ua=navigator.userAgent.toLowerCase();if(!/(bot|crawler|spider|preview)/.test(ua)){setTimeout(function(){location.replace(${JSON.stringify(safeUrl)});},150);}}catch(e){}</script><style>body{margin:0;min-height:100vh;background:radial-gradient(circle at top left,rgba(0,250,154,.18),transparent 34%),radial-gradient(circle at bottom right,rgba(141,99,255,.22),transparent 32%),#07060c;color:#f5f1ff;font-family:Inter,ui-sans-serif,system-ui,sans-serif;display:grid;place-items:center;padding:28px}.wrap{width:min(1100px,100%);border:1px solid rgba(151,126,255,.34);border-radius:28px;padding:26px;background:linear-gradient(180deg,rgba(26,22,39,.96),rgba(12,10,20,.96));box-shadow:0 22px 70px rgba(0,0,0,.42),0 0 44px rgba(141,99,255,.14)}.hero{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(220px,.8fr);gap:20px;align-items:center}.k{color:#00fa9a;text-transform:uppercase;letter-spacing:.16em;font-size:12px;font-weight:900;margin:0 0 8px}h1{margin:0 0 8px;font-size:clamp(32px,5vw,54px);letter-spacing:-.05em}p{color:rgba(245,241,255,.72);line-height:1.55}.hero img{width:100%;max-height:310px;object-fit:contain;border-radius:20px;background:#030307}.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:12px;margin:20px 0}.stats span{border:1px solid rgba(151,126,255,.22);background:rgba(255,255,255,.035);border-radius:18px;padding:14px}.stats strong{display:block;font-size:22px}.stats em{color:rgba(245,241,255,.62);font-style:normal;font-size:12px}.items{display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:14px;margin-top:18px}.item{border:1px solid rgba(151,126,255,.22);border-radius:18px;padding:10px;background:rgba(255,255,255,.035)}.item img{width:100%;height:160px;object-fit:contain;background:#030307;border-radius:14px}.item strong,.item span,.item small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.item strong{margin-top:9px}.item span{color:#ffd166;font-weight:900;font-size:13px;margin-top:4px}.item small{color:rgba(245,241,255,.58)}.actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:22px}a{display:inline-flex;color:#06120d;background:linear-gradient(135deg,#00fa9a,#8d63ff);padding:13px 20px;border-radius:14px;text-decoration:none;font-weight:950}.secondary{color:#f5f1ff;background:rgba(255,255,255,.06);border:1px solid rgba(151,126,255,.28)}@media(max-width:780px){.hero{grid-template-columns:1fr}.hero aside{order:-1}}</style></head><body><main class="wrap"><section class="hero"><div><p class="k">${esc(kicker)}</p><h1>${esc(safeTitle)}</h1><p>${esc(safeDescription)}</p></div><aside><img src="${esc(safeImage)}" alt="${esc(safeTitle)}"></aside></section>${stats.length ? `<section class="stats">${stats.map(stat => `<span><strong>${esc(stat.value)}</strong><em>${esc(stat.label)}</em></span>`).join('')}</section>` : ''}${items.length ? `<section class="items">${items.map(item => `<article class="item">${item.image ? `<img src="${esc(item.image)}" alt="${esc(item.title)}">` : ''}<strong>${esc(item.title)}</strong><span>${esc(item.price || '')}</span><small>${esc(item.detail || '')}</small></article>`).join('')}</section>` : ''}<section class="actions">${actions.map((button, index) => `<a class="${index ? 'secondary' : ''}" href="${esc(button.href)}">${esc(button.label)}</a>`).join('')}</section></main></body></html>`;
  }

  function send(res, payload) { res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.send(page(payload)); }

  app.get('/discord/item/:itemId', async (req, res) => {
    const itemId = Number(req.params.itemId || 0);
    const row = await safeGet(`SELECT i.*, u.username AS "ownerUsername", COALESCE(u.is_verified, FALSE) AS "ownerVerified" FROM items i LEFT JOIN users u ON u.id = COALESCE(i.userId, i.userid, i.user_id, i.owner_id) WHERE i.id = ?`, [itemId]) || await safeGet('SELECT * FROM items WHERE id = ?', [itemId]);
    if (!row) return res.status(404).send('Item not found');
    const title = itemTitle(row);
    const price = formatIc(itemPrice(row));
    const owner = compact(row.ownerUsername || row.owner_username || row.username || 'Unknown owner');
    const image = itemImage(row);
    const url = `${FRONTEND_URL}/item/${encodeURIComponent(itemId)}`;
    const canonicalUrl = `${req.protocol}://${req.get('host')}${req.originalUrl}`;
    if (!shouldServeEmbed(req)) return res.redirect(302, url);
    send(res, { kicker: 'Item Embed', title, description: `${title} on VelkTrade. Price: ${price}. Owner: ${row.ownerVerified || row.owner_verified ? '✓ ' : ''}${owner}.`, image, url, canonicalUrl, stats: [{ value: price, label: 'Price' }, { value: owner, label: 'Owner' }, { value: row.ownerVerified || row.owner_verified ? 'Verified' : 'Standard', label: 'Owner status' }], buttons: [{ label: 'Open Item', href: url }, { label: 'Open Owner Profile', href: `${FRONTEND_URL}/user/${encodeURIComponent(owner)}` }, { label: 'Open Bazaar', href: `${FRONTEND_URL}/bazaar` }] });
  });

  app.get('/discord/folder/:folderId', async (req, res) => {
    const folderId = Number(req.params.folderId || 0);
    const folder = await safeGet(`SELECT f.*, u.username AS "ownerUsername", COALESCE(u.is_verified, FALSE) AS "ownerVerified" FROM item_folders f LEFT JOIN users u ON u.id = f.user_id WHERE f.id = ?`, [folderId]) || await safeGet(`SELECT f.* FROM item_folders f WHERE f.id = ?`, [folderId]);
    if (!folder) return res.status(404).send('Folder not found');
    const rows = await safeAll(`SELECT i.*, a.created_at AS "assignedAt" FROM item_folder_assignments a JOIN items i ON i.id = a.item_id WHERE a.folder_id = ? ORDER BY a.created_at DESC, i.id DESC LIMIT 12`, [folderId]);
    let owner = compact(folder.ownerUsername || folder.owner_username || '');
    if (!owner) {
      const ownerRow = await safeGet(`SELECT u.username AS username FROM item_folder_assignments a LEFT JOIN users u ON u.id = a.user_id WHERE a.folder_id = ? AND u.username IS NOT NULL LIMIT 1`, [folderId]) || await safeGet(`SELECT u.username AS username FROM item_folders f LEFT JOIN users u ON u.id = f.user_id WHERE f.id = ? LIMIT 1`, [folderId]);
      owner = compact(ownerRow?.username || 'Unknown owner');
    }
    const url = frontendFolderUrl(owner, folderId);
    const canonicalUrl = `${req.protocol}://${req.get('host')}${req.originalUrl}`;
    if (!shouldServeEmbed(req)) return res.redirect(302, url);

    const items = rows.map(row => ({ title: itemTitle(row), image: itemImage(row), price: formatIc(itemPrice(row)), detail: `Item #${row.id}` }));
    const totalValue = rows.reduce((sum, row) => sum + parseIc(itemPrice(row)), 0);
    const firstImage = items.find(item => item.image)?.image || `${FRONTEND_URL}/profile.png`;
    const folderName = compact(`${folder.icon || '📁'} ${folder.name || `Folder #${folderId}`}`);
    send(res, { kicker: 'Folder Embed', title: `${folderName} — ${owner}`, description: `${owner}'s VelkTrade folder with ${rows.length} sampled item${rows.length === 1 ? '' : 's'} and ${shortIc(totalValue)} listed value.`, image: firstImage, url, canonicalUrl, stats: [{ value: String(rows.length), label: 'Items sampled' }, { value: shortIc(totalValue), label: 'Listed value' }, { value: folder.ownerVerified || folder.owner_verified ? 'Verified' : 'Standard', label: 'Owner status' }], items, buttons: [{ label: 'Open Folder', href: url }, { label: 'Open Owner Profile', href: `${FRONTEND_URL}/user/${encodeURIComponent(owner)}` }, { label: 'Open Bazaar', href: `${FRONTEND_URL}/bazaar` }] });
  });
}

module.exports = installDiscordFolderItemEmbedRoutes;
