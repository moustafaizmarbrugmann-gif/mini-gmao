/* Mini GMAO · Outillage versions 3 à 5 (B3.48)
   Tableau de bord pleine largeur (4 KPI + 4 cadres + actions au clic), demandes d'achat et commandes (onglet Commandes),
   historique des contrôles avec certificats, envoi en étalonnage / réparation, blocage, réservations d'outils communs,
   départ d'un technicien, consommables prévus dans les plans de travail et besoin à 8 semaines. */
window.OUT3 = (() => {
  let C, $, esc, fr, iso, TODAY, toast;
  const X = () => OUT2._x(), D = () => OUT2._dump();
  const st = { dsv: 'da', daF: 'ouvertes', daQ: '', cmdF: 'ouvertes', exp: {}, items: [], back: null };
  const on = () => !!(window.OUT2 && OUT2.ready() && D().achat);
  const lv = k => C.lvl(k), adm = () => C.isAdmin();
  const canDem = () => adm() || C.can('stock.achat.demander') || lv('o_cons') >= 1 || lv('o_cat') >= 1 || lv('int') >= 2 || lv('ronde') >= 2;
  const canAch = () => lv('o_achat') >= 2 || lv('o_cons') >= 2;
  const canValid = () => adm() || C.can('stock.achat.valider') || lv('o_achat') >= 3;
  const canCmd = () => adm() || C.can('stock.achat.cmd') || lv('o_achat') >= 2 || lv('o_cons') >= 3;
  const canMont = () => X().canPrix() || C.can('stock.achat.montants');
  const canRec = () => adm() || C.can('stock.achat.reception') || (lv('o_achat') === 0 && lv('o_cons') >= 3);
  const canRefA = () => adm() || C.can('stock.achat.refuser') || (lv('o_achat') === 0 && lv('o_cons') >= 3);
  const canCtl = () => adm() || C.can('stock.cat.ctl');
  const OPEN = ['Demandée', 'Validée', 'Commandée', 'Reçue partiellement'];
  const ORIG = ['Manuel', 'Stock sous le seuil', 'Besoin à 8 semaines', 'Casse ou perte', 'EPI à renouveler', 'Intervention', 'Ronde', 'Scan magasin'];
  const CTYPES = ['Étalonnage', 'VCA', 'Contrôle EPC', 'Contrôle EPI', 'Autre'];
  const KOE = ['À réparer', 'Hors service', 'Perdu', 'Cassé'];
  const t36 = () => Date.now().toString(36).toUpperCase().slice(-6) + Math.random().toString(36).slice(2, 4).toUpperCase();
  const dl = d => Math.round((new Date(d + 'T00:00') - TODAY) / 864e5);
  const dAdd = n => { const x = new Date(TODAY); x.setDate(x.getDate() + n); return iso(x); };
  const OLD = () => window.OUT ? OUT._dump() : { CAT: [], AFF: [], EMP: [], EPID: [] };
  const persons = () => (window.PERS && PERS._dump ? PERS._dump() : []);
  const activeName = n => !n || !window.PERS || !PERS.isActiveName ? true : PERS.isActiveName(n);
  const names = () => persons().filter(p => p.actif !== false && (!p.fin || p.fin >= iso(TODAY))).map(p => p.aff).filter(Boolean).sort((a, b) => a.localeCompare(b, 'fr'));
  const daPrix = d => d.prix_htva ?? (X().art(d.article_id) || {}).prix_htva ?? null;
  const daTot = d => { const p = daPrix(d); return p == null ? null : Math.round((+d.qte || 0) * p * 100) / 100; };
  const daLab = d => { const a = X().art(d.article_id); return a ? a.fr : d.designation || '(sans désignation)'; };
  const daFou = d => { const a = X().art(d.article_id); return a ? X().afou(a) : null; };
  const cfou = c => X().V28() ? (c.societe_id || X().socId(c.fournisseur_id)) : c.fournisseur_id;
  const setCfou = (c, v) => { if (X().V28()) c.societe_id = v || null; else c.fournisseur_id = v || null; };
  const seuil2 = () => +(X().OP().seuil2 ?? 500);
  const rer = () => X().rer();

  function init(ctx) { C = ctx; ({ $, esc, fr, iso, TODAY, toast } = ctx); }

  /* =============== demandes d'achat =============== */
  function daForm(preset = {}, edit) {
    const x = X(); if (!canDem()) return toast('Accès refusé');
    const v = edit || { qte: 1, origine: 'Manuel', ...preset };
    const arts = D().ART.filter(a => !a.archive).sort((p, q) => p.fr.localeCompare(q.fr, 'fr'));
    x.sheet(`<h2>${edit ? 'Modifier la demande ' + esc(edit.id) : 'Nouvelle demande d\'achat'}</h2><p class="mut">Circuit : demandée → validée → commandée → reçue.${seuil2() ? ` Au-delà de ${x.eur(seuil2())} HTVA, une 2e validation est demandée.` : ''}</p>
      <div class="f2">${x.fld('d_art', 'Article du catalogue', `<input id="d_art_q" placeholder="Filtrer (nom, réf., ART-…)" style="margin-bottom:6px"><select id="d_art">${x.opt(arts.map(a => [a.id, a.fr + ' · ' + (a.ancienne_ref || a.id)]), v.article_id, true)}</select>`, true)}
        ${x.fld('d_des', 'Ou désignation libre (article pas encore au catalogue)', x.inp('d_des', v.designation), true)}
        ${x.fld('d_q', 'Quantité *', x.inp('d_q', v.qte, 'number'))}${x.fld('d_lieu', 'Lieu de livraison', `<select id="d_lieu">${x.opt(D().LST.filter(l => l.actif !== false).map(l => [l.id, l.nom]), v.lieu_id || x.OP().lieuDefaut, true)}</select>`)}
        ${x.fld('d_or', 'Origine', `<select id="d_or">${x.opt(ORIG, v.origine)}</select>`)}${x.fld('d_lien', 'Lien (intervention, ronde, matériel…)', x.inp('d_lien', v.lien))}
        ${x.fld('d_resp', 'Responsable (qui valide)', `<input id="d_resp" list="d_resp_l" value="${esc(v.responsable || '')}"><datalist id="d_resp_l">${names().map(n => `<option value="${esc(n)}">`).join('')}</datalist>`)}
        ${canMont() ? x.fld('d_p', 'Prix unitaire HTVA estimé (€)', x.inp('d_p', v.prix_htva ?? '', 'number')) : ''}${x.fld('d_cc', 'Centre de coût / budget', x.inp('d_cc', v.centre_cout))}${x.fld('d_rem', 'Remarque', x.inp('d_rem', v.remarque), true)}</div>
      <p class="mut" id="d_info"></p><div id="d_w"></div>
      <div class="row" style="margin-top:14px;gap:8px"><button class="btn sec" data-d3="x">Annuler</button><span class="sp"></span><button class="btn" data-d3="ok">${edit ? 'Enregistrer' : 'Envoyer la demande'}</button></div>`, true);
    const q = $('#d_art_q'), s = $('#d_art');
    q.oninput = () => { const t = q.value.toLowerCase(), cur = s.value; s.innerHTML = x.opt(arts.filter(a => !t || [a.id, a.fr, a.ancienne_ref, a.ref_fabricant, a.marque, a.modele].join(' ').toLowerCase().includes(t)).map(a => [a.id, a.fr + ' · ' + (a.ancienne_ref || a.id)]), cur, true); };
    const info = () => { const a = x.art(s.value), qq = x.numv('d_q') || 0, p = (canMont() && x.numv('d_p') != null) ? x.numv('d_p') : a?.prix_htva; let t = '';
      if (a) t += `Unité : ${esc(a.unite || 'pc')}${a.conditionnement ? ' · conditionnement ' + x.fq(a.conditionnement) : ''}${x.afou(a) ? ' · fournisseur ' + esc(x.fou(x.afou(a))?.nom || '') : ''}. `;
      if (canMont() && p != null && qq) { const h = Math.round(qq * p * 100) / 100; t += `Total : ${x.fq(qq)} × ${x.num2(p)} = <b>${x.eur(h)} HTVA</b>${h > seuil2() && seuil2() ? ' · <b>2 validations</b>' : ''}.`; }
      $('#d_info').innerHTML = t; };
    $('#modal').oninput = info; $('#modal').onchange = ev => { if (ev.target.id === 'd_art' && canMont()) { const a = x.art(s.value); if (a && $('#d_p') && $('#d_p').value === '') $('#d_p').value = a.prix_htva ?? ''; } info(); }; info();
    $('#modal').onclick = ev => { const b = ev.target.closest('[data-d3]'); if (!b) return; if (b.dataset.d3 === 'x') return back();
      const o = { article_id: x.val('d_art'), designation: x.val('d_des'), qte: x.numv('d_q'), lieu_id: x.val('d_lieu'), origine: x.val('d_or'), lien: x.val('d_lien'), responsable: x.val('d_resp'), centre_cout: x.val('d_cc'), remarque: x.val('d_rem') };
      if (canMont()) o.prix_htva = x.numv('d_p');
      if (!o.article_id && !o.designation) return void ($('#d_w').innerHTML = '<div class="alert bad">Choisissez un article ou écrivez une désignation.</div>');
      if (!o.qte || o.qte <= 0) return void ($('#d_w').innerHTML = '<div class="alert bad">Indiquez une quantité positive.</div>');
      if (edit) { Object.assign(edit, o, { modif: x.nowTs() }); toast('Demande modifiée'); }
      else { const d = { id: 'DA-' + iso(TODAY).slice(2).replace(/-/g, '') + '-' + t36(), cree: x.nowTs(), etat: 'Demandée', demandeur: x.meName(), qte_recue: 0, commande_id: null, ...o, modif: x.nowTs() }; jr(d, 'Demandée', o.remarque); D().DA.unshift(d); C.log('Outillage', 'Demande d\'achat ' + d.id + ' : ' + x.fq(d.qte) + ' × ' + daLab(d)); toast('Demande envoyée : ' + d.id); if (window.NTF && d.responsable && d.responsable !== x.meName()) NTF.send(d.responsable, { type: 'Demande d\'achat', titre: 'À valider : ' + daLab(d) + ' × ' + x.fq(d.qte), texte: d.id + ' · demandé par ' + x.meName(), lien: 'da:' + d.id }); }
      rer(); if (st.back) back(); else x.close(); };
  }
  const back = () => { const f = st.back; st.back = null; X().close(); if (f) f(); };
  /* ---------- suivi étape par étape (script 31) ---------- */
  const J = () => !!D().v31;
  function jr(o, etape, com, extra) { if (!J()) return; o.journal = [...(Array.isArray(o.journal) ? o.journal : []), { at: X().nowTs(), etape, par: X().meName(), com: com || null, ...(extra || {}) }]; }
  const retQ = d => (Array.isArray(d.journal) ? d.journal : []).filter(e => e.etape === 'Retirée du stock').reduce((s, e) => s + (+e.q || 0), 0);
  const toRetire = d => { const a = X().art(d.article_id); if (!a || !d.qte_recue || ['Annulée', 'Refusée'].includes(d.etat)) return 0; return Math.max(0, X().r3(d.qte_recue - retQ(d))); };
  function suivi(d, cmd) {
    const x = X(), E = [], j = Array.isArray(d.journal) ? d.journal : [];
    if (j.length) j.forEach(e => E.push(e));
    else { E.push({ at: d.cree, etape: 'Demandée', par: d.demandeur }); if (d.valide1_le) E.push({ at: d.valide1_le, etape: d.valide2_le ? '1re validation' : 'Validée', par: d.valide1_par }); if (d.valide2_le) E.push({ at: d.valide2_le, etape: 'Validée (2e validation)', par: d.valide2_par });
      if (cmd && cmd.date_cmd) E.push({ at: cmd.date_cmd, etape: 'Commandée (' + cmd.id + ')', par: cmd.par }); if (['Refusée', 'Annulée', 'Reçue', 'Reçue partiellement'].includes(d.etat)) E.push({ at: d.modif, etape: d.etat, com: d.etat === 'Refusée' ? d.remarque : null }); }
    const ic = t => /refus/i.test(t) ? '⛔' : /annul/i.test(t) ? '✖️' : /valid/i.test(t) ? '✅' : /command/i.test(t) ? '📨' : /livr|reçu/i.test(t) ? '📦' : /retir/i.test(t) ? '🖐️' : /comment/i.test(t) ? '💬' : '📝';
    const dt = v => { if (!v) return '—'; const z = new Date(v); return isNaN(z) ? fr(String(v).slice(0, 10)) : z.toLocaleDateString('fr-BE') + ' ' + z.toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' }); };
    return `<div class="list">${E.map(e => `<div class="item" style="cursor:default;display:flex;gap:10px"><span aria-hidden="true" style="font-size:20px">${ic(e.etape)}</span><div style="flex:1;min-width:0"><b>${esc(e.etape)}</b>${e.q != null ? ' · ' + x.fq(e.q) : ''}<div class="mut">${dt(e.at)}${e.par ? ' · ' + esc(e.par) : ''}</div>${e.com ? `<div>${esc(e.com)}</div>` : ''}</div></div>`).join('')}</div>${j.length || !J() ? '' : ''}`;
  }
  /* fenêtre d'étape : commentaire (obligatoire ou non) + champs en plus */
  function stepForm(o, done, cancel) {
    const x = X();
    x.sheet(`<h2>${esc(o.title)}</h2>${o.desc ? `<p class="mut">${o.desc}</p>` : ''}<div class="f2">${o.extra || ''}${x.fld('sf_c', o.label || ('Commentaire' + (o.req ? ' *' : ' (facultatif)')), `<textarea id="sf_c" rows="3" placeholder="${esc(o.ph || '')}"></textarea>`, true)}</div>
      <p class="mut">L'étape est enregistrée avec la date, l'heure et votre nom.</p><div id="sf_w"></div>
      <div class="row" style="margin-top:14px;gap:8px"><button class="btn sec" data-sf="x">Retour</button><span class="sp"></span><button class="btn" data-sf="ok" ${o.danger ? 'style="background:var(--bad);border-color:var(--bad)"' : ''}>${esc(o.ok || 'Confirmer')}</button></div>`, true);
    $('#modal').onchange = null; $('#modal').oninput = null;
    $('#modal').onclick = ev => { const b = ev.target.closest('[data-sf]'); if (!b) return; if (b.dataset.sf === 'x') return cancel(); const com = ($('#sf_c').value || '').trim();
      if (o.req && !com) return void ($('#sf_w').innerHTML = '<div class="alert bad">Le commentaire est obligatoire pour cette étape.</div>'); const r = done(com); if (typeof r === 'string') $('#sf_w').innerHTML = `<div class="alert bad">${esc(r)}</div>`; };
  }
  /* retrait du stock par la personne qui a demandé (ou le magasinier pour elle) */
  function retrait(d, after) {
    const x = X(), a = x.art(d.article_id), rest = toRetire(d), goBack = () => (after ? after() : daSheet(d)); if (!a || rest <= 0) return toast('Rien à retirer pour cette demande'); if (!(d.demandeur === x.meName() || adm() || C.can('stock.cons.retrait') || canCmd())) return toast('Retrait non autorisé : droit « Sortir du stock pour une demande d\'achat » (Magasin › Stock)');
    if (a.suivi === 'unite') {
      const E = D().EXE.filter(e => e.article_id === a.id && !e.date_sortie && String(e.remarque || '').includes(d.id) && !(window.OUTS && OUTS.empOf(e).type === 'Technicien'));
      return stepForm({ title: 'Remettre le matériel · ' + daLab(d), desc: `${E.length} matériel(s) reçu(s) pour cette demande : ${esc(E.map(e => e.id).join(', ') || '—')}. Il${E.length > 1 ? 's passent' : ' passe'} chez ${esc(d.demandeur || '?')} (« Par technicien » mis à jour).`, ok: 'Remettre à ' + (d.demandeur || '?') },
        com => { if (!E.length) return 'Aucun matériel numéroté trouvé pour cette demande : remettez-le depuis sa fiche (📍 Déplacer).'; if (!window.OUTS || !OUTS.assignTech) return 'Fonction indisponible (script 30 non installé)'; E.forEach(e => OUTS.assignTech(e, d.demandeur, 'Demande ' + d.id + (com ? ' · ' + com : ''))); jr(d, 'Retirée du stock', com, { q: E.length }); d.modif = x.nowTs(); C.log('Outillage', `Retrait ${d.id} : ${E.length} matériel(s) remis à ${d.demandeur}`); toast('Matériel remis à ' + d.demandeur); rer(); goBack(); }, goBack);
    }
    const lieux = D().LST.filter(l => l.actif !== false);
    stepForm({ title: 'Retirer du stock · ' + daLab(d), desc: `Reçu ${x.fq(d.qte_recue)} · déjà retiré ${x.fq(retQ(d))} · reste <b>${x.fq(rest)}</b> ${esc(a.unite || 'pc')}. La sortie de stock est notée pour ${esc(d.demandeur || '?')}.`, ok: 'Sortir du stock',
      extra: x.fld('sf_q', 'Quantité *', x.inp('sf_q', rest, 'number')) + x.fld('sf_l', 'Lieu', `<select id="sf_l">${x.opt(lieux.map(l => [l.id, `${l.nom} (stock ${x.fq(x.qAt(a.id, l.id))})`]), d.lieu_id || x.OP().lieuDefaut || '')}</select>`) },
      com => { const q = +String(x.val('sf_q')).replace(',', '.') || 0, l = x.val('sf_l'); if (q <= 0) return 'Quantité à indiquer.'; if (q > rest + 1e-9) return 'Plus que le reste à retirer (' + x.fq(rest) + ').'; if (!l) return 'Choisissez le lieu.';
        x.addMvt({ article_id: a.id, lieu_id: l, type: 'Sortie', qte: -q, origine: 'Retrait demande d\'achat', lien: d.id, ...(D().v30 ? { personne: d.demandeur || null } : {}), remarque: 'Pour ' + (d.demandeur || '?') + (com ? ' · ' + com : '') });
        jr(d, 'Retirée du stock', com, { q }); d.modif = x.nowTs(); C.log('Outillage', `Retrait ${d.id} : ${x.fq(q)} × ${a.fr} pour ${d.demandeur}`); toast(`Sorti du stock : ${x.fq(q)} × ${a.fr}`); rer(); goBack(); }, goBack);
  }
  function notifyDa(d, k) {
    if (!window.NTF) return; const lab = daLab(d) + ' × ' + X().fq(d.qte);
    if (k === 'v1' && d.etat === 'Demandée' && d.responsable && d.responsable !== X().meName()) NTF.send(d.responsable, { type: 'Demande d\'achat', titre: '2e validation demandée : ' + lab, texte: d.id + ' · 1re validation par ' + X().meName(), lien: 'da:' + d.id });
    if (['v1', 'v2', 'ref'].includes(k) && d.demandeur && d.demandeur !== X().meName() && d.etat !== 'Demandée') NTF.send(d.demandeur, { type: 'Demande d\'achat', titre: (d.etat === 'Refusée' ? 'Demande refusée : ' : 'Demande validée : ') + lab, texte: d.id + ' · par ' + X().meName() + (d.etat === 'Refusée' ? ' · ' + (d.remarque || '') : ''), lien: 'da:' + d.id });
  }
  function daSheet(d) {
    const x = X(), a = x.art(d.article_id), tot = daTot(d), big = tot != null && seuil2() && tot > seuil2(), cmd = D().CMD.find(c => c.id === d.commande_id);
    const mine = d.demandeur === x.meName(), acts = [];
    if (d.etat === 'Demandée' && canValid()) { if (big && d.valide1_par && d.valide1_par !== x.meName()) acts.push(['v2', '2e validation']); else if (!d.valide1_par || !big) acts.push(['v1', big ? '1re validation' : 'Valider']); acts.push(['ref', 'Refuser']); }
    if (d.etat === 'Validée' && canCmd()) acts.push(['cmd', 'Ajouter à une commande']);
    if (['Validée', 'Commandée'].includes(d.etat) && canCmd() && canRefA() && (!cmd || ['Brouillon', 'Envoyée'].includes(cmd.etat))) acts.push(['refA', 'Refuser (service achat)']);
    if (toRetire(d) > 0 && (mine || adm() || C.can('stock.cons.retrait') || canCmd())) acts.push(['ret', (x.art(d.article_id) || {}).suivi === 'unite' ? '🖐️ Remettre le matériel' : '🖐️ Retirer du stock']);
    if (J() && (mine || canAch() || canValid() || canCmd())) acts.push(['com', '💬 Commentaire']);
    if (cmd) acts.push(['ocmd', 'Ouvrir la commande ' + cmd.id]);
    if (d.etat === 'Demandée' && (mine || canAch())) acts.push(['edit', 'Modifier']);
    if (['Demandée', 'Validée'].includes(d.etat) && (mine || canAch())) acts.push(['ann', 'Annuler la demande']);
    if (lv('o_achat') >= 3 && ['Annulée', 'Refusée', 'Demandée'].includes(d.etat)) acts.push(['del', 'Supprimer']);
    x.sheet(`<h2>${esc(daLab(d))}</h2><p class="mut">${esc(d.id)} · <b>${esc(d.etat)}</b> · ${fr(String(d.cree).slice(0, 10))} · demandé par ${esc(d.demandeur || '—')}${d.responsable ? ' · responsable ' + esc(d.responsable) : ''}</p>
      <table class="stack"><tbody>
        <tr><td>Quantité</td><td><b>${x.fq(d.qte)}</b> ${esc(a?.unite || '')}${d.qte_recue ? ' · reçu ' + x.fq(d.qte_recue) : ''}</td></tr>
        ${canMont() ? `<tr><td>Montant estimé</td><td>${tot == null ? '—' : `${x.fq(d.qte)} × ${x.num2(daPrix(d))} = <b>${x.eur(tot)} HTVA</b>`}${big ? ' · 2 validations (seuil ' + x.eur(seuil2()) + ')' : ''}</td></tr>` : ''}
        <tr><td>Origine</td><td>${esc(d.origine || '—')}${d.lien ? ' · ' + esc(d.lien) : ''}</td></tr>
        <tr><td>Lieu</td><td>${esc(x.lieu(d.lieu_id)?.nom || '—')}</td></tr>
        ${a && x.afou(a) ? `<tr><td>Fournisseur</td><td>${esc(x.fou(x.afou(a))?.nom || '')}${a.ref_fournisseur ? ' · réf. ' + esc(a.ref_fournisseur) : ''}</td></tr>` : ''}
        ${d.valide1_par ? `<tr><td>Validation</td><td>${esc(d.valide1_par)} le ${fr(String(d.valide1_le).slice(0, 10))}${d.valide2_par ? ' · 2e : ' + esc(d.valide2_par) + ' le ' + fr(String(d.valide2_le).slice(0, 10)) : ''}</td></tr>` : ''}
        ${d.centre_cout ? `<tr><td>Centre de coût</td><td>${esc(d.centre_cout)}</td></tr>` : ''}${d.remarque ? `<tr><td>Remarque</td><td>${esc(d.remarque)}</td></tr>` : ''}
        ${toRetire(d) > 0 ? `<tr><td>À retirer</td><td><span class="tag s-att">${x.fq(toRetire(d))} ${esc(a?.unite || '')} au magasin ${esc(x.lieu(d.lieu_id)?.nom || '')}</span></td></tr>` : ''}
      </tbody></table>
      <h3 style="margin-top:12px">Suivi</h3>${suivi(d, cmd)}
      <div class="row" style="margin-top:14px;gap:8px;flex-wrap:wrap"><button class="btn sec" data-a3="x">Fermer</button><span class="sp"></span>${acts.map(([k, l]) => `<button class="btn ${['v1', 'v2', 'cmd'].includes(k) ? '' : 'sec'}" data-a3="${k}" ${['del', 'ref', 'ann'].includes(k) ? 'style="color:var(--bad)"' : ''}>${esc(l)}</button>`).join('')}</div>`, true);
    const fin = k => { C.log('Outillage', `Demande ${d.id} : ${d.etat}`); notifyDa(d, k); rer(); daSheet(d); };
    const step = (k, o, f) => stepForm(o, com => { const now = x.nowTs(); const r = f(com, now); if (typeof r === 'string') return r; d.modif = now; fin(k); }, () => daSheet(d));
    $('#modal').onclick = ev => { const b = ev.target.closest('[data-a3]'); if (!b) return; const k = b.dataset.a3, now = x.nowTs();
      if (k === 'x') return back();
      if (k === 'v1') return step(k, { title: (big ? '1re validation · ' : 'Valider · ') + daLab(d), ok: 'Valider' }, (com, t) => { d.valide1_par = x.meName(); d.valide1_le = t; if (!big) d.etat = 'Validée'; jr(d, big ? '1re validation' : 'Validée', com); toast(big ? '1re validation enregistrée : une 2e personne doit valider' : 'Demande validée'); });
      if (k === 'v2') return step(k, { title: '2e validation · ' + daLab(d), ok: 'Valider' }, (com, t) => { d.valide2_par = x.meName(); d.valide2_le = t; d.etat = 'Validée'; jr(d, 'Validée (2e validation)', com); toast('Demande validée (2 validations)'); });
      if (k === 'ref') return step(k, { title: 'Refuser · ' + daLab(d), req: true, label: 'Motif du refus *', ok: 'Refuser la demande', danger: 1 }, com => { d.etat = 'Refusée'; d.remarque = [d.remarque, 'Refus : ' + com].filter(Boolean).join(' · '); jr(d, 'Refusée (validation)', com); toast('Demande refusée'); });
      if (k === 'refA') return step('ref', { title: 'Refuser (service achat) · ' + daLab(d), desc: 'Article introuvable, trop cher, à commander autrement… La personne qui a demandé est prévenue.', req: true, label: 'Motif du refus *', ok: 'Refuser', danger: 1 }, com => { d.etat = 'Refusée'; if (cmd && cmd.etat === 'Brouillon') d.commande_id = null; d.remarque = [d.remarque, 'Refus achat : ' + com].filter(Boolean).join(' · '); jr(d, 'Refusée (service achat)', com); toast('Demande refusée par le service achat'); });
      if (k === 'ann') return step(k, { title: 'Annuler la demande · ' + daLab(d), ok: 'Annuler la demande', danger: 1 }, com => { d.etat = 'Annulée'; jr(d, 'Annulée', com); toast('Demande annulée'); });
      if (k === 'com') return step('com', { title: 'Commentaire · ' + daLab(d), req: true, ok: 'Ajouter' }, com => { jr(d, 'Commentaire', com); toast('Commentaire ajouté'); });
      if (k === 'ret') return retrait(d);
      if (k === 'del') { if (!window.confirm('Supprimer définitivement cette demande ?')) return; D().DA.splice(D().DA.indexOf(d), 1); toast('Demande supprimée'); }
      if (k === 'edit') return daForm({}, d);
      if (k === 'cmd') return pickCmd([d]);
      if (k === 'ocmd') return cmdSheet(cmd);
      C.log('Outillage', `Demande ${d.id} : ${d.etat}`); notifyDa(d, k); rer(); if (st.back) back(); else x.close(); };
  }
  function pickCmd(das) {
    const x = X(), f = daFou(das[0]), drafts = D().CMD.filter(c => c.etat === 'Brouillon');
    x.sheet(`<h2>Ajouter à une commande</h2><p class="mut">${das.length} demande${das.length > 1 ? 's' : ''} · ${esc(das.map(daLab).join(', ').slice(0, 160))}</p>
      <div class="f2">${x.fld('p_cmd', 'Commande', `<select id="p_cmd">${x.opt([['', '+ Nouvelle commande'], ...drafts.map(c => [c.id, c.id + ' · ' + (x.fou(cfou(c))?.nom || 'sans fournisseur')])], drafts.find(c => cfou(c) === f)?.id || '')}</select>`, true)}
      ${x.fld('p_fou', 'Fournisseur (nouvelle commande)', `<select id="p_fou">${x.fouOpts(f)}</select>`, true)}</div>
      <div class="row" style="margin-top:14px;gap:8px"><button class="btn sec" data-p3="x">Annuler</button><span class="sp"></span><button class="btn" data-p3="ok">Ajouter</button></div>`);
    $('#modal').onclick = ev => { const b = ev.target.closest('[data-p3]'); if (!b) return; if (b.dataset.p3 === 'x') return back();
      let c = D().CMD.find(o => o.id === x.val('p_cmd'));
      if (!c) { const y = iso(TODAY).slice(0, 4); c = { id: x.nextId(D().CMD, 'CMD-' + y + '-', 4), cree: x.nowTs(), fournisseur_id: null, etat: 'Brouillon', date_cmd: null, date_prevue: null, num_fournisseur: null, par: x.meName(), remarque: null, modif: x.nowTs() }; setCfou(c, x.val('p_fou')); jr(c, 'Brouillon créé'); D().CMD.unshift(c); }
      das.forEach(d => { d.commande_id = c.id; d.modif = x.nowTs(); jr(d, 'Ajoutée à la commande ' + c.id); });
      toast(`${das.length} demande(s) dans ${c.id}`); cmdSheet(c); rer(); };
  }

  /* =============== commandes =============== */
  const cmdLines = c => D().DA.filter(d => d.commande_id === c.id);
  const cmdTot = c => cmdLines(c).reduce((s, d) => s + (daTot(d) || 0), 0);
  function cmdSuivi(c) {
    const x = X(), j = Array.isArray(c.journal) ? c.journal : [], E = j.length ? j : [{ at: c.cree, etape: 'Brouillon créé', par: c.par }, ...(c.date_cmd ? [{ at: c.date_cmd, etape: 'Commande réalisée', par: c.par }] : []), ...(['Reçue', 'Reçue partiellement', 'Annulée', 'Refusée'].includes(c.etat) ? [{ at: c.modif, etape: c.etat === 'Reçue' ? 'Livrée' : c.etat === 'Reçue partiellement' ? 'Livrée en partie' : c.etat }] : [])];
    const dt = v => { if (!v) return '—'; const z = new Date(v); return isNaN(z) ? fr(String(v).slice(0, 10)) : z.toLocaleDateString('fr-BE') + ' ' + z.toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' }); };
    const ic = t => /refus/i.test(t) ? '⛔' : /annul/i.test(t) ? '✖️' : /réalis|command/i.test(t) ? '📨' : /livr/i.test(t) ? '📦' : /comment/i.test(t) ? '💬' : '📝';
    return `<div class="list">${E.map(e => `<div class="item" style="cursor:default;display:flex;gap:10px"><span aria-hidden="true" style="font-size:20px">${ic(e.etape)}</span><div style="flex:1;min-width:0"><b>${esc(e.etape)}</b><div class="mut">${dt(e.at)}${e.par ? ' · ' + esc(e.par) : ''}${e.n ? ' · bon ' + esc(e.n) : ''}</div>${e.com ? `<div>${esc(e.com)}</div>` : ''}${e.lignes ? `<div class="mut">${esc(e.lignes)}</div>` : ''}</div></div>`).join('')}</div>`;
  }
  function cmdSheet(c) {
    const x = X(), Ls = cmdLines(c), ed = canCmd(), f = x.fou(cfou(c)), tot = Math.round(cmdTot(c) * 100) / 100;
    const avail = D().DA.filter(d => d.etat === 'Validée' && !d.commande_id);
    x.sheet(`<h2>${esc(c.id)} · ${esc(c.etat === 'Envoyée' ? 'Commandée' : c.etat === 'Reçue' ? 'Livrée' : c.etat === 'Reçue partiellement' ? 'Livrée en partie' : c.etat)}</h2><p class="mut">${esc(f?.nom || 'Fournisseur non choisi')}${f?.num_client ? ' · n° client ' + esc(f.num_client) : ''}${c.date_cmd ? ' · commandée le ' + fr(c.date_cmd) : ''}${c.date_prevue ? ' · livraison prévue le ' + fr(c.date_prevue) : ''}</p>
      <fieldset ${ed && !['Reçue', 'Annulée', 'Refusée'].includes(c.etat) ? '' : 'disabled'} style="border:0;padding:0;margin:0"><div class="f2">${x.fld('c_fou', 'Fournisseur', `<select id="c_fou">${x.fouOpts(cfou(c))}</select>`)}${x.fld('c_num', 'N° de bon / référence fournisseur', x.inp('c_num', c.num_fournisseur))}
        ${x.fld('c_prev', 'Livraison prévue', x.inp('c_prev', c.date_prevue, 'date'))}${x.fld('c_rem', 'Remarque', x.inp('c_rem', c.remarque))}</div></fieldset>
      <h3 style="margin-top:12px">Lignes</h3><table class="stack"><thead><tr><th>Article</th><th>Quantité</th><th>Reçu</th>${canMont() ? '<th>Prix HTVA</th><th>Total</th>' : ''}<th>Demandeur</th><th></th></tr></thead><tbody>
      ${Ls.map(d => `<tr><td><b>${esc(daLab(d))}</b><div class="mut">${esc(d.id)}${x.art(d.article_id)?.ref_fournisseur ? ' · réf. ' + esc(x.art(d.article_id).ref_fournisseur) : ''}</div></td><td>${x.fq(d.qte)}</td><td>${x.fq(d.qte_recue || 0)}</td>${canMont() ? `<td>${daPrix(d) == null ? '—' : x.eur(daPrix(d))}</td><td>${daTot(d) == null ? '—' : x.eur(daTot(d))}</td>` : ''}<td>${esc(d.demandeur || '')}</td><td>${ed && c.etat === 'Brouillon' ? `<button class="btn sec s" data-c3="rm" data-id="${esc(d.id)}">Retirer</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="mut">Aucune ligne.</td></tr>'}</tbody></table>
      ${canMont() ? `<p>Total : <b>${x.eur(tot)} HTVA</b> · ${x.eur(Math.round(Ls.reduce((s, d) => s + (daTot(d) || 0) * (1 + ((x.art(d.article_id)?.tva ?? 21) / 100)), 0) * 100) / 100)} TVAC</p>` : ''}
      ${ed && c.etat === 'Brouillon' && avail.length ? `<div class="row" style="gap:8px;flex-wrap:wrap"><select id="c_add"><option value="">Ajouter une demande validée…</option>${x.opt(avail.map(d => [d.id, daLab(d) + ' · ' + x.fq(d.qte) + (daFou(d) && daFou(d) === cfou(c) ? ' · même fournisseur' : '')]))}</select><button class="btn sec s" data-c3="add">Ajouter</button></div>` : ''}
      <h3 style="margin-top:12px">Suivi de la commande</h3>${cmdSuivi(c)}
      <div class="row" style="margin-top:14px;gap:8px;flex-wrap:wrap"><button class="btn sec" data-c3="x">Fermer</button><button class="btn sec" data-c3="pdf">Bon de commande (PDF)</button>${J() && ed ? '<button class="btn sec" data-c3="com">💬 Commentaire</button>' : ''}<span class="sp"></span>
        ${ed && c.etat === 'Brouillon' ? '<button class="btn sec" data-c3="save">Enregistrer</button>' + (lv('o_achat') >= 3 || adm() ? '<button class="btn sec" data-c3="del" style="color:var(--bad)">Supprimer</button>' : '') + (canRefA() ? '<button class="btn sec" data-c3="refC" style="color:var(--bad)">Refuser</button>' : '') + `<button class="btn" data-c3="send" ${Ls.length ? '' : 'disabled'}>📨 Commande réalisée</button>` : ''}
        ${ed && ['Envoyée', 'Reçue partiellement'].includes(c.etat) ? '<button class="btn sec" data-c3="save">Enregistrer</button><button class="btn sec" data-c3="ann" style="color:var(--bad)">Annuler</button>' + (c.etat === 'Envoyée' && canRefA() ? '<button class="btn sec" data-c3="refC" style="color:var(--bad)">Refusée</button>' : '') + (canRec() ? '<button class="btn" data-c3="rec">📦 Livrée : réceptionner</button>' : '') : ''}</div><div id="c_w"></div>`, true);
    $('#modal').onclick = ev => { const b = ev.target.closest('[data-c3]'); if (!b) return; const k = b.dataset.c3, now = x.nowTs();
      const save = () => { if (!$('#c_fou') || $('#c_fou').disabled) return; setCfou(c, x.val('c_fou')); c.num_fournisseur = x.val('c_num'); c.date_prevue = x.val('c_prev'); c.remarque = x.val('c_rem'); c.modif = now; };
      if (k === 'x') return back();
      if (k === 'pdf') return cmdPdf(c);
      if (k === 'rm') { const d = D().DA.find(o => o.id === b.dataset.id); if (d) { d.commande_id = null; d.modif = now; } save(); return cmdSheet(c); }
      if (k === 'add') { const d = D().DA.find(o => o.id === x.val('c_add')); if (d) { d.commande_id = c.id; d.modif = now; } save(); return cmdSheet(c); }
      if (k === 'save') { save(); toast('Commande enregistrée'); x.close(); return rer(); }
      if (k === 'del') { if (!window.confirm('Supprimer cette commande (brouillon) ? Les demandes redeviennent « Validée ».')) return; Ls.forEach(d => { d.commande_id = null; d.modif = now; }); D().CMD.splice(D().CMD.indexOf(c), 1); toast('Commande supprimée'); x.close(); return rer(); }
      if (k === 'com') return stepForm({ title: 'Commentaire · ' + c.id, req: true, ok: 'Ajouter' }, com => { jr(c, 'Commentaire', com); c.modif = x.nowTs(); toast('Commentaire ajouté'); rer(); cmdSheet(c); }, () => cmdSheet(c));
      if (k === 'send') { save(); if (!cfou(c)) return void ($('#c_w').innerHTML = '<div class="alert bad">Choisissez le fournisseur.</div>');
        return stepForm({ title: 'Commande réalisée · ' + c.id, desc: `La commande est passée chez ${esc(x.fou(cfou(c))?.nom || '')} (${Ls.length} ligne${Ls.length > 1 ? 's' : ''}). Les personnes qui ont demandé sont prévenues.`, ph: 'ex. commandé sur le webshop, n° de confirmation…', ok: 'Commande réalisée',
          extra: x.fld('sf_num', 'N° de bon / confirmation fournisseur', x.inp('sf_num', c.num_fournisseur)) + x.fld('sf_prev', 'Livraison prévue', x.inp('sf_prev', c.date_prevue || (x.fou(cfou(c))?.delai_jours ? dAdd(+x.fou(cfou(c)).delai_jours) : ''), 'date')) },
          com => { const t = x.nowTs(); c.num_fournisseur = x.val('sf_num') || c.num_fournisseur; c.date_prevue = x.val('sf_prev') || c.date_prevue; c.etat = 'Envoyée'; c.date_cmd = iso(TODAY); c.modif = t; jr(c, 'Commande réalisée', com, c.num_fournisseur ? { n: c.num_fournisseur } : null);
            Ls.forEach(d => { if (d.etat === 'Validée') d.etat = 'Commandée'; d.modif = t; jr(d, 'Commandée (' + c.id + ')', [c.num_fournisseur ? 'bon ' + c.num_fournisseur : '', c.date_prevue ? 'livraison prévue le ' + fr(c.date_prevue) : '', com].filter(Boolean).join(' · '));
              if (window.NTF && d.demandeur && d.demandeur !== x.meName()) NTF.send(d.demandeur, { type: 'Demande d\'achat', titre: 'Commandé : ' + daLab(d) + ' × ' + x.fq(d.qte), texte: c.id + (c.date_prevue ? ' · livraison prévue le ' + fr(c.date_prevue) : ''), lien: 'da:' + d.id }); });
            C.log('Outillage', 'Commande ' + c.id + ' passée'); toast('Commande réalisée : ' + c.id); rer(); cmdSheet(c); }, () => cmdSheet(c)); }
      if (k === 'ann') return stepForm({ title: 'Annuler la commande · ' + c.id, desc: 'Les demandes non reçues redeviennent « Validée » (elles pourront être recommandées).', ok: 'Annuler la commande', danger: 1 },
        com => { const t = x.nowTs(); c.etat = 'Annulée'; c.modif = t; jr(c, 'Annulée', com); Ls.forEach(d => { if (!d.qte_recue) { d.etat = 'Validée'; d.commande_id = null; jr(d, 'Commande ' + c.id + ' annulée : redevient « Validée »', com); } d.modif = t; }); toast('Commande annulée'); x.close(); rer(); }, () => cmdSheet(c));
      if (k === 'refC') return stepForm({ title: 'Commande refusée · ' + c.id, desc: 'Refus du service achat ou du fournisseur (rupture, article arrêté…). Les demandes non reçues passent en « Refusée » et les personnes qui ont demandé sont prévenues.', req: true, label: 'Motif *', ok: 'Commande refusée', danger: 1 },
        com => { const t = x.nowTs(); c.etat = 'Refusée'; c.modif = t; jr(c, 'Refusée', com); Ls.forEach(d => { if (!d.qte_recue && !['Annulée', 'Refusée'].includes(d.etat)) { d.etat = 'Refusée'; d.remarque = [d.remarque, 'Commande refusée : ' + com].filter(Boolean).join(' · '); jr(d, 'Refusée (commande ' + c.id + ')', com); d.modif = t;
          if (window.NTF && d.demandeur && d.demandeur !== x.meName()) NTF.send(d.demandeur, { type: 'Demande d\'achat', titre: 'Commande refusée : ' + daLab(d), texte: c.id + ' · ' + com, lien: 'da:' + d.id }); } });
          C.log('Outillage', 'Commande ' + c.id + ' refusée : ' + com); toast('Commande refusée'); x.close(); rer(); }, () => cmdSheet(c));
      if (k === 'rec') { save(); return receive(c); }
    };
  }
  function receive(c) {
    const x = X(), Ls = cmdLines(c).filter(d => (d.qte_recue || 0) < d.qte && !['Annulée', 'Refusée'].includes(d.etat));
    x.sheet(`<h2>Réception · ${esc(c.id)}</h2><p class="mut">Indiquez ce qui est arrivé. Un consommable devient une entrée de stock au prix de la commande ; un outil suivi à l'unité devient du matériel numéroté (un n° OT-… par pièce). La réception peut être partielle (ex. 50 reçus sur 96).</p>
      <table class="stack"><thead><tr><th>Article</th><th>Reste</th><th>Reçu maintenant</th><th>Lieu</th>${canMont() ? '<th>Prix HTVA réel</th>' : ''}</tr></thead><tbody>
      ${Ls.map(d => { const a = x.art(d.article_id); return `<tr><td><b>${esc(daLab(d))}</b><div class="mut">${a ? (a.suivi === 'unite' ? 'matériel numéroté' : 'entrée de stock') : x.canEdit() ? 'hors catalogue : l\'article est créé au catalogue puis entré en stock' : 'hors catalogue : aucun stock créé (droit Catalogue nécessaire)'}</div></td><td>${x.fq(d.qte - (d.qte_recue || 0))}</td>
        <td><input data-rq="${esc(d.id)}" type="number" inputmode="decimal" min="0" step="any" value="${d.qte - (d.qte_recue || 0)}" style="max-width:110px"></td><td><select data-rl="${esc(d.id)}">${x.opt(D().LST.filter(l => l.actif !== false).map(l => [l.id, l.nom]), d.lieu_id || x.OP().lieuDefaut, true)}</select></td>
        ${canMont() ? `<td><input data-rp="${esc(d.id)}" type="number" inputmode="decimal" min="0" step="any" value="${daPrix(d) ?? ''}" style="max-width:110px"></td>` : ''}</tr>`; }).join('')}</tbody></table>
      <div class="f2" style="margin-top:8px">${X().fld('r_gar', 'Fin de garantie du matériel reçu (facultatif)', X().inp('r_gar', '', 'date'))}${X().fld('r_com', 'Commentaire de livraison (facultatif)', '<textarea id="r_com" rows="2" placeholder="ex. bon de livraison n°…, colis abîmé, reste en rupture…"></textarea>', true)}</div>
      <p class="mut">Tout ce qui est reçu entre d'office en stock. La personne qui a demandé est prévenue : elle vient le retirer (scan de l'étiquette ou bouton « Retirer du stock » sur sa demande).</p><div id="r_w"></div>
      <div class="row" style="margin-top:14px;gap:8px"><button class="btn sec" data-r3="x">Annuler</button><span class="sp"></span><button class="btn" data-r3="ok">Enregistrer la réception</button></div>`, true);
    $('#modal').onclick = ev => { const b = ev.target.closest('[data-r3]'); if (!b) return; if (b.dataset.r3 === 'x') return cmdSheet(c);
      let n = 0, ne = 0; const gar = x.val('r_gar'), com = ($('#r_com') || {}).value || '', recap = [];
      for (const d of Ls) { const q = +(document.querySelector(`[data-rq="${d.id}"]`).value || '').replace(',', '.') || 0; if (q <= 0) continue;
        const l = document.querySelector(`[data-rl="${d.id}"]`).value || null, pi = document.querySelector(`[data-rp="${d.id}"]`), p = pi && pi.value !== '' ? +pi.value.replace(',', '.') : daPrix(d);
        let a = x.art(d.article_id);
        if (!a && d.designation && x.canEdit()) { if (!l) return void ($('#r_w').innerHTML = '<div class="alert bad">Choisissez le lieu de chaque article reçu.</div>'); a = { id: x.nextId(D().ART, 'ART-', 6), type: 'Consommable', suivi: 'quantite', fr: d.designation, unite: 'pc', tva: 21, prix_htva: p, archive: false, ancienne_ref: null, remarque: 'Créé à la réception de ' + c.id, cree: x.nowTs(), modif: x.nowTs() }; x.setAfou(a, cfou(c)); if (x.V28() && x.nextNumero) { const nb = x.nextNumero(a); if (nb) a.numero = nb; } D().ART.unshift(a); d.article_id = a.id; }
        if (a && a.suivi === 'quantite') { if (!l) return void ($('#r_w').innerHTML = '<div class="alert bad">Choisissez le lieu de chaque article reçu.</div>'); x.addMvt({ article_id: a.id, lieu_id: l, type: 'Entrée achat', qte: q, prix_htva: p, tva: a.tva, origine: 'Neuf', lien: c.id + (c.num_fournisseur ? ' · ' + c.num_fournisseur : '') }); }
        else if (a) { for (let k = 0; k < Math.min(50, Math.round(q)); k++) { D().EXE.unshift({ id: x.nextId(D().EXE, 'OT-', 6), article_id: a.id, num_serie: null, lieu_id: l, usage: 'Individuel', etat: 'Bon', origine: 'Neuf', date_entree: iso(TODAY), date_sortie: null, motif_sortie: null, prix_achat_htva: p, tva: a.tva, fin_garantie: gar, dernier_etal: null, dernier_vca: null, ancienne_affectation: null, remarque: 'Reçu par ' + c.id + ' · ' + d.id, cree: x.nowTs(), modif: x.nowTs() }); ne++; } x.mirror(a); }
        if (p != null && canMont()) d.prix_htva = p;
        d.qte_recue = X().r3((d.qte_recue || 0) + q); d.etat = d.qte_recue >= d.qte ? 'Reçue' : 'Reçue partiellement'; d.modif = x.nowTs(); n++;
        const ln = x.lieu(l)?.nom || ''; recap.push(x.fq(q) + ' × ' + daLab(d)); jr(d, d.etat === 'Reçue' ? 'Livrée' : 'Livrée en partie', [ln ? 'en stock : ' + ln : '', com].filter(Boolean).join(' · '), { q });
        if (window.NTF && d.demandeur && d.demandeur !== x.meName()) NTF.send(d.demandeur, { type: 'Demande d\'achat', titre: (d.etat === 'Reçue' ? 'Arrivé, à retirer : ' : 'Arrivé en partie, à retirer : ') + daLab(d), texte: x.fq(q) + ' en stock' + (ln ? ' (' + ln + ')' : '') + ' · venez le retirer : scannez l\'étiquette ou ouvrez la demande › Retirer du stock · ' + c.id, lien: 'da:' + d.id }); }
      if (!n) return void ($('#r_w').innerHTML = '<div class="alert bad">Aucune quantité reçue.</div>');
      const all = cmdLines(c).filter(d => !['Annulée', 'Refusée'].includes(d.etat));
      c.etat = all.every(d => d.etat === 'Reçue') ? 'Reçue' : 'Reçue partiellement'; c.modif = x.nowTs(); jr(c, c.etat === 'Reçue' ? 'Livrée' : 'Livrée en partie', com, { lignes: recap.join(' · ') });
      C.log('Outillage', `Réception ${c.id} : ${n} ligne(s)${ne ? ', ' + ne + ' matériel(s) créé(s)' : ''}`);
      toast(`Réception enregistrée${ne ? ' · ' + ne + ' matériel(s) numéroté(s) créé(s)' : ''}`); cmdSheet(c); rer(); };
  }
  function cmdPdf(c) {
    if (!window.jspdf) return toast('Générateur PDF indisponible');
    const x = X(), { jsPDF } = window.jspdf, doc = new jsPDF({ unit: 'mm', format: 'a4' }), f = x.fou(cfou(c)) || {}, Ls = cmdLines(c);
    if (window.OUTV) OUTV.LOGO.pdf(doc, 195, 8, 16);
    doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.text('Bon de commande ' + c.id, 15, 20);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10);
    doc.text([x.OP().logoTxt || 'CHU Brugmann – Régie technique', 'Date : ' + fr(c.date_cmd || iso(TODAY)) + (c.date_prevue ? ' · livraison souhaitée : ' + fr(c.date_prevue) : ''), 'Établi par : ' + (c.par || x.meName())], 15, 28);
    doc.text(['Fournisseur : ' + (f.nom || '—'), f.num_client ? 'N° client : ' + f.num_client : '', f.contact ? 'Contact : ' + f.contact : '', [f.telephone, f.email].filter(Boolean).join(' · ')].filter(Boolean), 120, 28);
    let y = 52; doc.setFont('helvetica', 'bold'); doc.text('Réf. fournisseur', 15, y); doc.text('Désignation', 50, y); doc.text('Qté', 140, y); if (canMont()) { doc.text('PU HTVA', 155, y); doc.text('Total', 180, y); }
    doc.line(15, y + 2, 195, y + 2); doc.setFont('helvetica', 'normal'); y += 8; let tot = 0;
    Ls.forEach(d => { const a = x.art(d.article_id) || {}; const des = doc.splitTextToSize(daLab(d), 85); if (y + des.length * 5 > 280) { doc.addPage(); y = 20; }
      doc.text(String(a.ref_fournisseur || a.ref_fabricant || ''), 15, y); doc.text(des, 50, y); doc.text(x.fq(d.qte) + ' ' + (a.unite || ''), 140, y);
      if (canMont() && daPrix(d) != null) { doc.text(x.num2(daPrix(d)), 155, y); doc.text(x.num2(daTot(d)), 180, y); tot += daTot(d); } y += des.length * 5 + 2; });
    if (canMont()) { doc.line(15, y, 195, y); y += 6; doc.setFont('helvetica', 'bold'); doc.text('Total HTVA : ' + x.num2(tot) + ' €', 195, y, { align: 'right' }); }
    if (c.remarque) { doc.setFont('helvetica', 'normal'); doc.text(doc.splitTextToSize('Remarque : ' + c.remarque, 180), 15, y + 10); }
    const blob = doc.output('blob'), name = 'Bon_de_commande_' + c.id + '.pdf';
    if (window.PLN && PLN.saveBlob) PLN.saveBlob(name, blob, t => { const w = $('#c_w'); if (w) w.innerHTML = t; });
  }

  /* =============== onglet Commandes =============== */
  function tabCommandes() {
    if (!on()) return '<div class="card"><div class="alert w">Exécutez le script SQL « 27_outillage_achats_controles.sql » dans Supabase pour activer les demandes d\'achat et les commandes.</div></div>';
    const x = X(), q = st.daQ.toLowerCase();
    const das = D().DA.filter(d => (st.daF === 'ouvertes' ? OPEN.includes(d.etat) : st.daF === 'mes' ? d.demandeur === x.meName() : st.daF === 'avalider' ? d.etat === 'Demandée' : st.daF === 'tous' ? true : d.etat === st.daF) && (!q || [d.id, daLab(d), d.demandeur, d.responsable, d.lien, d.origine].join(' ').toLowerCase().includes(q)));
    const cmds = D().CMD.filter(c => st.cmdF === 'ouvertes' ? !['Reçue', 'Annulée', 'Refusée'].includes(c.etat) : true);
    const nV = D().DA.filter(d => d.etat === 'Demandée').length, nC = D().DA.filter(d => d.etat === 'Validée' && !d.commande_id).length, nR = D().CMD.filter(c => ['Envoyée', 'Reçue partiellement'].includes(c.etat)).length, late = D().CMD.filter(c => ['Envoyée', 'Reçue partiellement'].includes(c.etat) && c.date_prevue && dl(c.date_prevue) < 0).length;
    const badge = e => `<span class="tag ${e === 'Demandée' ? 's-att' : e === 'Validée' ? 's-afaire' : e === 'Commandée' || e === 'Envoyée' ? 's-plan' : e.startsWith('Reçue') ? 's-real' : 's-retard'}">${esc(e === 'Envoyée' ? 'Commandée' : e === 'Reçue' ? 'Livrée' : e === 'Reçue partiellement' ? 'Livrée en partie' : e)}</span>`;
    return `<div class="grid"><div class="kpi"><b style="color:${nV ? 'var(--org)' : 'inherit'}">${nV}</b><span>demandes à valider</span></div><div class="kpi"><b>${nC}</b><span>validées à commander</span></div><div class="kpi"><b>${nR}</b><span>commandes en attente de livraison</span></div><div class="kpi"><b style="color:${late ? 'var(--bad)' : 'inherit'}">${late}</b><span>livraisons en retard</span></div></div>
      <div class="card"><div class="row" style="gap:8px;flex-wrap:wrap"><h2>Achats</h2><span class="sp"></span>${canDem() && window.OUTV ? '<button class="btn sec" data-o7="pk">🛒 Panier (plusieurs articles)</button>' : ''}${canDem() ? '<button class="btn" data-o3="daNew">+ Demande d\'achat</button>' : ''}</div>
      <div class="tabs" style="margin-top:8px"><button data-o3="dsv" data-k="da" class="${st.dsv === 'da' ? 'on' : ''}">Demandes</button><button data-o3="dsv" data-k="cmd" class="${st.dsv === 'cmd' ? 'on' : ''}">Commandes</button></div></div>
      ${st.dsv === 'cmd' ? `<div class="card"><div class="filters"><select id="o3cf">${X().opt([['ouvertes', 'En cours'], ['tous', 'Toutes']], st.cmdF)}</select></div>
        <table class="stack o2tbl"><thead><tr><th>Commande</th><th>Fournisseur</th><th>État</th><th>Lignes</th>${canMont() ? '<th>Montant HTVA</th>' : ''}<th>Livraison</th></tr></thead><tbody>
        ${cmds.map(c => `<tr data-o3="cmd" data-id="${esc(c.id)}" style="cursor:pointer"><td class="o2t"><b>${esc(c.id)}</b><div class="mut">${c.num_fournisseur ? esc(c.num_fournisseur) : ''}</div></td><td>${esc(x.fou(cfou(c))?.nom || '—')}</td><td>${badge(c.etat)}</td><td>${cmdLines(c).length}</td>${canMont() ? `<td>${x.eur(Math.round(cmdTot(c) * 100) / 100)}</td>` : ''}<td>${c.date_prevue ? (dl(c.date_prevue) < 0 && !['Reçue', 'Annulée'].includes(c.etat) ? `<span class="tag s-retard">prévue ${fr(c.date_prevue)}</span>` : fr(c.date_prevue)) : '—'}</td></tr>`).join('') || '<tr><td colspan="6" class="mut o2t">Aucune commande.</td></tr>'}</tbody></table></div>`
      : `<div class="card"><div class="filters"><input id="o3dq" placeholder="Rechercher (article, demandeur, lien, DA-…)" value="${esc(st.daQ)}"><select id="o3df">${X().opt([['ouvertes', 'En cours'], ['avalider', 'À valider'], ['mes', 'Mes demandes'], ['Reçue', 'Reçues'], ['Refusée', 'Refusées'], ['Annulée', 'Annulées'], ['tous', 'Toutes']], st.daF)}</select></div>
        ${canCmd() ? `<div class="row" style="margin:8px 0"><span class="mut">${nC} validée${nC > 1 ? 's' : ''} sans commande</span><span class="sp"></span>${nC ? '<button class="btn sec s" data-o3="cmdAll">Regrouper par fournisseur en commandes</button>' : ''}</div>` : ''}
        <table class="stack o2tbl"><thead><tr><th>Article</th><th>Quantité</th><th>Origine</th><th>Demandeur · responsable</th><th>État</th>${canMont() ? '<th>Montant HTVA</th>' : ''}<th>Date</th></tr></thead><tbody>
        ${das.map(d => `<tr data-o3="da" data-id="${esc(d.id)}" style="cursor:pointer"><td class="o2t"><b>${esc(daLab(d))}</b><div class="mut">${esc(d.id)}${d.commande_id ? ' · ' + esc(d.commande_id) : ''}</div></td><td>${x.fq(d.qte)}${d.qte_recue ? ' <span class="mut">(reçu ' + x.fq(d.qte_recue) + ')</span>' : ''}</td><td>${esc(d.origine || '—')}<div class="mut">${esc(d.lien || '')}</div></td><td>${esc(d.demandeur || '—')}<div class="mut">${esc(d.responsable || '')}</div></td><td>${badge(d.etat)}${d.etat === 'Demandée' && d.valide1_par ? '<div class="mut">1/2 validé</div>' : ''}</td>${canMont() ? `<td>${daTot(d) == null ? '—' : x.eur(daTot(d))}</td>` : ''}<td>${fr(String(d.cree).slice(0, 10))}</td></tr>`).join('') || '<tr><td colspan="7" class="mut o2t">Aucune demande.</td></tr>'}</tbody></table></div>`}`;
  }
  function cmdAll() {
    const x = X(), by = {}; D().DA.filter(d => d.etat === 'Validée' && !d.commande_id).forEach(d => { const f = daFou(d) || ''; (by[f] = by[f] || []).push(d); });
    let n = 0; Object.entries(by).forEach(([f, das]) => { let c = D().CMD.find(o => o.etat === 'Brouillon' && (cfou(o) || '') === f); if (!c) { c = { id: x.nextId(D().CMD, 'CMD-' + iso(TODAY).slice(0, 4) + '-', 4), cree: x.nowTs(), fournisseur_id: null, ...(x.V28() ? { societe_id: f || null } : { fournisseur_id: f || null }), etat: 'Brouillon', date_cmd: null, date_prevue: null, num_fournisseur: null, par: x.meName(), remarque: null, modif: x.nowTs() }; D().CMD.unshift(c); n++; } das.forEach(d => { d.commande_id = c.id; d.modif = x.nowTs(); }); });
    st.dsv = 'cmd'; toast(`${n} commande(s) en brouillon créée(s)`); rer();
  }

  /* =============== contrôles, indisponibilité, blocage, réservations (fiche matériel) =============== */
  const ctlOf = id => D().CTL.filter(c => c.exemplaire_id === id).sort((a, b) => b.date_ctrl.localeCompare(a.date_ctrl));
  const resOf = id => D().RES.filter(r => r.exemplaire_id === id && r.au >= iso(TODAY)).sort((a, b) => a.du.localeCompare(b.du));
  function exeExtra(e) {
    if (!on()) return '';
    const x = X(), a = x.art(e.article_id) || {}, cs = ctlOf(e.id), rs = resOf(e.id), ed = canCtl() && !e.date_sortie;
    const virt = [a.etal_requis && e.dernier_etal && !cs.some(c => c.type === 'Étalonnage') ? { type: 'Étalonnage', date_ctrl: e.dernier_etal, resultat: 'repris', v: 1 } : null, a.vca_requise && e.dernier_vca && !cs.some(c => c.type !== 'Étalonnage') ? { type: 'VCA', date_ctrl: e.dernier_vca, resultat: 'repris', v: 1 } : null].filter(Boolean);
    return `<div class="card" style="margin:12px 0 0;padding:12px">${e.indispo || e.bloque ? `<div class="alert w" style="margin-bottom:8px">${e.indispo ? `<b>${esc(e.indispo)}</b> depuis le ${fr(e.indispo_depuis)}${e.indispo_retour ? ' · retour attendu le ' + fr(e.indispo_retour) + (dl(e.indispo_retour) < 0 ? ' (dépassé)' : '') : ''}` : ''}${e.bloque ? (e.indispo ? ' · ' : '') + '<b>Bloqué</b> : ne pas utiliser' : ''}</div>` : ''}
      <div class="row" style="gap:8px;flex-wrap:wrap"><h3 style="margin:0">Contrôles</h3><span class="sp"></span>${ed ? `<button class="btn sec s" data-o3="ctl" data-id="${esc(e.id)}">+ Contrôle</button>${e.indispo ? `<button class="btn sec s" data-o3="back" data-id="${esc(e.id)}">Retour (disponible)</button>` : `<button class="btn sec s" data-o3="send" data-k="En étalonnage" data-id="${esc(e.id)}">Envoyer en étalonnage</button><button class="btn sec s" data-o3="send" data-k="En réparation" data-id="${esc(e.id)}">Envoyer en réparation</button>`}<button class="btn sec s" data-o3="block" data-id="${esc(e.id)}">${e.bloque ? 'Débloquer' : 'Bloquer'}</button>` : ''}</div>
      ${cs.length + virt.length ? `<div class="list" style="margin-top:6px">${[...cs, ...virt].map(c => `<div class="item" style="cursor:default"><div class="cat">${esc(c.type.slice(0, 4))}</div><div style="flex:1"><div class="t">${esc(c.type)} · ${fr(c.date_ctrl)} · ${c.v ? '<span class="mut">date reprise, sans certificat</span>' : esc(c.resultat || '')}</div><div class="mut">${esc([c.organisme, c.num_certificat ? 'certificat ' + c.num_certificat : '', c.par, c.remarque].filter(Boolean).join(' · '))}</div></div>${c.certificat ? `<button class="btn sec s" data-o3="cert" data-p="${esc(c.certificat)}">Certificat</button>` : ''}</div>`).join('')}</div>` : '<p class="mut">Aucun contrôle enregistré.</p>'}
      ${e.usage === 'Commun' ? `<div class="row" style="gap:8px;margin-top:10px"><h3 style="margin:0">Réservations</h3><span class="sp"></span>${lv('o_com') >= 1 || canCtl() ? `<button class="btn sec s" data-o3="res" data-id="${esc(e.id)}">+ Réserver</button>` : ''}</div>${rs.length ? `<div class="list" style="margin-top:6px">${rs.map(r => `<div class="item" style="cursor:default;display:flex;gap:8px;align-items:center"><div style="flex:1"><div class="t">${esc(r.qui)} · ${fr(r.du)}${r.au !== r.du ? ' → ' + fr(r.au) : ''}</div><div class="mut">${esc(r.motif || '')}</div></div><button class="btn sec s" data-o3="resDel" data-id="${esc(r.id)}" aria-label="Supprimer la réservation">✕</button></div>`).join('')}</div>` : '<p class="mut">Aucune réservation à venir.</p>'}` : ''}</div>`;
  }
  function ctlForm(e, type, then) {
    const x = X(), a = x.art(e.article_id) || {};
    const t0 = type || (a.etal_requis ? 'Étalonnage' : a.type === 'EPC' ? 'Contrôle EPC' : a.type === 'EPI' ? 'Contrôle EPI' : 'VCA');
    x.sheet(`<h2>Contrôle · ${esc(e.id)}</h2><p class="mut">${esc(a.fr || '')}. La prochaine échéance est recalculée : date du contrôle + périodicité de l'article (${a.etal_mois || 12} mois pour l'étalonnage, ${a.vca_mois || 12} mois pour la VCA).</p>
      <div class="f2">${x.fld('k_t', 'Type', `<select id="k_t">${x.opt(CTYPES, t0)}</select>`)}${x.fld('k_d', 'Date du contrôle *', x.inp('k_d', iso(TODAY), 'date'))}${x.fld('k_r', 'Résultat', `<select id="k_r">${x.opt(['Conforme', 'Non conforme', 'Réparé'], 'Conforme')}</select>`)}
        ${x.fld('k_o', 'Organisme / contrôleur', x.inp('k_o', ''))}${x.fld('k_n', 'N° de certificat', x.inp('k_n', ''))}${x.fld('k_f', 'Certificat (PDF ou photo, 10 Mo max)', '<input id="k_f" type="file" accept="application/pdf,image/*">')}${x.fld('k_rem', 'Remarque', x.inp('k_rem', ''), true)}</div>
      <div id="k_w"></div><div class="row" style="margin-top:14px;gap:8px"><button class="btn sec" data-k3="x">Annuler</button><span class="sp"></span><button class="btn" data-k3="ok">Enregistrer</button></div>`);
    $('#modal').onclick = async ev => { const b = ev.target.closest('[data-k3]'); if (!b) return; if (b.dataset.k3 === 'x') return then ? then() : x.close();
      const d = x.val('k_d'); if (!d) return void ($('#k_w').innerHTML = '<div class="alert bad">Indiquez la date.</div>');
      const f = $('#k_f').files[0]; if (f && f.size > 10485760) return void ($('#k_w').innerHTML = '<div class="alert bad">Fichier trop lourd (10 Mo max).</div>');
      const c = { id: 'CT-' + t36(), exemplaire_id: e.id, type: x.val('k_t'), date_ctrl: d, resultat: x.val('k_r'), organisme: x.val('k_o'), num_certificat: x.val('k_n'), certificat: null, par: x.meName(), remarque: x.val('k_rem'), cree: x.nowTs() };
      if (f) { try { const ext = (f.name.split('.').pop() || 'pdf').toLowerCase().replace(/[^a-z0-9]/g, ''); c.certificat = `out/ctl/${c.id}.${ext}`; await DB.queueUpload(c.certificat, f); } catch (err) { c.certificat = null; toast('Certificat non joint : ' + (err.message || err)); } }
      D().CTL.push(c);
      if (c.type === 'Étalonnage') { if (!e.dernier_etal || d > e.dernier_etal) e.dernier_etal = d; } else if (!e.dernier_vca || d > e.dernier_vca) e.dernier_vca = d;
      if (c.resultat === 'Non conforme') e.etat = 'À réparer'; else if (c.resultat === 'Réparé' && KOE.includes(e.etat)) e.etat = 'Bon';
      if (e.indispo === 'En étalonnage' && c.type === 'Étalonnage') { e.indispo = null; e.indispo_depuis = null; e.indispo_retour = null; }
      e.modif = x.nowTs(); x.mirror(x.art(e.article_id) || {}); C.log('Outillage', `Contrôle ${c.type} ${e.id} le ${fr(d)} : ${c.resultat}`);
      toast('Contrôle enregistré'); rer(); then ? then(`Contrôle « ${c.type} » du ${fr(d)} enregistré (${c.resultat})${c.certificat ? ' avec certificat' : ''} · prochaine échéance recalculée`) : x.close(); };
  }
  function sendForm(e, kind, then) {
    const x = X();
    x.sheet(`<h2>${esc(kind)} · ${esc(e.id)}</h2><p class="mut">Le matériel est sorti temporairement : il n'est ni perdu, ni disponible. Il apparaît dans « Points à traiter » si le retour attendu est dépassé.</p>
      <div class="f2">${x.fld('s_dep', 'Depuis le', x.inp('s_dep', iso(TODAY), 'date'))}${x.fld('s_ret', 'Retour attendu le', x.inp('s_ret', dAdd(kind === 'En étalonnage' ? 21 : 14), 'date'))}${x.fld('s_chez', 'Chez (société)', `<select id="s_chez">${x.fouOpts(null, true)}</select>`)}${x.fld('s_rem', 'Remarque', x.inp('s_rem', ''))}</div>
      <div class="row" style="margin-top:14px;gap:8px"><button class="btn sec" data-s4="x">Annuler</button><span class="sp"></span><button class="btn" data-s4="ok">Enregistrer</button></div>`);
    $('#modal').onclick = ev => { const b = ev.target.closest('[data-s4]'); if (!b) return; if (b.dataset.s4 === 'x') return then ? then() : x.close();
      const chez = (x.fou(x.val('s_chez')) || {}).nom || ''; e.indispo = kind; e.indispo_depuis = x.val('s_dep') || iso(TODAY); e.indispo_retour = x.val('s_ret'); if (chez || x.val('s_rem')) e.remarque = [e.remarque, kind + (chez ? ' chez ' + chez : '') + (x.val('s_rem') ? ' : ' + x.val('s_rem') : '')].filter(Boolean).join(' · '); e.modif = x.nowTs();
      x.mirror(x.art(e.article_id) || {}); toast(kind + ' : ' + e.id); rer(); then ? then(`${kind} depuis le ${fr(e.indispo_depuis)}${chez ? ' chez ' + chez : ''}${e.indispo_retour ? ' · retour attendu le ' + fr(e.indispo_retour) : ''} · l'outil n'est plus empruntable`) : x.close(); };
  }
  function resForm(e, then) {
    const x = X();
    x.sheet(`<h2>Réserver · ${esc(e.id)}</h2><p class="mut">${esc(x.art(e.article_id)?.fr || '')}</p>
      <div class="f2">${x.fld('v_qui', 'Pour', `<input id="v_qui" list="v_qui_l" value="${esc(x.meName())}"><datalist id="v_qui_l">${names().map(n => `<option value="${esc(n)}">`).join('')}</datalist>`)}${x.fld('v_du', 'Du', x.inp('v_du', dAdd(1), 'date'))}${x.fld('v_au', 'Au', x.inp('v_au', dAdd(1), 'date'))}${x.fld('v_m', 'Motif', x.inp('v_m', ''), true)}</div>
      <div id="v_w"></div><div class="row" style="margin-top:14px;gap:8px"><button class="btn sec" data-v4="x">Annuler</button><span class="sp"></span><button class="btn" data-v4="ok">Réserver</button></div>`);
    $('#modal').onclick = ev => { const b = ev.target.closest('[data-v4]'); if (!b) return; if (b.dataset.v4 === 'x') return then ? then() : x.close();
      const r = { id: 'RS-' + t36(), exemplaire_id: e.id, qui: x.val('v_qui'), du: x.val('v_du'), au: x.val('v_au') || x.val('v_du'), motif: x.val('v_m'), par: x.meName(), cree: x.nowTs() };
      if (!r.qui || !r.du) return void ($('#v_w').innerHTML = '<div class="alert bad">Indiquez la personne et la date.</div>'); if (r.au < r.du) return void ($('#v_w').innerHTML = '<div class="alert bad">La date de fin est avant la date de début.</div>');
      const clash = D().RES.find(o => o.exemplaire_id === e.id && o.du <= r.au && o.au >= r.du);
      if (clash && !b.dataset.force) { b.dataset.force = '1'; return void ($('#v_w').innerHTML = `<div class="alert w">Déjà réservé par ${esc(clash.qui)} du ${fr(clash.du)} au ${fr(clash.au)}. Cliquez encore pour réserver quand même.</div>`); }
      D().RES.push(r); toast(`Réservé pour ${r.qui} le ${fr(r.du)}`); rer(); then ? then(`Réservé pour ${r.qui} du ${fr(r.du)} au ${fr(r.au)}`) : x.close(); };
  }
  /* badge dans « Outillage commun » (référence de l'ancien catalogue) */
  function resBadge(ref) {
    if (!on()) return ''; const a = D().ART.find(o => (o.ancienne_ref || o.id) === ref); if (!a) return '';
    const ex = D().EXE.filter(e => e.article_id === a.id && e.usage === 'Commun' && !e.date_sortie); if (!ex.length) return '';
    const r = ex.flatMap(e => resOf(e.id))[0], e = ex.find(o => o.indispo || o.bloque);
    return (r ? `<div><span class="tag s-plan">réservé ${fr(r.du)} · ${esc(r.qui)}</span></div>` : '') + (e ? `<div><span class="tag s-retard">${esc(e.indispo || 'bloqué')}</span></div>` : '');
  }

  /* =============== départ d'un technicien =============== */
  function departSheet(name) {
    const x = X(), O = OLD(), aff = O.AFF.filter(a => a.tech === name && a.st === 'Actif'), emp = O.EMP.filter(e => e.qui === name && e.st === 'En cours'), epi = (O.EPID || []).filter(e => e.qui === name);
    const exe = D().EXE.filter(e => !e.date_sortie && aff.some(a => a.id === e.ancienne_affectation));
    const nm = r => (O.CAT.find(c => c.ref === r) || {}).fr || r;
    const html = `<h2>Départ · ${esc(name)}</h2><p class="mut">Tout ce que ${esc(name)} détient encore, à récupérer avec une fiche de restitution (onglet Par technicien).</p>
      <h3>Outils individuels (${aff.length})</h3>${aff.length ? `<ul>${aff.map(a => `<li>${esc(nm(a.ref))} · ${esc(a.ref)}${+a.q > 1 ? ' × ' + a.q : ''}${exe.filter(e => e.ancienne_affectation === a.id).length ? ' · ' + exe.filter(e => e.ancienne_affectation === a.id).map(e => e.id).join(', ') : ''}</li>`).join('')}</ul>` : '<p class="mut">Aucun.</p>'}
      ${(() => { if (!(window.OUTS && OUTS.on())) return ''; const more = D().EXE.filter(e => !e.date_sortie && !exe.includes(e) && OUTS.empOf(e).type === 'Technicien' && OUTS.empOf(e).lib === name); return more.length ? `<h3>Autre matériel chez ${esc(name)} (${more.length})</h3><ul>${more.map(e => `<li>${esc((x.art(e.article_id) || {}).fr || '')} · ${esc(e.id)}</li>`).join('')}</ul>` : ''; })()}
      <h3>Emprunts en cours (${emp.length})</h3>${emp.length ? `<ul>${emp.map(e => `<li>${esc(nm(e.ref))} · depuis le ${fr(e.sortie)}</li>`).join('')}</ul>` : '<p class="mut">Aucun.</p>'}
      <h3>EPI remis (${epi.length})</h3>${epi.length ? `<ul>${epi.map(e => `<li>${esc((e.article_id && (x.art(e.article_id) || {}).fr) || nm(e.ref))}${e.taille ? ' · taille ' + esc(e.taille) : ''} · remis le ${fr(e.remis)}</li>`).join('')}</ul>` : '<p class="mut">Aucun.</p>'}`;
    x.sheet(html + `<div class="row" style="margin-top:14px;gap:8px"><button class="btn sec" data-z3="x">Fermer</button><span class="sp"></span><button class="btn" data-z3="pr">Imprimer la liste</button></div>`, true);
    $('#modal').onclick = ev => { const b = ev.target.closest('[data-z3]'); if (!b) return; if (b.dataset.z3 === 'x') return x.close(); if (window.printPage) window.printPage('Départ ' + name, 'body{font:13px system-ui;padding:20px}h2{margin:0 0 4px}h3{margin:14px 0 4px}.mut{color:#666}', (window.OUTV ? OUTV.LOGO.html() : '') + html); };
  }

  /* =============== besoin à 8 semaines =============== */
  function besoin() {
    const x = X(), INT = C.INT ? C.INT() : [], end = dAdd(56), cnt = {}, need = {}, det = {};
    INT.filter(i => i.type === 'Préventif' && !i.real && i.plan && i.plan >= iso(TODAY) && i.plan <= end && (!i.etat || i.etat[0] !== 'Annulée')).forEach(i => { const p = window.PLN && PLN.planOf ? PLN.planOf(i) : null; if (!p) return; cnt[p.id] = (cnt[p.id] || 0) + 1; });
    D().PCO.forEach(l => { const n = cnt[l.plan_id] || 0; if (!n) return; need[l.article_id] = (need[l.article_id] || 0) + n * l.qte; (det[l.article_id] = det[l.article_id] || []).push(`${n} × ${x.fq(l.qte)}`); });
    const M = x.stockMap();
    return Object.keys(need).map(aid => { const a = x.art(aid); if (!a) return null; let stock = 0, mini = 0; M.forEach((v, k) => { if (k.startsWith(aid + '@')) stock += v; }); D().SEU.forEach(s => { if (s.article_id === aid) mini += +s.mini || 0; });
      const cmd = D().DA.filter(d => d.article_id === aid && OPEN.includes(d.etat)).reduce((s, d) => s + d.qte - (d.qte_recue || 0), 0), cond = +a.conditionnement || 1;
      const raw = x.r3(need[aid] + mini - stock - cmd), q = raw > 0 ? Math.ceil(raw / cond) * cond : 0;
      return { a, B: x.r3(need[aid]), det: det[aid].join(' + '), mini, stock: x.r3(stock), cmd: x.r3(cmd), raw, q, cond }; }).filter(Boolean).sort((p, q) => q.q - p.q);
  }
  function viewBesoin() {
    if (!on()) return '';
    const x = X(), R = besoin(), plans = window.PLN && PLN.plans ? PLN.plans().filter(p => p.actif !== false) : [], ed = x.canStk();
    return `<div class="card"><h3>Besoin à 8 semaines</h3><p class="mut">Pour chaque consommable : besoin B = somme, sur les interventions préventives prévues d'ici le ${fr(dAdd(56))}, de la quantité prévue dans leur plan de travail. À commander = B + seuil mini − stock − déjà demandé ou commandé, arrondi au conditionnement supérieur.</p>
      ${R.length ? `<table class="stack o2tbl"><thead><tr><th>Article</th><th>Besoin B</th><th>Seuil</th><th>Stock</th><th>Déjà commandé</th><th>À commander</th><th></th></tr></thead><tbody>${R.map(r => `<tr><td class="o2t"><b>${esc(r.a.fr)}</b><div class="mut">${esc(r.a.ancienne_ref || r.a.id)}</div></td><td>${x.fq(r.B)}<div class="mut">${esc(r.det)}</div></td><td>${x.fq(r.mini)}</td><td>${x.fq(r.stock)}</td><td>${x.fq(r.cmd)}</td>
        <td>${r.q ? `<b>${x.fq(r.q)}</b><div class="mut">${x.fq(r.B)} + ${x.fq(r.mini)} − ${x.fq(r.stock)} − ${x.fq(r.cmd)} = ${x.fq(r.raw)}${r.cond > 1 ? ' → ⌈' + x.fq(r.raw) + ' ÷ ' + x.fq(r.cond) + '⌉ × ' + x.fq(r.cond) : ''}</div>` : '<span class="tag s-real">suffisant</span>'}</td><td>${r.q && canDem() ? `<button class="btn sec s" data-o3="daB" data-id="${esc(r.a.id)}" data-q="${r.q}">Créer la demande</button>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="mut">Aucun besoin calculé : indiquez ci-dessous les consommables prévus dans les plans de travail.</p>'}</div>
      <div class="card"><h3>Consommables prévus par plan de travail</h3><p class="mut">Quantité utilisée à chaque intervention du plan (ex. CTA semestriel : 2 filtres F7).</p>
      ${plans.map(p => { const Ls = D().PCO.filter(l => l.plan_id === p.id); return `<div class="item" style="cursor:default;display:flex;gap:8px;align-items:flex-start"><div style="flex:1"><div class="t">${esc(p.nom)}</div><div class="row" style="gap:6px;flex-wrap:wrap;margin-top:4px">${Ls.map(l => `<span class="tag s-afaire" style="font-size:13px">${esc(x.art(l.article_id)?.fr || l.article_id)} × ${x.fq(l.qte)}${ed ? ` <button data-o3="pcoDel" data-id="${esc(l.id)}" style="border:0;background:none;cursor:pointer" aria-label="Retirer">✕</button>` : ''}</span>`).join('') || '<span class="mut">aucun</span>'}</div></div>${ed ? `<button class="btn sec s" data-o3="pcoAdd" data-id="${esc(p.id)}">+ Consommable</button>` : ''}</div>`; }).join('') || '<p class="mut">Aucun plan de travail actif.</p>'}</div>`;
  }
  function pcoForm(pid) {
    const x = X(), p = (PLN.plans() || []).find(o => o.id === pid);
    x.sheet(`<h2>Consommable prévu</h2><p class="mut">${esc(p?.nom || '')}</p><div class="f2">${x.fld('pc_a', 'Article (suivi en quantité) *', `<select id="pc_a">${x.opt(x.qArts().map(a => [a.id, a.fr + ' · ' + (a.ancienne_ref || a.id)]), '', true)}</select>`, true)}${x.fld('pc_q', 'Quantité par intervention *', x.inp('pc_q', 1, 'number'))}</div>
      <div class="row" style="margin-top:14px;gap:8px"><button class="btn sec" data-q3="x">Annuler</button><span class="sp"></span><button class="btn" data-q3="ok">Ajouter</button></div>`);
    $('#modal').onclick = ev => { const b = ev.target.closest('[data-q3]'); if (!b) return; if (b.dataset.q3 === 'x') return x.close();
      const a = x.val('pc_a'), q = x.numv('pc_q'); if (!a || !q) return; const id = pid + '@' + a, o = D().PCO.find(l => l.id === id);
      if (o) o.qte = q; else D().PCO.push({ id, plan_id: pid, article_id: a, qte: q }); toast('Consommable prévu enregistré'); x.close(); rer(); };
  }

  /* =============== tableau de bord =============== */
  function collect() {
    const x = X(), O = OLD(), I = [], today = iso(TODAY);
    const it = (cad, tag, cls, t, d, acts, ctx, sev = 1) => I.push({ cad, tag, cls, t, d, acts, ctx, sev });
    /* cadre 1 : emprunts */
    O.EMP.filter(e => e.st === 'En cours').forEach(e => { const c = O.CAT.find(o => o.ref === e.ref) || {}, nm = c.fr || e.desc || e.ref, why = [];
      if (e.prev && dl(e.prev) < 0) why.push(['Retour en retard', `retour prévu le ${fr(e.prev)} (${-dl(e.prev)} j de retard)`, 3]);
      if (!e.prev) why.push(['Sans date de retour', 'aucune date de retour prévue', 2]);
      if (!activeName(e.qui)) why.push(['Personne inactive', e.qui + ' n\'est plus active', 3]);
      if (['À réparer', 'Hors service', 'Perdu'].includes(c.etat) || (c.etal && dl(c.etal) < 0)) why.push(['Outil à vérifier', c.etal && dl(c.etal) < 0 ? 'étalonnage dépassé' : 'outil marqué « ' + c.etat + ' »', 2]);
      if (e.sortie && dl(e.sortie) < -30) why.push(['Emprunt > 30 jours', 'emprunté depuis le ' + fr(e.sortie), 1]);
      if (!why.length) return; why.sort((p, q) => q[2] - p[2]);
      it(1, why[0][0], why[0][2] >= 3 ? 's-retard' : 's-att', nm, `${esc(e.qui)} · ${why.map(w => w[1]).join(' · ')}`, ['ret', 'ext', 'rap', 'lost'], { e, nm }, why[0][2]); });
    /* cadre 2 : à commander */
    D().DA.filter(d => OPEN.includes(d.etat)).forEach(d => it(2, d.etat + (d.etat === 'Demandée' && d.valide1_par ? ' (1/2)' : ''), d.etat === 'Demandée' ? 's-att' : d.etat === 'Validée' ? 's-afaire' : 's-plan', esc(daLab(d)) + ' × ' + x.fq(d.qte), `${esc(d.origine || 'Manuel')} · ${esc(d.demandeur || '')}${d.responsable ? ' → ' + esc(d.responsable) : ''} · ${fr(String(d.cree).slice(0, 10))}`, ['daOpen'], { d }, d.etat === 'Demandée' ? 2 : 1));
    const openArt = new Set(D().DA.filter(d => OPEN.includes(d.etat)).map(d => d.article_id));
    if (x.stockOn()) { const M = x.stockMap(); D().SEU.forEach(s => { if (s.mini == null || openArt.has(s.article_id)) return; const qn = M.get(s.article_id + '@' + s.lieu_id) || 0; if (qn >= s.mini) return; const a = x.art(s.article_id); if (!a || a.archive) return; const cond = +a.conditionnement || 1, need = Math.max(0, (s.cible ?? s.mini) - qn), q = Math.ceil(need / cond) * cond || cond;
      it(2, 'Sous le seuil', 's-retard', esc(a.fr), `${esc(x.lieu(s.lieu_id)?.nom || '')} : stock ${x.fq(qn)} pour un seuil de ${x.fq(s.mini)} · à commander ${s.cible != null ? 'cible ' + x.fq(s.cible) : 'seuil ' + x.fq(s.mini)} − ${qn < 0 ? '(' + x.fq(qn) + ')' : x.fq(qn)}${cond > 1 ? ', arrondi à ' + x.fq(cond) : ''} = <b>${x.fq(q)}</b>`, ['daNewQ'], { a, q, lieu: s.lieu_id, orig: 'Stock sous le seuil' }, 2); openArt.add(a.id); }); }
    besoin().filter(r => r.q > 0 && !openArt.has(r.a.id)).forEach(r => it(2, 'Besoin 8 sem.', 's-att', esc(r.a.fr), `besoin ${x.fq(r.B)} + seuil ${x.fq(r.mini)} − stock ${x.fq(r.stock)} − commandé ${x.fq(r.cmd)} → <b>${x.fq(r.q)}</b>`, ['daNewQ'], { a: r.a, q: r.q, orig: 'Besoin à 8 semaines' }, 1));
    (O.EPID || []).filter(e => e.fin && dl(e.fin) <= 30).forEach(e => { const a = (e.article_id && D().ART.find(o => o.id === e.article_id)) || D().ART.find(o => e.ref && o.ancienne_ref === e.ref); if (a && openArt.has(a.id)) return; const nm = a ? a.fr : (O.CAT.find(c => c.ref === e.ref) || {}).fr || e.ref || 'EPI';
      it(dl(e.fin) < 0 ? 3 : 2, dl(e.fin) < 0 ? 'EPI périmé' : 'EPI à renouveler', dl(e.fin) < 0 ? 's-retard' : 's-att', esc(nm) + ' · ' + esc(e.qui), dl(e.fin) < 0 ? 'périmé depuis ' + (-dl(e.fin)) + ' j' : 'à renouveler le ' + fr(e.fin), a ? ['daNewQ'] : [], { a, q: 1, orig: 'EPI à renouveler', lien: e.qui }, dl(e.fin) < 0 ? 3 : 1); });
    /* cadre 3 : points à traiter */
    D().EXE.filter(e => !e.date_sortie).forEach(e => { const a = x.art(e.article_id) || {}, nm = (a.fr || '?') + ' · ' + e.id, h = x.holder(e), who = h ? ' · ' + esc(h) : e.lieu_id ? ' · ' + esc(x.lieu(e.lieu_id)?.nom || '') : '';
      const ne = x.nextEtal(e), nv = x.nextVca(e);
      if (ne && dl(ne) <= 30 && e.indispo !== 'En étalonnage') it(3, dl(ne) < 0 ? 'Étalonnage dépassé' : 'Étalonnage', dl(ne) < 0 ? 's-retard' : 's-att', esc(nm), (dl(ne) < 0 ? 'dépassé depuis ' + (-dl(ne)) + ' j' : 'dans ' + dl(ne) + ' j') + ' · ' + fr(ne) + who, ['ctl', 'send', 'block', 'open'], { e, ct: 'Étalonnage' }, dl(ne) < 0 ? 3 : 1);
      if (a.etal_requis && !e.dernier_etal && e.indispo !== 'En étalonnage') it(3, 'Étalonnage', 's-att', esc(nm), 'date du dernier étalonnage inconnue' + who, ['ctl', 'open'], { e, ct: 'Étalonnage' }, 1);
      if (nv && dl(nv) <= 30) it(3, dl(nv) < 0 ? (a.type === 'EPC' ? 'EPC à contrôler' : 'VCA dépassée') : (a.type === 'EPC' ? 'Contrôle EPC' : 'VCA'), dl(nv) < 0 ? 's-retard' : 's-att', esc(nm), (dl(nv) < 0 ? 'dépassé depuis ' + (-dl(nv)) + ' j' : 'dans ' + dl(nv) + ' j') + ' · ' + fr(nv) + who, ['ctl', 'block', 'open'], { e, ct: a.type === 'EPC' ? 'Contrôle EPC' : 'VCA' }, dl(nv) < 0 ? 3 : 1);
      if (KOE.includes(e.etat) && !e.indispo) it(3, e.etat, 's-retard', esc(nm), 'outil indisponible' + who, ['repair', 'sendR', 'replace', 'rebut', 'open'], { e }, 2);
      if (e.indispo && e.indispo_retour && dl(e.indispo_retour) < 0) it(3, 'Retour attendu', 's-retard', esc(nm), `${esc(e.indispo)} depuis le ${fr(e.indispo_depuis)} · retour attendu le ${fr(e.indispo_retour)}`, ['back', 'open'], { e }, 2);
      if (e.fin_garantie && dl(e.fin_garantie) >= 0 && dl(e.fin_garantie) <= 30) it(3, 'Garantie', 's-att', esc(nm), 'garantie jusqu\'au ' + fr(e.fin_garantie) + ' : réclamer au fournisseur si défaut', ['open'], { e }, 1); });
    if (x.stockOn()) { const M = x.stockMap(); M.forEach((v, k) => { if (v >= 0) return; const [aid, lid] = k.split('@'), a = x.art(aid); if (!a) return; it(3, 'Stock négatif', 's-retard', esc(a.fr), `${esc(x.lieu(lid)?.nom || 'sans lieu')} : ${x.fq(v)} ${esc(a.unite || '')} · à vérifier par un inventaire`, ['inv'], { lieu: lid }, 2); }); }
    /* cadre 4 : qualité des données */
    const ok = new Set(x.OP().dupOk || []), seen = {}; D().ART.filter(a => !a.archive).forEach(a => { const k = [a.fr.trim().toLowerCase(), (a.marque || '').toLowerCase(), (a.modele || '').toLowerCase()].join('|'); (seen[k] = seen[k] || []).push(a); });
    Object.entries(seen).filter(([k, v]) => v.length > 1 && !ok.has(k)).forEach(([k, v]) => it(4, 'Doublon', 's-att', esc(v[0].fr), `${v.length} articles identiques : ${v.map(a => a.id).join(', ')}`, ['merge', 'keep'], { v, k }, 2));
    const nof = D().ART.filter(a => !a.archive && (!a.categorie || !a.famille)).length, nop = D().ART.filter(a => !a.archive && (a.prix_htva == null || !X().afou(a))).length, nol = D().EXE.filter(e => !e.date_sortie && !e.lieu_id && !x.holder(e)).length;
    if (nof) it(4, 'Catalogue', 's-att', `${nof} article${nof > 1 ? 's' : ''} sans catégorie ou sans famille`, 'nécessaire pour la dotation métier et les filtres', ['goAnom'], {}, 1);
    if (nop) it(4, 'Catalogue', 's-att', `${nop} article${nop > 1 ? 's' : ''} sans prix ou sans fournisseur`, 'nécessaire pour la valeur du stock et les commandes', ['goCat'], {}, 1);
    if (nol) it(4, 'Matériel', 's-att', `${nol} matériel${nol > 1 ? 's' : ''} sans lieu ni détenteur`, 'on ne sait pas où le trouver', ['goNoLieu'], {}, 1);
    const an = window.OUT && OUT.anomCounts ? OUT.anomCounts() : null; if (an && an.miss) it(4, 'Références', 's-retard', `${an.miss} attribution${an.miss > 1 ? 's' : ''} avec une référence inconnue`, 'référence absente du catalogue', ['goTech'], {}, 2);
    const hold = {}; O.AFF.filter(a => a.st === 'Actif').forEach(a => { if (!activeName(a.tech)) hold[a.tech] = (hold[a.tech] || 0) + 1; }); O.EMP.filter(e => e.st === 'En cours' && !activeName(e.qui)).forEach(e => { hold[e.qui] = (hold[e.qui] || 0) + 1; });
    Object.entries(hold).forEach(([n, c]) => it(4, 'Personne inactive', 's-retard', esc(n), `détient encore ${c} outil${c > 1 ? 's' : ''}`, ['depart'], { n }, 2));
    return I;
  }
  const ACT = { ret: 'Enregistrer le retour', ext: 'Prolonger', rap: 'Envoyer un rappel', lost: 'Déclarer perdu', daOpen: 'Ouvrir la demande', daNewQ: 'Créer la demande d\'achat', ctl: 'Saisir le contrôle fait', send: 'Envoyer en étalonnage', sendR: 'Envoyer en réparation', block: 'Bloquer / débloquer l\'outil', open: 'Ouvrir la fiche', repair: 'Réparé : remettre en service', replace: 'Commander un remplacement', rebut: 'Mettre au rebut', back: 'Enregistrer le retour (disponible)', inv: 'Faire l\'inventaire du lieu', merge: 'Fusionner', keep: 'Garder les deux', goAnom: 'Compléter dans le catalogue', goCat: 'Voir le catalogue', goNoLieu: 'Voir le matériel sans lieu', goTech: 'Voir par technicien', depart: 'Liste à récupérer (départ)' };
  const ACTOK = { ret: () => lv('o_com') >= 2 || lv('o_emp') >= 2, ext: () => lv('o_emp') >= 2 || lv('o_com') >= 2, rap: () => true, lost: () => lv('o_emp') >= 2, daOpen: () => true, daNewQ: canDem, ctl: canCtl, send: canCtl, sendR: canCtl, block: canCtl, open: () => true, repair: canCtl, replace: canDem, rebut: canCtl, back: canCtl, inv: () => adm() || C.can('stock.cons.inv') || lv('o_cons') >= 3, merge: () => lv('o_cat') >= 3, keep: () => lv('o_cat') >= 2, goAnom: () => true, goCat: () => true, goNoLieu: () => true, goTech: () => lv('o_tech') >= 1, depart: () => lv('o_tech') >= 1 };
  function tabDash() {
    const I = collect(); st.items = I;
    const by = k => I.filter(i => i.cad === k).sort((p, q) => q.sev - p.sev);
    const K = [[1, 'Emprunts à problème', 'Emprunts'], [2, 'À commander', 'À commander'], [3, 'Points à traiter', 'Points à traiter'], [4, 'Lignes à corriger', 'Qualité des données']];
    const red = k => by(k).filter(i => i.sev >= 3).length;
    const cad = ([k, , title]) => { const L = by(k), n = st.exp[k] ? L.length : 8;
      return `<div class="card" id="cad${k}" style="margin:0"><div class="row" style="gap:8px"><h2 style="margin:0">${k} · ${title}</h2><span class="sp"></span>${k === 2 && canDem() ? '<button class="btn sec s" data-o3="daNew">+ Demande</button>' : ''}${k === 2 && on() ? '<button class="btn sec s" data-o3="goCmd">Commandes</button>' : ''}</div>
        <div class="list" style="margin-top:8px">${L.slice(0, n).map(i => `<div class="item al" data-o3="it" data-i="${I.indexOf(i)}" style="cursor:pointer"><span class="tag ${i.cls}">${esc(i.tag)}</span><div style="flex:1;min-width:0"><b>${i.t}</b><div class="mut">${i.d}</div></div><span aria-hidden="true" class="mut">⋯</span></div>`).join('') || '<p class="mut">Rien à signaler.</p>'}</div>
        ${L.length > 8 ? `<button class="btn sec s" data-o3="exp" data-k="${k}" style="margin-top:8px">${st.exp[k] ? 'Réduire' : 'Voir tout (' + L.length + ')'}</button>` : ''}</div>`; };
    return `<div class="grid o3k">${K.map(([k, l]) => { const n = by(k).length, r = red(k); return `<button class="kpi" data-o3="kpi" data-k="${k}" style="text-align:start;cursor:pointer;border:1px solid var(--line)"><b style="color:${r ? 'var(--bad)' : n ? 'var(--org)' : 'inherit'}">${n}${r ? ` <span style="font-size:15px">· dont ${r} en retard</span>` : ''}</b><span>${l}</span></button>`; }).join('')}</div>
      <div class="o3g">${K.map(cad).join('')}</div>`;
  }
  /* B3.54 : fenêtre d'une ligne du tableau de bord — résumé + onglets Actions / Fiche / Historique ; chaque action montre son résultat */
  const OLDL = () => (window.OUT ? OUT._dump() : { L: { etats: ['Bon', 'À réparer', 'Hors service', 'Perdu'] }, CAT: [] });
  const intOpts = () => (C.INT ? C.INT() : []).filter(i => !i.hist && !i.real && (!i.etat || !['Clôturée', 'Annulée'].includes(i.etat[0]))).sort((a, b) => String(b.plan || '').localeCompare(String(a.plan || ''))).slice(0, 300);
  const intByRef = r => { r = String(r || '').trim(); if (!r) return null; const L = C.INT ? C.INT() : []; return L.find(i => i.ref === r) || L.find(i => r.startsWith(i.ref + ' ')) || null; };
  const isLoan = i => i.cad === 1;
  const exOfLoan = l => D().EXE.find(e => { const a = X().art(e.article_id); return a && (a.ancienne_ref || a.id) === l.ref && e.usage === 'Commun' && !e.date_sortie; });
  function facts(i) {
    const x = X(), c = i.ctx, F = [];
    if (isLoan(i)) { const l = c.e, t = (OLDL().CAT.find(o => o.ref === l.ref) || {}); F.push(['Emprunteur', l.qui], ['Sorti le', fr(l.sortie)], ['Retour prévu', l.prev ? fr(l.prev) + (dl(l.prev) < 0 ? ' (' + (-dl(l.prev)) + ' j de retard)' : '') : '—'], ['Statut', l.st], ['État à la sortie', l.es || '—'], ['Intervention / bon', l.int || '—'], ['État de l\'outil', t.etat || '—']); }
    else if (c.e) { const e = c.e, a = x.art(e.article_id) || {}, h = x.holder(e); F.push(['Matériel', e.id + (e.num_serie ? ' · n° ' + e.num_serie : '')], ['Article', a.fr || '—'], ['Où', h ? 'chez ' + h : (x.lieu(e.lieu_id) || {}).nom || '—'], ['État', e.etat + (e.bloque ? ' · bloqué' : '') + (e.indispo ? ' · ' + e.indispo : '')], ['Prochain étalonnage', x.nextEtal(e) ? fr(x.nextEtal(e)) : '—'], ['Prochaine VCA / contrôle', x.nextVca(e) ? fr(x.nextVca(e)) : '—']); if (e.indispo_retour) F.push(['Retour attendu', fr(e.indispo_retour)]); }
    else if (c.d) { const d = c.d; F.push(['Demande', d.id], ['État', d.etat], ['Quantité', x.fq(d.qte)], ['Demandeur', d.demandeur || '—'], ['Responsable', d.responsable || '—'], ['Origine', d.origine || '—']); }
    else if (c.a) { const a = c.a; F.push(['Article', a.id + (a.numero != null ? ' · ' + x.notreRef(a) : '')], ['Stock total', x.fq(x.qTot(a.id)) + ' ' + (a.unite || '')], ['Fournisseur', (x.fou(x.afou(a)) || {}).nom || '—'], ['Réf. fournisseur', a.ref_fournisseur || '—']); }
    return F;
  }
  /* définition des actions : desc = ce qu'elle fait ; form = champs ; run = exécution (renvoie le message de résultat) ; win = ouvre une autre fenêtre qui revient ici */
  function actDef(k, i) {
    const x = X(), c = i.ctx, now = x.nowTs(), ET = OLDL().L.etats || ['Bon', 'À réparer', 'Hors service', 'Perdu'];
    const D_ = {
      ret: { desc: 'Clôture l\'emprunt : date de retour, état de l\'outil au retour et lien avec l\'intervention.', form: () => `<div class="f2">${x.fld('w_reel', 'Date de retour', x.inp('w_reel', iso(TODAY), 'date'))}${x.fld('w_er', 'État au retour', `<select id="w_er">${x.opt(ET, 'Bon')}</select>`)}${x.fld('w_num', 'N° d\'intervention / bon de travail', `<input id="w_num" list="w_numl" value="${esc(c.e.int || '')}" placeholder="INT-0458…"><datalist id="w_numl">${intOpts().map(o => `<option value="${esc(o.ref + ' · ' + (o.titre || ''))}">`).join('')}</datalist>`)}${x.fld('w_com', 'Commentaire', x.inp('w_com', ''))}</div>`,
        run: () => { const l = c.e, er = x.val('w_er'), num = x.val('w_num'), it = intByRef(num); l.reel = x.val('w_reel') || iso(TODAY); l.st = 'Rendu'; l.er = er; if (num) { l.int = it ? it.ref + ' · ' + (it.titre || '') : num; l.intId = it ? it.id : (l.intId || null); } if (x.val('w_com')) l.com = [l.com, x.val('w_com')].filter(Boolean).join(' · ');
          const t = OLDL().CAT.find(o => o.ref === l.ref); if (t && er) t.etat = er; const ex = exOfLoan(l); if (ex && er) { ex.etat = er; ex.modif = now; }
          C.log('Outillage', `Retour ${c.nm} (${l.qui}) le ${fr(l.reel)} · état ${er}${l.int ? ' · ' + l.int : ''}`);
          return `Retour enregistré le ${fr(l.reel)} par ${x.meName()} · état au retour « ${er} »${l.int ? ' · lié à ' + l.int + ' (visible dans la fiche de l\'intervention)' : ''}.`; } },
      ext: { desc: 'Déplace la date de retour prévue. La prolongation est notée dans le commentaire de l\'emprunt et dans l\'historique.', form: () => `<div class="f2">${x.fld('w_prev', 'Nouvelle date de retour', x.inp('w_prev', c.e.prev && c.e.prev > iso(TODAY) ? c.e.prev : dAdd(7), 'date'))}${x.fld('w_mot', 'Motif', x.inp('w_mot', ''))}</div>`,
        run: () => { const l = c.e, old = l.prev, nv = x.val('w_prev'); if (!nv) return { err: 'Indiquez la nouvelle date.' }; l.prev = nv; l.com = [l.com, `Prolongé ${old ? 'du ' + fr(old) + ' ' : ''}au ${fr(nv)} par ${x.meName()}${x.val('w_mot') ? ' : ' + x.val('w_mot') : ''}`].filter(Boolean).join(' · '); C.log('Outillage', `Emprunt prolongé : ${c.nm} (${l.qui}) jusqu'au ${fr(nv)}`);
          return `Retour prévu déplacé ${old ? 'du ' + fr(old) + ' ' : ''}au ${fr(nv)}.`; } },
      rap: { desc: 'Envoie un rappel à l\'emprunteur : il le verra sur son Accueil, dans « Ce qui me concerne ». Vous pouvez aussi ouvrir un e-mail prérempli.', form: () => `<div class="f2">${x.fld('w_msg', 'Message', `<textarea id="w_msg" rows="3">${esc(`Bonjour ${c.e.qui}, merci de rapporter l'outil « ${c.nm} » emprunté le ${fr(c.e.sortie)}${c.e.prev ? ' (retour prévu le ' + fr(c.e.prev) + ')' : ''}.`)}</textarea>`, true)}</div>`,
        btns: [['rap', 'Envoyer dans l\'application'], ['rapmail', 'Ouvrir un e-mail']],
        run: b => { const msg = x.val('w_msg') || ''; if (b === 'rapmail') { const p = persons().find(o => o.aff === c.e.qui); if (!p || !p.email) return { err: 'Pas d\'adresse e-mail dans la fiche de ' + c.e.qui + '.' }; location.href = `mailto:${p.email}?subject=${encodeURIComponent('Retour d\'outil : ' + c.nm)}&body=${encodeURIComponent(msg)}`; return 'E-mail ouvert dans votre messagerie.'; }
          if (!window.NTF) return { err: 'Notifications indisponibles.' }; const r = NTF.send(c.e.qui, { type: 'Rappel', titre: 'Retour d\'outil : ' + c.nm, texte: msg, lien: 'emp:' + c.e.id }); if (!r.ok) return { err: r.err };
          c.e.com = [c.e.com, `Rappel envoyé par ${x.meName()} le ${fr(iso(TODAY))}`].filter(Boolean).join(' · '); return `Rappel envoyé à ${r.nom} : il le verra sur son Accueil, dans « Ce qui me concerne ».`; } },
      lost: { desc: 'Clôture l\'emprunt avec le statut « Perdu » et passe l\'outil à l\'état « Perdu ». Pour le remplacer : « Commander un remplacement ».', form: () => `<div class="f2">${x.fld('w_rem', 'Circonstances', x.inp('w_rem', ''), true)}</div><label class="row" style="min-height:44px;gap:8px"><input type="checkbox" id="w_ok" style="width:22px;height:22px"> Je confirme que l'outil est perdu</label>`,
        run: () => { if (!$('#w_ok').checked) return { err: 'Cochez la confirmation.' }; const l = c.e; l.st = 'Perdu'; l.reel = iso(TODAY); l.er = 'Perdu'; if (x.val('w_rem')) l.com = [l.com, 'Perdu : ' + x.val('w_rem')].filter(Boolean).join(' · '); const t = OLDL().CAT.find(o => o.ref === l.ref); if (t) t.etat = 'Perdu'; const ex = exOfLoan(l); if (ex) { ex.etat = 'Perdu'; ex.modif = now; }
          C.log('Outillage', 'Outil déclaré perdu : ' + c.nm); return { msg: `« ${c.nm} » déclaré perdu par ${x.meName()} le ${fr(iso(TODAY))} · emprunt clôturé.`, open: ex ? ex.id : null }; } },
      daOpen: { desc: 'Ouvre la demande d\'achat (valider, refuser, ajouter à une commande…).', win: () => daSheet(c.d) },
      daNewQ: { desc: 'Prépare une demande d\'achat avec la quantité déjà calculée ; vous pouvez la modifier.', win: () => daForm({ article_id: c.a?.id, qte: c.q, lieu_id: c.lieu, origine: c.orig, lien: c.lien || null }) },
      ctl: { desc: 'Enregistre le contrôle fait (date, résultat, organisme, certificat). La prochaine échéance est recalculée.', win: back => ctlForm(c.e, c.ct, back) },
      send: { desc: 'Sort l\'outil temporairement (chez quelle société, jusqu\'à quand). Il n\'est plus empruntable jusqu\'au retour.', win: back => sendForm(c.e, c.ct && c.ct !== 'Étalonnage' ? 'En réparation' : 'En étalonnage', back) },
      sendR: { desc: 'Sort l\'outil temporairement pour réparation (chez quelle société, jusqu\'à quand).', win: back => sendForm(c.e, 'En réparation', back) },
      block: { desc: c.e && c.e.bloque ? 'Rend l\'outil à nouveau utilisable.' : 'Interdit l\'utilisation : badge « bloqué » sur la fiche, l\'outil ne peut plus être emprunté.', form: () => `<div class="f2">${x.fld('w_bm', 'Motif', x.inp('w_bm', ''), true)}</div>`,
        run: () => { const e = c.e; e.bloque = !e.bloque; if (x.val('w_bm')) e.remarque = [e.remarque, (e.bloque ? 'Bloqué : ' : 'Débloqué : ') + x.val('w_bm')].filter(Boolean).join(' · '); e.modif = now; x.mirror(x.art(e.article_id) || {}); return e.bloque ? `Outil bloqué par ${x.meName()} : badge « bloqué » sur sa fiche, il ne peut plus être emprunté.` : 'Outil débloqué : il peut de nouveau être utilisé et emprunté.'; } },
      repair: { desc: 'Remet l\'outil en service (état « Bon »).', run: () => { c.e.etat = 'Bon'; c.e.indispo = null; c.e.modif = now; x.mirror(x.art(c.e.article_id) || {}); return 'Outil remis en service (état « Bon »).'; } },
      back: { desc: 'Enregistre le retour d\'étalonnage ou de réparation : l\'outil redevient disponible.', run: () => { const k0 = c.e.indispo; c.e.indispo = null; c.e.indispo_depuis = null; c.e.indispo_retour = null; c.e.modif = now; x.mirror(x.art(c.e.article_id) || {}); return `Retour enregistré (${k0 || 'sortie'}) : l'outil est de nouveau disponible.`; } },
      rebut: { desc: 'Sort définitivement l\'outil du parc (motif « Rebut »). Sa fiche et son historique restent.', form: () => `<label class="row" style="min-height:44px;gap:8px"><input type="checkbox" id="w_ok" style="width:22px;height:22px"> Je confirme la mise au rebut</label>`, run: () => { if (!$('#w_ok').checked) return { err: 'Cochez la confirmation.' }; c.e.date_sortie = iso(TODAY); c.e.motif_sortie = 'Rebut'; c.e.modif = now; x.mirror(x.art(c.e.article_id) || {}); return 'Mis au rebut le ' + fr(iso(TODAY)) + '.'; } },
      replace: { desc: 'Prépare une demande d\'achat pour remplacer cet outil.', win: () => daForm({ article_id: c.e.article_id, qte: 1, origine: 'Casse ou perte', lien: c.e.id, lieu_id: c.e.lieu_id }) },
      keep: { desc: 'Ces articles ne sont pas des doublons : ils ne seront plus signalés.', run: () => { x.setOP({ dupOk: [...(x.OP().dupOk || []), c.k] }); return 'Gardés tous les deux : ils ne seront plus signalés.'; } },
      merge: { desc: 'Choisissez l\'article à garder : tout ce qui est lié aux autres passe dessus, les autres sont masqués.', win: () => mergeForm(c.v) },
      depart: { desc: 'Liste imprimable de tout ce que la personne détient encore.', win: () => departSheet(c.n) }
    };
    return D_[k] || { desc: '', nav: 1 };
  }
  function lineWin(i, res, tab) {
    const x = X(); st.lw = { i, tab: tab || (st.lw && st.lw.i === i ? st.lw.tab : 'act') };
    const acts = i.acts.filter(k => (ACTOK[k] || (() => false))()), lab = k => k === 'send' && i.ctx.ct && i.ctx.ct !== 'Étalonnage' ? 'Envoyer en contrôle' : ACT[k];
    const still = collect().some(j => j.cad === i.cad && j.tag === i.tag && j.t === i.t), F = facts(i), T = st.lw.tab;
    const tabs = [['act', 'Actions'], ['fic', 'Fiche'], ['his', 'Historique']];
    x.sheet(`<div class="o3lw"><div class="row" style="gap:8px;flex-wrap:wrap;align-items:flex-start"><span class="tag ${i.cls}">${esc(i.tag)}</span><h2 style="margin:0;flex:1;min-width:200px">${i.t}</h2><button class="btn sec s" data-w3="x" aria-label="Fermer">✕</button></div>
      <p class="mut" style="margin:6px 0 0">${i.d}</p>
      ${res ? `<div class="alert ${res.err ? 'bad' : 'ok'}" role="status">${res.err ? esc(res.err) : '✓ ' + esc(res.msg || res)}${!res.err && !still ? '<div><b>Ce point est réglé</b> : il a quitté le tableau de bord.</div>' : ''}${res.open ? `<div style="margin-top:6px"><button class="btn sec s" data-w3="open" data-id="${esc(res.open)}">Ouvrir la fiche du matériel</button></div>` : ''}</div>` : ''}
      ${F.length ? `<dl class="o3kv">${F.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
      <div class="tabs" style="margin-top:12px" role="tablist">${tabs.map(([k, l]) => `<button role="tab" aria-selected="${T === k}" class="${T === k ? 'on' : ''}" data-w3="tab" data-k="${k}">${l}</button>`).join('')}</div>
      <div id="w3body" style="margin-top:10px">${T === 'act' ? (acts.length ? acts.map(k => { const A = actDef(k, i); return `<details class="o3act" ${acts.length === 1 ? 'open' : ''}><summary><b>${esc(lab(k))}</b><span class="mut"> — ${esc(A.desc || '')}</span></summary><div class="o3actb" data-k="${k}">${A.form ? A.form() : ''}<div class="row" style="margin-top:10px;gap:8px;justify-content:flex-end">${(A.btns || [[k, A.win ? 'Ouvrir' : A.nav ? 'Aller' : 'Valider']]).map(([bk, bl]) => `<button class="btn" data-w3="run" data-k="${k}" data-b="${bk}">${esc(bl)}</button>`).join('')}</div></div></details>`; }).join('') : '<p class="mut">Votre profil ne permet aucune action sur cette ligne.</p>')
        : T === 'fic' ? ficheHtml(i) : '<p class="mut">Chargement de l\'historique…</p>'}</div></div>`, true);
    if (T === 'his') histOf(i).then(h => { const b = document.getElementById('w3body'); if (b && st.lw && st.lw.i === i && st.lw.tab === 'his') b.innerHTML = h; });
    $('#modal').onclick = ev => { const b = ev.target.closest('[data-w3]'); if (!b) return; const k = b.dataset.w3;
      if (k === 'x') { st.lw = null; return x.close(); }
      if (k === 'tab') return lineWin(i, res, b.dataset.k);
      if (k === 'open') { st.lw = null; x.close(); return OUT2.openCode(b.dataset.id); }
      if (k === 'ofull') { const e = i.ctx.e && !isLoan(i) ? i.ctx.e : isLoan(i) ? exOfLoan(i.ctx.e) : null; if (e) { st.back = null; return x.exeForm(e); } if (i.ctx.d) { st.back = () => lineWin(i); return daSheet(i.ctx.d); } if (i.ctx.a) { return x.artForm(i.ctx.a); } return; }
      if (k === 'run') { const ak = b.dataset.k, A = actDef(ak, i);
        if (A.nav) { st.lw = null; return doAct(ak, i); }
        if (A.win) { st.back = () => lineWin(i, { msg: 'Fait. Le tableau de bord est à jour.' }); return A.win(m => lineWin(i, m ? { msg: m } : null)); }
        const r = A.run(b.dataset.b); if (r && r.err) return lineWin(i, r); rer(); return lineWin(i, typeof r === 'string' ? { msg: r } : r); }
    };
  }
  function ficheHtml(i) {
    const x = X(), c = i.ctx;
    if (isLoan(i)) { const l = c.e, t = OLDL().CAT.find(o => o.ref === l.ref) || {}, ex = exOfLoan(l), H = (OLDL().EMP || []).filter(e => e.ref === l.ref).slice(0, 8);
      return `<dl class="o3kv">${[['Outil', (t.fr || l.ref) + ' · ' + l.ref], ['Marque / modèle', [t.marque, t.mod].filter(Boolean).join(' ') || '—'], ['Lieu de rangement', t.lieu || '—'], ['État', t.etat || '—'], ['Étalonnage', t.etalReq === 'Oui' ? (t.etal ? 'échéance ' + fr(t.etal) : 'date inconnue') : 'non requis'], ['Commentaire de l\'emprunt', l.com || '—']].map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
        <h3 style="margin-top:12px">Derniers emprunts de cet outil</h3><div class="list">${H.map(e => `<div class="item" style="cursor:default"><div><b>${esc(e.qui)}</b> · ${fr(e.sortie)} → ${e.reel ? fr(e.reel) : 'en cours'}<div class="mut">${esc([e.st, e.es && 'sortie ' + e.es, e.er && 'retour ' + e.er, e.int].filter(Boolean).join(' · '))}</div></div></div>`).join('')}</div>
        ${ex ? '<div class="row" style="margin-top:10px"><button class="btn sec" data-w3="ofull">Ouvrir la fiche complète du matériel</button></div>' : ''}`; }
    if (c.e) return `<p class="mut">${esc((x.art(c.e.article_id) || {}).fr || '')}</p><div class="row"><button class="btn sec" data-w3="ofull">Ouvrir la fiche complète du matériel</button></div>`;
    if (c.d) return `<div class="row"><button class="btn sec" data-w3="ofull">Ouvrir la demande d'achat</button></div>`;
    if (c.a) return `<div class="row"><button class="btn sec" data-w3="ofull">Ouvrir la fiche de l'article</button></div>`;
    return '<p class="mut">Pas de fiche liée à cette ligne.</p>';
  }
  async function histOf(i) {
    const c = i.ctx; if (!window.OUTX || !OUTX.historyHtml) return '<p class="mut">Historique indisponible.</p>';
    if (isLoan(i)) return OUTX.historyHtml('emprunts', c.e.id);
    if (c.e) return OUTX.historyHtml('out_exemplaires', c.e.id);
    if (c.d) return OUTX.historyHtml('out_demandes', c.d.id);
    if (c.a) return OUTX.historyHtml('out_articles', c.a.id);
    return '<p class="mut">Pas d\'historique pour cette ligne.</p>';
  }
  const itemMenu = (i) => lineWin(i);
  function doAct(k, i) {
    const x = X(), c = i.ctx, now = x.nowTs(), done = t => { if (t) toast(t); x.close(); rer(); };
    const goT = (name, f) => { x.close(); if (f) f(); if (window.OUT && OUT.goTab) OUT.goTab(name); };
    st.back = null;
    switch (k) {
      case 'ret': x.close(); return OUT.openLoanForm && OUT.openLoanForm(c.e.ref);
      case 'ext': { const d = window.prompt('Nouvelle date de retour (AAAA-MM-JJ) :', dAdd(7)); if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return; c.e.prev = d; C.log('Outillage', `Emprunt prolongé : ${c.nm} (${c.e.qui}) jusqu'au ${fr(d)}`); return done('Emprunt prolongé jusqu\'au ' + fr(d)); }
      case 'rap': { const p = persons().find(o => o.aff === c.e.qui), txt = `Bonjour ${c.e.qui}, merci de rapporter l'outil « ${c.nm} » emprunté le ${fr(c.e.sortie)}${c.e.prev ? ' (retour prévu le ' + fr(c.e.prev) + ')' : ''}. Merci, ${x.meName()}`;
        if (p && p.email) { location.href = `mailto:${p.email}?subject=${encodeURIComponent('Retour d\'outil : ' + c.nm)}&body=${encodeURIComponent(txt)}`; return; }
        try { navigator.clipboard.writeText(txt); toast('Message de rappel copié : collez-le dans un SMS ou un e-mail'); } catch (e) { window.prompt('Message de rappel à copier :', txt); } return; }
      case 'lost': if (!window.confirm(`Déclarer « ${c.nm} » perdu ? L'emprunt est clôturé et l'outil passe à l'état « Perdu ».`)) return; c.e.st = 'Perdu'; c.e.reel = iso(TODAY); c.e.er = 'Perdu'; if (OUT.catPut) { const old = OUT._dump().CAT.find(o => o.ref === c.e.ref); if (old) old.etat = 'Perdu'; } D().EXE.filter(e => { const a = x.art(e.article_id); return a && (a.ancienne_ref || a.id) === c.e.ref && e.usage === 'Commun' && !e.date_sortie; }).forEach(e => { e.etat = 'Perdu'; e.modif = now; }); C.log('Outillage', 'Outil déclaré perdu : ' + c.nm); return done('Outil déclaré perdu');
      case 'daOpen': st.back = () => { if (window.OUT && OUT.render) OUT.render(); }; return daSheet(c.d);
      case 'daNewQ': return daForm({ article_id: c.a?.id, qte: c.q, lieu_id: c.lieu, origine: c.orig, lien: c.lien || null });
      case 'ctl': return ctlForm(c.e, c.ct);
      case 'send': return sendForm(c.e, c.ct && c.ct !== 'Étalonnage' ? 'En réparation' : 'En étalonnage');
      case 'sendR': return sendForm(c.e, 'En réparation');
      case 'block': c.e.bloque = !c.e.bloque; c.e.modif = now; x.mirror(x.art(c.e.article_id) || {}); return done(c.e.bloque ? 'Outil bloqué : ne pas utiliser' : 'Outil débloqué');
      case 'open': x.close(); return x.exeForm(c.e);
      case 'repair': c.e.etat = 'Bon'; c.e.indispo = null; c.e.modif = now; x.mirror(x.art(c.e.article_id) || {}); return done('Remis en service');
      case 'replace': return daForm({ article_id: c.e.article_id, qte: 1, origine: 'Casse ou perte', lien: c.e.id, lieu_id: c.e.lieu_id });
      case 'rebut': if (!window.confirm('Mettre ' + c.e.id + ' au rebut ? Il sort du parc (l\'historique reste).')) return; c.e.date_sortie = iso(TODAY); c.e.motif_sortie = 'Rebut'; c.e.modif = now; x.mirror(x.art(c.e.article_id) || {}); return done('Mis au rebut');
      case 'back': c.e.indispo = null; c.e.indispo_depuis = null; c.e.indispo_retour = null; c.e.modif = now; x.mirror(x.art(c.e.article_id) || {}); return done('Matériel de retour, disponible');
      case 'inv': return goT('Stock', () => { const s = OUT2._st; s.sv = 'inv'; s.invL = c.lieu || ''; s.invC = {}; s.invX = []; });
      case 'merge': return mergeForm(c.v);
      case 'keep': x.setOP({ dupOk: [...(x.OP().dupOk || []), c.k] }); return done('Gardés tous les deux');
      case 'goAnom': return goT('Catalogue', () => OUT2.setAnom(true));
      case 'goCat': return goT('Catalogue');
      case 'goNoLieu': return goT('Matériel', () => { OUT2._st.elieu = '-'; });
      case 'goTech': return goT('Par technicien');
      case 'depart': return departSheet(c.n);
    }
  }
  function mergeForm(v) {
    const x = X();
    x.sheet(`<h2>Fusionner des doublons</h2><p class="mut">Le matériel, le stock, les seuils, les demandes et les consommables prévus des autres articles passent sur celui que vous gardez ; les autres sont masqués (récupérables, rien n'est supprimé).</p>
      <div class="list">${v.map((a, k) => `<label class="item" style="cursor:pointer"><input type="radio" name="mg" value="${esc(a.id)}" ${k ? '' : 'checked'} style="width:22px;height:22px"><div><div class="t">${esc(a.id)} · ${esc(a.fr)}</div><div class="mut">${esc([a.categorie, a.famille, a.marque, a.modele].filter(Boolean).join(' · '))} · ${x.exOf(a.id).length} matériel(s)${a.ancienne_ref ? ' · ancienne réf. ' + esc(a.ancienne_ref) : ''}</div></div></label>`).join('')}</div>
      <div class="row" style="margin-top:14px;gap:8px"><button class="btn sec" data-g3="x">Annuler</button><span class="sp"></span><button class="btn" data-g3="ok">Fusionner</button></div>`);
    $('#modal').onclick = ev => { const b = ev.target.closest('[data-g3]'); if (!b) return; if (b.dataset.g3 === 'x') return x.close();
      const keep = (document.querySelector('input[name="mg"]:checked') || {}).value, K = x.art(keep); if (!K) return; const now = x.nowTs();
      v.filter(a => a.id !== keep).forEach(a => {
        D().EXE.forEach(e => { if (e.article_id === a.id) { e.article_id = keep; e.modif = now; } });
        D().MVT.forEach(m => { if (m.article_id === a.id) m.article_id = keep; });
        D().DA.forEach(d => { if (d.article_id === a.id) { d.article_id = keep; d.modif = now; } });
        D().SEU.filter(s => s.article_id === a.id).forEach(s => { const nid = keep + '@' + s.lieu_id; const ex = D().SEU.find(o => o.id === nid); D().SEU.splice(D().SEU.indexOf(s), 1); if (!ex) D().SEU.push({ ...s, id: nid, article_id: keep }); });
        D().PCO.filter(l => l.article_id === a.id).forEach(l => { const nid = l.plan_id + '@' + keep; D().PCO.splice(D().PCO.indexOf(l), 1); if (!D().PCO.some(o => o.id === nid)) D().PCO.push({ ...l, id: nid, article_id: keep }); });
        ['categorie', 'sous_categorie', 'famille', 'sous_famille', 'marque', 'modele', 'ref_fabricant', 'fournisseur_id', 'societe_id', 'technique_id', 'prix_htva', 'nl', 'en'].forEach(f => { if (K[f] == null && a[f] != null) K[f] = a[f]; });
        a.archive = true; a.remarque = [a.remarque, 'Fusionné dans ' + keep].filter(Boolean).join(' · '); a.modif = now; x.mirror(a); });
      K.modif = now; x.mirror(K); C.log('Outillage', `Doublons fusionnés dans ${keep} : ${v.filter(a => a.id !== keep).map(a => a.id).join(', ')}`); toast('Fusion faite'); x.close(); rer(); };
  }

  /* =============== réglages achats =============== */
  function regAchats() {
    const x = X(), ed = x.canReg(), o = x.OP();
    return `<div class="card"><h3>Demandes d'achat</h3><div class="f2">${x.fld('ra_s2', 'Montant au-delà duquel une 2e validation est demandée (€ HTVA, 0 = jamais)', `<input id="ra_s2" type="number" inputmode="decimal" min="0" value="${esc(o.seuil2 ?? 500)}" ${ed ? '' : 'disabled'}>`, true)}</div>
      <p class="mut">Qui valide : Profils et droits › Magasin › Achats › « Valider les demandes » (ou le niveau « complet »). Qui commande et réceptionne : « Commander et réceptionner ». La personne nommée « responsable » sur une demande la voit dans le tableau de bord.</p>${ed ? '<div class="row"><span class="sp"></span><button class="btn" data-o3="raOk">Enregistrer</button></div>' : ''}</div>`;
  }

  /* =============== événements =============== */
  function bind() {
    const on2 = (id, fn) => { const e = $('#' + id); if (e) e.onchange = () => { fn(e); rer(); }; };
    on2('o3dq', e => st.daQ = e.value); on2('o3df', e => st.daF = e.value); on2('o3cf', e => st.cmdF = e.value);
  }
  function click(b, then) {
    const x = X(), k = b.dataset.o3, id = b.dataset.id, ex = () => D().EXE.find(e => e.id === id);
    const A = {
      daNew: () => daForm(), da: () => { const d = D().DA.find(o => o.id === id); if (d) daSheet(d); }, cmd: () => { const c = D().CMD.find(o => o.id === id); if (c) cmdSheet(c); },
      dsv: () => { st.dsv = b.dataset.k; rer(); }, cmdAll, goCmd: () => { if (window.OUT && OUT.goTab) OUT.goTab('Commandes'); },
      kpi: () => { const c = document.getElementById('cad' + b.dataset.k); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
      exp: () => { st.exp[b.dataset.k] = !st.exp[b.dataset.k]; rer(); }, it: () => { const i = st.items[+b.dataset.i]; if (i) lineWin(i); },
      ctl: () => ctlForm(ex(), null, then), send: () => sendForm(ex(), b.dataset.k, then), back: () => { const e = ex(); e.indispo = null; e.indispo_depuis = null; e.indispo_retour = null; e.modif = x.nowTs(); x.mirror(x.art(e.article_id) || {}); toast('Matériel disponible'); rer(); if (then) then(); },
      block: () => { const e = ex(); e.bloque = !e.bloque; e.modif = x.nowTs(); x.mirror(x.art(e.article_id) || {}); toast(e.bloque ? 'Bloqué' : 'Débloqué'); rer(); if (then) then(); },
      res: () => resForm(ex(), then), resDel: () => { const r = D().RES.find(o => o.id === id); if (r && window.confirm('Supprimer cette réservation ?')) { D().RES.splice(D().RES.indexOf(r), 1); rer(); if (then) then(); } },
      cert: async () => { const p = b.dataset.p; try { const u = await DB.fileUrl(p); if (u) window.open(u, '_blank'); else toast('Certificat pas encore disponible (envoi en cours ou hors ligne)'); } catch (e) { toast('Certificat indisponible'); } },
      daB: () => daForm({ article_id: id, qte: +b.dataset.q, origine: 'Besoin à 8 semaines' }), pcoAdd: () => pcoForm(id), pcoDel: () => { const l = D().PCO.find(o => o.id === id); if (l) { D().PCO.splice(D().PCO.indexOf(l), 1); rer(); } },
      depart: () => departSheet(window.OUT && OUT.curTech ? OUT.curTech() : ''),
      raOk: () => { x.setOP({ seuil2: +($('#ra_s2').value || 0) }); toast('Réglages enregistrés'); rer(); }
    };
    A[k] && A[k]();
  }
  function newDa(o) { const x = X(), d = { id: 'DA-' + iso(TODAY).slice(2).replace(/-/g, '') + '-' + t36(), cree: x.nowTs(), etat: 'Demandée', demandeur: x.meName(), qte_recue: 0, commande_id: null, ...o, modif: x.nowTs() }; jr(d, 'Demandée', o.remarque); D().DA.unshift(d); C.log('Outillage', 'Demande d\'achat ' + d.id + ' : ' + x.fq(d.qte) + ' × ' + daLab(d)); if (window.NTF && d.responsable && d.responsable !== x.meName()) NTF.send(d.responsable, { type: 'Demande d\'achat', titre: 'À valider : ' + daLab(d) + ' × ' + x.fq(d.qte), texte: d.id + ' · demandé par ' + x.meName(), lien: 'da:' + d.id }); return d; }
  return { toRetire, retrait, newDa, canDem: () => canDem(), canMont: () => canMont(), openDa: id => { const d = D().DA.find(o => o.id === id); if (d) daSheet(d); }, canValidate: () => canValid(), init, on, tabDash, tabCommandes, viewBesoin, regAchats, exeExtra, resBadge, departSheet, daForm, bind, click, _collect: collect, _besoin: besoin };
})();
