import { TARIFFS } from '../data/tariffs.js';

export const DEFAULT_RULES = {
  inZone: 5,              // ongkir dalam satu zona / dalam kota
  extraPattern: [2, 1, 2], // tambahan untuk titik ke-2, ke-3, ke-4, lalu berulang
  waitFee: 2,             // per 30 menit penuh
  cakeFee: 2,
};

// Antar bagian Galung belum ada barisnya di tabel, jadi dihitung dalam satu zona.
const GALUNG = new Set(['galung-selatan', 'galung-barat', 'galung-utara']);

const index = new Map();
for (const row of TARIFFS) {
  for (const a of row.fromIds) {
    if (row.skip.includes(a)) continue;
    for (const b of row.toIds) if (!index.has(`${a}>${b}`)) index.set(`${a}>${b}`, row);
  }
}

const roundEven = (n) => (n % 2 ? n + 1 : n);

/** Tempat di dalam zona: id -> { zone, fare }. fare = ongkir khusus dari kota, kosong berarti ikut zona. */
export const PLACES = new Map();

function placeFare(from, to, rules) {
  const a = PLACES.get(from), b = PLACES.get(to), za = a ? a.zone : from, zb = b ? b.zone : to;
  const inZone = { price: rules.inZone, nego: false, source: 'dalam-zona' };
  if (from === to) return inZone;
  if (a?.fare == null && b?.fare == null) return za && zb ? baseFare(za, zb, rules) : { price: null, nego: true, source: 'perkiraan' };
  if (za && za === zb && za !== 'kota') return inZone;
  if (za === 'kota' && a?.fare == null) return { price: b.fare, nego: false, source: 'khusus' };
  if (zb === 'kota' && b?.fare == null) return { price: a.fare, nego: false, source: 'khusus' };
  const city = (p, z) => (p?.fare != null ? { price: p.fare, nego: false } : cityFare(z, rules));
  return estimate(city(a, za), city(b, zb), rules);
}

/** Ongkir dasar satu rute. price null berarti harus dinego. */
export function baseFare(from, to, rules = DEFAULT_RULES) {
  if (PLACES.has(from) || PLACES.has(to)) return placeFare(from, to, rules);
  const direct = index.get(`${from}>${to}`);
  if (direct) return { price: direct.price, nego: direct.nego, source: 'tabel', row: direct };
  if (from === to) return { price: rules.inZone, nego: false, source: 'dalam-zona' };
  const back = index.get(`${to}>${from}`);
  if (back) return { price: back.price, nego: back.nego, source: 'balik', row: back };
  if (GALUNG.has(from) && GALUNG.has(to)) return { price: rules.inZone, nego: false, source: 'perkiraan' };

  return estimate(cityFare(from, rules), cityFare(to, rules), rules);
}

function estimate(a, b, rules) {
  // Cara admin: 8 + 8 = 11, dibulatkan jadi 12. Artinya dua ongkir dari kota
  // dijumlahkan lalu dikurangi ongkir dalam kota (5), hasil ganjil naik ke genap.
  const nego = a.nego || b.nego;
  if (a.price == null || b.price == null) return { price: null, nego: true, source: 'perkiraan' };
  return { price: roundEven(a.price + b.price - rules.inZone), nego, source: 'perkiraan' };
}

function cityFare(id, rules) {
  if (id === 'kota') return { price: rules.inZone, nego: false };
  const row = index.get(`kota>${id}`);
  return row ? { price: row.price, nego: row.nego } : { price: null, nego: true };
}

/** Total tambahan untuk sejumlah titik. 1 titik = 0. */
export function extraPoints(points, pattern = DEFAULT_RULES.extraPattern) {
  let sum = 0;
  for (let i = 0; i < points - 1; i++) sum += pattern[i % pattern.length];
  return sum;
}

/** Hitung satu order: beberapa titik jemput dan/atau titik antar. */
export function quote({ pickups, drops, waitMinutes = 0, cake = false, up = 0 }, rules = DEFAULT_RULES) {
  const p = pickups.filter(Boolean), d = drops.filter(Boolean);
  if (!p.length || !d.length) return null;

  // Rute termahal jadi ongkir dasar, titik lain masuk sebagai tambahan titik.
  let base = null;
  for (const from of p) for (const to of d) {
    const fare = { ...baseFare(from, to, rules), from, to };
    const rank = (f) => (f.price == null ? Infinity : f.price);
    if (!base || rank(fare) > rank(base)) base = fare;
  }

  const points = p.length + d.length - 1;
  const lines = [];
  const extra = extraPoints(points, rules.extraPattern);
  if (extra) lines.push({ key: 'points', label: `${points} titik`, amount: extra });
  const waits = Math.floor(Math.max(0, waitMinutes) / 30);
  if (waits) lines.push({ key: 'wait', label: `Menunggu ${waits * 30} menit`, amount: waits * rules.waitFee });
  if (cake) lines.push({ key: 'cake', label: 'Kue tart / ulang tahun', amount: rules.cakeFee });
  if (up > 0) lines.push({ key: 'up', label: 'Up ongkir', amount: up });

  const addons = lines.reduce((s, l) => s + l.amount, 0);
  return { base, points, lines, addons, nego: base.nego, total: base.price == null ? null : base.price + addons };
}

export const rupiah = (k) => 'Rp' + (k * 1000).toLocaleString('id-ID');
export const short = (fare) => (fare.price == null ? 'Nego' : `${fare.price}K`);
