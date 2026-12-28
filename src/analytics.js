// Statistik, inferensi, dan pembelajaran mesin ringan. Semua dihitung di peramban.
import { THEMES, DJP_WIN, OUTCOMES } from './extract.js';

export const wilson = (k, n, z = 1.96) => {
  if (!n) return [0, 0];
  const p = k / n; const d = 1 + z * z / n;
  const c = p + z * z / (2 * n); const h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
  return [Math.max(0, (c - h) / d), Math.min(1, (c + h) / d)];
};
const erf = (x) => { const s = Math.sign(x); x = Math.abs(x); const t = 1 / (1 + 0.3275911 * x); return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)); };
export const pNorm2 = (z) => 1 - erf(Math.abs(z) / Math.SQRT2); // p dua sisi
export const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

export function countBy(recs, fn) {
  const m = new Map();
  for (const r of recs) { const ks = fn(r); for (const k of Array.isArray(ks) ? ks : [ks]) if (k != null) m.set(k, (m.get(k) || 0) + 1); }
  return m;
}
export function outcomeTable(recs, fn) {
  const m = new Map();
  for (const r of recs) {
    const ks = fn(r);
    for (const k of Array.isArray(ks) ? ks : [ks]) {
      if (k == null) continue;
      let o = m.get(k); if (!o) m.set(k, o = { key: k, n: 0, win: 0, by: Object.fromEntries(OUTCOMES.map((x) => [x, 0])) });
      o.n++; o.by[r.out]++; if (DJP_WIN.has(r.out)) o.win++;
    }
  }
  return [...m.values()];
}
export const winRate = (recs) => { const n = recs.length; const k = recs.filter((r) => DJP_WIN.has(r.out)).length; return { n, k, p: n ? k / n : 0, ci: wilson(k, n) }; };

// Uji dua proporsi (z) untuk membandingkan dua kelompok putusan.
export function twoProp(a, b) {
  const pa = a.k / a.n; const pb = b.k / b.n; const p = (a.k + b.k) / (a.n + b.n);
  const se = Math.sqrt(p * (1 - p) * (1 / a.n + 1 / b.n));
  const z = se ? (pa - pb) / se : 0;
  return { diff: pa - pb, z, p: pNorm2(z) };
}

// Rasio odds per tema (dengan koreksi Haldane) terhadap putusan tanpa tema itu.
export function themeOdds(recs, minN = 15) {
  const out = [];
  for (const t of THEMES) {
    let a = 0, b = 0, c = 0, d = 0;
    for (const r of recs) { const has = t.id in r.th; const w = DJP_WIN.has(r.out); if (has && w) a++; else if (has) b++; else if (w) c++; else d++; }
    if (a + b < minN || c + d < minN) continue;
    const or = ((a + 0.5) * (d + 0.5)) / ((b + 0.5) * (c + 0.5));
    const se = Math.sqrt(1 / (a + 0.5) + 1 / (b + 0.5) + 1 / (c + 0.5) + 1 / (d + 0.5));
    const l = Math.log(or);
    out.push({ id: t.id, n: a + b, rate: a / (a + b), or, lo: Math.exp(l - 1.96 * se), hi: Math.exp(l + 1.96 * se), p: pNorm2(l / se) });
  }
  return out;
}

function solve(A, b) { // eliminasi Gauss dengan pivot; mengembalikan [x, A^-1]
  const n = b.length; const M = A.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => +(i === j)), b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r;
    [M[i], M[p]] = [M[p], M[i]];
    const v = M[i][i] || 1e-12;
    for (let j = i; j <= 2 * n; j++) M[i][j] /= v;
    for (let r = 0; r < n; r++) if (r !== i && M[r][i]) { const f = M[r][i]; for (let j = i; j <= 2 * n; j++) M[r][j] -= f * M[i][j]; }
  }
  return [M.map((r) => r[2 * n]), M.map((r) => r.slice(n, 2 * n))];
}

// Regresi logistik (IRLS, ridge ringan): peluang koreksi DJP dipertahankan, dikendalikan antar-tema.
export function logistic(recs, minN = 25) {
  const feats = THEMES.filter((t) => { const n = recs.filter((r) => t.id in r.th).length; return n >= minN && recs.length - n >= minN; }).map((t) => t.id);
  if (recs.length < 80 || !feats.length) return null;
  const p = feats.length + 1; const X = recs.map((r) => [1, ...feats.map((f) => +(f in r.th))]); const y = recs.map((r) => +DJP_WIN.has(r.out));
  let w = new Array(p).fill(0); let cov;
  for (let it = 0; it < 25; it++) {
    const H = Array.from({ length: p }, (_, i) => Array.from({ length: p }, (_, j) => (i === j && i ? 0.5 : 0)));
    const g = w.map((v, i) => (i ? -0.5 * v : 0));
    for (let n = 0; n < X.length; n++) {
      const x = X[n]; let z = 0; for (let j = 0; j < p; j++) z += x[j] * w[j];
      const mu = 1 / (1 + Math.exp(-z)); const s = mu * (1 - mu); const e = y[n] - mu;
      for (let i = 0; i < p; i++) { if (!x[i]) continue; g[i] += e; for (let j = 0; j < p; j++) if (x[j]) H[i][j] += s; }
    }
    const [dx, inv] = solve(H, g); cov = inv;
    w = w.map((v, i) => v + dx[i]);
    if (Math.max(...dx.map(Math.abs)) < 1e-6) break;
  }
  let ok = 0; X.forEach((x, n) => { let z = 0; for (let j = 0; j < p; j++) z += x[j] * w[j]; if ((z > 0) === !!y[n]) ok++; });
  return {
    acc: ok / X.length, base: Math.max(y.reduce((a, b) => a + b, 0), y.length - y.reduce((a, b) => a + b, 0)) / y.length,
    coef: feats.map((f, i) => { const b = w[i + 1]; const se = Math.sqrt(Math.max(cov[i + 1][i + 1], 1e-12)); return { id: f, or: Math.exp(b), lo: Math.exp(b - 1.96 * se), hi: Math.exp(b + 1.96 * se), p: pNorm2(b / se) }; }),
  };
}

// TF-IDF jarang + k-means sferis untuk mengelompokkan putusan menurut kosakata, lalu proyeksi 2D.
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export function buildModel(recs) {
  const N = recs.length; const df = new Map();
  for (const r of recs) for (const [t] of r.terms) df.set(t, (df.get(t) || 0) + 1);
  const vocab = new Map(); const idf = [];
  for (const [t, d] of df) if (d >= Math.max(2, N * 0.004) && d <= N * 0.5) { vocab.set(t, idf.length); idf.push(Math.log(1 + N / d)); }
  const words = [...vocab.keys()];
  const vecs = recs.map((r) => {
    const v = []; let nn = 0;
    for (const [t, c] of r.terms) { const i = vocab.get(t); if (i !== undefined) { const x = (1 + Math.log(c)) * idf[i]; v.push([i, x]); nn += x * x; } }
    nn = Math.sqrt(nn) || 1; v.forEach((p) => { p[1] /= nn; });
    return v;
  });
  const model = { vecs, words, idf, vocab, df, N, clusters: [], assign: new Int16Array(N), xy: new Float32Array(N * 2) };
  if (N < 12) return model;
  const k = Math.max(3, Math.min(12, Math.round(Math.sqrt(N / 3))));
  const V = words.length; const rand = rng(7);
  const dot = (v, c) => { let s = 0; for (const [i, x] of v) s += x * c[i]; return s; };
  let cents = [];
  const dmin = new Float32Array(N).fill(2);
  let pick = Math.floor(rand() * N);
  for (let c = 0; c < k; c++) {
    const cen = new Float32Array(V); for (const [i, x] of vecs[pick]) cen[i] = x; cents.push(cen);
    let tot = 0; for (let n = 0; n < N; n++) { dmin[n] = Math.min(dmin[n], 1 - dot(vecs[n], cen)); tot += dmin[n]; }
    let u = rand() * tot; pick = 0; for (let n = 0; n < N; n++) { u -= dmin[n]; if (u <= 0) { pick = n; break; } }
  }
  const sims = new Float32Array(N * k);
  for (let it = 0; it < 10; it++) {
    for (let n = 0; n < N; n++) { let b = 0, bs = -1; for (let c = 0; c < k; c++) { const s = dot(vecs[n], cents[c]); sims[n * k + c] = s; if (s > bs) { bs = s; b = c; } } model.assign[n] = b; }
    cents = cents.map(() => new Float32Array(V));
    for (let n = 0; n < N; n++) { const cen = cents[model.assign[n]]; for (const [i, x] of vecs[n]) cen[i] += x; }
    cents.forEach((cen) => { let s = 0; for (let i = 0; i < V; i++) s += cen[i] * cen[i]; s = Math.sqrt(s) || 1; for (let i = 0; i < V; i++) cen[i] /= s; });
  }
  model.clusters = cents.map((cen, c) => ({ c, n: 0, top: [...cen].map((x, i) => [x, i]).sort((a, b) => b[0] - a[0]).slice(0, 6).map(([, i]) => words[i]) }));
  for (let n = 0; n < N; n++) model.clusters[model.assign[n]].n++;
  // PCA dua komponen atas matriks kemiripan ke pusat klaster (iterasi pangkat).
  const mean = new Float32Array(k); for (let n = 0; n < N; n++) for (let c = 0; c < k; c++) mean[c] += sims[n * k + c] / N;
  const C = Array.from({ length: k }, () => new Float64Array(k));
  for (let n = 0; n < N; n++) for (let a = 0; a < k; a++) { const xa = sims[n * k + a] - mean[a]; for (let b = a; b < k; b++) C[a][b] += xa * (sims[n * k + b] - mean[b]); }
  for (let a = 0; a < k; a++) for (let b = 0; b < a; b++) C[a][b] = C[b][a];
  const comps = [];
  for (let j = 0; j < 2; j++) {
    let v = Array.from({ length: k }, () => rand() - 0.5);
    for (let it = 0; it < 60; it++) {
      let w = C.map((row) => row.reduce((s, x, i) => s + x * v[i], 0));
      for (const u of comps) { const d = w.reduce((s, x, i) => s + x * u[i], 0); w = w.map((x, i) => x - d * u[i]); }
      const nn = Math.hypot(...w) || 1; v = w.map((x) => x / nn);
    }
    comps.push(v);
  }
  for (let n = 0; n < N; n++) for (let j = 0; j < 2; j++) { let s = 0; for (let c = 0; c < k; c++) s += (sims[n * k + c] - mean[c]) * comps[j][c]; model.xy[n * 2 + j] = s + (rand() - 0.5) * 0.012; }
  return model;
}

export function similar(model, idx, top = 6) {
  const v = new Map(model.vecs[idx]); const res = [];
  for (let n = 0; n < model.vecs.length; n++) { if (n === idx) continue; let s = 0; for (const [i, x] of model.vecs[n]) { const y = v.get(i); if (y) s += x * y; } if (s > 0.15) res.push([s, n]); }
  return res.sort((a, b) => b[0] - a[0]).slice(0, top);
}

// Istilah yang frekuensinya paling naik atau turun antara paruh awal dan paruh akhir periode.
export function termTrends(recs, model, top = 8) {
  const yrs = [...new Set(recs.map((r) => r.yr).filter(Boolean))].sort();
  if (yrs.length < 2) return { up: [], down: [], yrs };
  const mid = yrs[Math.floor(yrs.length / 2)]; const a = new Map(); const b = new Map(); let na = 0, nb = 0;
  for (const r of recs) { if (!r.yr) continue; const late = r.yr >= mid; late ? nb++ : na++; for (const [t] of r.terms.slice(0, 40)) if (model.vocab.has(t)) (late ? b : a).set(t, ((late ? b : a).get(t) || 0) + 1); }
  if (!na || !nb) return { up: [], down: [], yrs };
  const rows = [];
  for (const t of new Set([...a.keys(), ...b.keys()])) { const pa = (a.get(t) || 0) / na; const pb = (b.get(t) || 0) / nb; if ((a.get(t) || 0) + (b.get(t) || 0) >= Math.max(6, recs.length * 0.01)) rows.push({ t, pa, pb, d: pb - pa }); }
  rows.sort((x, y) => y.d - x.d);
  return { up: rows.slice(0, top), down: rows.slice(-top).reverse(), yrs, mid };
}

// Pencarian BM25 atas ringkasan putusan (amar, pokok sengketa, pertimbangan majelis).
export function buildSearch(recs) {
  const post = new Map(); const dl = new Float32Array(recs.length); let avg = 0;
  recs.forEach((r, n) => {
    const text = `${r.wp || ''} ${r.amar} ${r.pokok || ''} ${r.pas.join(' ')} ${r.terms.slice(0, 30).map((t) => t[0]).join(' ')}`.toLowerCase();
    const tf = new Map(); let len = 0;
    for (const m of text.matchAll(/[a-z0-9]{3,}/g)) { tf.set(m[0], (tf.get(m[0]) || 0) + 1); len++; }
    dl[n] = len; avg += len;
    for (const [t, c] of tf) { let p = post.get(t); if (!p) post.set(t, p = []); p.push(n, c); }
  });
  avg /= recs.length || 1;
  return (query, top = 20, allow = null) => {
    const score = new Map();
    for (const q of new Set(query.toLowerCase().match(/[a-z0-9]{3,}/g) || [])) {
      const p = post.get(q); if (!p) continue;
      const idf = Math.log(1 + (recs.length - p.length / 2 + 0.5) / (p.length / 2 + 0.5));
      for (let i = 0; i < p.length; i += 2) { const n = p[i]; if (allow && !allow.has(n)) continue; const c = p[i + 1]; score.set(n, (score.get(n) || 0) + idf * c * 2.2 / (c + 1.2 * (0.25 + 0.75 * dl[n] / avg))); }
    }
    return [...score].sort((a, b) => b[1] - a[1]).slice(0, top);
  };
}

// ---- Grup usaha: dugaan otomatis dari nama Wajib Pajak dan pihak afiliasi yang disebut dalam putusan.
const GENERIC = new Set('indonesia indonesian nusantara jaya abadi sejahtera mandiri international internasional utama prima makmur sentosa perkasa industri industries industry manufacturing trading distribution motor motors energy energi resources mining agro plantation perkebunan sawit coal global asia pacific group tbk persero corporation company limited holdings holding singapore japan china korea europe asia trading rubber steel chemical chemicals polymers sales services finance investama investment lestari mulia sukses karya bumi alam raya baru sinar putra citra mitra'.split(' '));
const stemOf = (name) => (name || '').toLowerCase().replace(/[^a-z\s-]/g, ' ').split(/[\s-]+/).find((w) => w.length >= 4 && !GENERIC.has(w) && w !== 'pt') || null;
export function assignGroups(recs) {
  const tp = (r) => r.npwp || (r.wp || '').toLowerCase().replace(/[^a-z]/g, '');
  const cand = (r) => [...new Set([stemOf(r.wp), ...(r.af || []).slice(0, 3).map(stemOf)].filter(Boolean))];
  const members = new Map();
  for (const r of recs) { const id = tp(r); if (!id) continue; for (const k of cand(r)) (members.get(k) || members.set(k, new Set()).get(k)).add(id); }
  for (const r of recs) {
    const ks = cand(r).map((k) => [k, members.get(k)?.size || 0]).sort((a, b) => b[1] - a[1]);
    r.gk = ks.length && (ks[0][1] >= 2 || (r.af || []).length) ? ks[0][0].replace(/^./, (c) => c.toUpperCase()) : null;
    if (r.gk && ks[0][1] < 2 && stemOf(r.wp) !== ks[0][0]) r.gk = stemOf(r.wp)?.replace(/^./, (c) => c.toUpperCase()) || r.gk;
  }
}

// ---- Model peluang: regresi logistik atas tema dan jenis pajak, dipakai untuk simulasi.
export function fitModel(recs) {
  if (recs.length < 80) return null;
  const minN = Math.max(15, Math.round(recs.length * 0.02));
  const taxes = [...countBy(recs, (r) => r.tax)].sort((a, b) => b[1] - a[1]);
  const feats = [...THEMES.filter((t) => { const n = recs.filter((r) => t.id in r.th).length; return n >= minN && recs.length - n >= minN; }).map((t) => ({ id: t.id, kind: 'th' })), ...taxes.slice(1).filter(([, n]) => n >= minN).map(([k]) => ({ id: k, kind: 'tax' }))];
  if (!feats.length) return null;
  const row = (has) => [1, ...feats.map((f) => +has(f))]; const p = feats.length + 1;
  const X = recs.map((r) => row((f) => (f.kind === 'th' ? f.id in r.th : r.tax === f.id))); const y = recs.map((r) => +DJP_WIN.has(r.out));
  let w = new Array(p).fill(0); let cov;
  for (let it = 0; it < 30; it++) {
    const H = Array.from({ length: p }, (_, i) => Array.from({ length: p }, (_, j) => (i === j && i ? 0.5 : 0))); const g = w.map((v, i) => (i ? -0.5 * v : 0));
    for (let n = 0; n < X.length; n++) { const x = X[n]; let z = 0; for (let j = 0; j < p; j++) z += x[j] * w[j]; const mu = 1 / (1 + Math.exp(-z)); const s = mu * (1 - mu); for (let i = 0; i < p; i++) { if (!x[i]) continue; g[i] += y[n] - mu; for (let j = 0; j < p; j++) if (x[j]) H[i][j] += s; } }
    const [dx, inv] = solve(H, g); cov = inv; w = w.map((v, i) => v + dx[i]); if (Math.max(...dx.map(Math.abs)) < 1e-6) break;
  }
  let ok = 0; X.forEach((x, n) => { let z = 0; for (let j = 0; j < p; j++) z += x[j] * w[j]; if ((z > 0) === !!y[n]) ok++; });
  const pos = y.reduce((a, b) => a + b, 0);
  return { feats, w, cov, row, baseTax: taxes[0]?.[0], acc: ok / X.length, base: Math.max(pos, y.length - pos) / y.length, coef: feats.map((f, i) => { const b = w[i + 1]; const se = Math.sqrt(Math.max(cov[i + 1][i + 1], 1e-12)); return { ...f, or: Math.exp(b), lo: Math.exp(b - 1.96 * se), hi: Math.exp(b + 1.96 * se), p: pNorm2(b / se) }; }) };
}
export function predict(m, themes, tax) {
  const x = m.row((f) => (f.kind === 'th' ? themes.includes(f.id) : tax === f.id)); let z = 0; let v = 0;
  for (let i = 0; i < x.length; i++) { z += x[i] * m.w[i]; for (let j = 0; j < x.length; j++) v += x[i] * x[j] * m.cov[i][j]; }
  const se = Math.sqrt(Math.max(v, 0)); const s = (t) => 1 / (1 + Math.exp(-t)); return { p: s(z), lo: s(z - 1.96 * se), hi: s(z + 1.96 * se) };
}

// ---- Penyatuan nama lintas putusan: ejaan yang berbeda karena salah baca pindai dianggap orang atau badan yang sama.
const foldName = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/rn/g, 'm').replace(/ri/g, 'n').replace(/[l1!]/g, 'i').replace(/0/g, 'o').replace(/vv/g, 'w').replace(/q/g, 'g');
function lev(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1; let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const cur = [i]; let best = i; for (let j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (cur[j] < best) best = cur[j]; } if (best > max) return max + 1; prev = cur; }
  return prev[b.length];
}
export function canonNames(recs) {
  let merged = 0;
  // Wajib Pajak ber-NPWP sama memakai ejaan nama yang paling sering.
  const byNp = new Map(); for (const r of recs) if (r.npwp && r.wp) { const m = byNp.get(r.npwp) || byNp.set(r.npwp, new Map()).get(r.npwp); m.set(r.wp, (m.get(r.wp) || 0) + 1); }
  for (const r of recs) if (r.npwp && r.wp) { const best = [...byNp.get(r.npwp)].sort((a, b) => b[1] - a[1])[0][0]; if (best !== r.wp && foldName(best).slice(0, 6) === foldName(r.wp).slice(0, 6)) { r.wp = best; merged++; } }
  const unify = (get, set, fuzzy) => {
    const cnt = new Map(); for (const r of recs) for (const v of get(r)) if (v) cnt.set(v, (cnt.get(v) || 0) + 1);
    const groups = new Map(); for (const [v, n] of cnt) { const k = foldName(v); (groups.get(k) || groups.set(k, []).get(k)).push([v, n]); }
    const reps = [...groups].map(([k, g]) => ({ k, best: g.sort((a, b) => b[1] - a[1])[0][0], n: g.reduce((a, x) => a + x[1], 0), all: g.map((x) => x[0]) })).sort((a, b) => b.n - a.n);
    if (fuzzy) for (let i = reps.length - 1; i > 0; i--) { const r = reps[i]; if (r.k.length < 8) continue; const tol = r.k.length >= 14 ? 2 : 1; const t = reps.slice(0, i).find((o) => o.n >= r.n * 3 && lev(o.k, r.k, tol) <= tol); if (t) { t.all.push(...r.all); t.n += r.n; reps.splice(i, 1); } }
    const map = new Map(); for (const g of reps) for (const v of g.all) if (v !== g.best) map.set(v, g.best);
    if (map.size) for (const r of recs) merged += set(r, (v) => { const t = map.get(v); return t || v; }, map);
  };
  unify((r) => [r.hk, ...(r.ha || [])], (r, f, map) => { let c = 0; if (map.has(r.hk)) { r.hk = f(r.hk); c++; } if (r.ha) r.ha = r.ha.map((v) => { if (map.has(v)) c++; return f(v); }); return c; }, true);
  for (const k of ['pp', 'kpp']) unify((r) => [r[k]], (r, f, map) => { if (map.has(r[k])) { r[k] = f(r[k]); return 1; } return 0; }, true);
  unify((r) => [r.wp], (r, f, map) => { if (map.has(r.wp)) { r.wp = f(r.wp); return 1; } return 0; }, false);
  return merged;
}
