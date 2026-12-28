// Pembersih teks hasil pindai: membuang baris sampah, merapikan angka, dan memperbaiki salah baca huruf
// dengan dua cara: daftar salah baca yang lazim, dan kosakata dokumen itu sendiri (kata langka yang
// hanya berbeda satu huruf "rawan tertukar" dari kata yang sering muncul dianggap salah baca).
import { despace } from './extract.js';
import { isFooter } from './enrich.js';

const RULES = [
  [/\b(pada|sejak|puluh\)?|lima|tiga) han\b/g, '$1 hari'], [/\bhan (Senin|Selasa|Rabu|Kamis|Jumat|Jum'at|Sabtu|Minggu)\b/g, 'hari $1'],
  [/\b(m[il]|rni)\b(?=\s+(?:adalah|terkait|tidak|terdapat|dengan|juga|merupakan|diwakili|untuk|maka|menunjukkan|sama)\b)/g, 'ini'], [/\b(banding|hal|sengketa|berkas|quo maka|ketentuan|metode|nilai|kepemilikan \(ownership\)) m[il]\b/g, '$1 ini'], [/\b(banding|hal|sengketa) ni\b/g, '$1 ini'],
  [/\bda[dh] (?=luar|licensor|China|German|Jerman|negara|awal|tahun|penjualan|pajak|Pemohon|Indonesia)/g, 'dari '], [/\bdan (luar negeri|[Ll]uar [Dd]aerah [Pp]abean|tahun \d{4} s\.d\.)/g, 'dari $1'], [/\bdail\b/g, 'dari'],
  [/\b(menila|mempunya|sampa)[l1]\b/g, '$1i'], [/\bbuktibukti\b/g, 'bukti-bukti'], [/\bsesua[l1]\b/g, 'sesuai'], [/\bsebaga[l1]\b/g, 'sebagai'], [/\b([Nn])i[l!i]a[l1]\b/g, '$1ilai'], [/\bSalman\b/g, 'Salinan'], [/\bsalman\b/g, 'salinan'], [/\bte(?:i|d|j|ri)adi\b/g, 'terjadi'], [/\bberdini\b/g, 'berdiri'], [/\bhams\b/g, 'harus'],
  [/\badaiah\b/g, 'adalah'], [/\bte[ih]ah\b/g, 'telah'], [/\bdaham\b/g, 'dalam'], [/\boheh\b/g, 'oleh'], [/\bhas(?:ll|h)(?= pemeriksaan| penelitian| pengujian)/g, 'hasil'], [/\bpeme(?:ni|n|nr)ksaan\b/g, 'pemeriksaan'], [/\bPeme(?:ni|n)ksaan\b/g, 'Pemeriksaan'],
  [/\bPengadihan\b/g, 'Pengadilan'], [/\bdihadini\b/g, 'dihadiri'], [/\bmemihiki\b/g, 'memiliki'], [/\bafihiasi\b/g, 'afiliasi'], [/\bpe(?:a|ria|da)njian\b/g, 'perjanjian'], [/\bPe(?:a|ria|da)njian\b/g, 'Perjanjian'], [/\bbesamya\b/g, 'besarnya'], [/\bsebenamya\b/g, 'sebenarnya'],
  [/\bditenima\b/g, 'diterima'], [/\b([Pp])enenima\b/g, '$1enerima'], [/\btenima\b/g, 'terima'], [/\bbe(?:ni|n|il)kut\b/g, 'berikut'], [/\bdiketahu[l1]\b/g, 'diketahui'], [/\bmelalu[l1]\b/g, 'melalui'], [/\bmula[l1]\b/g, 'mulai'], [/\bya[l1]tu\b/g, 'yaitu'], [/\bbalk\b/g, 'baik'],
  [/\bta(?:n|h|ri)f\b/g, 'tarif'], [/\bpnnsip\b/g, 'prinsip'], [/\b(?:Jemian|Jernian|Jerrnan|Gemian)\b/g, 'Jerman'], [/\blndonesia\b/g, 'Indonesia'], [/\bJI\.(?=\s)/g, 'Jl.'], [/rrn/g, 'rm'], [/\bperniohonan\b/g, 'permohonan'], [/\btemiasuk\b/g, 'termasuk'], [/\bpemiintaan\b/g, 'permintaan'],
  [/\b([Ff])o(?:mi|m|rnr)al\b/g, '$1ormal'], [/\binfomiasi\b/g, 'informasi'], [/\bUra[l1]an\b/g, 'Uraian'], [/\bterakhirdengan\b/g, 'terakhir dengan'], [/\bmenu rut\b/gi, 'menurut'], [/\bmenunjt\b/g, 'menurut'], [/\bpenghasllan\b/g, 'penghasilan'], [/\bPenghasUan\b/g, 'Penghasilan'], [/\bPengadUan\b/g, 'Pengadilan'],
];
const SWAP = [['mi', 'rm'], ['ni', 'ri'], ['rn', 'm'], ['m', 'rn'], ['n', 'ri'], ['l', 'i'], ['i', 'l'], ['1', 'l'], ['1', 'i'], ['!', 'i'], ['h', 'li'], ['h', 'l'], ['ii', 'ri'], ['il', 'ri'], ['d', 'ri'], ['u', 'ri'], ['c', 'e'], ['e', 'c'], ['0', 'o'], ['5', 's'], ['f', 't'], ['t', 'f'], ['b', 'h'], ['q', 'g'], ['', 'r'], ['', 'i'], ['', 'l']];
const fixNum = (l) => l.replace(/(\d)\s+(?=[.,]\d{3}(?!\d))/g, '$1').replace(/(\d[.,])\s+(?=\d{3}(?!\d))/g, '$1');
const SHORT_OK = /^(\d{1,3}[.)]?|[a-zA-Z][.)]|[ivxIVX]{1,4}[.)]?|Rp\.?|No\.?|-|–|:|dan|di|ke|s\.d\.?)$/;
function junk(l) {
  if (!l) return false; if (l.length <= 3) return !SHORT_OK.test(l);
  const letters = (l.match(/[A-Za-z]/g) || []).length; const digits = (l.match(/\d/g) || []).length;
  if (letters + digits < l.length * 0.5) return true;
  if (l.length < 42 && digits < 6) { const tk = l.split(/\s+/); const odd = tk.filter((t) => /[a-z][A-Z]{2,}|[A-Za-z]\d[A-Za-z]|^[^AEIOUaeiou\d\s]{4,}$|[A-Z][a-z][A-Z][a-z]?[A-Z]/.test(t) && !/^(NPWP|SKPKB|SKPLB|PPN|PPh|PPnBM|KUP|KEP|PUT|NIP)/.test(t)).length; if (odd >= Math.max(1, tk.length * 0.5)) return true; }
  return false;
}
export const fixText = (s) => { let t = s; for (const [re, to] of RULES) t = t.replace(re, to); return t; };

export function normalise(src) {
  const stats = { lines: 0, junk: 0, rule: 0, auto: 0 }; const out = []; const foot = []; const footRaw = []; const raw = src.split('\n');
  for (let i = 0; i < raw.length; i++) {
    let l = despace(raw[i]).replace(/[\u00a0\t]+/g, ' ').replace(/ {2,}/g, ' ').trim(); stats.lines++;
    if (isFooter(l)) { footRaw.push(l); if (raw[i + 1] && raw[i + 1].trim().length < 60 && !/^(bahwa|Menimbang|\d|[a-z][.)])/i.test(raw[i + 1].trim())) { foot.push(raw[i + 1].trim()); i++; } continue; }
    if (junk(l)) { stats.junk++; continue; }
    const f = fixText(fixNum(l)); if (f !== l) stats.rule++; out.push(f);
  }
  // Kosakata dokumen: kata langka yang berjarak satu salah-baca dari kata yang sering dianggap kata yang sama.
  const freq = new Map(); const WORD = /[A-Za-z!1][A-Za-z!105]{4,}/g;
  for (const l of out) for (const m of l.matchAll(WORD)) { const w = m[0].toLowerCase(); freq.set(w, (freq.get(w) || 0) + 1); }
  const fix = new Map();
  for (const [w, c] of freq) {
    if (c > 2 || /^\d+$/.test(w)) continue; let best = null;
    for (const [a, b] of SWAP) { let from = 0; for (let n = 0; n < 6; n++) { const i = a ? w.indexOf(a, from) : from; if (i < 0 || i > w.length) break; const v = w.slice(0, i) + b + w.slice(i + a.length); const fc = freq.get(v) || 0; if (fc >= 5 && fc >= c * 6 && (!best || fc > best[1])) best = [v, fc]; from = i + 1; if (!a && from > w.length) break; } }
    if (best) fix.set(w, best[0]);
  }
  if (fix.size) for (let i = 0; i < out.length; i++) out[i] = out[i].replace(WORD, (m) => { const t = fix.get(m.toLowerCase()); if (!t) return m; stats.auto++; return /^[A-Z!1][^A-Z]*$/.test(m) ? t[0].toUpperCase() + t.slice(1) : m === m.toUpperCase() ? t.toUpperCase() : t; });
  return { text: out.join('\n'), stats, foot, footText: footRaw.join('\n'), fixes: [...fix].slice(0, 40) };
}
