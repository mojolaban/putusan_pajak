// Tanya jawab dwibahasa di perangkat: memahami maksud pertanyaan, menghitung dari indeks, lalu menyusun jawaban.
import { THEMES, DJP_WIN } from './extract.js';
import { REASONS } from './enrich.js';
import { winRate, twoProp, outcomeTable, median } from './analytics.js';
import { STR, fmt } from './i18n.js';
import { GLOSS, gl } from './gloss.js';
import { regTitle } from './regtitles.js';
import { DIM, vals, match } from './dims.js';

const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const EXTRA = { tp_umum: ['related party', 'afiliasi', 'transfer pricing', 'kewajaran', 'harga transfer'], pembanding: ['comparables', 'benchmark'], royalti: ['royalties', 'royalty'], jasa_grup: ['intra-group services', 'jasa intragrup', 'jasa grup', 'intragrup', 'management fee'], pinjaman: ['loan', 'interest', 'pinjaman', 'bunga'], sekunder: ['secondary'], tpdoc: ['documentation', 'dokumentasi'], batubara: ['coal'], sawit: ['palm', 'sawit', 'cpo'], mineral: ['nickel', 'mining', 'tambang', 'mineral'], migas: ['oil and gas', 'migas'], faktur: ['invoice', 'faktur'], pm: ['input vat', 'input tax', 'pajak masukan'], jkp_ln: ['export', 'ekspor'], restitusi: ['refund'], p3b: ['treaty', 'beneficial'], but: ['permanent establishment'], dividen: ['dividend'], biaya: ['expense', 'deduct'], omzet: ['turnover', 'revenue', 'omzet'], waktu: ['time limit', 'deadline', 'kedaluwarsa', 'daluwarsa'], prosedur: ['procedure', 'prosedur'], cacat: ['defect'], bukti: ['evidence', 'proof', 'pembuktian'], kepemilikan: ['ownership', 'pemegang saham', 'induk'], grup_usaha: ['grup usaha', 'konglomerasi', 'corporate group', 'kelompok usaha'], biaya_grup: ['head office', 'kantor pusat'], dana_grup: ['guarantee', 'cash pooling'], cbcr: ['cbcr'] };
const LEX = THEMES.flatMap((t) => [...t.k.map((k) => k.trim()), ...(EXTRA[t.id] || [])].filter((p) => p.length > 3).map((p) => [p, t.id])).sort((a, b) => b[0].length - a[0].length);
const TAXLEX = [['ppnbm', 'PPnBM'], ['ppn', 'PPN'], ['vat', 'PPN'], ['pph badan', 'PPh Badan'], ['corporate income', 'PPh Badan'], ['pph 26', 'PPh 26'], ['pph 23', 'PPh 23'], ['pph 21', 'PPh 21'], ['pph 22', 'PPh 22'], ['pph final', 'PPh Final 4(2)']];
const OUTLEX = [[/dikabulkan seluruhnya|mengabulkan seluruhnya|kabul seluruh|granted in full|fully granted/, ['kabul_seluruhnya']], [/dikabulkan sebagian|mengabulkan sebagian|granted in part|partly granted/, ['kabul_sebagian']], [/tidak dapat diterima|inadmissible/, ['ntd']], [/menambah pajak|tax increased/, ['tambah']], [/\bditolak\b|menolak|rejected|\bdismiss/, ['tolak']], [/dikabulkan|mengabulkan|\bkabul\b|granted|djp kalah|kalah|\blost\b|dibatalkan|membatalkan|gugur|cancel/, ['kabul_seluruhnya', 'kabul_sebagian']], [/dipertahankan|djp menang|\bmenang\b|upheld|\bwon\b/, ['tolak', 'ntd', 'tambah']]];
const DIMW = [['alasan', 'rs'], ['reason', 'rs'], ['tahun pajak', 'ty'], ['tax year', 'ty'], ['jenis pajak', 'tax'], ['tax type', 'tax'], ['wajib pajak', 'wp'], ['taxpayer', 'wp'], ['perusahaan', 'wp'], ['hakim', 'hk'], ['judge', 'hk'], ['majelis', 'maj'], ['panel', 'maj'], ['kpp', 'kpp'], ['kantor pelayanan', 'kpp'], ['tax office', 'kpp'], ['grup', 'gk'], ['group', 'gk'], ['konglomerasi', 'gk'], ['afiliasi', 'af'], ['affiliate', 'af'], ['induk', 'af'], ['alasan', 'rs'], ['reason', 'rs'], ['metode', 'tpm'], ['method', 'tpm'], ['regulasi', 'reg'], ['pasal', 'reg'], ['peraturan', 'reg'], ['regulation', 'reg'], ['panitera', 'pp'], ['tema', 'th'], ['isu', 'th'], ['theme', 'th'], ['issue', 'th'], ['amar', 'out'], ['hasil putusan', 'out'], ['outcome', 'out'], ['tahun', 'yr'], ['year', 'yr'], ['jenis ketetapan', 'skp']];
const DIMNAME = { id: { hk: 'Hakim', maj: 'Majelis', kpp: 'KPP', wp: 'Wajib Pajak', gk: 'Grup usaha', af: 'Afiliasi yang disebut', rs: 'Alasan majelis', tpm: 'Metode', reg: 'Regulasi', pp: 'Panitera pengganti', th: 'Tema', out: 'Amar', yr: 'Tahun putusan', ty: 'Tahun pajak', tax: 'Jenis pajak', skp: 'Jenis ketetapan' }, en: { hk: 'Judge', maj: 'Panel', kpp: 'Tax office', wp: 'Taxpayer', gk: 'Corporate group', af: 'Affiliates named', rs: 'Panel reasoning', tpm: 'Method', reg: 'Regulation', pp: 'Clerk', th: 'Theme', out: 'Outcome', yr: 'Ruling year', ty: 'Tax year', tax: 'Tax type', skp: 'Assessment type' } };
const STOPTOK = new Set('indonesia hakim majelis putusan pajak wajib kantor pelayanan madya pratama besar drs prof anggota ketua yang dengan untuk dari dalam berapa siapa mana tentang sengketa banding koreksi group grup trading international'.split(' '));

function calc(src) {
  const str = src.replace(/(\d{1,3}(?:\.\d{3})+)(?:,(\d+))?/g, (m, a, d) => a.replace(/\./g, '') + (d ? `.${d}` : '')).replace(/(\d),(\d)/g, '$1.$2').replace(/\s+/g, '').replace(/x/gi, '*');
  let i = 0;
  const post = (v) => { if (str[i] === '%') { i++; return v / 100; } return v; };
  const atom = () => { if (str[i] === '(') { i++; const v = expr(); if (str[i++] !== ')') throw 0; return post(v); } if (str[i] === '-') { i++; return -atom(); } const m = /^\d+(?:\.\d+)?/.exec(str.slice(i)); if (!m) throw 0; i += m[0].length; return post(+m[0]); };
  const pow = () => { const b = atom(); if (str[i] === '^') { i++; return b ** pow(); } return b; };
  const term = () => { let v = pow(); while (str[i] === '*' || str[i] === '/') { const o = str[i++]; const r = pow(); v = o === '*' ? v * r : v / r; } return v; };
  const expr = () => { let v = term(); while (str[i] === '+' || str[i] === '-') { const o = str[i++]; const r = term(); v = o === '+' ? v + r : v - r; } return v; };
  const v = expr(); if (i !== str.length || !Number.isFinite(v)) throw 0; return v;
}

export function makeChat(ctx) {
  const { recs, search, regs } = ctx;
  // Indeks nama: kata pembeda -> entitas (hakim, Wajib Pajak, grup, KPP, afiliasi).
  const tok = new Map();
  for (const d of ['hk', 'pp', 'wp', 'gk', 'kpp', 'af']) { const seen = new Set(); for (const r of recs) for (const v of vals(r, d)) { if (seen.has(v)) continue; seen.add(v); for (const w of new Set(v.toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter((x) => x.length >= 4 && !STOPTOK.has(x)))) (tok.get(w) || tok.set(w, []).get(w)).push([d, v]); } }
  const byNo = new Map(recs.map((r, i) => [r.no, i]));

  return function answer(q) {
    const lq = ` ${q.toLowerCase().replace(/[?!.,]/g, ' ')} `;
    const en = (lq.match(/\b(what|how|which|who|compare|find|show|the|share|trend|many|are|does|rulings?|upheld|about|list|judges?)\b/g) || []).length > (lq.match(/\b(berapa|apa|siapa|bandingkan|cari|tampilkan|yang|tren|tentang|persen|bagaimana|putusan|sengketa|dan|hakim|mana|daftar)\b/g) || []).length;
    const L = en ? 'en' : 'id'; const S = STR[L]; const F = fmt(L);
    const tl = (id) => { const t = THEMES.find((x) => x.id === id); return t ? (en ? t.len : t.lid) : id; };
    const lab = (d, v) => (d === 'th' ? tl(v) : d === 'out' ? S[`o_${v}`] : d === 'rs' ? ((x) => (x ? (en ? x.len : x.lid) : v))(REASONS.find((x) => x.id === v)) : d === 'gk' ? `${en ? 'Group' : 'Grup'} ${v}` : d === 'reg' ? `${v}${regTitle(v, L) ? ` · ${regTitle(v, L)}` : ''}` : String(v));
    const is = (re) => re.test(lq);
    const out = (html, facts, extra = {}) => ({ html, facts: facts ?? html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '), en, ...extra });
    const openBtn = (i) => `<button type="button" class="linkish" data-open="${i}">${esc(recs[i].no ? `PUT-${recs[i].no}.${recs[i].kode}/${recs[i].yreg}` : recs[i].f)}</button>`;
    const fbtn = (o, text) => `<button type="button" class="linkish" data-filter='${esc(JSON.stringify(o))}'>${esc(text || (en ? 'Show these rulings' : 'Lihat putusannya'))}</button>`;

    // 1. Hitungan
    const mexp = q.replace(/hitung(?:lah)?|calculate|compute|berapa(?:kah)?|what is|what's|[=?]/gi, '').trim();
    if (/^[\d\s.,+\-*/^()%xX]+$/.test(mexp) && /[+\-*/^%xX]/.test(mexp)) { try { const v = calc(mexp); return out(`<p><b>${esc(mexp)}</b> = <b>${v.toLocaleString(en ? 'en-US' : 'id-ID', { maximumFractionDigits: 6 })}</b></p>`); } catch { /* lanjut */ } }

    // 2. Istilah
    if (is(/apa itu|apa (arti|maksud)|artinya|what is|what does|define|jelaskan (istilah|arti)|meaning of/)) {
      const hit = Object.keys(GLOSS).filter((k) => [GLOSS[k][0], GLOSS[k][1], k].some((t) => lq.includes(` ${t.toLowerCase().replace(/\s*\(.*\)/, '')} `) || lq.includes(` ${t.toLowerCase()} `)));
      if (hit.length) return out(hit.slice(0, 3).map((k) => `<p><b>${esc(gl(k, L).t)}</b><br>${esc(gl(k, L).d)}</p>`).join(''));
    }

    // 3. Saringan dari pertanyaan
    const f = {}; const push = (k, v) => { (f[k] ||= []).includes(v) || f[k].push(v); };
    let rest = lq; for (const [p, id] of LEX) if (rest.includes(p)) { push('th', id); rest = rest.replace(p, ' '); }
    for (const [p, t] of TAXLEX) if (new RegExp(`\\b${p}\\b`).test(lq)) { push('tax', t); break; }
    for (const y of lq.match(/\b20[12]\d\b/g) || []) push(is(/tahun pajak|tax year/) ? 'ty' : 'yr', +y);
    let outSet = null; for (const [re, set] of OUTLEX) if (re.test(lq)) { outSet = set; break; }
    const mj = lq.match(/(?:majelis|panel)\s+([ivxl]{1,5}\s?[ab]?)\b/); if (mj) push('maj', mj[1].replace(/\s/g, '').toUpperCase());
    const ent = new Map(); for (const w of new Set(lq.match(/[a-z]{4,}/g) || [])) { const hits = tok.get(w); if (hits && hits.length <= 6) for (const [d, v] of hits) ent.set(`${d}|${v}`, (ent.get(`${d}|${v}`) || 0) + 1); }
    const entTop = [...ent].sort((a, b) => b[1] - a[1]); const named = [];
    if (entTop.length) { const [d, v] = entTop[0][0].split('|'); const same = entTop.filter((e) => e[1] === entTop[0][1] && e[0].startsWith(`${d}|`)); if (same.length <= 3) for (const e of same.slice(0, d === 'hk' ? 1 : 3)) { push(d, e[0].split('|')[1]); named.push([d, e[0].split('|')[1]]); } else { push(d, v); named.push([d, v]); } }
    let dim = null; for (const [w, d] of DIMW) if (lq.includes(` ${w}`) && !(f[d] && named.some((n) => n[0] === d))) { dim = d; break; }
    const wantGroup = dim === 'rs' || dim && is(/\bper\b|tiap|setiap|\bmana\b|siapa|which|\bwho\b|\bby\b|\btop\b|terbanyak|paling|daftar|statisti|peringkat|ranking|\bmost\b|\blist\b|sebaran|distribusi|breakdown|apa saja/);
    const cmp = is(/bandingkan|dibanding|compare|\bvs\b|versus/); const trend = is(/\btren\b|\btrend|per tahun|by year|over time|dari tahun ke tahun/);
    const base = recs.filter((r) => match(r, f));
    const scope = Object.entries(f).flatMap(([k, vs]) => vs.map((v) => lab(k, v))).join(', ') || (en ? 'all rulings' : 'seluruh putusan');
    const head = `<thead><tr><th></th><th>${S.l_n}</th><th>${S.rate}</th><th>95%</th><th>${S.o_kabul_seluruhnya}</th></tr></thead>`;
    const line = (label, rs) => { const w = winRate(rs); const full = rs.filter((r) => r.out === 'kabul_seluruhnya').length; return `<tr><th scope="row">${label}</th><td>${F.n(w.n)}</td><td>${w.n ? F.pct(w.p, 1) : '–'}</td><td>${w.n ? `${F.pct(w.ci[0])}–${F.pct(w.ci[1])}` : ''}</td><td>${w.n ? F.pct(full / w.n) : ''}</td></tr>`; };

    // 4. Nomor putusan tertentu: ringkasan
    const no = lq.match(/\b(\d{6})\b/); if (no && byNo.has(no[1])) {
      const i = byNo.get(no[1]); const r = recs[i];
      return out(`<p>${openBtn(i)} <span class="tag">${S[`o_${r.out}`]}</span><br><b>${esc(r.wp || '')}</b>${r.masa ? `, ${esc(r.masa)}` : ''}${r.tax ? `, ${esc(r.tax)}` : ''}${r.val ? `, ${F.rp(r.val)}` : ''}.</p>${r.pokok ? `<p><b>${S.d_pokok}.</b> ${esc(r.pokok)}</p>` : ''}${r.sum?.t[0] ? `<p><b>${S.sum_t}.</b> ${esc(r.sum.t[0])}</p>` : ''}${r.sum?.p[0] ? `<p><b>${S.sum_p}.</b> ${esc(r.sum.p[0])}</p>` : ''}${r.sum?.m.length ? `<p><b>${S.sum_m}.</b> ${esc(r.sum.m.join(' '))}</p>` : ''}${r.hk ? `<p><b>${S.d_maj} ${esc(r.maj || '')}.</b> ${esc([r.hk, ...(r.ha || [])].join('; '))}</p>` : ''}`);
    }

    // 5. Tingkat pengadilan
    if (is(/tingkat|level|mahkamah agung|supreme court|peninjauan kembali|\bpk\b|kasasi|pengadilan (negeri|tinggi)|instance|upaya hukum/) && !wantGroup) {
      const k = outcomeTable(recs, (r) => r.kind); const pk = recs.filter((r) => r.pk).length;
      return out(en
        ? `<p>Every ruling here comes from the <b>Tax Court</b>, which decides tax disputes at first and final instance. There are no district, high-court or cassation stages for tax disputes. The only remedy is judicial review (PK) at the Supreme Court, and PK rulings are not part of this collection.</p><p>In the collection: <b>${F.n(recs.length)}</b> rulings, ${k.map((x) => `${F.n(x.n)} ${x.key === 'gugatan' ? 'lawsuits' : 'appeals'}`).join(' and ')}. ${F.n(pk)} of them mention judicial review in their text.</p>`
        : `<p>Seluruh putusan di sini berasal dari <b>Pengadilan Pajak</b>, yang memutus sengketa pajak pada tingkat pertama dan terakhir. Sengketa pajak tidak melewati pengadilan negeri, pengadilan tinggi, atau kasasi. Satu-satunya upaya hukum adalah peninjauan kembali (PK) ke Mahkamah Agung, dan putusan PK tidak termasuk dalam kumpulan ini.</p><p>Isi kumpulan: <b>${F.n(recs.length)}</b> putusan, terdiri atas ${k.map((x) => `${F.n(x.n)} ${x.key === 'gugatan' ? 'gugatan' : 'banding'}`).join(' dan ')}. Sebanyak ${F.n(pk)} putusan menyinggung peninjauan kembali dalam teksnya.</p>`);
    }

    // 6. Aturan
    if (is(/aturan terbaru|regulasi terbaru|perkembangan|development|latest rule|dasar hukum|legal basis/) && !wantGroup) {
      const hits = regs.butir.filter((b) => !(f.th || []).length || f.th.some((t) => b.tema.includes(t)));
      const cited = outcomeTable(base, (r) => Object.keys(r.regs)).sort((a, b) => b.n - a.n).slice(0, 6);
      return out(`${(hits.length ? hits : regs.butir).map((b) => `<p><b>${esc(en ? b.title : b.judul)}</b> <span class="tag">${esc(en ? b.status_en : b.status)}</span><br>${esc(en ? b.summary : b.ringkas)}<br>${b.sumber.map(([n, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(n)}</a>`).join(', ')}</p>`).join('')}${cited.length ? `<p>${en ? 'Cited most in the matching rulings' : 'Aturan yang paling sering dikutip dalam putusan tersebut'}: ${cited.map((c) => `${esc(lab('reg', c.key))} (${F.n(c.n)})`).join('; ')}.</p>` : ''}`);
    }

    // 7. Perbandingan dua kelompok
    if (cmp) {
      const k = ['th', 'tax', 'yr', 'hk', 'maj', 'wp', 'gk', 'kpp'].find((d) => (f[d] || []).length >= 2);
      if (k) { const others = { ...f, [k]: [] }; const gs = f[k].slice(0, 2).map((v) => [lab(k, v), recs.filter((r) => match(r, { ...others, [k]: [v] }))]); const [a, b] = gs.map((g) => winRate(g[1]));
        if (a.n && b.n) { const t = twoProp(a, b); const sig = t.p < 0.05; return out(`<table class="mini">${head}<tbody>${gs.map((g) => line(esc(g[0]), g[1])).join('')}</tbody></table><p>${en ? `Gap of ${F.pct(Math.abs(t.diff), 1)} points (z = ${t.z.toFixed(2)}, p = ${F.p(t.p)}). ${sig ? 'A gap this size is unlikely to be chance.' : 'A gap this size can arise by chance.'}` : `Selisihnya ${F.pct(Math.abs(t.diff), 1)} poin (z = ${t.z.toFixed(2).replace('.', ',')}, p = ${F.p(t.p)}). ${sig ? 'Selisih sebesar ini hampir pasti bukan kebetulan.' : 'Selisih sebesar ini masih mungkin terjadi karena kebetulan saja.'}`}</p>`); } }
    }

    if (!base.length) return out(`<p>${en ? `No rulings match <b>${esc(scope)}</b>.` : `Tidak ada putusan yang cocok dengan <b>${esc(scope)}</b>.`}</p>`);

    // 8. Tabel per dimensi (hakim, majelis, Wajib Pajak, grup, KPP, alasan, dst.)
    if (wantGroup || (trend && (dim = 'yr'))) {
      const pool = dim === 'rs' && outSet ? base.filter((r) => outSet.includes(r.out)) : base; let rows = outcomeTable(pool, (r) => vals(r, dim));
      const focus = outSet ? (x) => outSet.reduce((a, o) => a + x.by[o], 0) : null; const byVal = is(/nilai|rupiah|amount|value|terbesar|largest/);
      const minN = is(/paling sering|tertinggi|terendah|highest|lowest|rate|persen|peluang/) ? Math.min(5, Math.max(1, Math.round(base.length / 200))) : 1;
      rows = rows.filter((x) => x.n >= minN);
      const valOf = (x) => base.filter((r) => vals(r, dim).includes(x.key)).reduce((a, r) => a + (r.val || 0), 0);
      if (dim === 'yr' || dim === 'ty') rows.sort((a, b) => a.key - b.key);
      else if (byVal) rows.sort((a, b) => valOf(b) - valOf(a));
      else if (focus && is(/paling sering|tertinggi|rate|persen|proporsi|highest|most often/)) rows.sort((a, b) => focus(b) / b.n - focus(a) / a.n || b.n - a.n);
      else if (focus) rows.sort((a, b) => focus(b) - focus(a));
      else rows.sort((a, b) => b.n - a.n);
      const top = rows.slice(0, dim === 'yr' || dim === 'ty' ? 12 : 10);
      if (top.length) {
        const fh = focus ? `<th>${esc(outSet.map((o) => S[`o_${o}`]).join(' + '))}</th>` : ''; const vh = byVal ? `<th>${S.d_val_short}</th>` : '';
        const tb = top.map((x) => `<tr><th scope="row">${fbtn({ ...f, [dim]: [x.key] }, lab(dim, x.key))}</th><td>${F.n(x.n)}</td><td>${F.pct(x.win / x.n)}</td>${focus ? `<td>${F.n(focus(x))} (${F.pct(focus(x) / x.n)})</td>` : ''}${byVal ? `<td>${F.rp(valOf(x))}</td>` : ''}</tr>`).join('');
        const lead = top[0]; const sentence = focus && dim !== 'rs' ? (en ? `<b>${esc(DIMNAME.en[dim])}</b> for ${esc(scope)}, ranked by ${esc(outSet.map((o) => S[`o_${o}`].toLowerCase()).join(' or '))}. First: <b>${esc(lab(dim, lead.key))}</b>, ${F.n(focus(lead))} of ${F.n(lead.n)} rulings (${F.pct(focus(lead) / lead.n)}).` : `<b>${esc(DIMNAME.id[dim])}</b> untuk ${esc(scope)}, diurutkan menurut putusan yang ${esc(outSet.map((o) => S[`o_${o}`].toLowerCase()).join(' atau '))}. Urutan pertama: <b>${esc(lab(dim, lead.key))}</b>, ${F.n(focus(lead))} dari ${F.n(lead.n)} putusan (${F.pct(focus(lead) / lead.n)}).`) : en ? `<b>${esc(DIMNAME.en[dim])}</b> for ${esc(scope)}: ${F.n(rows.length)} distinct values across ${F.n(base.length)} rulings. Top: <b>${esc(lab(dim, lead.key))}</b> with ${F.n(lead.n)} rulings, ${F.pct(lead.win / lead.n)} upheld.` : `<b>${esc(DIMNAME.id[dim])}</b> untuk ${esc(scope)}: ${F.n(rows.length)} nama atau nilai berbeda dari ${F.n(base.length)} putusan. Teratas: <b>${esc(lab(dim, lead.key))}</b> dengan ${F.n(lead.n)} putusan, ${F.pct(lead.win / lead.n)} dipertahankan.`;
        return out(`<p>${sentence}</p><div class="scroll"><table class="mini"><thead><tr><th></th><th>${S.l_n}</th><th>${S.rate}</th>${fh}${vh}</tr></thead><tbody>${tb}</tbody></table></div>${rows.length > top.length ? `<p class="note">${en ? `Showing ${top.length} of ${F.n(rows.length)}.` : `Menampilkan ${top.length} dari ${F.n(rows.length)}.`}</p>` : ''}`,
          `${sentence.replace(/<[^>]+>/g, '')}\n${top.map((x) => `${lab(dim, x.key)}: ${x.n} putusan, dipertahankan ${Math.round(x.win / x.n * 100)}%, dikabulkan seluruhnya ${x.by.kabul_seluruhnya}, sebagian ${x.by.kabul_sebagian}`).join('\n')}`);
      }
    }

    // 9. Angka untuk satu cakupan, disertai putusan terdekat dan pertimbangannya
    const sel = outSet ? base.filter((r) => outSet.includes(r.out)) : base;
    const w = winRate(base); const all = winRate(recs); const full = base.filter((r) => r.out === 'kabul_seluruhnya').length; const med = median(base.map((r) => r.val).filter(Boolean)); const tot = base.reduce((a, r) => a + (r.val || 0), 0);
    const idx = new Set(sel.map((r) => recs.indexOf(r))); let hits = search(q, 4, Object.keys(f).length || outSet ? idx : null);
    if (!hits.length && (Object.keys(f).length || outSet)) hits = [...idx].slice(0, 4).map((i) => [i, 0]);
    const words = (q.toLowerCase().match(/[a-z]{4,}/g) || []);
    const passages = hits.map(([n]) => { const r = recs[n]; const pas = (r.pas || []).find((p) => words.some((x) => p.toLowerCase().includes(x))) || r.sum?.m[0] || (r.pas || [])[0] || r.amar.slice(0, 300); return [n, pas]; });
    const wantsNumber = is(/berapa|persen|how many|share|\brate\b|tingkat|peluang|jumlah|count|statisti|median|nilai|amount|total/) || Object.keys(f).length > 0 || outSet;
    if (!wantsNumber && !hits.length) return out(`<p>${en ? 'Nothing in the index matches that. Name a theme, tax type, judge, taxpayer or ruling number.' : 'Saya belum menemukan yang cocok. Coba sebutkan tema, jenis pajak, nama hakim, nama Wajib Pajak, atau nomor putusan.'}</p>`);
    let h = ''; let facts = '';
    if (wantsNumber) {
      const s1 = en
        ? `For <b>${esc(scope)}</b> there are <b>${F.n(w.n)}</b> rulings${outSet ? `, of which <b>${F.n(sel.length)}</b> (${F.pct(sel.length / w.n, 1)}) are ${outSet.map((o) => S[`o_${o}`].toLowerCase()).join(' or ')}` : ''}. The assessment was upheld in <b>${F.pct(w.p, 1)}</b> (95% interval ${F.pct(w.ci[0])}–${F.pct(w.ci[1])}), against ${F.pct(all.p, 1)} overall. ${F.pct(full / w.n, 1)} were granted in full.${med ? ` Median amount in dispute ${F.rp(med)}, total ${F.rp(tot)} (indicative).` : ''}`
        : `Untuk <b>${esc(scope)}</b> ada <b>${F.n(w.n)}</b> putusan${outSet ? `, dan <b>${F.n(sel.length)}</b> di antaranya (${F.pct(sel.length / w.n, 1)}) ${outSet.map((o) => S[`o_${o}`].toLowerCase()).join(' atau ')}` : ''}. Koreksi dipertahankan pada <b>${F.pct(w.p, 1)}</b> (selang 95% ${F.pct(w.ci[0])}–${F.pct(w.ci[1])}), sedangkan pada seluruh putusan ${F.pct(all.p, 1)}. Sebanyak ${F.pct(full / w.n, 1)} dikabulkan seluruhnya.${med ? ` Median nilai sengketa ${F.rp(med)}, total ${F.rp(tot)} (perkiraan).` : ''}`;
      const rs = outcomeTable(sel, (r) => r.rs || []).sort((a, b) => b.n - a.n).slice(0, 3);
      const s2 = rs.length ? (en ? `Reasoning seen most: ${rs.map((x) => `${lab('rs', x.key).toLowerCase()} (${F.n(x.n)})`).join('; ')}.` : `Alasan yang paling sering dipakai majelis: ${rs.map((x) => `${lab('rs', x.key).toLowerCase()} (${F.n(x.n)})`).join('; ')}.`) : '';
      h += `<p>${s1}</p>${s2 ? `<p>${s2}</p>` : ''}`; facts += `${s1} ${s2}`.replace(/<[^>]+>/g, '');
    }
    if (passages.length) { h += `<p class="note">${en ? 'Closest rulings and what the panel said' : 'Putusan yang paling dekat dengan pertanyaan Anda, beserta pendapat majelisnya'}</p>${passages.map(([n, p]) => `<p>${openBtn(n)} <span class="tag">${S[`o_${recs[n].out}`]}</span> ${esc(recs[n].wp || '')}<br>${esc(p.slice(0, 300))}…</p>`).join('')}`; facts += `\n${passages.map(([n, p]) => `[PUT-${recs[n].no} ${recs[n].wp || ''}, ${recs[n].out}] ${p.slice(0, 600)}`).join('\n')}`; }
    if (Object.keys(f).length) h += fbtn(f);
    return out(h, facts);
  };
}
