// Membuat data/land.js dari garis pantai OSM: node tools/build-land.mjs <geo.json hasil Overpass>
import fs from 'node:fs';
import vm from 'node:vm';
import { ZONES } from '../data/zones.js';
const ctx = { }; ctx.self = ctx; ctx.globalThis = ctx;
vm.runInNewContext(fs.readFileSync('vendor/polygon-clipping.min.js', 'utf8'), ctx);
const pc = ctx.polygonClipping;
const ways = JSON.parse(fs.readFileSync(process.argv[2])).elements.filter((e) => e.type === 'way').map((e) => e.geometry.map((p) => [p.lon, p.lat]));
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
let chain = ways.shift();
while (ways.length) {
  const i = ways.findIndex((w) => same(w[0], chain.at(-1)) || same(w.at(-1), chain[0]));
  if (i < 0) throw new Error('garis pantai terputus');
  const [w] = ways.splice(i, 1);
  chain = same(w[0], chain.at(-1)) ? [...chain, ...w.slice(1)] : [...w, ...chain.slice(1)];
}
if (chain[0][0] > chain.at(-1)[0]) chain.reverse(); // barat ke timur
const ring = [...chain, [119.3, -3.3], [118.8, -3.3]];
const box = [[[118.86, -3.6], [119.12, -3.6], [119.12, -3.4], [118.86, -3.4]]];
const parts = pc.intersection([ring], box);
const big = parts.sort((a, b) => b[0].length - a[0].length)[0][0];
const out = [];
for (const p of big) if (!out.length || Math.hypot(p[0] - out.at(-1)[0], p[1] - out.at(-1)[1]) > 0.00015) out.push(p.map((n) => +n.toFixed(5)));
const inside = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
for (const z of ZONES) if (!inside([z.lng, z.lat], out)) console.log('Di laut:', z.id, Math.round(Math.min(...out.map((p) => Math.hypot(p[0] - z.lng, p[1] - z.lat))) * 111000), 'm');
fs.writeFileSync('data/land.js', '// Daratan sekitar Majene, dari garis pantai OpenStreetMap (ODbL). Urutan [lng, lat].\nexport const LAND = ' + JSON.stringify(out) + ';\n');
console.log(parts.length, 'bagian,', out.length, 'titik');
