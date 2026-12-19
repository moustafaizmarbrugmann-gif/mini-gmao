/* Mini GMAO · B3.53 · Fondations de l'Outillage
   - Historique : qui a créé / modifié / supprimé quoi, quand, ancienne → nouvelle valeur (écrit par la base, script 28)
   - Références : notre référence magasin-métier-numéro, numéro pris dans la tranche réservée à la technique
   - Qualité des données : doublons et informations en double entre les tables
   - Export / import Excel : exporter, corriger en masse dans Excel, réimporter avec aperçu (la colonne « Réf » fait le lien) */
window.OUTX = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const X = () => OUT2._x(), D = () => OUT2._dump();
  const $ = s => document.querySelector(s);
  const toast = t => window.toast && window.toast(t);
  const fr = d => d ? String(d).slice(0, 10).split('-').reverse().join('/') : '';
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\b(sa|nv|bv|sprl|srl|bvba|scrl|asbl|vzw|sas|sarl|gmbh|ltd)\b/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const logJ = (a, d) => { try { if (window.OUT2 && OUT2._x) { const x = OUT2._x(); if (x && x.D) { /* journal général */ } } if (typeof window.log === 'function') window.log(a, d); } catch (e) { /* */ } };

  /* ================= historique ================= */
  const FIELD = { qui: 'Emprunteur', sortie: 'Sortie', retour_prevu: 'Retour prévu', retour_reel: 'Retour réel', statut: 'Statut', etat_sortie: 'État à la sortie', etat_retour: 'État au retour', intervention_txt: 'Intervention / bon', intervention_id: 'Intervention (lien)', commentaire: 'Commentaire', fr: 'Description FR', en: 'Description EN', nl: 'Description NL', categorie: 'Catégorie', sous_categorie: 'Sous-catégorie', famille: 'Famille métier', sous_famille: 'Sous-famille', marque: 'Marque', modele: 'Modèle', ref_fabricant: 'Réf. fabricant', ref_fournisseur: 'Réf. fournisseur', prix_htva: 'Prix HTVA', tva: 'TVA', unite: 'Unité', conditionnement: 'Conditionnement', etal_requis: 'Étalonnage requis', etal_mois: 'Périodicité étalonnage', vca_requise: 'VCA requise', vca_mois: 'Périodicité VCA', duree_vie_mois: 'Durée de vie', remarque: 'Remarque', archive: 'Masqué', societe_id: 'Fournisseur', fournisseur_id: 'Fournisseur (ancien)', technique_id: 'Technique', numero: 'Notre n°', type: 'Type', suivi: 'Suivi', lieu_id: 'Lieu', usage: 'Usage', etat: 'État', origine: 'Origine', num_serie: 'N° de série', date_entree: 'Date d\'entrée', date_sortie: 'Date de sortie', motif_sortie: 'Motif de sortie', prix_achat_htva: 'Prix d\'achat', fin_garantie: 'Fin de garantie', dernier_etal: 'Dernier étalonnage', dernier_vca: 'Dernière VCA', indispo: 'Indisponibilité', indispo_retour: 'Retour attendu', bloque: 'Bloqué', nom: 'Nom', code: 'Code', responsable_id: 'Responsable', actif: 'Actif', contact: 'Contact', telephone: 'Téléphone', email: 'E-mail', site_web: 'Site web', num_client: 'N° client', delai_jours: 'Délai', mini: 'Seuil mini', cible: 'Stock cible', emplacement: 'Emplacement', article_id: 'Article', qte: 'Quantité' };
  const showVal = (k, v) => { if (v == null || v === '') return '—'; if (v === 'true') return 'oui'; if (v === 'false') return 'non'; const x = X();
    if (k === 'societe_id') return (x.SOC().find(o => o.id === v) || {}).nom || v; if (k === 'lieu_id') return (x.lieu(v) || {}).nom || (window.EQV ? EQV.locPath(v) : v) || v;
    if (k === 'technique_id') return ((window.EQV ? EQV._dump().TECH : []).find(t => t.id === v) || {}).nom || v; if (k === 'responsable_id') return ((window.PERS ? PERS._dump() : []).find(p => p.id === v) || {}).aff || v;
    if (/^\d{4}-\d{2}-\d{2}/.test(v)) return fr(v) + (v.length > 10 && v.includes('T') ? ' ' + v.slice(11, 16) : ''); return String(v).slice(0, 120); };
  async function historyHtml(table, id) {
    const x = X();
    if (!x.V28()) return '<div class="alert w">L\'historique automatique démarre après l\'exécution du script SQL 28.</div>';
    if (!navigator.onLine) return '<div class="alert w">Hors ligne : l\'historique se consulte avec une connexion au réseau.</div>';
    try {
      const { data, error } = await DB.sb.from('historique').select('*').eq('table_nom', table).eq('ligne_id', String(id)).order('at', { ascending: false }).range(0, 299);
      if (error) throw error;
      const R = (data || []).filter(r => r.table_nom === table && String(r.ligne_id) === String(id)).sort((a, b) => String(b.at).localeCompare(String(a.at)));
      const by = {}; R.forEach(r => { const k = String(r.at).slice(0, 19) + '|' + (r.qui_nom || '') + '|' + r.action; (by[k] = by[k] || []).push(r); });
      return R.length ? `<div class="list">${Object.entries(by).map(([k, L]) => { const r = L[0], dt = new Date(r.at);
        return `<div class="item" style="cursor:default;display:block"><div class="t"><b>${esc(r.action)}</b> · ${esc(dt.toLocaleDateString('fr-BE'))} ${esc(dt.toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' }))} · ${esc(r.qui_nom || 'système')}</div>
          ${r.action === 'Modification' ? `<ul style="margin:6px 0 0 18px">${L.map(c => `<li>${esc(FIELD[c.champ] || c.champ)} : <span class="mut">${esc(showVal(c.champ, c.ancien))}</span> → <b>${esc(showVal(c.champ, c.nouveau))}</b></li>`).join('')}</ul>` : ''}</div>`; }).join('')}</div>`
        : '<p class="mut">Aucune modification enregistrée depuis l\'installation de l\'historique.</p>';
    } catch (e) { return '<div class="alert bad">Historique indisponible : ' + esc(e.message || e) + '</div>'; }
  }
  async function history(table, id, title, back) {
    const x = X();
    x.sheet(`<h2>Historique</h2><p class="mut">${esc(title || id)}</p><div id="h_body"><p class="mut">Chargement…</p></div><div class="row" style="margin-top:14px"><button class="btn sec" data-h5="x">${back ? '← Retour' : 'Fermer'}</button></div>`, true);
    $('#modal').onclick = ev => { const b = ev.target.closest('[data-h5]'); if (!b) return; if (back) back(); else x.close(); };
    const h = await historyHtml(table, id); const b = $('#h_body'); if (b) b.innerHTML = h;
  }

  /* ================= références ================= */
  function regRefs() {
    const x = X(), r = x.refsCfg(), T = x.TECHS(), ed = x.canReg(), A = D().ART;
    const used = s => A.filter(a => a.numero != null && a.numero >= s && a.numero < s + r.taille);
    const rows = [...T.map(t => [t.id, t.nom, +r.blocs[t.id]]), ['gen', 'Général / plusieurs techniques', +r.gen]];
    const miss = A.filter(a => a.numero == null).length, mag = D().LST.filter(l => l.actif !== false && !l.code).length, met = x.L('famille').filter(l => !l.code).length;
    const ex = A.find(a => a.numero != null), exL = D().LST.find(l => l.code);
    return `<div class="card"><h3>Notre référence</h3><p>Format : <b>code magasin – code métier – n°</b>. Exemple : <b>${esc([exL ? exL.code : 'MC', ex ? x.metCode(ex) || 'ELE' : 'ELE', ex ? ex.numero : 20017].join('-'))}</b></p>
      <ul class="mut" style="margin:4px 0 0 18px"><li>Le <b>n°</b> appartient à l'article (il ne change pas d'un magasin à l'autre) : n° = premier numéro libre de la tranche de sa technique, à partir de « début + 1 ».</li><li>Le <b>code magasin</b> vient du lieu de stockage (Réglages › Lieux) ; dans le catalogue, sans lieu, la référence est « métier – n° ».</li><li>Le <b>code métier</b> vient de la famille métier de l'article (Réglages › Listes).</li></ul></div>
      <div class="card"><h3>Tranches de numéros</h3><table class="stack o2tbl"><thead><tr><th>Technique</th><th>Début de tranche</th><th>Numéros</th><th>Utilisés</th><th>Restants</th></tr></thead><tbody>
      ${rows.map(([id, nom, s]) => { const u = used(s); return `<tr><td class="o2t"><b>${esc(nom)}</b></td><td><input data-rb="${esc(id)}" type="number" step="10000" min="10000" value="${s}" ${ed ? '' : 'disabled'} style="max-width:130px"></td><td>${(s + 1).toLocaleString('fr-BE')} → ${(s + r.taille - 1).toLocaleString('fr-BE')}</td><td>${u.length}</td><td>${(r.taille - 1 - u.length).toLocaleString('fr-BE')}</td></tr>`; }).join('')}</tbody></table>
      <p class="mut">Restants = taille − 1 − utilisés, soit ${(r.taille - 1).toLocaleString('fr-BE')} − utilisés. Modifier un début de tranche ne renumérote pas les articles existants.</p>
      ${ed ? '<div class="row"><span class="sp"></span><button class="btn sec" data-o5="rbOk">Enregistrer les tranches</button></div>' : ''}</div>
      <div class="card"><h3>À compléter</h3><ul style="margin:4px 0 0 18px"><li>${miss} article(s) sans numéro ${miss && ed ? '<button class="btn sec s" data-o5="numAll">Attribuer les numéros manquants</button>' : ''}<div class="mut">Choisissez d'abord la technique des articles (fiche article ou import Excel) : sans technique, le numéro est pris dans la tranche « Général ».</div></li>
        <li>${mag} lieu(x) de stockage sans code magasin ${mag ? '<button class="btn sec s" data-o2="reg" data-k="lieux">Voir les lieux</button>' : ''}</li><li>${met} famille(s) métier sans code ${met ? '<button class="btn sec s" data-o2="reg" data-k="listes">Voir les listes</button>' : ''}</li></ul></div>`;
  }
  function numAll() {
    const x = X(), L = D().ART.filter(a => a.numero == null).sort((p, q) => p.id.localeCompare(q.id));
    if (!window.confirm(`Attribuer un numéro aux ${L.length} article(s) qui n'en ont pas ? (chacun dans la tranche de sa technique)`)) return;
    let n = 0, full = 0; L.forEach(a => { const nb = x.nextNumero(a); if (nb) { a.numero = nb; a.modif = x.nowTs(); n++; } else full++; });
    toast(`${n} numéro(s) attribué(s)${full ? ' · ' + full + ' tranche(s) pleine(s)' : ''}`); x.rer();
  }

  /* ================= qualité des données ================= */
  function checks() {
    const x = X(), C = [];
    const add = (k, t, d, L, act) => C.push({ k, t, d, L, act });
    const S = x.SOC(), byN = {}; S.forEach(s => { const k = norm(s.nom); if (k) (byN[k] = byN[k] || []).push(s); });
    add('soc', 'Sociétés en double', 'Même nom (sans tenir compte des accents, majuscules et « SA », « SRL »…). Corrigez avec la colonne « Fusionner dans » de l\'export Excel.', Object.values(byN).filter(v => v.length > 1).map(v => v.map(s => s.nom + (s.type ? ' (' + s.type + ')' : '')).join(' · ')), 'excel');
    if (x.V28()) add('fou', 'Fournisseurs de l\'ancienne liste non repris', 'Ces fournisseurs n\'ont pas de fiche dans la liste commune des sociétés.', D().FOU.filter(f => !S.some(s => s.ancien === f.id)).map(f => f.id + ' · ' + f.nom), 'fou');
    add('lieu', 'Lieux de stockage non reliés au site', 'Le lieu n\'est pas relié à la liste commune des lieux (site › bâtiment › local) : son bâtiment et son local sont encore en texte libre.', D().LST.filter(l => l.actif !== false && !l.lieu_id).map(l => l.nom + (l.batiment || l.local ? ' — texte : ' + [l.batiment, l.local].filter(Boolean).join(' · ') : '')), 'lieux');
    add('code', 'Lieux de stockage sans code magasin', 'Le code magasin sert à notre référence.', D().LST.filter(l => l.actif !== false && !l.code).map(l => l.nom), 'lieux');
    add('met', 'Familles métier sans code', 'Le code métier sert à notre référence.', x.L('famille').filter(l => !l.code).map(l => l.fr), 'listes');
    if (window.EQ || (window.OUT && window.EQV)) { const EQL = (typeof EQ !== 'undefined' ? EQ : []) || []; const bad = EQL.filter(e => e.lieu && (e.bat || e.local) && window.EQV).filter(e => { const p = norm(EQV.locPath(e.lieu)); return [e.bat, e.local].filter(Boolean).some(t => !p.includes(norm(t))); });
      add('eq', 'Équipements : bâtiment ou local en double et différent', 'L\'équipement a un lieu dans la liste commune ET un bâtiment / local en texte qui ne correspond pas.', bad.map(e => (e.idn || e.nom) + ' — lieu : ' + EQV.locPath(e.lieu) + ' · texte : ' + [e.bat, e.local].filter(Boolean).join(' / ')), null); }
    const P = window.PERS ? PERS._dump() : [], pN = {}; P.forEach(p => { const k = norm(p.aff); if (k) (pN[k] = pN[k] || []).push(p); });
    add('pers', 'Personnes en double', 'Même nom affiché pour plusieurs fiches personne.', Object.values(pN).filter(v => v.length > 1).map(v => v[0].aff + ' × ' + v.length), null);
    const A = D().ART.filter(a => !a.archive), aN = {}; A.forEach(a => { const k = [norm(a.fr), norm(a.marque), norm(a.modele)].join('|'); (aN[k] = aN[k] || []).push(a); });
    add('art', 'Articles en double', 'Même description, marque et modèle. Corrigez avec la colonne « Fusionner dans » de l\'export Excel.', Object.values(aN).filter(v => v.length > 1).map(v => v.map(a => a.id).join(', ') + ' · ' + v[0].fr), 'excel');
    add('tech', 'Articles sans technique', 'Sans technique, le numéro est pris dans la tranche « Général ».', A.filter(a => !a.technique_id).map(a => a.id + ' · ' + a.fr), 'excel');
    const O = window.OUT ? OUT._dump() : { AFF: [], EMP: [], EPID: [] }, known = n => !n || P.some(p => p.aff === n || (p.alias || []).includes(n));
    add('nom', 'Noms écrits à la main sans fiche personne', 'Attributions, emprunts ou EPI liés à un nom qui ne correspond à aucune fiche personne.', [...new Set([...O.AFF.map(a => a.tech), ...O.EMP.map(e => e.qui), ...(O.EPID || []).map(e => e.qui)].filter(n => n && !known(n)))], null);
    return C;
  }
  const qualCount = () => { try { return checks().reduce((s, c) => s + c.L.length, 0); } catch (e) { return 0; } };
  function regQualite() {
    const C = checks(), tot = C.reduce((s, c) => s + c.L.length, 0);
    return `<div class="card"><h3>Qualité des données</h3><p class="mut">${tot} point(s) à vérifier. Une information doit exister une seule fois : les sociétés, les lieux et les personnes sont communs à toute l'application. Les colonnes devenues inutiles restent dans la base (rien n'est supprimé), mais l'application ne les utilise plus ; les différences sont listées ici.</p>
      <div class="row" style="gap:8px"><button class="btn sec s" data-o2="reg" data-k="excel">📊 Export / import Excel</button></div></div>
      ${C.map(c => `<div class="card"><div class="row" style="gap:8px;flex-wrap:wrap"><h3 style="margin:0">${esc(c.t)}</h3><span class="tag ${c.L.length ? 's-att' : 's-real'}">${c.L.length}</span><span class="sp"></span>${c.L.length && c.act ? `<button class="btn sec s" data-o2="reg" data-k="${c.act}">Corriger</button>` : ''}</div><p class="mut">${esc(c.d)}</p>
        ${c.L.length ? `<ul style="margin:4px 0 0 18px">${c.L.slice(0, 15).map(l => `<li>${esc(l)}</li>`).join('')}${c.L.length > 15 ? `<li class="mut">… et ${c.L.length - 15} autre(s)</li>` : ''}</ul>` : '<p class="mut">Rien à signaler.</p>'}</div>`).join('')}`;
  }

  /* ================= export / import Excel ================= */
  const loadX = () => window.ExcelJS ? Promise.resolve(window.ExcelJS) : new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'exceljs.min.js'; s.onload = () => ok(window.ExcelJS); s.onerror = () => ko(new Error('bibliothèque Excel introuvable')); document.head.appendChild(s); });
  const ON = ['Oui', 'Non'], yes = v => /^(oui|o|yes|y|1|vrai|true|x)$/i.test(String(v || '').trim());
  const iso10 = v => { if (v == null || v === '') return null; if (v instanceof Date) return new Date(v.getTime() - v.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); const s = String(v).trim(); let m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/.exec(s); if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); return m ? m[0] : '§' + s; };
  const numN = v => { if (v == null || v === '') return null; const n = +String(v).replace(/\s/g, '').replace(',', '.'); return isNaN(n) ? '§' + v : n; };
  const txt = v => { if (v == null) return null; if (typeof v === 'object') { if (v.richText) v = v.richText.map(r => r.text).join(''); else if (v.text != null) v = v.text; else if (v.result != null) v = v.result; else if (v instanceof Date) return v; } const s = String(v).trim(); return s === '' ? null : s; };
  /* définition des feuilles : colonnes avec lecture (get) et écriture (set) ; list = valeurs permises (liste déroulante dans Excel) */
  function defs() {
    const x = X(), d = D(), L = t => x.L(t).map(l => l.fr), techN = () => ['Général', ...x.TECHS().map(t => t.nom)], tech2id = n => n === 'Général' || !n ? null : (x.TECHS().find(t => t.nom === n) || {}).id || '§' + n;
    const fouN = () => x.SOC().filter(o => x.isFou(o)).map(o => o.nom), fou2id = n => !n ? null : (x.SOC().find(o => o.nom === n) || {}).id || '§' + n;
    const lieuN = () => d.LST.map(l => l.nom), lieu2id = n => !n ? null : (d.LST.find(l => l.nom === n) || {}).id || '§' + n;
    const persN = () => (window.PERS ? PERS._dump() : []).filter(p => p.actif !== false).map(p => p.aff), pers2id = n => !n ? null : ((window.PERS ? PERS._dump() : []).find(p => p.aff === n) || {}).id || '§' + n;
    const geo = () => x.geoOpts(), geo2id = n => !n ? null : (geo().find(g => g[1] === n) || [])[0] || '§' + n;
    const SUIVI = [['unite', 'À l\'unité'], ['quantite', 'En quantité']], suiviL = v => (SUIVI.find(s => s[0] === v) || [, v])[1], suivi2 = n => (SUIVI.find(s => s[1] === n || s[0] === n) || [])[0] || '§' + n;
    const TYPES = ['Outil', 'Appareil de mesure', 'EPI', 'EPC', 'Consommable', 'Pièce de rechange'];
    const ro = (h, get, w = 18) => ({ h, get, ro: true, w });
    const S = [];
    S.push({ k: 'cat', name: 'Catalogue', rows: () => d.ART, keyOf: o => o.id, canView: () => lv('o_cat') >= 1, canEdit: () => x.canEdit(), canCreate: true, merge: 'art',
      create: () => ({ id: x.nextId(d.ART, 'ART-', 6), type: 'Outil', suivi: 'unite', tva: 21, unite: 'pc', archive: false, ancienne_ref: null, cree: x.nowTs(), modif: x.nowTs() }), add: o => { d.ART.unshift(o); },
      after: o => { if (x.V28() && o.numero == null) { const nb = x.nextNumero(o); if (nb) o.numero = nb; } x.mirror(o); }, need: o => !o.fr ? 'Description FR obligatoire' : null,
      cols: [ro('Notre réf.', o => x.notreRef(o)), ro('Notre n°', o => o.numero ?? '', 10),
        { h: 'Statut', list: () => ['Actif', 'Masqué'], get: o => o.archive ? 'Masqué' : 'Actif', set: (o, v) => { o.archive = v === 'Masqué'; }, w: 10 },
        { h: 'Type', list: () => TYPES, get: o => o.type, set: (o, v) => { o.type = v; } }, { h: 'Suivi', list: () => SUIVI.map(s => s[1]), get: o => suiviL(o.suivi), conv: suivi2, set: (o, v) => { o.suivi = v; }, w: 13 },
        { h: 'Description FR', get: o => o.fr, set: (o, v) => { o.fr = v; }, w: 40 }, { h: 'Description EN', get: o => o.en, set: (o, v) => { o.en = v; }, w: 30 }, { h: 'Description NL', get: o => o.nl, set: (o, v) => { o.nl = v; }, w: 30 },
        { h: 'Catégorie', list: () => L('categorie'), lt: 'categorie', get: o => o.categorie, set: (o, v) => { o.categorie = v; } }, { h: 'Sous-catégorie', list: () => L('sous_categorie'), lt: 'sous_categorie', get: o => o.sous_categorie, set: (o, v) => { o.sous_categorie = v; } },
        { h: 'Famille métier', list: () => L('famille'), lt: 'famille', get: o => o.famille, set: (o, v) => { o.famille = v; } }, { h: 'Sous-famille', list: () => L('sous_famille'), lt: 'sous_famille', get: o => o.sous_famille, set: (o, v) => { o.sous_famille = v; } },
        ...(x.V28() ? [{ h: 'Technique', list: techN, get: o => o.technique_id ? ((window.EQV ? EQV._dump().TECH : []).find(t => t.id === x.techRoot(o.technique_id)) || {}).nom : 'Général', conv: tech2id, set: (o, v) => { o.technique_id = v; } }] : []),
        { h: 'Marque', get: o => o.marque, set: (o, v) => { o.marque = v; } }, { h: 'Modèle', get: o => o.modele, set: (o, v) => { o.modele = v; } }, { h: 'Réf. fabricant', get: o => o.ref_fabricant, set: (o, v) => { o.ref_fabricant = v; } },
        { h: 'Fournisseur', list: fouN, get: o => (x.fou(x.afou(o)) || {}).nom, conv: fou2id, set: (o, v) => x.setAfou(o, v) }, { h: 'Réf. fournisseur', get: o => o.ref_fournisseur, set: (o, v) => { o.ref_fournisseur = v; } },
        ...(x.canPrix() ? [{ h: 'Prix HTVA', num: 1, get: o => o.prix_htva, set: (o, v) => { o.prix_htva = v; }, w: 11 }, { h: 'TVA %', num: 1, get: o => o.tva, set: (o, v) => { o.tva = v; }, w: 8 }] : []),
        { h: 'Unité', list: () => L('unite'), lt: 'unite', get: o => o.unite, set: (o, v) => { o.unite = v || 'pc'; }, w: 9 }, { h: 'Conditionnement', num: 1, get: o => o.conditionnement, set: (o, v) => { o.conditionnement = v; }, w: 10 },
        { h: 'Étalonnage requis', list: () => ON, get: o => o.etal_requis ? 'Oui' : 'Non', set: (o, v) => { o.etal_requis = v === 'Oui'; }, w: 10 }, { h: 'Étalonnage tous les (mois)', num: 1, get: o => o.etal_mois, set: (o, v) => { o.etal_mois = v; }, w: 10 },
        { h: 'VCA requise', list: () => ON, get: o => o.vca_requise ? 'Oui' : 'Non', set: (o, v) => { o.vca_requise = v === 'Oui'; }, w: 10 }, { h: 'VCA tous les (mois)', num: 1, get: o => o.vca_mois, set: (o, v) => { o.vca_mois = v; }, w: 10 },
        { h: 'Durée de vie (mois)', num: 1, get: o => o.duree_vie_mois, set: (o, v) => { o.duree_vie_mois = v; }, w: 10 }, { h: 'Remarque', get: o => o.remarque, set: (o, v) => { o.remarque = v; }, w: 30 },
        { h: 'Fusionner dans', merge: 1, get: () => null, w: 14 }] });
    const exeCols = () => [{ h: 'Article (réf.)', get: o => o.article_id, set: (o, v) => { o.article_id = v; }, w: 13 }, ro('Article', o => (x.art(o.article_id) || {}).fr, 34), ro('Notre réf.', o => x.notreRef(x.art(o.article_id), o.lieu_id)),
        { h: 'Statut', list: () => ['En service', 'Sorti'], get: o => o.date_sortie ? 'Sorti' : 'En service', set: (o, v) => { if (v === 'En service') { o.date_sortie = null; o.motif_sortie = null; } else if (!o.date_sortie) o.date_sortie = new Date().toISOString().slice(0, 10); }, w: 11 },
        { h: 'N° de série', get: o => o.num_serie, set: (o, v) => { o.num_serie = v; } }, { h: 'Lieu', list: lieuN, get: o => (x.lieu(o.lieu_id) || {}).nom, conv: lieu2id, set: (o, v) => { o.lieu_id = v; } },
        { h: 'Usage', list: () => ['Individuel', 'Commun'], get: o => o.usage, set: (o, v) => { o.usage = v; }, w: 11 }, { h: 'État', list: () => L('etat'), lt: 'etat', get: o => o.etat, set: (o, v) => { o.etat = v || 'Bon'; }, w: 12 }, { h: 'Origine', list: () => ['Neuf', 'Récupération'], get: o => o.origine, set: (o, v) => { o.origine = v; }, w: 12 },
        { h: 'Date d\'entrée', date: 1, get: o => o.date_entree, set: (o, v) => { o.date_entree = v; }, w: 12 }, ...(x.canPrix() ? [{ h: 'Prix d\'achat HTVA', num: 1, get: o => o.prix_achat_htva, set: (o, v) => { o.prix_achat_htva = v; }, w: 11 }] : []),
        { h: 'Fin de garantie', date: 1, get: o => o.fin_garantie, set: (o, v) => { o.fin_garantie = v; }, w: 12 }, { h: 'Dernier étalonnage', date: 1, get: o => o.dernier_etal, set: (o, v) => { o.dernier_etal = v; }, w: 12 }, { h: 'Dernière VCA', date: 1, get: o => o.dernier_vca, set: (o, v) => { o.dernier_vca = v; }, w: 12 },
        { h: 'Date de sortie', date: 1, get: o => o.date_sortie, set: (o, v) => { o.date_sortie = v; }, w: 12 }, { h: 'Motif de sortie', list: () => L('motif'), lt: 'motif', get: o => o.motif_sortie, set: (o, v) => { o.motif_sortie = v; } }, { h: 'Remarque', get: o => o.remarque, set: (o, v) => { o.remarque = v; }, w: 30 }];
    const where = o => window.OUTS && OUTS.on() ? (() => { const p = OUTS.empOf(o); return OUTS.ETLAB[p.type] + (p.lib ? ' : ' + p.lib : ''); })() : (x.lieu(o.lieu_id) || {}).nom || '';
    const exeDef = (k, name, filt, usage, view) => ({ k, name, rows: () => d.EXE.filter(filt), keyOf: o => o.id, canView: view, canEdit: () => x.canEdit(), canCreate: true,
      create: () => ({ id: x.nextId(d.EXE, 'OT-', 6), usage, etat: 'Bon', origine: 'Neuf', ancienne_affectation: null, cree: x.nowTs(), modif: x.nowTs() }), add: o => { d.EXE.unshift(o); },
      after: o => { const a = x.art(o.article_id); if (a) x.mirror(a); }, need: o => !o.article_id || !x.art(o.article_id) ? 'Article (réf.) inconnu' : null,
      cols: (() => { const c = exeCols(); c.splice(3, 0, ro('Où est-il ?', where, 26)); return c; })() });
    S.push(exeDef('exe', 'Matériel', () => true, 'Individuel', () => lv('o_cat') >= 1));
    S.push(exeDef('com', 'Outillage commun', o => o.usage === 'Commun', 'Commun', () => lv('o_com') >= 1 || lv('o_cat') >= 1));
    /* Par technicien : attributions (ancienne table, toujours utilisée pour la fiche de remise et la liste de départ) */
    const O1 = () => (window.OUT ? OUT._dump() : { AFF: [], CAT: [], L: {} });
    const techL = () => (window.OUT && OUT.techList ? OUT.techList() : persN());
    const refConv = n => { const C1 = O1().CAT; if (C1.some(c => c.ref === n)) return n; const a = d.ART.find(z => z.id === n || (x.notreRef(z) && x.notreRef(z) === n)); return a && a.ancienne_ref && C1.some(c => c.ref === a.ancienne_ref) ? a.ancienne_ref : '§' + n; };
    const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
    S.push({ k: 'aff', name: 'Par technicien', rows: () => O1().AFF, keyOf: o => o.id, canView: () => lv('o_tech') >= 1, canEdit: () => lv('o_tech') >= 2, canCreate: true,
      create: () => ({ id: 'AFF-XL-' + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase(), src: 'Import Excel', aff: 'Individuel', q: 1, st: 'Actif', in: today(), out: null, lieu: null, rem: null, cree: today(), modif: x.nowTs() }),
      add: o => { const c = O1().CAT.find(k => k.ref === o.ref) || {}; if (!o.fr) o.fr = c.fr || null; if (!o.nl) o.nl = c.nl || null; if (!o.met) o.met = c.fam || null; O1().AFF.unshift(o); },
      after: o => { d.EXE.filter(e => e.ancienne_affectation === o.id && e.emp_type === 'Technicien').forEach(e => { if (o.st !== 'Actif') { e.emp_type = null; e.emp_id = null; e.emp_lib = null; } else e.emp_lib = o.tech; e.modif = x.nowTs(); }); },
      need: o => !o.tech ? 'Technicien obligatoire' : !o.ref || !O1().CAT.some(c => c.ref === o.ref) ? 'Outil (réf.) inconnu (ancienne réf. CHU-… ou ART-… d\'un article qui en a une)' : null,
      cols: [{ h: 'Technicien', list: techL, soft: 1, get: o => o.tech, set: (o, v) => { o.tech = v; }, w: 20 }, { h: 'Outil (réf.)', newOnly: 1, get: o => o.ref, conv: refConv, set: (o, v) => { o.ref = v; }, w: 14 },
        ro('Outil', o => (O1().CAT.find(c => c.ref === o.ref) || {}).fr || o.fr, 34), ro('N° matériel', o => d.EXE.filter(e => e.ancienne_affectation === o.id).map(e => e.id).join(', '), 14),
        { h: 'Métier', list: () => O1().L.metiers || [], soft: 1, get: o => o.met, set: (o, v) => { o.met = v; } }, { h: 'Affectation', list: () => ['Individuel', 'Commun'], soft: 1, get: o => o.aff, set: (o, v) => { o.aff = v; }, w: 12 },
        { h: 'Quantité', num: 1, get: o => o.q, set: (o, v) => { o.q = Math.max(1, parseInt(v) || 1); }, w: 9 }, { h: 'Entrée', date: 1, get: o => o.in, set: (o, v) => { o.in = v; }, w: 12 }, { h: 'Sortie', date: 1, get: o => o.out, set: (o, v) => { o.out = v; }, w: 12 },
        { h: 'Statut', list: () => ['Actif', 'Sorti'], get: o => o.st, set: (o, v) => { o.st = v; if (v === 'Sorti' && !o.out) o.out = today(); if (v === 'Actif') o.out = null; }, w: 10 },
        { h: 'Lieu', list: () => O1().L.lieux || [], soft: 1, get: o => o.lieu, set: (o, v) => { o.lieu = v; } }, { h: 'Remarque', get: o => o.rem, set: (o, v) => { o.rem = v; }, w: 30 }] });
    if (x.stockOn()) S.push({ k: 'stk', name: 'Stock', rows: () => { const M = x.stockMap(), R = new Map(); M.forEach((v, k) => { if (v !== 0) R.set(k, { id: k, article_id: k.split('@')[0], lieu_id: k.split('@')[1] }); }); d.SEU.forEach(s => R.set(s.id, { id: s.id, article_id: s.article_id, lieu_id: s.lieu_id })); return [...R.values()].filter(r => x.art(r.article_id) && r.lieu_id); },
      keyOf: o => o.id, canView: () => lv('o_cons') >= 1, canEdit: () => x.canStk(), canCreate: true, create: () => ({ id: null }), add: o => { o.id = o.article_id + '@' + o.lieu_id; },
      need: o => !x.art(o.article_id) ? 'Article (réf.) inconnu' : !x.lieu(o.lieu_id) ? 'Lieu inconnu' : null, virt: 1,
      cols: [{ h: 'Article (réf.)', newOnly: 1, get: o => o.article_id, set: (o, v) => { o.article_id = v; }, w: 13 }, ro('Article', o => (x.art(o.article_id) || {}).fr, 34), { h: 'Lieu', newOnly: 1, list: lieuN, get: o => (x.lieu(o.lieu_id) || {}).nom, conv: lieu2id, set: (o, v) => { o.lieu_id = v; } },
        ro('Notre réf.', o => x.notreRef(x.art(o.article_id), o.lieu_id)), ro('Réf. fournisseur', o => (x.art(o.article_id) || {}).ref_fournisseur), ro('Stock actuel', o => x.qAt(o.article_id, o.lieu_id), 10),
        { fx: 1, h: 'Emplacement', get: o => (x.seuil(o.article_id, o.lieu_id) || {}).emplacement, set: (o, v) => seuilSet(o, 'emplacement', v) }, { fx: 1, h: 'Seuil mini', num: 1, get: o => (x.seuil(o.article_id, o.lieu_id) || {}).mini, set: (o, v) => seuilSet(o, 'mini', v), w: 10 },
        { fx: 1, h: 'Stock cible', num: 1, get: o => (x.seuil(o.article_id, o.lieu_id) || {}).cible, set: (o, v) => seuilSet(o, 'cible', v), w: 10 },
        { fx: 1, h: 'Stock compté', num: 1, count: 1, get: () => null, set: (o, v) => { const th = x.qAt(o.article_id, o.lieu_id), df = x.r3(v - th); if (df) x.addMvt({ article_id: o.article_id, lieu_id: o.lieu_id, type: 'Correction d\'inventaire', qte: df, lien: 'Import Excel du ' + fr(new Date().toISOString()), remarque: 'compté ' + v + ', théorique ' + th }); }, w: 10 }] });
    S.push({ k: 'lst', name: 'Lieux de stockage', rows: () => d.LST, keyOf: o => o.id, canEdit: () => x.canReg(), canCreate: true, merge: 'lieu',
      create: () => ({ id: x.nextId(d.LST, 'LS-', 4), actif: true }), add: o => { d.LST.push(o); }, need: o => !o.nom ? 'Nom obligatoire' : null,
      cols: [{ h: 'Statut', list: () => ['Actif', 'Masqué'], get: o => o.actif === false ? 'Masqué' : 'Actif', set: (o, v) => { o.actif = v !== 'Masqué'; }, w: 10 }, { h: 'Nom', get: o => o.nom, set: (o, v) => { o.nom = v; }, w: 28 },
        ...(x.V28() ? [{ h: 'Code magasin', get: o => o.code, set: (o, v) => { o.code = v ? String(v).toUpperCase() : null; }, w: 10 }, { h: 'Emplacement sur le site', list: () => geo().map(g => g[1]), get: o => o.lieu_id && window.EQV ? EQV.locPath(o.lieu_id) : null, conv: geo2id, set: (o, v) => { o.lieu_id = v; }, w: 34 }] : []),
        { h: 'Type', list: () => ['Magasin', 'Atelier', 'Camionnette', 'Armoire', 'Local technique'], get: o => o.type, set: (o, v) => { o.type = v; } }, { h: 'Responsable', list: persN, get: o => ((window.PERS ? PERS._dump() : []).find(p => p.id === o.responsable_id) || {}).aff, conv: pers2id, set: (o, v) => { o.responsable_id = v; } },
        { h: 'Remarque', get: o => o.remarque, set: (o, v) => { o.remarque = v; }, w: 30 }, { h: 'Fusionner dans', merge: 1, get: () => null, w: 14 }] });
    if (x.V28()) S.push({ k: 'soc', name: 'Sociétés', rows: () => x.SOC(), keyOf: o => o.id, canEdit: () => x.canReg(), canCreate: true, merge: 'soc', rowEdit: o => x.isFou(o) || lv('st') >= 2 || lv('param') >= 2,
      create: () => ({ id: uuid(), contrat: '', fin: '', dom: '', adr: '', cp: '', ville: '', pays: '', spec: '', ancien: null, _v28: true, type: 'Fournisseur', actif: true, tva: '', client: '', contact: '', tel: '', email: '', web: '', rem: '', code: '' }), add: o => { STM._dump().S.push(o); }, need: o => !o.nom ? 'Nom obligatoire' : null,
      cols: [{ h: 'Statut', list: () => ['Active', 'Masquée'], get: o => o.actif === false ? 'Masquée' : 'Active', set: (o, v) => { o.actif = v !== 'Masquée'; }, w: 10 }, { h: 'Nom', get: o => o.nom, set: (o, v) => { o.nom = v; }, w: 30 },
        { h: 'Type', list: () => ['Fournisseur', 'Sous-traitant', 'Fournisseur et sous-traitant'], get: o => o.type, set: (o, v) => { o.type = v; }, w: 22 }, { h: 'Code', get: o => o.code, set: (o, v) => { o.code = v || ''; }, w: 10 },
        { h: 'N° TVA', get: o => o.tva, set: (o, v) => { o.tva = v || ''; } }, { h: 'Contact', get: o => o.contact, set: (o, v) => { o.contact = v || ''; } }, { h: 'Téléphone', get: o => o.tel, set: (o, v) => { o.tel = v || ''; } }, { h: 'E-mail', get: o => o.email, set: (o, v) => { o.email = v || ''; }, w: 26 },
        { h: 'Site web', get: o => o.web, set: (o, v) => { o.web = v || ''; } }, { h: 'Notre n° client', get: o => o.client, set: (o, v) => { o.client = v || ''; } }, { h: 'Délai (jours)', num: 1, get: o => o.delai, set: (o, v) => { o.delai = v; }, w: 10 },
        { h: 'Remarque', get: o => o.rem, set: (o, v) => { o.rem = v || ''; }, w: 30 }, { h: 'Fusionner dans', merge: 1, get: () => null, w: 14 }] });
    const LT = [['categorie', 'Catégorie'], ['sous_categorie', 'Sous-catégorie'], ['famille', 'Famille métier'], ['sous_famille', 'Sous-famille'], ['etat', 'État'], ['unite', 'Unité'], ['tva', 'TVA'], ['motif', 'Motif de sortie']];
    S.push({ k: 'lis', name: 'Listes', rows: () => d.LIS, keyOf: o => o.id, canEdit: () => x.canReg(), canCreate: true,
      create: () => ({ id: null, actif: true, ordre: 0 }), add: o => { o.id = (o.type.slice(0, 3) + '-' + x.slug3(o.fr) + '-' + Date.now().toString(36)).slice(0, 55); d.LIS.push(o); }, need: o => !o.type || !o.fr ? 'Liste et libellé FR obligatoires' : null,
      cols: [{ h: 'Statut', list: () => ['Active', 'Masquée'], get: o => o.actif === false ? 'Masquée' : 'Active', set: (o, v) => { o.actif = v !== 'Masquée'; }, w: 10 }, { h: 'Liste', list: () => LT.map(l => l[1]), get: o => (LT.find(l => l[0] === o.type) || [, o.type])[1], conv: n => (LT.find(l => l[1] === n) || [])[0] || '§' + n, set: (o, v) => { o.type = v; } },
        { h: 'Libellé FR', get: o => o.fr, set: (o, v) => { const old = o.fr; o.fr = v; renameList(o, old, v); }, w: 30 }, { h: 'Libellé EN', get: o => o.en, set: (o, v) => { o.en = v; }, w: 24 }, { h: 'Libellé NL', get: o => o.nl, set: (o, v) => { o.nl = v; }, w: 24 },
        ...(x.V28() ? [{ h: 'Code', get: o => o.code, set: (o, v) => { o.code = v ? String(v).toUpperCase() : null; }, w: 9 }] : []), { h: 'Parent (libellé FR)', get: o => (d.LIS.find(p => p.id === o.parent) || {}).fr, conv: n => !n ? null : (d.LIS.find(p => p.fr === n && ['categorie', 'famille'].includes(p.type)) || {}).id || '§' + n, set: (o, v) => { o.parent = v; } },
        { h: 'Ordre', num: 1, get: o => o.ordre, set: (o, v) => { o.ordre = v || 0; }, w: 8 }] });
    return S;
  }
  const lv = k => X().lv(k);
  function seuilSet(o, f, v) { const x = X(); let s = x.seuil(o.article_id, o.lieu_id); if (!s) { s = { id: o.article_id + '@' + o.lieu_id, article_id: o.article_id, lieu_id: o.lieu_id, mini: null, cible: null, emplacement: null }; D().SEU.push(s); } s[f] = v; }
  function renameList(o, old, v) { if (!old || old === v) return; const f = { categorie: 'categorie', sous_categorie: 'sous_categorie', famille: 'famille', sous_famille: 'sous_famille' }[o.type]; if (f) D().ART.forEach(a => { if (a[f] === old) { a[f] = v; a.modif = X().nowTs(); } }); if (o.type === 'etat') D().EXE.forEach(e => { if (e.etat === old) e.etat = v; }); }
  const cell = (def, c, o) => { const v = c.get(o); return v == null ? '' : v; };

  /* groupes proposés dans Réglages › Export / import Excel (= onglets de l'outillage) */
  const GROUPS = [['tech', 'Par technicien', ['aff']], ['com', 'Outillage commun', ['com']], ['cat', 'Catalogue', ['cat']], ['stock', 'Stock (quantités et matériel numéroté)', ['stk', 'exe']], ['reg', 'Réglages (lieux de stockage, sociétés, listes)', ['lst', 'soc', 'lis']]];
  const canX = () => X().isAdmin() || X().can('stock.list.xlx');
  const canI = () => X().isAdmin() || X().can('stock.list.xli');
  const XS = { g: null, bk: true };
  const visGroups = () => { const S = defs(); return GROUPS.map(g => [g[0], g[1], g[2].filter(k => S.some(d => d.k === k && (!d.canView || d.canView())))]).filter(g => g[2].length); };
  const selKeys = () => { const V = visGroups(); if (!XS.g) XS.g = new Set(V.map(g => g[0])); return V.filter(g => XS.g.has(g[0])).flatMap(g => g[2]); };
  async function exportX(keys, prefix) {
    if (!canX()) return toast('Export Excel non autorisé pour votre profil (Profils et droits › Outillage › Réglages › Exporter vers Excel)');
    const w0 = $('#x_w'); if (w0) w0.textContent = 'Préparation du fichier…';
    let XL; try { XL = await loadX(); } catch (e) { return toast('Export impossible : ' + e.message); }
    keys = keys || selKeys(); if (!keys.length) return toast('Cochez au moins une partie à exporter');
    const ORD = GROUPS.flatMap(g => g[2]), S = defs().filter(d => keys.includes(d.k) && (!d.canView || d.canView())).sort((p, q) => ORD.indexOf(p.k) - ORD.indexOf(q.k)), wb = new XL.Workbook(); wb.creator = 'Mini GMAO'; wb.created = new Date();
    const rd = wb.addWorksheet('Lisez-moi');
    [['Mini GMAO — export de l\'Outillage du ' + new Date().toLocaleString('fr-BE')], [''], ['Comment corriger en masse :'],
      ['1. Corrigez les cellules blanches. Les colonnes grises sont des informations (elles ne sont pas réimportées).'],
      ['2. Ne modifiez jamais la colonne « Réf » : c\'est elle qui relie chaque ligne à la base de données.'],
      ['3. Nouvelle ligne : laissez « Réf » vide et remplissez les colonnes.'], ['4. Une ligne supprimée dans Excel ne supprime rien. Pour retirer une ligne : Statut = Masqué (récupérable).'],
      ['5. Doublon : écrivez la Réf à garder dans « Fusionner dans » sur la ligne en trop. Tout ce qui y est lié passe sur la Réf gardée, puis la ligne en trop est masquée.'],
      ['6. Stock : « Stock compté » crée une correction d\'inventaire (écart = compté − stock actuel).'],
      ['7. Réimportez le fichier : l\'application affiche un aperçu de toutes les modifications avant de les appliquer. Tout est inscrit dans l\'historique (qui, quand, ancienne → nouvelle valeur).']].forEach(r => rd.addRow(r));
    rd.getColumn(1).width = 120; rd.getRow(1).font = { bold: true, size: 14 };
    const ls = wb.addWorksheet('Valeurs', { state: 'veryHidden' }); let lcol = 0; const listRef = {};
    S.forEach(def => {
      const ws = wb.addWorksheet(def.name, { views: [{ state: 'frozen', xSplit: 1, ySplit: 1 }] }), R = def.rows();
      const cols = [{ h: 'Réf', ro: true, key: 1, w: 16 }, ...def.cols];
      ws.columns = cols.map(c => ({ header: c.h + (c.ro && !c.key ? ' (info)' : c.newOnly ? ' (nouvelle ligne)' : ''), width: c.w || 18 }));
      R.forEach(o => ws.addRow(cols.map(c => { if (c.key) return def.keyOf(o); const v = cell(def, c, o); return c.date && v ? new Date(v + 'T00:00:00Z') : v; })));
      const hr = ws.getRow(1); hr.font = { bold: true }; hr.alignment = { vertical: 'middle', wrapText: true }; hr.height = 32;
      cols.forEach((c, i) => { const col = ws.getColumn(i + 1); if (c.ro || c.key) { col.eachCell({ includeEmpty: false }, (ce, rn) => { ce.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rn === 1 ? 'FFD9D9D9' : 'FFF2F2F2' } }; }); } else ws.getRow(1).getCell(i + 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCE6F2' } };
        if (c.date) col.numFmt = 'dd/mm/yyyy';
        if (c.list) { const vals = [...new Set(c.list().filter(v => v != null && v !== ''))]; if (vals.length) { const key = def.k + i; lcol++; const L = String.fromCharCode(64 + ((lcol - 1) % 26) + 1), P = lcol > 26 ? String.fromCharCode(64 + Math.floor((lcol - 1) / 26)) : ''; const colL = P + L;
          ls.getCell(colL + '1').value = c.h; vals.forEach((v, j) => { ls.getCell(colL + (j + 2)).value = v; }); listRef[key] = `Valeurs!$${colL}$2:$${colL}$${vals.length + 1}`;
          const end = Math.max(R.length + 300, 500); const letter = ws.getColumn(i + 1).letter;
          ws.dataValidations.add(`${letter}2:${letter}${end}`, { type: 'list', allowBlank: true, formulae: [listRef[key]], showErrorMessage: true, errorStyle: 'warning', errorTitle: 'Valeur hors liste', error: 'Cette valeur n\'est pas dans la liste. Elle sera signalée à l\'import.' }); } } });
      ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
      /* copie cachée des valeurs exportées : à l'import, seules les cellules modifiées dans Excel sont appliquées */
      const og = wb.addWorksheet('_orig_' + def.k, { state: 'veryHidden' }); og.addRow(cols.map(c => c.h)); R.forEach(o => og.addRow(cols.map(c => { if (c.key) return String(def.keyOf(o)); const v = cell(def, c, o); return v == null ? '' : String(v); })));
    });
    const buf = await wb.xlsx.writeBuffer(), blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), name = (prefix || 'Outillage_export_') + new Date().toISOString().slice(0, 10) + (prefix ? '_' + new Date().toTimeString().slice(0, 5).replace(':', 'h') : '') + '.xlsx';
    try { if (matchMedia('(pointer:coarse)').matches && navigator.canShare) { const fl = new File([blob], name, { type: blob.type }); if (navigator.canShare({ files: [fl] })) { await navigator.share({ files: [fl], title: name }); return toast('Fichier Excel partagé : ' + name); } } } catch (e) { if (e && e.name === 'AbortError') return; }
    const l = document.createElement('a'); l.href = URL.createObjectURL(blob); l.download = name; document.body.appendChild(l); l.click(); setTimeout(() => { URL.revokeObjectURL(l.href); l.remove(); }, 4000);
    toast('Export Excel prêt : ' + name);
  }

  let PLAN = null;
  async function importX(file) {
    if (!canI()) return toast('Import Excel non autorisé pour votre profil (Profils et droits › Outillage › Réglages › Importer depuis Excel)');
    let XL; try { XL = await loadX(); } catch (e) { return toast('Import impossible : ' + e.message); }
    const wb = new XL.Workbook(); try { await wb.xlsx.load(await file.arrayBuffer()); } catch (e) { return toast('Fichier illisible : ' + (e.message || e)); }
    const S = defs(), P = { sheets: [], file: file.name, createLists: false };
    S.forEach(def => {
      const ws = wb.getWorksheet(def.name); if (!ws) return;
      const cols = [{ h: 'Réf', key: 1 }, ...def.cols], head = []; ws.getRow(1).eachCell({ includeEmpty: true }, (c, i) => { head[i] = String(txt(c.value) || '').replace(/\s*\((info|nouvelle ligne)\)\s*$/, '').trim(); });
      const idx = {}; cols.forEach(c => { const i = head.indexOf(c.h); if (i > 0) idx[c.h] = i; });
      const sh = { def, changes: [], news: [], merges: [], errors: [], missing: {}, rows: 0, denied: !def.canEdit() };
      if (!idx['Réf']) { sh.errors.push('Colonne « Réf » introuvable : feuille ignorée'); P.sheets.push(sh); return; }
      const all = def.rows(), byKey = new Map(all.map(o => [String(def.keyOf(o)), o]));
      const og = wb.getWorksheet('_orig_' + def.k), ORIG = new Map(); if (og) { const oh = []; og.getRow(1).eachCell({ includeEmpty: true }, (c, i) => { oh[i] = String(txt(c.value) || ''); }); og.eachRow((r, rn) => { if (rn === 1) return; const m = {}; oh.forEach((h, i) => { if (h) m[h] = txt(r.getCell(i).value); }); if (m['Réf']) ORIG.set(String(m['Réf']), m); }); }
      sh.threeWay = !!og; sh.conflicts = [];
      ws.eachRow({ includeEmpty: false }, (row, rn) => {
        if (rn === 1) return; const g = h => idx[h] ? txt(row.getCell(idx[h]).value) : undefined;
        const ref = g('Réf'); const vals = {}; let any = false;
        def.cols.forEach(c => { if (c.ro || c.merge) return; let v = g(c.h); if (v === undefined) return; if (v !== null) any = true;
          if (c.date) v = iso10(v); else if (c.num) v = numN(v); else if (v != null) v = String(v instanceof Date ? iso10(v) : v).trim();
          if (v != null && c.conv) v = c.conv(v);
          vals[c.h] = v; });
        if (!ref && !any) return; sh.rows++;
        const merge = g('Fusionner dans');
        if (!ref) { if (!def.canCreate) return; sh.news.push({ rn, vals }); return; }
        const o = byKey.get(String(ref)); if (!o) { sh.errors.push(`Ligne ${rn} : Réf « ${ref} » inconnue (ne modifiez pas la colonne Réf ; pour une nouvelle ligne, laissez-la vide)`); return; }
        if (def.rowEdit && !def.rowEdit(o)) { const ch = def.cols.some(c => !c.ro && !c.merge && !c.count && vals[c.h] !== undefined && norm(String(vals[c.h] ?? '')) !== norm(String(cell(def, c, o)))); if (ch) sh.errors.push(`Ligne ${rn} : « ${o.nom} » est un sous-traitant : modification réservée au droit Sous-traitance`); return; }
        def.cols.forEach(c => { if (c.ro || c.merge || c.newOnly || vals[c.h] === undefined) return; let nv = vals[c.h];
          if (typeof nv === 'string' && nv.startsWith('§')) { const raw = nv.slice(1); if (c.lt) { (sh.missing[c.lt] = sh.missing[c.lt] || new Set()).add(raw); nv = raw; } else { sh.errors.push(`Ligne ${rn} (${ref}) : « ${raw} » n'est pas une valeur permise pour « ${c.h} »`); return; } }
          if (c.h === 'Article (réf.)' && nv && !X().art(nv)) { sh.errors.push(`Ligne ${rn} (${ref}) : article « ${nv} » inconnu`); return; }
          if (c.count) { if (nv != null) sh.changes.push({ o, c, ref, old: 'stock ' + X().qAt(o.article_id, o.lieu_id), nv, label: 'compté ' + nv }); return; }
          if (c.list && !c.lt && !c.soft && nv != null && !c.conv && !c.list().includes(nv)) { sh.errors.push(`Ligne ${rn} (${ref}) : « ${nv} » n'est pas une valeur permise pour « ${c.h} »`); return; }
          if (c.lt && nv != null && !c.list().includes(nv)) (sh.missing[c.lt] = sh.missing[c.lt] || new Set()).add(nv);
          const parse = v => { if (v === undefined || v === null || v === '') return null; if (c.date) v = iso10(v); else if (c.num) v = numN(v); else v = String(v).trim(); if (v != null && c.conv && !(typeof v === 'string' && v.startsWith('§'))) v = c.conv(v); return v; };
          const om = ORIG.get(String(ref)); if (om && c.h in om) { const ov = parse(om[c.h]); if (String(ov ?? '') === String(nv ?? '')) return; const curRaw = c.get(o), cur = parse(curRaw == null ? null : (c.date || c.num ? curRaw : String(curRaw))); if (String(cur ?? '') !== String(ov ?? '')) { sh.conflicts.push(`${ref} · ${c.h} : modifié dans l'application depuis l'export (maintenant « ${curRaw ?? '—'} », Excel « ${n2s(nv, c)} ») — non appliqué`); return; } }
          const old = c.get(o); const same = c.num ? (old == null ? null : +old) === nv : c.date ? (old || null) === nv : c.conv ? ((c.conv(old == null ? '' : old) || null) === (nv || null) || (old || null) === (nv || null)) : String(old ?? '') === String(nv ?? '');
          if (!same) sh.changes.push({ o, c, ref, old, nv }); });
        if (merge && def.merge) { const tgt = byKey.get(String(merge)); if (!tgt) sh.errors.push(`Ligne ${rn} : « Fusionner dans » ${merge} introuvable`); else if (tgt === o) sh.errors.push(`Ligne ${rn} : une ligne ne peut pas être fusionnée dans elle-même`); else sh.merges.push({ from: o, to: tgt, ref, into: merge }); }
      });
      sh.news.forEach(n => { def.cols.forEach(c => { const v = n.vals[c.h]; if (c.lt && v != null && !(typeof v === 'string' && v.startsWith('§')) && !c.list().includes(v)) (sh.missing[c.lt] = sh.missing[c.lt] || new Set()).add(v); if (typeof v === 'string' && v.startsWith('§')) { if (c.lt) { (sh.missing[c.lt] = sh.missing[c.lt] || new Set()).add(v.slice(1)); n.vals[c.h] = v.slice(1); } else { n.err = `Ligne ${n.rn} (nouvelle) : « ${v.slice(1)} » n'est pas une valeur permise pour « ${c.h} »`; } } }); if (n.err) sh.errors.push(n.err); });
      sh.news = sh.news.filter(n => !n.err);
      const mf = new Set(sh.merges.map(m => m.from)); sh.merges = sh.merges.filter(m => !mf.has(m.to));
      P.sheets.push(sh);
    });
    if (!P.sheets.length) return toast('Aucune feuille reconnue (Par technicien, Outillage commun, Catalogue, Stock, Matériel, Lieux de stockage, Sociétés, Listes)');
    PLAN = P; preview();
  }
  function preview() {
    const x = X(), P = PLAN, tot = P.sheets.reduce((s, h) => s + (h.denied ? 0 : h.changes.length + h.news.length + h.merges.length), 0), errs = P.sheets.reduce((s, h) => s + h.errors.length, 0);
    const miss = P.sheets.reduce((s, h) => s + Object.values(h.missing).reduce((t, v) => t + v.size, 0), 0);
    const show = v => v == null || v === '' ? '—' : String(v).slice(0, 60);
    x.sheet(`<h2>Aperçu de l'import</h2><p class="mut">${esc(P.file)} · ${tot} modification(s) à appliquer${errs ? ' · <b style="color:var(--bad)">' + errs + ' erreur(s) : ces lignes seront ignorées</b>' : ''}</p>
      ${miss ? `<label class="row" style="min-height:44px;gap:8px"><input type="checkbox" id="x_ml" ${P.createLists ? 'checked' : ''} style="width:22px;height:22px"> Créer les ${miss} valeur(s) de liste manquante(s) : ${esc(P.sheets.flatMap(h => Object.values(h.missing).flatMap(v => [...v])).slice(0, 8).join(', '))}${miss > 8 ? '…' : ''}</label><p class="mut">Sans cette case, les cellules avec une valeur inconnue sont ignorées.</p>` : ''}
      ${P.sheets.map(h => `<div class="card" style="margin:10px 0 0;padding:12px"><div class="row" style="gap:8px;flex-wrap:wrap"><h3 style="margin:0">${esc(h.def.name)}</h3><span class="sp"></span><span class="tag s-afaire">${h.changes.length} cellule(s)</span><span class="tag s-real">${h.news.length} nouvelle(s)</span><span class="tag s-plan">${h.merges.length} fusion(s)</span>${h.errors.length ? `<span class="tag s-retard">${h.errors.length} erreur(s)</span>` : ''}</div>
        ${h.denied ? '<div class="alert w">Votre profil ne permet pas de modifier cette feuille : elle sera ignorée.</div>' : ''}
        ${h.changes.length ? `<table class="stack o2tbl" style="margin-top:6px"><thead><tr><th>Réf</th><th>Colonne</th><th>Avant</th><th>Après</th></tr></thead><tbody>${h.changes.slice(0, 200).map(c => `<tr><td class="o2t"><b>${esc(c.ref)}</b></td><td>${esc(c.c.h)}</td><td class="mut">${esc(show(c.c.list && c.c.conv ? c.c.get(c.o) : c.old))}</td><td><b style="color:var(--pri)">${esc(c.label || show(c.c.conv ? displayNew(c) : c.nv))}</b></td></tr>`).join('')}</tbody></table>${h.changes.length > 200 ? `<p class="mut">… et ${h.changes.length - 200} autre(s)</p>` : ''}` : ''}
        ${h.news.length ? `<p><b>Nouvelles lignes :</b> ${esc(h.news.slice(0, 10).map(n => n.vals['Description FR'] || n.vals['Nom'] || n.vals['Libellé FR'] || n.vals['Article (réf.)'] || 'ligne ' + n.rn).join(' · '))}${h.news.length > 10 ? '…' : ''}</p>` : ''}
        ${h.merges.length ? `<p><b>Fusions :</b> ${esc(h.merges.slice(0, 10).map(m => m.ref + ' → ' + m.into).join(' · '))}${h.merges.length > 10 ? '…' : ''}</p>` : ''}
        ${(h.conflicts || []).length ? `<div class="alert w" style="margin-top:6px"><b>${h.conflicts.length} conflit(s)</b> : ces cellules ont été modifiées dans l'application depuis l'export ; votre valeur Excel n'est pas appliquée (réexportez pour repartir des valeurs actuelles).<ul style="margin:4px 0 0 18px">${h.conflicts.slice(0, 15).map(t => `<li>${esc(t)}</li>`).join('')}${h.conflicts.length > 15 ? `<li>… et ${h.conflicts.length - 15} autre(s)</li>` : ''}</ul></div>` : ''}
        ${h.threeWay === false ? '<p class="mut">Fichier sans copie d\'origine (pas exporté par la Mini GMAO) : toutes les cellules différentes de l\'application sont considérées comme des modifications.</p>' : ''}
        ${h.errors.length ? `<ul style="margin:6px 0 0 18px;color:var(--bad)">${h.errors.slice(0, 30).map(e => `<li>${esc(e)}</li>`).join('')}${h.errors.length > 30 ? `<li>… et ${h.errors.length - 30} autre(s)</li>` : ''}</ul>` : ''}</div>`).join('')}
      ${tot ? `<label class="row" style="min-height:44px;gap:8px;margin-top:10px"><input type="checkbox" id="x_bk" ${XS.bk ? 'checked' : ''} style="width:22px;height:22px"> Télécharger d'abord une copie de sécurité des feuilles concernées (état avant l'import) — recommandé</label>
      <div class="alert w" style="margin-top:6px">L'import ne supprime aucune ligne. Les cellules modifiées remplacent les valeurs actuelles ; chaque changement est inscrit dans l'historique (qui, quand, avant → après).</div>` : ''}
      <div id="x_w"></div><div class="row" style="margin-top:14px;gap:8px"><button class="btn sec" data-x5="x">Annuler</button><span class="sp"></span><button class="btn" data-x5="ok" ${tot ? '' : 'disabled'}>Appliquer ${tot} modification(s)</button></div>`, true);
    $('#modal').onchange = ev => { if (ev.target.id === 'x_ml') PLAN.createLists = ev.target.checked; if (ev.target.id === 'x_bk') XS.bk = ev.target.checked; };
    $('#modal').onclick = ev => { const b = ev.target.closest('[data-x5]'); if (!b) return; if (b.dataset.x5 === 'x') { PLAN = null; return x.close(); } if (b.disabled) return; b.disabled = true; applySafe(); };
  }
  const n2s = (v, c) => v == null ? '—' : String(displayNew({ nv: v, c }) ?? v);
  function displayNew(c) { const v = c.nv; if (v == null) return null; if (c.c.h === 'Fournisseur') return (X().fou(v) || {}).nom || v; if (c.c.h === 'Lieu') return (X().lieu(v) || {}).nom || v; if (c.c.h === 'Technique') return ((window.EQV ? EQV._dump().TECH : []).find(t => t.id === v) || {}).nom || v; if (c.c.h === 'Responsable') return ((window.PERS ? PERS._dump() : []).find(p => p.id === v) || {}).aff || v; if (c.c.h === 'Emplacement sur le site') return window.EQV ? EQV.locPath(v) : v; if (c.c.h === 'Suivi') return v === 'unite' ? 'À l\'unité' : 'En quantité'; return v; }
  async function applySafe() {
    const P = PLAN; if (!P) return;
    if (XS.bk) { const keys = P.sheets.filter(h => !h.denied && (h.changes.length || h.news.length || h.merges.length)).map(h => h.def.k); const w = $('#x_w'); if (w) w.innerHTML = '<p class="mut">Copie de sécurité en cours…</p>';
      try { await exportX(keys, 'Outillage_copie_avant_import_'); } catch (e) { if (!window.confirm('La copie de sécurité a échoué (' + (e.message || e) + '). Appliquer quand même ?')) { const b = document.querySelector('[data-x5="ok"]'); if (b) b.disabled = false; return; } } }
    apply();
  }
  function apply() {
    const x = X(), P = PLAN; if (!P) return; let nc = 0, nn = 0, nm = 0;
    if (P.createLists) P.sheets.forEach(h => Object.entries(h.missing).forEach(([t, set]) => set.forEach(v => { if (!x.L(t).some(l => l.fr === v)) { D().LIS.push({ id: (t.slice(0, 3) + '-' + x.slug3(v) + '-' + Math.random().toString(36).slice(2, 7)), type: t, fr: v, en: null, nl: null, parent: null, ordre: 0, actif: true, ...(x.V28() ? { code: null } : {}) }); } })));
    const okList = (c, v) => !c.lt || v == null || P.createLists || c.list().includes(v);
    P.sheets.forEach(h => { if (h.denied) return; const touched = new Set();
      h.changes.forEach(c => { if (!okList(c.c, c.nv)) return; c.c.set(c.o, c.nv); touched.add(c.o); nc++; });
      touched.forEach(o => { if ('modif' in o || h.def.k === 'cat' || h.def.k === 'exe') o.modif = x.nowTs(); if (h.def.after) h.def.after(o); });
      h.news.forEach(n => { const o = h.def.create(); const put = fx => h.def.cols.forEach(c => { if (c.ro || c.merge || c.count || !!c.fx !== fx) return; const v = n.vals[c.h]; if (v === undefined || v === null || !okList(c, v)) return; c.set(o, v); });
        put(false); const er = h.def.need && h.def.need(o); if (er) { h.errors.push('Nouvelle ligne ' + n.rn + ' : ' + er); return; } h.def.add(o); put(true); if (h.def.after) h.def.after(o);
        h.def.cols.filter(c => c.count && n.vals[c.h] != null).forEach(c => c.set(o, n.vals[c.h])); nn++; });
      h.merges.forEach(m => { if (doMerge(h.def.merge, m.from, m.to)) nm++; });
    });
    if (typeof window.log === 'function') window.log('Outillage', `Import Excel ${P.file} : ${nc} cellule(s) modifiée(s), ${nn} ligne(s) ajoutée(s), ${nm} fusion(s)`);
    PLAN = null; x.close(); toast(`Import appliqué : ${nc} modification(s), ${nn} nouvelle(s) ligne(s), ${nm} fusion(s)`); x.rer();
  }
  function doMerge(kind, from, to) {
    const x = X(), d = D(), now = x.nowTs();
    if (kind === 'art') { d.EXE.forEach(e => { if (e.article_id === from.id) { e.article_id = to.id; e.modif = now; } }); d.MVT.forEach(m => { if (m.article_id === from.id) m.article_id = to.id; }); (d.DA || []).forEach(q => { if (q.article_id === from.id) { q.article_id = to.id; q.modif = now; } });
      d.SEU.filter(s => s.article_id === from.id).forEach(s => { const nid = to.id + '@' + s.lieu_id; d.SEU.splice(d.SEU.indexOf(s), 1); if (!d.SEU.some(o => o.id === nid)) d.SEU.push({ ...s, id: nid, article_id: to.id }); });
      (d.PCO || []).filter(l => l.article_id === from.id).forEach(l => { const nid = l.plan_id + '@' + to.id; d.PCO.splice(d.PCO.indexOf(l), 1); if (!d.PCO.some(o => o.id === nid)) d.PCO.push({ ...l, id: nid, article_id: to.id }); });
      from.archive = true; from.remarque = [from.remarque, 'Fusionné dans ' + to.id].filter(Boolean).join(' · '); from.modif = now; x.mirror(from); x.mirror(to); return true; }
    if (kind === 'lieu') { d.EXE.forEach(e => { if (e.lieu_id === from.id) { e.lieu_id = to.id; e.modif = now; } }); d.MVT.forEach(m => { if (m.lieu_id === from.id) m.lieu_id = to.id; });
      d.SEU.filter(s => s.lieu_id === from.id).forEach(s => { const nid = s.article_id + '@' + to.id; d.SEU.splice(d.SEU.indexOf(s), 1); if (!d.SEU.some(o => o.id === nid)) d.SEU.push({ ...s, id: nid, lieu_id: to.id }); });
      (d.DA || []).forEach(q => { if (q.lieu_id === from.id) q.lieu_id = to.id; }); from.actif = false; from.remarque = [from.remarque, 'Fusionné dans ' + to.id].filter(Boolean).join(' · '); return true; }
    if (kind === 'soc') { const STD = STM._dump(); if ((STD.K || []).some(k => k.soc === from.id) || (STD.CT || []).some(c => c.soc === from.id) || (typeof EQ !== 'undefined' && EQ.some(e => e.stid === from.id))) { toast(`« ${from.nom} » a des contrats, contacts ou équipements : fusion à faire dans Sous-traitance`); return false; }
      d.ART.forEach(a => { if (x.afou(a) === from.id) { x.setAfou(a, to.id); a.modif = now; } }); (d.CMD || []).forEach(c => { if ((c.societe_id || x.socId(c.fournisseur_id)) === from.id) { c.societe_id = to.id; c.modif = now; } });
      from.actif = false; from.rem = [from.rem, 'Fusionnée dans ' + to.nom].filter(Boolean).join(' · '); return true; }
    return false;
  }
  document.addEventListener('change', ev => { const g = ev.target.dataset && ev.target.dataset.xg; if (!g) return; selKeys(); if (ev.target.checked) XS.g.add(g); else XS.g.delete(g); });
  function regExcel() {
    const x = X(), V = visGroups(); selKeys();
    if (!canX() && !canI()) return `<div class="card"><h3>Corriger en masse avec Excel</h3><div class="alert w">Votre profil n'a pas accès à l'export / import Excel. Droits : Paramètres › Profils et droits › Outillage › Réglages › « Exporter vers Excel » et « Importer depuis Excel ».</div></div>`;
    return `<div class="card"><h3>Corriger en masse avec Excel</h3><ol style="margin:4px 0 0 18px"><li><b>Choisir</b> les parties à exporter (une feuille Excel par partie).</li><li><b>Corriger</b> dans Excel les cellules blanches. Les colonnes grises sont des informations. Les colonnes à choix ont une liste déroulante.</li><li><b>Importer</b> le fichier corrigé : un aperçu montre chaque modification (avant → après), les nouvelles lignes, les fusions et les erreurs. Rien n'est appliqué sans votre confirmation, et une copie de sécurité est téléchargée juste avant.</li></ol>
      ${canX() ? `<h3 style="margin-top:14px">Parties à exporter</h3><div class="o7chk">${V.map(g => `<label class="row" style="min-height:44px;gap:8px"><input type="checkbox" data-xg="${g[0]}" ${XS.g.has(g[0]) ? 'checked' : ''} style="width:22px;height:22px"> <span><b>${esc(g[1])}</b> <span class="mut">· feuille${g[2].length > 1 ? 's' : ''} ${esc(defs().filter(d => g[2].includes(d.k)).map(d => d.name).join(', '))}</span></span></label>`).join('')}</div>` : ''}
      <ul class="mut" style="margin:8px 0 0 18px"><li>La colonne « Réf » relie chaque ligne à la base : ne la modifiez pas. Réf vide = nouvelle ligne.</li><li>Une ligne supprimée dans Excel ne supprime rien. Pour retirer une ligne : Statut = Masqué / Sorti (récupérable).</li><li>Doublon : écrivez la Réf à garder dans « Fusionner dans » sur la ligne en trop (Catalogue, Lieux, Sociétés).</li><li>Stock : « Stock compté » crée une correction d'inventaire (écart = compté − stock actuel).</li><li>Une cellule modifiée dans l'application depuis l'export n'est pas écrasée : elle est signalée comme conflit.</li><li>Chaque modification est inscrite dans l'historique : qui, quand, ancienne → nouvelle valeur.</li></ul>
      <div class="row" style="gap:8px;margin-top:12px;flex-wrap:wrap">${canX() ? '<button class="btn" data-o5="exp">📤 Exporter en Excel</button>' : ''}${canI() ? '<label class="btn sec" style="cursor:pointer">📥 Importer un fichier Excel<input type="file" id="o5imp" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" style="display:none"></label>' : ''}</div>
      ${canI() ? '' : '<p class="mut" style="margin-top:8px">Import réservé : droit « Importer depuis Excel » (Profils et droits › Outillage › Réglages).</p>'}
      <div id="x_w" class="mut" style="margin-top:8px"></div></div>`;
  }
  function bind() { const f = $('#o5imp'); if (f) f.onchange = () => { const file = f.files[0]; f.value = ''; if (file) importX(file); }; const rb = document.querySelectorAll('[data-rb]'); /* rien à lier */ void rb; }
  function click(k, b) {
    const x = X();
    if (k === 'xl') { x.st.reg = 'excel'; if (window.OUT && OUT.goTab) OUT.goTab('Réglages'); x.rer(); return true; }
    if (k === 'xlx') { x.close(); return true; }
    if (k === 'exp') { exportX(); return true; }
    if (k === 'numAll') { numAll(); return true; }
    if (k === 'rbOk') { const r = x.refsCfg(), bl = { ...r.blocs }; let gen = r.gen; const seen = new Set(); let bad = '';
      document.querySelectorAll('[data-rb]').forEach(i => { const v = Math.round((+i.value || 0) / 10000) * 10000; if (v < 10000) bad = 'Début de tranche minimum : 10 000'; if (seen.has(v)) bad = 'Deux techniques ne peuvent pas avoir la même tranche'; seen.add(v); if (i.dataset.rb === 'gen') gen = v; else bl[i.dataset.rb] = v; });
      if (bad) { toast(bad); return true; } x.setOP({ refs: { ...r, blocs: bl, gen } }); toast('Tranches enregistrées'); x.rer(); return true; }
    return false;
  }
  return { history, historyHtml, regRefs, regQualite, regExcel, qualCount, bind, click, exportX, importX, _defs: defs, _checks: checks };
})();
