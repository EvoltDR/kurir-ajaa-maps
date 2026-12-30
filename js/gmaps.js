// Sambungan ke aplikasi Google Maps lewat tautan resmi, tanpa kunci API.
const at = (z) => `${z.lat},${z.lng}`;
export const placeUrl = (z) => 'https://www.google.com/maps/search/?' + new URLSearchParams({ api: '1', query: at(z) });

export const searchUrl = (text) => 'https://www.google.com/maps/search/?' + new URLSearchParams({ api: '1', query: text });

/** Rute melewati semua titik sesuai urutan. */
export function routeUrl(points) {
  const q = new URLSearchParams({ api: '1', origin: at(points[0]), destination: at(points.at(-1)) });
  if (points.length > 2) q.set('waypoints', points.slice(1, -1).map(at).join('|'));
  return 'https://www.google.com/maps/dir/?' + q;
}

/** Baca koordinat dari teks "-3.54, 118.96" atau tautan panjang Google Maps. */
export function parsePlace(text) {
  let t = String(text).trim();
  try { t = decodeURIComponent(t); } catch { /* pakai teks apa adanya */ }
  const n = '(-?\\d{1,3}\\.\\d+)';
  const m = t.match(new RegExp(`!3d${n}!4d${n}`)) // titik tempat, lebih tepat daripada pusat layar
    || t.match(new RegExp(`[?&](?:q|query|ll|destination)=${n},\\s*\\+?${n}`))
    || t.match(new RegExp(`/search/${n},\\s*\\+?${n}`))
    || t.match(new RegExp(`@${n},${n}`))
    || t.match(new RegExp(`^\\(?${n}\\s*[,;\\s]\\s*${n}\\)?$`));
  if (!m) return null;
  const lat = Number(m[1]), lng = Number(m[2]);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}
export const isShortLink = (text) => /(maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(text);
