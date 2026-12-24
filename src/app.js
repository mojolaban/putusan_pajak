import { THEMES, GROUPS, OUTCOMES, DJP_WIN, despace, extract } from './extract.js';
import { demoFiles } from './demo.js';
import REGS from '../data/regulasi.json';
import * as A from './analytics.js';
import * as C from './charts.js';
import * as DB from './store.js';
import { STR, OUT_COLOR, fmt } from './i18n.js';
import { makeChat } from './chat.js';

const $ = (q, el = document) => el.querySelector(q);
const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const VIEWS = ['ringkasan', 'tema', 'peta', 'inferensi', 'regulasi', 'putusan'];
const PALETTE = ['#ffd24a', '#7fb2ff', '#5fe0c9', '#ff8e8a', '#c9b6ff', '#9fe37a', '#ffb86b', '#8ad8ff', '#f5a3d0', '#e6e98a', '#b3c0ff', '#7df0b0'];
const ICON = { ringkasan: '<path d="M4 4h7v7H4zM13 4h7v4h-7zM13 11h7v9h-7zM4 14h7v6H4z"/>', tema: '<path d="M12 3l9 5-9 5-9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5"/>', peta: '<path d="M4 4v16h16"/><circle cx="9" cy="14" r="1.4"/><circle cx="13" cy="9" r="1.4"/><circle cx="17" cy="12" r="1.4"/><circle cx="18" cy="6" r="1.4"/>', inferensi: '<path d="M4 18l5-6 4 3 7-9M15 6h5v5"/>', regulasi: '<path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3zM5 17a3 3 0 013-3h11"/>', putusan: '<path d="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6"/>' };
const st = { lang: localStorage.getItem('lang') || 'id', view: 'ringkasan', recs: [], f: { yr: [], tax: [], th: [], out: [], reg: [], cl: [] }, q: '', page: 0, grp: 'all', demo: false, files: new Map(), regs: REGS, dir: null };
const T = (k) => STR[st.lang][k] ?? k;
const F = () => fmt(st.lang);
const theme = (id) => THEMES.find((t) => t.id === id);
const tl = (id) => { const t = theme(id); return st.lang === 'en' ? t.len : t.lid; };
const html = (h) => { const d = document.createElement('template'); d.innerHTML = h.trim(); return d.content; };
const putNo = (r) => (r.no ? `PUT-${r.no}.${r.kode}/${r.yreg}/PP${r.maj ? `/M.${r.maj}` : ''}` : r.f);

function toast(msg) { const t = document.createElement('div'); t.className = 'toast glass'; t.textContent = msg; t.setAttribute('role', 'status'); document.body.append(t); setTimeout(() => t.remove(), 3800); }

// ---------- data ----------
let cache = null;
function filtered() {
  if (cache) return cache;
  const { f } = st; let idx = st.recs.map((_, i) => i);
  if (st.q.trim()) { const hit = new Map(st.search(st.q, 5000)); idx = idx.filter((i) => hit.has(i)).sort((a, b) => hit.get(b) - hit.get(a)); }
  idx = idx.filter((i) => { const r = st.recs[i]; return (!f.yr.length || f.yr.includes(r.yr)) && (!f.tax.length || f.tax.includes(r.tax)) && f.th.every((t) => t in r.th) && (!f.out.length || f.out.includes(r.out)) && f.reg.every((g) => g in r.regs) && (!f.cl.length || f.cl.includes(st.model.assign[i])); });
  cache = { idx, recs: idx.map((i) => st.recs[i]) };
  return cache;
}
function setFilter(kind, val, replace = false) {
  const a = st.f[kind]; const i = a.indexOf(val);
  if (replace) st.f[kind] = [val]; else if (i >= 0) a.splice(i, 1); else a.push(val);
  cache = null; st.page = 0; render();
}
function rebuild() {
  // jenis pajak yang tidak terbaca diisi dari mayoritas kode berkas yang sama
  const vote = new Map();
  for (const r of st.recs) if (r.tax && r.kode) { const m = vote.get(r.kode) || vote.set(r.kode, new Map()).get(r.kode); m.set(r.tax, (m.get(r.tax) || 0) + 1); }
  for (const r of st.recs) if (!r.tax && vote.has(r.kode)) r.tax = [...vote.get(r.kode)].sort((a, b) => b[1] - a[1])[0][0];
  st.recs.sort((a, b) => (b.yr || 0) - (a.yr || 0) || a.f.localeCompare(b.f));
  st.model = A.buildModel(st.recs); st.search = A.buildSearch(st.recs);
  st.chat = makeChat({ recs: st.recs, search: st.search, regs: st.regs });
  cache = null;
}

async function listDir(dir, depth = 0, out = []) {
  for await (const [name, h] of dir.entries()) {
    if (h.kind === 'file' && (/\.md$/i.test(name) || name === '_indeks_putusan.json')) out.push(await h.getFile());
    else if (h.kind === 'directory' && depth < 1 && !name.startsWith('.')) await listDir(h, depth + 1, out);
  }
  return out;
}
async function pickFolder() {
  if (window.showDirectoryPicker) {
    try {
      let dir = st.dir;
      if (!dir || (await dir.requestPermission({ mode: 'read' })) !== 'granted') dir = await window.showDirectoryPicker({ id: 'putusan', mode: 'read' });
      st.dir = dir; DB.kvSet('dir', dir).catch(() => {});
      await ingest(await listDir(dir));
    } catch (e) { if (e.name !== 'AbortError') toast(String(e.message || e)); }
  } else $('#dirInput').click();
}
async function ingest(all, demo = false) {
  const idxFile = all.find((f) => f.name === '_indeks_putusan.json');
  const files = all.filter((f) => /\.md$/i.test(f.name) && !f.name.startsWith('_'));
  if (!files.length) { toast(T('no_md')); return; }
  if (st.demo !== demo) st.recs = [];
  st.demo = demo; st.files = new Map(files.map((f) => [f.name, f]));
  const have = new Map(st.recs.map((r) => [r.f, r]));
  if (idxFile && !demo) { try { for (const r of JSON.parse(await idxFile.text()).recs) if (!have.has(r.f)) have.set(r.f, r); } catch { /* indeks bersama rusak: abaikan */ } }
  const sig = (f) => `${f.size}`;
  const todo = files.filter((f) => have.get(f.name)?.sig !== sig(f));
  const names = new Set(files.map((f) => f.name)); const gone = [...have.keys()].filter((n) => !names.has(n));
  const keep = [...have.values()].filter((r) => names.has(r.f) && !todo.some((f) => f.name === r.f));
  const fresh = [];
  if (todo.length) {
    $('#view').replaceChildren(html(`<section class="work glass"><h1>${T('indexing')}</h1><div class="prog"><i id="pg"></i></div><p id="pgt" aria-live="polite"></p></section>`));
    const tick = () => { $('#pg').style.width = `${fresh.length / todo.length * 100}%`; $('#pgt').textContent = `${F().n(fresh.length)} ${T('of')} ${F().n(todo.length)}`; };
    const nW = Math.max(1, Math.min(4, navigator.hardwareConcurrency || 2, Math.ceil(todo.length / 40)));
    try {
      if (location.protocol === 'file:') throw new Error('no worker');
      await Promise.all(Array.from({ length: nW }, (_, w) => new Promise((res, rej) => {
        const wk = new Worker('assets/worker.js');
        wk.onmessage = (e) => { if (e.data.recs) { fresh.push(...e.data.recs); tick(); } if (e.data.done) { wk.terminate(); res(); } };
        wk.onerror = rej;
        wk.postMessage({ files: todo.filter((_, i) => i % nW === w).map((file) => ({ file, sig: sig(file) })) });
      })));
    } catch {
      // tanpa worker (mis. dibuka langsung dari berkas): olah di utas utama, beri jeda agar layar tetap hidup
      const doneNames = new Set(fresh.map((r) => r.f));
      for (const file of todo) { if (doneNames.has(file.name)) continue; fresh.push(extract(file.name, await file.text(), sig(file))); if (fresh.length % 5 === 0) { tick(); await new Promise((r) => setTimeout(r)); } }
    }
  }
  st.recs = [...keep, ...fresh];
  if (!demo) { await DB.putDocs(fresh); if (gone.length) await DB.delDocs(gone); }
  rebuild(); chrome(); render();
  if (!demo && (todo.length || gone.length)) toast(`${T('updated')}: ${F().n(todo.length)} ${T('added')}, ${F().n(gone.length)} ${T('removed')}`);
}

// ---------- chrome ----------
function chrome() {
  document.documentElement.lang = st.lang;
  document.querySelectorAll('[data-t]').forEach((el) => { el.textContent = T(el.dataset.t); });
  const has = st.recs.length > 0;
  document.body.classList.toggle('empty', !has);
  $('#nav').replaceChildren(...VIEWS.map((v) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[v]}</svg><span>${T(`nav_${v}`)}</span>`; b.setAttribute('aria-label', T(`nav_${v}`)); if (st.view === v) b.setAttribute('aria-current', 'page'); b.onclick = () => go(v); return b; }));
  $('#pageTitle').textContent = T(`nav_${st.view}`); $('#pageSub').textContent = T(`sub_${st.view}`);
  $('#btnFolder').textContent = st.demo ? T('pick') : st.files.size ? T('refresh') : T('reconnect');
  $('#btnExport').hidden = !has || st.demo; $('#btnWipe').hidden = !has; $('#demoBadge').hidden = !st.demo; $('#chatToggle').hidden = !has;
  $('#chatIn').placeholder = T('chat_ph'); $('#gq').placeholder = T('l_search'); $('#gq').value = st.q;
  $('#chatSug').replaceChildren(...['s1', 's2', 's3', 's4'].map((k) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = T(k); b.onclick = () => ask(T(k)); return b; }));
}
function go(v) { st.view = v; const run = () => { chrome(); render(); $('#view').firstElementChild?.classList.add('view-in'); scrollTo(0, 0); }; if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(run); else run(); }

function chips() {
  const host = $('#filters'); const items = [];
  const add = (kind, val, label, name) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.innerHTML = `<b>${esc(name)}</b>${esc(label)}<i aria-hidden="true">×</i>`; b.onclick = () => setFilter(kind, val); items.push(b); };
  st.f.yr.forEach((v) => add('yr', v, v, T('year'))); st.f.tax.forEach((v) => add('tax', v, v, T('tax'))); st.f.th.forEach((v) => add('th', v, tl(v), T('theme')));
  st.f.out.forEach((v) => add('out', v, T(`o_${v}`), T('outcome'))); st.f.reg.forEach((v) => add('reg', v, v, T('reg'))); st.f.cl.forEach((v) => add('cl', v, st.model.clusters[v]?.top.slice(0, 3).join(', '), T('cluster')));
  if (st.q.trim()) { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.innerHTML = `<b>${T('l_search')}</b>${esc(st.q)}<i aria-hidden="true">×</i>`; b.onclick = () => { st.q = ''; cache = null; chrome(); render(); }; items.push(b); }
  if (items.length) { const c = document.createElement('button'); c.type = 'button'; c.className = 'pill ghost sm'; c.textContent = T('clear'); c.onclick = () => { st.f = { yr: [], tax: [], th: [], out: [], reg: [], cl: [] }; st.q = ''; cache = null; chrome(); render(); }; items.push(c); const n = document.createElement('small'); n.textContent = `${F().n(filtered().recs.length)} ${T('l_n')}`; items.push(n); }
  host.replaceChildren(...items); host.hidden = !items.length || !st.recs.length;
}
const legend = (keys = OUTCOMES) => `<div class="legend">${keys.map((o) => `<button type="button" data-out="${o}"><i style="background:${OUT_COLOR[o]}"></i>${T(`o_${o}`)}</button>`).join('')}</div>`;
const parts = (by) => OUTCOMES.map((o) => ({ color: OUT_COLOR[o], v: by[o], label: T(`o_${o}`) }));
function countUp(el, to, f) { if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = f(to); return; } const t0 = performance.now(); const step = (now) => { const k = Math.min(1, (now - t0) / 700); el.textContent = f(to * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }

// ---------- views ----------
function render() {
  const view = $('#view');
  if (!st.recs.length) { chips(); return landing(view); }
  chips();
  ({ ringkasan, tema, peta, inferensi, regulasi, putusan })[st.view](view, filtered());
  view.querySelectorAll('[data-out]').forEach((b) => { b.onclick = () => setFilter('out', b.dataset.out); });
}
function landing(view) {
  const li = (d, k) => `<li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg><div><b>${T(`${k}_h`)}</b><span>${T(`${k}_p`)}</span></div></li>`;
  const cols = [[30, 22, 18], [44, 26, 22], [40, 34, 30], [58, 30, 36], [66, 40, 34], [84, 44, 46]];
  view.replaceChildren(html(`<section class="hero"><div><h1>${T('intro_h')}</h1><p>${T('intro_p')}</p>
    <div class="acts"><button type="button" class="pill" id="hPick">${T('pick')}</button><button type="button" class="pill ghost" id="hDemo">${T('demo')}</button></div></div>
    <div class="stage" id="stage" aria-hidden="false">
      <div class="float glass a"><div><h2><span class="ico g"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg></span>${T('fa')}</h2>
        <div class="mini-cols" aria-hidden="true">${cols.map((c, i) => `<i style="animation-delay:${i * 90}ms">${c.map((h, j) => `<u style="height:${Math.round(h * 0.62)}px;background:${['#2b2f7e', '#f5b301', '#e5484d'][j]}"></u>`).join('')}</i>`).join('')}</div>
        <ul>${li('M4 18l5-6 4 3 7-9', 'f1')}${li('M12 3l9 5-9 5-9-5zM3 13l9 5 9-5', 'f2')}${li('M5 12h14M12 5v14', 'f3')}</ul></div></div>
      <div class="float glass b"><div><h2><span class="ico y"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.500-1-8-4-8-9V6zM9 12l2 2 4-4"/></svg></span>${T('fb')}</h2>
        <ul>${li('M4 7h6l2 2h8v10H4z', 'g1')}${li('M4 5h16v11H4zM9 20h6M12 16v4', 'g2')}${li('M20 12a8 8 0 11-3-6.200M20 4v5h-5', 'g3')}</ul></div></div>
    </div></section>`));
  $('#hPick').onclick = pickFolder;
  $('#hDemo').onclick = () => ingest(demoFiles(), true);
  const stage = $('#stage');
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) view.onpointermove = (e) => { stage.style.setProperty('--mx', (e.clientX / innerWidth - 0.5).toFixed(3)); stage.style.setProperty('--my', (e.clientY / innerHeight - 0.5).toFixed(3)); };
}

function insights(recs) {
  const f = F(); const out = []; const en = st.lang === 'en';
  const odds = A.themeOdds(recs).filter((o) => o.p < 0.05).sort((a, b) => a.or - b.or);
  const top = A.outcomeTable(recs, (r) => Object.keys(r.th)).sort((a, b) => b.n - a.n)[0];
  if (top) out.push(en ? `<b>${tl(top.key)}</b> appears in ${f.pct(top.n / recs.length)} of rulings, more than any other theme.` : `<b>${tl(top.key)}</b> muncul di ${f.pct(top.n / recs.length)} putusan, paling banyak di antara semua tema.`);
  if (odds[0] && odds[0].or < 1) out.push(en ? `Assessments involving <b>${tl(odds[0].id)}</b> are upheld least often: ${f.pct(odds[0].rate)} of ${f.n(odds[0].n)} rulings.` : `Koreksi yang menyangkut <b>${tl(odds[0].id)}</b> paling jarang dipertahankan: ${f.pct(odds[0].rate)} dari ${f.n(odds[0].n)} putusan.`);
  const hi = odds[odds.length - 1];
  if (hi && hi.or > 1) out.push(en ? `Where <b>${tl(hi.id)}</b> is at issue, assessments hold up most often: ${f.pct(hi.rate)} of ${f.n(hi.n)}.` : `Saat sengketa menyangkut <b>${tl(hi.id)}</b>, koreksi paling sering bertahan: ${f.pct(hi.rate)} dari ${f.n(hi.n)}.`);
  const yrs = A.outcomeTable(recs, (r) => r.yr).filter((y) => y.n >= 20).sort((a, b) => a.key - b.key);
  if (yrs.length >= 2) { const a = yrs[0], b = yrs[yrs.length - 1]; const t = A.twoProp({ k: a.win, n: a.n }, { k: b.win, n: b.n }); if (t.p < 0.05) out.push(en ? `The upheld share moved from ${f.pct(a.win / a.n)} in ${a.key} to ${f.pct(b.win / b.n)} in ${b.key} (p = ${f.p(t.p)}).` : `Porsi koreksi dipertahankan bergeser dari ${f.pct(a.win / a.n)} pada ${a.key} menjadi ${f.pct(b.win / b.n)} pada ${b.key} (p = ${f.p(t.p)}).`); }
  return out;
}

function ringkasan(view, { recs }) {
  const f = F(); const w = A.winRate(recs); const full = recs.filter((r) => r.out === 'kabul_seluruhnya').length; const med = A.median(recs.map((r) => r.val).filter(Boolean));
  const ins = insights(recs); const mix = A.countBy(recs, (r) => r.out); const present = OUTCOMES.filter((o) => mix.get(o));
  const span = [...new Set(recs.map((r) => r.yr).filter(Boolean))].sort().filter((_, i, a) => i === 0 || i === a.length - 1).join('–');
  view.onpointermove = null;
  view.replaceChildren(html(`<div class="grid">
    <section class="card glass lead"><div><div class="big" id="k1"></div><p>${T('l_n')}${span ? `, ${span}` : ''}</p><div class="ribbon" id="rib" role="group" aria-label="${T('c_mix')}"></div>${legend(present)}</div>
      <div class="stats">
        <div class="stat"><span class="v" id="k2"></span><span class="l">${T('k_win')}</span><small>${T('k_win_note')}. ${T('ci')}: ${f.pct(w.ci[0])}–${f.pct(w.ci[1])}.</small><div class="ci"><i style="width:${w.p * 100}%"></i><u style="left:${w.ci[0] * 100}%;width:${(w.ci[1] - w.ci[0]) * 100}%"></u></div></div>
        <div class="stat"><span class="v" id="k3"></span><span class="l">${T('k_lose')}</span><small>${f.n(full)} ${T('l_n')}</small></div>
        <div class="stat"><span class="v">${f.rp(med)}</span><span class="l">${T('k_val')}</span><small>${T('d_val')}</small></div>
      </div></section>
    ${ins.length ? `<section class="card glass insight"><header><h2>${T('insight')}</h2></header><ul>${ins.map((x) => `<li>${x}</li>`).join('')}</ul></section>` : ''}
    <section class="card glass c7"><header><h2>${T('c_year')}</h2><div class="seg" id="segY"><button type="button" aria-pressed="true" data-m="n">${T('count')}</button><button type="button" aria-pressed="false" data-m="p">${T('share')}</button></div></header><div id="chY"></div>
      <details><summary>${T('more')}</summary><div id="tblY" style="overflow:auto"></div></details></section>
    <section class="card glass c5"><header><h2>${T('c_tax')}</h2></header><div id="chX"></div></section>
    <section class="card glass"><header><h2>${T('c_top')}</h2><button type="button" class="linkish" id="toTema">${T('nav_tema')}</button></header><div id="chT"></div></section>
  </div>`));
  countUp($('#k1'), recs.length, (v) => f.n(Math.round(v))); countUp($('#k2'), w.p, (v) => f.pct(v, 1)); countUp($('#k3'), recs.length ? full / recs.length : 0, (v) => f.pct(v, 1));
  $('#rib').replaceChildren(...present.map((o) => { const b = document.createElement('button'); b.type = 'button'; b.style.flex = mix.get(o); b.style.background = OUT_COLOR[o]; b.setAttribute('aria-label', `${T(`o_${o}`)} ${f.pct(mix.get(o) / recs.length, 1)}`); C.bindTip(b, `<b>${T(`o_${o}`)}</b><br>${f.n(mix.get(o))} (${f.pct(mix.get(o) / recs.length, 1)})`); b.onclick = () => setFilter('out', o); return b; }));
  const yrs = A.outcomeTable(recs, (r) => r.yr ?? '?').sort((a, b) => String(a.key).localeCompare(String(b.key)));
  const drawY = (pct) => C.columns($('#chY'), { cats: yrs.map((y) => y.key), pct, series: OUTCOMES.map((o) => ({ label: T(`o_${o}`), color: OUT_COLOR[o], vals: yrs.map((y) => y.by[o]) })), onClick: (y) => y !== '?' && setFilter('yr', y), tipFn: (c, se, i) => `<b>${c}</b><br>${se.label}: ${f.n(se.vals[i])} (${f.pct(se.vals[i] / yrs[i].n)})` });
  drawY(false);
  $('#segY').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; $('#segY').querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', x === b)); drawY(b.dataset.m === 'p'); };
  $('#tblY').innerHTML = `<table class="mini"><thead><tr><th>${T('year')}</th><th>${T('l_n')}</th><th>${T('rate')}</th><th>95%</th>${present.map((o) => `<th>${T(`o_${o}`)}</th>`).join('')}</tr></thead><tbody>${yrs.map((y) => { const ci = A.wilson(y.win, y.n); return `<tr><th scope="row">${y.key}</th><td>${f.n(y.n)}</td><td>${f.pct(y.win / y.n, 1)}</td><td>${f.pct(ci[0])}–${f.pct(ci[1])}</td>${present.map((o) => `<td>${f.n(y.by[o])}</td>`).join('')}</tr>`; }).join('')}</tbody></table>`;
  const th = A.outcomeTable(recs, (r) => Object.keys(r.th)).sort((a, b) => b.n - a.n).slice(0, 10);
  C.hbars($('#chT'), { rows: th.map((t) => ({ key: t.key, label: tl(t.key), n: t.n, parts: parts(t.by), note: `${f.n(t.n)} · ${f.pct(t.win / t.n)}` })), onClick: (k) => setFilter('th', k) });
  const tx = A.outcomeTable(recs, (r) => r.tax ?? T('unknown')).sort((a, b) => b.n - a.n).slice(0, 8);
  C.hbars($('#chX'), { rows: tx.map((t) => ({ key: t.key, label: t.key, n: t.n, parts: parts(t.by), note: `${f.n(t.n)} · ${f.pct(t.win / t.n)}` })), onClick: (k) => k !== T('unknown') && setFilter('tax', k) });
  $('#toTema').onclick = () => go('tema');
}

function tema(view, { recs }) {
  const f = F(); const groups = ['all', ...Object.keys(GROUPS)];
  const present = OUTCOMES.filter((o) => recs.some((r) => r.out === o));
  view.replaceChildren(html(`<div class="grid top">
    <section class="card glass c7"><header><div class="seg" id="segG">${groups.map((g) => `<button type="button" data-g="${g}" aria-pressed="${st.grp === g}">${g === 'all' ? T('t_groups') : GROUPS[g][st.lang]}</button>`).join('')}</div></header><div id="chT"></div>${legend(present)}</section>
    <section class="card glass c5" style="--d:80ms"><header><h2>${T('t_tpm')}</h2></header><div id="chM"></div><p class="note" style="margin-top:10px">${st.lang === 'en' ? 'Counted where the ruling discusses transfer pricing and names the method at least twice.' : 'Dihitung bila putusan membahas harga transfer dan menyebut metode itu sedikitnya dua kali.'}</p></section>
    <section class="card glass" style="--d:140ms"><header><h2>${T('t_heat')}</h2><small>${T('t_heat_note')}</small></header><div id="chH" style="overflow:auto"></div></section>
  </div>`));
  const rows = A.outcomeTable(recs, (r) => Object.keys(r.th)).filter((t) => st.grp === 'all' || theme(t.key).g === st.grp).sort((a, b) => b.n - a.n);
  C.hbars($('#chT'), { rows: rows.map((t) => ({ key: t.key, label: tl(t.key), n: t.n, parts: parts(t.by), note: `${f.n(t.n)} · ${f.pct(t.win / t.n)}` })), onClick: (k) => setFilter('th', k) });
  $('#segG').onclick = (e) => { const b = e.target.closest('button'); if (b) { st.grp = b.dataset.g; render(); } };
  const tpm = A.outcomeTable(recs, (r) => r.tpm).sort((a, b) => b.n - a.n);
  C.hbars($('#chM'), { rows: tpm.map((t) => ({ key: t.key, label: t.key, n: t.n, parts: parts(t.by), note: `${f.n(t.n)} · ${f.pct(t.win / t.n)}` })) });
  const taxes = [...A.countBy(recs, (r) => r.tax)].sort((a, b) => b[1] - a[1]).slice(0, 7).map(([k]) => k);
  const cellMap = new Map(); for (const r of recs) for (const t of Object.keys(r.th)) { const k = `${t}|${r.tax}`; const c = cellMap.get(k) || cellMap.set(k, { n: 0, k: 0 }).get(k); c.n++; if (DJP_WIN.has(r.out)) c.k++; }
  C.heat($('#chH'), { rows: rows.slice(0, 14).map((t) => ({ key: t.key, label: tl(t.key) })), cols: taxes.map((t) => ({ key: t, label: t })), cell: (r, c) => { const v = cellMap.get(`${r.key}|${c.key}`); return v && v.n >= 5 ? { ...v, p: v.k / v.n } : null; }, onClick: (r, c) => { st.f.th = [r.key]; st.f.tax = [c.key]; cache = null; go('putusan'); } });
}

function peta(view, { idx }) {
  const m = st.model; const show = new Set(idx);
  view.replaceChildren(html(`<div class="grid"><section class="card glass c8"><header><h2>${T('p_h')}</h2></header><canvas id="map" aria-label="${T('p_h')}"></canvas><p class="note" style="margin-top:8px">${T('p_note')}</p></section>
    <section class="card glass c4" style="--d:80ms"><header><h2>${T('cluster')}</h2></header><div id="chC"></div></section></div>`));
  C.scatter($('#map'), { xy: m.xy, n: st.recs.length, color: (i) => PALETTE[m.assign[i] % PALETTE.length], dim: (i) => !show.has(i), onHover: (i) => { const r = st.recs[i]; return `<b>${esc(putNo(r))}</b><br>${esc(r.tax || '')} · ${T(`o_${r.out}`)}<br>${Object.keys(r.th).slice(0, 3).map(tl).join(', ')}`; }, onClick: openRuling });
  const cl = m.clusters.map((c) => { const rs = idx.filter((i) => m.assign[i] === c.c).map((i) => st.recs[i]); const t = A.outcomeTable(rs, () => 1)[0]; return { c, n: rs.length, by: t?.by, win: t?.win || 0 }; }).filter((c) => c.n).sort((a, b) => b.n - a.n);
  const wrap = document.createElement('div'); wrap.className = 'hbars';
  cl.forEach(({ c, n, win }) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'hbar'; b.style.gridTemplateColumns = '1fr auto'; b.innerHTML = `<span><span class="dot" style="background:${PALETTE[c.c % PALETTE.length]}"></span>${esc(c.top.slice(0, 4).join(', '))}</span><span class="hv" style="width:auto">${F().n(n)} · ${F().pct(win / n)}</span>`; b.onclick = () => setFilter('cl', c.c); wrap.append(b); });
  $('#chC').replaceChildren(wrap);
}

function inferensi(view, { recs }) {
  const f = F(); const lg = A.logistic(recs); const uni = A.themeOdds(recs).sort((a, b) => a.or - b.or); const tr = A.termTrends(recs, st.model);
  const tipOf = (r, n, rate) => `<b>${tl(r.id)}</b><br>${T('or')} ${r.or.toFixed(2)} (${r.lo.toFixed(2)}–${r.hi.toFixed(2)})<br>p = ${f.p(r.p)}${n ? `<br>${f.n(n)} ${T('l_n')}, ${f.pct(rate)} ${T('rate').toLowerCase()}` : ''}`;
  view.replaceChildren(html(`<div class="grid">
    <section class="card glass c8"><header><h2>${T('i_h')}</h2></header><div id="chF"></div><p class="note">${T('i_note')}</p>
      ${lg ? `<p class="note">${T('i_model')}: ${f.pct(lg.acc, 1)} (${T('i_base')} ${f.pct(lg.base, 1)}). ${T('i_caveat')}</p>` : `<p class="note">${T('i_caveat')}</p>`}
      <details><summary>${T('i_uni')}</summary><table class="mini"><thead><tr><th>${T('theme')}</th><th>${T('l_n')}</th><th>${T('rate')}</th><th>${T('or')}</th><th>95%</th><th>${T('pval')}</th></tr></thead><tbody>${uni.map((u) => `<tr><th scope="row">${tl(u.id)}</th><td>${f.n(u.n)}</td><td>${f.pct(u.rate, 1)}</td><td>${u.or.toFixed(2)}</td><td>${u.lo.toFixed(2)}–${u.hi.toFixed(2)}</td><td>${f.p(u.p)}</td></tr>`).join('')}</tbody></table></details></section>
    <section class="card glass c4" style="--d:80ms"><header><h2>${T('i_up')}</h2><small>${tr.mid ? `${tr.yrs[0]}–${tr.mid - 1} → ${tr.mid}–${tr.yrs[tr.yrs.length - 1]}` : ''}</small></header><div class="terms">${tr.up.map((t) => `<span>${esc(t.t)}<em>+${Math.round(t.d * 100)}</em></span>`).join('') || `<small>${T('d_none')}</small>`}</div>
      <header style="margin-top:18px"><h2>${T('i_down')}</h2></header><div class="terms down">${tr.down.map((t) => `<span>${esc(t.t)}<em>${Math.round(t.d * 100)}</em></span>`).join('') || `<small>${T('d_none')}</small>`}</div>
      <p class="note" style="margin-top:12px">${st.lang === 'en' ? 'Change in the share of rulings where the term is among the 40 most frequent, in percentage points.' : 'Perubahan porsi putusan yang memuat istilah itu di antara 40 istilah tersering, dalam poin persentase.'}</p></section></div>`));
  const src = lg ? lg.coef : uni; const meta = new Map(uni.map((u) => [u.id, u]));
  if (src.length) C.forest($('#chF'), { rows: [...src].sort((a, b) => a.or - b.or).map((r) => ({ key: r.id, label: tl(r.id), ...r, tip: tipOf(r, meta.get(r.id)?.n, meta.get(r.id)?.rate) })), onClick: (k) => setFilter('th', k) });
  else $('#chF').innerHTML = `<p class="note">${st.lang === 'en' ? 'Too few rulings in this filter to estimate.' : 'Putusan dalam filter ini terlalu sedikit untuk ditaksir.'}</p>`;
}

function regulasi(view, { recs }) {
  const f = F(); const en = st.lang === 'en';
  const cited = A.outcomeTable(recs, (r) => Object.keys(r.regs)).sort((a, b) => b.n - a.n).slice(0, 16);
  view.replaceChildren(html(`<div class="grid"><section class="card glass c6"><header><h2>${T('r_cited')}</h2></header><div id="chR"></div>${legend(OUTCOMES.filter((o) => recs.some((r) => r.out === o)))}</section>
    <section class="card glass c6 reg" style="--d:80ms"><header><h2>${T('r_dev')}</h2><small>${T('r_checked')} ${esc(st.regs.diperiksa || '')}</small></header>
    ${st.regs.butir.map((b) => { const n = recs.filter((r) => b.tema.some((t) => t in r.th)).length; const k = (b.kutip || []).map((c) => [c, recs.filter((r) => c in r.regs).length]).filter((x) => x[1]); return `<article><h2>${esc(en ? b.title : b.judul)}</h2><p><span class="tag">${esc(en ? b.status_en : b.status)}</span> <small>${esc(b.tanggal)}</small></p><p>${esc(en ? b.summary : b.ringkas)}</p><p class="note">${f.n(n)} ${T('r_rel')}${k.length ? ` · ${k.map(([c, v]) => `<button type="button" class="linkish" data-reg="${esc(c)}">${esc(c)}</button> ${f.n(v)}`).join(', ')}` : ''}</p><p class="note">${T('r_src')}: ${b.sumber.map(([s, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(s)}</a>`).join(' · ')}</p></article>`; }).join('')}
    <p class="note">${esc(en ? 'Summaries are compiled from open sources. Check the official text before relying on them.' : st.regs.catatan || '')}</p></section></div>`));
  C.hbars($('#chR'), { rows: cited.map((t) => ({ key: t.key, label: t.key, n: t.n, parts: parts(t.by) })), onClick: (k) => setFilter('reg', k) });
  view.querySelectorAll('[data-reg]').forEach((b) => { b.onclick = () => setFilter('reg', b.dataset.reg); });
}

function putusan(view, { idx }) {
  const f = F(); const per = 40; const pages = Math.max(1, Math.ceil(idx.length / per)); st.page = Math.min(st.page, pages - 1);
  const slice = idx.slice(st.page * per, st.page * per + per);
  view.replaceChildren(html(`<section class="card glass"><header><h2>${f.n(idx.length)} ${T('l_n')}</h2></header>
    ${idx.length ? `<div style="overflow:auto;margin-top:10px"><table class="tbl"><thead><tr><th>${T('l_no')}</th><th>${T('year')}</th><th>${T('tax')}</th><th>${T('l_wp')}</th><th>${T('outcome')}</th><th>${T('theme')}</th></tr></thead><tbody>${slice.map((i) => { const r = st.recs[i]; return `<tr tabindex="0" data-i="${i}"><td class="num">${esc(putNo(r))}</td><td class="num">${r.yr ?? ''}</td><td>${esc(r.tax ?? '')}</td><td>${esc(r.wp ?? '')}</td><td><span class="dot" style="background:${OUT_COLOR[r.out]}"></span>${T(`o_${r.out}`)}</td><td>${Object.keys(r.th).slice(0, 3).map((t) => `<span class="tag">${tl(t)}</span>`).join(' ')}</td></tr>`; }).join('')}</tbody></table></div>
    <div class="pager"><span>${st.page + 1} / ${pages}</span><button type="button" class="pill ghost sm" id="pv" ${st.page ? '' : 'disabled'}>${T('prev')}</button><button type="button" class="pill ghost sm" id="nx" ${st.page < pages - 1 ? '' : 'disabled'}>${T('next')}</button></div>` : `<p class="note" style="margin-top:14px">${T('l_empty')}</p>`}</section>`));
    view.querySelectorAll('tr[data-i]').forEach((tr) => { const o = () => openRuling(+tr.dataset.i); tr.onclick = o; tr.onkeydown = (e) => { if (e.key === 'Enter') o(); }; });
  if ($('#pv')) { $('#pv').onclick = () => { st.page--; render(); }; $('#nx').onclick = () => { st.page++; render(); }; }
}

// ---------- drawer ----------
let lastFocus = null;
function openRuling(i) {
  const r = st.recs[i]; const f = F(); const d = $('#drawer'); lastFocus = lastFocus || document.activeElement;
  const sim = A.similar(st.model, i);
  d.replaceChildren(html(`<button type="button" class="pill ghost sm x" id="dx">${T('close')}</button><h2>${esc(putNo(r))}</h2><p class="note">${esc(r.wp ?? '')}</p>
    <p><span class="dot" style="background:${OUT_COLOR[r.out]}"></span><b>${T(`o_${r.out}`)}</b> · ${esc(r.tax ?? T('unknown'))} · ${r.yr ?? ''}</p>
    <div class="facts"><div><small>${T('d_maj')}</small>${esc(r.maj ?? '–')}</div><div><small>${T('d_ty')}</small>${r.ty ?? '–'}</div><div><small>${T('d_val')}</small>${f.rp(r.val)}</div><div><small>${T('theme')}</small>${Object.keys(r.th).map((t) => `<span class="tag">${tl(t)}</span>`).join(' ') || '–'}</div></div>
    <section><h3>${T('d_amar')}</h3><div class="amar">${esc(r.amar) || T('d_none')}</div></section>
    ${r.pas.length ? `<section><h3>${T('d_pas')}</h3>${r.pas.slice(-3).map((p) => `<p class="pas">${esc(p)}</p>`).join('')}${r.pas.length > 3 ? `<details><summary>${T('more')}</summary>${r.pas.slice(0, -3).map((p) => `<p class="pas">${esc(p)}</p>`).join('')}</details>` : ''}</section>` : ''}
    <details><summary>${T('d_pokok')} · ${T('d_regs')} · ${T('d_sim')}</summary>
      ${r.pokok ? `<section><h3>${T('d_pokok')}</h3><p class="pas">${esc(r.pokok)}…</p></section>` : ''}
      <section><h3>${T('d_regs')}</h3><p>${Object.entries(r.regs).map(([k, n]) => `<span class="tag">${esc(k)} ×${n}</span>`).join(' ') || T('d_none')}</p></section>
      <section><h3>${T('d_sim')}</h3>${sim.map(([s, n]) => `<p><button type="button" class="linkish" data-sim="${n}">${esc(putNo(st.recs[n]))}</button> <span class="tag">${T(`o_${st.recs[n].out}`)}</span> <small>${f.pct(s)}</small></p>`).join('') || T('d_none')}</section></details>
    <section><button type="button" class="pill ghost" id="dfull">${T('d_full')}</button><div id="dtext"></div></section>`));
  d.hidden = false; $('#dx').focus();
  $('#dx').onclick = closeDrawer;
  d.querySelectorAll('[data-sim]').forEach((b) => { b.onclick = () => openRuling(+b.dataset.sim); });
  $('#dfull').onclick = async () => {
    const file = st.files.get(r.f); const host = $('#dtext');
    if (!file) { host.innerHTML = `<p class="note" style="margin-top:8px">${T('d_need')}</p>`; return; }
    const raw = await file.text(); const cut = raw.search(/^#*\s*FULL TEXT\s*$/im);
    const pre = document.createElement('div'); pre.className = 'full'; pre.style.marginTop = '10px'; pre.textContent = despace(cut >= 0 ? raw.slice(cut) : raw); host.replaceChildren(pre);
  };
}
function closeDrawer() { $('#drawer').hidden = true; lastFocus?.focus?.(); lastFocus = null; }

// ---------- chat ----------
function say(cls, h) { const m = document.createElement('div'); m.className = `msg ${cls}`; m.innerHTML = h; $('#chatLog').append(m); m.scrollIntoView({ block: 'end' }); return m; }
function ask(q) {
  if (!q.trim()) return; say('u', esc(q)); $('#chatIn').value = '';
  const a = st.chat(q); const m = say('a', a.html);
  m.querySelectorAll('[data-open]').forEach((b) => { b.onclick = () => openRuling(+b.dataset.open); });
  m.querySelectorAll('[data-filter]').forEach((b) => { b.onclick = () => { const o = JSON.parse(b.dataset.filter); st.f = { yr: o.yr || [], tax: o.tax || [], th: o.th || [], out: [], reg: [], cl: [] }; st.q = ''; cache = null; go('putusan'); }; });
}

// ---------- boot ----------
$('#btnFolder').onclick = pickFolder;
$('#dirInput').onchange = (e) => ingest([...e.target.files]);
$('#btnLang').onclick = () => { st.lang = st.lang === 'id' ? 'en' : 'id'; localStorage.setItem('lang', st.lang); chrome(); render(); };
$('#btnWipe').onclick = async () => { await DB.wipe(); st.recs = []; st.files = new Map(); st.demo = false; st.dir = null; $('#chatLog').replaceChildren(); $('#chat').hidden = true; chrome(); render(); scrollTo(0, 0); };
$('#btnExport').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ v: 1, recs: st.recs })], { type: 'application/json' })); a.download = '_indeks_putusan.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
$('#gsearch').onsubmit = (e) => { e.preventDefault(); st.q = $('#gq').value; cache = null; st.page = 0; go('putusan'); };
$('#chatToggle').onclick = () => { const c = $('#chat'); c.hidden = !c.hidden; if (!c.hidden) { if (!$('#chatLog').children.length) say('a', T('chat_hello')); $('#chatIn').focus(); } };
$('#chatForm').onsubmit = (e) => { e.preventDefault(); ask($('#chatIn').value); };
addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (!$('#drawer').hidden) closeDrawer(); else $('#chat').hidden = true; } });
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (st.view === 'peta' && st.recs.length) render(); }, 200); });

(async () => {
  chrome(); render();
  try { const [docs, dir] = await Promise.all([DB.allDocs(), DB.kvGet('dir')]); st.dir = dir || null; if (docs.length) { st.recs = docs; rebuild(); chrome(); render(); } } catch { /* penyimpanan lokal tidak tersedia */ }
})();
