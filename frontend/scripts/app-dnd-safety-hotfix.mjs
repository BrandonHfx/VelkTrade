import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appPath = path.resolve(__dirname, '../src/App.jsx');
let source = fs.readFileSync(appPath, 'utf8');
let changed = false;

const unsafeCollision = `function tradeCollisionDetection(args) {\n  const pointerCollisions = pointerWithin(args);\n  if (pointerCollisions.length > 0) return pointerCollisions;\n  return rectIntersection(args);\n}`;

const safeCollision = `function tradeCollisionDetection(args) {\n  const pointerCollisions = Array.isArray(pointerWithin(args)) ? pointerWithin(args) : [];\n  if (pointerCollisions.length > 0) return pointerCollisions;\n  return Array.isArray(rectIntersection(args)) ? rectIntersection(args) : [];\n}`;

if (source.includes(unsafeCollision)) {
  source = source.replace(unsafeCollision, safeCollision);
  changed = true;
}

const unsafeNormalizeIds = `function normalizeIds(ids) {\n  return Array.from(new Set((ids || []).map(Number))).filter(Number.isFinite);\n}`;

const safeNormalizeIds = `function normalizeIds(ids) {\n  return Array.from(new Set((Array.isArray(ids) ? ids : []).map(Number))).filter(Number.isFinite);\n}`;

if (source.includes(unsafeNormalizeIds)) {
  source = source.replace(unsafeNormalizeIds, safeNormalizeIds);
  changed = true;
}

const unsafeOtherPlayer = `function otherPlayer() {\n    if (!room || !user) return null;\n    return room.players.find(player => Number(player.id) !== Number(user.id));\n  }`;

const safeOtherPlayer = `function otherPlayer() {\n    if (!room || !user) return null;\n    return (Array.isArray(room.players) ? room.players : []).find(player => Number(player.id) !== Number(user.id)) || null;\n  }`;

if (source.includes(unsafeOtherPlayer)) {
  source = source.replace(unsafeOtherPlayer, safeOtherPlayer);
  changed = true;
}

if (changed) {
  fs.writeFileSync(appPath, source);
  console.log('[app-dnd-safety-hotfix] Patched App.jsx defensive trade helpers.');
} else {
  console.log('[app-dnd-safety-hotfix] No App.jsx changes needed.');
}
