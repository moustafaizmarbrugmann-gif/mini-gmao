/* Mini GMAO · Paramètres › Export / import Excel (B3.60)
   Correction, ajout et modification en masse : personnel et organigramme, équipes, arborescence des lieux,
   arborescence des techniques, droits par profil, droits individuels.
   Même principe que le Magasin : export → correction dans Excel → import avec aperçu (avant → après),
   copie de sécurité téléchargée juste avant d'appliquer, aucune suppression, historique automatique (script 32).
   Les comptes de connexion ne sont jamais créés par l'import (bouton de l'administrateur dans la fiche). */
window.PXL = (() => {
  let X = {};
  const init = c => { X = c || {}; };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = s => document.querySelector(s);
  const toast = t => X.toast ? X.toast(t) : (window.toast && window.toast(t));
  const logJ = (a, d) => { try { if (X.log) X.log(a, d); } catch (e) { /* journal indisponible */ } };
  const canK = k => { try { return !!X.can(k); } catch (e) { return false; } };
  const isAdm = () => { try { const m = X.me(); return !!m && m.role === 'admin'; } catch (e) { return false; } };
  const canX = () => isAdm() || canK('param.xl.xlx');
  const canI = () => isAdm() || canK('param.xl.xli');
  const loadX = () => window.ExcelJS ? Promise.resolve(window.ExcelJS) : new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'exceljs.min.js'; s.onload = () => ok(window.ExcelJS); s.onerror = () => ko(new Error('bibliothèque Excel introuvable')); document.head.appendChild(s); });
  const ON = ['Oui', 'Non'], yes = v => /^(oui|o|yes|y|1|vrai|true|x)$/i.test(String(v || '').trim());
  const iso10 = v => { if (v == null || v === '') return null; if (v instanceof Date) return new Date(v.getTime() - v.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); const s = String(v).trim(); let m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/.exec(s); if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); return m ? m[0] : '§' + s; };
  const txt = v => { if (v == null) return null; if (typeof v === 'object') { if (v.richText) v = v.richText.map(r => r.text).join(''); else if (v.text != null) v = v.text; else if (v.result != null) v = v.result; else if (v instanceof Date) return v; } const s = String(v).trim(); return s === '' ? null : s; };
  const uuid = () => crypto.randomUUID();

  /* ---------- accès aux données de l'appli ---------- */
  const PP = () => (window.PERS ? PERS._dump() : []);
  const UU = () => { try { return X.USERS() || []; } catch (e) { return []; } };
  const PR = () => { try { return X.PROF() || {}; } catch (e) { return {}; } };
  const TT = () => (window.TEAMS ? TEAMS._dump() : []);
  const GEO = () => (window.EQV ? EQV._dump() : { LIEUX: [], TECH: [] });
  const EQS = () => { try { return X.EQ() || []; } catch (e) { return []; } };
  const pById = id => PP().find(p => p.id === id);
  const pByAff = n => PP().find(p => p.aff === n);
  const affs = () => PP().filter(p => p.actif !== false).map(p => p.aff).sort((a, b) => a.localeCompare(b, 'fr'));
  const STATUTS = ['Technicien', 'Étudiant', 'Intérimaire', "Chef d'équipe", 'Responsable', 'Sous-traitant', 'Autre'];
  const LT = { site: 'Site', bat: 'Bâtiment', etage: 'Étage', loc: 'Local' }, TTY = { tech: 'Technique', sous: 'Sous-technique' };
  const UP = { bat: 'site', etage: 'bat', loc: 'etage', sous: 'tech' }, RK = { site: 0, bat: 1, etage: 2, loc: 3, tech: 0, sous: 1 };
  const node = (T, id) => T.find(n => n.id === id);
  const path = (T, id) => { const p = []; let n = node(T, id), g = 0; while (n && g++ < 20) { p.unshift(n.nom); n = node(T, n.parent); } return p.join(' › '); };
  const under = (T, id, anc) => { let n = node(T, id), g = 0; while (n && g++ < 30) { if (n.id === anc) return true; n = node(T, n.parent); } return false; };
  const profName = c => (PR()[c] || {}).n || c;
  const profByName = n => Object.keys(PR()).find(c => PR()[c].n === n || c === n);
  const myRole = () => { try { return X.me().role; } catch (e) { return null; } };
  const myId = () => { try { return X.me().id; } catch (e) { return null; } };
  const ro = (h, get, w) => ({ h, ro: true, get, w });
  /* droits : toutes les actions de l'arbre, onglet › partie › action */
  const KEYS = () => { const L = []; (window.DR ? DR.TREE : []).forEach(t => t.parts.forEach(p => { [...p.acts, ...p.x.map(x => x[0])].forEach(a => L.push({ key: t.k + '.' + p.k + '.' + a, t: t.l, p: p.l, a })); })); return L; };
  const keyLab = k => (window.DR ? DR.label(k) : k);
  const keyByLab = v => { const L = KEYS(); const r = L.find(o => o.key === v || keyLab(o.key) === v); return r ? r.key : null; };
  const SELF = ['param.droits.v', 'param.droits.m', 'param.xl.v', 'param.xl.xli'];

  /* ---------- définition des feuilles ---------- */
  function defs() {
    const S = [];
    /* Personnel et organigramme */
    S.push({ k: 'pers', name: 'Personnel', rows: () => PP(), keyOf: o => o.id, canView: () => canK('param.pers.v'), canEdit: () => canK('param.pers.m'), canCreate: true,
      create: () => ({ id: uuid(), aff: '', src: 'Import Excel', alias: [], statut: 'Technicien', langue: 'FR', plan: true, actif: true, acces: false, profil: 'tech', col: '#0B57D0' }),
      add: o => { if (!o.aff) o.aff = [o.prenom, o.nom].filter(Boolean).join(' ').trim(); if (!o.alias.includes(o.aff)) o.alias.push(o.aff); PP().push(o); },
      need: o => { const nm = o.aff || [o.prenom, o.nom].filter(Boolean).join(' ').trim(); if (!nm) return 'prénom et nom obligatoires'; if (PP().some(p => p !== o && p.aff === nm)) return `« ${nm} » existe déjà (nom affiché en double)`; return null; },
      after: (o, isNew) => { const U = UU(), u = U.find(x => x.id === o.id); if (u) { u.role = o.profil; u.nom = o.aff; u.email = o.email; u.actif = o.actif; u.fin = o.fin; }  },
      cols: [ro('Nom affiché', o => o.aff, 24), { h: 'Prénom', get: o => o.prenom, set: (o, v) => { o.prenom = v; }, w: 16 }, { h: 'Nom', get: o => o.nom, set: (o, v) => { o.nom = v; }, w: 18 },
        { h: 'E-mail', get: o => o.email, set: (o, v) => { o.email = v ? String(v).toLowerCase() : null; }, w: 28, check: (o, v) => { if (!v) return o.acces ? 'un utilisateur avec accès doit avoir une adresse e-mail' : null; const e = String(v).toLowerCase(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return 'adresse e-mail invalide'; if (PP().some(p => p !== o && (p.email || '').toLowerCase() === e)) return `adresse « ${e} » déjà utilisée par une autre fiche`; return null; } },
        { h: 'Identifiant', get: o => o.ident, set: (o, v) => { o.ident = v ? String(v).toLowerCase() : ''; }, w: 16, check: (o, v) => { if (!v) return null; const i = String(v).toLowerCase(); if (!/^[a-z0-9][a-z0-9._-]{1,39}$/.test(i)) return 'identifiant : 2 à 40 caractères, minuscules sans accent, chiffres, . - _'; if (PP().some(p => p !== o && (p.ident || '').toLowerCase() === i)) return `identifiant « ${i} » déjà utilisé`; return null; } },
        { h: 'Statut', list: () => STATUTS, get: o => o.statut, set: (o, v) => { o.statut = v; }, w: 14 },
        { h: 'Métier', list: () => [...new Set(PP().map(p => p.metier).filter(Boolean))].sort(), soft: 1, get: o => o.metier, set: (o, v) => { o.metier = v; }, w: 14 },
        { h: 'Équipe', list: () => TT().map(t => t.nom), get: o => o.equipe, set: (o, v) => { TT().forEach(t => { t.membres = (t.membres || []).filter(x => x !== o.id); }); const t = TT().find(z => z.nom === v); if (t) t.membres.push(o.id); o.equipe = v || ''; }, fx: 1, w: 20 },
        { h: 'Fonction', get: o => o.fonction, set: (o, v) => { o.fonction = v; }, w: 20 },
        { h: 'Responsable hiérarchique', list: affs, get: o => (pById(o.resp) || {}).aff || null, conv: v => { const p = pByAff(v); return p ? p.id : '§' + v; }, show: v => (pById(v) || {}).aff || v, set: (o, v) => { o.resp = v || ''; }, w: 24, check: (o, v) => !v ? null : v === o.id ? 'une personne ne peut pas être son propre responsable' : (window.ORG && ORG.wouldCycle(o.id, v)) ? `boucle : ${(pById(v) || {}).aff} est déjà sous la responsabilité de ${o.aff}` : null },
        { h: 'Responsable fonctionnel', list: affs, get: o => (pById(o.respF) || {}).aff || null, conv: v => { const p = pByAff(v); return p ? p.id : '§' + v; }, show: v => (pById(v) || {}).aff || v, set: (o, v) => { o.respF = v || ''; }, w: 24, check: (o, v) => !v ? null : v === o.id ? 'une personne ne peut pas être son propre responsable' : (window.ORG && ORG.wouldCycle(o.id, v)) ? `boucle : ${(pById(v) || {}).aff} est déjà sous la responsabilité de ${o.aff}` : null },
        { h: 'Langue', list: () => ['FR', 'NL', 'EN'], get: o => o.langue, set: (o, v) => { o.langue = v; }, w: 8 },
        { h: 'Planifiable', list: () => ON, get: o => o.plan === false ? 'Non' : 'Oui', set: (o, v) => { o.plan = yes(v); }, w: 11 },
        { h: 'Actif', list: () => ON, get: o => o.actif === false ? 'Non' : 'Oui', set: (o, v) => { o.actif = yes(v); }, w: 8, check: (o, v) => (!yes(v) && o.id === myId()) ? 'vous ne pouvez pas désactiver votre propre fiche' : null },
        { h: 'Fin', date: 1, get: o => o.fin, set: (o, v) => { o.fin = v; }, w: 12 },
        { h: 'Profil', list: () => Object.keys(PR()).filter(c => !(PR()[c].d && PR()[c].d.masque)).map(profName), get: o => profName((UU().find(u => u.id === o.id) || {}).role || o.profil || 'tech'), conv: v => profByName(v) || '§' + v, show: profName, set: (o, v) => { o.profil = v; }, w: 18, check: (o, v) => { const cur = (UU().find(u => u.id === o.id) || {}).role || o.profil; if ((v === 'admin' || cur === 'admin') && !isAdm()) return 'seul un administrateur peut donner ou retirer le profil Administrateur'; if (o.id === myId() && v !== cur) return 'vous ne pouvez pas changer votre propre profil'; return null; } },
        { h: 'Accès à l\'appli', list: () => ON, get: o => o.acces ? 'Oui' : 'Non', set: (o, v) => { o.acces = yes(v); }, w: 12, check: (o, v) => (!yes(v) && o.id === myId()) ? 'vous ne pouvez pas couper votre propre accès' : (yes(v) && !o.email) ? 'un utilisateur doit avoir une adresse e-mail' : null },
        ro('Subordonnés', o => PP().filter(p => p.resp === o.id).length || null, 11)] });
    /* Équipes */
    S.push({ k: 'eqp', name: 'Équipes', rows: () => TT(), keyOf: o => o.id, canView: () => canK('param.equipes.v'), canEdit: () => canK('param.equipes.m'), canCreate: true,
      create: () => ({ id: uuid(), nom: '', col: '#0B57D0', resp: '', adj: '', actif: true, rem: '', lieux: [], techs: [], membres: [] }), add: o => TT().push(o),
      need: o => !o.nom ? 'nom obligatoire' : TT().some(t => t !== o && t.nom === o.nom) ? `l'équipe « ${o.nom} » existe déjà` : null,
            cols: [{ h: 'Nom', get: o => o.nom, set: (o, v) => { const old = o.nom; if (old) PP().forEach(p => { if (p.equipe === old) p.equipe = v; }); o.nom = v; }, w: 24, check: (o, v) => TT().some(t => t !== o && t.nom === v) ? `l'équipe « ${v} » existe déjà` : null },
        { h: 'Responsable', list: affs, get: o => (pById(o.resp) || {}).aff || null, conv: v => { const p = pByAff(v); return p ? p.id : '§' + v; }, show: v => (pById(v) || {}).aff || v, set: (o, v) => { o.resp = v || ''; }, w: 22 },
        { h: 'Adjoint', list: affs, get: o => (pById(o.adj) || {}).aff || null, conv: v => { const p = pByAff(v); return p ? p.id : '§' + v; }, show: v => (pById(v) || {}).aff || v, set: (o, v) => { o.adj = v || ''; }, w: 22 },
        { h: 'Couleur', get: o => o.col, set: (o, v) => { o.col = v; }, w: 10, check: (o, v) => v && !/^#[0-9a-f]{6}$/i.test(v) ? 'couleur au format #RRVVBB (ex. #0B57D0)' : null },
        { h: 'Actif', list: () => ON, get: o => o.actif === false ? 'Non' : 'Oui', set: (o, v) => { o.actif = yes(v); }, w: 8 },
        { h: 'Remarque', get: o => o.rem, set: (o, v) => { o.rem = v; }, w: 30 },
        ro('Membres', o => (o.membres || []).map(id => (pById(id) || {}).aff).filter(Boolean).join(', '), 40)] });
    /* Arborescences */
    const treeDef = (k, name, T, TY, mkPath) => ({ k, name, rows: T, keyOf: o => o.id, canView: () => canK('param.arbo.v'), canEdit: () => canK('param.arbo.m'), canCreate: true,
      create: () => ({ id: uuid(), type: null, nom: '', parent: null, ...(k === 'lieux' ? { code: null } : { cat: null }) }), add: o => T().push(o),
      need: (o, V) => !o.type ? 'type obligatoire' : !o.nom ? 'nom obligatoire' : UP[o.type] && !V['Parent (chemin)'] ? `un(e) ${TY[o.type].toLowerCase()} doit avoir un parent` : null,
      cols: [{ h: 'Type', list: () => Object.values(TY), get: o => TY[o.type] || o.type, conv: v => Object.keys(TY).find(c => TY[c] === v || c === v) || '§' + v, show: v => TY[v] || v, set: (o, v) => { o.type = v; }, w: 14 },
        { h: 'Nom', get: o => o.nom, set: (o, v) => { o.nom = v; }, w: 26 },
        ...(k === 'lieux' ? [{ h: 'Code', get: o => o.code, set: (o, v) => { o.code = v; }, w: 12 }] : [{ h: 'Catégorie', get: o => o.cat, set: (o, v) => { o.cat = v; }, w: 14 }]),
        { h: 'Parent (chemin)', list: () => T().filter(n => n.type !== 'loc').map(n => mkPath(n.id)), soft: 1, get: o => o.parent ? mkPath(o.parent) : null, conv: v => { const n = T().find(z => mkPath(z.id) === v || z.id === v || (z.code && z.code === v)); return n ? n.id : '§' + v; }, show: v => mkPath(v) || v, set: (o, v) => { o.parent = v || null; }, fx: 1, w: 44,
          check: (o, v) => { if (!v) return UP[o.type] ? 'parent obligatoire pour ce type' : null; if (v === o.id || under(T(), v, o.id)) return 'boucle : le parent choisi est sous cette ligne'; const pa = node(T(), v); if (pa && RK[o.type] != null && RK[pa.type] != null && RK[pa.type] >= RK[o.type]) return `un(e) ${TY[o.type].toLowerCase()} ne peut pas être sous un(e) ${(TY[pa.type] || pa.type).toLowerCase()} (ordre : ${Object.values(TY).join(' › ')})`; return null; } },
        ro('Chemin complet', o => mkPath(o.id), 50), ro('Équipements', o => EQS().filter(e => (k === 'lieux' ? e.lieu : e.tech) === o.id).length || null, 12)] });
    S.push(treeDef('lieux', 'Lieux (arborescence)', () => GEO().LIEUX, LT, id => path(GEO().LIEUX, id)));
    S.push(treeDef('tech', 'Techniques (arborescence)', () => GEO().TECH, TTY, id => path(GEO().TECH, id)));
    /* Droits par profil : une ligne par droit, une colonne par profil */
    const PK = () => Object.keys(PR()).filter(c => c !== 'admin' && !(PR()[c].d && PR()[c].d.masque));
    S.push({ k: 'drp', name: 'Droits par profil', rows: () => KEYS(), keyOf: o => o.key, canView: () => canK('param.droits.v'), canEdit: () => canK('param.droits.m'), canCreate: false,
      cols: [ro('Onglet', o => o.t, 18), ro('Partie', o => o.p, 34), ro('Action', o => o.a.length === 1 && 'vams'.includes(o.a) ? ({ v: 'Voir', a: 'Ajouter', m: 'Modifier', s: 'Supprimer' })[o.a] : keyLab(o.key).split(' › ').pop(), 34),
        ...PK().map(c => ({ h: 'Profil : ' + profName(c), list: () => ON, get: o => DR.can({ role: c, over: {} }, o.key, true) ? 'Oui' : 'Non', set: (o, v) => { DR.setProf(c, o.key, yes(v)); }, w: 14,
          check: (o, v) => (c === myRole() && !yes(v) && SELF.includes(o.key)) ? 'vous ne pouvez pas retirer ce droit à votre propre profil (vous perdriez l\'accès aux Paramètres)' : null }))] });
    /* Droits individuels : une ligne par exception */
    const exRows = () => { const L = []; UU().forEach(u => { if (u.role === 'admin') return; const G = DR.persG ? DR.persG(u) : {}; Object.entries(G).forEach(([key, e]) => { if (e && typeof e === 'object' && 'v' in e) L.push({ ref: u.id + '|' + key, u, key, v: e.v, fin: e.fin || null }); }); }); return L; };
    S.push({ k: 'dri', name: 'Droits individuels', rows: exRows, keyOf: o => o.ref, canView: () => canK('param.droits.v'), canEdit: () => canK('param.droits.m'), canCreate: true,
      create: () => ({ ref: null, u: null, key: null, v: null, fin: null, _new: true }),
      add: o => { DR.setPers(o.u, o.key, o.v === null ? null : !!o.v, o.fin); },
      need: o => !o.u ? 'personne inconnue ou sans compte (elle doit apparaître dans la liste des utilisateurs)' : o.u.role === 'admin' ? 'pas d\'exception pour un administrateur (il a tous les droits)' : !o.key ? 'droit inconnu' : o.v === undefined ? 'valeur obligatoire (Autorisé, Refusé)' : (o.u.id === myId() && o.v === false && SELF.includes(o.key)) ? 'vous ne pouvez pas vous retirer l\'accès aux Paramètres' : null,
      cols: [{ h: 'Personne', newOnly: 1, list: () => UU().filter(u => u.role !== 'admin').map(u => u.nom).sort((a, b) => a.localeCompare(b, 'fr')), get: o => o.u ? o.u.nom : null, conv: v => { const u = UU().find(z => z.nom === v); return u ? u.id : '§' + v; }, set: (o, v) => { o.u = UU().find(z => z.id === v) || null; }, w: 24 },
        { h: 'Droit', newOnly: 1, list: () => KEYS().map(o => keyLab(o.key)), get: o => o.key ? keyLab(o.key) : null, conv: v => keyByLab(v) || '§' + v, set: (o, v) => { o.key = v; }, w: 60 },
        { h: 'Valeur', list: () => ['Autorisé', 'Refusé', 'Selon le profil'], get: o => o.v === true ? 'Autorisé' : o.v === false ? 'Refusé' : null, set: (o, v) => { const nv = v === 'Autorisé' ? true : v === 'Refusé' ? false : null; if (o._new) { o.v = nv; return; } DR.setPers(o.u, o.key, nv, o.fin); o.v = nv; }, w: 16,
          check: (o, v) => (o.u && o.u.id === myId() && v === 'Refusé' && SELF.includes(o.key)) ? 'vous ne pouvez pas vous retirer l\'accès aux Paramètres' : null },
        { h: 'Jusqu\'au', date: 1, get: o => o.fin, set: (o, v) => { o.fin = v || null; if (!o._new && o.v != null) DR.setPers(o.u, o.key, o.v, o.fin); }, w: 12 },
        ro('Selon le profil', o => o.u && o.key ? (DR.can({ role: o.u.role, over: {} }, o.key, true) ? 'Oui' : 'Non') : null, 14)] });
    return S;
  }
  const GROUPS = [['pers', 'Personnel et organigramme', ['pers']], ['eqp', 'Équipes', ['eqp']], ['lieux', 'Arborescence des lieux', ['lieux']], ['tech', 'Arborescence des techniques', ['tech']], ['droits', 'Droits par profil et droits individuels', ['drp', 'dri']]];
  const XS = { g: null, bk: true };
  const visGroups = () => { const S = defs(); return GROUPS.map(g => [g[0], g[1], g[2].filter(k => S.some(d => d.k === k && d.canView()))]).filter(g => g[2].length); };
  const selKeys = () => { const V = visGroups(); if (!XS.g) XS.g = new Set(V.map(g => g[0])); return V.filter(g => XS.g.has(g[0])).flatMap(g => g[2]); };
  const cell = (c, o) => { const v = c.get(o); return v == null ? '' : v; };

  /* ---------- export ---------- */
  async function exportX(keys, prefix) {
    if (!canX()) return toast('Export non autorisé (Profils et droits › Paramètres › Export / import Excel)');
    let XL; try { XL = await loadX(); } catch (e) { return toast('Export impossible : ' + e.message); }
    keys = keys || selKeys(); if (!keys.length) return toast('Cochez au moins une partie à exporter');
    const ORD = GROUPS.flatMap(g => g[2]), S = defs().filter(d => keys.includes(d.k) && d.canView()).sort((p, q) => ORD.indexOf(p.k) - ORD.indexOf(q.k)), wb = new XL.Workbook(); wb.creator = 'Mini GMAO';
    const rd = wb.addWorksheet('Lisez-moi');
    [['Mini GMAO — export des Paramètres du ' + new Date().toLocaleString('fr-BE')], [''], ['Comment corriger en masse :'],
      ['1. Corrigez les cellules blanches. Les colonnes grises sont des informations (elles ne sont pas réimportées).'],
      ['2. Ne modifiez jamais la colonne « Réf » : elle relie chaque ligne à la base. Réf vide = nouvelle ligne.'],
      ['3. Une ligne supprimée dans Excel ne supprime rien. Pour retirer une personne ou une équipe : Actif = Non.'],
      ['4. Organigramme : « Responsable hiérarchique » et « Responsable fonctionnel » (nom affiché). Une boucle (A → B → A) est refusée.'],
      ['5. Arborescences : « Parent (chemin) » = chemin complet du parent (ex. Horta › A › 2). un niveau ne peut être que sous un niveau supérieur : Site › Bâtiment › Étage › Local ; Technique › Sous-technique.'],
      ['6. Droits par profil : Oui / Non pour chaque profil. Droits individuels : Autorisé, Refusé, ou « Selon le profil » pour supprimer l\'exception.'],
      ['7. Les comptes de connexion ne sont pas créés par l\'import : ouvrez la fiche de la personne et utilisez le bouton de création.'],
      ['8. Réimportez : un aperçu montre chaque modification (avant → après) et les erreurs ; une copie de sécurité est téléchargée avant d\'appliquer. Tout est inscrit dans l\'historique.']].forEach(r => rd.addRow(r));
    rd.getColumn(1).width = 120; rd.getRow(1).font = { bold: true, size: 14 };
    const ls = wb.addWorksheet('Valeurs', { state: 'veryHidden' }); let lcol = 0;
    S.forEach(def => {
      const ws = wb.addWorksheet(def.name, { views: [{ state: 'frozen', xSplit: 1, ySplit: 1 }] }), R = def.rows(), cols = [{ h: 'Réf', key: 1, w: 16 }, ...def.cols];
      ws.columns = cols.map(c => ({ header: c.h + (c.ro && !c.key ? ' (info)' : c.newOnly ? ' (nouvelle ligne)' : ''), width: c.w || 18 }));
      R.forEach(o => ws.addRow(cols.map(c => { if (c.key) return def.keyOf(o); const v = cell(c, o); return c.date && v ? new Date(v + 'T00:00:00Z') : v; })));
      const hr = ws.getRow(1); hr.font = { bold: true }; hr.alignment = { vertical: 'middle', wrapText: true }; hr.height = 32;
      cols.forEach((c, i) => { const col = ws.getColumn(i + 1); if (c.ro || c.key) col.eachCell({ includeEmpty: false }, (ce, rn) => { ce.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rn === 1 ? 'FFD9D9D9' : 'FFF2F2F2' } }; }); else ws.getRow(1).getCell(i + 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCE6F2' } };
        if (c.date) col.numFmt = 'dd/mm/yyyy';
        if (c.list && !c.ro) { const vals = [...new Set(c.list().filter(v => v != null && v !== ''))]; if (vals.length) { lcol++; const L = String.fromCharCode(64 + ((lcol - 1) % 26) + 1), P = lcol > 26 ? String.fromCharCode(64 + Math.floor((lcol - 1) / 26)) : '', cl = P + L;
          ls.getCell(cl + '1').value = c.h; vals.forEach((v, j) => { ls.getCell(cl + (j + 2)).value = v; }); const letter = ws.getColumn(i + 1).letter;
          ws.dataValidations.add(`${letter}2:${letter}${Math.max(R.length + 300, 500)}`, { type: 'list', allowBlank: true, formulae: [`Valeurs!$${cl}$2:$${cl}$${vals.length + 1}`], showErrorMessage: true, errorStyle: 'warning', errorTitle: 'Valeur hors liste', error: 'Cette valeur n\'est pas dans la liste. Elle sera signalée à l\'import.' }); } } });
      ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
      const og = wb.addWorksheet('_orig_' + def.k, { state: 'veryHidden' }); og.addRow(cols.map(c => c.h)); R.forEach(o => og.addRow(cols.map(c => { if (c.key) return String(def.keyOf(o)); const v = cell(c, o); return v == null ? '' : String(v); })));
    });
    const buf = await wb.xlsx.writeBuffer(), blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), name = (prefix || 'Parametres_export_') + new Date().toISOString().slice(0, 10) + (prefix ? '_' + new Date().toTimeString().slice(0, 5).replace(':', 'h') : '') + '.xlsx';
    try { if (matchMedia('(pointer:coarse)').matches && navigator.canShare) { const fl = new File([blob], name, { type: blob.type }); if (navigator.canShare({ files: [fl] })) { await navigator.share({ files: [fl], title: name }); return toast('Fichier partagé : ' + name); } } } catch (e) { if (e && e.name === 'AbortError') return; }
    const l = document.createElement('a'); l.href = URL.createObjectURL(blob); l.download = name; document.body.appendChild(l); l.click(); setTimeout(() => { URL.revokeObjectURL(l.href); l.remove(); }, 4000);
    logJ('Export Excel', `Paramètres : ${S.map(d => d.name).join(', ')}`); toast('Export Excel prêt : ' + name);
  }

  /* ---------- import : lecture, comparaison à trois (export, fichier, base), contrôles ---------- */
  let PLAN = null;
  async function importX(file) {
    if (!canI()) return toast('Import non autorisé (Profils et droits › Paramètres › Export / import Excel › Importer)');
    let XL; try { XL = await loadX(); } catch (e) { return toast('Import impossible : ' + e.message); }
    const wb = new XL.Workbook(); try { await wb.xlsx.load(await file.arrayBuffer()); } catch (e) { return toast('Fichier illisible : ' + (e.message || e)); }
    const P = { sheets: [], file: file.name };
    defs().forEach(def => {
      const ws = wb.getWorksheet(def.name); if (!ws) return;
      const cols = [{ h: 'Réf', key: 1 }, ...def.cols], head = []; ws.getRow(1).eachCell({ includeEmpty: true }, (c, i) => { head[i] = String(txt(c.value) || '').replace(/\s*\((info|nouvelle ligne)\)\s*$/, '').trim(); });
      const idx = {}; cols.forEach(c => { const i = head.indexOf(c.h); if (i > 0) idx[c.h] = i; });
      const sh = { def, changes: [], news: [], errors: [], conflicts: [], rows: 0, denied: !def.canEdit() };
      if (!idx['Réf']) { sh.errors.push('Colonne « Réf » introuvable : feuille ignorée'); P.sheets.push(sh); return; }
      const byKey = new Map(def.rows().map(o => [String(def.keyOf(o)), o]));
      const og = wb.getWorksheet('_orig_' + def.k), ORIG = new Map(); if (og) { const oh = []; og.getRow(1).eachCell({ includeEmpty: true }, (c, i) => { oh[i] = String(txt(c.value) || ''); }); og.eachRow((r, rn) => { if (rn === 1) return; const m = {}; oh.forEach((h, i) => { if (h) m[h] = txt(r.getCell(i).value); }); if (m['Réf']) ORIG.set(String(m['Réf']), m); }); }
      sh.threeWay = !!og;
      const parse = (c, v) => { if (v === undefined) return undefined; if (v === null || v === '') return null; if (c.date) v = iso10(v); else v = String(v instanceof Date ? iso10(v) : v).trim(); if (v != null && c.conv && !(typeof v === 'string' && v.startsWith('§'))) v = c.conv(v); return v; };
      ws.eachRow({ includeEmpty: false }, (row, rn) => {
        if (rn === 1) return; const g = h => idx[h] ? txt(row.getCell(idx[h]).value) : undefined;
        const ref = g('Réf'), vals = {}; let any = false;
        def.cols.forEach(c => { if (c.ro) return; const v = parse(c, g(c.h)); if (v === undefined) return; if (v !== null) any = true; vals[c.h] = v; });
        if (!ref && !any) return; sh.rows++;
        if (!ref) { if (!def.canCreate) { sh.errors.push(`Ligne ${rn} : pas de nouvelle ligne possible dans cette feuille`); return; } const bad = def.cols.find(c => typeof vals[c.h] === 'string' && vals[c.h].startsWith('§')); if (bad) { sh.errors.push(`Ligne ${rn} (nouvelle) : « ${vals[bad.h].slice(1)} » n'est pas une valeur permise pour « ${bad.h} »`); return; } sh.news.push({ rn, vals }); return; }
        const o = byKey.get(String(ref)); if (!o) { sh.errors.push(`Ligne ${rn} : Réf « ${ref} » inconnue (ne modifiez pas la colonne Réf ; nouvelle ligne = Réf vide)`); return; }
        def.cols.forEach(c => { if (c.ro || c.newOnly || vals[c.h] === undefined) return; const nv = vals[c.h];
          if (typeof nv === 'string' && nv.startsWith('§')) { sh.errors.push(`Ligne ${rn} (${o.aff || o.nom || ref}) : « ${nv.slice(1)} » n'est pas une valeur permise pour « ${c.h} »`); return; }
          if (c.list && !c.soft && !c.conv && nv != null && !c.list().includes(nv)) { sh.errors.push(`Ligne ${rn} (${o.aff || o.nom || ref}) : « ${nv} » n'est pas une valeur permise pour « ${c.h} »`); return; }
          const curRaw = c.get(o), cur = parse(c, curRaw == null ? null : String(curRaw));
          const om = ORIG.get(String(ref)); if (om && c.h in om) { const ov = parse(c, om[c.h]); if (String(ov ?? '') === String(nv ?? '')) return; if (String(cur ?? '') !== String(ov ?? '')) { sh.conflicts.push(`${o.aff || o.nom || ref} · ${c.h} : modifié dans l'appli depuis l'export (maintenant « ${curRaw ?? '—'} ») — non appliqué`); return; } }
          if (String(cur ?? '') === String(nv ?? '')) return;
          const er = c.check && c.check(o, nv); if (er) { sh.errors.push(`Ligne ${rn} (${o.aff || o.nom || ref}) : ${er}`); return; }
          sh.changes.push({ o, c, ref: o.aff || o.nom || (o.key ? keyLab(o.key) : ref), old: curRaw, nv }); });
      });
      if (def.k === 'drp') { sh.warns = []; const on = (c, k) => { const ch = sh.changes.find(x => x.o.key === k && x.c.h === 'Profil : ' + profName(c)); return ch ? yes(ch.nv) : DR.can({ role: c, over: {} }, k, true); };
        sh.changes.forEach(ch => { if (!yes(ch.nv) || /\.v$/.test(ch.o.key)) return; const c = Object.keys(PR()).find(z => 'Profil : ' + profName(z) === ch.c.h), pv = ch.o.key.split('.').slice(0, 2).join('.') + '.v'; if (c && !on(c, pv)) sh.warns.push(`${profName(c)} · ${keyLab(ch.o.key)} : sans effet tant que « Voir » de cette partie est à Non pour ce profil (ligne ${keyLab(pv)})`); }); }
      P.sheets.push(sh);
    });
    if (!P.sheets.length) return toast('Aucune feuille reconnue (Personnel, Équipes, Lieux, Techniques, Droits par profil, Droits individuels)');
    PLAN = P; preview();
  }
  const modal = h => { $('#modal').innerHTML = `<div class="modal"><div class="sheet" role="dialog" aria-modal="true" style="max-width:820px">${h}</div></div>`; };
  const close = () => { $('#modal').innerHTML = ''; };
  function preview() {
    const P = PLAN, tot = P.sheets.reduce((s, h) => s + (h.denied ? 0 : h.changes.length + h.news.length), 0), errs = P.sheets.reduce((s, h) => s + h.errors.length, 0);
    const show = (c, v) => v == null || v === '' ? '—' : String(c.show ? c.show(v) : v).slice(0, 70);
    modal(`<h2>Aperçu de l'import</h2><p class="mut">${esc(P.file)} · ${tot} modification(s) à appliquer${errs ? ' · <b style="color:var(--bad)">' + errs + ' erreur(s) : ces lignes seront ignorées</b>' : ''}</p>
      ${P.sheets.map(h => `<div class="card" style="margin:10px 0 0;padding:12px"><div class="row" style="gap:8px;flex-wrap:wrap"><h3 style="margin:0">${esc(h.def.name)}</h3><span class="sp"></span><span class="tag s-afaire">${h.changes.length} cellule(s)</span><span class="tag s-real">${h.news.length} nouvelle(s)</span>${h.errors.length ? `<span class="tag s-retard">${h.errors.length} erreur(s)</span>` : ''}</div>
        ${h.denied ? '<div class="alert w">Votre profil ne permet pas de modifier cette partie : elle sera ignorée.</div>' : ''}
        ${h.changes.length ? `<table class="stack" style="margin-top:6px"><thead><tr><th>Ligne</th><th>Colonne</th><th>Avant</th><th>Après</th></tr></thead><tbody>${h.changes.slice(0, 200).map(c => `<tr><td><b>${esc(c.ref)}</b></td><td>${esc(c.c.h)}</td><td class="mut">${esc(c.old == null || c.old === '' ? '—' : String(c.old).slice(0, 70))}</td><td><b style="color:var(--pri)">${esc(show(c.c, c.nv))}</b></td></tr>`).join('')}</tbody></table>${h.changes.length > 200 ? `<p class="mut">… et ${h.changes.length - 200} autre(s)</p>` : ''}` : ''}
        ${h.news.length ? `<p><b>Nouvelles lignes :</b> ${esc(h.news.slice(0, 10).map(n => [n.vals['Prénom'], n.vals['Nom']].filter(Boolean).join(' ') || n.vals['Droit'] || 'ligne ' + n.rn).join(' · '))}${h.news.length > 10 ? '…' : ''}</p>` : ''}
        ${h.conflicts.length ? `<div class="alert w" style="margin-top:6px"><b>${h.conflicts.length} conflit(s)</b> : modifié(s) dans l'appli depuis l'export, non appliqué(s).<ul style="margin:4px 0 0 18px">${h.conflicts.slice(0, 15).map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''}
        ${(h.warns || []).length ? `<div class="alert w" style="margin-top:6px"><b>À savoir</b><ul style="margin:4px 0 0 18px">${h.warns.slice(0, 15).map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''}
        ${h.threeWay ? '' : '<p class="mut">Fichier sans copie d\'origine (pas exporté par la Mini GMAO) : toute cellule différente de l\'appli est considérée comme une modification.</p>'}
        ${h.errors.length ? `<ul style="margin:6px 0 0 18px;color:var(--bad)">${h.errors.slice(0, 30).map(e => `<li>${esc(e)}</li>`).join('')}${h.errors.length > 30 ? `<li>… et ${h.errors.length - 30} autre(s)</li>` : ''}</ul>` : ''}</div>`).join('')}
      ${tot ? `<label class="row" style="min-height:44px;gap:8px;margin-top:10px"><input type="checkbox" id="px_bk" ${XS.bk ? 'checked' : ''} style="width:22px;height:22px"> Télécharger d'abord une copie de sécurité des parties concernées (état avant l'import) — recommandé</label>
      <div class="alert w" style="margin-top:6px">L'import ne supprime aucune ligne. Les comptes de connexion ne sont pas créés : une personne passée à « Accès = Oui » doit encore recevoir son compte (fiche › bouton de création). Un accès passé à « Non » est coupé.</div>` : ''}
      <div id="px_w"></div><div class="row" style="margin-top:14px;gap:8px"><button class="btn sec" data-px="x">Annuler</button><span class="sp"></span><button class="btn" data-px="ok" ${tot ? '' : 'disabled'}>Appliquer ${tot} modification(s)</button></div>`);
  }
  async function applySafe(b) {
    const P = PLAN; if (!P) return;
    if (XS.bk) { const keys = P.sheets.filter(h => !h.denied && (h.changes.length || h.news.length)).map(h => h.def.k); const w = $('#px_w'); if (w) w.innerHTML = '<p class="mut">Copie de sécurité en cours…</p>';
      try { await exportX(keys, 'Parametres_copie_avant_import_'); } catch (e) { if (!window.confirm('La copie de sécurité a échoué (' + (e.message || e) + '). Appliquer quand même ?')) { if (b) b.disabled = false; return; } } }
    apply();
  }
  function apply() {
    const P = PLAN; if (!P) return; let nc = 0, nn = 0; const late = [], cut = [], open = [];
    const accBefore = new Map(PP().map(p => [p.id, !!p.acces && p.actif !== false]));
    P.sheets.forEach(h => { if (h.denied) return; const touched = new Set();
      [...h.changes.filter(c => !c.c.fx), ...h.changes.filter(c => c.c.fx)].forEach(c => { const er = c.c.check && c.c.check(c.o, c.nv); if (er) { late.push(`${h.def.name} · ${c.ref} · ${c.c.h} : ${er}`); return; } c.c.set(c.o, c.nv); touched.add(c.o); nc++; });
      touched.forEach(o => { if (h.def.after) h.def.after(o, false); });
      h.news.forEach(n => { const o = h.def.create(); const put = fx => h.def.cols.forEach(c => { if (c.ro || !!c.fx !== fx) return; const v = n.vals[c.h]; if (v === undefined || v === null) return; c.set(o, v); });
        put(false); const er = h.def.need && h.def.need(o, n.vals); if (er) { late.push(`${h.def.name} · nouvelle ligne ${n.rn} : ${er}`); return; }
        const bad = h.def.cols.find(c => !c.ro && n.vals[c.h] != null && c.check && c.check(o, n.vals[c.h])); if (bad) { late.push(`${h.def.name} · nouvelle ligne ${n.rn} : ${bad.check(o, n.vals[bad.h])}`); return; }
        h.def.add(o); put(true); if (h.def.after) h.def.after(o, true); nn++; });
    });
    /* accès : un accès coupé (Accès = Non ou Actif = Non) désactive le compte ; un accès ouvert attend le bouton de création */
    PP().forEach(p => { const now = !!p.acces && p.actif !== false, was = accBefore.get(p.id); if (was === undefined) { if (now) open.push(p); return; } if (was && !now) cut.push(p); if (!was && now) open.push(p); });
    logJ('Import Excel', `Paramètres ${P.file} : ${nc} cellule(s) modifiée(s), ${nn} ligne(s) ajoutée(s)`);
    PLAN = null;
    if (window.SYNC) SYNC.run();
    (async () => { let nd = 0; if (cut.length && window.DB && DB.compte && canK('param.comptes.desact')) { try { if (window.SYNC) { await SYNC.idle(); await SYNC.run(); await SYNC.idle(); } } catch (e) { /* synchro en cours */ }
        for (const p of cut) { try { const e = await DB.compte('etat', p.id); if (e.existe && !e.desactive) { await DB.compte('desactiver', p.id); nd++; logJ('Compte désactivé', p.aff + ' (import Excel)'); } } catch (e) { late.push(`Compte de ${p.aff} non désactivé : ${e.message || e}`); } } }
      modal(`<h2>Import appliqué</h2><p><b>${nc}</b> modification(s), <b>${nn}</b> nouvelle(s) ligne(s). Tout est inscrit dans l'historique.</p>
        ${nd ? `<div class="alert ok">${nd} compte(s) de connexion désactivé(s) : ${esc(cut.map(p => p.aff).join(', '))}.</div>` : ''}
        ${open.length ? `<div class="alert w"><b>Comptes à créer (${open.length})</b> : ${esc(open.map(p => p.aff).join(', '))}.<br>Ouvrez chaque fiche (Paramètres › Personnes) et utilisez le bouton de création du compte : le mot de passe provisoire s'affiche alors.</div>` : ''}
        ${late.length ? `<div class="alert bad"><b>${late.length} ligne(s) non appliquée(s)</b><ul style="margin:4px 0 0 18px">${late.slice(0, 20).map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''}
        <div class="row" style="margin-top:12px"><span class="sp"></span><button class="btn" data-px="done">Fermer</button></div>`);
      setTimeout(() => { if (!$('#modal .sheet') && X.refresh) X.refresh(); }, 0); })();
  }

  /* ---------- page Paramètres › Export / import ---------- */
  function render() {
    const V = visGroups(); selKeys();
    if (!canX() && !canI()) return `<div class="card"><h2>Export / import Excel</h2><div class="alert w">Votre profil n'a pas accès à l'export / import. Droits : Profils et droits › Paramètres › Export / import Excel.</div></div>`;
    return `<div class="card"><h2>Corriger en masse avec Excel</h2><p class="mut">Pour les grandes quantités : personnel et organigramme, équipes, arborescences des lieux et des techniques, droits.</p>
      <ol style="margin:4px 0 0 18px"><li><b>Cocher</b> les parties, puis exporter : une feuille par partie.</li><li><b>Corriger ou ajouter</b> dans Excel : cellules blanches, listes déroulantes ; Réf vide = nouvelle ligne.</li><li><b>Importer</b> : aperçu de chaque modification et des erreurs ; copie de sécurité téléchargée juste avant d'appliquer.</li></ol>
      ${canX() ? `<h3 style="margin-top:14px">Parties à exporter</h3>${V.map(g => `<label class="row" style="min-height:44px;gap:8px"><input type="checkbox" data-pxg="${g[0]}" ${XS.g.has(g[0]) ? 'checked' : ''} style="width:22px;height:22px"> <span><b>${esc(g[1])}</b> <span class="mut">· ${esc(defs().filter(d => g[2].includes(d.k)).map(d => d.name + ' (' + d.rows().length + ')').join(', '))}</span></span></label>`).join('')}` : ''}
      <ul class="mut" style="margin:8px 0 0 18px"><li>Rien n'est supprimé : une personne ou une équipe se retire avec Actif = Non.</li><li>Organigramme : une boucle (A → B → A) est refusée. Arborescences : un niveau va sous un niveau supérieur (Site › Bâtiment › Étage › Local ; Technique › Sous-technique).</li><li>Vous ne pouvez pas retirer votre propre accès aux Paramètres ni changer votre propre profil ; seul un administrateur gère le profil Administrateur.</li><li>Les comptes de connexion ne sont pas créés par l'import (bouton dans la fiche de la personne). Un accès passé à Non est coupé.</li></ul>
      <div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap">${canX() ? '<button class="btn" data-px="exp">📤 Exporter en Excel</button>' : ''}${canI() ? '<label class="btn sec" style="cursor:pointer">📥 Importer un fichier Excel<input type="file" id="pximp" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" style="display:none"></label>' : ''}</div>
      ${canI() ? '' : '<p class="mut" style="margin-top:8px">Import réservé : droit « Importer depuis Excel » (Profils et droits › Paramètres).</p>'}</div>`;
  }
  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('[data-px]'); if (!b) return; ev.preventDefault(); ev.stopPropagation();
    const k = b.dataset.px;
    if (k === 'exp') return void exportX();
    if (k === 'x') { PLAN = null; return close(); }
    if (k === 'done') { close(); if (X.refresh) X.refresh(); return; }
    if (k === 'ok') { if (b.disabled) return; b.disabled = true; return void applySafe(b); }
  }, true);
  document.addEventListener('change', ev => {
    const t = ev.target; if (t.id === 'px_bk') { XS.bk = t.checked; return; }
    if (t.dataset && t.dataset.pxg) { selKeys(); if (t.checked) XS.g.add(t.dataset.pxg); else XS.g.delete(t.dataset.pxg); return; }
    if (t.id === 'pximp' && t.files[0]) { const f = t.files[0]; t.value = ''; importX(f); }
  }, true);
  return { init, render, exportX, _defs: defs };
})();
