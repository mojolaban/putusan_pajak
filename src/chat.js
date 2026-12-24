// Tanya jawab dwibahasa tanpa server: memahami maksud pertanyaan, lalu menjawab dari indeks lokal.
import { THEMES, TAX, DJP_WIN } from './extract.js';
import { winRate, twoProp, outcomeTable, median } from './analytics.js';
import { STR, fmt } from './i18n.js';

const EXTRA = { tp_umum: ['related party', 'afiliasi', 'transfer pricing', 'kewajaran'], pembanding: ['comparables', 'benchmark'], royalti: ['royalties'], jasa_grup: ['services', 'jasa intragrup', 'jasa grup', 'intragrup'], pinjaman: ['loan', 'interest', 'pinjaman', 'bunga'], sekunder: ['secondary'], tpdoc: ['documentation', 'dokumentasi'], batubara: ['coal'], sawit: ['palm', 'sawit', 'cpo'], mineral: ['nickel', 'mining', 'tambang', 'mineral'], migas: ['oil', 'gas', 'migas'], faktur: ['invoice', 'faktur'], pm: ['input vat', 'input tax'], jkp_ln: ['export', 'ekspor'], restitusi: ['refund'], p3b: ['treaty', 'beneficial'], but: ['permanent establishment'], dividen: ['dividend'], biaya: ['expense', 'deduct', 'biaya'], omzet: ['turnover', 'revenue', 'omzet'], waktu: ['time limit', 'deadline', 'kedaluwarsa'], prosedur: ['procedure', 'prosedur'], cacat: ['defect'], bukti: ['evidence', 'proof', 'pembuktian'] };
const LEX = THEMES.flatMap((t) => [...t.k, ...(EXTRA[t.id] || [])].map((p) => [p, t.id])).sort((a, b) => b[0].length - a[0].length);
const TAXLEX = [['ppn', 'PPN'], ['vat', 'PPN'], ['ppnbm', 'PPnBM'], ['pph badan', 'PPh Badan'], ['corporate income', 'PPh Badan'], ['pph 26', 'PPh 26'], ['pph 23', 'PPh 23'], ['pph 21', 'PPh 21'], ['pph 22', 'PPh 22'], ['withholding', 'PPh 26']];
const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function calc(src) { // penilai ekspresi aritmetika (tanpa eval)
  const str = src.replace(/(\d{1,3}(?:\.\d{3})+)(?:,(\d+))?/g, (m, a, d) => a.replace(/\./g, '') + (d ? `.${d}` : '')).replace(/(\d),(\d)/g, '$1.$2').replace(/\s+/g, '').replace(/x/gi, '*');
  let i = 0;
  const atom = () => { if (str[i] === '(') { i++; const v = expr(); if (str[i++] !== ')') throw 0; return post(v); } if (str[i] === '-') { i++; return -atom(); } const m = /^\d+(?:\.\d+)?/.exec(str.slice(i)); if (!m) throw 0; i += m[0].length; return post(+m[0]); };
  const post = (v) => { if (str[i] === '%') { i++; return v / 100; } return v; };
  const pow = () => { const b = atom(); if (str[i] === '^') { i++; return b ** pow(); } return b; };
  const term = () => { let v = pow(); while (str[i] === '*' || str[i] === '/') { const o = str[i++]; const r = pow(); v = o === '*' ? v * r : v / r; } return v; };
  const expr = () => { let v = term(); while (str[i] === '+' || str[i] === '-') { const o = str[i++]; const r = term(); v = o === '+' ? v + r : v - r; } return v; };
  const v = expr(); if (i !== str.length || !Number.isFinite(v)) throw 0; return v;
}

export function makeChat(ctx) {
  return function answer(q) {
    const lq = ` ${q.toLowerCase()} `;
    const en = (lq.match(/\b(what|how|which|compare|find|show|the|share|trend|many|are|does|rulings?|upheld|about)\b/g) || []).length > (lq.match(/\b(berapa|apa|bandingkan|cari|tampilkan|yang|tren|tentang|persen|bagaimana|putusan|sengketa|dan)\b/g) || []).length;
    const L = en ? 'en' : 'id'; const S = STR[L]; const F = fmt(L); const tl = (t) => (en ? t.len : t.lid);
    const { recs, search, regs } = ctx;

    const mexp = q.replace(/hitung(?:lah)?|calculate|compute|berapa(?:kah)?|what is|what's|[=?]/gi, '').trim();
    if (/^[\d\s.,+\-*/^()%xX]+$/.test(mexp) && /[+\-*/^%xX]/.test(mexp)) {
      try { const v = calc(mexp); return { html: `<p><b>${esc(mexp)}</b> = <b>${v.toLocaleString(en ? 'en-US' : 'id-ID', { maximumFractionDigits: 6 })}</b></p>` }; } catch { /* lanjut ke pencarian */ }
    }

    const themes = []; let rest = lq;
    for (const [p, id] of LEX) if (rest.includes(p)) { if (!themes.includes(id)) themes.push(id); rest = rest.replace(p, ' '); }
    const taxes = []; for (const [p, t] of TAXLEX) if (new RegExp(`\\b${p}\\b`).test(lq) && !taxes.includes(t)) taxes.push(t);
    const years = [...new Set((lq.match(/\b20[12]\d\b/g) || []).map(Number))];
    const is = (re) => re.test(lq);
    const cmp = is(/bandingkan|dibanding|compare|\bvs\b|versus|lebih (sering|tinggi|rendah) dari/);
    const trend = is(/\btren\b|\btrend|per tahun|by year|over time|dari tahun ke tahun/);
    const wantReg = is(/aturan|regulasi|peraturan|regulation|\brules?\b|\bpmk\b|dasar hukum|legal basis|perkembangan|development|mahkamah agung|supreme court/);
    const wantStat = is(/berapa|persen|how many|share|\brate\b|tingkat|peluang|odds|jumlah|count|menang|\bwin|upheld|dipertahankan|statisti|median|nilai sengketa|amount/);
    const wantFind = is(/\bcari|temukan|find|search|pertimbangan|reasoning|contoh|example|putusan (mana|tentang)|which rulings/);

    const sub = (th, tx, yr) => recs.filter((r) => (!th || th in r.th) && (!tx || r.tax === tx) && (!yr || r.yr === yr));
    const filt = (o) => `<button type="button" class="linkish" data-filter='${esc(JSON.stringify(o))}'>${en ? 'Apply as filter' : 'Terapkan sebagai filter'}</button>`;
    const line = (label, w) => `<tr><th scope="row">${esc(label)}</th><td>${F.n(w.n)}</td><td>${w.n ? F.pct(w.p, 1) : '–'}</td><td>${w.n ? `${F.pct(w.ci[0])}–${F.pct(w.ci[1])}` : ''}</td></tr>`;
    const head = `<thead><tr><th></th><th>${S.l_n}</th><th>${S.rate}</th><th>95%</th></tr></thead>`;

    if (wantReg && !cmp && !trend) {
      const hits = regs.butir.filter((b) => !themes.length || themes.some((t) => b.tema.includes(t)) || lq.includes(b.id));
      const kw = hits.length ? hits : regs.butir;
      const cited = new Map(); const base = themes.length ? recs.filter((r) => themes.every((t) => t in r.th)) : recs;
      for (const r of base) for (const k of Object.keys(r.regs)) cited.set(k, (cited.get(k) || 0) + 1);
      const top = [...cited].sort((a, b) => b[1] - a[1]).slice(0, 6);
      return { html: `${kw.map((b) => `<p><b>${esc(en ? b.title : b.judul)}</b> <span class="tag">${esc(en ? b.status_en : b.status)}</span><br>${esc(en ? b.summary : b.ringkas)}<br>${b.sumber.map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(n)}</a>`).join(' · ')}</p>`).join('')}${top.length ? `<p>${en ? 'Most cited in the matching rulings' : 'Paling sering dikutip dalam putusan yang sesuai'}: ${top.map(([k, n]) => `${esc(k)} (${F.n(n)})`).join(', ')}.</p>` : ''}`, goto: 'regulasi' };
    }

    if (cmp) {
      let groups = [];
      if (themes.length >= 2) groups = themes.slice(0, 2).map((t) => [tl(THEMES.find((x) => x.id === t)), sub(t, taxes[0], years[0])]);
      else if (taxes.length >= 2) groups = taxes.slice(0, 2).map((t) => [t, sub(themes[0], t, years[0])]);
      else if (years.length >= 2) groups = years.slice(0, 2).map((y) => [String(y), sub(themes[0], taxes[0], y)]);
      if (groups.length === 2) {
        const [a, b] = groups.map(([, g]) => winRate(g));
        if (!a.n || !b.n) return { html: `<p>${en ? 'One of the groups has no rulings.' : 'Salah satu kelompok tidak memiliki putusan.'}</p>` };
        const t = twoProp(a, b); const sig = t.p < 0.05;
        return { html: `<table class="mini">${head}<tbody>${line(groups[0][0], a)}${line(groups[1][0], b)}</tbody></table><p>${en ? `Difference ${F.pct(Math.abs(t.diff), 1)} points (two-proportion z = ${t.z.toFixed(2)}, p = ${F.p(t.p)}). ${sig ? 'The gap is unlikely to be chance.' : 'The gap is within what chance alone can produce.'}` : `Selisih ${F.pct(Math.abs(t.diff), 1)} poin (uji z dua proporsi = ${t.z.toFixed(2).replace('.', ',')}, p = ${F.p(t.p)}). ${sig ? 'Selisih sebesar ini kecil kemungkinannya kebetulan.' : 'Selisih ini masih dalam rentang kebetulan.'}`}</p>` };
      }
    }

    const base = recs.filter((r) => themes.every((t) => t in r.th) && (!taxes.length || taxes.includes(r.tax)) && (!years.length || years.includes(r.yr)));
    const scope = [...themes.map((t) => tl(THEMES.find((x) => x.id === t))), ...taxes, ...years].join(', ') || S.filt_none.toLowerCase();
    const fobj = { th: themes, tax: taxes, yr: years };

    if (trend) {
      const rows = outcomeTable(base, (r) => r.yr).sort((a, b) => a.key - b.key);
      if (!rows.length) return { html: `<p>${S.l_empty}</p>` };
      return { html: `<p>${esc(scope)}</p><table class="mini">${head}<tbody>${rows.map((r) => line(String(r.key), { n: r.n, p: r.win / r.n, ci: winRate(base.filter((x) => x.yr === r.key)).ci })).join('')}</tbody></table>${filt(fobj)}` };
    }

    if (wantStat || (themes.length + taxes.length + years.length && !wantFind)) {
      if (!base.length) return { html: `<p>${S.l_empty}</p>` };
      const w = winRate(base); const all = winRate(recs); const full = base.filter((r) => r.out === 'kabul_seluruhnya').length; const med = median(base.map((r) => r.val).filter(Boolean));
      const sent = en
        ? `For <b>${esc(scope)}</b> there are <b>${F.n(w.n)}</b> rulings. The assessment was upheld in <b>${F.pct(w.p, 1)}</b> (95% interval ${F.pct(w.ci[0])}–${F.pct(w.ci[1])}), against ${F.pct(all.p, 1)} across all rulings. ${F.pct(full / w.n, 1)} were granted in full.${med ? ` Median amount in dispute: ${F.rp(med)} (indicative).` : ''}`
        : `Untuk <b>${esc(scope)}</b> terdapat <b>${F.n(w.n)}</b> putusan. Koreksi dipertahankan pada <b>${F.pct(w.p, 1)}</b> (selang 95% ${F.pct(w.ci[0])}–${F.pct(w.ci[1])}), dibanding ${F.pct(all.p, 1)} pada seluruh putusan. ${F.pct(full / w.n, 1)} dikabulkan seluruhnya.${med ? ` Median nilai sengketa: ${F.rp(med)} (indikatif).` : ''}`;
      const idx = new Set(base.map((r) => recs.indexOf(r))); const hits = search(q, 3, idx);
      return { html: `<p>${sent}</p>${hits.length ? `<p>${en ? 'Closest rulings' : 'Putusan terdekat'}: ${hits.map(([n]) => `<button type="button" class="linkish" data-open="${n}">${esc(recs[n].no || recs[n].f)}</button>`).join(' ')}</p>` : ''}${filt(fobj)}` };
    }

    const allow = themes.length + taxes.length + years.length ? new Set(base.map((r) => recs.indexOf(r))) : null;
    const hits = search(q, 5, allow);
    if (!hits.length) return { html: `<p>${en ? 'Nothing in the index matches that. Try a theme, a tax type, or a term from the reasoning.' : 'Tidak ada yang cocok di indeks. Coba sebut tema, jenis pajak, atau istilah dari pertimbangan majelis.'}</p>` };
    const words = (q.toLowerCase().match(/[a-z]{4,}/g) || []);
    return { html: hits.map(([n]) => { const r = recs[n]; const pas = r.pas.find((p) => words.some((w) => p.toLowerCase().includes(w))) || r.pas[0] || r.amar.slice(0, 280); return `<p><button type="button" class="linkish" data-open="${n}">${esc(r.no ? `PUT-${r.no}.${r.kode}/${r.yreg}` : r.f)}</button> <span class="tag">${S[`o_${r.out}`]}</span><br>${esc(pas.slice(0, 320))}…</p>`; }).join('') };
  };
}
