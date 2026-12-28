// Ekstraksi terstruktur dari satu berkas putusan (.md). Murni fungsi, tanpa akses jaringan.
import { enrich } from './enrich.js';
import { normalise, fixText } from './clean.js';

export const INDEX_VERSION = 8;
export const OUTCOMES = ['tolak', 'ntd', 'tambah', 'kabul_sebagian', 'kabul_seluruhnya', 'batal', 'lain'];
export const DJP_WIN = new Set(['tolak', 'ntd', 'tambah']);

export const GROUPS = {
  grup: { id: 'Grup usaha', en: 'Corporate groups' },
  tp: { id: 'Transfer pricing', en: 'Transfer pricing' },
  sda: { id: 'Sumber daya alam', en: 'Natural resources' },
  ppn: { id: 'PPN', en: 'VAT' },
  pph: { id: 'PPh dan lintas batas', en: 'Income tax and cross-border' },
  formal: { id: 'Formal dan prosedur', en: 'Formal and procedural' },
  bukti: { id: 'Pembuktian', en: 'Evidence' },
};

// k: frasa pemicu (huruf kecil). m: jumlah kemunculan minimum agar tema dianggap dibahas.
export const THEMES = [
  { id: 'tp_umum', g: 'tp', lid: 'Hubungan istimewa dan kewajaran', len: 'Related parties and arm\'s length', m: 4, k: ['harga transfer', 'transfer pricing', 'hubungan istimewa', 'kewajaran dan kelaziman', 'arm\'s length', 'pihak afiliasi'] },
  { id: 'pembanding', g: 'tp', lid: 'Pembanding dan rentang kewajaran', len: 'Comparables and arm\'s length range', m: 4, k: ['pembanding', 'kesebandingan', 'rentang kewajaran', 'interquartile', 'kuartil', 'comparable'] },
  { id: 'royalti', g: 'tp', lid: 'Royalti dan harta tak berwujud', len: 'Royalties and intangibles', m: 3, k: ['royalti', 'royalty', 'harta tidak berwujud', 'harta tak berwujud', 'intangible'] },
  { id: 'jasa_grup', g: 'tp', lid: 'Jasa intragrup', len: 'Intra-group services', m: 2, k: ['jasa intra', 'intra-group', 'intragroup', 'intra group', 'management fee', 'jasa manajemen', 'technical assistance', 'bantuan teknis'] },
  { id: 'pinjaman', g: 'tp', lid: 'Pinjaman dan bunga afiliasi', len: 'Related-party loans and interest', m: 3, k: ['bunga pinjaman', 'pinjaman afiliasi', 'intercompany loan', 'debt to equity', 'perbandingan antara utang dan modal', 'biaya bunga'] },
  { id: 'sekunder', g: 'tp', lid: 'Penyesuaian sekunder', len: 'Secondary adjustments', m: 1, k: ['secondary adjustment', 'penyesuaian sekunder', 'dividen terselubung', 'constructive dividend'] },
  { id: 'tpdoc', g: 'tp', lid: 'Dokumentasi harga transfer', len: 'Transfer pricing documentation', m: 2, k: ['tp doc', 'dokumen penentuan harga transfer', 'dokumen lokal', 'dokumen induk', 'local file', 'master file'] },
  { id: 'batubara', g: 'sda', lid: 'Batu bara', len: 'Coal', m: 4, k: ['batubara', 'batu bara', 'pkp2b', 'harga batubara acuan'] },
  { id: 'sawit', g: 'sda', lid: 'Kelapa sawit', len: 'Palm oil', m: 4, k: ['kelapa sawit', 'crude palm oil', 'tandan buah segar', 'minyak sawit'] },
  { id: 'mineral', g: 'sda', lid: 'Mineral dan logam', len: 'Minerals and metals', m: 4, k: ['nikel', 'bijih', 'kontrak karya', 'izin usaha pertambangan', 'smelter', 'konsentrat', 'timah', 'bauksit'] },
  { id: 'migas', g: 'sda', lid: 'Minyak dan gas bumi', len: 'Oil and gas', m: 3, k: ['minyak dan gas bumi', 'kontrak kerja sama', 'cost recovery', 'production sharing'] },
  { id: 'faktur', g: 'ppn', lid: 'Faktur pajak', len: 'Tax invoices', m: 6, k: ['faktur pajak'] },
  { id: 'pm', g: 'ppn', lid: 'Pengkreditan pajak masukan', len: 'Input VAT credit', m: 5, k: ['pajak masukan', 'pengkreditan'] },
  { id: 'jkp_ln', g: 'ppn', lid: 'Ekspor dan pemanfaatan JKP luar negeri', len: 'Exports and imported services', m: 2, k: ['ekspor jasa', 'jasa kena pajak dari luar daerah pabean', 'ekspor barang kena pajak', 'pemanfaatan jkp'] },
  { id: 'restitusi', g: 'ppn', lid: 'Restitusi dan lebih bayar', len: 'Refunds and overpayment', m: 4, k: ['restitusi', 'pengembalian kelebihan', 'lebih bayar'] },
  { id: 'p3b', g: 'pph', lid: 'P3B dan beneficial owner', len: 'Tax treaties and beneficial ownership', m: 3, k: ['beneficial owner', 'p3b', 'persetujuan penghindaran pajak berganda', 'tax treaty', 'surat keterangan domisili', 'certificate of domicile'] },
  { id: 'but', g: 'pph', lid: 'Bentuk usaha tetap', len: 'Permanent establishment', m: 3, k: ['bentuk usaha tetap', 'permanent establishment'] },
  { id: 'dividen', g: 'pph', lid: 'Dividen', len: 'Dividends', m: 4, k: ['dividen'] },
  { id: 'biaya', g: 'pph', lid: 'Biaya pengurang penghasilan', len: 'Deductible expenses', m: 4, k: ['biaya promosi', 'biaya yang dapat dikurangkan', 'penyusutan', 'amortisasi', 'piutang tak tertagih', 'piutang yang nyata-nyata tidak dapat ditagih'] },
  { id: 'omzet', g: 'pph', lid: 'Peredaran usaha dan ekualisasi', len: 'Turnover and reconciliation', m: 5, k: ['peredaran usaha', 'ekualisasi', 'arus piutang', 'arus uang', 'arus barang'] },
  { id: 'waktu', g: 'formal', lid: 'Jangka waktu dan daluwarsa', len: 'Time limits and expiry', m: 6, k: ['daluwarsa', 'jangka waktu', 'lewat waktu'] },
  { id: 'prosedur', g: 'formal', lid: 'Prosedur pemeriksaan', len: 'Audit procedure', m: 4, k: ['sphp', 'surat pemberitahuan hasil pemeriksaan', 'pembahasan akhir', 'prosedur pemeriksaan', 'quality assurance'] },
  { id: 'cacat', g: 'formal', lid: 'Cacat hukum dan kewenangan', len: 'Legal defects and authority', m: 2, k: ['cacat hukum', 'cacat prosedur', 'batal demi hukum', 'tidak berwenang'] },
  { id: 'bukti', g: 'bukti', lid: 'Beban dan kecukupan bukti', len: 'Burden and sufficiency of proof', m: 5, k: ['tidak dapat membuktikan', 'bukti pendukung', 'dokumen pendukung', 'uji bukti', 'beban pembuktian'] },
  { id: 'kepemilikan', g: 'grup', lid: 'Struktur kepemilikan dan induk perusahaan', len: 'Ownership structure and parent companies', m: 3, k: ['pemegang saham', 'induk perusahaan', 'anak perusahaan', 'entitas induk', 'parent company', 'holding', 'kepemilikan saham', 'penyertaan modal'] },
  { id: 'grup_usaha', g: 'grup', lid: 'Transaksi di dalam grup usaha', len: 'Transactions within a corporate group', m: 4, k: ['grup usaha', 'kelompok usaha', ' group', 'konglomerasi', 'perusahaan afiliasi', 'entitas sepengendali', 'pihak berelasi'] },
  { id: 'afiliasi_dn', g: 'grup', lid: 'Afiliasi dalam negeri', len: 'Domestic related parties', m: 1, k: ['afiliasi dalam negeri', 'hubungan istimewa dalam negeri', 'transaksi domestik', 'afiliasi domestik'] },
  { id: 'biaya_grup', g: 'grup', lid: 'Alokasi biaya kantor pusat dan grup', len: 'Head-office and group cost allocation', m: 2, k: ['alokasi biaya', 'biaya kantor pusat', 'head office', 'cost sharing', 'cost contribution', 'pembebanan biaya dari'] },
  { id: 'dana_grup', g: 'grup', lid: 'Pendanaan dan jaminan antarperusahaan', len: 'Intercompany funding and guarantees', m: 1, k: ['cash pooling', 'corporate guarantee', 'guarantee fee', 'jaminan perusahaan', 'pinjaman pemegang saham', 'shareholder loan'] },
  { id: 'cbcr', g: 'grup', lid: 'Laporan per negara (CbCR)', len: 'Country-by-country reporting', m: 1, k: ['laporan per negara', 'country-by-country', 'cbcr'] },
];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const PHRASE2THEME = new Map();
THEMES.forEach((t) => t.k.forEach((p) => PHRASE2THEME.set(p, t.id)));
const THEME_RE = new RegExp([...PHRASE2THEME.keys()].sort((a, b) => b.length - a.length).map(esc).join('|'), 'g');

const TPM = [['CUP', /\bcup\b|comparable uncontrolled price/g], ['RPM', /\brpm\b|resale price/g], ['Cost plus', /cost plus|\bcpm\b/g], ['TNMM', /\btnmm\b|transactional net margin/g], ['Profit split', /profit split|\bpsm\b/g]];

export const TAX = [
  ['PPN', 'pajakpertambahannilai'], ['PPnBM', 'penjualanatasbarangmewah'], ['PPh Badan', 'pajakpenghasilanbadan'],
  ['PPh 26', 'pasal26'], ['PPh 23', 'pasal23'], ['PPh 21', 'pasal21'], ['PPh 22', 'pasal22'], ['PPh 15', 'pasal15'],
  ['PPh Final 4(2)', 'pasal4ayat(2)'], ['PBB', 'pajakbumidanbangunan'],
];

const STOP = new Set('yang dan atau dengan untuk dari pada dalam atas oleh adalah bahwa tidak tersebut sebagai telah dapat akan ini itu juga karena sehingga maka serta kepada terhadap antara secara dimaksud sebagaimana tentang berdasarkan sesuai sebesar menjadi yaitu apabila namun tetapi dilakukan melakukan merupakan terdapat hal oleh para suatu lebih masih harus sudah belum bagi saat setelah sebelum selama hingga sampai dimana adanya menurut terkait mengenai tanggal nomor tahun halaman putusan pajak pemohon banding terbanding majelis penggugat tergugat pengadilan wajib surat keputusan direktur jenderal jakarta ayat pasal huruf angka republik indonesia undang peraturan menteri keuangan ketentuan nilai jumlah masa rupiah sidang hakim panitera pengganti salinan bukti penjelasan pendapat alasan dasar hukum the and for that with this from are was not'.split(' '));

// "M E N G A D I L I" -> "MENGADILI"; "2 3 1 . 7 7 5" -> "231.775". Batas kata di dalam deret huruf dipulihkan sebisanya.
export function despace(s) {
  return s.split('\n').map((line) => line.split(/(\s{2,})/).map((seg) => {
    if (/^\s+$/.test(seg)) return ' ';
    const tok = seg.split(' ');
    const out = [];
    let run = [];
    const flush = () => {
      if (run.length >= 3) out.push(run.join('').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([,;:])(?=[A-Za-z])/g, '$1 '));
      else out.push(...run);
      run = [];
    };
    for (const t of tok) { if (t.length === 1 || (t.length === 2 && /[,;:.]/.test(t[1]))) run.push(t); else { flush(); out.push(t); } }
    flush();
    return out.join(' ');
  }).join('')).join('\n');
}

export const flat = (s) => s.toLowerCase().replace(/\s+/g, '');

export function classifyOutcome(amar) {
  const f = flat(amar);
  if (!f) return 'lain';
  if (f.includes('mengabulkansebagian')) return 'kabul_sebagian';
  if (f.includes('mengabulkanseluruhnya')) return 'kabul_seluruhnya';
  if (f.includes('tidakdapatditerima')) return 'ntd';
  if (f.includes('menolak')) return 'tolak';
  if (f.includes('menambah')) return 'tambah';
  if (f.includes('membatalkan')) return 'batal';
  if (f.includes('mengabulkan')) return 'kabul_seluruhnya';
  return 'lain';
}

export function parseName(name) {
  const m = name.match(/^(\d{4,6})\.(\d{2})\.(\d{4})\.(\d{4})/);
  return m ? { no: m[1], kode: m[2], yreg: +m[3], yr: +m[4] } : {};
}

function splitDoc(raw) {
  const ft = raw.search(/^#*\s*FULL TEXT\s*$/im);
  const am = raw.search(/^#*\s*AMAR\b.*$/im);
  let amar = '';
  let full = raw;
  if (ft >= 0) full = raw.slice(raw.indexOf('\n', ft) + 1);
  if (am >= 0) {
    amar = raw.slice(raw.indexOf('\n', am) + 1, ft > am ? ft : am + 6000)
      .replace(/^.*(?:Found at character|Located by rule).*$/gim, '').replace(/```\w*/g, '').replace(/^\s*Copy\s*$/gim, '');
  }
  if (!amar.trim()) {
    const re = /M\s*E\s*N\s*G\s*A\s*D\s*I\s*L\s*I/g;
    let last = -1; let x;
    while ((x = re.exec(full))) last = x.index;
    if (last >= 0) amar = full.slice(last, last + 4000);
  }
  return { amar: despace(amar).replace(/\n{2,}/g, '\n').trim().slice(0, 3500), full };
}

const num = (s) => { const v = parseFloat(s.replace(/\./g, '').replace(',', '.')); return Number.isFinite(v) ? v : null; };

const REG_RES = [
  [/Undang-Undang\s+Nomor\s+(\d+)\s+Tahun\s+(\d{4})/gi, (m) => `UU ${m[1]}/${m[2]}`],
  [/Peraturan\s+Pemerintah\s+Nomor\s+(\d+)\s+Tahun\s+(\d{4})/gi, (m) => `PP ${m[1]}/${m[2]}`],
  [/(\d+)\/PMK\.\d+\/(\d{4})/g, (m) => `PMK ${m[1]}/${m[2]}`],
  [/(?:Peraturan\s+Menteri\s+Keuangan\s+Nomor|PMK[- ]?)\s*(\d+)\s+Tahun\s+(\d{4})/gi, (m) => `PMK ${m[1]}/${m[2]}`],
  [/PER[- ]?(\d+)\/PJ\.?\/\s?(\d{4})/gi, (m) => `PER-${+m[1]}/PJ/${m[2]}`],
  [/SE[- ]?(\d+)\/PJ\.?\/(\d{4})/gi, (m) => `SE-${+m[1]}/PJ/${m[2]}`],
  [/OECD\s+(?:Transfer\s+Pricing\s+)?Guidelines|OECD\s+TP\s+Guidelines/gi, () => 'OECD TP Guidelines'],
  [/Pasal\s+(\d+[A-Z]?)(?:\s+ayat\s+\((\d+[a-z]?)\))?\s+(?:Undang-Undang|UU)\s+(KUP|PPh|PPN|Pajak\s+Penghasilan|Pajak\s+Pertambahan\s+Nilai|Pengadilan\s+Pajak|Ketentuan\s+Umum)/gi,
    (m) => `Pasal ${m[1]}${m[2] ? ` ayat (${m[2]})` : ''} UU ${/penghasilan|pph/i.test(m[3]) ? 'PPh' : /nilai|ppn/i.test(m[3]) ? 'PPN' : /pengadilan/i.test(m[3]) ? 'Pengadilan Pajak' : 'KUP'}`],
];

const PASSAGE_RE = /bahwa[^;]{0,200}(?:Majelis\s+(?:berpendapat|berkesimpulan|berkeyakinan|menilai|berketetapan)|menurut\s+(?:pendapat\s+)?Majelis)[^;]{20,520}/gi;

export function extract(name, raw, sig) {
  const sp = splitDoc(raw); const norm = normalise(sp.full); const full = norm.text; const amar = fixText(sp.amar);
  const r = { f: name, sig, ...parseName(name), len: raw.length, amar };
  const lower = full.toLowerCase();

  const put = full.match(/PUT-?\s*(\d{6})\.(\d{2})\/(\d{4})\/PP\/M\.?\s?([IVX]+\s?[AB]?)\s+Tahun\s+(\d{4})/);
  if (put) {
    r.no ??= put[1]; r.kode ??= put[2]; r.yreg ??= +put[3]; r.yr ??= +put[5];
    r.maj = put[4].replace(/\s/g, '');
  }
  const fa = flat(amar);
  r.out = classifyOutcome(amar);
  r.kind = /penggugat|gugatan/.test(fa) && !fa.includes('pemohonbanding') ? 'gugatan' : 'banding';

  let best = null;
  for (const [label, key] of TAX) { const i = fa.indexOf(key); if (i >= 0 && (!best || i < best[1])) best = [label, i]; }
  if (!best) { const head = flat(full.slice(0, 20000)); for (const [label, key] of TAX) { const i = head.indexOf(key); if (i >= 0 && (!best || i < best[1])) best = [label, i]; } }
  r.tax = best ? best[0] : null;

  const ty = fa.match(/(?:masa|tahun)pajak[a-z]{0,12}((?:19|20)\d\d)/) || fa.match(/(?:masa|tahun)pajak.{0,40}?((?:19|20)\d\d)/);
  if (ty) r.ty = +ty[1];

  const wp = full.match(/atas\s+nama\s*:?\s*([^,\n;]{3,70}?)\s*,\s*NPWP/i) || amar.match(/atas\s*nama\s*:?\s*([^,\n;]{3,70}?)\s*,\s*NPWP/i);
  if (wp) r.wp = wp[1].replace(/\s+/g, ' ').replace(/^PT\.?(?=[A-Z])/, 'PT ').trim();

  const ps = lower.indexOf('pokok sengketa');
  const vm = (ps >= 0 ? full.slice(ps, ps + 1500) : '').match(/sebesar\s+Rp\.?\s?([\d.]{5,}(?:,\d\d)?)/i);
  if (vm) r.val = num(vm[1]);

  const th = {};
  for (const m of lower.matchAll(THEME_RE)) { const id = PHRASE2THEME.get(m[0]); th[id] = (th[id] || 0) + 1; }
  r.th = {};
  for (const t of THEMES) if ((th[t.id] || 0) >= t.m) r.th[t.id] = th[t.id];

  r.tpm = r.th.tp_umum || r.th.pembanding ? TPM.filter(([, re]) => (lower.match(re) || []).length >= 2).map(([l]) => l) : [];

  const regs = {};
  for (const [re, fmt] of REG_RES) for (const m of full.matchAll(re)) { const k = fmt(m); regs[k] = (regs[k] || 0) + 1; }
  r.regs = Object.fromEntries(Object.entries(regs).sort((a, b) => b[1] - a[1]).slice(0, 25));

  const tf = new Map();
  for (const m of lower.matchAll(/[a-z]{4,}/g)) { const w = m[0]; if (!STOP.has(w)) tf.set(w, (tf.get(w) || 0) + 1); }
  r.terms = [...tf].sort((a, b) => b[1] - a[1]).slice(0, 80);

  const pas = [];
  const seen = new Set();
  for (const m of full.matchAll(PASSAGE_RE)) {
    const p = m[0].replace(/\s+/g, ' ').replace(/Halaman \d+ dari \d+ halaman\.[^.]*?Tahun \d{4}/g, '').trim();
    const key = p.slice(0, 60);
    if (!seen.has(key)) { seen.add(key); pas.push(p); }
  }
  r.pas = pas.slice(-8);
  if (ps >= 0) r.pokok = full.slice(ps, ps + 500).replace(/\s+/g, ' ');
  enrich(r, full, norm.foot, norm.footText);
  r.cl = norm.stats;
  // Pemeriksaan kewajaran: nilai yang mustahil dibuang agar tidak mencemari analisis.
  const nowY = new Date().getFullYear(); r.flags = [];
  for (const k of ['yr', 'yreg', 'ty']) if (r[k] != null && (r[k] < 1990 || r[k] > nowY + 1)) { delete r[k]; r.flags.push(k); }
  if (r.yr && r.yreg && r.yreg > r.yr) { delete r.yreg; r.flags.push('yreg'); }
  if (r.val != null && (r.val < 1000 || r.val > 5e14)) { delete r.val; r.flags.push('val'); }
  if (r.tgl && (+r.tgl.slice(0, 4) < 1990 || +r.tgl.slice(0, 4) > nowY + 1)) { delete r.tgl; r.flags.push('tgl'); }
  if (r.wp && (r.wp.length < 4 || /^\d+$/.test(r.wp))) { delete r.wp; r.flags.push('wp'); }
  const have = [r.wp, r.no, r.maj, r.hk, r.tax, r.val, r.tgl, r.kpp, r.out !== 'lain' ? 1 : 0, r.pas.length, r.masa].filter(Boolean).length;
  r.q = Math.round(have / 11 * 100);
  return r;
}
