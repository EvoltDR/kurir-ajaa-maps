import { LAND } from '../data/land.js';
import { CITY } from '../data/zones.js';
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

/** Kota memakai batasnya sendiri. Tempat lain ikut zona dengan titik terdekat, dipotong garis pantai dan jarak maksimum. */
export function buildCells(zones, maxKm = 1.3) {
  const seeds = zones.flatMap((z) => (z.id === 'kota' ? [] : [z, ...z.more.map(([lat, lng]) => ({ lat, lng }))].map((p) => ({ ...p, zone: z.id }))));
  const vor = d3.Delaunay.from(seeds, (s) => s.lng * KX, (s) => s.lat).voronoi([118.8 * KX, -3.65, 119.2 * KX, -3.35]);
  const parts = new Map();
  seeds.forEach((s, i) => {
    const cell = vor.cellPolygon(i);
    if (!cell) return;
    const shape = polygonClipping.intersection([cell.map(([x, y]) => [x / KX, y])], circle(s, maxKm)[0], [LAND]);
    if (shape.length) parts.set(s.zone, [...(parts.get(s.zone) ?? []), shape]);
  });
  return zones.map((z) => {
    if (z.id === 'kota') return polygonClipping.intersection([CITY], [LAND]);
    const own = parts.get(z.id);
    return own ? polygonClipping.difference(polygonClipping.union(...own), [CITY]) : [];
  });
}

const inRing = (x, y, r) => {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++)
    if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  return c;
};

export function createZoneMap(el, { onSelect, onMove }) {
  const map = L.map(el, { zoomControl: false, minZoom: 11 }).setView([-3.537, 118.97], 13);
  L.control.zoom({ position: 'topright' }).addTo(map);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, <a href="https://www.geonames.org/">GeoNames</a>',
  }).addTo(map);
  const shapes = L.layerGroup().addTo(map), labels = L.layerGroup().addTo(map), handles = L.layerGroup().addTo(map);
  let zones = [], cells = [], origin = 'kota', rules, selected = null, editing = false, polys = new Map();

  const style = (id) => {
    const b = band(baseFare(origin, id, rules)), on = id === selected;
    return { color: on ? '#F0603F' : '#fff', weight: on ? 3 : 1.2, fillColor: b.color, fillOpacity: 0.68 };
  };

  function drawLabels() {
    labels.clearLayers();
    if (editing) return;
    const named = map.getZoom() >= 15, taken = [];
    const order = [...zones].sort((a, b) => rank(b) - rank(a));
    for (const z of order) {
      const p = map.latLngToContainerPoint([z.lat, z.lng]);
      const w = named ? 118 : 38, h = named ? 38 : 22;
      if (z.id !== selected && taken.some((t) => Math.abs(t.x - p.x) < w && Math.abs(t.y - p.y) < h)) continue;
      taken.push(p);
      const box = document.createElement('div');
      box.className = 'fare' + (z.id === origin ? ' is-origin' : '');
      const price = document.createElement('b');
      price.textContent = z.id === origin ? (named ? 'Jemput' : '●') : short(baseFare(origin, z.id, rules));
      box.append(price);
      if (named) { const n = document.createElement('span'); n.textContent = z.name; box.append(n); }
      L.marker([z.lat, z.lng], { interactive: false, keyboard: false, icon: L.divIcon({ className: 'fare-wrap', html: box, iconSize: [0, 0] }) }).addTo(labels);
    }
  }
  const rank = (z) => (z.id === selected ? 3 : z.id === origin ? 2 : z.ok ? 1 : 0);

  function rebuild() {
    cells = buildCells(zones);
    shapes.clearLayers(); polys = new Map();
    zones.forEach((z, i) => {
      if (!cells[i].length) return;
      const poly = L.polygon(cells[i].map((p) => p.map((r) => r.map(([x, y]) => [y, x]))), style(z.id));
      poly.on('click', () => !editing && onSelect(z.id));
      poly.addTo(shapes); polys.set(z.id, poly);
    });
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
    setOrigin(id, r) { origin = id; rules = r; restyle(); },
    select(id, fly) {
      selected = id; restyle();
      const z = zones.find((q) => q.id === id);
      if (z && fly) map.setView([z.lat, z.lng], Math.max(map.getZoom(), 14));
    },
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
