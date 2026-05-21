function installPersistentFolderDeeplink() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__VELKTRADE_PERSISTENT_FOLDER_DEEPLINK__) return;
  window.__VELKTRADE_PERSISTENT_FOLDER_DEEPLINK__ = true;

  const params = new URLSearchParams(window.location.search);
  const targetFolderId = String(params.get('folder') || params.get('folderId') || params.get('openFolder') || '').trim();
  if (!targetFolderId) return;

  let openedOnce = false;
  let lastOpenAt = 0;
  let stopTimer = null;
  let interval = null;
  let observer = null;

  function folderSelector() {
    if (window.CSS?.escape) return `[data-folder-id="${CSS.escape(targetFolderId)}"]`;
    return `[data-folder-id="${targetFolderId.replace(/"/g, '\\"')}"]`;
  }

  function isFolderOpen(folder) {
    return folder?.getAttribute('data-folder-open') === 'true' ||
      folder?.classList?.contains('open') ||
      folder?.classList?.contains('folder-is-open');
  }

  function findFolder() {
    return document.querySelector(folderSelector());
  }

  function clickFolder(folder) {
    const button = folder.querySelector('.inventory-folder-cover') ||
      folder.querySelector('button[aria-expanded]') ||
      folder.querySelector('button');
    if (!button) return false;
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
    return true;
  }

  function stripFolderQuery() {
    try {
      const next = new URL(window.location.href);
      next.searchParams.delete('folder');
      next.searchParams.delete('folderId');
      next.searchParams.delete('openFolder');
      window.history.replaceState(window.history.state || {}, '', `${next.pathname}${next.search}${next.hash}`);
    } catch {}
  }

  function cleanup() {
    if (interval) window.clearInterval(interval);
    if (stopTimer) window.clearTimeout(stopTimer);
    observer?.disconnect?.();
    interval = null;
    stopTimer = null;
    observer = null;
  }

  function scrollFolder(folder) {
    window.setTimeout(() => {
      const current = findFolder() || folder;
      if (!current) return;
      current.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
      current.classList.add('velktrade-folder-deeplink-highlight');
      window.setTimeout(() => current.classList.remove('velktrade-folder-deeplink-highlight'), 3600);
    }, 300);
  }

  function finish(folder) {
    openedOnce = true;
    scrollFolder(folder);
    window.dispatchEvent(new CustomEvent('velktrade:folder-deeplink-opened', { detail: { folderId: targetFolderId } }));
    window.setTimeout(() => {
      stripFolderQuery();
      cleanup();
    }, 900);
  }

  function tryOpenFolder() {
    if (openedOnce) return true;
    const folder = findFolder();
    if (!folder) return false;

    const now = Date.now();
    if (!isFolderOpen(folder) && now - lastOpenAt > 500) {
      lastOpenAt = now;
      clickFolder(folder);
    }

    if (isFolderOpen(folder)) {
      finish(folder);
      return true;
    }

    return false;
  }

  interval = window.setInterval(tryOpenFolder, 350);
  observer = new MutationObserver(() => tryOpenFolder());
  observer.observe(document.documentElement, { childList: true, subtree: true });

  window.addEventListener('velktrade:folders-changed', () => window.setTimeout(tryOpenFolder, 100));
  window.addEventListener('velktrade:inventory-tools-refresh', () => window.setTimeout(tryOpenFolder, 100));

  stopTimer = window.setTimeout(cleanup, 120000);

  window.addEventListener('beforeunload', cleanup, { once: true });

  tryOpenFolder();
}

installPersistentFolderDeeplink();
