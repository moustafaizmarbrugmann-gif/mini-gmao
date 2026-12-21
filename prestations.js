/* Mini GMAO · Prestations (B3.22, refonte B3.23)
   Horaire principal + éléments « en plus » (garde, rondes désignées, notes) par personne et par jour,
   jours fériés belges et de fermeture, sélection façon tableur, anneau au clic droit / appui long,
   annuler / rétablir, rotations par modèle de cycle, export Excel.
   Tables : horaires, prestations (+ colonne extras, script 20), jours_fermes ; paramètres « anneaux » et « rotations ». */
window.PRS = (() => {
  let C, D = { ready: false, extras: false, codes: [], rows: [], fermes: [], ann: null, rot: null, col: null }, IDX = new Map(), GRAVE = new Map();
  const st = { sel: new Set(), multi: false, anchor: null, span: 'semaine', drag: null, P: null, undo: [], redo: [], scrolled: '' };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const K = (pid, d) => pid + '|' + d;
  const EX0 = () => ({ codes: [], rondes: [], notes: [] });
  const reindex = () => { IDX = new Map(D.rows.map(r => [K(r.pid, r.d), r])); };
  function init(ctx, data) {
    C = ctx;
    if (data) D = { ready: !!data.ready, extras: !!data.extras, codes: data.codes || [], rows: (data.rows || []).map(r => ({ ...r, ex: r.ex || EX0() })), fermes: data.fermes || [], ann: data.ann || null, rot: data.rot || null, col: data.col || null };
    D.codes.sort((a, b) => (a.ordre || 0) - (b.ordre || 0)); reindex();
  }
  const code = c => D.codes.find(x => x.code === c) || null;
  const codes = all => D.codes.filter(c => all || c.actif !== false);
  const pers = () => (C.PERS() || []);
  const pidOf = name => { const p = pers().find(x => x.aff === name); return p ? p.id : null; };
  const nameOf = pid => { const p = pers().find(x => x.id === pid); return p ? p.aff : ''; };
  const rowOf = (name, d) => { const id = pidOf(name); return id ? IDX.get(K(id, d)) || null : null; };
  const codeOf = (name, d) => { const r = rowOf(name, d); return r && r.code ? code(r.code) : null; };
  const hoursOf = (name, d) => { const r = rowOf(name, d); if (!r) return null; const c = r.code ? code(r.code) : null; const h = c ? (c.pres === false ? 0 : +c.h || 0) : 0; const cg = window.CNG && CNG.partial ? CNG.partial(name, d) : 0; return Math.max(0, h - cg); };
  /* qui est de service sur un code (horaire principal ou code « en plus ») */
  const onDuty = (cod, d) => { if (!cod) return []; const L = String(cod).split(',').map(s => s.trim()); return D.rows.filter(r => r.d === d && (L.includes(r.code) || (r.ex?.codes || []).some(c => L.includes(c)))).map(r => nameOf(r.pid)).filter(Boolean).sort((a, b) => a.localeCompare(b, 'fr')); };
  const designated = (k, d) => D.rows.filter(r => r.d === d && (r.ex?.rondes || []).includes(k)).map(r => nameOf(r.pid)).filter(Boolean);

  /* ---------- jours fériés belges + fermetures ---------- */
  function easter(y) { const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1; return new Date(y, mo - 1, da); }
  const iso = d => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  const add = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const HOL = {};
  function holidays(y) { if (!HOL[y]) { const e = easter(y); HOL[y] = { [`${y}-01-01`]: 'Nouvel An', [iso(add(e, 1))]: 'Lundi de Pâques', [`${y}-05-01`]: 'Fête du Travail', [iso(add(e, 39))]: 'Ascension', [iso(add(e, 50))]: 'Lundi de Pentecôte', [`${y}-07-21`]: 'Fête nationale', [`${y}-08-15`]: 'Assomption', [`${y}-11-01`]: 'Toussaint', [`${y}-11-11`]: 'Armistice', [`${y}-12-25`]: 'Noël' }; } return HOL[y]; }
  const ferie = d => { const f = D.fermes.find(x => x.d === d); return f ? f.lib : holidays(+d.slice(0, 4))[d] || null; };
  const isoWeek = d => { const x = new Date(d + 'T00:00'); x.setDate(x.getDate() + 3 - (x.getDay() + 6) % 7); const w1 = new Date(x.getFullYear(), 0, 4); return 1 + Math.round(((x - w1) / 864e5 - 3 + (w1.getDay() + 6) % 7) / 7); };

  /* ---------- annuler / rétablir ---------- */
  /* une étape = prestations + jours de fermeture + (facultatif) les interventions touchées (date, heure, techniciens) */
  const snap = () => JSON.stringify({ rows: D.rows, fermes: D.fermes });
  const IF = i => ({ plan: i.plan ?? null, cin: i.cin ?? null, t1: i.t1 ?? null, t2: i.t2 ?? null });
  function remember(ints) { st.undo.push({ p: snap(), ints: (ints || []).map(i => [i, IF(i)]) }); if (st.undo.length > 50) st.undo.shift(); st.redo = []; }
  const now = e => ({ p: snap(), ints: e.ints.map(([i]) => [i, IF(i)]) });
  function restore(e) { const o = JSON.parse(e.p); D.rows = o.rows; D.fermes = o.fermes; reindex(); e.ints.forEach(([i, v]) => Object.assign(i, v)); }
  function undo() { if (!st.undo.length) return C.toast('Rien à annuler'); const e = st.undo.pop(); st.redo.push(now(e)); restore(e); C.log('Prestations', 'annuler'); C.toast('Action annulée'); C.changed(); st.P && st.P.rer(); }
  function redo() { if (!st.redo.length) return C.toast('Rien à rétablir'); const e = st.redo.pop(); st.undo.push(now(e)); restore(e); C.log('Prestations', 'rétablir'); C.toast('Action rétablie'); C.changed(); st.P && st.P.rer(); }

  /* ---------- ordre et affichage des colonnes (paramètre « colonnes », commun à tous) ---------- */
  const teamOf = t => { const id = pidOf(t); const T = window.TEAMS && id ? TEAMS.ofPerson(id) : []; return T[0] || null; };
  function orderTechs(list) {
    const cfg = D.col || {}, ids = cfg.order || [], hid = new Set(cfg.hidden || []);
    const rank = t => { const i = ids.indexOf(pidOf(t)); return i < 0 ? 1e6 + list.indexOf(t) : i; };
    let L = list.filter(t => !hid.has(pidOf(t))).sort((a, b) => rank(a) - rank(b)), groups = null;
    if (cfg.group && window.TEAMS) {
      const T = TEAMS.all().filter(x => x.actif !== false), gi = t => { const x = teamOf(t); return x ? T.indexOf(x) : 1e6; };
      L.sort((a, b) => (gi(a) - gi(b)) || (rank(a) - rank(b)));
      groups = {}; let prev = null; L.forEach(t => { const x = teamOf(t), nom = x ? x.nom : 'Sans équipe'; if (nom !== prev) groups[t] = { nom, col: x?.couleur || '' }; prev = nom; });
    }
    return { techs: L, groups, hidden: list.filter(t => hid.has(pidOf(t))) };
  }
  function moveCol(from, to) { /* glisser un nom d'en-tête sur un autre */
    const P = st.P; if (!P || from === to) return; const L = P.techs.slice(), a = L.indexOf(from), b = L.indexOf(to); if (a < 0 || b < 0) return;
    L.splice(a, 1); L.splice(b, 0, from); const cfg = { ...(D.col || {}) }, rest = (cfg.order || []).filter(id => !L.some(t => pidOf(t) === id));
    cfg.order = [...L.map(pidOf).filter(Boolean), ...rest]; D.col = cfg; C.log('Planning', `ordre des colonnes : ${L.join(', ')}`); C.changed(); P.rer();
  }
  function editCols() {
    const P = st.P; if (!P) return; const all = (P.allTechs || P.techs).slice(), cfg = JSON.parse(JSON.stringify(D.col || {}));
    let L = orderTechs(all).techs.concat(orderTechs(all).hidden); const hid = new Set(cfg.hidden || []);
    const draw = () => `<p class="mut">Glissez ⠿ ou utilisez ↑ ↓. Décochez pour masquer une personne du planning (ses données restent). L'ordre vaut pour tout le monde.</p>
      <label class="rck" style="margin:6px 0 10px"><input type="checkbox" id="col_grp" ${cfg.group ? 'checked' : ''}><span>Regrouper les colonnes par équipe</span></label>
      <div class="prs-list" id="col_l">${L.map((t, i) => { const tm = teamOf(t); return `<div class="prs-li" data-li="${i}"><span class="prs-h" data-lh="${i}" aria-label="Glisser">⠿</span><label class="rck"><input type="checkbox" data-cv="${esc(t)}" ${hid.has(pidOf(t)) ? '' : 'checked'}><span class="sw" style="background:${C.COL[t] || '#ddd'}"></span><b>${esc(t)}</b></label>${tm ? `<span class="prs-tm">${esc(tm.nom)}</span>` : ''}<span class="sp"></span><button class="btn sec s" data-cu="${i}" ${i ? '' : 'disabled'} aria-label="Monter">↑</button><button class="btn sec s" data-cd="${i}" ${i < L.length - 1 ? '' : 'disabled'} aria-label="Descendre">↓</button></div>`; }).join('')}</div>`;
    modal('Colonnes du planning', `<div id="col_box">${draw()}</div>`, () => {
      cfg.order = L.map(pidOf).filter(Boolean); cfg.hidden = [...hid]; cfg.group = document.getElementById('col_grp').checked; D.col = cfg;
      C.log('Planning', `colonnes : ${L.filter(t => !hid.has(pidOf(t))).join(', ')}${cfg.hidden.length ? ' · ' + cfg.hidden.length + ' masquée(s)' : ''}${cfg.group ? ' · par équipe' : ''}`); C.changed(); P.rer();
    });
    const box = document.getElementById('col_box'), redraw = () => { const g = document.getElementById('col_grp').checked; box.innerHTML = draw(); document.getElementById('col_grp').checked = g; cfg.group = g; };
    box.addEventListener('click', ev => { const b = ev.target.closest('[data-cu],[data-cd]'); if (!b) return; const i = +(b.dataset.cu ?? b.dataset.cd), j = b.dataset.cu != null ? i - 1 : i + 1; [L[i], L[j]] = [L[j], L[i]]; redraw(); });
    box.addEventListener('change', ev => { const t = ev.target; if (t.dataset.cv) { const id = pidOf(t.dataset.cv); t.checked ? hid.delete(id) : hid.add(id); } });
    listDrag(box, () => L, n => { L = n; redraw(); });
  }
  /* glisser pour réordonner une liste (souris et doigt) : poignée [data-lh], lignes [data-li] */
  function listDrag(box, get, set) {
    box.addEventListener('pointerdown', ev => { const h = ev.target.closest('[data-lh]'); if (!h) return; ev.preventDefault(); const from = +h.dataset.lh, row = h.closest('[data-li]'); row.classList.add('drag'); let to = from;
      const mv = e => { const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-li]'); box.querySelectorAll('.prs-li').forEach(x => x.classList.remove('over')); if (el) { to = +el.dataset.li; el.classList.add('over'); } };
      const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); row.classList.remove('drag'); if (to !== from) { const L = get().slice(), [x] = L.splice(from, 1); L.splice(to, 0, x); set(L); } else box.querySelectorAll('.prs-li').forEach(x => x.classList.remove('over')); };
      addEventListener('pointermove', mv); addEventListener('pointerup', up); });
  }

  /* ---------- modifications ---------- */
  function rowFor(tech, day, create) {
    const pid = pidOf(tech); if (!pid) return null; const k = K(pid, day); let r = IDX.get(k);
    if (!r && create) { r = { id: GRAVE.get(k) || (crypto.randomUUID ? crypto.randomUUID() : 'p' + Date.now() + Math.random()), pid, d: day, code: null, note: '', ex: EX0() }; GRAVE.delete(k); D.rows.push(r); IDX.set(k, r); }
    return r;
  }
  function prune(r) { const e = r.ex || EX0(); if (!r.code && !r.note && !e.codes.length && !e.rondes.length && !e.notes.length) { D.rows.splice(D.rows.indexOf(r), 1); const k = K(r.pid, r.d); IDX.delete(k); GRAVE.set(k, r.id); } }
  /* op : { main: code } · { extra: code } (bascule) · { ronde: k } (bascule) · { note: texte } · { clear: 'all' | 'main' | 'extras' | 'notes' } */
  function apply(cells, op, noUndo) {
    if (!noUndo) remember(); let n = 0;
    const tog = (arr, v, on) => { const i = arr.indexOf(v); if (on === undefined) on = i < 0; if (on && i < 0) arr.push(v); if (!on && i >= 0) arr.splice(i, 1); };
    const allHave = (key, v) => cells.every(({ tech, day }) => (rowOf(tech, day)?.ex?.[key] || []).includes(v));
    const want = op.extra ? !allHave('codes', op.extra) : op.ronde ? !allHave('rondes', op.ronde) : undefined;
    cells.forEach(({ tech, day }) => {
      if (op.clear) { const r = rowOf(tech, day); if (!r) return; if (op.clear === 'all') { r.code = null; r.note = ''; r.ex = EX0(); } if (op.clear === 'main') r.code = null; if (op.clear === 'extras') { r.ex.codes = []; r.ex.rondes = []; } if (op.clear === 'notes') { r.note = ''; r.ex.notes = []; }
        if (!D.extras && !r.code) { r.note = ''; r.ex = EX0(); } prune(r); n++; return; }
      const r = rowFor(tech, day, true); if (!r) return; r.ex = r.ex || EX0();
      if (op.main !== undefined) r.code = op.main || null;
      if (op.extra) tog(r.ex.codes, op.extra, want);
      if (op.ronde) tog(r.ex.rondes, op.ronde, want);
      if (op.note) { if (!r.note) r.note = op.note; else if (D.extras) r.ex.notes.push(op.note); else r.note += ' · ' + op.note; }
      if (!D.extras && !r.code) { /* sans le script 20, une prestation doit avoir un horaire principal */ r.note = ''; r.ex = EX0(); prune(r); return; }
      prune(r); n++;
    });
    return n;
  }
  const set = (cells, cod, note) => apply(cells, cod === '' ? { clear: 'all' } : cod === undefined ? { note } : { main: cod }); /* compatibilité */

  /* ---------- grille ---------- */
  const sev = c => c && c.type === 'absence';
  const DN = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
  const shortDay = d => { const x = new Date(d + 'T00:00'); return DN[x.getDay()] + ' ' + String(x.getDate()).padStart(2, '0') + '/' + String(x.getMonth() + 1).padStart(2, '0'); };
  const dayLbl = d => { const x = new Date(d + 'T00:00'); return `<span class="prs-dn">${DN[x.getDay()]}</span><span class="prs-dd">${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}</span>`; };
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const weekLbl = d => { const a = new Date(d + 'T00:00'); a.setDate(a.getDate() - (a.getDay() + 6) % 7); const b = add(a, 6); return `${a.getDate()} ${a.getMonth() !== b.getMonth() ? MOIS[a.getMonth()] + ' ' : ''}– ${b.getDate()} ${MOIS[b.getMonth()]}`; };
  function cellHTML(t, d, P, compact) {
    const r = rowOf(t, d), c = r && r.code ? code(r.code) : null, ex = r?.ex || EX0(), L = P.on(t, d), key = t + '|' + d;
    const R = P.rondes ? P.rondes(d) : [], dz = new Set(ex.rondes);
    const auto = c ? R.filter(x => !designated(x.k, d).length && String(x.horaire).split(',').some(h => h === c.code || ex.codes.includes(h))) : [];
    const desig = R.filter(x => dz.has(x.k)).concat((P.forms || []).filter(f => dz.has(f.k) && !R.some(x => x.k === f.k)));
    const extra = ex.codes.map(code).filter(Boolean), notes = [r?.note, ...(ex.notes || [])].filter(Boolean);
    const cg = window.CNG ? CNG.cellInfo(t, d) : null, cgB = cg && (cg.pend || !c || c.code !== cg.type) ? `<span class="prs-cg${cg.pend ? '' : ' ok'}" title="Congé ${cg.pend ? 'en attente de validation' : 'validé'} (module Congés)">${esc(cg.type)}${cg.hrs ? ' ' + esc(cg.hrs) : ''} ${cg.pend ? '?' : '✓'}</span>` : '';
    const cls = `pcell prs-c${st.sel.has(key) ? ' prs-sel' : ''}${sev(c) ? ' prs-abs' : ''}${P.groups && P.groups[t] ? ' prs-g0' : ''}${cg && cg.pend ? ' prs-pend' : ''}`;
    if (compact) return `<td class="${cls} prs-cp" data-day="${d}" data-tech="${esc(t)}" data-cell="1" style="${c ? 'background:' + c.col : ''}" title="${esc(t)} · ${esc(d)}${c ? ' · ' + esc(c.lib) : ''}${extra.length ? ' + ' + esc(extra.map(x => x.lib).join(', ')) : ''}${notes.length ? ' · ✎ ' + esc(notes.join(' | ')) : ''}${L.length ? ' · ' + L.length + ' intervention(s)' : ''}">${c ? `<b>${esc(c.code)}</b>` : ''}${cgB}${extra.map(x => `<i class="prs-xb" style="background:${esc(x.col)}">${esc(x.code)}</i>`).join('')}${desig.length || auto.length ? '<i class="prs-rd">◉</i>' : ''}${notes.length ? '<i class="prs-nd">✎</i>' : ''}${L.length ? `<i class="prs-in">${L.length}</i>` : ''}</td>`;
    return `<td class="${cls}" data-day="${d}" data-tech="${esc(t)}" data-cell="1" style="${c ? 'background:' + c.col : ''}">
      ${!c && window.CNG && CNG.defCode ? (dc => dc ? `<div class="prs-def" title="Horaire par défaut de l'équipe">${esc(dc.code)} ${esc(dc.lib)}</div>` : '')(CNG.defCode(t, d)) : ''}${c ? `<div class="prs-code" title="${esc(c.lib)}${c.deb ? ' ' + esc(c.deb) + '–' + esc(c.fin) : ''}"><b>${esc(c.code)}</b> ${esc(c.lib)}${c.deb ? ` <span>${esc(c.deb)}–${esc(c.fin)}</span>` : ''}</div>` : ''}
      ${cgB}${extra.map(x => `<span class="prs-x" style="background:${esc(x.col)}" title="${esc(x.lib)}">${esc(x.code)} ${esc(x.lib)}</span>`).join('')}
      ${desig.map(x => `<span class="prs-r prs-rdz" title="Ronde désignée : ${esc(x.nom)}">◉ ${esc(x.court)}</span>`).join('')}${auto.map(x => `<span class="prs-r" title="Ronde de son horaire : ${esc(x.nom)}">◷ ${esc(x.court)}</span>`).join('')}
      ${notes.map(n => `<div class="prs-note">✎ ${esc(n)}</div>`).join('')}
      ${L.slice(0, 3).map(i => `<div class="chip" data-pi="${esc(i.id)}" style="background:${C.COL[t] || '#eee'}">${P.canPlan ? `<span class="prs-hd" data-drag="${esc(i.id)}" title="Glisser pour déplacer l'intervention" aria-label="Déplacer">⠿</span>` : ''}<span class="prs-it">${i.type === 'Préventif' ? 'P' : 'C'}</span> ${esc(i.cin || '')} ${esc(C.titleOf(i)).slice(0, 22)}</div>`).join('')}${L.length > 3 ? `<div class="mut" style="font-size:11px">+${L.length - 3} autre(s)</div>` : ''}
      ${sev(c) && L.length ? '<div class="prs-warn">⚠ intervention sur une absence</div>' : ''}</td>`;
  }
  function grid(days, techs, P) {
    st.P = P; const today = C.iso(C.TODAY), compact = st.span === 'annee';
    if (days.length === 1 && !compact && innerWidth < 700) { /* B3.40 : smartphone, vue Jour en cartes (une carte par technicien) */
      const d = days[0], fer = ferie(d), G = P.groups || {};
      return `<div class="prs-wrap prs-cardsw" id="prs_wrap"><div class="prs-grid prs-cards"><div class="prs-cday${d === today ? ' td' : ''}"><button class="btn sec s" data-pn="-1" aria-label="Jour précédent">←</button><span class="prs-cdl">${new Date(d + 'T00:00').toLocaleDateString('fr-BE', { weekday: 'long', day: 'numeric', month: 'long' })}${d === today ? ' <span class="prs-now">aujourd\'hui</span>' : ''}${fer ? ` · <span class="prs-ferl">${esc(fer)}</span>` : ''}</span><button class="btn sec s" data-pn="1" aria-label="Jour suivant">→</button></div>
        ${techs.map(t => `<div class="prs-crd">${G[t] ? `<div class="prs-cgr" style="${G[t].col ? '--gc:' + esc(G[t].col) : ''}">${esc(G[t].nom)}</div>` : ''}<div class="prs-cn"><span class="sw" style="background:${esc(C.COL[t] || '#ddd')}"></span>${esc(t)}</div>${cellHTML(t, d, P).replace(/^\s*<td/, '<div').replace(/<\/td>\s*$/, '</div>')}</div>`).join('')}
        ${(P.sousTraitance ? P.sousTraitance(d) : []).length ? `<div class="prs-crd"><div class="prs-cn">Sous-traitance</div><div class="prs-st">${P.sousTraitance(d).map(i => `<div class="chip" data-pi="${esc(i.id)}" style="background:var(--bg)">${esc(i.cin || '')} ${esc(C.titleOf(i)).slice(0, 40)}${i.t1 ? ' · ' + esc(i.t1) : ''}</div>`).join('')}</div></div>` : ''}</div></div>`;
    }
    const G = P.groups || {}, ncol = techs.length + 1 + (compact ? 0 : 1);
    const head = `<tr><th class="prs-d">Jour</th>${techs.map(t => `<th class="prs-t${G[t] ? ' prs-g0' : ''}" data-prs-col="${esc(t)}" title="Clic : sélectionner la colonne${P.canEdit ? ' · glisser : déplacer la colonne' : ''}">${G[t] ? `<span class="prs-grp" style="${G[t].col ? '--gc:' + esc(G[t].col) : ''}">${esc(G[t].nom)}</span>` : ''}<span class="sw" style="background:${C.COL[t] || '#ddd'}"></span>${esc(t)}</th>`).join('')}${compact ? '' : '<th class="prs-st">Sous-traitance</th>'}</tr>`;
    let prevW = null, wi = 0;
    const rows = days.map(d => {
      const fer = ferie(d), x = new Date(d + 'T00:00'), dow = x.getDay(), we = dow === 0 || dow === 6, w = isoWeek(d), newW = w !== prevW; prevW = w; if (newW) wi++;
      const R = P.rondes ? P.rondes(d) : [], any = D.rows.some(r => r.d === d);
      const warn = compact ? [] : codes().filter(c => c.min != null && c.min !== '' && +c.min > 0 && c.type === 'horaire' && !we && !fer).map(c => ({ c, n: D.rows.filter(r => r.d === d && r.code === c.code).length })).filter(o => o.n < +o.c.min);
      const R0 = any && !compact ? R.filter(r => !designated(r.k, d).length && !onDuty(r.horaire, d).length) : [];
      const m1 = x.getDate() === 1;
      const band = newW ? `<tr class="prs-band${compact ? ' c' : ''}"><th colspan="${ncol}"><span class="prs-bl"><b>Semaine ${w}</b> · ${weekLbl(d)}${isoWeek(today) === w && today.slice(0, 4) === d.slice(0, 4) ? ' · <i>cette semaine</i>' : ''}</span></th></tr>` : '';
      return `${band}<tr class="${fer ? 'prs-fer' : we ? 'prs-we' : ''}${wi % 2 ? ' prs-wa' : ' prs-wb'}${m1 && compact ? ' prs-m1' : ''}${d === today ? ' prs-today' : ''}">
        <th class="prs-d${d === today ? ' td' : ''}" data-prs-row="${d}" title="Sélectionner toute la ligne">${m1 && compact ? `<span class="prs-ml">${x.toLocaleDateString('fr-BE', { month: 'long' })}</span>` : ''}${dayLbl(d)}${d === today ? '<span class="prs-now">aujourd\'hui</span>' : ''}${fer ? `<div class="prs-ferl">${esc(fer)}</div>` : ''}${warn.map(o => `<div class="prs-min">⚠ ${esc(o.c.lib)} ${o.n}/${o.c.min}</div>`).join('')}${R0.map(r => `<div class="prs-min" title="Personne n'est prévu pour cette ronde">⚠ ${esc(r.court)} : personne</div>`).join('')}</th>
        ${techs.map(t => cellHTML(t, d, P, compact)).join('')}
        ${compact ? '' : `<td class="prs-st">${(P.sousTraitance ? P.sousTraitance(d) : []).map(i => `<div class="chip" data-pi="${esc(i.id)}" style="background:var(--bg)">${esc(i.cin || '')} ${esc(C.titleOf(i)).slice(0, 26)}${i.t1 ? ' · ' + esc(i.t1) : ''}</div>`).join('')}</td>`}</tr>`;
    }).join('');
    const foot = `<tr class="prs-foot"><th class="prs-d">Période</th>${techs.map(t => { let h = 0; const ab = {}, ga = {}; days.forEach(d => { const r = rowOf(t, d); if (!r) return; const c = r.code ? code(r.code) : null; if (c) { if (c.pres !== false) h += +c.h || 0; else ab[c.code] = (ab[c.code] || 0) + 1; } (r.ex?.codes || []).forEach(x => ga[x] = (ga[x] || 0) + 1); });
      return `<td><b>${fmtH(h)}</b>${Object.keys(ab).length || Object.keys(ga).length ? `<div class="mut">${[...Object.entries(ab), ...Object.entries(ga)].map(([k, n]) => `${esc(k)} ${n} j`).join(' · ')}</div>` : ''}</td>`; }).join('')}${compact ? '' : '<td></td>'}</tr>`;
    return `<div class="prs-wrap${st.full ? ' full' : ''}" id="prs_wrap"><table class="prs-grid${compact ? ' compact' : ''}">${head}${rows}${foot}</table></div>`;
  }
  const fmtH = h => (Math.round(h * 100) / 100).toString().replace('.', ',') + ' h';
  /* après affichage : se placer sur aujourd'hui (une fois par période) */
  function after() { const w = document.getElementById('prs_wrap'); if (!w) return; const key = st.span + (st.P?.days?.[0] || ''); if (st.scrolled === key) { if (st.scrollTop != null) { w.scrollTop = st.scrollTop; w.scrollLeft = st.scrollLeft; } return; } st.scrolled = key; const t = w.querySelector('tr.prs-today'); if (t) w.scrollTop = Math.max(0, t.offsetTop - 80); }

  /* ---------- barre d'outils ---------- */
  function toolbar(P) {
    const n = st.sel.size, ed = P.canEdit && D.ready;
    if (!D.ready) return `<div class="alert w">Prestations pas encore installées : exécutez le script SQL <b>19_prestations.sql</b> dans Supabase pour encoder les horaires et les absences.</div>`;
    return `<div class="prs-bar">
      <div class="row prs-r1"><b id="prs_n">${n ? `${n} case(s) sélectionnée(s)` : (MOUSE() ? (MAC && !IPAD ? '⌘ (ou Ctrl) + clic ou glisser pour sélectionner · ' : 'Ctrl + clic ou Ctrl + glisser pour sélectionner · ') : 'Activez « Multi » puis touchez les cases pour sélectionner · ') + 'clic droit (appui long) pour l\'anneau'}</b>
        ${MOUSE() ? '' : `<button class="btn sec s ${st.multi ? 'on' : ''}" data-prs-multi aria-pressed="${st.multi}" title="Sur tablette : ajouter ou retirer des cases une à une (comme Ctrl + clic)">⊕<span class="prs-ml2"> Multi</span></button>`}
        ${ed ? `<button class="btn sec s" data-prs-undo ${st.undo.length ? '' : 'disabled'} title="Annuler (Ctrl+Z)" aria-label="Annuler">↶</button><button class="btn sec s" data-prs-redo ${st.redo.length ? '' : 'disabled'} title="Rétablir (Ctrl+Y)" aria-label="Rétablir">↷</button>` : ''}
        <button class="btn sec s prs-dk" data-prs-clear ${n ? '' : 'disabled'}>Désélectionner</button><button class="btn sec s prs-dk" data-prs-day ${n === 1 ? '' : 'disabled'}>Ouvrir la journée</button>
        ${ed ? `<button class="btn s" data-prs-ring ${n ? '' : 'disabled'}>◎ Anneau</button>` : ''}<button class="btn sec s prs-more" data-prs-more aria-expanded="${!!st.more}" aria-label="Plus d'outils" title="Plus d'outils">⋯</button></div>
      ${!D.extras && ed ? '<div class="mut" style="font-size:12.5px;margin-top:4px">Garde, rondes désignées et notes multiples : exécutez le script SQL 20_prestations_extras.sql.</div>' : ''}
      <div class="row hs prs-r2${st.more ? ' open' : ''}" style="gap:6px;flex-wrap:wrap;margin-top:6px"><button class="btn sec s prs-mo" data-prs-clear ${n ? '' : 'disabled'}>Désélectionner</button><button class="btn sec s prs-mo" data-prs-day ${n === 1 ? '' : 'disabled'}>Ouvrir la journée</button>${ed ? '<button class="btn sec s" data-prs-rot>↻ Rotations</button><button class="btn sec s" data-prs-codes>Codes horaires</button><button class="btn sec s" data-prs-fer>Jours de fermeture</button>' : ''}${ed ? `<button class="btn sec s" data-prs-cols>☰ Colonnes${(D.col?.hidden || []).length ? ` · ${D.col.hidden.length} masquée(s)` : ''}</button>` : ''}<button class="btn sec s" data-prs-xls>⬇ Export Excel</button><button class="btn sec s" data-prs-leg aria-expanded="${!!st.leg}">ⓘ Légende des codes</button></div>
      ${st.leg ? `<div class="prs-leg">${codes().map(c => `<span class="prs-lg"><b style="background:${esc(c.col)}">${esc(c.code)}</b>${esc(c.lib)}<i>${c.type === 'absence' ? 'absence' : c.type === 'autre' ? 's\'ajoute à l\'horaire' : c.deb ? esc(c.deb) + '–' + esc(c.fin) : ''}</i></span>`).join('')}<span class="prs-lg"><b class="prs-rdz">◉</b>ronde désignée<i>prioritaire</i></span><span class="prs-lg"><b style="background:#eef4fd;color:#0B57D0">◷</b>ronde de l'horaire<i>à tous</i></span></div>` : ''}
    </div>`;
  }
  function refreshSel() {
    document.querySelectorAll('.prs-c').forEach(td => td.classList.toggle('prs-sel', st.sel.has(td.dataset.tech + '|' + td.dataset.day)));
    const b = document.querySelector('.prs-bar'); if (b && st.P) { const g = document.querySelector('.prs-grid'), y0 = g ? g.getBoundingClientRect().top : 0; const t = document.createElement('div'); t.innerHTML = toolbar(st.P); b.replaceWith(t.firstElementChild);
      if (g) { const dy = g.getBoundingClientRect().top - y0; if (Math.abs(dy) > 0.5) scrollBy(0, dy); } } /* B3.33 : la grille ne bouge jamais sous la souris */
  }
  const cellsOf = keys => [...keys].map(k => { const i = k.lastIndexOf('|'); return { tech: k.slice(0, i), day: k.slice(i + 1) }; });
  function rect(a, b) { const P = st.P, T = P.techs, Dy = P.days, [ta, da] = [a.slice(0, a.lastIndexOf('|')), a.slice(a.lastIndexOf('|') + 1)], [tb, db] = [b.slice(0, b.lastIndexOf('|')), b.slice(b.lastIndexOf('|') + 1)];
    const t0 = Math.min(T.indexOf(ta), T.indexOf(tb)), t1 = Math.max(T.indexOf(ta), T.indexOf(tb)), d0 = Math.min(Dy.indexOf(da), Dy.indexOf(db)), d1 = Math.max(Dy.indexOf(da), Dy.indexOf(db)), out = [];
    for (let i = t0; i <= t1; i++) for (let j = d0; j <= d1; j++) out.push(T[i] + '|' + Dy[j]); return out; }

  /* ---------- souris et doigt : clic, glisser, Ctrl + clic, clic droit, appui long ---------- */
  let LP = null, LTOUCH = 0; /* B3.39 : appui long 650 ms, annulé si le doigt bouge > 10 px ou si la page défile */
  addEventListener('scroll', () => { if (LP && !LP.fired) { clearTimeout(LP.t); LP = null; } }, true);
  document.addEventListener('pointerdown', ev => { if (ev.pointerType === 'touch') LTOUCH = Date.now(); }, true);
  const MOUSE = () => { try { return matchMedia('(any-pointer:fine)').matches; } catch (e) { return true; } };
  const keyOf = td => td.dataset.tech + '|' + td.dataset.day;
  /* B3.34 : Ctrl lu uniquement sur le clic lui-même (le suivi clavier pouvait rester « bloqué » : clic simple = ajout, clic ailleurs sans effet) */
  const MAC = /Mac|iPad|iPhone/i.test(navigator.platform || '') || (navigator.userAgent.includes('Mac') && 'ontouchend' in document);
  /* B3.38 : sur iPad, Safari laisse ⌘ « enfoncée » dans les clics (cmd=1 vu au diagnostic) → sur iPad seule Ctrl compte ;
     Ctrl est lue sur le clic et au clavier (relâchement, changement d'appli ou d'onglet = remise à zéro) */
  const IPAD = /iPad/i.test(navigator.userAgent) || (/Mac/i.test(navigator.platform || '') && (navigator.maxTouchPoints || 0) > 1);
  let KC = false; const kcOff = () => { KC = false; };
  addEventListener('keydown', e => { if (e.key === 'Control') KC = true; else if (!e.ctrlKey) KC = false; }, true);
  addEventListener('keyup', e => { if (e.key === 'Control' || !e.ctrlKey) KC = false; }, true);
  addEventListener('blur', kcOff); document.addEventListener('visibilitychange', kcOff);
  const ADD = ev => !!(ev.ctrlKey || KC || (!IPAD && ev.metaKey));
  document.addEventListener('dragstart', ev => { if (ev.target.closest && ev.target.closest('.prs-grid')) ev.preventDefault(); }, true);
  const cellAt = (x, y) => { const el = document.elementFromPoint(x, y); return el && el.closest ? el.closest('.prs-c') : null; };
  document.addEventListener('pointerdown', ev => {
    const td = ev.target.closest && ev.target.closest('.prs-c'); const inGrid = ev.target.closest && ev.target.closest('.prs-grid');
    if (!st.P) return;
    const keep = el => el.closest('.prs-ring,#modal,.pbk,button,select,input,textarea,a,label,[data-pspan],[data-prs-ring]');
    if (!inGrid) { if (st.sel.size && ev.target.closest && !keep(ev.target) && !ADD(ev)) { st.sel.clear(); refreshSel(); } return; }
    if (!td && !ev.target.closest('[data-prs-col],[data-prs-row]')) { if (st.sel.size && !keep(ev.target) && !ADD(ev)) { st.sel.clear(); refreshSel(); } return; } /* clic dans la grille hors des cases */
    const hd = ev.target.closest('[data-prs-col],[data-prs-row]');
    if (hd && ev.button === 0 && hd.dataset.prsCol != null && ev.pointerType === 'mouse' && st.P.canEdit) { /* clic = sélection, glisser = déplacer la colonne */
      const t0 = hd.dataset.prsCol, x0 = ev.clientX, multi = ADD(ev); let moved = false; ev.preventDefault();
      const mv = e => { if (Math.abs(e.clientX - x0) > 8) { moved = true; document.body.classList.add('dragging'); document.querySelectorAll('.prs-t').forEach(x => x.classList.toggle('over', x === document.elementFromPoint(e.clientX, e.clientY)?.closest('.prs-t') && x !== hd)); hd.classList.add('moving'); } };
      const up = e => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); document.body.classList.remove('dragging'); document.querySelectorAll('.prs-t').forEach(x => x.classList.remove('over', 'moving'));
        if (moved) { const to = document.elementFromPoint(e.clientX, e.clientY)?.closest('.prs-t'); if (to && to.dataset.prsCol !== t0) moveCol(t0, to.dataset.prsCol); return; }
        if (!multi) { if (st.sel.size) { st.sel.clear(); refreshSel(); } return; } /* B3.32 : clic simple sur l'en-tête = rien (sélection seulement par Ctrl ou glisser) */ const ks = st.P.days.map(d => t0 + '|' + d), all = ks.every(k => st.sel.has(k)); ks.forEach(k => all ? st.sel.delete(k) : st.sel.add(k)); refreshSel(); };
      addEventListener('pointermove', mv); addEventListener('pointerup', up); return; }
    if (hd && ev.button === 0) { if (!(ADD(ev) || (ev.pointerType === 'touch' && st.multi))) { if (st.sel.size) { st.sel.clear(); refreshSel(); } return; } const ks = hd.dataset.prsCol != null ? st.P.days.map(d => hd.dataset.prsCol + '|' + d) : st.P.techs.map(t => t + '|' + hd.dataset.prsRow); const all = ks.every(k => st.sel.has(k)); if (!(ev.ctrlKey || ev.metaKey || st.multi)) st.sel.clear(); ks.forEach(k => all ? st.sel.delete(k) : st.sel.add(k)); refreshSel(); return; }
    if (!td || ev.target.closest('[data-drag]') || (ev.button === 2 && !(MAC && ev.ctrlKey))) return; /* seule la poignée ⠿ déplace une intervention */
    const k = keyOf(td), touch = ev.pointerType === 'touch';
    if (touch) {
      LP = { x: ev.clientX, y: ev.clientY, k, t: setTimeout(() => { LP && (LP.fired = true); if (!st.sel.has(k)) { st.sel.clear(); st.sel.add(k); refreshSel(); } openRing(ev.clientX, ev.clientY); }, 650) };
      if (st.multi && st.sel.has(k)) { st.drag = { a: k, base: new Set(st.sel) }; }
      return;
    }
    if (ev.shiftKey && st.anchor && ADD(ev)) { st.sel = new Set(rect(st.anchor, k)); refreshSel(); return; }
    /* B3.31 : Ctrl maintenu + clic ou glisser = ajouter ; clic sur la seule case sélectionnée = la désélectionner */
    try { getSelection().removeAllRanges(); } catch (e) { }
    if (ADD(ev)) { const was = st.sel.has(k); st.drag = { a: k, base: new Set(st.sel), moved: false, toggle: was ? k : null }; st.sel.add(k); st.anchor = k; refreshSel(); ev.preventDefault(); return; }
    /* B3.36 : clic gauche simple (ou glisser sans Ctrl) = tout désélectionner ; on ne sélectionne qu'avec Ctrl / ⌘ */
    if (st.sel.size) { st.sel.clear(); refreshSel(); } st.drag = null; ev.preventDefault();
  });
  document.addEventListener('pointermove', ev => {
    if (LP && Math.hypot(ev.clientX - LP.x, ev.clientY - LP.y) > 10) { clearTimeout(LP.t); if (!st.drag) LP = null; }
    if (!st.drag || !st.P) return; const td = cellAt(ev.clientX, ev.clientY); if (!td) return; if (keyOf(td) !== st.drag.a) st.drag.moved = true;
    const S = new Set([...st.drag.base, ...rect(st.drag.a, keyOf(td))]); if (S.size !== st.sel.size || [...S].some(x => !st.sel.has(x))) { st.sel = S; refreshSel(); }
  });
  document.addEventListener('pointerup', ev => {
    if (st.drag && !st.drag.moved && st.drag.toggle && ev.pointerType !== 'touch') { st.sel.delete(st.drag.toggle); st.drag = null; refreshSel(); return; }
    if (LP) { clearTimeout(LP.t); const lp = LP; LP = null; if (!lp.fired && !st.drag) { const k = lp.k; if (st.multi) { st.sel.has(k) ? st.sel.delete(k) : st.sel.add(k); } else { st.sel.clear(); } /* B3.37 : toucher sans « Multi » = désélectionner */ st.anchor = k; refreshSel(); } }
    st.drag = null;
  });
  document.addEventListener('contextmenu', ev => { const td = ev.target.closest && ev.target.closest('.prs-c'); if (!td || !st.P) return; ev.preventDefault(); if (ev.pointerType === 'touch' || Date.now() - LTOUCH < 1500) return; /* au doigt : seul l'appui long (650 ms) ouvre l'anneau */ if (MAC && ev.ctrlKey) return; /* Mac : Ctrl+clic = ajouter, pas l'anneau */ const k = keyOf(td); if (!st.sel.has(k)) { st.sel = new Set([k]); st.anchor = k; refreshSel(); } openRing(ev.clientX, ev.clientY); });
  document.addEventListener('keydown', ev => {
    if (!st.P || !document.querySelector('.prs-grid') || ev.target.closest('input,select,textarea') || document.querySelector('#modal .modal')) return;
    const z = (ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z', y = (ev.ctrlKey || ev.metaKey) && (ev.key.toLowerCase() === 'y' || (ev.shiftKey && ev.key.toLowerCase() === 'z'));
    if (y) { ev.preventDefault(); if (st.P.canEdit) redo(); return; } if (z) { ev.preventDefault(); if (st.P.canEdit) undo(); return; }
    if (ev.key === 'Escape') { closeRing(); st.sel.clear(); refreshSel(); }
    if ((ev.key === 'Delete' || ev.key === 'Backspace') && st.sel.size && st.P.canEdit) { ev.preventDefault(); act('clear:all'); }
  });

  /* ---------- actions (barre, anneau) ---------- */
  function act(a) {
    const P = st.P; if (!P) return; const L = cellsOf(st.sel); if (!L.length && !['undo', 'redo'].includes(a)) return C.toast('Sélectionnez d\'abord des cases');
    const [t, v] = a.split(':'); const who = [...new Set(L.map(x => x.tech))].join(', '), when = [...new Set(L.map(x => x.day))].sort().map(C.fr).join(', ');
    if (t === 'day') { P.openDay(L[0].tech, L[0].day); return; }
    if (t === 'unplan') { if (!P.canPlan) return C.toast('Votre profil ne permet pas de planifier'); const I = [...new Set(L.flatMap(x => P.on(x.tech, x.day)))]; if (!I.length) return C.toast('Aucune intervention planifiée sur ces cases'); remember(I); I.forEach(i => P.unplan(i)); C.log('Planning', `${I.length} intervention(s) retirée(s) du planning · ${who}`); C.toast(`${I.length} intervention(s) renvoyée(s) dans « À planifier »`); P.rer(); C.changed(); return; }
    /* B3.30 : les absences passent toujours par une demande de congé (même circuit que l'onglet Congés) */
    const CG = window.CNG && CNG.ready && CNG.ready();
    if (t === 'cgo') { const ci = CG && CNG.cellInfo(L[0].tech, L[0].day); if (!ci) return C.toast('Pas de demande de congé sur cette case'); return CNG.detail(ci.id); }
    if (t === 'cgh') { if (!CG) return C.toast('Module Congés non installé'); return CNG.fromPlanning(L, null, { hours: true }); }
    if (t === 'cgx') { const cv = CG ? L.filter(x => CNG.cellInfo(x.tech, x.day)) : []; if (!cv.length) return C.toast('Pas de demande de congé sur la sélection'); return CNG.removeFromPlanning(cv); }
    if (t === 'code' && CG && code(v)?.type === 'absence') return CNG.fromPlanning(L, v);
    if (!P.canEdit) return C.toast('Votre profil ne permet pas de modifier le planning');
    const cov = CG ? L.filter(x => CNG.cellInfo(x.tech, x.day)) : [], free = cov.length ? L.filter(x => !cov.includes(x)) : L;
    if (cov.length && t === 'clear' && (v === 'all' || v === 'main')) { if (free.length) { apply(free, { clear: v }); C.log('Prestations', `effacé · ${free.length} case(s)`); P.rer(); C.changed(); } return CNG.removeFromPlanning(cov); }
    if (cov.length && t === 'code') { if (!free.length) return C.toast('Ces cases sont en congé : retirez d\'abord le congé (Effacer, ou l\'onglet Congés)'); C.toast(`${cov.length} case(s) en congé laissée(s) telles quelles`); }
    if (cov.length && t === 'code') L.splice(0, L.length, ...free);
    if ((t === 'extra' || t === 'ronde') && !D.extras) return C.toast('Exécutez d\'abord le script SQL 20 (garde, rondes désignées)');
    if (t === 'note') { modal('Note', `<div class="field"><label for="prs_nt">Note pour ${L.length} case(s)</label><input id="prs_nt" placeholder="ex. remplace Peter, formation Atlas…"></div><p class="mut">${D.extras ? 'La note s\'ajoute aux notes existantes.' : 'Une case doit avoir un horaire pour recevoir une note.'}</p>`, () => { const v2 = document.getElementById('prs_nt').value.trim(); if (!v2) return false; const n = apply(L, { note: v2 }); C.log('Prestations', `note « ${v2} » · ${n} case(s) · ${who}`); P.rer(); C.changed(); }); setTimeout(() => document.getElementById('prs_nt')?.focus(), 50); return; }
    let op, lab;
    if (t === 'code') { const c = code(v); op = { main: v }; lab = c ? c.code + ' ' + c.lib : v; }
    else if (t === 'extra') { const c = code(v); op = { extra: v }; lab = '+ ' + (c ? c.lib : v); }
    else if (t === 'ronde') { op = { ronde: v }; lab = 'ronde désignée ' + ((P.forms || []).find(f => f.k === v)?.nom || v); }
    else if (t === 'clear') { op = { clear: v }; lab = { all: 'tout effacé', main: 'horaire effacé', extras: 'éléments en plus effacés', notes: 'notes effacées' }[v]; }
    else return;
    const n = apply(L, op); C.log('Prestations', `${lab} · ${n} case(s) · ${who} · ${when}`);
    const cc = t === 'code' ? code(v) : null; if (cc && cc.type === 'absence' && L.some(x => P.on(x.tech, x.day).length)) C.toast('⚠ Des interventions sont planifiées sur ces jours d\'absence'); else C.toast(`${lab} · ${n} case(s)`);
    P.rer(); C.changed();
  }
  function handle(ev, P, rer) { /* clics sur la barre d'outils */
    const b = ev.target.closest('[data-prs-more],[data-prs-multi],[data-prs-clear],[data-prs-day],[data-prs-rot],[data-prs-codes],[data-prs-fer],[data-prs-xls],[data-prs-undo],[data-prs-redo],[data-prs-ring],[data-prs-cols],[data-prs-leg]'); if (!b) return false;
    if (b.dataset.prsCols != null) { editCols(); return true; }
    if (b.dataset.prsLeg != null) { st.leg = !st.leg; refreshSel(); return true; }
    if (b.dataset.prsMore != null) { st.more = !st.more; refreshSel(); return true; }
    if (st.more && b.closest('.prs-r2') && b.dataset.prsLeg == null) st.more = false;
    if (b.dataset.prsMulti != null) { st.multi = !st.multi; refreshSel(); return true; }
    if (b.dataset.prsClear != null) { st.sel.clear(); refreshSel(); return true; }
    if (b.dataset.prsDay != null) { act('day'); return true; }
    if (b.dataset.prsUndo != null) { undo(); return true; }
    if (b.dataset.prsRedo != null) { redo(); return true; }
    if (b.dataset.prsRing != null) { const r = b.getBoundingClientRect(); openRing(r.left + r.width / 2, r.bottom + 150); return true; }
    if (b.dataset.prsRot != null) { rotations(); return true; }
    if (b.dataset.prsCodes != null) { editCodes(); return true; }
    if (b.dataset.prsFer != null) { editFermes(); return true; }
    if (b.dataset.prsXls != null) { exportXlsx(P); return true; }
    return false;
  }

  /* ---------- anneau ---------- */
  const ACT_LBL = a => { const [t, v] = a.split(':'); const c = code(v);
    if (t === 'code' || t === 'extra') return { lab: c ? c.lib : v, col: c ? c.col : '#eee', sub: c?.deb ? c.deb + '–' + c.fin : (t === 'extra' ? 'en plus' : '') };
    if (t === 'ronde') { const f = (st.P?.forms || []).find(x => x.k === v); return { lab: f ? f.court : v, col: '#dbeafe', sub: 'désigner' }; }
    if (a === 'cgh') return { lab: 'Quelques heures', col: '#fef3c7', sub: 'congé' };
    if (a === 'cgo') return { lab: 'Demande', col: '#e0e7ff', sub: 'de congé' };
    if (a === 'cgx') return { lab: 'Annuler', col: '#fee2e2', sub: 'la demande' };
    return { lab: { note: 'Note', day: 'Ouvrir', unplan: 'Retirer', 'clear:all': 'Tout', 'clear:main': 'Horaire', 'clear:extras': 'En plus', 'clear:notes': 'Notes' }[a] || a, col: t === 'clear' || t === 'unplan' ? '#fee2e2' : '#dcfce7', sub: a === 'day' ? 'la journée' : a === 'unplan' ? 'du planning' : t === 'clear' ? 'effacer' : '' }; };
  function defaultRings() {
    const F = st.P?.forms || (window.RND && RND.formsInfo ? RND.formsInfo() : []);
    return { planning: [
      { lab: 'Horaires', items: codes().filter(c => c.type === 'horaire').map(c => 'code:' + c.code) },
      { lab: 'Rondes', items: F.map(f => 'ronde:' + f.k) },
      { lab: 'Garde', items: codes().filter(c => c.type === 'autre').map(c => 'extra:' + c.code) },
      { lab: 'Absences', items: [...codes().filter(c => c.type === 'absence').map(c => 'code:' + c.code), ...(window.CNG ? ['cgh', 'cgo', 'cgx'] : [])] },
      { lab: 'Note', items: ['note'] },
      { lab: 'Interventions', items: ['day', 'unplan'] },
      { lab: 'Effacer', items: ['clear:main', 'clear:extras', 'clear:notes', 'clear:all'] }] };
  }
  /* B3.28 : plusieurs contextes d'anneau (Planning › Équipe, Congés…) ; chaque module enregistre le sien */
  const CTX = { planning: { nom: 'Planning › Équipe', def: () => defaultRings().planning, avail: () => availActions(), lbl: a => ACT_LBL(a), ic: a => ACTIC(a), act: a => act(a), count: () => st.sel.size, ok: () => !!st.P } };
  const ringCtx = (k, o) => { CTX[k] = o; };
  const ringsOf = k => (D.ann && Array.isArray(D.ann[k]) ? D.ann[k] : null) || (CTX[k] ? CTX[k].def() : []);
  const rings = () => ({ planning: ringsOf('planning') });
  const CATCOL = { Horaires: '#fff1a8', Rondes: '#dbeafe', Garde: '#fbcfe8', Absences: '#e5e7eb', Note: '#f1f5f9', Interventions: '#dcfce7', Effacer: '#fee2e2' };
  function closeRing() { const r = document.querySelector('.prs-ring'); if (r) r.remove(); }
  const CATIC = { Horaires: '◷', Rondes: '◉', Garde: '⛨', Absences: '⊘', Note: '✎', Interventions: '⚙', Effacer: '⌫' };
  const ACTIC = a => { const [t, v] = a.split(':'); return t === 'code' || t === 'extra' ? v : t === 'ronde' ? '◉' : t === 'note' ? '✎' : t === 'day' ? '⚙' : t === 'unplan' ? '↩' : t === 'cgh' ? '⏱' : t === 'cgo' ? '☰' : t === 'cgx' ? '⌫' : t === 'clear' ? '⌫' : '●'; };
  /* anneau « cockpit » : boules en verre en orbite autour d'un noyau ; 2e niveau = les éléments de la catégorie */
  function openRing(x, y, cat, ck = 'planning') {
    closeRing(); const X = CTX[ck]; if (!X || (X.ok && !X.ok())) return; const R = ringsOf(ck).map(c => X.filter && c.items ? { ...c, items: c.items.filter(X.filter) } : c).filter(c => c.items && c.items.length); if (!R.length) return;
    const lvl2 = cat != null ? R[cat] : null, n0 = X.count ? X.count() : 0;
    const items = lvl2 ? lvl2.items.map(a => ({ a, ic: X.ic(a), ...X.lbl(a) })) : R.map((c, i) => ({ cat: i, ic: CATIC[c.lab] || c.ic || '●', lab: c.lab, col: c.col || CATCOL[c.lab] || '#e2e8f0', sub: c.items.length > 1 ? c.items.length + ' choix' : X.lbl(c.items[0]).lab }));
    const N = items.length, rad = Math.max(118, Math.min(190, 26 * N)), S = 2 * rad + 150, c0 = S / 2;
    const core = lvl2 ? { ic: '←', lab: '← ' + lvl2.lab, col: lvl2.col || CATCOL[lvl2.lab] || '#e2e8f0' } : { ic: '✕', lab: n0 + ' case(s)', col: '#0B57D0' };
    const el = document.createElement('div'); el.className = 'prs-ring' + (lvl2 ? ' l2' : ''); el.style.width = el.style.height = S + 'px';
    el.innerHTML = `<div class="prs-rt">${lvl2 ? esc(lvl2.lab) : (X.title ? esc(X.title()) : n0 + ' case(s) sélectionnée(s)')}</div><div class="prs-rbg" style="--r:${rad + 70}px"></div><div class="prs-rorb" style="--r:${rad}px"></div>` + items.map((it, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / N, dx = Math.round(rad * Math.cos(a)), dy = Math.round(rad * Math.sin(a));
      return `<button class="prs-ball" role="menuitem" style="--x:${dx}px;--y:${dy}px;--c:${esc(it.col)};--d:${i * 22}ms" ${it.a ? `data-ra="${esc(it.a)}"` : `data-rc="${it.cat}"`} title="${esc(it.lab)}${it.sub ? ' · ' + esc(it.sub) : ''}"><span class="ic">${esc(String(it.ic).slice(0, 3))}</span><span class="lb">${esc(String(it.lab).slice(0, 16))}</span>${it.sub ? `<span class="sb">${esc(String(it.sub).slice(0, 16))}</span>` : ''}</button>`; }).join('')
      + `<button class="prs-ball prs-core" role="menuitem" style="--x:0px;--y:0px;--c:${esc(core.col)};--d:0ms" data-rback="${lvl2 ? 1 : 0}" aria-label="${lvl2 ? 'Retour' : 'Fermer'}"><span class="ic">${esc(core.ic)}</span></button>`;
    el.setAttribute('role', 'menu'); el.setAttribute('aria-label', lvl2 ? lvl2.lab : 'Actions');
    /* B3.39 : sur smartphone l'anneau tient dans 300 px (au plus 85 % de l'écran) */
    const vis = rad + 70, small = Math.min(innerWidth, innerHeight) < 700, k = small ? Math.min(1, Math.min(300, 0.85 * Math.min(innerWidth, innerHeight)) / (2 * vis)) : 1;
    if (k < 1) { el.style.transform = `scale(${k.toFixed(3)})`; el.style.transformOrigin = '50% 50%'; el.classList.add('sm'); }
    const hv = Math.max(vis, c0 * 0.62) * k, cx = Math.min(Math.max(hv + 4, x), innerWidth - hv - 4), cy = Math.min(Math.max(hv + 4, y), innerHeight - hv - 4);
    el.style.left = (k < 1 ? cx - c0 : Math.min(Math.max(4, x - c0), innerWidth - S - 4)) + 'px'; el.style.top = (k < 1 ? cy - c0 : Math.min(Math.max(4, y - c0), innerHeight - S - 4)) + 'px';
    document.body.appendChild(el); requestAnimationFrame(() => el.classList.add('on'));
    el.addEventListener('click', ev => { ev.stopPropagation(); const g = ev.target.closest('.prs-ball'); if (!g) { closeRing(); return; }
      if (g.dataset.rback != null) { if (g.dataset.rback === '1') openRing(x, y, null, ck); else closeRing(); return; }
      if (g.dataset.rc != null) { const c = R[+g.dataset.rc]; if (c.items.length === 1) { closeRing(); X.act(c.items[0]); } else openRing(x, y, +g.dataset.rc, ck); return; }
      if (g.dataset.ra) { closeRing(); X.act(g.dataset.ra); } });
    el.addEventListener('contextmenu', ev => ev.preventDefault());
    el.addEventListener('keydown', ev => { const B = [...el.querySelectorAll('.prs-ball')], i = B.indexOf(document.activeElement); if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(ev.key)) { ev.preventDefault(); const k = ev.key === 'ArrowRight' || ev.key === 'ArrowDown' ? 1 : -1; B[(i + k + B.length) % B.length].focus(); } });
    setTimeout(() => el.querySelector('.prs-ball')?.focus({ preventScroll: true }), 60);
  }
  document.addEventListener('pointerdown', ev => { if (document.querySelector('.prs-ring') && !ev.target.closest('.prs-ring')) { closeRing(); if (ev.target.closest('.prs-grid,.cg-cal,.cg-vcard')) { ev.stopImmediatePropagation(); } } }, true);

  /* ---------- Paramètres › Anneaux ---------- */
  function availActions() {
    const F = st.P?.forms || (window.RND && RND.formsInfo ? RND.formsInfo() : []);
    return [...codes().map(c => [(c.type === 'autre' ? 'extra:' : 'code:') + c.code, `${c.code} · ${c.lib}${c.type === 'autre' ? ' (en plus)' : ''}`]), ...F.map(f => ['ronde:' + f.k, 'Ronde désignée · ' + f.nom]), ['note', 'Note'], ['day', 'Interventions (ouvrir la journée)'], ['unplan', 'Retirer les interventions du planning'], ['cgh', 'Congé de quelques heures (demande)'], ['cgo', 'Ouvrir la demande de congé'], ['cgx', 'Annuler / retirer la demande de congé'], ['clear:main', 'Effacer l\'horaire'], ['clear:extras', 'Effacer les éléments en plus'], ['clear:notes', 'Effacer les notes'], ['clear:all', 'Tout effacer']];
  }
  let RLIST = null; /* B3.61 : contextes montrés (fenêtre Anneaux de l'onglet Planning ou Congés) */
  const curCk = () => { const L = RLIST || Object.keys(CTX); return L.includes(st.rck) && CTX[st.rck] ? st.rck : L.find(k => CTX[k]) || 'planning'; };
  function renderRings(ed) {
    if (!D.ready) return '<div class="card"><h2>Anneaux</h2><p class="mut">Disponible après l\'installation des prestations (script SQL 19).</p></div>';
    const ck = curCk(), X = CTX[ck], A = X.avail(), lbl = a => (A.find(x => x[0] === a) || [, a])[1], R = ringsOf(ck);
    return `<div class="card"><h2>Anneaux (clic droit / appui long)</h2>
      <div class="field" style="max-width:360px;${(RLIST || Object.keys(CTX)).filter(k => CTX[k]).length > 1 ? '' : 'display:none'}"><label for="ring_ctx">Contexte</label><select id="ring_ctx">${Object.entries(CTX).filter(([k]) => !RLIST || RLIST.includes(k)).map(([k, o]) => `<option value="${k}" ${k === ck ? 'selected' : ''}>${esc(o.nom)}</option>`).join('')}</select></div>
      <p class="mut">Le 1er niveau montre les catégories, le 2e leurs éléments. Une catégorie avec un seul élément agit directement. ${D.ann && D.ann[ck] ? '' : 'Configuration par défaut.'}</p>
      ${!ed ? '<div class="alert w">Lecture seule.</div>' : ''}
      <div id="ring_cfg">${R.map((c, i) => `<div class="ring-cat" data-ri="${i}"><div class="row" style="gap:6px;align-items:center;flex-wrap:wrap"><input value="${esc(c.lab)}" data-rlab="${i}" ${ed ? '' : 'disabled'} style="max-width:200px;font-weight:600"><input type="color" value="${esc(c.col || CATCOL[c.lab] || '#f1f5f9')}" data-rcol="${i}" ${ed ? '' : 'disabled'} aria-label="Couleur">${ed ? `<button class="btn sec s" data-rup="${i}" aria-label="Monter" ${i ? '' : 'disabled'}>↑</button><button class="btn sec s" data-rdn="${i}" aria-label="Descendre" ${i < R.length - 1 ? '' : 'disabled'}>↓</button><button class="btn sec s" data-rdel="${i}" style="color:var(--bad)">Supprimer</button>` : ''}</div>
        <div class="ring-items">${c.items.map((a, j) => `<span class="chip" style="background:var(--bg)">${esc(lbl(a))}${ed ? ` <button class="lnk" data-rix="${i}:${j}" aria-label="Retirer">×</button>` : ''}</span>`).join('')}
        ${ed ? `<select data-radd="${i}" aria-label="Ajouter un élément"><option value="">+ ajouter…</option>${A.filter(x => !c.items.includes(x[0])).map(x => `<option value="${esc(x[0])}">${esc(x[1])}</option>`).join('')}</select>` : ''}</div></div>`).join('')}</div>
      ${ed ? '<div class="row" style="gap:8px;margin-top:10px"><button class="btn sec" data-rnew>+ Catégorie</button><button class="btn sec" data-rreset>Rétablir par défaut</button></div>' : ''}</div>`;
  }
  function bindRings(rer) {
    const box = document.getElementById('ring_cfg'); if (!box) return; const root = box.closest('.card, .prs-sheet');
    const ck = curCk(), nomC = CTX[ck].nom;
    const R = () => { D.ann = D.ann || {}; if (!Array.isArray(D.ann[ck])) D.ann[ck] = JSON.parse(JSON.stringify(ringsOf(ck))); return D.ann[ck]; };
    const save = (msg) => { R(); D.ann = { ...D.ann }; C.log('Anneaux', msg + ' · ' + nomC); C.changed(); };
    root.onclick = ev => { const b = ev.target.closest('[data-rup],[data-rdn],[data-rdel],[data-rix],[data-rnew],[data-rreset]'); if (!b) return; const L = R();
      if (b.dataset.rup) { const i = +b.dataset.rup; [L[i - 1], L[i]] = [L[i], L[i - 1]]; }
      if (b.dataset.rdn) { const i = +b.dataset.rdn; [L[i + 1], L[i]] = [L[i], L[i + 1]]; }
      if (b.dataset.rdel) { if (!confirm('Supprimer cette catégorie de l\'anneau ?')) return; L.splice(+b.dataset.rdel, 1); }
      if (b.dataset.rix) { const [i, j] = b.dataset.rix.split(':').map(Number); L[i].items.splice(j, 1); }
      if (b.dataset.rnew != null) L.push({ lab: 'Nouvelle catégorie', items: [] });
      if (b.dataset.rreset != null) { if (!confirm('Rétablir l\'anneau par défaut ?')) return; D.ann = { ...(D.ann || {}) }; delete D.ann[ck]; C.log('Anneaux', 'rétabli par défaut · ' + nomC); C.changed(); return rer(); }
      save('anneau modifié'); rer(); };
    root.onchange = ev => { const t = ev.target; if (t.id === 'ring_ctx') { st.rck = t.value; return rer(); } const L = R();
      if (t.dataset.rlab) L[+t.dataset.rlab].lab = t.value.trim() || 'Catégorie';
      else if (t.dataset.rcol) L[+t.dataset.rcol].col = t.value;
      else if (t.dataset.radd && t.value) L[+t.dataset.radd].items.push(t.value); else return;
      save('anneau modifié'); rer(); };
  }

  /* B3.61 : réglage des anneaux depuis l'onglet concerné (Planning, Congés) */
  function openRingCfg(list, ed) {
    RLIST = list.filter(k => CTX[k]); if (!RLIST.length) { RLIST = null; return C.toast('Anneaux indisponibles ici'); }
    const M = document.getElementById('modal');
    const draw = () => { M.innerHTML = `<div class="modal"><div class="sheet prs-sheet" role="dialog" aria-modal="true" style="max-width:820px">${renderRings(ed).replace('<div class="card">', '<div>')}<div class="row" style="margin-top:14px;justify-content:flex-end"><button class="btn" data-rcx>Fermer</button></div></div></div>`; bindRings(draw);
      M.querySelector('[data-rcx]').onclick = () => { M.innerHTML = ''; RLIST = null; }; };
    draw();
  }
  document.addEventListener('click', ev => { const b = ev.target.closest && ev.target.closest('[data-ringcfg]'); if (!b) return; ev.preventDefault(); ev.stopPropagation(); const [list, key] = b.dataset.ringcfg.split('|'); openRingCfg(list.split(','), !!(window.can && window.can(key + '.m'))); }, true);

  /* ---------- fenêtres ---------- */
  function modal(title, body, ok, okLab = 'Enregistrer', wide) {
    const M = document.getElementById('modal');
    M.innerHTML = `<div class="modal"><div class="sheet prs-sheet" role="dialog" aria-modal="true" aria-labelledby="prs_mt" style="max-width:${wide ? 980 : 760}px"><h2 id="prs_mt">${esc(title)}</h2>${body}<div class="row" style="margin-top:14px;justify-content:flex-end;gap:8px"><button class="btn sec" data-prs-x>${ok ? 'Annuler' : 'Fermer'}</button>${ok ? `<button class="btn" data-prs-ok>${esc(okLab)}</button>` : ''}</div></div></div>`;
    M.onclick = ev => { if (ev.target.closest('[data-prs-x]') || ev.target.classList.contains('modal')) { M.innerHTML = ''; M.onclick = null; return; } if (ev.target.closest('[data-prs-ok]')) { if (ok() === false) return; M.innerHTML = ''; M.onclick = null; } };
  }

  /* ---------- rotations (modèles de cycle) ----------
     Modèle : techniciens dans l'ordre, date de départ, L semaines, décalage (semaines) entre techniciens,
     pour chaque semaine × jour : code principal + codes « en plus » (ex. garde du vendredi au jeudi). */
  const DJ = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
  /* Rotation en relais (B3.25) : cycle de L = max(N, 2) semaines pour N techniciens (ou L fixe).
     Le technicien de rang i est, en semaine s depuis le départ, à la position p = (s − i × décalage) mod L.
     p = 0 → « Semaine 1 » du modèle, p = 1 → « Semaine 2 »… ; au-delà des semaines du modèle : hors rotation (rien n'est touché). */
  const EMPTYW = () => [...Array(7)].map(() => ({ c: '', x: [] }));
  const mondayOf = d => { const x = new Date(d + 'T00:00'); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return iso(x); };
  const tpl = () => { const w = EMPTYW(), v = EMPTYW(), has = c => !!code(c), GA = has('GA') ? ['GA'] : [];
    for (let j = 0; j < 6; j++) w[j].c = 'M'; [4, 5, 6].forEach(j => w[j].x = [...GA]);
    for (let j = 0; j < 5; j++) v[j].c = 'S'; [0, 1, 2, 3].forEach(j => v[j].x = [...GA]); if (has('RC')) v[5].c = 'RC';
    return [w, v, ...[...Array(10)].map(EMPTYW)]; };
  const newModel = techs => ({ id: 'r' + Date.now(), nom: 'Matin / Soir + garde', techs: techs || [], start: mondayOf(C.iso(C.TODAY)), L: 'auto', nw: 2, decal: 1, days: tpl() });
  const models = () => D.rot || [];
  const norm = m => { m.days = m.days || []; while (m.days.length < 12) m.days.push(EMPTYW()); if (m.L !== 'auto') m.L = +m.L || 2; m.nw = m.nw || (m.L === 'auto' ? 2 : m.L); m.decal = m.decal ?? 1; return m; };
  const Lof = m => m.L === 'auto' ? Math.max(m.techs.length, 2) : m.L;
  const NWof = m => Math.min(m.nw, Lof(m));
  const posOf = (m, wk, i) => { const L = Lof(m); return (((wk - i * m.decal) % L) + L) % L; };
  const cellOf = (m, wk, i, j) => { const p = posOf(m, wk, i); return p < NWof(m) ? m.days[p][j] : null; };
  function rotations(selId) {
    const P = st.P, Ms = models(), sel = [...new Set(cellsOf(st.sel).map(x => x.tech))];
    let m = norm(JSON.parse(JSON.stringify(Ms.find(x => x.id === selId) || Ms[0] || newModel(sel))));
    const H = codes().filter(c => c.type !== 'autre'), X = codes().filter(c => c.type === 'autre');
    const firstWeek = i => { const L = Lof(m); for (let s = 0; s < L; s++) if (posOf(m, s, i) === 0) return s; return 0; };
    const fmtD = d => { const x = new Date(d); return String(x.getDate()).padStart(2, '0') + '/' + String(x.getMonth() + 1).padStart(2, '0'); };
    const wkDate = s => add(new Date(m.start + 'T00:00'), 7 * s);
    const draw = () => { const L = Lof(m), NW = NWof(m);
      return `<div class="prs-fg">
        <div class="field"><label for="rm_sel">Modèle</label><select id="rm_sel">${Ms.map(x => `<option value="${esc(x.id)}" ${x.id === m.id ? 'selected' : ''}>${esc(x.nom)}</option>`).join('')}${Ms.some(x => x.id === m.id) ? '' : `<option selected>${esc(m.nom)} (nouveau)</option>`}</select></div>
        <button class="btn sec s" id="rm_new">+ Nouveau modèle</button>${Ms.some(x => x.id === m.id) ? '<button class="btn sec s" id="rm_del" style="color:var(--bad)">Supprimer le modèle</button>' : ''}</div>
      <div class="prs-fg"><div class="field"><label for="rm_nom">Nom</label><input id="rm_nom" value="${esc(m.nom)}" placeholder="ex. Électromécaniciens"></div>
        <div class="field"><label for="rm_L">Durée du cycle</label><select id="rm_L"><option value="auto" ${m.L === 'auto' ? 'selected' : ''}>Automatique : ${L} sem. (= nombre de techniciens)</option>${[...Array(12)].map((_, k) => k + 1).map(n => `<option value="${n}" ${n === m.L ? 'selected' : ''}>${n} semaine${n > 1 ? 's' : ''}</option>`).join('')}</select></div>
        <div class="field"><label for="rm_dc">Décalage entre techniciens</label><select id="rm_dc">${[0, 1, 2, 3, 4].map(n => `<option value="${n}" ${n === m.decal ? 'selected' : ''}>${n} semaine${n > 1 ? 's' : ''}</option>`).join('')}</select></div>
        <div class="field"><label for="rm_st">Départ (lundi)</label><input type="date" id="rm_st" value="${esc(m.start)}"></div></div>
      <div class="field"><label>Techniciens, dans l'ordre de passage (le n° 1 fait la semaine 1 au départ)</label>
        <div class="prs-list" id="rm_tl">${m.techs.map((t, i) => { const p0 = posOf(m, 0, i), f = firstWeek(i); return `<div class="prs-li" data-li="${i}"><span class="prs-h" data-lh="${i}" aria-label="Glisser pour changer l'ordre">⠿</span><span class="prs-no">${i + 1}</span><span class="sw" style="background:${C.COL[t] || '#ddd'}"></span><b>${esc(t)}</b><span class="mut" style="font-size:12px">${p0 < NW ? `au départ : semaine ${p0 + 1}` : `hors rotation au départ · semaine 1 le ${fmtD(wkDate(f))}`}</span><span class="sp"></span><button class="btn sec s" data-tu="${i}" aria-label="Monter" ${i ? '' : 'disabled'}>↑</button><button class="btn sec s" data-td="${i}" aria-label="Descendre" ${i < m.techs.length - 1 ? '' : 'disabled'}>↓</button><button class="btn sec s" data-tx="${i}" aria-label="Retirer" style="color:var(--bad)">×</button></div>`; }).join('') || '<div class="mut" style="padding:8px">Aucun technicien : ajoutez-les ci-dessous, dans l\'ordre de passage.</div>'}</div>
        <select id="rm_add" style="margin-top:8px"><option value="">+ ajouter un technicien…</option>${P.techs.filter(t => !m.techs.includes(t)).map(t => `<option>${esc(t)}</option>`).join('')}</select></div>
      <div class="row" style="gap:8px;align-items:center;flex-wrap:wrap;margin:4px 0 6px"><b>Semaines du modèle</b><span class="mut" style="font-size:12.5px">les autres semaines du cycle sont hors rotation : rien n'est modifié</span><span class="sp"></span>
        <button class="btn sec s" id="rm_tpl">Remplir : Matin / Soir + garde</button>${NW < L && NW < 12 ? '<button class="btn sec s" id="rm_wadd">+ semaine</button>' : ''}${NW > 1 ? '<button class="btn sec s" id="rm_wdel">− semaine</button>' : ''}</div>
      <div class="scroll"><table class="atab rm-tab"><thead><tr><th></th>${DJ.map(d => `<th>${d}</th>`).join('')}</tr></thead><tbody>${[...Array(NW)].map((_, w) => `<tr><th>Semaine ${w + 1}</th>${DJ.map((_, j) => { const c = m.days[w][j]; return `<td><select data-rmc="${w}_${j}" aria-label="Semaine ${w + 1} ${DJ[j]}"><option value="">—</option>${H.map(h => `<option value="${esc(h.code)}" ${c.c === h.code ? 'selected' : ''}>${esc(h.code)}</option>`).join('')}</select>${X.map(x => `<label class="rm-x" title="${esc(x.lib)}"><input type="checkbox" data-rmx="${w}_${j}_${esc(x.code)}" ${c.x.includes(x.code) ? 'checked' : ''}>${esc(x.code)}</label>`).join('')}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
      ${D.extras ? '' : '<p class="mut"><b>Les codes « en plus » (garde) demandent le script SQL 20.</b></p>'}
      <div class="prs-fg"><div class="field"><label for="rm_d1">Appliquer du</label><input type="date" id="rm_d1" value="${esc(st.rmd1 || P.days[0])}"></div><div class="field"><label for="rm_d2">au</label><input type="date" id="rm_d2" value="${esc(st.rmd2 || C.iso(add(new Date(P.days[0] + 'T00:00'), 90)))}"></div>
        <label class="rck prs-fgck"><input type="checkbox" id="rm_ov"><span>Remplacer aussi les absences déjà encodées</span></label></div>
      <div id="rm_pv">${preview()}</div>`; };
    /* aperçu : qui fait quelle semaine + contrôle « une garde chaque jour » sur la période */
    function preview() {
      if (!m.techs.length) return ''; const L = Lof(m), NW = NWof(m), nWk = Math.min(L + 1, 8);
      const rows = [...Array(nWk)].map((_, s) => { const cols = [...Array(NW)].map((_, p) => m.techs.filter((t, i) => posOf(m, s, i) === p)); const off = m.techs.filter((t, i) => posOf(m, s, i) >= NW);
        return `<tr><th>${fmtD(wkDate(s))}</th>${cols.map(L2 => `<td>${L2.map(esc).join(', ') || '<span class="mut">—</span>'}</td>`).join('')}<td class="mut">${off.map(esc).join(', ') || '—'}</td></tr>`; }).join('');
      const XC = [...new Set(m.days.slice(0, NW).flat().flatMap(c => c.x))], d1 = document.getElementById('rm_d1')?.value || st.rmd1 || P.days[0], d2 = document.getElementById('rm_d2')?.value || st.rmd2 || C.iso(add(new Date(P.days[0] + 'T00:00'), 90));
      const chk = XC.map(xc => { let none = [], two = []; const s0 = new Date(m.start + 'T00:00');
        for (let x = new Date(d1 + 'T00:00'); iso(x) <= d2; x = add(x, 1)) { const wk = Math.floor((x - s0) / (7 * 864e5)), j = (x.getDay() + 6) % 7; if (wk < 0) continue; const n = m.techs.filter((t, i) => (cellOf(m, wk, i, j)?.x || []).includes(xc)).length; if (!n) none.push(iso(x)); if (n > 1) two.push(iso(x)); }
        const lib = code(xc)?.lib || xc; return !none.length && !two.length ? `<div class="prs-ok">✓ ${esc(lib)} : une personne chaque jour du ${C.fr(d1)} au ${C.fr(d2)}</div>` : `${none.length ? `<div class="prs-min">⚠ ${esc(lib)} : ${none.length} jour(s) sans personne (ex. ${none.slice(0, 3).map(C.fr).join(', ')})</div>` : ''}${two.length ? `<div class="prs-min">⚠ ${esc(lib)} : ${two.length} jour(s) avec plusieurs personnes (ex. ${two.slice(0, 3).map(C.fr).join(', ')})</div>` : ''}`; }).join('');
      return `<div class="rm-pv"><b>Aperçu</b> <span class="mut">(cycle de ${L} semaine${L > 1 ? 's' : ''})</span><div class="scroll"><table class="atab"><thead><tr><th>Semaine du</th>${[...Array(NW)].map((_, p) => `<th>Semaine ${p + 1}</th>`).join('')}<th>Hors rotation</th></tr></thead><tbody>${rows}</tbody></table></div>${chk}</div>`;
    }
    const read = () => { const q = s => document.querySelector(s); m.nom = q('#rm_nom').value.trim() || 'Modèle'; const lv = q('#rm_L').value; m.L = lv === 'auto' ? 'auto' : +lv; m.decal = +q('#rm_dc').value; m.start = mondayOf(q('#rm_st').value || C.iso(C.TODAY)); st.rmd1 = q('#rm_d1').value; st.rmd2 = q('#rm_d2').value;
      document.querySelectorAll('[data-rmc]').forEach(s => { const [w, j] = s.dataset.rmc.split('_').map(Number); m.days[w][j].c = s.value; });
      document.querySelectorAll('[data-rmx]').forEach(s => { const [w, j, c] = s.dataset.rmx.split('_'); const a = m.days[+w][+j].x, i = a.indexOf(c); if (s.checked && i < 0) a.push(c); if (!s.checked && i >= 0) a.splice(i, 1); }); };
    const saveModel = () => { read(); D.rot = models().filter(x => x.id !== m.id).concat([JSON.parse(JSON.stringify(m))]); C.log('Rotations', `modèle « ${m.nom} » enregistré`); C.changed(); };
    modal('Rotations', `<div id="rm_box">${draw()}</div>`, () => {
      read(); const q = s => document.querySelector(s), d1 = q('#rm_d1').value, d2 = q('#rm_d2').value, ov = q('#rm_ov').checked;
      if (!m.techs.length || !d1 || !d2 || d2 < d1) { C.toast('Ajoutez des techniciens et une période valide'); return false; }
      if (!m.days.slice(0, NWof(m)).flat().some(c => c.c || c.x.length)) { C.toast('Le modèle est vide'); return false; }
      saveModel(); remember(); let n = 0; const s0 = new Date(m.start + 'T00:00');
      for (let x = new Date(d1 + 'T00:00'); iso(x) <= d2; x = add(x, 1)) { const d = iso(x), fer = ferie(d), wk = Math.floor((x - s0) / (7 * 864e5)), j = (x.getDay() + 6) % 7; if (wk < 0) continue;
        m.techs.forEach((t, i) => { const c = cellOf(m, wk, i, j); if (!c || (!c.c && !c.x.length)) return; /* hors rotation : rien n'est touché */
          if (window.CNG && CNG.cellInfo && CNG.cellInfo(t, d)) return; /* jour couvert par une demande de congé : jamais remplacé */
          const cur = codeOf(t, d); if (cur && cur.type === 'absence' && !ov) return;
          if (c.c && !fer) n += apply([{ tech: t, day: d }], { main: c.c }, true); /* jour férié : pas d'horaire, mais la garde reste */
          if (D.extras) c.x.forEach(xc => { const r = rowOf(t, d); if (!(r?.ex?.codes || []).includes(xc)) { apply([{ tech: t, day: d }], { extra: xc }, true); if (!c.c || fer) n++; } }); }); }
      C.log('Prestations', `rotation « ${m.nom} » · ${m.techs.join(', ')} · ${C.fr(d1)} → ${C.fr(d2)} · ${n} jour(s)`); C.toast(`${n} jour(s) remplis`); st.sel.clear(); P.rer(); C.changed();
    }, 'Enregistrer et appliquer', true);
    const box = document.getElementById('rm_box'), redraw = () => { box.innerHTML = draw(); }, pv = () => { const e = document.getElementById('rm_pv'); if (e) e.innerHTML = preview(); };
    box.addEventListener('change', ev => { const t = ev.target;
      if (t.id === 'rm_sel') { const x = models().find(y => y.id === t.value); if (x) { m = norm(JSON.parse(JSON.stringify(x))); redraw(); } return; }
      if (t.id === 'rm_add' && t.value) { read(); m.techs.push(t.value); redraw(); return; }
      if (['rm_L', 'rm_dc', 'rm_st'].includes(t.id)) { read(); redraw(); return; }
      read(); pv(); });
    box.addEventListener('click', ev => { const t = ev.target.closest('button'); if (!t) return; ev.preventDefault();
      if (t.id === 'rm_new') { m = norm(newModel(sel.length ? sel : [])); redraw(); return; }
      if (t.id === 'rm_del') { if (!confirm(`Supprimer le modèle « ${m.nom} » ?`)) return; D.rot = models().filter(x => x.id !== m.id); C.log('Rotations', `modèle « ${m.nom} » supprimé`); C.changed(); m = norm(JSON.parse(JSON.stringify(models()[0] || newModel()))); redraw(); return; }
      if (t.id === 'rm_tpl') { read(); const T = tpl(); m.days[0] = T[0]; m.days[1] = T[1]; m.nw = Math.max(2, m.nw); if (m.L !== 'auto' && m.L < 2) m.L = 2; redraw(); return; }
      if (t.id === 'rm_wadd') { read(); m.nw = Math.min(12, NWof(m) + 1); redraw(); return; }
      if (t.id === 'rm_wdel') { read(); m.nw = Math.max(1, NWof(m) - 1); m.days[m.nw] = EMPTYW(); redraw(); return; }
      if (t.dataset.tu) { read(); const i = +t.dataset.tu; [m.techs[i - 1], m.techs[i]] = [m.techs[i], m.techs[i - 1]]; redraw(); return; }
      if (t.dataset.td) { read(); const i = +t.dataset.td; [m.techs[i + 1], m.techs[i]] = [m.techs[i], m.techs[i + 1]]; redraw(); return; }
      if (t.dataset.tx) { read(); m.techs.splice(+t.dataset.tx, 1); redraw(); } });
    listDrag(box, () => m.techs, n => { read(); m.techs = n; redraw(); });
  }
  function editCodes() {
    const T = { horaire: 'Horaire', absence: 'Absence', autre: 'En plus (garde…)' };
    const row = (c, i) => `<tr data-ci="${i}"><td><input data-cf="code" value="${esc(c.code)}" style="width:56px" ${c._new ? '' : 'readonly'}></td><td><input data-cf="lib" value="${esc(c.lib)}"></td><td><select data-cf="type">${Object.entries(T).map(([k, l]) => `<option value="${k}" ${k === c.type ? 'selected' : ''}>${l}</option>`).join('')}</select></td><td><input type="color" data-cf="col" value="${esc(c.col)}"></td><td><input type="time" data-cf="deb" value="${esc(c.deb)}"></td><td><input type="time" data-cf="fin" value="${esc(c.fin)}"></td><td><input data-cf="h" inputmode="decimal" value="${esc(c.h)}" style="width:56px"></td><td><input type="checkbox" data-cf="pres" ${c.pres !== false ? 'checked' : ''}></td><td><input data-cf="min" inputmode="numeric" value="${esc(c.min ?? '')}" style="width:50px"></td><td><input type="checkbox" data-cf="actif" ${c.actif !== false ? 'checked' : ''}></td></tr>`;
    const L = D.codes.map(c => ({ ...c }));
    modal('Codes horaires et absences', `<p class="mut">Heures = heures comptées dans la disponibilité. « Présent » décoché = absence (0 h). « En plus » = code qui s'ajoute à l'horaire du jour (garde, astreinte). Effectif min = nombre minimal de personnes sur cet horaire en semaine. Un code utilisé ne se supprime pas : décochez « Actif ».</p><div class="scroll"><table class="atab"><thead><tr><th>Code</th><th>Libellé</th><th>Type</th><th>Couleur</th><th>Début</th><th>Fin</th><th>Heures</th><th>Présent</th><th>Effectif min</th><th>Actif</th></tr></thead><tbody id="prs_cb">${L.map(row).join('')}</tbody></table></div><button class="btn sec s" id="prs_cadd" style="margin-top:8px">+ Ajouter un code</button>`, () => {
      const out = [...document.querySelectorAll('#prs_cb tr')].map((tr, i) => { const g = f => tr.querySelector(`[data-cf="${f}"]`); return { ...L[i], code: g('code').value.trim().toUpperCase(), lib: g('lib').value.trim(), type: g('type').value, col: g('col').value, deb: g('deb').value, fin: g('fin').value, h: +String(g('h').value).replace(',', '.') || 0, pres: g('pres').checked, min: g('min').value === '' ? null : +g('min').value, actif: g('actif').checked, ordre: i + 1 }; });
      if (out.some(c => !c.code || !c.lib)) { C.toast('Chaque code doit avoir un code et un libellé'); return false; }
      if (new Set(out.map(c => c.code)).size !== out.length) { C.toast('Deux codes identiques'); return false; }
      out.forEach(c => delete c._new); D.codes = out; C.log('Prestations', 'codes horaires modifiés'); st.P && st.P.rer(); C.changed();
    }, 'Enregistrer', true);
    document.getElementById('prs_cadd').onclick = () => { L.push({ code: '', lib: '', type: 'horaire', col: '#e8edf3', deb: '', fin: '', h: 8, pres: true, min: null, actif: true, _new: true }); document.getElementById('prs_cb').insertAdjacentHTML('beforeend', row(L.at(-1), L.length - 1)); };
  }
  function editFermes() {
    const y = new Date(C.TODAY).getFullYear(), H = { ...holidays(y), ...holidays(y + 1) };
    modal('Jours fériés et de fermeture', `<p class="mut">Les jours fériés belges sont calculés automatiquement (dont Pâques, Ascension, Pentecôte). Ajoutez ici les jours de fermeture propres au service.</p>
      <div class="scroll" style="max-height:200px"><table class="atab"><tbody>${Object.entries(H).sort().map(([d, l]) => `<tr><td>${C.fr(d)}</td><td>${esc(l)}</td><td class="mut">férié</td></tr>`).join('')}</tbody></table></div>
      <h3 style="margin:12px 0 6px">Jours de fermeture</h3><div id="prs_fl">${D.fermes.slice().sort((a, b) => a.d < b.d ? -1 : 1).map(f => `<div class="row" style="gap:6px;margin-bottom:4px"><span style="min-width:110px">${C.fr(f.d)}</span><span style="flex:1">${esc(f.lib)}</span><button class="btn sec s" data-fdel="${f.d}" aria-label="Supprimer">×</button></div>`).join('') || '<p class="mut">Aucun.</p>'}</div>
      <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:8px"><input type="date" id="prs_fd"><input id="prs_fn" placeholder="Libellé (ex. pont, fermeture)" style="flex:1;min-width:160px"><button class="btn sec" id="prs_fa">+ Ajouter</button></div>`, null);
    const M = document.getElementById('modal');
    M.querySelector('#prs_fa').onclick = () => { const d = M.querySelector('#prs_fd').value, l = M.querySelector('#prs_fn').value.trim() || 'Fermeture'; if (!d) return; remember(); if (!D.fermes.some(f => f.d === d)) D.fermes.push({ d, lib: l }); C.log('Prestations', `jour de fermeture ${C.fr(d)} · ${l}`); C.changed(); st.P && st.P.rer(); editFermes(); };
    M.querySelectorAll('[data-fdel]').forEach(b => b.onclick = () => { remember(); D.fermes = D.fermes.filter(f => f.d !== b.dataset.fdel); C.log('Prestations', `jour de fermeture retiré ${C.fr(b.dataset.fdel)}`); C.changed(); st.P && st.P.rer(); editFermes(); });
  }

  /* ---------- export Excel (couleurs comprises) ---------- */
  const needExcel = () => window.ExcelJS ? Promise.resolve(window.ExcelJS) : new Promise((ok, ko) => { const sc = document.createElement('script'); sc.src = 'exceljs.min.js'; sc.onload = () => ok(window.ExcelJS); sc.onerror = () => ko(new Error('bibliothèque Excel introuvable')); document.head.appendChild(sc); });
  async function exportXlsx(P) {
    let X; try { X = await needExcel(); } catch (e) { return C.toast(e.message); }
    const wb = new X.Workbook(), ws = wb.addWorksheet('Planning équipe', { views: [{ state: 'frozen', xSplit: 1, ySplit: 2 }] }), T = P.techs, Dy = P.days;
    const argb = h => 'FF' + String(h || '#ffffff').replace('#', '').toUpperCase().padEnd(6, 'F').slice(0, 6);
    ws.addRow([`Planning équipe · ${C.fr(Dy[0])} → ${C.fr(Dy.at(-1))}`]); ws.getRow(1).font = { bold: true, size: 13 };
    ws.addRow(['Jour', ...T, 'Sous-traitance']); ws.getRow(2).font = { bold: true }; ws.getRow(2).eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEF4FD' } }; c.alignment = { horizontal: 'center', wrapText: true }; });
    let pw = null;
    Dy.forEach(d => { const fer = ferie(d), w = isoWeek(d);
      const vals = T.map(t => { const r = rowOf(t, d), c = r && r.code ? code(r.code) : null, L = P.on(t, d), ex = r?.ex || EX0(); return [c ? `${c.code} ${c.lib}${c.deb ? ' ' + c.deb + '–' + c.fin : ''}` : '', ...ex.codes.map(x => '+ ' + (code(x)?.lib || x)), ...ex.rondes.map(k => '◉ ' + ((P.forms || []).find(f => f.k === k)?.nom || k)), ...[r?.note, ...ex.notes].filter(Boolean).map(n => '✎ ' + n), ...L.map(i => `${i.type === 'Préventif' ? 'P' : 'C'} ${i.cin || ''} ${C.titleOf(i)}`)].filter(Boolean).join('\n'); });
      const S = (P.sousTraitance ? P.sousTraitance(d) : []).map(i => `${i.cin || ''} ${C.titleOf(i)}`).join('\n');
      const row = ws.addRow([`${w !== pw ? 'S' + w + ' · ' : ''}${shortDay(d)}${fer ? ' · ' + fer : ''}`, ...vals, S]); row.alignment = { vertical: 'top', wrapText: true };
      if (w !== pw && pw !== null) row.eachCell({ includeEmpty: true }, c => { c.border = { top: { style: 'medium', color: { argb: 'FF555555' } } }; }); pw = w;
      T.forEach((t, j) => { const c = codeOf(t, d); const cell = row.getCell(j + 2); if (c) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(c.col) } }; else if (fer) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE5E7EB' } }; });
      if (fer) row.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE5E7EB' } }; });
    const tot = ws.addRow(['Heures prévues', ...T.map(t => Dy.reduce((s, d) => { const c = codeOf(t, d); return s + (c && c.pres !== false ? +c.h || 0 : 0); }, 0)), '']); tot.font = { bold: true };
    ws.getColumn(1).width = 24; T.forEach((_, j) => { ws.getColumn(j + 2).width = 26; }); ws.getColumn(T.length + 2).width = 30;
    const lg = wb.addWorksheet('Codes'); lg.addRow(['Code', 'Libellé', 'Type', 'Début', 'Fin', 'Heures']).font = { bold: true };
    codes(true).forEach(c => { const r = lg.addRow([c.code, c.lib, c.type, c.deb, c.fin, c.h]); r.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(c.col) } }; }); lg.columns.forEach(c => c.width = 16);
    const buf = await wb.xlsx.writeBuffer(), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = `planning_equipe_${Dy[0]}_${Dy.at(-1)}.xlsx`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    C.log('Export Excel planning', `${C.fr(Dy[0])} → ${C.fr(Dy.at(-1))} · ${T.length} personne(s)`); C.toast('Planning exporté');
  }

  const keep = () => { const w = document.getElementById('prs_wrap'); if (w) { st.scrollTop = w.scrollTop; st.scrollLeft = w.scrollLeft; } };
  return { openRingCfg, init, grid, toolbar, handle, after, keep, st, set, apply, remember, orderTechs, ringCtx, openRing, closeRing, codeOf, hoursOf, onDuty, designated, ferie, holidays, codes, code, ready: () => D.ready, _dump: () => D, rowOf, renderRings, bindRings, undo, redo, closeRing };
})();
