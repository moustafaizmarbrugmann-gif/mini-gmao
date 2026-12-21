/* Mini GMAO · B3.54 · Notifications et « Ce qui me concerne » (Accueil)
   - notifications envoyées dans l'application (rappel d'emprunt, demande d'achat validée…), lues sur l'Accueil
   - vue « Ce qui me concerne » : mes notifications, mes interventions, mes emprunts, mon matériel à contrôler, mes EPI, mes demandes d'achat, ce que je dois valider */
window.NTF = (() => {
  let C = null, D = { ready: false, L: [] };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fr = d => d ? String(d).slice(0, 10).split('-').reverse().join('/') : '';
  const t36 = () => Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();
  const today = () => C.iso(C.TODAY);
  const dl = d => Math.round((new Date(String(d).slice(0, 10) + 'T00:00') - C.TODAY) / 864e5);
  const me = () => C.me();
  const persons = () => (window.PERS && PERS._dump ? PERS._dump() : []);
  const personByName = n => persons().find(p => p.aff === n || (p.alias || []).includes(n));
  function init(ctx, X) { C = ctx; D = X && X.ready ? { ready: true, L: X.L || [] } : { ready: false, L: [] }; }
  const mine = () => D.L.filter(n => n.pour_id === (me() || {}).id).sort((a, b) => (!!a.lu_le - !!b.lu_le) || String(b.cree).localeCompare(String(a.cree)));
  const unread = () => { try { return mine().filter(n => !n.lu_le).length; } catch (e) { return 0; } };
  /* envoyer : à une personne (id ou nom affiché) */
  function send(to, { type = 'Information', titre, texte = '', lien = null }) {
    if (!D.ready) return { ok: false, err: 'Les notifications démarrent après le script SQL 29.' };
    const p = typeof to === 'string' && !/^[0-9a-f-]{36}$/i.test(to) ? personByName(to) : persons().find(x => x.id === to);
    if (!p) return { ok: false, err: 'Personne introuvable dans la liste du personnel.' };
    D.L.unshift({ id: 'NT-' + t36(), cree: new Date().toISOString(), pour_id: p.id, type, titre, texte, lien, par: (me() || {}).nom || '', lu_le: null });
    return { ok: true, nom: p.aff };
  }
  function open(lien) {
    if (!lien) return; const [k, id] = [lien.slice(0, lien.indexOf(':')), lien.slice(lien.indexOf(':') + 1)];
    if (k === 'exe' || k === 'art' || k === 'ls') { if (window.OUT2) OUT2.openCode(id); return; }
    if (k === 'emp' && window.OUT) { C.go('stock'); setTimeout(() => { const L = OUT._dump().EMP.find(e => e.id === id); if (L && OUT.openLoanForm) OUT.openLoanForm(L.ref); }, 50); return; }
    if (k === 'da') { C.go('stock'); setTimeout(() => { if (window.OUT && OUT.goTab) OUT.goTab('Commandes'); if (window.OUT3 && OUT3.openDa) OUT3.openDa(id); }, 50); return; }
    if (k === 'int') { C.go('int', id); return; }
    if (k === 'dem') { C.go('dem', id); return; }
  }
  /* ---------- vue « Ce qui me concerne » ---------- */
  function sections() {
    const m = me() || {}, S = [], O = window.OUT ? OUT._dump() : { EMP: [], AFF: [], EPID: [], CAT: [] }, Q = window.OUT2 && OUT2.ready() ? OUT2._dump() : null;
    const nameOf = r => (O.CAT.find(c => c.ref === r) || {}).fr || r;
    /* notifications */
    S.push({ k: 'ntf', t: 'Mes notifications', n: unread(), html: D.ready ? (mine().slice(0, 30).map(n => `<div class="item al ntfit" style="cursor:default;display:flex;gap:10px;align-items:flex-start;${n.lu_le ? 'opacity:.6' : ''}"><span class="tag ${n.lu_le ? 's-plan' : 's-att'}">${esc(n.type || 'Info')}</span><div style="flex:1;min-width:0"><b>${esc(n.titre)}</b>${n.texte ? `<div>${esc(n.texte)}</div>` : ''}<div class="mut">${esc(n.par || '')} · ${new Date(n.cree).toLocaleString('fr-BE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}${n.lu_le ? ' · lu' : ''}</div></div><div class="row" style="gap:6px;flex-wrap:wrap;justify-content:flex-end">${n.lien ? `<button class="btn sec s" data-ntf="open" data-id="${esc(n.id)}">Ouvrir</button>` : ''}${n.lu_le ? '' : `<button class="btn sec s" data-ntf="lu" data-id="${esc(n.id)}">Marquer comme lu</button>`}</div></div>`).join('') || '<p class="mut">Aucune notification.</p>') : '<p class="mut">Les notifications démarrent après l\'installation du script SQL 29.</p>' });
    /* interventions */
    const INT = C.INT ? C.INT() : [], myInt = INT.filter(i => !i.hist && !i.real && (i.t1 === m.nom || i.t2 === m.nom) && (!i.etat || !['Clôturée', 'Annulée', 'Refusée', 'Réalisée'].includes(i.etat[0]))).sort((a, b) => String(a.plan || '9').localeCompare(String(b.plan || '9')));
    S.push({ k: 'int', t: 'Mes interventions', n: myInt.filter(i => i.plan && dl(i.plan) < 0).length, html: myInt.slice(0, 12).map(i => C.intRow ? C.intRow(i) : esc(i.titre)).join('') + (myInt.length > 12 ? `<p class="mut">+ ${myInt.length - 12} autres</p>` : '') || '<p class="mut">Aucune intervention ouverte à mon nom.</p>' });
    /* emprunts */
    const emp = O.EMP.filter(e => e.qui === m.nom && e.st === 'En cours');
    S.push({ k: 'emp', t: 'Mes emprunts en cours', n: emp.filter(e => e.prev && dl(e.prev) < 0).length, html: emp.map(e => `<div class="item al" style="cursor:default;display:flex;gap:10px"><span class="tag ${e.prev && dl(e.prev) < 0 ? 's-retard' : 's-plan'}">${e.prev && dl(e.prev) < 0 ? 'retard' : 'en cours'}</span><div style="flex:1"><b>${esc((e.article_id && Q && (Q.ART.find(z => z.id === e.article_id) || {}).fr) || nameOf(e.ref))}</b><div class="mut">depuis le ${fr(e.sortie)}${e.prev ? ' · retour prévu le ' + fr(e.prev) : ''}${e.int ? ' · ' + esc(e.int) : ''}</div></div></div>`).join('') || '<p class="mut">Aucun emprunt en cours.</p>' });
    /* matériel à contrôler (ce que je détiens) */
    if (Q) { const x = OUT2._x(), myAff = new Set(O.AFF.filter(a => a.tech === m.nom && a.st === 'Actif').map(a => a.id)), due = Q.EXE.filter(e => !e.date_sortie && myAff.has(e.ancienne_affectation)).map(e => ({ e, a: x.art(e.article_id) || {}, d: [x.nextEtal(e), x.nextVca(e)].filter(Boolean).sort()[0] })).filter(o => o.d && dl(o.d) <= 30);
      S.push({ k: 'ctl', t: 'Mon matériel à contrôler', n: due.filter(o => dl(o.d) < 0).length, html: due.map(o => `<div class="item al" style="display:flex;gap:10px;cursor:pointer" data-ntf="code" data-id="${esc(o.e.id)}"><span class="tag ${dl(o.d) < 0 ? 's-retard' : 's-att'}">${dl(o.d) < 0 ? 'dépassé' : 'bientôt'}</span><div style="flex:1"><b>${esc(o.a.fr || '')}</b><div class="mut">${esc(o.e.id)} · échéance ${fr(o.d)}</div></div></div>`).join('') || '<p class="mut">Rien à contrôler dans les 30 jours.</p>' }); }
    /* EPI */
    const epi = (O.EPID || []).filter(e => e.qui === m.nom && e.fin && dl(e.fin) <= 30);
    S.push({ k: 'epi', t: 'Mes EPI à renouveler', n: epi.filter(e => dl(e.fin) < 0).length, html: epi.map(e => `<div class="item al" style="cursor:default;display:flex;gap:10px"><span class="tag ${dl(e.fin) < 0 ? 's-retard' : 's-att'}">${dl(e.fin) < 0 ? 'périmé' : 'bientôt'}</span><div style="flex:1"><b>${esc(nameOf(e.ref))}</b><div class="mut">${e.taille ? 'taille ' + esc(e.taille) + ' · ' : ''}fin le ${fr(e.fin)}</div></div></div>`).join('') || '<p class="mut">Aucun EPI à renouveler.</p>' });
    /* demandes d'achat */
    if (Q && Q.achat) { const OPEN = ['Demandée', 'Validée', 'Commandée', 'Reçue partiellement'], lab = d => (OUT2._x().art(d.article_id) || {}).fr || d.designation || '';
      const myDa = Q.DA.filter(d => d.demandeur === m.nom && (OPEN.includes(d.etat) || dl(String(d.modif || d.cree)) > -14 || (window.OUT3 && OUT3.toRetire && OUT3.toRetire(d) > 0)));
      const toVal = Q.DA.filter(d => d.etat === 'Demandée' && (d.responsable === m.nom || (window.OUT3 && OUT3.canValidate && OUT3.canValidate())) && d.demandeur !== m.nom);
      const ret = d => window.OUT3 && OUT3.toRetire ? OUT3.toRetire(d) : 0; S.push({ k: 'da', t: 'Mes demandes d\'achat', n: myDa.filter(d => ret(d) > 0).length, html: myDa.map(d => `<div class="item al" style="display:flex;gap:10px;cursor:pointer" data-ntf="da" data-id="${esc(d.id)}"><span class="tag ${ret(d) > 0 ? 's-att' : d.etat === 'Refusée' ? 's-retard' : d.etat.startsWith('Reçue') ? 's-real' : 's-afaire'}">${ret(d) > 0 ? 'à retirer' : esc(d.etat === 'Reçue' ? 'Livrée' : d.etat === 'Reçue partiellement' ? 'Livrée en partie' : d.etat)}</span><div style="flex:1"><b>${esc(lab(d))} × ${esc(d.qte)}</b><div class="mut">${esc(d.id)} · ${fr(d.cree)}${ret(d) > 0 ? ' · ' + esc(ret(d)) + ' au magasin : à retirer' : ''}</div></div></div>`).join('') || '<p class="mut">Aucune demande récente.</p>' });
      if (toVal.length) S.push({ k: 'val', t: 'À valider par moi', n: toVal.length, html: toVal.map(d => `<div class="item al" style="display:flex;gap:10px;cursor:pointer" data-ntf="da" data-id="${esc(d.id)}"><span class="tag s-att">à valider</span><div style="flex:1"><b>${esc(lab(d))} × ${esc(d.qte)}</b><div class="mut">demandé par ${esc(d.demandeur || '')} · ${fr(d.cree)}</div></div></div>`).join('') }); }
    return S;
  }
  const badge = () => { try { return sections().reduce((s, x) => s + (x.n || 0), 0); } catch (e) { return unread(); } };
  function page() {
    const S = sections();
    return `<div class="o5mine">${S.map(s => `<div class="card"><div class="row" style="gap:8px"><h2 style="margin:0">${esc(s.t)}</h2>${s.n ? `<span class="tag s-retard">${s.n}</span>` : ''}<span class="sp"></span>${s.k === 'ntf' && unread() ? '<button class="btn sec s" data-ntf="all">Tout marquer comme lu</button>' : ''}</div><div class="list" style="margin-top:8px">${s.html}</div></div>`).join('')}</div>`;
  }
  /* bouton bascule de l'Accueil : « Tout » / « Ce qui me concerne » */
  const mode = () => { try { return localStorage.getItem('gmao_home') === 'me' ? 'me' : 'all'; } catch (e) { return 'all'; } };
  let inSheet = false;
  function bell() { if (!C) return ''; let n = 0; try { n = badge(); } catch (e) { n = 0; } return `<button class="tbtn" id="ntfbell" type="button" data-ntf="bell" aria-label="Ce qui me concerne${n ? ' : ' + n + ' point(s)' : ''}" title="Ce qui me concerne" style="position:relative">🔔${n ? `<span style="position:absolute;top:-4px;right:-4px;background:var(--bad,#c62828);color:#fff;border-radius:10px;font-size:11px;line-height:16px;min-width:16px;padding:0 4px;text-align:center">${n > 99 ? '99+' : n}</span>` : ''}</button>`; }
  function refreshBell() { const b = document.getElementById('ntfslot'); if (b) b.innerHTML = bell(); }
  function showSheet() { inSheet = true; const m = document.getElementById('modal'); if (!m) return;
    m.innerHTML = `<div class="modal"><div class="sheet" role="dialog" aria-modal="true" style="max-width:820px"><div class="row" style="align-items:center"><h2 style="margin:0">Ce qui me concerne</h2><span class="sp"></span><button class="btn sec s" data-ntf="close" aria-label="Fermer">✕</button></div>${page()}</div></div>`; refreshBell(); }
  function closeSheet() { inSheet = false; const m = document.getElementById('modal'); if (m) m.innerHTML = ''; refreshBell(); }
  const redraw = () => { if (inSheet) showSheet(); else C.go('home', null, false); };
  function toggle() { const n = badge(); return `<div class="cg-seg o5seg" role="tablist" aria-label="Affichage de l'accueil"><button role="tab" aria-selected="${mode() === 'all'}" class="${mode() === 'all' ? 'on' : ''}" data-ntf="mode" data-k="all">Tout</button><button role="tab" aria-selected="${mode() === 'me'}" class="${mode() === 'me' ? 'on' : ''}" data-ntf="mode" data-k="me">Ce qui me concerne${n ? ` <span class="tag s-retard" style="margin-left:4px">${n}</span>` : ''}</button></div>`; }
  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('[data-ntf]'); if (!b || !C) return; ev.preventDefault(); ev.stopPropagation();
    const k = b.dataset.ntf, id = b.dataset.id;
    if (k === 'bell') { showSheet(); return; }
    if (k === 'close') { closeSheet(); return; }
    if (k === 'mode') { try { localStorage.setItem('gmao_home', b.dataset.k); } catch (e) { /* */ } C.go('home', null, false); return; }
    if (k === 'lu') { const n = D.L.find(x => x.id === id); if (n) n.lu_le = new Date().toISOString(); redraw(); return; }
    if (k === 'all') { mine().forEach(n => { if (!n.lu_le) n.lu_le = new Date().toISOString(); }); redraw(); return; }
    if (k === 'open') { const n = D.L.find(x => x.id === id); if (n) { if (!n.lu_le) n.lu_le = new Date().toISOString(); if (inSheet) closeSheet(); open(n.lien); } return; }
    if (inSheet && (k === 'code' || k === 'da')) inSheet = false;
    if (k === 'code') { if (window.OUT2) OUT2.openCode(id); return; }
    if (k === 'da') { open('da:' + id); return; }
  }, true);
  return { init, send, unread, badge, bell, refreshBell, showSheet, page, toggle, mode, open, _dump: () => D };
})();
