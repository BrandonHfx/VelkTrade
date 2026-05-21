import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appPath = path.resolve(__dirname, '../src/App.jsx');
let source = fs.readFileSync(appPath, 'utf8');
let changed = false;

function replaceRegex(regex, replacement, label) {
  if (!regex.test(source)) return;
  source = source.replace(regex, replacement);
  changed = true;
  console.log(`[app-dnd-safety-hotfix] Patched ${label}.`);
}

replaceRegex(
  /function\s+tradeCollisionDetection\s*\(args\)\s*{[\s\S]*?const\s+pointerCollisions\s*=\s*pointerWithin\(args\);[\s\S]*?if\s*\(pointerCollisions\.length\s*>\s*0\)\s*return\s+pointerCollisions;[\s\S]*?return\s+rectIntersection\(args\);[\s\S]*?}/,
  `function tradeCollisionDetection(args) {
  const pointerCollisions = Array.isArray(pointerWithin(args)) ? pointerWithin(args) : [];
  if (pointerCollisions.length > 0) return pointerCollisions;
  return Array.isArray(rectIntersection(args)) ? rectIntersection(args) : [];
}`,
  'tradeCollisionDetection'
);

replaceRegex(
  /function\s+normalizeIds\s*\(ids\)\s*{\s*return\s+Array\.from\(new\s+Set\(\(ids\s*\|\|\s*\[\]\)\.map\(Number\)\)\)\.filter\(Number\.isFinite\);\s*}/,
  `function normalizeIds(ids) {
  return Array.from(new Set((Array.isArray(ids) ? ids : []).map(Number))).filter(Number.isFinite);
}`,
  'normalizeIds'
);

replaceRegex(
  /function\s+otherPlayer\s*\(\)\s*{\s*if\s*\(!room\s*\|\|\s*!user\)\s*return\s+null;\s*return\s+room\.players\.find\(player\s*=>\s*Number\(player\.id\)\s*!==\s*Number\(user\.id\)\);\s*}/,
  `function otherPlayer() {
    if (!room || !user) return null;
    return (Array.isArray(room.players) ? room.players : []).find(player => Number(player.id) !== Number(user.id)) || null;
  }`,
  'otherPlayer'
);

replaceRegex(
  /if\s*\(data\.room\?\.players\)\s*{\s*const\s+otherPlayer\s*=\s*data\.room\.players\.find\(player\s*=>\s*Number\(player\.id\)\s*!==\s*Number\(userRef\.current\?\.id\)\);/,
  `if (Array.isArray(data.room?.players)) {
      const otherPlayer = data.room.players.find(player => Number(player.id) !== Number(userRef.current?.id));`,
  'loadRoom players guard'
);

replaceRegex(
  /function\s+ownOfferedIds\s*\(\)\s*{\s*if\s*\(!room\s*\|\|\s*!user\)\s*return\s+\[\];\s*return\s+normalizeIds\(room\.offers\?\.\[user\.id\]\s*\|\|\s*\[\]\);\s*}/,
  `function ownOfferedIds() {
    if (!room || !user) return [];
    return normalizeIds(room.offers?.[user.id] || []);
  }`,
  'ownOfferedIds'
);

if (changed) {
  fs.writeFileSync(appPath, source);
  console.log('[app-dnd-safety-hotfix] Wrote App.jsx safety patches.');
} else {
  console.log('[app-dnd-safety-hotfix] No App.jsx changes needed.');
}

await import('./app-room-guard-hotfix.mjs');
await import('./inventory-folder-deeplink-hotfix.mjs');
