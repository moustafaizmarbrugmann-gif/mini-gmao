/* Mini GMAO · analyses des relevés de rondes (étape B3.4)
   Jusqu'à 12 courbes (ronde + paramètre), 2 axes, période, comparaison N-1, modes valeur / consommation / total.
   Détections : hors seuil, rondes manquantes, valeur figée (≥ 5 identiques), saut anormal (z > 3), dérive + prévision.
   Vues enregistrées : personnelles ou partagées (publication avec le niveau complet sur les rondes). */
window.ANA = (() => {
  let C, $, esc, chart = null;
  const VUES = [];
  const COLS = ['#0B57D0', '#c62828', '#1b7f3b', '#b45309', '#6b3fa0', '#00838f', '#ad1457', '#5d4037', '#f9a825', '#283593', '#2e7d32', '#ef6c00'];
  const st = { series: [], per: '30', d1: '', d2: '', cmp: false, vue: '', pick: { f: '', k: '', r: '' } };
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
  function tabs(on) { const h = $('#main h1'); if (!h) return; const row = h.closest('.row') || h; row.insertAdjacentHTML('afterend', `<div class="tabs"><button data-anat="rel" class="${on === 'rel' ? 'on' : ''}">Relevés</button><button data-anat="ana" class="${on === 'ana' ? 'on' : ''}">Analyses</button><button data-anat="etat" class="${on === 'etat' ? 'on' : ''}">État des rondes</button></div>`); }
  const myId = () => C.meId(), canPub = () => C.lvl('ronde') >= 3;
  const myVues = () => VUES.filter(v => v.shared || v.owner === myId() || canPub());
  function render() {
    const forms = (R()._dump().order || []).filter(k => R().F(k)), pf = st.pick.f || forms[0] || '', PP = params(pf), RW = rowsOf(pf), V = myVues();
    $('#main').innerHTML = `<div class="row"><h1 style="flex:1">Rondes</h1></div>
      <div class="card"><div class="row" style="flex-wrap:wrap;gap:6px"><select id="an_v" style="max-width:260px"><option value="">— Vues enregistrées (${V.length}) —</option>${V.sort((a, b) => (b.shared - a.shared) || a.nom.localeCompare(b.nom, 'fr')).map(v => `<option value="${v.id}" ${v.id === st.vue ? 'selected' : ''}>${v.shared ? '👥 ' : '👤 '}${esc(v.nom)}</option>`).join('')}</select>
        <button class="btn sec s" data-an="save">Enregistrer la vue</button>${st.vue ? `<button class="btn sec s" data-an="del">Supprimer</button>` : ''}<span class="sp"></span><button class="btn sec s" data-an="png">Image</button><button class="btn sec s" data-an="csv">CSV</button></div>
        <div class="row" style="flex-wrap:wrap;gap:6px;margin-top:10px">${[['7', '7 j'], ['30', '30 j'], ['90', '3 mois'], ['365', '12 mois'], ['libre', 'Dates…']].map(([k, l]) => `<button class="btn ${st.per === k ? '' : 'sec'} s" data-anp="${k}">${l}</button>`).join('')}
        ${st.per === 'libre' ? `<input type="date" id="an_d1" value="${st.d1}" style="max-width:160px"> → <input type="date" id="an_d2" value="${st.d2}" style="max-width:160px">` : ''}<label class="row" style="gap:6px;margin-left:8px"><input type="checkbox" id="an_cmp" ${st.cmp ? 'checked' : ''} style="width:18px;height:18px"> comparer à l'année précédente</label></div></div>
      <div class="card"><h3 style="margin:0 0 6px">Courbes (${st.series.length}/12)</h3>
        ${st.series.map((s, i) => `<div class="row" style="gap:6px;flex-wrap:wrap;border-bottom:1px solid var(--line);padding:6px 0"><span class="dot" style="background:${s.c};width:14px;height:14px"></span><span style="flex:1;min-width:180px">${esc(sLabel(s))}${pInfo(s).unit ? ` <span class="unit">${esc(pInfo(s).unit)}</span>` : ''}</span>
          <select data-ans="${i}" data-k="mode" style="max-width:170px">${[['val', 'Valeur relevée'], ['conso', 'Consommation / jour'], ['sumW', 'Total par semaine'], ['sumM', 'Total par mois']].map(([k, l]) => `<option value="${k}" ${s.mode === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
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
      DS.push({ label: sLabel(s), data: P, yAxisID: s.ax || 'y', borderColor: col, backgroundColor: bar ? col + '99' : col, type: bar ? 'bar' : 'line', tension: 0.15, borderWidth: 2, spanGaps: true,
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

  /* ---------- vues ---------- */
  const defOf = () => ({ series: st.series.map(({ f, k, r, mode, ax, c }) => ({ f, k, r, mode, ax, c })), per: st.per, d1: st.d1, d2: st.d2, cmp: st.cmp });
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
    if (!C) return; const t = ev.target.closest('[data-anat],[data-an],[data-anp],[data-anx]'); if (!t || t.closest('#modal')) return;
    if (t.dataset.anat) return C.go(t.dataset.anat === 'ana' ? 'rana' : t.dataset.anat === 'etat' ? 'retat' : 'ronde');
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
    if (t.id === 'an_d1' || t.id === 'an_d2') { st.d1 = $('#an_d1').value; st.d2 = $('#an_d2').value; if (st.d1 && st.d2 && st.d1 <= st.d2) draw(); return; }
    if (t.dataset.ans != null) { st.series[+t.dataset.ans][t.dataset.k] = t.value; return draw(); }
  });
  return { init, render, tabs, _dump: () => VUES };
})();
