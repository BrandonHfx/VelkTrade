function installFolderDeepLinkOpener() {
  if (typeof window === 'undefined' || window.__VELKTRADE_FOLDER_DEEPLINK_OPENER__) return;
  window.__VELKTRADE_FOLDER_DEEPLINK_OPENER__ = true;

  function appBasePrefix() {
    const base = import.meta.env.BASE_URL || '/VelkTrade/';
    const clean = base.endsWith('/') ? base.slice(0, -1) : base;
    return clean || '';
  }

  function normalizeShortUserRoute() {
    const path = window.location.pathname;
    const match = path.match(/^(?:(.*\/VelkTrade))?\/u\/([^/?#]+)/i) || path.match(/^\/u\/([^/?#]+)/i);
    if (!match) return;

    const basePrefix = match[2] ? (match[1] || appBasePrefix()) : appBasePrefix();
    const username = decodeURIComponent(match[2] || match[1] || '').trim();
    if (!username) return;

    const nextPath = `${basePrefix.replace(/\/$/, '')}/user/${encodeURIComponent(username)}`;
    window.history.replaceState({ velktradeFolderDeepLink: true }, '', `${nextPath}${window.location.search}${window.location.hash}`);
  }

  function markForcedProfileRoute() {
    const params = new URLSearchParams(window.location.search);
    const folderId = params.get('folder') || params.get('folderId') || params.get('openFolder');
    const userMatch = window.location.pathname.match(/(?:\/VelkTrade)?\/user\/([^/?#]+)/i);
    if (!folderId || !userMatch?.[1]) return;

    try {
      window.sessionStorage.setItem('velktrade:force-profile-route', decodeURIComponent(userMatch[1]));
      window.sessionStorage.setItem('velktrade:force-folder-open', String(folderId));
      window.sessionStorage.setItem('velktrade:restored-dashboard-screen-once', 'true');
      window.localStorage.setItem('velktrade:last-dashboard-screen', 'userProfile');
    } catch {}
  }

  normalizeShortUserRoute();
  markForcedProfileRoute();

  const params = new URLSearchParams(window.location.search);
  const folderId = String(params.get('folder') || params.get('folderId') || params.get('openFolder') || '').trim();
  if (!folderId) return;

  let attempts = 0;
  const maxAttempts = 160;

  function openFolder() {
    attempts += 1;
    const selector = `[data-folder-id="${CSS.escape(folderId)}"]`;
    const folder = document.querySelector(selector);
    if (folder) {
      const alreadyOpen = folder.getAttribute('data-folder-open') === 'true' || folder.classList.contains('folder-is-open') || folder.classList.contains('open');
      const button = folder.querySelector('.inventory-folder-cover, button[aria-expanded]');
      if (!alreadyOpen && button) button.click();
      window.setTimeout(() => {
        folder.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        folder.classList.add('velktrade-folder-deeplink-highlight');
        window.setTimeout(() => folder.classList.remove('velktrade-folder-deeplink-highlight'), 3200);
      }, 260);
      return true;
    }
    return false;
  }

  if (openFolder()) return;
  const timer = window.setInterval(() => {
    if (openFolder() || attempts >= maxAttempts) window.clearInterval(timer);
  }, 250);

  window.addEventListener('velktrade:folders-changed', () => window.setTimeout(openFolder, 250));
  window.addEventListener('velktrade:inventory-tools-refresh', () => window.setTimeout(openFolder, 250));
}

installFolderDeepLinkOpener();
