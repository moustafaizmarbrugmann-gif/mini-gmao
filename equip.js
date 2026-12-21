/* Module Équipements et Interventions de la maquette GMAO :
   arborescences (lieux, techniques) définies dans Paramètres, liste filtrée par nœud,
   création / modification / archivage d'équipements, listes d'interventions préventives et correctives. */
window.EQV = (() => {
  let C, $, esc;
  let LIEUX = [], TECH = [], nid = 1;
  const st = { popen: {}, mode: 'lieu', node: null, q: '', s: '', open: {}, iq: '', ist: 'ouvertes', itech: '', ibat: '', iprio: '' };
  const PRIO = ['Urgente', 'Haute', 'Normale', 'Basse'];
  const STATUTS = ['Actif', 'À l\'arrêt', 'Démonté'];
  const TECH0 = { 'HVAC': ['CTA', 'VC', 'PLEN', 'Désh'], 'Sanitaire et eau': ['Cuve', 'Adoucisseur'], 'Électricité': ['Tableau électrique', 'Éclairage de secours'], 'Plomberie': ['Pompe', 'Production ECS'] };
  const id = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
  const kids = (T, pid) => T.filter(n => n.parent === pid);
  const CHILD = { site: ['bat', 'bâtiment', 'Nouveau bâtiment'], bat: ['etage', 'étage', 'Nouvel étage'], etage: ['loc', 'local', 'Nouveau local'], tech: ['sous', 'sous-technique', 'Nouvelle sous-technique'] };
  const up = (i, type) => { let n = node(LIEUX, i); while (n && n.type !== type) n = node(LIEUX, n.parent); return n || null; };
  const node = (T, i) => T.find(n => n.id === i);
  const path = (T, i) => { const p = []; let n = node(T, i); while (n) { p.unshift(n.nom); n = node(T, n.parent); } return p.join(' › '); };
  const under = (T, i) => { const out = new Set([i]); let added = true; while (added) { added = false; for (const n of T) if (n.parent && out.has(n.parent) && !out.has(n.id)) { out.add(n.id); added = true; } } return out; };
  const locLabel = e => (e.etage != null && e.etage !== '' ? 'ét. ' + e.etage + ' · ' : '') + 'local ' + (e.local ?? '—');

  function init(ctx) {
    C = ctx; ({ $, esc } = ctx);
    if (ctx.geo) { LIEUX = ctx.geo.LIEUX; TECH = ctx.geo.TECH; LIEUX.sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { numeric: true })); return; }
    const site = { id: id(), type: 'site', nom: 'Horta', parent: null }; LIEUX.push(site);
    const bats = {}, locs = {};
    for (const e of C.EQ()) {
      const b = e.bat || 'Sans bâtiment';
      if (!bats[b]) { bats[b] = { id: id(), type: 'bat', nom: b, parent: site.id }; LIEUX.push(bats[b]); }
      const k = b + '|' + locLabel(e);
      if (!locs[k]) { locs[k] = { id: id(), type: 'loc', nom: locLabel(e), parent: bats[b].id }; LIEUX.push(locs[k]); }
      e.lieu = locs[k].id; e.statut = e.statut || 'Actif';
    }
    for (const [t, subs] of Object.entries(TECH0)) { const n = { id: id(), type: 'tech', nom: t, parent: null }; TECH.push(n); subs.forEach(s => TECH.push({ id: id(), type: 'sous', nom: s, parent: n.id, cat: s })); }
    for (const e of C.EQ()) { let s = TECH.find(n => n.type === 'sous' && n.cat === e.cat); if (!s) { s = { id: id(), type: 'sous', nom: e.cat || 'À classer', parent: TECH[0].id, cat: e.cat || 'À classer' }; TECH.push(s); } e.tech = s.id; }
    LIEUX.sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { numeric: true }));
  }

  /* ---------- arbre ---------- */
  function tree(T, roots, counts) {
    const row = (n, lvl) => { const ch = kids(T, n.id), open = st.open[n.id] ?? lvl === 0, c = counts.get(n.id) || 0;
      return `<div class="tn${st.node === n.id ? ' on' : ''}" style="padding-left:${lvl * 16 + 4}px">${ch.length ? `<button class="tt" data-tog="${n.id}" aria-label="${open ? 'Replier' : 'Déplier'}">${open ? '▾' : '▸'}</button>` : '<span class="tt"></span>'}<button class="tl" data-node="${n.id}">${esc(n.nom)}</button><span class="mut">${c}</span></div>${open ? ch.map(x => row(x, lvl + 1)).join('') : ''}`; };
    return roots.map(r => row(r, 0)).join('');
  }
  function counts(T, key) {
    const m = new Map(); for (const e of C.EQ()) { let n = node(T, e[key]); while (n) { m.set(n.id, (m.get(n.id) || 0) + 1); n = node(T, n.parent); } } return m;
  }

  /* ---------- liste des équipements ---------- */
  function renderEq(p) {
    if (p && p.mode) st.mode = p.mode;
    const T = st.mode === 'lieu' ? LIEUX : TECH, key = st.mode === 'lieu' ? 'lieu' : 'tech';
    const set = st.node && node(T, st.node) ? under(T, st.node) : null;
    const L = C.EQ().filter(e => (!set || set.has(e[key])) && (!st.q || [e.nom, e.local, e.bat, C.eqCode(e), e.marque, e.modele].join(' ').toLowerCase().includes(st.q)) && (!st.s || (st.s === 'NOK' ? C.okOf(e) === 'Nok' : st.s === 'Démonté' || st.s === 'À l\'arrêt' ? e.statut === st.s : C.eqSt(e)[0] === st.s)));
    const ed = C.lvl('eq') >= 2;
    $('#main').innerHTML = `<div class="row"><h1>Équipements</h1><span class="sp"></span>${window.can('int.anom') ? '<button class="btn sec" data-goanom="1">Anomalies</button>' : ''}${window.can('eq.fiche.a') ? '<button class="btn" data-ea="new">+ Nouvel équipement</button>' : ''}</div>
    <div class="tabs">${[['lieu', 'Par lieu'], ['tech', 'Par technique']].map(([k, l]) => `<button data-em="${k}" class="${st.mode === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    <div class="eqg"><aside class="card eqt"><details ${innerWidth >= 900 ? 'open' : ''}><summary><b>${st.mode === 'lieu' ? 'Site › bâtiment › étage › local' : 'Technique › sous-technique'}</b></summary>
      <div class="tn${!st.node ? ' on' : ''}"><span class="tt"></span><button class="tl" data-node="">Tout</button><span class="mut">${C.EQ().length}</span></div>
      ${tree(T, T.filter(n => !n.parent), counts(T, key))}
      <p class="mut" style="margin-top:8px">L'arborescence se modifie dans Paramètres › Arborescences.</p></details></aside>
    <section><div class="mut">${st.node ? esc(path(T, st.node)) : 'Tous les équipements'} · ${L.length} équipement${L.length > 1 ? 's' : ''}</div>
      <div class="filters"><input id="eq_q" placeholder="Rechercher (désignation, EQ-…, local, marque)" value="${esc(st.q)}"><select id="eq_s"><option value="">Tous états</option>${['En retard', 'À planifier', 'Attribuée', 'À réaliser', 'Réalisé', 'NOK', 'À l\'arrêt', 'Démonté'].map(x => `<option ${st.s === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
      <div class="list">${L.slice(0, 100).map(e => { const [s, cl] = C.eqSt(e); const ok = C.okOf(e); return `<button class="item" data-eq="${esc(e.id)}" style="${e.statut === 'Démonté' ? 'opacity:.55' : ''}"><div class="cat ${esc(e.cat)}">${esc(e.cat)}</div><div><div class="t">${esc(e.nom)}</div><div class="mut">${C.eqCode(e)} · ${esc(st.mode === 'lieu' ? path(TECH, e.tech) : path(LIEUX, e.lieu))}${ok === 'Nok' ? ' · <b style="color:var(--org)">NOK</b>' : ''}${e.statut && e.statut !== 'Actif' ? ' · ' + esc(e.statut) : ''}</div></div><span class="tag ${cl}">${esc(s)}</span></button>`; }).join('')}${L.length > 100 ? `<p class="mut">100 premiers affichés : affinez avec l'arborescence ou la recherche.</p>` : ''}</div></section></div>`;
    const M = $('#main');
    M.onclick = ev => {
      const b = ev.target.closest('[data-em],[data-node],[data-tog],[data-ea]'); if (!b) return;
      if (b.dataset.em) { st.mode = b.dataset.em; st.node = null; return renderEq(); }
      if (b.dataset.tog) { st.open[b.dataset.tog] = !(st.open[b.dataset.tog] ?? !node(T, b.dataset.tog).parent); return renderEq(); }
      if ('node' in b.dataset) { st.node = b.dataset.node || null; return renderEq(); }
      if (b.dataset.ea === 'new') eqForm(null);
    };
    M.onchange = null;
    const q = $('#eq_q'); q.onchange = () => { st.q = q.value.toLowerCase(); renderEq(); };
    q.oninput = () => { clearTimeout(q._t); q._t = setTimeout(() => { st.q = q.value.toLowerCase(); renderEq(); $('#eq_q').focus(); const v = $('#eq_q'); v.setSelectionRange(v.value.length, v.value.length); }, 350); };
    $('#eq_s').onchange = e => { st.s = e.target.value; renderEq(); };
  }

  /* ---------- formulaire équipement ---------- */
  function eqForm(e) {
    const isNew = !e;
    const locs = LIEUX.filter(n => ['bat', 'etage', 'loc'].includes(n.type)).sort((a, b) => path(LIEUX, a.id).localeCompare(path(LIEUX, b.id), 'fr', { numeric: true }));
    const subs = TECH.filter(n => n.type === 'sous');
    const v = e || { statut: 'Actif', lieu: st.mode === 'lieu' && st.node && ['bat', 'etage', 'loc'].includes(node(LIEUX, st.node)?.type) ? st.node : '', tech: st.mode === 'tech' && st.node && node(TECH, st.node)?.type === 'sous' ? st.node : '' };
    const f = (k, l, inp, full) => `<div class="field" ${full ? 'style="grid-column:1/-1"' : ''}><label for="ef_${k}">${l}</label>${inp}</div>`;
    const inp = (k, t = 'text') => `<input id="ef_${k}" type="${t}" value="${esc(v[k] ?? '')}">`;
    $('#modal').innerHTML = `<div class="modal"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="eft" style="max-width:720px"><h2 id="eft">${isNew ? 'Nouvel équipement' : 'Modifier ' + C.eqCode(e)}</h2>
      <div class="f2">${f('nom', 'Désignation / repère *', inp('nom'), true)}
      ${f('tech', 'Technique › sous-technique *', `<select id="ef_tech"><option value=""></option>${subs.map(n => `<option value="${n.id}" ${n.id === v.tech ? 'selected' : ''}>${esc(path(TECH, n.id))}</option>`).join('')}</select>`)}
      ${f('lieu', 'Lieu (site › bâtiment › étage › local) *', `<select id="ef_lieu"><option value=""></option>${locs.map(n => `<option value="${n.id}" ${n.id === v.lieu ? 'selected' : ''}>${esc(path(LIEUX, n.id))}</option>`).join('')}</select>`)}
      ${f('marque', 'Marque', inp('marque'))}${f('modele', 'Modèle', inp('modele'))}${f('serie', 'N° de série', inp('serie'))}${f('mes', 'Mise en service', inp('mes', 'date'))}
      ${f('statut', 'Statut', `<select id="ef_statut">${STATUTS.map(s => `<option ${s === v.statut ? 'selected' : ''}>${s}</option>`).join('')}</select>`)}
      ${f('h', 'Durée d\'entretien (h)', inp('h', 'number'))}
      ${window.STM ? f('stid', 'Entretien par (contrat)', `<select id="ef_stid">${STM.options(v)}</select>`) : ''}
      ${f('consigne', 'Consignes d\'accès / personnes à prévenir', inp('consigne'), true)}</div>
      <p class="mut">Le local manque ? Ajoutez-le dans Paramètres › Arborescences.</p><div id="efw"></div>
      <div class="row" style="margin-top:14px"><button class="btn sec" data-ex>Annuler</button>${!isNew && window.can('eq.fiche.s') ? '<button class="btn sec" data-ed style="color:var(--bad)">Supprimer</button>' : ''}<span class="sp"></span><button class="btn" data-es>Enregistrer</button></div></div></div>`;
    $('#modal').onclick = ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if ('ex' in b.dataset) $('#modal').innerHTML = '';
      if ('ed' in b.dataset) {
        const hist = C.INT().some(i => i.eq === e && (i.real || i.sessions?.length));
        $('#modal').innerHTML = `<div class="modal"><div class="sheet"><h2>${hist ? 'Archiver' : 'Supprimer'} ${C.eqCode(e)} ?</h2><p>${hist ? 'Cet équipement a un historique d\'interventions : il ne peut pas être supprimé. Il passera en statut <b>Démonté</b> et ne sera plus planifié, mais son historique reste consultable.' : 'Aucune intervention réalisée : l\'équipement et ses interventions non réalisées seront supprimés.'}</p><div class="row" style="margin-top:14px"><button class="btn sec" data-cx>Annuler</button><span class="sp"></span><button class="btn r" data-cy>${hist ? 'Archiver' : 'Supprimer'}</button></div></div></div>`;
        $('#modal').onclick = ev2 => { const b2 = ev2.target.closest('button'); if (!b2) return; if ('cx' in b2.dataset) $('#modal').innerHTML = '';
          if ('cy' in b2.dataset) { if (hist) { e.statut = 'Démonté'; C.INT().filter(i => i.eq === e && !i.real && !C.isClosed(i)).forEach(i => { i.etat = ['Annulée', 's-plan']; i.annul = { par: C.me(), date: C.iso(C.TODAY), motif: 'Équipement démonté', com: '' }; }); C.log('Équipement archivé', C.eqCode(e)); }
            else { C.removeEq(e); C.log('Équipement supprimé', C.eqCode(e) + ' · ' + e.nom); }
            $('#modal').innerHTML = ''; C.toast(hist ? 'Équipement archivé (Démonté)' : 'Équipement supprimé'); C.go('eq', null, false); } };
        return;
      }
      if ('es' in b.dataset) {
        const g = k => $('#ef_' + k).value.trim();
        if (!g('nom') || !g('tech') || !g('lieu')) { $('#efw').innerHTML = '<div class="alert bad">Désignation, technique et lieu sont obligatoires.</div>'; return; }
        const loc = node(LIEUX, g('lieu')), bat = up(loc.id, 'bat'), etg = up(loc.id, 'etage'), site = up(loc.id, 'site'), sub = node(TECH, g('tech'));
        const o = { nom: g('nom'), tech: sub.id, cat: sub.cat || sub.nom, lieu: loc.id, site: site?.nom || null, bat: bat?.nom || null, local: loc.type === 'loc' ? loc.nom.replace(/^Local /, '').replace(/^.*local /, '') : null, etage: etg ? etg.nom.replace(/^Étage /, '') : ((loc.nom.match(/ét\. ([^ ·]+)/) || [])[1] ?? null), marque: g('marque') || null, modele: g('modele') || null, serie: g('serie') || null, mes: g('mes') || null, statut: g('statut'), h: +g('h') || null, consigne: g('consigne') || null };
        if ($('#ef_stid')) STM.apply(o, $('#ef_stid').value);
        if (isNew) { const n = C.addEq(o); C.log('Équipement créé', C.eqCode(n) + ' · ' + n.nom); C.toast(`Équipement ${C.eqCode(n)} créé, préventif à planifier`); $('#modal').innerHTML = ''; C.go('fiche', n.id); }
        else { Object.assign(e, o); C.log('Équipement modifié', C.eqCode(e)); C.toast('Équipement modifié'); $('#modal').innerHTML = ''; C.go('fiche', e.id, false); }
      }
    };
  }

  /* ---------- interventions ---------- */
  function renderInt(p) {
    let kind = (p && p.kind) || st.kind || 'Préventif'; if (!window.can(kind === 'Préventif' ? 'int.prev' : 'int.cor') && window.can(kind === 'Préventif' ? 'int.cor' : 'int.prev')) kind = kind === 'Préventif' ? 'Correctif' : 'Préventif'; st.kind = kind;
    const all = C.INT().filter(i => !i.hist && i.type === kind);
    const T = new Date(C.iso(C.TODAY));
    const S = i => C.stOf(i)[0];
    const flt = { ouvertes: i => !C.isClosed(i) && S(i) !== 'Réalisée' && !i.real, retard: i => S(i) === 'En retard', avalider: i => S(i) === 'Réalisée', cloturees: i => S(i) === 'Clôturée', annulees: i => S(i) === 'Annulée', attente: i => S(i).startsWith('En attente'), toutes: () => true };
    const L = all.filter(flt[st.ist] || flt.ouvertes).filter(i => (!st.iq || (C.titleOf(i) + ' ' + C.intCode(i) + ' ' + (i.eq ? C.eqCode(i.eq) : '') + ' ' + (i.bi || '')).toLowerCase().includes(st.iq)) && (!st.itech || i.t1 === st.itech || i.t2 === st.itech) && (!st.ibat || i.eq?.bat === st.ibat || (i.lieu || '').startsWith(st.ibat)) && (!st.iprio || (i.prio || 'Normale') === st.iprio))
      .sort((a, b) => (a.plan || '9999') < (b.plan || '9999') ? -1 : 1);
    const techs = [...new Set(all.flatMap(i => [i.t1, i.t2]).filter(Boolean))].sort(), bats = [...new Set(all.map(i => i.eq?.bat).filter(Boolean))].sort();
    const cnt = k => all.filter(flt[k]).length;
    const xn = (kind === 'Préventif' && window.can('int.plans') ? 1 : 0) + (window.can('plan.ot') ? 1 : 0), nf = [st.itech, st.ibat, st.iprio].filter(Boolean).length;
    $('#main').innerHTML = `<div class="row ihead"><h1>Interventions</h1><span class="sp"></span>${xn ? `<span class="ih-x${st.ihm ? ' open' : ''}">${kind === 'Préventif' && window.can('int.plans') ? '<button class="btn sec" data-ia="plans">Plans de travail</button>' : ''}${window.can('plan.ot') ? '<button class="btn sec" data-ia="ot">Ordres de travail</button>' : ''}</span><button class="btn sec ih-m" data-ia="more" aria-label="Plus" aria-expanded="${!!st.ihm}">⋯</button>` : ''}${window.can(kind === 'Préventif' ? 'int.prev.a' : 'int.cor.a') ? `<button class="btn" data-ia="new">${kind === 'Correctif' ? '+ Nouvelle<span class="nl2"> demande corrective</span>' : '+ Nouveau<span class="nl2"> préventif</span>'}</button>` : ''}</div>
    <div class="tabs">${[['Préventif', 'Préventif'], ['Correctif', 'Correctif']].filter(([k]) => window.can(k === 'Préventif' ? 'int.prev' : 'int.cor')).map(([k, l]) => `<button data-ik="${k}" class="${kind === k ? 'on' : ''}">${l} <span class="mut">${C.INT().filter(i => !i.hist && i.type === k && !C.isClosed(i) && !i.real).length}</span></button>`).join('')}</div>
    <div class="tabs" style="margin-top:8px">${[['ouvertes', 'Ouvertes'], ['retard', 'En retard'], ['attente', 'En attente'], ['avalider', 'À valider'], ['cloturees', 'Clôturées'], ['annulees', 'Annulées'], ['toutes', 'Toutes']].map(([k, l]) => `<button data-is="${k}" class="${st.ist === k ? 'on' : ''}">${l} · ${cnt(k)}</button>`).join('')}</div>
    <div class="filters fx${st.ifo ? ' open' : ''}"><input id="i_q" placeholder="Rechercher (titre, INT-…, EQ-…, n° BI)" value="${esc(st.iq)}"><button class="btn sec s fx-b" data-ia="filt" aria-expanded="${!!st.ifo}">⚙ Filtres${nf ? ' (' + nf + ')' : ''}</button><select id="i_t"><option value="">Tous techniciens</option>${techs.map(t => `<option ${t === st.itech ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select><select id="i_b"><option value="">Tous bâtiments</option>${bats.map(t => `<option ${t === st.ibat ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>${kind === 'Correctif' ? `<select id="i_p"><option value="">Toutes priorités</option>${PRIO.map(t => `<option ${t === st.iprio ? 'selected' : ''}>${t}</option>`).join('')}</select>` : ''}</div>
    <p class="mut">${L.length} intervention${L.length > 1 ? 's' : ''}${L.length > 100 ? ' · 100 premières affichées' : ''}</p>
    <div class="list">${L.slice(0, 100).map(i => C.intRow(i).replace('<span class="tag', `${i.prio && i.prio !== 'Normale' ? `<span class="tag ${i.prio === 'Urgente' ? 's-retard' : i.prio === 'Haute' ? 's-att' : 's-plan'}" style="margin-right:4px">${esc(i.prio)}</span>` : ''}<span class="tag`)).join('') || '<p class="mut">Aucune intervention pour ces filtres.</p>'}</div>`;
    const M = $('#main');
    M.onclick = ev => {
      const b = ev.target.closest('[data-ik],[data-is],[data-ia]'); if (!b) return;
      if (b.dataset.ik) { st.kind = b.dataset.ik; return renderInt(); }
      if (b.dataset.is) { st.ist = b.dataset.is; return renderInt(); }
      if (b.dataset.ia === 'more') { st.ihm = !st.ihm; $('.ih-x')?.classList.toggle('open', st.ihm); b.setAttribute('aria-expanded', st.ihm); return; }
      if (b.dataset.ia === 'filt') { st.ifo = !st.ifo; $('.fx')?.classList.toggle('open', st.ifo); b.setAttribute('aria-expanded', st.ifo); return; }
      if (b.dataset.ia === 'plans' || b.dataset.ia === 'ot') { st.ihm = false; return C.go(b.dataset.ia); }
      if (b.dataset.ia) newInt(kind);
    };
    M.onchange = ev => { const t = ev.target; if (t.id === 'i_q') st.iq = t.value.toLowerCase(); if (t.id === 'i_t') st.itech = t.value; if (t.id === 'i_b') st.ibat = t.value; if (t.id === 'i_p') st.iprio = t.value; renderInt(); };
  }
  function newInt(kind, pre) {
    const eqs = C.EQ().filter(e => e.statut !== 'Démonté');
    $('#modal').innerHTML = `<div class="modal"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="nit"><h2 id="nit">${kind === 'Correctif' ? 'Nouvelle demande corrective' : 'Nouveau préventif'}</h2>
      <div class="field"><label>Équipement ${kind === 'Correctif' ? '(facultatif)' : '*'}</label><input id="ni_e" list="ni_dl" placeholder="Tapez EQ-…, une désignation ou un local"><datalist id="ni_dl">${eqs.map(e => `<option value="${esc(C.eqCode(e))} · ${esc(e.nom)}">`).join('')}</datalist></div>
      ${kind === 'Correctif' ? `<div class="field"><label>Constat / travail demandé *</label><textarea id="ni_t" rows="2" placeholder="ex. VC ne chauffe plus"></textarea></div>
      <div class="f2"><div class="field"><label>Sous-type</label><select id="ni_st">${['Dépannage', 'Travaux', 'Maintenance forcée', 'Régie / divers'].map(x => `<option>${x}</option>`).join('')}</select></div><div class="field"><label>Priorité</label><select id="ni_p">${PRIO.map(x => `<option ${x === 'Normale' ? 'selected' : ''}>${x}</option>`).join('')}</select></div><div class="field"><label>N° BI Helpdesk</label><input id="ni_bi"></div><div class="field"><label>Lieu si pas d'équipement</label><input id="ni_l" placeholder="ex. C · chaufferie"></div></div>` : ''}
      <div class="f2"><div class="field"><label>Date souhaitée</label><input id="ni_d" type="date"></div><div class="field"><label>Technicien principal</label><select id="ni_tc"><option value=""></option>${C.PEOPLE().map(t => `<option>${esc(t)}</option>`).join('')}</select></div><div class="field"><label>2ᵉ intervenant (aide, étudiant…)</label><select id="ni_t2"><option value=""></option>${C.PEOPLE().map(t => `<option>${esc(t)}</option>`).join('')}</select></div></div>
      <div id="niw"></div><div class="row" style="margin-top:14px"><button class="btn sec" data-nx>Annuler</button><span class="sp"></span><button class="btn" data-ns>Créer</button></div></div></div>`;
    if (pre) { /* B3.62 : pré-rempli depuis une demande client */ if (pre.titre && $('#ni_t')) $('#ni_t').value = pre.titre; if (pre.bi && $('#ni_bi')) $('#ni_bi').value = pre.bi; if (pre.lieu && $('#ni_l')) $('#ni_l').value = pre.lieu; if (pre.prio && $('#ni_p') && [...$('#ni_p').options].some(o => o.value === pre.prio)) $('#ni_p').value = pre.prio; if (pre.note) $('#nit').insertAdjacentHTML('afterend', `<p class="mut">${esc(pre.note)}</p>`); }
    $('#modal').onclick = ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if ('nx' in b.dataset) $('#modal').innerHTML = '';
      if ('ns' in b.dataset) {
        const code = ($('#ni_e').value.split(' · ')[0] || '').trim(); const e = eqs.find(x => C.eqCode(x) === code) || null;
        if (kind === 'Préventif' && !e) { $('#niw').innerHTML = '<div class="alert bad">Choisissez un équipement dans la liste.</div>'; return; }
        const t = kind === 'Correctif' ? $('#ni_t').value.trim() : null;
        if ($('#ni_t2').value && $('#ni_t2').value === $('#ni_tc').value) { $('#niw').innerHTML = '<div class="alert bad">Choisissez deux personnes différentes.</div>'; return; }
        if (kind === 'Correctif' && !t) { $('#niw').innerHTML = '<div class="alert bad">Décrivez le constat ou le travail demandé.</div>'; return; }
        const i = C.addInt({ eq: e, type: kind, titre: t, sous: kind === 'Correctif' ? $('#ni_st').value : null, prio: kind === 'Correctif' ? $('#ni_p').value : null, bi: kind === 'Correctif' ? $('#ni_bi').value.trim() || null : null, lieu: kind === 'Correctif' ? $('#ni_l').value.trim() : '', plan: $('#ni_d').value || null, t1: $('#ni_tc').value || null, t2: $('#ni_t2').value || null, h: e?.h || null });
        $('#modal').innerHTML = ''; C.log('Intervention créée', C.intCode(i)); C.toast('Intervention ' + C.intCode(i) + ' créée'); if (pre && pre.after) { try { pre.after(i); } catch (er) { console.warn(er); } } C.go('int', i.id);
      }
    };
  }

  /* ---------- Paramètres › Arborescences ---------- */
  function paramTrees(ed) {
    const ed2 = (T, label, levels) => {
      const use = n => C.EQ().filter(e => under(T, n.id).has(T === LIEUX ? e.lieu : e.tech)).length;
      const row = (n, lvl) => `<div class="tn" style="padding-left:${lvl * 18 + 4}px">${ed ? `<input data-rn="${n.id}" value="${esc(n.nom)}" style="flex:1;min-width:0;min-height:38px;border:1px solid var(--line);border-radius:8px;padding:4px 8px;background:var(--card)">` : `<span style="flex:1">${esc(n.nom)}</span>`}<span class="mut" style="white-space:nowrap">${use(n)} éq.</span>${ed && CHILD[n.type] ? `<button class="btn sec s" data-add="${n.id}" title="Ajouter ${CHILD[n.type][1]}">+ ${CHILD[n.type][1]}</button>` : ''}${ed ? `<button class="btn sec s" data-del="${n.id}" style="color:var(--bad)" aria-label="Supprimer ${esc(n.nom)}">×</button>` : ''}</div>${(() => { const ch = kids(T, n.id); if (!ch.length) return ''; const open = st.popen[n.id] ?? lvl === 0; return open ? (lvl > 0 ? `<button class="btn sec s" data-ptog="${n.id}" style="margin-left:${(lvl + 1) * 18 + 4}px">▾ replier ${ch.length}</button>` : '') + ch.map(x => row(x, lvl + 1)).join('') : `<button class="btn sec s" data-ptog="${n.id}" style="margin:2px 0 4px ${(lvl + 1) * 18 + 4}px">▸ ${ch.length} ${levels[lvl + 1]}${ch.length > 1 ? 's' : ''}</button>`; })()}`;
      return `<div class="card"><div class="row"><h2>${label}</h2><span class="sp"></span>${ed ? `<button class="btn sec" data-addroot="${T === LIEUX ? 'lieu' : 'tech'}">+ ${levels[0]}</button>` : ''}</div><p class="mut">Niveaux : ${levels.join(' › ')}</p>${T.filter(n => !n.parent).map(r => row(r, 0)).join('')}</div>`;
    };
    return `<div class="card"><h2>Arborescences</h2><p class="mut">Elles servent au classement et aux filtres du menu Équipements. ${ed ? 'Renommez un nœud directement dans son champ ; un nœud qui contient des équipements ne peut pas être supprimé.' : 'Lecture seule pour ce profil.'}</p></div>
      ${ed2(LIEUX, 'Lieux', ['site', 'bâtiment', 'étage', 'local'])}${ed2(TECH, 'Techniques', ['technique', 'sous-technique'])}`;
  }
  function treeChange(ev) { const t = ev.target; if (!t.dataset.rn) return false; const n = node(LIEUX, t.dataset.rn) || node(TECH, t.dataset.rn); if (!n || !t.value.trim()) return true; const old = n.nom; n.nom = t.value.trim(); const S = under(LIEUX, n.id); if (['site', 'bat', 'etage', 'loc'].includes(n.type) && node(LIEUX, n.id)) C.EQ().forEach(e => { if (!S.has(e.lieu)) return; if (n.type === 'site') e.site = n.nom; if (n.type === 'bat') e.bat = n.nom; if (n.type === 'etage') e.etage = n.nom.replace(/^Étage /, ''); if (n.type === 'loc') e.local = n.nom.replace(/^Local /, ''); }); C.log('Arborescence', `${old} → ${n.nom}`); C.toast('Renommé'); return true; }
  function treeClick(ev, rerender) {
    const b = ev.target.closest('[data-add],[data-del],[data-addroot],[data-ptog]'); if (!b) return false;
    if (b.dataset.ptog) { st.popen[b.dataset.ptog] = !(st.popen[b.dataset.ptog] ?? false); rerender(); return true; }
    if (b.dataset.addroot) { const T = b.dataset.addroot === 'lieu' ? LIEUX : TECH; T.push({ id: id(), type: T === LIEUX ? 'site' : 'tech', nom: T === LIEUX ? 'Nouveau site' : 'Nouvelle technique', parent: null }); C.log('Arborescence', 'nœud ajouté'); rerender(); return true; }
    if (b.dataset.add) { const T = node(LIEUX, b.dataset.add) ? LIEUX : TECH, p = node(T, b.dataset.add); if (!CHILD[p.type]) return true; const [type, , nom] = CHILD[p.type]; T.push({ id: id(), type, nom, parent: p.id, cat: type === 'sous' ? nom : undefined }); st.open[p.id] = true; st.popen[p.id] = true; C.log('Arborescence', nom + ' ajouté sous ' + p.nom); rerender(); return true; }
    if (b.dataset.del) { const T = node(LIEUX, b.dataset.del) ? LIEUX : TECH, n = node(T, b.dataset.del), set = under(T, n.id); const k = T === LIEUX ? 'lieu' : 'tech';
      if (C.EQ().some(e => set.has(e[k]))) { C.toast(`« ${n.nom} » contient des équipements : déplacez-les d'abord`); return true; }
      for (const x of [...set]) T.splice(T.indexOf(node(T, x)), 1); C.log('Arborescence', n.nom + ' supprimé'); rerender(); return true; }
    return false;
  }
  function ensureLoc(code) {
    code = String(code || '').trim(); if (!code) return null;
    let n = LIEUX.find(x => x.type === 'loc' && (x.code === code || x.nom === code)); if (n) return n.id;
    const bats = LIEUX.filter(x => x.type === 'bat'); let bat, m = code.match(/^BAT\s+(.+)$/i);
    if (m) bat = m[1]; else if ((m = code.match(/^([+-]?\d+)\s*([A-Za-z]+)/))) { const L = m[2].toUpperCase(); bat = bats.map(b => b.nom).filter(b => L.startsWith(b.toUpperCase())).sort((a, b) => b.length - a.length)[0] || m[2].replace(/[a-z]+$/, '') || m[2]; } else bat = 'Sans bâtiment';
    let b = bats.find(x => x.nom.toUpperCase() === String(bat).toUpperCase()); if (!b) { b = { id: id(), type: 'bat', nom: bat, parent: LIEUX.find(x => x.type === 'site').id }; LIEUX.push(b); }
    n = { id: id(), type: 'loc', nom: code, code, parent: b.id }; LIEUX.push(n); return n.id;
  }
  const locs = () => LIEUX.filter(n => n.type === 'loc').map(n => ({ id: n.id, code: n.code || n.nom, path: path(LIEUX, n.id), bat: up(n.id, 'bat')?.nom || '' })).sort((a, b) => a.path.localeCompare(b.path, 'fr', { numeric: true }));
  const bats = () => LIEUX.filter(n => n.type === 'bat').map(n => n.nom).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
  return { newInt, _dump: () => ({ LIEUX, TECH }), ensureLoc, locs, bats, locPath: i => i ? path(LIEUX, i) : '', locCode: i => { const n = node(LIEUX, i); return n ? (n.code || n.nom) : ''; }, locBat: i => up(i, 'bat')?.nom || '', locSite: i => up(i, 'site')?.nom || '', init, renderEq, renderInt, eqForm, paramTrees, treeChange, treeClick, setFilter: v => { st.s = v || ''; st.node = null; }, cats: () => [...new Set(TECH.filter(n => n.type === 'sous').map(n => n.cat || n.nom))], lieuPath: e => path(LIEUX, e.lieu), techPath: e => path(TECH, e.tech) };
})();
