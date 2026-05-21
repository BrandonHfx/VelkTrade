import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const inventoryPath = path.resolve(__dirname, '../src/components/Inventory.jsx');
let source = fs.readFileSync(inventoryPath, 'utf8');
let changed = false;

const oldSetFolders = `setFolders(Array.isArray(data.folders) ? data.folders : []);`;
const newSetFolders = `const nextFolders = Array.isArray(data.folders) ? data.folders : [];
      setFolders(nextFolders);

      const params = new URLSearchParams(window.location.search);
      const requestedFolderId = String(params.get('folder') || params.get('folderId') || params.get('openFolder') || '').trim();
      if (requestedFolderId && nextFolders.some(folder => String(folder.id) === requestedFolderId)) {
        setOpenFolderIds(current => current.map(String).includes(requestedFolderId) ? current : [...current, requestedFolderId]);
        window.setTimeout(() => {
          const folderNode = document.querySelector('[data-folder-id="' + CSS.escape(requestedFolderId) + '"]');
          if (folderNode) {
            folderNode.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
            folderNode.classList.add('velktrade-folder-deeplink-highlight');
            window.setTimeout(() => folderNode.classList.remove('velktrade-folder-deeplink-highlight'), 3200);
          }
          try {
            const nextUrl = new URL(window.location.href);
            nextUrl.searchParams.delete('folder');
            nextUrl.searchParams.delete('folderId');
            nextUrl.searchParams.delete('openFolder');
            window.history.replaceState(window.history.state || {}, '', nextUrl.pathname + nextUrl.search + nextUrl.hash);
          } catch {}
        }, 450);
      }`;

const oldPatchedMarker = `requestedFolderId && nextFolders.some`;
const oldPatchedBlock = /const nextFolders = Array\.isArray\(data\.folders\) \? data\.folders : \[\];[\s\S]*?\n\s*}\n\s*}\n\s*catch \{\n\s*setFolders\(\[\]\);\n\s*}/m;

if (source.includes(oldSetFolders)) {
  source = source.replace(oldSetFolders, newSetFolders);
  changed = true;
} else if (source.includes(oldPatchedMarker) && !source.includes("nextUrl.searchParams.delete('folder')")) {
  source = source.replace(
    `window.setTimeout(() => {
          const folderNode = document.querySelector('[data-folder-id="' + CSS.escape(requestedFolderId) + '"]');
          if (folderNode) {
            folderNode.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
            folderNode.classList.add('velktrade-folder-deeplink-highlight');
            window.setTimeout(() => folderNode.classList.remove('velktrade-folder-deeplink-highlight'), 3200);
          }
        }, 450);`,
    `window.setTimeout(() => {
          const folderNode = document.querySelector('[data-folder-id="' + CSS.escape(requestedFolderId) + '"]');
          if (folderNode) {
            folderNode.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
            folderNode.classList.add('velktrade-folder-deeplink-highlight');
            window.setTimeout(() => folderNode.classList.remove('velktrade-folder-deeplink-highlight'), 3200);
          }
          try {
            const nextUrl = new URL(window.location.href);
            nextUrl.searchParams.delete('folder');
            nextUrl.searchParams.delete('folderId');
            nextUrl.searchParams.delete('openFolder');
            window.history.replaceState(window.history.state || {}, '', nextUrl.pathname + nextUrl.search + nextUrl.hash);
          } catch {}
        }, 450);`
  );
  changed = true;
}

if (changed) {
  fs.writeFileSync(inventoryPath, source);
  console.log('[inventory-folder-deeplink-hotfix] Patched Inventory folder deeplinks.');
} else {
  console.log('[inventory-folder-deeplink-hotfix] No Inventory changes needed.');
}
