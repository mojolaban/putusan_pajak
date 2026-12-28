// Grafik SVG dan kanvas buatan sendiri. Tanpa pustaka luar.
const NS = 'http://www.w3.org/2000/svg';
const dark = () => document.body.classList.contains('dark');
const ink = () => (dark() ? '#8f9bff' : '#2b2f7e');
export function s(tag, attrs = {}, kids = []) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  for (const c of [].concat(kids)) el.append(c);
  return el;
}
const tip = () => document.getElementById('tip');
export function bindTip(el, html) {
  el.addEventListener('pointermove', (e) => { const t = tip(); t.innerHTML = typeof html === 'function' ? html() : html; t.hidden = false; const w = t.offsetWidth; t.style.left = `${Math.min(e.clientX + 14, innerWidth - w - 8)}px`; t.style.top = `${e.clientY + 14}px`; });
  el.addEventListener('pointerleave', () => { tip().hidden = true; });
}
const act = (el, fn, label) => { if (!fn) return; el.setAttribute('tabindex', '0'); el.setAttribute('role', 'button'); if (label) el.setAttribute('aria-label', label); el.classList.add('hit'); el.addEventListener('click', fn); el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } }); };

// Kolom bertumpuk. cats: label sumbu x; series: [{label,color,vals[]}]
export function columns(host, { cats, series, onClick, tipFn, pct = false }) {
  const W = 640, H = 260, L = 38, B = 26, T = 8, R = 6;
  const tot = cats.map((_, i) => series.reduce((a, se) => a + se.vals[i], 0));
  const max = pct ? 1 : Math.max(1, ...tot);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart' });
  const y = (v) => T + (H - T - B) * (1 - v / max);
  for (let g = 0; g <= 4; g++) { const v = max * g / 4; svg.append(s('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'grid' }), s('text', { x: L - 6, y: y(v) + 4, class: 'ax', 'text-anchor': 'end' }, pct ? `${Math.round(v * 100)}%` : Math.round(v).toLocaleString('id-ID'))); }
  const bw = Math.min(64, (W - L - R) / cats.length * 0.62);
  cats.forEach((c, i) => {
    const cx = L + (W - L - R) * (i + 0.5) / cats.length; let acc = 0;
    const g = s('g', { class: 'col', style: `--d:${i * 45}ms` });
    series.forEach((se) => { const v = pct ? (tot[i] ? se.vals[i] / tot[i] : 0) : se.vals[i]; if (!v) return; const y1 = y(acc + v); const r = s('rect', { x: cx - bw / 2, y: y1, width: bw, height: Math.max(0, y(acc) - y1 - 1), fill: se.color, rx: 4 }); if (tipFn) bindTip(r, () => tipFn(c, se, i)); g.append(r); acc += v; });
    act(g, onClick && (() => onClick(c)), String(c));
    svg.append(g, s('text', { x: cx, y: H - 8, class: 'ax', 'text-anchor': 'middle' }, String(c)));
  });
  host.replaceChildren(svg);
}

// Batang mendatar bertumpuk. rows: [{key,label,n,parts:[{color,v,label}],note}]
export function hbars(host, { rows, onClick, max }) {
  max ??= Math.max(1, ...rows.map((r) => r.n));
  const wrap = document.createElement('div'); wrap.className = 'hbars';
  rows.forEach((r, i) => {
    const row = document.createElement(onClick ? 'button' : 'div'); row.className = 'hbar'; row.style.setProperty('--d', `${Math.min(i * 30, 300)}ms`); if (r.note) row.classList.add('wide');
    if (onClick) { row.type = 'button'; row.addEventListener('click', () => onClick(r.key)); }
    const lab = document.createElement('span'); lab.className = 'hl'; lab.textContent = r.label;
    const track = document.createElement('span'); track.className = 'ht';
    const fill = document.createElement('span'); fill.className = 'hf'; fill.style.width = `${Math.max(1.5, r.n / max * 100)}%`;
    for (const p of r.parts) { if (!p.v) continue; const seg = document.createElement('i'); seg.style.flex = p.v; seg.style.background = p.color; bindTip(seg, `<b>${r.label}</b><br>${p.label}: ${p.v.toLocaleString('id-ID')} (${Math.round(p.v / r.n * 100)}%)`); fill.append(seg); }
    track.append(fill);
    const val = document.createElement('span'); val.className = 'hv'; val.textContent = r.note ?? r.n.toLocaleString('id-ID');
    row.append(lab, track, val); wrap.append(row);
  });
  host.replaceChildren(wrap);
}

export function donut(host, { parts, center, sub, onClick }) {
  const R = 78, r = 52, C = 90; const tot = parts.reduce((a, p) => a + p.v, 0) || 1;
  const svg = s('svg', { viewBox: '0 0 180 180', class: 'chart donut' }); let a0 = -Math.PI / 2;
  parts.forEach((p, i) => {
    if (!p.v) return; const a1 = a0 + Math.max(0.0001, p.v / tot * Math.PI * 2 - 0.02); const big = a1 - a0 > Math.PI ? 1 : 0;
    const pt = (a, rad) => `${C + rad * Math.cos(a)} ${C + rad * Math.sin(a)}`;
    const path = s('path', { d: `M${pt(a0, R)}A${R} ${R} 0 ${big} 1 ${pt(a1, R)}L${pt(a1, r)}A${r} ${r} 0 ${big} 0 ${pt(a0, r)}Z`, fill: p.color, class: 'arc', style: `--d:${i * 60}ms` });
    bindTip(path, `<b>${p.label}</b><br>${p.v.toLocaleString('id-ID')} (${(p.v / tot * 100).toFixed(1)}%)`); act(path, onClick && (() => onClick(p.key)), p.label);
    svg.append(path); a0 = a1 + 0.02;
  });
  svg.append(s('text', { x: C, y: C + 2, class: 'dc', 'text-anchor': 'middle' }, center), s('text', { x: C, y: C + 20, class: 'ax', 'text-anchor': 'middle' }, sub));
  host.replaceChildren(svg);
}

// Peta panas: nilai 0..1 atau null.
export function heat(host, { rows, cols, cell, onClick }) {
  const tbl = document.createElement('table'); tbl.className = 'heat';
  const hr = tbl.createTHead().insertRow(); hr.append(document.createElement('th'));
  cols.forEach((c) => { const th = document.createElement('th'); th.textContent = c.label; th.scope = 'col'; hr.append(th); });
  const tb = tbl.createTBody();
  rows.forEach((r, i) => {
    const tr = tb.insertRow(); const th = document.createElement('th'); th.textContent = r.label; th.scope = 'row'; tr.append(th);
    cols.forEach((c, j) => {
      const td = tr.insertCell(); const v = cell(r, c); if (!v) return;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'hc'; b.style.setProperty('--d', `${Math.min((i + j) * 18, 300)}ms`);
      // skala divergen: merah bata (rendah) ke hijau toska (tinggi), netral di 50%
      const t = v.p; const a = 0.1 + Math.abs(t - 0.5) * 1.7; const col = t >= 0.5 ? `rgba(${dark() ? '143,155,255' : '43,47,126'},${a})` : `rgba(229,72,77,${a})`; if (a > 0.55) b.style.color = dark() && t >= 0.5 ? '#10133a' : '#fff';
      b.style.background = col; b.textContent = `${Math.round(t * 100)}`; bindTip(b, `<b>${r.label}</b> × ${c.label}<br>${Math.round(t * 100)}% (${v.k}/${v.n})`);
      b.addEventListener('click', () => onClick(r, c)); td.append(b);
    });
  });
  host.replaceChildren(tbl);
}

// Plot hutan untuk rasio odds (skala log).
export function forest(host, { rows, onClick }) {
  const W = 680, rowH = 30, L = 280, R = 64, T = 22; const H = T + rows.length * rowH + 8;
  const lo = Math.min(0.25, ...rows.map((r) => r.lo)); const hi = Math.max(4, ...rows.map((r) => r.hi));
  const x = (v) => L + (W - L - R) * (Math.log(Math.max(lo, Math.min(hi, v))) - Math.log(lo)) / (Math.log(hi) - Math.log(lo));
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart' });
  for (const g of [0.25, 0.5, 1, 2, 4].filter((v) => v >= lo && v <= hi)) svg.append(s('line', { x1: x(g), x2: x(g), y1: T - 4, y2: H - 6, class: g === 1 ? 'grid one' : 'grid' }), s('text', { x: x(g), y: 12, class: 'ax', 'text-anchor': 'middle' }, String(g).replace('.', ',')));
  rows.forEach((r, i) => {
    const cy = T + i * rowH + rowH / 2; const sig = r.p < 0.05; const col = !sig ? '#a9aec8' : r.or > 1 ? ink() : '#e5484d';
    const g = s('g', { class: 'frow', style: `--d:${Math.min(i * 40, 400)}ms` }, [
      s('text', { x: L - 12, y: cy + 4, class: 'fl', 'text-anchor': 'end' }, r.label),
      s('line', { x1: x(r.lo), x2: x(r.hi), y1: cy, y2: cy, stroke: col, 'stroke-width': 2, 'stroke-linecap': 'round' }),
      s('circle', { cx: x(r.or), cy, r: sig ? 5.5 : 4, fill: col }),
      s('text', { x: W - R + 10, y: cy + 4, class: 'ax' }, r.or.toFixed(2).replace('.', ',')),
    ]);
    bindTip(g, r.tip); act(g, onClick && (() => onClick(r.key)), r.label); svg.append(g);
  });
  host.replaceChildren(svg);
}

// Sebaran titik di kanvas, dengan label kelompok dan animasi masuk.
export function scatter(canvas, { xy, color, n, onHover, onClick, dim, labels = [] }) {
  const dpr = Math.min(2, devicePixelRatio || 1); const W = canvas.clientWidth, H = canvas.clientHeight;
  canvas.width = W * dpr; canvas.height = H * dpr; const ctx = canvas.getContext('2d'); ctx.scale(dpr, dpr);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < n; i++) { x0 = Math.min(x0, xy[i * 2]); x1 = Math.max(x1, xy[i * 2]); y0 = Math.min(y0, xy[i * 2 + 1]); y1 = Math.max(y1, xy[i * 2 + 1]); }
  const pad = 30; const sx = (v) => pad + (W - 2 * pad) * (v - x0) / (x1 - x0 || 1); const sy = (v) => pad + (H - 2 * pad) * (v - y0) / (y1 - y0 || 1);
  const px = new Float32Array(n), py = new Float32Array(n); for (let i = 0; i < n; i++) { px[i] = sx(xy[i * 2]); py[i] = sy(xy[i * 2 + 1]); }
  const rad = n > 3000 ? 1.8 : n > 800 ? 2.6 : 3.8; let hover = -1;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches; const t0 = performance.now();
  function draw(now) {
    const k = still ? 1 : Math.min(1, (now - t0) / 800); const e = 1 - (1 - k) ** 3;
    ctx.clearRect(0, 0, W, H);
    for (let i = 0; i < n; i++) { ctx.globalAlpha = dim && dim(i) ? 0.1 : 0.9; ctx.fillStyle = color(i); ctx.beginPath(); ctx.arc(W / 2 + (px[i] - W / 2) * e, H / 2 + (py[i] - H / 2) * e, rad, 0, 6.3); ctx.fill(); }
    ctx.globalAlpha = Math.max(0, (k - 0.6) / 0.4); ctx.font = '700 12px Jakarta, system-ui, sans-serif'; ctx.textBaseline = 'middle';
    const placed = [];
    for (const l of labels) {
      const w = ctx.measureText(l.text).width + 16; let x = Math.max(6, Math.min(W - w - 6, sx(l.x) - w / 2)); let y = Math.max(6, Math.min(H - 28, sy(l.y) - 11));
      for (let t = 0; t < 8 && placed.some((p) => x < p.x + p.w + 4 && x + w + 4 > p.x && y < p.y + 26 && y + 26 > p.y); t++) y = y + 26 > H - 28 ? y - 52 : y + 26;
      placed.push({ x, y, w }); ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.beginPath(); ctx.roundRect(x, y, w, 22, 11); ctx.fill(); ctx.fillStyle = l.color || '#1b1f5c'; ctx.beginPath(); ctx.arc(x + 9, y + 11, 3.5, 0, 6.3); ctx.fill(); ctx.fillStyle = '#1b1f5c'; ctx.fillText(l.text, x + 16, y + 11.5, w - 20);
    }
    ctx.globalAlpha = 1;
    if (hover >= 0) { ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(px[hover], py[hover], rad + 4, 0, 6.3); ctx.stroke(); }
    if (k < 1) requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
  const near = (e) => { const b = canvas.getBoundingClientRect(); const mx = e.clientX - b.left, my = e.clientY - b.top; let best = -1, bd = 120; for (let i = 0; i < n; i++) { if (dim && dim(i)) continue; const d = (px[i] - mx) ** 2 + (py[i] - my) ** 2; if (d < bd) { bd = d; best = i; } } return best; };
  canvas.onpointermove = (e) => { const i = near(e); if (i !== hover) { hover = i; draw(performance.now()); } const t = tip(); if (i >= 0) { t.innerHTML = onHover(i); t.hidden = false; t.style.left = `${Math.min(e.clientX + 14, innerWidth - t.offsetWidth - 8)}px`; t.style.top = `${e.clientY + 14}px`; canvas.style.cursor = 'pointer'; } else { t.hidden = true; canvas.style.cursor = ''; } };
  canvas.onpointerleave = () => { tip().hidden = true; hover = -1; draw(performance.now()); };
  canvas.onclick = (e) => { const i = near(e); if (i >= 0) onClick(i); };
}

// Diagram alur tiga kolom (jenis pajak → kelompok tema → hasil). cols: [[{id,label,color,v}]], links: [{s,t,v,color}]
export function alluvial(host, { cols, links, onClick, fmtN }) {
  const W = 940, H = 360, L = 118, R = 176, nw = 12, pad = 9; const xs = [L, (L + W - R) / 2, W - R];
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart flowc' }); const pos = new Map();
  cols.forEach((col, ci) => { const tot = col.reduce((a, n) => a + n.v, 0) || 1; const scale = (H - 16 - pad * (col.length - 1)) / tot; let y = 8; for (const n of col) { const h = Math.max(2, n.v * scale); pos.set(n.id, { x: xs[ci], y, h, o: 0, i: 0, scale, n, ci }); y += h + pad; } });
  const gl = s('g'); svg.append(gl);
  [...links].sort((a, b) => pos.get(a.s).y - pos.get(b.s).y || pos.get(a.t).y - pos.get(b.t).y).forEach((l, i) => {
    const a = pos.get(l.s), b = pos.get(l.t); if (!a || !b || !l.v) return; const h0 = l.v * a.scale, h1 = l.v * b.scale; const x0 = a.x + nw, x1 = b.x; const y0 = a.y + a.o, y1 = b.y + b.i; a.o += h0; b.i += h1; const mx = (x0 + x1) / 2;
    const p = s('path', { d: `M${x0} ${y0}C${mx} ${y0} ${mx} ${y1} ${x1} ${y1}L${x1} ${y1 + h1}C${mx} ${y1 + h1} ${mx} ${y0 + h0} ${x0} ${y0 + h0}Z`, fill: l.color, class: 'fl-link', style: `--d:${Math.min(i * 12, 500)}ms`, 'data-s': l.s, 'data-t': l.t });
    bindTip(p, `<b>${a.n.label}</b> → <b>${b.n.label}</b><br>${fmtN(l.v)}`); gl.append(p);
  });
  for (const p of pos.values()) {
    const g = s('g', { class: 'fl-node' }, [s('rect', { x: p.x, y: p.y, width: nw, height: p.h, rx: 4, fill: p.n.color }), s('text', { x: p.ci === 0 ? p.x - 8 : p.x + nw + 8, y: p.y + p.h / 2 + 4, 'text-anchor': p.ci === 0 ? 'end' : 'start', class: 'fl-lab' }, p.n.label), s('text', { x: p.ci === 0 ? p.x - 8 : p.x + nw + 8, y: p.y + p.h / 2 + 18, 'text-anchor': p.ci === 0 ? 'end' : 'start', class: 'ax' }, p.h > 26 ? fmtN(p.n.v) : '')]);
    g.addEventListener('pointerenter', () => { svg.classList.add('hot'); gl.querySelectorAll('path').forEach((x) => x.classList.toggle('on', x.dataset.s === p.n.id || x.dataset.t === p.n.id)); });
    g.addEventListener('pointerleave', () => svg.classList.remove('hot'));
    if (onClick && p.n.click) { g.classList.add('hit'); g.setAttribute('tabindex', '0'); g.setAttribute('role', 'button'); g.setAttribute('aria-label', p.n.label); const go = () => onClick(p.n); g.addEventListener('click', go); g.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); }); }
    svg.append(g);
  }
  host.replaceChildren(svg);
}

// Grafik temuan: sumbu datar selisih poin persentase, sumbu tegak kekuatan bukti. pts: [{x,p,n,color,label,tip,key,solid}]
export function volcano(host, { pts, xl, yl, onClick }) {
  const W = 940, H = 400, L = 46, R = 16, T = 16, B = 44; const mx = Math.max(0.15, ...pts.map((p) => Math.abs(p.x))) * 1.12; const yv = (p) => Math.min(8, -Math.log10(p)); const my = Math.max(3, ...pts.map((p) => yv(p.p))) * 1.08;
  const X = (v) => L + (W - L - R) * (v + mx) / (2 * mx); const Y = (v) => T + (H - T - B) * (1 - v / my);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart' });
  for (const g of [-0.4, -0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3, 0.4].filter((v) => Math.abs(v) <= mx)) svg.append(s('line', { x1: X(g), x2: X(g), y1: T, y2: H - B, class: g === 0 ? 'grid one' : 'grid' }), s('text', { x: X(g), y: H - B + 16, class: 'ax', 'text-anchor': 'middle' }, `${g > 0 ? '+' : ''}${Math.round(g * 100)}`));
  svg.append(s('text', { x: L, y: H - 6, class: 'ax' }, `← ${xl[0]}`), s('text', { x: W - R, y: H - 6, class: 'ax', 'text-anchor': 'end' }, `${xl[1]} →`), s('text', { x: 12, y: T + 4, class: 'ax', transform: `rotate(-90 12 ${T + 4})`, 'text-anchor': 'end' }, yl));
  const placed = [];
  [...pts].sort((a, b) => b.n - a.n).forEach((p, i) => {
    const cx = X(p.x), cy = Y(yv(p.p)); const r = Math.max(4, Math.min(22, 3 + Math.sqrt(p.n) * 0.9));
    const c = s('circle', { cx, cy, r, fill: p.solid ? p.color : 'none', stroke: p.color, 'stroke-width': 1.6, 'fill-opacity': 0.78, class: 'vdot', style: `--d:${Math.min(i * 8, 600)}ms`, tabindex: 0, role: 'button', 'aria-label': p.label });
    bindTip(c, p.tip); const go = () => onClick(p); c.addEventListener('click', go); c.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); }); svg.append(c);
  });
  pts.filter((p) => p.solid).sort((a, b) => a.p - b.p).slice(0, 12).forEach((p) => {
    const cx = X(p.x), cy = Y(yv(p.p)); const right = cx < W / 2; const tx = right ? cx + 12 : cx - 12; let ty = cy + 4; const w = p.label.length * 6.4;
    for (let t = 0; t < 10 && placed.some((q) => Math.abs(q.y - ty) < 14 && Math.abs(q.x - tx) < Math.max(q.w, w)); t++) ty -= 14;
    if (ty < T + 8) return; placed.push({ x: tx, y: ty, w }); svg.append(s('text', { x: tx, y: ty, class: 'vlab', 'text-anchor': right ? 'start' : 'end' }, p.label.length > 34 ? `${p.label.slice(0, 33)}…` : p.label));
  });
  host.replaceChildren(svg);
}
