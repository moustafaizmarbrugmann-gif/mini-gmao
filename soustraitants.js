/* Mini GMAO · sous-traitants (étape B2.8)
   Liste des sociétés (Paramètres › Sous-traitants), fiche complète avec alerte de fin de contrat,
   et attribution des équipements entretenus (un par un sur la fiche équipement, ou en lot ici). */
window.STM = (() => {
  let C, $, esc; const L = [];
  const st = { bat: '', cat: '', q: '' };
  function init(ctx, list) { C = ctx; ({ $, esc } = ctx); L.length = 0; L.push(...(list || [])); }
  const byId = id => L.find(s => s.id === id) || null;
  const label = e => { if (!e) return ''; const s = e.stid && byId(e.stid); return s ? s.nom : e.st ? 'Sous-traitant (non précisé)' : 'Équipe CHU'; };
  const short = e => { const s = e.stid && byId(e.stid); return s ? s.nom : e.st ? 'ST' : 'CHU'; };
  const options = cur => `<option value="">Équipe CHU</option>${L.filter(s => s.actif || s.id === cur).map(s => `<option value="${s.id}" ${s.id === cur ? 'selected' : ''}>${esc(s.nom)}</option>`).join('')}`;
  const nEq = s => C.EQ().filter(e => e.stid === s.id && e.statut !== 'Démonté').length;
  const days = d => d ? Math.round((new Date(d + 'T12:00') - new Date(C.iso(C.TODAY) + 'T12:00')) / 864e5) : null;
  const finTag = s => { const n = days(s.fin); if (n == null) return '<span class="mut">—</span>'; const t = C.fr(s.fin); return n < 0 ? `<span class="tag s-retard">${t} · échu</span>` : n <= 60 ? `<span class="tag s-att">${t} · dans ${n} j</span>` : t; };
  const alerts = () => L.filter(s => s.actif && s.fin && days(s.fin) <= 60);

  function render(ed) {
    const A = alerts();
    return `<div class="card"><h2>Sous-traitants</h2><p class="mut">Sociétés qui entretiennent une partie des équipements. L'attribution se fait sur la fiche équipement (« Entretien par ») ou en lot avec le bouton « Équipements ».</p>
      ${A.length ? `<div class="alert w">${A.length} contrat(s) échu(s) ou à échéance dans les 60 jours : ${A.map(s => esc(s.nom)).join(', ')}</div>` : ''}
      ${ed ? '<button class="btn" data-sta="new">+ Nouveau sous-traitant</button>' : ''}
      ${L.length ? `<div style="overflow:auto;margin-top:10px"><table><thead><tr><th>Société</th><th>Domaines</th><th>Contact</th><th>Fin de contrat</th><th>Équip.</th><th></th></tr></thead><tbody>${L.slice().sort((a, b) => a.nom.localeCompare(b.nom, 'fr')).map(s => `<tr style="${s.actif ? '' : 'opacity:.55'}"><td><b>${esc(s.nom)}</b>${s.actif ? '' : ' <span class="mut">(inactif)</span>'}${s.contrat ? `<div class="mut">Contrat ${esc(s.contrat)}</div>` : ''}</td><td>${esc(s.dom)}</td><td>${esc(s.contact)}${s.tel ? `<div><a href="tel:${esc(s.tel)}">${esc(s.tel)}</a></div>` : ''}${s.email ? `<div><a href="mailto:${esc(s.email)}">${esc(s.email)}</a></div>` : ''}</td><td>${finTag(s)}</td><td>${nEq(s)}</td><td style="white-space:nowrap">${ed ? `<button class="btn sec s" data-sta="edit" data-id="${s.id}">Modifier</button> <button class="btn sec s" data-sta="eqs" data-id="${s.id}">Équipements</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="mut" style="margin-top:10px">Aucun sous-traitant pour le moment.</p>'}</div>`;
  }

  function form(s) {
    const isNew = !s, v = s || { nom: '', contact: '', tel: '', email: '', contrat: '', fin: '', dom: '', rem: '', actif: true };
    const f = (k, l, t = 'text', full) => `<div class="field" ${full ? 'style="grid-column:1/-1"' : ''}><label for="sf_${k}">${l}</label><input id="sf_${k}" type="${t}" value="${esc(v[k] || '')}"></div>`;
    $('#modal').innerHTML = `<div class="modal"><div class="sheet" role="dialog" aria-modal="true" style="max-width:640px"><h2>${isNew ? 'Nouveau sous-traitant' : 'Modifier ' + esc(s.nom)}</h2>
      <div class="f2">${f('nom', 'Société *', 'text', true)}${f('dom', 'Domaines (ex. ascenseurs, groupes froids)', 'text', true)}${f('contact', 'Personne de contact')}${f('tel', 'Téléphone', 'tel')}${f('email', 'E-mail', 'email')}${f('contrat', 'N° / référence du contrat')}${f('fin', 'Fin du contrat', 'date')}
      <div class="field"><label class="row" style="min-height:44px"><input type="checkbox" id="sf_actif" ${v.actif ? 'checked' : ''} style="width:20px;height:20px"> Actif</label></div>${f('rem', 'Remarque', 'text', true)}</div>
      <div id="sfw"></div><div class="row" style="margin-top:14px"><button class="btn sec" data-sx>Annuler</button>${!isNew && !nEq(s) ? '<button class="btn sec" data-sd style="color:var(--bad)">Supprimer</button>' : ''}<span class="sp"></span><button class="btn" data-sy>Enregistrer</button></div></div></div>`;
    $('#modal').onclick = ev => { const b = ev.target.closest('button'); if (!b) return;
      if ('sx' in b.dataset) { $('#modal').innerHTML = ''; return; }
      if ('sd' in b.dataset) { if (!confirm(`Supprimer ${s.nom} ?`)) return; L.splice(L.indexOf(s), 1); C.log('Sous-traitant supprimé', s.nom); $('#modal').innerHTML = ''; C.refresh(); return; }
      if ('sy' in b.dataset) { const g = k => $('#sf_' + k).value.trim(); const nom = g('nom');
        if (!nom) { $('#sfw').innerHTML = '<div class="alert bad">Le nom de la société est obligatoire.</div>'; return; }
        if (L.some(x => x !== s && x.nom.toLowerCase() === nom.toLowerCase())) { $('#sfw').innerHTML = '<div class="alert bad">Cette société existe déjà.</div>'; return; }
        const o = { nom, dom: g('dom'), contact: g('contact'), tel: g('tel'), email: g('email'), contrat: g('contrat'), fin: g('fin'), rem: g('rem'), actif: $('#sf_actif').checked };
        if (isNew) { L.push({ id: window.uuid(), ...o }); C.log('Sous-traitant créé', nom); } else { Object.assign(s, o); C.log('Sous-traitant modifié', nom); }
        $('#modal').innerHTML = ''; C.toast('Enregistré'); C.refresh(); } };
  }

  /* attribution en lot */
  function eqs(s) {
    const E = C.EQ().filter(e => e.statut !== 'Démonté'), bats = [...new Set(E.map(e => e.bat).filter(Boolean))].sort(), cats = [...new Set(E.map(e => e.cat).filter(Boolean))].sort();
    const sel = new Set(E.filter(e => e.stid === s.id).map(e => e.id));
    const vis = () => E.filter(e => (!st.bat || e.bat === st.bat) && (!st.cat || e.cat === st.cat) && (!st.q || (C.eqCode(e) + ' ' + e.nom + ' ' + (e.local || '')).toLowerCase().includes(st.q.toLowerCase())));
    const draw = () => { const V = vis();
      $('#stl').innerHTML = `<p class="mut">${V.length} équipement(s) affiché(s) · ${sel.size} coché(s) au total</p>` + V.slice(0, 400).map(e => { const o = e.stid && e.stid !== s.id ? byId(e.stid) : null; return `<label class="row" style="gap:8px;min-height:36px;border-bottom:1px solid var(--line)"><input type="checkbox" data-se="${e.id}" ${sel.has(e.id) ? 'checked' : ''} style="width:20px;height:20px"><span><b>${esc(C.eqCode(e))}</b> ${esc(e.nom)} <span class="mut">· ${esc(e.bat || '')} ${esc(e.local || '')} · ${esc(e.cat || '')}</span>${o ? ` <span class="tag s-att">actuellement : ${esc(o.nom)}</span>` : ''}</span></label>`; }).join('') + (V.length > 400 ? '<p class="mut">Affinez les filtres pour voir les autres.</p>' : ''); };
    $('#modal').innerHTML = `<div class="modal"><div class="sheet" role="dialog" aria-modal="true" style="max-width:760px"><h2>Équipements entretenus par ${esc(s.nom)}</h2>
      <div class="row" style="flex-wrap:wrap;gap:6px"><select id="stb"><option value="">Tous les bâtiments</option>${bats.map(b => `<option ${b === st.bat ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select><select id="stc"><option value="">Toutes les techniques</option>${cats.map(c => `<option ${c === st.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select><input id="stq" placeholder="Rechercher…" value="${esc(st.q)}" style="max-width:200px"></div>
      <div class="row" style="margin:8px 0;gap:6px"><button class="btn sec s" data-sall>Cocher tout l'affichage</button><button class="btn sec s" data-snone>Décocher tout l'affichage</button></div>
      <div id="stl" style="max-height:52vh;overflow:auto"></div>
      <div class="row" style="margin-top:14px"><button class="btn sec" data-sx>Annuler</button><span class="sp"></span><button class="btn" data-sok>Enregistrer</button></div></div></div>`;
    draw();
    $('#stb').onchange = ev => { st.bat = ev.target.value; draw(); }; $('#stc').onchange = ev => { st.cat = ev.target.value; draw(); }; $('#stq').oninput = ev => { st.q = ev.target.value; draw(); };
    $('#modal').onchange = ev => { const c = ev.target.closest('[data-se]'); if (!c) return; const id = E.find(e => String(e.id) === c.dataset.se)?.id; if (c.checked) sel.add(id); else sel.delete(id); draw(); };
    $('#modal').onclick = ev => { const b = ev.target.closest('button'); if (!b) return;
      if ('sx' in b.dataset) { $('#modal').innerHTML = ''; return; }
      if ('sall' in b.dataset) { vis().forEach(e => sel.add(e.id)); draw(); return; }
      if ('snone' in b.dataset) { vis().forEach(e => sel.delete(e.id)); draw(); return; }
      if ('sok' in b.dataset) { let a = 0, r = 0;
        E.forEach(e => { if (sel.has(e.id) && e.stid !== s.id) { e.stid = s.id; e.st = true; a++; } else if (!sel.has(e.id) && e.stid === s.id) { e.stid = null; e.st = false; r++; } });
        C.log('Sous-traitance', `${s.nom} : +${a} / −${r} équipement(s)`); $('#modal').innerHTML = ''; C.toast(`${s.nom} : ${a} ajouté(s), ${r} retiré(s)`); C.refresh(); } };
  }

  document.addEventListener('click', ev => { const b = ev.target.closest('[data-sta]'); if (!b || b.closest('#modal')) return;
    const s = byId(b.dataset.id); if (b.dataset.sta === 'new') form(null); else if (b.dataset.sta === 'edit' && s) form(s); else if (b.dataset.sta === 'eqs' && s) eqs(s); });

  return { init, all: () => L, _dump: () => L, byId, label, short, options, render, alerts };
})();
