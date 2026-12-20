/* Mini GMAO · Outillage version 1 « socle » (B3.46)
   Catalogue (articles), exemplaires (chaque outil physique), réglages (listes, lieux de stockage, fournisseurs).
   Les objets gardent les noms des colonnes de la base (out_articles, out_exemplaires…).
   Tant que les autres écrans de l'outillage (par technicien, communs, emprunts, EPI) n'ont pas migré,
   chaque article « à l'unité » est recopié dans l'ancien catalogue (table outils) pour qu'ils continuent de fonctionner. */
window.OUT2 = (() => {
  let C, $, esc, fr, iso, TODAY, toast;
  let D = { ready: false, stock: false, LIS: [], LST: [], FOU: [], ART: [], EXE: [], MVT: [], SEU: [], PAR: {} };
  let keyOn = false;
  const st = { q: '', type: '', cat: '', fam: '', suivi: '', arch: false, anom: false, lim: 60, eq: '', elieu: '', eusage: '', eetat: '', eart: '', elim: 60, reg: '',
    sv: 'stock', stype: '', eemp: '', sq: '', slieu: '', sbas: false, slim: 60, jq: '', jl: '', jt: '', jp: '30', jlim: 100, invL: '', invC: {}, invX: [], invM: '', sel: new Set(), lastCodes: [] };
  const TYPES = ['Outil', 'Appareil de mesure', 'EPI', 'EPC', 'Consommable', 'Pièce de rechange'];
  const USAGES = ['Individuel', 'Commun'];
  const LTYPES = [['categorie', 'Catégories', 'sous_categorie', 'Sous-catégories'], ['famille', 'Familles métier', 'sous_famille', 'Sous-familles'], ['etat', 'États du matériel'], ['unite', 'Unités'], ['tva', 'Taux de TVA (%)'], ['motif', 'Motifs de sortie']];
  const LTYPES_LIEU = ['Magasin', 'Atelier', 'Véhicule', 'Camionnette', 'Armoire', 'Local technique'];
  const lv = k => C.lvl(k);
  const canEdit = () => lv('o_cat') >= 2, canDel = () => lv('o_cat') >= 3, canReg = () => lv('o_list') >= 2;
  const canPrix = () => C.isAdmin() || C.can('stock.cat.prix') || lv('o_cat') >= 2;
  const nowTs = () => new Date().toISOString();
  const num2 = v => v == null || v === '' ? '' : (+v).toLocaleString('fr-BE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const eur = v => v == null || v === '' ? '—' : num2(v) + ' €';
  const tvac = (h, t) => h == null || h === '' ? null : Math.round(+h * (1 + (+t || 0) / 100) * 100) / 100;
  const slug = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'x';
  const nextId = (arr, pre, w) => { let m = 0; const re = new RegExp('^' + pre + '(\\d+)$'); arr.forEach(o => { const x = re.exec(o.id); if (x) m = Math.max(m, +x[1]); }); return pre + String(m + 1).padStart(w, '0'); };
  const L = t => D.LIS.filter(x => x.type === t && x.actif !== false).sort((a, b) => (a.ordre || 0) - (b.ordre || 0) || a.fr.localeCompare(b.fr, 'fr'));
  const Lsub = (t, parentFr) => { const p = D.LIS.find(x => x.type === (t === 'sous_categorie' ? 'categorie' : 'famille') && x.fr === parentFr); return L(t).filter(x => !parentFr || !p || x.parent === p.id); };
  const art = id => D.ART.find(a => a.id === id);
  const lieu = id => D.LST.find(l => l.id === id);
  /* B3.53 : sociétés communes (table sous_traitants, type Fournisseur) — repli sur l'ancienne table tant que le script 28 n'est pas passé */
  const V28 = () => !!D.v28 && !!window.STM;
  const SOC = () => V28() ? STM._dump().S : D.FOU.map(f => ({ id: f.id, nom: f.nom, contact: f.contact, tel: f.telephone, email: f.email, web: f.site, tva: f.tva, client: f.num_client, delai: f.delai_jours, rem: f.remarque, actif: f.actif !== false, type: 'Fournisseur', _old: f }));
  const isFou = s => /fournisseur/i.test(s.type || '');
  const socId = id => { if (!id) return null; if (V28() && /^F-/.test(id)) { const x = STM._dump().S.find(o => o.ancien === id); return x ? x.id : null; } return id; };
  const fou = id => { id = socId(id); const x = id && SOC().find(o => o.id === id); return x ? { id: x.id, nom: x.nom, contact: x.contact, telephone: x.tel, email: x.email, site: x.web, tva: x.tva, num_client: x.client, delai_jours: x.delai, type: x.type, code: x.code } : null; };
  const afou = a => a ? socId(V28() ? (a.societe_id || a.fournisseur_id) : a.fournisseur_id) : null;
  const setAfou = (a, v) => { if (V28()) a.societe_id = v || null; else a.fournisseur_id = v || null; };
  const fouOpts = (cur, all) => opt(SOC().filter(o => ((all || isFou(o)) && o.actif !== false) || o.id === cur).sort((p, q) => String(p.nom).localeCompare(String(q.nom), 'fr')).map(o => [o.id, o.nom + (all && o.type ? ' · ' + o.type.toLowerCase() : '')]), cur, true);
  /* B3.53 : référence intelligente magasin-métier-numéro, numéro pris dans la tranche réservée à la technique */
  const TECHS = () => (window.EQV && EQV._dump ? EQV._dump().TECH : []).filter(t => !t.parent).sort((p, q) => p.nom.localeCompare(q.nom, 'fr'));
  const slug3 = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 3);
  function refsCfg() { const o = OP().refs || {}, gen = o.gen ?? 90000, bl = { ...(o.blocs || {}) }, used = Object.values(bl).map(Number); let changed = false;
    TECHS().forEach(t => { if (bl[t.id] == null) { let n = 10000; while (used.includes(n) || n === +gen) n += 10000; bl[t.id] = n; used.push(n); changed = true; } });
    const r = { blocs: bl, gen, taille: o.taille ?? 10000 }; if (changed && canReg()) setOP({ refs: r }); return r; }
  const techRoot = id => { const T = window.EQV && EQV._dump ? EQV._dump().TECH : []; let t = T.find(x => x.id === id); while (t && t.parent) t = T.find(x => x.id === t.parent); return t ? t.id : null; };
  const blocOf = a => { const r = refsCfg(), root = techRoot(a.technique_id); return root && r.blocs[root] != null ? +r.blocs[root] : +r.gen; };
  function nextNumero(a) { const r = refsCfg(), s = blocOf(a), e = s + (+r.taille) - 1; let m = s; D.ART.forEach(x => { if (x.numero != null && +x.numero > m && +x.numero <= e) m = +x.numero; }); return m + 1 <= e ? m + 1 : null; }
  const metCode = a => { const l = D.LIS.find(x => x.type === 'famille' && x.fr === a.famille); return (l && l.code) || (a.famille ? slug3(a.famille) : ''); };
  const lieuCode = id => { const l = lieu(id); return l ? (l.code || slug3(l.nom)) : ''; };
  const notreRef = (a, lid) => !a || a.numero == null ? '' : [lid ? lieuCode(lid) : null, metCode(a) || null, a.numero].filter(x => x != null && x !== '').join('-');
  const exOf = id => D.EXE.filter(e => e.article_id === id);
  const addMonths = (d, m) => { if (!d || !m) return null; const x = new Date(d + 'T00:00'); x.setMonth(x.getMonth() + +m); return iso(x); };
  const dleft = d => Math.round((new Date(d + 'T00:00') - TODAY) / 864e5);
  const due = (d, lab) => { if (!d) return '<span class="mut">—</span>'; const n = dleft(d); return n < 0 ? `<span class="tag s-retard">${lab} dépassé · ${fr(d)}</span>` : n <= 30 ? `<span class="tag s-att">${lab} le ${fr(d)}</span>` : `<span class="mut">${lab} ${fr(d)}</span>`; };
  const nextEtal = e => { const a = art(e.article_id); return a && a.etal_requis ? addMonths(e.dernier_etal, a.etal_mois || 12) : null; };
  const nextVca = e => { const a = art(e.article_id); return a && a.vca_requise ? addMonths(e.dernier_vca, a.vca_mois || 12) : null; };
  const OLD = () => window.OUT ? OUT._dump() : { CAT: [], AFF: [] };
  const holder = e => { if (D.v30 && window.OUTS && OUTS.on()) { const p = OUTS.empOf(e); return p.type === 'Technicien' ? p.lib : null; } if (!e.ancienne_affectation) return null; const a = OLD().AFF.find(x => x.id === e.ancienne_affectation); return a && a.st === 'Actif' ? a.tech : null; };
  const rer = () => { if (window.OUT) OUT.render(); };

  function init(ctx, X) {
    C = ctx; ({ $, esc, fr, iso, TODAY, toast } = ctx);
    if (X && X.ready) D = { v28: !!X.v28, v30: !!X.v30, v31: !!X.v31, ready: true, stock: !!X.stock, achat: !!X.achat, LIS: X.LIS || [], LST: X.LST || [], FOU: X.FOU || [], ART: X.ART || [], EXE: X.EXE || [], MVT: X.MVT || [], SEU: X.SEU || [], PAR: X.PAR || {}, DA: X.DA || [], CMD: X.CMD || [], CTL: X.CTL || [], RES: X.RES || [], PCO: X.PCO || [] };
    else D = { ready: false, stock: false, achat: false, LIS: [], LST: [], FOU: [], ART: [], EXE: [], MVT: [], SEU: [], PAR: {}, DA: [], CMD: [], CTL: [], RES: [], PCO: [] };
    if (!keyOn) { keyOn = true; document.addEventListener('keydown', onKey); }
  }
  const ready = () => D.ready;

  /* ---------- miroir vers l'ancien catalogue (tant que les autres écrans n'ont pas migré) ---------- */
  function mirror(a) {
    if (!window.OUT || !OUT.catPut || a.suivi !== 'unite') return;
    const ex = exOf(a.id), com = ex.find(e => e.usage === 'Commun' && !e.date_sortie);
    const ne = com ? nextEtal(com) : null;
    OUT.catPut({ ref: a.ancienne_ref || a.id, fr: a.fr, nl: a.nl || null, fam: a.famille || null, cat: a.categorie || null, scat: a.sous_categorie || null, marque: a.marque || null, mod: a.modele || null,
      etalReq: a.etal_requis ? 'Oui' : 'Non', arch: !!a.archive, ...(com ? { type: 'Outil commun empruntable', aff: 'Commun', etat: com.bloque ? 'Bloqué' : com.indispo || com.etat, etal: ne || null } : {}) });
  }

  /* ---------- reprise des données de l'ancien outillage (une seule fois) ---------- */
  function migrate() {
    const O = OLD(); if (!O.CAT) return toast('Ancien outillage introuvable');
    if (D.ART.length) return toast('La reprise a déjà été faite');
    const at = nowTs(); let n = { lis: 0, lieu: 0, art: 0, exe: 0 };
    const addL = (type, frv, parent) => { if (!frv) return null; let x = D.LIS.find(l => l.type === type && l.fr === frv && (l.parent || null) === (parent || null)); if (x) return x; x = { id: (type.slice(0, 3) + '-' + slug(frv) + (parent ? '-' + slug(parent).slice(0, 10) : '')).slice(0, 60), type, fr: frv, en: null, nl: null, parent: parent || null, ordre: D.LIS.filter(l => l.type === type).length, actif: true }; if (D.LIS.some(l => l.id === x.id)) x.id += '-' + D.LIS.length; D.LIS.push(x); n.lis++; return x; };
    O.CAT.forEach(c => { const p = addL('categorie', c.cat); if (c.scat) addL('sous_categorie', c.scat, p ? p.id : null); if (c.fam) addL('famille', c.fam); });
    (O.L.metiers || []).forEach(m => addL('famille', m));
    (O.L.etats || ['Bon', 'À réparer', 'Hors service', 'Perdu']).forEach(s => addL('etat', s));
    ['pc', 'm', 'l', 'kg', 'boîte', 'sac', 'fût', 'rouleau', 'paire'].forEach(u => addL('unite', u));
    ['21', '12', '6', '0'].forEach(t => addL('tva', t));
    ['Rebut', 'Perte', 'Vol', 'Vente', 'Retour fournisseur'].forEach(t => addL('motif', t));
    const lieuOf = nom => { if (!nom) return null; let x = D.LST.find(l => l.nom === nom); if (!x) { x = { id: nextId(D.LST, 'LS-', 4), nom, type: /magasin/i.test(nom) ? 'Magasin' : /atelier/i.test(nom) ? 'Atelier' : /local/i.test(nom) ? 'Local technique' : null, batiment: null, local: null, responsable_id: null, remarque: null, actif: true }; D.LST.push(x); n.lieu++; } return x.id; };
    (O.L.lieux || []).forEach(lieuOf);
    const artOf = {};
    O.CAT.forEach(c => {
      const isEpi = (c.cat || '') === 'EPI / Sécurité';
      const a = { id: nextId(D.ART, 'ART-', 6), type: isEpi ? 'EPI' : /mesure/i.test(c.cat || '') ? 'Appareil de mesure' : 'Outil', suivi: 'unite', fr: c.fr || c.ref, en: null, nl: c.nl || null, categorie: c.cat || null, sous_categorie: c.scat || null, famille: c.fam || null, sous_famille: null,
        marque: c.marque || null, modele: c.mod || null, ref_fabricant: null, fournisseur_id: null, ref_fournisseur: null, prix_htva: null, tva: 21, unite: 'pc', conditionnement: null,
        etal_requis: c.etalReq === 'Oui', etal_mois: c.etalReq === 'Oui' ? 12 : null, vca_requise: false, vca_mois: null, duree_vie_mois: null, remarque: c.d2 && c.d2 !== c.fr ? 'Générique : ' + c.d2 : null, archive: !!c.arch, ancienne_ref: c.ref, cree: at, modif: at };
      D.ART.push(a); artOf[c.ref] = a; n.art++;
      if (c.type === 'Outil commun empruntable' || c.aff === 'Commun') {
        D.EXE.push({ id: nextId(D.EXE, 'OT-', 6), article_id: a.id, num_serie: null, lieu_id: lieuOf(c.lieu), usage: 'Commun', etat: c.etat || 'Bon', origine: 'Neuf', date_entree: null, date_sortie: null, motif_sortie: null, prix_achat_htva: null, tva: null, fin_garantie: null,
          dernier_etal: c.etal ? addMonths(c.etal, -12) : null, dernier_vca: null, ancienne_affectation: null, remarque: c.etal ? 'Échéance d\'étalonnage reprise : ' + fr(c.etal) : null, cree: at, modif: at }); n.exe++;
      }
    });
    O.AFF.filter(x => x.st === 'Actif' && artOf[x.ref]).forEach(x => { const q = Math.max(1, Math.min(20, parseInt(x.q) || 1)); for (let k = 0; k < q; k++) { D.EXE.push({ id: nextId(D.EXE, 'OT-', 6), article_id: artOf[x.ref].id, num_serie: null, lieu_id: lieuOf(x.lieu), usage: 'Individuel', etat: 'Bon', origine: 'Neuf', date_entree: x.in || null, date_sortie: null, motif_sortie: null, prix_achat_htva: null, tva: null, fin_garantie: null, dernier_etal: null, dernier_vca: null, ancienne_affectation: x.id, remarque: null, cree: at, modif: at }); n.exe++; } });
    (O.EPC || []).forEach(x => { const a = { id: nextId(D.ART, 'ART-', 6), type: 'EPC', suivi: 'unite', fr: x.nom, en: null, nl: null, categorie: 'EPC', sous_categorie: null, famille: null, sous_famille: null, marque: null, modele: x.ref || null, ref_fabricant: null, fournisseur_id: null, ref_fournisseur: null, prix_htva: null, tva: 21, unite: 'pc', conditionnement: null, etal_requis: false, etal_mois: null, vca_requise: !!x.ctrl, vca_mois: x.ctrl ? 12 : null, duree_vie_mois: null, remarque: x.rem || null, archive: false, ancienne_ref: null, cree: at, modif: at }; addL('categorie', 'EPC'); D.ART.push(a); n.art++;
      const q = Math.max(1, Math.min(20, parseInt(x.q) || 1)); for (let k = 0; k < q; k++) { D.EXE.push({ id: nextId(D.EXE, 'OT-', 6), article_id: a.id, num_serie: null, lieu_id: lieuOf(x.lieu), usage: 'Commun', etat: x.etat || 'Bon', origine: 'Neuf', date_entree: null, date_sortie: null, motif_sortie: null, prix_achat_htva: null, tva: null, fin_garantie: null, dernier_etal: null, dernier_vca: x.ctrl ? addMonths(x.ctrl, -12) : null, ancienne_affectation: null, remarque: null, cree: at, modif: at }); n.exe++; } });
    (O.CONS || []).forEach(x => { addL('categorie', 'Consommables'); D.ART.push({ id: nextId(D.ART, 'ART-', 6), type: 'Consommable', suivi: 'quantite', fr: x.nom, en: null, nl: null, categorie: 'Consommables', sous_categorie: null, famille: null, sous_famille: null, marque: null, modele: null, ref_fabricant: x.ref || null, fournisseur_id: null, ref_fournisseur: null, prix_htva: null, tva: 21, unite: x.u || 'pc', conditionnement: null, etal_requis: false, etal_mois: null, vca_requise: false, vca_mois: null, duree_vie_mois: null, remarque: 'Stock repris à la version 2 (stock actuel : ' + x.qte + ' ' + (x.u || 'pc') + ')', archive: false, ancienne_ref: null, cree: at, modif: at }); n.art++; });
    C.log('Outillage', `Reprise vers le nouveau catalogue : ${n.art} articles, ${n.exe} matériels, ${n.lieu} lieux, ${n.lis} valeurs de listes`);
    toast(`Reprise faite : ${n.art} articles, ${n.exe} matériels`); rer();
  }

  /* ---------- formulaire générique ---------- */
  function sheet(html, wide) { $('#modal').innerHTML = `<div class="modal"><div class="sheet" role="dialog" aria-modal="true" style="${wide ? 'max-width:820px' : ''}">${html}</div></div>`; }
  const close = () => { $('#modal').innerHTML = ''; $('#modal').onclick = null; $('#modal').onchange = null; $('#modal').oninput = null; };
  const opt = (arr, v, blank) => (blank ? '<option value=""></option>' : '') + arr.map(o => { const [val, lab] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}" ${String(val) === String(v ?? '') ? 'selected' : ''}>${esc(lab)}</option>`; }).join('');
  const fld = (id, lab, inner, full) => `<div class="field" ${full ? 'style="grid-column:1/-1"' : ''}><label for="${id}">${esc(lab)}</label>${inner}</div>`;
  const inp = (id, v, type = 'text', extra = '') => `<input id="${id}" type="${type}" value="${esc(v ?? '')}" ${type === 'number' ? 'inputmode="decimal" step="any" min="0"' : ''} ${extra}>`;
  const val = id => { const e = $('#' + id); if (!e) return undefined; if (e.type === 'checkbox') return e.checked; const v = e.value.trim(); return v === '' ? null : v; };
  const numv = id => { const v = val(id); return v == null ? null : +String(v).replace(',', '.'); };

  /* ---------- article ---------- */
  function artForm(a, preset = {}) {
    if (!canEdit() && !a) return;
    const isNew = !a, ro = !canEdit(); const v = a || { type: 'Outil', suivi: 'unite', tva: 21, unite: 'pc', ...preset };
    const ex = isNew ? [] : exOf(v.id);
    const cats = L('categorie').map(x => x.fr), fams = L('famille').map(x => x.fr), tvas = L('tva').map(x => x.fr), unis = L('unite').map(x => x.fr);
    const subOpts = (t, p, cur) => opt(Lsub(t, p).map(x => x.fr), cur, true);
    sheet(`<h2>${isNew ? 'Nouvel article au catalogue' : esc(v.fr)}</h2><p class="mut">${isNew ? 'Le catalogue décrit ce qui existe ; les outils physiques (avec leur n° d\'étiquette) forment le matériel (onglet Matériel).' : esc(v.id) + (v.ancienne_ref ? ' · ancienne réf. ' + esc(v.ancienne_ref) : '') + ' · ' + ex.length + ' matériel' + (ex.length > 1 ? 's' : '') + ' (n° OT-…)'}</p>${!isNew && window.PHO && PHO.on('art') ? `<div class="o6top" style="padding:8px"><div class="o6ph">${PHO.block('art', v, v.fr)}</div><div class="mut" style="flex:1;min-width:180px">Photo de l'article (catalogue). Chaque matériel numéroté peut aussi avoir sa propre photo.</div></div>` : ''}
      <fieldset ${ro ? 'disabled' : ''} style="border:0;padding:0;margin:0">
      <div class="f2">${fld('a_type', 'Type', `<select id="a_type">${opt(TYPES, v.type)}</select>`)}${fld('a_suivi', 'Suivi', `<select id="a_suivi">${opt([['unite', 'À l\'unité (matériel numéroté)'], ['quantite', 'En quantité (stock)']], v.suivi)}</select>`)}</div>
      <div class="f2">${fld('a_fr', 'Description FR *', inp('a_fr', v.fr), true)}${fld('a_en', 'Description EN', inp('a_en', v.en), true)}${fld('a_nl', 'Description NL', inp('a_nl', v.nl), true)}</div>
      <div class="f2">${fld('a_cat', 'Catégorie', `<select id="a_cat">${opt(cats, v.categorie, true)}</select>`)}${fld('a_scat', 'Sous-catégorie', `<select id="a_scat">${subOpts('sous_categorie', v.categorie, v.sous_categorie)}</select>`)}
        ${fld('a_fam', 'Famille métier', `<select id="a_fam">${opt(fams, v.famille, true)}</select>`)}${fld('a_sfam', 'Sous-famille', `<select id="a_sfam">${subOpts('sous_famille', v.famille, v.sous_famille)}</select>`)}</div>
      ${V28() ? `<div class="f2">${fld('a_tech', 'Technique (tranche de numéros)', `<select id="a_tech">${opt([['', 'Général / plusieurs techniques'], ...TECHS().map(t => [t.id, t.nom])], techRoot(v.technique_id) || '')}</select>`)}${fld('a_num', 'Notre n°' + (isNew ? ' (attribué à l\'enregistrement)' : ''), `<input id="a_num" disabled value="${esc(v.numero ?? '')}">`)}${fld('a_nref', 'Notre référence (métier-n°)', `<input id="a_nref" disabled value="${esc(notreRef(v) || '')}">`)}</div>` : ''}
      <div class="f2">${fld('a_marque', 'Marque', inp('a_marque', v.marque))}${fld('a_modele', 'Modèle', inp('a_modele', v.modele))}${fld('a_ref', 'Référence fabricant', inp('a_ref', v.ref_fabricant))}</div>
      ${canPrix() ? `<div class="f2">${fld('a_fou', 'Fournisseur principal', `<select id="a_fou">${fouOpts(afou(v))}</select>`)}${fld('a_reff', 'Réf. fournisseur', inp('a_reff', v.ref_fournisseur))}
        ${fld('a_prix', 'Prix HTVA (€)', inp('a_prix', v.prix_htva, 'number'))}${fld('a_tva', 'TVA (%)', `<select id="a_tva">${opt(tvas.length ? tvas : ['21', '6', '0'], v.tva == null ? '21' : String(+v.tva))}</select>`)}
        ${fld('a_tvac', 'Prix TVAC (calculé)', `<input id="a_tvac" disabled value="${esc(num2(tvac(v.prix_htva, v.tva ?? 21)))}">`)}</div>` : ''}
      <div class="f2">${fld('a_unite', 'Unité', `<select id="a_unite">${opt(unis.length ? unis : ['pc'], v.unite || 'pc')}</select>`)}${fld('a_cond', 'Conditionnement (achat par…)', inp('a_cond', v.conditionnement, 'number'))}${fld('a_vie', 'Durée de vie (mois)', inp('a_vie', v.duree_vie_mois, 'number'))}</div>
      <div class="f2">${fld('a_etal', 'Étalonnage requis', `<select id="a_etal">${opt([['0', 'Non'], ['1', 'Oui']], v.etal_requis ? '1' : '0')}</select>`)}${fld('a_etalm', 'Périodicité étalonnage (mois)', inp('a_etalm', v.etal_mois, 'number'))}
        ${fld('a_vca', 'Vérification VCA requise', `<select id="a_vca">${opt([['0', 'Non'], ['1', 'Oui']], v.vca_requise ? '1' : '0')}</select>`)}${fld('a_vcam', 'Périodicité VCA (mois)', inp('a_vcam', v.vca_mois, 'number'))}</div>
      <div class="f2">${fld('a_rem', 'Remarque', `<textarea id="a_rem" rows="2">${esc(v.remarque || '')}</textarea>`, true)}</div></fieldset>
      ${!isNew && ex.length ? `<h3 style="margin-top:14px">Matériel (n° OT-…)</h3><div class="list">${ex.map(e => `<div class="item"><div class="cat">${esc(e.usage === 'Commun' ? 'COM' : 'IND')}</div><div><div class="t">${esc(e.id)}${e.num_serie ? ' · n° ' + esc(e.num_serie) : ''}</div><div class="mut">${esc(lieu(e.lieu_id)?.nom || 'sans lieu')} · ${esc(e.etat)}${holder(e) ? ' · ' + esc(holder(e)) : ''}${e.date_sortie ? ' · sorti le ' + fr(e.date_sortie) : ''}</div></div><button class="btn sec s" data-a2="exe" data-id="${esc(e.id)}">Ouvrir</button></div>`).join('')}</div>` : ''}
      <div id="a_w"></div>
      <div class="row" style="margin-top:14px;flex-wrap:wrap;gap:8px"><button class="btn sec" data-a2="x">${ro ? 'Fermer' : 'Annuler'}</button>
        ${!isNew && canEdit() ? `<button class="btn sec" data-a2="arch" title="Masquer ne supprime rien : l'article reste dans la base et peut être réaffiché">${v.archive ? 'Réafficher' : 'Masquer (récupérable)'}</button>` : ''}
        ${!isNew && canDel() && !ex.length ? '<button class="btn sec" data-a2="del" style="color:var(--bad)">Supprimer</button>' : ''}
        ${!isNew && canEdit() && v.suivi === 'unite' ? '<button class="btn sec" data-a2="addex">+ Matériel</button>' : ''}${!isNew ? '<button class="btn sec" data-a2="etq">Étiquette</button>' : ''}${!isNew && window.OUTX ? '<button class="btn sec" data-a2="hist">Historique</button>' : ''}${!isNew && v.suivi === 'quantite' && stockOn() ? '<button class="btn sec" data-a2="stk">Stock</button>' : ''}
        <span class="sp"></span>${ro ? '' : '<button class="btn" data-a2="save">Enregistrer</button>'}</div>`, true);
    const M = $('#modal');
    M.onchange = ev => { const t = ev.target;
      if (t.id === 'a_cat') $('#a_scat').innerHTML = subOpts('sous_categorie', t.value, null);
      if (t.id === 'a_fam') $('#a_sfam').innerHTML = subOpts('sous_famille', t.value, null);
      if (t.id === 'a_tva' && $('#a_tvac')) $('#a_tvac').value = num2(tvac(numv('a_prix'), numv('a_tva')));
    };
    M.oninput = ev => { if (ev.target.id === 'a_prix' && $('#a_tvac')) $('#a_tvac').value = num2(tvac(numv('a_prix'), numv('a_tva'))); };
    M.onclick = ev => { const b = ev.target.closest('[data-a2]'); if (!b) return; const k = b.dataset.a2;
      if (k === 'x') return close();
      if (k === 'exe') { close(); return exeForm(D.EXE.find(e => e.id === b.dataset.id)); }
      if (k === 'addex') { close(); return exeForm(null, { article_id: v.id }); }
      if (k === 'etq') { close(); return labelDialog(v.suivi === 'unite' && exOf(v.id).length && window.confirm('Imprimer une étiquette pour chacun des ' + exOf(v.id).filter(e => !e.date_sortie).length + ' matériels numérotés (OK), ou seulement l\'étiquette de l\'article (Annuler) ?') ? exOf(v.id).filter(e => !e.date_sortie).map(e => e.id) : [v.id]); }
      if (k === 'stk') { close(); return stockSheet(v.id); }
      if (k === 'hist') return OUTX.history('out_articles', a.id, a.fr, () => artForm(a));
      if (k === 'arch') { a.archive = !a.archive; a.modif = nowTs(); mirror(a); toast(a.archive ? 'Article masqué : il n\'est plus proposé, mais reste récupérable (« Afficher les masqués »)' : 'Article réaffiché'); close(); return rer(); }
      if (k === 'del') { if (exOf(a.id).length) return; if (!window.confirm(`Supprimer définitivement « ${a.fr} » du catalogue ?`)) return; D.ART.splice(D.ART.indexOf(a), 1); toast('Article supprimé'); close(); return rer(); }
      if (k === 'save') {
        const o = { type: val('a_type'), suivi: val('a_suivi'), fr: val('a_fr'), en: val('a_en'), nl: val('a_nl'), categorie: val('a_cat'), sous_categorie: val('a_scat'), famille: val('a_fam'), sous_famille: val('a_sfam'), marque: val('a_marque'), modele: val('a_modele'), ref_fabricant: val('a_ref'),
          unite: val('a_unite') || 'pc', conditionnement: numv('a_cond'), duree_vie_mois: numv('a_vie'), etal_requis: val('a_etal') === '1', etal_mois: numv('a_etalm'), vca_requise: val('a_vca') === '1', vca_mois: numv('a_vcam'), remarque: val('a_rem') };
        if (V28()) { const t = val('a_tech') || null; if (techRoot(a?.technique_id) !== t) o.technique_id = t; }
        if (canPrix()) Object.assign(o, { ref_fournisseur: val('a_reff'), prix_htva: numv('a_prix'), tva: numv('a_tva') });
        if (!o.fr) { $('#a_w').innerHTML = '<div class="alert bad">La description FR est obligatoire.</div>'; return; }
        if (o.etal_requis && !o.etal_mois) o.etal_mois = 12; if (o.vca_requise && !o.vca_mois) o.vca_mois = 12;
        const dup = D.ART.find(x => x !== a && !x.archive && x.fr.toLowerCase() === o.fr.toLowerCase() && (x.modele || '') === (o.modele || '') && (x.marque || '') === (o.marque || ''));
        if (dup && !b.dataset.force) { $('#a_w').innerHTML = `<div class="alert w">Un article identique existe déjà : ${esc(dup.id)} · ${esc(dup.fr)}. Cliquez encore sur Enregistrer pour créer quand même.</div>`; b.dataset.force = '1'; return; }
        const fsel = canPrix() ? val('a_fou') : undefined;
        if (isNew) { const n = { id: nextId(D.ART, 'ART-', 6), ...o, archive: false, ancienne_ref: null, cree: nowTs(), modif: nowTs() }; if (fsel !== undefined) setAfou(n, fsel); if (V28()) { const nb = nextNumero(n); if (nb) n.numero = nb; else toast('Tranche de numéros pleine pour cette technique : voir Réglages › Références'); } D.ART.unshift(n); mirror(n); toast('Article ajouté : ' + n.id); close(); rer(); if (n.suivi === 'unite' && window.confirm('Ajouter tout de suite ce matériel au parc (avec son n° OT-…) ?')) exeForm(null, { article_id: n.id }); return; }
        Object.assign(a, o, { modif: nowTs() }); if (fsel !== undefined) setAfou(a, fsel); if (V28() && a.numero == null) { const nb = nextNumero(a); if (nb) a.numero = nb; } mirror(a); toast('Article modifié'); close(); rer();
      }
    };
  }

  /* ---------- exemplaire ---------- */
  function exeForm(e, preset = {}) {
    const isNew = !e, ro = !canEdit(); if (isNew && ro) return;
    const v = e || { usage: 'Individuel', etat: 'Bon', origine: 'Neuf', date_entree: iso(TODAY), ...preset };
    const a = art(v.article_id); const etats = L('etat').map(x => x.fr); const motifs = L('motif').map(x => x.fr);
    const arts = D.ART.filter(x => x.suivi === 'unite' && (!x.archive || x.id === v.article_id)).sort((x, y) => x.fr.localeCompare(y.fr, 'fr'));
    sheet(`<h2>${isNew ? 'Nouveau matériel' : esc(v.id) + ' · ' + esc(a?.fr || '?')}</h2><p class="mut">${isNew ? 'Un matériel = un outil physique, avec son propre n° d\'étiquette (OT-…).' : window.OUTS && OUTS.on() ? (v.usage === 'Commun' ? 'Outil commun empruntable' : 'Outil individuel') + (art(v.article_id)?.type ? ' · ' + esc(art(v.article_id).type) : '') : (holder(v) ? 'Attribué à ' + esc(holder(v)) + ' (écran « Par technicien »)' : v.usage === 'Commun' ? 'Outil commun empruntable' : 'Individuel, sans attribution active')}</p>${!isNew && window.OUTS && OUTS.on() ? OUTS.exeBlock(v) : ''}
      <fieldset ${ro ? 'disabled' : ''} style="border:0;padding:0;margin:0">
      <div class="f2">${fld('e_art', 'Article (catalogue) *', `<select id="e_art" ${isNew ? '' : 'disabled'}>${opt(arts.map(x => [x.id, x.fr + (x.marque ? ' · ' + x.marque : '') + (x.modele ? ' ' + x.modele : '') + ' · ' + x.id]), v.article_id, true)}</select>`, true)}</div>
      <div class="f2">${fld('e_ns', 'N° de série', inp('e_ns', v.num_serie))}${fld('e_lieu', window.OUTS && OUTS.on() ? 'Lieu de rangement habituel' : 'Lieu de stockage', `<select id="e_lieu">${opt(D.LST.filter(l => l.actif !== false || l.id === v.lieu_id).map(l => [l.id, l.nom]), v.lieu_id, true)}</select>`)}
        ${fld('e_usage', 'Usage', `<select id="e_usage">${opt(USAGES, v.usage)}</select>`)}${fld('e_etat', 'État', `<select id="e_etat">${opt(etats.length ? etats : ['Bon'], v.etat)}</select>`)}${fld('e_orig', 'Origine', `<select id="e_orig">${opt(['Neuf', 'Récupération'], v.origine || 'Neuf')}</select>`)}</div>
      <div class="f2">${fld('e_in', 'Date d\'entrée', inp('e_in', v.date_entree, 'date'))}${canPrix() ? fld('e_prix', 'Prix d\'achat HTVA (€)', inp('e_prix', v.prix_achat_htva, 'number')) + fld('e_tva', 'TVA (%)', `<select id="e_tva">${opt(['', ...L('tva').map(x => x.fr)], v.tva == null ? '' : String(+v.tva))}</select>`) : ''}${fld('e_gar', 'Fin de garantie', inp('e_gar', v.fin_garantie, 'date'))}</div>
      <div class="f2">${fld('e_etal', 'Dernier étalonnage', inp('e_etal', v.dernier_etal, 'date'))}${fld('e_vca', 'Dernière vérification VCA', inp('e_vca', v.dernier_vca, 'date'))}</div>
      <p class="mut" id="e_next">${a && a.etal_requis ? 'Prochain étalonnage = dernier + ' + (a.etal_mois || 12) + ' mois' + (v.dernier_etal ? ' → ' + fr(addMonths(v.dernier_etal, a.etal_mois || 12)) : '') + '. ' : ''}${a && a.vca_requise ? 'Prochaine VCA = dernière + ' + (a.vca_mois || 12) + ' mois' + (v.dernier_vca ? ' → ' + fr(addMonths(v.dernier_vca, a.vca_mois || 12)) : '') + '.' : ''}</p>
      ${!isNew && window.OUT3 ? OUT3.exeExtra(v) : ''}
      <div class="f2">${fld('e_out', 'Date de sortie (rebut, perte…)', inp('e_out', v.date_sortie, 'date'))}${fld('e_motif', 'Motif de sortie', `<select id="e_motif">${opt(motifs, v.motif_sortie, true)}</select>`)}</div>
      <div class="f2">${fld('e_rem', 'Remarque', `<textarea id="e_rem" rows="2">${esc(v.remarque || '')}</textarea>`, true)}</div>
      ${isNew ? `<div class="f2">${fld('e_n', 'Nombre de matériels identiques à créer', inp('e_n', 1, 'number', 'min="1" max="50"'))}</div>` : ''}</fieldset>
      <div id="e_w"></div>
      <div class="row" style="margin-top:14px;flex-wrap:wrap;gap:8px"><button class="btn sec" data-e2="x">${ro ? 'Fermer' : 'Annuler'}</button>${!isNew && a ? '<button class="btn sec" data-e2="art">Voir l\'article</button><button class="btn sec" data-e2="etq">Étiquette</button>' : ''}${!isNew && window.OUTX ? '<button class="btn sec" data-e2="hist">Historique</button>' : ''}
        ${!isNew && canDel() && !v.ancienne_affectation ? '<button class="btn sec" data-e2="del" style="color:var(--bad)">Supprimer</button>' : ''}<span class="sp"></span>${ro ? '' : '<button class="btn" data-e2="save">Enregistrer</button>'}</div>`, true);
    const M = $('#modal');
    M.onclick = ev => { const b3 = ev.target.closest('[data-o3]'); if (b3 && window.OUT3) return OUT3.click(b3, () => exeForm(D.EXE.find(x => x.id === e.id)));
      const b = ev.target.closest('[data-e2]'); if (!b) return; const k = b.dataset.e2;
      if (k === 'x') return close();
      if (k === 'art') { close(); return artForm(a); }
      if (k === 'etq') { close(); return labelDialog([e.id]); }
      if (k === 'hist') return OUTX.history('out_exemplaires', e.id, e.id + ' · ' + (a?.fr || ''), () => exeForm(e));
      if (k === 'del') { if (!window.confirm(`Supprimer définitivement le matériel ${e.id} ? (Pour un outil cassé ou perdu, préférez une date de sortie avec un motif : l'historique reste.)`)) return; D.EXE.splice(D.EXE.indexOf(e), 1); const aa = art(e.article_id); if (aa) mirror(aa); toast('Matériel supprimé'); close(); return rer(); }
      if (k === 'save') {
        const o = { num_serie: val('e_ns'), lieu_id: val('e_lieu'), usage: val('e_usage'), etat: val('e_etat') || 'Bon', origine: val('e_orig'), date_entree: val('e_in'), fin_garantie: val('e_gar'), dernier_etal: val('e_etal'), dernier_vca: val('e_vca'), date_sortie: val('e_out'), motif_sortie: val('e_motif'), remarque: val('e_rem') };
        if (canPrix()) Object.assign(o, { prix_achat_htva: numv('e_prix'), tva: numv('e_tva') });
        if (o.date_sortie && !o.motif_sortie) { $('#e_w').innerHTML = '<div class="alert bad">Indiquez le motif de sortie.</div>'; return; }
        if (isNew) { const aid = val('e_art'); if (!aid) { $('#e_w').innerHTML = '<div class="alert bad">Choisissez l\'article du catalogue.</div>'; return; }
          const nb = Math.max(1, Math.min(50, parseInt(val('e_n')) || 1)), ids = [];
          for (let k2 = 0; k2 < nb; k2++) { const n = { id: nextId(D.EXE, 'OT-', 6), article_id: aid, ...o, num_serie: nb > 1 ? null : o.num_serie, ancienne_affectation: null, cree: nowTs(), modif: nowTs() }; D.EXE.unshift(n); ids.push(n.id); }
          mirror(art(aid)); toast(nb > 1 ? `${nb} matériels créés : ${ids[ids.length - 1]} à ${ids[0]}` : 'Matériel créé : ' + ids[0]); close(); return rer(); }
        Object.assign(e, o, { modif: nowTs() }); mirror(a); toast('Matériel modifié'); close(); rer();
      }
    };
  }

  /* ---------- onglet Catalogue ---------- */
  const isAnom = a => !a.categorie || !a.famille || (a.etal_requis && exOf(a.id).some(e => !e.dernier_etal && !e.date_sortie));
  function tabCatalogue() {
    if (!D.ready) return notReady();
    const cats = L('categorie'), fams = L('famille'), q = st.q.toLowerCase();
    const list = D.ART.filter(a => (st.arch || !a.archive) && (!st.type || a.type === st.type) && (!st.cat || a.categorie === st.cat) && (!st.fam || a.famille === st.fam) && (!st.suivi || a.suivi === st.suivi) && (!st.anom || isAnom(a))
      && (!q || [a.id, a.fr, a.en, a.nl, a.marque, a.modele, a.ref_fabricant, a.ancienne_ref].join(' ').toLowerCase().includes(q)));
    const nA = D.ART.filter(a => !a.archive).length, nE = D.EXE.filter(e => !e.date_sortie).length;
    st.lastCodes = list.map(a => a.id);
    return `${migBanner()}<div class="card"><div class="row" style="gap:8px;flex-wrap:wrap"><h2>Catalogue</h2><span class="sp"></span><button class="btn sec" data-o2="scan">Scanner</button>${canEdit() ? '<button class="btn" data-o2="artNew">+ Nouvel article</button>' : ''}</div>
      <p class="mut">${nA} articles actifs · ${nE} matériels numérotés en service · le catalogue décrit ce qui existe, sans personne ni lieu ; chaque outil physique d'un article « à l'unité » est dans l'onglet Matériel.</p>
      ${fBtn()}<div class="filters o2fil${st.fopen ? ' open' : ''}"><input id="o2q" placeholder="Rechercher (FR, EN, NL, réf., marque, modèle, ART-…)" value="${esc(st.q)}">
        <select id="o2type"><option value="">Tous les types</option>${opt(TYPES, st.type)}</select>
        <select id="o2cat"><option value="">Toutes catégories</option>${opt(cats.map(x => x.fr), st.cat)}</select>
        <select id="o2fam"><option value="">Toutes familles</option>${opt(fams.map(x => x.fr), st.fam)}</select>
        <select id="o2suivi"><option value="">Unité et quantité</option>${opt([['unite', 'À l\'unité'], ['quantite', 'En quantité']], st.suivi)}</select></div>
      <div class="row" style="gap:16px;margin-top:8px;flex-wrap:wrap"><label class="row" style="min-height:44px"><input type="checkbox" id="o2anom" ${st.anom ? 'checked' : ''} style="width:22px;height:22px"> Seulement les lignes à compléter</label><label class="row" style="min-height:44px"><input type="checkbox" id="o2arch" ${st.arch ? 'checked' : ''} style="width:22px;height:22px"> Afficher les masqués</label></div>
      <p class="mut">${list.length} résultat${list.length > 1 ? 's' : ''}</p>${selBar()}
      <table class="stack o2tbl"><thead><tr><th></th><th>Article</th><th>Classement</th><th>Famille</th><th>Type</th>${canPrix() ? '<th>Prix HTVA / TVAC</th>' : ''}<th>Matériel</th><th>Contrôles</th></tr></thead><tbody>
      ${list.slice(0, st.lim).map(a => { const ex = exOf(a.id).filter(e => !e.date_sortie); return `<tr class="o2row" data-o2="art" data-id="${esc(a.id)}" style="cursor:pointer;${a.archive ? 'opacity:.5' : ''}">${ck(a.id)}<td class="o2t"><b>${esc(a.fr)}</b>${a.archive ? ' <span class="tag s-plan">masqué</span>' : ''}${isAnom(a) ? ' <span class="tag s-att">à compléter</span>' : ''}<div class="mut">${a.numero != null ? '<b>' + esc(notreRef(a)) + '</b> · ' : ''}${esc(a.id)}${a.ref_fournisseur ? ' · réf. fourn. ' + esc(a.ref_fournisseur) : ''}${a.marque || a.modele ? ' · ' + esc([a.marque, a.modele].filter(Boolean).join(' ')) : ''}${a.nl ? ' · NL : ' + esc(a.nl) : ''}</div></td>
        <td>${esc(a.categorie || '—')}${a.sous_categorie ? '<div class="mut">› ' + esc(a.sous_categorie) + '</div>' : ''}</td><td>${esc(a.famille || '—')}${a.sous_famille ? '<div class="mut">› ' + esc(a.sous_famille) + '</div>' : ''}</td>
        <td>${esc(a.type)}<div class="mut">${a.suivi === 'unite' ? 'à l\'unité' : 'en quantité · ' + esc(a.unite || 'pc')}</div></td>${canPrix() ? `<td>${eur(a.prix_htva)}<div class="mut">${a.prix_htva == null ? '' : eur(tvac(a.prix_htva, a.tva)) + ' TVAC'}${afou(a) ? ' · ' + esc(fou(afou(a))?.nom || '') : ''}</div></td>` : ''}
        <td>${a.suivi === 'unite' ? `<b>${ex.length}</b><div class="mut">${ex.filter(e => e.usage === 'Commun').length} commun · ${ex.filter(e => e.usage !== 'Commun').length} indiv.</div>` : stockOn() ? `<b>${fq(qTot(a.id))}</b> <span class="mut">${esc(a.unite || 'pc')} en stock</span>` : '<span class="mut">en quantité</span>'}</td>
        <td>${[a.etal_requis ? 'Étalonnage ' + (a.etal_mois || 12) + ' m' : '', a.vca_requise ? 'VCA ' + (a.vca_mois || 12) + ' m' : '', a.duree_vie_mois ? 'Vie ' + a.duree_vie_mois + ' m' : ''].filter(Boolean).map(esc).join('<br>') || '<span class="mut">—</span>'}</td></tr>`; }).join('')}</tbody></table>
      ${list.length > st.lim ? `<button class="btn sec" data-o2="more" style="margin-top:10px">Afficher 60 de plus (${list.length - st.lim} restants)</button>` : ''}</div>`;
  }

  /* ---------- onglet Exemplaires ---------- */
  function tabExemplaires() {
    if (!D.ready) return notReady();
    const q = st.eq.toLowerCase();
    const V3 = !!(window.OUTS && OUTS.on()); const list = D.EXE.filter(e => { const a = art(e.article_id) || {}; return (!st.eemp || !V3 || OUTS.empOf(e).type === st.eemp) && (!st.elieu || e.lieu_id === st.elieu || (st.elieu === '-' && !e.lieu_id)) && (!st.eusage || e.usage === st.eusage) && (!st.eetat || (st.eetat === 'sortis' ? !!e.date_sortie : st.eetat === 'service' ? !e.date_sortie : e.etat === st.eetat))
      && (!q || [e.id, e.num_serie, a.fr, a.marque, a.modele, holder(e)].join(' ').toLowerCase().includes(q)); });
    const late = D.EXE.filter(e => !e.date_sortie && [nextEtal(e), nextVca(e)].some(d => d && dleft(d) < 0)).length;
    st.lastCodes = list.map(e => e.id);
    return `${migBanner()}<div class="card"><div class="row" style="gap:8px;flex-wrap:wrap"><h2>Matériel</h2><span class="sp"></span><button class="btn sec" data-o2="scan">Scanner</button>${canEdit() ? '<button class="btn" data-o2="exeNew">+ Nouveau matériel</button>' : ''}</div>
      <p class="mut">${D.EXE.filter(e => !e.date_sortie).length} outils en service · ${D.EXE.filter(e => e.date_sortie).length} sortis (rebut, perte…) · <b style="color:${late ? 'var(--bad)' : 'inherit'}">${late}</b> contrôle${late > 1 ? 's' : ''} dépassé${late > 1 ? 's' : ''}</p>
      ${fBtn()}<div class="filters o2fil${st.fopen ? ' open' : ''}"><input id="o2eq" placeholder="Rechercher (OT-…, n° de série, outil, technicien)" value="${esc(st.eq)}">
        <select id="o2elieu"><option value="">Tous les lieux</option>${opt([...D.LST.map(l => [l.id, l.nom]), ['-', 'Sans lieu']], st.elieu)}</select>
        ${V3 ? `<select id="o2eemp"><option value="">Tous les emplacements</option>${opt(Object.keys(OUTS.ETLAB).map(k => [k, OUTS.ET[k] + ' ' + OUTS.ETLAB[k]]), st.eemp)}</select>` : ''}<select id="o2eusage"><option value="">Individuel et commun</option>${opt(USAGES, st.eusage)}</select>
        <select id="o2eetat"><option value="">Tous</option>${opt([['service', 'En service'], ['sortis', 'Sortis'], ...L('etat').map(x => [x.fr, x.fr])], st.eetat)}</select></div>
      <p class="mut">${list.length} résultat${list.length > 1 ? 's' : ''}</p>${selBar()}
      <table class="stack o2tbl"><thead><tr><th></th><th>N°</th><th>Outil</th><th>${V3 ? 'Où est-il ?' : 'Lieu'}</th><th>Usage / dotation</th><th>État</th><th>Étalonnage</th><th>VCA</th></tr></thead><tbody>
      ${list.slice(0, st.elim).map(e => { const a = art(e.article_id) || {}; const h = holder(e); return `<tr data-o2="exe" data-id="${esc(e.id)}" style="cursor:pointer;${e.date_sortie ? 'opacity:.55' : ''}">${ck(e.id)}<td class="o2t"><b>${esc(e.id)}</b><div class="mut">${e.num_serie ? 'n° ' + esc(e.num_serie) : ''}</div></td>
        <td>${esc(a.fr || '?')}<div class="mut">${esc([a.marque, a.modele].filter(Boolean).join(' '))}</div></td><td>${V3 ? OUTS.empCell(e) : esc(lieu(e.lieu_id)?.nom || '—')}</td>
        <td>${esc(e.usage)}${h && !V3 ? '<div class="mut">' + esc(h) + '</div>' : ''}</td><td>${e.date_sortie ? `<span class="tag s-plan">sorti · ${esc(e.motif_sortie || '')}</span>` : ['Bon'].includes(e.etat) ? esc(e.etat) : `<span class="tag s-retard">${esc(e.etat)}</span>`}${e.indispo ? `<div><span class="tag s-att">${esc(e.indispo)}</span></div>` : ''}${e.bloque ? '<div><span class="tag s-retard">bloqué</span></div>' : ''}</td>
        <td>${a.etal_requis ? (e.dernier_etal ? due(nextEtal(e), 'prochain') : '<span class="tag s-att">date à saisir</span>') : '<span class="mut">—</span>'}</td><td>${a.vca_requise ? (e.dernier_vca ? due(nextVca(e), 'prochaine') : '<span class="tag s-att">date à saisir</span>') : '<span class="mut">—</span>'}</td></tr>`; }).join('')}</tbody></table>
      ${list.length > st.elim ? `<button class="btn sec" data-o2="emore" style="margin-top:10px">Afficher 60 de plus (${list.length - st.elim} restants)</button>` : ''}</div>`;
  }

  /* ---------- onglet Réglages ---------- */
  function tabReglages(oldListes) {
    if (!D.ready) return notReady() + (oldListes ? oldListes() : '');
    const o = OP(), ach = window.OUT3 && OUT3.on(), ann = window.OUTR && (o.anneaux || {}).on !== false;
    const T = [
      ['listes', '🗂️', 'Listes', `${D.LIS.filter(l => l.actif !== false).length} valeurs`, 'Catégories, familles, états, unités, TVA, motifs de sortie'],
      ['lieux', '🏬', 'Lieux de stockage', `${D.LST.filter(l => l.actif !== false).length} lieux actifs`, 'Magasins, ateliers, camionnettes, armoires, responsables'],
      ['fou', '🏢', 'Sociétés', `${SOC().filter(f => isFou(f) && f.actif !== false).length} fournisseurs`, V28() ? 'Fournisseurs et sous-traitants : une seule liste pour toute l\'application' : 'Coordonnées, n° client, délai de livraison'],
      ...(window.OUTX && V28() ? [['refs', '🔢', 'Références', 'Tranches de ' + (refsCfg().taille).toLocaleString('fr-BE') + ' par technique', 'Notre référence : magasin-métier-numéro'],
        ['excel', '📊', 'Export / import Excel', 'Corriger en masse', 'Par technicien, Outillage commun, Catalogue, Stock… : exporter, corriger, réimporter avec aperçu (droit dédié)'],
        ['qualite', '🧹', 'Qualité des données', OUTX.qualCount() + ' point(s) à vérifier', 'Doublons et informations en double entre les tables']] : []),
      ...(window.OUTR ? [['anneaux', '⭕', 'Anneaux de choix', ann ? 'Activés' : 'Désactivés', 'Anneau par champ, couleur, icône et ordre des choix']] : []),
      ['etq', '🏷️', 'Étiquettes', (FMT[o.fmt] || FMT['a4-3x8']).l.split(' (')[0], 'Format par défaut, ligne d\'en-tête'],
      ...(stockReady() ? [['stock', '📦', 'Stock', o.lieuDefaut ? 'Lieu par défaut : ' + (lieu(o.lieuDefaut)?.nom || '—') : 'Pas de lieu par défaut', 'Lieu utilisé pour les sorties des interventions et des rondes']] : []),
      ...(ach ? [['achats', '🛒', 'Achats', '2e validation au-delà de ' + eur(o.seuil2 ?? 500), 'Règles de validation des demandes d\'achat']] : []),
      ...(window.OUTV ? OUTV.tiles() : []),
      ['ancien', '📁', 'Anciennes listes', 'Ancien outillage', 'Métiers, lieux et listes de l\'ancien outillage']];
    const head = `${migBanner()}`;
    if (!st.reg || !T.some(t => t[0] === st.reg)) {
      st.reg = '';
      return `${head}<div class="card"><h2>Réglages du magasin</h2><p class="mut">${canReg() ? 'Choisissez ce que vous voulez régler.' : 'Lecture seule : les droits se règlent dans Paramètres › Profils et droits › Magasin › Réglages.'}</p></div>
        <div class="o4tiles">${T.map(([k, ic, t, sub, d]) => `<button type="button" class="o4tile" data-o2="reg" data-k="${k}"><span class="o4ti" aria-hidden="true">${ic}</span><b>${esc(t)}</b><span class="o4ts">${esc(sub)}</span><span class="mut">${esc(d)}</span></button>`).join('')}</div>`;
    }
    const cur = T.find(t => t[0] === st.reg);
    const vb = window.OUTV ? OUTV.body(st.reg) : null; const body = vb != null ? vb : st.reg === 'refs' ? OUTX.regRefs() : st.reg === 'excel' ? OUTX.regExcel() : st.reg === 'qualite' ? OUTX.regQualite() : st.reg === 'achats' ? OUT3.regAchats() : st.reg === 'anneaux' ? OUTR.regAnneaux() : st.reg === 'etq' ? regEtq('etq') : st.reg === 'stock' ? regEtq('stock') : st.reg === 'lieux' ? regLieux() : st.reg === 'fou' ? regFou() : st.reg === 'ancien' ? (oldListes ? oldListes() : '') : regListes();
    return `${head}<div class="card"><div class="row" style="gap:10px;flex-wrap:wrap"><button type="button" class="btn sec s" data-o2="reg" data-k="">← Réglages</button><h2 style="margin:0">${cur[1]} ${esc(cur[2])}</h2><span class="sp"></span>
      <div class="tabs o4mini" style="margin:0">${T.map(([k, ic, t]) => `<button data-o2="reg" data-k="${k}" class="${st.reg === k ? 'on' : ''}" title="${esc(t)}" aria-label="${esc(t)}">${ic}</button>`).join('')}</div></div>
      ${canReg() ? '' : '<p class="mut">Lecture seule : les droits se règlent dans Paramètres › Profils et droits › Magasin › Réglages.</p>'}</div>${body}`;
  }
  function regListes() {
    const ed = canReg();
    const chip = x => `<span class="tag s-afaire" style="font-size:14px;padding:6px 10px;${x.actif === false ? 'opacity:.5' : ''}">${esc(x.fr)}${x.nl ? ' <span class="mut">· ' + esc(x.nl) + '</span>' : ''}${ed ? ` <button class="o2x" data-o2="lEdit" data-id="${esc(x.id)}" aria-label="Modifier ${esc(x.fr)}" style="border:0;background:none;cursor:pointer;color:inherit">✎</button>` : ''}</span>`;
    return LTYPES.map(([t, lab, sub, subLab]) => `<div class="card"><div class="row"><h3>${lab}</h3><span class="mut">${L(t).length}</span><span class="sp"></span>${ed ? `<button class="btn sec s" data-o2="lNew" data-t="${t}">+ Ajouter</button>` : ''}</div>
      ${sub ? `<div class="list" style="margin-top:8px">${L(t).map(p => `<div class="item" style="cursor:default;align-items:flex-start"><div style="flex:1"><div class="t">${chip(p)}</div><div class="row" style="margin-top:6px;gap:6px;flex-wrap:wrap">${L(sub).filter(s => s.parent === p.id).map(chip).join('') || '<span class="mut">aucune ' + esc(subLab.toLowerCase().replace(/s$/, '')) + '</span>'}${ed ? `<button class="btn sec s" data-o2="lNew" data-t="${sub}" data-p="${esc(p.id)}">+ ${esc(subLab.replace(/s$/, ''))}</button>` : ''}</div></div></div>`).join('')}
        ${L(sub).filter(s => !s.parent || !D.LIS.some(p => p.id === s.parent)).length ? `<div class="item" style="cursor:default"><div><div class="t">Sans parent</div><div class="row" style="gap:6px;flex-wrap:wrap">${L(sub).filter(s => !s.parent || !D.LIS.some(p => p.id === s.parent)).map(chip).join('')}</div></div></div>` : ''}</div>`
        : `<div class="row" style="margin-top:8px;gap:6px;flex-wrap:wrap">${L(t).map(chip).join('') || '<span class="mut">vide</span>'}</div>`}</div>`).join('');
  }
  function listForm(x, t, parent) {
    if (!canReg()) return; const isNew = !x; const v = x || { type: t, parent: parent || null, actif: true };
    const ptype = v.type === 'sous_categorie' ? 'categorie' : v.type === 'sous_famille' ? 'famille' : null;
    sheet(`<h2>${isNew ? 'Ajouter une valeur' : 'Modifier « ' + esc(v.fr) + ' »'}</h2><p class="mut">${esc({ categorie: 'Catégorie', sous_categorie: 'Sous-catégorie', famille: 'Famille métier', sous_famille: 'Sous-famille', etat: 'État', unite: 'Unité', tva: 'Taux de TVA', motif: 'Motif de sortie' }[v.type] || v.type)}</p>
      <div class="f2">${fld('l_fr', 'Libellé FR *', inp('l_fr', v.fr), true)}${V28() ? fld('l_code', v.type === 'famille' ? 'Code métier (pour notre référence, ex. ELE)' : 'Code court', inp('l_code', v.code || (v.fr ? slug3(v.fr) : ''), 'text', 'maxlength="6"')) : ''}${''}${fld('l_en', 'Libellé EN', inp('l_en', v.en))}${fld('l_nl', 'Libellé NL', inp('l_nl', v.nl))}
      ${ptype ? fld('l_p', 'Rattaché à', `<select id="l_p">${opt(L(ptype).map(p => [p.id, p.fr]), v.parent, true)}</select>`) : ''}${fld('l_o', 'Ordre', inp('l_o', v.ordre ?? '', 'number'))}${isNew ? '' : fld('l_a', 'Active', `<select id="l_a">${opt([['1', 'Oui'], ['0', 'Non (n\'est plus proposée)']], v.actif === false ? '0' : '1')}</select>`)}</div>
      <div id="l_w"></div><div class="row" style="margin-top:14px;gap:8px"><button class="btn sec" data-l2="x">Annuler</button>${!isNew && lv('o_list') >= 3 ? '<button class="btn sec" data-l2="del" style="color:var(--bad)">Supprimer</button>' : ''}<span class="sp"></span><button class="btn" data-l2="save">Enregistrer</button></div>`);
    $('#modal').onclick = ev => { const b = ev.target.closest('[data-l2]'); if (!b) return; const k = b.dataset.l2;
      if (k === 'x') return close();
      const field = { categorie: 'categorie', sous_categorie: 'sous_categorie', famille: 'famille', sous_famille: 'sous_famille' }[v.type];
      if (k === 'del') { const n = field ? D.ART.filter(a => a[field] === v.fr).length : v.type === 'etat' ? D.EXE.filter(e => e.etat === v.fr).length : 0; if (n) { $('#l_w').innerHTML = `<div class="alert w">Encore utilisée par ${n} ligne${n > 1 ? 's' : ''} : passez-la plutôt en « Active : Non ».</div>`; return; } if (D.LIS.some(s => s.parent === v.id)) { $('#l_w').innerHTML = '<div class="alert w">Des sous-valeurs y sont rattachées : déplacez-les ou supprimez-les d\'abord.</div>'; return; } D.LIS.splice(D.LIS.indexOf(x), 1); toast('Valeur supprimée'); close(); return rer(); }
      if (k === 'save') { const frv = val('l_fr'); if (!frv) { $('#l_w').innerHTML = '<div class="alert bad">Le libellé FR est obligatoire.</div>'; return; }
        const par = ptype ? val('l_p') : null; if (D.LIS.some(o => o !== x && o.type === v.type && o.fr.toLowerCase() === frv.toLowerCase() && (o.parent || null) === (par || null))) { $('#l_w').innerHTML = '<div class="alert bad">Cette valeur existe déjà.</div>'; return; }
        const o = { ...(V28() ? { code: (val('l_code') || '').toUpperCase() || null } : {}), fr: frv, en: val('l_en'), nl: val('l_nl'), parent: par, ordre: numv('l_o') || 0, actif: isNew ? true : val('l_a') !== '0' };
        if (isNew) { let id = (v.type.slice(0, 3) + '-' + slug(frv)).slice(0, 55); while (D.LIS.some(l => l.id === id)) id += 'x'; D.LIS.push({ id, type: v.type, ...o }); toast('Valeur ajoutée'); }
        else { const old = x.fr; Object.assign(x, o); if (field && old !== frv) { let n = 0; D.ART.forEach(a => { if (a[field] === old) { a[field] = frv; a.modif = nowTs(); mirror(a); n++; } }); if (n) toast(`Renommé dans ${n} article${n > 1 ? 's' : ''}`); } else if (v.type === 'etat' && old !== frv) D.EXE.forEach(e => { if (e.etat === old) e.etat = frv; }); toast('Valeur modifiée'); }
        close(); rer(); }
    };
  }
  function regLieux() {
    const ed = canReg(); const P = window.PERS && PERS._dump ? PERS._dump() : [];
    return `<div class="card"><div class="row"><h3>Lieux de stockage</h3><span class="mut">${D.LST.length}</span><span class="sp"></span>${ed ? '<button class="btn sec s" data-o2="lsNew">+ Nouveau lieu</button>' : ''}</div>
      ${(st.lastCodes = D.LST.map(l => l.id), selBar())}<table class="stack" style="margin-top:8px"><thead><tr><th></th><th>Lieu</th><th>Type</th><th>Emplacement sur le site</th><th>Responsable</th><th>Matériel</th></tr></thead><tbody>${D.LST.map(l => `<tr ${ed ? `data-o2="lsEdit" data-id="${esc(l.id)}" style="cursor:pointer;${l.actif === false ? 'opacity:.5' : ''}"` : ''}>${ck(l.id)}<td><b>${esc(l.nom)}</b><div class="mut">${l.code ? '<b>' + esc(l.code) + '</b> · ' : ''}${esc(l.id)}</div></td><td>${esc(l.type || '—')}</td><td>${l.lieu_id && window.EQV ? esc(EQV.locPath(l.lieu_id)) : esc([l.batiment, l.local].filter(Boolean).join(' · ') || '—')}${V28() && !l.lieu_id ? ' <span class="tag s-att">à relier</span>' : ''}</td><td>${esc((P.find(p => p.id === l.responsable_id) || {}).aff || '—')}</td><td>${D.EXE.filter(e => e.lieu_id === l.id && !e.date_sortie).length}</td></tr>`).join('')}</tbody></table></div>`;
  }
  const geoOpts = () => { if (!window.EQV || !EQV._dump) return []; return EQV._dump().LIEUX.filter(l => l.type !== 'site').map(l => [l.id, EQV.locPath(l.id)]).sort((p, q) => p[1].localeCompare(q[1], 'fr', { numeric: true })); };
  function lieuForm(x) {
    if (!canReg()) return; const isNew = !x; const v = x || { actif: true }; const P = (window.PERS && PERS._dump ? PERS._dump() : []).filter(p => p.actif !== false).sort((a, b) => (a.aff || '').localeCompare(b.aff || '', 'fr'));
    sheet(`<h2>${isNew ? 'Nouveau lieu de stockage' : esc(v.nom)}</h2><div class="f2">${fld('s_nom', 'Nom *', inp('s_nom', v.nom), true)}${fld('s_type', 'Type', `<select id="s_type">${opt(LTYPES_LIEU, v.type, true)}</select>`)}${V28() ? fld('s_code', 'Code magasin (pour notre référence)', inp('s_code', v.code || slug3(v.nom || ''), 'text', 'maxlength="6"')) + fld('s_geo', 'Emplacement sur le site (liste commune des lieux)', `<select id="s_geo">${opt(geoOpts(), v.lieu_id, true)}</select>`, true) + (v.batiment || v.local ? `<p class="mut" style="grid-column:1/-1">Ancien texte (n'est plus utilisé) : ${esc([v.batiment, v.local].filter(Boolean).join(' · '))}</p>` : '') : fld('s_bat', 'Bâtiment', inp('s_bat', v.batiment)) + fld('s_loc', 'Local', inp('s_loc', v.local))}
      ${fld('s_resp', 'Responsable', `<select id="s_resp">${opt(P.map(p => [p.id, p.aff]), v.responsable_id, true)}</select>`)}${isNew ? '' : fld('s_act', 'Actif', `<select id="s_act">${opt([['1', 'Oui'], ['0', 'Non']], v.actif === false ? '0' : '1')}</select>`)}${fld('s_rem', 'Remarque', `<textarea id="s_rem" rows="2">${esc(v.remarque || '')}</textarea>`, true)}</div>
      <div id="s_w"></div><div class="row" style="margin-top:14px;gap:8px"><button class="btn sec" data-s2="x">Annuler</button>${isNew ? '' : '<button class="btn sec" data-s2="etq">Étiquette</button>'}${!isNew && window.OUTX ? '<button class="btn sec" data-s2="hist">Historique</button>' : ''}${!isNew && lv('o_list') >= 3 ? '<button class="btn sec" data-s2="del" style="color:var(--bad)">Supprimer</button>' : ''}<span class="sp"></span><button class="btn" data-s2="save">Enregistrer</button></div>`);
    $('#modal').onclick = ev => { const b = ev.target.closest('[data-s2]'); if (!b) return; const k = b.dataset.s2;
      if (k === 'hist') return OUTX.history('out_lieux', x.id, x.nom, () => lieuForm(x));
      if (k === 'x') return close();
      if (k === 'etq') { close(); return labelDialog([x.id]); }
      if (k === 'del') { const n = D.EXE.filter(e => e.lieu_id === x.id).length; if (n) { $('#s_w').innerHTML = `<div class="alert w">${n} matériel${n > 1 ? 's' : ''} y ${n > 1 ? 'sont rangés' : 'est rangé'} : passez le lieu en « Actif : Non » ou déplacez-les.</div>`; return; } D.LST.splice(D.LST.indexOf(x), 1); toast('Lieu supprimé'); close(); return rer(); }
      if (k === 'save') { const o = { nom: val('s_nom'), type: val('s_type'), responsable_id: val('s_resp'), remarque: val('s_rem'), actif: isNew ? true : val('s_act') !== '0', ...(V28() ? { code: (val('s_code') || '').toUpperCase() || null, lieu_id: val('s_geo') } : { batiment: val('s_bat'), local: val('s_loc') }) };
        if (V28() && o.code && D.LST.some(l => l !== x && (l.code || '').toUpperCase() === o.code)) { $('#s_w').innerHTML = '<div class="alert bad">Ce code magasin est déjà utilisé par un autre lieu.</div>'; return; } if (!o.nom) { $('#s_w').innerHTML = '<div class="alert bad">Le nom est obligatoire.</div>'; return; }
        if (isNew) { D.LST.push({ id: nextId(D.LST, 'LS-', 4), ...o }); toast('Lieu ajouté'); } else { Object.assign(x, o); toast('Lieu modifié'); } close(); rer(); }
    };
  }
  function regFou() {
    const ed = canReg(), L = SOC().slice().sort((p, q) => String(p.nom).localeCompare(String(q.nom), 'fr')), q = (st.socq || '').toLowerCase(), tf = st.soct || 'f';
    const list = L.filter(o => (tf === 'all' || (tf === 'f' ? isFou(o) : !isFou(o))) && (!q || [o.nom, o.code, o.tva, o.contact, o.email].join(' ').toLowerCase().includes(q)));
    const nArt = id => D.ART.filter(a => afou(a) === id).length;
    st.lastCodes = [];
    return `<div class="card"><div class="row" style="gap:8px;flex-wrap:wrap"><h3 style="margin:0">Sociétés</h3><span class="mut">${L.length}</span><span class="sp"></span>${ed ? '<button class="btn sec s" data-o2="fNew">+ Nouvelle société</button>' : ''}</div>
      <p class="mut">${V28() ? 'Une seule liste pour toute l\'application : les fournisseurs de l\'outillage et les sous-traitants sont les mêmes fiches que dans l\'onglet Sous-traitance. Les contrats se gèrent dans Sous-traitance.' : 'Exécutez le script 28 pour réunir fournisseurs et sous-traitants en une seule liste.'}</p>
      <div class="filters"><input id="o2socq" placeholder="Rechercher (nom, code, TVA, contact)" value="${esc(st.socq || '')}"><select id="o2soct" aria-label="Type de société">${opt([['f', 'Fournisseurs'], ['s', 'Sous-traitants seulement'], ['all', 'Toutes']], tf)}</select></div>
      ${list.length ? `<table class="stack o2tbl" style="margin-top:8px"><thead><tr><th>Société</th><th>Type</th><th>Contact</th><th>Téléphone · e-mail</th><th>N° client · délai</th><th>Articles</th></tr></thead><tbody>${list.map(f => `<tr ${ed && (isFou(f) || !V28()) ? `data-o2="fEdit" data-id="${esc(f.id)}" style="cursor:pointer;${f.actif === false ? 'opacity:.5' : ''}"` : `style="${f.actif === false ? 'opacity:.5' : ''}"`}><td class="o2t"><b>${esc(f.nom)}</b><div class="mut">${f.code ? esc(f.code) + ' · ' : ''}${f.tva ? 'TVA ' + esc(f.tva) : ''}${f.actif === false ? ' · masquée' : ''}</div></td><td>${esc(f.type || '—')}</td><td>${esc(f.contact || '—')}</td><td>${esc([f.tel, f.email].filter(Boolean).join(' · ') || '—')}</td><td>${esc(f.client || '—')}${f.delai != null ? ' · ' + esc(f.delai) + ' j' : ''}</td><td>${nArt(f.id)}</td></tr>`).join('')}</tbody></table>` : '<p class="mut">Aucune société.</p>'}</div>`;
  }
  function fouForm(x) {
    if (!canReg()) return; const isNew = !x; const v = x || { actif: true, type: 'Fournisseur' };
    const TY = ['Fournisseur', 'Fournisseur et sous-traitant'];
    sheet(`<h2>${isNew ? 'Nouvelle société' : esc(v.nom)}</h2><p class="mut">${V28() ? 'Fiche commune à toute l\'application (aussi visible dans Sous-traitance).' : ''}</p>
      <div class="f2">${fld('f_nom', 'Nom *', inp('f_nom', v.nom), true)}${V28() ? fld('f_type', 'Type', `<select id="f_type">${opt(TY, TY.includes(v.type) ? v.type : 'Fournisseur')}</select>`) + fld('f_code', 'Code court', inp('f_code', v.code, 'text', 'maxlength="10"')) : ''}
        ${fld('f_tva', 'N° TVA', inp('f_tva', v.tva))}${fld('f_client', 'Notre n° client', inp('f_client', v.client))}${fld('f_contact', 'Contact', inp('f_contact', v.contact))}
        ${fld('f_tel', 'Téléphone', inp('f_tel', v.tel, 'tel'))}${fld('f_mail', 'E-mail', inp('f_mail', v.email, 'email'))}${fld('f_site', 'Site web', inp('f_site', v.web))}${fld('f_delai', 'Délai habituel (jours)', inp('f_delai', v.delai, 'number'))}
        ${isNew ? '' : fld('f_act', 'Statut', `<select id="f_act">${opt([['1', 'Active'], ['0', 'Masquée (récupérable)']], v.actif === false ? '0' : '1')}</select>`)}${fld('f_rem', 'Remarque', `<textarea id="f_rem" rows="2">${esc(v.rem || '')}</textarea>`, true)}</div>
      <div id="f_w"></div><div class="row" style="margin-top:14px;gap:8px;flex-wrap:wrap"><button class="btn sec" data-f2="x">Annuler</button>${!isNew && window.OUTX ? '<button class="btn sec" data-f2="hist">Historique</button>' : ''}<span class="sp"></span><button class="btn" data-f2="save">Enregistrer</button></div>`);
    $('#modal').onclick = ev => { const b = ev.target.closest('[data-f2]'); if (!b) return; const k = b.dataset.f2;
      if (k === 'x') return close();
      if (k === 'hist') return OUTX.history(V28() ? 'sous_traitants' : 'out_fournisseurs', x.id, x.nom, () => fouForm(x));
      if (k === 'save') { const o = { nom: val('f_nom'), tva: val('f_tva') || '', client: val('f_client') || '', contact: val('f_contact') || '', tel: val('f_tel') || '', email: val('f_mail') || '', web: val('f_site') || '', delai: numv('f_delai'), rem: val('f_rem') || '', actif: isNew ? true : val('f_act') !== '0' };
        if (!o.nom) { $('#f_w').innerHTML = '<div class="alert bad">Le nom est obligatoire.</div>'; return; }
        const dup = SOC().find(z => z !== x && (z._old || z) !== x && String(z.nom).trim().toLowerCase() === o.nom.trim().toLowerCase());
        if (dup && !b.dataset.force) { b.dataset.force = '1'; $('#f_w').innerHTML = `<div class="alert w">Une société porte déjà ce nom (${esc(dup.type || '')}). Cliquez encore pour créer quand même — ou utilisez la fiche existante.</div>`; return; }
        if (V28()) { Object.assign(o, { type: val('f_type'), code: val('f_code') || '' });
          if (isNew) { STM._dump().S.push({ id: uuid(), contrat: '', fin: '', dom: '', adr: '', cp: '', ville: '', pays: '', spec: '', ancien: null, _v28: true, ...o }); toast('Société ajoutée'); } else { Object.assign(x, o); toast('Société modifiée'); } }
        else { const old = { nom: o.nom, tva: o.tva, num_client: o.client, contact: o.contact, telephone: o.tel, email: o.email, site: o.web, delai_jours: o.delai, remarque: o.rem, actif: o.actif };
          if (isNew) { D.FOU.push({ id: nextId(D.FOU, 'F-', 4), ...old }); toast('Fournisseur ajouté'); } else { Object.assign(x._old || x, old); toast('Fournisseur modifié'); } }
        close(); rer(); }
    };
  }



  /* =====================================================================
     B3.47 · version 2 « Stock » : journal des mouvements, seuils, stock par lieu, transferts, inventaire,
     valeur du stock (prix moyen pondéré), étiquettes code-barres + QR code, vrai scan (caméra ou douchette)
     ===================================================================== */
  const ENTREES = ['Entrée achat', 'Entrée récupération', 'Retour'];
  const SORTIES = ['Sortie intervention', 'Sortie ronde', 'Sortie manuelle', 'Perte', 'Rebut'];
  const r3 = v => Math.round(v * 1000) / 1000;
  const fq = v => (+v || 0).toLocaleString('fr-BE', { maximumFractionDigits: 3 });
  const mvId = () => 'MV-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
  const OP = () => D.PAR.outillage || {};
  const setOP = o => { D.PAR.outillage = { ...OP(), ...o }; };
  const stockReady = () => D.ready && D.stock;
  const stockOn = () => stockReady() && !!OP().initStock;
  const canStk = () => lv('o_cons') >= 2;
  const canInv = () => C.isAdmin() || C.can('stock.cons.inv') || lv('o_cons') >= 3;
  const qArts = () => D.ART.filter(a => a.suivi === 'quantite' && !a.archive).sort((x, y) => x.fr.localeCompare(y.fr, 'fr'));
  const seuil = (aid, lid) => D.SEU.find(s => s.id === aid + '@' + lid);
  const meName = () => (C.getMe && C.getMe() || {}).name || '';
  function stockMap() { const M = new Map(); D.MVT.forEach(m => { const k = m.article_id + '@' + (m.lieu_id || ''); M.set(k, (M.get(k) || 0) + (+m.qte || 0)); }); M.forEach((v, k) => M.set(k, r3(v))); return M; }
  const qAt = (aid, lid) => r3(D.MVT.reduce((s, m) => m.article_id === aid && (m.lieu_id || '') === (lid || '') ? s + (+m.qte || 0) : s, 0));
  const qTot = aid => r3(D.MVT.reduce((s, m) => m.article_id === aid ? s + (+m.qte || 0) : s, 0));
  /* prix moyen pondéré : à chaque entrée avec prix, PMP = (stock × PMP + quantité × prix) ÷ (stock + quantité) ; les sorties et transferts ne le changent pas */
  function pmpAll() {
    const R = new Map();
    D.MVT.slice().sort((a, b) => String(a.at).localeCompare(String(b.at))).forEach(m => {
      let o = R.get(m.article_id); if (!o) { o = { q: 0, p: null }; R.set(m.article_id, o); }
      if (m.transfert_id) return;
      const q = +m.qte || 0;
      if (q > 0 && m.prix_htva != null) { const base = Math.max(0, o.q); o.p = base + q > 0 ? ((o.p ?? m.prix_htva) * base + q * m.prix_htva) / (base + q) : m.prix_htva; }
      o.q += q;
    });
    return R;
  }
  const pmpOf = (P, a) => { const o = P.get(a.id); return o && o.p != null ? o.p : a.prix_htva ?? null; };
  function addMvt(o) { const m = { id: mvId(), at: nowTs(), lieu_id: null, prix_htva: null, tva: null, origine: null, lien: null, transfert_id: null, par: meName(), remarque: null, ...o, qte: r3(+o.qte) }; D.MVT.push(m); return m; }

  /* ---------- reprise des consommables (une fois) ---------- */
  function lieuDefaut(create) {
    let l = D.LST.find(x => x.id === OP().lieuDefaut) || D.LST.find(x => x.actif !== false && (x.type === 'Magasin' || /magasin/i.test(x.nom)));
    if (!l && create) { l = { id: nextId(D.LST, 'LS-', 4), nom: 'Magasin central', type: 'Magasin', batiment: null, local: null, responsable_id: null, remarque: null, actif: true }; D.LST.push(l); }
    return l;
  }
  function initStock() {
    if (!D.ART.length) return toast('Faites d\'abord la reprise du catalogue (bouton dans Catalogue)');
    if (stockOn()) return toast('Le stock est déjà initialisé');
    const O = OLD(), CONS = O.CONS || [], l = lieuDefaut(true), at = nowTs(); let nm = 0, ns = 0, na = 0;
    CONS.forEach(x => {
      let a = D.ART.find(y => y.suivi === 'quantite' && (y.ancienne_ref === x.ref || (y.ref_fabricant === x.ref && y.fr === x.nom)));
      if (!a) { a = { id: nextId(D.ART, 'ART-', 6), type: 'Consommable', suivi: 'quantite', fr: x.nom, en: null, nl: null, categorie: 'Consommables', sous_categorie: null, famille: null, sous_famille: null, marque: null, modele: null, ref_fabricant: x.ref || null, fournisseur_id: null, ref_fournisseur: null, prix_htva: null, tva: 21, unite: x.u || 'pc', conditionnement: null, etal_requis: false, etal_mois: null, vca_requise: false, vca_mois: null, duree_vie_mois: null, remarque: null, archive: false, ancienne_ref: x.ref, cree: at, modif: at }; D.ART.push(a); na++; }
      if (!a.ancienne_ref) { a.ancienne_ref = x.ref; a.modif = at; }
      if (a.remarque && /^Stock repris à la version 2/.test(a.remarque)) a.remarque = null;
      if (+x.qte) { addMvt({ article_id: a.id, lieu_id: l.id, type: 'Stock initial', qte: +x.qte, prix_htva: a.prix_htva, tva: a.tva, origine: 'Neuf', lien: 'Reprise des consommables' }); nm++; }
      if (x.min || x.emp) { if (!seuil(a.id, l.id)) { D.SEU.push({ id: a.id + '@' + l.id, article_id: a.id, lieu_id: l.id, mini: +x.min || null, cible: null, emplacement: x.emp || null }); ns++; } }
    });
    setOP({ initStock: iso(TODAY), lieuDefaut: l.id });
    C.log('Outillage', `Stock initialisé : ${nm} mouvements « Stock initial », ${ns} seuils, lieu ${l.nom}`);
    toast(`Stock initialisé : ${nm} articles en stock dans « ${l.nom} »`); rer();
  }
  function initBanner() {
    if (!stockReady()) return '';
    return `<div class="card"><div class="alert w"><b>Le nouveau stock n'est pas encore initialisé.</b> ${C.isAdmin() ? `L'initialisation reprend les consommables actuels : le stock de chacun devient une ligne « Stock initial » dans le lieu « ${esc((lieuDefaut() || { nom: 'Magasin central' }).nom)} », et son seuil devient le seuil mini. L'ancien tableau des consommables reste intact.${D.ART.length ? '' : '<br><b>Faites d\'abord la reprise du catalogue</b> (onglet Catalogue).'}<div style="margin-top:10px"><button class="btn" data-o2="initStk" ${D.ART.length ? '' : 'disabled'}>Initialiser le stock</button></div>` : 'Un administrateur doit initialiser le stock. En attendant, l\'ancien tableau des consommables ci-dessous reste utilisé.'}</div></div>`;
  }

  /* ---------- liaison avec les interventions et les rondes (matériel consommé) ---------- */
  const artByRef = ref => D.ART.find(a => a.suivi === 'quantite' && (a.ancienne_ref === ref || a.id === ref));
  function consList() { const M = stockMap(); return qArts().map(a => { let q = 0, mi = 0; M.forEach((v, k) => { if (k.startsWith(a.id + '@')) q += v; }); D.SEU.forEach(s => { if (s.article_id === a.id) mi += +s.mini || 0; }); return { ref: a.ancienne_ref || a.id, nom: a.fr, qte: r3(q), u: a.unite || 'pc', min: mi }; }); }
  function take(ref, q, m = {}) {
    const a = artByRef(ref); if (!a) return null; q = +q || 1;
    const M = stockMap(), def = OP().lieuDefaut; let best = null, bq = -Infinity;
    if (def && (M.get(a.id + '@' + def) || 0) >= q) best = def;
    else M.forEach((v, k) => { if (k.startsWith(a.id + '@') && v > bq) { bq = v; best = k.slice(a.id.length + 1) || null; } });
    if (!best) best = def || (lieuDefaut() || {}).id || null;
    addMvt({ article_id: a.id, lieu_id: best, type: /^ronde/i.test(m.src || '') ? 'Sortie ronde' : m.src && m.src !== 'Manuel' ? 'Sortie intervention' : 'Sortie manuelle', qte: -q, lien: m.src || null, par: m.qui || meName() });
    return { ref, nom: a.fr, fr: a.fr, qte: qTot(a.id), u: a.unite };
  }

  /* ---------- onglet Stock ---------- */
  function tabStock() {
    if (!stockOn()) return initBanner();
    const V3 = !!(window.OUTS && OUTS.on()), canS = lv('o_cons') >= 1;
    const SV = [...(canS ? [['stock', V3 ? 'Stock en quantité' : 'Stock par lieu']] : []), ...(V3 && lv('o_cat') >= 1 ? [['mat', 'Matériel numéroté']] : []), ...(canS ? [['journal', 'Journal']] : []), ...(canInv() ? [['inv', 'Inventaire']] : []), ...(window.OUT3 && OUT3.on() ? [['besoin', 'Besoin à 8 semaines']] : [])];
    if (!SV.some(z => z[0] === st.sv) && SV.length) st.sv = SV[0][0];
    if (st.sv === 'mat') return `${V3 ? OUTS.banner() : ''}<div class="card" style="padding-bottom:8px"><div class="row" style="flex-wrap:wrap;gap:8px"><h2>Stock</h2></div><div class="tabs" style="margin-top:8px">${SV.map(([k, l]) => `<button data-o2="sv" data-k="${k}" class="${st.sv === k ? 'on' : ''}">${l}</button>`).join('')}</div><p class="mut" style="margin:8px 0 0">Tout le matériel numéroté (OT-…) avec l'endroit où il se trouve : lieu, véhicule, technicien, prêt, société, équipement.</p></div>${tabExemplaires()}`;
    const body = st.sv === 'besoin' && window.OUT3 && OUT3.on() ? OUT3.viewBesoin() : st.sv === 'journal' ? viewJournal() : st.sv === 'inv' && canInv() ? viewInv() : viewStock();
    return `<div class="card"><div class="row" style="flex-wrap:wrap;gap:8px"><h2>Stock</h2><span class="sp"></span><button class="btn sec" data-o2="scan">Scanner</button>${canStk() ? '<button class="btn sec" data-o2="mvIn">+ Entrée</button><button class="btn sec" data-o2="mvOut">− Sortie</button><button class="btn sec" data-o2="trf">Transfert</button>' : ''}</div>
      <div class="tabs" style="margin-top:8px">${SV.map(([k, l]) => `<button data-o2="sv" data-k="${k}" class="${st.sv === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>${V3 ? OUTS.banner() : ''}${body}`;
  }
  function viewStock() {
    const M = stockMap(), P = pmpAll(), q = st.sq.toLowerCase(), arts = qArts(), rows = [];
    let val = 0, bas = 0;
    arts.forEach(a => {
      const L = new Set(); M.forEach((v, k) => { if (k.startsWith(a.id + '@') && v !== 0) L.add(k.slice(a.id.length + 1)); }); D.SEU.forEach(s => { if (s.article_id === a.id) L.add(s.lieu_id); });
      if (!L.size) L.add('');
      const p = pmpOf(P, a); let tot = 0;
      L.forEach(l => { const qty = M.get(a.id + '@' + l) || 0, s = l ? seuil(a.id, l) : null; tot += qty; const low = qty < 0 || (s && s.mini != null && qty < s.mini); if (low) bas++; rows.push({ a, l, qty, s, p, low }); });
      if (p != null && tot > 0) val += tot * p;
    });
    const list = rows.filter(r => (!st.stype || (st.stype === 'Consommable' ? !['EPI', 'EPC'].includes(r.a.type) : r.a.type === st.stype)) && (!st.slieu || r.l === st.slieu) && (!st.sbas || r.low) && (!q || [r.a.id, r.a.fr, r.a.nl, r.a.ref_fabricant, r.a.ancienne_ref, r.s?.emplacement].join(' ').toLowerCase().includes(q)));
    st.lastCodes = [...new Set(list.map(r => r.a.id))];
    const n30 = D.MVT.filter(m => dleft(String(m.at).slice(0, 10)) >= -30).length;
    return `<div class="grid"><div class="kpi"><b>${arts.length}</b><span>articles suivis en quantité</span></div><div class="kpi"><b style="color:${bas ? 'var(--bad)' : 'inherit'}">${bas}</b><span>sous le seuil ou négatifs</span></div>${canPrix() ? `<div class="kpi"><b>${eur(Math.round(val * 100) / 100)}</b><span>valeur du stock HTVA (prix moyen pondéré)</span></div>` : ''}<div class="kpi"><b>${n30}</b><span>mouvements sur 30 jours</span></div></div>
      <div class="card"><div class="cg-seg o5seg" role="tablist" aria-label="Type d'article">${[['', 'Tout'], ['Consommable', 'Consommables'], ['EPI', 'EPI'], ['EPC', 'EPC']].map(([k, l]) => `<button role="tab" aria-selected="${st.stype === k}" class="${st.stype === k ? 'on' : ''}" data-o2="stype" data-k="${k}">${l} <span class="mut">${k === '' ? arts.length : arts.filter(a => k === 'Consommable' ? !['EPI', 'EPC'].includes(a.type) : a.type === k).length}</span></button>`).join('')}</div>${fBtn()}<div class="filters o2fil${st.fopen ? ' open' : ''}"><input id="o2sq" placeholder="Rechercher (article, réf., emplacement, ART-…)" value="${esc(st.sq)}"><select id="o2slieu"><option value="">Tous les lieux</option>${opt(D.LST.map(l => [l.id, l.nom]), st.slieu)}</select></div>
      <label class="row" style="min-height:44px;margin-top:6px"><input type="checkbox" id="o2sbas" ${st.sbas ? 'checked' : ''} style="width:22px;height:22px"> Seulement sous le seuil</label>
      ${selBar()}
      <table class="stack o2tbl"><thead><tr><th></th><th>Article</th><th>Lieu · emplacement</th><th>Stock</th><th>Mini / cible</th>${canPrix() ? '<th>Prix moyen · valeur</th>' : ''}<th>État</th></tr></thead><tbody>
      ${list.slice(0, st.slim).map(r => `<tr data-o2="stk" data-id="${esc(r.a.id)}" style="cursor:pointer">${ck(r.a.id)}<td class="o2t"><b>${esc(r.a.fr)}</b><div class="mut">${notreRef(r.a, r.l) ? '<b>' + esc(notreRef(r.a, r.l)) + '</b> · ' : ''}${esc(r.a.id)}${r.a.ref_fournisseur ? ' · réf. fourn. ' + esc(r.a.ref_fournisseur) : ''}${r.a.ancienne_ref ? ' · ' + esc(r.a.ancienne_ref) : ''}</div></td>
        <td>${esc(lieu(r.l)?.nom || (r.l ? r.l : '—'))}${r.s?.emplacement ? '<div class="mut">' + esc(r.s.emplacement) + '</div>' : ''}</td><td><b>${fq(r.qty)}</b> <span class="mut">${esc(r.a.unite || 'pc')}</span></td>
        <td>${r.s && (r.s.mini != null || r.s.cible != null) ? `${r.s.mini != null ? fq(r.s.mini) : '—'} / ${r.s.cible != null ? fq(r.s.cible) : '—'}` : '<span class="mut">—</span>'}</td>
        ${canPrix() ? `<td>${r.p == null ? '<span class="mut">—</span>' : eur(Math.round(r.p * 100) / 100) + '<div class="mut">' + eur(Math.round(Math.max(0, r.qty) * r.p * 100) / 100) + '</div>'}</td>` : ''}
        <td>${r.qty < 0 ? '<span class="tag s-retard">négatif</span>' : r.low ? '<span class="tag s-retard">sous le seuil</span>' : r.s?.mini != null ? '<span class="tag s-real">OK</span>' : '<span class="mut">—</span>'}</td></tr>`).join('')}</tbody></table>
      ${list.length > st.slim ? `<button class="btn sec" data-o2="smore" style="margin-top:10px">Afficher 60 de plus (${list.length - st.slim} restants)</button>` : ''}</div>`;
  }
  function stockSheet(aid) {
    const a = art(aid); if (!a) return;
    const M = stockMap(), P = pmpAll(), p = pmpOf(P, a), ed = canStk();
    const L = new Set(); M.forEach((v, k) => { if (k.startsWith(a.id + '@') && v !== 0) L.add(k.slice(a.id.length + 1)); }); D.SEU.forEach(s => { if (s.article_id === a.id) L.add(s.lieu_id); });
    const lieux = [...L], tot = qTot(a.id), cond = +a.conditionnement || 1;
    const hist = D.MVT.filter(m => m.article_id === a.id).sort((x, y) => String(y.at).localeCompare(String(x.at))).slice(0, 15);
    const cmd = lieux.map(l => { const s = l ? seuil(a.id, l) : null, qty = M.get(a.id + '@' + l) || 0; if (!s || s.cible == null || qty >= (s.mini ?? s.cible)) return ''; const need = Math.max(0, s.cible - qty), n = Math.ceil(need / cond) * cond; return `<li>${esc(lieu(l)?.nom || '')} : cible ${fq(s.cible)} − stock ${fq(qty)} = ${fq(need)}${cond > 1 ? ` → arrondi au conditionnement de ${fq(cond)} : ⌈${fq(need)} ÷ ${fq(cond)}⌉ × ${fq(cond)} = <b>${fq(n)}</b>` : ''} ${esc(a.unite || 'pc')}</li>`; }).join('');
    sheet(`<h2>${esc(a.fr)}</h2><p class="mut">${esc(a.id)}${a.ancienne_ref ? ' · ' + esc(a.ancienne_ref) : ''} · stock total <b>${fq(tot)} ${esc(a.unite || 'pc')}</b>${canPrix() && p != null ? ` · prix moyen ${eur(Math.round(p * 100) / 100)} · valeur ${eur(Math.round(Math.max(0, tot) * p * 100) / 100)}` : ''}</p>
      <table class="stack"><thead><tr><th>Lieu</th><th>Stock</th><th>Emplacement</th><th>Seuil mini</th><th>Stock cible</th></tr></thead><tbody>
      ${lieux.map(l => { const s = l ? seuil(a.id, l) : null; return `<tr><td>${esc(lieu(l)?.nom || '—')}</td><td><b>${fq(M.get(a.id + '@' + l) || 0)}</b></td>${l ? `<td><input data-sl="${esc(l)}" data-f="emplacement" value="${esc(s?.emplacement || '')}" ${ed ? '' : 'disabled'} placeholder="Rayon, bac…"></td><td><input data-sl="${esc(l)}" data-f="mini" type="number" inputmode="decimal" min="0" step="any" value="${s?.mini ?? ''}" ${ed ? '' : 'disabled'}></td><td><input data-sl="${esc(l)}" data-f="cible" type="number" inputmode="decimal" min="0" step="any" value="${s?.cible ?? ''}" ${ed ? '' : 'disabled'}></td>` : '<td colspan="3" class="mut">sans lieu</td>'}</tr>`; }).join('') || '<tr><td colspan="5" class="mut">Aucun stock pour cet article.</td></tr>'}</tbody></table>
      ${ed ? `<div class="row" style="gap:8px;margin-top:8px;flex-wrap:wrap"><select id="ss_add"><option value="">Suivre dans un autre lieu…</option>${opt(D.LST.filter(l => l.actif !== false && !lieux.includes(l.id)).map(l => [l.id, l.nom]))}</select><button class="btn sec s" data-s3="add">Ajouter</button><span class="sp"></span><button class="btn s" data-s3="seuils">Enregistrer les seuils</button></div>` : ''}
      ${(() => { if (!(window.OUT3 && OUT3.toRetire)) return ''; const R = (D.DA || []).filter(d => d.article_id === a.id && OUT3.toRetire(d) > 0); return R.length ? `<div class="alert w" style="margin-top:10px"><b>À retirer (commandé pour quelqu'un) :</b>${R.map(d => `<div class="row" style="gap:8px;margin-top:6px;flex-wrap:wrap"><span>${fq(OUT3.toRetire(d))} ${esc(a.unite || 'pc')} pour <b>${esc(d.demandeur || '?')}</b> · ${esc(d.id)}${d.lieu_id ? ' · ' + esc(lieu(d.lieu_id)?.nom || '') : ''}</span><span class="sp"></span><button class="btn s" data-s3="ret" data-id="${esc(d.id)}">🖐️ Sortir pour ${esc(d.demandeur || '?')}</button></div>`).join('')}</div>` : ''; })()}
      ${cmd ? `<h3 style="margin-top:12px">À commander</h3><ul class="mut" style="margin:4px 0 0 18px">${cmd}</ul>` : ''}
      <h3 style="margin-top:12px">Derniers mouvements</h3>${hist.length ? `<div class="list">${hist.map(m => `<div class="item" style="cursor:default"><div class="cat" style="color:${m.qte < 0 ? 'var(--bad)' : 'var(--ok)'}">${m.qte > 0 ? '+' : ''}${fq(m.qte)}</div><div><div class="t">${esc(m.type)} · ${esc(lieu(m.lieu_id)?.nom || '—')}</div><div class="mut">${fr(String(m.at).slice(0, 10))} ${String(m.at).slice(11, 16)}${m.lien ? ' · ' + esc(m.lien) : ''}${m.par ? ' · ' + esc(m.par) : ''}</div></div></div>`).join('')}</div>` : '<p class="mut">Aucun mouvement.</p>'}
      <div class="row" style="margin-top:14px;gap:8px;flex-wrap:wrap"><button class="btn sec" data-s3="x">Fermer</button><button class="btn sec" data-s3="art">Fiche article</button><button class="btn sec" data-s3="etq">Étiquette</button>${a.type === 'EPI' && window.OUTS && OUTS.on() && C.can && C.can('stock.epi.remettre') ? `<button class="btn sec" data-o6="epi" data-who="" data-aid="${esc(a.id)}">👷 Remettre à une personne</button>` : ''}<span class="sp"></span>${ed ? '<button class="btn sec" data-s3="trf">Transfert</button><button class="btn sec" data-s3="out">− Sortie</button><button class="btn" data-s3="in">+ Entrée</button>' : ''}</div>`, true);
    $('#modal').onclick = ev => { const b = ev.target.closest('[data-s3]'); if (!b) return; const k = b.dataset.s3;
      if (k === 'x') return close();
      if (k === 'ret') { const d = (D.DA || []).find(o => o.id === b.dataset.id); if (d) OUT3.retrait(d, () => stockSheet(a.id)); return; }
      if (k === 'art') { close(); return artForm(a); }
      if (k === 'etq') { close(); return labelDialog([a.id]); }
      if (k === 'in' || k === 'out') { close(); return mvtForm(k, { article_id: a.id }); }
      if (k === 'trf') { close(); return transferForm({ article_id: a.id }); }
      if (k === 'add') { const l = $('#ss_add').value; if (!l) return; if (!seuil(a.id, l)) D.SEU.push({ id: a.id + '@' + l, article_id: a.id, lieu_id: l, mini: null, cible: null, emplacement: null }); return stockSheet(a.id); }
      if (k === 'seuils') { const by = {}; document.querySelectorAll('#modal [data-sl]').forEach(i => { (by[i.dataset.sl] = by[i.dataset.sl] || {})[i.dataset.f] = i.value.trim(); });
        Object.entries(by).forEach(([l, o]) => { let s = seuil(a.id, l); const v = { mini: o.mini === '' ? null : +o.mini.replace(',', '.'), cible: o.cible === '' ? null : +o.cible.replace(',', '.'), emplacement: o.emplacement || null }; if (!s) { s = { id: a.id + '@' + l, article_id: a.id, lieu_id: l }; D.SEU.push(s); } Object.assign(s, v); });
        toast('Seuils enregistrés'); close(); return rer(); }
    };
  }

  /* ---------- entrée / sortie ---------- */
  function artPicker(id, cur) { return `<input id="${id}_q" placeholder="Filtrer la liste (nom, réf., ART-…)" style="margin-bottom:6px"><select id="${id}">${opt(qArts().map(a => [a.id, a.fr + ' · ' + (a.ancienne_ref || a.id)]), cur, true)}</select>`; }
  function bindPicker(id) { const q = $('#' + id + '_q'), s = $('#' + id); if (!q || !s) return; q.oninput = () => { const t = q.value.toLowerCase(), cur = s.value; s.innerHTML = opt(qArts().filter(a => !t || [a.id, a.fr, a.ancienne_ref, a.ref_fabricant].join(' ').toLowerCase().includes(t)).map(a => [a.id, a.fr + ' · ' + (a.ancienne_ref || a.id)]), cur, true); if (s.options.length === 2) { s.selectedIndex = 1; s.dispatchEvent(new Event('change', { bubbles: true })); } }; }
  function mvtForm(kind, preset = {}) {
    if (!canStk()) return; const isIn = kind === 'in'; const a0 = art(preset.article_id);
    const lid0 = preset.lieu_id || OP().lieuDefaut || '';
    sheet(`<h2>${isIn ? 'Entrée de stock' : 'Sortie de stock'}</h2><p class="mut">${isIn ? 'Achat, récupération ou retour : le stock du lieu augmente.' : 'Le stock du lieu diminue. Pour déplacer du matériel entre deux lieux, utilisez « Transfert ».'}</p>
      <div class="f2">${fld('m_art', 'Article *', artPicker('m_art', preset.article_id), true)}${fld('m_lieu', 'Lieu *', `<select id="m_lieu">${opt(D.LST.filter(l => l.actif !== false).map(l => [l.id, l.nom]), lid0, true)}</select>`)}
        ${fld('m_type', 'Type', `<select id="m_type">${opt(isIn ? ENTREES : SORTIES, preset.type || (isIn ? 'Entrée achat' : 'Sortie manuelle'))}</select>`)}${fld('m_q', 'Quantité *', inp('m_q', preset.qte || '', 'number'))}
        ${isIn && canPrix() ? fld('m_p', 'Prix unitaire HTVA (€)', inp('m_p', a0?.prix_htva ?? '', 'number')) + fld('m_tva', 'TVA (%)', `<select id="m_tva">${opt((L('tva').map(x => x.fr).length ? L('tva').map(x => x.fr) : ['21', '6', '0']), String(a0?.tva ?? 21))}</select>`) : ''}
        ${isIn ? fld('m_or', 'Origine', `<select id="m_or">${opt(['Neuf', 'Récupération'], 'Neuf')}</select>`) : ''}${fld('m_lien', isIn ? 'Lien (bon de commande, facture…)' : 'Lien (intervention, ronde…)', inp('m_lien', preset.lien || ''))}${fld('m_rem', 'Remarque', inp('m_rem', ''), true)}</div>
      <p class="mut" id="m_info"></p><div id="m_w"></div>
      <div class="row" style="margin-top:14px;gap:8px"><button class="btn sec" data-m3="x">Annuler</button><span class="sp"></span><button class="btn" data-m3="ok">Enregistrer</button></div>`);
    bindPicker('m_art');
    const info = () => { const a = art(val('m_art')), l = val('m_lieu'), q = numv('m_q'); if (!a) { $('#m_info').innerHTML = ''; return; }
      const cur = l ? qAt(a.id, l) : null; let t = cur == null ? '' : `Stock actuel dans ce lieu : <b>${fq(cur)} ${esc(a.unite || 'pc')}</b>${q ? ' → après : <b>' + fq(cur + (isIn ? q : -q)) + '</b>' : ''}.`;
      if (isIn && canPrix()) { const p = numv('m_p'), tv = numv('m_tva') || 0; if (q && p != null) { const h = Math.round(q * p * 100) / 100; t += ` Total : ${fq(q)} × ${num2(p)} = <b>${eur(h)} HTVA</b> ; ${num2(h)} × ${(1 + tv / 100).toLocaleString('fr-BE')} = <b>${eur(Math.round(h * (1 + tv / 100) * 100) / 100)} TVAC</b>.`; } }
      $('#m_info').innerHTML = t; };
    const M = $('#modal'); M.oninput = info; M.onchange = ev => { if (ev.target.id === 'm_art' && isIn && $('#m_p')) { const a = art(val('m_art')); if (a) { $('#m_p').value = a.prix_htva ?? ''; if ($('#m_tva')) $('#m_tva').value = String(a.tva ?? 21); } } info(); }; info();
    M.onclick = ev => { const b = ev.target.closest('[data-m3]'); if (!b) return; if (b.dataset.m3 === 'x') return close();
      const a = art(val('m_art')), l = val('m_lieu'), q = numv('m_q'), w = t => { $('#m_w').innerHTML = `<div class="alert bad">${t}</div>`; };
      if (!a) return w('Choisissez l\'article.'); if (!l) return w('Choisissez le lieu.'); if (!q || q <= 0) return w('Indiquez une quantité positive.');
      if (!isIn) { const cur = qAt(a.id, l); if (q > cur && !b.dataset.force) { b.dataset.force = '1'; return w(`Stock insuffisant dans ce lieu : ${fq(cur)} ${esc(a.unite || 'pc')} disponible(s). Cliquez encore sur Enregistrer pour sortir quand même (le stock deviendra négatif et sera à vérifier par un inventaire).`); } }
      addMvt({ article_id: a.id, lieu_id: l, type: val('m_type'), qte: isIn ? q : -q, prix_htva: isIn && canPrix() ? numv('m_p') : null, tva: isIn && canPrix() ? numv('m_tva') : null, origine: isIn ? val('m_or') : null, lien: val('m_lien'), remarque: val('m_rem') });
      if (isIn && canPrix() && numv('m_p') != null && a.prix_htva == null) { a.prix_htva = numv('m_p'); a.modif = nowTs(); }
      toast(`${isIn ? 'Entrée' : 'Sortie'} enregistrée : ${isIn ? '+' : '−'}${fq(q)} ${a.unite || 'pc'} · ${a.fr}`); close(); rer(); };
  }
  function transferForm(preset = {}) {
    if (!canStk()) return;
    sheet(`<h2>Transfert entre lieux</h2><p class="mut">Le matériel quitte un lieu et arrive dans l'autre : le stock total ne change pas (2 lignes dans le journal, −Q et +Q).</p>
      <div class="f2">${fld('t_art', 'Article *', artPicker('t_art', preset.article_id), true)}${fld('t_de', 'Depuis *', `<select id="t_de"></select>`)}${fld('t_vers', 'Vers *', `<select id="t_vers">${opt(D.LST.filter(l => l.actif !== false).map(l => [l.id, l.nom]), '', true)}</select>`)}${fld('t_q', 'Quantité *', inp('t_q', '', 'number'))}${fld('t_rem', 'Remarque', inp('t_rem', ''))}</div>
      <div id="t_w"></div><div class="row" style="margin-top:14px;gap:8px"><button class="btn sec" data-t3="x">Annuler</button><span class="sp"></span><button class="btn" data-t3="ok">Transférer</button></div>`);
    bindPicker('t_art');
    const fill = () => { const a = art(val('t_art')), M = stockMap(); const ls = a ? D.LST.filter(l => (M.get(a.id + '@' + l.id) || 0) > 0) : []; $('#t_de').innerHTML = opt(ls.map(l => [l.id, l.nom + ' (' + fq(M.get(a.id + '@' + l.id)) + ' ' + (a.unite || 'pc') + ')']), '', ls.length !== 1); };
    fill(); $('#modal').onchange = ev => { if (ev.target.id === 't_art') fill(); };
    $('#modal').onclick = ev => { const b = ev.target.closest('[data-t3]'); if (!b) return; if (b.dataset.t3 === 'x') return close();
      const a = art(val('t_art')), de = val('t_de'), vers = val('t_vers'), q = numv('t_q'), w = t => { $('#t_w').innerHTML = `<div class="alert bad">${t}</div>`; };
      if (!a) return w('Choisissez l\'article.'); if (!de) return w('Aucun stock à transférer pour cet article.'); if (!vers || vers === de) return w('Choisissez un lieu d\'arrivée différent.'); if (!q || q <= 0) return w('Indiquez une quantité positive.');
      const cur = qAt(a.id, de); if (q > cur) return w(`Seulement ${fq(cur)} ${esc(a.unite || 'pc')} dans « ${esc(lieu(de)?.nom)} ».`);
      const tid = 'TR-' + Date.now().toString(36).toUpperCase(), rem = val('t_rem');
      addMvt({ article_id: a.id, lieu_id: de, type: 'Transfert', qte: -q, transfert_id: tid, lien: 'vers ' + lieu(vers).nom, remarque: rem });
      addMvt({ article_id: a.id, lieu_id: vers, type: 'Transfert', qte: q, transfert_id: tid, lien: 'depuis ' + lieu(de).nom, remarque: rem });
      toast(`Transfert : ${fq(q)} ${a.unite || 'pc'} de ${lieu(de).nom} vers ${lieu(vers).nom}`); close(); rer(); };
  }

  /* ---------- journal ---------- */
  function jList() {
    const q = st.jq.toLowerCase(), lim = st.jp === 'all' ? null : -(+st.jp);
    return D.MVT.filter(m => { const a = art(m.article_id) || {}; return (!st.jl || m.lieu_id === st.jl) && (!st.jt || (st.jt === 'in' ? m.qte > 0 && !m.transfert_id : st.jt === 'out' ? m.qte < 0 && !m.transfert_id : m.type === st.jt)) && (lim == null || dleft(String(m.at).slice(0, 10)) >= lim)
      && (!q || [m.article_id, a.fr, a.ancienne_ref, m.lien, m.par, m.remarque].join(' ').toLowerCase().includes(q)); }).sort((x, y) => String(y.at).localeCompare(String(x.at)));
  }
  function viewJournal() {
    const list = jList(), types = [...new Set(D.MVT.map(m => m.type))].sort();
    return `<div class="card">${fBtn()}<div class="filters o2fil${st.fopen ? ' open' : ''}"><input id="o2jq" placeholder="Rechercher (article, lien, personne)" value="${esc(st.jq)}"><select id="o2jl"><option value="">Tous les lieux</option>${opt(D.LST.map(l => [l.id, l.nom]), st.jl)}</select>
      <select id="o2jt"><option value="">Tous les types</option>${opt([['in', 'Toutes les entrées'], ['out', 'Toutes les sorties'], ...types.map(t => [t, t])], st.jt)}</select><select id="o2jp">${opt([['30', '30 derniers jours'], ['90', '90 derniers jours'], ['365', '12 derniers mois'], ['all', 'Tout']], st.jp)}</select></div>
      <div class="row" style="margin-top:8px"><span class="mut">${list.length} mouvement${list.length > 1 ? 's' : ''}</span><span class="sp"></span><button class="btn sec s" data-o2="csv">Exporter (CSV)</button></div>
      <table class="stack o2tbl"><thead><tr><th>Date</th><th>Article</th><th>Lieu</th><th>Type</th><th>Quantité</th>${canPrix() ? '<th>Prix · total HTVA</th>' : ''}<th>Lien · par</th></tr></thead><tbody>
      ${list.slice(0, st.jlim).map(m => { const a = art(m.article_id) || {}; return `<tr data-o2="mv" data-id="${esc(m.id)}" style="cursor:pointer"><td>${fr(String(m.at).slice(0, 10))}<div class="mut">${String(m.at).slice(11, 16)}</div></td><td>${esc(a.fr || m.article_id)}<div class="mut">${esc(a.ancienne_ref || a.id || '')}</div></td><td>${esc(lieu(m.lieu_id)?.nom || '—')}</td><td>${esc(m.type)}</td>
        <td style="color:${m.qte < 0 ? 'var(--bad)' : 'var(--ok)'};font-weight:600">${m.qte > 0 ? '+' : ''}${fq(m.qte)} <span class="mut">${esc(a.unite || '')}</span></td>${canPrix() ? `<td>${m.prix_htva == null ? '<span class="mut">—</span>' : eur(m.prix_htva) + '<div class="mut">' + eur(Math.round(Math.abs(m.qte) * m.prix_htva * 100) / 100) + '</div>'}</td>` : ''}
        <td>${esc(m.lien || '—')}<div class="mut">${esc(m.par || '')}</div></td></tr>`; }).join('')}</tbody></table>
      ${list.length > st.jlim ? `<button class="btn sec" data-o2="jmore" style="margin-top:10px">Afficher 100 de plus (${list.length - st.jlim} restants)</button>` : ''}</div>`;
  }
  function mvSheet(m) {
    const a = art(m.article_id) || {}, pair = m.transfert_id ? D.MVT.filter(x => x.transfert_id === m.transfert_id) : [m];
    const tv = m.tva ?? a.tva ?? 0, h = m.prix_htva == null ? null : Math.round(Math.abs(m.qte) * m.prix_htva * 100) / 100;
    sheet(`<h2>${esc(m.type)} · ${m.qte > 0 ? '+' : ''}${fq(m.qte)} ${esc(a.unite || '')}</h2><p class="mut">${esc(a.fr || m.article_id)} · ${esc(lieu(m.lieu_id)?.nom || '—')} · ${fr(String(m.at).slice(0, 10))} ${String(m.at).slice(11, 16)} · ${esc(m.par || '')}</p>
      ${canPrix() && h != null ? `<p>Total : ${fq(Math.abs(m.qte))} × ${num2(m.prix_htva)} = <b>${eur(h)} HTVA</b> ; ${num2(h)} × ${(1 + tv / 100).toLocaleString('fr-BE')} = <b>${eur(Math.round(h * (1 + tv / 100) * 100) / 100)} TVAC</b></p>` : ''}
      ${m.lien ? `<p>Lien : ${esc(m.lien)}</p>` : ''}${m.origine ? `<p>Origine : ${esc(m.origine)}</p>` : ''}${m.remarque ? `<p>Remarque : ${esc(m.remarque)}</p>` : ''}
      <p class="mut">Le journal ne se modifie pas : une erreur se corrige par un mouvement inverse ou par un inventaire.${lv('o_cons') >= 3 ? ' Avec le niveau « complet », vous pouvez supprimer une ligne saisie par erreur' + (pair.length > 1 ? ' (les 2 lignes du transfert sont supprimées ensemble)' : '') + '.' : ''}</p>
      <div class="row" style="margin-top:14px;gap:8px"><button class="btn sec" data-v3="x">Fermer</button>${canStk() ? '<button class="btn sec" data-v3="inv">Mouvement inverse</button>' : ''}<span class="sp"></span>${lv('o_cons') >= 3 ? '<button class="btn sec" data-v3="del" style="color:var(--bad)">Supprimer</button>' : ''}</div>`);
    $('#modal').onclick = ev => { const b = ev.target.closest('[data-v3]'); if (!b) return; const k = b.dataset.v3;
      if (k === 'x') return close();
      if (k === 'inv') { if (!window.confirm('Créer le mouvement inverse (annule l\'effet de cette ligne) ?')) return; pair.forEach(x => addMvt({ article_id: x.article_id, lieu_id: x.lieu_id, type: x.type === 'Transfert' ? 'Transfert' : 'Correction', qte: -x.qte, prix_htva: x.qte < 0 ? null : x.prix_htva, transfert_id: x.transfert_id ? x.transfert_id + '-A' : null, lien: 'Annule ' + x.id, remarque: null })); toast('Mouvement inverse enregistré'); close(); return rer(); }
      if (k === 'del') { if (!window.confirm(`Supprimer définitivement ${pair.length > 1 ? 'les 2 lignes de ce transfert' : 'cette ligne'} du journal ?`)) return; pair.forEach(x => { const i = D.MVT.indexOf(x); if (i >= 0) D.MVT.splice(i, 1); }); C.log('Outillage', 'Ligne de stock supprimée : ' + m.id + ' · ' + (a.fr || '')); toast('Ligne supprimée'); close(); return rer(); }
    };
  }
  function exportCsv() {
    const list = jList(), q = s => '"' + String(s ?? '').replace(/"/g, '""') + '"';
    const rows = [['Date', 'Heure', 'Article', 'Code', 'Ancienne réf.', 'Lieu', 'Type', 'Quantité', 'Unité', ...(canPrix() ? ['Prix unitaire HTVA', 'TVA %', 'Total HTVA'] : []), 'Lien', 'Par', 'Remarque']];
    list.forEach(m => { const a = art(m.article_id) || {}; rows.push([fr(String(m.at).slice(0, 10)), String(m.at).slice(11, 16), a.fr, m.article_id, a.ancienne_ref, lieu(m.lieu_id)?.nom, m.type, String(m.qte).replace('.', ','), a.unite, ...(canPrix() ? [m.prix_htva == null ? '' : String(m.prix_htva).replace('.', ','), m.tva ?? '', m.prix_htva == null ? '' : String(Math.round(Math.abs(m.qte) * m.prix_htva * 100) / 100).replace('.', ',')] : []), m.lien, m.par, m.remarque]); });
    const blob = new Blob(['\ufeff' + rows.map(r => r.map(q).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const l = document.createElement('a'); l.href = URL.createObjectURL(blob); l.download = 'journal_stock_' + iso(TODAY) + '.csv'; document.body.appendChild(l); l.click(); setTimeout(() => { URL.revokeObjectURL(l.href); l.remove(); }, 3000);
  }

  /* ---------- inventaire ---------- */
  function invRows() { if (!st.invL) return []; const M = stockMap(); return qArts().filter(a => (M.get(a.id + '@' + st.invL) || 0) !== 0 || seuil(a.id, st.invL) || st.invX.includes(a.id)).map(a => ({ a, th: M.get(a.id + '@' + st.invL) || 0, s: seuil(a.id, st.invL) })); }
  function viewInv() {
    const rows = invRows(), done = rows.filter(r => st.invC[r.a.id] !== undefined && st.invC[r.a.id] !== '').length;
    return `<div class="card" id="o2inv"><h3>Inventaire d'un lieu</h3><p class="mut">Comptez ce qui est réellement présent et notez-le. Seules les lignes remplies sont prises en compte ; chaque écart devient une ligne « Correction d'inventaire » dans le journal (écart = compté − théorique).</p>
      <div class="filters"><select id="o2invL"><option value="">Choisir le lieu…</option>${opt(D.LST.filter(l => l.actif !== false).map(l => [l.id, l.nom]), st.invL)}</select><button class="btn sec" data-o2="scanInv" ${st.invL ? '' : 'disabled'}>Scanner un article</button></div>
      ${st.invL ? `<table class="stack" style="margin-top:8px"><thead><tr><th>Article</th><th>Emplacement</th><th>Théorique</th><th>Compté</th><th>Écart</th></tr></thead><tbody>
        ${rows.map(r => { const c = st.invC[r.a.id], d = c === undefined || c === '' ? null : r3(+String(c).replace(',', '.') - r.th); return `<tr><td><b>${esc(r.a.fr)}</b><div class="mut">${esc(r.a.ancienne_ref || r.a.id)}</div></td><td>${esc(r.s?.emplacement || '—')}</td><td>${fq(r.th)} <span class="mut">${esc(r.a.unite || 'pc')}</span></td>
          <td><input data-inv="${esc(r.a.id)}" type="number" inputmode="decimal" min="0" step="any" value="${esc(c ?? '')}" style="max-width:120px" ${canStk() ? '' : 'disabled'}></td><td id="ie-${esc(r.a.id)}">${d == null ? '<span class="mut">—</span>' : d === 0 ? '<span class="tag s-real">0</span>' : `<b style="color:${d < 0 ? 'var(--bad)' : 'var(--ok)'}">${d > 0 ? '+' : ''}${fq(d)}</b>`}</td></tr>`; }).join('') || '<tr><td colspan="5" class="mut">Aucun article suivi dans ce lieu : ajoutez-en ci-dessous.</td></tr>'}</tbody></table>
        <div class="row" style="gap:8px;margin-top:8px;flex-wrap:wrap"><select id="o2invAdd"><option value="">Ajouter un article trouvé dans ce lieu…</option>${opt(qArts().filter(a => !rows.some(r => r.a.id === a.id)).map(a => [a.id, a.fr + ' · ' + (a.ancienne_ref || a.id)]))}</select></div>
        <div class="f2" style="margin-top:10px">${fld('o2invM', 'Motif (repris dans le journal)', `<input id="o2invM" value="${esc(st.invM)}" placeholder="Inventaire annuel, comptage mensuel…">`, true)}</div>
        <div class="row" style="margin-top:10px"><span class="mut" id="o2invN">${done} ligne${done > 1 ? 's' : ''} comptée${done > 1 ? 's' : ''} sur ${rows.length}</span><span class="sp"></span><button class="btn sec" data-o2="invClr">Effacer les comptages</button><button class="btn" data-o2="invOk">Valider l'inventaire</button></div>` : ''}</div>`;
  }
  function invValidate() {
    const rows = invRows().filter(r => st.invC[r.a.id] !== undefined && st.invC[r.a.id] !== '');
    if (!rows.length) return toast('Aucune ligne comptée');
    const diffs = rows.map(r => ({ ...r, d: r3(+String(st.invC[r.a.id]).replace(',', '.') - r.th) })).filter(r => r.d !== 0);
    if (!window.confirm(`Valider l'inventaire de « ${lieu(st.invL).nom} » ? ${rows.length} ligne(s) comptée(s), ${diffs.length} écart(s) à corriger.`)) return;
    const lab = 'Inventaire du ' + fr(iso(TODAY)) + ' · ' + lieu(st.invL).nom;
    diffs.forEach(r => addMvt({ article_id: r.a.id, lieu_id: st.invL, type: 'Correction d\'inventaire', qte: r.d, lien: lab, remarque: st.invM || null }));
    C.log('Outillage', `${lab} : ${rows.length} lignes comptées, ${diffs.length} corrections`);
    st.invC = {}; st.invX = []; toast(`Inventaire validé : ${diffs.length} correction(s)`); rer();
  }

  /* ---------- sélection et étiquettes ---------- */
  const ck = code => `<td data-o2="ck" data-id="${esc(code)}" style="width:44px;cursor:pointer" title="Sélectionner pour les étiquettes"><input type="checkbox" tabindex="-1" ${st.sel.has(code) ? 'checked' : ''} style="width:22px;height:22px;pointer-events:none" aria-label="Sélectionner ${esc(code)}"></td>`;
  const selBar = () => `<div id="o2sel" class="row" style="gap:8px;flex-wrap:wrap;margin:8px 0">${selBarIn()}</div>`;
  const selBarIn = () => `<span class="mut">Étiquettes : <b>${st.sel.size}</b> sélectionné${st.sel.size > 1 ? 's' : ''}</span><button class="btn sec s" data-o2="selAll">Tout sélectionner (${st.lastCodes.length})</button>${st.sel.size ? '<button class="btn sec s" data-o2="selClr">Vider</button><button class="btn s" data-o2="selEtq">Imprimer les étiquettes</button>' : ''}`;
  const refreshSel = () => { const b = $('#o2sel'); if (b) b.innerHTML = selBarIn(); document.querySelectorAll('#main td[data-o2="ck"]').forEach(td => { const i = td.querySelector('input'); if (i) i.checked = st.sel.has(td.dataset.id); }); };
  const FMT = { 'a4-3x8': { l: 'Planche A4 3 × 8 (24 étiquettes de 70 × 37 mm)', w: 70, h: 37, c: 3, r: 8, mx: 0, my: 0.5 }, 'a4-4x10': { l: 'Planche A4 4 × 10 (40 étiquettes de 48,5 × 25,4 mm, petits outils)', w: 48.5, h: 25.4, c: 4, r: 10, mx: 8, my: 21.5 }, 'roll-62': { l: 'Imprimante à rouleau 62 mm (62 × 29 mm)', w: 62, h: 29, c: 1, r: 1, roll: true } };
  const qrUrl = code => location.origin + location.pathname.replace(/index\.html$/, '') + '?o=' + encodeURIComponent(code);
  function labelInfo(code) {
    if (/^OT-/.test(code)) { const e = D.EXE.find(x => x.id === code); if (!e) return null; const a = art(e.article_id) || {}; return { code, t: a.fr || '', s: [a.marque, a.modele, e.num_serie ? 'n° ' + e.num_serie : ''].filter(Boolean).join(' · '), l: lieu(e.lieu_id)?.nom || '' }; }
    if (/^ART-/.test(code)) { const a = art(code); if (!a) return null; const s = D.SEU.find(x => x.article_id === code && x.emplacement); return { code, t: a.fr, s: [a.marque, a.modele, a.ref_fabricant].filter(Boolean).join(' · ') || (a.ancienne_ref || ''), l: s ? (lieu(s.lieu_id)?.nom || '') + ' · ' + s.emplacement : (a.unite ? 'Unité : ' + a.unite : '') }; }
    if (/^LS-/.test(code)) { const l = lieu(code); if (!l) return null; return { code, t: l.nom, s: [l.type, l.batiment, l.local].filter(Boolean).join(' · '), l: 'Lieu de stockage' }; }
    return null;
  }
  function labelDialog(codes) {
    codes = [...new Set(codes)].filter(c => labelInfo(c)); if (!codes.length) return toast('Rien à imprimer');
    const fmt0 = FMT[OP().fmt] ? OP().fmt : 'a4-3x8', cop = {}; codes.forEach(c => { cop[c] = 1; });
    sheet(`<h2>Étiquettes</h2><p class="mut">Chaque étiquette porte un QR code (lien vers la fiche dans la Mini GMAO), un code-barres Code 128 (pour une douchette), le code en clair et la description. Imprimez à l'échelle 100 % (« Taille réelle »).</p>
      <div class="f2">${fld('l_fmt', 'Format', `<select id="l_fmt">${opt(Object.entries(FMT).map(([k, f]) => [k, f.l]), fmt0)}</select>`, true)}${fld('l_st', 'Commencer à l\'étiquette n°', inp('l_st', 1, 'number', 'min="1"'))}${fld('l_all', 'Nombre par article (pour tous)', inp('l_all', 1, 'number', 'min="1" max="50"'))}
        ${fld('l_logo', 'Ligne d\'en-tête', `<select id="l_logo">${opt([['1', OP().logoTxt || 'CHU Brugmann – Régie technique'], ['0', 'Aucune']], OP().logo === false ? '0' : '1')}</select>`)}</div>
      <div class="list" style="max-height:38vh;overflow:auto;margin-top:8px">${codes.map(c => { const i = labelInfo(c); return `<div class="item" style="cursor:default"><div style="flex:1"><div class="t">${esc(c)} · ${esc(i.t)}</div><div class="mut">${esc([i.s, i.l].filter(Boolean).join(' · '))}</div></div><input data-cop="${esc(c)}" type="number" inputmode="numeric" min="0" max="50" value="1" style="width:70px" aria-label="Nombre d'étiquettes ${esc(c)}"></div>`; }).join('')}</div>
      <p id="l_calc" style="margin-top:8px"></p><div id="l_w"></div>
      <div class="row" style="margin-top:14px;gap:8px"><button class="btn sec" data-l3="x">Annuler</button><span class="sp"></span><button class="btn" data-l3="ok">Créer le PDF</button></div>`, true);
    const calc = () => { document.querySelectorAll('#modal [data-cop]').forEach(i => { cop[i.dataset.cop] = Math.max(0, Math.min(50, parseInt(i.value) || 0)); });
      const f = FMT[val('l_fmt')], n = Object.values(cop).reduce((s, v) => s + v, 0), per = f.c * f.r, s0 = f.roll ? 1 : Math.max(1, Math.min(per, parseInt(val('l_st')) || 1));
      if ($('#l_st')) $('#l_st').disabled = !!f.roll;
      $('#l_calc').innerHTML = f.roll ? `<b>${n}</b> étiquette${n > 1 ? 's' : ''} sur le rouleau.` : `<b>${n}</b> étiquette${n > 1 ? 's' : ''} · feuilles à prévoir : ⌈(${n} + ${s0} − 1) ÷ ${per}⌉ = ⌈${n + s0 - 1} ÷ ${per}⌉ = <b>${Math.ceil((n + s0 - 1) / per)}</b>`;
      return { f, n, s0 }; };
    const M = $('#modal'); M.oninput = ev => { if (ev.target.id === 'l_all') document.querySelectorAll('#modal [data-cop]').forEach(i => { i.value = ev.target.value; }); calc(); }; M.onchange = calc; calc();
    M.onclick = async ev => { const b = ev.target.closest('[data-l3]'); if (!b) return; if (b.dataset.l3 === 'x') return close();
      const { f, n, s0 } = calc(); if (!n) return void ($('#l_w').innerHTML = '<div class="alert bad">Aucune étiquette à imprimer.</div>');
      if (canReg() && (OP().fmt !== val('l_fmt') || (OP().logo !== false) !== (val('l_logo') === '1'))) setOP({ fmt: val('l_fmt'), logo: val('l_logo') === '1' });
      const items = []; codes.forEach(c => { for (let k = 0; k < cop[c]; k++) items.push(labelInfo(c)); });
      b.disabled = true; b.textContent = 'Création…';
      let blob; try { blob = buildLabels(items, f, s0, val('l_logo') === '1' ? (OP().logoTxt || 'CHU Brugmann – Régie technique') : ''); } catch (e) { console.error(e); b.disabled = false; b.textContent = 'Créer le PDF'; return void ($('#l_w').innerHTML = '<div class="alert bad">Erreur pendant la création du PDF.</div>'); }
      const name = `Etiquettes_${items.length}_${iso(TODAY)}.pdf`, msg = t => { const w = $('#l_w'); if (w) w.innerHTML = t; };
      if (window.PLN && PLN.saveBlob) await PLN.saveBlob(name, blob, msg); else { const l = document.createElement('a'); l.href = URL.createObjectURL(blob); l.download = name; document.body.appendChild(l); l.click(); }
      b.disabled = false; b.textContent = 'Créer le PDF'; };
  }
  /* Code 128 (B, et C pour la fin numérique) : largeurs barre / espace de chaque symbole */
  const C128 = '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112'.split(' ');
  function code128(s) {
    const m = /\d+$/.exec(s); let tail = m ? m[0] : ''; if (tail.length % 2) tail = tail.slice(1); if (tail.length < 4) tail = '';
    const head = s.slice(0, s.length - tail.length), v = [];
    if (!head) { v.push(105); } else { v.push(104); for (const ch of head) v.push(ch.charCodeAt(0) - 32); if (tail) v.push(99); }
    for (let i = 0; i < tail.length; i += 2) v.push(+tail.substr(i, 2));
    let sum = v[0]; for (let i = 1; i < v.length; i++) sum += v[i] * i; v.push(sum % 103, 106);
    return v.map(x => C128[x]).join('');
  }
  function drawBars(doc, s, x, y, w, h) { doc.setFillColor(0, 0, 0); const pat = code128(s), tot = [...pat].reduce((t, c) => t + +c, 0) + 20, u = w / tot; let cx = x + 10 * u; [...pat].forEach((c, i) => { const ww = +c * u; if (i % 2 === 0) doc.rect(cx, y, ww, h, 'F'); cx += ww; }); }
  function drawQr(doc, txt, x, y, size, ecl) { doc.setFillColor(0, 0, 0); const q = qrcode(0, ecl); q.addData(txt); q.make(); const n = q.getModuleCount(), u = size / (n + 2); for (let r = 0; r < n; r++) { let c = 0; while (c < n) { if (q.isDark(r, c)) { let e = c; while (e + 1 < n && q.isDark(r, e + 1)) e++; doc.rect(x + (c + 1) * u, y + (r + 1) * u, (e - c + 1) * u + 0.01, u + 0.01, 'F'); c = e + 1; } else c++; } } }
  function buildLabels(items, f, s0, logo) {
    if (!window.jspdf || !window.qrcode) throw new Error('lib');
    const { jsPDF } = window.jspdf;
    const doc = f.roll ? new jsPDF({ unit: 'mm', format: [f.w, f.h], orientation: 'landscape' }) : new jsPDF({ unit: 'mm', format: 'a4' });
    const per = f.c * f.r, small = f.h < 28 && !f.roll;
    doc.setTextColor(20, 20, 20); doc.setFillColor(0, 0, 0);
    items.forEach((it, k) => {
      let x, y; if (f.roll) { if (k) doc.addPage([f.w, f.h], 'landscape'); x = 0; y = 0; } else { const pos = k + s0 - 1, pg = Math.floor(pos / per), ix = pos % per; if (k && ix === 0) doc.addPage(); x = f.mx + (ix % f.c) * f.w; y = f.my + Math.floor(ix / f.c) * f.h; }
      const pad = small ? 1.5 : 2;
      if (small) {
        const qs = 13.5; drawQr(doc, qrUrl(it.code), x + pad, y + pad, qs, 'L');
        const tx = x + pad + qs + 1.2, tw = f.w - (tx - x) - pad;
        doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.text(it.code, tx, y + pad + 3);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(6); doc.text(doc.splitTextToSize(it.t, tw).slice(0, 2), tx, y + pad + 5.8);
        if (it.l) { doc.setFontSize(5.2); doc.setTextColor(90, 90, 90); doc.text(doc.splitTextToSize(it.l, tw)[0], tx, y + pad + 11.6); doc.setTextColor(20, 20, 20); }
        drawBars(doc, it.code, x + pad, y + f.h - pad - 7.2, f.w - 2 * pad, 7.2);
      } else {
        const qs = f.h - 2 * pad; drawQr(doc, qrUrl(it.code), x + pad, y + pad, qs, 'M');
        const tx = x + pad + qs + 1.5, tw = f.w - (tx - x) - pad; let ty = y + pad + 2.2;
        if (logo) { let lw = 0; const im = window.OUTV && OUTV.LOGO.img(); if (im) { try { const p = doc.getImageProperties(im), h = 3, w = Math.min(tw * 0.45, h * p.width / p.height); doc.addImage(im, p.fileType || 'PNG', tx, ty - 2.4, w, w * p.height / p.width); lw = w + 1; } catch (e) { lw = 0; } } doc.setFont('helvetica', 'normal'); doc.setFontSize(5.2); doc.setTextColor(90, 90, 90); doc.text(doc.splitTextToSize(logo, tw - lw)[0], tx + lw, ty); doc.setTextColor(20, 20, 20); ty += 3.4; }
        doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text(it.code, tx, ty + 1); ty += 4.2;
        doc.setFont('helvetica', 'normal'); doc.setFontSize(7); const tl = doc.splitTextToSize(it.t, tw).slice(0, 2); doc.text(tl, tx, ty); ty += tl.length * 2.9;
        doc.setFontSize(5.8); doc.setTextColor(90, 90, 90); [it.s, it.l].filter(Boolean).slice(0, f.h < 32 ? 1 : 2).forEach(t => { doc.text(doc.splitTextToSize(t, tw)[0], tx, ty); ty += 2.4; }); doc.setTextColor(20, 20, 20);
        const bh = f.h < 32 ? 6 : 7.5; drawBars(doc, it.code, tx - 1, y + f.h - pad - bh, tw + 1, bh);
      }
    });
    return doc.output('blob');
  }

  /* ---------- scan : caméra (QR et code-barres) ou douchette ---------- */
  const parseCode = s => { s = String(s || '').trim(); try { if (/^https?:/i.test(s)) { const u = new URL(s); s = u.searchParams.get('o') || s; } } catch (e) { /* texte brut */ } const m = /(OT|ART|LS)-\d+/i.exec(s); return m ? m[0].toUpperCase() : null; };
  let scanStop = null;
  function loadJsQR() { return window.jsQR ? Promise.resolve() : new Promise((ok, ko) => { const s = document.createElement('script'); const me = document.querySelector('script[src*="outil2.js"]'); s.src = 'jsqr.js' + (me && me.src.includes('?') ? me.src.slice(me.src.indexOf('?')) : ''); s.onload = ok; s.onerror = ko; document.head.appendChild(s); }); }
  function scan(cb, title) {
    if (scanStop) scanStop();
    const ov = document.createElement('div'); ov.id = 'scanov';
    ov.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.92);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px;gap:12px;color:#fff';
    ov.innerHTML = `<div style="font-weight:600;font-size:17px">${esc(title || 'Scanner une étiquette')}</div><div style="position:relative;width:min(92vw,420px);aspect-ratio:1;background:#111;border-radius:16px;overflow:hidden"><video playsinline muted autoplay style="width:100%;height:100%;object-fit:cover"></video><div style="position:absolute;inset:18%;border:3px solid #4ade80;border-radius:12px;box-shadow:0 0 0 999px rgba(0,0,0,.25)"></div></div>
      <div id="scanmsg" style="font-size:14px;opacity:.85;text-align:center;max-width:420px">Visez le QR code ou le code-barres.</div>
      <div style="display:flex;gap:8px;width:min(92vw,420px)"><input id="scanin" placeholder="ou tapez le code (OT-…, ART-…, LS-…)" autocomplete="off" autocapitalize="characters" style="flex:1;min-height:44px;border-radius:10px;border:0;padding:0 12px;font-size:16px"><button class="btn" id="scanok">OK</button></div>
      <button class="btn sec" id="scanx" style="min-width:160px">Fermer</button>`;
    document.body.appendChild(ov);
    const video = ov.querySelector('video'), msg = t => { const m = ov.querySelector('#scanmsg'); if (m) m.textContent = t; };
    let stream = null, timer = null, done = false;
    const stop = () => { done = true; clearTimeout(timer); if (stream) stream.getTracks().forEach(t => t.stop()); ov.remove(); scanStop = null; };
    scanStop = stop;
    const hit = raw => { if (done) return; const c = parseCode(raw); if (!c) { msg('Code lu mais non reconnu : ' + String(raw).slice(0, 40)); return; } if (navigator.vibrate) navigator.vibrate(60); stop(); cb(c); };
    ov.querySelector('#scanx').onclick = stop;
    ov.querySelector('#scanok').onclick = () => { const v = ov.querySelector('#scanin').value; parseCode(v) ? hit(v) : msg('Code non reconnu'); };
    ov.querySelector('#scanin').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); ov.querySelector('#scanok').click(); } };
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { msg('Caméra non disponible sur cet appareil : tapez le code ou utilisez une douchette.'); ov.querySelector('#scanin').focus(); return; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false }).then(async s => {
      if (done) { s.getTracks().forEach(t => t.stop()); return; }
      stream = s; video.srcObject = s; try { await video.play(); } catch (e) { /* lecture auto */ }
      let det = null; try { if ('BarcodeDetector' in window) { const f = await window.BarcodeDetector.getSupportedFormats(); det = new window.BarcodeDetector({ formats: ['qr_code', 'code_128'].filter(x => f.includes(x)) }); } } catch (e) { det = null; }
      if (!det) { try { await loadJsQR(); } catch (e) { msg('Lecteur QR indisponible : tapez le code.'); return; } }
      const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
      const tick = async () => { if (done) return;
        try { if (video.readyState >= 2) {
          if (det) { const r = await det.detect(video); if (r && r.length) return hit(r[0].rawValue); }
          else { const w = 640, h = Math.round(video.videoHeight / video.videoWidth * w) || 480; cv.width = w; cv.height = h; cx.drawImage(video, 0, 0, w, h); const r = window.jsQR(cx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' }); if (r && r.data) return hit(r.data); }
        } } catch (e) { /* image suivante */ }
        timer = setTimeout(tick, 220); };
      tick();
    }).catch(e => { msg(e && e.name === 'NotAllowedError' ? 'Accès à la caméra refusé : autorisez-le dans les réglages du navigateur, ou tapez le code.' : 'Caméra indisponible : tapez le code ou utilisez une douchette.'); ov.querySelector('#scanin').focus(); });
  }
  /* douchette (lecteur USB / Bluetooth) : elle tape le code très vite puis Entrée */
  let kb = '', kbT = 0;
  function onKey(e) {
    if (!D.ready || document.getElementById('scanov')) return;
    const t = e.target, tag = (t && t.tagName) || ''; if (/INPUT|TEXTAREA|SELECT/.test(tag) || (t && t.isContentEditable)) return;
    const now = Date.now(); if (now - kbT > 80) kb = ''; kbT = now;
    if (e.key === 'Enter') { const c = parseCode(kb); kb = ''; if (c && c.length >= 6) { e.preventDefault(); openCode(c); } return; }
    if (e.key && e.key.length === 1) kb += e.key;
  }
  function refOf(code) { code = parseCode(code); if (!code) return null; if (/^OT-/.test(code)) { const e = D.EXE.find(x => x.id === code); const a = e && art(e.article_id); return a ? a.ancienne_ref || a.id : null; } if (/^ART-/.test(code)) { const a = art(code); return a ? a.ancienne_ref || a.id : null; } return null; }
  function openCode(code) {
    code = parseCode(code); if (!code) return toast('Code non reconnu');
    const goT = name => { if (C.goStock) C.goStock(); if (window.OUT && OUT.goTab) OUT.goTab(name); };
    if (/^OT-/.test(code)) { const e = D.EXE.find(x => x.id === code); if (!e) return toast('Matériel inconnu : ' + code); goT('Matériel'); return exeForm(e); }
    if (/^ART-/.test(code)) { const a = art(code); if (!a) return toast('Article inconnu : ' + code); if (a.suivi === 'quantite' && stockOn()) { goT('Stock'); return stockSheet(a.id); } goT('Catalogue'); return artForm(a); }
    if (/^LS-/.test(code)) { const l = lieu(code); if (!l) return toast('Lieu inconnu : ' + code); if (stockOn()) { st.slieu = l.id; st.sv = 'stock'; goT('Stock'); } else { st.elieu = l.id; goT('Matériel'); } return toast('Lieu : ' + l.nom); }
  }

  /* ---------- réglages : étiquettes et stock ---------- */
  function regEtq(part) {
    const ed = canReg(), o = OP();
    return `${part === 'stock' ? '' : `<div class="card"><h3>Étiquettes</h3><div class="f2">${fld('rg_fmt', 'Format par défaut', `<select id="rg_fmt" ${ed ? '' : 'disabled'}>${opt(Object.entries(FMT).map(([k, f]) => [k, f.l]), FMT[o.fmt] ? o.fmt : 'a4-3x8')}</select>`, true)}
      ${fld('rg_logo', 'Ligne d\'en-tête', `<select id="rg_logo" ${ed ? '' : 'disabled'}>${opt([['1', 'Oui'], ['0', 'Non']], o.logo === false ? '0' : '1')}</select>`)}${fld('rg_logot', 'Texte de l\'en-tête', `<input id="rg_logot" value="${esc(o.logoTxt || 'CHU Brugmann – Régie technique')}" ${ed ? '' : 'disabled'}>`)}</div>
      <p class="mut">Le QR code contient le lien ${esc(qrUrl('OT-000123'))} : scanné avec l'appareil photo d'un téléphone, il ouvre la fiche (connexion demandée si besoin). Le code-barres contient seulement le code.</p></div>`}
      ${stockReady() && part === 'stock' ? `<div class="card"><h3>Stock</h3><div class="f2">${fld('rg_lieu', 'Lieu par défaut (sorties depuis une intervention ou une ronde)', `<select id="rg_lieu" ${ed ? '' : 'disabled'}>${opt(D.LST.filter(l => l.actif !== false).map(l => [l.id, l.nom]), o.lieuDefaut, true)}</select>`, true)}</div>
      <p class="mut">${o.initStock ? 'Stock initialisé le ' + fr(o.initStock) + '.' : 'Stock pas encore initialisé (onglet Stock).'} Si le lieu par défaut n'a pas assez de stock, la sortie se fait dans le lieu qui en a le plus.</p></div>` : ''}
      ${ed ? '<div class="row"><span class="sp"></span><button class="btn" data-o2="regEtqOk">Enregistrer</button></div>' : ''}`;
  }

  const fBtn = () => `<button class="btn sec s o2fbtn" data-o2="ftog" aria-expanded="${st.fopen ? 'true' : 'false'}">${st.fopen ? 'Masquer les filtres' : 'Filtres et recherche'}</button>`;
  /* accès interne pour outil3.js */
  function _x() { return { can: k => !!(C.can && C.can(k)), isAdmin: () => !!(C.isAdmin && C.isAdmin()), D, st, sheet, close, opt, fld, inp, val, numv, art, lieu, fou, exOf, addMvt, qTot, qAt, stockMap, pmpAll, pmpOf, seuil, qArts, nextId, nowTs, eur, num2, tvac, fq, r3, dleft, addMonths, nextEtal, nextVca, holder, canPrix, canEdit, canStk, canReg, exeForm, artForm, stockSheet, mvtForm, labelDialog, scan, mirror, rer, meName, OP, setOP, stockOn, lv, V28, SOC, isFou, socId, afou, setAfou, fouOpts, TECHS, refsCfg, techRoot, nextNumero, notreRef, metCode, lieuCode, slug3, geoOpts, L, invRows, FMT, labelInfo }; }
  /* ---------- bannières ---------- */
  function notReady() { return `<div class="card"><div class="alert w"><b>Nouveau catalogue pas encore installé.</b> Exécutez le script SQL « 25_outillage_socle.sql » dans Supabase (SQL Editor), puis rechargez l'application.</div></div>`; }
  function migBanner() {
    if (!D.ready || D.ART.length) return '';
    const O = OLD(); const n = (O.CAT || []).length;
    return `<div class="card"><div class="alert w"><b>Le nouveau catalogue est vide.</b> ${C.isAdmin() ? `Reprenez les données de l'ancien outillage : ${n} outils du catalogue, les outils communs, les attributions actives (un matériel numéroté par outil attribué), les EPC et les consommables. Rien n'est supprimé dans l'ancien outillage.<div style="margin-top:10px"><button class="btn" data-o2="mig">Reprendre les données de l'ancien outillage</button></div>` : 'Un administrateur doit faire la reprise des données de l\'ancien outillage.'}</div></div>`;
  }

  /* ---------- événements ---------- */
  function bind() {
    if (window.OUTR && st.reg === 'anneaux') OUTR.bind();
    if (window.OUTX && ['excel', 'refs', 'qualite'].includes(st.reg)) OUTX.bind();
    const on = (id, fn, ev = 'onchange') => { const e = $('#' + id); if (e) e[ev] = () => { fn(e); rer(); }; };
    on('o2q', e => { st.q = e.value; st.lim = 60; }); on('o2type', e => st.type = e.value); on('o2cat', e => st.cat = e.value); on('o2fam', e => st.fam = e.value); on('o2suivi', e => st.suivi = e.value); on('o2anom', e => st.anom = e.checked); on('o2arch', e => st.arch = e.checked);
    on('o2sq', e => { st.sq = e.value; st.slim = 60; }); on('o2slieu', e => st.slieu = e.value); on('o2sbas', e => st.sbas = e.checked);
    on('o2jq', e => { st.jq = e.value; st.jlim = 100; }); on('o2jl', e => st.jl = e.value); on('o2jt', e => st.jt = e.value); on('o2jp', e => st.jp = e.value);
    on('o2invL', e => { st.invL = e.value; st.invC = {}; st.invX = []; }); on('o2invAdd', e => { if (e.value) st.invX.push(e.value); });
    const iv = $('#o2inv'); if (iv) iv.oninput = ev => { const t = ev.target; if (t.id === 'o2invM') { st.invM = t.value; return; } if (t.dataset.inv === undefined) return; st.invC[t.dataset.inv] = t.value;
      const r = invRows().find(x => x.a.id === t.dataset.inv), c = $('#ie-' + t.dataset.inv); if (r && c) { const d = t.value === '' ? null : r3(+t.value.replace(',', '.') - r.th); c.innerHTML = d == null ? '<span class="mut">—</span>' : d === 0 ? '<span class="tag s-real">0</span>' : `<b style="color:${d < 0 ? 'var(--bad)' : 'var(--ok)'}">${d > 0 ? '+' : ''}${fq(d)}</b>`; }
      const n = invRows().filter(x => st.invC[x.a.id] !== undefined && st.invC[x.a.id] !== '').length, nn = $('#o2invN'); if (nn) nn.textContent = n + ' ligne' + (n > 1 ? 's' : '') + ' comptée' + (n > 1 ? 's' : '') + ' sur ' + invRows().length; };
    on('o2eq', e => { st.eq = e.value; st.elim = 60; });
    on('o2socq', e => { st.socq = e.value; }); on('o2soct', e => { st.soct = e.value; }); on('o2elieu', e => st.elieu = e.value); on('o2eusage', e => st.eusage = e.value); on('o2eemp', e => st.eemp = e.value); on('o2eetat', e => st.eetat = e.value);
  }
  function click(b) {
    const k = b.dataset.o2, id = b.dataset.id;
    if (/^o4/.test(k) && window.OUTR && OUTR.click(k, b)) return;
    const A = {
      artNew: () => artForm(null), art: () => artForm(art(id)), more: () => { st.lim += 60; rer(); },
      exeNew: () => exeForm(null), exe: () => exeForm(D.EXE.find(e => e.id === id)), emore: () => { st.elim += 60; rer(); },
      reg: () => { st.reg = b.dataset.k; if (b.dataset.go && window.OUT && OUT.goTab) { OUT.goTab('Réglages'); } rer(); }, lNew: () => listForm(null, b.dataset.t, b.dataset.p), lEdit: () => listForm(D.LIS.find(x => x.id === id)),
      lsNew: () => lieuForm(null), lsEdit: () => lieuForm(D.LST.find(x => x.id === id)), fNew: () => fouForm(null), fEdit: () => { const o = V28() ? STM._dump().S.find(x => x.id === id) : SOC().find(x => x.id === id); if (o) fouForm(o); },
      ftog: () => { st.fopen = !st.fopen; rer(); },
      ck: () => { st.sel.has(id) ? st.sel.delete(id) : st.sel.add(id); refreshSel(); },
      selAll: () => { st.lastCodes.forEach(c => st.sel.add(c)); refreshSel(); }, selClr: () => { st.sel.clear(); refreshSel(); }, selEtq: () => labelDialog([...st.sel]),
      scan: () => scan(openCode), initStk: () => { if (window.confirm('Initialiser le stock à partir des consommables actuels ?')) initStock(); },
      sv: () => { st.sv = b.dataset.k; rer(); }, stype: () => { st.stype = b.dataset.k; st.slim = 60; rer(); }, smore: () => { st.slim += 60; rer(); }, jmore: () => { st.jlim += 100; rer(); }, stk: () => stockSheet(id), mv: () => { const m = D.MVT.find(x => x.id === id); if (m) mvSheet(m); }, csv: exportCsv,
      mvIn: () => mvtForm('in', st.slieu ? { lieu_id: st.slieu } : {}), mvOut: () => mvtForm('out', st.slieu ? { lieu_id: st.slieu } : {}), trf: () => transferForm({}),
      invOk: invValidate, invClr: () => { st.invC = {}; rer(); },
      scanInv: () => scan(c => { const a = /^ART-/.test(c) ? art(c) : null; if (!a || a.suivi !== 'quantite') return toast('Ce code n\'est pas un article suivi en quantité : ' + c); if (!invRows().some(r => r.a.id === a.id)) st.invX.push(a.id); rer(); setTimeout(() => { const i = document.querySelector(`[data-inv="${a.id}"]`); if (i) { i.focus(); i.scrollIntoView({ block: 'center' }); } }, 50); }, 'Scanner un article du lieu'),
      regEtqOk: () => { if (!canReg()) return; setOP({ ...($('#rg_fmt') ? { fmt: val('rg_fmt'), logo: val('rg_logo') === '1', logoTxt: val('rg_logot') || null } : {}), ...($('#rg_lieu') ? { lieuDefaut: val('rg_lieu') } : {}) }); toast('Réglages enregistrés'); rer(); },
      mig: () => { if (window.confirm('Reprendre les données de l\'ancien outillage dans le nouveau catalogue ? Rien n\'est supprimé dans l\'ancien outillage.')) migrate(); }
    };
    A[k] && A[k]();
  }
  const anomCount = () => D.ready ? D.ART.filter(a => !a.archive && isAnom(a)).length : 0;

  return { _x, stockReady, stockOn, tabStock, initBanner, consList, take, scan, openCode, refOf, labelDialog, _code128: code128, _build: buildLabels,
    init, ready, tabCatalogue, tabExemplaires, tabReglages, bind, click, artForm, exeForm, anomCount, mirror, setAnom: v => { st.anom = v; },
    _dump: () => D, _st: st, _migrate: migrate };
})();
