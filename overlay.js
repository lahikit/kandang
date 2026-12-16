// Kandang - tampilan siaran. Satu kanvas 1080x1920, tanpa aset luar.
const K = { W: 1080, H: 1920 };
const kanvas = document.getElementById('kanvas');
const ctx = kanvas.getContext('2d');
let dpr = 1;

let state = null;
let terakhirDimainkan = 0;
let waktu = 0;
let partikel = [];
let melayang = [];
let bintang = [];

const reaksi = { kedip: 0, kedipTimer: 2.4, kunyah: 0, kejut: 0, kilat: 0, arah: 0, arahTimer: 0, bubble: null };

const PALET = [
  { a: '#8ff0d4', b: '#25a98a', c: '#e8fff9', cahaya: '#7ef0d0' },
  { a: '#9bd8ff', b: '#2b7fbf', c: '#eaf7ff', cahaya: '#8ed6ff' },
  { a: '#c9b6ff', b: '#7350d1', c: '#f4eeff', cahaya: '#b79dff' },
  { a: '#ffd47e', b: '#cf7d1e', c: '#fff7e4', cahaya: '#ffc85c' },
  { a: '#ffb3d1', b: '#bd1459', c: '#ffe9f2', cahaya: '#ff9ac4' },
  { a: '#ffe9a8', b: '#d99a12', c: '#fffdf2', cahaya: '#ffdd77' },
];

const KANDANG = { x: 70, y: 340, w: 940, h: 1040, r: 44 };
const LANTAI = 1300;
const TENGAH = 540;

// ------------------------------------------------------------------ utilitas
function rr(x, y, w, h, r) {
  const rr2 = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr2, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr2);
  ctx.arcTo(x + w, y + h, x, y + h, rr2);
  ctx.arcTo(x, y + h, x, y, rr2);
  ctx.arcTo(x, y, x + w, y, rr2);
  ctx.closePath();
}
const acak = (a, b) => a + Math.random() * (b - a);
function huruf(spasi) { try { ctx.letterSpacing = spasi; } catch { /* diabaikan */ } }

function aturUkuran() {
  const skala = Math.min(window.innerWidth / K.W, window.innerHeight / K.H) || 1;
  kanvas.style.width = Math.round(K.W * skala) + 'px';
  kanvas.style.height = Math.round(K.H * skala) + 'px';
  dpr = Math.min(2, window.devicePixelRatio || 1);
  kanvas.width = Math.round(K.W * dpr);
  kanvas.height = Math.round(K.H * dpr);
}

function siapkanBintang() {
  bintang = [];
  for (let i = 0; i < 90; i++) {
    bintang.push({ x: Math.random() * K.W, y: Math.random() * K.H, r: acak(0.7, 2.2), a: acak(0.08, 0.35), f: acak(0.4, 1.6) });
  }
}

// --------------------------------------------------------------------- masuk
async function mulai() {
  aturUkuran();
  siapkanBintang();
  window.addEventListener('resize', aturUkuran);
  try {
    state = await (await fetch('/api/state')).json();
    terakhirDimainkan = state.terakhir?.id || 0;
  } catch { /* server belum siap */ }
  sambungStream();
  requestAnimationFrame(putar);
}

function sambungStream() {
  if (!window.EventSource) {
    setInterval(async () => {
      try { terima(await (await fetch('/api/state')).json()); } catch { /* coba lagi */ }
    }, 500);
    return;
  }
  const es = new EventSource('/api/stream');
  es.onmessage = (e) => {
    try { terima(JSON.parse(e.data)); } catch { /* bingkai rusak diabaikan */ }
  };
  es.onerror = () => { /* EventSource menyambung sendiri */ };
}

function terima(baru) {
  state = baru;
  const t = state.terakhir;
  if (t && t.id > terakhirDimainkan) {
    terakhirDimainkan = t.id;
    mainkan(t);
  }
}

// ------------------------------------------------------------------- animasi
function mainkan(ev) {
  if (ev.jenis === 'gift' && ev.aksi === 'bentuk') {
    reaksi.kilat = 1;
    reaksi.kejut = 1;
    for (let i = 0; i < 26; i++) {
      partikel.push({ jenis: 'kilau', x: TENGAH + acak(-260, 260), y: 900 + acak(-220, 200), vx: acak(-40, 40), vy: acak(-120, -30), umur: 0, hidup: acak(1.1, 2.0), warna: '#fff3b0', ukuran: acak(6, 14) });
    }
    partikel.push({ jenis: 'cincin', x: TENGAH, y: 980, umur: 0, hidup: 1.1, warna: '#ffe9a8' });
    melayang.push({ teks: `${ev.gift} x${ev.jumlah}`, sub: 'BENTUK BARU', x: TENGAH, y: 760, umur: 0, hidup: 2.6, warna: '#ffe9a8', ukuran: 52 });
  } else if (ev.jenis === 'gift') {
    for (let i = 0; i < 10; i++) {
      partikel.push({ jenis: 'remah', x: TENGAH + acak(-110, 110), y: 430 + acak(-40, 60), vx: acak(-20, 20), vy: acak(40, 90), umur: 0, hidup: acak(0.9, 1.4), warna: '#ffd8a8', ukuran: acak(7, 13) });
    }
    setTimeout(() => { reaksi.kunyah = 1; }, 420);
    melayang.push({ teks: `+${ev.koin} koin`, sub: `${ev.gift} x${ev.jumlah}`, x: TENGAH, y: 780, umur: 0, hidup: 2.1, warna: '#9ff5d8', ukuran: 40 });
  } else if (ev.jenis === 'komentar') {
    reaksi.bubble = { nama: ev.nama, teks: ev.teks, umur: 0 };
    reaksi.arah = (hash(ev.nama) % 2 === 0 ? 1 : -1) * 0.9;
    reaksi.arahTimer = 2.6;
  } else if (ev.jenis === 'like') {
    const n = Math.min(14, Math.max(1, Math.round(ev.jumlah / 10)));
    for (let i = 0; i < n; i++) {
      partikel.push({ jenis: 'hati', x: TENGAH + acak(-220, 220), y: 1200 + acak(-80, 60), vx: acak(-16, 16), vy: acak(-130, -70), umur: 0, hidup: acak(1.4, 2.2), warna: '#fb7185', ukuran: acak(14, 26) });
    }
  }
}
function hash(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) % 100000; return h; }

// --------------------------------------------------------------------- gambar
function putar(ms) {
  const dt = Math.min(0.05, (ms - (putar.lalu || ms)) / 1000);
  putar.lalu = ms;
  waktu += dt;

  reaksi.kedipTimer -= dt;
  if (reaksi.kedipTimer <= 0) { reaksi.kedip = 1; reaksi.kedipTimer = acak(2.2, 4.4); }
  reaksi.kedip = Math.max(0, reaksi.kedip - dt * 5.5);
  reaksi.kunyah = Math.max(0, reaksi.kunyah - dt * 1.6);
  reaksi.kejut = Math.max(0, reaksi.kejut - dt * 1.4);
  reaksi.kilat = Math.max(0, reaksi.kilat - dt * 1.8);
  reaksi.arahTimer = Math.max(0, reaksi.arahTimer - dt);
  if (reaksi.arahTimer === 0) reaksi.arah *= 0.92;
  if (reaksi.bubble) { reaksi.bubble.umur += dt; if (reaksi.bubble.umur > 3.6) reaksi.bubble = null; }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, K.W, K.H);
  latar();
  kepala();
  kandang();
  hud();
  gambarPartikel(dt);
  if (reaksi.kilat > 0) {
    ctx.fillStyle = `rgba(255,255,255,${reaksi.kilat * 0.45})`;
    ctx.fillRect(0, 0, K.W, K.H);
  }
  requestAnimationFrame(putar);
}

function latar() {
  const g = ctx.createLinearGradient(0, 0, 0, K.H);
  g.addColorStop(0, '#060a15');
  g.addColorStop(0.55, '#0a1120');
  g.addColorStop(1, '#05070f');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, K.W, K.H);
  for (const b of bintang) {
    ctx.globalAlpha = b.a * (0.6 + 0.4 * Math.sin(waktu * b.f + b.x));
    ctx.fillStyle = '#cfe6ff';
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const v = ctx.createRadialGradient(TENGAH, 900, 300, TENGAH, 900, 1250);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, K.W, K.H);
}

function kepala() {
  const tahap = state?.tahap ?? 0;
  const p = PALET[Math.min(PALET.length - 1, tahap)];
  huruf('12px');
  ctx.font = '600 30px Inter, system-ui, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#6f8bb5';
  ctx.textAlign = 'left';
  ctx.fillText('KANDANG', 72, 112);
  huruf('0px');

  ctx.font = '800 92px Inter, system-ui, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#f2f7ff';
  ctx.fillText(state?.namaMakhluk || 'Bibi', 70, 214);

  const namaTahap = (state?.tahapNama || [])[tahap] || `Tahap ${tahap}`;
  const label = `TAHAP ${tahap} · ${String(namaTahap).toUpperCase()}`;
  huruf('4px');
  ctx.font = '700 26px Inter, system-ui, "Segoe UI", Roboto, sans-serif';
  const lebar = ctx.measureText(label).width + 48;
  rr(70, 246, lebar, 54, 27);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fill();
  ctx.strokeStyle = p.cahaya + '88';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = p.a;
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 94, 274);
  ctx.textBaseline = 'alphabetic';
  huruf('0px');

  if (state?.topGifter) {
    const teksTop = `TOP GIFT @${String(state.topGifter.nama).slice(0, 16)} · ${state.topGifter.koin} koin`;
    ctx.font = '700 26px Inter, system-ui, "Segoe UI", Roboto, sans-serif';
    const lebarNama = ctx.measureText(state?.namaMakhluk || 'Bibi').width;
    const lebarTop = ctx.measureText(teksTop).width;
    if (70 + lebarNama * 1.02 + 40 + lebarTop <= 1010) {
      ctx.fillStyle = '#f5c26b';
      ctx.textAlign = 'right';
      ctx.fillText(teksTop, 1010, 210);
      ctx.textAlign = 'left';
    }
  }

  // lencana status di kanan atas
  const hidup = state?.sumber && state.sumber !== 'demo';
  const teks = hidup ? 'LIVE' : 'DEMO';
  ctx.font = '700 24px Inter, system-ui, "Segoe UI", Roboto, sans-serif';
  const lw = ctx.measureText(teks).width + 56;
  rr(1010 - lw, 92, lw, 50, 25);
  ctx.fillStyle = hidup ? 'rgba(248,113,113,0.16)' : 'rgba(148,163,184,0.14)';
  ctx.fill();
  ctx.beginPath(); ctx.arc(1010 - lw + 26, 117, 8, 0, Math.PI * 2);
  ctx.fillStyle = hidup ? '#f87171' : '#94a3b8';
  ctx.fill();
  ctx.fillStyle = hidup ? '#fca5a5' : '#cbd5e1';
  ctx.fillText(teks, 1010 - lw + 42, 126);
}

function kandang() {
  const { x, y, w, h, r } = KANDANG;
  const p = PALET[Math.min(PALET.length - 1, state?.tahap ?? 0)];

  // bayangan luar
  ctx.save();
  ctx.shadowColor = p.cahaya + '55';
  ctx.shadowBlur = 60;
  rr(x, y, w, h, r);
  ctx.fillStyle = '#0a1421';
  ctx.fill();
  ctx.restore();

  // bingkai
  const bingkai = ctx.createLinearGradient(x, y, x + w, y + h);
  bingkai.addColorStop(0, '#42557c');
  bingkai.addColorStop(0.5, '#1d2941');
  bingkai.addColorStop(1, '#3a4a6b');
  rr(x, y, w, h, r);
  ctx.lineWidth = 18;
  ctx.strokeStyle = bingkai;
  ctx.stroke();

  // dalam kaca
  ctx.save();
  rr(x + 9, y + 9, w - 18, h - 18, r - 9);
  ctx.clip();

  const isi = ctx.createLinearGradient(0, y, 0, y + h);
  isi.addColorStop(0, '#0b2a3c');
  isi.addColorStop(0.45, '#081a28');
  isi.addColorStop(1, '#050f18');
  ctx.fillStyle = isi;
  ctx.fillRect(x, y, w, h);

  // lampu atas
  const lampu = ctx.createRadialGradient(TENGAH, y + 30, 20, TENGAH, y + 30, 780);
  lampu.addColorStop(0, p.cahaya + '40');
  lampu.addColorStop(0.5, p.cahaya + '12');
  lampu.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = lampu;
  ctx.fillRect(x, y, w, h);

  // tanaman siluet di belakang
  ctx.fillStyle = 'rgba(10,40,45,0.85)';
  for (const t of [{ bx: 180, s: 1.1 }, { bx: 300, s: 0.8 }, { bx: 800, s: 1.25 }, { bx: 900, s: 0.85 }]) {
    ctx.beginPath();
    ctx.moveTo(t.bx, LANTAI + 10);
    ctx.bezierCurveTo(t.bx - 40 * t.s, LANTAI - 120 * t.s, t.bx + 30 * t.s, LANTAI - 220 * t.s, t.bx + 8 * t.s, LANTAI - 330 * t.s);
    ctx.bezierCurveTo(t.bx + 60 * t.s, LANTAI - 200 * t.s, t.bx + 70 * t.s, LANTAI - 90 * t.s, t.bx + 26 * t.s, LANTAI + 10);
    ctx.closePath();
    ctx.fill();
  }

  // lantai
  const lantai = ctx.createRadialGradient(TENGAH, LANTAI, 20, TENGAH, LANTAI, 460);
  lantai.addColorStop(0, 'rgba(120,220,210,0.16)');
  lantai.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = lantai;
  ctx.beginPath();
  ctx.ellipse(TENGAH, LANTAI + 18, 430, 90, 0, 0, Math.PI * 2);
  ctx.fill();

  // debu melayang
  for (let i = 0; i < 22; i++) {
    const bx = (i * 137) % 900 + 90;
    const by = 420 + ((i * 211 + waktu * 22) % 860);
    ctx.globalAlpha = 0.18 + 0.12 * Math.sin(waktu + i);
    ctx.fillStyle = '#bfefff';
    ctx.beginPath(); ctx.arc(bx, by, 2.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  gambarMakhluk();

  // kilau kaca
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = 'rgba(180,225,255,0.038)';
  ctx.beginPath();
  ctx.moveTo(x - 60, y + 320); ctx.lineTo(x + 320, y - 40);
  ctx.lineTo(x + 470, y - 40); ctx.lineTo(x + 90, y + 360);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + 40, y + h + 40); ctx.lineTo(x + 560, y + h - 520);
  ctx.lineTo(x + 660, y + h - 520); ctx.lineTo(x + 140, y + h + 40);
  ctx.closePath(); ctx.fill();
  ctx.restore();

  ctx.restore();

  // alas bawah
  rr(x - 16, y + h - 6, w + 32, 56, 20);
  const alas = ctx.createLinearGradient(0, y + h - 6, 0, y + h + 50);
  alas.addColorStop(0, '#2a3852');
  alas.addColorStop(1, '#131c2c');
  ctx.fillStyle = alas;
  ctx.fill();

  if (reaksi.bubble) balon(reaksi.bubble);
}

function gambarMakhluk() {
  const ukuran = state?.ukuran ?? 0.75;
  const tahap = Math.min(PALET.length - 1, state?.tahap ?? 0);
  const p = PALET[tahap];
  const skala = 0.62 + (ukuran - 0.75) * 0.72;
  const napas = 1 + Math.sin(waktu * 1.7) * 0.022;
  const kejut = 1 + reaksi.kejut * 0.08;
  const kunyahY = 1 - reaksi.kunyah * 0.07;
  const kunyahX = 1 + reaksi.kunyah * 0.06;

  const cx = TENGAH + reaksi.arah * 18;
  const kaki = LANTAI + 8;
  const tinggi = 210 * skala;
  const lebar = 236 * skala;
  const cy = kaki - tinggi * 0.52;

  // bayangan
  ctx.save();
  ctx.globalAlpha = 0.4;
  ctx.fillStyle = '#04121a';
  ctx.beginPath();
  ctx.ellipse(cx, kaki + 6, lebar * 0.55, 26 * skala, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // aura tahap tinggi
  if (tahap >= 3) {
    const a = ctx.createRadialGradient(cx, cy, lebar * 0.4, cx, cy, lebar * 1.5);
    a.addColorStop(0, p.cahaya + '2e');
    a.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = a;
    ctx.beginPath(); ctx.arc(cx, cy, lebar * 1.5, 0, Math.PI * 2); ctx.fill();
  }

  // sayap tahap 4+
  if (tahap >= 4) {
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.globalAlpha = 0.26;
      ctx.fillStyle = p.a;
      ctx.beginPath();
      ctx.moveTo(cx + s * lebar * 0.42, cy - tinggi * 0.1);
      ctx.bezierCurveTo(cx + s * lebar * 1.02, cy - tinggi * 0.5, cx + s * lebar * 1.08, cy + tinggi * 0.1, cx + s * lebar * 0.5, cy + tinggi * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // antena tahap 1+
  if (tahap >= 1) {
    ctx.strokeStyle = p.b;
    ctx.lineWidth = 6 * skala;
    ctx.lineCap = 'round';
    for (const s of [-1, 1]) {
      const ux = cx + s * 80 * skala;
      const uy = cy - tinggi * 0.62;
      ctx.beginPath();
      ctx.moveTo(cx + s * 52 * skala, cy - tinggi * 0.38);
      ctx.quadraticCurveTo(ux, uy - 30 * skala, ux + s * 8 * skala, uy - 46 * skala);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ux + s * 8 * skala, uy - 50 * skala, 11 * skala, 0, Math.PI * 2);
      ctx.fillStyle = p.c;
      ctx.fill();
      ctx.globalAlpha = 0.35 + 0.25 * Math.sin(waktu * 3 + s);
      ctx.beginPath();
      ctx.arc(ux + s * 8 * skala, uy - 50 * skala, 20 * skala, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  // badan
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(kunyahX * kejut, kunyahY * napas * kejut);
  const badan = ctx.createRadialGradient(-lebar * 0.2, -tinggi * 0.25, 10, 0, 0, lebar * 0.75);
  badan.addColorStop(0, p.a);
  badan.addColorStop(0.62, p.b);
  badan.addColorStop(1, '#0b2b33');
  ctx.fillStyle = badan;
  ctx.beginPath();
  ctx.ellipse(0, 0, lebar * 0.5, tinggi * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // perut
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = p.c;
  ctx.beginPath();
  ctx.ellipse(0, tinggi * 0.16, lebar * 0.3, tinggi * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // sirip tahap 2+
  if (tahap >= 2) {
    ctx.fillStyle = p.b;
    ctx.globalAlpha = 0.85;
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(s * lebar * 0.44, -26 + i * 34);
        ctx.quadraticCurveTo(s * lebar * 0.74, -18 + i * 36, s * lebar * 0.46, 10 + i * 34);
        ctx.quadraticCurveTo(s * lebar * 0.52, -8 + i * 34, s * lebar * 0.44, -26 + i * 34);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  // tangan kecil
  ctx.fillStyle = p.b;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(s * lebar * 0.44, tinggi * 0.1, 26 * skala, 18 * skala, s * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // mata
  const buka = 1 - reaksi.kedip;
  for (const s of [-1, 1]) {
    const ex = s * 46 * skala;
    const ey = -tinggi * 0.1;
    ctx.fillStyle = '#f7feff';
    ctx.beginPath();
    ctx.ellipse(ex, ey, 34 * skala, 38 * skala * Math.max(0.08, buka), 0, 0, Math.PI * 2);
    ctx.fill();
    if (buka > 0.25) {
      ctx.fillStyle = '#08202a';
      ctx.beginPath();
      ctx.arc(ex + reaksi.arah * 10 * skala, ey + 4 * skala, 17 * skala * buka, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(ex + reaksi.arah * 10 * skala - 6 * skala, ey - 4 * skala, 6 * skala, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // mulut
  ctx.strokeStyle = '#08202a';
  ctx.lineWidth = 6 * skala;
  ctx.lineCap = 'round';
  const bukaan = 6 * skala + reaksi.kunyah * 22 * skala;
  ctx.beginPath();
  ctx.ellipse(0, tinggi * 0.14, 22 * skala, bukaan, 0, 0, Math.PI);
  ctx.stroke();
  if (reaksi.kunyah > 0.15) {
    ctx.fillStyle = '#0d3440';
    ctx.beginPath();
    ctx.ellipse(0, tinggi * 0.14, 20 * skala, bukaan * 0.85, 0, 0, Math.PI);
    ctx.fill();
  }

  // pipi
  ctx.globalAlpha = 0.25;
  ctx.fillStyle = '#ff9ec4';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(s * 76 * skala, tinggi * 0.06, 20 * skala, 12 * skala, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // mahkota tahap 3+
  if (tahap >= 3) {
    ctx.fillStyle = p.c;
    for (let i = -2; i <= 2; i++) {
      const hx = i * 32 * skala;
      const hy = -tinggi * 0.56;
      ctx.beginPath();
      ctx.moveTo(hx - 12 * skala, hy);
      ctx.lineTo(hx, hy - (34 + Math.abs(i) * -8) * skala);
      ctx.lineTo(hx + 12 * skala, hy);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();

  // halo tahap 5
  if (tahap >= 5) {
    ctx.save();
    ctx.globalAlpha = 0.75;
    ctx.strokeStyle = '#ffe9a8';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.ellipse(cx, cy - tinggi * 1.02, 84 * skala, 22 * skala, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function balon(b) {
  const teks = String(b.teks || '').slice(0, 80);
  ctx.font = '500 34px Inter, system-ui, "Segoe UI", Roboto, sans-serif';
  const kata = teks.split(' ');
  const baris = [];
  let kini = '';
  for (const k of kata) {
    const coba = kini ? kini + ' ' + k : k;
    if (ctx.measureText(coba).width > 560 && kini) { baris.push(kini); kini = k; } else { kini = coba; }
  }
  if (kini) baris.push(kini);
  const tampil = baris.slice(0, 3);
  const lebar = Math.max(...tampil.map((s) => ctx.measureText(s).width), 180) + 64;
  const tinggi = 60 + tampil.length * 44;
  const x = Math.min(K.W - lebar - 60, Math.max(60, TENGAH - lebar / 2));
  const y = 760 - tinggi;

  ctx.save();
  ctx.globalAlpha = Math.min(1, Math.max(0, (3.6 - b.umur) / 0.7));
  rr(x, y, lebar, tinggi, 28);
  ctx.fillStyle = 'rgba(12,24,40,0.97)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,210,255,0.6)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(TENGAH - 16, y + tinggi);
  ctx.lineTo(TENGAH, y + tinggi + 26);
  ctx.lineTo(TENGAH + 16, y + tinggi);
  ctx.closePath();
  ctx.fillStyle = 'rgba(12,24,40,0.97)';
  ctx.fill();

  ctx.font = '700 24px Inter, system-ui, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#7dd3fc';
  ctx.textAlign = 'left';
  ctx.fillText('@' + String(b.nama || 'penonton').slice(0, 22), x + 32, y + 40);
  ctx.font = '500 34px Inter, system-ui, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#eef6ff';
  tampil.forEach((s, i) => ctx.fillText(s, x + 32, y + 84 + i * 44));
  ctx.restore();
}

function hud() {
  const energi = Math.max(0, Math.min(100, state?.energi ?? 0));
  const p = PALET[Math.min(PALET.length - 1, state?.tahap ?? 0)];

  huruf('8px');
  ctx.font = '700 26px Inter, system-ui, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#7f96b8';
  ctx.textAlign = 'left';
  ctx.fillText('ENERGI', 72, 1470);
  huruf('0px');

  rr(70, 1488, 940, 46, 23);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fill();
  ctx.save();
  rr(70, 1488, 940, 46, 23);
  ctx.clip();
  const isi = ctx.createLinearGradient(70, 0, 1010, 0);
  isi.addColorStop(0, energi < 25 ? '#f87171' : '#22c55e');
  isi.addColorStop(1, energi < 25 ? '#fca5a5' : '#6ee7b7');
  ctx.fillStyle = isi;
  ctx.fillRect(70, 1488, 940 * (energi / 100), 46);
  ctx.restore();

  ctx.font = '700 24px Inter, system-ui, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = '#eaf3ff';
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(energi)}%`, 1000, 1520);
  ctx.textAlign = 'left';

  const chip = (x, label, nilai) => {
    rr(x, 1556, 296, 108, 24);
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 2;
    ctx.stroke();
    huruf('5px');
    ctx.font = '700 20px Inter, system-ui, "Segoe UI", Roboto, sans-serif';
    ctx.fillStyle = '#7f96b8';
    ctx.fillText(label, x + 28, 1592);
    huruf('0px');
    ctx.font = '800 40px Inter, system-ui, "Segoe UI", Roboto, sans-serif';
    ctx.fillStyle = '#f2f7ff';
    ctx.fillText(String(nilai), x + 28, 1642);
  };
  chip(70, 'KOIN', state?.totalKoin ?? 0);
  chip(392, 'GIFT', state?.totalGift ?? 0);
  chip(714, 'LIKE', state?.totalLike ?? 0);

  // riwayat
  const riwayat = (state?.riwayat || []).slice(0, 3);
  let y = 1716;
  ctx.font = '500 30px Inter, system-ui, "Segoe UI", Roboto, sans-serif';
  for (const r of riwayat) {
    const warna = r.jenis === 'gift' ? (r.aksi === 'bentuk' ? '#ffe9a8' : '#9ff5d8') : r.jenis === 'komentar' ? '#7dd3fc' : '#fb7185';
    ctx.fillStyle = warna;
    ctx.beginPath(); ctx.arc(84, y - 10, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(230,240,255,0.86)';
    const teks = r.jenis === 'gift'
      ? `${r.nama} · ${r.gift} x${r.jumlah} · ${r.koin} koin`
      : r.jenis === 'komentar'
        ? `${r.nama} · "${String(r.teks).slice(0, 40)}"`
        : `${r.nama} · ${r.jumlah} like`;
    ctx.fillText(teks.slice(0, 52), 112, y);
    y += 52;
  }

  ctx.font = '400 24px Inter, system-ui, "Segoe UI", Roboto, sans-serif';
  ctx.fillStyle = 'rgba(150,175,205,0.75)';
  ctx.textAlign = 'center';
  ctx.fillText('Gift kecil = makan · Gift besar = berubah bentuk · Komentar & like = dia menoleh', TENGAH, 1870);
  ctx.textAlign = 'left';
}

function gambarPartikel(dt) {
  for (const q of partikel) {
    q.umur += dt;
    if (q.jenis === 'remah') { q.vy += 380 * dt; q.y += q.vy * dt; q.x += q.vx * dt; }
    else if (q.jenis === 'hati') { q.y += q.vy * dt; q.x += Math.sin(q.umur * 4) * 24 * dt; }
    else if (q.jenis === 'kilau') { q.x += q.vx * dt; q.y += q.vy * dt; }
    const hidup = 1 - q.umur / q.hidup;
    if (hidup <= 0) continue;
    ctx.globalAlpha = Math.max(0, Math.min(1, hidup));
    if (q.jenis === 'hati') {
      ctx.fillStyle = q.warna;
      ctx.beginPath();
      const s = q.ukuran;
      ctx.moveTo(q.x, q.y + s * 0.35);
      ctx.bezierCurveTo(q.x - s, q.y - s * 0.3, q.x - s * 0.4, q.y - s, q.x, q.y - s * 0.35);
      ctx.bezierCurveTo(q.x + s * 0.4, q.y - s, q.x + s, q.y - s * 0.3, q.x, q.y + s * 0.35);
      ctx.fill();
    } else if (q.jenis === 'cincin') {
      ctx.strokeStyle = q.warna;
      ctx.lineWidth = 10 * hidup;
      ctx.beginPath();
      ctx.arc(q.x, q.y, 120 + q.umur * 420, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = q.warna;
      ctx.beginPath();
      ctx.arc(q.x, q.y, q.ukuran * (q.jenis === 'kilau' ? hidup : 1), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  partikel = partikel.filter((q) => q.umur < q.hidup);

  ctx.textAlign = 'center';
  for (const m of melayang) {
    m.umur += dt;
    const hidup = 1 - m.umur / m.hidup;
    if (hidup <= 0) continue;
    ctx.globalAlpha = Math.max(0, Math.min(1, hidup * 1.4));
    ctx.font = `800 ${m.ukuran}px Inter, system-ui, "Segoe UI", Roboto, sans-serif`;
    ctx.fillStyle = m.warna;
    ctx.fillText(m.teks, m.x, m.y - m.umur * 46);
    if (m.sub) {
      ctx.font = '600 30px Inter, system-ui, "Segoe UI", Roboto, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.fillText(m.sub, m.x, m.y - m.umur * 46 + 40);
    }
  }
  melayang = melayang.filter((m) => m.umur < m.hidup);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

mulai();
