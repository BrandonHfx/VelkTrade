export function asArray(value) {
  return Array.isArray(value) ? value : [];
}

export function uniqueNumbers(values) {
  return Array.from(new Set(asArray(values).map(Number))).filter(Number.isFinite);
}
