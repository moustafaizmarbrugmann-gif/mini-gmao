/* Mini GMAO · couche base de données (B2.1 connexion + lecture ; B2.4 cache sur l'appareil, fichiers, sauvegarde)
   Charge toutes les tables autorisées pour la personne connectée et les transforme
   dans les structures utilisées par les écrans de la maquette. */
window.DB = (() => {
  const cfg = window.GMAO_CONFIG;
  const sb = window.supabase.createClient(cfg.url, cfg.key, { auth: { persistSession: true, autoRefreshToken: true } });
  const ETAT = { 'En cours': 's-cours', 'Réalisée': 's-real', 'Clôturée': 's-clos', 'Annulée': 's-plan', 'À reprendre': 's-retard' };
  const etatOf = t => t ? [t, ETAT[t] || (t.startsWith('En attente') ? 's-att' : 's-plan')] : null;
  const hm = t => t ? String(t).slice(0, 5) : null;

  /* ---------- stockage local (IndexedDB) : cache des données, file d'attente, fichiers à envoyer ---------- */
  let idbP = null;
  const idb = () => idbP || (idbP = new Promise((res, rej) => { const r = indexedDB.open('mini-gmao', 1); r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('uploads'); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
  async function kv(store, key, val, del) { try { const db = await idb(); return await new Promise((res, rej) => { const tx = db.transaction(store, val === undefined && !del ? 'readonly' : 'readwrite'); const os = tx.objectStore(store); const rq = del ? os.delete(key) : val === undefined ? os.get(key) : os.put(val, key); rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); }); } catch (e) { return undefined; } }
  async function kvKeys(store) { try { const db = await idb(); return await new Promise(res => { const rq = db.transaction(store).objectStore(store).getAllKeys(); rq.onsuccess = () => res(rq.result || []); rq.onerror = () => res([]); }); } catch (e) { return []; } }
  const isNet = e => !e ? false : (e instanceof TypeError) || /fetch|network|Failed to fetch|Load failed|NetworkError/i.test(e.message || String(e));
  let RAW = null, UID = null, rawTimer = null;
  const saveRaw = () => { clearTimeout(rawTimer); rawTimer = setTimeout(() => { if (RAW && UID) kv('kv', 'raw:' + UID, { at: Date.now(), raw: RAW }); }, 1500); };
  function applyOp(op) {
    if (!RAW) return; const L = RAW[op.t] = RAW[op.t] || [];
    if (op.kind === 'replace') { for (let k = L.length - 1; k >= 0; k--) if (String(L[k][op.child]) === String(op.val)) L.splice(k, 1); L.push(...op.rows); }
    else if (op.kind === 'delete') { const k = L.findIndex(r => String(r[op.key]) === String(op.val)); if (k >= 0) L.splice(k, 1); }
    else if (op.kind === 'append') L.push(...op.rows);
    else { const k = L.findIndex(r => String(r[op.key]) === String(op.row[op.key])); if (k >= 0) Object.assign(L[k], op.row); else L.push({ ...op.row }); }
    saveRaw();
  }
  /* fichiers : envoi au bucket privé « fichiers », avec file d'attente hors réseau */
  const LOCAL = {}, SIGNED = {}, FAIL = {};
  async function queueUpload(path, blob) { LOCAL[path] = URL.createObjectURL(blob); await kv('uploads', path, blob); pumpUploads(); return LOCAL[path]; }
  let pumping = false;
  async function pumpUploads() {
    if (pumping || !navigator.onLine) return; pumping = true;
    try { for (const path of await kvKeys('uploads')) { const blob = await kv('uploads', path); if (!blob) continue;
      let { error } = await sb.storage.from('fichiers').upload(path, blob, { upsert: false, contentType: blob.type || 'application/octet-stream' });
      if (error && isNet(error)) break; if (error && /exist|duplicate/i.test(error.message)) error = null; await kv('uploads', path, undefined, true); if (error) console.warn('upload', path, error.message); } } catch (e) { }
    pumping = false;
  }
  async function fileUrl(path) {
    if (LOCAL[path]) return LOCAL[path]; const c = SIGNED[path]; if (c && c.exp > Date.now()) return c.url;
    if (FAIL[path] > Date.now()) return null;
    const { data, error } = await sb.storage.from('fichiers').createSignedUrl(path, 3600); if (error || !data) { FAIL[path] = Date.now() + 30000; return null; }
    SIGNED[path] = { url: data.signedUrl, exp: Date.now() + 3300e3 }; return data.signedUrl;
  }
  let hyd = false;
  async function hydrate(root = document) {
    if (hyd) return; hyd = true;
    try { for (const el of root.querySelectorAll('[data-fpath]:not([data-fok])')) { const u = await fileUrl(el.dataset.fpath).catch(() => null); if (!u) { el.title = 'Fichier pas encore disponible (hors réseau ou en cours d\'envoi)'; continue; } el.dataset.fok = 1; if (el.tagName === 'IMG') el.src = u; else el.href = u; } } finally { hyd = false; }
  }
  async function pendingUploads() { return (await kvKeys('uploads')).length; }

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

  async function session() {
    try { const { data } = await sb.auth.getSession(); if (data.session) return data.session; } catch (e) { }
    /* hors réseau : le jeton n'a pas pu être renouvelé, on garde l'identité enregistrée sur l'appareil */
    try { const k = Object.keys(localStorage).find(x => /^sb-.*-auth-token$/.test(x)); const v = k && JSON.parse(localStorage.getItem(k)); const u = v && (v.user || v.currentSession?.user); if (u) return { user: u, horsReseau: true }; } catch (e) { }
    return null;
  }
  async function login(email, pw) { const { data, error } = await sb.auth.signInWithPassword({ email, password: pw }); if (error) throw error; return data.session; }
  /* B3.17 : connexion par identifiant (alias) ; la fonction « connexion » chez Supabase vérifie et renvoie la session, sans jamais révéler l'e-mail */
  async function loginId(ident, pw) {
    const { data, error } = await sb.functions.invoke('connexion', { body: { identifiant: ident, password: pw } });
    if (error) { let m = error.message; try { const j = await error.context.json(); if (j?.error) m = j.error; } catch (e) {} if (/Failed to send|fetch/i.test(m)) m = 'Connexion par identifiant indisponible (fonction « connexion » pas encore installée chez Supabase). Utilisez votre e-mail.'; throw new Error(m); }
    if (!data?.access_token) throw new Error(data?.error || 'Identifiant ou mot de passe incorrect.');
    const { data: s, error: e2 } = await sb.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token }); if (e2) throw e2; return s.session;
  }
  /* B3.44 : déconnexion possible même sans réseau — on essaie de prévenir le serveur (5 s max), puis on efface toujours la session de l'appareil */
  async function logout() {
    try { const r = await Promise.race([sb.auth.signOut(), new Promise(res => setTimeout(() => res({ error: 'timeout' }), 5000))]); if (r && r.error) throw r.error; }
    catch (e) { try { await Promise.race([sb.auth.signOut({ scope: 'local' }), new Promise(res => setTimeout(res, 1500))]); } catch (e2) { } }
    try { Object.keys(localStorage).filter(k => /^sb-.*-auth-token/.test(k)).forEach(k => localStorage.removeItem(k)); } catch (e) { }
  }

  /* ---------- chargement complet ---------- */
  const TABLES = [['profils'], ['personnes', 'aff'], ['parametres'], ['lieux'], ['techniques'], ['plans'], ['rondes_config', 'ordre'], ['equipements', 'id'], ['interventions', 'ref'], ['sessions', 'debut'], ['materiel_intervention'], ['anomalies', 'ref'], ['ordres_travail', 'ref'], ['rondes', 'date_ronde'], ['fichiers', 'created_at'], ['outils', 'ref'], ['outils_affectations', 'id'], ['emprunts'], ['epi_dotations'], ['epc'], ['consommables', 'ref'], ['mouvements_stock', 'at'], ['fiches_outillage'], ['sous_traitants', 'nom'], ['st_contacts', 'nom'], ['st_contrats', 'created_at'], ['st_contrats_fin'], ['st_liens'], ['st_documents', 'created_at'], ['st_evaluations'], ['st_couts', 'date_cout'], ['equipes', 'nom'], ['equipe_lieux'], ['equipe_techniques'], ['equipe_membres'], ['ronde_vues', 'nom'], ['horaires', 'ordre'], ['prestations', 'jour'], ['jours_fermes', 'jour'], ['conges_demandes', 'du'], ['conges_soldes', 'annee'], ['out_listes', 'ordre'], ['out_lieux', 'id'], ['out_fournisseurs', 'nom'], ['out_articles', 'id'], ['out_exemplaires', 'id'], ['out_mouvements', 'at'], ['out_seuils', 'id'], ['out_parametres', 'cle'], ['out_demandes', 'cree'], ['out_commandes', 'cree'], ['out_controles', 'date_ctrl'], ['out_reservations', 'du'], ['out_plans_conso', 'id'], ['out_version', 'cle'], ['notifications', 'cree']];
  /* B3.22 : tables facultatives (script 19 pas encore exécuté → l'appli fonctionne sans prestations) */
  const OPT = new Set(['horaires', 'prestations', 'jours_fermes']), OPT2 = new Set(['conges_demandes', 'conges_soldes']), OPT3 = new Set(['out_listes', 'out_lieux', 'out_fournisseurs', 'out_articles', 'out_exemplaires']), OPT4 = new Set(['out_mouvements', 'out_seuils', 'out_parametres']), OPT6 = new Set(['out_version', 'notifications']), OPT5 = new Set(['out_demandes', 'out_commandes', 'out_controles', 'out_reservations', 'out_plans_conso']); /* B3.46 : script 25 · B3.47 : script 26 */
  async function fetchRaw(step) {
    const raw = {}; const groups = [[0, 3, 'Profils et personnes'], [3, 7, 'Lieux, plans, rondes'], [7, 8, 'Équipements'], [8, 13, 'Interventions'], [13, 15, 'Rondes et fichiers'], [15, 24, 'Outillage'], [24, 31, 'Sous-traitance'], [31, 36, 'Équipes et vues'], [36, 39, 'Prestations'], [39, 41, 'Congés'], [41, 46, 'Outillage (catalogue)'], [46, 49, 'Outillage (stock)'], [49, 54, 'Outillage (achats, contrôles)'], [54, 55, 'Version du schéma'], [55, 56, 'Notifications']];
    for (const [a, b, lab] of groups) { step(lab); const part = await Promise.all(TABLES.slice(a, b).map(([t, o]) => OPT6.has(t) ? all(t, o).catch(e => { if (isNet(e)) throw e; return []; }) : OPT5.has(t) ? all(t, o).catch(e => { if (isNet(e)) throw e; raw._noAch = true; return []; }) : OPT4.has(t) ? all(t, o).catch(e => { if (isNet(e)) throw e; raw._noStk = true; return []; }) : OPT3.has(t) ? all(t, o).catch(e => { if (isNet(e)) throw e; raw._noOut2 = true; return []; }) : OPT2.has(t) ? all(t, o).catch(e => { if (isNet(e)) throw e; raw._noCng = true; return []; }) : OPT.has(t) ? all(t, o).catch(e => { if (isNet(e)) throw e; raw._noPrs = true; return []; }) : all(t, o))); TABLES.slice(a, b).forEach(([t], k) => raw[t] = part[k]); }
    /* B3.23 : colonne « extras » des prestations (script 20) présente ? */
    if (!raw._noCng) { try { let q = sb.from('conges_demandes').select('heure_debut'); if (q.limit) q = q.limit(1); const { error } = await q; if (error && !isNet(error)) raw._noCng3 = true; } catch (e) { raw._noCng3 = true; } }
    if (!raw._noCng) { try { let q = sb.from('conges_demandes').select('remplacants'); if (q.limit) q = q.limit(1); const { error } = await q; if (error && !isNet(error)) raw._noCng2 = true; } catch (e) { raw._noCng2 = true; } }
    if (!raw._noPrs) { try { let q = sb.from('prestations').select('extras'); if (q.limit) q = q.limit(1); const { error } = await q; if (error && !isNet(error)) raw._noExtras = true; } catch (e) { raw._noExtras = true; } }
    return raw;
  }
  async function load(progress) {
    const step = (t) => progress && progress(t);
    const s = await session(); const uid = s.user.id; UID = uid;
    let raw, offline = false, savedAt = null;
    try {
      step('Envoi des saisies en attente'); await window.SYNC?.replayStored?.();
      raw = await fetchRaw(step); kv('kv', 'raw:' + uid, { at: Date.now(), raw });
    } catch (e) {
      if (!isNet(e)) throw e;
      const c = await kv('kv', 'raw:' + uid); if (!c) throw new Error('Hors réseau et aucune donnée enregistrée sur cet appareil. Connectez-vous une première fois avec du réseau.');
      raw = c.raw; offline = true; savedAt = c.at;
    }
    RAW = raw; pumpUploads();
    const X = build(raw, uid); if (!X) return { orphan: true, email: s.user.email };
    X.offline = offline; X.savedAt = savedAt; return X;
  }
  /* transforme les tables brutes en structures des écrans (aussi utilisé pour la mise à jour en direct) */
  function build(raw, uid) {
    const step = () => { };
    const { profils, personnes, parametres, lieux, techniques, plans, rondes_config: rcfg, equipements, interventions, sessions, materiel_intervention: materiel, anomalies, ordres_travail: ots, rondes, fichiers = [], outils, outils_affectations: affect, emprunts, epi_dotations: epi, epc, consommables: cons, mouvements_stock: mvt, fiches_outillage: fiches, sous_traitants: stt = [], st_contacts: sct = [], st_contrats: sk = [], st_contrats_fin: skf = [], st_liens: sl = [], st_documents: sd = [], st_evaluations: sev = [], st_couts: sco = [], equipes: teq = [], equipe_lieux: tel = [], equipe_techniques: tet = [], equipe_membres: tem = [], ronde_vues: rvu = [], horaires: hor = [], prestations: prs = [], jours_fermes: jfe = [] } = raw;
    const moiRow = personnes.find(p => p.user_id === uid);
    if (!moiRow) return null;
    step('Mise en forme');

    const P = Object.fromEntries(personnes.map(p => [p.id, p]));
    const aff = id => id ? (P[id]?.aff || null) : null;
    const par = k => parametres.find(x => x.cle === k)?.valeur;

    const PROF = Object.fromEntries(profils.map(p => [p.code, { n: p.nom, d: p.droits }]));
    const USERS = personnes.filter(p => p.user_id || p.email).map(p => ({ id: p.id, nom: p.aff, role: p.profil || 'tech', equipe: p.equipe || '', metier: p.metier || '', actif: p.actif, fin: p.fin, email: p.email, lie: !!p.user_id, over: p.droits_part || {} }));
    const me = USERS.find(u => u.id === moiRow.id);

    const LM = Object.fromEntries(lieux.map(l => [l.id, l])); const siteOf = id => { let n = LM[id], k = 0; while (n && n.type !== 'site' && k++ < 6) n = LM[n.parent]; return n?.type === 'site' ? n.nom : null; };
    const EQ = equipements.map(e => ({ site: siteOf(e.lieu_id), id: e.id, idn: e.idn, nom: e.nom, cat: e.cat, tech: e.technique_id, lieu: e.lieu_id, bat: e.bat, etage: e.etage, local: e.local, marque: e.marque, modele: e.modele, serie: e.serie, mes: e.mise_service, statut: e.statut, h: e.duree_h, consigne: e.consigne, st: e.sous_traite, stid: e.sous_traitant_id || null, contrat: e.contrat_id || null, photo: e.photo || null }));
    const ST = stt.map(s => ({ id: s.id, nom: s.nom, contact: s.contact || '', tel: s.telephone || '', email: s.email || '', contrat: s.contrat || '', fin: s.fin_contrat || '', dom: s.domaines || '', rem: s.remarque || '', actif: s.actif !== false, type: s.type || 'Sous-traitant', tva: s.tva || '', adr: s.adresse || '', cp: s.code_postal || '', ville: s.ville || '', pays: s.pays || '', web: s.site_web || '', spec: s.specificites || '', code: s.code || '', client: s.num_client || '', delai: s.delai_jours == null ? null : +s.delai_jours, ancien: s.ancien_id || null, _v28: 'num_client' in s }));
    const STD = { S: ST,
      CT: sct.map(c => ({ id: c.id, soc: c.societe_id, nom: c.nom, role: c.role || '', tel: c.telephone || '', gsm: c.gsm || '', email: c.email || '', princ: !!c.principal, rem: c.remarque || '' })),
      K: sk.map(k => ({ id: k.id, soc: k.societe_id, num: k.numero || '', objet: k.objet || '', resume: k.resume || '', sig: k.signature || '', debut: k.debut || '', fin: k.fin || '', tacite: !!k.tacite, preavis: k.preavis_mois ?? '', recon: k.reconduction_mois ?? '', visites: k.visites_an ?? '', du: k.delai_urgence_h ?? '', dn: k.delai_normal_h ?? '', astreinte: !!k.astreinte, statut: k.statut || 'Actif', spec: k.specificites || '' })),
      FIN: skf.map(f => ({ contrat: f.contrat_id, montant: f.montant_annuel ?? '', index: f.indexation || '', rem: f.remarque || '' })),
      LN: sl.map(l => ({ id: l.id, soc: l.societe_id, cible: l.cible_id, type: l.type, rem: l.remarque || '' })),
      DOC: sd.map(d => ({ id: d.id, soc: d.societe_id, contrat: d.contrat_id || '', type: d.type, nom: d.nom || '', path: d.chemin, bytes: d.taille, date: d.date_doc || '', exp: d.expiration || '', rem: d.remarque || '' })),
      EV: sev.map(v => ({ id: v.id, contrat: v.contrat_id, annee: v.annee, note: v.note, com: v.commentaire || '', par: v.par || '' })),
      CO: sco.map(c => ({ id: c.id, soc: c.societe_id, contrat: c.contrat_id || '', int: c.intervention_id || '', date: c.date_cout, montant: +c.montant || 0, desc: c.description || '' })) };
    const EQM = Object.fromEntries(EQ.map(e => [e.id, e]));
    const ses = {}; sessions.forEach(x => (ses[x.intervention_id] = ses[x.intervention_id] || []).push({ deb: Date.parse(x.debut), fin: x.fin ? Date.parse(x.fin) : null, qui: (x.presents || []).map(aff).filter(Boolean) }));
    /* doublons de sessions (deux appareils qui enregistrent en même temps) : une seule par début et personnes, la clôturée de préférence, pour ne pas compter le temps deux fois */
    Object.keys(ses).forEach(k => { const m = new Map(); ses[k].forEach(x => { const key = x.deb + '|' + x.qui.join(','), o = m.get(key); if (!o || (!o.fin && x.fin) || (o.fin && x.fin && x.fin > o.fin)) m.set(key, x); }); ses[k] = [...m.values()].sort((a, b) => a.deb - b.deb); });
    const mat = {}; materiel.forEach(m => (mat[m.intervention_id] = mat[m.intervention_id] || []).push({ a: m.action, n: m.article, q: +m.quantite, libre: m.libre, m: m.saisie, ref: m.ref }));
    const fic = {}; fichiers.filter(f => f.intervention_id).forEach(f => (fic[f.intervention_id] = fic[f.intervention_id] || []).push(f));
    const rems = {}; anomalies.filter(a => a.intervention_id).forEach(a => (rems[a.intervention_id] = rems[a.intervention_id] || []).push({ t: a.texte, e: a.etat, an: a.ref }));
    const INT = interventions.map(i => ({ stInt: i.st_intervenant || '', stBon: i.st_bon || '', hc: !!i.hors_contrat, id: i.id, ref: i.ref, eq: i.equipement_id ? EQM[i.equipement_id] || null : null, type: i.type, sous: i.sous_type, titre: i.titre, lieu: i.lieu, prio: i.priorite, bi: i.bi, pid: i.plan_id, dem: i.created_at ? String(i.created_at).slice(0, 10) : null, plan: i.date_prevue, cin: hm(i.heure_debut), cren: i.creneau, h: i.duree_h, consigne: i.consigne,
      t1: aff(i.t1), t2: aff(i.t2), pres: (i.presents || []).map(aff).filter(Boolean), real: i.date_realisee, etat: etatOf(i.etat), ot: i.ot_id, dupDe: i.copie_de, prev: i.precedente, next: i.suivante, lmra: i.lmra_heure, lmraAns: i.lmra, rep: i.reponses || {}, sig: i.signature, clos: i.cloture, annul: i.annulation, refus: i.refus, att: i.attente, hist: i.historique,
      sessions: ses[i.id] || [], mat: mat[i.id] || [], rems: rems[i.id] || [], photos: (fic[i.id] || []).filter(f => f.type === 'photo').map(f => ({ id: f.id, path: f.chemin, nom: f.nom, taille: f.taille, a: f.legende || '', b: '' })), scans: (fic[i.id] || []).filter(f => f.type !== 'photo').map(f => ({ id: f.id, path: f.chemin, bytes: f.taille, name: f.nom, orig: f.legende || '', size: f.taille ? Math.round(f.taille / 1024) + ' ko' : '', rapport: f.type === 'rapport' })) }));
    const ANOM = anomalies.map(a => ({ id: a.ref, uuid: a.id, eq: a.equipement_id ? EQM[a.equipement_id] || null : null, eqNom: a.equipement_nom, txt: a.texte, etat: a.etat, sig: a.signale, sigApprox: a.signale_approx, res: a.resolu, src: a.source })).sort((a, b) => b.id.localeCompare(a.id));
    const PERS = personnes.map(p => ({ id: p.id, aff: p.aff, prenom: p.prenom || '', nom: p.nom || '', statut: p.statut, metier: p.metier || '', equipe: p.equipe || '', langue: p.langue, col: p.couleur || '#cfd8e3', plan: p.planifiable, actif: p.actif, fin: p.fin, alias: p.alias || [], ident: p.identifiant || '', user: p.user_id ? p.id : null, src: p.source || '', email: p.email, profil: p.profil, droits: p.droits_part || {}, resp: p.responsable_id || '', respF: p.responsable_fonc_id || '', fonction: p.fonction || '', acces: !!p.acces }));
    const GEO = { LIEUX: lieux.map(l => ({ id: l.id, type: l.type, nom: l.nom, code: l.code || undefined, parent: l.parent })), TECH: techniques.map(t => ({ id: t.id, type: t.type, nom: t.nom, cat: t.cat || undefined, parent: t.parent })) };
    const PL = plans.map(p => ({ id: p.id, nom: p.nom, cat: p.cat, kind: p.type, perio: p.periodicite, duree: p.duree_h ?? '', actif: p.actif, cons: p.consignes || '', rev: p.revision, points: p.points || [] }));
    const RCFG = { order: rcfg.filter(r => r.actif).map(r => r.id), forms: Object.fromEntries(rcfg.map(r => [r.id, r.def])) };
    const HIST = rondes.map(r => ({ id: r.id, ref: r.ref, form: r.form, date: r.date_ronde, heure: r.heure || '', par: aff(r.par) || '', note: r.note || '', vals: r.valeurs || {}, ts: r.horodatage || {}, rows: r.lignes || [], appels: r.appels || {}, eq: r.equipements || {}, nf: r.nb_valeurs || 0, total: r.nb_total || 0, alerts: r.alertes || [], sel: r.sel, modif: r.modif, src: r.source, etat: r.etat || null, int: r.intervention_id || null, debut: r.debut || null, fin: r.fin || null }));
    const OTS = ots.map(o => ({ id: o.id, ref: o.ref, titre: o.titre, date: o.date_prevue, cren: o.creneau, cree: o.cree_le, par: aff(o.cree_par) || '' }));
    const OUT = { __db: true, L: par('outillage_listes') || {},
      CAT: outils.map(c => ({ ref: c.ref, fr: c.fr, nl: c.nl, fam: c.famille, type: c.type, aff: c.affectation, lieu: c.lieu, cat: c.categorie, scat: c.sous_categorie, d2: c.generique, mod: c.modele, marque: c.marque, etalReq: c.etalonnage_requis ? 'Oui' : 'Non', etal: c.etalonnage, etat: c.etat || 'Bon', arch: c.archive })),
      AFF: affect.map(a => ({ id: a.id, src: a.source, tech: a.personne, ref: a.ref, fr: a.fr, nl: a.nl, met: a.metier, aff: a.affectation, q: a.quantite, in: a.entree, out: a.sortie, st: a.statut, lieu: a.lieu, rem: a.remarque, cree: a.cree, modif: a.modif })),
      EMP: emprunts.map(e => ({ id: e.id, enc: (e.encode_le || '').slice(0, 16).replace('T', ' '), ref: e.ref, desc: e.ref, qui: e.qui, sortie: e.sortie, prev: e.retour_prevu, reel: e.retour_reel, st: e.statut, es: e.etat_sortie, er: e.etat_retour, int: e.intervention_txt, intId: e.intervention_id, com: e.commentaire, par: e.par })),
      EPID: epi.map(x => ({ id: x.id, qui: x.personne, ref: x.ref, taille: x.taille, remis: x.remis, fin: x.fin, rem: x.remarque || '', article_id: x.article_id || null, mvt_id: x.mvt_id || null })),
      EPC: epc.map(x => ({ id: x.id, nom: x.nom, ref: x.ref, lieu: x.lieu, q: x.quantite, ctrl: x.controle, etat: x.etat, rem: x.remarque || '' })),
      CONS: cons.map(x => ({ id: x.id, ref: x.ref, nom: x.nom, emp: x.emplacement, qte: +x.quantite, min: +x.seuil, u: x.unite })),
      MVT: mvt.slice().reverse().map(m => ({ at: (m.at || '').slice(0, 16).replace('T', ' '), ref: m.ref, nom: cons.find(c => c.ref === m.ref)?.nom || m.ref, q: +m.quantite, u: cons.find(c => c.ref === m.ref)?.unite || '', qui: aff(m.par) || '', src: m.origine || '', intId: m.intervention_id, reste: m.reste })),
      FICHES: fiches.map(f => ({ id: f.id, tech: f.personne, date: f.date_fiche, lang: f.langue, ...(f.contenu || {}) })) };
    const TEAMS = teq.map(t => ({ id: t.id, nom: t.nom, col: t.couleur || '#0B57D0', resp: t.responsable_id || '', adj: t.adjoint_id || '', actif: t.actif !== false, rem: t.remarque || '',
      lieux: tel.filter(x => x.equipe_id === t.id).map(x => x.lieu_id), techs: tet.filter(x => x.equipe_id === t.id).map(x => x.technique_id), membres: tem.filter(x => x.equipe_id === t.id).map(x => x.personne_id) }));
    const VUES = rvu.map(v => ({ id: v.id, nom: v.nom, owner: v.proprietaire_id || '', shared: !!v.partagee, def: v.def || {} }));
    const PRS = { ready: !raw._noPrs, extras: !raw._noPrs && !raw._noExtras, codes: hor.map(h => ({ code: h.code, lib: h.libelle, type: h.type || 'horaire', col: h.couleur || '#e8edf3', deb: h.debut || '', fin: h.fin || '', h: +h.heures || 0, pres: h.present !== false, min: h.effectif_min ?? null, ordre: h.ordre ?? 0, actif: h.actif !== false })),
      rows: prs.map(r => ({ id: r.id, pid: r.personne_id, d: String(r.jour).slice(0, 10), code: r.code || null, note: r.note || '', ex: r.extras && typeof r.extras === 'object' ? { codes: r.extras.codes || [], rondes: r.extras.rondes || [], notes: r.extras.notes || [] } : { codes: [], rondes: [], notes: [] } })), fermes: jfe.map(f => ({ d: String(f.jour).slice(0, 10), lib: f.libelle || 'Fermeture' })) };
    const CNG = { ready: !raw._noCng, v2: !raw._noCng && !raw._noCng2, v3: !raw._noCng && !raw._noCng3, cfg: par('conges') || null,
      dem: (raw.conges_demandes || []).map(r => ({ id: r.id, pid: r.personne_id, type: r.type, du: String(r.du).slice(0, 10), au: String(r.au).slice(0, 10), dd: !!r.demi_debut, df: !!r.demi_fin, q: +r.quantite || 0, u: r.unite || 'j', st: r.statut || 'demandee', com: r.commentaire || '', hist: Array.isArray(r.historique) ? r.historique : [], avant: r.avant && typeof r.avant === 'object' ? r.avant : {}, by: r.cree_par || '', at: r.created_at || '', cok: r.concerne_ok !== false, rep: Array.isArray(r.remplacants) ? r.remplacants : [], hd: r.heure_debut || '', hf: r.heure_fin || '' })),
      sol: (raw.conges_soldes || []).map(r => ({ id: r.id, pid: r.personne_id, an: +r.annee, type: r.type, droit: +r.droit || 0, report: +r.report || 0, aj: +r.ajustement || 0, note: r.note || '' })) };
    /* B3.46 : outillage v2 (socle) — objets gardés avec les noms de colonnes de la base */
    const d10 = v => v ? String(v).slice(0, 10) : null, n0 = v => v == null ? null : +v;
    const V28 = (raw.out_version || []).some(r => r.cle === 'schema' && +r.valeur >= 28), V29 = (raw.out_version || []).some(r => r.cle === 'schema' && +r.valeur >= 29), V30 = (raw.out_version || []).some(r => r.cle === 'schema' && +r.valeur >= 30), V31 = (raw.out_version || []).some(r => r.cle === 'schema' && +r.valeur >= 31);
    const NTF = { ready: V29, L: (raw.notifications || []).map(r => ({ ...r })) };
    const OUT2 = { v28: V28, v30: V30, v31: V31, ready: !raw._noOut2, stock: !raw._noOut2 && !raw._noStk, achat: !raw._noOut2 && !raw._noStk && !raw._noAch,
      DA: (raw.out_demandes || []).map(r => ({ ...r, qte: +r.qte, qte_recue: +r.qte_recue || 0, prix_htva: n0(r.prix_htva) })),
      CMD: (raw.out_commandes || []).map(r => ({ ...r, date_cmd: d10(r.date_cmd), date_prevue: d10(r.date_prevue) })),
      CTL: (raw.out_controles || []).map(r => ({ ...r, date_ctrl: d10(r.date_ctrl) })),
      RES: (raw.out_reservations || []).map(r => ({ ...r, du: d10(r.du), au: d10(r.au) })),
      PCO: (raw.out_plans_conso || []).map(r => ({ ...r, qte: +r.qte })),
      MVT: (raw.out_mouvements || []).map(r => ({ ...r, qte: +r.qte, prix_htva: r.prix_htva == null ? null : +r.prix_htva, tva: r.tva == null ? null : +r.tva })),
      SEU: (raw.out_seuils || []).map(r => ({ ...r, mini: r.mini == null ? null : +r.mini, cible: r.cible == null ? null : +r.cible })),
      PAR: Object.fromEntries((raw.out_parametres || []).map(r => [r.cle, r.valeur])), LIS: (raw.out_listes || []).map(r => ({ ...r })), LST: (raw.out_lieux || []).map(r => ({ ...r })), FOU: (raw.out_fournisseurs || []).map(r => ({ ...r })),
      ART: (raw.out_articles || []).map(r => ({ ...r, numero: r.numero == null ? null : +r.numero, prix_htva: r.prix_htva == null ? null : +r.prix_htva, tva: r.tva == null ? null : +r.tva })), EXE: (raw.out_exemplaires || []).map(r => ({ ...r, prix_achat_htva: r.prix_achat_htva == null ? null : +r.prix_achat_htva, tva: r.tva == null ? null : +r.tva, date_entree: r.date_entree ? String(r.date_entree).slice(0, 10) : null, date_sortie: r.date_sortie ? String(r.date_sortie).slice(0, 10) : null, fin_garantie: r.fin_garantie ? String(r.fin_garantie).slice(0, 10) : null, dernier_etal: r.dernier_etal ? String(r.dernier_etal).slice(0, 10) : null, dernier_vca: r.dernier_vca ? String(r.dernier_vca).slice(0, 10) : null, indispo_depuis: d10(r.indispo_depuis), indispo_retour: d10(r.indispo_retour), bloque: !!r.bloque })) };
    return { NTF, OUT2, CNG, PRS, VUES, TEAMS, ST, STD, me, USERS, PROF, SET: par('general') || {}, ANN: par('anneaux') || null, ROT: par('rotations') || null, COLS: par('colonnes') || null, LMRA: par('lmra') || [], EQ, INT, ANOM, PERS, GEO, PL, RCFG, HIST, OTS, OUT,
      counts: { equipements: EQ.length, interventions: INT.length, anomalies: ANOM.length, rondes: HIST.length, outils: OUT.CAT.length } };
  }
  /* comptes de connexion (fonction « comptes » chez Supabase, réservée aux administrateurs) */
  async function compte(action, personne_id) {
    const { data, error } = await sb.functions.invoke('comptes', { body: { action, personne_id } });
    if (error) { let m = error.message; try { const b = await error.context.json(); if (b && b.error) m = b.error; } catch (e) { }
      if (/Failed to send|fetch/i.test(m)) m = 'Fonction « comptes » injoignable (pas de réseau, ou pas encore installée dans Supabase).'; throw new Error(m); }
    return data;
  }
  /* B3.52 : préférences personnelles enregistrées sur le compte (métadonnées de l'utilisateur, aucune table) */
  async function prefGet() { try { const { data } = await sb.auth.getUser(); return data?.user?.user_metadata || {}; } catch (e) { return {}; } }
  async function prefSet(o) { const { error } = await sb.auth.updateUser({ data: o }); if (error) throw error; }
  async function mustChange() { try { const { data } = await sb.auth.getUser(); return !!data?.user?.user_metadata?.must_change; } catch (e) { return false; } }
  async function changePassword(pw) { const { error } = await sb.auth.updateUser({ password: pw, data: { must_change: false } }); if (error) throw new Error(/different|same/i.test(error.message) ? 'Le nouveau mot de passe doit être différent de l\'ancien.' : /weak|short|least/i.test(error.message) ? 'Mot de passe trop faible.' : error.message); }
  /* ---------- mise à jour en direct (Supabase Realtime) ---------- */
  const PK = { profils: 'code', parametres: 'cle', outils: 'ref', rondes_config: 'id', st_contrats_fin: 'contrat_id', horaires: 'code', jours_fermes: 'jour' }, CHILD = { sessions: 'intervention_id', materiel_intervention: 'intervention_id', equipe_lieux: 'equipe_id', equipe_techniques: 'equipe_id', equipe_membres: 'equipe_id' };
  let liveCh = null;
  async function live(o) {
    if (liveCh) return;
    try { const { data } = await sb.auth.getSession(); if (data.session) await sb.realtime.setAuth(data.session.access_token); } catch (e) { }
    liveCh = sb.channel('gmao-direct').on('postgres_changes', { event: '*', schema: 'public' }, async p => {
      try {
        const t = p.table; if (!RAW || !(t in RAW)) return;
        const row = p.eventType === 'DELETE' ? p.old : p.new; if (!row) return;
        if (o.isMine(t, row)) return;
        const L = RAW[t], k = PK[t] || 'id';
        if (CHILD[t]) {
          const col = CHILD[t], iid = row[col];
          if (!iid) { const j = L.findIndex(r => r.id && r.id === row.id); if (j >= 0) L.splice(j, 1); }
          else { const { data, error } = await sb.from(t).select('*').eq(col, iid); if (error) return; for (let j = L.length - 1; j >= 0; j--) if (String(L[j][col]) === String(iid)) L.splice(j, 1); L.push(...data); }
          saveRaw(); o.onChange({ t, type: p.eventType, row, prev: null }); return;
        }
        const j = L.findIndex(r => String(r[k]) === String(row[k])); const prev = j >= 0 ? { ...L[j] } : null;
        if (p.eventType === 'DELETE') { if (j >= 0) L.splice(j, 1); } else if (j >= 0) L[j] = p.new; else L.push(p.new);
        saveRaw(); o.onChange({ t, type: p.eventType, row, prev });
      } catch (e) { console.warn('direct', e); }
    }).subscribe((st, err) => o.onStatus && o.onStatus(st, err));
  }
  const rebuild = () => RAW && UID ? build(RAW, UID) : null;
  const rawRow = (t, k, v) => (RAW?.[t] || []).find(r => String(r[k]) === String(v)) || null;
  async function exportAll() {
    const raw = await fetchRaw(() => { }); const meta = { app: 'Mini GMAO', version: cfg.version, exporte_le: new Date().toISOString(), tables: Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, v.length])) };
    const blob = new Blob([JSON.stringify({ meta, ...raw })], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `mini-gmao-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    return meta;
  }
  /* B3.61 : sauvegarde complète et restauration (administrateur) */
  const PKS = { profils: 'code', parametres: 'cle', outils: 'ref', horaires: 'code', jours_fermes: 'jour', st_contrats_fin: 'contrat_id', out_parametres: 'cle', out_version: 'cle', compteurs: 'prefixe,annee',
    equipe_lieux: 'equipe_id,lieu_id', equipe_membres: 'equipe_id,personne_id', equipe_techniques: 'equipe_id,technique_id' };
  const pkOf = t => PKS[t] || 'id';
  const RORDER = () => [...TABLES.map(x => x[0]), 'demandes', 'demandes_notes', 'journal'];
  async function backupRaw(step) {
    const raw = await fetchRaw(step || (() => { }));
    for (const t of ['journal', 'historique', 'compteurs', 'demandes', 'demandes_notes']) { step && step(t); try { raw[t] = await all(t); } catch (e) { if (isNet(e)) throw e; raw[t] = []; } }
    return raw;
  }
  async function tableRows(t) { return all(t); }
  /* écrit des lignes : mode 'ajout' = seulement celles qui manquent (rien n'est modifié), 'remplace' = remet les valeurs de la sauvegarde ; renvoie les lignes refusées */
  async function writeRows(t, rows, mode) {
    const key = pkOf(t), strip = t === 'equipements' ? ['code'] : [], failed = [];
    const clean = L => L.map(r => { const o = { ...r }; strip.forEach(k => delete o[k]); return o; });
    const put = async L => { const { error } = await sb.from(t).upsert(clean(L), mode === 'ajout' ? { onConflict: key, ignoreDuplicates: true } : { onConflict: key }); return error; };
    const colErr = e => { const m = /column "([^"]+)"/.exec(e.message || '') || /find the '([^']+)' column/.exec(e.message || ''); return m && /non-DEFAULT|does not exist|could not find|generated/i.test(e.message) && !strip.includes(m[1]) ? m[1] : null; };
    for (let i = 0; i < rows.length; i += 200) {
      const chunk = rows.slice(i, i + 200); let err;
      for (let g = 0; g < 8; g++) { err = await put(chunk); if (!err) break; if (isNet(err)) throw new Error('réseau perdu'); const c = colErr(err); if (c) { strip.push(c); continue; } break; }
      if (err) for (const r of chunk) { const e = await put([r]); if (e) { if (isNet(e)) throw new Error('réseau perdu'); failed.push({ row: r, err: e.message }); } }
    }
    return failed;
  }
  async function fileGet(path) { const { data, error } = await sb.storage.from('fichiers').download(path); if (error || !data) throw new Error(error ? error.message : 'introuvable'); return data; }
  async function filePut(path, blob) { const { error } = await sb.storage.from('fichiers').upload(path, blob, { upsert: false, contentType: blob.type || 'application/octet-stream' }); if (!error) return 'ok'; if (/exist|duplicate/i.test(error.message)) return 'existe'; throw new Error(error.message); }
  /* B3.62 : demandes des clients (table « demandes », script 34) — lecture et écriture directes, en ligne */
  const dem = {
    list: async () => { try { return await all('demandes', 'cree'); } catch (e) { if (isNet(e)) throw e; return null; } },
    notes: async id => { const { data, error } = await sb.from('demandes_notes').select('*').eq('demande_id', id); if (error) throw new Error(error.message); return (data || []).sort((a, b) => String(a.cree).localeCompare(String(b.cree))); },
    insert: async o => { const { data, error } = await sb.from('demandes').insert(o).select().single(); if (error) throw new Error(error.message); return data; },
    update: async (id, o) => { const { data, error } = await sb.from('demandes').update({ ...o, maj: new Date().toISOString() }).eq('id', id).select(); if (error) throw new Error(error.message); if (!data || !data.length) throw new Error('modification refusée (droits)'); return data[0]; },
    note: async o => { const { error } = await sb.from('demandes_notes').insert(o); if (error) throw new Error(error.message); },
    rpc: async (fn, args) => { const { data, error } = await sb.rpc(fn, args); if (error) throw new Error(error.message); return data; }
  };
  return { dem, backupRaw, tableRows, writeRows, fileGet, filePut, pkOf, RORDER, prefGet, prefSet, loginId, live, rebuild, rawRow, compte, mustChange, changePassword, kv, isNet, applyOp, queueUpload, pumpUploads, fileUrl, hydrate, pendingUploads, exportAll, uid: () => UID, sb, session, login, logout, load, onAuth: f => sb.auth.onAuthStateChange(f) };
})();
