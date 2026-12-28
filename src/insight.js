// Lapisan temuan: menyisir semua dimensi untuk mencari yang paling menyimpang dari rata-rata.
import { DJP_WIN, THEMES } from './extract.js';
import { twoProp, pNorm2 } from './analytics.js';
import { vals } from './dims.js';

// Tiap nilai dimensi dibandingkan dengan sisa putusan. Nilai q mengoreksi banyaknya perbandingan (Benjamini-Hochberg).
export function findings(recs, dims, minN) {
  const N = recs.length; const K = recs.filter((r) => DJP_WIN.has(r.out)).length; const out = [];
  for (const d of dims) {
    const m = new Map();
    for (const r of recs) for (const v of new Set(vals(r, d))) { const o = m.get(v) || m.set(v, { n: 0, k: 0 }).get(v); o.n++; if (DJP_WIN.has(r.out)) o.k++; }
    for (const [key, o] of m) { if (o.n < minN || N - o.n < minN) continue; const t = twoProp({ k: o.k, n: o.n }, { k: K - o.k, n: N - o.n }); out.push({ dim: d, key, n: o.n, rate: o.k / o.n, rest: (K - o.k) / (N - o.n), diff: t.diff, z: t.z, p: Math.max(t.p, 1e-12) }); }
  }
  const s = [...out].sort((a, b) => a.p - b.p); let prev = 1;
  for (let i = s.length - 1; i >= 0; i--) { prev = Math.min(prev, s[i].p * s.length / (i + 1)); s[i].q = prev; }
  return out;
}

// Pasangan tema yang muncul bersama, dibandingkan dengan putusan lain.
export function pairs(recs, minN) {
  const N = recs.length; const K = recs.filter((r) => DJP_WIN.has(r.out)).length; const m = new Map();
  for (const r of recs) { const t = Object.keys(r.th).sort(); for (let i = 0; i < t.length; i++) for (let j = i + 1; j < t.length; j++) { const k = `${t[i]}|${t[j]}`; const o = m.get(k) || m.set(k, { n: 0, k: 0 }).get(k); o.n++; if (DJP_WIN.has(r.out)) o.k++; } }
  const out = [];
  for (const [key, o] of m) { if (o.n < minN) continue; const [a, b] = key.split('|'); const t = twoProp({ k: o.k, n: o.n }, { k: K - o.k, n: N - o.n }); out.push({ a, b, n: o.n, rate: o.k / o.n, rest: (K - o.k) / (N - o.n), diff: t.diff, p: t.p }); }
  return out.sort((x, y) => x.p - y.p);
}

// Arah tren per tema dari tahun ke tahun (uji tren Cochran-Armitage).
export function themeTrends(recs) {
  const out = [];
  for (const t of THEMES) {
    const by = new Map(); for (const r of recs) if (r.yr && t.id in r.th) { const o = by.get(r.yr) || by.set(r.yr, { n: 0, k: 0 }).get(r.yr); o.n++; if (DJP_WIN.has(r.out)) o.k++; }
    const ser = [...by].map(([yr, o]) => ({ yr, ...o, rate: o.k / o.n })).filter((x) => x.n >= 5).sort((a, b) => a.yr - b.yr);
    const n = ser.reduce((a, x) => a + x.n, 0); if (ser.length < 3 || n < 30) continue;
    const p = ser.reduce((a, x) => a + x.k, 0) / n; let num = 0, st = 0, st2 = 0;
    for (const x of ser) { num += x.yr * (x.k - x.n * p); st += x.n * x.yr; st2 += x.n * x.yr * x.yr; }
    const den = Math.sqrt(p * (1 - p) * (st2 - st * st / n)); const z = den ? num / den : 0;
    out.push({ id: t.id, ser, n, z, p: pNorm2(z), d: ser[ser.length - 1].rate - ser[0].rate });
  }
  return out.sort((a, b) => a.p - b.p);
}

// Nilai rupiah menurut hasil. Putusan yang dikabulkan sebagian tidak bisa dipisah otomatis, jadi ditampilkan tersendiri.
export function money(recs) {
  const o = { win: 0, part: 0, lose: 0, n: 0 };
  for (const r of recs) { if (!r.val) continue; o.n++; if (DJP_WIN.has(r.out)) o.win += r.val; else if (r.out === 'kabul_sebagian') { const a = (r.items || []).filter((x) => x.res === 'tahan').reduce((s, x) => s + x.val, 0); const b = (r.items || []).filter((x) => x.res === 'batal').reduce((s, x) => s + x.val, 0); if (a + b > 0 && a + b <= r.val * 1.05) { o.win += a; o.lose += b; o.part += Math.max(0, r.val - a - b); o.split = (o.split || 0) + 1; } else o.part += r.val; } else if (r.out !== 'lain') o.lose += r.val; }
  o.tot = o.win + o.part + o.lose; return o;
}
