/* Mini GMAO · organigramme (étape B3.5)
   Hiérarchie : responsable principal (trait plein) et responsable fonctionnel (pointillés).
   Dessin automatique, branches repliables, zoom / déplacement (souris, doigt, pincement), recherche,
   glisser-déposer une carte sur une autre pour changer de responsable (admin), impression A3/A4. */
window.ORG = (() => {
  let C, $, esc;
  const st = { dir: 'auto', lv: {}, nd: {}, q: '', team: '', inact: false, fonc: true, byTeam: true, closed: {}, vb: null, sel: '' };
  const CW = 200, CH = 62, GX = 26, GY = 56, LEAFCOL = 7;
  const IND = 34;
  function init(ctx) { C = ctx; ({ $, esc } = ctx); try { const d = JSON.parse(localStorage.getItem('gmao-org-dir') || '{}'); st.dir = d.dir || 'auto'; st.lv = d.lv || {}; st.nd = d.nd || {}; } catch (e) { } }
  const saveDir = () => { try { localStorage.setItem('gmao-org-dir', JSON.stringify({ dir: st.dir, lv: st.lv, nd: st.nd })); } catch (e) { } };
  /* disposition des collaborateurs d'une carte : réglage de la carte, sinon du niveau, sinon « tout » */
  const dirOf = (key, d) => st.nd[key] || st.lv[d + 1] || st.dir;
  const P = () => C.PERS();
  const byId = id => P().find(p => p.id === id) || null;
  const byName = n => P().find(p => p.aff === n) || null;
  const alive = p => p.actif !== false && !(p.fin && p.fin < C.iso(C.TODAY));
  /* chaîne hiérarchique */
  const kids = id => P().filter(p => p.resp === id);
  function subs(id, deep = true) { const out = new Set(), go = x => P().forEach(p => { if ((p.resp === x || p.respF === x) && !out.has(p.id)) { out.add(p.id); if (deep) go(p.id); } }); go(id); return out; }
  const manages = (chefId, person) => { if (!chefId || !person) return false; const p = typeof person === 'string' ? (byId(person) || byName(person)) : person; return !!p && subs(chefId).has(p.id); };
  const wouldCycle = (pid, newResp) => newResp && (newResp === pid || subs(pid).has(newResp));
  const nSubs = id => subs(id).size;

  /* ---------- mise en page ---------- */
  /* arbre : responsable → [équipes qu'il dirige] → membres ; les personnes sans responsable mais membres
     d'une équipe sont rattachées au responsable de l'équipe (si « grouper par équipe » est coché) */
  let TREE = null;
  function layout() {
    const TM = window.TEAMS ? TEAMS.all().filter(t => t.actif) : [];
    const vis = P().filter(p => (st.inact || alive(p)) && (!st.team || (window.TEAMS && TEAMS.ofPerson(p.id).some(t => t.id === st.team)) || TM.some(t => t.id === st.team && t.resp === p.id) || P().some(q => q.resp === p.id && (window.TEAMS && TEAMS.ofPerson(q.id).some(t => t.id === st.team)))));
    const V = new Set(vis.map(p => p.id)), par = {}, grp = {};
    vis.forEach(p => { let r = p.resp && V.has(p.resp) ? p.resp : null, g = null;
      if (st.byTeam) { const mine = TM.filter(t => (t.membres || []).includes(p.id) && t.resp && t.resp !== p.id && V.has(t.resp)).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
        if (r) g = mine.find(t => t.resp === r) || null; else { const t0 = mine[0]; if (t0) { r = t0.resp; g = t0; } } }
      par[p.id] = r; grp[p.id] = g ? g.id : null; });
    vis.forEach(p => { let x = par[p.id], k = 0; while (x && k++ < 60) { if (x === p.id) { par[p.id] = null; grp[p.id] = null; break; } x = par[x]; } });
    const sortP = (a, b) => (alive(b) - alive(a)) || (cntP(b.id) - cntP(a.id)) || a.aff.localeCompare(b.aff, 'fr');
    const memo = {}; function cntP(id) { if (memo[id] != null) return memo[id]; memo[id] = 0; const n = vis.filter(p => par[p.id] === id).reduce((a, p) => a + 1 + cntP(p.id), 0); return memo[id] = n; }
    const team = id => TM.find(t => t.id === id);
    function ch(key) {
      if (key.startsWith('T|')) { const [, tid, pid] = key.split('|'); return vis.filter(p => par[p.id] === pid && grp[p.id] === tid).sort(sortP).map(p => p.id); }
      const tg = [...new Set(vis.filter(p => par[p.id] === key && grp[p.id]).map(p => grp[p.id]))].sort((a, b) => (team(a)?.nom || '').localeCompare(team(b)?.nom || '', 'fr')).map(t => `T|${t}|${key}`);
      return [...tg, ...vis.filter(p => par[p.id] === key && !grp[p.id]).sort(sortP).map(p => p.id)]; }
    const cnt = key => key.startsWith('T|') ? ch(key).reduce((a, k) => a + 1 + cntP(k), 0) : cntP(key);
    const roots = vis.filter(p => !par[p.id]), top = roots.filter(r => ch(r.id).length).sort(sortP), lone = roots.filter(r => !ch(r.id).length).sort(window.PERS?.cmp || ((a, b) => a.aff.localeCompare(b.aff, 'fr')));
    const pos = {}, edges = [];
    const node = key => key.startsWith('T|') ? { t: team(key.split('|')[1]), key, n: cnt(key), k: ch(key).length } : { p: vis.find(p => p.id === key), key, n: cnt(key), k: ch(key).length };
    const kidsOf = key => st.closed[key] ? [] : ch(key), isLeaf = key => !kidsOf(key).length;
    /* taille d'un sous-arbre selon la disposition : verticale (liste décalée), horizontale (côte à côte),
       automatique (côte à côte, mais les feuilles nombreuses rangées en colonnes) */
    let maxD = 1; const SZ = {};
    function size(key, d) { const id = key + '@' + d; if (SZ[id]) return SZ[id]; maxD = Math.max(maxD, d); const K = kidsOf(key); if (!K.length) return SZ[id] = { w: CW, h: CH };
      const dir = dirOf(key, d);
      if (dir === 'v') { let w = CW, h = CH + 18; K.forEach(k => { const s = size(k, d + 1); h += s.h + 12; w = Math.max(w, IND + s.w); }); return SZ[id] = { w, h: h - 12 }; }
      const leaves = dir === 'h' ? [] : K.filter(isLeaf), inner = K.filter(k => !leaves.includes(k));
      let w = 0, h = 0; inner.forEach(k => { const s = size(k, d + 1); w += s.w + GX; h = Math.max(h, s.h); });
      if (leaves.length > LEAFCOL - 3) { const cols = Math.ceil(leaves.length / LEAFCOL), rows = Math.min(leaves.length, LEAFCOL); w += cols * (CW + GX); h = Math.max(h, rows * (CH + 14)); }
      else leaves.forEach(() => { w += CW + GX; h = Math.max(h, CH); });
      return SZ[id] = { w: Math.max(CW, w - GX), h: CH + GY + h }; }
    function place(key, x, y, d) { const s = size(key, d), K = kidsOf(key), dir = K.length ? dirOf(key, d) : null;
      if (dir === 'v') { pos[key] = { x, y, dir, d, ...node(key) }; let cy = y + CH + 18; K.forEach(k => { place(k, x + IND, cy, d + 1); edges.push([key, k, 'v']); cy += size(k, d + 1).h + 12; }); return; }
      pos[key] = { x: x + s.w / 2 - CW / 2, y, dir, d, ...node(key) }; if (!K.length) return;
      const leaves = dir === 'h' ? [] : K.filter(isLeaf), inner = K.filter(k => !leaves.includes(k)); let cx, cy = y + CH + GY;
      const tot = inner.reduce((a, k) => a + size(k, d + 1).w + GX, 0) + (leaves.length > LEAFCOL - 3 ? Math.ceil(leaves.length / LEAFCOL) * (CW + GX) : leaves.length * (CW + GX)) - GX; cx = x + (s.w - tot) / 2;
      inner.forEach(k => { place(k, cx, cy, d + 1); edges.push([key, k, 'p']); cx += size(k, d + 1).w + GX; });
      if (leaves.length > LEAFCOL - 3) leaves.forEach((k, i) => { const c = Math.floor(i / LEAFCOL), r = i % LEAFCOL; pos[k] = { x: cx + c * (CW + GX), y: cy + r * (CH + 14), stack: true, d: d + 1, ...node(k) }; edges.push([key, k, 's']); });
      else leaves.forEach(k => { pos[k] = { x: cx, y: cy, d: d + 1, ...node(k) }; edges.push([key, k, 'p']); cx += CW + GX; }); }
    let x = 0, H = 0; top.forEach(r => { const s = size(r.id, 1); place(r.id, x, 0, 1); x += s.w + GX * 3; H = Math.max(H, s.h); });
    let lw = 0; if (lone.length) { const per = Math.max(4, Math.floor(Math.max(x, 4 * (CW + GX)) / (CW + GX))); lone.forEach((p, i) => { pos[p.id] = { x: (i % per) * (CW + GX), y: H + 70 + Math.floor(i / per) * (CH + 14), lone: true, ...node(p.id) }; lw = Math.max(lw, (i % per + 1) * (CW + GX)); }); H += 70 + Math.ceil(lone.length / per) * (CH + 14); }
    const W = Math.max(x - GX * 3, lw, CW);
    if (st.fonc) vis.filter(p => p.respF && pos[p.respF] && pos[p.id]).forEach(p => edges.push([p.respF, p.id, 'f']));
    TREE = { par, grp };
    return { maxD, pos, edges, W, H: Math.max(H, CH), lone: lone.length, loneY: lone.length ? Math.min(...lone.map(p => pos[p.id].y)) : null };
  }

  /* ---------- dessin SVG ---------- */
  function card(o) {
    const tr = (s, n) => s.length > n ? s.slice(0, n - 1) + '…' : s;
    const dl = { v: '↓', h: '→' }[st.nd[o.key]] || 'A', dbtn = o.k && !st.printing ? `<g data-dir="${o.key}" transform="translate(${CW - 14},${CH / 2})"><title>Disposition de ses collaborateurs (A = selon le niveau, ↓ = verticale, → = horizontale)</title><circle r="10" style="fill:var(--card);stroke:${st.nd[o.key] ? 'var(--pri)' : 'var(--line)'}"/><text y="4" text-anchor="middle" style="font:600 11px system-ui;fill:${st.nd[o.key] ? 'var(--pri)' : 'var(--mut)'}">${dl}</text></g>` : '';
    const tog = o.k && !o.stack ? `<g data-tog="${o.key}" transform="translate(${o.dir === 'v' ? 18 : CW / 2},${CH + 10})"><circle r="10" style="fill:var(--card);stroke:var(--line)"/><text y="4" text-anchor="middle" style="font:600 12px system-ui;fill:var(--mut)">${st.closed[o.key] ? '+' + o.k : '−'}</text></g>` : '';
    if (o.t) { const t = o.t, col = t.col || '#0B57D0', R = byId(t.resp), A = byId(t.adj);
      return `<g class="ocard oteam" data-tkey="${o.key}" transform="translate(${o.x},${o.y})" style="cursor:pointer">
        <rect width="${CW}" height="${CH}" rx="14" style="fill:${esc(col)};fill-opacity:.14;stroke:${esc(col)};stroke-width:1.5"/>
        <text x="14" y="20" style="font:11px system-ui;fill:var(--mut)">ÉQUIPE${A ? ' · adj. ' + esc(tr(A.aff, 14)) : ''}</text>
        <text x="14" y="39" style="font:600 14px system-ui;fill:var(--ink)">${esc(tr(t.nom, 22))}</text>
        <text x="14" y="55" style="font:11.5px system-ui;fill:var(--mut)">${o.n} pers.${R ? ' · resp. ' + esc(tr(R.aff, 14)) : ''}</text>${tog}${dbtn}</g>`; }
    const p = o.p, T = window.TEAMS ? TEAMS.ofPerson(p.id) : [], col = T[0]?.col || p.col || '#8896a6', hit = st.q && p.aff.toLowerCase().includes(st.q.toLowerCase()), sel = st.sel === p.id;
    const ini = (p.prenom || p.aff).trim()[0]?.toUpperCase() || '?', fn = p.fonction || p.statut || '';
    const led = window.TEAMS ? TEAMS.all().filter(t => t.actif && t.resp === p.id).length : 0;
    return `<g class="ocard" data-pid="${p.id}" transform="translate(${o.x},${o.y})" style="cursor:pointer">
      <rect width="${CW}" height="${CH}" rx="9" style="fill:var(--card);stroke:${hit || sel ? 'var(--pri)' : 'var(--line)'};stroke-width:${hit || sel ? 2.5 : 1}"/>
      <rect width="6" height="${CH}" rx="3" style="fill:${esc(col)}"/>
      <circle cx="30" cy="${CH / 2}" r="15" style="fill:${esc(col)};opacity:.18"/><text x="30" y="${CH / 2 + 5}" text-anchor="middle" style="font:600 14px system-ui;fill:var(--ink)">${esc(ini)}</text>
      <text x="54" y="25" style="font:${alive(p) ? 'normal' : 'italic'} 600 13.5px system-ui;fill:var(--ink)">${esc(tr(p.aff, 19))}${alive(p) ? '' : ' (inactif)'}</text>
      <text x="54" y="43" style="font:12px system-ui;fill:var(--mut)">${esc(tr(fn, 24))}</text>
      ${p.acces ? `<text x="${CW - 10}" y="20" text-anchor="end" style="font:12px system-ui">🔑</text>` : ''}
      ${o.n ? `<text x="${CW - 28}" y="${CH - 9}" text-anchor="end" style="font:11px system-ui;fill:var(--mut)">${led ? led + ' éq. · ' : ''}${o.n} pers.</text>` : ''}${tog}${dbtn}</g>`;
  }
  function svgOf(L, forPrint) {
    const pad = 30, line = 'var(--mut)';
    const path = ([a, b, k]) => { const A = L.pos[a], B = L.pos[b]; if (!A || !B) return '';
      const ax = A.x + CW / 2, ay = A.y + CH + (k === 'f' ? 0 : 20), bx = B.x + CW / 2, by = B.y;
      if (k === 's') { const lx = B.x - 10; return `<path d="M${ax} ${A.y + CH + 20} V${A.y + CH + GY / 2} H${lx} V${B.y + CH / 2} H${B.x}" fill="none" style="stroke:${line};stroke-width:1;opacity:.55"/>`; }
      if (k === 'v') return `<path d="M${A.x + 18} ${A.y + CH} V${B.y + CH / 2} H${B.x}" fill="none" style="stroke:${line};stroke-width:1;opacity:.55"/>`;
      if (k === 'f') return `<path d="M${A.x + CW} ${A.y + CH / 2} C ${A.x + CW + 80} ${A.y + CH / 2}, ${bx + 40} ${by - 60}, ${bx + 30} ${by}" fill="none" style="stroke:var(--vio);stroke-width:1.3;stroke-dasharray:5 4"/>`;
      const my = ay + (by - ay) / 2; return `<path d="M${ax} ${ay} V${my} H${bx} V${by}" fill="none" style="stroke:${line};stroke-width:1;opacity:.55"/>`; };
    const vb = `${-pad} ${-pad} ${L.W + pad * 2} ${L.H + pad * 2}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" id="${forPrint ? 'orgp' : 'orgsvg'}" viewBox="${forPrint ? vb : (st.vb || vb)}" ${forPrint ? 'width="100%"' : 'style="width:100%;height:100%;touch-action:none;user-select:none"'}>
      ${L.lone ? `<text x="0" y="${L.loneY - 16}" style="font:600 13px system-ui;fill:var(--mut)">Sans responsable (${L.lone})</text>` : ''}
      ${L.edges.map(path).join('')}${Object.values(L.pos).map(card).join('')}</svg>`;
  }

  /* ---------- écran ---------- */
  let L = null;
  function render(box) {
    try { draw(box); } catch (e) { console.error(e); box.innerHTML = `<div class="alert bad"><b>L'organigramme n'a pas pu être dessiné.</b><br>Message technique à transmettre : <code style="user-select:all">${esc(String(e && (e.stack || e.message) || e).slice(0, 400))}</code></div>`; }
  }
  const dsel = (k, v, l, inherit) => `<label class="row" style="gap:4px;font-size:13px">${l}<select data-odir="${k}" style="min-height:34px;max-width:140px">${inherit ? '<option value="">comme « Tout »</option>' : ''}${[['auto', 'Automatique'], ['h', 'Horizontale'], ['v', 'Verticale']].map(([a, b]) => `<option value="${a}" ${v === a ? 'selected' : ''}>${b}</option>`).join('')}</select></label>`;
  function draw(box) {
    L = layout();
    const nVis = Object.keys(L.pos).length, nAll = P().length, nAct = P().filter(alive).length;
    const T = window.TEAMS ? TEAMS.all().filter(t => t.actif) : [];
    box.innerHTML = `<div class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:8px"><input id="og_q" placeholder="Rechercher une personne…" value="${esc(st.q)}" style="max-width:220px">
      ${T.length ? `<select id="og_t" style="max-width:200px"><option value="">Toutes les équipes</option>${T.map(t => `<option value="${t.id}" ${t.id === st.team ? 'selected' : ''}>${esc(t.nom)}</option>`).join('')}</select>` : ''}
      <label class="row" style="gap:6px"><input type="checkbox" id="og_i" ${st.inact ? 'checked' : ''} style="width:18px;height:18px"> inactifs</label><label class="row" style="gap:6px"><input type="checkbox" id="og_g" ${st.byTeam ? 'checked' : ''} style="width:18px;height:18px"> grouper par équipe</label><label class="row" style="gap:6px"><input type="checkbox" id="og_f" ${st.fonc ? 'checked' : ''} style="width:18px;height:18px"> liens fonctionnels</label>
      </div>
      <div class="row" style="flex-wrap:wrap;gap:6px;margin-bottom:8px;align-items:center"><b style="font-size:13px">Disposition</b> ${dsel('all', st.dir, 'Tout')}${[...Array(Math.max(0, L.maxD - 1))].map((_, n) => dsel(n + 2, st.lv[n + 2] || '', 'Niveau ' + (n + 2), true)).join('')}${Object.keys(st.nd).length ? `<button class="btn sec s" data-og="rnd">Effacer les ${Object.keys(st.nd).length} réglage(s) de cartes</button>` : ''}
      <span class="sp"></span><button class="btn sec s" data-og="fit">Ajuster</button><button class="btn sec s" data-og="open">Tout déplier</button><button class="btn sec s" data-og="close">Tout replier</button><button class="btn sec s" data-og="print">Imprimer / PDF</button></div>
      <div id="orgwrap" style="position:relative;height:${innerWidth < 700 ? 64 : 72}vh;border:1px solid var(--line);border-radius:12px;overflow:hidden;background:var(--bg)">${svgOf(L)}
        <div style="position:absolute;right:8px;bottom:8px;display:flex;gap:6px"><button class="btn sec s" data-og="zin" aria-label="Zoomer">+</button><button class="btn sec s" data-og="zout" aria-label="Dézoomer">−</button></div></div>
      ${nVis && !L.edges.length ? `<div class="alert" style="margin-top:8px">Aucun responsable n'est encore renseigné : toutes les personnes sont rangées dans « Sans responsable ». Pour construire l'organigramme, glissez une carte sur celle de son responsable, ou choisissez le « Responsable (N+1) » dans la fiche de la personne.</div>` : ''}${nVis ? '' : `<div class="alert w" style="margin-top:8px">Aucune personne à afficher : ${nAll} fiche(s) chargée(s), dont ${nAct} active(s)${st.team ? ' · un filtre d\'équipe est actif' : ''}. Cochez « inactifs » ou retirez le filtre d'équipe.</div>`}
      <p class="mut" style="font-size:12.5px;margin-top:6px">${Object.values(L.pos).filter(o => o.p).length} personne(s) affichée(s) sur ${nAll} · cadre coloré = équipe dirigée par le responsable au-dessus (glisser une personne dessus = l'ajouter à l'équipe) · Trait plein = responsable principal · <span style="color:var(--vio)">pointillés violets</span> = responsable fonctionnel · 🔑 = utilisateur de l'application · clic sur une carte = fiche · ${C.canEdit() ? 'glisser une carte sur une autre = changer son responsable (sur téléphone : appui long puis glisser)' : ''}</p>`;
    bind(box);
    /* vue de départ lisible : cartes à au moins 65 % de leur taille, en haut à gauche */
    if (!st.vb) { const r = $('#orgwrap').getBoundingClientRect(), maxW = r.width / 0.65; if (r.width && L.W + 60 > maxW) setVB([-30, -30, maxW, maxW * r.height / r.width]); }
  }
  const svg = () => $('#orgsvg');
  const getVB = () => svg().getAttribute('viewBox').split(' ').map(Number);
  const setVB = v => { st.vb = v.map(n => Math.round(n * 10) / 10).join(' '); svg().setAttribute('viewBox', st.vb); };
  function fit() { st.vb = null; const pad = 30; setVB([-pad, -pad, L.W + pad * 2, L.H + pad * 2]); }
  function zoom(f, cx, cy) { const [x, y, w, h] = getVB(), nx = cx ?? x + w / 2, ny = cy ?? y + h / 2, nw = Math.min(Math.max(w * f, 300), (L.W + 400) * 3); const k = nw / w; setVB([nx - (nx - x) * k, ny - (ny - y) * k, nw, h * k]); }
  function toSvg(ev) { const r = svg().getBoundingClientRect(), [x, y, w, h] = getVB(), s = Math.max(w / r.width, h / r.height), ox = (r.width * s - w) / 2, oy = (r.height * s - h) / 2; return [x - ox + (ev.clientX - r.left) * s, y - oy + (ev.clientY - r.top) * s, s]; }
  function center(pid) { const o = L.pos[pid]; if (!o) return; const [, , w, h] = getVB(); setVB([o.x + CW / 2 - w / 2, o.y + CH / 2 - h / 2, w, h]); }

  function bind(box) {
    const wrap = $('#orgwrap'), redo = () => render(box);
    let tq; $('#og_q').oninput = ev => { clearTimeout(tq); tq = setTimeout(() => { st.q = ev.target.value; const m = st.q ? P().find(p => p.aff.toLowerCase().includes(st.q.toLowerCase()) && L.pos[p.id]) : null;
      const cur = st.vb; redo(); st.vb = cur; if (m) { const [, , w, h] = getVB(); setVB([L.pos[m.id].x + CW / 2 - Math.min(w, 900) / 2, L.pos[m.id].y + CH / 2 - Math.min(h, 600) / 2, Math.min(w, 900), Math.min(h, 600)]); }
      const n = $('#og_q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); };
    if ($('#og_t')) $('#og_t').onchange = ev => { st.team = ev.target.value; st.vb = null; redo(); };
    $('#og_i').onchange = ev => { st.inact = ev.target.checked; st.vb = null; redo(); };
    $('#og_f').onchange = ev => { st.fonc = ev.target.checked; redo(); };
    box.querySelectorAll('[data-odir]').forEach(e => e.onchange = () => { const k = e.dataset.odir; if (k === 'all') st.dir = e.value; else if (e.value) st.lv[k] = e.value; else delete st.lv[k]; saveDir(); st.vb = null; redo(); });
    $('#og_g').onchange = ev => { st.byTeam = ev.target.checked; st.vb = null; redo(); };
    box.querySelectorAll('[data-og]').forEach(b => b.onclick = () => { const a = b.dataset.og;
      if (a === 'fit') fit(); if (a === 'zin') zoom(0.75); if (a === 'zout') zoom(1.33);
      if (a === 'open') { st.closed = {}; st.vb = null; redo(); } if (a === 'close') { Object.values(L.pos).forEach(o => { if (o.k && (o.t || (TREE && TREE.par[o.key]))) st.closed[o.key] = true; }); st.vb = null; redo(); }
      if (a === 'rnd') { st.nd = {}; saveDir(); st.vb = null; redo(); }
      if (a === 'print') print(); });
    /* déplacement, zoom, pincement, glisser une carte */
    const pts = new Map(); let pan = null, pinch = null, drag = null, lp = null, moved = false;
    wrap.addEventListener('wheel', ev => { ev.preventDefault(); const [sx, sy] = toSvg(ev); zoom(ev.deltaY > 0 ? 1.15 : 0.87, sx, sy); }, { passive: false });
    let downT = null;
    wrap.onpointerdown = ev => { if (ev.target.closest('button')) return; downT = ev.target; wrap.setPointerCapture(ev.pointerId); pts.set(ev.pointerId, ev); moved = false;
      if (pts.size === 2) { clearTimeout(lp); drag = null; pan = null; const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), vb: getVB() }; return; }
      const c = ev.target.closest('[data-dir],[data-tog]') ? null : ev.target.closest('.ocard'); pan = { x: ev.clientX, y: ev.clientY, vb: getVB() };
      if (c && C.canEdit()) { const start = () => { drag = { pid: c.dataset.pid, el: c, g: null }; pan = null; c.style.opacity = .55; }; if (ev.pointerType === 'mouse') drag = { pending: c, x: ev.clientX, y: ev.clientY }; else lp = setTimeout(start, 380); } };
    wrap.onpointermove = ev => { if (!pts.has(ev.pointerId)) return; pts.set(ev.pointerId, ev);
      if (pinch && pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); const [x, y, w, h] = pinch.vb, k = pinch.d / Math.max(d, 1); setVB([x + w * (1 - k) / 2, y + h * (1 - k) / 2, w * k, h * k]); return; }
      if (Math.hypot(ev.clientX - (pan?.x ?? drag?.x ?? ev.clientX), ev.clientY - (pan?.y ?? drag?.y ?? ev.clientY)) > 6) { moved = true; clearTimeout(lp); }
      if (drag && drag.pending && moved) { const c = drag.pending; drag = { pid: c.dataset.pid, el: c }; c.style.opacity = .55; pan = null; }
      if (drag && drag.pid) { const [sx, sy] = toSvg(ev); drag.el.setAttribute('transform', `translate(${sx - CW / 2},${sy - CH / 2})`); const over = document.elementsFromPoint(ev.clientX, ev.clientY).map(e => e.closest && e.closest('.ocard')).find(e => e && e !== drag.el);
        drag.team = over?.dataset.tkey || null;
        box.querySelectorAll('.ocard rect:first-child').forEach(r => r.style.stroke = ''); if (over) over.querySelector('rect').style.stroke = 'var(--ok)'; drag.over = over?.dataset.pid || null; return; }
      if (pan && moved) { const r = svg().getBoundingClientRect(), [x, y, w, h] = pan.vb, s = Math.max(w / r.width, h / r.height); setVB([x - (ev.clientX - pan.x) * s, y - (ev.clientY - pan.y) * s, w, h]); } };
    const end = ev => { const tgt = downT || ev.target; downT = null; pts.delete(ev.pointerId); clearTimeout(lp); if (pts.size < 2) pinch = null;
      if (drag && drag.pid) { const d = drag; drag = null; pan = null; const p = byId(d.pid), t = d.over && byId(d.over);
        if (p && d.team && window.TEAMS) { const tm = TEAMS.byId(d.team.split('|')[1]), R = tm && byId(tm.resp);
          if (tm && (!R || !wouldCycle(p.id, R.id)) && confirm(`${p.aff} rejoint l'équipe « ${tm.nom} »${R ? ` (responsable : ${R.aff})` : ''} ?`)) { if (!tm.membres.includes(p.id)) tm.membres.push(p.id); if (R) p.resp = R.id; C.log('Organigramme', `${p.aff} → équipe ${tm.nom}`); C.toast(`${p.aff} → équipe ${tm.nom}`); C.changed(); }
          else if (tm && R && wouldCycle(p.id, R.id)) C.toast(`Impossible : ${R.aff} est sous la responsabilité de ${p.aff}`);
          const cur = st.vb; redo(); st.vb = cur; return; }
        if (t && p) { if (wouldCycle(p.id, t.id)) { C.toast(`Impossible : ${t.aff} est déjà sous la responsabilité de ${p.aff}`); } else if (confirm(`${p.aff} aura comme responsable ${t.aff} ?`)) { const old = byId(p.resp)?.aff || 'aucun'; p.resp = t.id; C.log('Organigramme', `${p.aff} : responsable ${old} → ${t.aff}`); C.toast(`${p.aff} → responsable : ${t.aff}`); C.changed(); } }
        const cur = st.vb; redo(); st.vb = cur; return; }
      if (drag && drag.pending) drag = null;
      if (!moved && ev.type === 'pointerup') { const dg = tgt.closest('[data-dir]'); if (dg) { const k = dg.dataset.dir, seq = [undefined, 'v', 'h'], n = seq[(seq.indexOf(st.nd[k]) + 1) % 3]; if (n) st.nd[k] = n; else delete st.nd[k]; saveDir(); const cur = st.vb; redo(); st.vb = cur; if (cur) svg().setAttribute('viewBox', cur); return; }
        const tg = tgt.closest('[data-tog]'); if (tg) { st.closed[tg.dataset.tog] = !st.closed[tg.dataset.tog]; const cur = st.vb; redo(); st.vb = cur; svg().setAttribute('viewBox', cur || svg().getAttribute('viewBox')); return; }
        const c = tgt.closest('.ocard'); if (c && c.dataset.tkey) { if (window.TEAMS?.edit && C.canEdit()) TEAMS.edit(c.dataset.tkey.split('|')[1]); return; } if (c) { st.sel = c.dataset.pid; C.openPerson(c.dataset.pid); } }
      pan = null; };
    wrap.onpointerup = end; wrap.onpointercancel = end;
  }

  /* ---------- impression ---------- */
  function print() {
    const saved = { ...st.closed }; st.closed = {}; st.printing = true; const L2 = layout(); st.closed = saved;
    const css = getComputedStyle(document.documentElement), v = n => css.getPropertyValue(n).trim();
    const land = L2.W > L2.H;
    const pcss = `:root{--card:#fff;--ink:#0f1720;--mut:#5b6675;--line:#c9d1db;--vio:#6b3fa0;--pri:${v('--pri') || '#0B57D0'};--ok:#1b7f3b}@page{size:A3 ${land ? 'landscape' : 'portrait'};margin:10mm}body{font-family:system-ui;margin:0}h1{font-size:16px;margin:0 0 6px}p{font-size:11px;color:#5b6675;margin:0 0 8px}svg{max-height:${land ? 255 : 380}mm;max-width:100%;height:auto}`;
    const html = `<h1>Organigramme · Mini GMAO</h1><p>Imprimé le ${new Date().toLocaleDateString('fr-BE')} · trait plein = responsable principal · pointillés = responsable fonctionnel · 🔑 = utilisateur</p>${svgOf(L2, true)}`; st.printing = false;
    if (window.printPage) return window.printPage('Organigramme', pcss, html);
    const w = window.open('', '_blank'); if (!w) return C.toast('Autorisez les fenêtres pour imprimer');
    w.document.write(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>Organigramme</title><style>${pcss}</style></head><body>${html}<script>setTimeout(()=>print(),300)<\/script></body></html>`);
    w.document.close();
  }
  return { init, render, subs, manages, wouldCycle, byId, nSubs, kids };
})();
