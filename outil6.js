/* Mini GMAO · Outillage V3 (B3.55) — stock unique
   - où se trouve chaque matériel numéroté (lieu, véhicule, technicien, prêt, société, équipement, sorti) et « Déplacer »
   - parcours complet d'un matériel (entrée, attributions, emprunts, déplacements, contrôles, sortie)
   - EPI : remise à une personne = sortie de stock avec la taille + dotation nominative (renouvellement)
   - reprise unique des anciens EPC dans le nouveau catalogue
   Rien n'est supprimé : les anciennes tables restent lues. */
window.OUTS = (() => {
  let C = null, $, esc, fr, iso, TODAY, toast;
  const X = () => OUT2._x();
  const on = () => !!(window.OUT2 && OUT2.ready() && X().D.v30);
  const O = () => (window.OUT ? OUT._dump() : { AFF: [], EMP: [], EPID: [], EPC: [], CAT: [] });
  const lv = k => (C && C.lv ? C.lv(k) : 0), can = k => !!(C && C.can && C.can(k));
  const today = () => iso(TODAY);
  const dl = d => Math.round((new Date(d + 'T00:00') - new Date(today() + 'T00:00')) / 864e5);
  const addMonths = (d, m) => { if (!d || !m) return null; const x = new Date(d + 'T12:00'); x.setMonth(x.getMonth() + +m); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
  function init(ctx) { C = ctx; ({ $, esc, fr, iso, TODAY, toast } = ctx); }

  /* ================= emplacements ================= */
  const VEH = ['Camionnette', 'Véhicule'];
  const ET = { Lieu: '🏬', 'Véhicule': '🚐', Technicien: '👷', 'Prêt': '🤝', 'Société': '🏢', 'Équipement': '⚙️', Sorti: '⛔', Inconnu: '❓' };
  const ETLAB = { Lieu: 'Lieu de stockage', 'Véhicule': 'Véhicule', Technicien: 'Technicien', 'Prêt': 'Prêté (emprunt)', 'Société': 'Chez une société', 'Équipement': 'Sur un équipement', Sorti: 'Sorti (rebut, perte…)', Inconnu: 'Emplacement inconnu' };
  const isVeh = l => !!l && (VEH.includes(l.type) || (!l.type && /v[ée]hicule|camionnette|camion\b|fourgon/i.test(l.nom || '')));
  function affOf(e) { if (!e.ancienne_affectation) return null; const a = O().AFF.find(x => x.id === e.ancienne_affectation); return a && a.st === 'Actif' ? a : null; }
  function loanOf(e) { const a = X().art(e.article_id); if (!a || !a.ancienne_ref) return null; return O().EMP.find(l => l.ref === a.ancienne_ref && l.st === 'En cours') || null; }
  function empOf(e) {
    if (e.date_sortie) return { type: 'Sorti', lib: e.motif_sortie || 'sorti', since: e.date_sortie };
    const ln = loanOf(e); if (ln && e.usage === 'Commun') return { type: 'Prêt', lib: ln.qui, since: ln.sortie, loan: ln };
    if (e.indispo) { const m = String(e.remarque || '').match(new RegExp(e.indispo + ' chez ([^·:]+)')); return { type: 'Société', lib: e.indispo + (m ? ' · ' + m[1].trim() : ''), since: e.indispo_depuis }; }
    if (e.emp_type && e.emp_type !== 'Lieu' && e.emp_type !== 'Véhicule') { const af = e.emp_type === 'Technicien' ? affOf(e) : null; return { type: e.emp_type, lib: e.emp_lib || '', id: e.emp_id, aff: af && af.tech === e.emp_lib ? af : null }; }
    const af = affOf(e); if (af && (!e.emp_type || e.emp_type === 'Technicien')) return { type: 'Technicien', lib: af.tech, since: af.in, aff: af };
    const l = X().lieu(e.lieu_id); if (l) return { type: isVeh(l) ? 'Véhicule' : 'Lieu', lib: l.nom, id: l.id };
    return { type: 'Inconnu', lib: '' };
  }
  const empTxt = e => { const p = empOf(e); return `${ET[p.type]} ${p.type === 'Inconnu' ? 'Inconnu' : esc(p.lib || p.type)}`; };
  const empCell = e => { const p = empOf(e); return `<span title="${esc(ETLAB[p.type])}">${ET[p.type]}</span> ${p.type === 'Inconnu' ? '<span class="tag s-att">inconnu</span>' : esc(p.lib || '')}<div class="mut">${esc(ETLAB[p.type])}</div>`; };
  const people = () => { const P = (window.PERS && PERS._dump ? PERS._dump() : []).filter(p => p.actif !== false && p.aff).map(p => p.aff); return [...new Set([...P, ...(window.OUT && OUT.techList ? OUT.techList() : [])])].sort((a, b) => a.localeCompare(b, 'fr')); };
  const pid = n => ((window.PERS && PERS._dump ? PERS._dump() : []).find(p => p.aff === n) || {}).id || null;
  const eqList = () => (C.EQ ? C.EQ() : []).filter(q => q.statut !== 'Hors service' && q.statut !== 'Supprimé');
  const eqLab = q => (C.eqCode ? C.eqCode(q) : q.id) + ' · ' + q.nom;

  function moveForm(e, back) {
    const x = X(), a = x.art(e.article_id) || {}, cur = empOf(e);
    const goBack = () => (back ? back() : x.close());
    if (cur.type === 'Sorti') return toast('Ce matériel est sorti : remettez-le d\'abord en service (date de sortie vide).');
    if (cur.type === 'Prêt') return toast('Ce matériel est prêté à ' + cur.lib + ' : enregistrez d\'abord le retour de l\'emprunt.');
    const T = ['Lieu', 'Véhicule', 'Technicien', 'Société', 'Équipement'];
    const lieux = x.D.LST.filter(l => l.actif !== false && !isVeh(l)), veh = x.D.LST.filter(l => l.actif !== false && isVeh(l));
    const sel = cur.type === 'Société' || cur.type === 'Inconnu' ? 'Lieu' : cur.type;
    const target = t => t === 'Lieu' ? `<select id="mv_to">${x.opt(lieux.map(l => [l.id, l.nom]), e.lieu_id, true)}</select>`
      : t === 'Véhicule' ? (veh.length ? `<select id="mv_to">${x.opt(veh.map(l => [l.id, l.nom]), e.lieu_id, true)}</select>` : '<div class="alert w">Aucun véhicule : créez-le dans Réglages › Lieux de stockage avec le type « Véhicule » ou « Camionnette ».</div>')
      : t === 'Technicien' ? `<select id="mv_to">${x.opt(people(), cur.type === 'Technicien' ? cur.lib : '', true)}</select>`
      : t === 'Société' ? `<select id="mv_to">${x.fouOpts(null, true)}</select>`
      : `<input id="mv_to" list="mv_eql" placeholder="Code ou nom de l'équipement"><datalist id="mv_eql">${eqList().slice(0, 3000).map(q => `<option value="${esc(eqLab(q))}">`).join('')}</datalist>`;
    const draw = t => {
      x.sheet(`<h2>📍 Déplacer · ${esc(e.id)}</h2><p class="mut">${esc(a.fr || '')}. Actuellement : <b>${empTxt(e)}</b>${cur.since ? ' depuis le ' + fr(cur.since) : ''}.</p>
        <div class="f2">${x.fld('mv_t', 'Vers', `<select id="mv_t">${x.opt(T.map(k => [k, ET[k] + ' ' + ETLAB[k]]), t)}</select>`)}<div class="field" id="mv_tob"><label for="mv_to">${esc(ETLAB[t])}</label>${target(t)}</div>
          ${x.fld('mv_d', 'Date', x.inp('mv_d', today(), 'date'))}${x.fld('mv_r', 'Remarque', x.inp('mv_r', ''))}</div>
        ${t === 'Société' ? '<p class="mut">Pour un étalonnage ou une réparation avec date de retour, utilisez plutôt « Envoyer en étalonnage / réparation » : le retour attendu est alors suivi.</p>' : ''}
        ${t === 'Technicien' && a.ancienne_ref ? '<p class="mut">La ligne apparaît aussi dans « Par technicien » (fiche de remise et liste à récupérer au départ).</p>' : ''}
        <div id="mv_w"></div><div class="row" style="margin-top:14px;gap:8px"><button class="btn sec" data-o6="mvx">Annuler</button><span class="sp"></span><button class="btn" data-o6="mvok">Déplacer</button></div>`);
      $('#mv_t').onchange = () => draw($('#mv_t').value);
      $('#modal').onclick = null;
      S.mv = { e, back, t };
    };
    draw(sel);
  }
  function moveSave() {
    const x = X(), { e, back, t } = S.mv, a = x.art(e.article_id) || {}, cur = empOf(e), w = m => { $('#mv_w').innerHTML = `<div class="alert bad">${esc(m)}</div>`; };
    const v = ($('#mv_to') || {}).value || '', d = x.val('mv_d') || today(), rem = x.val('mv_r');
    let lib = '', id = null, lieuId = undefined;
    if (t === 'Lieu' || t === 'Véhicule') { const l = x.lieu(v); if (!l) return w('Choisissez le ' + (t === 'Lieu' ? 'lieu' : 'véhicule') + '.'); lib = l.nom; id = l.id; lieuId = l.id; }
    else if (t === 'Technicien') { if (!v) return w('Choisissez le technicien.'); lib = v; id = pid(v); }
    else if (t === 'Société') { const s = x.fou(v); if (!s) return w('Choisissez la société.'); lib = s.nom; id = s.id; }
    else { const q = eqList().find(q => eqLab(q) === v.trim() || (C.eqCode && C.eqCode(q) === v.trim())); if (!q) return w('Choisissez un équipement dans la liste.'); lib = eqLab(q); id = String(q.id); }
    if (cur.type === t && (cur.lib === lib)) return w('Le matériel est déjà à cet endroit.');
    /* attributions « Par technicien » gardées cohérentes */
    if (cur.aff && !(t === 'Technicien' && cur.aff.tech === lib)) OUT.closeAff(cur.aff);
    if (t === 'Technicien' && !(cur.aff && cur.aff.tech === lib) && a.ancienne_ref && window.OUT && OUT.newAff) {
      const c = O().CAT.find(k => k.ref === a.ancienne_ref) || {};
      const af = OUT.newAff({ tech: lib, ref: a.ancienne_ref, fr: c.fr || a.fr, nl: c.nl || a.nl || '', met: c.fam || a.famille || '', in: d, rem: 'Matériel ' + e.id });
      e.ancienne_affectation = af.id;
    }
    const m = x.addMvt({ article_id: e.article_id, exemplaire_id: e.id, type: 'Déplacement', qte: 0, lieu_id: lieuId || null, origine: 'Matériel', lien: e.id, de_lib: ETLAB[cur.type] + (cur.lib ? ' : ' + cur.lib : ''), vers_type: t, vers_lib: lib, personne: t === 'Technicien' ? lib : null, remarque: rem || null, at: d === today() ? x.nowTs() : d + 'T12:00:00' });
    e.emp_type = t; e.emp_id = id; e.emp_lib = lib; if (lieuId) e.lieu_id = lieuId; e.modif = x.nowTs();
    if (t === 'Technicien' && window.NTF && NTF.send) NTF.send(lib, { type: 'Matériel', titre: 'Matériel attribué : ' + (a.fr || e.id), texte: e.id + (rem ? ' · ' + rem : ''), lien: 'exe:' + e.id });
    if (C.log) C.log('Outillage', `Déplacement ${e.id} : ${m.de_lib} → ${ETLAB[t]} : ${lib}`);
    x.rer(); toast('Déplacé : ' + lib);
    if (back) back(`${ET[t]} Déplacé vers ${ETLAB[t].toLowerCase()} : ${lib} (avant : ${m.de_lib})`); else x.exeForm(e);
  }

  /* remise directe à un technicien (retrait d'une demande d'achat) */
  function assignTech(e, name, rem) {
    const x = X(), a = x.art(e.article_id) || {}, cur = empOf(e);
    if (cur.aff && cur.aff.tech !== name) OUT.closeAff(cur.aff);
    if (!(cur.aff && cur.aff.tech === name) && a.ancienne_ref && window.OUT && OUT.newAff) { const c = O().CAT.find(k => k.ref === a.ancienne_ref) || {}; const af = OUT.newAff({ tech: name, ref: a.ancienne_ref, fr: c.fr || a.fr, nl: c.nl || a.nl || '', met: c.fam || a.famille || '', in: today(), rem: 'Matériel ' + e.id }); e.ancienne_affectation = af.id; }
    x.addMvt({ article_id: e.article_id, exemplaire_id: e.id, type: 'Déplacement', qte: 0, lieu_id: null, origine: 'Matériel', lien: e.id, de_lib: ETLAB[cur.type] + (cur.lib ? ' : ' + cur.lib : ''), vers_type: 'Technicien', vers_lib: name, personne: name, remarque: rem || null });
    e.emp_type = 'Technicien'; e.emp_id = pid(name); e.emp_lib = name; e.modif = x.nowTs();
  }
  /* ================= parcours d'un matériel ================= */
  function parcours(e) {
    const x = X(), a = x.art(e.article_id) || {}, E = [];
    if (e.date_entree) E.push({ d: e.date_entree, i: '📦', t: 'Entrée dans le parc', s: e.origine || '' });
    x.D.MVT.filter(m => m.exemplaire_id === e.id).forEach(m => E.push({ d: String(m.at).slice(0, 10), i: ET[m.vers_type] || '📍', t: m.type + (m.vers_lib ? ' → ' + m.vers_lib : ''), s: [m.de_lib ? 'avant : ' + m.de_lib : '', m.par ? 'par ' + m.par : '', m.remarque || ''].filter(Boolean).join(' · ') }));
    const af = e.ancienne_affectation ? O().AFF.find(z => z.id === e.ancienne_affectation) : null;
    if (af) { if (af.in) E.push({ d: af.in, i: '👷', t: 'Attribué à ' + af.tech, s: af.src || '' }); if (af.st !== 'Actif') E.push({ d: af.out || '', i: '↩️', t: 'Rendu par ' + af.tech, s: '' }); }
    if (a.ancienne_ref && e.usage === 'Commun') O().EMP.filter(l => l.ref === a.ancienne_ref).forEach(l => { E.push({ d: l.sortie, i: '🤝', t: 'Emprunté par ' + l.qui, s: [l.int, l.es ? 'état ' + l.es : ''].filter(Boolean).join(' · ') }); if (l.reel) E.push({ d: l.reel, i: '↩️', t: 'Rendu par ' + l.qui, s: l.er ? 'état ' + l.er : '' }); });
    x.D.CTL.filter(c => c.exemplaire_id === e.id).forEach(c => E.push({ d: c.date_ctrl, i: '✅', t: c.type + ' : ' + c.resultat, s: [c.organisme, c.par].filter(Boolean).join(' · ') }));
    if (e.indispo) E.push({ d: e.indispo_depuis || '', i: '🏢', t: e.indispo, s: e.indispo_retour ? 'retour attendu le ' + fr(e.indispo_retour) : '' });
    if (e.date_sortie) E.push({ d: e.date_sortie, i: '⛔', t: 'Sorti du parc', s: e.motif_sortie || '' });
    E.sort((p, q) => String(q.d).localeCompare(String(p.d)));
    return E.length ? `<div class="list">${E.map(z => `<div class="item" style="cursor:default;display:flex;gap:10px"><span aria-hidden="true" style="font-size:20px">${z.i}</span><div style="flex:1;min-width:0"><b>${esc(z.t)}</b><div class="mut">${z.d ? fr(z.d) : 'date inconnue'}${z.s ? ' · ' + esc(z.s) : ''}</div></div></div>`).join('')}</div>` : '<p class="mut">Aucun événement connu.</p>';
  }
  /* bloc en tête de la fiche d'un matériel */
  function exeBlock(e) {
    if (!on()) return ''; const x = X(), p = empOf(e), ed = can('stock.cat.deplacer') || lv('o_tech') >= 2;
    return `<div class="o6top"><div class="o6ph">${window.PHO ? PHO.block('exe', e, e.id) : ''}</div><div style="flex:1;min-width:200px">
      <div class="mut">Où est-il ?</div><div style="font-size:20px;font-weight:700;margin:2px 0">${ET[p.type]} ${p.type === 'Inconnu' ? 'Emplacement inconnu' : esc(p.lib || ETLAB[p.type])}</div><div class="mut">${esc(ETLAB[p.type])}${p.since ? ' · depuis le ' + fr(p.since) : ''}</div>
      <div class="row" style="gap:8px;margin-top:8px;flex-wrap:wrap">${ed && !['Sorti', 'Prêt'].includes(p.type) ? `<button class="btn s" type="button" data-o6="mv" data-id="${esc(e.id)}">📍 Déplacer</button>` : ''}</div>
      <details style="margin-top:8px"><summary style="cursor:pointer;min-height:36px">🧭 Parcours complet</summary>${parcours(e)}</details></div></div>`;
  }

  /* ================= EPI ================= */
  const epiArts = () => X().D.ART.filter(a => a.type === 'EPI' && !a.archive).sort((p, q) => p.fr.localeCompare(q.fr, 'fr'));
  const TAILLES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', 'Unique', ...Array.from({ length: 13 }, (_, i) => String(36 + i))];
  const epiName = d => { const a = d.article_id ? X().art(d.article_id) : X().D.ART.find(z => z.ancienne_ref && z.ancienne_ref === d.ref); if (a) return a.fr; const c = O().CAT.find(k => k.ref === d.ref); return c ? c.fr : (d.ref || 'EPI'); };
  function epiCard(who, withPicker) {
    if (!on() || lv('o_epi') < 1) return '';
    const L = O().EPID.filter(d => d.qui === who).sort((p, q) => String(q.remis || '').localeCompare(String(p.remis || ''))), ed = can('stock.epi.remettre');
    return `<div class="card"><div class="row" style="gap:8px;flex-wrap:wrap"><h2>EPI · ${esc(who || '—')}</h2><span class="sp"></span>${ed && who ? `<button class="btn" type="button" data-o6="epi" data-who="${esc(who)}">+ Remettre un EPI</button>` : ''}</div>
      ${withPicker ? `<div class="f2">${X().fld('o6epip', 'Personne', `<select id="o6epip">${X().opt(people(), who)}</select>`)}</div>` : ''}
      <p class="mut">La remise sort l'EPI du stock (avec la taille) et crée la dotation nominative. Le renouvellement = date de remise + durée de vie de l'article.</p>
      <table class="stack" style="margin-top:8px"><thead><tr><th>EPI</th><th>Taille</th><th>Remis le</th><th>Renouvellement</th><th>Remarque</th><th></th></tr></thead><tbody>
      ${L.map(d => `<tr><td><b>${esc(epiName(d))}</b></td><td>${esc(d.taille || '—')}</td><td>${d.remis ? fr(d.remis) : '—'}</td><td>${d.fin ? (dl(d.fin) < 0 ? `<span class="tag s-retard">dépassé · ${fr(d.fin)}</span>` : dl(d.fin) <= 30 ? `<span class="tag s-att">dans ${dl(d.fin)} j · ${fr(d.fin)}</span>` : fr(d.fin)) : '<span class="mut">à l\'usure</span>'}</td><td>${esc(d.rem || '')}</td><td>${ed ? `<button class="btn sec s" type="button" data-o6="epie" data-id="${esc(d.id)}">Modifier</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="mut">Aucun EPI enregistré pour cette personne.</td></tr>'}</tbody></table></div>`;
  }
  function epiForm(d, preset = {}, back) {
    const x = X(), isNew = !d, A = epiArts();
    if (isNew && !A.length) return toast('Aucun article de type « EPI » au catalogue : créez-le d\'abord (Catalogue › + Nouvel article, type EPI).');
    const v = d || { qui: preset.who || '', article_id: preset.article_id || A[0].id, remis: today() };
    const stockL = aid => x.D.LST.filter(l => l.actif !== false).map(l => [l.id, `${l.nom} (stock ${x.fq(x.qAt(aid, l.id))})`]);
    const draw = () => {
      const aid = ($('#ep_a') || {}).value || v.article_id, a = x.art(aid) || {};
      x.sheet(`<h2>${isNew ? 'Remettre un EPI' : 'Modifier la dotation d\'EPI'}</h2>
        <div class="f2">${x.fld('ep_q', 'Personne *', `<select id="ep_q">${x.opt(people(), v.qui, true)}</select>`)}${x.fld('ep_a', 'EPI (catalogue) *', `<select id="ep_a" ${isNew ? '' : 'disabled'}>${x.opt(A.map(z => [z.id, z.fr + (z.marque ? ' · ' + z.marque : '')]), aid)}</select>`)}
          ${x.fld('ep_t', 'Taille', `<input id="ep_t" list="ep_tl" value="${esc(v.taille || '')}" placeholder="M, 42…"><datalist id="ep_tl">${TAILLES.map(t => `<option value="${t}">`).join('')}</datalist>`)}${x.fld('ep_d', 'Date de remise *', x.inp('ep_d', v.remis, 'date'))}
          ${isNew ? x.fld('ep_l', 'Sortie du stock de', `<select id="ep_l"><option value="">— hors stock (déjà distribué) —</option>${x.opt(stockL(aid), x.D.LST.find(l => x.qAt(aid, l.id) > 0)?.id || '')}</select>`) : ''}
          ${x.fld('ep_f', 'Renouvellement / péremption', x.inp('ep_f', v.fin || (a.duree_vie_mois ? addMonths(v.remis, a.duree_vie_mois) : ''), 'date'))}${x.fld('ep_r', 'Remarque', x.inp('ep_r', v.rem), true)}</div>
        <p class="mut" id="ep_calc">${a.duree_vie_mois ? `Renouvellement = remise + ${a.duree_vie_mois} mois (durée de vie de l'article).` : 'Pas de durée de vie sur l\'article : renouvellement à l\'usure, ou date à saisir.'}</p>
        <div id="ep_w"></div><div class="row" style="margin-top:14px;gap:8px"><button class="btn sec" data-o6="epx">Annuler</button>${!isNew && lv('o_epi') >= 3 ? '<button class="btn sec" data-o6="epdel" style="color:var(--bad)">Supprimer</button>' : ''}<span class="sp"></span><button class="btn" data-o6="epok">${isNew ? 'Remettre' : 'Enregistrer'}</button></div>`);
      $('#modal').onclick = null;
      const sa = $('#ep_a'); if (sa && isNew) sa.onchange = () => { v.article_id = sa.value; v.qui = $('#ep_q').value; v.taille = $('#ep_t').value; v.fin = ''; draw(); };
      const sd = $('#ep_d'); if (sd) sd.onchange = () => { const z = x.art($('#ep_a').value) || {}; if (z.duree_vie_mois) $('#ep_f').value = addMonths(sd.value, z.duree_vie_mois); };
    };
    S.ep = { d, back };
    draw();
  }
  function epiSave() {
    const x = X(), { d, back } = S.ep, w = m => { $('#ep_w').innerHTML = `<div class="alert bad">${esc(m)}</div>`; };
    const o = { qui: x.val('ep_q'), taille: x.val('ep_t'), remis: x.val('ep_d'), fin: x.val('ep_f') || null, rem: x.val('ep_r') };
    if (!o.qui) return w('Choisissez la personne.'); if (!o.remis) return w('Indiquez la date de remise.');
    if (d) { Object.assign(d, o); toast('Dotation modifiée'); x.rer(); return back ? back() : x.close(); }
    const a = x.art(x.val('ep_a')); if (!a) return w('Choisissez l\'EPI.');
    const lid = x.val('ep_l'); let m = null;
    if (lid) { const q = x.qAt(a.id, lid); if (q < 1 && !S.epForce) { S.epForce = true; return w(`Stock à 0 dans ce lieu (${x.fq(q)}). Cliquez encore sur « Remettre » pour sortir quand même (le stock deviendra négatif), ou choisissez « hors stock ».`); }
      m = x.addMvt({ article_id: a.id, lieu_id: lid, type: 'Sortie', qte: -1, origine: 'Remise EPI', personne: o.qui, taille: o.taille || null, lien: o.qui, remarque: 'Remise EPI' + (o.taille ? ' · taille ' + o.taille : '') + ' à ' + o.qui, at: o.remis === today() ? x.nowTs() : o.remis + 'T12:00:00' }); }
    S.epForce = false;
    const cat = a.ancienne_ref && O().CAT.find(k => k.ref === a.ancienne_ref);
    O().EPID.unshift({ id: uuid(), ...o, ref: cat ? a.ancienne_ref : null, article_id: a.id, mvt_id: m ? m.id : null });
    if (window.NTF && NTF.send) NTF.send(o.qui, { type: 'EPI', titre: 'EPI remis : ' + a.fr, texte: (o.taille ? 'Taille ' + o.taille + ' · ' : '') + (o.fin ? 'à renouveler le ' + fr(o.fin) : 'à l\'usure'), lien: '' });
    if (C.log) C.log('Outillage', `EPI remis à ${o.qui} : ${a.fr}${o.taille ? ' (' + o.taille + ')' : ''}`);
    toast(`EPI remis à ${o.qui}${m ? ' · stock −1' : ''}`); x.rer(); return back ? back() : x.close();
  }

  /* ================= reprise unique (EPC, EPI) ================= */
  const R = () => (X().OP().reprise30 || {});
  function todo() {
    if (!on()) return { epc: [], epi: [] };
    const done = new Set(R().epc || []);
    return { epc: O().EPC.filter(e => !done.has(e.id)), epi: epiArts().filter(a => a.suivi !== 'quantite' && !X().exOf(a.id).length) };
  }
  function banner() {
    const t = todo(); if (!t.epc.length && !t.epi.length) return ''; if (!(can('stock.list.reprise') && lv('o_cat') >= 2)) return '';
    return `<div class="card"><div class="alert w"><b>Stock unique : reprise à faire (une seule fois).</b><ul style="margin:6px 0 0 18px">${t.epc.length ? `<li>${t.epc.length} EPC de l'ancien onglet « EPC » → articles « EPC » du catalogue (1 pièce = matériel numéroté avec son contrôle ; plusieurs pièces = stock en quantité dans son lieu).</li>` : ''}${t.epi.length ? `<li>${t.epi.length} article${t.epi.length > 1 ? 's' : ''} EPI passe${t.epi.length > 1 ? 'nt' : ''} en suivi « en quantité » (la taille est notée à chaque remise).</li>` : ''}</ul>Les anciennes données restent en place.</div><div class="row" style="margin-top:8px"><span class="sp"></span><button class="btn" data-o6="rep">Faire la reprise</button></div></div>`;
  }
  function doReprise() {
    const x = X(), t = todo(), done = [...(R().epc || [])]; let nA = 0, nE = 0, nM = 0;
    t.epi.forEach(a => { a.suivi = 'quantite'; a.modif = x.nowTs(); });
    t.epc.forEach(p => {
      const l = x.D.LST.find(z => z.nom === p.lieu) || null, q = Math.max(1, parseInt(p.q) || 1);
      let a = p.ref ? x.D.ART.find(z => z.ancienne_ref === p.ref && z.type === 'EPC') : null;
      if (!a) { a = { id: x.nextId(x.D.ART, 'ART-', 6), type: 'EPC', suivi: q > 1 ? 'quantite' : 'unite', fr: p.nom || 'EPC', ancienne_ref: p.ref || null, unite: 'pc', tva: 21, vca_requise: !!p.ctrl, vca_mois: 12, remarque: p.rem || null, cree: x.nowTs(), modif: x.nowTs() }; if (x.D.v28 && x.nextNumero) a.numero = x.nextNumero(a); x.D.ART.push(a); nA++; }
      if (a.suivi === 'quantite') { x.addMvt({ article_id: a.id, lieu_id: l ? l.id : null, type: 'Entrée', qte: q, origine: 'Reprise EPC', remarque: 'Reprise de l\'onglet EPC' + (p.rem ? ' · ' + p.rem : '') }); nM++; }
      else { const n = { id: x.nextId(x.D.EXE, 'OT-', 6), article_id: a.id, lieu_id: l ? l.id : null, usage: 'Commun', etat: p.etat && p.etat !== 'À contrôler' ? p.etat : 'Bon', origine: 'Récupération', date_entree: today(), dernier_vca: p.ctrl ? addMonths(p.ctrl, -12) : null, remarque: ['Reprise EPC', p.rem].filter(Boolean).join(' · '), ancienne_affectation: null, cree: x.nowTs(), modif: x.nowTs() }; x.D.EXE.unshift(n); nE++; }
      done.push(p.id);
    });
    x.setOP({ reprise30: { epc: done, at: x.nowTs(), par: x.meName() } });
    toast(`Reprise faite : ${nA} article${nA > 1 ? 's' : ''} EPC, ${nE} matériel${nE > 1 ? 's' : ''}, ${nM} entrée${nM > 1 ? 's' : ''} de stock, ${t.epi.length} EPI en quantité`); x.rer();
  }
  const epcDone = () => on() && !todo().epc.length;

  /* ================= clics ================= */
  const S = {};
  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('[data-o6]'); if (!b || !on()) return;
    ev.preventDefault(); ev.stopPropagation(); const k = b.dataset.o6, x = X();
    if (k === 'mv') { const e = x.D.EXE.find(z => z.id === b.dataset.id); if (e) moveForm(e, S.back || null); return; }
    if (k === 'mvx') { const e = S.mv && S.mv.e; return S.mv && S.mv.back ? S.mv.back() : e ? x.exeForm(e) : x.close(); }
    if (k === 'mvok') return moveSave();
    if (k === 'epi') return epiForm(null, { who: b.dataset.who || '', article_id: b.dataset.aid || '' });
    if (k === 'epie') { const d = O().EPID.find(z => String(z.id) === b.dataset.id); if (d) epiForm(d); return; }
    if (k === 'epx') return S.ep && S.ep.back ? S.ep.back() : x.close();
    if (k === 'epok') return epiSave();
    if (k === 'epdel') { const d = S.ep && S.ep.d; if (!d || !window.confirm('Supprimer cette dotation d\'EPI ? (Le mouvement de stock éventuel reste dans le journal.)')) return; const L = O().EPID; L.splice(L.indexOf(d), 1); toast('Dotation supprimée'); x.rer(); return x.close(); }
    if (k === 'rep') { if (window.confirm('Faire la reprise maintenant ? Les anciennes données restent en place.')) doReprise(); return; }
  }, true);
  document.addEventListener('change', ev => { if (ev.target.id === 'o6epip' && window.OUT) { S.epiP = ev.target.value; OUT.render(); } });

  return { init, on, assignTech, empOf, empTxt, empCell, ET, ETLAB, moveForm, parcours, exeBlock, epiCard, epiForm, banner, todo, epcDone, epiP: () => S.epiP, setBack: f => { S.back = f; } };
})();
