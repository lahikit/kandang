// TikFinity palsu: server WebSocket kecil tanpa dependensi yang meniru bentuk
// bingkai TikFinity, supaya jalur live bisa diuji tanpa siaran dan tanpa TikFinity.
// Jalankan sendiri:  node tikfinity-palsu.mjs
// Dipakai uji:       import { mulaiPalsu } from './tikfinity-palsu.mjs'
import http from 'node:http';
import crypto from 'node:crypto';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function bingkaiTeks(teks) {
  const isi = Buffer.from(teks, 'utf8');
  const n = isi.length;
  let kepala;
  if (n < 126) {
    kepala = Buffer.from([0x81, n]);
  } else if (n < 65536) {
    kepala = Buffer.alloc(4);
    kepala[0] = 0x81; kepala[1] = 126; kepala.writeUInt16BE(n, 2);
  } else {
    kepala = Buffer.alloc(10);
    kepala[0] = 0x81; kepala[1] = 127; kepala.writeBigUInt64BE(BigInt(n), 2);
  }
  return Buffer.concat([kepala, isi]);
}

export function mulaiPalsu({ port = 21213, senyap = true } = {}) {
  const klien = new Set();
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('TikFinity palsu aktif. Ini bukan TikFinity sungguhan.\n');
  });

  server.on('upgrade', (req, socket) => {
    const kunci = req.headers['sec-websocket-key'];
    if (!kunci) { socket.destroy(); return; }
    const terima = crypto.createHash('sha1').update(kunci + GUID).digest('base64');
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${terima}\r\n\r\n`,
    );
    klien.add(socket);
    const buang = () => klien.delete(socket);
    socket.on('close', buang);
    socket.on('error', buang);
    socket.on('data', () => { /* bingkai dari klien tidak dipakai */ });
    socket.write(bingkaiTeks(JSON.stringify({ event: 'config', data: { versi: 'palsu' } })));
    if (!senyap) console.log(`[tikfinity-palsu] klien tersambung (${klien.size})`);
  });

  function kirim(objek) {
    const bingkai = bingkaiTeks(JSON.stringify(objek));
    for (const s of klien) {
      try { s.write(bingkai); } catch { klien.delete(s); }
    }
    return klien.size;
  }

  const siap = new Promise((selesai, gagal) => {
    server.once('error', gagal);
    server.listen(port, '127.0.0.1', () => selesai());
  });

  return {
    port,
    siap,
    kirim,
    jumlahKlien: () => klien.size,
    hentikan: () => new Promise((selesai) => {
      for (const s of klien) { try { s.destroy(); } catch { /* diabaikan */ } }
      server.close(() => selesai());
    }),
  };
}

// ---------------------------------------------------------------- mode CLI
if (process.argv[1] && process.argv[1].endsWith('tikfinity-palsu.mjs')) {
  const port = Number(process.argv.find((a) => a.startsWith('--port='))?.split('=')[1] || 21213);
  const palsu = mulaiPalsu({ port, senyap: false });
  await palsu.siap;
  console.log(`[tikfinity-palsu] mendengarkan di ws://127.0.0.1:${port}`);
  console.log('[tikfinity-palsu] mengirim urutan contoh tiap 6 detik. Ctrl+C untuk berhenti.');

  let putaran = 0;
  setInterval(() => {
    if (palsu.jumlahKlien() === 0) return;
    putaran++;
    const nama = ['rina', 'bagas', 'sari', 'dimas'][putaran % 4];
    const urutan = [
      { event: 'gift', data: { nickname: nama, uniqueId: nama, giftName: 'Rose', giftId: 5655, repeatCount: 1, repeatEnd: true, diamondCount: 1, groupId: `g${putaran}` } },
      { event: 'chat', data: { nickname: nama, uniqueId: nama, comment: 'makhluknya lucu!' } },
      { event: 'like', data: { nickname: nama, uniqueId: nama, likeCount: 15 } },
      { event: 'gift', data: { nickname: nama, uniqueId: nama, giftName: 'Galaxy', giftId: 1000, repeatCount: 1, repeatEnd: true, diamondCount: 1000, groupId: `g${putaran}b` } },
    ];
    urutan.forEach((b, i) => setTimeout(() => palsu.kirim(b), i * 900));
  }, 6000);
}
