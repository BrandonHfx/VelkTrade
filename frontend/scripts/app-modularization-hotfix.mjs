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

function removeFunction(name) {
  const regex = new RegExp(`\\nfunction\\s+${name}\\s*\\([^)]*\\)\\s*{[\\s\\S]*?\\n}\\n`, 'm');
  if (!regex.test(source)) return;
  source = source.replace(regex, '\n');
  changed = true;
}

addImport("import AppTopbar from './app/AppTopbar.jsx';");
addImport("import TradeRoomView from './app/TradeRoomView.jsx';");
addImport("import { normalizeIcInput } from './utils/format.js';");
addImport("import { clearUserDeepLinkUrl, getAppHomeUrl, getInitialRouteFromUrl, makeRoomPath, makeUserProfilePath } from './utils/routes.js';");
addImport("import { normalizeIds, parseDraggedItemId, userIsAdmin } from './utils/trade.js';");

removeFunction('parseDraggedItemId');
removeFunction('normalizeIds');
removeFunction('normalizeIcInput');
removeFunction('getInitialRouteFromUrl');
removeFunction('getAppHomeUrl');
removeFunction('clearUserDeepLinkUrl');
removeFunction('makeRoomPath');
removeFunction('makeUserProfilePath');
removeFunction('userIsAdmin');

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
