// Pembuat data contoh fiktif, agar tampilan bisa dicoba tanpa membuka putusan asli.
import { THEMES } from './extract.js';

export function demoFiles(n = 520) {
  let seed = 11; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const sp = (s) => s.split('').join(' ');
  const eff = { royalti: -0.16, jasa_grup: -0.12, pembanding: -0.1, bukti: 0.22, faktur: 0.1, waktu: -0.06, cacat: -0.2, tpdoc: 0.08, p3b: 0.05, pinjaman: -0.04, batubara: 0.06, pm: 0.07 };
  const regsBy = { tp: ['Pasal 18 ayat (3) Undang-Undang Pajak Penghasilan', 'PER-32/PJ/2011', 'Peraturan Menteri Keuangan Nomor 22/PMK.03/2020', 'OECD Transfer Pricing Guidelines'], ppn: ['Pasal 9 ayat (8) Undang-Undang PPN', 'Undang-Undang Nomor 42 Tahun 2009'], pph: ['Pasal 26 ayat (1) Undang-Undang PPh', 'Peraturan Pemerintah Nomor 94 Tahun 2010', 'PER-25/PJ/2018'], formal: ['Pasal 36 ayat (1) Undang-Undang KUP', 'Peraturan Menteri Keuangan Nomor 17/PMK.03/2013'], sda: ['Peraturan Pemerintah Nomor 37 Tahun 2018'], bukti: ['Pasal 76 Undang-Undang Pengadilan Pajak'] };
  const taxes = [['PPh Badan', 'Pajak Penghasilan Badan', '15', 0.45], ['PPN', 'Pajak Pertambahan Nilai Barang dan Jasa', '16', 0.3], ['PPh 26', 'Pajak Penghasilan Pasal 26', '13', 0.17], ['PPh 23', 'Pajak Penghasilan Pasal 23', '12', 0.08]];
  const names = ['Contoh Abadi', 'Sampel Nusantara', 'Fiktif Makmur', 'Uji Coba Lestari', 'Peraga Sentosa', 'Simulasi Jaya'];
  const files = [];
  for (let i = 0; i < n; i++) {
    let u = rnd(); const tax = taxes.find((t) => (u -= t[3]) < 0) || taxes[0];
    const yr = 2020 + Math.min(5, Math.floor(Math.sqrt(rnd()) * 6)); const yreg = yr - 1 - Math.floor(rnd() * 2);
    const pool = THEMES.filter((t) => (tax[0] === 'PPN' ? ['ppn', 'formal', 'bukti'] : ['tp', 'pph', 'sda', 'formal', 'bukti']).includes(t.g));
    const th = new Set(); const k = 1 + Math.floor(rnd() * 4); while (th.size < k) th.add(pick(pool));
    let p = 0.45 + (yr - 2022) * 0.015; th.forEach((t) => { p += eff[t.id] || 0; });
    const win = rnd() < p; const r2 = rnd();
    const out = win ? (r2 < 0.86 ? 'Menolak' : r2 < 0.95 ? 'Menyatakan banding Pemohon Banding tidak dapat diterima' : 'Menambah pajak yang harus dibayar') : (r2 < 0.55 ? 'Mengabulkan seluruhnya' : 'Mengabulkan sebagian');
    const no = String(i + 1).padStart(6, '0'); const wp = `PT ${pick(names)} ${String(100 + (i % 37))}`; const maj = pick(['IA', 'IIB', 'IXA', 'XA', 'XIIIB', 'XVA']);
    const val = Math.round(10 ** (8.3 + rnd() * 3.2)); const rp = `${val.toLocaleString('id-ID')},00`;
    const body = [...th].map((t) => { const ph = t.k; let s = ''; for (let j = 0; j < t.m + 2; j++) s += `bahwa menurut Terbanding, koreksi terkait ${pick(ph)} dilakukan karena Pemohon Banding tidak menyampaikan penjelasan yang memadai mengenai ${pick(ph)}; `; s += `bahwa berdasarkan pemeriksaan dalam persidangan, Majelis berpendapat bahwa dalil ${win ? 'Terbanding' : 'Pemohon Banding'} mengenai ${ph[0]} ${win ? 'didukung bukti yang cukup sehingga koreksi tetap dipertahankan' : 'lebih meyakinkan sehingga koreksi tidak dapat dipertahankan'}; `; s += `bahwa ketentuan yang dirujuk antara lain ${pick(regsBy[t.g])} dan ${pick(regsBy[t.g])}; `; if (t.g === 'tp') s += `bahwa metode yang digunakan adalah ${pick(['TNMM', 'CUP', 'cost plus'])} dan pengujian ulang dengan ${pick(['TNMM', 'CUP', 'resale price'])} serta TNMM; `; return s; }).join('\n');
    const text = `# ${no}.${tax[2]}.${yreg}.${yr}\n\n## AMAR (operative order, chosen by score)\n\nFound at character 1 of 2. Located by rule; not interpreted.\n\n\`\`\`\n${sp('MENGADILI')}:\n${out} banding Pemohon Banding terhadap Keputusan Direktur Jenderal Pajak Nomor KEP-00000/KEB/PJ/${yreg} tentang Keberatan Wajib Pajak atas Surat Ketetapan Pajak Kurang Bayar ${tax[1]} Tahun Pajak ${yreg - 2} atas nama ${wp}, NPWP 00.000.000.0-000.000, beralamat di Jalan Contoh Nomor 1.\n\`\`\`\n\n## FULL TEXT\n\nDATA CONTOH FIKTIF. Putusan Nomor PUT-${no}.${tax[2]}/${yreg}/PP/M.${maj} Tahun ${yr}\nSurat Ketetapan Pajak atas nama ${wp}, NPWP 00.000.000.0-000.000.\nbahwa yang menjadi pokok sengketa adalah koreksi Terbanding atas ${[...th][0].k[0]} sebesar Rp${rp} yang tidak disetujui Pemohon Banding;\n${body}\n`;
    files.push(new File([text], `${no}.${tax[2]}.${yreg}.${yr}.md`, { lastModified: 1 }));
  }
  return files;
}
