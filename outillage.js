/* Module Outillage de la maquette GMAO : catalogue (BD1), affectations (BD2), emprunts (BD3),
   EPI, EPC, consommables et listes. Tout est modifiable (ajout, modification, suppression),
   en mémoire seulement : rien n'est enregistré au rechargement. */
window.OUT = (() => {
  let C, $, esc, fr, iso, TODAY, toast;
  let FICHES = [], DL = null; const MVT = [];
  let CAT = [], CATM = {}, AFF = [], EMP = [], EPID = [], EPC = [], CONS = [], L = {};
  const st = { lang: 'FR', tab: 0, tech: null, met: 'Plomberie', filt: 'Actif', only: 'Non', q: '', cat: '', scat: '', type: '', anom: false, lim: 50, empF: 'Tous', epiP: null };
  const TYPES = ['Affectation technicien', 'Matériel général', 'Outil commun empruntable'];
  const KO = ['À réparer', 'Hors service', 'Perdu', 'En étalonnage', 'En réparation', 'Bloqué'];
  const me = () => C.getMe();
  const lv = k => C.lvl(k);
  const L2 = k => lv(k) >= 2, L3 = k => lv(k) >= 3;
  const now = () => { const d = new Date(); return iso(d) + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
  const nid = p => p + '-' + now().replace(/[- :]/g, '').slice(0, 12) + '-' + Math.floor(Math.random() * 900 + 100);
  const dAgo = n => { const d = new Date(TODAY); d.setDate(d.getDate() - n); return iso(d); };
  const dIn = n => dAgo(-n);
  const dleft = d => Math.round((new Date(d.slice(0, 10) + 'T00:00') - TODAY) / 864e5);
  const dsc = c => c ? (st.lang === 'NL' ? c.nl || c.fr : c.fr) : 'Référence inconnue';
  /* inactifs : visibles seulement si le réglage est coché, sauf ceux qui détiennent encore des outils (pour pouvoir les rendre) */
  const techs = (holders) => { const T = [...new Set([...L.techniciens, ...AFF.map(a => a.tech)])]; return window.PERS?.sortNames ? PERS.sortNames(T, holders ? [...new Set(AFF.map(a => a.tech)), st.tech].filter(Boolean) : [st.tech].filter(Boolean)) : T.sort((a, b) => a.localeCompare(b)); };
  const due = (d, lab) => { if (!d) return '<span class="mut">—</span>'; const n = dleft(d); return n < 0 ? `<span class="tag s-retard">${lab} dépassé · ${fr(d)}</span>` : n <= 30 ? `<span class="tag s-att">${lab} dans ${n} j</span>` : `<span class="mut">${fr(d)}</span>`; };
  const ex = o => o.ex ? ' <span class="tag s-plan">exemple</span>' : '';

  function init(ctx, O) {
    C = ctx; ({ $, esc, fr, iso, TODAY, toast } = ctx);
    if (O.__db) { const keepT = st.tech; for (const k in CATM) delete CATM[k]; MVT.length = 0; L = { techniciens: [], lieux: [], etats: [], ouinon: ['Oui', 'Non'], metiers: [], statuts: [], langues: [], affectations: [], ...(O.L || {}) }; /* B3.62 : un client ne lit pas les listes */ CAT = O.CAT; CAT.forEach(c => { CATM[c.ref] = c; }); AFF = O.AFF; EMP = O.EMP; EPID = O.EPID; EPC = O.EPC; CONS = O.CONS; MVT.push(...O.MVT); FICHES = O.FICHES; st.tech = keepT && techs().includes(keepT) ? keepT : techs()[0]; return; }
    L = JSON.parse(JSON.stringify(O.listes));
    CAT = O.b1.map(r => ({ ref: r[0], fr: r[1], nl: r[2], fam: r[3], type: r[4], aff: r[5], lieu: r[6], cat: r[7], scat: r[8], d2: r[9], mod: r[10], marque: r[11], etalReq: 'Non', etal: null, etat: 'Bon', arch: false }));
    const X = (ref, fr_, nl, cat, scat, marque, etal) => ({ ref, fr: fr_, nl, fam: 'Matériel général', type: 'Outil commun empruntable', aff: 'Commun', lieu: 'Atelier général', cat, scat, d2: fr_, mod: null, marque, etalReq: etal ? 'Oui' : 'Non', etal, etat: 'Bon', arch: false, ex: true });
    CAT.push(
      X('EX-00001', 'Pince ampèremétrique Fluke 376', 'Fluke 376 stroomtang', 'Mesure et contrôle', 'Mesure électrique', 'Fluke', dIn(40)),
      X('EX-00002', 'Manomètre différentiel Testo 510', 'Testo 510 differentiaalmanometer', 'Mesure et contrôle', 'Mesure fluides', 'Testo', dAgo(5)),
      X('EX-00003', 'Anémomètre à hélice', 'Schoepenwielanemometer', 'Mesure et contrôle', 'Mesure fluides', 'Testo', dIn(200)),
      X('EX-00004', 'Caméra thermique', 'Warmtebeeldcamera', 'Mesure et contrôle', 'Thermographie', 'Flir', dIn(90)),
      X('EX-00005', 'Détecteur 4 gaz', '4-gasdetector', 'EPI / Sécurité', 'Détection', 'Dräger', dIn(10)));
    CAT.forEach(c => { if (!CATM[c.ref]) CATM[c.ref] = c; });
    AFF = O.b2.map(r => ({ id: r[0], src: r[1], tech: r[2], ref: r[3], fr: r[4], nl: r[5], met: r[7], aff: r[8], q: r[9] || 1, in: r[10], out: r[11], st: r[12] || 'Actif', lieu: r[13], rem: r[14], cree: r[15], modif: r[16] }));
    EMP = O.b3.map(r => ({ id: r[0], enc: r[1], ref: r[2], desc: r[3], qui: r[4], sortie: r[5], prev: r[6], reel: r[7], st: r[8], es: r[9], er: r[10], int: r[11], com: r[12], par: r[13] }));
    const t = techs();
    EMP.push(
      { id: 'EMP-EX-1', enc: dAgo(3) + ' 07:42', ref: 'EX-00001', desc: 'Pince ampèremétrique Fluke 376', qui: t[11], sortie: dAgo(3), prev: dAgo(1), reel: null, st: 'En cours', es: 'Bon', er: null, int: 'CTA GPGE1C - SOp A', com: '', par: 'Chef d\'équipe', ex: true },
      { id: 'EMP-EX-2', enc: dAgo(20) + ' 08:10', ref: 'EX-00003', desc: 'Anémomètre à hélice', qui: t[4], sortie: dAgo(20), prev: dAgo(19), reel: dAgo(19), st: 'Rendu', es: 'Bon', er: 'Bon', int: 'Mesure débits CTA bloc op', com: '', par: 'Chef d\'équipe', ex: true },
      { id: 'EMP-EX-3', enc: dAgo(0) + ' 06:55', ref: 'CHU-H-00002', desc: 'Rallonge pour embouts', qui: t[19], sortie: dAgo(0), prev: dIn(1), reel: null, st: 'En cours', es: 'Bon', er: null, int: '', com: '', par: 'Chef d\'équipe', ex: true });
    const epiRefs = CAT.filter(c => c.cat === 'EPI / Sécurité' && !c.ex).map(c => c.ref);
    EPID = [[t[0], epiRefs[0], 'U', dAgo(400), dIn(20)], [t[0], epiRefs[1], '9', dAgo(60), null], [t[7], epiRefs[2], 'L', dAgo(800), dAgo(15)], [t[12], epiRefs[0], 'U', dAgo(100), dIn(600)]]
      .filter(x => x[1]).map((x, k) => ({ id: 'EPI-EX-' + k, qui: x[0], ref: x[1], taille: x[2], remis: x[3], fin: x[4], rem: '', ex: true }));
    EPC = [
      { id: 'EPC-1', nom: 'Kit cadenas de consignation (×4)', ref: 'EPC-CAD', lieu: 'Atelier général', q: 4, ctrl: dIn(150), etat: 'Bon', rem: '', ex: true },
      { id: 'EPC-2', nom: 'Barrières de balisage', ref: 'EPC-BAR', lieu: 'Local technique', q: 6, ctrl: dIn(60), etat: 'Bon', rem: 'Chaufferie 0Z10', ex: true },
      { id: 'EPC-3', nom: 'Extincteur CO₂ 5 kg mobile', ref: 'EPC-EXT', lieu: 'Local technique', q: 1, ctrl: dAgo(3), etat: 'À contrôler', rem: '-1Z17', ex: true }];
    CONS = [
      { id: 'C1', ref: 'F7-592', nom: 'Filtre poche F7 592×592', emp: 'Magasin outillage', qte: 38, min: 20, u: 'pc', ex: true },
      { id: 'C2', ref: 'G4-592', nom: 'Filtre plan G4 592×592', emp: 'Magasin outillage', qte: 12, min: 20, u: 'pc', ex: true },
      { id: 'C3', ref: 'SPA-1250', nom: 'Courroie SPA 1250', emp: 'Atelier général', qte: 9, min: 6, u: 'pc', ex: true },
      { id: 'C4', ref: 'SEL-25', nom: 'Sel adoucisseur sac 25 kg', emp: 'Local technique', qte: 14, min: 10, u: 'sac', ex: true },
      { id: 'C5', ref: 'AOX-20', nom: 'Activ-OX 20 (fût)', emp: 'Local technique', qte: 3, min: 2, u: 'fût', ex: true }];
    try { window.claude?.use?.('downloads').then(d => { DL = d; }).catch(() => {}); } catch (e) {}
    st.tech = 'Brahim';
    if (!AFF.some(a => a.tech === st.tech)) st.tech = techs()[0];
  }

  /* ---------- règles ---------- */
  const openLoan = ref => EMP.find(e => e.ref === ref && e.st === 'En cours');
  const communs = () => CAT.filter(c => c.type === 'Outil commun empruntable' && !c.arch);
  const toolState = c => { const o = openLoan(c.ref); if (o) return dleft(o.prev || o.sortie) < 0 ? [`En retard · ${o.qui}`, 's-retard'] : [`Emprunté · ${o.qui}`, 's-att']; if (KO.includes(c.etat)) return [c.etat, 's-retard']; return ['Disponible', 's-real']; };
  function anomalies() {
    const mism = CAT.filter(c => c.aff === 'Commun' && c.type !== 'Outil commun empruntable');
    const k = {}; AFF.filter(a => a.st === 'Actif').forEach(a => { const x = a.tech + '|' + a.ref; k[x] = (k[x] || 0) + 1; });
    const dupKeys = Object.keys(k).filter(x => k[x] > 1);
    const refCount = {}; CAT.forEach(c => refCount[c.ref] = (refCount[c.ref] || 0) + 1);
    return { mism, dupKeys, miss: AFF.filter(a => !CATM[a.ref]), nofam: CAT.filter(c => !c.fam).length, acl: CAT.filter(c => c.cat === 'À classer'), dref: Object.keys(refCount).filter(r => refCount[r] > 1) };
  }
  const isAnom = c => { const a = anomalies(); return (c.aff === 'Commun' && c.type !== 'Outil commun empruntable') || c.cat === 'À classer' || a.dref.includes(c.ref) || !c.fam; };
  const used = ref => AFF.some(a => a.ref === ref) || EMP.some(e => e.ref === ref) || EPID.some(e => e.ref === ref);
  const nextRef = () => 'CHU-H-' + String(Math.max(...CAT.filter(c => /^CHU-H-\d+$/.test(c.ref)).map(c => +c.ref.slice(6))) + 1).padStart(5, '0');

  /* ---------- formulaires génériques ---------- */
  function sheet(html, wide) { $('#modal').innerHTML = `<div class="modal"><div class="sheet" role="dialog" aria-modal="true" style="${wide ? 'max-width:760px' : ''}">${html}</div></div>`; }
  const rerender = () => C.isOutView() ? render() : C.refresh();
  const close = () => { $('#modal').innerHTML = ''; $('#modal').onclick = null; $('#modal').onchange = null; };
  function form({ title, sub, fields, val = {}, onSave, onDel, delLabel = 'Supprimer', note, extra = '' }) {
    const f = x => {
      const v = val[x.k] ?? x.d ?? ''; const id = 'ff_' + x.k; const ro = x.ro ? 'disabled' : '';
      const inp = x.t === 'select' ? `<select id="${id}" ${ro}>${(x.blank ? [''] : []).concat(x.o).map(o => `<option ${String(o) === String(v) ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`
        : x.t === 'combo' ? `<input id="${id}" list="dl_${x.k}" value="${esc(v)}" ${ro}><datalist id="dl_${x.k}">${x.o.map(o => `<option value="${esc(o)}">`).join('')}</datalist>`
        : x.t === 'textarea' ? `<textarea id="${id}" rows="2" ${ro}>${esc(v)}</textarea>`
        : `<input id="${id}" type="${x.t || 'text'}" value="${esc(v)}" ${x.t === 'number' ? 'min="0" inputmode="decimal"' : ''} ${ro}>`;
      return `<div class="field" ${x.full ? 'style="grid-column:1/-1"' : ''}><label for="${id}">${esc(x.l)}${x.req ? ' *' : ''}</label>${inp}</div>`;
    };
    sheet(`<h2>${esc(title)}</h2>${sub ? `<p class="mut">${sub}</p>` : ''}<div class="f2">${fields.map(f).join('')}</div>${extra}${note ? `<div class="alert w">${note}</div>` : ''}<div id="fw"></div>
      <div class="row" style="margin-top:14px"><button class="btn sec" data-fx>Annuler</button>${onDel ? `<button class="btn sec" data-fd style="color:var(--bad)">${esc(delLabel)}</button>` : ''}<span class="sp"></span><button class="btn" data-fs>Enregistrer</button></div>`, fields.length > 8);
    $('#modal').onclick = ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if ('fx' in b.dataset) close();
      if ('fd' in b.dataset) onDel();
      if ('fs' in b.dataset) {
        const out = {}; for (const x of fields) { if (x.ro) continue; const e = $('#ff_' + x.k); out[x.k] = e.value.trim() === '' ? null : (x.t === 'number' ? +e.value.replace(',', '.') : e.value.trim()); }
        const miss = fields.filter(x => x.req && !x.ro && out[x.k] == null).map(x => x.l);
        if (miss.length) { $('#fw').innerHTML = `<div class="alert bad">Champs obligatoires : ${esc(miss.join(', '))}</div>`; return; }
        const err = onSave(out); if (err) { $('#fw').innerHTML = `<div class="alert bad">${esc(err)}</div>`; return; }
        close(); rerender();
      }
    };
  }
  function confirm(msg, yes, label = 'Confirmer') {
    sheet(`<h2>Confirmation</h2><p>${msg}</p><div class="row" style="margin-top:14px"><button class="btn sec" data-cx>Annuler</button><span class="sp"></span><button class="btn r" data-cy>${esc(label)}</button></div>`);
    $('#modal').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; if ('cx' in b.dataset) close(); if ('cy' in b.dataset) { yes(); close(); rerender(); } };
  }

  /* ---------- catalogue ---------- */
  function catForm(c, preset = {}) {
    const isNew = !c; const v = c || { ref: nextRef(), type: 'Affectation technicien', aff: 'Individuel', etalReq: 'Non', etat: 'Bon', ...preset };
    const cats = [...new Set(CAT.map(x => x.cat).filter(Boolean))].sort(), scats = [...new Set(CAT.map(x => x.scat).filter(Boolean))].sort(), mq = [...new Set(CAT.map(x => x.marque).filter(Boolean))].sort();
    form({
      title: isNew ? 'Nouvel outil au catalogue' : 'Modifier l\'outil', sub: isNew ? 'Champs repris de BD1_Outils' : esc(v.ref) + (used(v.ref) ? ' · utilisé dans les affectations ou emprunts' : ''),
      val: v, fields: [
        { k: 'ref', l: 'Réf. outil', req: true, ro: !isNew }, { k: 'fam', l: 'Famille métier / matériel général', t: 'select', o: L.metiers, blank: true },
        { k: 'fr', l: 'Description FR', req: true, full: true }, { k: 'nl', l: 'Description NL', full: true },
        { k: 'type', l: 'Type d\'outil', t: 'select', o: TYPES }, { k: 'aff', l: 'Affectation', t: 'select', o: L.affectations },
        { k: 'lieu', l: 'Lieu', t: 'select', o: L.lieux, blank: true }, { k: 'cat', l: 'Catégorie', t: 'combo', o: cats },
        { k: 'scat', l: 'Sous-catégorie', t: 'combo', o: scats }, { k: 'd2', l: 'Description FR 2 (générique)' },
        { k: 'mod', l: 'Référence / modèle' }, { k: 'marque', l: 'Marque', t: 'combo', o: mq },
        { k: 'etalReq', l: 'Étalonnage / contrôle requis', t: 'select', o: L.ouinon }, { k: 'etal', l: 'Prochaine échéance', t: 'date' },
        { k: 'etat', l: 'État actuel', t: 'select', o: L.etats }],
      onSave: o => {
        if (isNew && CATM[o.ref]) return 'Cette référence existe déjà.';
        if (o.type === 'Outil commun empruntable') o.aff = 'Commun';
        if (isNew) { const n = { ...o, arch: false }; CAT.unshift(n); CATM[n.ref] = n; toast('Outil ajouté au catalogue'); }
        else { Object.assign(c, o); toast('Outil modifié'); }
      },
      onDel: isNew || !L3('o_cat') ? null : () => used(v.ref)
        ? confirm(`<b>${esc(v.fr)}</b> est utilisé dans des affectations, emprunts ou EPI : il ne peut pas être supprimé sans perdre l'historique. Il sera <b>archivé</b> : il reste dans l'historique mais n'est plus proposé.`, () => { c.arch = true; toast('Outil archivé'); }, 'Masquer (récupérable)')
        : confirm(`Supprimer définitivement <b>${esc(v.fr)}</b> du catalogue ?`, () => { CAT.splice(CAT.indexOf(c), 1); delete CATM[c.ref]; toast('Outil supprimé'); }, 'Supprimer'),
      delLabel: !isNew && used(v.ref) ? 'Masquer (récupérable)' : 'Supprimer',
      note: v.aff === 'Commun' && v.type !== 'Outil commun empruntable' ? 'Incohérence : affectation « Commun » mais type « ' + esc(v.type) + ' ». Choisissez « Outil commun empruntable » ou passez l\'affectation en « Individuel ».' : null
    });
  }
  function tabCatalogue() {
    const cats = [...new Set(CAT.map(c => c.cat).filter(Boolean))].sort(), scats = [...new Set(CAT.filter(c => !st.cat || c.cat === st.cat).map(c => c.scat).filter(Boolean))].sort();
    const Lc = CAT.filter(c => (!st.q || [c.ref, c.fr, c.nl, c.marque, c.mod].join(' ').toLowerCase().includes(st.q)) && (!st.cat || c.cat === st.cat) && (!st.scat || c.scat === st.scat) && (!st.type || c.type === st.type) && (!st.anom || isAnom(c)));
    return `<div class="card"><div class="row"><h2>Catalogue (BD1)</h2><span class="sp"></span>${langT()}${L2('o_cat') ? '<button class="btn" data-o="catNew">+ Nouvel outil</button>' : ''}</div>
    <p class="mut">${CAT.length} références · ${CAT.filter(c => c.arch).length} masquée(s) · catégorie › sous-catégorie › description › modèle › marque</p>
    <div class="filters"><input id="oq" placeholder="Rechercher (FR, NL, réf., marque, modèle)" value="${esc(st.q)}"><select id="ocat"><option value="">Toutes catégories</option>${cats.map(x => `<option ${x === st.cat ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select><select id="oscat"><option value="">Toutes sous-catégories</option>${scats.map(x => `<option ${x === st.scat ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select><select id="otype"><option value="">Tous types</option>${TYPES.map(x => `<option ${x === st.type ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
    <label class="row" style="margin-top:8px;min-height:44px"><input type="checkbox" id="oanom" ${st.anom ? 'checked' : ''} style="width:22px;height:22px"> Afficher seulement les lignes à corriger</label>
    <p class="mut">${Lc.length} résultat${Lc.length > 1 ? 's' : ''}</p>
    <table class="stack"><thead><tr><th>Outil</th><th>Classement</th><th>Famille métier</th><th>Type / affectation</th><th>Marque / modèle</th><th>Étalonnage</th><th></th></tr></thead><tbody>${Lc.slice(0, st.lim).map(c => `<tr style="${c.arch ? 'opacity:.5' : ''}"><td><b>${esc(dsc(c))}</b>${ex(c)}${c.arch ? ' <span class="tag s-plan">archivé</span>' : ''}<div class="mut">${esc(c.ref)} · ${esc(st.lang === 'NL' ? c.fr : c.nl || '')}</div></td><td>${esc(c.cat || '—')} › ${esc(c.scat || '—')}${c.cat === 'À classer' ? ' <span class="tag s-att">à classer</span>' : ''}</td><td>${c.fam ? esc(c.fam) : '<span class="tag s-att">à compléter</span>'}</td><td>${esc(c.type)} · ${esc(c.aff || '—')}${c.aff === 'Commun' && c.type !== 'Outil commun empruntable' ? ' <span class="tag s-retard">incohérent</span>' : ''}</td><td>${esc([c.marque, c.mod].filter(Boolean).join(' · ') || '—')}</td><td>${c.etalReq === 'Oui' ? due(c.etal, 'Étal.') : '<span class="mut">non</span>'}</td><td>${L2('o_cat') ? `<button class="btn sec s" data-o="catEdit" data-r="${esc(c.ref)}">Modifier</button>` : ''}</td></tr>`).join('')}</tbody></table>
    ${Lc.length > st.lim ? `<button class="btn sec" data-o="more" style="margin-top:10px">Afficher 50 de plus (${Lc.length - st.lim} restants)</button>` : ''}</div>`;
  }

  /* ---------- par technicien (Gestion + BD2) ---------- */
  function tabTech() {
    const Ls = AFF.filter(a => a.tech === st.tech && (st.filt === 'Tous' || a.st === st.filt));
    const dup = new Set(anomalies().dupKeys);
    return `<div class="card"><div class="row" style="gap:8px;flex-wrap:wrap"><h2>Gestion des outillages par technicien</h2><span class="sp"></span>${window.OUT3 && st.tech ? '<button class="btn sec s" data-o3="depart">Départ : liste à récupérer</button>' : ''}</div><p class="mut">${AFF.length} affectations (BD2) · ${techs().length} techniciens</p>
    <div class="f2"><div class="field"><label>Langue de la page</label><select id="olang">${L.langues.map(x => `<option ${(x[0] === st.lang[0]) ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
    <div class="field"><label>Technicien</label><select id="otech">${techs(true).map(t => `<option value="${esc(t)}" ${t === st.tech ? 'selected' : ''} ${window.PERS && !PERS.isActiveName(t) ? 'style="font-style:italic"' : ''}>${esc(window.PERS ? PERS.label(t) : t)}${window.PERS && !PERS.isActiveName(t) ? ' (inactif)' : ''}</option>`).join('')}</select></div>
    <div class="field"><label>Métier</label><select id="omet">${L.metiers.map(x => `<option ${x === st.met ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></div>
    <div class="field"><label>Afficher</label><select id="ofilt">${L.statuts.map(x => `<option ${x === st.filt ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
    <div class="field"><label>Uniquement matériel lié au métier</label><select id="oonly">${L.ouinon.map(x => `<option ${x === st.only ? 'selected' : ''}>${x}</option>`).join('')}</select></div></div>
    <div class="row" style="margin-top:12px">${L2('o_tech') ? '<button class="btn" data-o="add">+ Ajouter un outil</button><button class="btn sec" data-o="dot">Ajouter dotation métier</button>' : ''}${L2('o_fiche') ? '<button class="btn sec" data-o="sign">Fiche signature</button>' : ''}</div></div>
    ${lv('o_fiche') < 1 ? '' : `<div class="card"><h2>Fiches signées · ${esc(st.tech)}</h2>${(() => { const F = FICHES.filter(f => f.tech === st.tech); return F.length ? `<div class="list">${F.map(f => `<div class="item"><div class="cat">PDF</div><div><div class="t">Fiche de remise / restitution · ${fr(f.date)}</div><div class="mut">${f.rows.length} outil${f.rows.length > 1 ? 's' : ''} · ${esc(f.filt)} · ${f.lang === 'NL' ? 'NL' : 'FR'} · signée à ${esc(f.at.slice(11))} · ${esc(f.id)}</div></div><div class="row"><button class="btn sec s" data-o="fView" data-id="${esc(f.id)}">Voir</button><button class="btn s" data-o="fPdf" data-id="${esc(f.id)}">PDF</button>${L3('o_fiche') ? `<button class="btn sec s" data-o="fDel" data-id="${esc(f.id)}" style="color:var(--bad)">Supprimer</button>` : ''}</div></div>`).join('')}</div>` : '<p class="mut">Aucune fiche signée pour ce technicien. Utilisez « Fiche signature » ci-dessus.</p>'; })()}</div>`}
    <div class="card"><div class="row"><h2>${esc(st.tech)}</h2><span class="sp"></span><span class="mut">${Ls.length} ligne${Ls.length > 1 ? 's' : ''} · ${esc(st.filt)}</span></div>
    <table class="stack" style="margin-top:8px"><thead><tr><th>Outil</th><th>Métier réf.</th><th>Affect.</th><th>Qté</th><th>Entrée</th><th>Sortie</th><th>Statut</th><th>Lieu</th><th>Remarque</th><th></th></tr></thead><tbody>${Ls.map(a => { const c = CATM[a.ref]; return `<tr><td><b>${esc(c ? dsc(c) : (st.lang === 'NL' ? a.nl : a.fr) || a.ref)}</b>${!c ? ' <span class="tag s-retard">réf. absente de BD1</span>' : ''}${dup.has(a.tech + '|' + a.ref) && a.st === 'Actif' ? ' <span class="tag s-att">doublon actif</span>' : ''}<div class="mut">${esc(a.ref)} · ${esc(a.id)}</div></td><td>${esc(a.met || c?.fam || '—')}</td><td>${esc(a.aff || '—')}</td><td class="n">${esc(a.q)}</td><td>${fr(a.in)}</td><td>${fr(a.out)}</td><td><span class="tag ${a.st === 'Actif' ? 's-real' : 's-plan'}">${esc(a.st)}</span></td><td>${esc(a.lieu || '—')}</td><td>${esc(a.rem || '')}</td><td>${L2('o_tech') ? `<div class="row"><button class="btn sec s" data-o="affEdit" data-id="${esc(a.id)}">Modifier</button>${a.st === 'Actif' ? `<button class="btn sec s" data-o="affOut" data-id="${esc(a.id)}">Retirer</button>` : ''}</div>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="10" class="mut">Aucune affectation pour ce filtre.</td></tr>'}</tbody></table>
    <p class="mut">« Retirer » passe la ligne en « Sorti » avec la date du jour : l'historique est conservé. « Supprimer » (dans Modifier) est réservé aux erreurs de saisie.</p></div>${window.OUTS && OUTS.on() ? OUTS.epiCard(st.tech) : ''}`;
  }
  function addAff() {
    let f = { cat: '', scat: '', d2: '', mod: '', marque: '' }, mode = 'f', force = false;
    const base = () => CAT.filter(c => c.type !== 'Outil commun empruntable' && !c.arch);
    const lv = ['cat', 'scat', 'd2', 'mod', 'marque'], lab = { cat: 'Catégorie', scat: 'Sous-catégorie', d2: 'Description générique', mod: 'Référence / modèle', marque: 'Marque' };
    const draw = () => {
      let Lx = base(); const sel = {}; for (const k of lv) { sel[k] = [...new Set(Lx.map(c => c[k]).filter(Boolean))].sort(); if (f[k]) Lx = Lx.filter(c => c[k] === f[k]); }
      sheet(`<h2>Ajouter un outil au technicien</h2><p class="mut">${esc(st.tech)}</p><div class="tg"><button data-m="f" class="${mode === 'f' ? 'on' : ''}">Recherche par filtres</button><button data-m="d" class="${mode === 'd' ? 'on' : ''}">Recherche directe</button></div>
      ${mode === 'f' ? lv.map(k => `<div class="field"><label>${lab[k]}</label><select data-fk="${k}"><option value="">— tous —</option>${sel[k].map(o => `<option ${f[k] === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></div>`).join('') + `<div class="field"><label>Outil final (${Lx.length})</label><select id="afin">${Lx.slice(0, 300).map(c => `<option value="${esc(c.ref)}">${esc(dsc(c))}</option>`).join('')}</select></div>`
        : `<div class="field"><label>Description ${st.lang}</label><input id="adir" list="adl" placeholder="Tapez quelques lettres"><datalist id="adl">${base().map(c => `<option value="${esc(dsc(c))} · ${esc(c.ref)}">`).join('')}</datalist></div>`}
      <div class="f2"><div class="field"><label>Quantité</label><input id="aq" type="number" min="1" value="1"></div><div class="field"><label>Date d'entrée</label><input id="ad" type="date" value="${iso(TODAY)}"></div><div class="field"><label>Lieu</label><select id="al"><option></option>${L.lieux.map(x => `<option>${esc(x)}</option>`).join('')}</select></div><div class="field"><label>Remarque</label><input id="ar" placeholder="ex. n° de série"></div></div>
      <div id="aw"></div><div class="row" style="margin-top:14px"><button class="btn sec" data-x>Annuler</button><span class="sp"></span><button class="btn" data-ok>Ajouter</button></div>`);
      force = false;
    };
    draw();
    $('#modal').onchange = ev => { const k = ev.target.dataset.fk; if (k) { f[k] = ev.target.value; for (const x of lv.slice(lv.indexOf(k) + 1)) f[x] = ''; draw(); } };
    $('#modal').onclick = ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.m) { mode = b.dataset.m; draw(); return; }
      if ('x' in b.dataset) close();
      if ('ok' in b.dataset) {
        const ref = mode === 'f' ? $('#afin')?.value : ($('#adir').value.split(' · ').pop() || ''); const c = CATM[ref];
        if (!c) { $('#aw').innerHTML = '<div class="alert bad">Choisissez un outil du catalogue.</div>'; return; }
        const q = +$('#aq').value; if (!(q >= 1)) { $('#aw').innerHTML = '<div class="alert bad">La quantité doit être d\'au moins 1.</div>'; return; }
        if (!force && AFF.some(a => a.tech === st.tech && a.ref === ref && a.st === 'Actif')) { force = true; $('#aw').innerHTML = `<div class="alert w">${esc(st.tech)} a déjà cet outil en affectation active. Cliquez encore sur Ajouter pour enregistrer un exemplaire supplémentaire.</div>`; return; }
        AFF.unshift({ id: nid('AFF'), src: 'Ajout manuel', tech: st.tech, ref, fr: c.fr, nl: c.nl, met: c.fam, aff: c.aff || 'Individuel', q, in: $('#ad').value, out: null, st: 'Actif', lieu: $('#al').value || null, rem: $('#ar').value || null, cree: now(), modif: now() });
        close(); toast('Outil ajouté à ' + st.tech); render();
      }
    };
  }
  function editAff(a) {
    form({
      title: 'Modifier l\'affectation', sub: `${esc(a.id)} · source : ${esc(a.src || '—')} · créée ${esc(a.cree || '—')} · modifiée ${esc(a.modif || '—')}`, val: { ...a, desc: dsc(CATM[a.ref]) },
      fields: [{ k: 'desc', l: 'Outil', ro: true, full: true }, { k: 'tech', l: 'Technicien', t: 'select', o: techs() }, { k: 'q', l: 'Quantité', t: 'number', req: true }, { k: 'in', l: 'Date entrée', t: 'date' }, { k: 'out', l: 'Date sortie', t: 'date' }, { k: 'st', l: 'Statut', t: 'select', o: ['Actif', 'Sorti'] }, { k: 'lieu', l: 'Lieu', t: 'select', o: L.lieux, blank: true }, { k: 'rem', l: 'Remarque', full: true }],
      onSave: o => { if (o.q < 1) return 'Quantité invalide.'; if (o.st === 'Sorti' && !o.out) o.out = iso(TODAY); if (o.out && o.in && o.out < o.in) return 'La date de sortie précède la date d\'entrée.'; Object.assign(a, o, { modif: now() }); toast('Affectation mise à jour'); },
      onDel: L3('o_tech') ? () => confirm('Supprimer définitivement cette ligne ? À réserver aux erreurs de saisie : pour un outil rendu ou perdu, utilisez plutôt « Retirer ».', () => { AFF.splice(AFF.indexOf(a), 1); toast('Ligne supprimée'); }) : null
    });
  }
  function dotation() {
    const draw = () => {
      const Lx = CAT.filter(c => c.type !== 'Outil commun empruntable' && !c.arch && (c.fam === st.met || (st.only === 'Non' && (c.fam === 'Matériel général' || c.type === 'Matériel général'))));
      const deja = Lx.filter(c => AFF.some(a => a.tech === st.tech && a.ref === c.ref && a.st === 'Actif')); const add = Lx.filter(c => !deja.includes(c));
      const nMet = Lx.filter(c => c.fam === st.met).length;
      sheet(`<h2>Ajouter dotation métier</h2><p class="mut">${esc(st.tech)} · métier ${esc(st.met)} · uniquement matériel lié au métier : ${esc(st.only)}</p>
      <div class="formula">N = outils du métier + matériel général − déjà actifs = ${nMet} + ${Lx.length - nMet} − ${deja.length} = <b>${add.length}</b></div>
      ${add.length ? `<ul>${add.slice(0, 15).map(c => `<li>${esc(dsc(c))} <span class="mut">${esc(c.ref)}</span></li>`).join('')}</ul>${add.length > 15 ? `<p class="mut">+ ${add.length - 15} autres</p>` : ''}` : ''}
      ${CAT.filter(c => c.fam).length < 20 ? `<div class="alert w">Le champ « Famille métier » n'est rempli que pour ${CAT.filter(c => c.fam).length} outils sur ${CAT.length}. Complétez-le dans le Catalogue (filtre « lignes à corriger ») pour que la dotation métier soit utile.</div>` : ''}
      <div class="row" style="margin-top:14px"><button class="btn sec" data-x>Annuler</button><span class="sp"></span><button class="btn" data-ok ${add.length ? '' : 'disabled'}>Ajouter ${add.length} outil${add.length > 1 ? 's' : ''}</button></div>`);
      $('#modal').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; if ('x' in b.dataset) close(); if ('ok' in b.dataset) { add.forEach(c => AFF.unshift({ id: nid('DOT'), src: 'Dotation métier', tech: st.tech, ref: c.ref, fr: c.fr, nl: c.nl, met: c.fam, aff: 'Individuel', q: 1, in: iso(TODAY), out: null, st: 'Actif', lieu: null, rem: null, cree: now(), modif: now() })); close(); toast(add.length + ' outils ajoutés'); render(); } };
    };
    draw();
  }
  function signature() {
    const Ls = AFF.filter(a => a.tech === st.tech && (st.filt === 'Tous' || a.st === st.filt));
    sheet(`<h2>Fiche de remise / restitution d'outillage</h2><dl class="kv"><dt>Technicien</dt><dd>${esc(st.tech)}</dd><dt>Métier</dt><dd>${esc(st.met)}</dd><dt>Date impression</dt><dd>${fr(iso(TODAY))}</dd><dt>Afficher les outils</dt><dd>${esc(st.filt)}</dd><dt>Langue</dt><dd>${st.lang === 'NL' ? 'Néerlandais' : 'Français'}</dd></dl>
    <p>${st.lang === 'NL' ? 'Ondergetekende bevestigt de hieronder vermelde gereedschappen te hebben ontvangen of teruggegeven volgens de aangegeven informatie.' : 'Je soussigné(e) confirme avoir reçu ou restituer les outils repris ci-dessous selon les informations indiquées.'}</p>
    <div class="scroll" style="max-height:32vh;overflow:auto"><table><thead><tr><th>ID affectation</th><th>Réf.</th><th>Description</th><th>Qté</th><th>Entrée</th><th>Sortie</th><th>Statut</th><th>Remarque</th></tr></thead><tbody>${Ls.map(a => `<tr><td>${esc(a.id)}</td><td>${esc(a.ref)}</td><td>${esc(dsc(CATM[a.ref]))}</td><td class="n">${esc(a.q)}</td><td>${fr(a.in)}</td><td>${fr(a.out)}</td><td>${esc(a.st)}</td><td>${esc(a.rem || '')}</td></tr>`).join('')}</tbody></table></div>
    <div class="f2" style="margin-top:12px">${['Signature du technicien', 'Signature responsable'].map((t, k) => `<div><label class="mut">${t}</label><canvas data-sig="${k}" width="300" height="120" style="width:100%;height:120px;border:1px dashed var(--line);border-radius:10px;background:#fff;touch-action:none"></canvas></div>`).join('')}</div>
    <div class="row" style="margin-top:14px"><button class="btn sec" data-x>Fermer</button><button class="btn sec" data-clr>Effacer</button><span class="sp"></span><button class="btn" data-ok>Valider et archiver le PDF</button></div>`, true);
    const signed = [false, false];
    document.querySelectorAll('[data-sig]').forEach(c => { const g = c.getContext('2d'); g.lineWidth = 2.2; g.lineCap = 'round'; g.strokeStyle = '#0f1720'; let on = false; const pt = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; }; c.onpointerdown = e => { on = true; c.setPointerCapture(e.pointerId); g.beginPath(); g.moveTo(...pt(e)); }; c.onpointermove = e => { if (!on) return; g.lineTo(...pt(e)); g.stroke(); signed[+c.dataset.sig] = true; }; c.onpointerup = () => on = false; });
    $('#modal').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; if ('x' in b.dataset) close(); if ('clr' in b.dataset) { document.querySelectorAll('[data-sig]').forEach(c => c.getContext('2d').clearRect(0, 0, c.width, c.height)); signed[0] = signed[1] = false; } if ('ok' in b.dataset) { if (!signed[0] || !signed[1]) return toast('Les deux signatures sont nécessaires'); const cv = document.querySelectorAll('[data-sig]');
        const f = { id: nid('FS'), tech: st.tech, met: st.met, date: iso(TODAY), at: now(), filt: st.filt, lang: st.lang, par: me().name, sigT: cv[0].toDataURL('image/png'), sigR: cv[1].toDataURL('image/png'),
          rows: Ls.map(a => ({ id: a.id, ref: a.ref, desc: dsc(CATM[a.ref]) || a.fr || a.ref, q: a.q, in: a.in, out: a.out, st: a.st, rem: a.rem || '' })) };
        FICHES.unshift(f); close(); toast('Fiche signée et archivée'); viewFiche(f); rerender(); } };
  }

  const T_FR = 'Je soussigné(e) confirme avoir reçu ou restituer les outils repris ci-dessous selon les informations indiquées.';
  const T_NL = 'Ondergetekende bevestigt de hieronder vermelde gereedschappen te hebben ontvangen of teruggegeven volgens de aangegeven informatie.';
  const frd = d => d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : '';
  function viewFiche(f) {
    const nl = f.lang === 'NL';
    sheet(`<div style="background:#fff;color:#111;border:1px solid var(--line);border-radius:6px;padding:22px;box-shadow:0 4px 20px rgba(0,0,0,.08)">
      <div style="font:700 18px Barlow,Inter,sans-serif">${nl ? 'AFGIFTE- / TERUGGAVEFICHE GEREEDSCHAP' : 'FICHE DE REMISE / RESTITUTION D\'OUTILLAGE'}</div>
      <table style="margin-top:10px;font-size:13px;width:auto"><tbody>${[[nl ? 'Technicus' : 'Technicien', f.tech], [nl ? 'Beroep' : 'Métier', f.met], [nl ? 'Afdrukdatum' : 'Date impression', frd(f.date)], [nl ? 'Weergave' : 'Afficher les outils', f.filt], [nl ? 'Taal' : 'Langue', nl ? 'Nederlands' : 'Français'], ['N°', f.id]].map(r => `<tr><td style="color:#555;border:0;padding:2px 12px 2px 0">${esc(r[0])}</td><td style="border:0;padding:2px 0"><b>${esc(r[1])}</b></td></tr>`).join('')}</tbody></table>
      <p style="font-size:14px">${nl ? T_NL : T_FR}</p>
      <div class="scroll"><table style="font-size:12px;color:#111"><thead><tr>${['ID', 'Réf.', 'Description', 'Qté', 'Entrée', 'Sortie', 'Statut', 'Remarque'].map(h => `<th style="color:#555">${h}</th>`).join('')}</tr></thead><tbody>${f.rows.map(r => `<tr><td>${esc(r.id)}</td><td>${esc(r.ref)}</td><td>${esc(r.desc)}</td><td class="n">${esc(r.q)}</td><td>${frd(r.in)}</td><td>${frd(r.out)}</td><td>${esc(r.st)}</td><td>${esc(r.rem)}</td></tr>`).join('')}</tbody></table></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:16px;font-size:13px"><div>${nl ? 'Handtekening technicus' : 'Signature du technicien'} :<br><img src="${f.sigT}" alt="" style="width:100%;max-width:240px;border-bottom:1px solid #999"></div><div>${nl ? 'Handtekening verantwoordelijke' : 'Signature responsable'} :<br><img src="${f.sigR}" alt="" style="width:100%;max-width:240px;border-bottom:1px solid #999"></div></div>
      <p style="font-size:11px;color:#777;margin-top:12px">Signée le ${frd(f.date)} à ${esc(f.at.slice(11))} · encodée par ${esc(f.par)}</p></div>
      <div id="pdfmsg"></div><div class="row" style="margin-top:14px"><button class="btn sec" data-x>Fermer</button><span class="sp"></span><button class="btn" data-pdf>Télécharger le PDF</button></div>`, true);
    $('#modal').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; if ('x' in b.dataset) close(); if ('pdf' in b.dataset) savePdf(f); };
  }
  function buildPdf(f) {
    const { jsPDF } = window.jspdf; const doc = new jsPDF({ unit: 'mm', format: 'a4' }); const nl = f.lang === 'NL';
    const M = 14, W = 210 - 2 * M; let y = 18;
    if (window.OUTV && OUTV.LOGO.img()) { OUTV.LOGO.pdf(doc, 210 - M, 6, 14); y = 24; doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text(OUTV.LOGO.txt(), M, 12); }
    doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.text(nl ? 'AFGIFTE- / TERUGGAVEFICHE GEREEDSCHAP' : "FICHE DE REMISE / RESTITUTION D'OUTILLAGE", M, y); y += 9;
    doc.setFontSize(10);
    [[nl ? 'Technicus' : 'Technicien', f.tech], [nl ? 'Beroep' : 'Métier', f.met], [nl ? 'Afdrukdatum' : 'Date impression', frd(f.date)], [nl ? 'Weergave' : 'Afficher les outils', f.filt], [nl ? 'Taal' : 'Langue', nl ? 'Nederlands' : 'Français'], ['N°', f.id]].forEach(([k, v]) => { doc.setFont('helvetica', 'normal'); doc.text(k, M, y); doc.setFont('helvetica', 'bold'); doc.text(String(v), M + 42, y); y += 5.5; });
    y += 2; doc.setFont('helvetica', 'normal'); const tx = doc.splitTextToSize(nl ? T_NL : T_FR, W); doc.text(tx, M, y); y += tx.length * 5 + 3;
    const cols = [['ID', 34], ['Réf.', 21], ['Description', 50], ['Qté', 9], ['Entrée', 18], ['Sortie', 18], ['Statut', 13], ['Remarque', 19]];
    const head = () => { doc.setFillColor(235, 240, 248); doc.rect(M, y - 4, W, 6.5, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(8); let x = M; cols.forEach(([h, w]) => { doc.text(h, x + 1, y); x += w; }); y += 5; doc.setFont('helvetica', 'normal'); };
    head();
    f.rows.forEach(r => {
      const cells = [r.id, r.ref, r.desc, String(r.q), frd(r.in), frd(r.out), r.st, r.rem].map((v, i) => doc.splitTextToSize(String(v || ''), cols[i][1] - 2));
      const h = Math.max(...cells.map(c => c.length)) * 3.6 + 1.5;
      if (y + h > 250) { doc.addPage(); y = 18; head(); }
      let x = M; cells.forEach((c, i) => { doc.text(c, x + 1, y); x += cols[i][1]; });
      y += h; doc.setDrawColor(215); doc.line(M, y - 3, M + W, y - 3);
    });
    if (y > 225) { doc.addPage(); y = 20; }
    y += 6; doc.setFontSize(10); doc.text(nl ? 'Handtekening technicus :' : 'Signature du technicien :', M, y); doc.text(nl ? 'Handtekening verantwoordelijke :' : 'Signature responsable :', M + W / 2, y);
    doc.addImage(f.sigT, 'PNG', M, y + 2, 70, 28); doc.addImage(f.sigR, 'PNG', M + W / 2, y + 2, 70, 28);
    doc.setDrawColor(150); doc.line(M, y + 31, M + 75, y + 31); doc.line(M + W / 2, y + 31, M + W / 2 + 75, y + 31);
    const n = doc.getNumberOfPages(); for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(8); doc.setTextColor(120); doc.text(`Mini GMAO · ${f.id} · signée le ${frd(f.date)} à ${f.at.slice(11)} · page ${i}/${n}`, M, 290); doc.setTextColor(0); }
    return doc.output('blob');
  }
  async function savePdf(f) {
    const msg = t => { const m = $('#pdfmsg'); if (m) m.innerHTML = t; else toast(t.replace(/<[^>]+>/g, '')); };
    if (!window.jspdf) return msg('<div class="alert bad">Le générateur PDF n\'a pas pu être chargé.</div>');
    const name = `Fiche_outillage_${f.tech.replace(/[^\wÀ-ÿ-]+/g, '_')}_${f.date}.pdf`;
    let blob; try { blob = buildPdf(f); } catch (e) { return msg('<div class="alert bad">Erreur de génération du PDF.</div>'); }
    if (!DL) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); return msg('<div class="alert ok">PDF téléchargé : ' + esc(name) + '</div>'); }
    try { await DL.save({ filename: name, data: blob }); msg('<div class="alert ok">PDF enregistré : ' + esc(name) + '</div>'); }
    catch (e) { msg(e?.code === 'declined' ? '<div class="alert w">Téléchargement annulé.</div>' : e?.code === 'host_unavailable' ? '<div class="alert w">Cette application ne peut pas enregistrer de fichier : ouvrez la maquette dans un navigateur.</div>' : '<div class="alert bad">Téléchargement impossible (' + esc(e?.code || 'erreur') + ').</div>'); }
  }

  /* ---------- outillage commun + emprunts (BD3) ---------- */
  function loanForm(c, loan, intOpts) {
    const isNew = !loan; const v = loan || { ref: c.ref, desc: c.fr, qui: st.tech, sortie: iso(TODAY), prev: dIn(1), st: 'En cours', es: 'Bon', par: me().name };
    const ints = intOpts || C.openInts();
    form({
      title: isNew ? 'Nouvel emprunt' : (loan.st === 'En cours' ? 'Enregistrer le retour / modifier' : 'Modifier l\'emprunt'), sub: `${esc(v.ref)} · ${esc(dsc(CATM[v.ref]) || v.desc)}${!isNew ? ' · ' + esc(v.id) + ' · encodé ' + esc(v.enc || '') + ' par ' + esc(v.par || '') : ''}`, val: !isNew && v.st === 'En cours' ? { ...v, reel: iso(TODAY), st: 'Rendu', er: 'Bon' } : v,
      fields: [{ k: 'qui', l: 'Emprunteur', t: 'select', o: techs(), req: true }, { k: 'sortie', l: 'Date sortie', t: 'date', req: true }, { k: 'prev', l: 'Date retour prévue', t: 'date' }, { k: 'reel', l: 'Date retour réelle', t: 'date' }, { k: 'st', l: 'Statut emprunt', t: 'select', o: ['En cours', 'Rendu'] }, { k: 'es', l: 'État sortie', t: 'select', o: L.etats }, { k: 'er', l: 'État retour', t: 'select', o: L.etats, blank: true }, { k: 'int', l: 'N° d\'intervention / bon de travail (lié à l\'intervention)', t: 'combo', o: ints, full: true }, { k: 'com', l: 'Commentaire', full: true }],
      note: CATM[v.ref]?.etalReq === 'Oui' && CATM[v.ref].etal && dleft(CATM[v.ref].etal) < 0 ? 'Étalonnage dépassé : les mesures prises avec cet outil seront signalées comme non fiables.' : null,
      onSave: o => {
        if (o.st === 'Rendu' && !o.reel) o.reel = iso(TODAY); if (o.st === 'En cours') o.reel = null;
        if (o.int) { const it = C.findInt ? C.findInt(o.int) : null; o.intId = it ? it.id : (loan && loan.int === o.int ? loan.intId || null : null); if (it && String(o.int).trim() === it.ref) o.int = it.lab; } else o.intId = null;
        if (isNew && openLoan(v.ref)) return 'Cet outil est déjà emprunté.';
        if (isNew) { EMP.unshift({ id: nid('EMP'), enc: now(), ref: v.ref, desc: v.desc, par: me().name, ...o }); toast('Emprunt enregistré'); }
        else { Object.assign(loan, o); if (o.er) CATM[loan.ref].etat = o.er; toast(o.st === 'Rendu' ? (KO.includes(o.er) ? 'Retour enregistré · outil indisponible (' + o.er + ')' : 'Retour enregistré') : 'Emprunt modifié'); }
      },
      onDel: !isNew && L3('o_emp') ? () => confirm('Supprimer cet emprunt de l\'historique (BD3) ?', () => { EMP.splice(EMP.indexOf(loan), 1); toast('Emprunt supprimé'); }) : null
    });
  }
  function history(c) {
    const H = EMP.filter(e => e.ref === c.ref);
    sheet(`<h2>Historique · ${esc(dsc(c))}</h2><p class="mut">${esc(c.ref)} · ${H.length} mouvement${H.length > 1 ? 's' : ''}</p><div class="scroll"><table><thead><tr><th>ID</th><th>Emprunteur</th><th>Sortie</th><th>Retour prévu</th><th>Retour réel</th><th>Statut</th><th>État sortie</th><th>État retour</th><th>Intervention</th><th>Commentaire</th></tr></thead><tbody>${H.map(e => `<tr><td>${esc(e.id)}</td><td>${esc(e.qui)}</td><td>${fr(e.sortie)}</td><td>${fr(e.prev)}</td><td>${fr(e.reel)}</td><td>${esc(e.st)}</td><td>${esc(e.es || '')}</td><td>${esc(e.er || '')}</td><td>${e.intId ? `<button class="lnk" data-int="${esc(e.intId)}">${esc(e.int || 'intervention')}</button>` : esc(e.int || '')}</td><td>${esc(e.com || '')}</td></tr>`).join('') || '<tr><td colspan="10" class="mut">Aucun mouvement.</td></tr>'}</tbody></table></div><div class="row" style="margin-top:14px"><span class="sp"></span><button class="btn sec" data-x>Fermer</button></div>`, true);
    $('#modal').onclick = ev => { if (ev.target.closest('[data-x]')) close(); };
  }
  function tabCommun() {
    const T = communs(), mism = anomalies().mism;
    return `<div class="card"><div class="row"><h2>Outils communs empruntables</h2><span class="sp"></span>${L2('o_cat') ? '<button class="btn" data-o="comNew">+ Nouvel outil commun</button>' : ''}${L2('o_com') ? '<button class="btn sec" data-o="scan">Scanner un outil</button>' : ''}</div>
    <p class="mut">${T.filter(c => !c.ex).length} outils communs empruntables${T.some(c => c.ex) ? ' + ' + T.filter(c => c.ex).length + ' exemples' : ''}</p>
    <table class="stack" style="margin-top:8px"><thead><tr><th>Outil</th><th>Lieu</th><th>Disponibilité</th><th>État</th><th>Étalonnage</th><th></th></tr></thead><tbody>${T.map(c => { const [s, cl] = toolState(c); const o = openLoan(c.ref); return `<tr><td><b>${esc(dsc(c))}</b>${ex(c)}<div class="mut">${esc(c.ref)}${c.marque ? ' · ' + esc(c.marque) : ''}</div></td><td>${esc(c.lieu || '—')}</td><td><span class="tag ${cl}">${esc(s)}</span>${o ? `<div class="mut">retour prévu ${fr(o.prev)}</div>` : ''}${window.OUT3 ? OUT3.resBadge(c.ref) : ''}</td><td>${esc(c.etat || 'Bon')}</td><td>${c.etalReq === 'Oui' ? due(c.etal, 'Étal.') : '<span class="mut">non</span>'}</td><td><div class="row">${!L2('o_com') ? '' : o ? `<button class="btn s" data-o="ret" data-r="${esc(c.ref)}">Retour</button>` : KO.includes(c.etat) ? (L2('o_com') ? `<button class="btn sec s" data-o="fix" data-r="${esc(c.ref)}">Remettre en service</button>` : '') : `<button class="btn sec s" data-o="loan" data-r="${esc(c.ref)}">Emprunter</button>`}<button class="btn sec s" data-o="hist" data-r="${esc(c.ref)}">Historique</button>${L2('o_cat') ? `<button class="btn sec s" data-o="catEdit" data-r="${esc(c.ref)}">Modifier</button>` : ''}</div></td></tr>`; }).join('')}</tbody></table></div>
    ${mism.length ? `<div class="card"><h2>À trancher : ${mism.length} outils marqués « Commun » mais typés « Affectation technicien »</h2><p class="mut">Repris tels quels de BD1. Décidez pour chacun : outil commun empruntable, ou outil individuel.</p><table class="stack"><thead><tr><th>Outil</th><th>Affecté à</th><th></th></tr></thead><tbody>${mism.map(c => `<tr><td><b>${esc(dsc(c))}</b><div class="mut">${esc(c.ref)}</div></td><td>${esc(AFF.filter(a => a.ref === c.ref && a.st === 'Actif').map(a => a.tech).join(', ') || '—')}</td><td>${L2('o_cat') ? `<div class="row"><button class="btn s" data-o="toCom" data-r="${esc(c.ref)}">Rendre empruntable</button><button class="btn sec s" data-o="toInd" data-r="${esc(c.ref)}">Garder individuel</button></div>` : ''}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
  }
  function tabEmprunts() {
    const Ls = EMP.filter(e => st.empF === 'Tous' || e.st === st.empF);
    return `<div class="card"><div class="row"><h2>Emprunts (BD3)</h2><span class="sp"></span><div class="tg">${['Tous', 'En cours', 'Rendu'].map(x => `<button data-ef="${x}" class="${st.empF === x ? 'on' : ''}">${x}</button>`).join('')}</div></div>
    <p class="mut">${EMP.length} mouvement${EMP.length > 1 ? 's' : ''}</p>
    <div class="scroll"><table><thead><tr><th>ID</th><th>Encodage</th><th>Réf.</th><th>Description</th><th>Emprunteur</th><th>Sortie</th><th>Retour prévu</th><th>Retour réel</th><th>Statut</th><th>État sortie</th><th>État retour</th><th>Intervention</th><th>Commentaire</th><th>Encodé par</th><th></th></tr></thead><tbody>${Ls.map(e => `<tr><td>${esc(e.id)}${ex(e)}</td><td>${esc(e.enc || '')}</td><td>${esc(e.ref)}</td><td>${esc(dsc(CATM[e.ref]) || e.desc)}</td><td>${esc(e.qui)}</td><td>${fr(e.sortie)}</td><td>${fr(e.prev)}</td><td>${fr(e.reel)}</td><td><span class="tag ${e.st === 'Rendu' ? 's-real' : dleft(e.prev || e.sortie) < 0 ? 's-retard' : 's-att'}">${esc(e.st)}</span></td><td>${esc(e.es || '')}</td><td>${esc(e.er || '')}</td><td>${esc(e.int || '')}</td><td>${esc(e.com || '')}</td><td>${esc(e.par || '')}</td><td>${L2('o_emp') ? `<button class="btn sec s" data-o="empEdit" data-id="${esc(e.id)}">Modifier</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="15" class="mut">Aucun emprunt.</td></tr>'}</tbody></table></div></div>`;
  }

  /* ---------- EPI, EPC, consommables ---------- */
  const epiTypes = () => CAT.filter(c => c.cat === 'EPI / Sécurité' && !c.arch);
  function tabEPI() {
    if (!st.epiP) st.epiP = techs()[0];
    const Ls = EPID.filter(e => e.qui === st.epiP);
    return `<div class="card"><div class="row"><h2>EPI</h2><span class="sp"></span>${L2('o_cat') ? '<button class="btn sec" data-o="epiType">+ Nouveau type d\'EPI</button>' : ''}</div><p class="mut">${epiTypes().length} types d'EPI au catalogue (catégorie « EPI / Sécurité ») · dotations nominatives avec taille et renouvellement</p>
    <div class="f2"><div class="field"><label>Personne</label><select id="oepi">${techs().map(t => `<option value="${esc(t)}" ${t === st.epiP ? 'selected' : ''}>${esc(window.PERS ? PERS.label(t) : t)}</option>`).join('')}</select></div></div>
    ${L2('o_epi') ? '<button class="btn" data-o="epiNew" style="margin-top:10px">+ Remettre un EPI</button>' : ''}
    <table class="stack" style="margin-top:10px"><thead><tr><th>EPI</th><th>Taille</th><th>Remis le</th><th>Renouvellement</th><th>Remarque</th><th></th></tr></thead><tbody>${Ls.map(e => `<tr><td><b>${esc(dsc(CATM[e.ref]))}</b>${ex(e)}<div class="mut">${esc(e.ref)}</div></td><td>${esc(e.taille || '—')}</td><td>${fr(e.remis)}</td><td>${e.fin ? due(e.fin, 'Renouv.') : '<span class="mut">à l\'usure</span>'}</td><td>${esc(e.rem || '')}</td><td>${L2('o_epi') ? `<button class="btn sec s" data-o="epiEdit" data-id="${esc(e.id)}">Modifier</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="mut">Aucun EPI enregistré pour cette personne.</td></tr>'}</tbody></table></div>`;
  }
  function epiForm(e) {
    const isNew = !e; const v = e || { qui: st.epiP, ref: epiTypes()[0]?.ref, remis: iso(TODAY) };
    form({ title: isNew ? 'Remettre un EPI' : 'Modifier l\'EPI', val: { ...v, refx: v.ref ? dsc(CATM[v.ref]) + ' · ' + v.ref : '' }, fields: [{ k: 'qui', l: 'Personne', t: 'select', o: techs() }, { k: 'refx', l: 'EPI (catalogue)', t: 'select', o: epiTypes().map(c => dsc(c) + ' · ' + c.ref), req: true, full: true }, { k: 'taille', l: 'Taille' }, { k: 'remis', l: 'Date de remise', t: 'date', req: true }, { k: 'fin', l: 'Renouvellement / péremption', t: 'date' }, { k: 'rem', l: 'Remarque' }],
      onSave: o => { o.ref = o.refx.split(' · ').pop(); delete o.refx; if (isNew) { EPID.unshift({ id: nid('EPI'), ...o }); toast('EPI remis'); } else { Object.assign(e, o); toast('EPI modifié'); } },
      onDel: isNew || !L3('o_epi') ? null : () => confirm('Supprimer cette dotation d\'EPI ?', () => { EPID.splice(EPID.indexOf(e), 1); toast('Supprimé'); }) });
  }
  function tabEPC() {
    return `<div class="card"><div class="row"><h2>EPC</h2><span class="sp"></span>${L2('o_epc') ? '<button class="btn" data-o="epcNew">+ Nouvel EPC</button>' : ''}</div><p class="mut">Équipements de protection collective : consignation, balisage, extinction</p>
    <table class="stack" style="margin-top:8px"><thead><tr><th>EPC</th><th>Lieu</th><th>Qté</th><th>Contrôle</th><th>État</th><th></th></tr></thead><tbody>${EPC.map(e => `<tr><td><b>${esc(e.nom)}</b>${ex(e)}<div class="mut">${esc(e.ref || '')}${e.rem ? ' · ' + esc(e.rem) : ''}</div></td><td>${esc(e.lieu || '—')}</td><td class="n">${esc(e.q)}</td><td>${due(e.ctrl, 'Contrôle')}</td><td>${esc(e.etat || '')}</td><td>${L2('o_epc') ? `<button class="btn sec s" data-o="epcEdit" data-id="${esc(e.id)}">Modifier</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function epcForm(e) {
    const isNew = !e;
    form({ title: isNew ? 'Nouvel EPC' : 'Modifier l\'EPC', val: e || { q: 1, etat: 'Bon' }, fields: [{ k: 'nom', l: 'Désignation', req: true, full: true }, { k: 'ref', l: 'Référence' }, { k: 'lieu', l: 'Lieu', t: 'select', o: L.lieux, blank: true }, { k: 'q', l: 'Quantité', t: 'number', req: true }, { k: 'ctrl', l: 'Prochain contrôle', t: 'date' }, { k: 'etat', l: 'État', t: 'select', o: L.etats }, { k: 'rem', l: 'Remarque / local', full: true }],
      onSave: o => { if (isNew) { EPC.unshift({ id: nid('EPC'), ...o }); toast('EPC ajouté'); } else { Object.assign(e, o); toast('EPC modifié'); } },
      onDel: isNew || !L3('o_epc') ? null : () => confirm('Supprimer cet EPC ?', () => { EPC.splice(EPC.indexOf(e), 1); toast('Supprimé'); }) });
  }
  function tabCons() {
    return `<div class="card"><div class="row"><h2>Consommables</h2><span class="sp"></span>${L2('o_cons') ? '<button class="btn" data-o="consNew">+ Nouvel article</button>' : ''}</div>
    <table class="stack" style="margin-top:8px"><thead><tr><th>Article</th><th>Emplacement</th><th>Stock</th><th>Seuil</th><th>Mouvement</th><th></th></tr></thead><tbody>${CONS.map(x => `<tr><td><b>${esc(x.nom)}</b>${ex(x)}<div class="mut">${esc(x.ref)}</div></td><td>${esc(x.emp || '—')}</td><td class="n">${x.qte} ${esc(x.u)} ${x.qte < x.min ? '<span class="tag s-retard">sous le seuil</span>' : ''}</td><td class="n">${x.min}</td><td>${L2('o_cons') ? '' : '<span class="mut">—</span>'}<div class="row" ${L2('o_cons') ? '' : 'hidden'}><button class="btn sec s" data-o="consM" data-id="${esc(x.id)}" data-d="-1" aria-label="Sortie">−1</button><button class="btn sec s" data-o="consM" data-id="${esc(x.id)}" data-d="1" aria-label="Entrée">+1</button></div></td><td>${L2('o_cons') ? `<button class="btn sec s" data-o="consEdit" data-id="${esc(x.id)}">Modifier</button>` : ''}</td></tr>`).join('')}</tbody></table></div>
    <div class="card"><h2>Mouvements de stock</h2><p class="mut">Sorties depuis les interventions et les rondes, entrées et sorties manuelles.</p>${MVT.length ? `<table class="stack" style="margin-top:8px"><thead><tr><th>Date</th><th>Article</th><th>Qté</th><th>Reste</th><th>Par</th><th>Origine</th></tr></thead><tbody>${MVT.slice(0, 60).map(m => `<tr><td>${esc(m.at)}</td><td>${esc(m.nom)}</td><td class="n" style="color:${m.q < 0 ? 'var(--bad)' : 'var(--ok)'}">${m.q > 0 ? '+' : ''}${m.q} ${esc(m.u)}</td><td class="n">${m.reste}</td><td>${esc(m.qui)}</td><td>${m.intId ? `<button class="lnk" data-int="${esc(m.intId)}">${esc(m.src)}</button>` : esc(m.src)}</td></tr>`).join('')}</tbody></table>` : '<p class="mut">Aucun mouvement dans cette session.</p>'}</div>
`;
  }
  function consForm(x) {
    const isNew = !x;
    form({ title: isNew ? 'Nouvel article' : 'Modifier l\'article', val: x || { qte: 0, min: 0, u: 'pc' }, fields: [{ k: 'nom', l: 'Désignation', req: true, full: true }, { k: 'ref', l: 'Référence', req: true }, { k: 'emp', l: 'Emplacement', t: 'select', o: L.lieux, blank: true }, { k: 'qte', l: 'Stock', t: 'number', req: true }, { k: 'min', l: 'Seuil mini', t: 'number', req: true }, { k: 'u', l: 'Unité' }],
      onSave: o => { if (isNew) { CONS.unshift({ id: nid('C'), ...o }); toast('Article ajouté'); } else { Object.assign(x, o); toast('Article modifié'); } },
      onDel: isNew || !L3('o_cons') ? null : () => confirm('Supprimer cet article ?', () => { CONS.splice(CONS.indexOf(x), 1); toast('Supprimé'); }) });
  }

  /* ---------- listes ---------- */
  function tabListes() {
    const N = { metiers: 'Métiers', lieux: 'Lieux', etats: 'États', techniciens: 'Techniciens', statuts: 'Statuts', affectations: 'Affectations', langues: 'Langues', ouinon: 'Oui / Non' };
    const fixed = ['statuts', 'affectations', 'langues', 'ouinon'];
    return `<div class="card"><h2>Listes</h2><p class="mut">Valeurs des menus déroulants, reprises de l'onglet Listes. ${L2('o_list') ? 'Modifiables avec votre niveau d\'accès.' : 'Lecture seule pour ce profil.'}</p></div>` +
      Object.keys(N).map(k => `<div class="card"><div class="row"><h3>${N[k]}</h3><span class="mut">${L[k].length}</span></div><div class="row" style="margin-top:8px">${L[k].map((x, i) => `<span class="tag s-afaire" style="font-size:14px;padding:6px 10px">${esc(x)}${L2('o_list') && !fixed.includes(k) ? ` <button class="lx" data-o="lDel" data-l="${k}" data-i="${i}" aria-label="Retirer ${esc(x)}">×</button>` : ''}</span>`).join('')}</div>
      ${L2('o_list') && !fixed.includes(k) ? `<div class="row" style="margin-top:10px"><input id="ln_${k}" placeholder="Ajouter une valeur" style="flex:1;min-width:160px;border:1px solid var(--line);border-radius:10px;padding:10px;background:var(--card)"><button class="btn sec" data-o="lAdd" data-l="${k}">Ajouter</button></div>` : ''}</div>`).join('');
  }

  /* ---------- tableau de bord ---------- */
  function tabDash() {
    const a = anomalies();
    const late = EMP.filter(e => e.st === 'En cours' && dleft(e.prev || e.sortie) < 0), etal = CAT.filter(c => c.etalReq === 'Oui' && c.etal && dleft(c.etal) <= 30 && !c.arch), epi = EPID.filter(e => e.fin && dleft(e.fin) <= 30), epc = EPC.filter(e => e.ctrl && dleft(e.ctrl) <= 30), cons = CONS.filter(x => x.qte < x.min), ko = CAT.filter(c => KO.includes(c.etat));
    const it = (tag, cl, t, d, btn = '') => `<div class="item al"><span class="tag ${cl}">${tag}</span><div><b>${t}</b><div class="mut">${d}</div></div>${btn || '<span></span>'}</div>`;
    return `<div class="card"><h2>À traiter</h2><div class="list">
      ${late.map(e => it('Retour en retard', 's-retard', esc(dsc(CATM[e.ref]) || e.desc), `${esc(e.qui)} · retour prévu ${fr(e.prev)} (${-dleft(e.prev)} j de retard)`, L2('o_com') ? `<button class="btn sec" data-o="ret" data-r="${esc(e.ref)}">Retour</button>` : '')).join('')}
      ${etal.map(c => it('Étalonnage', dleft(c.etal) < 0 ? 's-retard' : 's-att', esc(dsc(c)), dleft(c.etal) < 0 ? 'dépassé depuis ' + (-dleft(c.etal)) + ' j' : 'dans ' + dleft(c.etal) + ' j · ' + fr(c.etal))).join('')}
      ${epi.map(e => it('EPI', dleft(e.fin) < 0 ? 's-retard' : 's-att', esc(dsc(CATM[e.ref])) + ' · ' + esc(e.qui), dleft(e.fin) < 0 ? 'périmé depuis ' + (-dleft(e.fin)) + ' j' : 'à renouveler dans ' + dleft(e.fin) + ' j')).join('')}
      ${epc.map(e => it('EPC', dleft(e.ctrl) < 0 ? 's-retard' : 's-att', esc(e.nom), 'contrôle ' + (dleft(e.ctrl) < 0 ? 'dépassé' : 'dans ' + dleft(e.ctrl) + ' j'))).join('')}
      ${cons.map(x => it('Stock', 's-retard', esc(x.nom), `${x.qte} ${esc(x.u)} pour un seuil de ${x.min}`)).join('')}
      ${ko.map(c => it(esc(c.etat), 's-retard', esc(dsc(c)), 'outil indisponible')).join('')}
    </div></div>
    <div class="card"><h2>Qualité des données du classeur</h2><p class="mut">Tout est importé tel quel ; ces lignes sont à corriger dans l'outil.</p><div class="list">
      ${it('Incohérence', 's-att', a.mism.length + ' outils « Commun » typés « Affectation technicien »', 'à trancher : empruntable ou individuel', '<button class="btn sec" data-o="go" data-t="2">Trancher</button>')}
      ${it('Catalogue', 's-att', a.nofam + ' outils sans famille métier', 'nécessaire pour la dotation métier', '<button class="btn sec" data-o="goAnom">Compléter</button>')}
      ${it('Doublons', 's-att', a.dupKeys.length + ' doublons actifs', 'même technicien, même référence : vrai 2e exemplaire ou erreur ?', `<button class="btn sec" data-o="goDup">Voir</button>`)}
      ${it('Références', 's-retard', a.miss.length + ' affectations sans référence BD1 · ' + a.dref.length + ' référence en double (' + esc(a.dref.join(', ')) + ')', esc(a.miss.map(x => x.ref + ' (' + x.tech + ')').join(', ')))}
      ${it('À classer', 's-att', a.acl.length + ' outils « À classer »', esc(a.acl.map(c => c.fr).join(', ')), '<button class="btn sec" data-o="goAnom">Classer</button>')}
    </div></div>`;
  }
  const langT = () => `<div class="tg"><button data-lg="FR" class="${st.lang === 'FR' ? 'on' : ''}">FR</button><button data-lg="NL" class="${st.lang === 'NL' ? 'on' : ''}">NL</button></div>`;

  /* ---------- rendu + événements ---------- */
  /* B3.46 : nouveau catalogue (articles), exemplaires et réglages (outil2.js) dès que le script 25 est exécuté */
  const V2 = () => window.OUT2 && OUT2.ready();
  const V2s = () => V2() && OUT2.stockReady(); /* B3.47 : script 26 exécuté */
  const V3 = () => V2() && window.OUT3 && OUT3.on(); /* B3.48 : script 27 exécuté */
  const lab = t => typeof t[0] === 'function' ? t[0]() : t[0];
  const ALLTABS = [['Tableau de bord', () => V3() ? OUT3.tabDash() : tabDash(), 'o_dash'], ['Par technicien', tabTech, 'o_tech'], ['Outillage commun', tabCommun, 'o_com'], ['Emprunts', tabEmprunts, 'o_emp'], ['Catalogue', () => V2() ? OUT2.tabCatalogue() : tabCatalogue(), 'o_cat'], ['Matériel', () => OUT2.tabExemplaires(), 'o_cat', () => V2() && !(window.OUTS && OUTS.on() && lv('o_cons') >= 1 && OUT2.stockOn())], ['EPI', () => window.OUTS && OUTS.on() ? OUTS.epiCard(OUTS.epiP() || techs()[0], true) : tabEPI(), 'o_epi', () => !(window.OUTS && OUTS.on() && lv('o_tech') >= 1)], ['EPC', tabEPC, 'o_epc', () => !(window.OUTS && OUTS.epcDone())], [() => V2s() ? 'Stock' : 'Consommables', () => V2s() ? (OUT2.stockOn() ? OUT2.tabStock() : OUT2.initBanner() + tabCons()) : tabCons(), 'o_cons'], ['Commandes', () => OUT3.tabCommandes(), 'o_cons', () => V3()], ['Réglages', () => V2() ? OUT2.tabReglages(tabListes) : tabListes(), 'o_list']];
  function render() {
    const late = EMP.filter(e => e.st === 'En cours' && dleft(e.prev || e.sortie) < 0).length;
    const TABS = ALLTABS.filter(t => lv(t[2]) >= 1 && (!t[3] || (typeof t[3] === 'function' ? t[3]() : V2()))); if (!TABS.length) { $('#main').innerHTML = '<h1>Magasin</h1><div class="alert w">Votre profil n\'a accès à aucune partie de l\'outillage.</div>'; return; } if (st.tab >= TABS.length) st.tab = 0;
    document.body.classList.add('owide');
    $('#main').innerHTML = `<div class="row" style="gap:10px;flex-wrap:wrap;align-items:center"><h1 style="margin-right:auto">Magasin</h1>${window.OUTR ? OUTR.meChip() : ''}</div>
    ${lv('o_cat') < 2 ? '<div class="alert w">Accès limité : vous voyez uniquement ce que votre profil autorise. Les droits se règlent dans Paramètres.</div>' : ''}
    ${V3() ? '' : `<div class="grid" style="margin-top:12px"><div class="kpi"><b>${AFF.filter(a => a.st === 'Actif').length}</b><span>outils attribués (actifs)</span></div><div class="kpi"><b>${EMP.filter(e => e.st === 'En cours').length}</b><span>emprunts en cours</span></div><div class="kpi"><b style="color:var(--bad)">${late}</b><span>retours en retard</span></div><div class="kpi"><b style="color:var(--org)">${anomalies().mism.length + anomalies().dupKeys.length + anomalies().miss.length}</b><span>lignes à corriger</span></div></div>`}
    
    <div class="tabs">${TABS.map((t, k) => `<button data-ot="${k}" class="${k === st.tab ? 'on' : ''}">${lab(t)}</button>`).join('')}</div><div id="otc">${TABS[st.tab][1]()}</div>`;
    bind();
  }
  function bind() {
    if (window.OUT2) OUT2.bind(); if (window.OUT3) OUT3.bind();
    const on = (id, fn) => { const e = $('#' + id); if (e) e.onchange = () => { fn(e); render(); }; };
    on('olang', e => st.lang = e.value[0] === 'N' ? 'NL' : 'FR'); on('otech', e => st.tech = e.value); on('omet', e => st.met = e.value); on('ofilt', e => st.filt = e.value); on('oonly', e => st.only = e.value);
    on('oq', e => { st.q = e.value.toLowerCase(); st.lim = 50; }); on('ocat', e => { st.cat = e.value; st.scat = ''; }); on('oscat', e => st.scat = e.value); on('otype', e => st.type = e.value); on('oanom', e => st.anom = e.checked); on('oepi', e => st.epiP = e.value);
    $('#main').onclick = ev => {
      const b5 = ev.target.closest('[data-o5]'); if (b5 && window.OUTX) return void OUTX.click(b5.dataset.o5, b5);
      const b3 = ev.target.closest('[data-o3]'); if (b3 && window.OUT3) return OUT3.click(b3);
      const b2 = ev.target.closest('[data-o2]'); if (b2 && window.OUT2) return OUT2.click(b2);
      const b = ev.target.closest('[data-ot],[data-o],[data-lg],[data-ef]'); if (!b) return;
      if (b.dataset.ot) { st.tab = +b.dataset.ot; return render(); }
      if (b.dataset.lg) { st.lang = b.dataset.lg; return render(); }
      if (b.dataset.ef) { st.empF = b.dataset.ef; return render(); }
      const o = b.dataset.o, c = CATM[b.dataset.r];
      const A = {
        catNew: () => V2() ? OUT2.artForm(null) : catForm(null), catEdit: () => catForm(c), comNew: () => V2() ? OUT2.artForm(null, { type: 'Outil' }) : catForm(null, { type: 'Outil commun empruntable', aff: 'Commun', lieu: 'Atelier général' }), epiType: () => V2() ? OUT2.artForm(null, { type: 'EPI', categorie: 'EPI / Sécurité' }) : catForm(null, { cat: 'EPI / Sécurité', scat: 'Protection individuelle' }),
        more: () => { st.lim += 50; render(); }, add: addAff, dot: dotation, sign: signature, fDel: () => { const f = FICHES.find(x => x.id === b.dataset.id); confirm(`Supprimer la fiche signée du ${fr(f.date)} (${f.rows.length} outils, ${esc(f.id)}) ? La suppression est tracée dans le journal.`, () => { FICHES.splice(FICHES.indexOf(f), 1); C.log('Fiche signée supprimée', f.id + ' · ' + f.tech); toast('Fiche supprimée'); }, 'Supprimer'); },
        fView: () => viewFiche(FICHES.find(f => f.id === b.dataset.id)), fPdf: () => savePdf(FICHES.find(f => f.id === b.dataset.id)),
        affEdit: () => editAff(AFF.find(a => a.id === b.dataset.id)),
        affOut: () => { const a = AFF.find(x => x.id === b.dataset.id); a.st = 'Sorti'; a.out = iso(TODAY); a.modif = now(); toast('Outil retiré · historique conservé'); render(); },
        loan: () => loanForm(c), ret: () => loanForm(c, openLoan(c.ref)), hist: () => history(c),
        fix: () => { c.etat = 'Bon'; toast('Remis en service'); render(); },
        scan: () => { if (V2()) return OUT2.scan(OUT2.openCode); const T = communs(); const x = T[Math.floor(Math.random() * T.length)]; toast('QR lu : ' + x.fr); openLoan(x.ref) ? loanForm(x, openLoan(x.ref)) : KO.includes(x.etat) ? toast('Outil indisponible : ' + x.etat) : loanForm(x); },
        toCom: () => { c.type = 'Outil commun empruntable'; c.aff = 'Commun'; toast('Outil rendu empruntable'); render(); },
        toInd: () => { c.aff = 'Individuel'; toast('Outil gardé individuel'); render(); },
        empEdit: () => { const e = EMP.find(x => x.id === b.dataset.id); loanForm(CATM[e.ref], e); },
        epiNew: () => epiForm(null), epiEdit: () => epiForm(EPID.find(x => x.id === b.dataset.id)),
        epcNew: () => epcForm(null), epcEdit: () => epcForm(EPC.find(x => x.id === b.dataset.id)),
        consNew: () => consForm(null), consEdit: () => consForm(CONS.find(x => x.id === b.dataset.id)),
        consM: () => { const x = CONS.find(y => y.id === b.dataset.id); const d = +b.dataset.d; x.qte = Math.max(0, x.qte + d); MVT.unshift({ at: now(), ref: x.ref, nom: x.nom, q: d, u: x.u, qui: me().name, src: d > 0 ? 'Entrée manuelle' : 'Sortie manuelle', intId: null, reste: x.qte }); render(); },
        lAdd: () => { const k = b.dataset.l, v = $('#ln_' + k).value.trim(); if (!v) return; if (L[k].includes(v)) return toast('Valeur déjà présente'); L[k].push(v); toast('Ajouté à la liste'); render(); },
        lDel: () => { const k = b.dataset.l, v = L[k][+b.dataset.i]; const inUse = k === 'techniciens' ? AFF.some(a => a.tech === v && a.st === 'Actif') : k === 'metiers' ? CAT.some(c => c.fam === v) : k === 'lieux' ? CAT.some(c => c.lieu === v) || AFF.some(a => a.lieu === v) : false; confirm(`Retirer « ${esc(v)} » de la liste ?${inUse ? ' <b>Cette valeur est encore utilisée</b> : les lignes existantes la gardent, mais elle ne sera plus proposée.' : ''}`, () => L[k].splice(+b.dataset.i, 1), 'Retirer'); },
        go: () => { st.tab = +b.dataset.t; render(); }, goAnom: () => { st.tab = 4; st.anom = true; if (V2()) OUT2.setAnom(true); render(); },
        goDup: () => { const k = anomalies().dupKeys[0]; if (k) { st.tab = 1; st.tech = k.split('|')[0]; st.filt = 'Actif'; } render(); }
      };
      A[o] && A[o]();
    };
  }

  /* ---------- API pour les interventions ---------- */
  return {
    _dump: () => ({ CAT, AFF, EMP, EPID, EPC, CONS, L, MVT, FICHES }),
    techList: () => techs(), newAff: x => { const a = { id: nid('AFF'), src: 'Stock', aff: 'Individuel', q: 1, in: iso(TODAY), out: null, st: 'Actif', lieu: null, rem: null, cree: now(), modif: now(), ...x }; AFF.unshift(a); return a; }, closeAff: a => { if (a && a.st === 'Actif') { a.st = 'Sorti'; a.out = iso(TODAY); a.modif = now(); } },
    /* B3.46 : le nouveau catalogue recopie ici ses articles « à l'unité » pour les écrans pas encore migrés */
    catPut: o => { let c = CATM[o.ref]; if (c) Object.assign(c, o); else { c = { d2: o.fr, lieu: null, type: 'Affectation technicien', aff: 'Individuel', etat: 'Bon', etal: null, arch: false, ...o }; CAT.unshift(c); CATM[c.ref] = c; } return c; },
    init, render, _build: f => buildPdf(f), _fiches: () => FICHES,
    availableCommun: () => communs().filter(c => !openLoan(c.ref) && !KO.includes(c.etat)).map(c => ({ ref: c.ref, nom: c.fr })),
    openLoanForm: ref => { const c = CATM[ref], l = openLoan(ref); if (c && l) loanForm(c, l); else toast('Emprunt introuvable'); }, curTech: () => st.tech, anomCounts: () => { const a = anomalies(); return { miss: a.miss.length, dup: a.dupKeys.length }; },
    goTab: name => { if (name === 'Matériel' && window.OUTS && OUTS.on() && lv('o_cons') >= 1 && OUT2.stockOn()) { OUT2._x().st.sv = 'mat'; name = 'Stock'; } const TABS = ALLTABS.filter(t => lv(t[2]) >= 1 && (!t[3] || (typeof t[3] === 'function' ? t[3]() : V2()))); const i = TABS.findIndex(t => lab(t) === name); if (i >= 0 && (i !== st.tab || name === 'Stock')) { st.tab = i; render(); } },
    consList: () => window.OUT2 && OUT2.stockOn() ? OUT2.consList() : CONS.map(x => ({ ref: x.ref, nom: x.nom, qte: x.qte, u: x.u, min: x.min })),
    take: (ref, q, m) => { if (window.OUT2 && OUT2.stockOn()) return OUT2.take(ref, q, m); const x = CONS.find(y => y.ref === ref); if (x) { x.qte = Math.max(0, x.qte - q); MVT.unshift({ at: now(), ref, nom: x.nom, q: -q, u: x.u, qui: m?.qui || me().name, src: m?.src || 'Manuel', intId: m?.intId || null, reste: x.qte }); } return x; },
    techNames: () => [...new Set(AFF.map(a => a.tech).filter(Boolean))].sort(),
    affCount: n => AFF.filter(a => a.tech === n && a.st === 'Actif').length,
    communList: () => communs().filter(c => !KO.includes(c.etat)).map(c => { const o = openLoan(c.ref); return { ref: c.ref, nom: c.fr, dispo: !o, qui: o?.qui || '' }; }),
    loansForInt: intId => EMP.filter(e => e.intId === intId).map(e => ({ ...e, nom: CATM[e.ref]?.fr || e.desc, etatOutil: CATM[e.ref]?.etat || null })),
    borrow: (ref, qui, intId, intLabel) => { const c = CATM[ref]; if (!c || openLoan(ref)) return null; const e = { id: nid('EMP'), enc: now(), ref, desc: c.fr, qui, sortie: iso(TODAY), prev: iso(TODAY), reel: null, st: 'En cours', es: 'Bon', er: null, int: intLabel, intId, com: '', par: qui }; EMP.unshift(e); return c; },
    openForInt: intId => EMP.filter(e => e.intId === intId && e.st === 'En cours').map(e => ({ ref: e.ref, nom: CATM[e.ref]?.fr || e.desc })),
    isOpen: ref => !!openLoan(ref),
    returnTool: ref => { const c = CATM[ref]; const o = openLoan(ref); if (c && o) loanForm(c, o); }
  };
})();
