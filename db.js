/* Mini GMAO · couche base de données (étape B2.1 : connexion + lecture)
   Charge toutes les tables autorisées pour la personne connectée et les transforme
   dans les structures utilisées par les écrans de la maquette. */
window.DB = (() => {
  const cfg = window.GMAO_CONFIG;
  const sb = window.supabase.createClient(cfg.url, cfg.key, { auth: { persistSession: true, autoRefreshToken: true } });
  const ETAT = { 'En cours': 's-cours', 'Réalisée': 's-real', 'Clôturée': 's-clos', 'Annulée': 's-plan', 'À reprendre': 's-retard' };
  const etatOf = t => t ? [t, ETAT[t] || (t.startsWith('En attente') ? 's-att' : 's-plan')] : null;
  const hm = t => t ? String(t).slice(0, 5) : null;

  async function all(table, order) {
    const out = []; const N = 1000;
    for (let a = 0; ; a += N) {
      let q = sb.from(table).select('*').range(a, a + N - 1); if (order) q = q.order(order);
      const { data, error } = await q;
      if (error) throw new Error(`${table} : ${error.message}`);
      out.push(...data); if (data.length < N) break;
    }
    return out;
  }

  async function session() { const { data } = await sb.auth.getSession(); return data.session; }
  async function login(email, pw) { const { data, error } = await sb.auth.signInWithPassword({ email, password: pw }); if (error) throw error; return data.session; }
  async function logout() { await sb.auth.signOut(); }

  /* ---------- chargement complet ---------- */
  async function load(progress) {
    const step = (t) => progress && progress(t);
    const s = await session(); const uid = s.user.id;
    step('Profils et personnes');
    const [profils, personnes, parametres] = await Promise.all([all('profils'), all('personnes', 'aff'), all('parametres')]);
    const moiRow = personnes.find(p => p.user_id === uid);
    if (!moiRow) return { orphan: true, email: s.user.email };
    step('Lieux, techniques, plans, rondes');
    const [lieux, techniques, plans, rcfg] = await Promise.all([all('lieux'), all('techniques'), all('plans'), all('rondes_config', 'ordre')]);
    step('Équipements');
    const equipements = await all('equipements', 'id');
    step('Interventions');
    const [interventions, sessions, materiel, anomalies, ots] = await Promise.all([all('interventions', 'ref'), all('sessions', 'debut'), all('materiel_intervention'), all('anomalies', 'ref'), all('ordres_travail', 'ref')]);
    step('Rondes');
    const rondes = await all('rondes', 'date_ronde');
    step('Outillage');
    const [outils, affect, emprunts, epi, epc, cons, mvt, fiches] = await Promise.all([all('outils', 'ref'), all('outils_affectations', 'id'), all('emprunts'), all('epi_dotations'), all('epc'), all('consommables', 'ref'), all('mouvements_stock', 'at'), all('fiches_outillage')]);
    step('Mise en forme');

    const P = Object.fromEntries(personnes.map(p => [p.id, p]));
    const aff = id => id ? (P[id]?.aff || null) : null;
    const par = k => parametres.find(x => x.cle === k)?.valeur;

    const PROF = Object.fromEntries(profils.map(p => [p.code, { n: p.nom, d: p.droits }]));
    const USERS = personnes.filter(p => p.user_id || p.email).map(p => ({ id: p.id, nom: p.aff, role: p.profil || 'tech', equipe: p.equipe || '', metier: p.metier || '', actif: p.actif, fin: p.fin, email: p.email, lie: !!p.user_id, over: p.droits_part || {} }));
    const me = USERS.find(u => u.id === moiRow.id);

    const EQ = equipements.map(e => ({ id: e.id, idn: e.idn, nom: e.nom, cat: e.cat, tech: e.technique_id, lieu: e.lieu_id, bat: e.bat, etage: e.etage, local: e.local, marque: e.marque, modele: e.modele, serie: e.serie, mes: e.mise_service, statut: e.statut, h: e.duree_h, consigne: e.consigne, st: e.sous_traite }));
    const EQM = Object.fromEntries(EQ.map(e => [e.id, e]));
    const ses = {}; sessions.forEach(x => (ses[x.intervention_id] = ses[x.intervention_id] || []).push({ deb: Date.parse(x.debut), fin: x.fin ? Date.parse(x.fin) : null, qui: (x.presents || []).map(aff).filter(Boolean) }));
    const mat = {}; materiel.forEach(m => (mat[m.intervention_id] = mat[m.intervention_id] || []).push({ a: m.action, n: m.article, q: +m.quantite, libre: m.libre, m: m.saisie, ref: m.ref }));
    const rems = {}; anomalies.filter(a => a.intervention_id).forEach(a => (rems[a.intervention_id] = rems[a.intervention_id] || []).push({ t: a.texte, e: a.etat, an: a.ref }));
    const INT = interventions.map(i => ({ id: i.id, ref: i.ref, eq: i.equipement_id ? EQM[i.equipement_id] || null : null, type: i.type, sous: i.sous_type, titre: i.titre, lieu: i.lieu, prio: i.priorite, bi: i.bi, pid: i.plan_id, plan: i.date_prevue, cin: hm(i.heure_debut), cren: i.creneau, h: i.duree_h, consigne: i.consigne,
      t1: aff(i.t1), t2: aff(i.t2), pres: (i.presents || []).map(aff).filter(Boolean), real: i.date_realisee, etat: etatOf(i.etat), ot: i.ot_id, dupDe: i.copie_de, prev: i.precedente, next: i.suivante, lmra: i.lmra_heure, lmraAns: i.lmra, rep: i.reponses || {}, sig: i.signature, clos: i.cloture, annul: i.annulation, refus: i.refus, att: i.attente, hist: i.historique,
      sessions: ses[i.id] || [], mat: mat[i.id] || [], rems: rems[i.id] || [], photos: [], scans: [] }));
    const ANOM = anomalies.map(a => ({ id: a.ref, uuid: a.id, eq: a.equipement_id ? EQM[a.equipement_id] || null : null, eqNom: a.equipement_nom, txt: a.texte, etat: a.etat, sig: a.signale, sigApprox: a.signale_approx, res: a.resolu, src: a.source })).sort((a, b) => b.id.localeCompare(a.id));
    const PERS = personnes.map(p => ({ id: p.id, aff: p.aff, prenom: p.prenom || '', nom: p.nom || '', statut: p.statut, metier: p.metier || '', equipe: p.equipe || '', langue: p.langue, col: p.couleur || '#cfd8e3', plan: p.planifiable, actif: p.actif, fin: p.fin, alias: p.alias || [], user: p.user_id ? p.id : null, src: p.source || '', email: p.email, profil: p.profil, droits: p.droits_part || {} }));
    const GEO = { LIEUX: lieux.map(l => ({ id: l.id, type: l.type, nom: l.nom, code: l.code || undefined, parent: l.parent })), TECH: techniques.map(t => ({ id: t.id, type: t.type, nom: t.nom, cat: t.cat || undefined, parent: t.parent })) };
    const PL = plans.map(p => ({ id: p.id, nom: p.nom, cat: p.cat, kind: p.type, perio: p.periodicite, duree: p.duree_h ?? '', actif: p.actif, cons: p.consignes || '', rev: p.revision, points: p.points || [] }));
    const RCFG = { order: rcfg.filter(r => r.actif).map(r => r.id), forms: Object.fromEntries(rcfg.map(r => [r.id, r.def])) };
    const HIST = rondes.map(r => ({ id: r.id, ref: r.ref, form: r.form, date: r.date_ronde, heure: r.heure || '', par: aff(r.par) || '', note: r.note || '', vals: r.valeurs || {}, ts: r.horodatage || {}, rows: r.lignes || [], appels: r.appels || {}, eq: r.equipements || {}, nf: r.nb_valeurs || 0, total: r.nb_total || 0, alerts: r.alertes || [], sel: r.sel, modif: r.modif, src: r.source }));
    const OTS = ots.map(o => ({ id: o.id, ref: o.ref, titre: o.titre, date: o.date_prevue, cren: o.creneau, cree: o.cree_le, par: aff(o.cree_par) || '' }));
    const OUT = { __db: true, L: par('outillage_listes') || {},
      CAT: outils.map(c => ({ ref: c.ref, fr: c.fr, nl: c.nl, fam: c.famille, type: c.type, aff: c.affectation, lieu: c.lieu, cat: c.categorie, scat: c.sous_categorie, d2: c.generique, mod: c.modele, marque: c.marque, etalReq: c.etalonnage_requis ? 'Oui' : 'Non', etal: c.etalonnage, etat: c.etat || 'Bon', arch: c.archive })),
      AFF: affect.map(a => ({ id: a.id, src: a.source, tech: a.personne, ref: a.ref, fr: a.fr, nl: a.nl, met: a.metier, aff: a.affectation, q: a.quantite, in: a.entree, out: a.sortie, st: a.statut, lieu: a.lieu, rem: a.remarque, cree: a.cree, modif: a.modif })),
      EMP: emprunts.map(e => ({ id: e.id, enc: (e.encode_le || '').slice(0, 16).replace('T', ' '), ref: e.ref, desc: e.ref, qui: e.qui, sortie: e.sortie, prev: e.retour_prevu, reel: e.retour_reel, st: e.statut, es: e.etat_sortie, er: e.etat_retour, int: e.intervention_txt, intId: e.intervention_id, com: e.commentaire, par: e.par })),
      EPID: epi.map(x => ({ id: x.id, qui: x.personne, ref: x.ref, taille: x.taille, remis: x.remis, fin: x.fin, rem: x.remarque || '' })),
      EPC: epc.map(x => ({ id: x.id, nom: x.nom, ref: x.ref, lieu: x.lieu, q: x.quantite, ctrl: x.controle, etat: x.etat, rem: x.remarque || '' })),
      CONS: cons.map(x => ({ id: x.id, ref: x.ref, nom: x.nom, emp: x.emplacement, qte: +x.quantite, min: +x.seuil, u: x.unite })),
      MVT: mvt.slice().reverse().map(m => ({ at: (m.at || '').slice(0, 16).replace('T', ' '), ref: m.ref, nom: cons.find(c => c.ref === m.ref)?.nom || m.ref, q: +m.quantite, u: cons.find(c => c.ref === m.ref)?.unite || '', qui: aff(m.par) || '', src: m.origine || '', intId: m.intervention_id, reste: m.reste })),
      FICHES: fiches.map(f => ({ id: f.id, tech: f.personne, date: f.date_fiche, lang: f.langue, ...(f.contenu || {}) })) };
    return { me, USERS, PROF, SET: par('general') || {}, LMRA: par('lmra') || [], EQ, INT, ANOM, PERS, GEO, PL, RCFG, HIST, OTS, OUT,
      counts: { equipements: EQ.length, interventions: INT.length, anomalies: ANOM.length, rondes: HIST.length, outils: OUT.CAT.length } };
  }
  return { sb, session, login, logout, load, onAuth: f => sb.auth.onAuthStateChange(f) };
})();
