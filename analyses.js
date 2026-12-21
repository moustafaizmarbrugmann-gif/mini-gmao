/* Mini GMAO · analyses des relevés de rondes (étape B3.4)
   Jusqu'à 12 courbes (ronde + paramètre), 2 axes, période, comparaison N-1, modes valeur / consommation / total.
   Détections : hors seuil, rondes manquantes, valeur figée (≥ 5 identiques), saut anormal (z > 3), dérive + prévision.
   Vues enregistrées : personnelles ou partagées (publication avec le niveau complet sur les rondes). */
window.ANA = (() => {
  let C, $, esc, chart = null;
  const VUES = [];
  const COLS = ['#0B57D0', '#c62828', '#1b7f3b', '#b45309', '#6b3fa0', '#00838f', '#ad1457', '#5d4037', '#f9a825', '#283593', '#2e7d32', '#ef6c00'];
  const st = { kind: 'courbes', series: [], per: '30', d1: '', d2: '', cmp: false, vue: '', pick: { f: '', k: '', r: '' }, A: { f: '', k: '' }, B: { f: '', k: '' }, rep: 'tech', chart: 'doughnut', year: 0 };
  function init(ctx, vues) { C = ctx; ({ $, esc } = ctx); VUES.length = 0; VUES.push(...(vues || [])); }
  const R = () => window.RND, num = v => R().num(v), DAY = 864e5;
  const iso = d => C.iso(d), fr = d => C.fr(d);

  /* ---------- paramètres disponibles ---------- */
  function params(fk) {
    const f = R().F(fk); if (!f) return [];
    if (f.layout === 'table') return f.columns.map(c => ({ key: c.key, label: c.label, unit: c.unit || (c.label.match(/\(([^)]+)\)\s*$/) || [])[1] || '', min: c.min, max: c.max, table: true }));
    return R().flat(f).filter(x => !['textarea', 'time', 'select', 'checkbox', 'radio'].includes(x.type)).map(x => ({ key: x.key, label: (x.sec?.title ? x.sec.title + ' › ' : '') + x.label, unit: x.unit || '', min: x.min, max: x.max }));
  }
  const rowsOf = fk => { const f = R().F(fk); return f?.layout === 'table' ? (f.rows || []).map(r => r.nom).filter(Boolean) : []; };
  const pInfo = s => params(s.f).find(p => p.key === s.k) || { key: s.k, label: s.k, unit: '' };
  const sLabel = s => `${R().F(s.f)?.nom || s.f} › ${s.r ? s.r + ' › ' : ''}${pInfo(s).label}`;

  /* ---------- période ---------- */
  function range() {
    const t = new Date(C.TODAY); t.setHours(23, 59, 59, 0);
    if (st.per === 'libre' && st.d1 && st.d2) return [new Date(st.d1 + 'T00:00').getTime(), new Date(st.d2 + 'T23:59:59').getTime()];
    const n = { '7': 7, '30': 30, '90': 91, '365': 365 }[st.per] || 30; return [t.getTime() - n * DAY + 1000, t.getTime()];
  }

  /* ---------- points bruts d'une courbe ---------- */
  function raw(s, shift = 0) {
    return R()._hist().filter(h => h.form === s.f).map(h => {
      let v; if (s.r != null && s.r !== '') { const row = (h.rows || []).find(x => x.nom === s.r); v = num(row?.[s.k]); } else v = num(h.vals?.[s.k]);
      const tm = /^\d{1,2}:\d{2}/.test(h.heure || '') ? h.heure.slice(0, 5) : '12:00';
      return { x: new Date(h.date + 'T' + tm).getTime() + shift, y: v, h };
    }).filter(p => p.y != null && !isNaN(p.x)).sort((a, b) => a.x - b.x);
  }
  /* valeur, consommation (Δ ÷ jours), total par semaine / mois */
  function transform(P, mode) {
    if (mode === 'conso') { const o = []; for (let i = 1; i < P.length; i++) { const dj = (P[i].x - P[i - 1].x) / DAY, d = P[i].y - P[i - 1].y; if (dj <= 0 || d < 0) continue; o.push({ x: P[i].x, y: +(d / dj).toFixed(4), h: P[i].h, calc: `(${fmt(P[i].y)} − ${fmt(P[i - 1].y)}) ÷ ${fmt(dj)} j` }); } return o; }
    if (mode === 'sumW' || mode === 'sumM') { const G = new Map(); P.forEach(p => { const d = new Date(p.x); let k; if (mode === 'sumM') k = new Date(d.getFullYear(), d.getMonth(), 1).getTime(); else { const m = new Date(d); m.setHours(12, 0, 0, 0); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); k = m.getTime(); } G.set(k, (G.get(k) || 0) + p.y); });
      return [...G].sort((a, b) => a[0] - b[0]).map(([x, y]) => ({ x, y: +y.toFixed(3) })); }
    return P;
  }
  const fmt = v => v == null ? '—' : String(Math.round(v * 1000) / 1000).replace('.', ',').replace('-', '−');
  const fp = v => v < 0 ? '(' + fmt(v) + ')' : fmt(v);

  /* ---------- détections ---------- */
  function analyse(s, P, info) {
    const out = { hs: [], fig: [], saut: [], derive: null };
    if (s.mode && s.mode !== 'val') return out;
    P.forEach((p, i) => { if ((info.min != null && p.y < info.min) || (info.max != null && p.y > info.max)) out.hs.push(i); });
    for (let i = 0; i < P.length;) { let j = i; while (j + 1 < P.length && P[j + 1].y === P[i].y) j++; if (j - i + 1 >= 5) { for (let k = i; k <= j; k++) out.fig.push(k); out.figRuns = (out.figRuns || 0) + 1; } i = j + 1; }
    const D = P.slice(1).map((p, i) => p.y - P[i].y);
    if (D.length >= 8) { const m = D.reduce((a, b) => a + b, 0) / D.length, sd = Math.sqrt(D.reduce((a, b) => a + (b - m) ** 2, 0) / (D.length - 1));
      if (sd > 0) D.forEach((d, i) => { const z = Math.abs(d - m) / sd; if (z > 3) out.saut.push({ i: i + 1, z: +z.toFixed(1), d, m, sd }); }); }
    if (P.length >= 5) { const x0 = P[0].x, X = P.map(p => (p.x - x0) / DAY), Y = P.map(p => p.y), n = X.length, mx = X.reduce((a, b) => a + b) / n, my = Y.reduce((a, b) => a + b) / n;
      const sxx = X.reduce((a, x) => a + (x - mx) ** 2, 0), sxy = X.reduce((a, x, i) => a + (x - mx) * (Y[i] - my), 0), syy = Y.reduce((a, y) => a + (y - my) ** 2, 0);
      if (sxx > 0) { const b = sxy / sxx, r2 = syy > 0 ? (sxy * sxy) / (sxx * syy) : 0, last = P[n - 1].y; let cross = null;
        if (b < 0 && info.min != null && last > info.min) cross = { lim: info.min, j: (info.min - last) / b, kind: 'min' };
        if (b > 0 && info.max != null && last < info.max) cross = { lim: info.max, j: (info.max - last) / b, kind: 'max' };
        out.derive = { b, r2, mois: b * 30.44, last, cross, a: my - b * mx, x0 }; } }
    return out;
  }
  /* rondes manquantes selon la fréquence écrite sur la ronde */
  function missing(fk, [t0, t1]) { /* à partir de la première ronde enregistrée */
    const f = R().F(fk), q = [f?.periode, f?.freq, f?.nom].filter(Boolean).join(' ').toLowerCase(), HH = R()._hist().filter(h => h.form === fk), done = new Set(HH.map(h => h.date)), out = [], end = Math.min(t1, new Date(C.TODAY).setHours(23, 59, 59, 0));
    if (!HH.length) return out; const first = new Date(HH.map(h => h.date).sort()[0] + 'T00:00').getTime(); t0 = Math.max(t0, first);
    /* périodicité : samedi / hebdomadaire d'abord, sinon quotidienne (lundi-vendredi) pour les rondes d'équipe */
    if (/quotid|journ|équipe|equipe|matin|soir/.test(q) && !/samedi|hebdo|semaine/.test(q)) for (let t = new Date(t0).setHours(0, 0, 0, 0); t <= end; t += DAY) { const d = new Date(t), w = d.getDay(); if (w && w < 6 && !done.has(iso(d))) out.push([t, t + DAY]); }
    else if (/hebdo|samedi|semaine/.test(q)) { const m = new Date(t0); m.setHours(0, 0, 0, 0); m.setDate(m.getDate() - ((m.getDay() + 6) % 7)); for (let t = m.getTime(); t <= end; t += 7 * DAY) { let ok = false; for (let k = 0; k < 7; k++) if (done.has(iso(new Date(t + k * DAY)))) ok = true; if (!ok && t + 7 * DAY <= end + DAY) out.push([Math.max(t, t0), t + 7 * DAY]); } }
    return out;
  }

  /* ---------- écran ---------- */
  function tabs(on) { const h = $('#main h1'); if (!h) return; const row = h.closest('.row') || h; const K = k => !!(window.can && window.can(k)); row.insertAdjacentHTML('afterend', `<div class="tabs">${K('ronde.rel') || K('ronde.hist') ? `<button data-anat="rel" class="${on === 'rel' ? 'on' : ''}">Relevés</button>` : ''}${K('ronde.ana') ? `<button data-anat="ana" class="${on === 'ana' ? 'on' : ''}">Analyses</button>` : ''}${K('ronde.etat') ? `<button data-anat="etat" class="${on === 'etat' ? 'on' : ''}">État des rondes</button>` : ''}${K('ronde.param') ? `<button data-anat="conf" class="${on === 'conf' ? 'on' : ''}">⚙ Configuration</button>` : ''}</div>`); }
  const myId = () => C.meId(), canPub = () => !!(window.can && window.can('ronde.ana.pub')), canVue = () => !!(window.can && window.can('ronde.ana.vue'));
  const myVues = () => VUES.filter(v => v.shared || v.owner === myId() || canPub());
  function render() {
    if (st.kind !== 'courbes') return renderX();
    const forms = (R()._dump().order || []).filter(k => R().F(k)), pf = st.pick.f || forms[0] || '', PP = params(pf), RW = rowsOf(pf), V = myVues();
    $('#main').innerHTML = `<div class="row"><h1 style="flex:1">Rondes</h1></div>
      <div class="card">${kindBar()}<div class="row" style="flex-wrap:wrap;gap:6px"><select id="an_v" style="max-width:260px"><option value="">— Vues enregistrées (${V.length}) —</option>${V.sort((a, b) => (b.shared - a.shared) || a.nom.localeCompare(b.nom, 'fr')).map(v => `<option value="${v.id}" ${v.id === st.vue ? 'selected' : ''}>${v.shared ? '👥 ' : '👤 '}${esc(v.nom)}</option>`).join('')}</select>
        ${canVue() ? `<button class="btn sec s" data-an="save">Enregistrer la vue</button>${st.vue ? `<button class="btn sec s" data-an="del">Supprimer</button>` : ''}` : ''}<span class="sp"></span><button class="btn sec s" data-an="png">Image</button><button class="btn sec s" data-an="csv">CSV</button></div>
        <div class="row" style="flex-wrap:wrap;gap:6px;margin-top:10px">${[['7', '7 j'], ['30', '30 j'], ['90', '3 mois'], ['365', '12 mois'], ['libre', 'Dates…']].map(([k, l]) => `<button class="btn ${st.per === k ? '' : 'sec'} s" data-anp="${k}">${l}</button>`).join('')}
        ${st.per === 'libre' ? `<input type="date" id="an_d1" value="${st.d1}" style="max-width:160px"> → <input type="date" id="an_d2" value="${st.d2}" style="max-width:160px">` : ''}<label class="row" style="gap:6px;margin-left:8px"><input type="checkbox" id="an_cmp" ${st.cmp ? 'checked' : ''} style="width:18px;height:18px"> comparer à l'année précédente</label></div></div>
      <div class="card"><h3 style="margin:0 0 6px">Courbes (${st.series.length}/12)</h3>
        ${st.series.map((s, i) => `<div class="row" style="gap:6px;flex-wrap:wrap;border-bottom:1px solid var(--line);padding:6px 0"><span class="dot" style="background:${s.c};width:14px;height:14px"></span><span style="flex:1;min-width:180px">${esc(sLabel(s))}${pInfo(s).unit ? ` <span class="unit">${esc(pInfo(s).unit)}</span>` : ''}</span>
          <select data-ans="${i}" data-k="mode" style="max-width:170px">${[['val', 'Valeur relevée'], ['conso', 'Consommation / jour'], ['sumW', 'Total par semaine'], ['sumM', 'Total par mois']].map(([k, l]) => `<option value="${k}" ${s.mode === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
          <select data-ans="${i}" data-k="sty" style="max-width:120px" aria-label="Type de graphique">${[['line', 'Courbe'], ['pts', 'Points'], ['bar', 'Bâtons'], ['aire', 'Aire']].map(([k, l]) => `<option value="${k}" ${(s.sty || 'line') === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
          <select data-ans="${i}" data-k="ax" style="max-width:130px"><option value="y" ${s.ax !== 'y1' ? 'selected' : ''}>Axe gauche</option><option value="y1" ${s.ax === 'y1' ? 'selected' : ''}>Axe droit</option></select><button class="btn sec s" data-anx="${i}" aria-label="Retirer">✕</button></div>`).join('') || '<p class="mut">Ajoutez une première courbe ci-dessous.</p>'}
        ${st.series.length < 12 ? `<div class="row" style="gap:6px;flex-wrap:wrap;margin-top:8px"><select id="an_f" style="max-width:220px">${forms.map(k => `<option value="${k}" ${k === pf ? 'selected' : ''}>${esc(R().F(k).nom || k)}</option>`).join('')}</select>
          ${RW.length ? `<select id="an_r" style="max-width:180px">${RW.map(r => `<option ${r === st.pick.r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select>` : ''}
          <select id="an_k" style="max-width:320px">${PP.map(p => `<option value="${esc(p.key)}" ${p.key === st.pick.k ? 'selected' : ''}>${esc(p.label)}${p.unit ? ' (' + esc(p.unit) + ')' : ''}</option>`).join('') || '<option value="">aucun paramètre</option>'}</select><button class="btn s" data-an="add">+ Ajouter la courbe</button></div>` : ''}</div>
      <div class="card"><div style="position:relative;height:${innerWidth < 700 ? 300 : 400}px"><canvas id="an_c"></canvas></div><div id="an_leg" class="mut" style="font-size:12.5px;margin-top:6px"></div></div>
      <div class="card" id="an_stats"></div>`;
    tabs('ana'); draw();
  }

  /* ---------- graphique ---------- */
  function draw() {
    const cv = $('#an_c'); if (!cv) return; if (chart) { chart.destroy(); chart = null; }
    const [t0, t1] = range(), DS = [], bands = [], miss = [], A = [], css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || '#888';
    const units = { y: new Set(), y1: new Set() };
    st.series.forEach((s, i) => {
      const info = pInfo(s), all = raw(s), P = transform(all.filter(p => p.x >= t0 && p.x <= t1), s.mode || 'val'), an = analyse(s, P, info);
      const unit = s.mode === 'conso' ? (info.unit ? info.unit + '/j' : '/j') : info.unit; if (unit) units[s.ax || 'y'].add(unit);
      const col = s.c, bar = s.mode === 'sumW' || s.mode === 'sumM';
      const pc = P.map((p, k) => an.hs.includes(k) ? '#c62828' : an.saut.some(x => x.i === k) ? '#ef6c00' : an.fig.includes(k) ? '#f9a825' : col);
      const sty = s.sty || 'line', asBar = bar || sty === 'bar';
      DS.push({ label: sLabel(s), data: P, yAxisID: s.ax || 'y', borderColor: col, backgroundColor: asBar ? col + '99' : sty === 'aire' ? col + '33' : col, type: asBar ? 'bar' : 'line', showLine: sty !== 'pts', fill: sty === 'aire' ? 'origin' : false, tension: 0.15, borderWidth: 2, spanGaps: true,
        pointRadius: P.map((p, k) => pc[k] !== col ? 5 : P.length > 120 ? 0 : 2.5), pointBackgroundColor: pc, pointBorderColor: pc, pointStyle: P.map((p, k) => an.saut.some(x => x.i === k) ? 'triangle' : 'circle') });
      if (st.cmp) { const Q = transform(raw(s, 365 * DAY).filter(p => p.x >= t0 && p.x <= t1), s.mode || 'val'); if (Q.length) DS.push({ label: sLabel(s) + ' (année précédente)', data: Q, yAxisID: s.ax || 'y', borderColor: col + '88', backgroundColor: col + '55', borderDash: [6, 4], pointRadius: 0, borderWidth: 1.5, type: bar ? 'bar' : 'line', prev: true }); }
      if ((s.mode || 'val') === 'val' && (info.min != null || info.max != null)) bands.push({ ax: s.ax || 'y', min: info.min, max: info.max, col });
      if (an.derive && P.length >= 5 && an.derive.r2 >= 0.5) { const d = an.derive, f = x => d.a + d.b * ((x - d.x0) / DAY); DS.push({ label: 'tendance', data: [{ x: P[0].x, y: f(P[0].x) }, { x: P[P.length - 1].x, y: f(P[P.length - 1].x) }], yAxisID: s.ax || 'y', borderColor: col, borderDash: [2, 3], borderWidth: 1, pointRadius: 0, trend: true }); }
      if (!miss.some(m => m.f === s.f)) miss.push({ f: s.f, z: missing(s.f, [t0, t1]) });
      A.push({ s, info, P, an, unit });
    });
    const bg = { id: 'bg', beforeDatasetsDraw(c) { const { ctx: g, chartArea: a, scales } = c; g.save();
      miss.forEach(m => m.z.forEach(([u, v]) => { const x1 = scales.x.getPixelForValue(u), x2 = scales.x.getPixelForValue(v); g.fillStyle = 'rgba(120,120,120,.13)'; g.fillRect(Math.max(x1, a.left), a.top, Math.min(x2, a.right) - Math.max(x1, a.left), a.bottom - a.top); }));
      bands.forEach(b => { const sc = scales[b.ax]; if (!sc) return; const y1 = b.max != null ? sc.getPixelForValue(b.max) : a.top, y2 = b.min != null ? sc.getPixelForValue(b.min) : a.bottom; g.fillStyle = b.col + '14'; g.fillRect(a.left, Math.max(a.top, Math.min(y1, y2)), a.right - a.left, Math.min(a.bottom, Math.max(y1, y2)) - Math.max(a.top, Math.min(y1, y2)));
        g.strokeStyle = b.col + '66'; g.setLineDash([4, 4]); [b.min, b.max].forEach(v => { if (v == null) return; const y = sc.getPixelForValue(v); if (y < a.top || y > a.bottom) return; g.beginPath(); g.moveTo(a.left, y); g.lineTo(a.right, y); g.stroke(); }); g.setLineDash([]); });
      g.restore(); } };
    const tick = css('--mut'), grid = css('--line');
    chart = new Chart(cv, { type: 'line', data: { datasets: DS }, plugins: [bg],
      options: { responsive: true, maintainAspectRatio: false, animation: false, parsing: false, interaction: { mode: 'nearest', intersect: false },
        scales: { x: { type: 'linear', min: t0, max: t1, ticks: { color: tick, maxTicksLimit: 8, callback: v => new Date(v).toLocaleDateString('fr-BE', { day: '2-digit', month: '2-digit', ...(t1 - t0 > 200 * DAY ? { year: '2-digit' } : {}) }) }, grid: { color: grid } },
          y: { position: 'left', title: { display: !!units.y.size, text: [...units.y].join(' / '), color: tick }, ticks: { color: tick }, grid: { color: grid } },
          y1: { position: 'right', display: st.series.some(s => s.ax === 'y1'), title: { display: !!units.y1.size, text: [...units.y1].join(' / '), color: tick }, ticks: { color: tick }, grid: { drawOnChartArea: false } } },
        plugins: { legend: { labels: { color: css('--ink'), filter: it => !/^tendance$/.test(it.text), boxWidth: 14 } },
          tooltip: { filter: it => !it.dataset.trend, callbacks: { title: it => it.length ? new Date(it[0].raw.x).toLocaleString('fr-BE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '', label: it => `${it.dataset.label} : ${fmt(it.raw.y)}${it.raw.calc ? '  = ' + it.raw.calc : ''}`, footer: it => it.some(x => x.raw.h) ? 'Clic : ouvrir la ronde' : '' } } },
        onClick: (ev, el) => { const p = el.length && chart.data.datasets[el[0].datasetIndex].data[el[0].index]; if (p && p.h) C.go('ronde', p.h.id); } } });
    $('#an_leg').innerHTML = st.series.length ? `Zone colorée = seuils min/max du paramètre · bandes grises = rondes manquantes · point <b style="color:#c62828">rouge</b> = hors seuil · <b style="color:#ef6c00">▲ orange</b> = saut anormal · <b style="color:#b8860b">jaune</b> = valeur figée · pointillés fins = tendance (si fiable)${st.cmp ? ' · pointillés longs = année précédente' : ''}` : '';
    stats(A, miss, [t0, t1]);
  }
  function stats(A, miss, [t0, t1]) {
    const el = $('#an_stats'); if (!el) return; if (!A.length) { el.innerHTML = '<p class="mut">Aucune courbe.</p>'; return; }
    const al = [];
    const rows = A.map(({ s, info, P, an, unit }) => { const Y = P.map(p => p.y), n = Y.length, mn = n ? Math.min(...Y) : null, mx = n ? Math.max(...Y) : null, avg = n ? Y.reduce((a, b) => a + b, 0) / n : null, last = P[n - 1];
      const d = an.derive, L = sLabel(s);
      if (an.hs.length) al.push(`<b>${esc(L)}</b> : ${an.hs.length} valeur(s) hors seuil [${fmt(info.min)} ; ${fmt(info.max)}]`);
      if (an.figRuns) al.push(`<b>${esc(L)}</b> : ${an.figRuns} série(s) d'au moins 5 valeurs identiques (capteur bloqué ou valeur recopiée ?)`);
      an.saut.slice(0, 3).forEach(x => al.push(`<b>${esc(L)}</b> : saut de ${fmt(x.d)} ${esc(unit)} le ${fr(iso(new Date(P[x.i].x)))} · z = |${fmt(x.d)} − ${fp(x.m)}| ÷ ${fmt(x.sd)} = ${fmt(x.z)} > 3`));
      if (d && d.cross && d.r2 >= 0.5 && d.cross.j <= 365) al.push(`<b>${esc(L)}</b> : dérive de ${fmt(d.mois)} ${esc(unit)}/mois → ${d.cross.kind} ${fmt(d.cross.lim)} atteint dans ≈ ${Math.round(d.cross.j)} j (le ${fr(iso(new Date(Date.now() + d.cross.j * DAY)))}) · calcul : (${fmt(d.cross.lim)} − ${fmt(d.last)}) ÷ ${fp(d.b)} par jour`);
      return `<tr><td><span class="dot" style="background:${s.c}"></span> ${esc(L)}</td><td>${n}</td><td>${fmt(mn)}</td><td>${fmt(mx)}</td><td>${fmt(avg)}</td><td>${last ? fmt(last.y) + ' <span class="mut">' + fr(iso(new Date(last.x))) + '</span>' : '—'}</td><td>${an.hs.length}</td><td>${d ? fmt(d.mois) + ` <span class="mut">(R² ${fmt(d.r2)})</span>` : '—'}</td></tr>`; }).join('');
    const nm = miss.reduce((a, m) => a + m.z.length, 0); if (nm) al.unshift(`${nm} ronde(s)/période(s) sans relevé : ${miss.filter(m => m.z.length).map(m => esc(R().F(m.f)?.nom || m.f) + ' (' + m.z.length + ')').join(', ')}`);
    el.innerHTML = `<h3 style="margin:0 0 6px">Contrôle des relevés</h3>${al.length ? al.map(a => `<div class="alert w" style="margin:4px 0">${a}</div>`).join('') : '<div class="alert">Aucune anomalie détectée sur la période.</div>'}
      <div style="overflow:auto;margin-top:8px"><table><thead><tr><th>Courbe</th><th>Relevés</th><th>Min</th><th>Max</th><th>Moyenne</th><th>Dernier</th><th>Hors seuil</th><th>Pente / mois</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="mut" style="font-size:12.5px;margin-top:6px">Saut anormal : z = |Δ − moyenne des Δ| ÷ écart-type des Δ, signalé si z > 3 (à partir de 8 variations). Tendance : droite des moindres carrés ; prévision affichée si R² ≥ 0,5. Rondes manquantes selon la fréquence de la ronde (quotidienne = lundi à vendredi).</p>`;
  }


  /* ---------- autres analyses : Pareto, répartition, distribution, corrélation, mois par mois, durées ---------- */
  const KINDS = [['courbes', 'Courbes dans le temps'], ['pareto', 'Pareto hors seuil'], ['repart', 'Répartition'], ['distrib', 'Distribution'], ['correl', 'Corrélation'], ['mois', 'Mois par mois'], ['duree', 'Durées']];
  const kindBar = () => `<div class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:10px" role="tablist" aria-label="Type d'analyse">${KINDS.map(([k, l]) => `<button class="btn ${st.kind === k ? '' : 'sec'} s" data-ank="${k}" role="tab" aria-selected="${st.kind === k}">${l}</button>`).join('')}</div>`;
  const perBar = () => `<div class="row" style="flex-wrap:wrap;gap:6px">${[['7', '7 j'], ['30', '30 j'], ['90', '3 mois'], ['365', '12 mois'], ['libre', 'Dates…']].map(([k, l]) => `<button class="btn ${st.per === k ? '' : 'sec'} s" data-anp="${k}">${l}</button>`).join('')}${st.per === 'libre' ? `<input type="date" id="an_d1" value="${st.d1}" style="max-width:160px"> → <input type="date" id="an_d2" value="${st.d2}" style="max-width:160px">` : ''}</div>`;
  const inRange = h => { const [t0, t1] = range(), x = new Date(h.date + 'T12:00').getTime(); return x >= t0 && x <= t1; };
  const HP = () => R()._hist().filter(h => h.etat !== 'Annulée' && h.etat !== 'En cours' && inRange(h));
  const fiches = () => (R()._dump().order || []).filter(k => R().F(k) && R().F(k).layout !== 'table');
  function pick(id, sel) {
    const F0 = fiches(); if (!F0.includes(sel.f)) sel.f = F0[0] || ''; const PP = params(sel.f); if (!PP.some(p => p.key === sel.k)) sel.k = PP[0]?.key || '';
    return `<select data-anpf="${id}" style="max-width:200px" aria-label="Ronde">${F0.map(k => `<option value="${k}" ${k === sel.f ? 'selected' : ''}>${esc(R().F(k).nom)}</option>`).join('')}</select><select data-anpk="${id}" style="max-width:320px" aria-label="Mesure">${PP.map(p => `<option value="${esc(p.key)}" ${p.key === sel.k ? 'selected' : ''}>${esc(p.label)}${p.unit ? ' (' + esc(p.unit) + ')' : ''}</option>`).join('')}</select>`;
  }
  const mean = Y => Y.reduce((a, b) => a + b, 0) / Y.length, sdev = (Y, m) => Y.length > 1 ? Math.sqrt(Y.reduce((a, y) => a + (y - m) ** 2, 0) / (Y.length - 1)) : 0;
  const pc = (a, b) => b ? fmt(Math.round(a / b * 1000) / 10) + ' %' : '—';
  const hm = min => `${Math.floor(min / 60)} h ${String(Math.round(min % 60)).padStart(2, '0')}`;
  function renderX() {
    let ctl = '';
    if (st.kind === 'repart') ctl = `<div class="row" style="flex-wrap:wrap;gap:6px;margin-top:10px"><select id="an_rep" aria-label="Répartition">${[['tech', 'Rondes par technicien'], ['etat', 'Rondes par état (à temps, en retard, pas faites)'], ['ronde', 'Rondes par type'], ['hs', 'Valeurs hors seuil par ronde']].map(([k, l]) => `<option value="${k}" ${st.rep === k ? 'selected' : ''}>${l}</option>`).join('')}</select><select id="an_ch" aria-label="Graphique">${[['doughnut', 'Anneau'], ['pie', 'Tarte'], ['bar', 'Bâtons']].map(([k, l]) => `<option value="${k}" ${st.chart === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`;
    if (st.kind === 'distrib') ctl = `<div class="row" style="flex-wrap:wrap;gap:6px;margin-top:10px">${pick('A', st.A)}</div>`;
    if (st.kind === 'correl') ctl = `<div class="row" style="flex-wrap:wrap;gap:6px;margin-top:10px"><b>X</b> ${pick('A', st.A)}</div><div class="row" style="flex-wrap:wrap;gap:6px;margin-top:6px"><b>Y</b> ${pick('B', st.B)}</div>`;
    if (st.kind === 'mois') { const T = new Date(C.TODAY).getFullYear(); if (!st.year) st.year = T; const Ys = [...new Set([T, ...R()._hist().map(h => +h.date.slice(0, 4))])].sort(); ctl = `<div class="row" style="flex-wrap:wrap;gap:6px;margin-top:10px">${pick('A', st.A)}<select id="an_yr" aria-label="Année">${Ys.map(y => `<option ${y === st.year ? 'selected' : ''}>${y}</option>`).join('')}</select></div>`; }
    $('#main').innerHTML = `<div class="row"><h1 style="flex:1">Rondes</h1></div>
      <div class="card">${kindBar()}${st.kind === 'mois' ? '<p class="mut" style="margin:0">Moyenne de chaque mois de l\'année choisie, comparée au même mois de l\'année précédente.</p>' : perBar()}${ctl}</div>
      <div class="card"><div style="position:relative;height:${innerWidth < 700 ? 300 : 380}px"><canvas id="an_c"></canvas></div><div id="an_leg" class="mut" style="font-size:12.5px;margin-top:6px"></div></div>
      <div class="card" id="an_stats"></div>`;
    tabs('ana'); drawX();
  }
  function drawX() {
    const cv = $('#an_c'); if (!cv) return; if (chart) { chart.destroy(); chart = null; }
    const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || '#888', tick = css('--mut'), grid = css('--line'), ink = css('--ink');
    const base = { responsive: true, maintainAspectRatio: false, animation: false, plugins: { legend: { labels: { color: ink, boxWidth: 14 } } } };
    const ax = (t, o = {}) => ({ ticks: { color: tick }, grid: { color: grid }, title: { display: !!t, text: t, color: tick }, ...o });
    const out = $('#an_stats'), leg = $('#an_leg'), H = HP(); let html = '';
    if (st.kind === 'pareto') {
      const M = new Map(); let N = 0;
      H.forEach(h => { const f = R().F(h.form); (h.alerts || []).forEach(a => { const x = f && f.layout !== 'table' ? R().flat(f).find(y => y.key === a.key) : null, lab = x ? x.label : String(a.txt || a.key).split(' = ')[0], id = h.form + '|' + lab; const o = M.get(id) || { lab, ronde: f?.nom || h.form, n: 0 }; o.n++; M.set(id, o); N++; }); });
      const L = [...M.values()].sort((a, b) => b.n - a.n), T = L.slice(0, 15); let cum = 0; const CU = T.map(o => (cum += o.n, Math.round(cum / N * 1000) / 10));
      let k80 = 0, c2 = 0; for (const o of L) { c2 += o.n; k80++; if (c2 / N >= 0.8) break; }
      chart = new Chart(cv, { type: 'bar', data: { labels: T.map(o => o.lab.length > 28 ? o.lab.slice(0, 27) + '…' : o.lab), datasets: [{ label: 'Hors seuil', data: T.map(o => o.n), backgroundColor: '#c62828cc', yAxisID: 'y' }, { label: '% cumulé', data: CU, type: 'line', borderColor: '#0B57D0', backgroundColor: '#0B57D0', yAxisID: 'y1', tension: 0.2, pointRadius: 3 }] },
        options: { ...base, scales: { x: ax('', { ticks: { color: tick, autoSkip: false, maxRotation: 60 } }), y: ax('Nombre'), y1: ax('% cumulé', { position: 'right', min: 0, max: 100, grid: { drawOnChartArea: false } }) } } });
      leg.innerHTML = N ? `${N} valeur(s) hors seuil sur la période · <b>${k80} champ(s) font 80 % des alertes</b>` : '';
      html = N ? `<h3 style="margin:0 0 6px">Champs les plus souvent hors seuil</h3><div class="scroll"><table><thead><tr><th>#</th><th>Champ</th><th>Ronde</th><th>Hors seuil</th><th>%</th><th>% cumulé</th></tr></thead><tbody>${(() => { let c = 0; return L.map((o, i) => (c += o.n, `<tr><td>${i + 1}</td><td>${esc(o.lab)}</td><td>${esc(o.ronde)}</td><td>${o.n}</td><td>${pc(o.n, N)}</td><td>${pc(c, N)}</td></tr>`)).join(''); })()}</tbody></table></div><div class="formula">% = hors seuil du champ ÷ total des hors seuil. Ex. : ${L[0].n} ÷ ${N} = ${pc(L[0].n, N)}. % cumulé = somme des % jusqu'à cette ligne. Principe de Pareto : traiter d'abord les quelques champs qui font 80 % des alertes.</div>` : '<p class="mut">Aucune valeur hors seuil sur la période.</p>';
    }
    if (st.kind === 'repart') {
      let L = [];
      if (st.rep === 'tech') { const m = new Map(); H.forEach(h => (R().who(h) || '—').split(', ').forEach(p => m.set(p, (m.get(p) || 0) + 1))); L = [...m].sort((a, b) => b[1] - a[1]); }
      if (st.rep === 'ronde') { const m = new Map(); H.forEach(h => { const n = R().F(h.form)?.nom || h.form; m.set(n, (m.get(n) || 0) + 1); }); L = [...m].sort((a, b) => b[1] - a[1]); }
      if (st.rep === 'hs') { const m = new Map(); H.forEach(h => { if (!h.alerts.length) return; const n = R().F(h.form)?.nom || h.form; m.set(n, (m.get(n) || 0) + h.alerts.length); }); L = [...m].sort((a, b) => b[1] - a[1]); }
      if (st.rep === 'etat') { const [t0, t1] = range(), S = R().stats(iso(new Date(t0)), iso(new Date(t1))), T = S.reduce((a, r) => ({ ok: a.ok + r.ok, tard: a.tard + r.tard, ko: a.ko + r.ko, cours: a.cours + r.cours }), { ok: 0, tard: 0, ko: 0, cours: 0 }); L = [['À temps', T.ok], ['En retard', T.tard], ['Pas faites', T.ko], ['En cours', T.cours]].filter(x => x[1]); }
      const N = L.reduce((a, x) => a + x[1], 0), PAL = st.rep === 'etat' ? ['#1b7f3b', '#b45309', '#c62828', '#1a73e8'] : COLS;
      chart = new Chart(cv, { type: st.chart, data: { labels: L.map(x => x[0]), datasets: [{ label: 'Nombre', data: L.map(x => x[1]), backgroundColor: L.map((_, i) => PAL[i % PAL.length]), borderColor: css('--card'), borderWidth: 2 }] },
        options: { ...base, ...(st.chart === 'bar' ? { scales: { x: ax(''), y: ax('Nombre') }, plugins: { legend: { display: false } } } : { plugins: { legend: { position: innerWidth < 700 ? 'bottom' : 'right', labels: { color: ink, boxWidth: 14 } }, tooltip: { callbacks: { label: it => `${it.label} : ${it.raw} (${pc(it.raw, N)})` } } } }) } });
      leg.innerHTML = N ? `Total : ${N}` : '';
      html = N ? `<div class="scroll"><table><thead><tr><th></th><th>Nombre</th><th>%</th></tr></thead><tbody>${L.map((x, i) => `<tr><td><span class="dot" style="background:${PAL[i % PAL.length]}"></span> ${esc(x[0])}</td><td>${x[1]}</td><td>${pc(x[1], N)}</td></tr>`).join('')}<tr style="font-weight:700"><td>Total</td><td>${N}</td><td>100 %</td></tr></tbody></table></div><div class="formula">% = nombre ÷ total. Ex. : ${L[0][1]} ÷ ${N} = ${pc(L[0][1], N)}.${st.rep === 'tech' ? ' Une ronde faite à deux compte pour chacun.' : ''}${st.rep === 'etat' ? ' Même calcul que l\'onglet État des rondes.' : ''}</div>` : '<p class="mut">Aucune donnée sur la période.</p>';
    }
    if (st.kind === 'distrib') {
      const info = pInfo({ f: st.A.f, k: st.A.k }), P = raw({ f: st.A.f, k: st.A.k }).filter(p => inRange(p.h)), Y = P.map(p => p.y), n = Y.length;
      if (n < 3) { leg.innerHTML = ''; out.innerHTML = '<p class="mut">Pas assez de valeurs sur la période (au moins 3).</p>'; return; }
      const m = mean(Y), sd = sdev(Y, m), S = Y.slice().sort((a, b) => a - b), med = n % 2 ? S[(n - 1) / 2] : (S[n / 2 - 1] + S[n / 2]) / 2, lo = S[0], hi = S[n - 1], k = Math.max(3, Math.ceil(Math.log2(n) + 1)), w = (hi - lo) / k || 1;
      const B = [...Array(k)].map((_, i) => ({ a: lo + i * w, b: lo + (i + 1) * w, n: 0 })); Y.forEach(y => { const i = Math.min(k - 1, Math.floor((y - lo) / w)); B[i].n++; });
      const out1 = Y.filter(y => (info.min != null && y < info.min) || (info.max != null && y > info.max)).length;
      chart = new Chart(cv, { type: 'bar', data: { labels: B.map(b => `${fmt(b.a)} – ${fmt(b.b)}`), datasets: [{ label: 'Nombre de relevés', data: B.map(b => b.n), backgroundColor: B.map(b => (info.min != null && b.b <= info.min) || (info.max != null && b.a >= info.max) ? '#c62828cc' : '#0B57D0cc'), barPercentage: 1, categoryPercentage: 0.95 }] },
        options: { ...base, plugins: { legend: { display: false } }, scales: { x: ax(info.unit || ''), y: ax('Nombre de relevés') } } });
      leg.innerHTML = `Barres rouges : classes hors seuil${info.min != null || info.max != null ? ` [${fmt(info.min)} ; ${fmt(info.max)}]` : ''}`;
      html = `<div class="grid">${[['Relevés', n], ['Moyenne', fmt(m)], ['Écart-type σ', fmt(sd)], ['Médiane', fmt(med)], ['Min', fmt(lo)], ['Max', fmt(hi)], ['Hors seuil', `${out1} (${pc(out1, n)})`]].map(([l, v]) => `<div class="kpi"><b>${v}</b><span>${l}${info.unit && !/Relev|Hors/.test(l) ? ' (' + esc(info.unit) + ')' : ''}</span></div>`).join('')}</div>
        <div class="formula">Moyenne = Σx ÷ n = ${fmt(Y.reduce((a, b) => a + b, 0))} ÷ ${n} = ${fmt(m)}<br>σ = √(Σ(x − moyenne)² ÷ (n − 1)) = ${fmt(sd)} : 68 % des relevés sont entre ${fmt(m - sd)} et ${fmt(m + sd)} si la distribution est normale.<br>Classes : k = ⌈log₂(n) + 1⌉ = ${k} (règle de Sturges), largeur = (max − min) ÷ k = ${fmt(w)}.</div>`;
    }
    if (st.kind === 'correl') {
      const ix = pInfo({ f: st.A.f, k: st.A.k }), iy = pInfo({ f: st.B.f, k: st.B.k }), MX = new Map(); raw({ f: st.A.f, k: st.A.k }).filter(p => inRange(p.h)).forEach(p => MX.set(p.h.date, p.y));
      const P = []; raw({ f: st.B.f, k: st.B.k }).filter(p => inRange(p.h)).forEach(p => { if (MX.has(p.h.date)) P.push({ x: MX.get(p.h.date), y: p.y, d: p.h.date }); });
      const n = P.length; if (n < 3) { leg.innerHTML = ''; out.innerHTML = '<p class="mut">Pas assez de jours où les deux mesures sont relevées (au moins 3).</p>'; return; }
      const mx = mean(P.map(p => p.x)), my = mean(P.map(p => p.y)), sxy = P.reduce((a, p) => a + (p.x - mx) * (p.y - my), 0), sxx = P.reduce((a, p) => a + (p.x - mx) ** 2, 0), syy = P.reduce((a, p) => a + (p.y - my) ** 2, 0);
      const r = sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0, b = sxx ? sxy / sxx : 0, a0 = my - b * mx, X0 = Math.min(...P.map(p => p.x)), X1 = Math.max(...P.map(p => p.x)), ar = Math.abs(r);
      chart = new Chart(cv, { type: 'scatter', data: { datasets: [{ label: 'Jours', data: P, backgroundColor: '#0B57D0aa', pointRadius: 4 }, { label: 'Droite de régression', type: 'line', data: [{ x: X0, y: a0 + b * X0 }, { x: X1, y: a0 + b * X1 }], borderColor: '#c62828', borderWidth: 2, pointRadius: 0 }] },
        options: { ...base, scales: { x: ax(`${ix.label}${ix.unit ? ' (' + ix.unit + ')' : ''}`, { type: 'linear' }), y: ax(`${iy.label}${iy.unit ? ' (' + iy.unit + ')' : ''}`) }, plugins: { legend: { labels: { color: ink } }, tooltip: { callbacks: { label: it => it.raw.d ? `${fr(it.raw.d)} : X = ${fmt(it.raw.x)}, Y = ${fmt(it.raw.y)}` : '' } } } } });
      leg.innerHTML = `${n} jour(s) avec les deux mesures`;
      html = `<div class="grid">${[['Coefficient r', fmt(Math.round(r * 1000) / 1000)], ['R²', fmt(Math.round(r * r * 1000) / 1000)], ['Pente', fmt(b)], ['Jours', n]].map(([l, v]) => `<div class="kpi"><b>${v}</b><span>${l}</span></div>`).join('')}</div>
        <div class="alert ${ar >= 0.7 ? '' : 'w'}" style="margin-top:8px">${ar >= 0.7 ? 'Lien fort' : ar >= 0.4 ? 'Lien moyen' : 'Lien faible ou inexistant'}${ar >= 0.4 ? (r > 0 ? ' : quand X augmente, Y augmente.' : ' : quand X augmente, Y diminue.') : ' : les deux mesures varient indépendamment.'} En moyenne, Y varie de ${fmt(b)} ${esc(iy.unit)} quand X augmente de 1 ${esc(ix.unit)}.</div>
        <div class="formula">r = Σ(x − x̄)(y − ȳ) ÷ √(Σ(x − x̄)² × Σ(y − ȳ)²) = ${fmt(sxy)} ÷ √(${fmt(sxx)} × ${fmt(syy)}) = ${fmt(Math.round(r * 1000) / 1000)}<br>Droite : Y = ${fmt(a0)} + ${fmt(b)} × X · |r| ≥ 0,7 : lien fort ; 0,4 à 0,7 : moyen ; < 0,4 : faible. Une corrélation ne prouve pas une cause.</div>`;
    }
    if (st.kind === 'mois') {
      const info = pInfo({ f: st.A.f, k: st.A.k }), P = raw({ f: st.A.f, k: st.A.k }), MO = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
      const avg = y => [...Array(12)].map((_, m) => { const V = P.filter(p => { const d = new Date(p.x); return d.getFullYear() === y && d.getMonth() === m; }).map(p => p.y); return V.length ? { v: mean(V), n: V.length } : null; });
      const A = avg(st.year), B = avg(st.year - 1);
      chart = new Chart(cv, { type: 'bar', data: { labels: MO, datasets: [{ label: String(st.year - 1), data: B.map(o => o ? +o.v.toFixed(3) : null), backgroundColor: '#9aa5b1' }, { label: String(st.year), data: A.map(o => o ? +o.v.toFixed(3) : null), backgroundColor: '#0B57D0' }] }, options: { ...base, scales: { x: ax(''), y: ax(info.unit || '') } } });
      leg.innerHTML = `Moyenne mensuelle de « ${esc(info.label)} »`;
      html = `<div class="scroll"><table><thead><tr><th>Mois</th><th>${st.year - 1}</th><th>${st.year}</th><th>Écart</th><th>Écart %</th></tr></thead><tbody>${MO.map((m, i) => { const a = A[i], b = B[i]; return `<tr><td>${m}</td><td>${b ? fmt(b.v) + ` <span class="mut">(${b.n})</span>` : '—'}</td><td>${a ? fmt(a.v) + ` <span class="mut">(${a.n})</span>` : '—'}</td><td>${a && b ? fmt(a.v - b.v) : '—'}</td><td>${a && b && b.v ? fmt(Math.round((a.v - b.v) / Math.abs(b.v) * 1000) / 10) + ' %' : '—'}</td></tr>`; }).join('')}</tbody></table></div><div class="formula">Moyenne du mois = somme des relevés du mois ÷ nombre de relevés (entre parenthèses). Écart % = (${st.year} − ${st.year - 1}) ÷ |${st.year - 1}|.</div>`;
    }
    if (st.kind === 'duree') {
      const D = H.filter(h => h.debut && h.fin).map(h => ({ h, min: (new Date(h.fin) - new Date(h.debut)) / 6e4 })).filter(x => x.min > 0 && x.min < 24 * 60);
      if (!D.length) { leg.innerHTML = ''; out.innerHTML = '<p class="mut">Aucune ronde avec début et fin sur la période. Les durées existent pour les rondes démarrées et terminées dans l\'appli.</p>'; return; }
      const grp = key => { const m = new Map(); D.forEach(x => key(x).forEach(k => { const o = m.get(k) || []; o.push(x.min); m.set(k, o); })); return [...m].map(([k, V]) => ({ k, n: V.length, m: mean(V), lo: Math.min(...V), hi: Math.max(...V) })).sort((a, b) => b.m - a.m); };
      const GR = grp(x => [R().F(x.h.form)?.nom || x.h.form]), GT = grp(x => (R().who(x.h) || '—').split(', '));
      chart = new Chart(cv, { type: 'bar', data: { labels: GR.map(o => o.k), datasets: [{ label: 'Durée moyenne (min)', data: GR.map(o => Math.round(o.m)), backgroundColor: '#0B57D0cc' }] }, options: { ...base, indexAxis: 'y', plugins: { legend: { display: false }, tooltip: { callbacks: { label: it => hm(it.raw) } } }, scales: { x: ax('minutes'), y: ax('') } } });
      leg.innerHTML = `${D.length} ronde(s) avec début et fin`;
      const T = L => `<table><thead><tr><th></th><th>Rondes</th><th>Moyenne</th><th>Min</th><th>Max</th></tr></thead><tbody>${L.map(o => `<tr><td>${esc(o.k)}</td><td>${o.n}</td><td><b>${hm(o.m)}</b></td><td>${hm(o.lo)}</td><td>${hm(o.hi)}</td></tr>`).join('')}</tbody></table>`;
      html = `<h3 style="margin:0 0 6px">Par ronde</h3><div class="scroll">${T(GR)}</div><h3 style="margin:14px 0 6px">Par technicien</h3><div class="scroll">${T(GT)}</div><div class="formula">Durée = fin − début. Moyenne = Σ durées ÷ nombre de rondes. Ex. : ${GR[0].k}, ${GR[0].n} ronde(s), moyenne ${hm(GR[0].m)}. Une ronde faite à deux compte pour chacun dans « Par technicien ».</div>`;
    }
    out.innerHTML = html;
  }

  /* ---------- vues ---------- */
  const defOf = () => ({ series: st.series.map(({ f, k, r, mode, ax, c, sty }) => ({ f, k, r, mode, ax, c, sty })), per: st.per, d1: st.d1, d2: st.d2, cmp: st.cmp });
  function saveVue() {
    const cur = VUES.find(v => v.id === st.vue), mine = cur && (cur.owner === myId() || canPub());
    const nom = prompt('Nom de la vue :', cur?.nom || ''); if (!nom) return;
    const shared = canPub() ? confirm('Partager cette vue avec toute l\'équipe ?\n(OK = partagée, Annuler = personnelle)') : false;
    if (cur && mine && cur.nom === nom) { cur.def = defOf(); cur.shared = shared; } else { const v = { id: window.uuid(), nom, owner: myId(), shared, def: defOf() }; VUES.push(v); st.vue = v.id; }
    C.log('Vue d\'analyse enregistrée', nom); C.toast('Vue enregistrée'); render();
  }
  function loadVue(id) { const v = VUES.find(x => x.id === id); st.vue = id; if (!v) return render(); const d = v.def || {}; st.series = (d.series || []).map(s => ({ ...s })); st.per = d.per || '30'; st.d1 = d.d1 || ''; st.d2 = d.d2 || ''; st.cmp = !!d.cmp; render(); }
  function csv() {
    const [t0, t1] = range(), S = st.series.map(s => ({ s, P: transform(raw(s).filter(p => p.x >= t0 && p.x <= t1), s.mode || 'val') })), X = [...new Set(S.flatMap(o => o.P.map(p => p.x)))].sort((a, b) => a - b);
    const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`, lines = [['Date', ...S.map(o => sLabel(o.s) + (o.s.mode && o.s.mode !== 'val' ? ' [' + o.s.mode + ']' : ''))].map(q).join(';')];
    X.forEach(x => lines.push([new Date(x).toLocaleString('fr-BE'), ...S.map(o => { const p = o.P.find(p => p.x === x); return p ? String(p.y).replace('.', ',') : ''; })].map(q).join(';')));
    dl(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv' }), 'analyse-rondes.csv');
  }
  const dl = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 3000); };

  /* ---------- événements ---------- */
  document.addEventListener('click', ev => {
    if (!C) return; const t = ev.target.closest('[data-anat],[data-an],[data-anp],[data-anx],[data-ank]'); if (!t || t.closest('#modal')) return;
    if (t.dataset.ank) { st.kind = t.dataset.ank; return render(); }
    if (t.dataset.anat) return C.go(t.dataset.anat === 'ana' ? 'rana' : t.dataset.anat === 'etat' ? 'retat' : t.dataset.anat === 'conf' ? 'rconf' : 'ronde');
    if (t.dataset.anp) { st.per = t.dataset.anp; if (st.per === 'libre' && !st.d1) { const [a, b] = range(); st.d1 = iso(new Date(a)); st.d2 = iso(new Date(b)); } return render(); }
    if (t.dataset.anx) { st.series.splice(+t.dataset.anx, 1); return render(); }
    const a = t.dataset.an;
    if (a === 'add') { const f = $('#an_f').value, k = $('#an_k').value, r = $('#an_r') ? $('#an_r').value : ''; if (!k) return;
      if (st.series.some(s => s.f === f && s.k === k && (s.r || '') === r)) return C.toast('Cette courbe est déjà affichée');
      const used = new Set(st.series.map(s => s.c)), u = params(f).find(p => p.key === k)?.unit || '', u0 = st.series.length ? pInfo(st.series[0]).unit : u;
      st.series.push({ f, k, r, mode: 'val', ax: st.series.length && u !== u0 ? 'y1' : 'y', c: COLS.find(c => !used.has(c)) || COLS[st.series.length % 12] }); st.pick = { f, k, r }; return render(); }
    if (a === 'save') return saveVue();
    if (a === 'del') { const v = VUES.find(x => x.id === st.vue); if (!v || !confirm(`Supprimer la vue « ${v.nom} » ?`)) return; if (v.shared && !canPub()) return C.toast('Seul un responsable peut supprimer une vue partagée'); VUES.splice(VUES.indexOf(v), 1); st.vue = ''; C.toast('Vue supprimée'); return render(); }
    if (a === 'png' && chart) { fetch(chart.toBase64Image('image/png', 1)).then(r => r.blob()).then(b => dl(b, 'analyse-rondes.png')); }
    if (a === 'csv') csv();
  });
  document.addEventListener('change', ev => {
    const t = ev.target; if (!C || !t.closest || !$('#an_c')) return;
    if (t.id === 'an_v') return t.value ? loadVue(t.value) : (st.vue = '', render());
    if (t.id === 'an_f') { st.pick = { f: t.value, k: '', r: '' }; return render(); }
    if (t.id === 'an_k') { st.pick.k = t.value; return; } if (t.id === 'an_r') { st.pick.r = t.value; return; }
    if (t.id === 'an_cmp') { st.cmp = t.checked; return draw(); }
    if (t.dataset.anpf) { const o = st[t.dataset.anpf]; o.f = t.value; o.k = ''; return render(); }
    if (t.dataset.anpk) { st[t.dataset.anpk].k = t.value; return drawX(); }
    if (t.id === 'an_rep') { st.rep = t.value; return drawX(); } if (t.id === 'an_ch') { st.chart = t.value; return drawX(); } if (t.id === 'an_yr') { st.year = +t.value; return drawX(); }
    if (t.id === 'an_d1' || t.id === 'an_d2') { st.d1 = $('#an_d1').value; st.d2 = $('#an_d2').value; if (st.d1 && st.d2 && st.d1 <= st.d2) (st.kind === 'courbes' ? draw() : drawX()); return; }
    if (t.dataset.ans != null) { st.series[+t.dataset.ans][t.dataset.k] = t.value; return draw(); }
  });
  return { init, render, tabs, _dump: () => VUES };
})();
