# Telaah Putusan

Alat analitik untuk putusan Pengadilan Pajak. Situs ini hanya berisi kode. Isi putusan tidak pernah disimpan di repositori ini dan tidak pernah dikirim ke server mana pun.

## Cara kerja

1. Buka situs, lalu pilih folder `Putusan-MD` yang tersinkron di komputer (OneDrive/SharePoint).
2. Peramban membaca berkas `.md`, mengekstrak data terstruktur, dan menyimpan indeksnya di perangkat (IndexedDB).
3. Saat folder dibuka lagi, hanya berkas baru atau berubah yang diolah. Berkas yang dihapus ikut hilang dari indeks.

Hak akses mengikuti keanggotaan grup SharePoint. Orang tanpa akses ke folder hanya melihat halaman kosong dan data contoh fiktif.

Peramban yang didukung penuh: Edge dan Chrome versi baru. Peramban lain tetap bisa memilih folder, tetapi harus memilih ulang setiap sesi.

## Isi situs

| Bagian | Isi |
| --- | --- |
| Ringkasan | Jumlah putusan, komposisi amar, hasil menurut nilai rupiah, alur perkara dari jenis pajak ke hasil, tren per tahun |
| Temuan | Semua tema, hakim, majelis, kantor pajak, grup, dan Wajib Pajak dibandingkan dengan putusan lain, lalu diurutkan menurut kekuatan buktinya (dengan koreksi Benjamini-Hochberg) |
| Tema sengketa | 30 tema dalam tujuh kelompok, termasuk kelompok grup usaha, metode harga transfer, dan peta panas tema per jenis pajak |
| Grup usaha | Wajib Pajak, dugaan grup usaha, afiliasi luar negeri yang disebut, dan putusan berseri |
| Majelis dan hakim | Kecenderungan per majelis, per hakim, dan per kantor pajak asal sengketa, lengkap dengan selang kepercayaan |
| Peta putusan | Pengelompokan otomatis menurut kemiripan isi, dengan nama kelompok dan tiga cara pewarnaan |
| Peluang dan pola | Simulasi peluang koreksi bertahan, tema dan kombinasi tema yang menggeser peluang, tren per tema, dan alasan yang dipakai majelis |
| Regulasi | Aturan yang dikutip beserta judulnya, dan perkembangan sesudahnya dari sumber terbuka |
| Daftar putusan | Pencarian dan pembaca putusan: ringkasan otomatis, teks rapi berdaftar isi, dan teks asli |
| Memo | Ringkasan tertulis untuk filter yang aktif, bisa dicetak atau disalin |
| Glosarium | Arti istilah hukum, pajak, dan statistik. Istilah bergaris titik-titik di seluruh situs bisa disorot untuk melihat artinya |
| Tanya | Pertanyaan berbahasa Indonesia atau Inggris tentang angka, hakim, majelis, Wajib Pajak, grup, alasan, aturan, dan isi putusan |

Dari tiap putusan dibaca: nomor, majelis dan susunan hakim, Wajib Pajak dan NPWP (untuk menyatukan putusan berseri), kantor pajak, jenis pajak, masa pajak, nilai sengketa, afiliasi, regulasi yang dikutip, kalimat pendapat majelis, dan alasan yang dipakai.

Tema dan frasa kuncinya ada di `src/extract.js`, alasan majelis di `src/enrich.js`, judul regulasi di `src/regtitles.js`, dan glosarium di `src/gloss.js`. Setelah mengubahnya, bangun ulang. Jika cara ekstraksi berubah, naikkan `INDEX_VERSION` agar semua berkas diolah ulang.

Tombol Gelap/Terang di bilah atas mengganti tema, dan pilihannya diingat di perangkat.

Tekan Ctrl+K untuk melompat ke halaman, tema, hakim, Wajib Pajak, atau nomor putusan.

## Mesin AI di perangkat (opsional)

Jawaban bawaan dihitung dengan aturan dan statistik, tanpa model bahasa. Bila tersedia, situs juga bisa memakai model bahasa yang berjalan di komputer itu sendiri untuk merangkum jawaban:

- AI bawaan peramban (Prompt API di Chrome atau Edge desktop versi baru, pada perangkat yang memenuhi syarat).
- Ollama yang berjalan di `http://localhost:11434`. Jalankan dengan `OLLAMA_ORIGINS` berisi alamat situs ini agar peramban diizinkan menghubunginya.

Keduanya berjalan di perangkat, sehingga isi putusan tetap tidak keluar dari komputer. Pilihan mesin muncul di panel Tanya hanya bila salah satunya terdeteksi.

## Pembersihan teks hasil pindai

Sebelum dianalisis, tiap putusan melewati `src/clean.js`:

1. Baris sampah (cap, kode pos, sisa pindai) dan catatan kaki halaman dibuang.
2. Huruf yang terpisah spasi disatukan, dan angka yang terpotong spasi dirapikan.
3. Salah baca huruf yang lazim diperbaiki dengan daftar aturan (misalnya "han" menjadi "hari", "mi" menjadi "ini").
4. Kata langka yang hanya berbeda satu huruf rawan tertukar dari kata yang sering muncul di putusan yang sama dianggap salah baca dan diperbaiki (misalnya "penqadilan" menjadi "pengadilan").

5. Setelah semua putusan terbaca, ejaan nama hakim, panitera, kantor pajak, dan Wajib Pajak yang berbeda karena salah baca disatukan ke ejaan yang paling sering muncul. Nama Wajib Pajak ber-NPWP sama juga disatukan.

Setelah itu teks dipilah menjadi bagian (identitas, duduk perkara, pertimbangan, pokok sengketa, amar). Kalimat di bagian pendapat majelis dianggap milik majelis kecuali yang mengutip para pihak. Bila majelis menyebut hasil per butir koreksi, hasil itu dicatat terpisah. Tiap putusan mendapat nilai mutu baca, dan halaman Ringkasan menampilkan kelengkapan tiap butir.

## Batasan yang perlu diketahui

- Amar dan jenis pajak dibaca dengan aturan teks. Putusan yang amarnya tidak terbaca diberi label "Tidak terbaca" dan tetap dihitung.
- Nilai sengketa dibaca dari tabel pokok sengketa. Perlakukan sebagai petunjuk, bukan angka resmi.
- Grup usaha diduga dari nama dan afiliasi yang disebut, bukan dari data kepemilikan resmi.
- Nama hakim dan Wajib Pajak mengikuti hasil baca PDF, sehingga salah ketik dari pemindaian bisa memecah satu nama menjadi dua.
- Tema berbasis kata kunci. Putusan yang hanya menyebut sebuah istilah berulang kali tanpa menyengketakannya bisa ikut terhitung.
- Rasio odds menunjukkan asosiasi, bukan sebab-akibat.
- Lapisan regulasi diperbarui manual lewat `data/regulasi.json`, lalu dibangun ulang.

## Berbagi indeks

Tombol "Ekspor indeks" mengunduh `_indeks_putusan.json`. Jika berkas itu ditaruh di folder `Putusan-MD`, rekan lain tidak perlu mengolah ulang seluruh putusan. Berkas ini memuat data Wajib Pajak, jadi simpan hanya di folder SharePoint tersebut.

## Menjalankan dan mengubah

Buka `index.html` langsung di peramban, atau layani folder ini lewat server statis apa pun. Situs yang sudah jadi tidak memerlukan langkah tambahan.

Kode sumber ada di `src/`, dan berkas siap pakai di `assets/app.js` serta `assets/worker.js`. Setelah mengubah `src/` atau `data/regulasi.json`, bangun ulang:

```
npm install
npm run build
```

## Keamanan

- Content-Security-Policy membatasi koneksi ke asal situs sendiri dan ke `localhost:11434` (Ollama di komputer yang sama), sehingga kode tidak dapat mengirim data ke pihak lain.
- Tidak ada pustaka pihak ketiga atau pelacak. Fon Plus Jakarta Sans (lisensi OFL) disertakan di `assets/fonts`.
- "Hapus data lokal" menghapus indeks dari perangkat.

© 2026 Yayan Puji R.
