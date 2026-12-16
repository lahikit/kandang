# Kandang

Game interaksi untuk TikTok LIVE: satu makhluk hidup di dalam kandang kaca, tumbuh sepanjang siaran.

- **Gift kecil** (1 sampai 100 koin) memberi makan: energi naik, badannya membesar.
- **Gift besar** (169 koin ke atas) mengubah bentuk: naik satu tahap, warna dan cirinya berubah.
- **Komentar** membuat dia menoleh dan muncul balon berisi komentar itu.
- **Like** menebar hati dan membuatnya bergoyang.

Semua pemetaan gift ke aksi ada di satu berkas, `config-gift.json`. Ubah, simpan, langsung berlaku tanpa restart.

![Tampilan siaran](tampilan.png)

![Panel demo](tampilan-panel-demo.png)

## Yang perlu disiapkan

- **Node.js 22 atau lebih baru** (https://nodejs.org, pilih LTS terbaru). Tidak perlu `npm install`, tidak ada dependensi. Node 22 dipakai karena jalur TikFinity membutuhkan WebSocket bawaan.
- Untuk siaran: **OBS Studio** (atau TikTok LIVE Studio) dengan kanvas vertikal 1080x1920.

## 1. Coba dulu di mode demo (tanpa live)

1. Unduh folder ini (tombol **Code → Download ZIP**), lalu ekstrak.
2. Buka folder hasil ekstrak.
3. Jalankan:
   - Windows: klik dua kali `jalankan-demo.bat`
   - macOS/Linux: jalankan `./jalankan-demo.sh`
   - Atau lewat terminal: `node server.js`
4. Buka **http://localhost:8787/demo** di browser.

Di panel demo ada tombol gift kecil, gift besar, komentar, like, pilihan semua gift, dan reset. Tampilan siaran ada di **http://localhost:8787/** (bisa dibuka di tab lain untuk melihat ukuran penuh).

Pintasan papan tombol di panel demo: `1` gift kecil, `2` gift besar, `3` komentar, `4` like, `0` reset.

Biarkan jendela terminal tetap terbuka selama siaran. Menutupnya mematikan server.

## 2. Memasang di OBS

1. Jalankan server seperti langkah di atas, dengan sumber event yang benar (lihat bagian 3).
2. Di OBS: **Sources → + → Browser**.
3. Isi:
   - **URL**: `http://localhost:8787/`
   - **Width**: `1080`, **Height**: `1920`
   - Centang **Shutdown source when not visible** (biar hemat), **Refresh browser when scene becomes active** biarkan aktif.
4. Atur ukuran source di kanvas supaya pas penuh.

Kanvas OBS sebaiknya vertikal 1080x1920. Kalau ukurannya lain, tampilan menyesuaikan sendiri tanpa gepeng.

## 3. Menyambung ke live

Pembaca event TikTok **tidak resmi**. TikTok tidak membuka API gift atau komentar untuk umum, jadi semua game seperti ini membaca event lewat alat pihak ketiga. Dua jalur di bawah, pilih satu.

### Jalur A: TikFinity (disarankan, tanpa kode)

TikFinity Desktop membaca live kamu lalu memancarkan ulang event-nya ke WebSocket lokal di komputer yang sama.

1. Pasang **TikFinity Desktop** dari https://tikfinity.zerody.one/ dan sambungkan ke akun TikTok kamu.
2. Di pengaturan TikFinity, aktifkan **WebSocket / Event API** (port bawaan `21213`).
3. Jalankan server dengan jalur ini:

   ```
   node server.js --sumber=tikfinity
   ```

   atau di Windows: `jalankan-live-tikfinity.bat`
4. Mulai live. Lencana di kanan atas berubah dari **DEMO** menjadi **LIVE** saat server tersambung ke TikFinity.

Server menyambung ulang sendiri kalau TikFinity ditutup atau dibuka lagi. Kalau port TikFinity bukan 21213, tambahkan `--tikfinity=ws://127.0.0.1:21214`.

**Kalau nama gift berbeda di TikFinity:** setiap event mentah dicatat ke `logs/events-mentah-tikfinity.jsonl`. Buka berkas itu setelah live percobaan, lihat nama gift yang sebenarnya, lalu sesuaikan `config-gift.json`.

### Jalur B: tiktok-live-connector (opsional, belum diuji di repo ini)

Membaca live langsung dari Node, tanpa aplikasi tambahan.

```
npm install tiktok-live-connector
node server.js --sumber=connector --room=namapengguna
```

Jalur ini memakai pustaka `tiktok-live-connector` (versi yang diuji saat repo dibuat: 2.6.0) dan tanda tangan Euler Stream.

Hasil uji saat repo ini dibuat: sambungan ke nama pengguna yang tidak ada **gagal dengan pesan yang jelas** di terminal, jadi sambungan dan penanganan galatnya bekerja. Tapi di mesin uji, TikTok memblokir jalur HTML-nya, dan pencarian room lewat Euler Stream menjawab **HTTP 401: butuh kunci API dengan paket Business**. Artinya tanpa kunci Euler Stream berbayar, jalur ini bisa gagal walaupun akunmu sedang live.

Jadi: **belum pernah diuji dengan live sungguhan**, dan butuh kunci Euler Stream untuk jalan. Kalau tidak punya kunci, pakai Jalur A.

### Yang perlu siap di akun TikTok

- Akun berumur 18 tahun ke atas, dalam keadaan baik (tidak sedang kena pembatasan).
- Bisa **LIVE** dan **Gift** aktif. Syarat LIVE bisa berbeda per wilayah (umumnya 1.000 pengikut).
- Siaran lewat **OBS atau LIVE Studio di PC**. Kalau live dari HP, overlay custom tidak bisa dipasang.
- PC yang menjalankan server dan TikFinity tetap menyala selama siaran, internet stabil.

### Risiko yang harus kamu tahu

- Ini **reverse engineering**, bukan API resmi. TikTok bisa mengubah sistemnya kapan saja, dan pembaca event bisa rusak sampai pustakanya diperbarui. Perkirakan update tiap beberapa minggu.
- TikTok tidak mengakui cara ini. Ada risiko pembatasan akun. **Uji di akun percobaan dulu**, jangan langsung di akun utama yang jadi sumber penghasilan.
- Event datang terlambat beberapa detik, dan pemutar penonton juga tertinggal beberapa detik. Karena itu semua aksi masuk antrean (bawaan 700 ms per aksi) supaya berurutan, bukan reaksi instan.
- Aturan TikTok melarang meminta gift berulang dan menjanjikan imbalan di luar layar. Game ini hanya mengubah sesuatu di layar, tidak menukar gift dengan hadiah atau layanan. Jangan menambah janji seperti "gift 1.000 koin dapat hadiah" ke dalam siaran.
- Efek gift di sini **deterministik**: gift yang sama selalu memberi efek yang sama. Tidak ada undian berbayar.

## 4. Mengubah pemetaan gift

Buka `config-gift.json`. Semua yang bisa diatur ada di situ.

```json
"Rose": { "koin": 1, "aksi": "makan" },
"Galaxy": { "koin": 1000, "aksi": "bentuk", "tahap": 2 }
```

- `koin`: harga gift dalam koin, dipakai untuk menghitung energi dan ukuran.
- `aksi`: `makan` (memberi makan) atau `bentuk` (menaikkan tahap).
- `tahap`: khusus `bentuk`, berapa tahap naik. Bawaan 1.

Bagian `aturan` mengatur rasa permainan:

| Kunci | Arti |
| --- | --- |
| `koinBesarMin` | Gift dengan koin segini ke atas dianggap gift besar kalau namanya tidak ada di daftar. |
| `energiPerKoin` | Tambahan energi per koin. |
| `ukuranPerKoin` | Pertambahan badan per koin. |
| `ukuranMaks` | Batas besar badan. |
| `tahapMaks` | Jumlah tahap tertinggi. Harus sama dengan jumlah nama di `tahapNama` dikurangi satu. |
| `tahapPerGiftBesar` | Tahap naik per gift besar kalau gift itu tidak menentukan `tahap` sendiri. |
| `jedaAntreanMs` | Jeda antar aksi di layar. Naikkan kalau gift datang terlalu beruntun. |
| `laparPerMenit` | Energi yang turun sendiri per menit, supaya makhluk tetap terlihat lapar saat sepi. |
| `koinTidakDikenal` | Nilai koin untuk gift yang belum ada di daftar (bawaan 1). |

`tahapNama` adalah nama tahap yang muncul di layar. `namaMakhluk` adalah nama yang ditampilkan.

Gift yang tidak ada di daftar tetap jalan: dihitung `koinTidakDikenal` per buah, dan menjadi `bentuk` kalau totalnya melewati `koinBesarMin`. Jadi gift baru dari TikTok tidak akan menghentikan permainan, hanya kurang pas efeknya sampai kamu tambahkan ke daftar.

Harga koin di TikTok bisa berubah. Kalau berubah, cukup ubah angka `koin` di berkas ini.

## 5. Uji sendiri

```
node uji.mjs
```

Uji ini memeriksa: berkas config, mode demo, gift kecil dan besar, komentar, like, gift tak dikenal, reset, penolakan berkas di luar folder, **jalur TikFinity** (memakai TikFinity palsu), penghitungan combo gift, dan pencatatan event mentah. Hasil terakhir saat repo ini dibuat: 14 lulus, 0 gagal.

Uji juga menjalankan jalur `tiktok-live-connector` tanpa paket terpasang, untuk memastikan server tetap jalan dan memberi pesan yang jelas.

Untuk melihat jalur live tanpa siaran dan tanpa TikFinity:

```
node tikfinity-palsu.mjs
node server.js --sumber=tikfinity
```

`tikfinity-palsu.mjs` meniru bentuk bingkai TikFinity dan mengirim contoh gift, komentar, dan like tiap 6 detik. Ini menguji sambungan dan tampilan, bukan TikTok sungguhan.

## 6. Struktur berkas

| Berkas | Isi |
| --- | --- |
| `server.js` | Server, antrean aksi, pembaca event TikFinity dan connector, API untuk panel demo. |
| `overlay.html` + `overlay.js` | Tampilan siaran 1080x1920 yang digambar di kanvas. Tidak ada aset luar. |
| `demo.html` | Panel demo untuk mengetes tanpa live. |
| `config-gift.json` | Pemetaan gift ke aksi dan semua angka permainan. |
| `tikfinity-palsu.mjs` | TikFinity tiruan untuk menguji jalur live. |
| `uji.mjs` | Uji mandiri. |
| `logs/` | Catatan event mentah dari live. Dibuat sendiri saat dipakai. |

## 7. Kalau ada masalah

- **Port 8787 dipakai program lain** → `node server.js --port=8790`, lalu sesuaikan URL di OBS.
- **Lencana tetap DEMO padahal `--sumber=tikfinity`** → TikFinity belum jalan, WebSocket belum diaktifkan, atau port berbeda. Lihat pesan di terminal.
- **Tersambung tapi gift tidak muncul** → buka `logs/events-mentah-tikfinity.jsonl`. Kalau isinya kosong, event tidak sampai ke server (masalah di TikFinity). Kalau ada isinya tapi nama gift berbeda, tambahkan nama itu ke `config-gift.json`.
- **Tampilan hitam di OBS** → pastikan server masih jalan, URL benar, dan Browser Source berukuran 1080x1920.
- **Efek menumpuk saat gift banyak** → naikkan `jedaAntreanMs` menjadi 900 atau 1000.

## Catatan

Dibuat untuk kanal TikTok Febi. Efek di layar bersifat hiasan: gift mengubah sesuatu yang terlihat, tidak ditukar dengan hadiah, uang, atau layanan apa pun.
