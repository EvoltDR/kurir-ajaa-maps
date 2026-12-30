import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePlace, routeUrl, isShortLink } from '../js/gmaps.js';
import { ZONES, CITY, placesOf } from '../data/zones.js';
import { TARIFFS } from '../data/tariffs.js';
import { LAND } from '../data/land.js';

const P = { lat: -3.5428, lng: 118.9647 };
test('koordinat dan tautan Google Maps terbaca', () => {
  for (const t of ['-3.5428, 118.9647', '(-3.5428,118.9647)', 'https://www.google.com/maps?q=-3.5428,118.9647',
    'https://www.google.com/maps/search/?api=1&query=-3.5428%2C118.9647',
    'https://www.google.com/maps/place/X/@-3.5,118.9,15z/data=!4m6!8m2!3d-3.5428!4d118.9647!16s', 'https://www.google.com/maps/@-3.5428,118.9647,15z'])
    assert.deepEqual(parsePlace(t), P, t);
  for (const t of ['', 'Paccana', 'https://maps.app.goo.gl/abc', '-95.1, 118.2']) assert.equal(parsePlace(t), null, t);
  assert.ok(isShortLink('https://maps.app.goo.gl/abc'));
});
test('rute memuat semua titik berurutan', () => {
  const u = new URL(routeUrl([{ lat: 1.5, lng: 2.5 }, { lat: 3.5, lng: 4.5 }, { lat: 5.5, lng: 6.5 }]));
  assert.deepEqual([u.searchParams.get('origin'), u.searchParams.get('waypoints'), u.searchParams.get('destination')], ['1.5,2.5', '3.5,4.5', '5.5,6.5']);
});
const inside = (lat, lng, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > lat) !== (r[j][1] > lat) && lng < (r[j][0] - r[i][0]) * (lat - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
test('patokan batas kota: di dalam atau di luar sesuai arahan', () => {
  for (const [n, a, b] of [['Indomaret Gatot Subroto', -3.54712, 118.96035], ['Bank Mandiri', -3.54572, 118.97923], ['SDN 26 Pakkola', -3.53505, 118.96967], ['Tanggul Batu Cincin', -3.54927, 118.97733]])
    assert.ok(inside(a, b, CITY), n);
  assert.ok(!inside(-3.5481, 118.9594, CITY), 'Kantor Bupati');
  for (const z of ZONES) if (z.id !== 'kota') for (const [a, b] of [[z.lat, z.lng], ...z.more]) {
    assert.ok(!inside(a, b, CITY), `${z.id} di dalam kota`);
    assert.ok(inside(a, b, LAND), `${z.id} di laut`);
  }
});

test('setiap tujuan di tabel tarif punya titik di peta', () => {
  const ids = new Set(ZONES.map((z) => z.id));
  for (const t of TARIFFS) for (const id of [...t.fromIds, ...t.toIds]) assert.ok(ids.has(id), id);
  const names = ZONES.flatMap(placesOf).map((p) => p.name);
  for (const n of ['Bukku', 'Galung Lombok', 'Pasar Baru', 'UPTD BLK Majene', 'BMKG Majene', 'Mutiara Adzalina Residence']) assert.ok(names.includes(n), n);
});
