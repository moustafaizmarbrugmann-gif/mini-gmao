/* Mini GMAO · enregistrement des saisies (étapes B2.2 + B2.4 hors réseau)
   Après chaque action, compare l'état en mémoire avec le dernier état enregistré
   et envoie à Supabase uniquement les lignes ajoutées, modifiées ou supprimées.
   Les droits sont contrôlés par la base (RLS) : une modification refusée est signalée.
   B2.4 : chaque modification passe par une file d'attente (« outbox ») enregistrée sur l'appareil :
   sans réseau, elle est conservée (même si l'application est fermée) et envoyée au retour du réseau. */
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
    { t: 'lieux', key: 'id', list: () => G.GEO().LIEUX, row: n => ({ id: n.id, type: n.type, nom: n.nom, code: nz(n.code), parent: nz(n.parent) }), order: n => ({ site: 0, bat: 1, etage: 2 })[n.type] ?? 3 },
    { t: 'techniques', key: 'id', list: () => G.GEO().TECH, row: n => ({ id: n.id, type: n.type, nom: n.nom, cat: nz(n.cat), parent: nz(n.parent) }), order: n => (n.parent ? 1 : 0) },
    { t: 'profils', key: 'code', list: () => Object.entries(G.PROF()).map(([code, v]) => ({ code, v })), row: o => ({ code: o.code, nom: o.v.n, droits: o.v.d }), noDelete: true },
    { t: 'parametres', key: 'cle', list: () => [{ cle: 'general', valeur: G.SET() }, { cle: 'lmra', valeur: G.LMRA() }, { cle: 'outillage_listes', valeur: G.OUT().L }, ...(G.PRS && G.PRS().ann ? [{ cle: 'anneaux', valeur: G.PRS().ann }] : []), ...(G.PRS && G.PRS().rot ? [{ cle: 'rotations', valeur: G.PRS().rot }] : []), ...(G.PRS && G.PRS().col ? [{ cle: 'colonnes', valeur: G.PRS().col }] : []), ...(G.CNG && G.CNG().cfg ? [{ cle: 'conges', valeur: G.CNG().cfg }] : [])], row: o => ({ cle: o.cle, valeur: o.valeur }), noDelete: true },
    { t: 'personnes', key: 'id', list: () => G.PERS(), row: p => { const u = G.USERS().find(x => x.id === p.id) || {}; return { id: p.id, aff: p.aff, prenom: nz(p.prenom), nom: nz(p.nom), email: p.email ? String(p.email).trim().toLowerCase() : null, statut: p.statut || 'Technicien', metier: nz(p.metier), equipe: nz(p.equipe), langue: p.langue || 'FR', couleur: nz(p.col), planifiable: !!p.plan, actif: p.actif !== false, fin: nz(p.fin), alias: p.alias || [], identifiant: p.ident ? String(p.ident).trim().toLowerCase() : null, profil: u.role || p.profil || 'tech', droits_part: u.over || p.droits || {}, source: nz(p.src), responsable_id: iid(p.resp), responsable_fonc_id: iid(p.respF), fonction: nz(p.fonction), acces: !!p.acces }; }, fix: p => { if (!isU(p.id)) p.id = uuid(); } },
    { t: 'plans', key: 'id', list: () => G.PL(), row: p => ({ id: p.id, nom: p.nom, cat: p.cat, type: p.kind, periodicite: +p.perio || 365, duree_h: num(p.duree), actif: p.actif !== false, consignes: nz(p.cons), revision: p.rev || 1, points: p.points || [] }), fix: p => { if (!isU(p.id)) p.id = uuid(); } },
    { t: 'sous_traitants', key: 'id', list: () => G.STD ? G.STD().S : [], row: s => ({ id: s.id, nom: s.nom, contact: nz(s.contact), telephone: nz(s.tel), email: nz(s.email), contrat: nz(s.contrat), fin_contrat: nz(s.fin), domaines: nz(s.dom), remarque: nz(s.rem), actif: s.actif !== false, type: s.type || 'Sous-traitant', tva: nz(s.tva), adresse: nz(s.adr), code_postal: nz(s.cp), ville: nz(s.ville), pays: nz(s.pays), site_web: nz(s.web), specificites: nz(s.spec), ...(s._v28 || (G.OUT2 && G.OUT2().v28) ? { code: nz(s.code), num_client: nz(s.client), delai_jours: num(s.delai), ancien_id: nz(s.ancien) } : {}) }), fix: s => { if (!isU(s.id)) s.id = uuid(); } },
    /* B3.22 : prestations (seulement si le script 19 est installé : sinon rien n'est envoyé) */
    { t: 'horaires', key: 'code', list: () => G.PRS && G.PRS().ready ? G.PRS().codes : [], row: c => ({ code: c.code, libelle: c.lib, type: c.type, couleur: c.col, debut: nz(c.deb), fin: nz(c.fin), heures: +c.h || 0, present: c.pres !== false, effectif_min: c.min == null || c.min === '' ? null : +c.min, ordre: +c.ordre || 0, actif: c.actif !== false }), noDelete: true },
    /* B3.26 : congés (seulement si le script 22 est installé) */
    /* B3.46 : outillage v2 (socle) — les objets portent déjà les noms des colonnes ; l'ordre respecte les liens (fournisseurs → articles → exemplaires) */
    { t: 'out_listes', key: 'id', list: () => G.OUT2 && G.OUT2().ready ? G.OUT2().LIS : [], row: o => ({ id: o.id, type: o.type, fr: o.fr, en: nz(o.en), nl: nz(o.nl), parent: nz(o.parent), ordre: +o.ordre || 0, actif: o.actif !== false , ...(G.OUT2().v28 ? { code: nz(o.code) } : {})}) },
    { t: 'out_lieux', key: 'id', list: () => G.OUT2 && G.OUT2().ready ? G.OUT2().LST : [], row: o => ({ id: o.id, nom: o.nom, type: nz(o.type), batiment: nz(o.batiment), local: nz(o.local), responsable_id: iid(o.responsable_id), remarque: nz(o.remarque), actif: o.actif !== false , ...(G.OUT2().v28 ? { lieu_id: nz(o.lieu_id), code: nz(o.code) } : {})}) },
    { t: 'out_fournisseurs', key: 'id', list: () => G.OUT2 && G.OUT2().ready ? G.OUT2().FOU : [], row: o => ({ id: o.id, nom: o.nom, tva: nz(o.tva), contact: nz(o.contact), telephone: nz(o.telephone), email: nz(o.email), site: nz(o.site), num_client: nz(o.num_client), delai_jours: num(o.delai_jours), remarque: nz(o.remarque), actif: o.actif !== false }) },
    { t: 'out_articles', key: 'id', list: () => G.OUT2 && G.OUT2().ready ? G.OUT2().ART : [], row: o => ({ id: o.id, type: o.type || 'Outil', suivi: o.suivi || 'unite', fr: o.fr || o.id, en: nz(o.en), nl: nz(o.nl), categorie: nz(o.categorie), sous_categorie: nz(o.sous_categorie), famille: nz(o.famille), sous_famille: nz(o.sous_famille), marque: nz(o.marque), modele: nz(o.modele), ref_fabricant: nz(o.ref_fabricant), fournisseur_id: nz(o.fournisseur_id), ref_fournisseur: nz(o.ref_fournisseur), prix_htva: num(o.prix_htva), tva: num(o.tva), unite: nz(o.unite), conditionnement: num(o.conditionnement), etal_requis: !!o.etal_requis, etal_mois: num(o.etal_mois), vca_requise: !!o.vca_requise, vca_mois: num(o.vca_mois), duree_vie_mois: num(o.duree_vie_mois), remarque: nz(o.remarque), archive: !!o.archive, ancienne_ref: nz(o.ancienne_ref), modif: o.modif || null , ...(G.OUT2().v28 ? { societe_id: nz(o.societe_id), technique_id: nz(o.technique_id), numero: num(o.numero) } : {}), ...(G.OUT2().v30 ? { photo: nz(o.photo) } : {})}) },
    { t: 'out_mouvements', key: 'id', list: () => G.OUT2 && G.OUT2().stock ? G.OUT2().MVT : [], row: o => ({ id: o.id, at: o.at, article_id: o.article_id, lieu_id: nz(o.lieu_id), type: o.type, qte: num(o.qte) ?? 0, prix_htva: num(o.prix_htva), tva: num(o.tva), origine: nz(o.origine), lien: nz(o.lien), transfert_id: nz(o.transfert_id), par: nz(o.par), remarque: nz(o.remarque), ...(G.OUT2().v30 ? { exemplaire_id: nz(o.exemplaire_id), personne: nz(o.personne), taille: nz(o.taille), de_lib: nz(o.de_lib), vers_type: nz(o.vers_type), vers_lib: nz(o.vers_lib) } : {}) }) },
    { t: 'out_seuils', key: 'id', list: () => G.OUT2 && G.OUT2().stock ? G.OUT2().SEU : [], row: o => ({ id: o.id, article_id: o.article_id, lieu_id: o.lieu_id, mini: num(o.mini), cible: num(o.cible), emplacement: nz(o.emplacement) }) },
    { t: 'out_parametres', key: 'cle', list: () => G.OUT2 && G.OUT2().stock ? Object.entries(G.OUT2().PAR || {}).map(([cle, valeur]) => ({ cle, valeur })) : [], row: o => ({ cle: o.cle, valeur: o.valeur }) },
    { t: 'out_exemplaires', key: 'id', list: () => G.OUT2 && G.OUT2().ready ? G.OUT2().EXE : [], row: o => ({ id: o.id, article_id: o.article_id, num_serie: nz(o.num_serie), lieu_id: nz(o.lieu_id), usage: o.usage || 'Individuel', etat: o.etat || 'Bon', origine: nz(o.origine), date_entree: nz(o.date_entree), date_sortie: nz(o.date_sortie), motif_sortie: nz(o.motif_sortie), prix_achat_htva: num(o.prix_achat_htva), tva: num(o.tva), fin_garantie: nz(o.fin_garantie), dernier_etal: nz(o.dernier_etal), dernier_vca: nz(o.dernier_vca), ancienne_affectation: nz(o.ancienne_affectation), remarque: nz(o.remarque), modif: o.modif || null, ...(G.OUT2().achat ? { indispo: nz(o.indispo), indispo_depuis: nz(o.indispo_depuis), indispo_retour: nz(o.indispo_retour), bloque: !!o.bloque } : {}), ...(G.OUT2().v30 ? { photo: nz(o.photo), emp_type: nz(o.emp_type), emp_id: nz(o.emp_id), emp_lib: nz(o.emp_lib) } : {}) }) },
    { t: 'notifications', key: 'id', list: () => G.NTF && G.NTF().ready ? G.NTF().L : [], row: o => ({ id: o.id, cree: o.cree, pour_id: o.pour_id, type: nz(o.type), titre: o.titre, texte: nz(o.texte), lien: nz(o.lien), par: nz(o.par), ...(o.par_id ? { par_id: o.par_id } : {}), lu_le: nz(o.lu_le) }) },
    { t: 'out_commandes', key: 'id', list: () => G.OUT2 && G.OUT2().achat ? G.OUT2().CMD : [], row: o => ({ id: o.id, cree: o.cree, fournisseur_id: nz(o.fournisseur_id), etat: o.etat || 'Brouillon', date_cmd: nz(o.date_cmd), date_prevue: nz(o.date_prevue), num_fournisseur: nz(o.num_fournisseur), par: nz(o.par), remarque: nz(o.remarque), modif: o.modif || null , ...(G.OUT2().v28 ? { societe_id: nz(o.societe_id) } : {}), ...(G.OUT2().v31 ? { journal: Array.isArray(o.journal) ? o.journal : [] } : {})}) },
    { t: 'out_demandes', key: 'id', list: () => G.OUT2 && G.OUT2().achat ? G.OUT2().DA : [], row: o => ({ id: o.id, cree: o.cree, article_id: nz(o.article_id), designation: nz(o.designation), qte: num(o.qte) ?? 1, lieu_id: nz(o.lieu_id), origine: nz(o.origine), lien: nz(o.lien), demandeur: nz(o.demandeur), responsable: nz(o.responsable), etat: o.etat || 'Demandée', valide1_par: nz(o.valide1_par), valide1_le: nz(o.valide1_le), valide2_par: nz(o.valide2_par), valide2_le: nz(o.valide2_le), commande_id: nz(o.commande_id), prix_htva: num(o.prix_htva), qte_recue: num(o.qte_recue) ?? 0, centre_cout: nz(o.centre_cout), remarque: nz(o.remarque), modif: o.modif || null, ...(G.OUT2().v31 ? { journal: Array.isArray(o.journal) ? o.journal : [] } : {}) }) },
    { t: 'out_controles', key: 'id', list: () => G.OUT2 && G.OUT2().achat ? G.OUT2().CTL : [], row: o => ({ id: o.id, exemplaire_id: o.exemplaire_id, type: o.type, date_ctrl: o.date_ctrl, resultat: nz(o.resultat), organisme: nz(o.organisme), num_certificat: nz(o.num_certificat), certificat: nz(o.certificat), par: nz(o.par), remarque: nz(o.remarque), cree: o.cree }) },
    { t: 'out_reservations', key: 'id', list: () => G.OUT2 && G.OUT2().achat ? G.OUT2().RES : [], row: o => ({ id: o.id, exemplaire_id: o.exemplaire_id, qui: o.qui, du: o.du, au: o.au, motif: nz(o.motif), par: nz(o.par), cree: o.cree }) },
    { t: 'out_plans_conso', key: 'id', list: () => G.OUT2 && G.OUT2().achat ? G.OUT2().PCO : [], row: o => ({ id: o.id, plan_id: o.plan_id, article_id: o.article_id, qte: num(o.qte) ?? 1 }) },
    { t: 'conges_demandes', key: 'id', list: () => G.CNG && G.CNG().ready ? G.CNG().dem : [], row: r => ({ id: r.id, personne_id: r.pid, type: r.type, du: r.du, au: r.au, demi_debut: !!r.dd, demi_fin: !!r.df, quantite: +r.q || 0, unite: r.u || 'j', statut: r.st, commentaire: nz(r.com), historique: r.hist || [], avant: r.avant || {}, cree_par: r.by || null, ...(G.CNG().v2 ? { concerne_ok: r.cok !== false, remplacants: r.rep || [] } : {}), ...(G.CNG().v3 ? { heure_debut: r.hd || null, heure_fin: r.hf || null } : {}) }), fix: r => { if (!isU(r.id)) r.id = uuid(); } },
    { t: 'conges_soldes', key: 'id', list: () => G.CNG && G.CNG().ready ? G.CNG().sol : [], row: r => ({ id: r.id, personne_id: r.pid, annee: r.an, type: r.type, droit: +r.droit || 0, report: +r.report || 0, ajustement: +r.aj || 0, note: nz(r.note) }), fix: r => { if (!isU(r.id)) r.id = uuid(); } },
    { t: 'prestations', key: 'id', list: () => G.PRS && G.PRS().ready ? G.PRS().rows : [], row: r => ({ id: r.id, personne_id: r.pid, jour: r.d, code: r.code || null, note: nz(r.note), ...(G.PRS().extras ? { extras: r.ex && (r.ex.codes?.length || r.ex.rondes?.length || r.ex.notes?.length) ? r.ex : {} } : {}) }), fix: r => { if (!isU(r.id)) r.id = uuid(); } },
    { t: 'jours_fermes', key: 'jour', list: () => G.PRS && G.PRS().ready ? G.PRS().fermes.map(f => ({ jour: f.d, lib: f.lib })) : [], row: f => ({ jour: f.jour, libelle: f.lib || 'Fermeture' }) },
    { t: 'equipes', key: 'id', list: () => G.TEAMS ? G.TEAMS() : [], row: t => ({ id: t.id, nom: t.nom, couleur: nz(t.col), responsable_id: iid(t.resp), adjoint_id: iid(t.adj), actif: t.actif !== false, remarque: nz(t.rem) }), fix: t => { if (!isU(t.id)) t.id = uuid(); } },
    { t: 'equipe_lieux', child: 'equipe_id', list: () => G.TEAMS ? G.TEAMS() : [], rows: t => [...new Set(t.lieux || [])].filter(isU).map(l => ({ equipe_id: t.id, lieu_id: l })) },
    { t: 'equipe_techniques', child: 'equipe_id', list: () => G.TEAMS ? G.TEAMS() : [], rows: t => [...new Set(t.techs || [])].filter(isU).map(l => ({ equipe_id: t.id, technique_id: l })) },
    { t: 'equipe_membres', child: 'equipe_id', list: () => G.TEAMS ? G.TEAMS() : [], rows: t => [...new Set(t.membres || [])].filter(isU).map(p => ({ equipe_id: t.id, personne_id: p })) },
    { t: 'ronde_vues', key: 'id', list: () => G.VUES ? G.VUES() : [], row: v => ({ id: v.id, nom: v.nom, proprietaire_id: iid(v.owner), partagee: !!v.shared, def: v.def || {} }) },
    { t: 'st_contacts', key: 'id', list: () => G.STD ? G.STD().CT : [], row: c => ({ id: c.id, societe_id: c.soc, nom: c.nom || '?', role: nz(c.role), telephone: nz(c.tel), gsm: nz(c.gsm), email: nz(c.email), principal: !!c.princ, remarque: nz(c.rem) }) },
    { t: 'st_contrats', key: 'id', list: () => G.STD ? G.STD().K : [], row: k => ({ id: k.id, societe_id: k.soc, numero: nz(k.num), objet: k.objet || 'Contrat d\'entretien', resume: nz(k.resume), signature: nz(k.sig), debut: nz(k.debut), fin: nz(k.fin), tacite: !!k.tacite, preavis_mois: num(k.preavis), reconduction_mois: num(k.recon), visites_an: num(k.visites), delai_urgence_h: num(k.du), delai_normal_h: num(k.dn), astreinte: !!k.astreinte, statut: k.statut || 'Actif', specificites: nz(k.spec) }) },
    { t: 'st_contrats_fin', key: 'contrat_id', list: () => G.STD ? G.STD().FIN : [], row: f => ({ contrat_id: f.contrat, montant_annuel: num(f.montant), indexation: nz(f.index), remarque: nz(f.rem) }) },
    { t: 'st_liens', key: 'id', list: () => G.STD ? G.STD().LN : [], row: l => ({ id: l.id, societe_id: l.soc, cible_id: l.cible, type: l.type || 'Partenaire', remarque: nz(l.rem) }) },
    { t: 'equipements', key: 'id', list: () => G.EQ(), row: e => ({ id: e.id, idn: nz(e.idn), nom: e.nom, cat: nz(e.cat), technique_id: iid(e.tech), lieu_id: iid(e.lieu), bat: nz(e.bat), etage: e.etage == null ? null : String(e.etage), local: e.local == null ? null : String(e.local), marque: nz(e.marque), modele: nz(e.modele), serie: nz(e.serie), mise_service: nz(e.mes), statut: e.statut || 'Actif', duree_h: num(e.h), consigne: nz(e.consigne), sous_traite: !!(e.st || e.stid), sous_traitant_id: iid(e.stid), contrat_id: iid(e.contrat), ...(G.OUT2 && G.OUT2() && G.OUT2().v30 ? { photo: nz(e.photo) } : {}) }), newOmit: ['id'], adopt: (o, r) => { o.id = r.id; } },
    { t: 'ordres_travail', key: 'id', list: () => G.OTS(), row: o => ({ id: o.id, ref: o.ref, titre: o.titre, date_prevue: nz(o.date), creneau: nz(o.cren), cree_le: o.cree, cree_par: pid(o.par) }), newOmit: ['ref'], adopt: (o, r) => { o.ref = r.ref; } },
    { t: 'interventions', key: 'id', list: () => G.INT(), row: i => ({ id: i.id, ref: i.ref, equipement_id: i.eq ? i.eq.id : null, type: i.type, sous_type: nz(i.sous), titre: nz(i.titre), lieu: nz(i.lieu), priorite: nz(i.prio), bi: i.bi == null || i.bi === '' ? null : String(i.bi), plan_id: iid(i.pid), date_prevue: nz(i.plan), heure_debut: nz(i.cin), creneau: ['P0', 'P1', 'P2'].includes(i.cren) ? i.cren : null, duree_h: num(i.h), consigne: nz(i.consigne), t1: pid(i.t1), t2: pid(i.t2), presents: (i.pres || []).map(pid).filter(Boolean), date_realisee: nz(i.real), etat: i.etat ? i.etat[0] : null, ot_id: iid(i.ot), copie_de: nz(i.dupDe), precedente: nz(i.prev), suivante: nz(i.next), lmra_heure: nz(i.lmra), lmra: i.lmraAns || null, reponses: i.rep || {}, signature: i.sig ? { techNom: i.sig.techNom, cliNom: i.sig.cliNom, cliSvc: i.sig.cliSvc, date: i.sig.date, at: i.sig.at, tech: i.sig.tech, cli: i.sig.cli } : null, cloture: i.clos || null, annulation: i.annul || null, refus: i.refus || null, attente: i.att || null, historique: !!i.hist, st_intervenant: nz(i.stInt), st_bon: nz(i.stBon), hors_contrat: !!i.hc }), newOmit: ['ref'], adopt: (o, r) => { o.ref = r.ref; }, fix: i => { if (!isU(i.id)) { i.id = uuid(); i._new = true; } } },
    { t: 'sessions', child: 'intervention_id', list: () => G.INT(), rows: i => (i.sessions || []).map(s => ({ intervention_id: i.id, debut: ts(s.deb), fin: ts(s.fin), presents: (s.qui || []).map(pid).filter(Boolean) })) },
    { t: 'materiel_intervention', child: 'intervention_id', list: () => G.INT(), rows: i => (i.mat || []).map(m => ({ intervention_id: i.id, action: m.a, article: m.n || '?', ref: nz(m.ref), quantite: num(m.q) ?? 1, saisie: nz(m.m), libre: !!m.libre })) },
    { t: 'fichiers', key: 'id', list: () => G.INT().flatMap(i => [...(i.photos || []).map(f => ({ i, f, type: 'photo' })), ...(i.scans || []).map(f => ({ i, f, type: f.rapport ? 'rapport' : 'scan' }))]).filter(x => x.f.path && isU(x.f.id) && isU(x.i.id)), row: x => ({ id: x.f.id, intervention_id: x.i.id, type: x.type, chemin: x.f.path, nom: nz(x.f.name || x.f.nom), taille: x.f.bytes ?? x.f.taille ?? null, legende: nz(x.type === 'photo' ? x.f.a : x.f.orig) }) },
    { t: 'st_documents', key: 'id', list: () => G.STD ? G.STD().DOC : [], row: d => ({ id: d.id, societe_id: d.soc, contrat_id: iid(d.contrat), type: d.type || 'Autre', nom: nz(d.nom), chemin: nz(d.path), taille: d.bytes ?? null, date_doc: nz(d.date), expiration: nz(d.exp), remarque: nz(d.rem) }) },
    { t: 'st_evaluations', key: 'id', list: () => G.STD ? G.STD().EV : [], row: v => ({ id: v.id, contrat_id: v.contrat, annee: +v.annee, note: v.note ? +v.note : null, commentaire: nz(v.com), par: nz(v.par) }) },
    { t: 'st_couts', key: 'id', list: () => G.STD ? G.STD().CO : [], row: c => ({ id: c.id, societe_id: c.soc, contrat_id: iid(c.contrat), intervention_id: iid(c.int), date_cout: c.date || new Date().toISOString().slice(0, 10), montant: num(c.montant) ?? 0, description: nz(c.desc) }) },
    { t: 'anomalies', key: 'id', list: () => G.ANOM(), row: a => { const I = a.src && G.INT().find(i => i.ref === a.src); return { id: a.uuid, ref: a.id, equipement_id: a.eq ? a.eq.id : null, equipement_nom: nz(a.eqNom || a.eq?.nom), texte: a.txt || '(sans texte)', etat: a.etat || 'À qualifier', signale: nz(a.sig), signale_approx: !!a.sigApprox, resolu: nz(a.res), source: nz(a.src), intervention_id: I ? I.id : null }; }, fix: a => { if (!isU(a.uuid)) { a.uuid = uuid(); a._new = true; } }, newOmit: ['ref'], adopt: (o, r) => { o.id = r.ref; } },
    { t: 'rondes_config', key: 'id', list: () => { const C = G.RCFG(); return Object.entries(C.forms).map(([id, def]) => ({ id, def, ordre: C.order.indexOf(id), actif: C.order.includes(id) })); }, row: o => ({ id: o.id, ordre: o.ordre < 0 ? 99 : o.ordre, actif: o.actif, def: o.def }) },
    { t: 'rondes', key: 'id', list: () => G.HIST(), row: h => ({ id: h.id, ref: h.ref, form: h.form, date_ronde: h.date, heure: nz(h.heure), par: pid(h.par), note: nz(h.note), valeurs: h.vals || {}, horodatage: h.ts || {}, lignes: h.rows || [], appels: h.appels || {}, equipements: h.eq || {}, nb_valeurs: h.nf ?? null, nb_total: h.total ?? null, alertes: h.alerts || [], sel: h.sel || null, modif: h.modif || null, source: nz(h.src), etat: nz(h.etat), intervention_id: isU(h.int) ? h.int : null, debut: nz(h.debut), fin: nz(h.fin) }), newOmit: ['ref'], adopt: (o, r) => { o.ref = r.ref; }, fix: h => { if (!isU(h.id)) { h.id = uuid(); h._new = true; } } },
    { t: 'outils', key: 'ref', list: () => G.OUT().CAT, row: c => ({ ref: c.ref, fr: c.fr || c.ref, nl: nz(c.nl), famille: nz(c.fam), type: nz(c.type), affectation: nz(c.aff), lieu: nz(c.lieu), categorie: nz(c.cat), sous_categorie: nz(c.scat), generique: nz(c.d2), modele: nz(c.mod), marque: nz(c.marque), etalonnage_requis: c.etalReq === 'Oui', etalonnage: nz(c.etal), etat: c.etat || 'Bon', archive: !!c.arch }) },
    { t: 'outils_affectations', key: 'id', list: () => G.OUT().AFF, row: a => ({ id: a.id, personne: a.tech, personne_id: pid(a.tech), ref: nz(a.ref), fr: nz(a.fr), nl: nz(a.nl), metier: nz(a.met), affectation: nz(a.aff), quantite: Math.max(1, parseInt(a.q) || 1), entree: nz(a.in), sortie: nz(a.out), statut: a.st || 'Actif', lieu: nz(a.lieu), remarque: nz(a.rem), source: nz(a.src), cree: nz(a.cree), modif: nz(a.modif) }) },
    { t: 'emprunts', key: 'id', list: () => G.OUT().EMP, row: e => ({ id: e.id, ref: e.ref, qui: e.qui || '?', qui_id: pid(e.qui), sortie: e.sortie || new Date().toISOString().slice(0, 10), retour_prevu: nz(e.prev), retour_reel: nz(e.reel), statut: e.st || 'En cours', etat_sortie: nz(e.es), etat_retour: nz(e.er), intervention_id: iid(e.intId), intervention_txt: nz(e.int), commentaire: nz(e.com), par: nz(e.par) }) },
    { t: 'epi_dotations', key: 'id', list: () => G.OUT().EPID, row: x => ({ id: x.id, personne: x.qui || '?', personne_id: pid(x.qui), ref: nz(x.ref), taille: nz(x.taille), remis: nz(x.remis), fin: nz(x.fin), remarque: nz(x.rem), ...(G.OUT2 && G.OUT2().v30 ? { article_id: nz(x.article_id), mvt_id: nz(x.mvt_id) } : {}) }), fix: x => { if (!isU(x.id)) x.id = uuid(); } },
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
    window.addEventListener('online', () => { setTimeout(() => { run(); DB.pumpUploads(); }, 1500); });
    window.addEventListener('offline', () => { st.offline = true; paint(); });
    setInterval(() => { if (OB.length || st.offline) run(); DB.pumpUploads(); }, 30000);
    if (OB.length) { st.offline = true; later(); }
    DB.kv('kv', 'rejets:' + DB.uid()).then(v => { REJ = Array.isArray(v) ? v : []; paint(); }).catch(() => { });
    document.addEventListener('click', ev => { if (ev.target.closest('#sync') && (REJ.length || st.err.length)) showRej(); });
    paint();
  }
  /* liste des modifications refusées : rien n'est jeté, on peut réessayer ou exporter */
  const LBLX = t => LBL[t] || t;
  function showRej() {
    const M = document.getElementById('modal'); if (!M) return; const esc = x => String(x ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    M.innerHTML = `<div class="modal"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="rj_t" style="max-width:720px"><h2 id="rj_t">Modifications non envoyées (${REJ.length})</h2>
      <p class="mut">Le serveur a refusé ces modifications (droits, connexion expirée, donnée modifiée entre-temps…). Elles sont gardées sur cet appareil : réessayez quand le réseau et la connexion sont revenus, ou exportez-les pour les transmettre à l'administrateur.</p>
      ${REJ.length ? `<div class="list">${REJ.slice().reverse().map(o => `<div class="item" style="cursor:default"><div><b>${esc(LBLX(o.t))}</b> · ${esc(o.kind)} · ${esc(o.val ?? '')}<div class="mut">${esc((o.at || '').slice(0, 16).replace('T', ' '))} · ${esc(o.msg || '')}</div></div></div>`).join('')}</div>` : '<p class="mut">Aucune.</p>'}
      ${st.err.length ? `<details style="margin-top:8px"><summary>Derniers messages</summary><ul>${st.err.map(x => `<li>${esc(x.at)} · ${esc(LBLX(x.t))} : ${esc(x.msg)}</li>`).join('')}</ul></details>` : ''}
      <div class="row" style="justify-content:flex-end;gap:8px;margin-top:14px;flex-wrap:wrap"><button class="btn sec" data-rj="x">Fermer</button>${REJ.length ? '<button class="btn sec" data-rj="exp">Exporter</button><button class="btn sec" data-rj="del" style="color:var(--bad)">Vider la liste</button><button class="btn" data-rj="retry">Réessayer</button>' : ''}</div></div></div>`;
    M.onclick = async ev => { const b = ev.target.closest('[data-rj]'); if (!b && !ev.target.classList.contains('modal')) return; const a = b ? b.dataset.rj : 'x';
      if (a === 'x') { M.innerHTML = ''; M.onclick = null; return; }
      if (a === 'exp') { const u = URL.createObjectURL(new Blob([JSON.stringify(REJ, null, 1)], { type: 'application/json' })), l = document.createElement('a'); l.href = u; l.download = 'gmao_non_envoye_' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.json'; document.body.appendChild(l); l.click(); setTimeout(() => { URL.revokeObjectURL(u); l.remove(); }, 1500); return; }
      if (a === 'del') { if (!confirm('Vider la liste ? Ces modifications ne seront plus renvoyées.')) return; REJ = []; st.err = []; await saveREJ(); M.innerHTML = ''; M.onclick = null; paint(); return; }
      if (a === 'retry') { const L = REJ.splice(0); st.err = []; await saveREJ(); L.forEach(o => { const { msg, at, ...op } = o; OB.push(op); }); await saveOB(); M.innerHTML = ''; M.onclick = null; try { await sb().auth.refreshSession(); } catch (e) { } await flushOB(); paint(); G && G.toast(REJ.length ? `${REJ.length} toujours refusée(s)` : 'Modifications envoyées'); } };
  }
  let MV = 0, LG = 0;
  /* garde-fou anti-suppression : au-delà de BULK lignes supprimées d'un coup dans une même table, confirmation obligatoire */
  const BULK = 5, BLK = []; let allowBulk = false;
  const LBL = { out_listes: 'Outillage · listes', out_lieux: 'Outillage · lieux de stockage', out_fournisseurs: 'Outillage · fournisseurs', out_articles: 'Outillage · catalogue', out_exemplaires: 'Outillage · exemplaires', out_mouvements: 'Outillage · mouvements de stock', out_seuils: 'Outillage · seuils', out_parametres: 'Outillage · réglages', out_demandes: 'Outillage · demandes d\'achat', out_commandes: 'Outillage · commandes', out_controles: 'Outillage · contrôles', out_reservations: 'Outillage · réservations', out_plans_conso: 'Outillage · consommables prévus', notifications: 'Notifications', lieux: 'Lieux', techniques: 'Techniques', equipements: 'Équipements', interventions: 'Interventions', personnes: 'Personnes', rondes: 'Rondes', outils: 'Outils', anomalies: 'Anomalies', ordres_travail: 'Ordres de travail', plans: 'Plans', sous_traitants: 'Sous-traitants', equipes: 'Équipes', fichiers: 'Photos et fichiers', consommables: 'Consommables' };
  function later() { clearTimeout(timer); timer = setTimeout(run, 700); }

  /* ---------- file d'attente ---------- */
  let OB = [];
  const D_ = t => T.find(d => d.t === t);
  const saveOB = () => DB.kv('kv', 'outbox:' + DB.uid(), OB.map(o => ({ ...o })));
  /* B3.27 : rondes enregistrées champ par champ — on n'envoie que les champs modifiés sur cet appareil, fusionnés avec la ligne du serveur */
  const RJ = ['valeurs', 'horodatage', 'equipements', 'lignes', 'appels'];
  const RFL = r => { const m = {}; RJ.forEach(c => { const v = r && r[c]; if (c === 'lignes' || c === 'appels') { (function walk(o, p) { if (o && typeof o === 'object') Object.entries(o).forEach(([k, x]) => walk(x, p + '\u0001' + k)); else if (o !== undefined && o !== null && o !== '') m[p] = o; })(v, c); } else Object.entries(v || {}).forEach(([k, x]) => { if (x !== undefined && x !== null && x !== '') m[c + '\u0001' + k] = x; }); }); return m; };
  function rPatch(oldS, row) { let o = {}; try { o = JSON.parse(oldS || '{}'); } catch (e) { } const A = RFL(o), B = RFL(row), set = {}, del = [];
    Object.keys(B).forEach(p => { if (A[p] !== B[p]) set[p] = B[p]; }); Object.keys(A).forEach(p => { if (!(p in B)) del.push(p); }); return { set, del }; }
  function rApply(srv, patch) { const out = {}; RJ.forEach(c => { out[c] = JSON.parse(JSON.stringify(srv[c] ?? (c === 'lignes' ? [] : {}))); });
    const put = (p, v) => { const ks = p.split('\u0001'), c = ks.shift(); let o = out[c]; for (let i = 0; i < ks.length - 1; i++) { const k = ks[i], nx = ks[i + 1]; if (o[k] == null || typeof o[k] !== 'object') o[k] = /^\d+$/.test(nx) && c !== 'valeurs' ? [] : {}; o = o[k]; } if (v === undefined) { if (Array.isArray(o)) o[ks.at(-1)] = ''; else delete o[ks.at(-1)]; } else o[ks.at(-1)] = v; };
    Object.entries(patch.set || {}).forEach(([p, v]) => put(p, v)); (patch.del || []).forEach(p => put(p, undefined)); return out; }
  function queue(op) {
    if (op.kind === 'update') { const p = OB.find(o => o.t === op.t && (o.kind === 'update' || o.kind === 'insert') && String(o.val) === String(op.val)); if (p) { p.row = { ...op.row }; if (p.kind === 'update' && op.patch) { const P = p.patch || { set: {}, del: [] }; Object.assign(P.set, op.patch.set); P.del = [...new Set([...(P.del || []).filter(x => !(x in op.patch.set)), ...op.patch.del])]; op.patch.del.forEach(x => delete P.set[x]); p.patch = P; } DB.applyOp(op); return; } }
    if (op.kind === 'replace') { const p = OB.find(o => o.t === op.t && o.kind === 'replace' && String(o.val) === String(op.val)); if (p) { p.rows = op.rows; DB.applyOp(op); return; } }
    OB.push(op); DB.applyOp(op);
  }
  async function run() {
    if (!G) return; if (busy) { again = true; return; } busy = true; again = false; paint();
    try {
      for (const d of T) {
        const cur = current(d), old = snap[d.t] || new Map();
        if (d.child) {
          for (const [id, v] of cur) { const s = JSON.stringify(v.r); if (old.get(id) === s) continue; queue({ t: d.t, kind: 'replace', child: d.child, val: id, rows: v.r }); old.set(id, s); }
          snap[d.t] = old; continue;
        }
        const ins = [];
        for (const [kk, v] of cur) { const s = JSON.stringify(v.r); if (!old.has(kk) || v.o._new) ins.push([kk, v, s]); else if (old.get(kk) !== s) { queue({ t: d.t, kind: 'update', key: d.key, val: kk, row: v.r, omit: (d.newOmit || []).filter(c => c !== d.key), ...(d.t === 'rondes' ? { patch: rPatch(old.get(kk), v.r) } : {}) }); old.set(kk, s); } }
        if (d.order) ins.sort((a, b) => d.order(a[1].o) - d.order(b[1].o));
        for (const [kk, v, s] of ins) { queue({ t: d.t, kind: 'insert', key: d.key, val: kk, row: v.r, omit: d.newOmit || [], wasNew: !!v.o._new }); delete v.o._new; old.set(kk, s); }
        if (!d.noDelete) { const dels = [...old.keys()].filter(kk => !cur.has(kk));
          /* garde-fou : une disparition massive de lignes n'est envoyée qu'après confirmation */
          if (dels.length > BULK && !allowBulk) BLK.push({ d, dels, old });
          else for (const kk of dels) { queue({ t: d.t, kind: 'delete', key: d.key, val: kk }); old.delete(kk); } }
        snap[d.t] = old;
      }
      let reload = false;
      if (BLK.length) { const b = BLK.splice(0);
        const txt = b.map(x => `• ${x.dels.length} ligne(s) dans « ${LBL[x.d.t] || x.d.t} »`).join('\n');
        if (confirm(`Attention : cet enregistrement supprimerait\n${txt}\n\nOK = je confirme ces suppressions.\nAnnuler = rien n'est supprimé et les données sont rechargées depuis la base.`))
          b.forEach(x => x.dels.forEach(kk => { queue({ t: x.d.t, kind: 'delete', key: x.d.key, val: kk }); x.old.delete(kk); }));
        else { reload = true; st.err.unshift({ t: 'garde-fou', msg: 'suppression massive bloquée', at: new Date().toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' }) }); } }
      allowBulk = false;
      const M = G.OUT().MVT || []; if (M.length > MV) { queue({ t: 'mouvements_stock', kind: 'append', rows: M.slice(0, M.length - MV).reverse().map(m => ({ ref: m.ref, quantite: m.q, reste: m.reste ?? null, par: pid(m.qui), origine: nz(m.src), intervention_id: iid(m.intId) })) }); MV = M.length; }
      const L = G.LOG(); if (L.length > LG) { const me = G.me(); queue({ t: 'journal', kind: 'append', quiet: true, rows: L.slice(0, L.length - LG).reverse().map(l => ({ qui: me?.id, action: l.a, detail: l.d == null ? null : String(l.d) })) }); LG = L.length; }
      await saveOB();
      const adopted = await flushOB();
      if (adopted) G.refresh();
      if (reload) { G.toast('Suppression bloquée : rechargement des données…'); setTimeout(() => location.reload(), 1500); }
    } catch (e) { console.error(e); }
    busy = false; paint();
    if (again) later();
  }
  let flushing = false;
  async function flushOB() {
    if (flushing) return false; flushing = true; let adopted = false, sent = 0;
    try {
      let tries = 0;
      while (OB.length) {
        authHit = false; const r = await send(OB[0]);
        if (r === 'net' && authHit) { /* jeton expiré : on renouvelle la connexion puis on renvoie (2 essais) */
          if (tries++ < 2) { try { await sb().auth.refreshSession(); } catch (e) { } continue; }
          st.auth = true; st.offline = true; break; }
        if (r === 'net') { st.offline = true; break; }
        tries = 0; st.auth = false;
        OB.shift(); sent++; if (r === 'adopt') adopted = true;
        if (sent % 10 === 0) await saveOB();
      }
      if (!OB.length) { st.offline = false; st.auth = false; st.last = new Date(); }
    } finally { await saveOB(); flushing = false; st.pending = OB.length; }
    if (!OB.length) DB.pumpUploads();
    return adopted;
  }
  /* B3.27 : une connexion expirée (jeton JWT) n'est pas un refus : la modification reste en attente, on renouvelle la connexion et on renvoie */
  const AUTHE = e => !!e && /jwt|expired|PGRST30[0-3]|not authenticated|invalid claim|token/i.test(String(e.message || '') + ' ' + String(e.code || '') + ' ' + String(e.hint || ''));
  let authHit = false, curOp = null, REJ = [];
  const NET = e => !!e && (DB.isNet(e) || (AUTHE(e) && (authHit = true)));
  const saveREJ = () => DB.kv('kv', 'rejets:' + DB.uid(), REJ.map(o => ({ ...o })));
  function remapEq(tmp, id) {
    for (const o of OB) {
      if (o.row && String(o.row.equipement_id) === String(tmp)) o.row.equipement_id = id;
      (o.rows || []).forEach(r => { if (String(r.equipement_id) === String(tmp)) r.equipement_id = id; });
      if (o.t === 'equipements' && String(o.val) === String(tmp)) { o.val = String(id); if (o.row) o.row.id = id; }
    }
    if (snap.equipements?.has(String(tmp))) { const v = snap.equipements.get(String(tmp)); snap.equipements.delete(String(tmp)); snap.equipements.set(String(id), v.replace(/^\{"id":-?\d+/, '{"id":' + id)); }
  }
  /* ce que cet appareil vient d'envoyer : pour ne pas traiter son propre écho en direct comme une modification d'un collègue */
  const RECENT = new Map(); const mark = k => RECENT.set(k, Date.now());
  const PKT = { profils: 'code', parametres: 'cle', outils: 'ref', rondes_config: 'id', st_contrats_fin: 'contrat_id', horaires: 'code', jours_fermes: 'jour' };
  function isMine(t, row) {
    const now = Date.now(), hit = k => { const v = RECENT.get(k); return v && now - v < 15000; };
    if (t === 'mouvements_stock') return hit(`${t}:m:${row.ref}|${Number(row.quantite)}`);
    const CH = { sessions: 'intervention_id', materiel_intervention: 'intervention_id', equipe_lieux: 'equipe_id', equipe_techniques: 'equipe_id', equipe_membres: 'equipe_id' };
    if (CH[t]) return hit(`${t}:i:${row[CH[t]]}`);
    if (hit(`${t}:${row[PKT[t] || 'id']}`)) return true;
    return t === 'equipements' && hit(`equipements:n:${row.nom}`);
  }
  function markOp(op) {
    if (op.kind === 'append') op.rows.forEach(r => mark(`${op.t}:m:${r.ref}|${Number(r.quantite)}`));
    else if (op.kind === 'replace') mark(`${op.t}:i:${op.val}`);
    else if (op.kind === 'insert') { mark(`${op.t}:${op.row[op.key]}`); if (op.t === 'equipements') mark(`equipements:n:${op.row.nom}`); }
    else mark(`${op.t}:${op.val}`);
  }
  /* paramétrage : fusion avec la valeur en base (les réglages inconnus de cette version sont conservés) */
  async function mergePar(r) {
    const isO = v => v && typeof v === 'object' && !Array.isArray(v);
    if (!isO(r.valeur)) return;
    const { data, error } = await sb().from('parametres').select('valeur').eq('cle', r.cle); if (NET(error)) return 'net';
    const v = data && data[0] && data[0].valeur; if (isO(v)) r.valeur = { ...v, ...r.valeur };
  }
  async function send(op) {
    markOp(op); curOp = op;
    try {
      const d = D_(op.t), q = () => sb().from(op.t);
      if (op.kind === 'append') { const { error } = await q().insert(op.rows); if (NET(error)) return 'net'; if (error && !op.quiet) handle(error, op.t); return 'ok'; }
      if (op.kind === 'replace') {
        let { error } = await q().delete().eq(op.child, op.val); if (NET(error)) return 'net';
        if (!error && op.rows.length) ({ error } = await q().insert(op.rows)); if (NET(error)) return 'net';
        if (error) handle(error, op.t); return 'ok';
      }
      if (op.kind === 'delete') {
        const { data, error } = await q().delete().eq(op.key, op.val).select(op.key); if (NET(error)) return 'net';
        if (error) handle(error, op.t); else if (!data.length) handle({ message: 'suppression refusée par vos droits (ou déjà supprimé)' }, op.t); return 'ok';
      }
      if (op.kind === 'update') {
        const r = { ...op.row }; (op.omit || []).forEach(c => delete r[c]);
        if (op.t === 'parametres' && await mergePar(r) === 'net') return 'net';
        if (op.t === 'rondes' && op.patch) { const g = await q().select(RJ.join(',')).eq(op.key, op.val); if (NET(g.error)) return 'net'; const srv = Array.isArray(g.data) ? g.data[0] : g.data;
          if (!g.error && srv) { Object.assign(r, rApply(srv, op.patch)); const v = r.valeurs || {}; if (r.nb_valeurs != null) r.nb_valeurs = Math.max(+r.nb_valeurs || 0, Object.values(v).filter(x => x !== '' && x != null).length); } }
        const { data, error } = await q().update(r).eq(op.key, op.val).select(op.key); if (NET(error)) return 'net';
        if (error) handle(error, op.t); else if (!data.length) handle({ message: 'refusé par vos droits' }, op.t); return 'ok';
      }
      /* insert */
      const r = { ...op.row }; (op.omit || []).forEach(c => delete r[c]);
      let { data, error } = await q().insert(r).select().single(); if (NET(error)) return 'net';
      if (error && /duplicate key/i.test(error.message)) {
        const u = { ...r, [op.key]: op.row[op.key] }; if (!op.wasNew) Object.assign(u, op.row);
        if (op.t === 'parametres' && await mergePar(u) === 'net') return 'net';
        ({ error } = await q().upsert(u, { onConflict: op.key })); if (NET(error)) return 'net'; if (error) handle(error, op.t); return 'ok';
      }
      if (error) { handle(error, op.t); return 'ok'; }
      if (!d || !d.adopt || !data) return 'ok';
      const oldKey = String(op.row[op.key]);
      if (op.t === 'equipements' && String(data.id) !== oldKey) { remapEq(oldKey, data.id); DB.applyOp({ t: op.t, kind: 'delete', key: 'id', val: oldKey }); }
      mark(`${op.t}:${data[op.key]}`); DB.applyOp({ t: op.t, kind: 'upsert', key: op.key === 'id' ? 'id' : op.key, row: data });
      const o = G && (d.list() || []).find(x => { const rr = d.row(x); return String(rr[d.key]) === oldKey; });
      if (o) { d.adopt(o, data); const rr = d.row(o); snap[d.t].delete(oldKey); snap[d.t].set(String(rr[d.key]), JSON.stringify(rr)); }
      return 'adopt';
    } catch (e) { if (DB.isNet(e)) return 'net'; handle({ message: e.message || String(e) }, op.t); return 'ok'; }
  }
  /* au démarrage : envoie ce qui est resté en attente sur l'appareil (avant de recharger la base) */
  async function replayStored() {
    OB = (await DB.kv('kv', 'outbox:' + DB.uid())) || [];
    if (!OB.length) return; await flushOB();
    if (OB.length && st.offline) throw new TypeError('Failed to fetch');
  }
  function handle(e, t) {
    if (!e) return false;
    if (DB.isNet(e)) { st.offline = true; return true; }
    const msg = /row-level security|permission denied|42501/i.test(e.message + (e.code || '')) ? 'refusé par vos droits' : e.message;
    st.err.unshift({ t, msg, at: new Date().toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' }) }); st.err = st.err.slice(0, 20);
    if (curOp && curOp.t === t && !curOp.quiet && !REJ.includes(curOp)) { REJ.push({ ...curOp, msg, at: new Date().toISOString() }); REJ = REJ.slice(-200); saveREJ(); }
    (G ? G.toast : console.warn)(`Non enregistré (${t}) : ${msg} · gardé sur l'appareil (touchez l'indicateur en haut pour réessayer)`); return true;
  }
  function paint() {
    const el = document.getElementById('sync'); if (!el) return;
    el.className = 'sync ' + (st.offline ? 'off' : REJ.length || st.err.length ? 'warn' : busy ? 'busy' : 'ok');
    el.textContent = st.auth ? `Reconnexion… · ${OB.length} en attente` : st.offline ? `Hors réseau · ${OB.length} en attente` : busy ? 'Enregistrement…' : REJ.length ? `⚠ ${REJ.length} non envoyé(s)` : st.err.length ? `⚠ ${st.err.length} refus` : st.last ? '✓ Enregistré ' + st.last.toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' }) : '✓ À jour';
    el.title = (st.auth ? 'Connexion expirée : renouvellement en cours, rien n\'est perdu.\n' : '') + (REJ.length ? 'Touchez pour voir les modifications non envoyées.\n' : '') + st.err.map(x => `${x.at} · ${x.t} : ${x.msg}`).join('\n'); el.style.cursor = REJ.length || st.err.length ? 'pointer' : '';
  }
  async function idle() { for (let n = 0; n < 300 && (busy || flushing); n++) await new Promise(r => setTimeout(r, 100)); }
  function resnap() { for (const d of T) { const m = current(d); snap[d.t] = new Map([...m].map(([kk, v]) => [kk, JSON.stringify(v.r)])); } MV = (G.OUT().MVT || []).length; }
  return { allowBulk: () => { allowBulk = true; }, isMine, idle, resnap, attach, run, flush: run, replayStored, pending: () => OB.length, state: () => st, clearErr: () => { st.err = []; paint(); } };
})();
