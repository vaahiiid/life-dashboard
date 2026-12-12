export function str(fd: FormData, k: string) {
  return String(fd.get(k) ?? "").trim();
}
export function date(fd: FormData, k: string) {
  const v = str(fd, k);
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}
export function pct(fd: FormData, k: string) {
  const n = Math.round(Number(str(fd, k)));
  return Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 0;
}
export function money(fd: FormData, k: string) {
  const n = Number(str(fd, k).replace(/[£,\s]/g, ""));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}
export function uuidOrNull(fd: FormData, k: string) {
  const v = str(fd, k);
  return /^[0-9a-f-]{36}$/i.test(v) ? v : null;
}
