// Penyimpanan di perangkat ini. Kunci 'ka:orders' berisi catatan pengguna:
// jangan ganti nama atau bentuk lamanya, cukup tambah kolom baru.
// Nanti cukup ganti isi file ini untuk memakai Firebase.
const read = (key, fallback) => {
  let raw = null;
  try { raw = localStorage.getItem('ka:' + key); return JSON.parse(raw) ?? fallback; } catch {
    // Data tidak terbaca: simpan salinannya supaya tidak tertimpa.
    try { if (raw) localStorage.setItem(`ka:${key}:rusak`, raw); } catch { /* penyimpanan penuh */ }
    return fallback;
  }
};
const write = (key, value) => {
  try { localStorage.setItem('ka:' + key, JSON.stringify(value)); return true; } catch { return false; }
};
export const store = {
  orders: () => read('orders', []),
  saveOrders: (v) => write('orders', v),
  rules: () => read('rules', {}),
  saveRules: (v) => write('rules', v),
  positions: () => read('positions', {}),
  savePositions: (v) => write('positions', v),
  places: () => read('places', []),
  savePlaces: (v) => write('places', v),
  seen: () => read('seen', 0),
  saveSeen: (v) => write('seen', v),
};
