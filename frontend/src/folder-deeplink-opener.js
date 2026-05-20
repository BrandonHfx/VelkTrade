function installFolderDeepLinkOpener() {
  if (typeof window === 'undefined' || window.__VELKTRADE_FOLDER_DEEPLINK_OPENER__) return;
  window.__VELKTRADE_FOLDER_DEEPLINK_OPENER__ = true;

  const uMatch = window.location.pathname.match(/^(.*\/VelkTrade)?\/u\/([^/?#]+)/i) || window.location.pathname.match(/^\/u\/([^/?#]+)/i);
  if (uMatch) {
    const basePrefix = uMatch[1] || '/VelkTrade';
    const username = decodeURIComponent(uMatch[2] || uMatch[1] || '').trim();
    if (username) {
      const nextPath = `${basePrefix.replace(/\/$/, '')}/user/${encodeURIComponent(username)}`;
      window.history.replaceState({}, '', `${nextPath}${window.location.search}${window.location.hash}`);
    }
  }

  const params = new URLSearchParams(window.location.search);
  const folderId = String(params.get('folder') || params.get('folderId') || params.get('openFolder') || '').trim();
  if (!folderId) return;

  let attempts = 0;
  const maxAttempts = 90;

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
      }, 220);
      return true;
    }
    return false;
  }

  if (openFolder()) return;
  const timer = window.setInterval(() => {
    if (openFolder() || attempts >= maxAttempts) window.clearInterval(timer);
  }, 250);

  window.addEventListener('velktrade:folders-changed', () => window.setTimeout(openFolder, 250));
}

installFolderDeepLinkOpener();
