// Kandang - server
// Satu proses Node tanpa dependensi: menyajikan tampilan OBS, panel demo,
// dan menyambung ke pembaca event live (TikFinity atau tiktok-live-connector).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AKAR = path.dirname(fileURLToPath(import.meta.url));
const BERKAS_CONFIG = path.join(AKAR, 'config-gift.json');
const DIR_LOG = path.join(AKAR, 'logs');

const argumen = {};
for (const a of process.argv.slice(2)) {
  const m = /^--([^=]+)(?:=(.*))?$/.exec(a);
  if (m) argumen[m[1]] = m[2] ?? 'true';
}
const PORT = Number(argumen.port || process.env.PORT || 8787);
const SUMBER = String(argumen.sumber || 'demo').toLowerCase();
const ALAMAT_TIKFINITY = argumen.tikfinity || 'ws://127.0.0.1:21213';
const ROOM = argumen.room || '';
const JEDA_PAKSA = argumen.jeda !== undefined ? Number(argumen.jeda) : null;

function catat(...a) { console.log('[kandang]', ...a); }
const tunggu = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- konfigurasi
let config;
function bacaConfig() {
  const c = JSON.parse(fs.readFileSync(BERKAS_CONFIG, 'utf8'));
  if (!c.aturan || !c.gift) throw new Error('config-gift.json harus punya bagian "aturan" dan "gift"');
  return c;
}
try {
  config = bacaConfig();
} catch (e) {
  console.error('[kandang] config-gift.json tidak bisa dibaca:', e.message);
  process.exit(1);
}
function jeda() {
  if (JEDA_PAKSA !== null && !Number.isNaN(JEDA_PAKSA)) return JEDA_PAKSA;
  return Number(config.aturan.jedaAntreanMs ?? 700);
}
fs.watchFile(BERKAS_CONFIG, { interval: 1000 }, () => {
  try {
    config = bacaConfig();
    state.namaMakhluk = config.namaMakhluk || state.namaMakhluk;
    catat('config-gift.json dibaca ulang');
    siarkan();
  } catch (e) {
    catat('config-gift.json sedang tidak valid, versi lama tetap dipakai:', e.message);
  }
});

// ---------------------------------------------------------------------- state
let penghitung = 0;
function stateAwal() {
  return {
    versi: 0,
    sesiMulai: Date.now(),
    sumber: SUMBER,
    namaMakhluk: config.namaMakhluk || 'Bibi',
    energi: 12,
    ukuran: 0.9,
    tahap: 0,
    tahapNama: config.tahapNama || [],
    totalKoin: 0,
    totalGift: 0,
    totalLike: 0,
    giftTerakhir: null,
    komentarTerakhir: null,
    topGifter: null,
    terakhir: null,
    riwayat: [],
  };
}
let state = stateAwal();

const klienSSE = new Set();
function siarkan() {
  state.versi = ++penghitung;
  const potongan = `data: ${JSON.stringify(state)}\n\n`;
  for (const res of klienSSE) {
    try { res.write(potongan); } catch { klienSSE.delete(res); }
  }
}

// ------------------------------------------------------------------- antrean
// Event live datang terlambat dan bisa menumpuk; semuanya masuk antrean supaya
// efek tampil berurutan, bukan saling menimpa.
const antrean = [];
let memproses = false;
function antre(ev) {
  antrean.push(ev);
  prosesAntrean();
}
async function prosesAntrean() {
  if (memproses) return;
  memproses = true;
  while (antrean.length) {
    const ev = antrean.shift();
    jalankan(ev);
    siarkan();
    if (antrean.length) await tunggu(jeda());
  }
  memproses = false;
}

function koinUntuk(gift, diamondDariEvent) {
  const entri = config.gift[gift];
  const d = Number(diamondDariEvent);
  if (Number.isFinite(d) && d > 0) return d;
  if (entri && Number.isFinite(Number(entri.koin))) return Number(entri.koin);
  return Number(config.aturan.koinTidakDikenal ?? 1);
}

function jalankan(ev) {
  const a = config.aturan;
  const id = ++penghitung;
  if (ev.jenis === 'gift') {
    const jumlah = Math.max(1, Number(ev.jumlah) || 1);
    const koinSatu = koinUntuk(ev.gift, ev.koin);
    const total = koinSatu * jumlah;
    const entri = config.gift[ev.gift] || null;
    let aksi = entri?.aksi;
    if (!aksi) aksi = total >= Number(a.koinBesarMin ?? 169) ? 'bentuk' : 'makan';

    state.totalGift += jumlah;
    state.totalKoin += total;
    state.energi = Math.min(100, state.energi + total * Number(a.energiPerKoin ?? 0.4) * (aksi === 'bentuk' ? 0.6 : 1));
    state.ukuran = Math.min(Number(a.ukuranMaks ?? 2.1), state.ukuran + total * Number(a.ukuranPerKoin ?? 0.0018) * (aksi === 'bentuk' ? 0.7 : 1));
    if (aksi === 'bentuk') {
      const naik = Number(entri?.tahap ?? a.tahapPerGiftBesar ?? 1);
      state.tahap = Math.min(Number(a.tahapMaks ?? 5), state.tahap + naik);
    }
    const nama = ev.nama || 'penonton';
    const lama = state.topGifter && state.topGifter.nama === nama ? state.topGifter.koin : 0;
    const koinOrang = (state.__koinOrang?.[nama] || 0) + total;
    state.__koinOrang = state.__koinOrang || {};
    state.__koinOrang[nama] = koinOrang;
    if (!state.topGifter || koinOrang > state.topGifter.koin) state.topGifter = { nama, koin: koinOrang };
    void lama;

    const entriRiwayat = { id, jenis: 'gift', nama, gift: ev.gift, jumlah, koin: total, aksi, tahap: state.tahap };
    state.giftTerakhir = entriRiwayat;
    state.terakhir = entriRiwayat;
    catat(`gift ${ev.gift} x${jumlah} (${total} koin) dari ${nama} -> ${aksi}`);
  } else if (ev.jenis === 'komentar') {
    const nama = ev.nama || 'penonton';
    const teks = String(ev.teks || '').slice(0, 90);
    const entriRiwayat = { id, jenis: 'komentar', nama, teks };
    state.komentarTerakhir = entriRiwayat;
    state.terakhir = entriRiwayat;
    catat(`komentar ${nama}: ${teks}`);
  } else if (ev.jenis === 'like') {
    const jumlah = Math.max(1, Number(ev.jumlah) || 1);
    state.totalLike += jumlah;
    const entriRiwayat = { id, jenis: 'like', nama: ev.nama || 'penonton', jumlah };
    state.terakhir = entriRiwayat;
  } else {
    return;
  }
  state.riwayat.unshift(state.terakhir);
  state.riwayat = state.riwayat.slice(0, 6);
}

// Rasa lapar pelan-pelan naik supaya makhluk tetap terlihat hidup saat sepi.
setInterval(() => {
  const turun = Number(config.aturan.laparPerMenit ?? 0.35) / 4;
  if (state.energi > 0) {
    state.energi = Math.max(0, state.energi - turun);
    siarkan();
  }
}, 15000);

// ------------------------------------------------------- pembaca event live
function catatMentah(sumber, frame) {
  try {
    fs.mkdirSync(DIR_LOG, { recursive: true });
    const berkas = path.join(DIR_LOG, `events-mentah-${sumber}.jsonl`);
    try {
      if (fs.statSync(berkas).size > 5 * 1024 * 1024) fs.truncateSync(berkas, 0);
    } catch { /* berkas belum ada */ }
    fs.appendFileSync(berkas, JSON.stringify({ waktu: new Date().toISOString(), frame }) + '\n');
  } catch { /* mencatat log tidak boleh menghentikan permainan */ }
}

// TikFinity mengirim bingkai berbentuk { event, data } lewat WebSocket lokal.
function normalTikFinity(frame) {
  if (!frame || typeof frame !== 'object') return null;
  const jenis = frame.event || frame.type;
  const d = frame.data || frame;
  const nama = d.nickname || d.user?.nickname || d.uniqueId || d.user?.uniqueId || 'penonton';
  if (jenis === 'gift') {
    const gift = d.giftName || d.giftDetails?.giftName || d.gift?.name || d.gift?.giftName || '';
    if (!gift) return null;
    const jumlah = Number(d.repeatCount ?? d.giftCount ?? d.count ?? 1) || 1;
    const selesai = d.repeatEnd ?? d.giftDetails?.repeatEnd ?? d.gift?.repeatEnd ?? true;
    const diamond = d.diamondCount ?? d.giftDetails?.diamondCount ?? d.gift?.diamondCount ?? null;
    const grup = d.groupId ?? d.giftDetails?.groupId ?? `${nama}:${gift}:${d.giftId ?? ''}`;
    return { jenis: 'gift', nama, gift, jumlah, selesai: Boolean(selesai), koin: diamond, grup };
  }
  if (jenis === 'chat' || jenis === 'comment') {
    const teks = d.comment ?? d.content ?? d.text ?? '';
    if (!teks) return null;
    return { jenis: 'komentar', nama, teks };
  }
  if (jenis === 'like') {
    return { jenis: 'like', nama, jumlah: Number(d.likeCount ?? d.count ?? 1) || 1 };
  }
  return null;
}

// Combo gift datang bertahap (repeatCount naik) dan baru selesai saat repeatEnd.
// Bingkai tengah tidak dihitung; yang dihitung hanya jumlah akhir combo, supaya
// satu combo tidak pernah masuk dua kali.
const combo = new Map();

function siramCombo(grup) {
  const c = combo.get(grup);
  if (!c || c.timer) return;
  c.timer = setTimeout(() => {
    const x = combo.get(grup);
    if (!x) return;
    x.timer = null;
    if (Date.now() - x.waktu >= 6000 && x.jumlah > x.terkirim) {
      const sisa = x.jumlah - x.terkirim;
      x.terkirim = x.jumlah;
      antre({ ...x.ev, jumlah: sisa, selesai: true });
    }
  }, 6200);
}

function terimaNormal(ev) {
  if (!ev) return;
  if (ev.jenis !== 'gift') return antre(ev);
  const sekarang = Date.now();
  let c = combo.get(ev.grup);
  if (!c) {
    c = { jumlah: 0, terkirim: 0, waktu: sekarang, ev, timer: null };
    combo.set(ev.grup, c);
  }
  c.jumlah = Math.max(c.jumlah, ev.jumlah);
  c.waktu = sekarang;
  c.ev = ev;
  if (!ev.selesai) {
    siramCombo(ev.grup);
    return;
  }
  const sisa = c.jumlah - c.terkirim;
  c.terkirim = c.jumlah;
  if (sisa > 0) antre({ ...ev, jumlah: sisa, selesai: true });
  setTimeout(() => {
    const x = combo.get(ev.grup);
    if (x && x.terkirim >= x.jumlah) combo.delete(ev.grup);
  }, 30000);
}

function sambungTikFinity() {
  if (typeof WebSocket !== 'function') {
    catat('Node ini tidak punya WebSocket bawaan. Jalur TikFinity butuh Node 22 ke atas.');
    return;
  }
  let percobaan = 0;
  const buka = () => {
    catat(`menyambung ke TikFinity di ${ALAMAT_TIKFINITY}`);
    let ws;
    try { ws = new WebSocket(ALAMAT_TIKFINITY); } catch (e) { catat('alamat TikFinity tidak valid:', e.message); return; }
    ws.addEventListener('open', () => {
      percobaan = 0;
      catat('tersambung ke TikFinity. Menunggu event live.');
    });
    ws.addEventListener('message', (pesan) => {
      let frame;
      try { frame = JSON.parse(pesan.data); } catch { return; }
      catatMentah('tikfinity', frame);
      terimaNormal(normalTikFinity(frame));
    });
    ws.addEventListener('close', () => {
      const n = Math.min(15000, 1000 * 2 ** Math.min(percobaan++, 4));
      catat(`koneksi TikFinity tertutup. Coba lagi dalam ${Math.round(n / 1000)} detik.`);
      setTimeout(buka, n);
    });
    ws.addEventListener('error', () => { /* penutupan ditangani di 'close' */ });
  };
  buka();
}

async function sambungConnector() {
  let mod;
  try {
    mod = await import('tiktok-live-connector');
  } catch {
    catat('paket tiktok-live-connector belum terpasang.');
    catat('Jalankan: npm install tiktok-live-connector');
    catat('Sementara itu server tetap jalan dalam mode demo.');
    return;
  }
  if (!ROOM) {
    catat('Butuh nama pengguna TikTok: node server.js --sumber=connector --room=namakamu');
    return;
  }
  const Koneksi = mod.WebcastPushConnection || mod.TikTokLiveConnection;
  if (!Koneksi) {
    catat('Paket tiktok-live-connector terpasang tapi bentuknya tidak dikenal. Pakai jalur TikFinity.');
    return;
  }
  const koneksi = new Koneksi(ROOM);
  koneksi.on('gift', (d) => {
    catatMentah('connector', d);
    terimaNormal(normalTikFinity({ event: 'gift', data: d }));
  });
  koneksi.on('chat', (d) => terimaNormal(normalTikFinity({ event: 'chat', data: d })));
  koneksi.on('like', (d) => terimaNormal(normalTikFinity({ event: 'like', data: d })));
  koneksi.on('disconnected', () => catat('koneksi TikTok terputus'));
  koneksi.on('error', (e) => catat('galat koneksi TikTok:', e?.message || e));
  try {
    await koneksi.connect();
    catat(`tersambung ke live @${ROOM}`);
  } catch (e) {
    const pesan = String(e?.info || e?.message || e).replace(/\s+/g, ' ').slice(0, 400);
    catat('gagal menyambung ke live:', pesan);
    catat('Periksa: akun sedang live, nama pengguna benar, dan kunci Euler Stream kalau jalur ini dipakai.');
  }
}

// ---------------------------------------------------------------- HTTP
const TIPE = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.md': 'text/plain; charset=utf-8',
};

function kirimJson(res, kode, isi) {
  const teks = JSON.stringify(isi);
  res.writeHead(kode, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(teks);
}

function bacaBadan(req) {
  return new Promise((selesai, gagal) => {
    let isi = '';
    req.on('data', (c) => {
      isi += c;
      if (isi.length > 65536) { gagal(new Error('badan permintaan terlalu besar')); req.destroy(); }
    });
    req.on('end', () => {
      if (!isi) return selesai({});
      try { selesai(JSON.parse(isi)); } catch (e) { gagal(e); }
    });
    req.on('error', gagal);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const jalur = decodeURIComponent(url.pathname);

  if (jalur === '/api/state') return kirimJson(res, 200, state);
  if (jalur === '/api/config') return kirimJson(res, 200, config);

  if (jalur === '/api/stream') {
    res.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-store',
      connection: 'keep-alive',
    });
    res.write(`data: ${JSON.stringify(state)}\n\n`);
    klienSSE.add(res);
    const denyut = setInterval(() => { try { res.write(': ping\n\n'); } catch { /* diabaikan */ } }, 20000);
    req.on('close', () => { clearInterval(denyut); klienSSE.delete(res); });
    return;
  }

  if (jalur === '/api/demo' && req.method === 'POST') {
    let badan;
    try { badan = await bacaBadan(req); } catch (e) { return kirimJson(res, 400, { galat: e.message }); }
    const jenis = String(badan.jenis || '');
    if (jenis === 'gift') {
      if (!badan.gift) return kirimJson(res, 400, { galat: 'butuh "gift"' });
      antre({ jenis: 'gift', nama: badan.nama || 'penonton-demo', gift: String(badan.gift), jumlah: Number(badan.jumlah) || 1 });
    } else if (jenis === 'komentar') {
      antre({ jenis: 'komentar', nama: badan.nama || 'penonton-demo', teks: String(badan.teks || '') });
    } else if (jenis === 'like') {
      antre({ jenis: 'like', nama: badan.nama || 'penonton-demo', jumlah: Number(badan.jumlah) || 1 });
    } else {
      return kirimJson(res, 400, { galat: 'jenis harus gift, komentar, atau like' });
    }
    return kirimJson(res, 200, { diterima: true, antrean: antrean.length });
  }

  if (jalur === '/api/reset' && req.method === 'POST') {
    state = stateAwal();
    antrean.length = 0;
    siarkan();
    return kirimJson(res, 200, { direset: true });
  }

  // berkas statis
  const peta = { '/': 'overlay.html', '/demo': 'demo.html' };
  const namaBerkas = peta[jalur] || jalur.replace(/^\//, '');
  const penuh = path.resolve(AKAR, namaBerkas);
  if (!penuh.startsWith(AKAR + path.sep) || penuh.includes(`${path.sep}node_modules${path.sep}`) || path.basename(penuh).startsWith('.')) {
    res.writeHead(403); return res.end('terlarang');
  }
  fs.readFile(penuh, (galat, isi) => {
    if (galat) { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); return res.end('tidak ditemukan'); }
    res.writeHead(200, { 'content-type': TIPE[path.extname(penuh)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(isi);
  });
});

server.listen(PORT, () => {
  catat('Kandang jalan.');
  catat(`  Tampilan OBS : http://localhost:${PORT}/`);
  catat(`  Panel demo   : http://localhost:${PORT}/demo`);
  catat(`  Sumber event : ${SUMBER}`);
  if (SUMBER === 'tikfinity') sambungTikFinity();
  else if (SUMBER === 'connector') sambungConnector();
  else catat('  Mode demo: tidak ada koneksi live. Pakai panel demo atau --sumber=tikfinity.');
});

process.on('SIGINT', () => { catat('berhenti'); process.exit(0); });
