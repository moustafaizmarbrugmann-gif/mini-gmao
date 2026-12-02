/* Mini GMAO · équipes (étape B3.2)
   Une équipe = nom, couleur, responsable, adjoint, périmètre (sites et/ou bâtiments) + techniques (aucune = toutes), membres.
   Périmètre d'une personne = union des périmètres de ses équipes. Sert aux filtres ; l'accès strict viendra en B3.3. */
window.TEAMS = (() => {
  let C, $, esc; const L = [];
  const st = { q: '' };
  function init(ctx, list) { C = ctx; ({ $, esc } = ctx); L.length = 0; L.push(...(list || [])); }
  const G = () => C.geo(), node = (T, i) => T.find(n => n.id === i);
  const kids = (T, p) => T.filter(n => n.parent === p);
  const under = (T, i) => { const out = new Set([i]); const go = p => kids(T, p).forEach(n => { out.add(n.id); go(n.id); }); go(i); return out; };
  const pers = id => C.PERS().find(p => p.id === id) || null;
  const nm = id => pers(id)?.aff || '';
  const byId = id => L.find(t => t.id === id) || null;
  const ofPerson = pid => L.filter(t => t.actif && (t.membres || []).includes(pid));
  /* équipement dans le périmètre d'une équipe : lieu sous un lieu coché ET (aucune technique ou technique sous une technique cochée) */
  function sets(t) { const { LIEUX, TECH } = G(); const l = new Set(), k = new Set(); (t.lieux || []).forEach(i => under(LIEUX, i).forEach(x => l.add(x))); (t.techs || []).forEach(i => under(TECH, i).forEach(x => k.add(x))); return { l, k }; }
  const hasEq = (t, e, S = sets(t)) => !!e && S.l.has(e.lieu) && (!S.k.size || S.k.has(e.tech));
  const eqOf = t => { const S = sets(t); return C.EQ().filter(e => e.statut !== 'Démonté' && hasEq(t, e, S)); };
  function personEq(pid) { const T = ofPerson(pid); if (!T.length) return []; const S = T.map(sets); return C.EQ().filter(e => e.statut !== 'Démonté' && T.some((t, i) => hasEq(t, e, S[i]))); }
  const lieuLbl = i => { const { LIEUX } = G(); const n = node(LIEUX, i); if (!n) return '?'; const p = node(LIEUX, n.parent); return n.type === 'site' ? `${n.nom} (site entier)` : `${p ? p.nom + ' › ' : ''}${n.nom}`; };
  const techLbl = i => { const { TECH } = G(); const n = node(TECH, i); return n ? n.nom : '?'; };
  const perimTxt = t => `${(t.lieux || []).map(lieuLbl).join(', ') || '<i>aucun lieu</i>'}${(t.techs || []).length ? ' · techniques : ' + t.techs.map(techLbl).join(', ') : ' · toutes techniques'}`;
  const sansEquipe = () => C.PERS().filter(p => p.actif !== false && !ofPerson(p.id).length);

  /* ---------- Paramètres › Équipes ---------- */
  function render(ed) {
    const S = sansEquipe();
    return `<div class="card"><div class="row"><h2 style="flex:1;margin:0">Équipes</h2>${ed ? '<button class="btn" data-tma="new">+ Nouvelle équipe</button>' : ''}</div>
      <p class="mut">Périmètre d'une équipe = sites ou bâtiments cochés, limités aux techniques cochées (aucune technique cochée = toutes). Une personne peut être dans plusieurs équipes : son périmètre est l'union de leurs périmètres. À partir de l'étape B3.3, chacun ne verra que les équipements de son périmètre (l'administrateur voit tout).</p>
      ${S.length ? `<div class="alert w"><b>${S.length} personne(s) active(s) sans équipe</b> : ${S.map(p => esc(p.aff)).join(', ')}. Avec l'accès par périmètre (B3.3), elles ne verraient plus aucun équipement.</div>` : '<div class="alert">Toutes les personnes actives ont au moins une équipe.</div>'}
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:10px;margin-top:10px">${L.slice().sort((a, b) => (b.actif - a.actif) || a.nom.localeCompare(b.nom, 'fr')).map(t => { const E = eqOf(t).length;
        return `<div class="card" style="margin:0;border-left:6px solid ${esc(t.col)};${t.actif ? '' : 'opacity:.55'}"><div class="row" style="justify-content:space-between"><b style="font-size:16px">${esc(t.nom)}</b>${ed ? `<button class="btn sec s" data-tma="edit" data-id="${t.id}">Modifier</button>` : ''}</div>
          <div class="mut" style="margin-top:4px">Responsable : ${esc(nm(t.resp)) || '—'}${t.adj ? ' · adjoint : ' + esc(nm(t.adj)) : ''}</div>
          <div style="margin-top:6px">${perimTxt(t)}</div>
          <div class="mut" style="margin-top:6px">${(t.membres || []).length} membre(s) : ${(t.membres || []).map(nm).filter(Boolean).map(esc).join(', ') || '—'}</div>
          <div style="margin-top:6px"><b>${E}</b> équipement(s) dans le périmètre</div></div>`; }).join('') || '<p class="mut">Aucune équipe.</p>'}</div></div>`;
  }

  function form(t) {
    const isNew = !t, v = t ? { ...t, lieux: [...t.lieux], techs: [...t.techs], membres: [...t.membres] } : { nom: '', col: '#0B57D0', resp: '', adj: '', actif: true, rem: '', lieux: [], techs: [], membres: [] };
    const { LIEUX, TECH } = G(), today = new Date().toISOString().slice(0, 10), inact = p => p.actif === false || (p.fin && p.fin < today), show = window.PERS?.showInact ? PERS.showInact() : false, P = C.PERS().filter(p => !inact(p) || show || v.membres.includes(p.id) || p.id === v.resp || p.id === v.adj).sort(window.PERS?.cmp || ((a, b) => a.aff.localeCompare(b.aff, 'fr')));
    const sites = LIEUX.filter(n => n.type === 'site').sort((a, b) => a.nom.localeCompare(b.nom, 'fr')), roots = TECH.filter(n => !n.parent).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
    const opt = (cur) => `<option value="">—</option>${P.map(p => `<option value="${p.id}" ${p.id === cur ? 'selected' : ''} ${inact(p) ? 'style="font-style:italic"' : ''}>${esc(p.aff)}${inact(p) ? ' (inactif)' : ''}</option>`).join('')}`;
    const cb = (k, id, on, lbl, dis) => `<label class="row" style="gap:8px;min-height:34px"><input type="checkbox" data-tk="${k}" value="${id}" ${on ? 'checked' : ''} ${dis ? 'disabled' : ''} style="width:20px;height:20px"> ${lbl}</label>`;
    const draw = () => {
      const lie = new Set(v.lieux), tk = new Set(v.techs), mb = new Set(v.membres);
      $('#tm_l').innerHTML = sites.map(s => { const B = kids(LIEUX, s.id).filter(n => n.type === 'bat').sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { numeric: true })), whole = lie.has(s.id), nB = B.filter(b => lie.has(b.id)).length;
        return `<details ${nB && !whole ? 'open' : ''} style="border-bottom:1px solid var(--line);padding:4px 0"><summary style="display:flex;align-items:center;gap:8px">${cb('l', s.id, whole, `<b>${esc(s.nom)}</b> <span class="mut">site entier${nB && !whole ? ` · ${nB} bâtiment(s) cochés` : ''}</span>`)}</summary>
          <div style="padding-left:28px;display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr))">${B.map(b => cb('l', b.id, whole || lie.has(b.id), esc(b.nom), whole)).join('') || '<span class="mut">Aucun bâtiment</span>'}</div></details>`; }).join('');
      $('#tm_t').innerHTML = `<p class="mut" style="margin:0 0 4px">Aucune cochée = toutes les techniques.</p><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr))">${roots.map(r => cb('t', r.id, tk.has(r.id), esc(r.nom))).join('')}</div>`;
      $('#tm_m').innerHTML = P.filter(p => !st.q || p.aff.toLowerCase().includes(st.q.toLowerCase()) || mb.has(p.id)).map(p => cb('m', p.id, mb.has(p.id), `${inact(p) ? `<i>${esc(p.aff)} (inactif)</i>` : esc(p.aff)} <span class="mut">${esc(p.statut || '')}${ofPerson(p.id).filter(x => x.id !== t?.id).length ? ' · aussi : ' + ofPerson(p.id).filter(x => x.id !== t?.id).map(x => esc(x.nom)).join(', ') : ''}</span>`)).join('');
      const tmp = { lieux: v.lieux, techs: v.techs }; $('#tm_n').innerHTML = `→ <b>${eqOf(tmp).length}</b> équipement(s) dans ce périmètre · ${v.membres.length} membre(s)`;
    };
    $('#modal').innerHTML = `<div class="modal"><div class="sheet" role="dialog" aria-modal="true" style="max-width:780px"><h2>${isNew ? 'Nouvelle équipe' : 'Modifier ' + esc(t.nom)}</h2>
      <div class="f2"><div class="field" style="grid-column:1/-1"><label for="tm_nom">Nom de l'équipe *</label><input id="tm_nom" value="${esc(v.nom)}" placeholder="ex. Régie HVAC Horta"></div>
        <div class="field"><label for="tm_resp">Responsable</label><select id="tm_resp">${opt(v.resp)}</select></div><div class="field"><label for="tm_adj">Adjoint</label><select id="tm_adj">${opt(v.adj)}</select></div>
        <div class="field"><label for="tm_col">Couleur</label><input id="tm_col" type="color" value="${esc(v.col)}" style="min-height:44px;width:100%"></div>
        <div class="field"><label class="row" style="min-height:44px"><input type="checkbox" id="tm_act" ${v.actif ? 'checked' : ''} style="width:20px;height:20px"> Équipe active</label></div></div>
      <h3 style="margin-top:12px">Périmètre : lieux</h3><div id="tm_l" style="max-height:30vh;overflow:auto"></div>
      <h3 style="margin-top:12px">Périmètre : techniques</h3><div id="tm_t"></div>
      <h3 style="margin-top:12px">Membres</h3><input id="tm_q" placeholder="Rechercher une personne…" value="${esc(st.q)}" style="max-width:260px"><div id="tm_m" style="max-height:28vh;overflow:auto;margin-top:6px"></div>
      <div class="formula" id="tm_n" style="margin-top:10px"></div><div class="field" style="margin-top:8px"><label for="tm_rem">Remarque</label><input id="tm_rem" value="${esc(v.rem)}"></div><div id="tmw"></div>
      <div class="row" style="margin-top:14px"><button class="btn sec" data-tx>Annuler</button>${!isNew ? '<button class="btn sec" data-td style="color:var(--bad)">Supprimer</button>' : ''}<span class="sp"></span><button class="btn" data-ty>Enregistrer</button></div></div></div>`;
    draw();
    $('#tm_q').oninput = ev => { st.q = ev.target.value; draw(); };
    $('#modal').onchange = ev => { const c = ev.target.closest('[data-tk]'); if (!c) return; const k = { l: 'lieux', t: 'techs', m: 'membres' }[c.dataset.tk], id = c.value;
      v[k] = c.checked ? [...new Set([...v[k], id])] : v[k].filter(x => x !== id);
      if (k === 'lieux' && c.checked) { const n = node(LIEUX, id); if (n?.type === 'site') v.lieux = v.lieux.filter(x => x === id || node(LIEUX, node(LIEUX, x)?.parent)?.id !== id); }
      if (k === 'membres' && !c.checked) { if (v.resp === id) v.resp = ''; if (v.adj === id) v.adj = ''; }
      draw(); };
    $('#modal').onclick = ev => { const b = ev.target.closest('button'); if (!b) return;
      if ('tx' in b.dataset) { $('#modal').innerHTML = ''; return; }
      if ('td' in b.dataset) { if (!confirm(`Supprimer l'équipe ${t.nom} ? Les personnes restent, seul le rattachement disparaît.`)) return; L.splice(L.indexOf(t), 1); C.log('Équipe supprimée', t.nom); $('#modal').innerHTML = ''; C.afterSave(); return; }
      if ('ty' in b.dataset) { const nom = $('#tm_nom').value.trim(); if (!nom) { $('#tmw').innerHTML = '<div class="alert bad">Le nom est obligatoire.</div>'; return; }
        if (L.some(x => x !== t && x.nom.toLowerCase() === nom.toLowerCase())) { $('#tmw').innerHTML = '<div class="alert bad">Ce nom d\'équipe existe déjà.</div>'; return; }
        const o = { nom, col: $('#tm_col').value, resp: $('#tm_resp').value, adj: $('#tm_adj').value, actif: $('#tm_act').checked, rem: $('#tm_rem').value.trim(), lieux: v.lieux, techs: v.techs, membres: [...new Set([...v.membres, $('#tm_resp').value, $('#tm_adj').value].filter(Boolean))] };
        if (o.resp && o.resp === o.adj) { $('#tmw').innerHTML = '<div class="alert bad">Le responsable et l\'adjoint doivent être deux personnes différentes.</div>'; return; }
        if (t) Object.assign(t, o); else L.push({ id: window.uuid(), ...o });
        C.log('Équipe ' + (t ? 'modifiée' : 'créée'), nom); $('#modal').innerHTML = ''; C.toast('Équipe enregistrée'); C.afterSave(); } };
  }
  document.addEventListener('click', ev => { const b = ev.target.closest('[data-tma]'); if (!b || b.closest('#modal')) return; if (b.dataset.tma === 'new') form(null); else form(byId(b.dataset.id)); });

  /* ---------- fiche personne : cases « Équipes » + périmètre calculé ---------- */
  const personBlock = p => { const mine = new Set(p ? ofPerson(p.id).map(t => t.id) : []);
    return `<div class="field" style="grid-column:1/-1"><label>Équipes</label><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr))">${L.filter(t => t.actif || mine.has(t.id)).map(t => `<label class="row" style="gap:8px;min-height:36px"><input type="checkbox" data-pteam="${t.id}" ${mine.has(t.id) ? 'checked' : ''} style="width:20px;height:20px"><span class="dot" style="background:${esc(t.col)}"></span>${esc(t.nom)}</label>`).join('') || '<span class="mut">Aucune équipe : créez-les dans Paramètres › Équipes.</span>'}</div>
      ${p ? `<div class="formula" style="margin-top:6px">${perimPerson(p.id)}</div>` : ''}</div>`; };
  function perimPerson(pid) { const T = ofPerson(pid); if (!T.length) return 'Périmètre : aucun (pas d\'équipe)';
    const E = personEq(pid), bats = new Set(E.map(e => (e.site || '') + '›' + (e.bat || '')));
    return `Périmètre = ${T.map(t => `${esc(t.nom)} (${perimTxt(t)})`).join(' ∪ ')} → ${bats.size} bâtiment(s) · ${E.length} équipement(s)`; }
  function savePerson(pid) { const box = [...document.querySelectorAll('[data-pteam]')]; if (!box.length) return null;
    box.forEach(c => { const t = byId(c.dataset.pteam); if (!t) return; const has = t.membres.includes(pid); if (c.checked && !has) t.membres.push(pid); if (!c.checked && has) t.membres = t.membres.filter(x => x !== pid); });
    return ofPerson(pid).map(t => t.nom).join(', '); }

  return { edit: id => { const t = byId(id); if (t) form(t); }, init, all: () => L, _dump: () => L, byId, ofPerson, eqOf, hasEq, personEq, render, personBlock, savePerson, memberNames: id => { const t = byId(id); return t ? t.membres.map(nm).filter(Boolean) : null; }, sansEquipe };
})();
