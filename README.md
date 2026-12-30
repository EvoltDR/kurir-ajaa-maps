# Kurir Ajaa Maps

Prototype peta zona dan hitung ongkir untuk kurir di Majene. Web statis, tanpa proses build.

## Menjalankan

    python -m http.server 5173

Buka http://localhost:5173. Tes hitungan: `npm test`.

## Isi

- `data/tariffs.js`: tabel ongkir 2026 (baris 1-116). Ubah harga di sini.
- `data/zones.js`: titik tengah zona. `ok` = false berarti letaknya masih perkiraan.
- `js/pricing.js`: aturan hitung (2-1-2, tunggu, kue, antar zona).
- `js/zones-map.js`: peta dan batas zona.
- `js/store.js`: penyimpanan di browser. Titik ganti kalau nanti memakai Firebase.

## Aturan hitung

1. Ongkir dasar dari tabel. Kalau hanya ada arah sebaliknya, tarif itu yang dipakai.
2. Rute yang tidak ada di tabel: ongkir A + ongkir B - 5, hasil ganjil dibulatkan ke genap. Ditandai "perkiraan".
3. Lebih dari satu titik: rute termahal jadi ongkir dasar, lalu tambahan 2-1-2 berulang.
4. Menunggu +2K per 30 menit penuh, kue tart +2K.

Batas zona dibuat otomatis dari titik terdekat, bukan batas administrasi resmi.

Data peta: OpenStreetMap (ODbL), GeoNames (CC BY 4.0). Pustaka: Leaflet, d3-delaunay, polygon-clipping.
