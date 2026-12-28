import { THEMES, GROUPS, OUTCOMES, DJP_WIN, despace, extract, INDEX_VERSION } from './extract.js';
import { REASONS } from './enrich.js';
import { demoFiles } from './demo.js';
import REGS from '../data/regulasi.json';
import * as A from './analytics.js';
import * as C from './charts.js';
import * as DB from './store.js';
import { STR, OUT_COLOR, fmt, VIEWS } from './i18n.js';
import { makeChat } from './chat.js';
import { GLOSS, gl } from './gloss.js';
import { regTitle } from './regtitles.js';
import { parseDoc } from './reader.js';
import { vals, match } from './dims.js';
import { detectEngines, aiAnswer } from './ai.js';
import * as I from './insight.js';

const $ = (q, el = document) => el.querySelector(q);
const $$ = (q, el = document) => [...el.querySelectorAll(q)];
const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const PALETTE = ['#ffd24a', '#7fb2ff', '#5fe0c9', '#ff8e8a', '#c9b6ff', '#9fe37a', '#ffb86b', '#8ad8ff', '#f5a3d0', '#e6e98a', '#b3c0ff', '#7df0b0'];
const TAXCOL = ['#7fb2ff', '#ffd24a', '#5fe0c9', '#ff8e8a', '#c9b6ff', '#9fe37a', '#ffb86b'];
const ICON = { temuan: '<path d="M12 3l2.600 5.600 6.100.700-4.500 4.200 1.200 6-5.400-3-5.400 3 1.200-6L3.300 9.300l6.100-.700z"/>', memo: '<path d="M6 3h9l4 4v14H6zM9 9h6M9 13h7M9 17h4"/>', ringkasan: '<path d="M4 4h7v7H4zM13 4h7v4h-7zM13 11h7v9h-7zM4 14h7v6H4z"/>', tema: '<path d="M12 3l9 5-9 5-9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5"/>', grup: '<path d="M4 20V9l8-5 8 5v11M9 20v-6h6v6M2 20h20"/>', majelis: '<path d="M12 3v18M5 7h14M5 7l-3 7a3.500 3.500 0 006 0zM19 7l-3 7a3.500 3.500 0 006 0zM8 21h8"/>', peta: '<path d="M4 4v16h16"/><circle cx="9" cy="14" r="1.4"/><circle cx="13" cy="9" r="1.4"/><circle cx="17" cy="12" r="1.4"/><circle cx="18" cy="6" r="1.4"/>', inferensi: '<path d="M4 18l5-6 4 3 7-9M15 6h5v5"/>', regulasi: '<path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3zM5 17a3 3 0 013-3h11"/>', putusan: '<path d="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6"/>', glosarium: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 114 2c-1 .700-1.500 1.200-1.500 2.500M12 17.500v.100"/>' };
const st = { lang: localStorage.getItem('lang') || 'id', view: 'ringkasan', recs: [], f: {}, q: '', page: 0, grp: 'all', mapMode: 'cl', sim: { tax: null, th: [] }, demo: false, files: new Map(), regs: REGS, dir: null, busy: false, dark: localStorage.getItem('dark') === '1', engines: [], engine: localStorage.getItem('engine') || 'rule' };
const T = (k) => STR[st.lang][k] ?? k;
const F = () => fmt(st.lang);
const theme = (id) => THEMES.find((t) => t.id === id);
const tl = (id) => { const t = theme(id); return t ? (st.lang === 'en' ? t.len : t.lid) : id; };
const rl = (id) => { const x = REASONS.find((r) => r.id === id); return x ? (st.lang === 'en' ? x.len : x.lid) : id; };
const html = (h) => { const d = document.createElement('template'); d.innerHTML = h.trim(); return d.content; };
const putNo = (r) => (r.no ? `PUT-${r.no}.${r.kode}/${r.yreg}/PP${r.maj ? `/M.${r.maj}` : ''}` : r.f);
const g = (key, text) => `<span class="g" tabindex="0" data-g="${key}">${esc(text ?? gl(key, st.lang)?.t ?? key)}</span>`;
const lab = (k, v) => (k === 'th' ? tl(v) : k === 'out' ? T(`o_${v}`) : k === 'rs' ? rl(v) : k === 'gk' ? `Grup ${v}` : k === 'cl' ? (st.clName?.[v] || `#${v + 1}`) : String(v));
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function toast(msg) { const t = document.createElement('div'); t.className = 'toast glass'; t.textContent = msg; t.setAttribute('role', 'status'); document.body.append(t); setTimeout(() => t.remove(), 4200); }

// ---------- data ----------
let cache = null;
function filtered() {
  if (cache) return cache;
  let idx = st.recs.map((_, i) => i);
  if (st.q.trim()) { const hit = new Map(st.search(st.q, 5000)); const ql = st.q.toLowerCase(); idx = idx.filter((i) => hit.has(i) || (st.recs[i].wp || '').toLowerCase().includes(ql) || (st.recs[i].no || '').includes(ql)).sort((a, b) => (hit.get(b) || 0) - (hit.get(a) || 0)); }
  const { cl, ...f } = st.f;
  idx = idx.filter((i) => match(st.recs[i], f) && (!cl?.length || cl.includes(st.model.assign[i])));
  cache = { idx, recs: idx.map((i) => st.recs[i]) };
  return cache;
}
function setFilter(kind, val) { const a = (st.f[kind] ||= []); const i = a.indexOf(val); if (i >= 0) a.splice(i, 1); else a.push(val); if (!a.length) delete st.f[kind]; cache = null; st.page = 0; render(); }
function resetFilters(f = {}) { st.f = f; st.q = ''; cache = null; st.page = 0; }
function rebuild() {
  const vote = new Map();
  for (const r of st.recs) if (r.taxsure && r.kode) { const m = vote.get(r.kode) || vote.set(r.kode, new Map()).get(r.kode); m.set(r.tax, (m.get(r.tax) || 0) + 1); }
  for (const r of st.recs) if (!r.taxsure && vote.has(r.kode)) r.tax = [...vote.get(r.kode)].sort((a, b) => b[1] - a[1])[0][0];
  st.recs.sort((a, b) => (b.yr || 0) - (a.yr || 0) || a.f.localeCompare(b.f));
  st.merged = A.canonNames(st.recs); if (st.merged && !st.demo) DB.putDocs(st.recs).catch(() => {});
  A.assignGroups(st.recs);
  st.model = A.buildModel(st.recs); st.search = A.buildSearch(st.recs);
  st.byWp = new Map(); st.recs.forEach((r, i) => { const k = r.npwp || r.wp; if (k) (st.byWp.get(k) || st.byWp.set(k, []).get(k)).push(i); });
  // Nama kelompok: tema yang paling khas (lift tertinggi) di tiap kelompok.
  const overall = A.countBy(st.recs, (r) => Object.keys(r.th)); st.clName = {};
  for (const c of st.model.clusters) { const rs = st.recs.filter((_, i) => st.model.assign[i] === c.c); const cnt = A.countBy(rs, (r) => Object.keys(r.th)); const best = [...cnt].filter(([, n]) => n >= rs.length * 0.3).map(([k, n]) => [k, (n / rs.length) / (overall.get(k) / st.recs.length)]).sort((a, b) => b[1] - a[1])[0]; c.theme = best?.[0]; }
  const used = new Map(); for (const c of st.model.clusters) { const base = c.theme ? theme(c.theme) : null; const k = c.theme || c.top[0]; used.set(k, (used.get(k) || 0) + 1); c.dup = used.get(k); c.baseT = base; }
  st.chat = makeChat({ recs: st.recs, search: st.search, regs: st.regs });
  cache = null;
}
const clName = (c) => { const n = c.baseT ? (st.lang === 'en' ? c.baseT.len : c.baseT.lid) : c.top.slice(0, 2).join(', '); return c.dup > 1 ? `${n} (${c.top.find((t) => !n.toLowerCase().includes(t)) || c.dup})` : n; };

async function listDir(dir, onCount, depth = 0, out = []) {
  for await (const [name, h] of dir.entries()) {
    if (h.kind === 'file' && (/\.md$/i.test(name) || name === '_indeks_putusan.json')) { out.push(await h.getFile()); if (out.length % 50 === 0) onCount(out.length); }
    else if (h.kind === 'directory' && depth < 1 && !name.startsWith('.')) await listDir(h, onCount, depth + 1, out);
  }
  return out;
}
const workView = (title) => { const step = title === T('listing') ? 1 : 2; $('#view').replaceChildren(html(`<section class="work glass"><div class="loader" aria-hidden="true"><span></span><span></span><span></span><i></i></div><h1 id="pgh">${title}</h1><div class="prog"><i id="pg"${step === 1 ? ' class="indet"' : ''}></i></div><p id="pgt" aria-live="polite"></p><ol class="steps" data-s="${step}"><li>${T('listing')}</li><li>${T('indexing')}</li><li>${T('building')}</li></ol></section>`)); };
async function pickFolder() {
  if (st.busy) { toast(T('busy')); return; }
  if (!window.showDirectoryPicker) { $('#dirInput').click(); return; }
  try {
    let dir = st.dir;
    if (!dir || (await dir.requestPermission({ mode: 'read' })) !== 'granted') dir = await window.showDirectoryPicker({ id: 'putusan', mode: 'read' });
    st.dir = dir; DB.kvSet('dir', dir).catch(() => {});
    st.busy = true; document.body.classList.remove('empty'); workView(T('listing'));
    const files = await listDir(dir, (n) => { $('#pgt').textContent = F().n(n); });
    st.busy = false; await ingest(files);
  } catch (e) { st.busy = false; if (e.name !== 'AbortError') toast(String(e.message || e)); chrome(); render(); }
}
async function ingest(all, demo = false) {
  if (st.busy) { toast(T('busy')); return; }
  const idxFile = all.find((f) => f.name === '_indeks_putusan.json');
  const files = all.filter((f) => /\.md$/i.test(f.name) && !f.name.startsWith('_'));
  if (!files.length) { toast(T('no_md')); chrome(); render(); return; }
  st.busy = true;
  try {
    if (st.demo !== demo) st.recs = [];
    st.demo = demo; st.files = new Map(files.map((f) => [f.name, f]));
    const have = new Map(st.recs.map((r) => [r.f, r]));
    if (idxFile && !demo) { try { const j = JSON.parse(await idxFile.text()); for (const r of j.recs) if (!have.has(r.f)) have.set(r.f, r); } catch { /* indeks bersama rusak: abaikan */ } }
    const sig = (f) => `${INDEX_VERSION}|${f.size}`;
    const todo = files.filter((f) => have.get(f.name)?.sig !== sig(f)); const todoNames = new Set(todo.map((f) => f.name));
    const names = new Set(files.map((f) => f.name)); const gone = [...have.keys()].filter((n) => !names.has(n));
    const keep = [...have.values()].filter((r) => names.has(r.f) && !todoNames.has(r.f));
    const fresh = [];
    if (todo.length) {
      document.body.classList.remove('empty'); workView(T('indexing')); const t0 = performance.now(); let shown = 0;
      const tick = () => { const n = fresh.length; if (n < shown) return; shown = n; $('#pg').style.width = `${n / todo.length * 100}%`; const left = (performance.now() - t0) / Math.max(n, 1) * (todo.length - n) / 1000; $('#pgt').textContent = `${F().n(n)} ${T('of')} ${F().n(todo.length)}${n > 20 && left > 5 ? `, ${T('left')} ${left > 90 ? `${Math.round(left / 60)} ${T('min')}` : `${Math.round(left)} ${T('sec')}`}` : ''}`; };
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
        const done = new Set(fresh.map((r) => r.f));
        for (const file of todo) { if (done.has(file.name)) continue; fresh.push(extract(file.name, await file.text(), sig(file))); if (fresh.length % 4 === 0) { tick(); await new Promise((r) => setTimeout(r)); } }
      }
    }
    st.recs = [...keep, ...fresh];
    if (!demo) { await DB.putDocs(fresh); if (gone.length) await DB.delDocs(gone); }
    if ($('#pgh')) { $('#pgh').textContent = T('building'); $('.steps')?.setAttribute('data-s', '3'); $('#pgt').textContent = ''; await new Promise((r) => setTimeout(r, 80)); }
    rebuild(); resetFilters();
    if (!demo && (todo.length || gone.length)) toast(`${T('updated')}: ${F().n(todo.length)} ${T('added')}, ${F().n(gone.length)} ${T('removed')}`);
  } finally { st.busy = false; chrome(); render(); }
}

// ---------- kerangka ----------
function chrome() {
  document.documentElement.lang = st.lang; document.body.classList.toggle('dark', st.dark); OUT_COLOR.tolak = st.dark ? '#8f9bff' : '#2b2f7e'; $('#btnTheme').textContent = T(st.dark ? 'theme_l' : 'theme_d');
  $$('[data-t]').forEach((el) => { el.textContent = T(el.dataset.t); });
  const has = st.recs.length > 0;
  document.body.classList.toggle('empty', !has && !st.busy);
  $('#nav').replaceChildren(...VIEWS.map((v) => { const b = document.createElement('button'); b.type = 'button'; b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[v]}</svg><span>${T(`nav_${v}`)}</span>`; b.setAttribute('aria-label', T(`nav_${v}`)); if (st.view === v) b.setAttribute('aria-current', 'page'); b.onclick = () => go(v); return b; }));
  $('#pageTitle').textContent = T(`nav_${st.view}`); $('#pageSub').textContent = T(`sub_${st.view}`);
  $('#btnFolder').textContent = st.demo || !has ? T('pick') : st.files.size ? T('refresh') : T('reconnect');
  $('#btnExport').hidden = !has || st.demo; $('#btnWipe').hidden = !has; $('#btnCmd').hidden = !has; $('#demoBadge').hidden = !st.demo; $('#chatToggle').hidden = !has;
  $('#chatIn').placeholder = T('chat_ph'); $('#gq').placeholder = T('l_search'); $('#gq').value = st.q;
  $('#chatSug').replaceChildren(...['s1', 's2', 's3', 's4', 's5'].map((k) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = T(k); b.onclick = () => ask(T(k)); return b; }));
  const eng = $('#engine'); eng.hidden = !st.engines.length; if (st.engines.length) { eng.innerHTML = `<option value="rule">${T('e_rule')}</option>${st.engines.map((e) => `<option value="${esc(e.id)}">${e.id === 'browser' ? T('e_browser') : esc(e.id.replace('ollama:', 'Ollama · '))}</option>`).join('')}`; eng.value = st.engines.some((e) => e.id === st.engine) ? st.engine : 'rule'; }
}
function go(v) { st.view = v; const run = () => { chrome(); render(); $('#view').firstElementChild?.classList.add('view-in'); scrollTo(0, 0); }; if (document.startViewTransition && !still()) document.startViewTransition(run); else run(); }
function chips() {
  const host = $('#filters'); const items = [];
  const add = (name, label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.innerHTML = `<b>${esc(name)}</b>${esc(label)}<i aria-hidden="true">×</i>`; b.onclick = fn; items.push(b); };
  for (const [k, vs] of Object.entries(st.f)) for (const v of [...vs]) add(T(`k_${k}`), lab(k, v), () => setFilter(k, v));
  if (st.q.trim()) add(T('k_q'), st.q, () => { st.q = ''; cache = null; chrome(); render(); });
  if (items.length) { const c = document.createElement('button'); c.type = 'button'; c.className = 'pill ghost sm'; c.textContent = T('clear'); c.onclick = () => { resetFilters(); chrome(); render(); }; items.push(c); const n = document.createElement('small'); n.textContent = `${F().n(filtered().recs.length)} ${T('l_n')}`; items.push(n); }
  host.replaceChildren(...items); host.hidden = !items.length || !st.recs.length;
}
const legend = (keys) => `<div class="legend">${keys.map((o) => `<button type="button" data-out="${o}"><i style="background:${OUT_COLOR[o]}"></i>${T(`o_${o}`)}</button>`).join('')}</div>`;
const parts = (by) => OUTCOMES.map((o) => ({ color: OUT_COLOR[o], v: by[o], label: T(`o_${o}`) }));
const present = (recs) => OUTCOMES.filter((o) => recs.some((r) => r.out === o));
function countUp(el, to, f) { if (still()) { el.textContent = f(to); return; } const t0 = performance.now(); const step = (now) => { const k = Math.min(1, (now - t0) / 700); el.textContent = f(to * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }
// Batang porsi dengan selang kepercayaan dan garis acuan rata-rata.
const ciBar = (k, n, ref) => { const ci = A.wilson(k, n); return `<span class="cib" aria-hidden="true"><i style="width:${k / n * 100}%"></i><u style="left:${ci[0] * 100}%;width:${(ci[1] - ci[0]) * 100}%"></u>${ref != null ? `<b style="left:${ref * 100}%"></b>` : ''}</span>`; };
function rankTable(host, rows, { kind, nameHead, refP, extra = [], limit = 14, labelFn }) {
  const f = F(); const refN = st.recs.length; const refK = Math.round(refP * refN);
  host.innerHTML = rows.length ? `<div class="scroll"><table class="tbl rank"><thead><tr><th>${esc(nameHead)}</th><th>${T('l_n')}</th><th>${g('dipertahankan', T('rate'))}</th><th class="w-bar">${g('ci', '95%')}</th>${extra.map((e) => `<th>${e.head}</th>`).join('')}</tr></thead><tbody>${rows.slice(0, limit).map((x) => { const t = A.twoProp({ k: x.win, n: x.n }, { k: refK - x.win, n: Math.max(1, refN - x.n) }); const flag = x.n >= 8 && t.p < 0.05 ? (t.diff > 0 ? '<span class="fup" title="p < 0,05">▲</span>' : '<span class="fdn" title="p < 0,05">▼</span>') : ''; return `<tr tabindex="0" data-k="${esc(x.key)}"><td>${esc(labelFn ? labelFn(x.key) : lab(kind, x.key))}</td><td class="num">${f.n(x.n)}</td><td class="num">${f.pct(x.win / x.n)} ${flag}</td><td class="w-bar">${ciBar(x.win, x.n, refP)}</td>${extra.map((e) => `<td class="${e.cls || ''}">${e.cell(x)}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div>` : `<p class="note">${T('l_empty')}</p>`;
  $$('tr[data-k]', host).forEach((tr) => { const v = rows.find((x) => String(x.key) === tr.dataset.k)?.key; const o = () => setFilter(kind, v); tr.onclick = o; tr.onkeydown = (e) => { if (e.key === 'Enter') o(); }; });
}

// ---------- tampilan ----------
function render() {
  const view = $('#view'); view.onpointermove = null;
  chips();
  if (st.busy) return;
  if (!st.recs.length) return landing(view);
  ({ ringkasan, temuan, tema, grup, majelis, peta, inferensi, regulasi, putusan, memo, glosarium })[st.view](view, filtered());
  $$('[data-out]', view).forEach((b) => { b.onclick = () => setFilter('out', b.dataset.out); });
  annotate(view);
}
function landing(view) {
  const li = (d, k) => `<li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg><div><b>${T(`${k}_h`)}</b><span>${T(`${k}_p`)}</span></div></li>`;
  const cols = [[30, 22, 18], [44, 26, 22], [40, 34, 30], [58, 30, 36], [66, 40, 34], [84, 44, 46]];
  view.replaceChildren(html(`<section class="hero"><div><h1>${T('intro_h')}</h1><p>${T('intro_p')}</p>
    <div class="acts"><button type="button" class="pill" id="hPick">${T('pick')}</button><button type="button" class="pill ghost" id="hDemo">${T('demo')}</button></div></div>
    <div class="stage" id="stage">
      <div class="float glass a"><div><h2><span class="ico g"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg></span>${T('fa')}</h2>
        <div class="mini-cols" aria-hidden="true">${cols.map((c, i) => `<i style="animation-delay:${i * 90}ms">${c.map((h, j) => `<u style="height:${Math.round(h * 0.62)}px;background:${[OUT_COLOR.tolak, '#f5b301', '#e5484d'][j]}"></u>`).join('')}</i>`).join('')}</div>
        <ul>${li('M4 18l5-6 4 3 7-9', 'f1')}${li('M12 3l9 5-9 5-9-5zM3 13l9 5 9-5', 'f2')}${li('M5 12h14M12 5v14', 'f3')}</ul></div></div>
      <div class="float glass b"><div><h2><span class="ico y"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6zM9 12l2 2 4-4"/></svg></span>${T('fb')}</h2>
        <ul>${li('M4 7h6l2 2h8v10H4z', 'g1')}${li('M4 5h16v11H4zM9 20h6M12 16v4', 'g2')}${li('M20 12a8 8 0 11-3-6.200M20 4v5h-5', 'g3')}</ul></div></div>
    </div></section>`));
  $('#hPick').onclick = pickFolder; $('#hDemo').onclick = () => ingest(demoFiles(), true);
  const stage = $('#stage'); if (!still()) view.onpointermove = (e) => { stage.style.setProperty('--mx', (e.clientX / innerWidth - 0.5).toFixed(3)); stage.style.setProperty('--my', (e.clientY / innerHeight - 0.5).toFixed(3)); };
}
function insights(recs) {
  const f = F(); const out = []; const en = st.lang === 'en';
  const odds = A.themeOdds(recs).filter((o) => o.p < 0.05).sort((a, b) => a.or - b.or);
  const top = A.outcomeTable(recs, (r) => Object.keys(r.th)).sort((a, b) => b.n - a.n)[0];
  if (top) out.push(en ? `<b>${tl(top.key)}</b> comes up in ${f.pct(top.n / recs.length)} of rulings, more than any other theme.` : `<b>${tl(top.key)}</b> muncul di ${f.pct(top.n / recs.length)} putusan, paling banyak dibanding tema lain.`);
  if (odds[0] && odds[0].or < 1) out.push(en ? `Assessments involving <b>${tl(odds[0].id)}</b> hold least often: ${f.pct(odds[0].rate)} of ${f.n(odds[0].n)} rulings.` : `Koreksi yang menyangkut <b>${tl(odds[0].id)}</b> paling jarang bertahan: hanya ${f.pct(odds[0].rate)} dari ${f.n(odds[0].n)} putusan.`);
  const hi = odds[odds.length - 1]; if (hi && hi.or > 1) out.push(en ? `Where <b>${tl(hi.id)}</b> is at issue, assessments hold most often: ${f.pct(hi.rate)} of ${f.n(hi.n)}.` : `Kalau sengketanya menyangkut <b>${tl(hi.id)}</b>, koreksi paling sering bertahan: ${f.pct(hi.rate)} dari ${f.n(hi.n)} putusan.`);
  const serial = [...A.countBy(recs, (r) => r.npwp || r.wp)].filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1])[0];
  if (serial) { const r = recs.find((x) => (x.npwp || x.wp) === serial[0]); out.push(en ? `<b>${esc(r.wp)}</b> alone accounts for ${f.n(serial[1])} rulings.` : `<b>${esc(r.wp)}</b> sendiri tercatat di ${f.n(serial[1])} putusan.`); }
  return out;
}
function ringkasan(view, { recs }) {
  const f = F(); const w = A.winRate(recs); const full = recs.filter((r) => r.out === 'kabul_seluruhnya').length; const med = A.median(recs.map((r) => r.val).filter(Boolean));
  const ins = insights(recs); const mix = A.countBy(recs, (r) => r.out); const pr = OUTCOMES.filter((o) => mix.get(o));
  const span = [...new Set(recs.map((r) => r.yr).filter(Boolean))].sort().filter((_, i, a) => i === 0 || i === a.length - 1).join('–');
  view.replaceChildren(html(`<div class="grid">
    <section class="card glass lead"><div><div class="big" id="k1"></div><p>${T('l_n')}${span ? `, ${span}` : ''}</p><div class="ribbon" id="rib" role="group" aria-label="${T('c_mix')}"></div>${legend(pr)}</div>
      <div class="stats">
        <div class="stat"><span class="v" id="k2"></span><span class="l">${g('dipertahankan', T('k_win'))}</span><small>${T('k_win_note')}. ${g('ci', T('ci'))}: ${f.pct(w.ci[0])}–${f.pct(w.ci[1])}.</small><div class="ci"><i style="width:${w.p * 100}%"></i><u style="left:${w.ci[0] * 100}%;width:${(w.ci[1] - w.ci[0]) * 100}%"></u></div></div>
        <div class="stat"><span class="v" id="k3"></span><span class="l">${T('k_lose')}</span><small>${f.n(full)} ${T('l_n')}</small></div>
        <div class="stat"><span class="v">${f.rp(med)}</span><span class="l">${g('median', 'Median')} ${g('nilai', T('d_val_short').toLowerCase())}</span><small>${T('d_val')}</small></div>
      </div></section>
    ${ins.length ? `<section class="card glass insight"><header><h2>${T('insight')}</h2></header><ul>${ins.map((x) => `<li>${x}</li>`).join('')}</ul></section>` : ''}
    ${moneyCard(recs)}
    <section class="card glass"><header><h2>${T('fl_h')}</h2></header><div id="chFlow" class="scroll"></div><p class="note mt">${T('fl_note')}</p></section>
    <section class="card glass c7"><header><h2>${T('c_year')}</h2><div class="seg" id="segY"><button type="button" aria-pressed="true" data-m="n">${T('count')}</button><button type="button" aria-pressed="false" data-m="p">${T('share')}</button></div></header><div id="chY"></div>
      <details><summary>${T('more')}</summary><div id="tblY" class="scroll"></div></details></section>
    <section class="card glass c5"><header><h2>${T('c_tax')}</h2></header><div id="chX"></div></section>
    <section class="card glass"><header><h2>${T('c_top')}</h2><button type="button" class="linkish" id="toTema">${T('nav_tema')}</button></header><div id="chT"></div></section>
    ${qualityCard(recs)}
  </div>`));
  countUp($('#k1'), recs.length, (v) => f.n(Math.round(v))); countUp($('#k2'), w.p, (v) => f.pct(v, 1)); countUp($('#k3'), recs.length ? full / recs.length : 0, (v) => f.pct(v, 1));
  $('#rib').replaceChildren(...pr.map((o) => { const b = document.createElement('button'); b.type = 'button'; b.style.flex = mix.get(o); b.style.background = OUT_COLOR[o]; b.setAttribute('aria-label', `${T(`o_${o}`)} ${f.pct(mix.get(o) / recs.length, 1)}`); C.bindTip(b, `<b>${T(`o_${o}`)}</b><br>${f.n(mix.get(o))} (${f.pct(mix.get(o) / recs.length, 1)})`); b.onclick = () => setFilter('out', o); return b; }));
  const yrs = A.outcomeTable(recs, (r) => r.yr ?? '?').sort((a, b) => String(a.key).localeCompare(String(b.key)));
  const drawY = (pct) => C.columns($('#chY'), { cats: yrs.map((y) => y.key), pct, series: OUTCOMES.map((o) => ({ label: T(`o_${o}`), color: OUT_COLOR[o], vals: yrs.map((y) => y.by[o]) })), onClick: (y) => y !== '?' && setFilter('yr', y), tipFn: (c, se, i) => `<b>${c}</b><br>${se.label}: ${f.n(se.vals[i])} (${f.pct(se.vals[i] / yrs[i].n)})` });
  drawY(false);
  $('#segY').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; $$('button', $('#segY')).forEach((x) => x.setAttribute('aria-pressed', x === b)); drawY(b.dataset.m === 'p'); };
  $('#tblY').innerHTML = `<table class="mini"><thead><tr><th>${T('k_yr')}</th><th>${T('l_n')}</th><th>${T('rate')}</th><th>95%</th>${pr.map((o) => `<th>${T(`o_${o}`)}</th>`).join('')}</tr></thead><tbody>${yrs.map((y) => { const ci = A.wilson(y.win, y.n); return `<tr><th scope="row">${y.key}</th><td>${f.n(y.n)}</td><td>${f.pct(y.win / y.n, 1)}</td><td>${f.pct(ci[0])}–${f.pct(ci[1])}</td>${pr.map((o) => `<td>${f.n(y.by[o])}</td>`).join('')}</tr>`; }).join('')}</tbody></table>`;
  const th = A.outcomeTable(recs, (r) => Object.keys(r.th)).sort((a, b) => b.n - a.n).slice(0, 10);
  C.hbars($('#chT'), { rows: th.map((t) => ({ key: t.key, label: tl(t.key), n: t.n, parts: parts(t.by), note: `${f.n(t.n)} · ${f.pct(t.win / t.n)}` })), onClick: (k) => setFilter('th', k) });
  const tx = A.outcomeTable(recs, (r) => r.tax ?? T('unknown')).sort((a, b) => b.n - a.n).slice(0, 8);
  C.hbars($('#chX'), { rows: tx.map((t) => ({ key: t.key, label: t.key, n: t.n, parts: parts(t.by), note: `${f.n(t.n)} · ${f.pct(t.win / t.n)}` })), onClick: (k) => k !== T('unknown') && setFilter('tax', k) });
  drawFlow($('#chFlow'), recs);
  $('#toTema').onclick = () => go('tema');
}
function tema(view, { recs }) {
  const f = F(); const groups = ['all', ...Object.keys(GROUPS)];
  view.replaceChildren(html(`<div class="grid top">
    <section class="card glass c7"><header><div class="seg" id="segG">${groups.map((x) => `<button type="button" data-g="${x}" aria-pressed="${st.grp === x}">${x === 'all' ? T('all') : GROUPS[x][st.lang]}</button>`).join('')}</div></header><div id="chT"></div>${legend(present(recs))}</section>
    <section class="card glass c5"><header><h2>${g('tp', T('t_tpm'))}</h2></header><div id="chM"></div><p class="note mt">${T('t_tpm_note')}</p></section>
    <section class="card glass"><header><h2>${T('t_heat')}</h2><small>${T('t_heat_note')}</small></header><div id="chH" class="scroll"></div></section>
  </div>`));
  const rows = A.outcomeTable(recs, (r) => Object.keys(r.th)).filter((t) => st.grp === 'all' || theme(t.key).g === st.grp).sort((a, b) => b.n - a.n);
  C.hbars($('#chT'), { rows: rows.map((t) => ({ key: t.key, label: tl(t.key), n: t.n, parts: parts(t.by), note: `${f.n(t.n)} · ${f.pct(t.win / t.n)}` })), onClick: (k) => setFilter('th', k) });
  $('#segG').onclick = (e) => { const b = e.target.closest('button'); if (b) { st.grp = b.dataset.g; render(); } };
  const tpm = A.outcomeTable(recs, (r) => r.tpm).sort((a, b) => b.n - a.n);
  C.hbars($('#chM'), { rows: tpm.map((t) => ({ key: t.key, label: t.key, n: t.n, parts: parts(t.by), note: `${f.n(t.n)} · ${f.pct(t.win / t.n)}` })), onClick: (k) => setFilter('tpm', k) });
  const taxes = [...A.countBy(recs, (r) => r.tax)].sort((a, b) => b[1] - a[1]).slice(0, 7).map(([k]) => k);
  const cell = new Map(); for (const r of recs) for (const t of Object.keys(r.th)) { const k = `${t}|${r.tax}`; const c = cell.get(k) || cell.set(k, { n: 0, k: 0 }).get(k); c.n++; if (DJP_WIN.has(r.out)) c.k++; }
  C.heat($('#chH'), { rows: rows.slice(0, 14).map((t) => ({ key: t.key, label: tl(t.key) })), cols: taxes.map((t) => ({ key: t, label: t })), cell: (r, c) => { const v = cell.get(`${r.key}|${c.key}`); return v && v.n >= 5 ? { ...v, p: v.k / v.n } : null; }, onClick: (r, c) => { resetFilters({ th: [r.key], tax: [c.key] }); go('putusan'); } });
}
function grup(view, { recs }) {
  const f = F(); const all = A.winRate(st.recs).p; const key = (r) => r.npwp || r.wp;
  const wpCount = A.countBy(recs, key); const serial = recs.filter((r) => key(r) && wpCount.get(key(r)) > 1).length;
  const gr = A.outcomeTable(recs, (r) => r.gk).filter((x) => new Set(recs.filter((r) => r.gk === x.key).map(key)).size >= 2 || x.n >= 3).sort((a, b) => b.n - a.n);
  const sumVal = (rs) => rs.reduce((a, r) => a + (r.val || 0), 0); const of = (k, v) => recs.filter((r) => vals(r, k).includes(v));
  view.replaceChildren(html(`<div class="grid top">
    <section class="card glass c4 kpi"><h3>${T('gr_k1')}</h3><div class="v">${f.n(wpCount.size)}</div></section>
    <section class="card glass c4 kpi"><h3>${g('grup', T('gr_k2'))}</h3><div class="v">${f.n(gr.length)}</div></section>
    <section class="card glass c4 kpi"><h3>${g('seri', T('gr_k3'))}</h3><div class="v">${recs.length ? f.pct(serial / recs.length) : '–'}</div><small>${f.n(serial)} ${T('gr_k3_note')}</small></section>
    <section class="card glass"><header><h2>${T('gr_groups')}</h2></header><div id="tG"></div><p class="note mt">${T('gr_groups_note')}</p></section>
    <section class="card glass c7"><header><h2>${T('gr_wp')}</h2></header><div id="tW"></div></section>
    <section class="card glass c5"><header><h2>${T('gr_af')}</h2></header><div id="chA"></div><header class="mt2"><h2>${T('gr_th')}</h2></header><div id="chGT"></div></section>
  </div>`));
  if (gr.length) rankTable($('#tG'), gr, { kind: 'gk', nameHead: T('k_gk'), refP: all, extra: [
    { head: T('gr_members'), cls: 'num', cell: (x) => f.n(new Set(of('gk', x.key).map(key)).size) },
    { head: T('gr_total'), cls: 'num nw', cell: (x) => f.rp(sumVal(of('gk', x.key)) || null) },
    { head: T('gr_aff'), cell: (x) => [...A.countBy(of('gk', x.key), (r) => r.af || [])].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([n]) => `<span class="tag">${esc(n)}</span>`).join(' ') },
    { head: T('k_th'), cell: (x) => [...A.countBy(of('gk', x.key), (r) => Object.keys(r.th))].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([n]) => `<span class="tag">${tl(n)}</span>`).join(' ') }] });
  else $('#tG').innerHTML = `<p class="note">${T('gr_none')}</p>`;
  rankTable($('#tW'), A.outcomeTable(recs, (r) => r.wp).sort((a, b) => b.n - a.n), { kind: 'wp', nameHead: T('k_wp'), refP: all, limit: 15, extra: [{ head: T('gr_total'), cls: 'num', cell: (x) => f.rp(sumVal(of('wp', x.key)) || null) }] });
  const af = A.outcomeTable(recs, (r) => r.af || []).sort((a, b) => b.n - a.n).slice(0, 10);
  C.hbars($('#chA'), { rows: af.map((t) => ({ key: t.key, label: t.key, n: t.n, parts: parts(t.by), note: `${f.n(t.n)} · ${f.pct(t.win / t.n)}` })), onClick: (k) => setFilter('af', k) });
  const gt = A.outcomeTable(recs, (r) => Object.keys(r.th).filter((t) => theme(t).g === 'grup')).sort((a, b) => b.n - a.n);
  C.hbars($('#chGT'), { rows: gt.map((t) => ({ key: t.key, label: tl(t.key), n: t.n, parts: parts(t.by), note: `${f.n(t.n)} · ${f.pct(t.win / t.n)}` })), onClick: (k) => setFilter('th', k) });
}
function majelis(view, { recs }) {
  const all = A.winRate(st.recs).p; const f = F();
  view.replaceChildren(html(`<div class="grid top"><section class="card glass"><p class="note">${T('mj_note')}</p></section>
    <section class="card glass c6"><header><h2>${g('majelis', T('mj_maj'))}</h2></header><div id="tM"></div></section>
    <section class="card glass c6"><header><h2>${T('mj_hk')}</h2></header><div id="tH"></div></section>
    <section class="card glass"><header><h2>${T('mj_kpp')}</h2></header><div id="tK"></div></section></div>`));
  const full = { head: T('o_kabul_seluruhnya'), cls: 'num', cell: (x) => f.pct(x.by.kabul_seluruhnya / x.n) };
  rankTable($('#tM'), A.outcomeTable(recs, (r) => r.maj).sort((a, b) => b.n - a.n), { kind: 'maj', nameHead: T('k_maj'), refP: all, extra: [full], limit: 20 });
  rankTable($('#tH'), A.outcomeTable(recs, (r) => vals(r, 'hk')).sort((a, b) => b.n - a.n), { kind: 'hk', nameHead: T('k_hk'), refP: all, extra: [full], limit: 20 });
  rankTable($('#tK'), A.outcomeTable(recs, (r) => r.kpp).sort((a, b) => b.n - a.n), { kind: 'kpp', nameHead: T('k_kpp'), refP: all, extra: [full, { head: T('gr_total'), cls: 'num', cell: (x) => f.rp(recs.filter((r) => r.kpp === x.key).reduce((a, r) => a + (r.val || 0), 0) || null) }], limit: 15 });
}
function peta(view, { idx }) {
  const m = st.model; const show = new Set(idx); const f = F();
  const taxes = [...A.countBy(st.recs, (r) => r.tax)].sort((a, b) => b[1] - a[1]).map(([k]) => k);
  const col = { cl: (i) => PALETTE[m.assign[i] % PALETTE.length], out: (i) => ({ ...OUT_COLOR, tolak: '#8f9bff' })[st.recs[i].out], tax: (i) => TAXCOL[Math.min(taxes.indexOf(st.recs[i].tax), TAXCOL.length - 1)] || '#b3b8cc' }[st.mapMode];
  const leg = st.mapMode === 'out' ? present(st.recs).map((o) => [o === 'tolak' ? '#8f9bff' : OUT_COLOR[o], T(`o_${o}`)]) : st.mapMode === 'tax' ? taxes.slice(0, TAXCOL.length).map((t, i) => [TAXCOL[i], t ?? T('unknown')]) : [];
  view.replaceChildren(html(`<div class="grid top"><section class="card glass"><header><h2>${T('p_h')}</h2><div><small>${T('p_color')}</small> <div class="seg" id="segC">${['cl', 'out', 'tax'].map((k, i) => `<button type="button" data-m="${k}" aria-pressed="${st.mapMode === k}">${T(`p_c${i + 1}`)}</button>`).join('')}</div></div></header><canvas id="map" aria-label="${T('p_h')}"></canvas>
      ${leg.length ? `<div class="legend on-dark">${leg.map(([c, t]) => `<span><i style="background:${c}"></i>${esc(t)}</span>`).join('')}</div>` : ''}
      <div class="how"><b>${T('p_how')}</b><ol><li>${T('p_1')}</li><li>${T('p_2')}</li><li>${T('p_3')} (${g('tfidf')}, ${g('kmeans')})</li></ol></div></section>
    <section class="clist" id="clist"></section></div>`));
  const cent = m.clusters.map((c) => { let x = 0, y = 0, n = 0; for (let i = 0; i < st.recs.length; i++) if (m.assign[i] === c.c) { x += m.xy[i * 2]; y += m.xy[i * 2 + 1]; n++; } return { c, x: x / n, y: y / n, n }; }).filter((c) => c.n);
  C.scatter($('#map'), { xy: m.xy, n: st.recs.length, color: col, dim: (i) => !show.has(i), labels: st.mapMode === 'cl' ? cent.map((c) => ({ x: c.x, y: c.y, text: clName(c.c), color: PALETTE[c.c.c % PALETTE.length] })) : [], onHover: (i) => { const r = st.recs[i]; return `<b>${esc(putNo(r))}</b><br>${esc(r.wp || '')}<br>${esc(r.tax || '')} · ${T(`o_${r.out}`)}<br>${Object.keys(r.th).slice(0, 3).map(tl).join(', ')}`; }, onClick: openRuling });
  $('#segC').onclick = (e) => { const b = e.target.closest('button'); if (b) { st.mapMode = b.dataset.m; render(); } };
  const cards = cent.map(({ c }) => { const rs = idx.filter((i) => m.assign[i] === c.c).map((i) => st.recs[i]); if (!rs.length) return null; const w = A.winRate(rs); const tax = [...A.countBy(rs, (r) => r.tax)].sort((a, b) => b[1] - a[1])[0]; const ths = [...A.countBy(rs, (r) => Object.keys(r.th))].sort((a, b) => b[1] - a[1]).slice(0, 3); return { c, rs, w, tax, ths }; }).filter(Boolean).sort((a, b) => b.rs.length - a.rs.length);
  $('#clist').replaceChildren(...cards.map(({ c, rs, w, tax, ths }) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'ccard glass'; b.innerHTML = `<span class="cn"><i style="background:${PALETTE[c.c % PALETTE.length]}"></i>${esc(clName(c))}</span><span class="cm">${f.n(rs.length)} ${T('l_n')} · ${f.pct(w.p)} ${T('rate').toLowerCase()}${tax?.[0] ? ` · ${T('p_dom').toLowerCase()} ${esc(tax[0])}` : ''}</span><span class="ct">${ths.map(([k, n]) => `${tl(k)} ${f.pct(n / rs.length)}`).join(' · ')}</span><span class="ck">${T('p_terms')}: ${esc(c.top.slice(0, 5).join(', '))}</span>`; b.onclick = () => setFilter('cl', c.c); return b; }));
}
function inferensi(view, { recs }) {
  const f = F(); const en = st.lang === 'en'; const model = A.fitModel(recs); const uni = A.themeOdds(recs); const meta = new Map(uni.map((u) => [u.id, u])); const tr = A.termTrends(recs, st.model); const all = A.winRate(recs);
  const sig = (model ? model.coef.filter((c) => c.kind === 'th') : uni).filter((c) => c.p < 0.05 && meta.has(c.id));
  const sentence = (c) => { const u = meta.get(c.id); const rest = recs.length - u.n; const other = rest ? (all.k - Math.round(u.rate * u.n)) / rest : 0; return `<li><button type="button" class="linkish" data-th="${c.id}">${tl(c.id)}</button><span>${en ? `Upheld in <b>${f.pct(u.rate)}</b> of ${f.n(u.n)} rulings with this theme, against ${f.pct(other)} without it.` : `Koreksi bertahan di <b>${f.pct(u.rate)}</b> dari ${f.n(u.n)} putusan bertema ini, sedangkan tanpa tema ini ${f.pct(other)}.`}</span><span class="cmp" aria-hidden="true"><i style="width:${u.rate * 100}%"></i><u style="left:${other * 100}%"></u></span></li>`; };
  const down = sig.filter((c) => c.or < 1).sort((a, b) => a.or - b.or).slice(0, 5); const up = sig.filter((c) => c.or > 1).sort((a, b) => b.or - a.or).slice(0, 5);
  const lost = recs.filter((r) => !DJP_WIN.has(r.out) && r.out !== 'lain'); const rsn = A.outcomeTable(lost, (r) => r.rs || []).sort((a, b) => b.n - a.n);
  const taxes = model ? [model.baseTax, ...model.feats.filter((x) => x.kind === 'tax').map((x) => x.id)].filter(Boolean) : [];
  view.replaceChildren(html(`<div class="grid top">
    ${model ? `<section class="card glass sim"><div><header><h2>${T('i_sim')}</h2></header><p>${T('i_sim_p')}</p><h3>${T('k_tax')}</h3><div class="pick" id="simTax">${taxes.map((t) => `<button type="button" data-v="${esc(t)}" aria-pressed="${(st.sim.tax || model.baseTax) === t}">${esc(t)}</button>`).join('')}</div><h3>${T('k_th')}</h3><div class="pick" id="simTh">${model.feats.filter((x) => x.kind === 'th').map((x) => `<button type="button" data-v="${x.id}" aria-pressed="${st.sim.th.includes(x.id)}">${tl(x.id)}</button>`).join('')}</div></div>
      <div class="simout"><small>${T('i_sim_res')}</small><div class="big" id="simP"></div><div class="gauge" aria-hidden="true"><i id="simBar"></i><u id="simCi"></u><b id="simRef" style="left:${all.p * 100}%"></b></div><p id="simTxt"></p></div></section>` : ''}
    <section class="card glass c6"><header><h2>${T('i_down')}</h2></header><ul class="eff down">${down.map(sentence).join('') || `<li>${T('i_none')}</li>`}</ul></section>
    <section class="card glass c6"><header><h2>${T('i_up')}</h2></header><ul class="eff up">${up.map(sentence).join('') || `<li>${T('i_none')}</li>`}</ul></section>
    <section class="card glass c7"><header><h2>${T('i_rs')}</h2></header><div id="chRS"></div><p class="note mt">${T('i_rs_note')}</p></section>
    <section class="card glass c5"><header><h2>${T('i_terms_up')}</h2><small>${tr.mid ? `${tr.yrs[0]}–${tr.mid - 1} → ${tr.mid}–${tr.yrs[tr.yrs.length - 1]}` : ''}</small></header><div class="terms">${tr.up.map((t) => `<span>${esc(t.t)}<em>+${Math.round(t.d * 100)}</em></span>`).join('') || `<small>${T('d_none')}</small>`}</div><header class="mt2"><h2>${T('i_terms_down')}</h2></header><div class="terms down">${tr.down.map((t) => `<span>${esc(t.t)}<em>${Math.round(t.d * 100)}</em></span>`).join('') || `<small>${T('d_none')}</small>`}</div></section>
    ${pairsCard(recs)}${trendCard(recs)}
    <section class="card glass"><details><summary>${T('i_stat')}</summary><p class="note mt">${T('i_how')} ${g('or')}, ${g('ci')}, ${g('pval')}, ${g('logit')}.</p><div id="chF"></div>${model ? `<p class="note">${T('i_model')}: ${f.pct(model.acc, 1)} (${T('i_base')} ${f.pct(model.base, 1)}).</p>` : ''}
      <div class="scroll"><table class="mini"><thead><tr><th>${T('k_th')}</th><th>${T('l_n')}</th><th>${T('rate')}</th><th>${T('or')}</th><th>95%</th><th>${T('pval')}</th></tr></thead><tbody>${[...uni].sort((a, b) => a.or - b.or).map((u) => `<tr><th scope="row">${tl(u.id)}</th><td>${f.n(u.n)}</td><td>${f.pct(u.rate, 1)}</td><td>${u.or.toFixed(2)}</td><td>${u.lo.toFixed(2)}–${u.hi.toFixed(2)}</td><td>${f.p(u.p)}</td></tr>`).join('')}</tbody></table></div></details><p class="note mt">${T('i_caveat')}</p></section></div>`));
  $$('[data-th]', view).forEach((b) => { b.onclick = () => setFilter('th', b.dataset.th); });
  C.hbars($('#chRS'), { rows: rsn.map((t) => ({ key: t.key, label: rl(t.key), n: t.n, parts: parts(t.by), note: `${f.n(t.n)} · ${f.pct(t.n / Math.max(lost.length, 1))}` })), onClick: (k) => setFilter('rs', k) });
  const src = model ? model.coef.filter((c) => c.kind === 'th') : uni;
  if (src.length) C.forest($('#chF'), { rows: [...src].sort((a, b) => a.or - b.or).map((r) => ({ key: r.id, label: tl(r.id), ...r, tip: `<b>${tl(r.id)}</b><br>${T('or')} ${r.or.toFixed(2)} (${r.lo.toFixed(2)}–${r.hi.toFixed(2)})<br>p = ${f.p(r.p)}` })), onClick: (k) => setFilter('th', k) });
  if (model) {
    const upd = () => { const tax = st.sim.tax || model.baseTax; const p = A.predict(model, st.sim.th, tax); const same = recs.filter((r) => r.tax === tax && st.sim.th.every((t) => t in r.th)); const sw = A.winRate(same);
      $('#simP').textContent = f.pct(p.p); $('#simBar').style.width = `${p.p * 100}%`; $('#simCi').style.cssText = `left:${p.lo * 100}%;width:${(p.hi - p.lo) * 100}%`;
      $('#simTxt').innerHTML = `${T('i_sim_range')}: <b>${f.pct(p.lo)}–${f.pct(p.hi)}</b>. ${T('i_sim_base')}: ${f.pct(all.p)}.<br>${f.n(same.length)} ${T('i_sim_n')}${same.length ? `, ${f.pct(sw.p)} ${T('rate').toLowerCase()}` : ''}.`;
      $$('#simTax button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === tax)); $$('#simTh button').forEach((b) => b.setAttribute('aria-pressed', st.sim.th.includes(b.dataset.v))); };
    $('#simTax').onclick = (e) => { const b = e.target.closest('button'); if (b) { st.sim.tax = b.dataset.v; upd(); } };
    $('#simTh').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; const i = st.sim.th.indexOf(b.dataset.v); if (i >= 0) st.sim.th.splice(i, 1); else st.sim.th.push(b.dataset.v); upd(); };
    st.sim.th = st.sim.th.filter((t) => model.feats.some((x) => x.id === t)); upd();
  }
}
function regulasi(view, { recs }) {
  const f = F(); const en = st.lang === 'en';
  const cited = A.outcomeTable(recs, (r) => Object.keys(r.regs)).sort((a, b) => b.n - a.n).slice(0, 24); const max = cited[0]?.n || 1;
  view.replaceChildren(html(`<div class="grid top"><section class="card glass c7"><header><h2>${T('r_cited')}</h2></header><p class="note">${T('r_cited_note')}</p><div class="rlist">${cited.map((c) => `<button type="button" class="rrow" data-reg="${esc(c.key)}"><span class="rk">${esc(c.key)}</span><span class="rt">${esc(regTitle(c.key, st.lang) || T('r_untitled'))}</span><span class="rb"><i style="width:${c.n / max * 100}%"></i></span><span class="rn">${f.n(c.n)} · ${f.pct(c.win / c.n)}</span></button>`).join('')}</div></section>
    <section class="card glass c5 reg"><header><h2>${T('r_dev')}</h2><small>${T('r_checked')} ${esc(st.regs.diperiksa || '')}</small></header>
    ${st.regs.butir.map((b) => { const n = recs.filter((r) => b.tema.some((t) => t in r.th)).length; const k = (b.kutip || []).map((c) => [c, recs.filter((r) => c in r.regs).length]).filter((x) => x[1]); return `<article><h2>${esc(en ? b.title : b.judul)}</h2><p><span class="tag">${esc(en ? b.status_en : b.status)}</span> <small>${esc(b.tanggal)}</small></p><p>${esc(en ? b.summary : b.ringkas)}</p><p class="note">${f.n(n)} ${T('r_rel')}${k.length ? `. ${k.map(([c, v]) => `<button type="button" class="linkish" data-reg="${esc(c)}">${esc(c)}</button> ${f.n(v)}`).join(', ')}` : ''}</p><p class="note">${T('r_src')}: ${b.sumber.map(([s, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(s)}</a>`).join(', ')}</p></article>`; }).join('')}
    <p class="note">${esc(en ? 'Summaries are compiled from open sources. Check the official text before relying on them.' : st.regs.catatan || '')}</p></section></div>`));
  $$('[data-reg]', view).forEach((b) => { b.onclick = () => setFilter('reg', b.dataset.reg); });
}
function putusan(view, { idx }) {
  const f = F(); const per = 40; const pages = Math.max(1, Math.ceil(idx.length / per)); st.page = Math.min(st.page, pages - 1);
  const slice = idx.slice(st.page * per, st.page * per + per);
  view.replaceChildren(html(`<section class="card glass"><header><h2>${f.n(idx.length)} ${T('l_n')}</h2></header>
    ${idx.length ? `<div class="scroll"><table class="tbl"><thead><tr><th>${T('l_no')}</th><th>${T('k_yr')}</th><th>${T('k_tax')}</th><th>${T('l_wp')}</th><th>${T('k_out')}</th><th>${T('l_val')}</th><th>${T('k_th')}</th></tr></thead><tbody>${slice.map((i) => { const r = st.recs[i]; return `<tr tabindex="0" data-i="${i}"><td class="num">${esc(putNo(r))}</td><td class="num">${r.yr ?? ''}</td><td>${esc(r.tax ?? '')}</td><td>${esc(r.wp ?? '–')}</td><td class="nw"><span class="dot" style="background:${OUT_COLOR[r.out]}"></span>${T(`o_${r.out}`)}</td><td class="num nw">${r.val ? f.rp(r.val) : ''}</td><td>${Object.keys(r.th).slice(0, 2).map((t) => `<span class="tag">${tl(t)}</span>`).join(' ')}</td></tr>`; }).join('')}</tbody></table></div>
    <div class="pager"><span>${st.page + 1} / ${pages}</span><button type="button" class="pill ghost sm" id="pv" ${st.page ? '' : 'disabled'}>${T('prev')}</button><button type="button" class="pill ghost sm" id="nx" ${st.page < pages - 1 ? '' : 'disabled'}>${T('next')}</button></div>` : `<p class="note">${T('l_empty')}</p>`}</section>`));
  $$('tr[data-i]', view).forEach((tr) => { const o = () => openRuling(+tr.dataset.i); tr.onclick = o; tr.onkeydown = (e) => { if (e.key === 'Enter') o(); }; });
  if ($('#pv')) { $('#pv').onclick = () => { st.page--; render(); scrollTo(0, 0); }; $('#nx').onclick = () => { st.page++; render(); scrollTo(0, 0); }; }
}
function glosarium(view) {
  const groups = [['h', 'gl_h'], ['p', 'gl_p'], ['s', 'gl_s']];
  view.replaceChildren(html(`<div class="grid top">${groups.map(([c, t]) => `<section class="card glass c4"><header><h2>${T(t)}</h2></header><dl class="gloss">${Object.keys(GLOSS).filter((k) => GLOSS[k][4] === c).map((k) => `<dt>${esc(gl(k, st.lang).t)}</dt><dd>${esc(gl(k, st.lang).d)}</dd>`).join('')}</dl></section>`).join('')}</div>`));
}

// ---------- pembaca putusan ----------
let lastFocus = null;
function openRuling(i) {
  const r = st.recs[i]; const f = F(); const host = $('#reader'); lastFocus = lastFocus || document.activeElement;
  const sim = A.similar(st.model, i); const serial = (st.byWp.get(r.npwp || r.wp) || []).filter((j) => j !== i);
  const fact = (k, v) => (v ? `<div><small>${k}</small>${v}</div>` : '');
  const block = (title, arr) => (arr?.length ? `<section><h3>${title}</h3>${arr.map((p) => `<p class="pas">${esc(p)}</p>`).join('')}</section>` : '');
  host.replaceChildren(html(`<div class="rd-scrim" data-close></div><div class="rd glass" role="dialog" aria-modal="true" aria-label="${esc(putNo(r))}">
    <header class="rd-top"><div><h2>${esc(putNo(r))}</h2><p>${esc(r.wp ?? '')}${r.gk ? ` <span class="tag">Grup ${esc(r.gk)}</span>` : ''}</p></div><span class="otag" style="--c:${OUT_COLOR[r.out]}">${T(`o_${r.out}`)}</span><button type="button" class="pill ghost sm" data-close>${T('close')}</button></header>
    <div class="rd-body"><aside class="rd-side"><div class="facts">${fact(T('k_tax'), esc(r.tax))}${fact(T('d_ty'), esc(r.masa || r.ty))}${fact(g('nilai', T('d_val')), r.val ? f.rp(r.val) : '')}${fact(T('d_tgl'), esc(r.tgl))}${fact(T('d_kpp'), esc(r.kpp))}${fact(`${g('majelis', T('d_maj'))} ${esc(r.maj || '')}`, [r.hk, ...(r.ha || [])].filter(Boolean).map(esc).join('<br>'))}${fact(T('d_aff'), (r.af || []).map(esc).join('<br>'))}${fact(T('qd_one'), `${r.q ?? '–'}%${r.cl ? `<br><small>${F().n(r.cl.rule + r.cl.auto)} ${T('qd_fix')} · ${F().n(r.cl.junk)} ${T('qd_junk')}</small>` : ''}`)}</div><nav id="rdToc" aria-label="${T('d_toc')}"></nav></aside>
      <div class="rd-main"><div class="rd-tools"><div class="seg" id="rdTab"><button type="button" data-t="sum" aria-pressed="true">${T('d_sum')}</button><button type="button" data-t="clean" aria-pressed="false">${T('d_clean')}</button><button type="button" data-t="raw" aria-pressed="false">${T('d_raw')}</button></div><span id="rdX" hidden><label class="chk"><input type="checkbox" id="rdOnly"> ${T('d_only')}</label><input type="search" id="rdFind" placeholder="${T('d_find')}" aria-label="${T('d_find')}"></span></div>
        <article id="rdArt"></article></div></div></div>`));
  host.hidden = false; document.body.classList.add('modal'); $('[data-close].pill', host).focus();
  $$('[data-close]', host).forEach((b) => { b.onclick = closeReader; });
  const art = $('#rdArt'); let doc = null; let raw = null;
  const sumView = () => { $('#rdX').hidden = true; $('#rdToc').replaceChildren();
    art.innerHTML = `<p class="note">${T('d_auto')}</p>${r.pokok ? `<section><h3>${T('d_pokok')}</h3><p class="pas">${esc(r.pokok)}</p></section>` : ''}${block(T('sum_t'), r.sum?.t)}${block(T('sum_p'), r.sum?.p)}${block(T('sum_m'), r.sum?.m)}${(r.items || []).length ? `<section><h3>${T('it_h')}</h3><div class="scroll"><table class="rt"><tbody>${r.items.map((x) => `<tr><td>${esc(x.name)}</td><td class="num">${f.rp(x.val)}</td><td><span class="tag big" style="background:${x.res === 'tahan' ? 'rgba(43,47,126,.14)' : 'rgba(229,72,77,.16)'}">${T(x.res === 'tahan' ? 'it_keep' : 'it_drop')}</span></td></tr>`).join('')}</tbody></table></div></section>` : ''}
      ${(r.rs || []).length ? `<section><h3>${T('d_rs')}</h3><p>${r.rs.map((x) => `<span class="tag big">${rl(x)}</span>`).join(' ')}</p></section>` : ''}
      <section><h3>${g('amar', T('d_amar'))}</h3><div class="amar">${esc(r.amar) || T('d_none')}</div></section>
      <section><h3>${T('k_th')}</h3><p>${Object.keys(r.th).map((t) => `<span class="tag big">${tl(t)}</span>`).join(' ') || '–'}</p></section>
      <section><h3>${T('d_regs')}</h3><ul class="reglist">${Object.entries(r.regs).slice(0, 14).map(([k, n]) => `<li><b>${esc(k)}</b> <small>×${n}</small><span>${esc(regTitle(k, st.lang))}</span></li>`).join('') || `<li>${T('d_none')}</li>`}</ul></section>
      ${serial.length ? `<section><h3>${g('seri', T('d_serial'))}</h3><p>${serial.slice(0, 14).map((n) => `<button type="button" class="linkish" data-sim="${n}">${esc(putNo(st.recs[n]))}</button> <span class="tag">${esc(st.recs[n].masa || '')} · ${T(`o_${st.recs[n].out}`)}</span>`).join('<br>')}</p></section>` : ''}
      <section><h3>${T('d_sim')}</h3><p>${sim.map(([s, n]) => `<button type="button" class="linkish" data-sim="${n}">${esc(putNo(st.recs[n]))}</button> <span class="tag">${esc(st.recs[n].wp || '')} · ${T(`o_${st.recs[n].out}`)}</span> <small>${f.pct(s)}</small>`).join('<br>') || T('d_none')}</p></section>`;
    $$('[data-sim]', art).forEach((b) => { b.onclick = () => openRuling(+b.dataset.sim); }); annotate(art); };
  const load = async () => { if (raw != null) return true; const file = st.files.get(r.f); if (!file) { art.innerHTML = `<p class="note">${T('d_need')}</p><p><button type="button" class="pill" id="rdPick">${T('reconnect')}</button></p>`; $('#rdPick').onclick = () => { closeReader(); pickFolder(); }; return false; } raw = await file.text(); doc = parseDoc(raw); return true; };
  const cleanView = async () => { if (!(await load())) return; $('#rdX').hidden = false; const only = $('#rdOnly').checked; const q = $('#rdFind').value.trim().toLowerCase();
    const mark = (t) => { const e = esc(t); if (q.length < 3) return e; const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'); return e.replace(re, (m) => `<mark>${m}</mark>`); };
    const keep = (b) => (b.t === 'h' ? !q && !only : b.t === 'tbl' ? !only && (!q || JSON.stringify(b.rows).toLowerCase().includes(q)) : (!only || b.who === 'm') && (!q || b.text.toLowerCase().includes(q)));
    art.innerHTML = doc.secs.map((s) => { const bl = s.blocks.filter(keep); if (!bl.length) return ''; return `<section id="sec-${s.id}"><h2 class="sh">${T(`s_${s.id}`)}</h2>${bl.map((b) => (b.t === 'h' ? `<h3 class="ssh" id="sub-${b.sub}">${T(`s_${b.sub}`)}</h3>` : b.t === 'tbl' ? `<div class="scroll"><table class="rt">${b.head?.length ? `<thead><tr><th colspan="9">${esc(b.head.join(' | '))}</th></tr></thead>` : ''}<tbody>${b.rows.map((x) => `<tr><td>${mark(x.label)}</td>${x.nums.slice(0, 8).map((n) => `<td class="num">${esc(n)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : `<p class="par ${b.who}">${mark(b.text)}</p>`)).join('')}</section>`; }).join('') + (doc.cover.length && !q && !only ? `<details><summary>${T('d_cover')}</summary><pre class="full">${esc(doc.cover.join('\n'))}</pre></details>` : '') || `<p class="note">${T('l_empty')}</p>`;
    const toc = doc.secs.flatMap((s) => [[`sec-${s.id}`, T(`s_${s.id}`), 0], ...s.blocks.filter((b) => b.t === 'h').map((b) => [`sub-${b.sub}`, T(`s_${b.sub}`), 1])]).filter(([id]) => document.getElementById(id));
    $('#rdToc').replaceChildren(html(`<h3>${T('d_toc')}</h3>${toc.map(([id, t, lv]) => `<button type="button" class="toc l${lv}" data-to="${id}">${t}</button>`).join('')}<div class="legend col"><span><i class="wm"></i>${T('sum_m')}</span><span><i class="wt"></i>${T('sum_t')}</span><span><i class="wp"></i>${T('sum_p')}</span></div>`));
    $$('[data-to]', host).forEach((b) => { b.onclick = () => document.getElementById(b.dataset.to)?.scrollIntoView({ behavior: still() ? 'auto' : 'smooth', block: 'start' }); }); };
  const rawView = async () => { if (!(await load())) return; $('#rdX').hidden = true; $('#rdToc').replaceChildren(); const cut = raw.search(/^#*\s*FULL TEXT\s*$/im); const pre = document.createElement('pre'); pre.className = 'full'; pre.textContent = despace(cut >= 0 ? raw.slice(cut) : raw); art.replaceChildren(pre); };
  const tabs = { sum: sumView, clean: cleanView, raw: rawView }; let tab = 'sum';
  $('#rdTab').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; tab = b.dataset.t; $$('#rdTab button').forEach((x) => x.setAttribute('aria-pressed', x === b)); tabs[tab](); $('.rd-main', host).scrollTop = 0; };
  $('#rdOnly').onchange = () => cleanView(); let ft; $('#rdFind').oninput = () => { clearTimeout(ft); ft = setTimeout(cleanView, 250); };
  sumView();
}
function closeReader() { $('#reader').hidden = true; $('#reader').replaceChildren(); document.body.classList.toggle('modal', !$('#chat').hidden); lastFocus?.focus?.(); lastFocus = null; }

// ---------- tanya ----------
function say(cls, h) { const m = document.createElement('div'); m.className = `msg ${cls}`; m.innerHTML = h; $('#chatLog').append(m); m.scrollIntoView({ block: 'end' }); return m; }
async function ask(q) {
  if (!q.trim() || !st.chat) return; $('#chatSug').hidden = true; say('u', esc(q)); $('#chatIn').value = '';
  let a; try { a = st.chat(q); } catch (e) { a = { html: `<p>${esc(String(e.message || e))}</p>`, facts: '' }; }
  const m = say('a', a.html); annotate(m);
  $$('[data-open]', m).forEach((b) => { b.onclick = () => { toggleChat(false); openRuling(+b.dataset.open); }; });
  $$('[data-filter]', m).forEach((b) => { b.onclick = () => { resetFilters(JSON.parse(b.dataset.filter)); toggleChat(false); go('putusan'); }; });
  const eng = $('#engine').value;
  if (eng && eng !== 'rule' && a.facts) { const ai = say('a ai', `<small>${T('e_ai')}</small><div class="ait">…</div>`); try { await aiAnswer(eng, q, a.facts, a.en, (t) => { $('.ait', ai).textContent = t; ai.scrollIntoView({ block: 'end' }); }); } catch { $('.ait', ai).textContent = T('e_fail'); } }
}
function toggleChat(open) { const c = $('#chat'); const want = open ?? c.hidden; c.hidden = !want; $('#chatScrim').hidden = !want; document.body.classList.toggle('modal', want || !$('#reader').hidden); if (want) { if (!$('#chatLog').children.length) say('a', T('chat_hello')); $('#chatIn').focus(); } }

// ---------- glosarium melayang ----------
function showG(el) { const e = gl(el.dataset.g, st.lang); if (!e) return; const t = $('#tip'); t.innerHTML = `<b>${esc(e.t)}</b><br>${esc(e.d)}`; t.hidden = false; const b = el.getBoundingClientRect(); t.style.left = `${Math.max(8, Math.min(b.left, innerWidth - t.offsetWidth - 8))}px`; t.style.top = `${b.bottom + 8 + t.offsetHeight > innerHeight ? b.top - t.offsetHeight - 8 : b.bottom + 8}px`; }
document.addEventListener('pointerover', (e) => { const el = e.target.closest?.('.g'); if (el) showG(el); });
document.addEventListener('pointerout', (e) => { if (e.target.closest?.('.g')) $('#tip').hidden = true; });
document.addEventListener('focusin', (e) => { const el = e.target.closest?.('.g'); if (el) showG(el); });
document.addEventListener('focusout', (e) => { if (e.target.closest?.('.g')) $('#tip').hidden = true; });
// Sorotan lembut mengikuti kursor di atas kartu.
document.addEventListener('pointermove', (e) => { const c = e.target.closest?.('.card, .ccard'); if (!c) return; const b = c.getBoundingClientRect(); c.style.setProperty('--sx', `${e.clientX - b.left}px`); c.style.setProperty('--sy', `${e.clientY - b.top}px`); }, { passive: true });

// ---------- mulai ----------
$('#btnFolder').onclick = pickFolder;
$('#dirInput').onchange = (e) => ingest([...e.target.files]);
$('#btnLang').onclick = () => { st.lang = st.lang === 'id' ? 'en' : 'id'; localStorage.setItem('lang', st.lang); chrome(); render(); };
$('#btnWipe').onclick = async () => { await DB.wipe(); st.view = 'ringkasan'; st.recs = []; st.files = new Map(); st.demo = false; st.dir = null; resetFilters(); $('#chatLog').replaceChildren(); toggleChat(false); chrome(); render(); scrollTo(0, 0); };
$('#btnExport').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ v: INDEX_VERSION, recs: st.recs })], { type: 'application/json' })); a.download = '_indeks_putusan.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
$('#gsearch').onsubmit = (e) => { e.preventDefault(); st.q = $('#gq').value; cache = null; st.page = 0; go('putusan'); };
$('#btnCmd').onclick = () => openCmd();
$('#btnTheme').onclick = () => { st.dark = !st.dark; localStorage.setItem('dark', st.dark ? '1' : '0'); chrome(); render(); };
$('#chatToggle').onclick = () => toggleChat();
$('#chatClose').onclick = () => toggleChat(false); $('#chatScrim').onclick = () => toggleChat(false);
$('#chatForm').onsubmit = (e) => { e.preventDefault(); ask($('#chatIn').value); };
$('#engine').onchange = (e) => { st.engine = e.target.value; localStorage.setItem('engine', st.engine); };
addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (st.recs.length) openCmd(); return; } if (e.key === 'Escape' && !$('#cmd').hidden) { closeCmd(); return; } if (e.key === 'Escape') { if (!$('#reader').hidden) closeReader(); else if (!$('#chat').hidden) toggleChat(false); } });
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (st.view === 'peta' && st.recs.length && !st.busy) render(); }, 200); });
(async () => {
  chrome(); render();
  try { const [docs, dir] = await Promise.all([DB.allDocs(), DB.kvGet('dir')]); st.dir = dir || null; const ok = docs.filter((r) => String(r.sig).startsWith(`${INDEX_VERSION}|`)); if (ok.length) { st.recs = ok; rebuild(); chrome(); render(); } } catch { /* penyimpanan lokal tidak tersedia */ }
  detectEngines().then((e) => { st.engines = e; chrome(); }).catch(() => {});
})();

// ---------- lapisan analisis tambahan ----------
function moneyCard(recs) {
  const m = I.money(recs); if (!m.tot) return ''; const f = F(); const seg = [['win', OUT_COLOR.tolak], ['part', OUT_COLOR.kabul_sebagian], ['lose', OUT_COLOR.kabul_seluruhnya]];
  return `<section class="card glass money"><header><h2>${T('mn_h')}</h2><small>${f.rp(m.tot)} · ${f.n(m.n)} ${T('l_n')}</small></header><div class="ribbon slim">${seg.map(([k, c]) => (m[k] ? `<span style="flex:${m[k]};background:${c}"></span>` : '')).join('')}</div><div class="mrow">${seg.map(([k, c]) => `<div><i style="background:${c}"></i><b>${f.rp(m[k] || null)}</b><span>${T(`mn_${k}`)}</span><small>${f.pct(m[k] / m.tot)} ${T('mn_of')}</small></div>`).join('')}</div><p class="note mt">${T('mn_note')}</p></section>`;
}
function drawFlow(host, recs) {
  if (!host) return; const f = F(); const GC = { tp: '#5b8def', sda: '#17a398', ppn: '#f5b301', pph: '#8f6bd9', formal: '#b0876a', bukti: '#e98a3c', grup: OUT_COLOR.tolak, none: '#b3b8cc' };
  const taxTop = [...A.countBy(recs, (r) => r.tax ?? T('unknown'))].sort((a, b) => b[1] - a[1]); const keep = new Set(taxTop.slice(0, 5).map((x) => x[0])); const other = st.lang === 'en' ? 'Other' : 'Lainnya';
  const taxOf = (r) => (keep.has(r.tax ?? T('unknown')) ? r.tax ?? T('unknown') : other);
  const grpOf = (r) => { const by = {}; for (const [t, c] of Object.entries(r.th)) { const gk = theme(t).g; by[gk] = (by[gk] || 0) + c; } const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0]; return top ? top[0] : 'none'; };
  const resOf = (r) => (DJP_WIN.has(r.out) ? 'win' : r.out === 'kabul_sebagian' ? 'part' : r.out === 'lain' ? 'na' : 'lose');
  const RL = { win: [T('k_win'), OUT_COLOR.tolak], part: [T('o_kabul_sebagian'), OUT_COLOR.kabul_sebagian], lose: [T('mn_lose'), OUT_COLOR.kabul_seluruhnya], na: [T('unknown'), OUT_COLOR.lain] };
  const c1 = new Map(), c2 = new Map(), c3 = new Map(), l1 = new Map(), l2 = new Map(); const inc = (m, k) => m.set(k, (m.get(k) || 0) + 1);
  for (const r of recs) { const a = taxOf(r), b = grpOf(r), c = resOf(r); inc(c1, a); inc(c2, b); inc(c3, c); inc(l1, `${a}|${b}`); inc(l2, `${b}|${c}`); }
  const cols = [[...c1].sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ id: `t:${k}`, label: k, color: OUT_COLOR.tolak, v, click: k !== other && k !== T('unknown') ? ['tax', k] : null })),
    Object.keys(GC).filter((k) => c2.has(k)).map((k) => ({ id: `g:${k}`, label: k === 'none' ? T('fl_none') : GROUPS[k][st.lang], color: GC[k], v: c2.get(k) })),
    ['win', 'part', 'lose', 'na'].filter((k) => c3.has(k)).map((k) => ({ id: `r:${k}`, label: RL[k][0], color: RL[k][1], v: c3.get(k) }))];
  const links = [...[...l1].map(([k, v]) => { const [a, b] = k.split('|'); return { s: `t:${a}`, t: `g:${b}`, v, color: GC[b] }; }), ...[...l2].map(([k, v]) => { const [b, c] = k.split('|'); return { s: `g:${b}`, t: `r:${c}`, v, color: RL[c][1] }; })];
  C.alluvial(host, { cols, links, fmtN: (v) => `${f.n(v)} ${T('l_n')}`, onClick: (n) => setFilter(n.click[0], n.click[1]) });
}
function pairsCard(recs) {
  const f = F(); const ps = I.pairs(recs, Math.max(8, Math.round(recs.length * 0.01))).filter((p) => p.p < 0.05).slice(0, 7); if (!ps.length) return '';
  return `<section class="card glass c7"><header><h2>${T('pr_h')}</h2></header><p class="note">${T('pr_note')}</p><ul class="eff mixed">${ps.map((p) => `<li class="${p.diff < 0 ? 'dn' : 'upx'}"><span><button type="button" class="linkish" data-th="${p.a}">${tl(p.a)}</button> + <button type="button" class="linkish" data-th="${p.b}">${tl(p.b)}</button></span><span>${T('tm_sent').replace('{a}', `<b>${f.pct(p.rate)}</b>`).replace('{n}', f.n(p.n)).replace('{b}', f.pct(p.rest))}</span><span class="cmp" aria-hidden="true"><i style="width:${p.rate * 100}%"></i><u style="left:${p.rest * 100}%"></u></span></li>`).join('')}</ul></section>`;
}
function spark(ser) { const W = 150, H = 40; const x = (i) => 4 + (W - 8) * i / Math.max(1, ser.length - 1); const y = (v) => H - 5 - (H - 10) * v; return `<svg viewBox="0 0 ${W} ${H}" class="spark" aria-hidden="true"><line x1="0" x2="${W}" y1="${y(0.5)}" y2="${y(0.5)}" class="grid"/><polyline points="${ser.map((s2, i) => `${x(i)},${y(s2.rate)}`).join(' ')}" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/>${ser.map((s2, i) => `<circle cx="${x(i)}" cy="${y(s2.rate)}" r="2.600" fill="currentColor"/>`).join('')}</svg>`; }
function trendCard(recs) {
  const f = F(); const ts = I.themeTrends(recs).filter((t) => t.p < 0.1).slice(0, 6); if (!ts.length) return '';
  return `<section class="card glass c5"><header><h2>${T('tr_h')}</h2></header><p class="note">${T('tr_note')}</p><ul class="trl">${ts.map((t) => `<li class="${t.z < 0 ? 'dn' : 'upx'}"><div><button type="button" class="linkish" data-th="${t.id}">${tl(t.id)}</button><small>${t.ser[0].yr}: ${f.pct(t.ser[0].rate)} → ${t.ser[t.ser.length - 1].yr}: ${f.pct(t.ser[t.ser.length - 1].rate)} · ${T(t.z < 0 ? 'tr_dn' : 'tr_up')} · p = ${f.p(t.p)}</small></div>${spark(t.ser)}</li>`).join('')}</ul></section>`;
}
function scanDims() { return ['th', 'tax', 'maj', 'hk', 'kpp', 'gk', 'wp', 'tpm', 'af']; }
function temuan(view, { recs }) {
  const f = F(); const DC = { th: OUT_COLOR.tolak, tax: '#5b8def', maj: '#17a398', hk: '#8f6bd9', kpp: '#e98a3c', gk: '#f5b301', wp: '#e5484d', tpm: '#b0876a', af: '#58a6c9' };
  const dims = scanDims(); const on = st.tmDims || (st.tmDims = new Set(dims));
  const all = I.findings(recs, dims, Math.max(8, Math.round(recs.length * 0.012))); const fs = all.filter((x) => on.has(x.dim));
  const sent = (x) => T('tm_sent').replace('{a}', `<b>${f.pct(x.rate)}</b>`).replace('{n}', f.n(x.n)).replace('{b}', f.pct(x.rest));
  const card = (x) => `<button type="button" class="fcard" data-d="${x.dim}" data-k="${esc(x.key)}"><span class="ftop"><i style="background:${DC[x.dim]}"></i>${T(`k_${x.dim}`)}<em>${x.diff > 0 ? '+' : ''}${Math.round(x.diff * 100)}</em></span><b>${esc(lab(x.dim, x.key))}</b><span>${sent(x)}</span><span class="cmp" aria-hidden="true"><i style="width:${x.rate * 100}%"></i><u style="left:${x.rest * 100}%"></u></span><small>${T('tm_q')} = ${f.p(x.q)}</small></button>`;
  let sig = fs.filter((x) => x.q < 0.05); const weak = !sig.length; if (weak) sig = fs.filter((x) => x.p < 0.05); const bad = sig.filter((x) => x.diff < 0).sort((a, b) => a.q - b.q || a.diff - b.diff).slice(0, 8); const good = sig.filter((x) => x.diff > 0).sort((a, b) => a.q - b.q || b.diff - a.diff).slice(0, 8);
  view.replaceChildren(html(`<div class="grid top"><section class="card glass"><header><h2>${T('tm_h')}</h2><small>${f.n(fs.length)} ${T('tm_checked')}</small></header>
      <div class="pick" id="tmDims">${dims.map((d) => `<button type="button" data-v="${d}" aria-pressed="${on.has(d)}"><i class="pdot" style="background:${DC[d]}"></i>${T(`k_${d}`)}</button>`).join('')}</div>
      <div id="chV" class="scroll mt"></div><p class="note">${T('tm_how')} ${g('pval')}, ${g('ztest')}.</p></section>
    ${weak && sig.length ? `<section class="card glass"><p class="note">${T('tm_weak')}</p></section>` : ''}<section class="card glass c6"><header><h2>${T('tm_bad')}</h2></header><div class="flist dn">${bad.map(card).join('') || `<p class="note">${T('tm_none')}</p>`}</div></section>
    <section class="card glass c6"><header><h2>${T('tm_good')}</h2></header><div class="flist upx">${good.map(card).join('') || `<p class="note">${T('tm_none')}</p>`}</div></section></div>`));
  if (fs.length) C.volcano($('#chV'), { pts: fs.map((x) => ({ x: x.diff, p: x.p, n: x.n, color: DC[x.dim], solid: x.q < 0.05, label: lab(x.dim, x.key), key: x, tip: `<b>${esc(lab(x.dim, x.key))}</b> · ${T(`k_${x.dim}`)}<br>${sent(x)}<br>p = ${f.p(x.p)}, q = ${f.p(x.q)}` })), xl: [T('tm_xl'), T('tm_xr')], yl: T('tm_y'), onClick: (p) => setFilter(p.key.dim, p.key.key) });
  $('#tmDims').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (on.has(b.dataset.v)) on.delete(b.dataset.v); else on.add(b.dataset.v); render(); };
  $$('.fcard', view).forEach((b) => { const x = fs.find((y) => y.dim === b.dataset.d && String(y.key) === b.dataset.k); b.onclick = () => setFilter(x.dim, x.key); });
}
function memo(view, { recs, idx }) {
  const f = F(); const w = A.winRate(recs); const all = A.winRate(st.recs); const m = I.money(recs); const full = recs.filter((r) => r.out === 'kabul_seluruhnya').length; const part = recs.filter((r) => r.out === 'kabul_sebagian').length;
  const scope = [...Object.entries(st.f).flatMap(([k, vs]) => vs.map((v) => `${T(`k_${k}`)}: ${lab(k, v)}`)), ...(st.q.trim() ? [`${T('k_q')}: ${st.q}`] : [])].join('; ') || T('me_all');
  const fs = I.findings(recs, scanDims(), Math.max(8, Math.round(recs.length * 0.012))).filter((x) => x.q < 0.05).sort((a, b) => a.q - b.q).slice(0, 6);
  const lost = recs.filter((r) => !DJP_WIN.has(r.out) && r.out !== 'lain'); const rs = A.outcomeTable(lost, (r) => r.rs || []).sort((a, b) => b.n - a.n).slice(0, 5);
  const regs = A.outcomeTable(recs, (r) => Object.keys(r.regs)).sort((a, b) => b.n - a.n).slice(0, 6);
  const pickR = (ok) => idx.filter((i) => ok(st.recs[i]) && st.recs[i].val).sort((a, b) => st.recs[b].val - st.recs[a].val).slice(0, 3);
  const ref = (i) => { const r = st.recs[i]; return `<li><button type="button" class="linkish" data-open="${i}">${esc(putNo(r))}</button>, ${esc(r.wp || '–')}, ${f.rp(r.val)}${r.masa ? `, ${esc(r.masa)}` : ''}.<br><span>${esc((r.sum?.m[r.sum.m.length - 1] || r.pas?.[0] || '').slice(0, 330))}</span></li>`; };
  const en = st.lang === 'en';
  view.replaceChildren(html(`<div class="memo-bar"><button type="button" class="pill" id="mePrint">${T('me_print')}</button><button type="button" class="pill ghost" id="meCopy">${T('me_copy')}</button></div>
    <article class="memo glass" id="memoDoc"><h1>${T('me_title')}</h1><p class="note">${T('me_scope')}: ${esc(scope)} · ${new Date().toLocaleDateString(en ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}${st.demo ? ` · ${T('demo_badge')}` : ''}</p>
    <h2>1. ${T('me_1')}</h2><p>${en ? `This scope holds <b>${f.n(recs.length)}</b> rulings. The assessment was upheld in full in <b>${f.pct(w.p, 1)}</b> (95% interval ${f.pct(w.ci[0])}–${f.pct(w.ci[1])}); the figure across all rulings is ${f.pct(all.p, 1)}. ${f.n(full)} rulings (${f.pct(full / Math.max(recs.length, 1))}) were granted in full and ${f.n(part)} (${f.pct(part / Math.max(recs.length, 1))}) in part.` : `Cakupan ini memuat <b>${f.n(recs.length)}</b> putusan. Koreksi bertahan seluruhnya pada <b>${f.pct(w.p, 1)}</b> (selang 95% ${f.pct(w.ci[0])}–${f.pct(w.ci[1])}); pada seluruh putusan angkanya ${f.pct(all.p, 1)}. Sebanyak ${f.n(full)} putusan (${f.pct(full / Math.max(recs.length, 1))}) dikabulkan seluruhnya dan ${f.n(part)} (${f.pct(part / Math.max(recs.length, 1))}) dikabulkan sebagian.`}</p>
    ${m.tot ? `<h2>2. ${T('me_2')}</h2><p>${en ? `Of ${f.rp(m.tot)} in dispute across ${f.n(m.n)} rulings with a readable amount, ${f.rp(m.win)} (${f.pct(m.win / m.tot)}) was upheld in full, ${f.rp(m.lose)} (${f.pct(m.lose / m.tot)}) was cancelled in full, and ${f.rp(m.part)} (${f.pct(m.part / m.tot)}) sits in rulings granted in part.` : `Dari ${f.rp(m.tot)} yang disengketakan pada ${f.n(m.n)} putusan yang nilainya terbaca, ${f.rp(m.win)} (${f.pct(m.win / m.tot)}) bertahan seluruhnya, ${f.rp(m.lose)} (${f.pct(m.lose / m.tot)}) dibatalkan seluruhnya, dan ${f.rp(m.part)} (${f.pct(m.part / m.tot)}) berada di putusan yang dikabulkan sebagian.`}</p>` : ''}
    <h2>3. ${T('me_3')}</h2>${fs.length ? `<ul>${fs.map((x) => `<li><b>${esc(lab(x.dim, x.key))}</b> (${T(`k_${x.dim}`).toLowerCase()}). ${T('tm_sent').replace('{a}', f.pct(x.rate)).replace('{n}', f.n(x.n)).replace('{b}', f.pct(x.rest))} q = ${f.p(x.q)}.</li>`).join('')}</ul>` : `<p>${T('tm_none')}</p>`}
    <h2>4. ${T('me_4')}</h2>${rs.length ? `<ul>${rs.map((x) => `<li>${rl(x.key)}: ${f.n(x.n)} ${T('l_n')} (${f.pct(x.n / Math.max(lost.length, 1))}).</li>`).join('')}</ul>` : `<p>${T('d_none')}</p>`}
    <h2>5. ${T('me_5')}</h2><ul>${regs.map((x) => `<li><b>${esc(x.key)}</b>${regTitle(x.key, st.lang) ? `, ${esc(regTitle(x.key, st.lang))}` : ''}: ${f.n(x.n)} ${T('l_n')}.</li>`).join('')}</ul>
    <h2>6. ${T('me_6')}</h2><h3>${T('me_6a')}</h3><ul class="refs">${pickR((r) => DJP_WIN.has(r.out)).map(ref).join('') || `<li>${T('d_none')}</li>`}</ul><h3>${T('me_6b')}</h3><ul class="refs">${pickR((r) => r.out === 'kabul_seluruhnya').map(ref).join('') || `<li>${T('d_none')}</li>`}</ul>
    <h2>7. ${T('me_7')}</h2><p class="note">${T('me_method')}</p></article>`));
  $('#mePrint').onclick = () => print();
  $('#meCopy').onclick = async () => { try { await navigator.clipboard.writeText($('#memoDoc').innerText); toast(T('me_copied')); } catch { /* papan klip ditolak */ } };
  $$('[data-open]', view).forEach((b) => { b.onclick = () => openRuling(+b.dataset.open); });
}

// ---------- palet perintah ----------
function cmdItems() {
  const items = VIEWS.map((v) => ({ t: T(`nav_${v}`), k: T('cmd_view'), run: () => go(v) }));
  const add = (kind, limit) => { for (const [v, n] of [...A.countBy(st.recs, (r) => vals(r, kind))].sort((a, b) => b[1] - a[1]).slice(0, limit)) items.push({ t: lab(kind, v), k: T(`k_${kind}`), n, run: () => { resetFilters({ [kind]: [v] }); go('ringkasan'); } }); };
  add('th', 40); add('gk', 60); add('maj', 60); add('hk', 120); add('kpp', 80); add('wp', 400); add('tax', 12);
  return items;
}
let cmdAll = []; let cmdSel = 0; let cmdShown = [];
function drawCmd() {
  const q = $('#cmdIn').value.toLowerCase().trim(); const toks = q.split(/\s+/).filter(Boolean);
  cmdShown = cmdAll.filter((x) => toks.every((t) => x.t.toLowerCase().includes(t) || x.k.toLowerCase().includes(t))).slice(0, 9);
  if (/^\d{3,6}$/.test(q)) st.recs.forEach((r, i) => { if (cmdShown.length < 12 && (r.no || '').includes(q)) cmdShown.push({ t: `${putNo(r)} · ${r.wp || ''}`, k: T('cmd_rul'), run: () => openRuling(i) }); });
  cmdSel = Math.min(cmdSel, Math.max(0, cmdShown.length - 1));
  $('#cmdList').replaceChildren(...cmdShown.map((x, i) => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'option'); b.setAttribute('aria-selected', i === cmdSel); b.innerHTML = `<span>${esc(x.t)}</span><small>${esc(x.k)}${x.n ? ` · ${F().n(x.n)}` : ''}</small>`; b.onclick = () => { closeCmd(); x.run(); }; return b; }));
}
function openCmd() { cmdAll = cmdItems(); cmdSel = 0; $('#cmd').hidden = false; $('#cmdIn').value = ''; $('#cmdIn').placeholder = T('cmd_ph'); drawCmd(); $('#cmdIn').focus(); $('#cmdIn').oninput = () => { cmdSel = 0; drawCmd(); }; $('#cmdIn').onkeydown = (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); cmdSel = Math.min(cmdSel + 1, cmdShown.length - 1); drawCmd(); } else if (e.key === 'ArrowUp') { e.preventDefault(); cmdSel = Math.max(cmdSel - 1, 0); drawCmd(); } else if (e.key === 'Enter' && cmdShown[cmdSel]) { e.preventDefault(); const x = cmdShown[cmdSel]; closeCmd(); x.run(); } }; $('[data-x]', $('#cmd')).onclick = closeCmd; }
function closeCmd() { $('#cmd').hidden = true; }

// ---------- mutu hasil baca dan keterangan istilah otomatis ----------
function qualityCard(recs) {
  const f = F(); const n = recs.length || 1; const rows = [['wp', (r) => r.wp], ['out', (r) => r.out !== 'lain'], ['val', (r) => r.val], ['hk', (r) => r.hk], ['tgl', (r) => r.tgl], ['kpp', (r) => r.kpp], ['masa', (r) => r.masa], ['zone', (r) => r.zone]];
  const avg = recs.reduce((a, r) => a + (r.q || 0), 0) / n; const fix = recs.reduce((a, r) => a + (r.cl ? r.cl.rule + r.cl.auto : 0), 0); const jk = recs.reduce((a, r) => a + (r.cl ? r.cl.junk : 0), 0);
  return `<section class="card glass"><details><summary>${T('qd_h')}: ${f.pct(avg / 100)}</summary><p class="note mt">${T('qd_note')} ${f.n(fix)} ${T('qd_fix')}, ${f.n(jk)} ${T('qd_junk')}, ${f.n(st.merged || 0)} ${T('qd_merge')}.</p><div class="rlist">${rows.map(([k, fn]) => { const c = recs.filter(fn).length; return `<div class="rrow"><span class="rk">${T(`qd_${k}`)}</span><span class="rt"></span><span class="rb"><i style="width:${c / n * 100}%"></i></span><span class="rn">${f.pct(c / n)}</span></div>`; }).join('')}</div></details></section>`;
}
const ALIAS = { id: [['selang 95%', 'ci'], ['harga transfer', 'tp'], ['transfer pricing', 'tp'], ['putusan berseri', 'seri'], ['afiliasi', 'hi'], ['q =', 'q'], ['mutu hasil baca', 'mutu'], ['kantor pajak', 'kpp'], ['pajak masukan', 'pm'], ['dipertahankan', 'dipertahankan'], ['bertahan', 'dipertahankan']], en: [['95% interval', 'ci'], ['upheld', 'dipertahankan'], ['q =', 'q'], ['serial rulings', 'seri'], ['affiliates', 'hi']] };
function annotate(root) {
  if (st.greLang !== st.lang) {
    const map = new Map(); for (const k of Object.keys(GLOSS)) { const t = gl(k, st.lang).t; map.set(t.replace(/\s*\(.*\)/, '').toLowerCase(), k); const ab = t.match(/\(([^)]+)\)/); if (ab) map.set(ab[1].toLowerCase(), k); }
    for (const [a, k] of ALIAS[st.lang]) map.set(a, k);
    st.gmap = map; st.gre = new RegExp(`(?<![\\w-])(${[...map.keys()].sort((a, b) => b.length - a.length).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\w-])`, 'i'); st.greLang = st.lang;
  }
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement.closest('.g, button, a, input, select, textarea, svg, pre, h1, label, summary, .full, .amar, .par, .tag, nav') || n.nodeValue.trim().length < 3 ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  const nodes = []; while (w.nextNode()) nodes.push(w.currentNode); const used = new Map(); let count = 0;
  for (const n of nodes) {
    if (count > 80) break; const m = st.gre.exec(n.nodeValue); if (!m) continue; const k = st.gmap.get(m[1].toLowerCase()); const scope = n.parentElement.closest('.card, section, .msg') || root; const seen = used.get(scope) || used.set(scope, new Set()).get(scope); if (seen.has(k)) continue; seen.add(k);
    const r = n.splitText(m.index); r.splitText(m[1].length); const sp = document.createElement('span'); sp.className = 'g'; sp.tabIndex = 0; sp.dataset.g = k; sp.textContent = r.nodeValue; r.replaceWith(sp); count++;
  }
}
