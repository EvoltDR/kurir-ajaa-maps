import { ZONES, placesOf } from '../data/zones.js';
import { placeUrl, routeUrl, parsePlace, isShortLink } from './gmaps.js';
import { TARIFFS } from '../data/tariffs.js';
import { DEFAULT_RULES, baseFare, quote, rupiah, short } from './pricing.js';
import { store } from './store.js';
import { createZoneMap, LEGEND } from './zones-map.js';

const $ = (id) => document.getElementById(id);
if (!$('place-search')) { // halaman lama dari cache bertemu kode baru
  if (!sessionStorage.getItem('ka-reload-6')) { sessionStorage.setItem('ka-reload-6', '1'); location.reload(); }
  throw new Error('Halaman lama, memuat ulang');
}
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const nameOf = (id) => ZONES.find((z) => z.id === id)?.name ?? id;
const SOURCE = {
  tabel: 'Sesuai tabel ongkir', balik: 'Memakai tarif arah sebaliknya di tabel',
  'dalam-zona': 'Ongkir dalam satu zona', perkiraan: 'Perkiraan, rute ini belum ada di tabel',
};

const state = {
  rules: { ...DEFAULT_RULES, ...store.rules() },
  origin: 'kota', selected: null, here: null, editing: false,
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
});
function moveZone(id, lat, lng) {
  const saved = store.savePositions({ ...store.positions(), [id]: { lat, lng } });
  zoneMap.setZones(placedZones());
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
  select.value = value;
}
function selectZone(id, fly) { state.selected = id; zoneMap.select(id, fly); renderZone(); }
function setOrigin(id) { state.origin = id; $('origin').value = id; zoneMap.setOrigin(id, state.rules); renderZone(); renderHere(); renderPlaces(); }
$('origin').addEventListener('change', (e) => setOrigin(e.target.value));

const mapsLink = (href, text) => el('a', { className: 'plain', href, target: '_blank', rel: 'noopener', textContent: text });

function renderZone() {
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
/* ---------- Cari lokasi ---------- */
// Singkatan lama ikut dicari, supaya yang terbiasa mengetik "GPL" tetap ketemu.
const ALIAS = { talumung: 'TLM', maloga: 'MLG', lutang: 'LTG', tanampali: 'TNP', camba: 'DTG DETENG DISBUDPAR', 'rumah-sakit': 'RS' };
for (const t of TARIFFS) if (t.fromIds[0] === 'kota') ALIAS[t.toIds[0]] = `${ALIAS[t.toIds[0]] ?? ''} ${t.asli.replace(/^KOTA /, '')}`;
function renderPlaces() {
  const words = $('place-search').value.toLowerCase().split(/\s+/).filter(Boolean);
  const all = $('place-all').getAttribute('aria-expanded') === 'true', list = $('place-list');
  list.hidden = !all && !words.length;
  document.body.classList.toggle('searching', !list.hidden);
  if (list.hidden) { list.replaceChildren(); return; }
  const hits = placedZones().flatMap(placesOf).filter((p) => {
    const t = `${p.name} ${p.main ? ALIAS[p.zone.id] ?? '' : ''}`.toLowerCase();
    return words.every((w) => t.includes(w));
  }).sort((a, b) => a.name.localeCompare(b.name, 'id'));
  list.replaceChildren(...(hits.length ? hits.map((p) => {
    const fare = baseFare(state.origin, p.zone.id, state.rules);
    const note = !p.main ? `Masuk zona ${p.zone.name}` : p.zone.ok ? '' : 'Letak masih perkiraan';
    return el('li', {}, el('button', { type: 'button', onclick: () => showPlace(p) },
      el('span', {}, p.name, ...(note ? [el('small', { textContent: note })] : [])), el('b', { textContent: short(fare) })));
  }) : [el('li', { className: 'hint', textContent: 'Lokasi tidak ditemukan. Coba nama lain.' })]));
}
function showPlace(p) {
  $('place-search').value = ''; $('place-all').setAttribute('aria-expanded', 'false'); renderPlaces();
  selectZone(p.zone.id); zoneMap.focus(p.lat, p.lng);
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
  const spots = placedZones(), stops = [...state.order.pickups, ...state.order.drops].map((id) => spots.find((z) => z.id === id));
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

const routeText = (o) => `${o.pickups.map(nameOf).join(' + ')} ke ${o.drops.map(nameOf).join(' + ')}`;
$('order').addEventListener('submit', (e) => {
  e.preventDefault();
  const q = quote(state.order, state.rules);
  if (!q || incomplete()) { toast('Pilih semua wilayah dulu.'); return; }
  const deal = q.nego ? Number($('deal').value) : 0;
  const total = deal > 0 ? deal : q.total;
  if (total == null) { $('deal').focus(); toast('Isi harga setelah nego dulu.'); return; }
  const saved = store.saveOrders([{ id: Date.now(), at: new Date().toISOString(), ...structuredClone(state.order), courier: $('courier').value.trim(), note: $('note').value.trim(), total }, ...store.orders()]);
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
  const rows = store.orders().map((o) => [new Date(o.at).toLocaleString('sv-SE'), o.pickups.map(nameOf).join(' + '), o.drops.map(nameOf).join(' + '), o.waitMinutes, o.cake ? 'ya' : 'tidak', (o.up ?? 0) * 1000, o.courier, o.note, o.total * 1000]);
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
  store.savePositions({}); zoneMap.setZones(placedZones()); if (state.editing) zoneMap.edit(true); renderApprox(); renderHere();
});

options($('origin'), 'kota');
options($('place-id'), 'paccana'); $('place-id').querySelector('[value=kota]').remove();
navigator.storage?.persist?.().catch(() => {}); // minta browser tidak membersihkan catatan
zoneMap.setZones(placedZones());
setOrigin('kota'); renderOrder(); renderOrders(); renderTariffs(); fillRules(); renderApprox(); go('peta');
