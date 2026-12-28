// Pendalaman per putusan: identitas, hakim, nilai sengketa, afiliasi, alasan majelis, dan bahan ringkasan.
import { despace } from './extract.js';

const one = (s) => s.replace(/\s+/g, ' ').trim();
const MONTH = { januari: 1, februari: 2, maret: 3, april: 4, mei: 5, juni: 6, juli: 7, agustus: 8, september: 9, oktober: 10, november: 11, desember: 12, nopember: 11, pebruari: 2 };
export const amounts = (s) => [...s.matchAll(/\(?\d{1,3}(?:[.,]\s?\d{3})+(?:,\d{2})?\)?(?!\d)|\b0(?:,00)?\b/g)].map((m) => parseFloat(m[0].replace(/,\d{2}\)?$/, '').replace(/[().,\s]/g, ''))).filter(Number.isFinite);
export const cleanName = (s) => one(s).replace(/^PT\.?\s*(?=[A-Z])/i, 'PT ').replace(/\s*[,.;:]+$/, '').replace(/\b(lndonesia|lndonesi|Indonesi)\b/g, 'Indonesia');
const nameKey = (s) => s.toLowerCase().replace(/[^a-z]/g, '').replace(/^pt/, '');

export const REASONS = [
  { id: 'asumsi', lid: 'Koreksi dinilai hanya berdasar asumsi', len: 'Assessment found to rest on assumption', k: ['berdasarkan asumsi', 'hanya asumsi', 'tidak didukung bukti', 'tidak didukung dengan bukti', 'tanpa didukung'] },
  { id: 'inkonsisten', lid: 'Terbanding dinilai tidak konsisten', len: 'Tax office found inconsistent', k: ['tidak konsisten', 'inkonsisten'] },
  { id: 'wp_bukti', lid: 'Wajib Pajak berhasil membuktikan', len: 'Taxpayer proved its case', k: ['pemohon banding dapat membuktikan', 'pemohon banding telah membuktikan', 'pemohon banding telah menyampaikan bukti', 'penggugat dapat membuktikan', 'telah dapat membuktikan'] },
  { id: 'wp_gagal', lid: 'Wajib Pajak tidak dapat membuktikan', len: 'Taxpayer failed to prove its case', k: ['pemohon banding tidak dapat membuktikan', 'tidak dapat menunjukkan', 'tidak menyampaikan bukti', 'tidak dapat meyakinkan', 'tidak terdapat cukup bukti'] },
  { id: 'eksistensi', lid: 'Keberadaan transaksi diakui', len: 'Existence of the transaction accepted', k: ['eksistensi', 'benar-benar terjadi', 'diakui keberadaannya'] },
  { id: 'manfaat', lid: 'Manfaat ekonomis dipertimbangkan', len: 'Economic benefit weighed', k: ['manfaat ekonomis', 'economic benefit', 'manfaat ekonomi'] },
  { id: 'wajar', lid: 'Transaksi dinilai dalam batas wajar', len: 'Transaction found within arm\'s length range', k: ['batas wajar', 'rentang kewajaran', 'adalah wajar', 'telah sesuai dengan prinsip kewajaran'] },
  { id: 'pembanding', lid: 'Pembanding Terbanding ditolak atau tidak dipersoalkan', len: 'Comparables rejected or unchallenged', k: ['data pembanding', 'pembanding yang digunakan terbanding', 'tidak sebanding'] },
  { id: 'dasar_hukum', lid: 'Koreksi dinilai tidak sesuai ketentuan', len: 'Assessment found contrary to the rules', k: ['tidak sesuai dengan ketentuan', 'tidak mempunyai dasar hukum', 'tidak memiliki dasar hukum', 'tidak berdasar'] },
  { id: 'prosedur', lid: 'Cacat prosedur atau formal', len: 'Procedural or formal defect', k: ['cacat prosedur', 'cacat hukum', 'cacat formal', 'tidak sesuai prosedur', 'melampaui jangka waktu'] },
  { id: 'substansi', lid: 'Substansi mengungguli bentuk', len: 'Substance over form', k: ['substance over form', 'substansi ekonomi', 'hakikat ekonomi'] },
];
const COURT = /(?:Majelis|Pengadilan\s+Pajak)\s+(?:ber(?:pendapat|kesimpulan|keyakinan|ketetapan)|menilai|meyakini)|menurut\s+(?:pendapat\s+)?(?:Majelis|Pengadilan\s+Pajak)/i;
const FOOT = /^\W{0,3}H[a-z]{0,2}a?l?a[mn]{1,2}a?[mn]?\s+\d+\s+da\w{1,2}\s+\d+\s+h/i;
export const isFooter = (l) => FOOT.test(l);
const FOREIGN = /\b((?:[A-Z][A-Za-z&\-]+\.?\s){1,4}(?:GmbH|Pte\.? ?Ltd\.?|Co\.,? ?Ltd\.?|Sdn\.? ?Bhd\.?|Ltd\.?|Inc\.?|B\.V\.|N\.V\.|Corporation|Corp\.?|Limited|LLC|AG|S\.A\.|PLC|K\.K\.))(?![A-Za-z])/g;
const GEN = new Set('terbanding pemohon banding bahwa dengan oleh kepada dari dan atau pada pendirian entrepreneur perusahaan pihak yaitu adalah antara serta'.split(' '));

export function enrich(r, full, foot = [], footText = '') {
  const lines = full.split('\n');
  // Nama Wajib Pajak: baris setelah catatan kaki halaman paling konsisten, lalu kepala surat, lalu "atas nama".
  const vote = new Map(); const add = (n, w) => { n = cleanName(n); if (n.length < 4 || n.length > 70 || /^\d|halaman|putusan|nomor|^(nama|npwp|alamat)\b/i.test(n)) return; const k = nameKey(n); const o = vote.get(k) || vote.set(k, { n: 0, names: new Map() }).get(k); o.n += w; o.names.set(n, (o.names.get(n) || 0) + 1); };
  for (const n of foot) if (/^\s*(PT|CV|BUT|Koperasi|Perum|Yayasan|[A-Z])/.test(n)) add(n, 1);
  for (let i = 0; i < lines.length - 1; i++) if (isFooter(lines[i]) && /^\s*(PT|CV|BUT|Koperasi|Perum|Yayasan|[A-Z])/.test(lines[i + 1]) && !/^(Menimbang|bahwa)/i.test(lines[i + 1])) add(lines[i + 1], 1);
  const head = full.match(/Mengenai\s+(?:banding|gugatan)\s+da\w+\s*:?\s*\n([^\n]{4,70})\n/i); if (head) add(head[1], 3);
  for (const m of despace(full.slice(0, 30000)).matchAll(/atas\s+nama\s*:?\s*((?:PT|CV|BUT)\.?\s?[^,\n;]{3,60}?)\s*,?\s*NPWP/gi)) add(m[1], 2);
  let best = null; for (const o of vote.values()) if (!best || o.n > best.n) best = o;
  if (best && best.n >= 2) r.wp = [...best.names].sort((a, b) => b[1] - a[1])[0][0]; else if (r.wp) r.wp = cleanName(r.wp);
  if (r.wp && /^PT[A-Z]{6,}$/.test(r.wp.replace(/\s/g, '')) && !/\s\S+\s/.test(r.wp)) r.wp = r.wp.replace(/^PT\s?/, 'PT ');

  const np = despace(full.slice(0, 40000)).match(/\b(\d{2})\s?\.\s?(\d{3})\s?\.\s?(\d{3})\s?\.\s?(\d)\s?-\s?(\d{3})\s?\.\s?(\d{3})\b/); if (np) r.npwp = np.slice(1, 5).join('');
  const put = [...`${full}\n${footText}`.matchAll(/PUT-?\s*[O0]?\s?(\d[\d ]{4,7})\.\s?(\d{2})\/(\d{4})\/[Pp][Pp]\/M\.?\s?([IVXL]{1,5}\s?[AB]?)\s*Tahun\s+(\d{4})\b/g)];
  if (put.length) { const c = new Map(); for (const m of put) { const k = [m[1].replace(/\s/g, '').padStart(6, '0').slice(-6), m[2], m[3], m[4].replace(/\s/g, ''), m[5]].join('|'); c.set(k, (c.get(k) || 0) + 1); } const [no, kode, yreg, maj, yr] = [...c].sort((a, b) => b[1] - a[1])[0][0].split('|'); Object.assign(r, { no, kode, yreg: +yreg, maj, yr: +yr }); }

  const tail = despace(full.slice(-9000));
  const sus = tail.match(/(?:dengan\s+susunan|\boleh)\s+([^;]{6,220}?)\s*sebagai\s+Hakim\s+Ketua(?:\s+Majelis)?\s*,?\s*([^;]{10,400}?)(?:masing-?\s?masing\s+)?sebagai\s+Hakim\s+Anggota/i);
  const person = (s) => { const t = one(s).replace(/^(dan|serta)\s+/i, '').replace(/\s*masing-?\s?masing\s*$/i, '').split(',')[0].trim().split(' '); while (t.length > 1 && /^(?:[SM]\.[A-Za-z.]+|A\.?k\.?|C\.A\.?|SIP|S\.?H\.?|S\.?E\.?|M\.?M\.?|M\.?Si\.?|M\.?H\.?)$/.test(t[t.length - 1])) t.pop(); return t.join(' ').replace(/[;.\s]+$/, (m) => (/\b[A-Z]\.$/.test(t.join(' ')) ? m : '')).trim(); };
  if (sus) { r.hk = person(sus[1].split(/\boleh\s+|dengan\s+susunan\s*:?\s+/i).pop()); r.ha = one(sus[2]).split(/,?\s+dan\s+(?=[A-Z])/).map(person).filter((x) => x.length > 3 && x.length < 60).slice(0, 2); }
  const pp = tail.match(/dibantu\s+oleh\s+([\s\S]{5,120}?)sebagai\s+Panitera/i); if (pp) r.pp = person(pp[1]);
  let tg = (full.slice(0, 6000).match(/[Dd]iucapkan\s+tanggal\s*:?\s*(\d{1,2})\s+([A-Za-z]+)\s*(\d{4})/) || tail.match(/diucapkan[\s\S]{0,120}?tanggal\s+(\d{1,2})\s+([A-Za-z]+)\s*(\d{4})/i));
  tg ||= [...tail.matchAll(/tanggal\s*(\d{1,2})\s*(Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)\s*(\d{4})/gi)].pop();
  if (tg && MONTH[tg[2].toLowerCase()]) { r.tgl = `${tg[3]}-${String(MONTH[tg[2].toLowerCase()]).padStart(2, '0')}-${tg[1].padStart(2, '0')}`; r.yr ??= +tg[3]; }
  const tx = (r.amar + ' ' + full.slice(0, 9000)).toLowerCase().replace(/\s+/g, '').match(/ketetapanpajak(?:kurangbayartambahan|kurangbayar|lebihbayar|nihil)(?:\([a-z]+\))?(pajakpertambahannilai|pajakpenjualanatasbarangmewah|pajakpenghasilan(?:final)?(?:badan|pasal\d+(?:ayat\(\d\))?|(?=tahunpajak|nomor)))/);
  if (tx) { const k = tx[1]; r.tax = k.includes('pertambahan') ? 'PPN' : k.includes('mewah') ? 'PPnBM' : /pasal4/.test(k) ? 'PPh Final 4(2)' : /pasal(\d+)/.test(k) ? `PPh ${k.match(/pasal(\d+)/)[1]}` : 'PPh Badan'; r.taxsure = 1; }
  const kpp = full.match(/Kantor\s+Pelayanan\s+Pajak\s+((?:Madya|Pratama|Wajib\s+Pajak\s+Besar|Penanaman\s+Modal\s+Asing|Minyak\s+dan\s+Gas\s+Bumi|Perusahaan\s+Masuk\s+Bursa|Badan\s+dan\s+Orang\s+Asing)(?:\s+(?!dengan|berdasarkan|nomor|yang|telah|pada|di\b|untuk)[A-Z][A-Za-z]+){0,3})/);
  if (kpp) r.kpp = `KPP ${one(kpp[1])}`;
  const masa = despace(r.amar || '').match(/(Masa\s+Pajak\s+[A-Za-z]+(?:\s+s\.?d\.?\s+[A-Za-z]+)?\s+\d{4}|Tahun\s+Pajak\s+\d{4})/i) || full.slice(0, 8000).match(/(Masa\s+Pajak\s+[A-Za-z]+\s+\d{4}|Tahun\s+Pajak\s+\d{4})/); if (masa) { r.masa = one(masa[1]); r.ty = +masa[1].match(/\d{4}/)[0]; }
  const skp = (r.amar + full.slice(0, 8000)).match(/Surat\s+Ketetapan\s+Pajak\s+(Kurang\s+Bayar\s+Tambahan|Kurang\s+Bayar|Lebih\s+Bayar|Nihil)|Surat\s+(Tagihan)\s+Pajak/i); if (skp) r.skp = skp[2] ? 'STP' : { 'kurang bayar tambahan': 'SKPKBT', 'kurang bayar': 'SKPKB', 'lebih bayar': 'SKPLB', nihil: 'SKPN' }[one(skp[1]).toLowerCase()];

  // Nilai sengketa dari tabel POKOK SENGKETA.
  const ps = full.search(/^POKOK\s+SENGKETA\s*$/m);
  if (ps >= 0) {
    const seg = full.slice(ps + 70, ps + 2400).split(/Menimbang|\nbahwa\s/)[0]; const hd = seg.search(/Nilai\s+Sengketa/i); const a = amounts(seg);
    let v = null;
    if (a.length) {
      let sum = 0; for (let i = 2; i < a.length; i++) if (a[i] > 0 && Math.abs(Math.abs(a[i - 1] - a[i - 2]) - a[i]) <= 2) sum += a[i];
      const j = seg.match(/Jumlah[\s\S]{0,40}?(\d{1,3}(?:\.\d{3})+)/);
      v = sum || (j && amounts(j[1])[0]) || (hd >= 0 ? a[0] : a[a.length - 1]);
    }
    if (v) r.val = v;
  }

  const af = new Map(); for (const m of full.matchAll(FOREIGN)) { const words = one(m[1]).split(' '); while (words.length > 2 && (GEN.has(words[0].toLowerCase().replace(/\W/g, '')) || /[.]$/.test(words[0]))) words.shift(); const n = words.join(' '); if (!GEN.has(words[0].toLowerCase())) af.set(n, (af.get(n) || 0) + 1); }
  r.af = [...af].filter((x) => x[1] >= 2).sort((a, b) => b[1] - a[1]).slice(0, 6).map((x) => x[0]);
  r.pk = /peninjauan\s+kembali/i.test(full) ? 1 : 0;

  // Kalimat pertimbangan: dipisah di titik koma, catatan kaki dibuang.
  const body = lines.filter((l, i) => !isFooter(l) && !(i && isFooter(lines[i - 1]) && l.length < 60)).join(' ');
  const sent = body.split(/;\s+/).map(one).filter((s) => s.length > 60 && s.length < 900);
  const seen = new Set(); const uniq = (arr) => arr.filter((s) => { const k = s.slice(0, 70).toLowerCase().replace(/[^a-z]/g, ''); if (seen.has(k)) return false; seen.add(k); return true; });
  const lead = (s) => { const k = s.search(/(?:bahwa\s+)?(?:selanjutnya\s+)?(?:menurut\s+(?:pendapat\s+)?)?(?:Majelis|Pengadilan\s+Pajak)\s+(?:ber(?:pendapat|kesimpulan|keyakinan)|menilai|meyakini)/i); return k > 100 ? s.slice(k) : s; };
  const court = uniq(sent.filter((s) => COURT.test(s) && !/kuasa\s+Pasal\s+80/i.test(s)).map(lead));
  r.pas = court.slice(-10);
  // Zona pendapat majelis: dari penanda pendapat sampai MENGADILI. Kalimat di zona ini milik majelis, kecuali yang mengutip para pihak.
  const zs = [...body.matchAll(/pendapat\s+(?:Pengadilan\s+Pajak|Majelis)\s+adalah\s+sebagai\s+berikut|Menimbang,?\s+bahwa\s+(?:atas|terhadap)\s+(?:sengketa|koreksi)[^;]{0,160}Majelis/gi)].pop()?.index ?? body.search(/POKOK\s+SENGKETA/);
  const ze = body.search(/M\s?E\s?N\s?G\s?A\s?D\s?I\s?L\s?I\s?:/); const zone = zs >= 0 ? body.slice(zs, ze > zs ? ze : undefined) : '';
  const zsent = zone.split(/;\s+/).map(one).filter((s) => s.length > 50 && s.length < 900);
  const own = zsent.filter((s) => !/^(?:bahwa\s+)?(?:selanjutnya\s+)?(?:menurut\s+)?(?:Terbanding|Pemohon\s+Banding|Penggugat|Tergugat)\b/i.test(s) && !/kuasa\s+Pasal\s+80/i.test(s) && /dipertahankan|berkesimpulan|berpendapat|terbukti|tidak\s+sesuai|dikabulkan|ditolak|dibatalkan|meyakini|berkeyakinan/i.test(s) && (s.match(/\d/g) || []).length < s.length * 0.16 && !/adalah\s+sebagai\s+berikut\s*:/i.test(s.slice(0, 90))).map(lead);
  for (const s of uniq(own)) if (!court.includes(s)) court.push(s);
  r.zone = zone ? 1 : 0;
  const items = new Map();
  for (const s of zsent) for (const m of s.matchAll(/koreksi\s+(?:positif\s+|negatif\s+)?(?:Terbanding\s+)?(?:atas\s+|berupa\s+)?([^;]{4,110}?)\s+(?:sebesar|sejumlah)\s+Rp\.?\s?([\d.]{5,}(?:,\d\d)?)[^;]{0,260}?(tidak\s+dapat\s+dipertahankan|tetap\s+dipertahankan|harus\s+dibatalkan|dibatalkan|dapat\s+dipertahankan|dipertahankan)/gi)) { const v = amounts(m[2])[0]; if (!v) continue; const res = /tidak|batal/i.test(m[3]) ? 'batal' : 'tahan'; items.set(`${Math.round(v)}`, { name: one(m[1]).replace(/^(?:yang|dan)\s+/i, '').slice(0, 90), val: v, res }); }
  r.items = [...items.values()].slice(0, 12);
  const lowc = court.join(' ').toLowerCase(); r.rs = REASONS.filter((x) => x.k.some((p) => lowc.includes(p))).map((x) => x.id);
  const fin = court.filter((s) => /berkesimpulan|tidak dapat dipertahankan|tetap dipertahankan|dapat dipertahankan|dikabulkan|ditolak|harus dibatalkan/i.test(s));
  const pick = (re, n) => uniq(sent.filter((s) => re.test(s))).slice(0, n).map((s) => s.slice(0, 460));
  r.sum = { m: (fin.length ? fin : court).slice(-2).map((s) => s.slice(0, 520)), t: pick(/menurut\s+Terbanding|Terbanding\s+(?:berpendapat|melakukan\s+koreksi|berkesimpulan)/i, 2), p: pick(/menurut\s+Pemohon\s+Banding|Pemohon\s+Banding\s+(?:tidak\s+setuju|berpendapat)|menurut\s+Penggugat/i, 2) };
  const pk = full.match(/bahwa\s+yang\s+menjadi\s+pokok\s+sengketa[\s\S]{20,420}?(?=;|\n\d|\nNo)/i) || full.match(/Pokok\s+Sengketa\s*:?\s*\n([\s\S]{20,320}?)(?=\n[a-z]\.|\nMenimbang)/); if (pk) r.pokok = one(pk[0]).slice(0, 420);
}
