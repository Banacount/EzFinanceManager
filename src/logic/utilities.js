
export function isNumericString(str) {
  if (typeof str !== 'string') return false;
  return str.trim() !== '' && Number.isFinite(Number(str));
}
