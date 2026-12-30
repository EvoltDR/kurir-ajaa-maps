import { LAND } from '../data/land.js';
import { CITY, placesOf } from '../data/zones.js';
import { baseFare, short } from './pricing.js';

const BANDS = [
  { max: 7, color: '#BDF0EE', label: 'sampai 7K' }, { max: 10, color: '#74D3D6', label: '8–10K' },
  { max: 13, color: '#2FA9B5', label: '11–13K' }, { max: 17, color: '#13788A', label: '14–17K' },
  { max: Infinity, color: '#0B4A54', label: '18K ke atas' },
];
const NEGO = { color: '#F0603F', label: 'Nego' };
export const LEGEND = [...BANDS, NEGO];
const band = (f) => (f.price == null ? NEGO : BANDS.find((b) => f.price <= b.max));

const KX = Math.cos(3.52 * Math.PI / 180);
const circle = (z, km) => {
  const r = km / 111.2;
  return [[Array.from({ length: 40 }, (_, i) => {
    const t = (i / 40) * 2 * Math.PI;
    return [z.lng + (r * Math.cos(t)) / KX, z.lat + r * Math.sin(t)];
  })]];
};

// polygon-clipping bisa gagal pada garis yang nyaris berimpit. Koordinat dibulatkan (sekitar 10 cm) supaya jarang terjadi,
// dan bila tetap gagal dipakai bentuk cadangan supaya peta tidak kosong.
const snap = (ring) => ring.map(([x, y]) => [+x.toFixed(6), +y.toFixed(6)]);
const clip = (op, fallback, ...shapes) => { try { return polygonClipping[op](...shapes); } catch { return fallback; } };

// Pemotongan itu berat, jadi dilewati bila garis batasnya tidak menyentuh kotak wilayah.
const boxOf = (ring) => [Math.min(...ring.map((p) => p[0])), Math.min(...ring.map((p) => p[1])), Math.max(...ring.map((p) => p[0])), Math.max(...ring.map((p) => p[1]))];
const touches = (line, b) => line.some((p, i) => {
  const q = line[(i + 1) % line.length];
  return Math.max(p[0], q[0]) >= b[0] && Math.min(p[0], q[0]) <= b[2] && Math.max(p[1], q[1]) >= b[1] && Math.min(p[1], q[1]) <= b[3];
});

/** Kota memakai batasnya sendiri. Tempat lain ikut zona dengan titik terdekat, dipotong garis pantai dan jarak maksimum. */
export function buildCells(zones, maxKm = 1.3) {
  const seeds = zones.flatMap((z) => (z.id === 'kota' ? [] : [z, ...z.more.map(([lat, lng]) => ({ lat, lng }))].map((p) => ({ ...p, zone: z.id }))));
  const vor = d3.Delaunay.from(seeds, (s) => s.lng * KX, (s) => s.lat).voronoi([118.8 * KX, -3.65, 119.2 * KX, -3.35]);
  const parts = new Map();
  seeds.forEach((s, i) => {
    const cell = vor.cellPolygon(i);
    if (!cell) return;
    const ring = snap(cell.map(([x, y]) => [x / KX, y])), round = snap(circle(s, maxKm)[0][0]);
    const near = clip('intersection', [[ring]], [ring], [round]);
    if (!near.length) return;
    const inland = !touches(LAND, boxOf(near[0][0])) && inRing(s.lng, s.lat, LAND);
    const shape = inland ? near : clip('intersection', near, near, [LAND]);
    if (shape.length) parts.set(s.zone, [...(parts.get(s.zone) ?? []), shape]);
  });
  return zones.map((z) => {
    if (z.id === 'kota') return clip('intersection', [[CITY]], [CITY], [LAND]);
    const own = parts.get(z.id);
    if (!own) return [];
    const outside = own.map((shape) => (shape.some((poly) => touches(CITY, boxOf(poly[0]))) ? clip('difference', shape, shape, [CITY]) : shape)).filter((shape) => shape.length);
    return outside.length > 1 ? clip('union', outside.flat(), ...outside) : outside.flat();
  });
}

const inRing = (x, y, r) => {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++)
    if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  return c;
};

export function createZoneMap(el, { onSelect, onMove, onPlace }) {
  const map = L.map(el, { zoomControl: false, minZoom: 11 }).setView([-3.537, 118.97], 13);
  L.control.zoom({ position: 'topright' }).addTo(map);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, <a href="https://www.geonames.org/">GeoNames</a>, <a href="https://docs.overturemaps.org/attribution/">Overture Maps</a>',
  }).addTo(map);
  const shapes = L.layerGroup().addTo(map), labels = L.layerGroup().addTo(map), handles = L.layerGroup().addTo(map);
  map.createPane('dots').style.zIndex = 450;
  const dots = L.layerGroup().addTo(map);
  let zones = [], cells = [], custom = [], origin = 'kota', home = 'kota', rules, selected = null, editing = false, polys = new Map();

  const style = (id) => {
    const b = band(baseFare(origin, id, rules)), on = id === selected;
    return { color: on ? '#F0603F' : '#fff', weight: on ? 3 : 1.2, fillColor: b.color, fillOpacity: 0.68 };
  };

  // Urutan percobaan: nama di bawah titik, nama di atas titik, lalu harga saja. Titiknya sendiri selalu tampil.
  function drawLabels() {
    labels.clearLayers();
    if (editing) return;
    const zoom = map.getZoom(), size = map.getSize(), taken = [];
    const free = (r) => !taken.some((t) => r[0] < t[2] && r[2] > t[0] && r[1] < t[3] && r[3] > t[1]);
    const spots = [...zones.flatMap(placesOf), ...custom].sort((p, q) => rank(q) - rank(p));
    for (const s of spots) {
      const z = s.zone, { x, y } = map.latLngToContainerPoint([s.lat, s.lng]);
      if (x < -60 || y < -60 || x > size.x + 60 || y > size.y + 60) continue;
      const start = z.id === home, long = s.label.length * 6.6;
      const w = Math.min(112, long) / 2 + 3, h = Math.ceil(long / 104) * 14 + (s.main ? 22 : 0) + 2;
      const price = s.main ? (start ? 'Jemput' : short(baseFare(origin, z.id, rules))) : '';
      const tries = [];
      if (zoom >= (s.main ? 13 : 14)) tries.push(['bawah', [x - w, y + 5, x + w, y + 5 + h]], ['atas', [x - w, y - 5 - h, x + w, y - 5]]);
      if (s.main) tries.push(['harga', [x - 19, y - 11, x + 19, y + 11]]);
      const spot = z.id === selected && s.main ? tries[0] : tries.find((t) => free(t[1]));
      if (!spot) continue;
      taken.push(spot[1]);
      const box = document.createElement('div');
      box.className = `fare is-${spot[0]}` + (start ? ' is-origin' : '');
      if (price) { const b = document.createElement('b'); b.textContent = spot[0] === 'harga' && start ? '●' : price; box.append(b); }
      if (spot[0] !== 'harga') { const n = document.createElement('span'); n.textContent = s.label; box.append(n); }
      L.marker([s.lat, s.lng], { interactive: false, keyboard: false, icon: L.divIcon({ className: 'fare-wrap', html: box, iconSize: [0, 0] }) }).addTo(labels);
    }
  }
  function drawDots() {
    dots.clearLayers();
    for (const s of zones.flatMap(placesOf)) {
      L.circleMarker([s.lat, s.lng], { pane: 'dots', radius: s.main ? 5 : 4, weight: 2, color: '#fff', fillColor: s.zone.ok ? '#0B343B' : '#F0603F', fillOpacity: 1 })
        .on('click', () => !editing && onSelect(s.zone.id)).addTo(dots);
    }
    for (const s of custom) {
      L.circleMarker([s.lat, s.lng], { pane: 'dots', radius: 6, weight: 2, color: '#0B343B', fillColor: '#FFD166', fillOpacity: 1 })
        .on('click', () => !editing && onPlace(s.id)).addTo(dots);
    }
  }
  const rank = ({ zone: z, main, saved }) => (z.id === selected ? 6 : z.id === home ? 5 : z.ok ? 2 : 1) - (main ? 0 : 3) + (saved ? 1.5 : 0);

  function rebuild() {
    cells = buildCells(zones);
    shapes.clearLayers(); polys = new Map();
    zones.forEach((z, i) => {
      if (!cells[i].length) return;
      const poly = L.polygon(cells[i].map((p) => p.map((r) => r.map(([x, y]) => [y, x]))), style(z.id));
      poly.on('click', () => !editing && onSelect(z.id));
      poly.addTo(shapes); polys.set(z.id, poly);
    });
    drawDots();
    drawLabels();
  }
  function restyle() {
    for (const [id, p] of polys) p.setStyle(style(id));
    polys.get(selected)?.bringToFront();
    drawLabels();
  }
  map.on('zoomend moveend', drawLabels);

  let me, halo, pin;
  return {
    map,
    setZones(v) { zones = v; rebuild(); },
    setOrigin(id, r, zone = id) { origin = id; rules = r; home = zone; restyle(); },
    /** Tempat simpanan pengguna: { id, label, lat, lng, zone }. */
    setPlaces(v) { custom = v.map((p) => ({ ...p, zone: p.zone ?? { id: null, ok: true }, main: false, saved: true })); drawDots(); drawLabels(); },
    select(id, fly) {
      selected = id; restyle();
      const z = zones.find((q) => q.id === id);
      if (z && fly) map.setView([z.lat, z.lng], Math.max(map.getZoom(), 14));
    },
    focus(lat, lng) { map.setView([lat, lng], Math.max(map.getZoom(), 16)); },
    zoneAt(lat, lng) {
      const i = cells.findIndex((mp) => mp.some((p) => inRing(lng, lat, p[0]) && !p.slice(1).some((h) => inRing(lng, lat, h))));
      return i < 0 ? null : zones[i];
    },
    setMe(lat, lng, accuracy, center) {
      if (!me) {
        halo = L.circle([lat, lng], { radius: accuracy, color: '#F0603F', weight: 1, fillOpacity: 0.12, interactive: false }).addTo(map);
        me = L.marker([lat, lng], { interactive: false, zIndexOffset: 1000, icon: L.divIcon({ className: 'me', iconSize: [20, 20] }) }).addTo(map);
      }
      me.setLatLng([lat, lng]); halo.setLatLng([lat, lng]).setRadius(accuracy);
      if (center) map.setView([lat, lng], Math.max(map.getZoom(), 15));
    },
    setPin(lat, lng) {
      pin?.remove();
      pin = L.marker([lat, lng], { interactive: false, zIndexOffset: 900, icon: L.divIcon({ className: 'pin', iconSize: [18, 18] }) }).addTo(map);
      map.setView([lat, lng], Math.max(map.getZoom(), 15));
    },
    clearMe() { me?.remove(); halo?.remove(); me = halo = null; },
    edit(on) {
      editing = on; handles.clearLayers(); drawLabels();
      if (!on) return;
      for (const z of zones) {
        if (z.id === 'kota') continue; // kota memakai garis batas, bukan titik
        L.marker([z.lat, z.lng], { draggable: true, title: z.name, alt: z.name, icon: L.divIcon({ className: 'handle' + (z.ok ? '' : ' is-approx'), iconSize: [22, 22] }) })
          .bindTooltip(document.createTextNode(z.name).textContent.replace(/[<>&]/g, ''), { direction: 'top', offset: [0, -10] })
          .on('dragend', (e) => { const p = e.target.getLatLng(); onMove(z.id, +p.lat.toFixed(5), +p.lng.toFixed(5)); })
          .addTo(handles);
      }
    },
  };
}
