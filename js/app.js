import { ZONES, placesOf } from '../data/zones.js';
import { UPDATES } from '../data/updates.js';
import { PLACES_OSM } from '../data/places.js';
import { placeUrl, routeUrl, searchUrl, parsePlace, isShortLink } from './gmaps.js';
import { TARIFFS } from '../data/tariffs.js';
import { DEFAULT_RULES, PLACES, baseFare, quote, rupiah, short } from './pricing.js';
import { store } from './store.js';
import { createZoneMap, LEGEND } from './zones-map.js';

const $ = (id) => document.getElementById(id);
if (!$('updates')) { // halaman lama dari cache bertemu kode baru
  if (!sessionStorage.getItem('ka-reload-8')) { sessionStorage.setItem('ka-reload-8', '1'); location.reload(); }
  throw new Error('Halaman lama, memuat ulang');
}
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const nameOf = (id) => PLACES.get(id)?.name ?? ZONES.find((z) => z.id === id)?.name ?? id;
const zoneIdOf = (id) => (PLACES.has(id) ? PLACES.get(id).zone : id);
const SOURCE = {
  tabel: 'Sesuai tabel ongkir', balik: 'Memakai tarif arah sebaliknya di tabel',
  'dalam-zona': 'Ongkir dalam satu zona', perkiraan: 'Perkiraan, rute ini belum ada di tabel',
  khusus: 'Ongkir khusus tempat ini',
};

const state = {
  rules: { ...DEFAULT_RULES, ...store.rules() },
  origin: 'kota', selected: null, place: null, here: null, editing: false,
  order: blankOrder(),
};
function blankOrder() { return { pickups: ['kota'], drops: [''], waitMinutes: 0, cake: false, up: 0 }; }

let toastTimer;
function toast(text) {
  $('toast').textContent = text; $('toast').classList.add('on');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('on'), 3200);
}
function go(view) {
  document.body.dataset.view = view;
  document.querySelectorAll('[data-go]').forEach((b) => b.toggleAttribute('aria-current', b.dataset.go === view));
  document.querySelectorAll('[data-panel]').forEach((s) => { s.hidden = s.dataset.panel !== view; });
}
document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => go(b.dataset.go)));

/* ---------- Peta ---------- */
const zoneMap = createZoneMap($('map'), {
  onSelect: (id) => { selectZone(id); if (document.body.dataset.view !== 'hitung') go('peta'); },
  onMove: (id, lat, lng) => moveZone(id, lat, lng),
  onPlace: (id) => { selectPlace(id); if (document.body.dataset.view !== 'hitung') go('peta'); },
});
function moveZone(id, lat, lng) {
  const saved = store.savePositions({ ...store.positions(), [id]: { lat, lng } });
  zoneMap.setZones(placedZones()); loadPlaces();
  renderApprox(); renderHere(); renderZone();
  toast(saved ? `Posisi ${nameOf(id)} disimpan` : 'Posisi tidak tersimpan. Penyimpanan browser penuh atau diblokir.');
}
const placedZones = () => {
  const moved = store.positions();
  return ZONES.map((z) => (moved[z.id] ? { ...z, ...moved[z.id], ok: true, more: [] } : z));
};
const sorted = [...ZONES].sort((a, b) => (b.id === 'kota') - (a.id === 'kota') || a.name.localeCompare(b.name, 'id'));
function options(select, value, empty) {
  select.replaceChildren(...(empty ? [el('option', { value: '', textContent: empty })] : []),
    ...sorted.map((z) => el('option', { value: z.id, textContent: z.name })));
  const extra = select.id === 'place-id' || select.id === 'add-zone' ? [] : [...PLACES.values()].filter((p) => p.saved || p.id === value);
  if (extra.length) select.append(el('optgroup', { label: 'Tempat' }, ...extra.map((p) => el('option', { value: p.id, textContent: p.name }))));
  select.value = value;
}
/* Tempat bernama di dalam zona: dari OpenStreetMap dan yang disimpan pengguna. */
function loadPlaces() {
  PLACES.clear();
  const zoneAt = (lat, lng) => zoneMap.zoneAt(lat, lng)?.id ?? null;
  for (const p of store.places()) PLACES.set(p.id, { ...p, zone: p.zone ?? zoneAt(p.lat, p.lng), saved: true });
  const known = new Set(ZONES.flatMap(placesOf).map((p) => p.name.toLowerCase()));
  PLACES_OSM.forEach(([name, lat, lng], i) => {
    const zone = zoneAt(lat, lng);
    if (zone && !known.has(name.toLowerCase())) PLACES.set(`o:${i}`, { id: `o:${i}`, name, lat, lng, zone, fare: null, saved: false });
  });
  const zones = placedZones();
  zoneMap.setPlaces([...PLACES.values()].filter((p) => p.saved).map((p) => ({ ...p, label: p.name, zone: zones.find((z) => z.id === p.zone) })));
}
function selectPlace(id) {
  const p = PLACES.get(id); if (!p) return;
  state.selected = p.zone; state.place = id; zoneMap.select(p.zone); renderZone();
}
function selectZone(id, fly) { state.place = null; state.selected = id; zoneMap.select(id, fly); renderZone(); }
function setOrigin(id) { state.origin = id; options($('origin'), id); zoneMap.setOrigin(id, state.rules, zoneIdOf(id)); renderZone(); renderHere(); renderPlaces(); }
$('origin').addEventListener('change', (e) => setOrigin(e.target.value));

const mapsLink = (href, text) => el('a', { className: 'plain', href, target: '_blank', rel: 'noopener', textContent: text });

function renderZone() {
  if (state.place && PLACES.has(state.place)) { renderPlaceInfo(PLACES.get(state.place)); return; }
  const id = state.selected, box = $('zone-info');
  if (!id) { box.replaceChildren(el('p', { className: 'hint', textContent: 'Ketuk wilayah di peta untuk melihat ongkirnya.' })); return; }
  const fare = baseFare(state.origin, id, state.rules);
  const zone = placedZones().find((z) => z.id === id);
  const kids = [
    el('div', { className: 'zone-head' }, el('h2', { textContent: zone.name }), el('strong', { textContent: short(fare) + (fare.nego && fare.price != null ? ' / nego' : '') })),
    el('p', { textContent: `${SOURCE[fare.source]}. Jemput di ${nameOf(state.origin)}.` }),
  ];
  if (!zone.ok) kids.push(el('p', { className: 'warn', textContent: 'Letak zona ini di peta masih perkiraan.' }));
  kids.push(el('div', { className: 'actions' },
    el('button', { type: 'button', className: 'primary', textContent: 'Antar ke sini', onclick: () => putStop('drops', id) }),
    el('button', { type: 'button', className: 'plain', textContent: 'Jemput di sini', onclick: () => putStop('pickups', id) }),
    mapsLink(placeUrl(zone), 'Buka di Google Maps')));
  box.replaceChildren(...kids);
}
function renderPlaceInfo(p) {
  const fare = baseFare(state.origin, p.id, state.rules);
  const kids = [
    el('div', { className: 'zone-head' }, el('h2', { textContent: p.name }), el('strong', { textContent: short(fare) + (fare.nego && fare.price != null ? ' / nego' : '') })),
    el('p', { textContent: `${p.zone ? `Masuk zona ${nameOf(p.zone)}` : 'Di luar semua zona'}. ${SOURCE[fare.source]}. Jemput di ${nameOf(state.origin)}.` }),
    ...(p.saved ? [] : [el('p', { className: 'warn', textContent: 'Letaknya dari data terbuka dan bisa meleset. Cocokkan dulu dengan Google Maps.' })]),
    el('div', { className: 'actions' },
      el('button', { type: 'button', className: 'primary', textContent: 'Antar ke sini', onclick: () => putStop('drops', p.id) }),
      el('button', { type: 'button', className: 'plain', textContent: 'Jemput di sini', onclick: () => putStop('pickups', p.id) }),
      mapsLink(p.saved ? placeUrl(p) : searchUrl(`${p.name} Majene`), 'Buka di Google Maps'),
      ...(p.saved ? [el('button', { type: 'button', className: 'plain', textContent: 'Hapus tempat', onclick: () => removePlace(p) })] : [])),
  ];
  $('zone-info').replaceChildren(...kids);
}
function removePlace(p) {
  if (!confirm(`Hapus ${p.name} dari daftar tempat? Catatan order tidak ikut terhapus.`)) return;
  if (!store.savePlaces(store.places().filter((x) => x.id !== p.id))) { toast('Tempat gagal dihapus dari penyimpanan browser.'); return; }
  const swap = (id) => (id === p.id ? p.zone ?? '' : id);
  state.order.pickups = state.order.pickups.map(swap); state.order.drops = state.order.drops.map(swap);
  loadPlaces(); selectZone(p.zone); setOrigin(state.origin === p.id ? p.zone ?? 'kota' : state.origin); renderOrder(); toast(`${p.name} dihapus`);
}
function openAdd(name) {
  $('add-place').open = true; $('add-name').value = name;
  $('place-search').value = ''; $('place-all').setAttribute('aria-expanded', 'false'); renderPlaces();
  $('add-place').scrollIntoView({ block: 'start' }); $('add-spot').focus({ preventScroll: true });
}
$('add-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = $('add-name').value.trim(), pick = $('add-zone').value || null, fare = $('add-fare').value ? Number($('add-fare').value) : null;
  if (!name) { $('add-name').focus(); toast('Isi nama tempatnya dulu.'); return; }
  let spot;
  if ($('add-spot').value.trim()) { spot = readPlace($('add-spot')); if (!spot) return; }
  else if (pick) { const z = placedZones().find((q) => q.id === pick); spot = { lat: z.lat, lng: z.lng }; }
  else { $('add-spot').focus(); toast('Isi koordinatnya, atau pilih zonanya.'); return; }
  const id = `p:${Date.now()}`;
  if (!store.savePlaces([...store.places(), { id, name, lat: spot.lat, lng: spot.lng, zone: pick, fare }])) { toast('Tempat tidak tersimpan. Penyimpanan browser penuh atau diblokir.'); return; }
  $('add-form').reset(); $('add-place').open = false;
  loadPlaces(); showPlace(PLACES.get(id)); renderOrder(); toast(`${name} disimpan`);
});
/* ---------- Cari lokasi ---------- */
// Singkatan lama ikut dicari, supaya yang terbiasa mengetik "GPL" tetap ketemu.
const ALIAS = { talumung: 'TLM', maloga: 'MLG', lutang: 'LTG', tanampali: 'TNP', camba: 'DTG DETENG DISBUDPAR', 'rumah-sakit': 'RS' };
for (const t of TARIFFS) if (t.fromIds[0] === 'kota') ALIAS[t.toIds[0]] = `${ALIAS[t.toIds[0]] ?? ''} ${t.asli.replace(/^KOTA /, '')}`;
// Urutan hasil: tempat simpanan, lalu zona, lalu toko dan tempat lain. Dibatasi supaya HP tetap ringan.
const order = (p) => (p.saved ? 0 : p.id ? 2 : 1), MAX_HITS = 80;
function renderPlaces() {
  const words = $('place-search').value.toLowerCase().split(/\s+/).filter(Boolean);
  const all = $('place-all').getAttribute('aria-expanded') === 'true', list = $('place-list');
  list.hidden = !all && !words.length;
  document.body.classList.toggle('searching', !list.hidden);
  if (list.hidden) { list.replaceChildren(); return; }
  const hits = placedZones().flatMap(placesOf).filter((p) => {
    const t = `${p.name} ${p.main ? ALIAS[p.zone.id] ?? '' : ''}`.toLowerCase();
    return words.every((w) => t.includes(w));
  }).concat([...PLACES.values()].filter((p) => (p.saved || words.length) && words.every((w) => p.name.toLowerCase().includes(w))))
    .sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name, 'id'));
  const typed = $('place-search').value.trim();
  const more = typed ? [el('li', { className: 'hint' }, el('p', { textContent: hits.length > MAX_HITS ? `Menampilkan ${MAX_HITS} dari ${hits.length}. Ketik nama lebih lengkap.` : hits.length ? 'Bukan yang dicari?' : `${typed} belum ada di daftar.` }),
    el('div', { className: 'actions' }, mapsLink(searchUrl(`${typed} Majene`), 'Cari di Google Maps'),
      el('button', { type: 'button', className: 'plain', textContent: 'Tambah tempat ini', onclick: () => openAdd(typed) })))] : [];
  list.replaceChildren(...hits.slice(0, typed ? MAX_HITS : Infinity).map((p) => {
    const fare = baseFare(state.origin, p.id ?? p.zone.id, state.rules);
    const note = p.id ? (p.saved ? 'Tersimpan. ' : '') + (p.zone ? `Masuk zona ${nameOf(p.zone)}` : 'Di luar semua zona') : !p.main ? `Masuk zona ${p.zone.name}` : p.zone.ok ? '' : 'Letak masih perkiraan';
    return el('li', {}, el('button', { type: 'button', onclick: () => showPlace(p) },
      el('span', {}, p.name, ...(note ? [el('small', { textContent: note })] : [])), el('b', { textContent: short(fare) })));
  }), ...more);
}
function showPlace(p) {
  $('place-search').value = ''; $('place-all').setAttribute('aria-expanded', 'false'); renderPlaces();
  if (p.id) selectPlace(p.id); else selectZone(p.zone.id);
  zoneMap.focus(p.lat, p.lng);
  if (p.id && !p.saved) zoneMap.setPin(p.lat, p.lng);
  $('place-search').blur(); $('place-search').closest('.view').scrollTop = 0;
}
$('place-search').addEventListener('input', renderPlaces);
$('place-all').addEventListener('click', () => {
  $('place-all').setAttribute('aria-expanded', String($('place-all').getAttribute('aria-expanded') !== 'true')); renderPlaces();
});

function putStop(kind, id) {
  const list = state.order[kind];
  if (kind === 'pickups') { list[0] = id; setOrigin(id); }
  else {
    if (state.order.pickups.length === 1) state.order.pickups[0] = state.origin;
    const gap = list.indexOf('');
    if (gap >= 0) list[gap] = id; else list.push(id);
  }
  renderOrder(); go('hitung');
}

$('legend').append(...LEGEND.map((b) => {
  const sw = el('i'); sw.style.background = b.color;
  return el('span', {}, sw, b.label);
}));

/* ---------- Posisi saya ---------- */
let watch = null, firstFix = false;
function stopWatch() {
  if (watch != null) navigator.geolocation.clearWatch(watch);
  watch = null; state.here = null; zoneMap.clearMe();
  $('locate').setAttribute('aria-pressed', 'false'); renderHere();
}
$('locate').addEventListener('click', () => {
  if (watch != null) { stopWatch(); return; }
  if (!('geolocation' in navigator)) { toast('Browser ini tidak mendukung GPS.'); return; }
  firstFix = true; $('locate').setAttribute('aria-pressed', 'true'); toast('Mencari posisi…');
  watch = navigator.geolocation.watchPosition(({ coords }) => {
    state.here = { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy };
    zoneMap.setMe(coords.latitude, coords.longitude, coords.accuracy, firstFix);
    if (firstFix) { go('peta'); $('toast').classList.remove('on'); }
    firstFix = false; renderHere();
  }, (err) => {
    if (err.code === 1) { stopWatch(); toast('Izin lokasi ditolak. Aktifkan izin lokasi untuk situs ini di browser.'); }
    else toast('Posisi belum terbaca. Nyalakan GPS lalu tunggu sebentar.');
  }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
});
function renderHere() {
  const box = $('here');
  box.hidden = !state.here;
  if (!state.here) return;
  const zone = zoneMap.zoneAt(state.here.lat, state.here.lng);
  const acc = `Akurasi GPS sekitar ${Math.round(state.here.accuracy)} meter.`;
  if (!zone) { box.replaceChildren(el('p', { textContent: `Posisimu di luar semua zona. ${acc}` })); return; }
  box.replaceChildren(el('p', {}, 'Kamu di zona ', el('b', { textContent: zone.name }), `. ${acc}`),
    el('button', { type: 'button', className: 'plain', textContent: 'Lihat ongkir dari posisiku', onclick: () => { setOrigin(zone.id); selectZone(null); } }));
}

/* ---------- Hitung ---------- */
function renderStops(kind) {
  const list = state.order[kind], pick = kind === 'pickups', word = pick ? 'Jemput di' : 'Antar ke';
  $(kind).replaceChildren(el('h2', { textContent: word }), ...list.map((id, i) => {
    const s = el('select', { ariaLabel: `${word}, titik ${i + 1}` });
    options(s, id, 'Pilih wilayah');
    s.addEventListener('change', () => { list[i] = s.value; if (pick && i === 0 && s.value) setOrigin(s.value); renderReceipt(); });
    const row = el('div', { className: 'stop' }, s);
    if (list.length > 1) row.append(el('button', { type: 'button', className: 'x', ariaLabel: `Hapus titik ${i + 1}`, textContent: '×', onclick: () => { list.splice(i, 1); renderOrder(); } }));
    return row;
  }), el('button', { type: 'button', className: 'add', textContent: pick ? 'Tambah titik jemput' : 'Tambah titik antar', onclick: () => { list.push(''); renderOrder(); $(kind).querySelector('.stop:last-of-type select').focus(); } }));
}
const incomplete = () => [...state.order.pickups, ...state.order.drops].some((id) => !id);
function renderReceipt() {
  const box = $('receipt'), q = quote(state.order, state.rules);
  $('deal-field').hidden = !(q?.nego && !incomplete());
  if (!q || incomplete()) { box.replaceChildren(el('p', { textContent: 'Pilih semua wilayah untuk melihat ongkirnya.' })); return; }
  const line = (a, b) => el('div', { className: 'line' }, el('span', { textContent: a }), el('span', { textContent: b }));
  const kids = [line(`${nameOf(q.base.from)} ke ${nameOf(q.base.to)}`, q.base.price == null ? 'Nego' : rupiah(q.base.price)),
    ...q.lines.map((l) => line(l.label, '+' + rupiah(l.amount))),
    el('div', { className: 'total' }, el('span', { textContent: 'Total' }), el('strong', { textContent: q.total == null ? 'Nego' : rupiah(q.total) }))];
  const notes = [];
  if (q.points > 1) notes.push('Ongkir dasar memakai rute termahal.');
  if (q.base.source === 'perkiraan') notes.push('Rute ini belum ada di tabel, jadi harganya perkiraan.');
  if (q.nego && q.total != null) notes.push('Rute ini masih bisa dinego.');
  if (notes.length) kids.push(el('p', { textContent: notes.join(' ') }));
  const spots = placedZones(), stops = [...state.order.pickups, ...state.order.drops].map((id) => PLACES.get(id) ?? spots.find((z) => z.id === id));
  kids.push(mapsLink(routeUrl(stops), 'Lihat rute di Google Maps'));
  box.replaceChildren(...kids);
}
function renderOrder() {
  renderStops('pickups'); renderStops('drops');
  $('wait').textContent = `${state.order.waitMinutes} menit`; $('up').textContent = `${state.order.up}K`; $('cake').checked = state.order.cake;
  renderReceipt();
}
document.querySelectorAll('[data-wait]').forEach((b) => b.addEventListener('click', () => {
  state.order.waitMinutes = Math.min(600, Math.max(0, state.order.waitMinutes + Number(b.dataset.wait))); renderOrder();
}));
document.querySelectorAll('[data-up]').forEach((b) => b.addEventListener('click', () => {
  state.order.up = Math.min(99, Math.max(0, state.order.up + Number(b.dataset.up))); renderOrder();
}));
$('cake').addEventListener('change', (e) => { state.order.cake = e.target.checked; renderReceipt(); });

// Nama tempat ikut disimpan di order, supaya catatan tetap terbaca walau tempatnya dihapus.
const stopNames = (o, kind) => o.names?.[kind] ?? o[kind].map(nameOf);
const routeText = (o) => `${stopNames(o, 'pickups').join(' + ')} ke ${stopNames(o, 'drops').join(' + ')}`;
$('order').addEventListener('submit', (e) => {
  e.preventDefault();
  const q = quote(state.order, state.rules);
  if (!q || incomplete()) { toast('Pilih semua wilayah dulu.'); return; }
  const deal = q.nego ? Number($('deal').value) : 0;
  const total = deal > 0 ? deal : q.total;
  if (total == null) { $('deal').focus(); toast('Isi harga setelah nego dulu.'); return; }
  const saved = store.saveOrders([{ id: Date.now(), at: new Date().toISOString(), ...structuredClone(state.order),
    ...([...state.order.pickups, ...state.order.drops].some((id) => PLACES.has(id)) ? { names: { pickups: stopNames(state.order, 'pickups'), drops: stopNames(state.order, 'drops') } } : {}),
    courier: $('courier').value.trim(), note: $('note').value.trim(), total }, ...store.orders()]);
  if (!saved) { toast('Order tidak tersimpan. Penyimpanan browser penuh atau diblokir.'); return; }
  state.order = blankOrder(); $('note').value = ''; $('deal').value = '';
  setOrigin('kota'); renderOrder(); renderOrders(); go('catatan'); toast('Order disimpan');
});
$('copy').addEventListener('click', async () => {
  const q = quote(state.order, state.rules);
  if (!q || incomplete()) { toast('Pilih semua wilayah dulu.'); return; }
  const text = [routeText(state.order), `Ongkir: ${q.base.price == null ? 'nego' : rupiah(q.base.price)}`,
    ...q.lines.map((l) => `${l.label}: +${rupiah(l.amount)}`), `Total: ${q.total == null ? 'nego' : rupiah(q.total)}`].join('\n');
  try { await navigator.clipboard.writeText(text); toast('Rincian disalin'); } catch { toast('Browser menolak menyalin. Salin manual dari rincian.'); }
});

/* ---------- Catatan ---------- */
const dayKey = (d) => new Date(d).toLocaleDateString('sv-SE');
function renderOrders() {
  const all = store.orders(), today = all.filter((o) => dayKey(o.at) === dayKey(Date.now()));
  $('summary').replaceChildren(el('span', { textContent: `Hari ini, ${today.length} order` }), el('strong', { textContent: rupiah(today.reduce((s, o) => s + o.total, 0)) }));
  $('csv').hidden = !all.length;
  $('orders').replaceChildren(...(all.length ? all.map((o) => el('article', { className: 'order' },
    el('div', {}, el('h3', { textContent: routeText(o) }),
      el('p', { textContent: [new Date(o.at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }), o.up ? `up ${o.up}K` : '', o.courier, o.note].filter(Boolean).join(', ') })),
    el('strong', { textContent: rupiah(o.total) }),
    el('button', { type: 'button', className: 'x', ariaLabel: 'Hapus order', textContent: '×', onclick: () => {
      if (!confirm('Hapus order ini dari catatan?')) return;
      store.saveOrders(store.orders().filter((x) => x.id !== o.id)); renderOrders();
    } }))) : [el('p', { className: 'hint', textContent: 'Belum ada order. Hitung ongkir lalu simpan, nanti muncul di sini.' })]));
}
function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  el('a', { href: url, download: name }).click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$('csv').addEventListener('click', () => {
  const safe = (v) => { const s = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replaceAll('"', '""')}"`; };
  const rows = store.orders().map((o) => [new Date(o.at).toLocaleString('sv-SE'), stopNames(o, 'pickups').join(' + '), stopNames(o, 'drops').join(' + '), o.waitMinutes, o.cake ? 'ya' : 'tidak', (o.up ?? 0) * 1000, o.courier, o.note, o.total * 1000]);
  download('catatan-kurir-ajaa.csv', '\ufeff' + [['Waktu', 'Jemput', 'Antar', 'Tunggu (menit)', 'Kue', 'Up ongkir', 'Kurir', 'Keterangan', 'Total'], ...rows].map((r) => r.map(safe).join(',')).join('\r\n'), 'text/csv');
});

/* ---------- Tarif ---------- */
// Boleh turun baris setelah garis miring atau koma, bukan di tengah kata.
const soft = (t) => t.replace(/[\/,]/g, '$&\u200b');
function renderTariffs() {
  const words = $('search').value.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = TARIFFS.filter((r) => { const t = `${r.from} ${r.to} ${r.asli}`.toLowerCase(); return words.every((w) => t.includes(w)); });
  $('tariffs').replaceChildren(hits.length ? el('table', {}, el('thead', {}, el('tr', {}, ...['Jemput', 'Antar', 'Ongkir'].map((t) => el('th', { textContent: t })))),
    el('tbody', {}, ...hits.map((r) => el('tr', {}, el('td', { textContent: soft(r.from) }),
      el('td', {}, soft(r.to), ...(r.check ? [el('small', { textContent: `Cek: ${r.check}` })] : [])),
      el('td', { textContent: r.price == null ? 'Nego' : `${r.price}K${r.nego ? '/nego' : ''}` }))))) : el('p', { className: 'hint', textContent: 'Tidak ada tarif yang cocok. Coba nama wilayah lain.' }));
}
$('search').addEventListener('input', renderTariffs);

function fillRules() { for (const [k, v] of Object.entries(state.rules)) if ($('rules').elements[k]) $('rules').elements[k].value = Array.isArray(v) ? v.join('-') : v; }
function applyRules(rules) { state.rules = rules; fillRules(); setOrigin(state.origin); renderReceipt(); }
$('rules').addEventListener('submit', (e) => {
  e.preventDefault(); const f = e.target.elements;
  const rules = { inZone: +f.inZone.value, waitFee: +f.waitFee.value, cakeFee: +f.cakeFee.value, extraPattern: f.extraPattern.value.split(/[-,]/).map(Number) };
  const saved = store.saveRules(rules); applyRules(rules);
  toast(saved ? 'Aturan disimpan' : 'Aturan dipakai sekarang, tapi tidak tersimpan di browser.');
});
$('rules-reset').addEventListener('click', () => { store.saveRules({}); applyRules({ ...DEFAULT_RULES }); toast('Aturan kembali ke awal'); });

function renderApprox() {
  const n = placedZones().filter((z) => !z.ok).length;
  $('approx-note').textContent = `${n} dari ${ZONES.length} zona masih perkiraan letaknya (kotak oranye). Geser titiknya ke lokasi yang benar, batas zona ikut menyesuaikan.`;
}
$('edit-zones').addEventListener('click', () => {
  state.editing = !state.editing; zoneMap.edit(state.editing); document.body.classList.toggle('editing', state.editing);
  $('edit-zones').textContent = state.editing ? 'Selesai menggeser' : 'Geser titik zona';
  $('edit-zones').scrollIntoView({ block: 'center' });
});
/* ---------- Koordinat dari Google Maps ---------- */
function readPlace(input) {
  const spot = parsePlace(input.value);
  if (spot) return spot;
  toast(isShortLink(input.value) ? 'Tautan pendek tidak bisa dibaca. Di Google Maps, tekan lama lokasinya lalu salin angka koordinatnya.'
    : 'Koordinat tidak terbaca. Contoh yang benar: -3.5428, 118.9647');
  input.focus(); return null;
}
$('find').addEventListener('submit', (e) => {
  e.preventDefault();
  const spot = readPlace($('find-text')); if (!spot) return;
  zoneMap.setPin(spot.lat, spot.lng);
  const zone = zoneMap.zoneAt(spot.lat, spot.lng);
  $('add-spot').value = $('find-text').value;
  if (zone) selectZone(zone.id); else toast('Lokasi itu di luar semua zona.');
});
$('place-zone').addEventListener('submit', (e) => {
  e.preventDefault();
  const spot = readPlace($('place-text')); if (!spot) return;
  if (spot.lat < -3.6 || spot.lat > -3.4 || spot.lng < 118.86 || spot.lng > 119.12) { toast('Koordinat itu di luar wilayah Majene dan sekitarnya.'); return; }
  moveZone($('place-id').value, spot.lat, spot.lng); $('place-text').value = '';
  if (state.editing) zoneMap.edit(true);
  zoneMap.select($('place-id').value, true);
});
$('zones-export').addEventListener('click', () => download('posisi-zona.json', JSON.stringify(placedZones(), null, 2), 'application/json'));
$('zones-reset').addEventListener('click', () => {
  if (!confirm('Kembalikan semua titik zona ke posisi awal?')) return;
  store.savePositions({}); zoneMap.setZones(placedZones()); loadPlaces(); if (state.editing) zoneMap.edit(true); renderApprox(); renderHere();
});

options($('origin'), 'kota');
options($('place-id'), 'paccana'); $('place-id').querySelector('[value=kota]').remove();
options($('add-zone'), '', 'Otomatis dari koordinat');
navigator.storage?.persist?.().catch(() => {}); // minta browser tidak membersihkan catatan
zoneMap.setZones(placedZones()); loadPlaces();
setOrigin('kota'); renderOrder(); renderOrders(); renderTariffs(); fillRules(); renderApprox(); go('peta');

/* ---------- Pembaruan ---------- */
const longDate = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('id-ID', { dateStyle: 'long' });
const updateItems = (u) => el('ul', {}, ...u.items.map((t) => el('li', { textContent: t })));
function showUpdates() {
  const [now, ...past] = UPDATES;
  $('updates-body').replaceChildren(el('h3', { textContent: now.title }), el('p', { textContent: longDate(now.date) }), updateItems(now),
    ...past.map((u) => el('details', {}, el('summary', { textContent: `${u.title}, ${longDate(u.date)}` }), updateItems(u))));
  store.saveSeen(now.id); $('bell').classList.remove('has-new'); $('bell').ariaLabel = 'Lihat pembaruan';
  $('updates').showModal(); $('updates').focus(); $('updates-body').scrollTop = 0;
}
$('bell').addEventListener('click', showUpdates);
$('updates').addEventListener('click', (e) => { if (e.target === $('updates')) $('updates').close(); });
if (store.seen() < UPDATES[0].id) { $('bell').classList.add('has-new'); $('bell').ariaLabel = 'Lihat pembaruan, ada yang baru'; showUpdates(); }
