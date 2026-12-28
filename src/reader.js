// Merapikan teks putusan hasil konversi PDF menjadi bagian, paragraf, dan tabel yang bisa dibaca.
import { despace } from './extract.js';
import { isFooter } from './enrich.js';
import { normalise } from './clean.js';

const HEAD = [[/^DUDUK\s+PERKARA\s*$/, 'duduk'], [/^PERTIMBANGAN\s+HUKUM\s*$/, 'timbang'], [/^POKOK\s+SENGKETA\s*$/, 'pokok'], [/^M\s?E\s?N\s?G\s?A\s?D\s?I\s?L\s?I\s?:?\s*$/, 'amar']];
const SUB = [[/Pemohon\s+Banding\s+dalam\s+Surat\s+Banding|Penggugat\s+dalam\s+Surat\s+Gugatan/i, 'dalil_p'], [/Terbanding\s+dalam\s+Surat\s+Uraian\s+Banding|Tergugat\s+dalam\s+Surat\s+Tanggapan/i, 'dalil_t'], [/dalam\s+Surat\s+Bantahan/i, 'bantahan'], [/menyerahkan\s+dokumen|bukti-bukti\s+(?:sebagai|berupa)/i, 'bukti'], [/pendapat\s+(?:Pengadilan\s+Pajak|Majelis)\s+adalah\s+sebagai\s+berikut/i, 'pendapat']];
const START = /^(bahwa\b|Menimbang|Mengingat|Memperhatikan|Telah\s+(?:membaca|mendengar)|Bukti\s+[PT]|Dasar\s+Hukum|untuk\s+selanjutnya|Lawan\s*$|\(?\d{1,2}[.)]\s|[a-z][.)]\s|[-•]\s)/i;
const numeric = (l) => /\d/.test(l) && /^[\d.,()\-–\s%Rp:]+$/.test(l);
const COURT = /(?:Majelis|Pengadilan\s+Pajak)\s+(?:ber(?:pendapat|kesimpulan|keyakinan)|menilai)|menurut\s+(?:pendapat\s+)?(?:Majelis|Pengadilan\s+Pajak)/i;
const who = (t) => (COURT.test(t) ? 'm' : /menurut\s+Terbanding|Terbanding\s+(?:berpendapat|melakukan\s+koreksi|berkesimpulan)/i.test(t) ? 't' : /menurut\s+Pemohon\s+Banding|Pemohon\s+Banding\s+(?:tidak\s+setuju|berpendapat)|menurut\s+Penggugat/i.test(t) ? 'p' : '');

// Menyusun ulang tabel: memisahkan baris kepala kolom, dan memecah deret label yang diikuti deret angka menjadi baris per label.
const HDR = /\(Rp\)|^(?:Uraian|No\.?|Semula|Menjadi|Koreksi|Menurut|Pemohon Banding|Terbanding|Pemeriksa|WP\/SPT|Nilai Sengketa|Ditambah\/?|\(Dikurangi\)|Masa Pajak)\s*$|^(?:Uraian|Menurut)\b.{0,24}$/i;
const numv = (s) => parseFloat(String(s).replace(/[().\s]/g, '').replace(',', '.')) || 0;
function shape(rows) {
  const out = []; let head = [];
  for (const r of rows) {
    const labs = [...(r.labs || [r.label])]; const h = []; while (labs.length > 1 && HDR.test(labs[0])) h.push(labs.shift());
    if (h.length && !out.length) { head = head.concat(h); h.length = 0; }
    const L = labs.length; const N = r.nums.length;
    if (L >= 2 && N >= L && N % L === 0 && N / L <= 6) {
      const c = N / L; let colMajor = false;
      if (c === 3) { const ok = (g) => { let s = 0; for (let i = 0; i < L; i++) { const [a, b, d] = g(i).map(numv); if (d && Math.abs(Math.abs(a - b) - d) <= 2) s++; } return s; }; colMajor = ok((i) => [r.nums[i], r.nums[L + i], r.nums[2 * L + i]]) > ok((i) => r.nums.slice(i * 3, i * 3 + 3)); }
      for (let i = 0; i < L; i++) out.push({ label: labs[i], nums: colMajor ? Array.from({ length: c }, (_, j) => r.nums[j * L + i]) : r.nums.slice(i * c, i * c + c) });
    } else out.push({ label: h.concat(labs).join(' '), nums: r.nums });
  }
  return { t: 'tbl', head, rows: out };
}

export function parseDoc(raw) {
  const ft = raw.search(/^#*\s*FULL TEXT\s*$/im);
  const src = normalise(ft >= 0 ? raw.slice(raw.indexOf('\n', ft) + 1) : raw.replace(/^---\n[\s\S]*?\n---\n/, '')).text.split('\n');
  const lines = [];
  for (let i = 0; i < src.length; i++) { const l = despace(src[i]).trim(); if (isFooter(l)) { if (src[i + 1] && src[i + 1].trim().length < 60 && !START.test(src[i + 1].trim())) i++; continue; } lines.push(l); }
  let start = lines.findIndex((l, i) => /^PUTUSAN\s*$/.test(l) && /Nomor|PUT/i.test(lines[i + 1] || ''));
  if (start < 0) start = lines.findIndex((l) => /DEMI\s+KEADILAN/i.test(l));
  const cover = start > 0 ? lines.slice(0, start).filter(Boolean) : [];
  const secs = [{ id: 'identitas', blocks: [] }]; let cur = secs[0]; let buf = []; let tbl = null; const seen = new Set();
  const flushP = () => { if (!buf.length) return; const t = buf.join(' ').replace(/(\w)-\s(?=[a-z])/g, '$1').replace(/\s+/g, ' ').trim(); buf = []; if (t.length < 2) return; const k = t.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 140); if (t.length > 90) { if (seen.has(k)) return; seen.add(k); } for (const [re, id] of SUB) if (re.test(t) && t.length < 700 && !cur.blocks.some((b) => b.sub === id)) { cur.blocks.push({ t: 'h', sub: id }); break; } cur.blocks.push({ t: 'p', text: t, who: who(t) }); };
  const flushT = () => { if (!tbl) return; if (tbl.cur.label || tbl.cur.nums.length) tbl.rows.push(tbl.cur); const rows = tbl.rows.filter((r) => r.label || r.nums.length); tbl = null; if (!rows.length) return; const k = rows.map((r) => r.label + r.nums.join('')).join('|').replace(/\s/g, '').slice(0, 160); if (seen.has(k)) return; seen.add(k); const tb = shape(rows); while (cur.blocks.length) { const last = cur.blocks[cur.blocks.length - 1]; if (last.t === 'p' && last.text.length < 48 && HDR.test(last.text)) { tb.head.unshift(last.text); cur.blocks.pop(); } else break; } const hd = []; for (const h of tb.head) { if (/^\(?Rp\)?$/.test(h.trim()) && hd.length) hd[hd.length - 1] += ' (Rp)'; else hd.push(h.trim()); } tb.head = hd.filter((h, i) => h && hd.indexOf(h) === i); cur.blocks.push(tb); };
  const body = lines.slice(Math.max(start, 0));
  for (let i = 0; i < body.length; i++) {
    const l = body[i]; if (!l) continue;
    const h = HEAD.find(([re]) => re.test(l));
    if (h) { flushP(); flushT(); if (h[1] === 'amar' && secs.some((s) => s.id === 'amar')) { cur = secs.find((s) => s.id === 'amar'); cur.blocks = []; } else { cur = { id: h[1], blocks: [] }; secs.push(cur); } continue; }
    // Deret baris pendek berisi angka dibaca sebagai tabel: label diikuti nilainya.
    const near = body.slice(i, i + 6).filter(Boolean); const numNear = near.filter(numeric).length;
    if (tbl || (numNear >= 2 && l.length < 70 && !START.test(l) && !/[;]$/.test(l))) {
      if (!tbl) { flushP(); tbl = { rows: [], cur: { label: '', labs: [], nums: [] } }; }
      if (numeric(l)) tbl.cur.nums.push(l.replace(/^Rp\.?\s*/, ''));
      else if (l === 'Rp' || l === 'Rp.') { /* lewati */ }
      else if (l.length < 90 && !START.test(l.replace(/^\d{1,2}[.)]?\s|^[a-z]\.\d?\.?\s/i, '')) && !/;$/.test(l) && numNear + (tbl.cur.nums.length ? 1 : 0) >= 1) { if (tbl.cur.nums.length) { tbl.rows.push(tbl.cur); tbl.cur = { label: '', labs: [], nums: [] }; } tbl.cur.labs.push(l); tbl.cur.label = tbl.cur.labs.join(' '); }
      else { flushT(); i--; }
      continue;
    }
    if (START.test(l) || (buf.length && /[;:]$/.test(buf[buf.length - 1]))) flushP();
    buf.push(l);
  }
  flushP(); flushT();
  return { cover, secs: secs.filter((s) => s.blocks.length) };
}
