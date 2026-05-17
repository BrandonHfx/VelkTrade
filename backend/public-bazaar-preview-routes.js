/* Public Bazaar preview + Discord/social embed routes. */

function installPublicBazaarPreviewRoutes({ app, all }) {
  if (!app || app.__publicBazaarPreviewRoutesInstalled) return;
  app.__publicBazaarPreviewRoutesInstalled = true;

  const FRONTEND_URL = (process.env.PUBLIC_FRONTEND_URL || process.env.FRONTEND_ORIGIN || 'https://nicecock.ca/VelkTrade').replace(/\/$/, '');

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]));
  }

  function compact(value, fallback = '') {
    return String(value ?? fallback).replace(/\s+/g, ' ').trim();
  }

  function parseIc(value) {
    const numeric = Number(String(value ?? '').replace(/[^\d.]/g, ''));
    return Number.isFinite(numeric) ? numeric : 0;
  }

  function formatIc(value) {
    const raw = String(value ?? '').trim();
    const numeric = parseIc(raw);
    if (numeric > 0) return `${Math.round(numeric).toLocaleString()} IC`;
    return raw || 'No price';
  }

  function shortIc(value) {
    const numeric = parseIc(value);
    if (!numeric) return '0 IC';
    if (numeric >= 1000000) return `${(numeric / 1000000).toFixed(numeric >= 10000000 ? 0 : 1)}M IC`;
    if (numeric >= 1000) return `${(numeric / 1000).toFixed(numeric >= 10000 ? 0 : 1)}K IC`;
    return `${Math.round(numeric).toLocaleString()} IC`;
  }

  function normalizeItem(row = {}) {
    return {
      id: row.id,
      title: compact(row.title || row.name || 'Untitled item'),
      image: compact(row.image || row.image_url || ''),
      price: compact(row.price || row.ic_price || row.icPrice || ''),
      createdAt: row.createdAt || row.created_at || row.updatedAt || row.updated_at || null,
      ownerUsername: compact(row.ownerUsername || row.owner_username || row.username || 'Unknown seller'),
      ownerVerified: Boolean(row.ownerVerified || row.owner_verified || row.is_verified || row.sellerVerified || row.seller_verified),
      interestCount: Number(row.interestCount || row.interest_count || row.watchCount || row.watch_count || 0) || 0
    };
  }

  async function safeAll(sql, params = []) {
    try {
      const rows = await all(sql, params);
      return Array.isArray(rows) ? rows : [];
    } catch (error) {
      console.error('[public-bazaar-preview] query failed:', error.message || error);
      return [];
    }
  }

  async function safeOne(sql, params = []) {
    const rows = await safeAll(sql, params);
    return rows[0] || null;
  }

  async function newestListings(limit = 12) {
    const attempts = [
      `
        SELECT
          i.*,
          i.created_at AS "createdAt",
          u.username AS "ownerUsername",
          COALESCE(u.is_verified, FALSE) AS "ownerVerified"
        FROM items i
        LEFT JOIN users u ON u.id = COALESCE(i.userId, i.userid)
        WHERE i.price IS NOT NULL
          AND TRIM(CAST(i.price AS TEXT)) <> ''
          AND COALESCE(i.trade_pending, FALSE) = FALSE
          AND COALESCE(i.locked, FALSE) = FALSE
          AND COALESCE(u.show_bazaar_inventory, TRUE) = TRUE
        ORDER BY COALESCE(i.created_at, NOW()) DESC, i.id DESC
        LIMIT ?
      `,
      `
        SELECT *
        FROM items
        WHERE price IS NOT NULL
          AND TRIM(CAST(price AS TEXT)) <> ''
        ORDER BY id DESC
        LIMIT ?
      `
    ];

    for (const sql of attempts) {
      const rows = await safeAll(sql, [limit]);
      if (rows.length) return rows.map(normalizeItem).filter(item => item.price);
    }

    return [];
  }

  function summarize(items) {
    const totalValue = items.reduce((sum, item) => sum + parseIc(item.price), 0);
    const verifiedCount = items.filter(item => item.ownerVerified).length;
    const withImages = items.filter(item => item.image).length;
    const topPrice = [...items].sort((a, b) => parseIc(b.price) - parseIc(a.price))[0];
    return { totalValue, verifiedCount, withImages, topPrice };
  }

  function previewPage({ title, description, image, url, kicker = 'VelkTrade Embed', stats = [], items = [], buttons = [] }) {
    const safeTitle = compact(title, 'VelkTrade');
    const safeDescription = compact(description, 'Open VelkTrade to view this share.').slice(0, 900);
    const safeImage = image || `${FRONTEND_URL}/profile.png`;
    const safeUrl = url || FRONTEND_URL;
    const actions = buttons.length ? buttons : [{ label: 'Open VelkTrade', href: safeUrl }];

    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(safeTitle)}</title>
  <meta name="description" content="${escapeHtml(safeDescription)}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="VelkTrade" />
  <meta property="og:title" content="${escapeHtml(safeTitle)}" />
  <meta property="og:description" content="${escapeHtml(safeDescription)}" />
  <meta property="og:url" content="${escapeHtml(safeUrl)}" />
  <meta property="og:image" content="${escapeHtml(safeImage)}" />
  <meta property="og:image:alt" content="${escapeHtml(safeTitle)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(safeTitle)}" />
  <meta name="twitter:description" content="${escapeHtml(safeDescription)}" />
  <meta name="twitter:image" content="${escapeHtml(safeImage)}" />
  <meta name="theme-color" content="#00fa9a" />
  <style>
    body { margin:0; min-height:100vh; background:radial-gradient(circle at top left, rgba(0,250,154,.18), transparent 34%), radial-gradient(circle at bottom right, rgba(141,99,255,.2), transparent 32%), #07060c; color:#f5f1ff; font-family:Inter, ui-sans-serif, system-ui, sans-serif; display:grid; place-items:center; padding:28px; }
    main { width:min(1100px, 100%); border:1px solid rgba(151,126,255,.34); border-radius:28px; padding:26px; background:linear-gradient(180deg, rgba(26,22,39,.96), rgba(12,10,20,.96)); box-shadow:0 22px 70px rgba(0,0,0,.42), 0 0 44px rgba(141,99,255,.14); }
    .hero { display:grid; grid-template-columns:minmax(0,1.15fr) minmax(220px,.85fr); gap:20px; align-items:center; }
    .kicker { color:#00fa9a; text-transform:uppercase; letter-spacing:.16em; font-size:12px; font-weight:900; margin:0 0 8px; }
    h1 { margin:0 0 8px; font-size:clamp(32px,5vw,54px); letter-spacing:-.05em; } p { color:rgba(245,241,255,.72); line-height:1.55; }
    .hero img { width:100%; max-height:320px; object-fit:contain; background:#030307; border-radius:20px; }
    .stats { display:grid; grid-template-columns:repeat(auto-fit,minmax(150px,1fr)); gap:12px; margin:20px 0; } .stats span { border:1px solid rgba(151,126,255,.22); background:rgba(255,255,255,.035); border-radius:18px; padding:14px; } .stats strong { display:block; font-size:24px; } .stats em { color:rgba(245,241,255,.62); font-style:normal; font-size:13px; }
    .grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(155px,1fr)); gap:14px; margin-top:18px; }
    article { border:1px solid rgba(151,126,255,.22); border-radius:18px; padding:10px; background:rgba(255,255,255,.035); } img { width:100%; height:170px; object-fit:contain; background:#030307; border-radius:14px; }
    article strong, article span, article small { display:block; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; } article strong { margin-top:9px; } article span { color:#ffd166; font-weight:900; font-size:13px; display:block; margin-top:4px; } article small { color:rgba(245,241,255,.58); }
    .actions { display:flex; flex-wrap:wrap; gap:10px; margin-top:22px; } a { display:inline-flex; color:#06120d; background:linear-gradient(135deg,#00fa9a,#8d63ff); padding:13px 20px; border-radius:14px; text-decoration:none; font-weight:950; } a.secondary { color:#f5f1ff; background:rgba(255,255,255,.06); border:1px solid rgba(151,126,255,.28); }
    @media(max-width:780px){.hero{grid-template-columns:1fr}.hero aside{order:-1}}
  </style>
</head>
<body>
  <main>
    <section class="hero"><div><p class="kicker">${escapeHtml(kicker)}</p><h1>${escapeHtml(safeTitle)}</h1><p>${escapeHtml(safeDescription)}</p></div><aside><img src="${escapeHtml(safeImage)}" alt="${escapeHtml(safeTitle)}" /></aside></section>
    ${stats.length ? `<section class="stats">${stats.map(stat => `<span><strong>${escapeHtml(stat.value)}</strong><em>${escapeHtml(stat.label)}</em></span>`).join('')}</section>` : ''}
    ${items.length ? `<section class="grid">${items.map(item => `<article>${item.image ? `<img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}" />` : ''}<strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.price || '')}</span><small>${escapeHtml(item.detail || '')}</small></article>`).join('')}</section>` : ''}
    <section class="actions">${actions.map((button, index) => `<a class="${index ? 'secondary' : ''}" href="${escapeHtml(button.href)}">${escapeHtml(button.label)}</a>`).join('')}</section>
  </main>
</body>
</html>`;
  }

  app.get('/api/bazaar/public', async (req, res) => {
    try {
      const limit = Math.max(1, Math.min(50, Number(req.query.limit || 25) || 25));
      const items = await newestListings(limit);
      const stats = summarize(items);
      res.json({ ok: true, items, stats: { activeListings: items.length, totalValue: stats.totalValue, verifiedListings: stats.verifiedCount, withImages: stats.withImages } });
    } catch (error) {
      console.error('Public Bazaar API failed:', error);
      res.status(500).json({ error: error.message || 'Could not load public Bazaar preview' });
    }
  });

  app.get(['/bazaar-preview', '/bazaar-embed', '/discord/bazaar'], async (_req, res) => {
    try {
      const items = await newestListings(12);
      const stats = summarize(items);
      const topItems = items.slice(0, 6);
      const lines = topItems.map((item, index) => {
        const seller = item.ownerUsername && item.ownerUsername !== 'Unknown seller' ? ` by ${item.ownerVerified ? '✓ ' : ''}${item.ownerUsername}` : '';
        return `${index + 1}. ${item.title} — ${formatIc(item.price)}${seller}`;
      });
      const description = lines.length
        ? `${items.length} active listings • ${shortIc(stats.totalValue)} listed value • ${stats.verifiedCount} verified listing${stats.verifiedCount === 1 ? '' : 's'} | ${lines.join(' | ')}`
        : 'Browse active IC listings, verified sellers, auctions, watchlists, and trade-ready items on VelkTrade.';
      const firstImage = items.find(item => item.image)?.image || `${FRONTEND_URL}/profile.png`;
      const title = `VelkTrade Bazaar — ${items.length || 'Live'} Active Listing${items.length === 1 ? '' : 's'}`;
      const url = `${FRONTEND_URL}/bazaar`;
      const topPriceLine = stats.topPrice ? `${stats.topPrice.title} at ${formatIc(stats.topPrice.price)}` : 'No priced listings yet';

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(previewPage({
        kicker: 'Live Bazaar Embed',
        title,
        description,
        image: firstImage,
        url,
        stats: [
          { value: items.length.toLocaleString(), label: 'Active listings sampled' },
          { value: shortIc(stats.totalValue), label: 'Total listed value' },
          { value: stats.verifiedCount.toLocaleString(), label: 'Verified listings' },
          { value: topPriceLine, label: 'Highest priced sample' }
        ],
        items: topItems.map(item => ({ title: item.title, image: item.image, price: formatIc(item.price), detail: `${item.ownerVerified ? '✓ ' : ''}${item.ownerUsername}` })),
        buttons: [{ label: 'Open Bazaar', href: url }]
      }));
    } catch (error) {
      console.error('Bazaar embed failed:', error);
      res.status(500).send('Bazaar preview unavailable');
    }
  });

  app.get('/discord/item/:itemId', async (req, res) => {
    try {
      const itemId = Number(req.params.itemId || 0);
      const row = await safeOne(`
        SELECT i.*, u.username AS "ownerUsername", COALESCE(u.is_verified, FALSE) AS "ownerVerified"
        FROM items i
        LEFT JOIN users u ON u.id = COALESCE(i.userId, i.userid)
        WHERE i.id = ?
      `, [itemId]) || await safeOne('SELECT * FROM items WHERE id = ?', [itemId]);
      if (!row) return res.status(404).send('Item not found');

      const item = normalizeItem(row);
      const owner = item.ownerUsername || 'Unknown owner';
      const url = `${FRONTEND_URL}/item/${encodeURIComponent(itemId)}`;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(previewPage({
        kicker: 'Item Embed',
        title: item.title,
        description: `${item.title} on VelkTrade. Price: ${formatIc(item.price)}. Owner: ${item.ownerVerified ? '✓ ' : ''}${owner}.`,
        image: item.image || `${FRONTEND_URL}/profile.png`,
        url,
        stats: [
          { value: formatIc(item.price), label: 'Price' },
          { value: owner, label: 'Owner' },
          { value: item.ownerVerified ? 'Verified' : 'Standard', label: 'Owner status' }
        ],
        buttons: [
          { label: 'Open Item', href: url },
          { label: 'Open Owner Profile', href: `${FRONTEND_URL}/u/${encodeURIComponent(owner)}` },
          { label: 'Open Bazaar', href: `${FRONTEND_URL}/bazaar` }
        ]
      }));
    } catch (error) {
      console.error('Item embed failed:', error);
      res.status(500).send('Item preview unavailable');
    }
  });

  app.get('/discord/folder/:folderId', async (req, res) => {
    try {
      const folderId = Number(req.params.folderId || 0);
      const folder = await safeOne(`
        SELECT f.*, u.username AS "ownerUsername", COALESCE(u.is_verified, FALSE) AS "ownerVerified"
        FROM item_folders f
        LEFT JOIN users u ON u.id = f.user_id
        WHERE f.id = ?
      `, [folderId]);
      if (!folder) return res.status(404).send('Folder not found');

      const rows = await safeAll(`
        SELECT i.*, a.created_at AS "assignedAt"
        FROM item_folder_assignments a
        JOIN items i ON i.id = a.item_id
        WHERE a.folder_id = ?
        ORDER BY a.created_at DESC, i.id DESC
        LIMIT 12
      `, [folderId]);

      const items = rows.map(normalizeItem);
      const stats = summarize(items);
      const owner = compact(folder.ownerUsername || folder.owner_username || 'Unknown owner');
      const folderName = compact(`${folder.icon || '📁'} ${folder.name || `Folder #${folderId}`}`);
      const url = `${FRONTEND_URL}/u/${encodeURIComponent(owner)}?folder=${encodeURIComponent(folderId)}`;
      const firstImage = items.find(item => item.image)?.image || `${FRONTEND_URL}/profile.png`;

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(previewPage({
        kicker: 'Folder Embed',
        title: `${folderName} — ${owner}`,
        description: `${owner}'s VelkTrade folder with ${items.length} sampled item${items.length === 1 ? '' : 's'} and ${shortIc(stats.totalValue)} listed value.`,
        image: firstImage,
        url,
        stats: [
          { value: String(items.length), label: 'Items sampled' },
          { value: shortIc(stats.totalValue), label: 'Listed value' },
          { value: folder.ownerVerified || folder.owner_verified ? 'Verified' : 'Standard', label: 'Owner status' }
        ],
        items: items.map(item => ({ title: item.title, image: item.image, price: formatIc(item.price), detail: `Item #${item.id}` })),
        buttons: [
          { label: 'Open Folder', href: url },
          { label: 'Open Owner Profile', href: `${FRONTEND_URL}/u/${encodeURIComponent(owner)}` },
          { label: 'Open Bazaar', href: `${FRONTEND_URL}/bazaar` }
        ]
      }));
    } catch (error) {
      console.error('Folder embed failed:', error);
      res.status(500).send('Folder preview unavailable');
    }
  });
}

module.exports = installPublicBazaarPreviewRoutes;
