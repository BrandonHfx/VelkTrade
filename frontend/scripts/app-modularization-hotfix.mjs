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

function removeBlock(block) {
  if (!source.includes(block)) return;
  source = source.replace(`${block}\n\n`, '');
  changed = true;
}

addImport("import AppTopbar from './app/AppTopbar.jsx';");
addImport("import TradeRoomView from './app/TradeRoomView.jsx';");
addImport("import { normalizeIcInput } from './utils/format.js';");
addImport("import { clearUserDeepLinkUrl, getAppHomeUrl, getInitialRouteFromUrl, makeRoomPath, makeUserProfilePath } from './utils/routes.js';");
addImport("import { normalizeIds, parseDraggedItemId, userIsAdmin } from './utils/trade.js';");

removeBlock(`function parseDraggedItemId(active) {
  const dataItemId = active?.data?.current?.itemId;
  if (dataItemId !== undefined && dataItemId !== null) {
    const itemId = Number(dataItemId);
    return Number.isFinite(itemId) ? itemId : null;
  }

  const raw = String(active?.id || '');
  const cleaned = raw.replace(/^(inventory-item|offer-item|inv|offer|own|their|selected)-/, '');
  const itemId = Number(cleaned);

  return Number.isFinite(itemId) ? itemId : null;
}`);

removeBlock(`function normalizeIds(ids) {
  return Array.from(new Set((ids || []).map(Number))).filter(Number.isFinite);
}`);

removeBlock(`function normalizeIcInput(value) {
  const raw = String(value || '').trim().replace(/^\\$\\s*/, '');
  if (!raw) return '';

  const withoutIc = raw.replace(/\\bic\\b/ig, '').trim();

  if (/^\\d+(\\.\\d+)?$/.test(withoutIc.replace(/,/g, ''))) {
    const [whole, decimal] = withoutIc.replace(/,/g, '').split('.');
    const withCommas = whole.replace(/\\B(?=(\\d{3})+(?!\\d))/g, ',');
    return `${decimal !== undefined ? `${withCommas}.${decimal}` : withCommas} IC`;
  }

  if (/^\\d+(\\.\\d+)?\\s*[kmb]$/i.test(withoutIc)) {
    return `${withoutIc} IC`;
  }

  if (/\\bic\\b/i.test(raw)) {
    return raw.replace(/\\bic\\b/i, 'IC');
  }

  return `${raw} IC`;
}`);

removeBlock(`function getInitialRouteFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const queryRoom = params.get('room');
  const queryUser = params.get('user');

  if (queryRoom) return { type: 'room', value: queryRoom.trim() };
  if (queryUser) return { type: 'user', value: queryUser.trim() };

  const roomMatch = window.location.pathname.match(/(?:\\/VelkTrade)?\\/room\\/([a-zA-Z0-9_-]+)/i);
  if (roomMatch?.[1]) return { type: 'room', value: roomMatch[1] };

  const userMatch = window.location.pathname.match(/(?:\\/VelkTrade)?\\/user\\/([^\\/?#]+)/i);
  if (userMatch?.[1]) return { type: 'user', value: decodeURIComponent(userMatch[1]) };

  return { type: '', value: '' };
}`);

removeBlock(`function getAppHomeUrl() {
  const base = import.meta.env.BASE_URL || '/';
  const cleanBase = base.endsWith('/') ? base : `${base}/`;
  return `${window.location.origin}${cleanBase}`;
}`);

removeBlock(`function clearUserDeepLinkUrl() {
  const params = new URLSearchParams(window.location.search);
  const isUserQuery = params.has('user');
  const isUserPath = /(?:\\/VelkTrade)?\\/user\\/([^\\/?#]+)/i.test(window.location.pathname);

  if (isUserQuery || isUserPath) {
    window.history.replaceState({}, '', getAppHomeUrl());
  }
}`);

removeBlock(`function makeRoomPath(roomId) {
  const base = import.meta.env.BASE_URL || '/';
  const cleanBase = base.endsWith('/') ? base.slice(0, -1) : base;
  return `${window.location.origin}${cleanBase}/room/${roomId}`;
}`);

removeBlock(`function makeUserProfilePath(username) {
  const base = import.meta.env.BASE_URL || '/';
  const cleanBase = base.endsWith('/') ? base.slice(0, -1) : base;
  return `${window.location.origin}${cleanBase}/user/${encodeURIComponent(username)}`;
}`);

removeBlock(`function userIsAdmin(user) {
  const username = String(user?.username || '').trim().toLowerCase();
  return Boolean(
    user?.isAdmin ||
    user?.is_admin ||
    user?.admin ||
    user?.isDeveloper ||
    user?.is_developer ||
    user?.role === 'admin' ||
    user?.role === 'developer' ||
    user?.highestBadge === 'admin' ||
    user?.highestBadge === 'developer' ||
    username === 'salt' ||
    username === 'velkon'
  );
}`);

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
