# Telaah Putusan

Alat analitik untuk putusan Pengadilan Pajak. Situs ini hanya berisi kode. Isi putusan tidak pernah disimpan di repositori ini dan tidak pernah dikirim ke server mana pun.

## Cara kerja

1. Buka situs, lalu pilih folder `Putusan-MD` yang tersinkron di komputer (OneDrive/SharePoint).
2. Peramban membaca berkas `.md`, mengekstrak data terstruktur, dan menyimpan indeksnya di perangkat (IndexedDB).
3. Saat folder dibuka lagi, hanya berkas baru atau berubah yang diolah. Berkas yang dihapus ikut hilang dari indeks.

Hak akses mengikuti keanggotaan grup SharePoint. Orang tanpa akses ke folder hanya melihat halaman kosong dan data contoh fiktif.

Peramban yang didukung penuh: Edge dan Chrome versi baru. Peramban lain tetap bisa memilih folder, tetapi harus memilih ulang setiap sesi.

## Yang dihitung

| Bagian | Isi |
| --- | --- |
| Ekstraksi | Nomor putusan, majelis, jenis pajak, tahun pajak, amar, Wajib Pajak, nilai sengketa (indikatif), regulasi yang dikutip, metode harga transfer, kutipan pertimbangan majelis |
| Tema | 24 tema dalam enam kelompok (transfer pricing, sumber daya alam, PPN, PPh dan lintas batas, formal, pembuktian), dikenali dari frasa kunci |
| Statistik | Tingkat koreksi dipertahankan dengan selang Wilson 95%, uji dua proporsi, rasio odds per tema |
| Model | Regresi logistik antar-tema (IRLS), TF-IDF, k-means sferis, proyeksi dua dimensi, kemiripan antarputusan, tren istilah |
| Pencarian dan tanya jawab | BM25 atas amar dan pertimbangan; pertanyaan berbahasa Indonesia atau Inggris tentang angka, perbandingan, tren, aturan, dan hitungan |
| Regulasi | `data/regulasi.json`, ringkasan perkembangan aturan dari sumber terbuka beserta tautannya |

Tema dan frasa kuncinya ada di `src/extract.js`. Untuk menambah tema, tambahkan satu baris di daftar `THEMES`, bangun ulang, lalu hapus data lokal dan olah ulang.

## Batasan yang perlu diketahui

- Amar dan jenis pajak dibaca dengan aturan teks. Putusan yang amarnya tidak terbaca diberi label "Tidak terbaca" dan tetap dihitung.
- Nilai sengketa diambil dari angka pertama setelah frasa "pokok sengketa". Perlakukan sebagai petunjuk, bukan angka resmi.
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

- Content-Security-Policy membatasi koneksi ke asal situs sendiri (`connect-src 'self'`), sehingga kode tidak dapat mengirim data ke pihak lain.
- Tidak ada pustaka pihak ketiga atau pelacak. Fon Plus Jakarta Sans (lisensi OFL) disertakan di `assets/fonts`.
- "Hapus data lokal" menghapus indeks dari perangkat.

© 2026 Yayan Puji R.
