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

addImport("import AppTopbar from './app/AppTopbar.jsx';");
addImport("import TradeRoomView from './app/TradeRoomView.jsx';");

const oldTopbar = `<header className="topbar">
          <div>
            <h1>VelkTrade</h1>
            <p>{user ? \`Logged in as ${user.username}${isAdmin ? ' · Admin' : ''}\` : 'Viewing as guest'}</p>
          </div>

          <div className="inline-controls">
            {view !== 'dashboard' && user && (
              <button className="ghost" onClick={returnToDashboard}>Dashboard</button>
            )}

            {user && (
              <button className="ghost" onClick={viewMyProfile}>Profile</button>
            )}

            {view === 'userProfile' && !user && (
              <button onClick={() => setView('login')}>Login / Register</button>
            )}

            {room && (
              <button className="ghost danger" onClick={leaveRoom}>Exit Room</button>
            )}

            {user && <button onClick={logout}>Logout</button>}
          </div>
        </header>`;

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

if (source.includes(oldTopbar)) {
  source = source.replace(oldTopbar, newTopbar);
  changed = true;
}

if (changed) {
  fs.writeFileSync(appPath, source);
  console.log('[app-modularization-hotfix] Applied App modularization patch.');
} else {
  console.log('[app-modularization-hotfix] No App modularization changes needed.');
}
