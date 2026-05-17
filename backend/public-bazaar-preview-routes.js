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
      res.send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="VelkTrade" />
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:url" content="${escapeHtml(url)}" />
  <meta property="og:image" content="${escapeHtml(firstImage)}" />
  <meta property="og:image:alt" content="Newest VelkTrade Bazaar listing" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(title)}" />
  <meta name="twitter:description" content="${escapeHtml(description)}" />
  <meta name="twitter:image" content="${escapeHtml(firstImage)}" />
  <meta name="theme-color" content="#00fa9a" />
  <style>
    body { margin:0; min-height:100vh; background:radial-gradient(circle at top left, rgba(0,250,154,.18), transparent 34%), radial-gradient(circle at bottom right, rgba(141,99,255,.2), transparent 32%), #07060c; color:#f5f1ff; font-family:Inter, ui-sans-serif, system-ui, sans-serif; display:grid; place-items:center; padding:28px; }
    main { width:min(1060px, 100%); border:1px solid rgba(151,126,255,.34); border-radius:28px; padding:26px; background:linear-gradient(180deg, rgba(26,22,39,.96), rgba(12,10,20,.96)); box-shadow:0 22px 70px rgba(0,0,0,.42), 0 0 44px rgba(141,99,255,.14); }
    .kicker { color:#00fa9a; text-transform:uppercase; letter-spacing:.16em; font-size:12px; font-weight:900; margin:0 0 8px; }
    h1 { margin:0 0 8px; font-size:clamp(32px,5vw,54px); letter-spacing:-.05em; } p { color:rgba(245,241,255,.72); line-height:1.55; }
    .stats { display:grid; grid-template-columns:repeat(auto-fit,minmax(150px,1fr)); gap:12px; margin:20px 0; } .stats span { border:1px solid rgba(151,126,255,.22); background:rgba(255,255,255,.035); border-radius:18px; padding:14px; } .stats strong { display:block; font-size:24px; } .stats em { color:rgba(245,241,255,.62); font-style:normal; font-size:13px; }
    .grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(155px,1fr)); gap:14px; margin-top:18px; }
    article { border:1px solid rgba(151,126,255,.22); border-radius:18px; padding:10px; background:rgba(255,255,255,.035); } img { width:100%; height:170px; object-fit:contain; background:#030307; border-radius:14px; }
    article strong { display:block; margin-top:9px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; } article span { color:#ffd166; font-weight:900; font-size:13px; display:block; margin-top:4px; } article small { color:rgba(245,241,255,.58); }
    a { display:inline-flex; margin-top:22px; color:#06120d; background:linear-gradient(135deg,#00fa9a,#8d63ff); padding:13px 20px; border-radius:14px; text-decoration:none; font-weight:950; }
  </style>
</head>
<body>
  <main>
    <p class="kicker">Live Bazaar Embed</p>
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(description)}</p>
    <section class="stats"><span><strong>${items.length.toLocaleString()}</strong><em>Active listings sampled</em></span><span><strong>${escapeHtml(shortIc(stats.totalValue))}</strong><em>Total listed value</em></span><span><strong>${stats.verifiedCount.toLocaleString()}</strong><em>Verified listings</em></span><span><strong>${escapeHtml(topPriceLine)}</strong><em>Highest priced sample</em></span></section>
    <section class="grid">${topItems.map(item => `<article>${item.image ? `<img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}" />` : ''}<strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(formatIc(item.price))}</span><small>${item.ownerVerified ? '✓ ' : ''}${escapeHtml(item.ownerUsername)}</small></article>`).join('')}</section>
    <a href="${escapeHtml(url)}">Open Bazaar</a>
  </main>
</body>
</html>`);
    } catch (error) {
      console.error('Bazaar embed failed:', error);
      res.status(500).send('Bazaar preview unavailable');
    }
  });
}

module.exports = installPublicBazaarPreviewRoutes;
