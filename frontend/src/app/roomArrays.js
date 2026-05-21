export function safeList(value) {
  return Array.isArray(value) ? value : [];
}

export function safeObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

export function uniqueNumberList(value) {
  return Array.from(new Set(safeList(value).map(Number))).filter(Number.isFinite);
}
