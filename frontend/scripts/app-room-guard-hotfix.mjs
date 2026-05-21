import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appPath = path.resolve(__dirname, '../src/App.jsx');
let source = fs.readFileSync(appPath, 'utf8');
let changed = false;

function patch(find, replace, label) {
  if (!source.includes(find)) return;
  source = source.replace(find, replace);
  changed = true;
  console.log(`[app-room-guard-hotfix] Patched ${label}.`);
}

patch(
`function ownOfferedIds() {
    if (!room || !user) return [];
    return normalizeIds(room.offers?.[user.id] || []);
  }`,
`function ownOfferedIds() {
    if (!room || !user) return [];
    const offers = room.offers && typeof room.offers === 'object' ? room.offers : {};
    return normalizeIds(offers[user.id] || offers[String(user.id)] || []);
  }`,
'ownOfferedIds'
);

patch(
`function otherOfferedIds() {
    const other = otherPlayer();
    if (!room || !other) return [];
    return normalizeIds(room.offers?.[other.id] || []);
  }`,
`function otherOfferedIds() {
    const other = otherPlayer();
    if (!room || !other) return [];
    const offers = room.offers && typeof room.offers === 'object' ? room.offers : {};
    return normalizeIds(offers[other.id] || offers[String(other.id)] || []);
  }`,
'otherOfferedIds'
);

patch(
`return room.players.find(player => Number(player.id) !== Number(user.id));`,
`return (Array.isArray(room.players) ? room.players : []).find(player => Number(player.id) !== Number(user.id)) || null;`,
'otherPlayer array guard'
);

if (source.includes('room.players.map(')) {
  source = source.replaceAll('room.players.map(', '(Array.isArray(room.players) ? room.players : []).map(');
  changed = true;
  console.log('[app-room-guard-hotfix] Patched room.players.map.');
}

if (changed) {
  fs.writeFileSync(appPath, source);
  console.log('[app-room-guard-hotfix] Wrote App.jsx room guards.');
} else {
  console.log('[app-room-guard-hotfix] No room guard changes needed.');
}
