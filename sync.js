/* Mini GMAO · enregistrement des saisies (étape B2.2)
   Après chaque action, compare l'état en mémoire avec le dernier état enregistré
   et envoie à Supabase uniquement les lignes ajoutées, modifiées ou supprimées.
   Les droits sont contrôlés par la base (RLS) : une modification refusée est signalée. */
window.SYNC = (() => {
  let G = null, snap = {}, busy = false, again = false, timer = null, st = { pending: 0, err: [], last: null, offline: false };
  const isU = s => typeof s === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
  const nz = v => v === '' || v === undefined ? null : v;
  const num = v => v === '' || v == null || isNaN(+String(v).replace(',', '.')) ? null : +String(v).replace(',', '.');
  const ts = ms => ms ? new Date(ms).toISOString() : null;
  const sb = () => DB.sb;
  const pid = n => { if (!n) return null; const P = G.PERS(); const p = P.find(x => x.aff === n) || P.find(x => (x.alias || []).includes(n)); return p && isU(p.id) ? p.id : null; };
  const iid = x => x && isU(x) ? x : null;

  /* ---------- description des tables ---------- */
  const T = [
    { t: 'lieux', key: 'id', list: () => G.GEO().LIEUX, row: n => ({ id: n.id, type: n.type, nom: n.nom, code: nz(n.code), parent: nz(n.parent) }), order: n => (n.type === 'site' ? 0 : n.type === 'bat' ? 1 : 2) },
    { t: 'techniques', key: 'id', list: () => G.GEO().TECH, row: n => ({ id: n.id, type: n.type, nom: n.nom, cat: nz(n.cat), parent: nz(n.parent) }), order: n => (n.parent ? 1 : 0) },
    { t: 'profils', key: 'code', list: () => Object.entries(G.PROF()).map(([code, v]) => ({ code, v })), row: o => ({ code: o.code, nom: o.v.n, droits: o.v.d }), noDelete: true },
    { t: 'parametres', key: 'cle', list: () => [{ cle: 'general', valeur: G.SET() }, { cle: 'lmra', valeur: G.LMRA() }, { cle: 'outillage_listes', valeur: G.OUT().L }], row: o => ({ cle: o.cle, valeur: o.valeur }), noDelete: true },
    { t: 'personnes', key: 'id', list: () => G.PERS(), row: p => { const u = G.USERS().find(x => x.id === p.id) || {}; return { id: p.id, aff: p.aff, prenom: nz(p.prenom), nom: nz(p.nom), email: p.email ? String(p.email).trim().toLowerCase() : null, statut: p.statut || 'Technicien', metier: nz(p.metier), equipe: nz(p.equipe), langue: p.langue || 'FR', couleur: nz(p.col), planifiable: !!p.plan, actif: p.actif !== false && u.actif !== false, fin: nz(p.fin || u.fin), alias: p.alias || [], profil: u.role || p.profil || 'tech', droits_part: u.over || p.droits || {}, source: nz(p.src) }; }, fix: p => { if (!isU(p.id)) p.id = uuid(); } },
    { t: 'plans', key: 'id', list: () => G.PL(), row: p => ({ id: p.id, nom: p.nom, cat: p.cat, type: p.kind, periodicite: +p.perio || 365, duree_h: num(p.duree), actif: p.actif !== false, consignes: nz(p.cons), revision: p.rev || 1, points: p.points || [] }), fix: p => { if (!isU(p.id)) p.id = uuid(); } },
    { t: 'equipements', key: 'id', list: () => G.EQ(), row: e => ({ id: e.id, idn: nz(e.idn), nom: e.nom, cat: nz(e.cat), technique_id: iid(e.tech), lieu_id: iid(e.lieu), bat: nz(e.bat), etage: e.etage == null ? null : String(e.etage), local: e.local == null ? null : String(e.local), marque: nz(e.marque), modele: nz(e.modele), serie: nz(e.serie), mise_service: nz(e.mes), statut: e.statut || 'Actif', duree_h: num(e.h), consigne: nz(e.consigne), sous_traite: !!e.st }), newOmit: ['id'], adopt: (o, r) => { o.id = r.id; } },
    { t: 'ordres_travail', key: 'id', list: () => G.OTS(), row: o => ({ id: o.id, ref: o.ref, titre: o.titre, date_prevue: nz(o.date), creneau: nz(o.cren), cree_le: o.cree, cree_par: pid(o.par) }), newOmit: ['ref'], adopt: (o, r) => { o.ref = r.ref; } },
    { t: 'interventions', key: 'id', list: () => G.INT(), row: i => ({ id: i.id, ref: i.ref, equipement_id: i.eq ? i.eq.id : null, type: i.type, sous_type: nz(i.sous), titre: nz(i.titre), lieu: nz(i.lieu), priorite: nz(i.prio), bi: i.bi == null || i.bi === '' ? null : String(i.bi), plan_id: iid(i.pid), date_prevue: nz(i.plan), heure_debut: nz(i.cin), creneau: ['P0', 'P1', 'P2'].includes(i.cren) ? i.cren : null, duree_h: num(i.h), consigne: nz(i.consigne), t1: pid(i.t1), t2: pid(i.t2), presents: (i.pres || []).map(pid).filter(Boolean), date_realisee: nz(i.real), etat: i.etat ? i.etat[0] : null, ot_id: iid(i.ot), copie_de: nz(i.dupDe), precedente: nz(i.prev), suivante: nz(i.next), lmra_heure: nz(i.lmra), lmra: i.lmraAns || null, reponses: i.rep || {}, signature: i.sig ? { techNom: i.sig.techNom, cliNom: i.sig.cliNom, cliSvc: i.sig.cliSvc, date: i.sig.date, at: i.sig.at, tech: i.sig.tech, cli: i.sig.cli } : null, cloture: i.clos || null, annulation: i.annul || null, refus: i.refus || null, attente: i.att || null, historique: !!i.hist }), newOmit: ['ref'], adopt: (o, r) => { o.ref = r.ref; }, fix: i => { if (!isU(i.id)) { i.id = uuid(); i._new = true; } } },
    { t: 'sessions', child: 'intervention_id', list: () => G.INT(), rows: i => (i.sessions || []).map(s => ({ intervention_id: i.id, debut: ts(s.deb), fin: ts(s.fin), presents: (s.qui || []).map(pid).filter(Boolean) })) },
    { t: 'materiel_intervention', child: 'intervention_id', list: () => G.INT(), rows: i => (i.mat || []).map(m => ({ intervention_id: i.id, action: m.a, article: m.n || '?', ref: nz(m.ref), quantite: num(m.q) ?? 1, saisie: nz(m.m), libre: !!m.libre })) },
    { t: 'anomalies', key: 'id', list: () => G.ANOM(), row: a => { const I = a.src && G.INT().find(i => i.ref === a.src); return { id: a.uuid, ref: a.id, equipement_id: a.eq ? a.eq.id : null, equipement_nom: nz(a.eqNom || a.eq?.nom), texte: a.txt || '(sans texte)', etat: a.etat || 'À qualifier', signale: nz(a.sig), signale_approx: !!a.sigApprox, resolu: nz(a.res), source: nz(a.src), intervention_id: I ? I.id : null }; }, fix: a => { if (!isU(a.uuid)) { a.uuid = uuid(); a._new = true; } }, newOmit: ['ref'], adopt: (o, r) => { o.id = r.ref; } },
    { t: 'rondes_config', key: 'id', list: () => { const C = G.RCFG(); return Object.entries(C.forms).map(([id, def]) => ({ id, def, ordre: C.order.indexOf(id), actif: C.order.includes(id) })); }, row: o => ({ id: o.id, ordre: o.ordre < 0 ? 99 : o.ordre, actif: o.actif, def: o.def }) },
    { t: 'rondes', key: 'id', list: () => G.HIST(), row: h => ({ id: h.id, ref: h.ref, form: h.form, date_ronde: h.date, heure: nz(h.heure), par: pid(h.par), note: nz(h.note), valeurs: h.vals || {}, horodatage: h.ts || {}, lignes: h.rows || [], appels: h.appels || {}, equipements: h.eq || {}, nb_valeurs: h.nf ?? null, nb_total: h.total ?? null, alertes: h.alerts || [], sel: h.sel || null, modif: h.modif || null, source: nz(h.src) }), newOmit: ['ref'], adopt: (o, r) => { o.ref = r.ref; }, fix: h => { if (!isU(h.id)) { h.id = uuid(); h._new = true; } } },
    { t: 'outils', key: 'ref', list: () => G.OUT().CAT, row: c => ({ ref: c.ref, fr: c.fr || c.ref, nl: nz(c.nl), famille: nz(c.fam), type: nz(c.type), affectation: nz(c.aff), lieu: nz(c.lieu), categorie: nz(c.cat), sous_categorie: nz(c.scat), generique: nz(c.d2), modele: nz(c.mod), marque: nz(c.marque), etalonnage_requis: c.etalReq === 'Oui', etalonnage: nz(c.etal), etat: c.etat || 'Bon', archive: !!c.arch }) },
    { t: 'outils_affectations', key: 'id', list: () => G.OUT().AFF, row: a => ({ id: a.id, personne: a.tech, personne_id: pid(a.tech), ref: nz(a.ref), fr: nz(a.fr), nl: nz(a.nl), metier: nz(a.met), affectation: nz(a.aff), quantite: Math.max(1, parseInt(a.q) || 1), entree: nz(a.in), sortie: nz(a.out), statut: a.st || 'Actif', lieu: nz(a.lieu), remarque: nz(a.rem), source: nz(a.src), cree: nz(a.cree), modif: nz(a.modif) }) },
    { t: 'emprunts', key: 'id', list: () => G.OUT().EMP, row: e => ({ id: e.id, ref: e.ref, qui: e.qui || '?', qui_id: pid(e.qui), sortie: e.sortie || new Date().toISOString().slice(0, 10), retour_prevu: nz(e.prev), retour_reel: nz(e.reel), statut: e.st || 'En cours', etat_sortie: nz(e.es), etat_retour: nz(e.er), intervention_id: iid(e.intId), intervention_txt: nz(e.int), commentaire: nz(e.com), par: nz(e.par) }) },
    { t: 'epi_dotations', key: 'id', list: () => G.OUT().EPID, row: x => ({ id: x.id, personne: x.qui || '?', personne_id: pid(x.qui), ref: nz(x.ref), taille: nz(x.taille), remis: nz(x.remis), fin: nz(x.fin), remarque: nz(x.rem) }), fix: x => { if (!isU(x.id)) x.id = uuid(); } },
    { t: 'epc', key: 'id', list: () => G.OUT().EPC, row: x => ({ id: x.id, nom: x.nom || '?', ref: nz(x.ref), lieu: nz(x.lieu), quantite: parseInt(x.q) || 1, controle: nz(x.ctrl), etat: x.etat || 'Bon', remarque: nz(x.rem) }), fix: x => { if (!isU(x.id)) x.id = uuid(); } },
    { t: 'consommables', key: 'id', list: () => G.OUT().CONS, row: x => ({ id: x.id, ref: x.ref, nom: x.nom, emplacement: nz(x.emp), quantite: num(x.qte) ?? 0, seuil: num(x.min) ?? 0, unite: x.u || 'pc' }), fix: x => { if (!isU(x.id)) x.id = uuid(); } },
    { t: 'fiches_outillage', key: 'id', list: () => G.OUT().FICHES, row: f => { const { id, tech, date, lang, ...rest } = f; return { id, personne: tech || '?', date_fiche: date || new Date().toISOString().slice(0, 10), langue: lang || 'FR', contenu: rest }; } }
  ];

  const k = (d, o) => String(d.key ? d.row(o)[d.key] : o.id);
  function current(d) {
    const out = new Map();
    for (const o of d.list() || []) {
      if (d.fix) d.fix(o);
      if (d.child) { if (isU(o.id)) out.set(o.id, { o, r: d.rows(o) }); continue; }
      const r = d.row(o); out.set(String(r[d.key]), { o, r });
    }
    return out;
  }
  function attach(getters) {
    G = getters;
    for (const d of T) { const m = current(d); snap[d.t] = new Map([...m].map(([kk, v]) => [kk, JSON.stringify(v.r)])); }
    MV = (G.OUT().MVT || []).length; LG = G.LOG().length;
    ['click', 'change', 'pointerup', 'keyup'].forEach(e => document.addEventListener(e, () => later(), true));
    document.addEventListener('visibilitychange', () => { if (document.hidden) run(); });
    window.addEventListener('online', () => { st.offline = false; run(); });
    setInterval(() => { if (st.pending || st.offline) run(); }, 30000);
    paint();
  }
  let MV = 0, LG = 0;
  function later() { clearTimeout(timer); timer = setTimeout(run, 700); }

  async function run() {
    if (!G) return; if (busy) { again = true; return; } busy = true; again = false;
    let adopted = false, nw = 0;
    try {
      for (const d of T) {
        const cur = current(d), old = snap[d.t] || new Map();
        if (d.child) {
          for (const [id, v] of cur) { const s = JSON.stringify(v.r); if (old.get(id) === s) continue; nw++;
            let e = (await sb().from(d.t).delete().eq(d.child, id)).error;
            if (!e && v.r.length) e = (await sb().from(d.t).insert(v.r)).error;
            if (handle(e, d.t)) continue; old.set(id, s); }
          snap[d.t] = old; continue;
        }
        const ins = [], upd = [], del = [];
        for (const [kk, v] of cur) { const s = JSON.stringify(v.r); if (!old.has(kk) || v.o._new) ins.push([kk, v, s]); else if (old.get(kk) !== s) upd.push([kk, v, s]); }
        if (!d.noDelete) for (const kk of old.keys()) if (!cur.has(kk)) del.push(kk);
        (d.order ? ins.sort((a, b) => d.order(a[1].o) - d.order(b[1].o)) : ins);
        for (const [kk, v, s] of ins) { nw++;
          const r = { ...v.r }; (d.newOmit || []).forEach(c => delete r[c]);
          const { data, error } = await sb().from(d.t).insert(r).select().single();
          if (error && /duplicate key/i.test(error.message) && !v.o._new) { const e2 = (await sb().from(d.t).upsert(v.r, { onConflict: d.key }).select()).error; if (handle(e2, d.t)) continue; old.set(kk, s); continue; }
          if (handle(error, d.t)) { if (!st.offline) { old.set(kk, s); delete v.o._new; } continue; }
          delete v.o._new; if (d.adopt && data) { d.adopt(v.o, data); adopted = true; }
          old.delete(kk); old.set(String(d.row(v.o)[d.key]), JSON.stringify(d.row(v.o)));
        }
        if (upd.length) { nw += upd.length;
          for (let a = 0; a < upd.length; a += 100) { const part = upd.slice(a, a + 100);
            const { error } = await sb().from(d.t).upsert(part.map(x => x[1].r), { onConflict: d.key });
            if (error) { for (const [kk, v, s] of part) { const e1 = (await sb().from(d.t).upsert(v.r, { onConflict: d.key })).error; if (!handle(e1, d.t, v.r)) old.set(kk, s); else if (!st.offline) old.set(kk, s); } }
            else part.forEach(([kk, , s]) => old.set(kk, s)); } }
        for (const kk of del) { nw++; const { error } = await sb().from(d.t).delete().eq(d.key, kk); if (!handle(error, d.t) || !st.offline) old.delete(kk); }
        snap[d.t] = old;
      }
      // mouvements de stock et journal : ajout seulement
      const M = G.OUT().MVT || []; if (M.length > MV) { const add = M.slice(0, M.length - MV).reverse().map(m => ({ ref: m.ref, quantite: m.q, reste: m.reste ?? null, par: pid(m.qui), origine: nz(m.src), intervention_id: iid(m.intId) })); const { error } = await sb().from('mouvements_stock').insert(add); if (!handle(error, 'mouvements_stock')) MV = M.length; nw++; }
      const L = G.LOG(); if (L.length > LG) { const me = G.me(); const add = L.slice(0, L.length - LG).reverse().map(l => ({ qui: me?.id, action: l.a, detail: l.d == null ? null : String(l.d) })); const { error } = await sb().from('journal').insert(add); if (!error) LG = L.length; }
      st.last = new Date(); if (nw && !st.err.length) st.offline = false;
    } catch (e) { st.offline = true; }
    busy = false; st.pending = again ? 1 : 0; paint();
    if (adopted) G.refresh();
    if (again) later();
  }
  function handle(e, t, row) {
    if (!e) return false;
    if (/fetch|network|Failed to fetch/i.test(e.message || '')) { st.offline = true; return true; }
    const msg = /row-level security|permission denied|42501/i.test(e.message + (e.code || '')) ? 'refusé par vos droits' : e.message;
    st.err.unshift({ t, msg, at: new Date().toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' }) }); st.err = st.err.slice(0, 20);
    G.toast(`Non enregistré (${t}) : ${msg}`); return true;
  }
  function paint() {
    const el = document.getElementById('sync'); if (!el) return;
    el.className = 'sync ' + (st.offline ? 'off' : st.err.length ? 'warn' : busy ? 'busy' : 'ok');
    el.textContent = st.offline ? 'Hors réseau · en attente' : busy ? 'Enregistrement…' : st.err.length ? `⚠ ${st.err.length} refus` : st.last ? '✓ Enregistré ' + st.last.toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' }) : '✓ À jour';
    el.title = st.err.map(x => `${x.at} · ${x.t} : ${x.msg}`).join('\n');
  }
  return { attach, run, flush: run, state: () => st, clearErr: () => { st.err = []; paint(); } };
})();
