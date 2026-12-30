// Disalin dari tabel "ONGKIR BARU 2026". Harga dalam ribuan rupiah.
// Teks di tabel ditulis seperti aslinya; yang tampil adalah nama resminya (lihat RESMI di bawah).
// [no, teks jemput, teks antar, harga, zona jemput, zona antar, opsi]
// opsi: nego = harga harus dinego, check = perlu dicek admin,
//       skip = zona jemput yang memakai baris lain karena angkanya bertabrakan.
import { ZONES } from './zones.js';

const K = ['kota'], RANGAS = ['rangas-pertamina', 'rangas', 'lpmp'];
const GS = ['galung-selatan'], GB = ['galung-barat'], GU = ['galung-utara'];
const AL = ['al-ikhlas', 'tanampali'], TML = ['talumung', 'maloga', 'lutang'], TM = ['talumung', 'maloga'];
const CAMBA = ['camba'], PUP = ['kantor-pu', 'passarang'], PSP = ['kantor-pu', 'stain', 'passarang'];
const LUT = 'Khusus Lutang, yang dipakai harga di baris Lutang sendiri';

const kota = [
  ['LEMBANG', 7, 'lembang'], ['PER. PULLAEWA', 8, 'pullaewa'], ['PER. TALUMUNG', 8, 'talumung'],
  ['PER. LINO MALOGA', 8, 'maloga'], ['PER. BUMI HARAPAN', 8, 'bumi-harapan'], ['PER. VILLA MAS', 10, 'villa-mas'],
  ['PER. LUTANG', 10, 'lutang'], ['PER. YOSHIE LUTANG', 10, 'yoshie-lutang'], ['PERBATASAN TC LUTANG', 10, 'tc-lutang'],
  ['SALABULO', 10, 'salabulo'], ['BARANE', 12, 'barane'], ['PER. TANAMPALI', 8, 'tanampali'],
  ['BTN. LEPPE/BMKG', 7, 'leppe'], ['PER. AL-IKHLAS', 8, 'al-ikhlas'], ['PER. LEMBANG PERMAI', 8, 'lembang-permai'],
  ['PANGALE', 8, 'pangale'], ['TAMO, BAURUNG', 12, 'tamo'], ['DATO (CAFE BUNDA)', 10, 'dato'],
  ['VILLA ANDATA', 10, 'villa-andata'], ['KAMPUS PARANG2', 10, 'parang2'], ['KATITING/KEKKES', 12, 'katiting'],
  ['TINAMBUNG', 13, 'tinambung'], ['RENGGEANG/GL.LOMBOK', 15, 'renggeang'], ['TANDUNG', 10, 'tandung'],
  ['TANDASSURA', 20, 'tandassura'], ['PERTAMINA LAYONGA', 15, 'layonga'], ['TAMANGGALLE', 15, 'tamanggalle'],
  ['PAMBUSUANG', 17, 'pambusuang'], ['MANJOPAI/KARAMA', 17, 'manjopai'], ['KAMPUS STAIN', 12, 'stain'],
  ['LEKOPADIS/PASAR BARU', 13, 'lekopadis'], ['PALECE/LIMBORO', 15, 'palece'], ['PETOOSANG', null, 'petoosang'],
  ['PER. MASANNANG', 7, 'masannang'], ['SIMULLU', 8, 'simullu'], ['BARUGA', 10, 'baruga'], ['SEGERI', 15, 'segeri'],
  ['RAJA BUNGA', 15, 'raja-bunga'], ['TANDE/KANTOR LURAH', 15, 'tande'], ['PUA AWANG', 17, 'pua-awang'],
  ['COPALA/BUKKU', 7, 'copala'], ['PUNCAK SALABOSE', 8, 'salabose'], ['PACCANA', 7, 'paccana'],
  ['CAMBA/DETENG3/BLK', 8, 'camba'], ['TEPPO', 10, 'teppo'], ['PAMBO\'BORANG', 10, 'pamboborang'],
  ['MOLUKU/PERUMAHAN', 10, 'moluku'], ['RUSUNG', 10, 'rusung'], ['GALUNG PA\'ARA', 17, 'galung-paara'],
  ['MANGGE/KALASA', 13, 'mangge'], ['GARO\'GO', 7, 'garogo'], ['PASSARANG', 10, 'passarang'],
  ['KANTOR PU', 10, 'kantor-pu'], ['RANGAS PERTAMINA', 12, 'rangas-pertamina'], ['RANGAS PERKAMPUNGAN', 12, 'rangas'],
  ['LPMP/GRAND.P.RANGAS', 12, 'lpmp'], ['SOREANG', 13, 'soreang'], ['LUAOR', 15, 'luaor'],
  ['BA\'BABULO/PAMBOANG', 20, 'pamboang'], ['SIMBANG', 20, 'simbang'], ['LEMBANG TALOLO', 10, 'lembang-talolo'],
].map(([to, price, id], i) => [i + 1, 'KOTA', to, price, K, [id],
  id === 'petoosang' || id === 'pamboang' ? { nego: true } : {}]);

const rest = [
  [62, 'BTN LEPPE', 'GALUNG SELATAN', 7, ['leppe'], GS],
  [62, 'BTN LEPPE', 'GALUNG TENGAH/BARAT', 8, ['leppe'], GB],
  [63, 'BTN LEPPE', 'GAROGO', 8, ['leppe'], ['garogo']],
  [64, 'BTN LEPPE', 'CAMBA/DETENG2/BLK', 10, ['leppe'], CAMBA],
  [65, 'BTN LEPPE', 'PU/STAIN/PASSARANG', 12, ['leppe'], PSP],
  [66, 'BTN LEPPE', 'RANGAS/LPMP', 13, ['leppe'], RANGAS],
  [67, 'LEMBANG', 'GALUNG SELATAN/SD TINGKAT', 8, ['lembang'], GS],
  [68, 'LEMBANG', 'SIMULLU', 12, ['lembang'], ['simullu']],
  [69, 'LEMBANG', 'BARUGA', 13, ['lembang'], ['baruga']],
  [70, 'LEMBANG', 'GAROGO', 10, ['lembang'], ['garogo']],
  [71, 'LEMBANG', 'CAMBA/DETENG2', 12, ['lembang'], CAMBA],
  [72, 'LEMBANG', 'PASSARANG/KANTOR PU', 15, ['lembang'], PUP],
  [73, 'LEMBANG', 'RANGAS/LPMP', 17, ['lembang'], RANGAS],
  [74, 'CAMBA/DTG2', 'GALUNG SELATAN/SD TINGKAT', 10, CAMBA, GS],
  [75, 'CAMBA/DTG3', 'SIMULLU', 13, CAMBA, ['simullu']],
  [76, 'CAMBA/DTG4', 'BARUGA', 15, CAMBA, ['baruga']],
  [77, 'RANGAS', 'GALUNG SELATAN/SD TINGKAT', 12, RANGAS, GS],
  [78, 'RANGAS', 'SIMULLU/BARUGA', 15, RANGAS, ['simullu', 'baruga']],
  [79, 'LUTANG', 'RANGAS PERTAMINA', 13, ['lutang'], ['rangas-pertamina']],
  [80, 'LUTANG', 'DETENG2/DISBUDPAR', 10, ['lutang'], [], { check: 'Deteng-Deteng juga ada di baris Lutang ke Camba seharga 12K; yang dipakai 12K' }],
  [81, 'LUTANG', 'GALUNG SELATAN/SD TINGKAT', 10, ['lutang'], GS],
  [82, 'TINAMBUNG', 'CAMBA/DETENG2', 15, ['tinambung'], CAMBA],
  [83, 'TINAMBUNG', 'PASSARANG/PERTAMINA', 20, ['tinambung'], ['passarang', 'rangas-pertamina']],
  [84, 'TINAMBUNG', 'RANGAS', 20, ['tinambung'], ['rangas', 'lpmp']],
  [85, 'TINAMBUNG', 'GALUNG SELATAN/SD TINGKAT', 13, ['tinambung'], GS],
  [86, 'TINAMBUNG', 'SIMULLU/BARUGA', 17, ['tinambung'], ['simullu', 'baruga']],
  [87, 'AL IKHLAS/TNP', 'GALUNG SELATAN/SD TINGKAT', 13, AL, GS],
  [88, 'AL IKHLAS/TNP', 'GALUNG TENGAH/BARAT', 10, AL, GB],
  [89, 'AL IKHLAS/TNP', 'SIMULLU', 12, AL, ['simullu']],
  [90, 'AL IKHLAS/TNP', 'BARUGA', 13, AL, ['baruga']],
  [91, 'AL IKHLAS/TNP', 'PASGAR/GARO\'GO', 10, AL, ['garogo']],
  [92, 'AL IKHLAS/TNP', 'CAMBA/DETENG2/BLK', 12, AL, CAMBA],
  [93, 'AL IKHLAS/TNP', 'PASSARANG/PU', 13, AL, PUP],
  [94, 'AL IKHLAS/TNP', 'RANGAS/LPMP', 15, AL, RANGAS],
  [95, 'TLM/MLG/LTG', 'GALUNG SELATAN/SD TINGKAT', 10, TML, GS],
  [96, 'TLM/MLG/LTG', 'SIMULLU', 13, TML, ['simullu']],
  [97, 'TLM/MLG/LTG', 'BARUGA', 15, TML, ['baruga']],
  [98, 'TLM/MLG/LTG', 'PASGAR/GARO\'GO/RS PARKIRAN', 12, TML, ['garogo', 'rumah-sakit']],
  [99, 'TLM/MLG/LTG', 'CAMBA/DETENG2/BLK', 13, TML, CAMBA, { skip: ['lutang'], check: LUT }],
  [100, 'TLM/MLG/LTG', 'PU/PASSARANG/STAIN', 15, TML, PSP, { skip: ['lutang'], check: LUT }],
  [101, 'TLM/MLG/LTG', 'RANGAS/LPMP', 17, TML, RANGAS, { skip: ['lutang'], check: LUT }],
  [102, 'LUTANG', 'CAMBA/DETENG2/BLK', 12, ['lutang'], CAMBA],
  [103, 'LUTANG', 'PASSARANG/KANTOR PU', 13, ['lutang'], PUP],
  [104, 'LUTANG', 'RANGAS/LPMP', 15, ['lutang'], ['rangas', 'lpmp']],
  [105, 'KOTA', 'RUMAH SAKIT/PARKIRAN', 8, K, ['rumah-sakit']],
  [106, 'KOTA', 'CAMBA UTARA', 8, K, ['camba-utara']],
  [107, 'LEMBANG', 'GALUNG TENGAH/UTARA', 10, ['lembang'], GU],
  [108, 'CAMBA/DTG2', 'GALUNG TENGAH/UTARA', 12, CAMBA, GU],
  [109, 'KOTA', 'RANGAS PERKAMPUNGAN', 12, K, ['rangas']],
  [110, 'RANGAS', 'GALUNG TENGAH/UTARA', 14, RANGAS, GU],
  [111, 'LUTANG', 'GALUNG TENGAH/UTARA', 12, ['lutang'], GU],
  [112, 'TINAMBUNG', 'GALUNG TENGAH/UTARA', 15, ['tinambung'], GU],
  [113, 'AL/TNP/PL', 'GALUNG TENGAH/UTARA', 13, [...AL, 'pullaewa'], GU, { check: 'Di tabel asli tertulis PL, bisa Pullaewa atau Lembang Permai; yang dipakai Pullaewa' }],
  [114, 'TALUMUNG/MALOGA', 'GALUNG TENGAH/UTARA', 12, TM, GU],
  [115, 'KOTA', 'GPL', 8, K, ['gpl']],
  [116, 'KOTA', 'BTN. ADZALINA', 7, K, ['adzalina']],
  // Tidak ada di tabel asli; ditambahkan sesuai arahan pengelola: Galung masuk zona 7K.
  [117, 'KOTA', 'GALUNG SELATAN/SD TINGKAT', 7, K, GS],
  [118, 'KOTA', 'GALUNG TENGAH/BARAT', 7, K, GB],
  [119, 'KOTA', 'GALUNG TENGAH/UTARA', 7, K, GU],
];

// Kepanjangan singkatan, mengikuti nama di Google Maps bila ada.
const zone = Object.fromEntries(ZONES.map((z) => [z.id, z.name]));
const CAMBA_DD = 'Camba / Deteng-Deteng', GALUNG_SD = 'Galung Selatan / SD Tingkat', PU = zone['kantor-pu'];
const RANGAS_LPMP = 'Rangas / LPMP Sulawesi Barat', AL_TNP = `${zone['al-ikhlas']} / ${zone.tanampali}`;
const RESMI = {
  'KOTA': 'Kota', 'LEMBANG': 'Lembang', 'RANGAS': 'Rangas', 'TINAMBUNG': 'Tinambung', 'SIMULLU': 'Simullu', 'BARUGA': 'Baruga',
  'BTN LEPPE': 'Kompleks BTN Leppe', 'LUTANG': zone.lutang, 'GAROGO': 'Garo\'go',
  'CAMBA/DTG2': CAMBA_DD, 'CAMBA/DTG3': CAMBA_DD, 'CAMBA/DTG4': CAMBA_DD, 'CAMBA/DETENG2': CAMBA_DD, 'CAMBA/DETENG2/BLK': zone.camba,
  'AL IKHLAS/TNP': AL_TNP, 'AL/TNP/PL': `${AL_TNP} / ${zone.pullaewa}`,
  'TLM/MLG/LTG': `${zone.talumung} / ${zone.maloga} / ${zone.lutang}`, 'TALUMUNG/MALOGA': `${zone.talumung} / ${zone.maloga}`,
  'GALUNG SELATAN': 'Galung Selatan', 'GALUNG SELATAN/SD TINGKAT': GALUNG_SD,
  'GALUNG TENGAH/BARAT': zone['galung-barat'], 'GALUNG TENGAH/UTARA': zone['galung-utara'],
  'PU/STAIN/PASSARANG': `${PU} / STAIN Majene / Passarang`, 'PU/PASSARANG/STAIN': `${PU} / Passarang / STAIN Majene`,
  'PASSARANG/KANTOR PU': `Passarang / ${PU}`, 'PASSARANG/PU': `Passarang / ${PU}`,
  'RANGAS/LPMP': RANGAS_LPMP, 'RANGAS PERTAMINA': zone['rangas-pertamina'], 'PASSARANG/PERTAMINA': `Passarang / ${zone['rangas-pertamina']}`,
  'SIMULLU/BARUGA': 'Simullu / Baruga', 'DETENG2/DISBUDPAR': 'Deteng-Deteng / Dinas Kebudayaan dan Pariwisata Kab. Majene',
  'PASGAR/GARO\'GO': 'Pasar Garo\'go / Garo\'go', 'PASGAR/GARO\'GO/RS PARKIRAN': `Pasar Garo'go / Garo'go / ${zone['rumah-sakit']}`,
};

// asli = teks singkatan dari tabel, tetap bisa dicari.
export const TARIFFS = [...kota, ...rest].map(([no, from, to, price, fromIds, toIds, o = {}]) => ({
  no, from: RESMI[from] ?? from, to: fromIds === K ? zone[toIds[0]] : RESMI[to] ?? to, asli: `${from} ${to}`,
  price, fromIds, toIds, nego: false, check: '', skip: [], ...o,
}));
