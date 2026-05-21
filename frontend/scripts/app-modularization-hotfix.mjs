import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appPath = path.resolve(__dirname, '../src/App.jsx');
let source = fs.readFileSync(appPath, 'utf8');
let changed = false;

function addImport(importLine) {
  if (source.includes(importLine)) return;
  const marker = "import UnifiedItemExperience from './components/UnifiedItemExperience.jsx';";
  if (source.includes(marker)) {
    source = source.replace(marker, `${marker}\n${importLine}`);
    changed = true;
  }
}

function removeImportLine(pattern, label) {
  const next = source.replace(pattern, '');
  if (next !== source) {
    source = next;
    changed = true;
    console.log(`[app-modularization-hotfix] Removed ${label}.`);
  }
}

addImport("import AppTopbar from './app/AppTopbar.jsx';");
addImport("import TradeRoomView from './app/TradeRoomView.jsx';");

removeImportLine(/^import\s+\{\s*normalizeIcInput\s*\}\s+from\s+['"]\.\/utils\/format\.js['"];\n/m, 'format utility import');
removeImportLine(/^import\s+\{\s*clearUserDeepLinkUrl,\s*getAppHomeUrl,\s*getInitialRouteFromUrl,\s*makeRoomPath,\s*makeUserProfilePath\s*\}\s+from\s+['"]\.\/utils\/routes\.js['"];\n/m, 'routes utility import');
removeImportLine(/^import\s+\{\s*normalizeIds,\s*parseDraggedItemId,\s*userIsAdmin\s*\}\s+from\s+['"]\.\/utils\/trade\.js['"];\n/m, 'trade utility import');

const oldTopbarRegex = /<header className="topbar">[\s\S]*?<\/header>/m;
const newTopbar = `<AppTopbar
          user={user}
          isAdmin={isAdmin}
          view={view}
          room={room}
          onDashboard={returnToDashboard}
          onProfile={viewMyProfile}
          onLogin={() => setView('login')}
          onLeaveRoom={leaveRoom}
          onLogout={logout}
        />`;

if (oldTopbarRegex.test(source) && !source.includes('<AppTopbar')) {
  source = source.replace(oldTopbarRegex, newTopbar);
  changed = true;
}

if (changed) {
  fs.writeFileSync(appPath, source);
  console.log('[app-modularization-hotfix] Applied App modularization patch.');
} else {
  console.log('[app-modularization-hotfix] No App modularization changes needed.');
}
