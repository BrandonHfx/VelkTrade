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
        }, 450);
      }`;

if (source.includes(oldSetFolders) && !source.includes('requestedFolderId && nextFolders.some')) {
  source = source.replace(oldSetFolders, newSetFolders);
  changed = true;
}

if (changed) {
  fs.writeFileSync(inventoryPath, source);
  console.log('[inventory-folder-deeplink-hotfix] Patched Inventory folder deeplinks.');
} else {
  console.log('[inventory-folder-deeplink-hotfix] No Inventory changes needed.');
}
