// Penyimpanan di perangkat ini. Nanti cukup ganti isi file ini untuk memakai Firebase.
const read = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem('ka:' + key)) ?? fallback; } catch { return fallback; }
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
};
