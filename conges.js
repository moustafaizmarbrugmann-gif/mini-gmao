/* Mini GMAO · Congés (B3.26, refonte B3.28)
   Demandes (type, du / au, demi-journées), décompte en jours ou en heures selon le type, soldes par personne / année / type,
   confirmation du concerné quand un responsable encode pour lui, remplaçant confirmé pour les postes Matin / Soir / Samedi / Garde,
   circuit de validation par équipe (1 ou 2 niveaux), valideurs par personne, minimum de présents par équipe,
   calendrier par équipe avec sélection et anneau, liens avec le planning et les interventions.
   Tables : conges_demandes, conges_soldes (scripts 22 et 23) ; réglages : paramètre « conges ». */
window.CNG = (() => {
  let C, D = { ready: false, v2: false, v3: false, cfg: null, dem: [], sol: [] };
  const st = { fv: { p: '', t: '', ty: '', s: '', d1: '', d2: '' }, sq: '', steam: '', tab: 'mes', an: null, m: null, team: '', fstat: 'actives', sel: new Set(), multi: false, anchor: null, drag: null, vsel: null, f: { p: '', t: '', ty: '', s: 'actives', d1: '', d2: '' } };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const iso = d => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  const add = (d, n) => { const x = new Date(d + 'T00:00'); x.setDate(x.getDate() + n); return iso(x); };
  const days = (a, b) => { const L = []; for (let d = a; d <= b && L.length < 400; d = add(d, 1)) L.push(d); return L; };
  const DN = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
  const fd = d => { const x = new Date(d + 'T00:00'); return DN[x.getDay()] + ' ' + String(x.getDate()).padStart(2, '0') + '/' + String(x.getMonth() + 1).padStart(2, '0'); };
  const num = v => { const n = Math.round((Number(v) || 0) * 100) / 100; return n.toLocaleString('fr-BE', { maximumFractionDigits: 2 }); };
  const uLbl = (q, u) => u === 'h' ? num(q) + ' h' : num(q) + (Math.abs(q) > 1 ? ' jours' : ' jour');
  const uuid = () => crypto.randomUUID ? crypto.randomUUID() : 'c' + Date.now() + Math.random();
  const STAT = { demandee: ['Demandée', '#fef3c7', '#92400e'], avis_ok: ['Avis favorable', '#dbeafe', '#1e40af'], declaree: ['Déclarée', '#ede9fe', '#5b21b6'], validee: ['Validée', '#dcfce7', '#166534'], refusee: ['Refusée', '#fee2e2', '#991b1b'], annulee: ['Annulée', '#f1f5f9', '#475569'] };
  const ACTIVE = ['demandee', 'avis_ok', 'declaree', 'validee'], PEND = ['demandee', 'avis_ok', 'declaree'];
  const when = d => d.hd ? `${C.fr(d.du)} · ${d.hd}–${d.hf}` : `${C.fr(d.du)}${d.dd ? ' (après-midi)' : ''} → ${C.fr(d.au)}${d.df ? ' (matin)' : ''}`;
  const toMin = t => { const m = /^(\d{1,2})[:h](\d{2})?$/.exec(String(t || '').trim()); return m ? +m[1] * 60 + +(m[2] || 0) : null; };
  const fmtMin = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  const durLbl = m => Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0');
  const chip = s => { const x = STAT[s] || [s, '#eee', '#333']; return `<span class="cg-st" style="background:${x[1]};color:${x[2]}">${x[0]}</span>`; };

  function init(ctx, data) {
    C = ctx; if (data) D = { ready: !!data.ready, v2: !!data.v2, v3: !!data.v3, cfg: data.cfg || null, dem: data.dem || [], sol: data.sol || [] };
    D.dem.forEach(d => { if (d.cok === undefined) d.cok = true; d.rep = d.rep || []; });
    const t = C.iso(C.TODAY); st.an = st.an || +t.slice(0, 4); st.m = st.m || t.slice(0, 7);
    if (window.PRS && PRS.ringCtx) { PRS.ringCtx('conges_cal', RCAL); PRS.ringCtx('conges_val', RVAL); }
  }

  /* ---------- réglages ---------- */
  const DEFT = { CO: { solde: true, u: 'j', valid: true, preavis: 14, dep: 'bloque' }, RC: { solde: true, u: 'h', valid: true, preavis: 2, dep: 'alerte' }, FO: { solde: false, u: 'j', valid: true, preavis: 7 },
    MA: { solde: false, u: 'j', valid: false, preavis: 0, certif: true }, AT: { solde: false, u: 'j', valid: false, preavis: 0, certif: true }, AU: { solde: false, u: 'j', valid: true, preavis: 0 } };
  const cfg = () => ({ types: {}, circuits: {}, defCircuit: 1, maxAbs: {}, minPres: {}, bloques: [], hJour: 7.6, remplace: ['M', 'S', 'SA', 'GA'], valideurs: {}, ...(D.cfg || {}) });
  const setCfg = (patch, msg) => { D.cfg = { ...cfg(), ...patch }; C.log('Congés', msg || 'réglages modifiés'); C.changed(); };
  const types = all => (window.PRS && PRS.ready() ? PRS.codes(true) : []).filter(c => c.type === 'absence' && (all || c.actif !== false)).map(c => ({ code: c.code, lib: c.lib, col: c.col, solde: false, u: 'j', valid: true, preavis: 0, dep: 'alerte', certif: false, ...(DEFT[c.code] || {}), ...(cfg().types[c.code] || {}), actif: c.actif !== false && (cfg().types[c.code]?.actif !== false) })).filter(t => all || t.actif);
  const typ = code => types(true).find(t => t.code === code) || { code, lib: code, col: '#e5e7eb', solde: false, u: 'j', valid: true, preavis: 0 };

  /* ---------- personnes, équipes, rôles ---------- */
  const pers = () => (C.PERS() || []).filter(p => p.actif !== false && (!p.fin || p.fin >= C.iso(C.TODAY)));
  const P = id => (C.PERS() || []).find(p => p.id === id) || null;
  const nm = id => P(id)?.aff || '?';
  const pidByName = n => (C.PERS() || []).find(p => p.aff === n)?.id || null;
  const me = () => C.me();
  const TEAMSL = () => window.TEAMS ? TEAMS.all().filter(t => t.actif !== false) : [];
  const teamOf = pid => (window.TEAMS && TEAMS.ofPerson ? TEAMS.ofPerson(pid) : [])[0] || null;
  const circuit = pid => { const t = teamOf(pid), c = cfg(); return +(t && c.circuits[t.id]) || +c.defCircuit || 1; };
  const isAdmin = () => !!(C.isAdmin && C.isAdmin());
  const isChef = pid => { const m = me(); if (!m || pid === m.id) return false; const t = teamOf(pid); return !!(t && [t.resp, t.adj, t.responsable_id, t.adjoint_id].includes(m.id)); };
  /* B3.29 : droits du cadre « Congés » (Profils et droits › Congés) */
  const canMes = () => C.can('conges.mes') || isAdmin();
  const canVal = () => C.can('conges.val.ok') || isAdmin(), canAut = () => C.can('conges.enc.ok') || isAdmin();
  const canSol = () => C.can('conges.sol.m') || isAdmin(), canReg = () => C.can('conges.reg.m') || isAdmin();   /* modifier soldes / réglages */
  const tabSol = () => C.can('conges.sol') || isAdmin(), tabReg = () => C.can('conges.reg') || isAdmin(), tabTous = () => C.can('conges.tous') || isAdmin(), tabCal = () => C.can('conges.cal') || isAdmin(), tabVal = () => C.can('conges.val') || isAdmin();
  const canAll = () => tabTous();
  /* portée (calendrier, soldes) : moi · équipe (collègues directs) · responsables · tout le monde */
  function scope(part) { const m = me(); if (isAdmin()) return null; const S = new Set(); if (!m) return S; const can = a => C.can(`conges.${part}.${a}`);
    if (can('tous')) return null; if (can('moi')) S.add(m.id);
    if (can('equipe')) { (window.TEAMS ? TEAMS.ofPerson(m.id) : []).forEach(t => (t.membres || []).forEach(id => S.add(id))); }
    if (part === 'cal' && can('resp')) chain(m.id).forEach(id => S.add(id));
    if (part === 'cal' || part === 'sol') D.dem.forEach(d => { if (canValFor(d.pid)) S.add(d.pid); }); /* ses personnes à valider */
    return S; }
  const inScope = (part, pid) => { const S = scope(part); return !S || S.has(pid); };
  /* ligne hiérarchique de l'organigramme : N+1, N+2… jusqu'en haut */
  const chain = pid => { const out = []; let x = P(pid), n = 0; while (x && x.resp && n++ < 15 && !out.includes(x.resp) && x.resp !== pid) { out.push(x.resp); x = P(x.resp); } return out; };
  const extras = pid => cfg().valideurs[pid] || [];
  const valideursOf = pid => [...new Set([...chain(pid), ...extras(pid)])];
  const canValFor = pid => isAdmin() || (canVal() && !!me() && valideursOf(pid).includes(me().id));
  const canEncFor = pid => pid === me()?.id || canAut() || isChef(pid);
  const chefOfSome = () => !!me() && TEAMSL().some(t => [t.resp, t.adj, t.responsable_id, t.adjoint_id].includes(me().id));
  const canCal = () => tabCal();
  /* action attendue de moi comme valideur / chef */
  function toAct(d) {
    const m = me(); if (!m || (d.pid === m.id && !isAdmin())) return null;
    if (d.st === 'declaree') return canValFor(d.pid) ? 'prendre' : null;
    if (d.st === 'avis_ok') return canValFor(d.pid) ? 'valider' : null;
    if (d.st === 'demandee') { if (circuit(d.pid) === 2 && isChef(d.pid) && !canValFor(d.pid)) return 'avis'; return canValFor(d.pid) ? 'valider' : null; }
    return null;
  }
  const myConf = () => me() ? D.dem.filter(d => d.pid === me().id && !d.cok && ACTIVE.includes(d.st)) : [];
  const myRep = () => me() ? D.dem.filter(d => ACTIVE.includes(d.st)).flatMap(d => (d.rep || []).map((r, i) => ({ d, r, i }))).filter(x => x.r.pid === me().id && x.r.st === 'attente' && ACTIVE.includes(x.d.st)) : [];
  const badge = () => D.ready ? D.dem.filter(d => toAct(d)).length + myConf().length + myRep().length : 0;

  /* ---------- horaire par défaut de l'équipe (quand rien n'est encodé dans le planning) ---------- */
  const teamDef = pid => { const H = cfg().defHor || {}; for (const t of (window.TEAMS && TEAMS.ofPerson ? TEAMS.ofPerson(pid) : [])) { const dh = H[t.id]; if (dh && dh.code) return dh; } return null; };
  function defOf(pid, d) { const dh = teamDef(pid); if (!dh) return null; const k = new Date(d + 'T00:00').getDay(); if (!dh.jours.includes(k)) return null; return window.PRS ? PRS.code(dh.code) : null; }
  const defCode = (name, d) => { if (!D.ready) return null; const id = pidByName(name); if (!id || (window.PRS && PRS.ferie(d))) return null; const r = window.PRS ? PRS.rowOf(name, d) : null; if (r && r.code) return null; return defOf(id, d); };

  /* ---------- décompte ---------- */
  function dayInfo(pid, d) {
    const name = nm(pid), r = window.PRS && PRS.ready() ? PRS.rowOf(name, d) : null, c = r && r.code ? PRS.code(r.code) : null, fer = window.PRS ? PRS.ferie(d) : null;
    if (c && c.type === 'horaire' && c.pres !== false) return { w: true, h: +c.h || cfg().hJour, c, r, fer };
    if (c && c.type === 'absence') return { w: false, abs: c, r, fer };
    const k = new Date(d + 'T00:00').getDay();
    if (!c) { const dc = defOf(pid, d); if (dc) return fer ? { w: false, r, fer } : { w: true, h: +dc.h || cfg().hJour, c: dc, r, fer, def: true }; if (teamDef(pid)) return { w: false, r, fer, we: k === 0 || k === 6 }; }
    if (!c && k > 0 && k < 6 && !fer) return { w: true, h: cfg().hJour, c: null, r, fer };
    return { w: false, r, fer, we: k === 0 || k === 6 };
  }
  function calc(pid, type, du, au, dd, df, hd, hf) {
    const t = typ(type), out = { q: 0, u: t.u, days: [], fer: [], we: 0, deja: [] };
    if (hd && hf && du) { /* congé de quelques heures : heures = (fin − début) ; en jours = heures ÷ heures de l'horaire du jour */
      const i = dayInfo(pid, du), a = toMin(hd), b = toMin(hf); out.mins = a != null && b != null ? b - a : 0; if (!i.w || out.mins <= 0) return out;
      const h = out.mins / 60, base = i.h || cfg().hJour; out.base = base; out.days.push({ d: du, f: h / base, h, c: i.c }); out.q = Math.round((t.u === 'h' ? h : h / base) * 100) / 100; return out; }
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
  /* barre en 3 couleurs + légende */
  const sbar = s => { const T = Math.max(s.tot, s.pris + s.att, 0.0001), w = v => Math.max(0, Math.min(100, v / T * 100)); return `<div class="cg-bar3" role="img" aria-label="Pris ${num(s.pris)}, en attente ${num(s.att)}, disponible ${num(Math.max(0, s.dispo))}"><i class="p" style="width:${w(s.pris)}%"></i><i class="a" style="width:${w(s.att)}%"></i><i class="d" style="width:${w(Math.max(0, s.dispo))}%"></i></div>`; };
  const LEG = `<div class="cg-leg"><span><i class="p"></i>Pris (validé)</span><span><i class="a"></i>En attente</span><span><i class="d"></i>Disponible</span><span class="mut">Disponible = droit + report + ajustement − pris − en attente</span></div>`;

  /* ---------- postes à remplacer (Matin, Soir, Samedi, Garde…) ---------- */
  function needs(pid, du, au) {
    const R = cfg().remplace || [], out = [];
    days(du, au).forEach(d => { const i = dayInfo(pid, d), r = i.r; const L = [];
      if (r && r.code && R.includes(r.code)) L.push(r.code);
      (r?.ex?.codes || []).forEach(c => { if (R.includes(c)) L.push(c); });
      L.forEach(code => out.push({ d, code })); });
    return out;
  }
  function candidats(pid, d, code) {
    return (C.techs() || []).map(x => ({ x, id: pidByName(x) })).filter(o => o.id && o.id !== pid).filter(o => {
      if (D.dem.some(y => y.pid === o.id && ACTIVE.includes(y.st) && y.du <= d && y.au >= d)) return false;
      const i = dayInfo(o.id, d); if (i.abs) return false; const r = i.r; if (r && (r.code === code || (r.ex?.codes || []).includes(code))) return false; return true; })
      .map(o => { const i = dayInfo(o.id, d); return { ...o, c: i.c, load: window.PLAN && PLAN.load ? PLAN.load(o.x, d) : 0 }; })
      .sort((a, b) => (a.c ? 1 : 0) - (b.c ? 1 : 0) || a.load - b.load);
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
  function plannedHTML(L, win) {
    if (win && win[0] && win[1]) { const a = toMin(win[0]), b = toMin(win[1]); L = L.map(x => ({ ...x, ints: x.ints.filter(i => { const t0 = toMin(i.cin); return t0 == null || (t0 >= a && t0 < b); }) })); }
    if (!L.length) return '<p class="mut">Rien de prévu sur ces dates (ni horaire encodé, ni garde, ni ronde, ni intervention).</p>';
    return `<div class="scroll"><table class="atab cg-tab"><thead><tr><th>Jour</th><th>Horaire</th><th>En plus</th><th>Rondes</th><th>Interventions</th></tr></thead><tbody>${L.map(x => `<tr><td><b>${fd(x.d)}</b>${x.fer ? `<div class="mut cg-small">${esc(x.fer)}</div>` : ''}</td>
      <td>${x.c ? `<span class="cg-code" style="background:${esc(x.c.col)}">${esc(x.c.code)}</span> ${esc(x.c.lib)}` : '<span class="mut">—</span>'}</td>
      <td>${x.extras.map(c => `<span class="cg-code" style="background:${esc(c.col)}">${esc(c.code)}</span> ${esc(c.lib)}`).join(' ') || '<span class="mut">—</span>'}</td>
      <td>${x.rondes.map(r => `${x.dz.includes(r.k) ? '◉' : '◷'} ${esc(r.court)}`).join(', ') || '<span class="mut">—</span>'}</td>
      <td>${x.ints.map(i => `<div>${i.type === 'Préventif' ? 'P' : 'C'} · ${esc(i.cin || '')} · ${esc(C.titleOf(i)).slice(0, 60)}</div>`).join('') || '<span class="mut">—</span>'}</td></tr>`).join('')}</tbody></table></div>`;
  }

  /* ---------- contrôles ---------- */
  function presence(o) { /* minimum de présents et maximum d'absents de l'équipe, jour par jour */
    const t = teamOf(o.pid); if (!t) return { t: null, out: [] }; const mates = (t.membres || []).filter(id => id !== o.pid), min = +cfg().minPres[t.id] || 0, max = +cfg().maxAbs[t.id] || 0, out = [];
    days(o.du, o.au).forEach(d => { if (!dayInfo(o.pid, d).w) return;
      const absent = id => dayInfo(id, d).abs || D.dem.some(x => x.pid === id && x.id !== o.id && !x.hd && ACTIVE.includes(x.st) && x.du <= d && x.au >= d);
      const abs = mates.filter(absent), pres = mates.filter(id => !absent(id) && dayInfo(id, d).w).length;
      const lowMin = min && pres < min, overMax = max && abs.length + 1 > max;
      if (abs.length || lowMin || overMax) out.push({ d, abs, pres, min, max, lowMin, overMax }); });
    return { t, out };
  }
  function checks(o, self) {
    const t = typ(o.type), W = [], B = [], k = calc(o.pid, o.type, o.du, o.hd ? o.du : o.au, o.dd, o.df, o.hd, o.hf), today = C.iso(C.TODAY);
    if (o.hd) { const a = toMin(o.hd), b = toMin(o.hf), i = dayInfo(o.pid, o.du);
      if (a == null || b == null || b <= a) B.push('Heures incomplètes : « de » doit être avant « à ».');
      else if (!i.w) B.push('Pas d\'horaire de travail ce jour-là : un congé par heures n\'est pas possible.');
      else if (i.c && i.c.deb && i.c.fin && toMin(i.c.fin) > toMin(i.c.deb) && (a < toMin(i.c.deb) || b > toMin(i.c.fin))) W.push(`En dehors de l'horaire ${i.c.code} (${i.c.deb}–${i.c.fin}).`); }
    else if (!o.du || !o.au || o.au < o.du) B.push('Dates incomplètes ou « au » avant « du ».');
    if (o.du === o.au && o.dd && o.df) B.push('Un seul jour : choisissez soit « commence l\'après-midi », soit « finit le midi ».');
    if (k.q <= 0 && o.du && o.au >= o.du && !o.hd) B.push('Aucun jour à décompter sur cette période (week-end, jours fériés ou déjà absent).');
    if (o.du && o.du < today && !(isAdmin() || (canVal() && chain(o.pid).includes(me()?.id)))) B.push('Pas de congé dans le passé : seuls l\'administrateur et les responsables de la personne peuvent encoder une date passée.');
    if (t.preavis && o.du && o.du >= today) { const n = Math.round((new Date(o.du + 'T00:00') - new Date(today + 'T00:00')) / 864e5); if (n < t.preavis) W.push(`Délai de prévenance : ${t.preavis} jours demandés, ${Math.max(n, 0)} jour(s) avant le début.`); }
    if (t.solde) { const s = solde(o.pid, o.type, +o.du.slice(0, 4)), dispo = s.dispo + (self ? self.q : 0); if (k.q > dispo + 1e-9) (t.dep === 'bloque' && !canVal() ? B : W).push(`Solde insuffisant : ${uLbl(dispo, t.u)} disponible(s), ${uLbl(k.q, t.u)} demandé(s).`); }
    cfg().bloques.forEach(b => { if (o.du <= b.au && o.au >= b.du) (canVal() ? W : B).push(`Période bloquée du ${C.fr(b.du)} au ${C.fr(b.au)}${b.lib ? ' : ' + b.lib : ''}.`); });
    D.dem.filter(d => d.pid === o.pid && d.id !== o.id && ACTIVE.includes(d.st) && d.du <= (o.hd ? o.du : o.au) && d.au >= o.du && !(o.hd && d.hd && (toMin(d.hf) <= toMin(o.hd) || toMin(d.hd) >= toMin(o.hf)))).forEach(d => B.push(`Chevauche une autre demande : ${typ(d.type).lib} du ${C.fr(d.du)} au ${C.fr(d.au)} (${STAT[d.st][0].toLowerCase()}).`));
    if (k.deja.length) W.push(`Déjà absent dans le planning : ${k.deja.map(([d, c]) => fd(d) + ' ' + c).join(', ')} (non décompté).`);
    const pr = o.hd ? { t: null, out: [] } : presence(o); pr.out.filter(x => x.lowMin).forEach(x => W.push(`⚠ Attention, trop d'absents le ${fd(x.d)} : ${x.pres} présent(s) dans l'équipe ${pr.t.nom}, minimum ${x.min}.`));
    pr.out.filter(x => x.overMax && !x.lowMin).forEach(x => W.push(`Plus de ${x.max} absent(s) dans l'équipe ${pr.t.nom} le ${fd(x.d)}.`));
    if (o.repSel) { const miss = o.needs.filter(n => !o.repSel[n.d + '|' + n.code]); if (miss.length) (canVal() ? W : B).push(`Remplaçant à choisir pour ${miss.length} poste(s) : ${miss.map(n => fd(n.d) + ' ' + n.code).join(', ')}.`); }
    if (t.certif) W.push('Un certificat est demandé pour ce type d\'absence.');
    return { W, B, k, pr };
  }

  /* ---------- historique, frise ---------- */
  const H = (d, action, note) => { d.hist = d.hist || []; d.hist.push({ at: new Date().toISOString().slice(0, 16).replace('T', ' '), par: me()?.aff || '?', action, note: note || '' }); };
  const histHTML = d => (d.hist || []).length ? `<ol class="cg-hist">${d.hist.map(h => `<li><b>${esc(h.at)}</b> · ${esc(h.par)} · ${esc(h.action)}${h.note ? ` · « ${esc(h.note)} »` : ''}</li>`).join('')}</ol>` : '';
  function steps(d) {
    const S = [{ l: 'Demandée', s: 'ok' }];
    if (d.by && d.by !== d.pid) S.push({ l: 'Concerné', s: d.cok ? 'ok' : 'wait' });
    if ((d.rep || []).length) S.push({ l: 'Remplaçant' + (d.rep.length > 1 ? 's' : ''), s: d.rep.some(r => r.st === 'refuse') ? 'ko' : d.rep.every(r => r.st === 'accepte') ? 'ok' : 'wait', n: `${d.rep.filter(r => r.st === 'accepte').length}/${d.rep.length}` });
    if (typ(d.type).valid && circuit(d.pid) === 2) S.push({ l: 'Chef d\'équipe', s: d.st === 'avis_ok' || d.st === 'validee' ? 'ok' : d.st === 'refusee' ? 'ko' : 'wait' });
    S.push({ l: d.st === 'refusee' ? 'Refusée' : d.st === 'annulee' ? 'Annulée' : typ(d.type).valid ? 'Validée' : 'Encodée', s: d.st === 'validee' ? 'ok' : d.st === 'refusee' || d.st === 'annulee' ? 'ko' : 'wait' });
    return `<ol class="cg-steps">${S.map(x => `<li class="${x.s}"><i>${x.s === 'ok' ? '✓' : x.s === 'ko' ? '✕' : '…'}</i><span>${esc(x.l)}${x.n ? ' ' + x.n : ''}</span></li>`).join('')}</ol>`;
  }

  /* ---------- écran ---------- */
  function render() {
    const $m = C.$('#main');
    if (!D.ready) { $m.innerHTML = `<h1>Congés</h1><div class="alert w">Module pas encore installé : exécutez le script SQL <b>22_conges.sql</b> dans Supabase, puis actualisez l'application.</div>`; return; }
    if (!(window.PRS && PRS.ready())) { $m.innerHTML = `<h1>Congés</h1><div class="alert w">Les congés s'appuient sur les codes d'absence des prestations : exécutez d'abord le script SQL 19.</div>`; return; }
    const nv = D.dem.filter(d => toAct(d)).length, nm2 = myConf().length + myRep().length;
    const tabs = [...(canMes() || nm2 ? [['mes', `Mes congés${nm2 ? ' (' + nm2 + ')' : ''}`]] : []), ...(tabVal() || chefOfSome() || nv ? [['val', `À valider${nv ? ' (' + nv + ')' : ''}`]] : []), ...(tabCal() ? [['cal', 'Calendrier']] : []), ...(tabTous() ? [['tous', 'Toutes les demandes']] : []), ...(tabSol() ? [['sol', 'Soldes']] : []), ...(tabReg() ? [['reg', 'Réglages']] : [])];
    if (!tabs.length) { $m.innerHTML = '<h1>Congés</h1><div class="alert w">Votre profil n\'a pas accès aux congés (Profils et droits › Congés).</div>'; return; }
    if (!tabs.some(t => t[0] === st.tab)) st.tab = tabs[0][0];
    $m.innerHTML = `<h1>Congés</h1>${D.v2 ? '' : '<div class="alert w">Exécutez le script SQL <b>23_conges_v2.sql</b> pour la confirmation du concerné et les remplaçants.</div>'}<div class="tabs">${tabs.map(([k, l]) => `<button data-cgt="${k}" class="${st.tab === k ? 'on' : ''}">${l}</button>`).join('')}${(C.can('conges.ann') || isAdmin()) && window.PRS && PRS.openRingCfg ? '<button data-ringcfg="conges_cal,conges_val|conges.ann" title="Régler les anneaux des congés (clic droit / appui long)">◎ Anneaux</button>' : ''}</div><div id="cg_body" class="cg-body">${({ mes: vMes, val: vVal, cal: vCal, tous: vTous, sol: vSol, reg: vReg })[st.tab]()}</div>`;
    if (st.tab === 'cal' && innerWidth < 700) { const key = JSON.stringify(st.m || ''); if (st.calK !== key) { st.calK = key; requestAnimationFrame(() => document.querySelectorAll('.cg-calsc').forEach(s => { const t = s.querySelector('th.td'); if (t) s.scrollLeft = Math.max(0, t.offsetLeft - 100); })); } } /* B3.39 : smartphone, ouvrir sur aujourd'hui */
    $m.onclick = click; $m.onchange = change;
  }
  const rer = () => { if (document.getElementById('cg_body') || !document.querySelector('.prs-grid')) { if (document.getElementById('cg_body')) render(); } else if (window.PRS && PRS.st.P) PRS.st.P.rer(); C.navRefresh && C.navRefresh(); };

  function soldeCards(pid, an) {
    const T = types().filter(t => t.solde); if (!T.length) return '';
    return `<div class="cg-cards">${T.map(t => { const s = solde(pid, t.code, an);
      return `<div class="cg-card"><div class="cg-ch"><span class="cg-code" style="background:${esc(t.col)}">${esc(t.code)}</span><b>${esc(t.lib)}</b><span class="sp"></span><span class="mut">${an} · ${t.u === 'h' ? 'heures' : 'jours'}</span></div>
        <div class="cg-big ${s.dispo < 0 ? 'bad' : ''}">${uLbl(s.dispo, t.u)}<span> disponible(s)</span></div>${sbar(s)}
        <div class="cg-kv"><span>Droit</span><b>${num(s.s?.droit || 0)}</b><span>Report</span><b>${num(s.s?.report || 0)}</b><span>Ajustement</span><b>${num(s.s?.aj || 0)}</b><span>Pris</span><b>${num(s.pris)}</b><span>En attente</span><b>${num(s.att)}</b></div></div>`; }).join('')}</div>${LEG}`;
  }
  function demCard(d, opt = {}) {
    const t = typ(d.type), a = toAct(d), alerts = [];
    if (opt.full) { const k = checks({ ...d, needs: [], repSel: null }, d); k.W.forEach(x => alerts.push(['w', x])); k.B.filter(x => !/Chevauche/.test(x)).forEach(x => alerts.push(['b', x])); }
    if (!d.cok && ACTIVE.includes(d.st)) alerts.unshift(['w', '👤 Pas encore confirmée par ' + nm(d.pid)]);
    (d.rep || []).filter(r => r.st !== 'accepte').forEach(r => alerts.push([r.st === 'refuse' ? 'b' : 'w', `⇄ ${fd(r.d)} ${r.code} : ${r.pid ? nm(r.pid) + (r.st === 'refuse' ? ' a refusé' : ' doit confirmer') : 'remplaçant à désigner'}`]));
    return `<div class="cg-vcard ${a ? 'todo' : ''}" data-cgo="${esc(d.id)}" data-vid="${esc(d.id)}" tabindex="0"><div class="cg-vh"><span class="cg-code big" style="background:${esc(t.col)}">${esc(t.code)}</span>
        <div class="cg-main"><div class="cg-who">${esc(nm(d.pid))}${teamOf(d.pid) ? ` <span class="cg-tm">${esc(teamOf(d.pid).nom)}</span>` : ''}</div><div>${esc(t.lib)} · ${when(d)} · <b>${uLbl(d.q, d.u)}</b></div>${d.com ? `<div class="mut cg-small">« ${esc(d.com)} »</div>` : ''}</div>${chip(d.st)}</div>
      ${steps(d)}${alerts.length ? `<div class="cg-alerts">${alerts.slice(0, opt.full ? 8 : 3).map(([k, x]) => `<span class="cg-al ${k}">${esc(x)}</span>`).join('')}</div>` : ''}
      ${opt.actions !== false && a ? `<div class="cg-vb"><button class="btn sec s" data-cgref="${esc(d.id)}" style="color:var(--bad)">Refuser</button><button class="btn s" data-cgv="${esc(d.id)}">${{ avis: 'Donner mon avis', valider: 'Valider…', prendre: 'Encoder dans le planning' }[a]}</button></div>` : ''}</div>`;
  }
  function vMes() {
    const m = me(); if (!m) return '<p class="mut">Connectez-vous avec votre compte pour faire une demande.</p>';
    const mine = D.dem.filter(d => d.pid === m.id).sort((a, b) => b.du.localeCompare(a.du)), conf = myConf(), rep = myRep();
    return `<div class="cg-tb"><button class="btn" data-cgn="1">+ Nouvelle demande</button>${canAut() || chefOfSome() ? '<button class="btn sec" data-cgn="autre">+ Encoder pour une autre personne</button>' : ''}<span class="sp"></span><label class="mut" for="cg_an">Année</label><select id="cg_an" class="cg-sel">${[st.an - 1, st.an, st.an + 1].map(y => `<option ${y === st.an ? 'selected' : ''}>${y}</option>`).join('')}</select></div>
      ${conf.length ? `<section class="cg-sec warn"><h3>À confirmer : absences encodées pour vous (${conf.length})</h3>${conf.map(d => `<div class="cg-line"><span class="cg-code" style="background:${esc(typ(d.type).col)}">${esc(d.type)}</span><div class="cg-main"><b>${esc(typ(d.type).lib)}</b> · ${C.fr(d.du)} → ${C.fr(d.au)} · ${uLbl(d.q, d.u)}<div class="mut cg-small">Encodée par ${esc(nm(d.by))}${d.com ? ' · « ' + esc(d.com) + ' »' : ''}</div></div><button class="btn sec s" data-cgcx="${esc(d.id)}" style="color:var(--bad)">Contester</button><button class="btn s" data-cgc="${esc(d.id)}">Je confirme</button></div>`).join('')}</section>` : ''}
      ${rep.length ? `<section class="cg-sec warn"><h3>Demandes de remplacement (${rep.length})</h3>${rep.map(({ d, r, i }) => { const c = PRS.code(r.code); return `<div class="cg-line"><span class="cg-code" style="background:${esc(c?.col || '#eee')}">${esc(r.code)}</span><div class="cg-main"><b>${esc(nm(d.pid))}</b> vous demande de le remplacer le <b>${fd(r.d)}</b> (${esc(c?.lib || r.code)}${c?.deb ? ' ' + esc(c.deb) + '–' + esc(c.fin) : ''})<div class="mut cg-small">${esc(typ(d.type).lib)} du ${C.fr(d.du)} au ${C.fr(d.au)}</div></div><button class="btn sec s" data-cgrr="${esc(d.id)}|${i}" style="color:var(--bad)">Refuser</button><button class="btn s" data-cgra="${esc(d.id)}|${i}">J'accepte</button></div>`; }).join('')}</section>` : ''}
      <section class="cg-sec"><h3>Mes soldes ${st.an}</h3>${soldeCards(m.id, st.an) || '<p class="mut">Aucun type avec solde.</p>'}</section>
      <section class="cg-sec"><h3>Mes demandes</h3><div class="cg-grid">${mine.map(d => demCard(d, { actions: false })).join('') || '<p class="mut">Aucune demande.</p>'}</div></section>`;
  }
  function fBar(f, key) {
    const T = TEAMSL();
    return fHead(f) + `<div class="cg-filters"><select data-cgfv="p" class="cg-sel" aria-label="Personne"><option value="">Toutes les personnes</option>${pers().map(p => `<option value="${esc(p.id)}" ${f.p === p.id ? 'selected' : ''}>${esc(p.aff)}</option>`).join('')}</select>
      <select data-cgfv="t" class="cg-sel" aria-label="Équipe"><option value="">Toutes les équipes</option>${T.map(t => `<option value="${esc(t.id)}" ${f.t === t.id ? 'selected' : ''}>${esc(t.nom)}</option>`).join('')}</select>
      <select data-cgfv="ty" class="cg-sel" aria-label="Type"><option value="">Tous les types</option>${types(true).map(t => `<option value="${esc(t.code)}" ${f.ty === t.code ? 'selected' : ''}>${esc(t.code)} · ${esc(t.lib)}</option>`).join('')}</select>
      <select data-cgfv="s" class="cg-sel" aria-label="Statut"><option value="">Tous les statuts</option><option value="actives" ${f.s === 'actives' ? 'selected' : ''}>En cours et validées</option>${Object.entries(STAT).map(([k, v]) => `<option value="${k}" ${f.s === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select>
      <label class="cg-dl"><span>Du</span><input type="date" data-cgfv="d1" value="${esc(f.d1)}" aria-label="Du"${f.d1 ? '' : ' class="vide"'}></label><label class="cg-dl"><span>Au</span><input type="date" data-cgfv="d2" value="${esc(f.d2)}" aria-label="Au"${f.d2 ? '' : ' class="vide"'}></label>${Object.values(f).some(Boolean) ? '<button class="btn sec" data-cgfr="1">Tout afficher</button>' : ''}</div></div>`;
  }
  /* B3.39 : sur smartphone, bouton « Filtres (n) » + panneau ; les filtres actifs en pastilles × */
  function fHead(f, A = 'cgfv') { const S0 = A === 'cgf' ? 'actives' : '';
    const T = TEAMSL(), L = [];
    if (f.p) L.push(['p', P(f.p)?.aff || '?']); if (f.t) L.push(['t', (T.find(t => t.id === f.t) || {}).nom || '?']); if (f.ty) L.push(['ty', f.ty]);
    if (f.s && f.s !== S0) L.push(['s', f.s === 'toutes' ? 'Tous les statuts' : f.s === 'actives' ? 'En cours et validées' : (STAT[f.s] || [f.s])[0]]); if (f.d1) L.push(['d1', 'Du ' + C.fr(f.d1)]); if (f.d2) L.push(['d2', 'Au ' + C.fr(f.d2)]);
    return `<div class="cg-fwrap ${st.fopen ? 'open' : ''}"><div class="cg-fhead"><button class="btn sec s cg-fbtn" data-cgfo="1" aria-expanded="${st.fopen ? 'true' : 'false'}">⚙ Filtres${L.length ? ' (' + L.length + ')' : ''} ${st.fopen ? '▴' : '▾'}</button>${L.map(([k, v]) => `<button class="cg-fchip" data-cgfx="${A}:${k}" title="Retirer ce filtre">${esc(v)} <b>×</b></button>`).join('')}</div>`;
  }
  const fOk = (f, d) => (!f.p || d.pid === f.p) && (!f.t || teamOf(d.pid)?.id === f.t) && (!f.ty || d.type === f.ty) && (!f.s || (f.s === 'actives' ? ACTIVE.includes(d.st) : d.st === f.s)) && (!f.d1 || d.au >= f.d1) && (!f.d2 || d.du <= f.d2);
  function vVal() {
    const f = st.fv, todo = D.dem.filter(d => toAct(d) && fOk(f, d)).sort((a, b) => a.du.localeCompare(b.du)), scope = d => canValFor(d.pid) || isChef(d.pid) || canAll();
    const recent = D.dem.filter(d => scope(d) && !toAct(d) && fOk(f, d)).sort((a, b) => b.du.localeCompare(a.du)).slice(0, 60);
    return `${fBar(f)}<section class="cg-sec"><h3>À traiter (${todo.length})</h3><p class="mut cg-small">Vous validez les congés des personnes dont vous êtes dans la ligne hiérarchique (organigramme) ou valideur coché dans leur fiche. Clic droit (appui long) sur une carte : anneau d'actions.</p><div class="cg-grid">${todo.map(d => demCard(d, { full: true })).join('') || '<p class="mut">Rien à traiter.</p>'}</div></section>
      <section class="cg-sec"><h3>Suivi (${recent.length})</h3><div class="cg-grid">${recent.map(d => demCard(d)).join('') || '<p class="mut">Aucune.</p>'}</div></section>`;
  }
  /* calendrier groupé par équipe, sélection comme dans le planning, anneau */
  function calModel() {
    const [y, mo] = st.m.split('-').map(Number), n = new Date(y, mo, 0).getDate(), L = [...Array(n)].map((_, k) => `${st.m}-${String(k + 1).padStart(2, '0')}`);
    const T = TEAMSL().filter(t => !st.team || t.id === st.team), act = pers().filter(p => (p.plan !== false || p.id === me()?.id) && inScope('cal', p.id)), used = new Set(), groups = [];
    T.forEach(t => { const M = act.filter(p => (t.membres || []).includes(p.id) && !used.has(p.id)); M.forEach(p => used.add(p.id)); if (M.length) groups.push({ t, M }); });
    if (!st.team) { const rest = act.filter(p => !used.has(p.id)); if (rest.length) groups.push({ t: { id: '', nom: 'Sans équipe' }, M: rest }); }
    return { y, mo, L, groups, order: groups.flatMap(g => g.M.map(p => p.id)) };
  }
  function vCal() {
    const M = calModel(), today = C.iso(C.TODAY); st.cal = M;
    const cell = (p, d) => { const dm = D.dem.find(x => x.pid === p.id && ACTIVE.includes(x.st) && x.du <= d && x.au >= d), i = dayInfo(p.id, d), key = p.id + '|' + d, sel = st.sel.has(key) ? ' sel' : '', base = `data-cp="${esc(p.id)}" data-cd="${d}"`, cls = `${i.fer ? ' fer' : i.we ? ' we' : ''}${d === today ? ' td' : ''}${sel}`;
      if (dm && dm.hd) { const t = typ(dm.type); return `<td class="cg-c on hrs ${PEND.includes(dm.st) ? 'pend' : ''}${cls}" style="--c:${esc(t.col)}" ${base} data-dem="${esc(dm.id)}" title="${esc(p.aff)} · ${esc(t.lib)} ${esc(dm.hd)}–${esc(dm.hf)} · ${STAT[dm.st][0]}">${esc(t.code)}<sup>⏱</sup></td>`; }
      if (dm && !i.w && !(i.abs && i.abs.code === dm.type)) return `<td class="cg-c skip${cls}" ${base} title="${esc(p.aff)} · ${esc(typ(dm.type).lib)} (jour non décompté)"></td>`;
      if (dm) { const t = typ(dm.type), rp = (dm.rep || []).some(r => r.d === d && r.st !== 'accepte'); return `<td class="cg-c on ${PEND.includes(dm.st) ? 'pend' : ''}${!dm.cok ? ' nok' : ''}${cls}" style="--c:${esc(t.col)}" ${base} data-dem="${esc(dm.id)}" title="${esc(p.aff)} · ${esc(t.lib)} · ${STAT[dm.st][0]}${!dm.cok ? ' · pas encore confirmée par la personne' : ''}${rp ? ' · remplaçant non confirmé' : ''}">${esc(t.code)}${PEND.includes(dm.st) ? '?' : ''}${!dm.cok ? '<sup>👤</sup>' : ''}${rp ? '<sup>⇄</sup>' : ''}</td>`; }
      if (i.abs) return `<td class="cg-c on plg${cls}" style="--c:${esc(i.abs.col)}" ${base} title="${esc(p.aff)} · ${esc(i.abs.lib)} (planning)">${esc(i.abs.code)}</td>`;
      return `<td class="cg-c${cls}" ${base}>${i.c && ['M', 'S', 'SA', 'N'].includes(i.c.code) ? `<span class="cg-sh">${esc(i.c.code)}</span>` : ''}</td>`; };
    const head = `<tr><th class="cg-n">Personne</th>${M.L.map(d => { const x = new Date(d + 'T00:00'), k = x.getDay(); return `<th class="${k === 0 || k === 6 ? 'we' : ''}${window.PRS && PRS.ferie(d) ? ' fer' : ''}${d === today ? ' td' : ''}" title="${esc(window.PRS && PRS.ferie(d) || '')}"><span>${DN[k].slice(0, 2)}</span>${x.getDate()}</th>`; }).join('')}</tr>`;
    const foot = g => { if (!g.t.id) return ''; const min = +cfg().minPres[g.t.id] || 0; return `<tr class="cg-tot"><th class="cg-n">Présents${min ? ` <span class="mut">(min ${min})</span>` : ''}</th>${M.L.map(d => { const ids = g.M.map(p => p.id), pres = ids.filter(id => { const i = dayInfo(id, d); return i.w && !D.dem.some(x => x.pid === id && !x.hd && ACTIVE.includes(x.st) && x.du <= d && x.au >= d); }).length, wk = ids.some(id => dayInfo(id, d).w || dayInfo(id, d).abs); return `<td class="${wk && min && pres < min ? 'over' : ''}" title="${pres} présent(s)${min ? ' / minimum ' + min : ''}">${wk ? pres : ''}</td>`; }).join('')}</tr>`; };
    return `<div class="cg-tb"><button class="btn sec" data-cgm="-1" aria-label="Mois précédent">←</button><b class="cg-month">${new Date(M.y, M.mo - 1, 1).toLocaleDateString('fr-BE', { month: 'long', year: 'numeric' })}</b><button class="btn sec" data-cgm="1" aria-label="Mois suivant">→</button><button class="btn sec" data-cgm="0">Aujourd'hui</button>
        <select id="cg_team" class="cg-sel"><option value="">Toutes les équipes</option>${TEAMSL().map(t => `<option value="${esc(t.id)}" ${st.team === t.id ? 'selected' : ''}>${esc(t.nom)}</option>`).join('')}</select>
        <button class="btn sec ${st.multi ? 'on' : ''}" data-cgmulti aria-pressed="${st.multi}" title="Tablette : ajouter / retirer des cases (comme Ctrl + clic)">⊕ Multi</button>${st.sel.size ? `<button class="btn sec" data-cgclr>Désélectionner (${st.sel.size})</button><button class="btn" data-cgring>◎ Anneau</button>` : ''}</div>
      <div class="cg-leg"><span><i class="pend"></i>En attente (« ? »)</span><span><i class="val"></i>Validée</span><span>👤 à confirmer par la personne</span><span>⇄ remplaçant non confirmé</span><span>⏱ quelques heures</span><span><b class="cg-sh">M</b> poste du planning</span><span class="mut">Clic, glisser, Ctrl + clic · clic droit / appui long : anneau</span></div>
      ${M.groups.map(g => `<section class="cg-team"><div class="cg-th"><span class="sw" style="background:${esc(g.t.couleur || g.t.col || '#94a3b8')}"></span><b>${esc(g.t.nom)}</b><span class="mut">${g.M.length} personne(s)${g.t.id && cfg().minPres[g.t.id] ? ` · minimum ${cfg().minPres[g.t.id]} présent(s)` : ''}</span></div>
        <div class="scroll cg-calsc"><table class="cg-cal">${head}<tbody>${g.M.map(p => `<tr><th class="cg-n"><span class="sw" style="background:${C.COL[p.aff] || p.col || '#ddd'}"></span>${esc(p.aff)}</th>${M.L.map(d => cell(p, d)).join('')}</tr>`).join('')}${foot(g)}</tbody></table></div></section>`).join('') || '<p class="mut">Personne.</p>'}`;
  }
  function vTous() {
    const f = st.f, T = TEAMSL();
    let L = D.dem.slice().filter(d => (!f.p || d.pid === f.p) && (!f.t || (teamOf(d.pid)?.id === f.t)) && (!f.ty || d.type === f.ty) && (f.s === 'toutes' || (f.s === 'actives' ? ACTIVE.includes(d.st) : d.st === f.s)) && (!f.d1 || d.au >= f.d1) && (!f.d2 || d.du <= f.d2)).sort((a, b) => b.du.localeCompare(a.du));
    return fHead(f, 'cgf') + `<div class="cg-filters"><select data-cgf="p" class="cg-sel"><option value="">Toutes les personnes</option>${pers().map(p => `<option value="${esc(p.id)}" ${f.p === p.id ? 'selected' : ''}>${esc(p.aff)}</option>`).join('')}</select>
      <select data-cgf="t" class="cg-sel"><option value="">Toutes les équipes</option>${T.map(t => `<option value="${esc(t.id)}" ${f.t === t.id ? 'selected' : ''}>${esc(t.nom)}</option>`).join('')}</select>
      <select data-cgf="ty" class="cg-sel"><option value="">Tous les types</option>${types(true).map(t => `<option value="${esc(t.code)}" ${f.ty === t.code ? 'selected' : ''}>${esc(t.code)} · ${esc(t.lib)}</option>`).join('')}</select>
      <select data-cgf="s" class="cg-sel"><option value="actives" ${f.s === 'actives' ? 'selected' : ''}>En cours et validées</option><option value="toutes" ${f.s === 'toutes' ? 'selected' : ''}>Tous les statuts</option>${Object.entries(STAT).map(([k, v]) => `<option value="${k}" ${f.s === k ? 'selected' : ''}>${v[0]}</option>`).join('')}</select>
      <label class="cg-dl"><span>Du</span><input type="date" data-cgf="d1" value="${esc(f.d1)}" aria-label="Du"${f.d1 ? '' : ' class="vide"'}></label><label class="cg-dl"><span>Au</span><input type="date" data-cgf="d2" value="${esc(f.d2)}" aria-label="Au"${f.d2 ? '' : ' class="vide"'}></label><button class="btn sec" data-cgx="1">⬇ Export Excel</button></div></div>
      <div class="scroll cg-frame"><table class="atab cg-tab"><thead><tr><th>Personne</th><th>Équipe</th><th>Type</th><th>Du</th><th>Au</th><th>Quantité</th><th>Statut</th><th>Étapes</th></tr></thead><tbody>${L.map(d => `<tr data-cgo="${esc(d.id)}" class="cg-tr"><td><b>${esc(nm(d.pid))}</b></td><td>${esc(teamOf(d.pid)?.nom || '—')}</td><td><span class="cg-code" style="background:${esc(typ(d.type).col)}">${esc(d.type)}</span></td><td>${C.fr(d.du)}</td><td>${C.fr(d.au)}</td><td>${uLbl(d.q, d.u)}</td><td>${chip(d.st)}</td><td>${steps(d)}</td></tr>`).join('') || '<tr><td colspan="8" class="mut">Aucune demande.</td></tr>'}</tbody></table></div><p class="mut cg-small">${L.length} demande(s).</p>`;
  }
  function vSol() {
    const T = types().filter(t => t.solde), an = st.an, ed = canSol(), q = (st.sq || '').toLowerCase();
    let people = pers().filter(p => (p.plan !== false || p.id === me()?.id) && inScope('sol', p.id) && (!q || p.aff.toLowerCase().includes(q)));
    if (st.steam) { const tm = TEAMSL().find(t => t.id === st.steam); people = people.filter(p => tm && (tm.membres || []).includes(p.id)); }
    return `<div class="cg-tb"><label class="mut" for="cg_an">Année</label><select id="cg_an" class="cg-sel">${[an - 1, an, an + 1].map(y => `<option ${y === an ? 'selected' : ''}>${y}</option>`).join('')}</select>
      <input id="cg_sq" class="cg-sel" placeholder="Rechercher une personne" value="${esc(st.sq || '')}" aria-label="Rechercher"><select id="cg_steam" class="cg-sel"><option value="">Toutes les équipes</option>${TEAMSL().map(t => `<option value="${esc(t.id)}" ${st.steam === t.id ? 'selected' : ''}>${esc(t.nom)}</option>`).join('')}</select>
      ${ed ? `<button class="btn sec" data-cgcopy="1">Copier les droits de ${an - 1}</button><button class="btn sec" data-cgrep="1">Reporter les soldes de ${an - 1}</button>` : ''}<span class="sp"></span><button class="btn sec" data-cgx="1">⬇ Export Excel</button></div>
      <div class="cg-sec">${LEG}</div>
      ${!T.length ? '<p class="mut">Aucun type de congé avec solde : cochez « Solde » dans Réglages.</p>' : `<div class="cg-pgrid">${people.map(p => `<section class="cg-pcard"><div class="cg-ch"><span class="sw" style="background:${C.COL[p.aff] || p.col || '#ddd'}"></span><b style="font-size:15px">${esc(p.aff)}</b>${teamOf(p.id) ? `<span class="cg-tm">${esc(teamOf(p.id).nom)}</span>` : ''}</div>
        <table class="cg-ptab"><thead><tr><th>Type</th><th>Droit</th><th>Report</th><th>Ajust.</th><th>Pris</th><th>Attente</th><th>Dispo</th></tr></thead><tbody>${T.map(t => { const s2 = solde(p.id, t.code, an); return `<tr><td><span class="cg-code" style="background:${esc(t.col)}">${esc(t.code)}</span><span class="mut cg-small"> ${t.u === 'h' ? 'h' : 'j'}</span></td>
          ${['droit', 'report', 'aj'].map(f => `<td><input class="cg-in sm" inputmode="decimal" data-cgs="${esc(p.id)}|${esc(t.code)}|${f}" value="${s2.s ? num(s2.s[f]) : ''}" placeholder="0" ${ed ? '' : 'disabled'} aria-label="${f} ${esc(p.aff)} ${esc(t.code)}"></td>`).join('')}
          <td class="num">${num(s2.pris)}</td><td class="num">${num(s2.att)}</td><td class="num ${s2.dispo < 0 ? 'bad' : ''}"><b>${num(s2.dispo)}</b></td></tr><tr class="cg-brow"><td colspan="7">${sbar(s2)}</td></tr>`; }).join('')}</tbody></table></section>`).join('') || '<p class="mut">Personne.</p>'}</div>`}`;
  }
  function vReg() { const html = vReg0(); return canReg() ? html : `<div class="alert w">Lecture seule : vous pouvez voir les réglages mais pas les modifier.</div><fieldset disabled style="border:0;padding:0;margin:0">${html}</fieldset>`; }
  function vReg0() {
    const c = cfg(), T = types(true), TM = TEAMSL(), H2 = window.PRS ? PRS.codes().filter(x => x.type !== 'absence') : [], HH = window.PRS ? PRS.codes().filter(x => x.type === 'horaire') : [], ro = !canReg();
    return `<section class="cg-sec"><div class="cg-ch"><h3 style="margin:0">Types de congé</h3><span class="sp"></span><button class="btn sec" data-cgnt="1">+ Nouveau type</button></div><p class="mut cg-small">Les types sont les codes d'absence des prestations. « Validation » décochée = simple déclaration (ex. maladie).</p>
      <div class="scroll cg-frame"><table class="atab cg-tab cg-reg"><thead><tr><th></th><th>Type</th><th>Actif</th><th>Solde</th><th>Décompte</th><th>Validation</th><th>Prévenance (j)</th><th>Si solde dépassé</th><th>Certificat</th></tr></thead><tbody>${T.map(t => `<tr><td><button class="btn sec s" data-cgte="${esc(t.code)}" aria-label="Modifier ${esc(t.lib)}">✎ Modifier</button></td><td><span class="cg-code" style="background:${esc(t.col)}">${esc(t.code)}</span> ${esc(t.lib)}</td>
        <td class="ctr"><input type="checkbox" data-cgr="${esc(t.code)}|actif" ${t.actif ? 'checked' : ''} aria-label="Actif"></td><td class="ctr"><input type="checkbox" data-cgr="${esc(t.code)}|solde" ${t.solde ? 'checked' : ''} aria-label="Solde"></td>
        <td><select class="cg-sel" data-cgr="${esc(t.code)}|u"><option value="j" ${t.u === 'j' ? 'selected' : ''}>jours</option><option value="h" ${t.u === 'h' ? 'selected' : ''}>heures</option></select></td>
        <td class="ctr"><input type="checkbox" data-cgr="${esc(t.code)}|valid" ${t.valid ? 'checked' : ''} aria-label="Validation"></td><td><input class="cg-in" inputmode="numeric" data-cgr="${esc(t.code)}|preavis" value="${t.preavis || 0}"></td>
        <td><select class="cg-sel" data-cgr="${esc(t.code)}|dep"><option value="alerte" ${t.dep !== 'bloque' ? 'selected' : ''}>alerter</option><option value="bloque" ${t.dep === 'bloque' ? 'selected' : ''}>bloquer</option></select></td>
        <td class="ctr"><input type="checkbox" data-cgr="${esc(t.code)}|certif" ${t.certif ? 'checked' : ''} aria-label="Certificat"></td></tr>`).join('')}</tbody></table></div>
      <div class="prs-fg" style="margin-top:12px"><div class="field"><label for="cg_hj">Heures d'un jour sans horaire encodé</label><input id="cg_hj" inputmode="decimal" value="${num(c.hJour)}"></div></div></section>
      <section class="cg-sec"><h3>Postes qui demandent un remplaçant confirmé</h3><p class="mut cg-small">Si la personne a l'un de ces codes un jour de congé, elle choisit un remplaçant qui doit accepter. À la validation, le remplaçant prend le poste.</p>
        <div class="cg-pills">${H2.map(x => `<label><input type="checkbox" data-cgrp="${esc(x.code)}" ${c.remplace.includes(x.code) ? 'checked' : ''}><span>${esc(x.code)} · ${esc(x.lib)}</span></label>`).join('')}</div></section>
      <section class="cg-sec"><h3>Par équipe</h3><p class="mut cg-small">Circuit : 1 niveau = un valideur décide ; 2 niveaux = le responsable ou l'adjoint de l'équipe donne d'abord son avis. Minimum de présents : alerte « trop d'absents » en dessous. La validation suit la ligne hiérarchique de l'organigramme (N+1, N+2…) ; des valideurs en plus se cochent dans la fiche de la personne (Paramètres › Personnes).</p>
      <div class="scroll cg-frame"><table class="atab cg-tab"><thead><tr><th>Équipe</th><th>Horaire par défaut</th><th>Jours</th><th>Circuit</th><th>Minimum de présents</th><th>Maximum d'absents</th></tr></thead><tbody>
        <tr><td><i>Par défaut</i></td><td></td><td></td><td><select id="cg_defc" class="cg-sel"><option value="1" ${+c.defCircuit !== 2 ? 'selected' : ''}>1 niveau</option><option value="2" ${+c.defCircuit === 2 ? 'selected' : ''}>2 niveaux</option></select></td><td></td><td></td></tr>
        ${TM.map(t => { const dh = (c.defHor || {})[t.id] || { code: '', jours: [1, 2, 3, 4, 5] }; return `<tr><td><span class="sw" style="background:${esc(t.couleur || t.col || '#ddd')}"></span>${esc(t.nom)} <span class="mut">(${(t.membres || []).length})</span></td>
          <td><select class="cg-sel" data-cgdh="${esc(t.id)}"><option value="">— aucun —</option>${HH.map(h => `<option value="${esc(h.code)}" ${dh.code === h.code ? 'selected' : ''}>${esc(h.code)} · ${esc(h.lib)}${h.deb ? ' ' + esc(h.deb) + '–' + esc(h.fin) : ''}</option>`).join('')}</select></td>
          <td><div class="cg-days">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((l, i) => { const k = (i + 1) % 7; return `<label title="${['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'][i]}"><input type="checkbox" data-cgdj="${esc(t.id)}|${k}" ${dh.jours.includes(k) ? 'checked' : ''}><span>${l}</span></label>`; }).join('')}</div></td>
          <td><select class="cg-sel" data-cgc="${esc(t.id)}"><option value="">comme par défaut</option><option value="1" ${+c.circuits[t.id] === 1 ? 'selected' : ''}>1 niveau</option><option value="2" ${+c.circuits[t.id] === 2 ? 'selected' : ''}>2 niveaux</option></select></td>
          <td><input class="cg-in" inputmode="numeric" data-cgmin="${esc(t.id)}" value="${c.minPres[t.id] || ''}" placeholder="0"></td><td><input class="cg-in" inputmode="numeric" data-cgmax="${esc(t.id)}" value="${c.maxAbs[t.id] || ''}" placeholder="0"></td></tr>`; }).join('')}</tbody></table></div><p class="mut cg-small">Horaire par défaut : utilisé les jours cochés quand rien n'est encodé dans le planning (affiché en pâle dans Planning). On ne peut prendre congé que les jours où la personne a un horaire (planning, sinon horaire par défaut).</p></section>
      <section class="cg-sec"><h3>Périodes bloquées</h3><p class="mut cg-small">Pas de nouvelle demande sur ces dates (ex. arrêt technique). Un valideur peut passer outre, avec un avertissement.</p>
        ${c.bloques.map((b, i) => `<div class="cg-line"><b style="min-width:220px">${C.fr(b.du)} → ${C.fr(b.au)}</b><span class="cg-main">${esc(b.lib)}</span><button class="btn sec s" data-cgbd="${i}" aria-label="Supprimer">×</button></div>`).join('') || '<p class="mut">Aucune.</p>'}
        <div class="prs-fg"><div class="field"><label for="cg_b1">Du</label><input type="date" id="cg_b1"></div><div class="field"><label for="cg_b2">Au</label><input type="date" id="cg_b2"></div><div class="field"><label for="cg_bl">Motif</label><input id="cg_bl" placeholder="Arrêt technique"></div><button class="btn sec" data-cgba="1">+ Ajouter</button></div></section>`;
  }

  /* ---------- formulaire de demande (cadres : qui / quand / décompte / remplaçants / prévu / alertes) ---------- */
  function form(o0, forOther, pre) {
    const m = me(); if (!m) return;
    const T = types(), o = o0 ? { ...o0 } : { id: null, pid: forOther ? '' : m.id, type: (T.find(t => t.code === 'CO') || T[0] || {}).code, du: add(C.iso(C.TODAY), 14), au: add(C.iso(C.TODAY), 14), dd: false, df: false, com: '', cok: false, hd: '', hf: '', ...(pre || {}) };
    o.mode = o.hd ? 'h' : 'j'; o.repSel = {}; (o0?.rep || []).forEach(r => { if (r.pid) o.repSel[r.d + '|' + r.code] = r.pid; });
    const people = pers().filter(p => (p.plan !== false || p.id === m.id) && canEncFor(p.id));
    const sec = (n, title, inner, cls = '') => `<section class="cg-fs ${cls}"><h3><span class="cg-n2">${n}</span>${title}</h3>${inner}</section>`;
    const body = () => { const t = typ(o.type), H = o.mode === 'h'; if (H) o.au = o.du; else { o.hd = ''; o.hf = ''; }
      o.needs = o.pid && !H ? needs(o.pid, o.du, o.au >= o.du ? o.au : o.du) : []; const k = o.pid ? checks(o, o0) : null, an = +String(o.du).slice(0, 4), s = o.pid && t.solde ? solde(o.pid, o.type, an) : null, other = o.pid && o.pid !== m.id;
      const iH = o.pid && H ? dayInfo(o.pid, o.du) : null, dur = H && toMin(o.hd) != null && toMin(o.hf) != null ? toMin(o.hf) - toMin(o.hd) : null;
      let n = 1;
      return sec(n++, 'Qui et quoi', `<div class="prs-fg">${forOther || other ? `<div class="field"><label for="cf_p">Personne</label><select id="cf_p"><option value="">— choisir —</option>${people.map(p => `<option value="${esc(p.id)}" ${p.id === o.pid ? 'selected' : ''}>${esc(p.aff)}</option>`).join('')}</select></div>` : ''}
          <div class="field"><label for="cf_t">Type de congé</label><select id="cf_t">${T.map(x => `<option value="${esc(x.code)}" ${x.code === o.type ? 'selected' : ''}>${esc(x.code)} · ${esc(x.lib)}${x.valid ? '' : ' (déclaration)'}</option>`).join('')}</select></div>
          <div class="field" style="grid-column:1/-1"><label for="cf_c">Commentaire</label><input id="cf_c" value="${esc(o.com)}" placeholder="${t.certif ? 'Certificat remis le…' : 'Motif…'}"></div></div>
          ${other ? `<label class="rck cg-acc"><input type="checkbox" id="cf_cok" ${o.cok ? 'checked' : ''}><span>Accord de <b>${esc(nm(o.pid))}</b> déjà obtenu (sinon il ou elle devra confirmer)</span></label>` : ''}`)
        + sec(n++, 'Quand', `<div class="cg-seg" role="radiogroup" aria-label="Durée"><button type="button" data-mode="j" class="${!H ? 'on' : ''}" aria-pressed="${!H}">Jour(s)</button><button type="button" data-mode="h" class="${H ? 'on' : ''}" aria-pressed="${H}">Quelques heures</button></div>
          ${!H ? `<div class="prs-fg"><div class="field"><label for="cf_du">Du</label><input type="date" id="cf_du" value="${esc(o.du)}"></div><div class="field"><label for="cf_au">Au</label><input type="date" id="cf_au" value="${esc(o.au)}"></div></div>
            <div class="cg-checks"><label class="rck"><input type="checkbox" id="cf_dd" ${o.dd ? 'checked' : ''}><span>Le premier jour : commence l'après-midi</span></label><label class="rck"><input type="checkbox" id="cf_df" ${o.df ? 'checked' : ''}><span>Le dernier jour : finit le midi</span></label></div>`
          : `<div class="prs-fg"><div class="field"><label for="cf_du">Date</label><input type="date" id="cf_du" value="${esc(o.du)}"></div><div class="field"><label for="cf_hd">De</label><input type="time" id="cf_hd" value="${esc(o.hd)}"></div><div class="field"><label for="cf_hf">À</label><input type="time" id="cf_hf" value="${esc(o.hf)}"></div><div class="field"><label for="cf_dur">ou durée</label><input id="cf_dur" placeholder="2h43" value="${dur > 0 ? Math.floor(dur / 60) + 'h' + String(dur % 60).padStart(2, '0') : ''}"></div></div>
            <p class="mut cg-small">${iH && iH.c ? `Horaire ce jour-là : <b>${esc(iH.c.code)}</b> ${esc(iH.c.deb || '')}${iH.c.fin ? '–' + esc(iH.c.fin) : ''} (${num(iH.h)} h).` : iH && iH.w ? `Pas d'horaire encodé : journée de ${num(cfg().hJour)} h.` : ''} La durée remplit « À » à partir de « De » (ou du début de l'horaire).</p>`}`)
        + (k ? sec(n++, 'Décompte et solde', `<div class="cg-calc2"><div><div class="cg-big">${uLbl(k.k.q, t.u)}<span> à décompter</span></div>
            <div class="mut cg-small">${H ? (k.k.mins > 0 ? `${durLbl(k.k.mins)} = ${num(k.k.mins / 60)} h${t.u === 'j' ? ` ÷ ${num(k.k.base || cfg().hJour)} h (horaire du jour) = ${num(k.k.q)} jour` : ''}` : 'Indiquez les heures.') : `${k.k.days.length} jour(s) travaillé(s)${k.k.days.some(x => x.f < 1) ? ' (dont demi-journée)' : ''}${k.k.fer.length ? ` · ${k.k.fer.length} férié(s) non compté(s) : ${k.k.fer.map(fd).join(', ')}` : ''}${k.k.we ? ` · ${k.k.we} jour(s) sans horaire non compté(s)` : ''}`}</div></div>
            ${s ? `<div class="cg-sol2"><div class="cg-small">Solde ${an} : <b>${uLbl(s.dispo + (o0 ? o0.q : 0), t.u)}</b> → <b class="${s.dispo + (o0 ? o0.q : 0) - k.k.q < 0 ? 'bad' : ''}">${uLbl(s.dispo + (o0 ? o0.q : 0) - k.k.q, t.u)}</b> après</div>${sbar({ ...s, att: s.att - (o0 ? o0.q : 0) + k.k.q, dispo: s.dispo + (o0 ? o0.q : 0) - k.k.q })}</div>` : '<div class="mut cg-small">Ce type n\'a pas de solde.</div>'}</div>`) : '')
        + (o.needs.length ? sec(n++, `Remplaçants (${o.needs.length} poste${o.needs.length > 1 ? 's' : ''})`, `<p class="mut cg-small">Chaque remplaçant recevra une demande à accepter. Collègues proposés : libres ce jour-là, du moins chargé au plus chargé.</p>
            ${o.needs.map(n2 => { const c = PRS.code(n2.code), key = n2.d + '|' + n2.code, cur = o0?.rep?.find(r => r.d === n2.d && r.code === n2.code); return `<div class="cg-line"><span class="cg-code" style="background:${esc(c?.col || '#eee')}">${esc(n2.code)}</span><b style="min-width:110px">${fd(n2.d)}</b><select data-cfr="${esc(key)}" class="cg-main cg-sel"><option value="">— choisir un remplaçant —</option>${candidats(o.pid, n2.d, n2.code).map(x => `<option value="${esc(x.id)}" ${o.repSel[key] === x.id ? 'selected' : ''}>${esc(x.x)}${x.c ? ' · ' + esc(x.c.code) : ' · libre'}${x.load ? ' · ' + num(x.load) + ' h prévues' : ''}</option>`).join('')}</select>${cur ? `<span class="cg-al ${cur.st === 'accepte' ? 'ok' : cur.st === 'refuse' ? 'b' : 'w'}">${cur.st === 'accepte' ? 'accepté' : cur.st === 'refuse' ? 'refusé' : 'en attente'}</span>` : ''}</div>`; }).join('')}`) : '')
        + (k && (k.B.length || k.W.length) ? sec(n++, 'Alertes', `${k.B.map(x => `<div class="alert b">⛔ ${esc(x)}</div>`).join('')}${k.W.map(x => `<div class="alert w">⚠ ${esc(x)}</div>`).join('')}`, 'warn') : '')
        + (o.pid ? sec(n++, `Prévu pour ${esc(nm(o.pid))}${H ? ' ce jour-là' : ' sur ces dates'}`, plannedHTML(planned(o.pid, o.du, o.au >= o.du ? o.au : o.du), H ? [o.hd, o.hf] : null)) : '<p class="mut">Choisissez la personne.</p>'); };
    const read = () => { const q = s => document.getElementById(s); if (q('cf_p')) o.pid = q('cf_p').value; o.type = q('cf_t').value; o.du = q('cf_du').value; o.com = q('cf_c').value.trim(); if (q('cf_cok')) o.cok = q('cf_cok').checked;
      if (o.mode === 'j') { o.au = q('cf_au').value; o.dd = q('cf_dd').checked; o.df = q('cf_df').checked; if (o.au < o.du && o.du) o.au = o.du; }
      else { o.hd = q('cf_hd').value; o.hf = q('cf_hf').value; o.dd = o.df = false; }
      document.querySelectorAll('[data-cfr]').forEach(s => { if (s.value) o.repSel[s.dataset.cfr] = s.value; else delete o.repSel[s.dataset.cfr]; }); };
    modal(o0 ? 'Modifier la demande' : 'Nouvelle demande de congé', `<div id="cf_box" class="cg-form">${body()}</div>`, () => {
      read(); if (!o.pid) { C.toast('Choisissez la personne'); return false; } if (!canEncFor(o.pid)) { C.toast('Vous ne pouvez pas encoder pour cette personne'); return false; }
      if (o.mode === 'h') o.au = o.du; o.needs = o.mode === 'h' ? [] : needs(o.pid, o.du, o.au); const k = checks(o, o0); if (k.B.length) { C.toast(k.B[0]); return false; }
      const t = typ(o.type); let d = o0 ? D.dem.find(x => x.id === o0.id) : null;
      if (o.mode === 'h' && !D.v3) { C.toast('Exécutez d\'abord le script SQL 24 pour les congés par heures'); return false; }
      if (!d) { d = { id: uuid(), pid: o.pid, by: m.id, hist: [], avant: {}, at: new Date().toISOString(), rep: [] }; D.dem.push(d); }
      const prevRep = d.rep || [];
      d.rep = o.needs.map(n => { const pid = o.repSel[n.d + '|' + n.code] || '', old = prevRep.find(r => r.d === n.d && r.code === n.code && r.pid === pid); return old ? old : { d: n.d, code: n.code, pid, st: pid ? (pid === m.id ? 'accepte' : 'attente') : 'attente', at: '' }; });
      Object.assign(d, { type: o.type, du: o.du, au: o.au, dd: o.dd, df: o.df, hd: o.mode === 'h' ? o.hd : '', hf: o.mode === 'h' ? o.hf : '', com: o.com, q: k.k.q, u: t.u, st: t.valid ? 'demandee' : 'declaree', cok: o.pid === m.id ? true : !!o.cok });
      H(d, (o0 ? 'modifiée' : t.valid ? 'demandée' : 'déclarée') + (o.pid !== m.id ? ` par ${m.aff} pour ${nm(o.pid)}${d.cok ? ' (accord du concerné obtenu)' : ' (à confirmer par le concerné)'}` : ''), o.com);
      C.log('Congés', `${o0 ? 'demande modifiée' : t.valid ? 'demande' : 'déclaration'} · ${nm(d.pid)} · ${t.code} · ${when(d)} · ${uLbl(d.q, d.u)}${d.rep.length ? ' · ' + d.rep.length + ' remplacement(s) demandé(s)' : ''}`);
      C.toast(t.valid ? 'Demande envoyée' : 'Déclaration enregistrée'); C.changed(); rer();
    }, o0 ? 'Enregistrer' : typ(o.type).valid ? 'Envoyer la demande' : 'Déclarer', true);
    const box = document.getElementById('cf_box');
    box.addEventListener('change', ev => { read();
      if (ev.target.id === 'cf_dur') { const v = String(ev.target.value).trim().replace(',', '.'), mm = /^(\d+)\s*[h:]\s*(\d{1,2})?$/.exec(v) || /^(\d+(?:\.\d+)?)$/.exec(v); if (mm) { const mins = mm[2] !== undefined || /[h:]/.test(v) ? +mm[1] * 60 + +(mm[2] || 0) : Math.round(parseFloat(mm[1]) * 60); const i = dayInfo(o.pid, o.du); if (!o.hd) o.hd = i.c && i.c.deb ? i.c.deb : '08:00'; const a = toMin(o.hd); o.hf = fmtMin(Math.min(a + mins, 23 * 60 + 59)); } }
      box.innerHTML = body(); });
    box.addEventListener('click', ev => { const b = ev.target.closest('[data-mode]'); if (!b) return; read(); o.mode = b.dataset.mode; if (o.mode === 'h' && !o.hd && o.pid) { const i = dayInfo(o.pid, o.du); o.hd = i.c && i.c.deb ? i.c.deb : '08:00'; o.hf = fmtMin(toMin(o.hd) + 120); } box.innerHTML = body(); });
  }

  /* ---------- traiter une demande ---------- */
  function decide(id, refuseFirst) {
    const d = D.dem.find(x => x.id === id); if (!d) return; const a = toAct(d); if (!a) return detail(id);
    const Hm = !!d.hd, t = typ(d.type), name = nm(d.pid), final = a === 'valider' || a === 'prendre', L = planned(d.pid, d.du, d.au).map(x => Hm ? { ...x, extras: [], dz: [], ints: x.ints.filter(i => { const t0 = toMin(i.cin); return t0 != null && t0 >= toMin(d.hd) && t0 < toMin(d.hf); }) } : x), k = checks({ ...d, needs: [], repSel: null }, d), s = t.solde ? solde(d.pid, d.type, +d.du.slice(0, 4)) : null;
    const others = d2 => candidats(d.pid, d2, '');
    const ints = L.flatMap(x => x.ints.map(i => ({ i, d: x.d })));
    const repOf = (d2, code) => (d.rep || []).find(r => r.d === d2 && r.code === code);
    const gardes = L.flatMap(x => x.extras.map(c => ({ d: x.d, c })));
    const dz = L.flatMap(x => x.dz.map(k2 => ({ d: x.d, k: k2, r: (window.RND && RND.formsInfo ? RND.formsInfo() : []).find(f => f.k === k2) })));
    const mains = (d.rep || []).filter(r => PRS.code(r.code)?.type === 'horaire');
    const opt = (d2, sel) => others(d2).map(o => `<option value="to:${esc(o.x)}" ${sel === o.x ? 'selected' : ''}>${esc(o.x)}${o.c ? ' · ' + esc(o.c.code) : ''} · ${num(o.load)} h prévues</option>`).join('');
    const repWarn = (d.rep || []).filter(r => r.st !== 'accepte');
    const body = `<div class="cg-dec">${demCard(d, { actions: false })}
      ${s ? `<div class="cg-frame cg-pad"><b>Solde ${d.du.slice(0, 4)}</b> : ${uLbl(s.dispo + d.q, t.u)} avant → <b>${uLbl(s.dispo, t.u)}</b> après cette demande ${sbar(s)}</div>` : ''}
      ${k.B.filter(x => !/Remplaçant/.test(x)).concat(k.W).map(x => `<div class="alert w">⚠ ${esc(x)}</div>`).join('')}
      ${repWarn.length && final ? `<div class="alert w">⇄ ${repWarn.length} remplacement(s) pas encore accepté(s). En validant, vous passez outre : choisissez le remplaçant ci-dessous.</div>` : ''}
      ${final && mains.length ? `<h3>Postes repris</h3><div class="scroll"><table class="atab cg-tab"><tbody>${mains.map((r, n) => `<tr><td>${fd(r.d)}</td><td><span class="cg-code" style="background:${esc(PRS.code(r.code)?.col || '#eee')}">${esc(r.code)}</span></td><td><select data-cgm2="${n}" class="cg-sel"><option value="">Personne (à régler dans le planning)</option>${candidats(d.pid, r.d, r.code).map(o => `<option value="${esc(o.id)}" ${r.pid === o.id ? 'selected' : ''}>${esc(o.x)}${o.c ? ' · ' + esc(o.c.code) : ' · libre'}</option>`).join('')}${r.pid && !candidats(d.pid, r.d, r.code).some(o => o.id === r.pid) ? `<option value="${esc(r.pid)}" selected>${esc(nm(r.pid))}</option>` : ''}</select></td><td>${r.pid ? `<span class="cg-al ${r.st === 'accepte' ? 'ok' : r.st === 'refuse' ? 'b' : 'w'}">${r.st === 'accepte' ? 'a accepté' : r.st === 'refuse' ? 'a refusé' : 'en attente'}</span>` : ''}</td></tr>`).join('')}</tbody></table></div><p class="mut cg-small">Le remplaçant reçoit l'horaire ce jour-là ; le sien est mémorisé et revient si le congé est annulé.</p>` : ''}
      ${final && ints.length ? `<h3>Interventions (${ints.length})</h3><div class="scroll"><table class="atab cg-tab"><tbody>${ints.map(({ i, d: d2 }, n) => { const rp = (d.rep || []).find(r => r.d === d2 && r.pid); return `<tr><td>${fd(d2)} · ${esc(i.cin || '')}</td><td>${esc(C.titleOf(i)).slice(0, 70)}</td><td><select data-cgi="${n}" class="cg-sel">${rp ? `<option value="to:${esc(nm(rp.pid))}" selected>${esc(nm(rp.pid))} (remplaçant)</option>` : ''}${opt(d2, rp ? '' : others(d2)[0]?.x)}<option value="back" ${others(d2).length || rp ? '' : 'selected'}>Renvoyer dans « À planifier »</option><option value="keep">Laisser à ${esc(name)}</option></select></td></tr>`; }).join('')}</tbody></table></div>` : ''}
      ${final && gardes.length ? `<h3>Gardes et astreintes (${gardes.length})</h3><div class="scroll"><table class="atab cg-tab"><tbody>${gardes.map((g, n) => { const rp = repOf(g.d, g.c.code); return `<tr><td>${fd(g.d)}</td><td><span class="cg-code" style="background:${esc(g.c.col)}">${esc(g.c.code)}</span> ${esc(g.c.lib)}</td><td><select data-cgg="${n}" class="cg-sel"><option value="">À remplacer plus tard</option>${(C.techs() || []).filter(x => x !== name).map(x => `<option value="${esc(x)}" ${rp && rp.pid && nm(rp.pid) === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></td><td>${rp && rp.pid ? `<span class="cg-al ${rp.st === 'accepte' ? 'ok' : 'w'}">${rp.st === 'accepte' ? 'a accepté' : 'en attente'}</span>` : ''}</td></tr>`; }).join('')}</tbody></table></div>` : ''}
      ${final && dz.length ? `<h3>Rondes désignées (${dz.length})</h3><div class="scroll"><table class="atab cg-tab"><tbody>${dz.map((r, n) => `<tr><td>${fd(r.d)}</td><td>◉ ${esc(r.r?.nom || r.k)}</td><td><select data-cgr2="${n}" class="cg-sel"><option value="">À tous ceux de l'horaire</option>${others(r.d).map(o => `<option value="${esc(o.x)}">${esc(o.x)}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div>` : ''}
      <h3>Prévu pour ${esc(name)}${Hm ? ` (${d.hd}–${d.hf})` : ''}</h3>${plannedHTML(L)}${Hm ? '<p class="mut cg-small">Congé de quelques heures : l\'horaire reste dans le planning, avec une pastille ; ses heures disponibles baissent d\'autant.</p>' : ''}
      <div class="field" style="margin-top:10px"><label for="cg_note">Commentaire (obligatoire en cas de refus)</label><input id="cg_note" placeholder="Visible par ${esc(name)}"></div>${histHTML(d)}</div>`;
    const M = document.getElementById('modal');
    M.innerHTML = `<div class="modal"><div class="sheet prs-sheet" role="dialog" aria-modal="true" aria-labelledby="cg_mt" style="max-width:980px"><h2 id="cg_mt">${{ avis: 'Avis du chef d\'équipe', valider: 'Valider la demande', prendre: 'Prendre en compte la déclaration' }[a]}</h2>${body}
      <div class="row" style="margin-top:14px;justify-content:flex-end;gap:8px;flex-wrap:wrap"><button class="btn sec" data-cgx2>Fermer</button>${a !== 'prendre' ? '<button class="btn sec" data-cgdo="refus" style="color:var(--bad)">Refuser</button>' : ''}<button class="btn" data-cgdo="${a === 'avis' ? 'avis' : 'ok'}">${a === 'avis' ? 'Avis favorable' : a === 'prendre' ? 'Encoder dans le planning' : 'Valider et mettre à jour le planning'}</button></div></div></div>`;
    if (refuseFirst) setTimeout(() => { const n = document.getElementById('cg_note'); n && n.focus(); C.toast('Indiquez le motif puis cliquez « Refuser »'); }, 60);
    M.onclick = ev => {
      if (ev.target.closest('[data-cgx2]') || ev.target.classList.contains('modal')) { M.innerHTML = ''; M.onclick = null; return; }
      const b = ev.target.closest('[data-cgdo]'); if (!b) return; const note = document.getElementById('cg_note').value.trim(), what = b.dataset.cgdo;
      if (what === 'refus') { if (!note) { C.toast('Indiquez le motif du refus'); document.getElementById('cg_note').focus(); return; } d.st = 'refusee'; H(d, a === 'avis' ? 'avis défavorable (refusée)' : 'refusée', note); C.log('Congés', `refus · ${name} · ${t.code} · ${C.fr(d.du)} → ${C.fr(d.au)} · ${note}`); C.toast('Demande refusée'); }
      else if (what === 'avis') { d.st = 'avis_ok'; H(d, 'avis favorable du chef d\'équipe', note); C.log('Congés', `avis favorable · ${name} · ${C.fr(d.du)} → ${C.fr(d.au)}`); C.toast('Avis enregistré : la demande part au valideur'); }
      else {
        const decI = ints.map((x, n) => document.querySelector(`[data-cgi="${n}"]`)?.value || 'keep'), decG = gardes.map((x, n) => document.querySelector(`[data-cgg="${n}"]`)?.value || ''), decR = dz.map((x, n) => document.querySelector(`[data-cgr2="${n}"]`)?.value || '');
        const decM = mains.map((r, n) => document.querySelector(`[data-cgm2="${n}"]`)?.value || '');
        const res = applyLeave(d, { ints, decI, gardes, decG, dz, decR, mains, decM }); d.st = 'validee'; H(d, a === 'prendre' ? 'prise en compte' : 'validée' + (repWarn.length ? ' (remplacements non confirmés : passé outre)' : ''), note);
        C.log('Congés', `validée · ${name} · ${t.code} · ${when(d)} · ${uLbl(d.q, d.u)} · ${res.n} jour(s) au planning${res.post ? ' · ' + res.post + ' poste(s) repris' : ''}${res.moved ? ' · ' + res.moved + ' intervention(s) réattribuée(s)' : ''}${res.back ? ' · ' + res.back + ' renvoyée(s) dans À planifier' : ''}`);
        C.toast(`Validée · planning mis à jour${res.post ? ` · ${res.post} poste(s) repris` : ''}`);
      }
      M.innerHTML = ''; M.onclick = null; C.changed(); rer();
    };
  }
  /* écrit l'absence dans le planning, donne les postes aux remplaçants (horaire mémorisé), reprend gardes / rondes, traite les interventions */
  function applyLeave(d, o) {
    const name = nm(d.pid), avant = {}, avRep = {}; let n = 0, moved = 0, back = 0, post = 0;
    if (window.PRS && PRS.remember) PRS.remember(o.ints.map(x => x.i));
    if (!d.hd) days(d.du, d.au).forEach(day => { const i = dayInfo(d.pid, day), r = i.r;
      if (i.w || (r && (r.ex?.codes?.length || r.ex?.rondes?.length))) { avant[day] = r ? { code: r.code || null } : null; if (i.w) { PRS.apply([{ tech: name, day }], { main: d.type }, true); n++; } } });
    o.mains.forEach((r, k) => { const pid = o.decM[k]; if (!pid) return; const to = nm(pid), cur = PRS.rowOf(to, r.d); avRep[r.d + '|' + pid] = { code: cur ? cur.code || null : null, put: r.code }; PRS.apply([{ tech: to, day: r.d }], { main: r.code }, true); post++; if (r.pid !== pid) { r.pid = pid; r.st = 'accepte'; r.at = 'par le valideur'; } });
    o.gardes.forEach((g, k) => { PRS.apply([{ tech: name, day: g.d }], { extra: g.c.code }, true); const to = o.decG[k]; if (to) { const rr = PRS.rowOf(to, g.d); if (!(rr?.ex?.codes || []).includes(g.c.code)) { PRS.apply([{ tech: to, day: g.d }], { extra: g.c.code }, true); post++; } } else (d.aRemplacer = d.aRemplacer || []).push(g.d + ' ' + g.c.code); });
    o.dz.forEach((x, k) => { PRS.apply([{ tech: name, day: x.d }], { ronde: x.k }, true); const to = o.decR[k]; if (to) PRS.apply([{ tech: to, day: x.d }], { ronde: x.k }, true); });
    o.ints.forEach(({ i }, k) => { const v = o.decI[k]; if (v === 'back') { PLAN.unplan(i); back++; } else if (v && v.startsWith('to:')) { const to = v.slice(3); if (i.t1 === name) i.t1 = to; else if (i.t2 === name) i.t2 = to; moved++; } });
    d.avant = { ...avant, _rep: avRep }; return { n, moved, back, post };
  }
  function cancel(id, silent) {
    const d = D.dem.find(x => x.id === id); if (!d) return false; const name = nm(d.pid), own = me() && d.pid === me().id;
    if (d.st === 'validee' && !canValFor(d.pid)) { C.toast('Congé déjà validé : demandez l\'annulation à votre responsable'); return false; }
    if (!silent && !confirm(`Annuler ${d.st === 'validee' ? 'ce congé validé' : 'cette demande'} (${typ(d.type).lib} du ${C.fr(d.du)} au ${C.fr(d.au)}) ?${d.st === 'validee' ? '\nLes horaires d\'avant le congé (et ceux des remplaçants) seront remis dans le planning.' : ''}`)) return false;
    let n = 0; if (d.st === 'validee' && window.PRS) { PRS.remember([]); const A = d.avant || {};
      Object.entries(A).forEach(([day, prev]) => { if (day === '_rep') return; const r = PRS.rowOf(name, day); if (r && r.code === d.type) { PRS.apply([{ tech: name, day }], prev && prev.code ? { main: prev.code } : { clear: 'main' }, true); n++; } });
      Object.entries(A._rep || {}).forEach(([key, v]) => { const [day, pid] = key.split('|'), to = nm(pid), r = PRS.rowOf(to, day); if (r && r.code === v.put) PRS.apply([{ tech: to, day }], v.code ? { main: v.code } : { clear: 'main' }, true); }); }
    d.st = 'annulee'; H(d, own ? 'annulée par la personne' : 'annulée', ''); C.log('Congés', `annulée · ${name} · ${typ(d.type).code} · ${C.fr(d.du)} → ${C.fr(d.au)}${n ? ' · ' + n + ' jour(s) remis au planning' : ''}`);
    if (!silent) { C.toast('Demande annulée'); C.changed(); rer(); } return true;
  }
  function detail(id) {
    const d = D.dem.find(x => x.id === id); if (!d) return; const own = me() && d.pid === me().id;
    const canCancel = (own && PEND.includes(d.st)) || (canValFor(d.pid) && ACTIVE.includes(d.st)) || ((isChef(d.pid) || d.by === me()?.id) && PEND.includes(d.st)), canEdit = (own || d.by === me()?.id) && d.st === 'demandee';
    modal(`${typ(d.type).lib} · ${nm(d.pid)}`, `${demCard(d, { full: true, actions: false })}${(d.aRemplacer || []).length ? `<div class="alert w">Gardes à remplacer : ${d.aRemplacer.map(esc).join(', ')}</div>` : ''}<h3>Historique</h3>${histHTML(d) || '<p class="mut">—</p>'}
      <div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap">${toAct(d) ? `<button class="btn" data-cgv2="${esc(d.id)}">Traiter</button>` : ''}${!d.cok && (own || canValFor(d.pid)) ? `<button class="btn sec" data-cgc2="${esc(d.id)}">${own ? 'Je confirme' : 'Accord du concerné obtenu'}</button>` : ''}${canEdit ? `<button class="btn sec" data-cge="${esc(d.id)}">Modifier</button>` : ''}${canCancel ? `<button class="btn sec" data-cgk="${esc(d.id)}" style="color:var(--bad)">Annuler ${d.st === 'validee' ? 'le congé' : 'la demande'}</button>` : ''}</div>`, null, '', true);
    const M = document.getElementById('modal'), prev = M.onclick; M.onclick = ev => { const e = ev.target.closest('[data-cge]'), k = ev.target.closest('[data-cgk]'), v = ev.target.closest('[data-cgv2]'), c = ev.target.closest('[data-cgc2]');
      if (e) { M.innerHTML = ''; M.onclick = null; return form(d); } if (k) { M.innerHTML = ''; M.onclick = null; return cancel(d.id); } if (v) { M.innerHTML = ''; M.onclick = null; return decide(d.id); } if (c) { M.innerHTML = ''; M.onclick = null; return confirmCok(d.id); } prev && prev(ev); };
  }
  function confirmCok(id) { const d = D.dem.find(x => x.id === id); if (!d || d.cok) return; d.cok = true; H(d, me()?.id === d.pid ? 'confirmée par la personne' : 'accord du concerné obtenu (' + (me()?.aff || '') + ')', ''); C.log('Congés', `confirmation · ${nm(d.pid)} · ${C.fr(d.du)} → ${C.fr(d.au)}`); C.toast('Confirmé'); C.changed(); rer(); }
  function modal(title, body, ok, okLab = 'Enregistrer', wide) {
    const M = document.getElementById('modal');
    M.innerHTML = `<div class="modal"><div class="sheet prs-sheet" role="dialog" aria-modal="true" aria-labelledby="cg_mt" style="max-width:${wide ? 980 : 680}px"><h2 id="cg_mt">${esc(title)}</h2>${body}<div class="row" style="margin-top:14px;justify-content:flex-end;gap:8px"><button class="btn sec" data-cgx3>${ok ? 'Annuler' : 'Fermer'}</button>${ok ? `<button class="btn" data-cgok>${esc(okLab)}</button>` : ''}</div></div></div>`;
    M.onclick = ev => { if (ev.target.closest('[data-cgx3]') || ev.target.classList.contains('modal')) { M.innerHTML = ''; M.onclick = null; return; } if (ev.target.closest('[data-cgok]')) { if (ok() === false) return; if (M.querySelector('#cg_mt')?.textContent === title) { M.innerHTML = ''; M.onclick = null; } } };
  }

  /* ---------- anneaux (calendrier, cartes à valider) ---------- */
  const CGLBL = { 'cg:val': ['Valider', '#dcfce7', 'traiter'], 'cg:ref': ['Refuser', '#fee2e2', 'avec motif'], 'cg:ann': ['Annuler', '#fee2e2', 'la demande'], 'cg:conf': ['Accord', '#dbeafe', 'du concerné'], 'cg:open': ['Ouvrir', '#e0e7ff', 'la demande'], 'cg:note': ['Note', '#f1f5f9', 'commentaire'] };
  const CGIC = { 'cg:val': '✓', 'cg:ref': '✕', 'cg:ann': '⌫', 'cg:conf': '👤', 'cg:open': '☰', 'cg:note': '✎' };
  const cgLbl = a => { if (a.startsWith('cg:new:')) { const t = typ(a.slice(7)); return { lab: t.lib, col: t.col || '#e5e7eb', sub: 'poser' }; } const x = CGLBL[a] || [a, '#eee', '']; return { lab: x[0], col: x[1], sub: x[2] }; };
  const cgIc = a => a.startsWith('cg:new:') ? a.slice(7) : CGIC[a] || '●';
  const cgAvail = withNew => [...(withNew ? types().map(t => ['cg:new:' + t.code, `Poser : ${t.code} · ${t.lib}`]) : []), ...Object.entries(CGLBL).map(([k, v]) => [k, `${v[0]} ${v[2]}`])];
  const RCAL = { nom: 'Congés › Calendrier', def: () => [{ lab: 'Poser un congé', ic: '+', col: '#fef3c7', items: types().map(t => 'cg:new:' + t.code) }, { lab: 'Décision', ic: '⚖', col: '#dcfce7', items: ['cg:val', 'cg:ref'] }, { lab: 'Demande', ic: '☰', col: '#e0e7ff', items: ['cg:open', 'cg:conf', 'cg:note'] }, { lab: 'Annuler', ic: '⌫', col: '#fee2e2', items: ['cg:ann'] }],
    avail: () => cgAvail(true), lbl: cgLbl, ic: cgIc, act: a => actCg(a, 'cal'), count: () => st.sel.size, ok: () => st.sel.size > 0, title: () => `${st.sel.size} case(s) · ${[...new Set([...st.sel].map(k => k.split('|')[0]))].length} personne(s)` };
  const RVAL = { nom: 'Congés › À valider', def: () => [{ lab: 'Décision', ic: '⚖', col: '#dcfce7', items: ['cg:val', 'cg:ref'] }, { lab: 'Demande', ic: '☰', col: '#e0e7ff', items: ['cg:open', 'cg:conf', 'cg:note'] }, { lab: 'Annuler', ic: '⌫', col: '#fee2e2', items: ['cg:ann'] }],
    avail: () => cgAvail(false), lbl: cgLbl, ic: cgIc, act: a => actCg(a, 'val'), filter: a => { const d = D.dem.find(x => x.id === st.vsel); return !d || ACTIVE.includes(d.st) || a === 'cg:open'; }, count: () => 1, ok: () => !!st.vsel, title: () => { const d = D.dem.find(x => x.id === st.vsel); return d ? nm(d.pid) + ' · ' + d.type : ''; } };
  const selDems = () => [...new Set([...st.sel].map(k => { const [pid, d] = k.split('|'); return D.dem.find(x => x.pid === pid && ACTIVE.includes(x.st) && x.du <= d && x.au >= d)?.id; }).filter(Boolean))].map(id => D.dem.find(x => x.id === id));
  function actCg(a, from) {
    const L = from === 'val' ? [D.dem.find(x => x.id === st.vsel)].filter(Boolean) : selDems();
    if (a.startsWith('cg:new:')) { const code = a.slice(7), by = {}; [...st.sel].forEach(k => { const [pid, d] = k.split('|'); (by[pid] = by[pid] || []).push(d); });
      const ids = Object.keys(by).filter(canEncFor); if (!ids.length) return C.toast('Vous ne pouvez pas encoder pour ces personnes');
      if (ids.length === 1) { const ds = by[ids[0]].sort(); return form(null, ids[0] !== me()?.id, { pid: ids[0], type: code, du: ds[0], au: ds.at(-1) }); }
      return multiNew(code, ids.map(pid => ({ pid, du: by[pid].sort()[0], au: by[pid].sort().at(-1) }))); }
    if (!L.length) return C.toast('Aucune demande sur la sélection');
    if (a === 'cg:open') return detail(L[0].id);
    if (a === 'cg:val' || a === 'cg:ref') { const d = L.find(x => toAct(x)); if (!d) return C.toast('Rien à traiter pour vous sur la sélection'); if (L.filter(x => toAct(x)).length > 1) C.toast('Plusieurs demandes : traitez-les une par une'); return decide(d.id, a === 'cg:ref'); }
    if (a === 'cg:conf') { const ok = L.filter(d => !d.cok && (d.pid === me()?.id || canValFor(d.pid) || d.by === me()?.id)); if (!ok.length) return C.toast('Rien à confirmer'); ok.forEach(d => { d.cok = true; H(d, d.pid === me()?.id ? 'confirmée par la personne' : 'accord du concerné obtenu (' + me()?.aff + ')', ''); }); C.log('Congés', `${ok.length} confirmation(s)`); C.toast(`${ok.length} demande(s) confirmée(s)`); C.changed(); return rer(); }
    if (a === 'cg:note') { modal('Note', `<div class="field"><label for="cg_nt">Note ajoutée à ${L.length} demande(s)</label><input id="cg_nt"></div>`, () => { const v = document.getElementById('cg_nt').value.trim(); if (!v) return false; L.forEach(d => { d.com = d.com ? d.com + ' · ' + v : v; H(d, 'note', v); }); C.log('Congés', `note · ${L.length} demande(s)`); C.changed(); rer(); }); setTimeout(() => document.getElementById('cg_nt')?.focus(), 50); return; }
    if (a === 'cg:ann') { if (!confirm(`Annuler ${L.length} demande(s) ?`)) return; let n = 0; L.forEach(d => { if (cancel(d.id, true)) n++; }); C.toast(`${n} demande(s) annulée(s)`); C.changed(); return rer(); }
  }
  function multiNew(code, list) {
    const t = typ(code), rows = list.map(x => ({ ...x, k: calc(x.pid, code, x.du, x.au), n: needs(x.pid, x.du, x.au) }));
    modal(`Poser ${t.lib} pour ${list.length} personnes`, `<div class="scroll cg-frame"><table class="atab cg-tab"><thead><tr><th>Personne</th><th>Du</th><th>Au</th><th>Décompte</th><th>Remplaçants</th></tr></thead><tbody>${rows.map(r => `<tr><td><b>${esc(nm(r.pid))}</b></td><td>${C.fr(r.du)}</td><td>${C.fr(r.au)}</td><td>${uLbl(r.k.q, t.u)}</td><td>${r.n.length ? r.n.length + ' à désigner' : '—'}</td></tr>`).join('')}</tbody></table></div>
      <label class="rck" style="margin-top:8px"><input type="checkbox" id="cg_mok"><span>Accord des personnes déjà obtenu</span></label><p class="mut cg-small">Les remplaçants se désignent ensuite en ouvrant chaque demande, ou à la validation.</p>`, () => {
      const ok = document.getElementById('cg_mok').checked; let n = 0;
      rows.forEach(r => { if (r.k.q <= 0) return; const d = { id: uuid(), pid: r.pid, by: me().id, hist: [], avant: {}, at: new Date().toISOString(), type: code, du: r.du, au: r.au, dd: false, df: false, com: '', q: r.k.q, u: t.u, st: t.valid ? 'demandee' : 'declaree', cok: r.pid === me().id || ok, rep: r.n.map(x => ({ d: x.d, code: x.code, pid: '', st: 'attente', at: '' })) };
        H(d, `posée depuis le calendrier par ${me().aff}` + (d.cok ? '' : ' (à confirmer par le concerné)'), ''); D.dem.push(d); n++; });
      C.log('Congés', `${n} demande(s) ${code} posée(s) depuis le calendrier`); C.toast(`${n} demande(s) créée(s)`); st.sel.clear(); C.changed(); rer();
    }, 'Créer les demandes', true);
  }

  /* ---------- sélection dans le calendrier (souris et doigt) ---------- */
  let LP = null, LTOUCH = 0;
  addEventListener('scroll', () => { if (LP && !LP.fired) { clearTimeout(LP.t); LP = null; } }, true);
  document.addEventListener('pointerdown', ev => { if (ev.pointerType === 'touch') LTOUCH = Date.now(); }, true);
  const keyOf = td => td.dataset.cp + '|' + td.dataset.cd;
  const rect = (a, b) => { const M = st.cal; if (!M) return [a]; const [pa, da] = a.split('|'), [pb, db] = b.split('|'), O = M.order, Lx = M.L, i0 = Math.min(O.indexOf(pa), O.indexOf(pb)), i1 = Math.max(O.indexOf(pa), O.indexOf(pb)), j0 = Math.min(Lx.indexOf(da), Lx.indexOf(db)), j1 = Math.max(Lx.indexOf(da), Lx.indexOf(db)), out = [];
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) out.push(O[i] + '|' + Lx[j]); return out; };
  const paintSel = () => { document.querySelectorAll('.cg-cal td[data-cp]').forEach(td => td.classList.toggle('sel', st.sel.has(keyOf(td)))); const b = document.querySelector('[data-cgclr]'); if (!!b !== st.sel.size > 0 && st.tab === 'cal') render(); else if (b) b.textContent = `Désélectionner (${st.sel.size})`; };
  const ringAt = (x, y, ck) => { if (window.PRS && PRS.openRing) PRS.openRing(x, y, null, ck); };
  document.addEventListener('pointerdown', ev => {
    if (st.tab === 'val') { const card = ev.target.closest && ev.target.closest('.cg-vcard'); if (card && ev.pointerType === 'touch') { LP = { x: ev.clientX, y: ev.clientY, t: setTimeout(() => { LP && (LP.fired = true); st.vsel = card.dataset.vid; ringAt(ev.clientX, ev.clientY, 'conges_val'); }, 650) }; } return; }
    const td = ev.target.closest && ev.target.closest('.cg-cal td[data-cp]'); if (!td || st.tab !== 'cal' || ev.button === 2) return; const k = keyOf(td);
    if (ev.pointerType === 'touch') { LP = { x: ev.clientX, y: ev.clientY, k, t: setTimeout(() => { LP && (LP.fired = true); if (!st.sel.has(k)) { st.sel = new Set([k]); paintSel(); } ringAt(ev.clientX, ev.clientY, 'conges_cal'); }, 650) }; if (!st.multi && st.sel.has(k)) st.drag = { a: k }; return; }
    if (ev.shiftKey && st.anchor) { st.sel = new Set(rect(st.anchor, k)); paintSel(); return; }
    if (ev.ctrlKey || ev.metaKey || st.multi) { st.sel.has(k) ? st.sel.delete(k) : st.sel.add(k); st.anchor = k; paintSel(); return; }
    st.sel = new Set([k]); st.anchor = k; st.drag = { a: k }; paintSel(); ev.preventDefault();
  });
  document.addEventListener('pointermove', ev => {
    if (LP && Math.hypot(ev.clientX - LP.x, ev.clientY - LP.y) > 10) { clearTimeout(LP.t); if (!st.drag) LP = null; }
    if (!st.drag) return; const el = document.elementFromPoint(ev.clientX, ev.clientY), td = el && el.closest && el.closest('.cg-cal td[data-cp]'); if (!td) return; const S = new Set(rect(st.drag.a, keyOf(td))); if (S.size !== st.sel.size || [...S].some(x => !st.sel.has(x))) { st.sel = S; paintSel(); }
  });
  document.addEventListener('pointerup', () => { if (LP) { clearTimeout(LP.t); const lp = LP; LP = null; if (!lp.fired && !st.drag && lp.k) { if (st.multi) st.sel.has(lp.k) ? st.sel.delete(lp.k) : st.sel.add(lp.k); else st.sel = new Set([lp.k]); st.anchor = lp.k; paintSel(); } } st.drag = null; });
  document.addEventListener('contextmenu', ev => {
    if (!D.ready) return; if ((ev.pointerType === 'touch' || Date.now() - LTOUCH < 1500) && ev.target.closest && ev.target.closest('.cg-cal td[data-cp],.cg-vcard')) { ev.preventDefault(); return; } /* au doigt : appui long 650 ms */
    const td = ev.target.closest && ev.target.closest('.cg-cal td[data-cp]');
    if (td && st.tab === 'cal') { ev.preventDefault(); const k = keyOf(td); if (!st.sel.has(k)) { st.sel = new Set([k]); st.anchor = k; paintSel(); } ringAt(ev.clientX, ev.clientY, 'conges_cal'); return; }
    const card = ev.target.closest && ev.target.closest('.cg-vcard'); if (card && (st.tab === 'val' || st.tab === 'mes')) { ev.preventDefault(); st.vsel = card.dataset.vid; ringAt(ev.clientX, ev.clientY, 'conges_val'); }
  });
  document.addEventListener('keydown', ev => { if (st.tab !== 'cal' || !document.querySelector('.cg-cal') || ev.target.closest('input,select,textarea') || document.querySelector('#modal .modal')) return; if (ev.key === 'Escape' && st.sel.size) { st.sel.clear(); paintSel(); } });

  /* ---------- clics et changements ---------- */
  function click(ev) {
    if (ev.target.closest('[data-cgfo]')) { st.fopen = !st.fopen; return render(); }
    if (ev.target.closest('[data-cgfx]')) { const [A, k] = ev.target.closest('[data-cgfx]').dataset.cgfx.split(':'); if (A === 'cgf') st.f[k] = k === 's' ? 'actives' : ''; else st.fv[k] = ''; return render(); }
    if (ev.target.closest('[data-cgfr]')) { st.fv = { p: '', t: '', ty: '', s: '', d1: '', d2: '' }; return render(); }
    const b = ev.target.closest('[data-cgt],[data-cgn],[data-cgv],[data-cgref],[data-cgc],[data-cgcx],[data-cgra],[data-cgrr],[data-cgm],[data-cgx],[data-cgcopy],[data-cgrep],[data-cgba],[data-cgbd],[data-cgnt],[data-cgte],[data-cgmulti],[data-cgclr],[data-cgring],tr[data-cgo],.cg-vcard,td[data-dem]'); if (!b) return;
    if (b.dataset.cgt) { st.tab = b.dataset.cgt; st.sel.clear(); return render(); }
    if (b.dataset.cgn) return form(null, b.dataset.cgn === 'autre');
    if (b.dataset.cgv) return decide(b.dataset.cgv);
    if (b.dataset.cgref) return decide(b.dataset.cgref, true);
    if (b.dataset.cgc) return confirmCok(b.dataset.cgc);
    if (b.dataset.cgcx) { const d = D.dem.find(x => x.id === b.dataset.cgcx); if (!d) return; const note = prompt('Pourquoi contestez-vous cette absence ?'); if (!note) return; d.st = 'annulee'; H(d, 'contestée par la personne', note); C.log('Congés', `contestée · ${nm(d.pid)} · ${C.fr(d.du)} → ${C.fr(d.au)} · ${note}`); C.toast('Absence contestée : la personne qui l\'a encodée est prévenue dans l\'historique'); C.changed(); return rer(); }
    if (b.dataset.cgra || b.dataset.cgrr) { const [id, i] = (b.dataset.cgra || b.dataset.cgrr).split('|'), d = D.dem.find(x => x.id === id), r = d && d.rep[+i]; if (!r) return; const ok = !!b.dataset.cgra; let note = '';
      if (!ok) { note = prompt('Motif du refus (visible par le demandeur)') || ''; if (!note) return; }
      r.st = ok ? 'accepte' : 'refuse'; r.at = new Date().toISOString().slice(0, 16).replace('T', ' '); H(d, `remplacement ${ok ? 'accepté' : 'refusé'} par ${me().aff} (${fd(r.d)} ${r.code})`, note);
      C.log('Congés', `remplacement ${ok ? 'accepté' : 'refusé'} · ${me().aff} pour ${nm(d.pid)} · ${fd(r.d)} ${r.code}`); C.toast(ok ? 'Merci : remplacement accepté' : 'Remplacement refusé'); C.changed(); return rer(); }
    if (b.dataset.cgm != null) { if (b.dataset.cgm === '0') st.m = C.iso(C.TODAY).slice(0, 7); else { const [y, m] = st.m.split('-').map(Number), x = new Date(y, m - 1 + +b.dataset.cgm, 1); st.m = x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0'); } st.sel.clear(); return render(); }
    if (b.dataset.cgmulti != null) { st.multi = !st.multi; return render(); }
    if (b.dataset.cgclr != null) { st.sel.clear(); return render(); }
    if (b.dataset.cgring != null) { const r = b.getBoundingClientRect(); return ringAt(r.left + r.width / 2, r.bottom + 160, 'conges_cal'); }
    if (b.dataset.cgx) return exportXlsx();
    if (b.dataset.cgnt) return canReg() ? newType() : C.toast('Lecture seule');
    if (b.dataset.cgte) return canReg() ? editType(b.dataset.cgte) : C.toast('Lecture seule');
    if (b.dataset.cgcopy || b.dataset.cgrep) { if (!canSol()) return; const an = st.an, rep = !!b.dataset.cgrep; if (!confirm(rep ? `Mettre en « report » ${an} le solde disponible de ${an - 1} pour chaque personne et type ?` : `Copier les droits de ${an - 1} vers ${an} (les droits déjà encodés en ${an} sont gardés) ?`)) return; let n = 0;
      pers().forEach(p => types().filter(t => t.solde).forEach(t => { const prev = D.sol.find(x => x.pid === p.id && x.an === an - 1 && x.type === t.code); if (!prev && !rep) return; let s = D.sol.find(x => x.pid === p.id && x.an === an && x.type === t.code);
        if (!s) { s = { id: uuid(), pid: p.id, an, type: t.code, droit: 0, report: 0, aj: 0, note: '' }; D.sol.push(s); }
        if (rep) { const v = Math.max(0, solde(p.id, t.code, an - 1).dispo); if (s.report !== v) { s.report = v; n++; } } else if (!s.droit && prev) { s.droit = prev.droit; n++; } }));
      C.log('Congés', `${rep ? 'report des soldes' : 'copie des droits'} ${an - 1} → ${an} · ${n} ligne(s)`); C.toast(`${n} ligne(s) mise(s) à jour`); C.changed(); return render(); }
    if ((b.dataset.cgba || b.dataset.cgbd) && !canReg()) return C.toast('Lecture seule');
    if (b.dataset.cgba) { const d1 = C.$('#cg_b1').value, d2 = C.$('#cg_b2').value, l = C.$('#cg_bl').value.trim(); if (!d1 || !d2 || d2 < d1) return C.toast('Dates incomplètes'); setCfg({ bloques: [...cfg().bloques, { du: d1, au: d2, lib: l }] }, `période bloquée ${C.fr(d1)} → ${C.fr(d2)} ${l}`); return render(); }
    if (b.dataset.cgbd) { setCfg({ bloques: cfg().bloques.filter((_, i) => i !== +b.dataset.cgbd) }, 'période bloquée retirée'); return render(); }
    if (b.matches('td[data-dem]') && st.tab === 'cal') return; /* le calendrier sélectionne ; double clic ouvre */
    const o = b.dataset.cgo || b.dataset.vid; if (o && !ev.target.closest('button,select,input')) return detail(o);
  }
  document.addEventListener('dblclick', ev => { const td = ev.target.closest && ev.target.closest('.cg-cal td[data-dem]'); if (td && st.tab === 'cal') detail(td.dataset.dem); });
  function change(ev) {
    const t = ev.target;
    if (t.id === 'cg_an') { st.an = +t.value; return render(); }
    if (t.id === 'cg_team') { st.team = t.value; st.sel.clear(); return render(); }
    if (t.id === 'cg_fs') { st.fstat = t.value; return render(); }
    if (t.dataset.cgf) { st.f[t.dataset.cgf] = t.value; return render(); }
    if (t.dataset.cgfv) { st.fv[t.dataset.cgfv] = t.value; return render(); }
    if (t.id === 'cg_sq') { st.sq = t.value; return render(); }
    if (t.id === 'cg_steam') { st.steam = t.value; return render(); }
    if (t.dataset.cgs && canSol()) { const [pid, code, f] = t.dataset.cgs.split('|'), v = +String(t.value).replace(',', '.') || 0; let s = D.sol.find(x => x.pid === pid && x.an === st.an && x.type === code);
      if (!s) { s = { id: uuid(), pid, an: st.an, type: code, droit: 0, report: 0, aj: 0, note: '' }; D.sol.push(s); } s[f] = v; C.log('Congés', `solde ${nm(pid)} ${code} ${st.an} · ${f} = ${num(v)}`); C.changed(); return render(); }
    if (!canReg()) return; const c = cfg(), P2 = { types: { ...c.types }, circuits: { ...c.circuits }, maxAbs: { ...c.maxAbs }, minPres: { ...c.minPres } };
    if (t.dataset.cgr) { const [code, f] = t.dataset.cgr.split('|'); P2.types[code] = { ...(P2.types[code] || {}), [f]: t.type === 'checkbox' ? t.checked : f === 'preavis' ? +t.value || 0 : t.value }; }
    else if (t.dataset.cgc != null) { if (t.value) P2.circuits[t.dataset.cgc] = +t.value; else delete P2.circuits[t.dataset.cgc]; }
    else if (t.dataset.cgmax != null) { const v = +t.value || 0; if (v) P2.maxAbs[t.dataset.cgmax] = v; else delete P2.maxAbs[t.dataset.cgmax]; }
    else if (t.dataset.cgmin != null) { const v = +t.value || 0; if (v) P2.minPres[t.dataset.cgmin] = v; else delete P2.minPres[t.dataset.cgmin]; }
    else if (t.dataset.cgdh != null) { const dh = { ...(c.defHor || {}) }, cur = dh[t.dataset.cgdh] || { code: '', jours: [1, 2, 3, 4, 5] }; if (t.value) dh[t.dataset.cgdh] = { ...cur, code: t.value }; else delete dh[t.dataset.cgdh]; P2.defHor = dh; }
    else if (t.dataset.cgdj != null) { const [tid, k] = t.dataset.cgdj.split('|'), dh = { ...(c.defHor || {}) }, cur = dh[tid] || { code: '', jours: [1, 2, 3, 4, 5] }, J = new Set(cur.jours); t.checked ? J.add(+k) : J.delete(+k); dh[tid] = { ...cur, jours: [...J].sort() }; P2.defHor = dh; }
    else if (t.dataset.cgrp != null) { const L = new Set(c.remplace); t.checked ? L.add(t.dataset.cgrp) : L.delete(t.dataset.cgrp); P2.remplace = [...L]; }
    else if (t.id === 'cg_defc') P2.defCircuit = +t.value;
    else if (t.id === 'cg_hj') P2.hJour = +String(t.value).replace(',', '.') || 7.6;
    else return;
    setCfg(P2); render();
  }
  /* modifier un type : libellé, couleur, règles, actif (le code ne change pas : il est déjà utilisé dans les demandes et le planning) */
  function editType(code) {
    const t = typ(code), pc = PRS._dump().codes.find(x => x.code === code); if (!pc) return;
    modal(`Modifier le type ${code}`, `<div class="cg-form"><section class="cg-fs"><h3><span class="cg-n2">1</span>Apparence</h3><div class="prs-fg"><div class="field"><label>Code</label><input value="${esc(code)}" disabled></div><div class="field"><label for="et_l">Libellé</label><input id="et_l" value="${esc(pc.lib)}"></div><div class="field"><label for="et_c">Couleur</label><input type="color" id="et_c" value="${esc(/^#[0-9a-f]{6}$/i.test(pc.col) ? pc.col : '#e5e7eb')}"></div></div>
      <p class="mut cg-small">Le code ne se change pas (déjà utilisé dans les demandes et le planning). Pour un autre code : créez un nouveau type et archivez celui-ci.</p></section>
      <section class="cg-fs"><h3><span class="cg-n2">2</span>Règles</h3><div class="prs-fg"><div class="field"><label for="et_u">Décompte</label><select id="et_u"><option value="j" ${t.u !== 'h' ? 'selected' : ''}>en jours</option><option value="h" ${t.u === 'h' ? 'selected' : ''}>en heures</option></select></div><div class="field"><label for="et_p">Prévenance (jours)</label><input id="et_p" inputmode="numeric" value="${t.preavis || 0}"></div><div class="field"><label for="et_d">Si le solde est dépassé</label><select id="et_d"><option value="alerte" ${t.dep !== 'bloque' ? 'selected' : ''}>alerter</option><option value="bloque" ${t.dep === 'bloque' ? 'selected' : ''}>bloquer</option></select></div></div>
      <div class="cg-checks"><label class="rck"><input type="checkbox" id="et_s" ${t.solde ? 'checked' : ''}><span>Avec solde</span></label><label class="rck"><input type="checkbox" id="et_v" ${t.valid ? 'checked' : ''}><span>Demande à valider (sinon simple déclaration)</span></label><label class="rck"><input type="checkbox" id="et_ce" ${t.certif ? 'checked' : ''}><span>Certificat demandé</span></label><label class="rck"><input type="checkbox" id="et_a" ${t.actif ? 'checked' : ''}><span>Actif (décoché = archivé, gardé dans l'historique)</span></label></div></section></div>`, () => {
      const lib = document.getElementById('et_l').value.trim(); if (!lib) { C.toast('Libellé obligatoire'); return false; }
      const col = document.getElementById('et_c').value, act = document.getElementById('et_a').checked; pc.lib = lib; pc.col = col; pc.actif = act;
      const c = cfg(); setCfg({ types: { ...c.types, [code]: { ...(c.types[code] || {}), u: document.getElementById('et_u').value, preavis: +document.getElementById('et_p').value || 0, dep: document.getElementById('et_d').value, solde: document.getElementById('et_s').checked, valid: document.getElementById('et_v').checked, certif: document.getElementById('et_ce').checked, actif: act } } }, `type ${code} modifié · ${lib}`);
      C.toast(`Type ${code} enregistré`); render();
    }, 'Enregistrer', true);
  }
  /* nouveau type = nouveau code d'absence dans les prestations */
  function newType() {
    modal('Nouveau type de congé', `<div class="prs-fg"><div class="field"><label for="nt_c">Code (2 à 4 lettres)</label><input id="nt_c" maxlength="4" placeholder="CS" style="text-transform:uppercase"></div><div class="field"><label for="nt_l">Libellé</label><input id="nt_l" placeholder="Congé de circonstance"></div><div class="field"><label for="nt_col">Couleur</label><input type="color" id="nt_col" value="#c7d2fe"></div></div>
      <div class="cg-checks"><label class="rck"><input type="checkbox" id="nt_s"><span>Avec solde</span></label><label class="rck"><input type="checkbox" id="nt_v" checked><span>Demande à valider</span></label><label class="rck"><input type="checkbox" id="nt_h"><span>Décompte en heures</span></label></div>`, () => {
      const code = document.getElementById('nt_c').value.trim().toUpperCase(), lib = document.getElementById('nt_l').value.trim(), col = document.getElementById('nt_col').value;
      if (!/^[A-Z0-9]{1,4}$/.test(code) || !lib) { C.toast('Code (lettres ou chiffres, 4 au plus) et libellé obligatoires'); return false; }
      const L = PRS._dump().codes; if (L.some(x => x.code === code)) { C.toast('Ce code existe déjà'); return false; }
      L.push({ code, lib, type: 'absence', col, deb: '', fin: '', h: 0, pres: false, min: null, actif: true, ordre: L.length + 1 });
      const c = cfg(); setCfg({ types: { ...c.types, [code]: { solde: document.getElementById('nt_s').checked, valid: document.getElementById('nt_v').checked, u: document.getElementById('nt_h').checked ? 'h' : 'j', preavis: 0, dep: 'alerte' } } }, `nouveau type ${code} · ${lib}`);
      C.toast(`Type ${code} créé`); render();
    });
  }

  /* ---------- fiche personne (Paramètres › Personnes) ---------- */
  function personBlock(p) {
    if (!D.ready || !p) return '';
    const ch = chain(p.id), V = extras(p.id), an = +C.iso(C.TODAY).slice(0, 4), T = types().filter(t => t.solde), ed = canSol(), edV = canReg() || C.can('param.pers.m');
    const cands = pers().filter(x => x.id !== p.id && x.acces && !ch.includes(x.id)).sort((a, b) => (V.includes(b.id) ? 1 : 0) - (V.includes(a.id) ? 1 : 0) || a.aff.localeCompare(b.aff, 'fr'));
    setTimeout(bindPerson, 0);
    return `<div style="grid-column:1/-1" class="cg-frame cg-pad cg-pblock"><b style="font-size:15px">Congés</b>
      <div class="field" style="margin-top:8px"><label>Qui peut valider les congés de ${esc(p.aff)} ?</label>
        <div class="cg-chain">${ch.length ? ch.map((id, i) => `<span class="cg-hier"><i>N+${i + 1}</i>${esc(nm(id))}</span>`).join('<span class="mut">›</span>') : '<span class="mut">Pas de responsable (N+1) dans sa fiche : choisissez-le plus haut (« Responsable (N+1) »).</span>'}<span class="cg-hier adm"><i>admin</i>Administrateurs</span></div>
        <p class="mut cg-small" style="margin:6px 0">La ligne hiérarchique de l'organigramme valide d'office. Cochez ci-dessous d'autres personnes qui peuvent valider <b>en plus</b>. Chacune doit aussi avoir le droit « Congés › Validation › Valider / refuser ».</p>
        <input id="cg_pfq" class="cg-sel" placeholder="Rechercher…" style="width:100%!important;margin-bottom:6px" aria-label="Rechercher une personne">
        <div class="cg-vlist" id="cg_pfv">${cands.map(x => `<label class="${V.includes(x.id) ? 'on' : ''}" data-nm="${esc(x.aff.toLowerCase())}"><input type="checkbox" data-pfv="${esc(x.id)}" ${V.includes(x.id) ? 'checked' : ''} ${edV ? '' : 'disabled'}><span>${esc(x.aff)}</span>${x.fonction ? `<span class="mut cg-small">${esc(x.fonction)}</span>` : ''}</label>`).join('') || '<span class="mut">Aucun autre utilisateur.</span>'}</div></div>
      ${T.length ? `<div class="field"><label>Soldes ${an}</label><table class="cg-ptab"><thead><tr><th>Type</th><th>Droit</th><th>Report</th><th>Ajust.</th><th>Dispo</th></tr></thead><tbody>${T.map(t => { const s = solde(p.id, t.code, an); return `<tr><td><span class="cg-code" style="background:${esc(t.col)}">${esc(t.code)}</span><span class="mut cg-small"> ${t.u === 'h' ? 'heures' : 'jours'}</span></td>${['droit', 'report', 'aj'].map(f => `<td><input class="cg-in sm" inputmode="decimal" data-pfs="${esc(t.code)}|${f}" value="${s.s ? num(s.s[f]) : ''}" placeholder="0" ${ed ? '' : 'disabled'}></td>`).join('')}<td class="num"><b>${num(s.dispo)}</b></td></tr>`; }).join('')}</tbody></table></div>` : ''}
      <p class="mut cg-small" style="margin:4px 0 0">Ses propres droits sur les congés se règlent dans Profils et droits › <b>Congés</b>, ou ci-dessous dans « Droits particuliers ».</p></div>`;
  }
  function bindPerson() {
    const box = document.getElementById('cg_pfv'); if (!box || box.dataset.b) return; box.dataset.b = '1';
    box.addEventListener('change', ev => { const l = ev.target.closest('label'); if (!l) return; l.classList.toggle('on', ev.target.checked); /* les cochés remontent en haut */
      const L = [...box.querySelectorAll('label')]; L.sort((a, b) => (b.classList.contains('on') ? 1 : 0) - (a.classList.contains('on') ? 1 : 0) || a.dataset.nm.localeCompare(b.dataset.nm, 'fr')).forEach(x => box.appendChild(x)); });
    const q = document.getElementById('cg_pfq'); if (q) q.addEventListener('input', () => { const v = q.value.toLowerCase(); box.querySelectorAll('label').forEach(l => { l.style.display = !v || l.dataset.nm.includes(v) || l.classList.contains('on') ? '' : 'none'; }); });
  }
  function savePerson(pid) {
    if (!D.ready || !document.querySelector('[data-pfv],[data-pfs]')) return; let ch = false;
    const V = [...document.querySelectorAll('[data-pfv]')].filter(x => x.checked).map(x => x.dataset.pfv), c = cfg(), old = c.valideurs[pid] || [];
    if ((canReg() || C.can('param.pers.m')) && V.slice().sort().join() !== old.slice().sort().join()) { const vv = { ...c.valideurs }; if (V.length) vv[pid] = V; else delete vv[pid]; setCfg({ valideurs: vv }, `valideurs en plus pour ${nm(pid)} : ${V.map(nm).join(', ') || 'aucun'}`); }
    const an = +C.iso(C.TODAY).slice(0, 4); if (!canSol()) return;
    document.querySelectorAll('[data-pfs]').forEach(inp => { const [code, f] = inp.dataset.pfs.split('|'), v = +String(inp.value).replace(',', '.') || 0; let s = D.sol.find(x => x.pid === pid && x.an === an && x.type === code);
      if (!s && !v) return; if (!s) { s = { id: uuid(), pid, an, type: code, droit: 0, report: 0, aj: 0, note: '' }; D.sol.push(s); } if (s[f] !== v) { s[f] = v; ch = true; } });
    if (ch) { C.log('Congés', `soldes ${an} de ${nm(pid)} modifiés`); C.changed(); }
  }

  /* ---------- export Excel ---------- */
  async function exportXlsx() {
    let X = window.ExcelJS; if (!X) { try { await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'exceljs.min.js'; s.onload = ok; s.onerror = ko; document.head.appendChild(s); }); X = window.ExcelJS; } catch (e) { return C.toast('Bibliothèque Excel introuvable'); } }
    const wb = new X.Workbook(), ws = wb.addWorksheet('Soldes ' + st.an, { views: [{ state: 'frozen', ySplit: 1 }] }), T = types().filter(t => t.solde);
    ws.addRow(['Personne', 'Équipe', 'Type', 'Unité', 'Droit', 'Report', 'Ajustement', 'Pris', 'En attente', 'Disponible']).font = { bold: true };
    pers().filter(p => p.plan !== false).forEach(p => T.forEach(t => { const s = solde(p.id, t.code, st.an); ws.addRow([p.aff, teamOf(p.id)?.nom || '', t.code + ' ' + t.lib, t.u === 'h' ? 'heures' : 'jours', s.s?.droit || 0, s.s?.report || 0, s.s?.aj || 0, s.pris, s.att, s.dispo]); }));
    ws.columns.forEach((c, i) => c.width = i < 3 ? 22 : 12);
    const ws2 = wb.addWorksheet('Demandes'); ws2.addRow(['Personne', 'Équipe', 'Type', 'Du', 'Au', 'Quantité', 'Unité', 'Statut', 'Confirmée par la personne', 'Remplaçants', 'Commentaire']).font = { bold: true };
    D.dem.slice().sort((a, b) => a.du.localeCompare(b.du)).forEach(d => ws2.addRow([nm(d.pid), teamOf(d.pid)?.nom || '', d.type, d.du, d.au, d.q, d.u === 'h' ? 'heures' : 'jours', STAT[d.st]?.[0] || d.st, d.cok ? 'oui' : 'non', (d.rep || []).map(r => `${r.d} ${r.code} ${r.pid ? nm(r.pid) : '?'} (${r.st})`).join(' · '), d.com])); ws2.columns.forEach(c => c.width = 16);
    const buf = await wb.xlsx.writeBuffer(), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = `conges_${st.an}.xlsx`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    C.log('Export Excel congés', String(st.an)); C.toast('Export Excel prêt');
  }

  /* ---------- B3.30 : lien avec Planning › Équipe ---------- */
  const runs = ds => { const L = [...new Set(ds)].sort(), out = []; L.forEach(d => { const r = out[out.length - 1]; if (r && add(r.au, 1) === d) r.au = d; else out.push({ du: d, au: d }); }); return out; };
  /* poser une absence depuis le planning = créer une demande (même circuit) */
  function fromPlanning(cells, code, opt = {}) {
    const m = me(); if (!m) return; const by = {}; cells.forEach(({ tech, day }) => { const id = pidByName(tech); if (id) (by[id] = by[id] || []).push(day); });
    const ids = Object.keys(by).filter(canEncFor), refused = Object.keys(by).length - ids.length;
    if (!ids.length) return C.toast('Votre profil ne permet pas de poser un congé pour ces personnes (Profils et droits › Congés › Encoder pour une autre personne)');
    if (refused) C.toast(`${refused} personne(s) ignorée(s) : pas le droit d'encoder pour elles`);
    const ty = code || (types().find(t => t.code === 'CO') || types()[0] || {}).code, list = ids.flatMap(pid => runs(by[pid]).map(r => ({ pid, ...r })));
    if (opt.hours) { const x = list[0], i = dayInfo(x.pid, x.du), hd = i.c && i.c.deb ? i.c.deb : '08:00'; return form(null, x.pid !== m.id, { pid: x.pid, type: ty, du: x.du, au: x.du, hd, hf: fmtMin(Math.min(toMin(hd) + 120, 1439)) }); }
    if (list.length === 1) { const x = list[0]; return form(null, x.pid !== m.id, { pid: x.pid, type: ty, du: x.du, au: x.au }); }
    return multiNew(ty, list);
  }
  /* jours de congé recalculés depuis l'horaire mémorisé (congé validé : le planning montre déjà le code d'absence) */
  function qFromAvant(d, du, au) { const t = typ(d.type); let q = 0;
    days(du, au).forEach(day => { if (!(day in (d.avant || {}))) return; const prev = d.avant[day], c = prev && prev.code ? PRS.code(prev.code) : null; if (c && c.type !== 'horaire') return; const h = c ? +c.h || cfg().hJour : cfg().hJour;
      let f = 1; if (day === d.du && d.dd && day === du) f -= .5; if (day === d.au && d.df && day === au) f -= .5; q += t.u === 'h' ? h * f : f; });
    return Math.round(q * 100) / 100; }
  /* retirer des jours depuis le planning : demande en attente → annulée ; congé validé → « ces jours seulement » (découpé) ou « tout le congé » */
  function removeFromPlanning(cells) {
    const by = {}; cells.forEach(({ tech, day }) => { const ci = cellInfo(tech, day); if (ci) (by[ci.id] = by[ci.id] || []).push(day); });
    const L = Object.keys(by).map(id => D.dem.find(x => x.id === id)).filter(Boolean); if (!L.length) return;
    const allowed = L.filter(d => d.pid === me()?.id || canValFor(d.pid) || d.by === me()?.id || isChef(d.pid)); if (!allowed.length) return C.toast('Vous ne pouvez pas modifier ces congés');
    modal('Retirer du planning', `<p>${allowed.length} demande(s) de congé sur la sélection :</p><div class="cg-form">${allowed.map(d => `<div class="cg-line"><span class="cg-code" style="background:${esc(typ(d.type).col)}">${esc(d.type)}</span><div class="cg-main"><b>${esc(nm(d.pid))}</b> · ${when(d)} · ${uLbl(d.q, d.u)} ${chip(d.st)}<div class="mut cg-small">Jours sélectionnés : ${by[d.id].sort().map(fd).join(', ')}</div></div></div>`).join('')}</div>
      <p class="mut cg-small">« Ces jours seulement » découpe le congé : le solde est recalculé et l'horaire d'avant revient pour les jours retirés.</p>
      <div class="row" style="gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:8px"><button class="btn sec" data-rmp="days">Retirer ces jours seulement</button><button class="btn sec" data-rmp="all" style="color:var(--bad)">Annuler tout le congé</button></div>`, null);
    const M = document.getElementById('modal'), prev = M.onclick;
    M.onclick = ev => { const b = ev.target.closest('[data-rmp]'); if (!b) return prev && prev(ev); M.innerHTML = ''; M.onclick = null; let n = 0;
      if (b.dataset.rmp === 'all') { if (!confirm(`Annuler ${allowed.length} congé(s) en entier ?`)) return; allowed.forEach(d => { if (cancel(d.id, true)) n++; }); C.toast(`${n} congé(s) annulé(s)`); }
      else allowed.forEach(d => { if (splitOut(d, by[d.id])) n++; });
      C.changed(); rer(); window.PRS && PRS.st.P && PRS.st.P.rer(); };
  }
  function splitOut(d, rm) {
    const name = nm(d.pid), R = new Set(rm), all = days(d.du, d.au), keep = all.filter(x => !R.has(x));
    if (d.hd || !keep.length) return cancel(d.id, true);
    if (d.st === 'validee' && !canValFor(d.pid)) { C.toast('Congé validé : seul un valideur peut le modifier'); return false; }
    if (d.st === 'validee') { PRS.remember([]); rm.forEach(day => { const prev = (d.avant || {})[day], r = PRS.rowOf(name, day); if (r && r.code === d.type) PRS.apply([{ tech: name, day }], prev && prev.code ? { main: prev.code } : { clear: 'main' }, true); });
      Object.entries((d.avant || {})._rep || {}).forEach(([key, v]) => { const [day, pid] = key.split('|'); if (!R.has(day)) return; const to = nm(pid), r = PRS.rowOf(to, day); if (r && r.code === v.put) PRS.apply([{ tech: to, day }], v.code ? { main: v.code } : { clear: 'main' }, true); }); }
    const parts = runs(keep), q0 = d.q, O = JSON.parse(JSON.stringify(d)), mk = (r, base) => { const o = base || { ...JSON.parse(JSON.stringify(O)), id: uuid() };
      const av = {}; Object.entries(O.avant || {}).forEach(([k, v]) => { if (k === '_rep') return; if (k >= r.du && k <= r.au) av[k] = v; }); av._rep = Object.fromEntries(Object.entries((O.avant || {})._rep || {}).filter(([k]) => { const dd = k.split('|')[0]; return dd >= r.du && dd <= r.au; }));
      const dd = O.dd && r.du === O.du, df = O.df && r.au === O.au;
      Object.assign(o, { du: r.du, au: r.au, dd, df, avant: av, rep: (O.rep || []).filter(x => x.d >= r.du && x.d <= r.au) });
      o.q = O.st === 'validee' ? qFromAvant({ ...O, dd, df }, r.du, r.au) : calc(O.pid, O.type, r.du, r.au, dd, df).q; return o; };
    const extra = parts.slice(1).map(r => mk(r)), first = mk(parts[0], d); extra.forEach(x => D.dem.push(x));
    const msg = `jours retirés depuis le planning : ${rm.sort().map(fd).join(', ')}${extra.length ? ` · découpé en ${parts.length} congés` : ''}`; [first, ...extra].forEach(x => H(x, msg, ''));
    C.log('Congés', `${name} · ${d.type} · ${msg} · ${uLbl(q0, d.u)} → ${uLbl([first, ...extra].reduce((a, x) => a + x.q, 0), d.u)}`); C.toast('Jours retirés du congé'); return true;
  }

  /* ---------- pour le planning ---------- */
  const cellInfo = (name, d) => { if (!D.ready) return null; const id = pidByName(name); if (!id) return null; const x = D.dem.find(y => y.pid === id && ACTIVE.includes(y.st) && y.du <= d && y.au >= d); return x ? { type: x.type, st: x.st, pend: PEND.includes(x.st) || !x.cok, id: x.id, hrs: x.hd ? x.hd + '–' + x.hf : '' } : null; };
  /* heures de congé partiel ce jour-là (pour la disponibilité du planning) */
  const partial = (name, d) => { if (!D.ready) return 0; const id = pidByName(name); if (!id) return 0; return D.dem.filter(y => y.pid === id && y.hd && ACTIVE.includes(y.st) && y.du === d).reduce((a, y) => a + Math.max(0, (toMin(y.hf) - toMin(y.hd)) / 60), 0); };
  return { init, render, defCode, ready: () => D.ready && !!(window.PRS && PRS.ready()), fromPlanning, removeFromPlanning, badge, cellInfo, partial, detail, personBlock, savePerson, _dump: () => D, calc, solde };
})();
