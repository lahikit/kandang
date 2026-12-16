// Uji mandiri Kandang: logika gift, antrean, jalur TikFinity, dan berkas statis.
// Jalankan: node uji.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { setTimeout as tidur } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { mulaiPalsu } from './tikfinity-palsu.mjs';

const AKAR = path.dirname(fileURLToPath(import.meta.url));
let lulus = 0;
let gagal = 0;

async function uji(nama, fn) {
  try {
    await fn();
    console.log('  ok    ' + nama);
    lulus++;
  } catch (e) {
    console.log('  GAGAL ' + nama);
    console.log('        ' + (e?.message || e));
    gagal++;
  }
}

async function tunggu(fn, ms = 6000, pesan = 'kondisi tidak tercapai') {
  const mulai = Date.now();
  while (Date.now() - mulai < ms) {
    if (await fn()) return;
    await tidur(60);
  }
  throw new Error(pesan);
}

async function mulaiServer(args) {
  const proc = spawn(process.execPath, ['server.js', ...args], { cwd: AKAR, stdio: ['ignore', 'pipe', 'pipe'] });
  let keluaran = '';
  proc.stdout.on('data', (d) => { keluaran += d; });
  proc.stderr.on('data', (d) => { keluaran += d; });
  const port = Number(args.find((a) => a.startsWith('--port=')).split('=')[1]);
  await tunggu(async () => {
    try { return (await fetch(`http://127.0.0.1:${port}/api/state`)).ok; } catch { return false; }
  }, 8000, 'server tidak siap');
  return {
    port,
    keluaran: () => keluaran,
    stop: () => new Promise((selesai) => { proc.on('exit', selesai); proc.kill('SIGKILL'); }),
  };
}

const state = async (port) => (await fetch(`http://127.0.0.1:${port}/api/state`)).json();
const demo = (port, badan) => fetch(`http://127.0.0.1:${port}/api/demo`, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(badan),
});

console.log('\nBerkas konfigurasi');

await uji('config-gift.json valid dan lengkap', () => {
  const c = JSON.parse(fs.readFileSync(path.join(AKAR, 'config-gift.json'), 'utf8'));
  assert.ok(c.aturan && c.gift, 'harus punya aturan dan gift');
  const nama = Object.keys(c.gift);
  assert.ok(nama.length >= 40, 'gift terlalu sedikit: ' + nama.length);
  for (const [n, g] of Object.entries(c.gift)) {
    assert.ok(Number(g.koin) > 0, `gift ${n} tanpa koin`);
    assert.ok(['makan', 'bentuk'].includes(g.aksi), `aksi ${n} tidak dikenal`);
  }
  assert.equal(c.tahapNama.length, c.aturan.tahapMaks + 1, 'tahapNama harus sebanyak tahapMaks + 1');
  assert.equal(c.gift.Rose.koin, 1);
  assert.equal(c.gift.Galaxy.aksi, 'bentuk');
  assert.ok(c.aturan.koinBesarMin > c.aturan.koinKecilMaks);
});

console.log('\nMode demo (tanpa live)');
const s1 = await mulaiServer(['--port=8899', '--jeda=0']);
try {
  await uji('halaman tampilan OBS dan panel demo bisa dibuka', async () => {
    const overlay = await fetch(`http://127.0.0.1:${s1.port}/`);
    assert.equal(overlay.status, 200);
    const html = await overlay.text();
    assert.ok(html.includes('kanvas'), 'overlay harus memuat kanvas');
    assert.ok((await fetch(`http://127.0.0.1:${s1.port}/overlay.js`)).ok, 'overlay.js harus tersaji');
    assert.equal((await fetch(`http://127.0.0.1:${s1.port}/demo`)).status, 200);
  });

  await uji('gift kecil menambah energi dan ukuran, tidak menaikkan tahap', async () => {
    const awal = await state(s1.port);
    assert.equal(awal.tahap, 0);
    await demo(s1.port, { jenis: 'gift', gift: 'Rose', jumlah: 1, nama: 'rina' });
    await tunggu(async () => (await state(s1.port)).totalGift === 1);
    const s = await state(s1.port);
    assert.ok(s.energi > awal.energi, 'energi harus naik');
    assert.ok(s.ukuran > awal.ukuran, 'ukuran harus naik');
    assert.equal(s.tahap, 0, 'tahap tidak boleh naik');
    assert.equal(s.totalKoin, 1);
    assert.equal(s.terakhir.aksi, 'makan');
    assert.equal(s.topGifter.nama, 'rina');
  });

  await uji('gift besar mengubah bentuk (tahap naik)', async () => {
    const awal = await state(s1.port);
    await demo(s1.port, { jenis: 'gift', gift: 'Galaxy', jumlah: 1, nama: 'bagas' });
    await tunggu(async () => (await state(s1.port)).totalGift === 2);
    const s = await state(s1.port);
    assert.equal(s.terakhir.aksi, 'bentuk');
    assert.equal(s.tahap, awal.tahap + 2, 'Galaxy menaikkan 2 tahap sesuai config');
    assert.equal(s.totalKoin, awal.totalKoin + 1000);
  });

  await uji('komentar muncul di layar, like menambah hitungan', async () => {
    await demo(s1.port, { jenis: 'komentar', nama: 'sari', teks: 'lucu banget!' });
    await tunggu(async () => (await state(s1.port)).komentarTerakhir?.teks === 'lucu banget!');
    await demo(s1.port, { jenis: 'like', nama: 'sari', jumlah: 20 });
    await tunggu(async () => (await state(s1.port)).totalLike === 20);
  });

  await uji('gift yang tidak ada di config tetap dihitung sebagai makan', async () => {
    const awal = await state(s1.port);
    await demo(s1.port, { jenis: 'gift', gift: 'Gift Misterius', jumlah: 2, nama: 'dimas' });
    await tunggu(async () => (await state(s1.port)).totalGift === awal.totalGift + 2);
    const s = await state(s1.port);
    assert.equal(s.terakhir.aksi, 'makan');
    assert.equal(s.totalKoin, awal.totalKoin + 2, 'gift tak dikenal dihitung 1 koin per buah');
  });

  await uji('reset mengembalikan sesi ke awal', async () => {
    await fetch(`http://127.0.0.1:${s1.port}/api/reset`, { method: 'POST' });
    const s = await state(s1.port);
    assert.equal(s.totalGift, 0);
    assert.equal(s.tahap, 0);
  });

  await uji('berkas di luar folder tidak bisa diambil', async () => {
    const r = await fetch(`http://127.0.0.1:${s1.port}/..%2f..%2fetc%2fpasswd`);
    assert.ok(r.status === 403 || r.status === 404, 'harus ditolak, dapat ' + r.status);
  });
} finally {
  await s1.stop();
}

console.log('\nJalur live lewat TikFinity (dengan TikFinity palsu)');
const palsu = mulaiPalsu({ port: 21299 });
await palsu.siap;
const s2 = await mulaiServer(['--port=8898', '--jeda=0', '--sumber=tikfinity', '--tikfinity=ws://127.0.0.1:21299']);
try {
  await uji('server tersambung ke WebSocket TikFinity', async () => {
    await tunggu(() => palsu.jumlahKlien() === 1, 5000, 'server tidak menyambung ke WebSocket');
    assert.match(s2.keluaran(), /tersambung ke TikFinity/);
  });

  await uji('combo gift dihitung sekali di jumlah akhir, bukan tiap bingkai', async () => {
    const grup = 'combo-1';
    palsu.kirim({ event: 'gift', data: { nickname: 'rina', uniqueId: 'rina', giftName: 'Rose', giftId: 5655, repeatCount: 1, repeatEnd: false, diamondCount: 1, groupId: grup } });
    palsu.kirim({ event: 'gift', data: { nickname: 'rina', uniqueId: 'rina', giftName: 'Rose', giftId: 5655, repeatCount: 3, repeatEnd: false, diamondCount: 1, groupId: grup } });
    palsu.kirim({ event: 'gift', data: { nickname: 'rina', uniqueId: 'rina', giftName: 'Rose', giftId: 5655, repeatCount: 5, repeatEnd: true, diamondCount: 1, groupId: grup } });
    await tunggu(async () => (await state(s2.port)).totalGift === 5, 6000, 'combo tidak tercatat 5');
    const s = await state(s2.port);
    assert.equal(s.totalGift, 5);
    assert.equal(s.totalKoin, 5, 'koin harus 5, bukan 1+3+5');
  });

  await uji('komentar dan like dari TikFinity sampai ke layar', async () => {
    palsu.kirim({ event: 'chat', data: { nickname: 'bagas', uniqueId: 'bagas', comment: 'halo dari live' } });
    await tunggu(async () => (await state(s2.port)).komentarTerakhir?.teks === 'halo dari live', 6000, 'komentar tidak masuk');
    palsu.kirim({ event: 'like', data: { nickname: 'bagas', uniqueId: 'bagas', likeCount: 15 } });
    await tunggu(async () => (await state(s2.port)).totalLike === 15, 6000, 'like tidak masuk');
  });

  await uji('gift besar dari TikFinity menaikkan tahap', async () => {
    palsu.kirim({ event: 'gift', data: { nickname: 'sari', uniqueId: 'sari', giftName: 'Corgi', giftId: 999, repeatCount: 1, repeatEnd: true, diamondCount: 299, groupId: 'x1' } });
    await tunggu(async () => (await state(s2.port)).tahap >= 1, 6000, 'tahap tidak naik');
    const s = await state(s2.port);
    assert.equal(s.terakhir.gift, 'Corgi');
    assert.equal(s.terakhir.koin, 299);
  });

  await uji('event mentah dicatat untuk penyesuaian lapangan', async () => {
    const berkas = path.join(AKAR, 'logs', 'events-mentah-tikfinity.jsonl');
    assert.ok(fs.existsSync(berkas), 'logs/events-mentah-tikfinity.jsonl harus ada');
    const isi = fs.readFileSync(berkas, 'utf8').trim().split('\n');
    assert.ok(isi.length >= 4, 'harus ada beberapa baris tercatat');
    JSON.parse(isi[isi.length - 1]);
  });
} finally {
  await s2.stop();
  await palsu.hentikan();
}

console.log('\nJalur opsional tiktok-live-connector');
const s3 = await mulaiServer(['--port=8897', '--sumber=connector', '--room=contoh']);
try {
  await uji('tanpa paket terpasang, server tetap jalan dan memberi pesan jelas', async () => {
    await tunggu(() => /belum terpasang|Butuh nama pengguna|gagal menyambung/.test(s3.keluaran()), 4000, 'tidak ada pesan yang jelas');
    assert.equal((await fetch(`http://127.0.0.1:${s3.port}/api/state`)).status, 200);
  });
} finally {
  await s3.stop();
}

console.log(`\nSelesai: ${lulus} lulus, ${gagal} gagal\n`);
process.exit(gagal === 0 ? 0 : 1);
