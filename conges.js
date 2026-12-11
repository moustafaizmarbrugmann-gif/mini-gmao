/* Mini GMAO · Congés (B3.26)
   Demandes (type, du / au, demi-journées), décompte en jours ou en heures selon le type, soldes par personne / année / type,
   circuit de validation par équipe (1 niveau : responsable · 2 niveaux : avis du chef d'équipe puis validation),
   liens avec le planning (horaires remplacés, gardes et rondes à reprendre) et les interventions (réattribuer ou renvoyer dans « À planifier »).
   Tables : conges_demandes, conges_soldes (script 22) ; réglages : paramètre « conges ». */
window.CNG = (() => {
  let C, D = { ready: false, cfg: null, dem: [], sol: [] };
  const st = { tab: 'mes', an: null, m: null, team: '', fstat: 'actives' };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const iso = d => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  const add = (d, n) => { const x = new Date(d + 'T00:00'); x.setDate(x.getDate() + n); return iso(x); };
  const days = (a, b) => { const L = []; for (let d = a; d <= b && L.length < 400; d = add(d, 1)) L.push(d); return L; };
  const DN = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
  const fd = d => { const x = new Date(d + 'T00:00'); return DN[x.getDay()] + ' ' + String(x.getDate()).padStart(2, '0') + '/' + String(x.getMonth() + 1).padStart(2, '0'); };
  const num = v => (Math.round(v * 100) / 100).toString().replace('.', ',');
  const uLbl = (q, u) => u === 'h' ? num(q) + ' h' : num(q) + (Math.abs(q) > 1 ? ' jours' : ' jour');
  const uuid = () => crypto.randomUUID ? crypto.randomUUID() : 'c' + Date.now() + Math.random();
  const STAT = { demandee: ['Demandée', '#fef3c7', '#92400e'], avis_ok: ['Avis favorable', '#dbeafe', '#1e40af'], declaree: ['Déclarée', '#ede9fe', '#5b21b6'], validee: ['Validée', '#dcfce7', '#166534'], refusee: ['Refusée', '#fee2e2', '#991b1b'], annulee: ['Annulée', '#f1f5f9', '#475569'] };
  const ACTIVE = ['demandee', 'avis_ok', 'declaree', 'validee'], PEND = ['demandee', 'avis_ok', 'declaree'];
  const chip = s => { const x = STAT[s] || [s, '#eee', '#333']; return `<span class="cg-st" style="background:${x[1]};color:${x[2]}">${x[0]}</span>`; };

  function init(ctx, data) { C = ctx; if (data) D = { ready: !!data.ready, cfg: data.cfg || null, dem: data.dem || [], sol: data.sol || [] }; const t = C.iso(C.TODAY); st.an = st.an || +t.slice(0, 4); st.m = st.m || t.slice(0, 7); }

  /* ---------- réglages ---------- */
  const DEFT = { CO: { solde: true, u: 'j', valid: true, preavis: 14, dep: 'bloque' }, RC: { solde: true, u: 'h', valid: true, preavis: 2, dep: 'alerte' }, FO: { solde: false, u: 'j', valid: true, preavis: 7 },
    MA: { solde: false, u: 'j', valid: false, preavis: 0, certif: true }, AT: { solde: false, u: 'j', valid: false, preavis: 0, certif: true }, AU: { solde: false, u: 'j', valid: true, preavis: 0 } };
  const cfg = () => ({ types: {}, circuits: {}, defCircuit: 1, maxAbs: {}, bloques: [], hJour: 7.6, ...(D.cfg || {}) });
  const types = (all) => (window.PRS && PRS.ready() ? PRS.codes(true) : []).filter(c => c.type === 'absence' && (all || c.actif !== false)).map(c => ({ code: c.code, lib: c.lib, col: c.col, solde: false, u: 'j', valid: true, preavis: 0, dep: 'alerte', certif: false, ...(DEFT[c.code] || {}), ...(cfg().types[c.code] || {}), actif: c.actif !== false && (cfg().types[c.code]?.actif !== false) }));
  const typ = code => types(true).find(t => t.code === code) || { code, lib: code, col: '#e5e7eb', solde: false, u: 'j', valid: true, preavis: 0 };

  /* ---------- personnes, équipes, rôles ---------- */
  const pers = () => (C.PERS() || []).filter(p => p.actif !== false && (!p.fin || p.fin >= C.iso(C.TODAY)));
  const P = id => (C.PERS() || []).find(p => p.id === id) || null;
  const nm = id => P(id)?.aff || '?';
  const me = () => C.me();
  const teamOf = pid => (window.TEAMS && TEAMS.ofPerson ? TEAMS.ofPerson(pid) : [])[0] || null;
  const circuit = pid => { const t = teamOf(pid), c = cfg(); return +(t && c.circuits[t.id]) || +c.defCircuit || 1; };
  const isChef = pid => { const m = me(); if (!m) return false; const t = teamOf(pid), p = P(pid); return !!((t && (t.responsable_id === m.id || t.adjoint_id === m.id || t.resp === m.id || t.adj === m.id)) || (p && (p.resp === m.id || p.respF === m.id))); };
  const canVal = () => C.can('plan.conges.val'), canAut = () => C.can('plan.conges.autres'), canSol = () => C.can('plan.conges.soldes'), canCal = () => C.can('plan.conges') || canVal() || canSol();
  const chefOfSome = () => D.dem.some(d => isChef(d.pid)) || (window.TEAMS && me() ? TEAMS.all().some(t => [t.responsable_id, t.adjoint_id, t.resp, t.adj].includes(me().id)) : false);
  /* qui doit agir sur une demande ? */
  function toAct(d) {
    if (!me() || d.pid === me().id && !canVal()) return null;
    if (d.st === 'declaree') return canVal() ? 'prendre' : null;
    if (d.st === 'avis_ok') return canVal() ? 'valider' : null;
    if (d.st === 'demandee') { if (circuit(d.pid) === 2) return isChef(d.pid) && !canVal() ? 'avis' : canVal() ? (isChef(d.pid) ? 'valider' : 'valider_sans_avis') : null; return canVal() ? 'valider' : null; }
    return null;
  }
  const badge = () => D.ready ? D.dem.filter(d => toAct(d)).length : 0;

  /* ---------- décompte ---------- */
  /* jour travaillé ? 1) horaire du planning (présent) → heures de l'horaire ; 2) sinon lundi–vendredi hors férié / fermeture → heures par défaut ; sinon 0 */
  function dayInfo(pid, d) {
    const name = nm(pid), r = window.PRS && PRS.ready() ? PRS.rowOf(name, d) : null, c = r && r.code ? PRS.code(r.code) : null, fer = window.PRS ? PRS.ferie(d) : null;
    if (c && c.type === 'horaire' && c.pres !== false) return { w: true, h: +c.h || cfg().hJour, c, r, fer };
    if (c && c.type === 'absence') return { w: false, abs: c, r, fer };
    const k = new Date(d + 'T00:00').getDay();
    if (!c && k > 0 && k < 6 && !fer) return { w: true, h: cfg().hJour, c: null, r, fer };
    return { w: false, r, fer, we: k === 0 || k === 6 };
  }
  function calc(pid, type, du, au, dd, df) {
    const t = typ(type), out = { q: 0, u: t.u, days: [], fer: [], we: 0, deja: [] };
    if (!du || !au || au < du) return out;
    days(du, au).forEach(d => { const i = dayInfo(pid, d);
      if (!i.w) { if (i.fer) out.fer.push(d); else if (i.abs) out.deja.push([d, i.abs.code]); else out.we++; return; }
      let f = 1; if (d === du && dd) f -= .5; if (d === au && df) f -= .5; if (f <= 0) f = .5;
      out.days.push({ d, f, h: i.h * f, c: i.c }); out.q += t.u === 'h' ? i.h * f : f; });
    out.q = Math.round(out.q * 100) / 100; return out;
  }
  function solde(pid, type, an) {
    const s = D.sol.find(x => x.pid === pid && x.an === an && x.type === type), tot = s ? s.droit + s.report + s.aj : 0;
    const mine = D.dem.filter(d => d.pid === pid && d.type === type && +d.du.slice(0, 4) === an);
    const pris = mine.filter(d => d.st === 'validee').reduce((a, d) => a + d.q, 0), att = mine.filter(d => PEND.includes(d.st)).reduce((a, d) => a + d.q, 0);
    return { s, tot, pris, att, dispo: tot - pris - att, u: typ(type).u };
  }

  /* ---------- ce qui est prévu pour la personne sur la période ---------- */
  function planned(pid, du, au) {
    const name = nm(pid), out = [];
    days(du, au).forEach(d => { const i = dayInfo(pid, d), r = i.r, ex = r?.ex || { codes: [], rondes: [], notes: [] };
      const ints = window.PLAN && PLAN.on ? PLAN.on(name, d) : [];
      const R = window.RND && RND.assignInfo ? RND.assignInfo(d) : [], rondes = R.filter(x => (RND.prevus ? RND.prevus(x.k, d) : []).includes(name));
      const extras = ex.codes.map(c => PRS.code(c)).filter(Boolean);
      if (i.c || extras.length || ints.length || rondes.length || ex.rondes.length) out.push({ d, c: i.c, extras, ints, rondes, dz: ex.rondes, fer: i.fer });
    });
    return out;
  }
  function plannedHTML(L) {
    if (!L.length) return '<p class="mut">Rien de prévu pour cette personne sur ces dates (ni horaire encodé, ni garde, ni ronde, ni intervention).</p>';
    return `<div class="scroll"><table class="atab cg-plan"><thead><tr><th>Jour</th><th>Horaire</th><th>En plus</th><th>Rondes</th><th>Interventions</th></tr></thead><tbody>${L.map(x => `<tr><td><b>${fd(x.d)}</b>${x.fer ? `<div class="mut" style="font-size:11px">${esc(x.fer)}</div>` : ''}</td>
      <td>${x.c ? `<span class="cg-code" style="background:${esc(x.c.col)}">${esc(x.c.code)}</span> ${esc(x.c.lib)}` : '<span class="mut">—</span>'}</td>
      <td>${x.extras.map(c => `<span class="cg-code" style="background:${esc(c.col)}">${esc(c.code)}</span> ${esc(c.lib)}`).join(' ') || '<span class="mut">—</span>'}</td>
      <td>${x.rondes.map(r => `${x.dz.includes(r.k) ? '◉' : '◷'} ${esc(r.court)}`).join(', ') || '<span class="mut">—</span>'}</td>
      <td>${x.ints.map(i => `<div>${i.type === 'Préventif' ? 'P' : 'C'} · ${esc(i.cin || '')} · ${esc(C.titleOf(i)).slice(0, 60)}</div>`).join('') || '<span class="mut">—</span>'}</td></tr>`).join('')}</tbody></table></div>`;
  }

  /* ---------- contrôles (solde, préavis, période bloquée, chevauchement, effectif) ---------- */
  function checks(o, self) {
    const t = typ(o.type), W = [], B = [], k = calc(o.pid, o.type, o.du, o.au, o.dd, o.df), today = C.iso(C.TODAY);
    if (!o.du || !o.au || o.au < o.du) B.push('Dates incomplètes ou « au » avant « du ».');
    if (o.du === o.au && o.dd && o.df) B.push('Un seul jour : choisissez soit « commence l\'après-midi », soit « finit le midi ».');
    if (k.q <= 0 && o.du && o.au >= o.du) B.push('Aucun jour à décompter sur cette période (week-end, jours fériés ou déjà absent).');
    if (t.preavis && o.du) { const n = Math.round((new Date(o.du + 'T00:00') - new Date(today + 'T00:00')) / 864e5); if (n < t.preavis) W.push(`Délai de prévenance : ${t.preavis} jours demandés, ${Math.max(n, 0)} jour(s) avant le début.`); }
    if (t.solde) { const s = solde(o.pid, o.type, +o.du.slice(0, 4)), dispo = s.dispo + (self ? self.q : 0); if (k.q > dispo + 1e-9) (t.dep === 'bloque' && !canVal() ? B : W).push(`Solde insuffisant : ${uLbl(dispo, t.u)} disponible(s), ${uLbl(k.q, t.u)} demandé(s).`); }
    cfg().bloques.forEach(b => { if (o.du <= b.au && o.au >= b.du) (canVal() ? W : B).push(`Période bloquée du ${C.fr(b.du)} au ${C.fr(b.au)}${b.lib ? ' : ' + b.lib : ''}.`); });
    D.dem.filter(d => d.pid === o.pid && d.id !== o.id && ACTIVE.includes(d.st) && d.du <= o.au && d.au >= o.du).forEach(d => B.push(`Chevauche une autre demande : ${typ(d.type).lib} du ${C.fr(d.du)} au ${C.fr(d.au)} (${STAT[d.st][0].toLowerCase()}).`));
    if (k.deja.length) W.push(`Déjà absent dans le planning : ${k.deja.map(([d, c]) => fd(d) + ' ' + c).join(', ')} (non décompté).`);
    if (t.certif) W.push('Un certificat est demandé pour ce type d\'absence.');
    return { W, B, k };
  }
  /* autres absents de l'équipe, effectif minimum par horaire */
  function teamView(o) {
    const t = teamOf(o.pid), mates = t ? (t.membres || []).filter(id => id !== o.pid) : [], max = t ? +cfg().maxAbs[t.id] || 0 : 0, out = [];
    days(o.du, o.au).forEach(d => {
      const abs = mates.filter(id => D.dem.some(x => x.pid === id && ACTIVE.includes(x.st) && x.du <= d && x.au >= d) || (dayInfo(id, d).abs));
      const i = dayInfo(o.pid, d), mins = [];
      if (i.c && i.c.min) { const n = (PRS._dump().rows || []).filter(r => r.d === d && r.code === i.c.code && r.pid !== o.pid).length; if (n < +i.c.min) mins.push(`${i.c.lib} : ${n}/${i.c.min}`); }
      if (abs.length || mins.length) out.push({ d, abs, over: max && abs.length + 1 > max, mins });
    });
    return { t, max, out };
  }
  const teamHTML = v => !v.out.length ? '<p class="mut">Personne d\'autre de l\'équipe n\'est absent ces jours-là, et l\'effectif minimum reste atteint.</p>'
    : `<ul class="cg-ul">${v.out.map(x => `<li class="${x.over || x.mins.length ? 'bad' : ''}"><b>${fd(x.d)}</b> · ${x.abs.length ? 'absents : ' + x.abs.map(id => esc(nm(id))).join(', ') : 'aucun autre absent'}${x.over ? ` · <b>⚠ plus de ${v.max} absent(s) dans l'équipe</b>` : ''}${x.mins.map(m => ` · <b>⚠ effectif ${esc(m)}</b>`).join('')}</li>`).join('')}</ul>`;

  /* ---------- historique ---------- */
  const H = (d, action, note) => { d.hist = d.hist || []; d.hist.push({ at: new Date().toISOString().slice(0, 16).replace('T', ' '), par: me()?.aff || '?', action, note: note || '' }); };
  const histHTML = d => (d.hist || []).length ? `<ol class="cg-hist">${d.hist.map(h => `<li><b>${esc(h.at)}</b> · ${esc(h.par)} · ${esc(h.action)}${h.note ? ` · « ${esc(h.note)} »` : ''}</li>`).join('')}</ol>` : '';

  /* ---------- écran ---------- */
  function render() {
    const $m = C.$('#main');
    if (!D.ready) { $m.innerHTML = `<h1>Congés</h1><div class="alert w">Module pas encore installé : exécutez le script SQL <b>22_conges.sql</b> dans Supabase, puis actualisez l'application.</div>`; return; }
    if (!(window.PRS && PRS.ready())) { $m.innerHTML = `<h1>Congés</h1><div class="alert w">Les congés s'appuient sur les codes d'absence des prestations : exécutez d'abord le script SQL 19.</div>`; return; }
    const tabs = [['mes', 'Mes congés'], ...(canVal() || chefOfSome() ? [['val', `À valider${badge() ? ' (' + badge() + ')' : ''}`]] : []), ...(canCal() || chefOfSome() ? [['cal', 'Calendrier']] : []), ...(canSol() ? [['sol', 'Soldes'], ['reg', 'Réglages']] : [])];
    if (!tabs.some(t => t[0] === st.tab)) st.tab = 'mes';
    $m.innerHTML = `<h1>Congés</h1><div class="tabs">${tabs.map(([k, l]) => `<button data-cgt="${k}" class="${st.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div><div id="cg_body">${({ mes: vMes, val: vVal, cal: vCal, sol: vSol, reg: vReg })[st.tab]()}</div>`;
    $m.onclick = click; $m.onchange = change;
  }
  const rer = () => { render(); C.navRefresh && C.navRefresh(); };

  function soldeCards(pid, an) {
    const T = types().filter(t => t.solde); if (!T.length) return '';
    return `<div class="cg-cards">${T.map(t => { const s = solde(pid, t.code, an), pct = s.tot ? Math.max(0, Math.min(100, (s.pris + s.att) / s.tot * 100)) : 0;
      return `<div class="cg-card"><div class="row" style="gap:6px;align-items:center"><span class="cg-code" style="background:${esc(t.col)}">${esc(t.code)}</span><b>${esc(t.lib)}</b><span class="sp"></span><span class="mut">${an}</span></div>
        <div class="cg-big">${uLbl(s.dispo, t.u)}<span> disponible(s)</span></div><div class="cg-bar"><i style="width:${pct}%"></i></div>
        <div class="mut" style="font-size:12px">Droit ${num(s.s?.droit || 0)} + report ${num(s.s?.report || 0)}${s.s?.aj ? ' + ajustement ' + num(s.s.aj) : ''} − pris ${num(s.pris)} − en attente ${num(s.att)}</div></div>`; }).join('')}</div>`;
  }
  function demRow(d, actions) {
    const t = typ(d.type);
    return `<div class="cg-row" data-cgo="${esc(d.id)}"><span class="cg-code" style="background:${esc(t.col)}">${esc(t.code)}</span><div class="cg-main"><b>${esc(t.lib)}</b> · ${C.fr(d.du)}${d.dd ? ' (après-midi)' : ''} → ${C.fr(d.au)}${d.df ? ' (matin)' : ''} · <b>${uLbl(d.q, d.u)}</b>
      <div class="mut" style="font-size:12.5px">${actions ? esc(nm(d.pid)) + ' · ' : ''}${d.com ? '« ' + esc(d.com) + ' » · ' : ''}${(d.hist || []).length ? esc(d.hist.at(-1).action) + ' le ' + esc(d.hist.at(-1).at) : ''}</div></div>${chip(d.st)}${actions && toAct(d) ? `<button class="btn s" data-cgv="${esc(d.id)}">${{ avis: 'Donner mon avis', valider: 'Traiter', valider_sans_avis: 'Traiter', prendre: 'Prendre en compte' }[toAct(d)]}</button>` : ''}</div>`;
  }
  function vMes() {
    const m = me(); if (!m) return '<p class="mut">Connectez-vous avec votre compte pour faire une demande.</p>';
    const mine = D.dem.filter(d => d.pid === m.id).sort((a, b) => b.du.localeCompare(a.du));
    const who = canAut() ? D.dem.filter(d => d.by === m.id && d.pid !== m.id).sort((a, b) => b.du.localeCompare(a.du)).slice(0, 15) : [];
    return `<div class="row" style="gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px"><button class="btn" data-cgn="1">+ Nouvelle demande</button>${canAut() ? '<button class="btn sec" data-cgn="autre">+ Encoder pour une autre personne</button>' : ''}<span class="sp"></span><label class="mut" for="cg_an">Année</label><select id="cg_an" style="width:auto">${[st.an - 1, st.an, st.an + 1].map(y => `<option ${y === st.an ? 'selected' : ''}>${y}</option>`).join('')}</select></div>
      ${soldeCards(m.id, st.an)}
      <h3 style="margin:14px 0 6px">Mes demandes</h3>${mine.map(d => demRow(d)).join('') || '<p class="mut">Aucune demande.</p>'}
      ${who.length ? `<h3 style="margin:14px 0 6px">Encodées par moi pour d'autres</h3>${who.map(d => demRow(d, true)).join('')}` : ''}`;
  }
  function vVal() {
    const todo = D.dem.filter(d => toAct(d)).sort((a, b) => a.du.localeCompare(b.du));
    const mineScope = d => canVal() || isChef(d.pid);
    const recent = D.dem.filter(d => mineScope(d) && !toAct(d) && (st.fstat === 'toutes' || ACTIVE.includes(d.st)) && d.au >= add(C.iso(C.TODAY), -60)).sort((a, b) => b.du.localeCompare(a.du)).slice(0, 40);
    return `<h3 style="margin:4px 0 6px">À traiter (${todo.length})</h3>${todo.map(d => demRow(d, true)).join('') || '<p class="mut">Rien à traiter. 👍</p>'}
      <div class="row" style="gap:8px;align-items:center;margin:16px 0 6px"><h3 style="margin:0">Suivi</h3><span class="sp"></span><select id="cg_fs" style="width:auto"><option value="actives" ${st.fstat === 'actives' ? 'selected' : ''}>En cours et validées</option><option value="toutes" ${st.fstat === 'toutes' ? 'selected' : ''}>Toutes (refusées, annulées)</option></select></div>${recent.map(d => demRow(d, true)).join('') || '<p class="mut">Aucune.</p>'}`;
  }
  function vCal() {
    const [y, mo] = st.m.split('-').map(Number), n = new Date(y, mo, 0).getDate(), L = [...Array(n)].map((_, k) => `${st.m}-${String(k + 1).padStart(2, '0')}`);
    const T = window.TEAMS ? TEAMS.all().filter(t => t.actif !== false) : [];
    let people = pers().filter(p => p.plan !== false); if (st.team) { const t = T.find(x => x.id === st.team); people = people.filter(p => t && (t.membres || []).includes(p.id)); }
    const cell = (p, d) => { const dm = D.dem.find(x => x.pid === p.id && ACTIVE.includes(x.st) && x.du <= d && x.au >= d), i = dayInfo(p.id, d);
      if (dm && !i.w && !(i.abs && i.abs.code === dm.type)) return `<td class="cg-c skip ${i.fer ? 'fer' : i.we ? 'we' : ''}" title="${esc(p.aff)} · ${esc(typ(dm.type).lib)} (jour non décompté)"></td>`;
      if (dm) { const t = typ(dm.type); return `<td class="cg-c ${PEND.includes(dm.st) ? 'pend' : ''}" style="--c:${esc(t.col)}" title="${esc(p.aff)} · ${esc(t.lib)} · ${STAT[dm.st][0]}" data-cgo="${esc(dm.id)}">${esc(t.code)}${PEND.includes(dm.st) ? '?' : ''}</td>`; }
      if (i.abs) return `<td class="cg-c plg" style="--c:${esc(i.abs.col)}" title="${esc(p.aff)} · ${esc(i.abs.lib)} (planning)">${esc(i.abs.code)}</td>`;
      return `<td class="cg-c ${i.fer ? 'fer' : i.we ? 'we' : ''}"></td>`; };
    const cnt = d => people.filter(p => { const i = dayInfo(p.id, d); return i.abs || (i.w && D.dem.some(x => x.pid === p.id && ACTIVE.includes(x.st) && x.du <= d && x.au >= d)); }).length;
    const maxT = st.team ? +cfg().maxAbs[st.team] || 0 : 0;
    return `<div class="row" style="gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px"><button class="btn sec" data-cgm="-1" aria-label="Mois précédent">←</button><b style="min-width:150px;text-align:center;text-transform:capitalize">${new Date(y, mo - 1, 1).toLocaleDateString('fr-BE', { month: 'long', year: 'numeric' })}</b><button class="btn sec" data-cgm="1" aria-label="Mois suivant">→</button>
      <select id="cg_team" style="width:auto"><option value="">Toutes les équipes</option>${T.map(t => `<option value="${esc(t.id)}" ${st.team === t.id ? 'selected' : ''}>${esc(t.nom)}</option>`).join('')}</select><span class="sp"></span><span class="mut" style="font-size:12.5px">« ? » = en attente · hachuré = demandé</span></div>
      <div class="scroll cg-calw"><table class="cg-cal"><thead><tr><th class="cg-n">Personne</th>${L.map(d => { const x = new Date(d + 'T00:00'), k = x.getDay(), c = cnt(d); return `<th class="${k === 0 || k === 6 ? 'we' : ''}${window.PRS && PRS.ferie(d) ? ' fer' : ''}${d === C.iso(C.TODAY) ? ' td' : ''}${maxT && c > maxT ? ' over' : ''}" title="${c} absent(s)${maxT ? ' / max ' + maxT : ''}"><span>${DN[k].slice(0, 2)}</span>${x.getDate()}</th>`; }).join('')}</tr></thead>
      <tbody>${people.map(p => `<tr><th class="cg-n"><span class="sw" style="background:${C.COL[p.aff] || p.col || '#ddd'}"></span>${esc(p.aff)}</th>${L.map(d => cell(p, d)).join('')}</tr>`).join('') || `<tr><td colspan="${n + 1}" class="mut">Personne.</td></tr>`}
      <tr class="cg-tot"><th class="cg-n">Absents</th>${L.map(d => { const c = cnt(d); return `<td class="${maxT && c > maxT ? 'over' : ''}">${c || ''}</td>`; }).join('')}</tr></tbody></table></div>`;
  }
  function vSol() {
    const T = types().filter(t => t.solde), an = st.an, ed = canSol();
    const rows = pers().filter(p => p.plan !== false).flatMap(p => T.map(t => ({ p, t, s: solde(p.id, t.code, an) })));
    return `<div class="row" style="gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px"><label class="mut" for="cg_an">Année</label><select id="cg_an" style="width:auto">${[an - 1, an, an + 1].map(y => `<option ${y === an ? 'selected' : ''}>${y}</option>`).join('')}</select>
      ${ed ? `<button class="btn sec s" data-cgcopy="1">Copier les droits de ${an - 1}</button><button class="btn sec s" data-cgrep="1">Reporter les soldes de ${an - 1}</button>` : ''}<span class="sp"></span><button class="btn sec s" data-cgx="1">⬇ Export Excel</button></div>
      ${!T.length ? '<p class="mut">Aucun type de congé avec solde : cochez « Solde » dans Réglages.</p>' : `<p class="mut" style="font-size:12.5px">Disponible = droit + report + ajustement − pris (validé) − en attente. Unité : selon le type (jours ou heures).</p>
      <div class="scroll"><table class="atab cg-sol"><thead><tr><th>Personne</th><th>Type</th><th>Droit</th><th>Report</th><th>Ajustement</th><th>Pris</th><th>En attente</th><th>Disponible</th></tr></thead><tbody>${rows.map(({ p, t, s }) => `<tr><td>${esc(p.aff)}</td><td><span class="cg-code" style="background:${esc(t.col)}">${esc(t.code)}</span> ${t.u === 'h' ? 'heures' : 'jours'}</td>
        ${['droit', 'report', 'aj'].map(f => `<td><input class="cg-in" inputmode="decimal" data-cgs="${esc(p.id)}|${esc(t.code)}|${f}" value="${s.s ? num(s.s[f]) : ''}" ${ed ? '' : 'disabled'} aria-label="${f} ${esc(p.aff)} ${esc(t.code)}"></td>`).join('')}
        <td>${num(s.pris)}</td><td>${num(s.att)}</td><td class="${s.dispo < 0 ? 'bad' : ''}"><b>${num(s.dispo)}</b></td></tr>`).join('')}</tbody></table></div>`}`;
  }
  function vReg() {
    const c = cfg(), T = types(true), TM = window.TEAMS ? TEAMS.all().filter(t => t.actif !== false) : [];
    return `<div class="card"><h2>Types de congé</h2><p class="mut">Les types sont les codes d'absence des prestations (Planning › Équipe › Codes horaires). « Validation » décochée = simple déclaration (ex. maladie) : pas de circuit, encodée dès qu'un responsable la prend en compte.</p>
      <div class="scroll"><table class="atab cg-reg"><thead><tr><th>Code</th><th>Actif</th><th>Solde</th><th>Décompte</th><th>Validation</th><th>Prévenance (jours)</th><th>Si solde dépassé</th><th>Certificat</th></tr></thead><tbody>${T.map(t => `<tr><td><span class="cg-code" style="background:${esc(t.col)}">${esc(t.code)}</span> ${esc(t.lib)}</td>
        <td><input type="checkbox" data-cgr="${esc(t.code)}|actif" ${t.actif ? 'checked' : ''}></td><td><input type="checkbox" data-cgr="${esc(t.code)}|solde" ${t.solde ? 'checked' : ''}></td>
        <td><select data-cgr="${esc(t.code)}|u"><option value="j" ${t.u === 'j' ? 'selected' : ''}>jours</option><option value="h" ${t.u === 'h' ? 'selected' : ''}>heures</option></select></td>
        <td><input type="checkbox" data-cgr="${esc(t.code)}|valid" ${t.valid ? 'checked' : ''}></td><td><input class="cg-in" inputmode="numeric" data-cgr="${esc(t.code)}|preavis" value="${t.preavis || 0}"></td>
        <td><select data-cgr="${esc(t.code)}|dep"><option value="alerte" ${t.dep !== 'bloque' ? 'selected' : ''}>alerter</option><option value="bloque" ${t.dep === 'bloque' ? 'selected' : ''}>bloquer</option></select></td>
        <td><input type="checkbox" data-cgr="${esc(t.code)}|certif" ${t.certif ? 'checked' : ''}></td></tr>`).join('')}</tbody></table></div>
      <div class="prs-fg" style="margin-top:10px"><div class="field"><label for="cg_hj">Heures d'un jour sans horaire encodé</label><input id="cg_hj" inputmode="decimal" value="${num(c.hJour)}"></div></div></div>
      <div class="card"><h2>Circuit de validation par équipe</h2><p class="mut">1 niveau : un valideur (droit Planning › Congés › Valider) accepte ou refuse. 2 niveaux : le responsable ou l'adjoint de l'équipe donne d'abord son avis, puis le valideur décide.</p>
      <div class="scroll"><table class="atab"><thead><tr><th>Équipe</th><th>Circuit</th><th>Absents en même temps (max, 0 = sans limite)</th></tr></thead><tbody>
        <tr><td><i>Par défaut (sans équipe)</i></td><td><select id="cg_defc"><option value="1" ${+c.defCircuit !== 2 ? 'selected' : ''}>1 niveau</option><option value="2" ${+c.defCircuit === 2 ? 'selected' : ''}>2 niveaux</option></select></td><td></td></tr>
        ${TM.map(t => `<tr><td><span class="sw" style="background:${esc(t.couleur || t.col || '#ddd')}"></span>${esc(t.nom)}</td><td><select data-cgc="${esc(t.id)}"><option value="">comme par défaut</option><option value="1" ${+c.circuits[t.id] === 1 ? 'selected' : ''}>1 niveau</option><option value="2" ${+c.circuits[t.id] === 2 ? 'selected' : ''}>2 niveaux</option></select></td><td><input class="cg-in" inputmode="numeric" data-cgmax="${esc(t.id)}" value="${c.maxAbs[t.id] || ''}" placeholder="0"></td></tr>`).join('')}</tbody></table></div></div>
      <div class="card"><h2>Périodes bloquées</h2><p class="mut">Pas de nouvelle demande sur ces dates (ex. arrêt technique). Un valideur peut passer outre, avec un avertissement.</p>
        ${c.bloques.map((b, i) => `<div class="row" style="gap:8px;margin-bottom:4px"><span style="min-width:200px">${C.fr(b.du)} → ${C.fr(b.au)}</span><span style="flex:1">${esc(b.lib)}</span><button class="btn sec s" data-cgbd="${i}" aria-label="Supprimer">×</button></div>`).join('') || '<p class="mut">Aucune.</p>'}
        <div class="prs-fg"><div class="field"><label for="cg_b1">Du</label><input type="date" id="cg_b1"></div><div class="field"><label for="cg_b2">Au</label><input type="date" id="cg_b2"></div><div class="field"><label for="cg_bl">Motif</label><input id="cg_bl" placeholder="Arrêt technique"></div><button class="btn sec" data-cgba="1">+ Ajouter</button></div></div>`;
  }

  /* ---------- formulaire de demande ---------- */
  function form(o0, forOther) {
    const m = me(); if (!m) return;
    const T = types(), o = o0 || { id: null, pid: forOther ? '' : m.id, type: (T.find(t => t.code === 'CO') || T[0] || {}).code, du: add(C.iso(C.TODAY), 14), au: add(C.iso(C.TODAY), 14), dd: false, df: false, com: '' };
    const people = pers().filter(p => p.plan !== false || p.id === m.id);
    const body = () => { const t = typ(o.type), k = o.pid ? checks(o, o0) : null, an = +String(o.du).slice(0, 4), s = o.pid && t.solde ? solde(o.pid, o.type, an) : null;
      return `<div class="prs-fg">${forOther || o.pid !== m.id ? `<div class="field"><label for="cf_p">Personne</label><select id="cf_p"><option value="">— choisir —</option>${people.map(p => `<option value="${esc(p.id)}" ${p.id === o.pid ? 'selected' : ''}>${esc(p.aff)}</option>`).join('')}</select></div>` : ''}
        <div class="field"><label for="cf_t">Type</label><select id="cf_t">${T.map(x => `<option value="${esc(x.code)}" ${x.code === o.type ? 'selected' : ''}>${esc(x.code)} · ${esc(x.lib)}${x.valid ? '' : ' (déclaration)'}</option>`).join('')}</select></div>
        <div class="field"><label for="cf_du">Du</label><input type="date" id="cf_du" value="${esc(o.du)}"></div><div class="field"><label for="cf_au">Au</label><input type="date" id="cf_au" value="${esc(o.au)}"></div></div>
        <div class="row" style="gap:16px;flex-wrap:wrap;margin:-4px 0 8px"><label class="rck"><input type="checkbox" id="cf_dd" ${o.dd ? 'checked' : ''}><span>Le premier jour : commence l'après-midi</span></label><label class="rck"><input type="checkbox" id="cf_df" ${o.df ? 'checked' : ''}><span>Le dernier jour : finit le midi</span></label></div>
        <div class="field"><label for="cf_c">Commentaire</label><input id="cf_c" value="${esc(o.com)}" placeholder="${t.certif ? 'Certificat remis le…' : 'Motif, remplaçant proposé…'}"></div>
        ${k ? `<div class="cg-calc"><div class="cg-big">${uLbl(k.k.q, t.u)}<span> à décompter</span></div><div class="mut" style="font-size:12.5px">${k.k.days.length} jour(s) travaillé(s)${k.k.days.some(x => x.f < 1) ? ' (dont demi-journée)' : ''}${k.k.fer.length ? ` · ${k.k.fer.length} férié(s) non compté(s) : ${k.k.fer.map(fd).join(', ')}` : ''}${k.k.we ? ` · ${k.k.we} jour(s) sans horaire (week-end) non compté(s)` : ''}${t.u === 'h' ? ` · heures selon l'horaire prévu (${k.k.days.map(x => (x.c ? x.c.code : '—') + ' ' + num(x.h) + ' h').slice(0, 7).join(', ')}${k.k.days.length > 7 ? '…' : ''})` : ''}</div>
          ${s ? `<div class="mut" style="font-size:12.5px;margin-top:4px">Solde ${an} : ${uLbl(s.dispo + (o0 ? o0.q : 0), t.u)} disponible(s) → <b>${uLbl(s.dispo + (o0 ? o0.q : 0) - k.k.q, t.u)}</b> après cette demande</div>` : ''}</div>
          ${k.B.map(x => `<div class="alert b">⛔ ${esc(x)}</div>`).join('')}${k.W.map(x => `<div class="alert w">⚠ ${esc(x)}</div>`).join('')}
          <h3 style="margin:12px 0 4px">Prévu pour ${esc(nm(o.pid))} sur ces dates</h3>${plannedHTML(planned(o.pid, o.du, o.au >= o.du ? o.au : o.du))}` : '<p class="mut">Choisissez la personne.</p>'}`; };
    const read = () => { const q = s => document.getElementById(s); if (q('cf_p')) o.pid = q('cf_p').value; o.type = q('cf_t').value; o.du = q('cf_du').value; o.au = q('cf_au').value; o.dd = q('cf_dd').checked; o.df = q('cf_df').checked; o.com = q('cf_c').value.trim(); if (o.au < o.du && o.du) { o.au = o.du; } };
    modal(o0 ? 'Modifier la demande' : (typ(o.type).valid ? 'Nouvelle demande de congé' : 'Nouvelle demande'), `<div id="cf_box">${body()}</div>`, () => {
      read(); if (!o.pid) { C.toast('Choisissez la personne'); return false; } const k = checks(o, o0); if (k.B.length) { C.toast(k.B[0]); return false; }
      const t = typ(o.type); let d = o0 ? D.dem.find(x => x.id === o0.id) : null;
      if (!d) { d = { id: uuid(), pid: o.pid, by: m.id, hist: [], avant: {}, at: new Date().toISOString() }; D.dem.push(d); }
      Object.assign(d, { type: o.type, du: o.du, au: o.au, dd: o.dd, df: o.df, com: o.com, q: k.k.q, u: t.u, st: t.valid ? 'demandee' : 'declaree' });
      H(d, o0 ? 'modifiée' : t.valid ? 'demandée' : 'déclarée', o.com); C.log('Congés', `${o0 ? 'demande modifiée' : t.valid ? 'demande' : 'déclaration'} · ${nm(d.pid)} · ${t.code} · ${C.fr(d.du)} → ${C.fr(d.au)} · ${uLbl(d.q, d.u)}`);
      C.toast(t.valid ? 'Demande envoyée' : 'Déclaration enregistrée'); C.changed();
      if (toAct(d)) setTimeout(() => decide(d.id), 80); else rer();
    }, o0 ? 'Enregistrer' : typ(o.type).valid ? 'Envoyer la demande' : 'Déclarer', true);
    const box = document.getElementById('cf_box');
    box.addEventListener('change', () => { read(); box.innerHTML = body(); });
  }

  /* ---------- traiter une demande (avis, validation, refus, prise en compte) ---------- */
  function decide(id) {
    const d = D.dem.find(x => x.id === id); if (!d) return; const a = toAct(d), t = typ(d.type), name = nm(d.pid);
    const final = a === 'valider' || a === 'valider_sans_avis' || a === 'prendre', L = planned(d.pid, d.du, d.au), v = teamView(d), k = checks(d, d), s = t.solde ? solde(d.pid, d.type, +d.du.slice(0, 4)) : null;
    const others = d2 => (C.techs() || []).filter(x => x !== name && !(D.dem.some(y => P(y.pid)?.aff === x && ACTIVE.includes(y.st) && y.du <= d2 && y.au >= d2)) && dayInfo(pidByName(x), d2).w)
      .map(x => ({ x, c: dayInfo(pidByName(x), d2).c, load: window.PLAN && PLAN.load ? PLAN.load(x, d2) : 0 })).sort((p, q) => p.load - q.load);
    const ints = L.flatMap(x => x.ints.map(i => ({ i, d: x.d })));
    const gardes = L.flatMap(x => x.extras.map(c => ({ d: x.d, c })));
    const dz = L.flatMap(x => x.dz.map(k2 => ({ d: x.d, k: k2, r: (window.RND && RND.formsInfo ? RND.formsInfo() : []).find(f => f.k === k2) })));
    const opt = (d2, sel) => others(d2).map(o => `<option value="to:${esc(o.x)}" ${sel === o.x ? 'selected' : ''}>${esc(o.x)}${o.c ? ' · ' + esc(o.c.code) : ''} · ${num(o.load)} h prévues</option>`).join('');
    const body = `<div class="cg-dec"><div class="row" style="gap:8px;align-items:center;flex-wrap:wrap"><span class="cg-code" style="background:${esc(t.col)}">${esc(t.code)}</span><b style="font-size:16px">${esc(name)}</b> · ${esc(t.lib)} · ${C.fr(d.du)}${d.dd ? ' (après-midi)' : ''} → ${C.fr(d.au)}${d.df ? ' (matin)' : ''} · <b>${uLbl(d.q, d.u)}</b> ${chip(d.st)}</div>
      ${s ? `<div class="mut" style="margin-top:4px">Solde ${d.du.slice(0, 4)} : ${uLbl(s.dispo + d.q, t.u)} disponible(s) avant cette demande → ${uLbl(s.dispo, t.u)} après.</div>` : ''}
      ${d.com ? `<div style="margin-top:4px">Commentaire : « ${esc(d.com)} »</div>` : ''}${circuit(d.pid) === 2 ? `<div class="mut" style="font-size:12.5px">Circuit à 2 niveaux (${esc(teamOf(d.pid)?.nom || 'défaut')})${a === 'valider_sans_avis' ? ' · l\'avis du chef d\'équipe n\'a pas encore été donné' : ''}</div>` : ''}
      ${k.B.concat(k.W).map(x => `<div class="alert w">⚠ ${esc(x)}</div>`).join('')}
      <h3>Équipe et effectif</h3>${teamHTML(v)}
      <h3>Prévu pour ${esc(name)}</h3>${plannedHTML(L)}
      ${final && ints.length ? `<h3>Interventions (${ints.length}) : que faire ?</h3><div class="scroll"><table class="atab"><tbody>${ints.map(({ i, d: d2 }, n) => `<tr><td>${fd(d2)} · ${esc(i.cin || '')}</td><td>${esc(C.titleOf(i)).slice(0, 70)}</td><td><select data-cgi="${n}" aria-label="Décision pour ${esc(C.titleOf(i))}">${opt(d2, others(d2)[0]?.x)}<option value="back" ${others(d2).length ? '' : 'selected'}>Renvoyer dans « À planifier »</option><option value="keep">Laisser à ${esc(name)}</option></select></td></tr>`).join('')}</tbody></table></div><p class="mut" style="font-size:12.5px">Collègues proposés : présents ce jour-là, pas en congé, triés du moins chargé au plus chargé.</p>` : ''}
      ${final && gardes.length ? `<h3>Gardes et astreintes à reprendre (${gardes.length})</h3><div class="scroll"><table class="atab"><tbody>${gardes.map((g, n) => `<tr><td>${fd(g.d)}</td><td><span class="cg-code" style="background:${esc(g.c.col)}">${esc(g.c.code)}</span> ${esc(g.c.lib)}</td><td><select data-cgg="${n}"><option value="">À remplacer plus tard (signalé dans le planning)</option>${(C.techs() || []).filter(x => x !== name).map(x => `<option value="${esc(x)}">${esc(x)}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div>` : ''}
      ${final && dz.length ? `<h3>Rondes désignées (${dz.length})</h3><div class="scroll"><table class="atab"><tbody>${dz.map((r, n) => `<tr><td>${fd(r.d)}</td><td>◉ ${esc(r.r?.nom || r.k)}</td><td><select data-cgr2="${n}"><option value="">À tous ceux de l'horaire</option>${others(r.d).map(o => `<option value="${esc(o.x)}">${esc(o.x)}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div>` : ''}
      <div class="field" style="margin-top:10px"><label for="cg_note">Commentaire ${final || a === 'avis' ? '(obligatoire en cas de refus)' : ''}</label><input id="cg_note" placeholder="Visible par ${esc(name)}"></div>
      ${histHTML(d)}</div>`;
    const M = document.getElementById('modal');
    M.innerHTML = `<div class="modal"><div class="sheet prs-sheet" role="dialog" aria-modal="true" aria-labelledby="cg_mt" style="max-width:980px"><h2 id="cg_mt">${{ avis: 'Avis du chef d\'équipe', valider: 'Valider la demande', valider_sans_avis: 'Valider la demande', prendre: 'Prendre en compte la déclaration' }[a] || 'Demande'}</h2>${body}
      <div class="row" style="margin-top:14px;justify-content:flex-end;gap:8px;flex-wrap:wrap"><button class="btn sec" data-cgx2>Fermer</button>${a ? `${a !== 'prendre' ? '<button class="btn sec" data-cgdo="refus" style="color:var(--bad)">Refuser</button>' : ''}<button class="btn" data-cgdo="${a === 'avis' ? 'avis' : 'ok'}">${a === 'avis' ? 'Avis favorable' : a === 'prendre' ? 'Encoder dans le planning' : 'Valider et mettre à jour le planning'}</button>` : ''}</div></div></div>`;
    M.onclick = ev => {
      if (ev.target.closest('[data-cgx2]') || ev.target.classList.contains('modal')) { M.innerHTML = ''; M.onclick = null; return; }
      const b = ev.target.closest('[data-cgdo]'); if (!b) return; const note = document.getElementById('cg_note').value.trim(), what = b.dataset.cgdo;
      if (what === 'refus') { if (!note) { C.toast('Indiquez le motif du refus'); document.getElementById('cg_note').focus(); return; } d.st = 'refusee'; H(d, a === 'avis' ? 'avis défavorable (refusée)' : 'refusée', note); C.log('Congés', `refus · ${name} · ${t.code} · ${C.fr(d.du)} → ${C.fr(d.au)} · ${note}`); C.toast('Demande refusée'); }
      else if (what === 'avis') { d.st = 'avis_ok'; H(d, 'avis favorable du chef d\'équipe', note); C.log('Congés', `avis favorable · ${name} · ${C.fr(d.du)} → ${C.fr(d.au)}`); C.toast('Avis enregistré : la demande part au valideur'); }
      else {
        const decI = ints.map((x, n) => document.querySelector(`[data-cgi="${n}"]`)?.value || 'keep'), decG = gardes.map((x, n) => document.querySelector(`[data-cgg="${n}"]`)?.value || ''), decR = dz.map((x, n) => document.querySelector(`[data-cgr2="${n}"]`)?.value || '');
        const res = applyLeave(d, { ints, decI, gardes, decG, dz, decR }); d.st = 'validee'; H(d, a === 'prendre' ? 'prise en compte' : 'validée', note);
        C.log('Congés', `validée · ${name} · ${t.code} · ${C.fr(d.du)} → ${C.fr(d.au)} · ${uLbl(d.q, d.u)} · ${res.n} jour(s) au planning${res.moved ? ' · ' + res.moved + ' intervention(s) réattribuée(s)' : ''}${res.back ? ' · ' + res.back + ' renvoyée(s) dans À planifier' : ''}`);
        C.toast(`Validée · planning mis à jour${res.moved + res.back ? ` · ${res.moved + res.back} intervention(s) traitée(s)` : ''}`);
      }
      M.innerHTML = ''; M.onclick = null; C.changed(); rer();
    };
  }
  const pidByName = n => (C.PERS() || []).find(p => p.aff === n)?.id || null;
  /* écrit l'absence dans le planning (en mémorisant l'horaire remplacé), reprend gardes / rondes et traite les interventions */
  function applyLeave(d, o) {
    const name = nm(d.pid), avant = {}; let n = 0, moved = 0, back = 0;
    if (window.PRS && PRS.remember) PRS.remember(o.ints.map(x => x.i));
    days(d.du, d.au).forEach(day => { const i = dayInfo(d.pid, day), r = i.r;
      if (i.w || (r && (r.ex?.codes?.length || r.ex?.rondes?.length))) {
        avant[day] = r ? { code: r.code || null } : null;
        if (i.w) { PRS.apply([{ tech: name, day }], { main: d.type }, true); n++; }
      } });
    o.gardes.forEach((g, k) => { PRS.apply([{ tech: name, day: g.d }], { extra: g.c.code }, true); const to = o.decG[k]; if (to) { const r = PRS.rowOf(to, g.d); if (!(r?.ex?.codes || []).includes(g.c.code)) PRS.apply([{ tech: to, day: g.d }], { extra: g.c.code }, true); } else (d.aRemplacer = d.aRemplacer || []).push(g.d + ' ' + g.c.code); });
    o.dz.forEach((x, k) => { PRS.apply([{ tech: name, day: x.d }], { ronde: x.k }, true); const to = o.decR[k]; if (to) PRS.apply([{ tech: to, day: x.d }], { ronde: x.k }, true); });
    o.ints.forEach(({ i }, k) => { const v = o.decI[k]; if (v === 'back') { PLAN.unplan(i); back++; } else if (v && v.startsWith('to:')) { const to = v.slice(3); if (i.t1 === name) i.t1 = to; else if (i.t2 === name) i.t2 = to; moved++; } });
    d.avant = avant; return { n, moved, back };
  }
  /* annuler une demande ; si elle était validée, l'horaire mémorisé revient dans le planning */
  function cancel(id) {
    const d = D.dem.find(x => x.id === id); if (!d) return; const name = nm(d.pid), own = me() && d.pid === me().id;
    if (d.st === 'validee' && !canVal()) return C.toast('Demande déjà validée : demandez l\'annulation à votre responsable');
    if (!confirm(`Annuler ${d.st === 'validee' ? 'ce congé validé' : 'cette demande'} (${typ(d.type).lib} du ${C.fr(d.du)} au ${C.fr(d.au)}) ?${d.st === 'validee' ? '\nL\'horaire prévu avant le congé sera remis dans le planning.' : ''}`)) return;
    let n = 0; if (d.st === 'validee' && window.PRS) { PRS.remember([]); Object.entries(d.avant || {}).forEach(([day, prev]) => { const r = PRS.rowOf(name, day); if (r && r.code === d.type) { PRS.apply([{ tech: name, day }], prev && prev.code ? { main: prev.code } : { clear: 'main' }, true); n++; } }); }
    d.st = 'annulee'; H(d, own ? 'annulée par la personne' : 'annulée', ''); C.log('Congés', `annulée · ${name} · ${typ(d.type).code} · ${C.fr(d.du)} → ${C.fr(d.au)}${n ? ' · ' + n + ' jour(s) remis au planning' : ''}`); C.toast('Demande annulée'); C.changed(); rer();
  }
  function detail(id) {
    const d = D.dem.find(x => x.id === id); if (!d) return; if (toAct(d)) return decide(id); const t = typ(d.type), own = me() && d.pid === me().id;
    const canCancel = (own && PEND.includes(d.st)) || (canVal() && ACTIVE.includes(d.st)) || (isChef(d.pid) && PEND.includes(d.st)), canEdit = own && d.st === 'demandee';
    modal(`${t.lib} · ${nm(d.pid)}`, `<div class="row" style="gap:8px;align-items:center;flex-wrap:wrap"><span class="cg-code" style="background:${esc(t.col)}">${esc(t.code)}</span>${C.fr(d.du)}${d.dd ? ' (après-midi)' : ''} → ${C.fr(d.au)}${d.df ? ' (matin)' : ''} · <b>${uLbl(d.q, d.u)}</b> ${chip(d.st)}</div>
      ${d.com ? `<p>« ${esc(d.com)} »</p>` : ''}${(d.aRemplacer || []).length ? `<div class="alert w">Gardes à remplacer : ${d.aRemplacer.map(esc).join(', ')}</div>` : ''}<h3>Historique</h3>${histHTML(d) || '<p class="mut">—</p>'}
      <div class="row" style="gap:8px;margin-top:10px">${canEdit ? `<button class="btn sec" data-cge="${esc(d.id)}">Modifier</button>` : ''}${canCancel ? `<button class="btn sec" data-cgk="${esc(d.id)}" style="color:var(--bad)">Annuler ${d.st === 'validee' ? 'le congé' : 'la demande'}</button>` : ''}</div>`, null);
    const M = document.getElementById('modal'), prev = M.onclick; M.onclick = ev => { const e = ev.target.closest('[data-cge]'), k = ev.target.closest('[data-cgk]'); if (e) { M.innerHTML = ''; M.onclick = null; return form(d); } if (k) { M.innerHTML = ''; M.onclick = null; return cancel(d.id); } prev && prev(ev); };
  }
  function modal(title, body, ok, okLab = 'Enregistrer', wide) {
    const M = document.getElementById('modal');
    M.innerHTML = `<div class="modal"><div class="sheet prs-sheet" role="dialog" aria-modal="true" aria-labelledby="cg_mt" style="max-width:${wide ? 980 : 680}px"><h2 id="cg_mt">${esc(title)}</h2>${body}<div class="row" style="margin-top:14px;justify-content:flex-end;gap:8px"><button class="btn sec" data-cgx3>${ok ? 'Annuler' : 'Fermer'}</button>${ok ? `<button class="btn" data-cgok>${esc(okLab)}</button>` : ''}</div></div></div>`;
    M.onclick = ev => { if (ev.target.closest('[data-cgx3]') || ev.target.classList.contains('modal')) { M.innerHTML = ''; M.onclick = null; return; } if (ev.target.closest('[data-cgok]')) { if (ok() === false) return; if (M.querySelector('#cg_mt')?.textContent === title) { M.innerHTML = ''; M.onclick = null; } } };
  }

  /* ---------- clics et changements ---------- */
  function click(ev) {
    const b = ev.target.closest('[data-cgt],[data-cgn],[data-cgv],[data-cgo],[data-cgm],[data-cgx],[data-cgcopy],[data-cgrep],[data-cgba],[data-cgbd]'); if (!b) return;
    if (b.dataset.cgt) { st.tab = b.dataset.cgt; return render(); }
    if (b.dataset.cgn) return form(null, b.dataset.cgn === 'autre');
    if (b.dataset.cgv) return decide(b.dataset.cgv);
    if (b.dataset.cgo) return detail(b.dataset.cgo);
    if (b.dataset.cgm) { const [y, m] = st.m.split('-').map(Number), x = new Date(y, m - 1 + +b.dataset.cgm, 1); st.m = x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0'); return render(); }
    if (b.dataset.cgx) return exportXlsx();
    if (b.dataset.cgcopy || b.dataset.cgrep) { if (!canSol()) return; const an = st.an, rep = !!b.dataset.cgrep; if (!confirm(rep ? `Mettre en « report » ${an} le solde disponible de ${an - 1} pour chaque personne et type ?` : `Copier les droits de ${an - 1} vers ${an} (les droits déjà encodés en ${an} sont gardés) ?`)) return; let n = 0;
      pers().forEach(p => types().filter(t => t.solde).forEach(t => { const prev = D.sol.find(x => x.pid === p.id && x.an === an - 1 && x.type === t.code); if (!prev && !rep) return; let s = D.sol.find(x => x.pid === p.id && x.an === an && x.type === t.code);
        if (!s) { s = { id: uuid(), pid: p.id, an, type: t.code, droit: 0, report: 0, aj: 0, note: '' }; D.sol.push(s); }
        if (rep) { const v = Math.max(0, solde(p.id, t.code, an - 1).dispo); if (s.report !== v) { s.report = v; n++; } } else if (!s.droit && prev) { s.droit = prev.droit; n++; } }));
      C.log('Congés', `${rep ? 'report des soldes' : 'copie des droits'} ${an - 1} → ${an} · ${n} ligne(s)`); C.toast(`${n} ligne(s) mise(s) à jour`); C.changed(); return render(); }
    if (b.dataset.cgba) { const d1 = C.$('#cg_b1').value, d2 = C.$('#cg_b2').value, l = C.$('#cg_bl').value.trim(); if (!d1 || !d2 || d2 < d1) return C.toast('Dates incomplètes'); const c = cfg(); c.bloques = [...c.bloques, { du: d1, au: d2, lib: l }]; D.cfg = c; C.log('Congés', `période bloquée ${C.fr(d1)} → ${C.fr(d2)} ${l}`); C.changed(); return render(); }
    if (b.dataset.cgbd) { const c = cfg(); c.bloques = c.bloques.filter((_, i) => i !== +b.dataset.cgbd); D.cfg = c; C.log('Congés', 'période bloquée retirée'); C.changed(); return render(); }
  }
  function change(ev) {
    const t = ev.target;
    if (t.id === 'cg_an') { st.an = +t.value; return render(); }
    if (t.id === 'cg_team') { st.team = t.value; return render(); }
    if (t.id === 'cg_fs') { st.fstat = t.value; return render(); }
    if (t.dataset.cgs && canSol()) { const [pid, code, f] = t.dataset.cgs.split('|'), v = +String(t.value).replace(',', '.') || 0; let s = D.sol.find(x => x.pid === pid && x.an === st.an && x.type === code);
      if (!s) { s = { id: uuid(), pid, an: st.an, type: code, droit: 0, report: 0, aj: 0, note: '' }; D.sol.push(s); } s[f] = v; C.log('Congés', `solde ${nm(pid)} ${code} ${st.an} · ${f} = ${num(v)}`); C.changed(); return render(); }
    if (!canSol()) return; const c = cfg(); c.types = { ...c.types }; c.circuits = { ...c.circuits }; c.maxAbs = { ...c.maxAbs };
    if (t.dataset.cgr) { const [code, f] = t.dataset.cgr.split('|'); c.types[code] = { ...(c.types[code] || {}), [f]: t.type === 'checkbox' ? t.checked : f === 'preavis' ? +t.value || 0 : t.value }; }
    else if (t.dataset.cgc != null) { if (t.value) c.circuits[t.dataset.cgc] = +t.value; else delete c.circuits[t.dataset.cgc]; }
    else if (t.dataset.cgmax != null) { const v = +t.value || 0; if (v) c.maxAbs[t.dataset.cgmax] = v; else delete c.maxAbs[t.dataset.cgmax]; }
    else if (t.id === 'cg_defc') c.defCircuit = +t.value;
    else if (t.id === 'cg_hj') c.hJour = +String(t.value).replace(',', '.') || 7.6;
    else return;
    D.cfg = c; C.log('Congés', 'réglages modifiés'); C.changed(); render();
  }

  /* ---------- export Excel des soldes ---------- */
  async function exportXlsx() {
    let X = window.ExcelJS; if (!X) { try { await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'exceljs.min.js'; s.onload = ok; s.onerror = ko; document.head.appendChild(s); }); X = window.ExcelJS; } catch (e) { return C.toast('Bibliothèque Excel introuvable'); } }
    const wb = new X.Workbook(), ws = wb.addWorksheet('Soldes ' + st.an, { views: [{ state: 'frozen', ySplit: 1 }] }), T = types().filter(t => t.solde);
    ws.addRow(['Personne', 'Type', 'Unité', 'Droit', 'Report', 'Ajustement', 'Pris', 'En attente', 'Disponible']).font = { bold: true };
    pers().filter(p => p.plan !== false).forEach(p => T.forEach(t => { const s = solde(p.id, t.code, st.an); ws.addRow([p.aff, t.code + ' ' + t.lib, t.u === 'h' ? 'heures' : 'jours', s.s?.droit || 0, s.s?.report || 0, s.s?.aj || 0, s.pris, s.att, s.dispo]); }));
    ws.columns.forEach((c, i) => c.width = i < 2 ? 22 : 12);
    const ws2 = wb.addWorksheet('Demandes ' + st.an); ws2.addRow(['Personne', 'Type', 'Du', 'Au', 'Quantité', 'Unité', 'Statut', 'Commentaire']).font = { bold: true };
    D.dem.filter(d => +d.du.slice(0, 4) === st.an).sort((a, b) => a.du.localeCompare(b.du)).forEach(d => ws2.addRow([nm(d.pid), d.type, d.du, d.au, d.q, d.u === 'h' ? 'heures' : 'jours', STAT[d.st]?.[0] || d.st, d.com])); ws2.columns.forEach(c => c.width = 16);
    const buf = await wb.xlsx.writeBuffer(), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = `conges_${st.an}.xlsx`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    C.log('Export Excel congés', String(st.an)); C.toast('Soldes exportés');
  }

  /* ---------- pour le planning : demande qui couvre une case ---------- */
  const cellInfo = (name, d) => { if (!D.ready) return null; const id = pidByName(name); if (!id) return null; const x = D.dem.find(y => y.pid === id && ACTIVE.includes(y.st) && y.du <= d && y.au >= d); return x ? { type: x.type, st: x.st, pend: PEND.includes(x.st), id: x.id } : null; };
  return { init, render, badge, cellInfo, detail, _dump: () => D, calc, solde };
})();
