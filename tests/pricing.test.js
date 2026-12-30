import test from 'node:test';
import assert from 'node:assert/strict';
import { baseFare, extraPoints, quote, DEFAULT_RULES } from '../js/pricing.js';
import { ZONES } from '../data/zones.js';
import { TARIFFS } from '../data/tariffs.js';

test('contoh admin: Lembang + minuman di kota, antar ke Camba = 14K', () => {
  const q = quote({ pickups: ['lembang', 'kota'], drops: ['camba'] });
  assert.equal(q.base.price, 12);
  assert.equal(q.total, 14);
});
test('contoh admin: jemput di kota antar ke Lutang tetap 10K', () =>
  assert.equal(quote({ pickups: ['kota'], drops: ['lutang'] }).total, 10));
test('dua zona 8K tanpa baris tabel: 8 + 8 = 11, jadi 12', () => {
  const f = baseFare('pullaewa', 'camba');
  assert.deepEqual([f.price, f.source], [12, 'perkiraan']);
});
test('pola 2-1-2 berulang', () =>
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map((n) => extraPoints(n)), [0, 2, 3, 5, 7, 8, 10]));
test('dalam satu zona 5K', () =>
  assert.deepEqual([1, 2, 3].map((n) => quote({ pickups: ['lembang'], drops: Array(n).fill('lembang') }).total), [5, 7, 8]));
test('menunggu per 30 menit penuh dan kue', () => {
  assert.equal(quote({ pickups: ['kota'], drops: ['lembang'], waitMinutes: 29 }).total, 7);
  assert.equal(quote({ pickups: ['kota'], drops: ['lembang'], waitMinutes: 60, cake: true }).total, 13);
});
test('nego', () => {
  assert.equal(quote({ pickups: ['kota'], drops: ['petoosang'] }).total, null);
  const q = quote({ pickups: ['kota'], drops: ['pamboang'] });
  assert.deepEqual([q.total, q.nego], [20, true]);
});
test('baris Lutang menang atas TLM/MLG/LTG', () => {
  assert.equal(baseFare('lutang', 'camba').price, 12);
  assert.equal(baseFare('talumung', 'camba').price, 13);
});
test('data lengkap: 120 baris, id valid, tidak ada harga bertabrakan', () => {
  assert.equal(TARIFFS.length, 120); // nomor 62 dipakai dua kali di tabel asli
  const ids = new Set(ZONES.map((z) => z.id));
  assert.equal(ids.size, ZONES.length);
  const seen = new Map();
  for (const r of TARIFFS) for (const a of r.fromIds) for (const b of r.toIds) {
    assert.ok(ids.has(a) && ids.has(b), `${a}>${b}`);
    if (r.skip.includes(a)) continue;
    const k = `${a}>${b}`;
    if (seen.has(k)) assert.equal(seen.get(k), r.price, k);
    seen.set(k, r.price);
  }
  for (const a of ids) for (const b of ids) assert.ok(baseFare(a, b, DEFAULT_RULES));
});

test('up ongkir manual ditambahkan ke total, order lama tanpa up tetap sama', () => {
  assert.equal(quote({ pickups: ['kota'], drops: ['lutang'], up: 2 }).total, 12);
  assert.equal(quote({ pickups: ['lembang', 'kota'], drops: ['camba'], up: 1 }).total, 15);
  assert.equal(quote({ pickups: ['kota'], drops: ['lutang'] }).lines.length, 0);
});

test('BTN Adzalina 7K dari kota', () => {
  assert.equal(quote({ pickups: ['kota'], drops: ['adzalina'] }).total, 7);
});

test('tabel tarif tampil dengan nama lengkap, singkatan tetap bisa dicari', () => {
  for (const t of TARIFFS) for (const text of [t.from, t.to]) {
    assert.ok(text && text !== text.toUpperCase(), `${t.no}: ${text}`);
    assert.ok(!/\b(PER\.|TLM|MLG|LTG|TNP|DTG\d|DETENG\d|PASGAR|GPL|GL\.|DISBUDPAR|PARANG2)/i.test(text), `${t.no}: ${text}`);
  }
  assert.ok(TARIFFS.some((t) => t.asli.includes('GPL') && t.to === 'Griya Pesona Lembang'));
});

test('Galung zona 7K dari kota, Baruga 10K', () => {
  for (const g of ['galung-selatan', 'galung-barat', 'galung-utara']) {
    assert.equal(baseFare('kota', g).price, 7);
    assert.equal(baseFare(g, 'kota').price, 7);
  }
  assert.equal(baseFare('kota', 'baruga').price, 10);
});

test('tempat ikut ongkir zonanya, atau memakai ongkir khusus', async () => {
  const { PLACES, baseFare: fare, quote: q, DEFAULT_RULES: r } = await import('../js/pricing.js');
  PLACES.set('p:1', { zone: 'adzalina', fare: null }); PLACES.set('p:2', { zone: 'adzalina', fare: 9 }); PLACES.set('p:3', { zone: null, fare: null });
  assert.deepEqual(fare('kota', 'p:1', r), fare('kota', 'adzalina', r));
  assert.deepEqual(fare('lutang', 'p:1', r), fare('lutang', 'adzalina', r));
  assert.equal(fare('kota', 'p:2', r).price, 9); assert.equal(fare('p:2', 'kota', r).price, 9);
  assert.equal(fare('p:1', 'p:2', r).price, 5);
  assert.equal(fare('kota', 'p:3', r).price, null);
  assert.equal(q({ pickups: ['kota'], drops: ['p:2'], up: 2 }, r).total, 11);
  PLACES.clear();
});
