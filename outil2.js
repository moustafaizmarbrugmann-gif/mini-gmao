/* Mini GMAO · Outillage version 1 « socle » (B3.46)
   Catalogue (articles), exemplaires (chaque outil physique), réglages (listes, lieux de stockage, fournisseurs).
   Les objets gardent les noms des colonnes de la base (out_articles, out_exemplaires…).
   Tant que les autres écrans de l'outillage (par technicien, communs, emprunts, EPI) n'ont pas migré,
   chaque article « à l'unité » est recopié dans l'ancien catalogue (table outils) pour qu'ils continuent de fonctionner. */
window.OUT2 = (() => {
  let C, $, esc, fr, iso, TODAY, toast;
  let D = { ready: false, LIS: [], LST: [], FOU: [], ART: [], EXE: [] };
  const st = { q: '', type: '', cat: '', fam: '', suivi: '', arch: false, anom: false, lim: 60, eq: '', elieu: '', eusage: '', eetat: '', eart: '', elim: 60, reg: 'listes' };
  const TYPES = ['Outil', 'Appareil de mesure', 'EPI', 'EPC', 'Consommable', 'Pièce de rechange'];
  const USAGES = ['Individuel', 'Commun'];
  const LTYPES = [['categorie', 'Catégories', 'sous_categorie', 'Sous-catégories'], ['famille', 'Familles métier', 'sous_famille', 'Sous-familles'], ['etat', 'États du matériel'], ['unite', 'Unités'], ['tva', 'Taux de TVA (%)'], ['motif', 'Motifs de sortie']];
  const LTYPES_LIEU = ['Magasin', 'Atelier', 'Camionnette', 'Armoire', 'Local technique'];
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
  const fou = id => D.FOU.find(f => f.id === id);
  const exOf = id => D.EXE.filter(e => e.article_id === id);
  const addMonths = (d, m) => { if (!d || !m) return null; const x = new Date(d + 'T00:00'); x.setMonth(x.getMonth() + +m); return iso(x); };
  const dleft = d => Math.round((new Date(d + 'T00:00') - TODAY) / 864e5);
  const due = (d, lab) => { if (!d) return '<span class="mut">—</span>'; const n = dleft(d); return n < 0 ? `<span class="tag s-retard">${lab} dépassé · ${fr(d)}</span>` : n <= 30 ? `<span class="tag s-att">${lab} le ${fr(d)}</span>` : `<span class="mut">${lab} ${fr(d)}</span>`; };
  const nextEtal = e => { const a = art(e.article_id); return a && a.etal_requis ? addMonths(e.dernier_etal, a.etal_mois || 12) : null; };
  const nextVca = e => { const a = art(e.article_id); return a && a.vca_requise ? addMonths(e.dernier_vca, a.vca_mois || 12) : null; };
  const OLD = () => window.OUT ? OUT._dump() : { CAT: [], AFF: [] };
  const holder = e => { if (!e.ancienne_affectation) return null; const a = OLD().AFF.find(x => x.id === e.ancienne_affectation); return a && a.st === 'Actif' ? a.tech : null; };
  const rer = () => { if (window.OUT) OUT.render(); };

  function init(ctx, X) {
    C = ctx; ({ $, esc, fr, iso, TODAY, toast } = ctx);
    if (X && X.ready) D = { ready: true, LIS: X.LIS || [], LST: X.LST || [], FOU: X.FOU || [], ART: X.ART || [], EXE: X.EXE || [] };
    else D = { ready: false, LIS: [], LST: [], FOU: [], ART: [], EXE: [] };
  }
  const ready = () => D.ready;

  /* ---------- miroir vers l'ancien catalogue (tant que les autres écrans n'ont pas migré) ---------- */
  function mirror(a) {
    if (!window.OUT || !OUT.catPut || a.suivi !== 'unite') return;
    const ex = exOf(a.id), com = ex.find(e => e.usage === 'Commun' && !e.date_sortie);
    const ne = com ? nextEtal(com) : null;
    OUT.catPut({ ref: a.ancienne_ref || a.id, fr: a.fr, nl: a.nl || null, fam: a.famille || null, cat: a.categorie || null, scat: a.sous_categorie || null, marque: a.marque || null, mod: a.modele || null,
      etalReq: a.etal_requis ? 'Oui' : 'Non', arch: !!a.archive, ...(com ? { type: 'Outil commun empruntable', aff: 'Commun', etat: com.etat, etal: ne || null } : {}) });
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
    C.log('Outillage', `Reprise vers le nouveau catalogue : ${n.art} articles, ${n.exe} exemplaires, ${n.lieu} lieux, ${n.lis} valeurs de listes`);
    toast(`Reprise faite : ${n.art} articles, ${n.exe} exemplaires`); rer();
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
    sheet(`<h2>${isNew ? 'Nouvel article au catalogue' : esc(v.fr)}</h2><p class="mut">${isNew ? 'Le catalogue décrit ce qui existe ; les outils physiques (avec leur n° d\'étiquette) sont les exemplaires.' : esc(v.id) + (v.ancienne_ref ? ' · ancienne réf. ' + esc(v.ancienne_ref) : '') + ' · ' + ex.length + ' exemplaire' + (ex.length > 1 ? 's' : '')}</p>
      <fieldset ${ro ? 'disabled' : ''} style="border:0;padding:0;margin:0">
      <div class="f2">${fld('a_type', 'Type', `<select id="a_type">${opt(TYPES, v.type)}</select>`)}${fld('a_suivi', 'Suivi', `<select id="a_suivi">${opt([['unite', 'À l\'unité (exemplaires)'], ['quantite', 'En quantité (stock)']], v.suivi)}</select>`)}</div>
      <div class="f2">${fld('a_fr', 'Description FR *', inp('a_fr', v.fr), true)}${fld('a_en', 'Description EN', inp('a_en', v.en), true)}${fld('a_nl', 'Description NL', inp('a_nl', v.nl), true)}</div>
      <div class="f2">${fld('a_cat', 'Catégorie', `<select id="a_cat">${opt(cats, v.categorie, true)}</select>`)}${fld('a_scat', 'Sous-catégorie', `<select id="a_scat">${subOpts('sous_categorie', v.categorie, v.sous_categorie)}</select>`)}
        ${fld('a_fam', 'Famille métier', `<select id="a_fam">${opt(fams, v.famille, true)}</select>`)}${fld('a_sfam', 'Sous-famille', `<select id="a_sfam">${subOpts('sous_famille', v.famille, v.sous_famille)}</select>`)}</div>
      <div class="f2">${fld('a_marque', 'Marque', inp('a_marque', v.marque))}${fld('a_modele', 'Modèle', inp('a_modele', v.modele))}${fld('a_ref', 'Référence fabricant', inp('a_ref', v.ref_fabricant))}</div>
      ${canPrix() ? `<div class="f2">${fld('a_fou', 'Fournisseur principal', `<select id="a_fou">${opt(D.FOU.filter(f => f.actif !== false || f.id === v.fournisseur_id).map(f => [f.id, f.nom]), v.fournisseur_id, true)}</select>`)}${fld('a_reff', 'Réf. fournisseur', inp('a_reff', v.ref_fournisseur))}
        ${fld('a_prix', 'Prix HTVA (€)', inp('a_prix', v.prix_htva, 'number'))}${fld('a_tva', 'TVA (%)', `<select id="a_tva">${opt(tvas.length ? tvas : ['21', '6', '0'], v.tva == null ? '21' : String(+v.tva))}</select>`)}
        ${fld('a_tvac', 'Prix TVAC (calculé)', `<input id="a_tvac" disabled value="${esc(num2(tvac(v.prix_htva, v.tva ?? 21)))}">`)}</div>` : ''}
      <div class="f2">${fld('a_unite', 'Unité', `<select id="a_unite">${opt(unis.length ? unis : ['pc'], v.unite || 'pc')}</select>`)}${fld('a_cond', 'Conditionnement (achat par…)', inp('a_cond', v.conditionnement, 'number'))}${fld('a_vie', 'Durée de vie (mois)', inp('a_vie', v.duree_vie_mois, 'number'))}</div>
      <div class="f2">${fld('a_etal', 'Étalonnage requis', `<select id="a_etal">${opt([['0', 'Non'], ['1', 'Oui']], v.etal_requis ? '1' : '0')}</select>`)}${fld('a_etalm', 'Périodicité étalonnage (mois)', inp('a_etalm', v.etal_mois, 'number'))}
        ${fld('a_vca', 'Vérification VCA requise', `<select id="a_vca">${opt([['0', 'Non'], ['1', 'Oui']], v.vca_requise ? '1' : '0')}</select>`)}${fld('a_vcam', 'Périodicité VCA (mois)', inp('a_vcam', v.vca_mois, 'number'))}</div>
      <div class="f2">${fld('a_rem', 'Remarque', `<textarea id="a_rem" rows="2">${esc(v.remarque || '')}</textarea>`, true)}</div></fieldset>
      ${!isNew && ex.length ? `<h3 style="margin-top:14px">Exemplaires</h3><div class="list">${ex.map(e => `<div class="item"><div class="cat">${esc(e.usage === 'Commun' ? 'COM' : 'IND')}</div><div><div class="t">${esc(e.id)}${e.num_serie ? ' · n° ' + esc(e.num_serie) : ''}</div><div class="mut">${esc(lieu(e.lieu_id)?.nom || 'sans lieu')} · ${esc(e.etat)}${holder(e) ? ' · ' + esc(holder(e)) : ''}${e.date_sortie ? ' · sorti le ' + fr(e.date_sortie) : ''}</div></div><button class="btn sec s" data-a2="exe" data-id="${esc(e.id)}">Ouvrir</button></div>`).join('')}</div>` : ''}
      <div id="a_w"></div>
      <div class="row" style="margin-top:14px;flex-wrap:wrap;gap:8px"><button class="btn sec" data-a2="x">${ro ? 'Fermer' : 'Annuler'}</button>
        ${!isNew && canEdit() ? `<button class="btn sec" data-a2="arch">${v.archive ? 'Désarchiver' : 'Archiver'}</button>` : ''}
        ${!isNew && canDel() && !ex.length ? '<button class="btn sec" data-a2="del" style="color:var(--bad)">Supprimer</button>' : ''}
        ${!isNew && canEdit() && v.suivi === 'unite' ? '<button class="btn sec" data-a2="addex">+ Exemplaire</button>' : ''}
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
      if (k === 'arch') { a.archive = !a.archive; a.modif = nowTs(); mirror(a); toast(a.archive ? 'Article archivé : il n\'est plus proposé' : 'Article réactivé'); close(); return rer(); }
      if (k === 'del') { if (exOf(a.id).length) return; if (!window.confirm(`Supprimer définitivement « ${a.fr} » du catalogue ?`)) return; D.ART.splice(D.ART.indexOf(a), 1); toast('Article supprimé'); close(); return rer(); }
      if (k === 'save') {
        const o = { type: val('a_type'), suivi: val('a_suivi'), fr: val('a_fr'), en: val('a_en'), nl: val('a_nl'), categorie: val('a_cat'), sous_categorie: val('a_scat'), famille: val('a_fam'), sous_famille: val('a_sfam'), marque: val('a_marque'), modele: val('a_modele'), ref_fabricant: val('a_ref'),
          unite: val('a_unite') || 'pc', conditionnement: numv('a_cond'), duree_vie_mois: numv('a_vie'), etal_requis: val('a_etal') === '1', etal_mois: numv('a_etalm'), vca_requise: val('a_vca') === '1', vca_mois: numv('a_vcam'), remarque: val('a_rem') };
        if (canPrix()) Object.assign(o, { fournisseur_id: val('a_fou'), ref_fournisseur: val('a_reff'), prix_htva: numv('a_prix'), tva: numv('a_tva') });
        if (!o.fr) { $('#a_w').innerHTML = '<div class="alert bad">La description FR est obligatoire.</div>'; return; }
        if (o.etal_requis && !o.etal_mois) o.etal_mois = 12; if (o.vca_requise && !o.vca_mois) o.vca_mois = 12;
        const dup = D.ART.find(x => x !== a && !x.archive && x.fr.toLowerCase() === o.fr.toLowerCase() && (x.modele || '') === (o.modele || '') && (x.marque || '') === (o.marque || ''));
        if (dup && !b.dataset.force) { $('#a_w').innerHTML = `<div class="alert w">Un article identique existe déjà : ${esc(dup.id)} · ${esc(dup.fr)}. Cliquez encore sur Enregistrer pour créer quand même.</div>`; b.dataset.force = '1'; return; }
        if (isNew) { const n = { id: nextId(D.ART, 'ART-', 6), ...o, archive: false, ancienne_ref: null, cree: nowTs(), modif: nowTs() }; D.ART.unshift(n); mirror(n); toast('Article ajouté : ' + n.id); close(); rer(); if (n.suivi === 'unite' && window.confirm('Créer tout de suite un exemplaire (outil physique) de cet article ?')) exeForm(null, { article_id: n.id }); return; }
        Object.assign(a, o, { modif: nowTs() }); mirror(a); toast('Article modifié'); close(); rer();
      }
    };
  }

  /* ---------- exemplaire ---------- */
  function exeForm(e, preset = {}) {
    const isNew = !e, ro = !canEdit(); if (isNew && ro) return;
    const v = e || { usage: 'Individuel', etat: 'Bon', origine: 'Neuf', date_entree: iso(TODAY), ...preset };
    const a = art(v.article_id); const etats = L('etat').map(x => x.fr); const motifs = L('motif').map(x => x.fr);
    const arts = D.ART.filter(x => x.suivi === 'unite' && (!x.archive || x.id === v.article_id)).sort((x, y) => x.fr.localeCompare(y.fr, 'fr'));
    sheet(`<h2>${isNew ? 'Nouvel exemplaire' : esc(v.id) + ' · ' + esc(a?.fr || '?')}</h2><p class="mut">${isNew ? 'Un exemplaire = un outil physique, avec son propre n° d\'étiquette (OT-…).' : (holder(v) ? 'Attribué à ' + esc(holder(v)) + ' (écran « Par technicien »)' : v.usage === 'Commun' ? 'Outil commun empruntable' : 'Individuel, sans attribution active')}</p>
      <fieldset ${ro ? 'disabled' : ''} style="border:0;padding:0;margin:0">
      <div class="f2">${fld('e_art', 'Article (catalogue) *', `<select id="e_art" ${isNew ? '' : 'disabled'}>${opt(arts.map(x => [x.id, x.fr + (x.marque ? ' · ' + x.marque : '') + (x.modele ? ' ' + x.modele : '') + ' · ' + x.id]), v.article_id, true)}</select>`, true)}</div>
      <div class="f2">${fld('e_ns', 'N° de série', inp('e_ns', v.num_serie))}${fld('e_lieu', 'Lieu de stockage', `<select id="e_lieu">${opt(D.LST.filter(l => l.actif !== false || l.id === v.lieu_id).map(l => [l.id, l.nom]), v.lieu_id, true)}</select>`)}
        ${fld('e_usage', 'Usage', `<select id="e_usage">${opt(USAGES, v.usage)}</select>`)}${fld('e_etat', 'État', `<select id="e_etat">${opt(etats.length ? etats : ['Bon'], v.etat)}</select>`)}${fld('e_orig', 'Origine', `<select id="e_orig">${opt(['Neuf', 'Récupération'], v.origine || 'Neuf')}</select>`)}</div>
      <div class="f2">${fld('e_in', 'Date d\'entrée', inp('e_in', v.date_entree, 'date'))}${canPrix() ? fld('e_prix', 'Prix d\'achat HTVA (€)', inp('e_prix', v.prix_achat_htva, 'number')) + fld('e_tva', 'TVA (%)', `<select id="e_tva">${opt(['', ...L('tva').map(x => x.fr)], v.tva == null ? '' : String(+v.tva))}</select>`) : ''}${fld('e_gar', 'Fin de garantie', inp('e_gar', v.fin_garantie, 'date'))}</div>
      <div class="f2">${fld('e_etal', 'Dernier étalonnage', inp('e_etal', v.dernier_etal, 'date'))}${fld('e_vca', 'Dernière vérification VCA', inp('e_vca', v.dernier_vca, 'date'))}</div>
      <p class="mut" id="e_next">${a && a.etal_requis ? 'Prochain étalonnage = dernier + ' + (a.etal_mois || 12) + ' mois' + (v.dernier_etal ? ' → ' + fr(addMonths(v.dernier_etal, a.etal_mois || 12)) : '') + '. ' : ''}${a && a.vca_requise ? 'Prochaine VCA = dernière + ' + (a.vca_mois || 12) + ' mois' + (v.dernier_vca ? ' → ' + fr(addMonths(v.dernier_vca, a.vca_mois || 12)) : '') + '.' : ''}</p>
      <div class="f2">${fld('e_out', 'Date de sortie (rebut, perte…)', inp('e_out', v.date_sortie, 'date'))}${fld('e_motif', 'Motif de sortie', `<select id="e_motif">${opt(motifs, v.motif_sortie, true)}</select>`)}</div>
      <div class="f2">${fld('e_rem', 'Remarque', `<textarea id="e_rem" rows="2">${esc(v.remarque || '')}</textarea>`, true)}</div>
      ${isNew ? `<div class="f2">${fld('e_n', 'Nombre d\'exemplaires identiques à créer', inp('e_n', 1, 'number', 'min="1" max="50"'))}</div>` : ''}</fieldset>
      <div id="e_w"></div>
      <div class="row" style="margin-top:14px;flex-wrap:wrap;gap:8px"><button class="btn sec" data-e2="x">${ro ? 'Fermer' : 'Annuler'}</button>${!isNew && a ? '<button class="btn sec" data-e2="art">Voir l\'article</button>' : ''}
        ${!isNew && canDel() && !v.ancienne_affectation ? '<button class="btn sec" data-e2="del" style="color:var(--bad)">Supprimer</button>' : ''}<span class="sp"></span>${ro ? '' : '<button class="btn" data-e2="save">Enregistrer</button>'}</div>`, true);
    const M = $('#modal');
    M.onclick = ev => { const b = ev.target.closest('[data-e2]'); if (!b) return; const k = b.dataset.e2;
      if (k === 'x') return close();
      if (k === 'art') { close(); return artForm(a); }
      if (k === 'del') { if (!window.confirm(`Supprimer définitivement l'exemplaire ${e.id} ? (Pour un outil cassé ou perdu, préférez une date de sortie avec un motif : l'historique reste.)`)) return; D.EXE.splice(D.EXE.indexOf(e), 1); const aa = art(e.article_id); if (aa) mirror(aa); toast('Exemplaire supprimé'); close(); return rer(); }
      if (k === 'save') {
        const o = { num_serie: val('e_ns'), lieu_id: val('e_lieu'), usage: val('e_usage'), etat: val('e_etat') || 'Bon', origine: val('e_orig'), date_entree: val('e_in'), fin_garantie: val('e_gar'), dernier_etal: val('e_etal'), dernier_vca: val('e_vca'), date_sortie: val('e_out'), motif_sortie: val('e_motif'), remarque: val('e_rem') };
        if (canPrix()) Object.assign(o, { prix_achat_htva: numv('e_prix'), tva: numv('e_tva') });
        if (o.date_sortie && !o.motif_sortie) { $('#e_w').innerHTML = '<div class="alert bad">Indiquez le motif de sortie.</div>'; return; }
        if (isNew) { const aid = val('e_art'); if (!aid) { $('#e_w').innerHTML = '<div class="alert bad">Choisissez l\'article du catalogue.</div>'; return; }
          const nb = Math.max(1, Math.min(50, parseInt(val('e_n')) || 1)), ids = [];
          for (let k2 = 0; k2 < nb; k2++) { const n = { id: nextId(D.EXE, 'OT-', 6), article_id: aid, ...o, num_serie: nb > 1 ? null : o.num_serie, ancienne_affectation: null, cree: nowTs(), modif: nowTs() }; D.EXE.unshift(n); ids.push(n.id); }
          mirror(art(aid)); toast(nb > 1 ? `${nb} exemplaires créés : ${ids[ids.length - 1]} à ${ids[0]}` : 'Exemplaire créé : ' + ids[0]); close(); return rer(); }
        Object.assign(e, o, { modif: nowTs() }); mirror(a); toast('Exemplaire modifié'); close(); rer();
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
    return `${migBanner()}<div class="card"><div class="row"><h2>Catalogue</h2><span class="sp"></span>${canEdit() ? '<button class="btn" data-o2="artNew">+ Nouvel article</button>' : ''}</div>
      <p class="mut">${nA} articles actifs · ${nE} exemplaires en service · le catalogue décrit ce qui existe, sans personne ni lieu ; un article « à l'unité » a un exemplaire par outil physique.</p>
      <div class="filters"><input id="o2q" placeholder="Rechercher (FR, EN, NL, réf., marque, modèle, ART-…)" value="${esc(st.q)}">
        <select id="o2type"><option value="">Tous les types</option>${opt(TYPES, st.type)}</select>
        <select id="o2cat"><option value="">Toutes catégories</option>${opt(cats.map(x => x.fr), st.cat)}</select>
        <select id="o2fam"><option value="">Toutes familles</option>${opt(fams.map(x => x.fr), st.fam)}</select>
        <select id="o2suivi"><option value="">Unité et quantité</option>${opt([['unite', 'À l\'unité'], ['quantite', 'En quantité']], st.suivi)}</select></div>
      <div class="row" style="gap:16px;margin-top:8px;flex-wrap:wrap"><label class="row" style="min-height:44px"><input type="checkbox" id="o2anom" ${st.anom ? 'checked' : ''} style="width:22px;height:22px"> Seulement les lignes à compléter</label><label class="row" style="min-height:44px"><input type="checkbox" id="o2arch" ${st.arch ? 'checked' : ''} style="width:22px;height:22px"> Afficher les archivés</label></div>
      <p class="mut">${list.length} résultat${list.length > 1 ? 's' : ''}</p>
      <table class="stack"><thead><tr><th>Article</th><th>Classement</th><th>Famille</th><th>Type</th>${canPrix() ? '<th>Prix HTVA / TVAC</th>' : ''}<th>Exemplaires</th><th>Contrôles</th></tr></thead><tbody>
      ${list.slice(0, st.lim).map(a => { const ex = exOf(a.id).filter(e => !e.date_sortie); return `<tr class="o2row" data-o2="art" data-id="${esc(a.id)}" style="cursor:pointer;${a.archive ? 'opacity:.5' : ''}"><td><b>${esc(a.fr)}</b>${a.archive ? ' <span class="tag s-plan">archivé</span>' : ''}${isAnom(a) ? ' <span class="tag s-att">à compléter</span>' : ''}<div class="mut">${esc(a.id)}${a.marque || a.modele ? ' · ' + esc([a.marque, a.modele].filter(Boolean).join(' ')) : ''}${a.nl ? ' · NL : ' + esc(a.nl) : ''}</div></td>
        <td>${esc(a.categorie || '—')}${a.sous_categorie ? '<div class="mut">› ' + esc(a.sous_categorie) + '</div>' : ''}</td><td>${esc(a.famille || '—')}${a.sous_famille ? '<div class="mut">› ' + esc(a.sous_famille) + '</div>' : ''}</td>
        <td>${esc(a.type)}<div class="mut">${a.suivi === 'unite' ? 'à l\'unité' : 'en quantité · ' + esc(a.unite || 'pc')}</div></td>${canPrix() ? `<td>${eur(a.prix_htva)}<div class="mut">${a.prix_htva == null ? '' : eur(tvac(a.prix_htva, a.tva)) + ' TVAC'}${a.fournisseur_id ? ' · ' + esc(fou(a.fournisseur_id)?.nom || '') : ''}</div></td>` : ''}
        <td>${a.suivi === 'unite' ? `<b>${ex.length}</b><div class="mut">${ex.filter(e => e.usage === 'Commun').length} commun · ${ex.filter(e => e.usage !== 'Commun').length} indiv.</div>` : '<span class="mut">stock (v2)</span>'}</td>
        <td>${[a.etal_requis ? 'Étalonnage ' + (a.etal_mois || 12) + ' m' : '', a.vca_requise ? 'VCA ' + (a.vca_mois || 12) + ' m' : '', a.duree_vie_mois ? 'Vie ' + a.duree_vie_mois + ' m' : ''].filter(Boolean).map(esc).join('<br>') || '<span class="mut">—</span>'}</td></tr>`; }).join('')}</tbody></table>
      ${list.length > st.lim ? `<button class="btn sec" data-o2="more" style="margin-top:10px">Afficher 60 de plus (${list.length - st.lim} restants)</button>` : ''}</div>`;
  }

  /* ---------- onglet Exemplaires ---------- */
  function tabExemplaires() {
    if (!D.ready) return notReady();
    const q = st.eq.toLowerCase();
    const list = D.EXE.filter(e => { const a = art(e.article_id) || {}; return (!st.elieu || e.lieu_id === st.elieu || (st.elieu === '-' && !e.lieu_id)) && (!st.eusage || e.usage === st.eusage) && (!st.eetat || (st.eetat === 'sortis' ? !!e.date_sortie : st.eetat === 'service' ? !e.date_sortie : e.etat === st.eetat))
      && (!q || [e.id, e.num_serie, a.fr, a.marque, a.modele, holder(e)].join(' ').toLowerCase().includes(q)); });
    const late = D.EXE.filter(e => !e.date_sortie && [nextEtal(e), nextVca(e)].some(d => d && dleft(d) < 0)).length;
    return `${migBanner()}<div class="card"><div class="row"><h2>Exemplaires</h2><span class="sp"></span>${canEdit() ? '<button class="btn" data-o2="exeNew">+ Nouvel exemplaire</button>' : ''}</div>
      <p class="mut">${D.EXE.filter(e => !e.date_sortie).length} outils en service · ${D.EXE.filter(e => e.date_sortie).length} sortis (rebut, perte…) · <b style="color:${late ? 'var(--bad)' : 'inherit'}">${late}</b> contrôle${late > 1 ? 's' : ''} dépassé${late > 1 ? 's' : ''}</p>
      <div class="filters"><input id="o2eq" placeholder="Rechercher (OT-…, n° de série, outil, technicien)" value="${esc(st.eq)}">
        <select id="o2elieu"><option value="">Tous les lieux</option>${opt([...D.LST.map(l => [l.id, l.nom]), ['-', 'Sans lieu']], st.elieu)}</select>
        <select id="o2eusage"><option value="">Individuel et commun</option>${opt(USAGES, st.eusage)}</select>
        <select id="o2eetat"><option value="">Tous</option>${opt([['service', 'En service'], ['sortis', 'Sortis'], ...L('etat').map(x => [x.fr, x.fr])], st.eetat)}</select></div>
      <p class="mut">${list.length} résultat${list.length > 1 ? 's' : ''}</p>
      <table class="stack"><thead><tr><th>Exemplaire</th><th>Outil</th><th>Lieu</th><th>Usage / dotation</th><th>État</th><th>Étalonnage</th><th>VCA</th></tr></thead><tbody>
      ${list.slice(0, st.elim).map(e => { const a = art(e.article_id) || {}; const h = holder(e); return `<tr data-o2="exe" data-id="${esc(e.id)}" style="cursor:pointer;${e.date_sortie ? 'opacity:.55' : ''}"><td><b>${esc(e.id)}</b><div class="mut">${e.num_serie ? 'n° ' + esc(e.num_serie) : ''}</div></td>
        <td>${esc(a.fr || '?')}<div class="mut">${esc([a.marque, a.modele].filter(Boolean).join(' '))}</div></td><td>${esc(lieu(e.lieu_id)?.nom || '—')}</td>
        <td>${esc(e.usage)}${h ? '<div class="mut">' + esc(h) + '</div>' : ''}</td><td>${e.date_sortie ? `<span class="tag s-plan">sorti · ${esc(e.motif_sortie || '')}</span>` : ['Bon'].includes(e.etat) ? esc(e.etat) : `<span class="tag s-retard">${esc(e.etat)}</span>`}</td>
        <td>${a.etal_requis ? (e.dernier_etal ? due(nextEtal(e), 'prochain') : '<span class="tag s-att">date à saisir</span>') : '<span class="mut">—</span>'}</td><td>${a.vca_requise ? (e.dernier_vca ? due(nextVca(e), 'prochaine') : '<span class="tag s-att">date à saisir</span>') : '<span class="mut">—</span>'}</td></tr>`; }).join('')}</tbody></table>
      ${list.length > st.elim ? `<button class="btn sec" data-o2="emore" style="margin-top:10px">Afficher 60 de plus (${list.length - st.elim} restants)</button>` : ''}</div>`;
  }

  /* ---------- onglet Réglages ---------- */
  function tabReglages(oldListes) {
    if (!D.ready) return notReady() + (oldListes ? oldListes() : '');
    const S = [['listes', 'Listes'], ['lieux', 'Lieux de stockage'], ['fou', 'Fournisseurs'], ['ancien', 'Listes de l\'ancien outillage']];
    const body = st.reg === 'lieux' ? regLieux() : st.reg === 'fou' ? regFou() : st.reg === 'ancien' ? (oldListes ? oldListes() : '') : regListes();
    return `${migBanner()}<div class="card"><h2>Réglages de l'outillage</h2><p class="mut">${canReg() ? 'Vous pouvez modifier ces réglages.' : 'Lecture seule : les droits se règlent dans Paramètres › Profils et droits › Outillage › Réglages.'}</p>
      <div class="tabs" style="margin-top:8px">${S.map(([k, l]) => `<button data-o2="reg" data-k="${k}" class="${st.reg === k ? 'on' : ''}">${l}</button>`).join('')}</div></div>${body}`;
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
      <div class="f2">${fld('l_fr', 'Libellé FR *', inp('l_fr', v.fr), true)}${fld('l_en', 'Libellé EN', inp('l_en', v.en))}${fld('l_nl', 'Libellé NL', inp('l_nl', v.nl))}
      ${ptype ? fld('l_p', 'Rattaché à', `<select id="l_p">${opt(L(ptype).map(p => [p.id, p.fr]), v.parent, true)}</select>`) : ''}${fld('l_o', 'Ordre', inp('l_o', v.ordre ?? '', 'number'))}${isNew ? '' : fld('l_a', 'Active', `<select id="l_a">${opt([['1', 'Oui'], ['0', 'Non (n\'est plus proposée)']], v.actif === false ? '0' : '1')}</select>`)}</div>
      <div id="l_w"></div><div class="row" style="margin-top:14px;gap:8px"><button class="btn sec" data-l2="x">Annuler</button>${!isNew && lv('o_list') >= 3 ? '<button class="btn sec" data-l2="del" style="color:var(--bad)">Supprimer</button>' : ''}<span class="sp"></span><button class="btn" data-l2="save">Enregistrer</button></div>`);
    $('#modal').onclick = ev => { const b = ev.target.closest('[data-l2]'); if (!b) return; const k = b.dataset.l2;
      if (k === 'x') return close();
      const field = { categorie: 'categorie', sous_categorie: 'sous_categorie', famille: 'famille', sous_famille: 'sous_famille' }[v.type];
      if (k === 'del') { const n = field ? D.ART.filter(a => a[field] === v.fr).length : v.type === 'etat' ? D.EXE.filter(e => e.etat === v.fr).length : 0; if (n) { $('#l_w').innerHTML = `<div class="alert w">Encore utilisée par ${n} ligne${n > 1 ? 's' : ''} : passez-la plutôt en « Active : Non ».</div>`; return; } if (D.LIS.some(s => s.parent === v.id)) { $('#l_w').innerHTML = '<div class="alert w">Des sous-valeurs y sont rattachées : déplacez-les ou supprimez-les d\'abord.</div>'; return; } D.LIS.splice(D.LIS.indexOf(x), 1); toast('Valeur supprimée'); close(); return rer(); }
      if (k === 'save') { const frv = val('l_fr'); if (!frv) { $('#l_w').innerHTML = '<div class="alert bad">Le libellé FR est obligatoire.</div>'; return; }
        const par = ptype ? val('l_p') : null; if (D.LIS.some(o => o !== x && o.type === v.type && o.fr.toLowerCase() === frv.toLowerCase() && (o.parent || null) === (par || null))) { $('#l_w').innerHTML = '<div class="alert bad">Cette valeur existe déjà.</div>'; return; }
        const o = { fr: frv, en: val('l_en'), nl: val('l_nl'), parent: par, ordre: numv('l_o') || 0, actif: isNew ? true : val('l_a') !== '0' };
        if (isNew) { let id = (v.type.slice(0, 3) + '-' + slug(frv)).slice(0, 55); while (D.LIS.some(l => l.id === id)) id += 'x'; D.LIS.push({ id, type: v.type, ...o }); toast('Valeur ajoutée'); }
        else { const old = x.fr; Object.assign(x, o); if (field && old !== frv) { let n = 0; D.ART.forEach(a => { if (a[field] === old) { a[field] = frv; a.modif = nowTs(); mirror(a); n++; } }); if (n) toast(`Renommé dans ${n} article${n > 1 ? 's' : ''}`); } else if (v.type === 'etat' && old !== frv) D.EXE.forEach(e => { if (e.etat === old) e.etat = frv; }); toast('Valeur modifiée'); }
        close(); rer(); }
    };
  }
  function regLieux() {
    const ed = canReg(); const P = window.PERS ? PERS.all() : [];
    return `<div class="card"><div class="row"><h3>Lieux de stockage</h3><span class="mut">${D.LST.length}</span><span class="sp"></span>${ed ? '<button class="btn sec s" data-o2="lsNew">+ Nouveau lieu</button>' : ''}</div>
      <table class="stack" style="margin-top:8px"><thead><tr><th>Lieu</th><th>Type</th><th>Bâtiment · local</th><th>Responsable</th><th>Exemplaires</th></tr></thead><tbody>${D.LST.map(l => `<tr ${ed ? `data-o2="lsEdit" data-id="${esc(l.id)}" style="cursor:pointer;${l.actif === false ? 'opacity:.5' : ''}"` : ''}><td><b>${esc(l.nom)}</b><div class="mut">${esc(l.id)}</div></td><td>${esc(l.type || '—')}</td><td>${esc([l.batiment, l.local].filter(Boolean).join(' · ') || '—')}</td><td>${esc((P.find(p => p.id === l.responsable_id) || {}).aff || '—')}</td><td>${D.EXE.filter(e => e.lieu_id === l.id && !e.date_sortie).length}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function lieuForm(x) {
    if (!canReg()) return; const isNew = !x; const v = x || { actif: true }; const P = (window.PERS ? PERS.all() : []).filter(p => p.actif !== false).sort((a, b) => (a.aff || '').localeCompare(b.aff || '', 'fr'));
    sheet(`<h2>${isNew ? 'Nouveau lieu de stockage' : esc(v.nom)}</h2><div class="f2">${fld('s_nom', 'Nom *', inp('s_nom', v.nom), true)}${fld('s_type', 'Type', `<select id="s_type">${opt(LTYPES_LIEU, v.type, true)}</select>`)}${fld('s_bat', 'Bâtiment', inp('s_bat', v.batiment))}${fld('s_loc', 'Local', inp('s_loc', v.local))}
      ${fld('s_resp', 'Responsable', `<select id="s_resp">${opt(P.map(p => [p.id, p.aff]), v.responsable_id, true)}</select>`)}${isNew ? '' : fld('s_act', 'Actif', `<select id="s_act">${opt([['1', 'Oui'], ['0', 'Non']], v.actif === false ? '0' : '1')}</select>`)}${fld('s_rem', 'Remarque', `<textarea id="s_rem" rows="2">${esc(v.remarque || '')}</textarea>`, true)}</div>
      <div id="s_w"></div><div class="row" style="margin-top:14px;gap:8px"><button class="btn sec" data-s2="x">Annuler</button>${!isNew && lv('o_list') >= 3 ? '<button class="btn sec" data-s2="del" style="color:var(--bad)">Supprimer</button>' : ''}<span class="sp"></span><button class="btn" data-s2="save">Enregistrer</button></div>`);
    $('#modal').onclick = ev => { const b = ev.target.closest('[data-s2]'); if (!b) return; const k = b.dataset.s2;
      if (k === 'x') return close();
      if (k === 'del') { const n = D.EXE.filter(e => e.lieu_id === x.id).length; if (n) { $('#s_w').innerHTML = `<div class="alert w">${n} exemplaire${n > 1 ? 's' : ''} y ${n > 1 ? 'sont rangés' : 'est rangé'} : passez le lieu en « Actif : Non » ou déplacez-les.</div>`; return; } D.LST.splice(D.LST.indexOf(x), 1); toast('Lieu supprimé'); close(); return rer(); }
      if (k === 'save') { const o = { nom: val('s_nom'), type: val('s_type'), batiment: val('s_bat'), local: val('s_loc'), responsable_id: val('s_resp'), remarque: val('s_rem'), actif: isNew ? true : val('s_act') !== '0' }; if (!o.nom) { $('#s_w').innerHTML = '<div class="alert bad">Le nom est obligatoire.</div>'; return; }
        if (isNew) { D.LST.push({ id: nextId(D.LST, 'LS-', 4), ...o }); toast('Lieu ajouté'); } else { Object.assign(x, o); toast('Lieu modifié'); } close(); rer(); }
    };
  }
  function regFou() {
    const ed = canReg();
    return `<div class="card"><div class="row"><h3>Fournisseurs</h3><span class="mut">${D.FOU.length}</span><span class="sp"></span>${ed ? '<button class="btn sec s" data-o2="fNew">+ Nouveau fournisseur</button>' : ''}</div>
      ${D.FOU.length ? `<table class="stack" style="margin-top:8px"><thead><tr><th>Fournisseur</th><th>Contact</th><th>Téléphone · e-mail</th><th>N° client</th><th>Articles</th></tr></thead><tbody>${D.FOU.map(f => `<tr ${ed ? `data-o2="fEdit" data-id="${esc(f.id)}" style="cursor:pointer;${f.actif === false ? 'opacity:.5' : ''}"` : ''}><td><b>${esc(f.nom)}</b><div class="mut">${esc(f.id)}${f.tva ? ' · TVA ' + esc(f.tva) : ''}</div></td><td>${esc(f.contact || '—')}</td><td>${esc([f.telephone, f.email].filter(Boolean).join(' · ') || '—')}</td><td>${esc(f.num_client || '—')}</td><td>${D.ART.filter(a => a.fournisseur_id === f.id).length}</td></tr>`).join('')}</tbody></table>` : '<p class="mut">Aucun fournisseur encodé.</p>'}</div>`;
  }
  function fouForm(x) {
    if (!canReg()) return; const isNew = !x; const v = x || { actif: true };
    sheet(`<h2>${isNew ? 'Nouveau fournisseur' : esc(v.nom)}</h2><div class="f2">${fld('f_nom', 'Nom *', inp('f_nom', v.nom), true)}${fld('f_tva', 'N° TVA', inp('f_tva', v.tva))}${fld('f_client', 'N° client', inp('f_client', v.num_client))}${fld('f_contact', 'Contact', inp('f_contact', v.contact))}
      ${fld('f_tel', 'Téléphone', inp('f_tel', v.telephone, 'tel'))}${fld('f_mail', 'E-mail', inp('f_mail', v.email, 'email'))}${fld('f_site', 'Site web', inp('f_site', v.site))}${fld('f_delai', 'Délai habituel (jours)', inp('f_delai', v.delai_jours, 'number'))}
      ${isNew ? '' : fld('f_act', 'Actif', `<select id="f_act">${opt([['1', 'Oui'], ['0', 'Non']], v.actif === false ? '0' : '1')}</select>`)}${fld('f_rem', 'Remarque', `<textarea id="f_rem" rows="2">${esc(v.remarque || '')}</textarea>`, true)}</div>
      <div id="f_w"></div><div class="row" style="margin-top:14px;gap:8px"><button class="btn sec" data-f2="x">Annuler</button>${!isNew && lv('o_list') >= 3 ? '<button class="btn sec" data-f2="del" style="color:var(--bad)">Supprimer</button>' : ''}<span class="sp"></span><button class="btn" data-f2="save">Enregistrer</button></div>`);
    $('#modal').onclick = ev => { const b = ev.target.closest('[data-f2]'); if (!b) return; const k = b.dataset.f2;
      if (k === 'x') return close();
      if (k === 'del') { const n = D.ART.filter(a => a.fournisseur_id === x.id).length; if (n) { $('#f_w').innerHTML = `<div class="alert w">Fournisseur principal de ${n} article${n > 1 ? 's' : ''} : passez-le en « Actif : Non ».</div>`; return; } D.FOU.splice(D.FOU.indexOf(x), 1); toast('Fournisseur supprimé'); close(); return rer(); }
      if (k === 'save') { const o = { nom: val('f_nom'), tva: val('f_tva'), num_client: val('f_client'), contact: val('f_contact'), telephone: val('f_tel'), email: val('f_mail'), site: val('f_site'), delai_jours: numv('f_delai'), remarque: val('f_rem'), actif: isNew ? true : val('f_act') !== '0' }; if (!o.nom) { $('#f_w').innerHTML = '<div class="alert bad">Le nom est obligatoire.</div>'; return; }
        if (isNew) { D.FOU.push({ id: nextId(D.FOU, 'F-', 4), ...o }); toast('Fournisseur ajouté'); } else { Object.assign(x, o); toast('Fournisseur modifié'); } close(); rer(); }
    };
  }

  /* ---------- bannières ---------- */
  function notReady() { return `<div class="card"><div class="alert w"><b>Nouveau catalogue pas encore installé.</b> Exécutez le script SQL « 25_outillage_socle.sql » dans Supabase (SQL Editor), puis rechargez l'application.</div></div>`; }
  function migBanner() {
    if (!D.ready || D.ART.length) return '';
    const O = OLD(); const n = (O.CAT || []).length;
    return `<div class="card"><div class="alert w"><b>Le nouveau catalogue est vide.</b> ${C.isAdmin() ? `Reprenez les données de l'ancien outillage : ${n} outils du catalogue, les outils communs, les attributions actives (un exemplaire par outil attribué), les EPC et les consommables. Rien n'est supprimé dans l'ancien outillage.<div style="margin-top:10px"><button class="btn" data-o2="mig">Reprendre les données de l'ancien outillage</button></div>` : 'Un administrateur doit faire la reprise des données de l\'ancien outillage.'}</div></div>`;
  }

  /* ---------- événements ---------- */
  function bind() {
    const on = (id, fn, ev = 'onchange') => { const e = $('#' + id); if (e) e[ev] = () => { fn(e); rer(); }; };
    on('o2q', e => { st.q = e.value; st.lim = 60; }); on('o2type', e => st.type = e.value); on('o2cat', e => st.cat = e.value); on('o2fam', e => st.fam = e.value); on('o2suivi', e => st.suivi = e.value); on('o2anom', e => st.anom = e.checked); on('o2arch', e => st.arch = e.checked);
    on('o2eq', e => { st.eq = e.value; st.elim = 60; }); on('o2elieu', e => st.elieu = e.value); on('o2eusage', e => st.eusage = e.value); on('o2eetat', e => st.eetat = e.value);
  }
  function click(b) {
    const k = b.dataset.o2, id = b.dataset.id;
    const A = {
      artNew: () => artForm(null), art: () => artForm(art(id)), more: () => { st.lim += 60; rer(); },
      exeNew: () => exeForm(null), exe: () => exeForm(D.EXE.find(e => e.id === id)), emore: () => { st.elim += 60; rer(); },
      reg: () => { st.reg = b.dataset.k; rer(); }, lNew: () => listForm(null, b.dataset.t, b.dataset.p), lEdit: () => listForm(D.LIS.find(x => x.id === id)),
      lsNew: () => lieuForm(null), lsEdit: () => lieuForm(D.LST.find(x => x.id === id)), fNew: () => fouForm(null), fEdit: () => fouForm(D.FOU.find(x => x.id === id)),
      mig: () => { if (window.confirm('Reprendre les données de l\'ancien outillage dans le nouveau catalogue ? Rien n\'est supprimé dans l\'ancien outillage.')) migrate(); }
    };
    A[k] && A[k]();
  }
  const anomCount = () => D.ready ? D.ART.filter(a => !a.archive && isAnom(a)).length : 0;

  return { init, ready, tabCatalogue, tabExemplaires, tabReglages, bind, click, artForm, exeForm, anomCount, mirror, setAnom: v => { st.anom = v; },
    _dump: () => D, _st: st, _migrate: migrate };
})();
