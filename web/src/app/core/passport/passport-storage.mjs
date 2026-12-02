const KEY = 'radialla.passport.v1';
export function readPassport(storage = () => localStorage) {
  try {
    const value = JSON.parse(storage().getItem(KEY) || '{}');
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(
      Object.entries(value).filter(
        ([code, count]) => /^[A-Z]{2}$/.test(code) && Number.isSafeInteger(count) && count > 0,
      ),
    );
  } catch {
    return {};
  }
}
export function writePassport(value, storage = () => localStorage) {
  try {
    storage().setItem(KEY, JSON.stringify(value));
  } catch {}
}
export function sortPassport(countries, counts, language = 'en') {
  return [...countries].sort(
    (a, b) =>
      (counts[b.code] || 0) - (counts[a.code] || 0) || a.label.localeCompare(b.label, language),
  );
}
