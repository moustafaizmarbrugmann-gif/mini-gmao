/* Mini GMAO – ordres de travail (intervention mère + tâches filles réparties entre techniciens) */
window.OTM = (() => {
  let C, $, esc;
  const OTS = []; let seq = 0;
  const st = { type: 'Préventif', cat: '', bat: '', techs: [], cnt: {}, sel: null, titre: '', date: '', cren: 'P0', addTo: null };
  const init = ctx => { C = ctx; ({ $, esc } = ctx); if (ctx.ots) { OTS.length = 0; OTS.push(...ctx.ots); seq = OTS.length; } };
  const kids = o => C.INT().filter(i => i.ot === o.id);
  const hOf = i => +(String(i.h || C.PLN.planOf(i)?.duree || 0).replace(',', '.')) || 0;
  const fh = n => (Math.round(n * 100) / 100).toLocaleString('fr-BE') + ' h';
  const done = i => !!i.real || C.isClosed(i);
  const ed = () => C.lvl('plan.ot') >= 2;
  const lieu = i => i.eq ? C.lieuPath(i.eq) : (i.lieu || '');
  const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isNaN(n) ? 1e9 : n; };
  const cmpL = (a, b) => { const x = a.eq || {}, y = b.eq || {}; return String(x.bat || a.lieu || '').localeCompare(String(y.bat || b.lieu || ''), 'fr', { numeric: true }) || num(x.etage) - num(y.etage) || num(x.local) - num(y.local) || String(x.local || '').localeCompare(String(y.local || ''), 'fr', { numeric: true }) || (x.nom || '').localeCompare(y.nom || ''); };
  const byTech = L => { const m = {}; L.forEach(i => { const t = i.t1 || 'Non affecté'; (m[t] = m[t] || { n: 0, h: 0, ok: 0, aide: 0 }); m[t].n++; m[t].h += hOf(i); if (done(i)) m[t].ok++; if (i.t2) { (m[i.t2] = m[i.t2] || { n: 0, h: 0, ok: 0, aide: 0 }); m[i.t2].aide++; m[i.t2].h += hOf(i); } }); return m; };
  const bar = (a, b) => `<div style="height:8px;background:var(--line);border-radius:6px;overflow:hidden;margin-top:6px"><div style="height:100%;width:${b ? Math.round(a / b * 100) : 0}%;background:var(--ok)"></div></div>`;

  /* ---------- liste ---------- */
  function renderList() {
    $('#main').innerHTML = `<div class="row"><h1>Ordres de travail</h1><span class="sp"></span>${ed() ? '<button class="btn" data-oa="new">+ Nouvel ordre de travail</button>' : ''}</div>
    <p class="mut">Un ordre de travail regroupe plusieurs interventions (une par équipement) et les répartit entre plusieurs techniciens. Chaque tâche reste liée à son équipement, garde son historique et se réalise séparément.</p>
    <div class="list">${OTS.slice().reverse().map(o => { const L = kids(o), ok = L.filter(done).length, T = byTech(L);
      return `<button class="item" data-otopen="${o.id}" style="display:block;text-align:left"><div class="row"><b style="flex:1">${esc(o.titre)}</b><span class="tag ${ok === L.length && L.length ? 's-real' : 's-plan'}">${ok} / ${L.length} réalisées</span></div>
      <div class="mut">${esc(o.ref)} · ${o.date ? 'prévu le ' + C.fr(o.date) : 'sans date'} · ${Object.entries(T).filter(([, v]) => v.n).map(([t, v]) => esc(t) + ' ' + v.n).join(' · ')}</div>${bar(ok, L.length)}</button>`; }).join('') || '<div class="card"><p>Aucun ordre de travail.</p><p class="mut">Exemple : « Entretien VC bâtiment EB, semaine 49 » : 40 VC répartis entre 3 techniciens.</p></div>'}</div>`;
    $('#main').onclick = ev => { const b = ev.target.closest('[data-oa]'); if (b) wizard(null); };
  }

  /* ---------- détail ---------- */
  function renderOne(id) {
    const o = OTS.find(x => x.id === id); if (!o) return renderList();
    const L = kids(o).sort((a, b) => (a.t1 || '').localeCompare(b.t1 || '') || cmpL(a, b));
    const ok = L.filter(done).length, T = byTech(L), techs = C.TECHS(), E = ed();
    $('#main').innerHTML = `<button class="back" data-back>← Retour</button>
    <div class="row"><div style="flex:1"><h1 style="font-size:24px">${esc(o.titre)}</h1><div class="mut"><b>${esc(o.ref)}</b> · créé le ${C.fr(o.cree)} par ${esc(o.par)} · ${o.date ? 'prévu le ' + C.fr(o.date) : 'sans date'}</div></div><span class="tag ${ok === L.length && L.length ? 's-real' : 's-plan'}">${ok} / ${L.length} réalisées</span></div>${bar(ok, L.length)}
    <div class="row" style="margin-top:12px"><button class="btn sec" data-oa="pdf">📄 Fiches papier (${L.length})</button>${E ? `<button class="btn sec" data-oa="plan">Planifier toutes les tâches</button><button class="btn sec" data-oa="add">+ Ajouter des équipements</button><span class="sp"></span><button class="btn sec" data-oa="dis" style="color:var(--bad)">Dissoudre</button>` : ''}</div><div id="pdfmsg"></div>
    <div class="card"><h2>Répartition</h2><table class="otb"><thead><tr><th>Technicien</th><th>Tâches</th><th>Comme aide</th><th>Réalisées</th><th>Heures prévues</th></tr></thead><tbody>${Object.entries(T).map(([t, v]) => `<tr><td><span class="dot" style="background:${C.COL[t] || '#ccc'}"></span> ${esc(t)}</td><td>${v.n}</td><td>${v.aide || '—'}</td><td>${v.ok} / ${v.n}</td><td>${fh(v.h)}</td></tr>`).join('')}</tbody></table>
    <div class="formula" style="margin-top:10px">Heures d'un technicien = Σ durées des tâches où il est principal ou aide${(() => { const [t, v] = Object.entries(T)[0] || []; if (!t) return ''; const hs = L.filter(i => i.t1 === t || i.t2 === t).map(hOf); const same = hs.every(x => x === hs[0]); return `<br>ex. ${esc(t)} : ${same && hs.length > 3 ? `${hs.length} × ${fh(hs[0])}` : hs.slice(0, 8).map(fh).join(' + ') + (hs.length > 8 ? ' + …' : '')} = <b>${fh(v.h)}</b>`; })()}<br>Total de l'ordre = ${fh(L.reduce((s, i) => s + hOf(i), 0))}</div></div>
    <div class="card"><h2>Tâches</h2><div class="otl">${L.map(i => { const [s, c] = C.stOf(i); return `<div class="otr"><button class="tl" data-int="${esc(i.id)}"><b>${esc(C.titleOf(i))}</b><div class="mut">${esc(C.intCode(i))} · ${esc(lieu(i))}${i.plan ? ' · ' + C.fr(i.plan) : ''} · ${fh(hOf(i))}</div></button><span class="tag ${c}">${esc(s)}</span>
      ${E && !done(i) ? `<select data-reas="${esc(i.id)}" aria-label="Technicien">${['', ...techs].map(t => `<option value="${esc(t)}" ${t === (i.t1 || '') ? 'selected' : ''}>${t ? esc(t) : 'Non affecté'}</option>`).join('')}</select><select data-aide="${esc(i.id)}" aria-label="Aide">${['', ...techs].map(t => `<option value="${esc(t)}" ${t === (i.t2 || '') ? 'selected' : ''}>${t ? 'aide : ' + esc(t) : 'sans aide'}</option>`).join('')}</select><button class="btn sec s" data-orm="${esc(i.id)}" aria-label="Retirer de l'ordre" title="Retirer de l'ordre">×</button>` : `<span class="mut">${esc([i.t1, i.t2].filter(Boolean).join(' + ') || '—')}</span>`}</div>`; }).join('')}</div></div>`;
    const M = $('#main');
    M.onchange = ev => { const t = ev.target, i = C.INT().find(x => x.id === (t.dataset.reas || t.dataset.aide)); if (!i || !E) return;
      if (t.dataset.reas !== undefined) { const old = i.t1; i.t1 = t.value || null; C.log('Tâche réaffectée', `${C.intCode(i)} · ${old || '—'} → ${i.t1 || '—'} (${o.ref})`); C.toast('Réaffectée à ' + (i.t1 || 'personne') + ' · les autres tâches ne changent pas'); }
      else { i.t2 = t.value || null; C.log('Aide', `${C.intCode(i)} · ${i.t2 || 'aucune'}`); }
      renderOne(id); };
    M.onclick = ev => { const b = ev.target.closest('[data-oa],[data-orm]'); if (!b) return; const a = b.dataset.oa;
      if (a === 'pdf') return C.PLN.pdfMany(L, `Fiches_${o.ref}`);
      if (!E) return C.toast('Réservé à la planification');
      if (b.dataset.orm) { const i = C.INT().find(x => x.id === b.dataset.orm); i.ot = null; C.log('Tâche retirée', C.intCode(i) + ' de ' + o.ref); return renderOne(id); }
      if (a === 'add') return wizard(o);
      if (a === 'plan') return planAll(o);
      if (a === 'dis') { $('#modal').innerHTML = `<div class="modal"><div class="sheet"><h2>Dissoudre ${esc(o.ref)} ?</h2><p>Les ${L.length} interventions restent, avec leur technicien et leur date ; seul le regroupement disparaît.</p><div class="row" style="margin-top:14px"><button class="btn sec" data-x>Annuler</button><span class="sp"></span><button class="btn r" data-y>Dissoudre</button></div></div></div>`;
        $('#modal').onclick = e2 => { const b2 = e2.target.closest('button'); if (!b2) return; $('#modal').innerHTML = ''; if ('y' in b2.dataset) { L.forEach(i => { i.ot = null; }); OTS.splice(OTS.indexOf(o), 1); C.log('Ordre de travail dissous', o.ref); C.go('ot', null, false); } }; }
    };
  }

  function planAll(o) {
    const L = kids(o).filter(i => !done(i));
    $('#modal').innerHTML = `<div class="modal"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="pat"><h2 id="pat">Planifier ${L.length} tâche${L.length > 1 ? 's' : ''}</h2><div class="f2"><div class="field"><label for="pa_d">Date</label><input id="pa_d" type="date" value="${o.date || C.iso(C.TODAY)}"></div><div class="field"><label for="pa_c">Créneau</label><select id="pa_c">${Object.entries(C.CREN).map(([k, v]) => `<option value="${k}" ${k === (o.cren || 'P0') ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></div></div>
      <p class="mut">Chaque tâche garde son technicien. Les tâches de chacun s'enchaînent à partir du début du créneau, dans l'ordre des locaux : heure de début = début du créneau + Σ durées des tâches précédentes. Pour étaler sur plusieurs jours, glissez-les ensuite dans le planning.</p><div class="row" style="margin-top:14px"><button class="btn sec" data-x>Annuler</button><span class="sp"></span><button class="btn" data-y>Planifier</button></div></div></div>`;
    $('#modal').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; if ('y' in b.dataset) { const d = $('#pa_d').value, c = $('#pa_c').value; const S0 = { P1: 360, P0: 480, P2: 990 }, cur = {}, hh = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
        L.slice().sort(cmpL).forEach(i => { i.plan = d; i.cren = c; const t = i.t1 || '—'; cur[t] = cur[t] ?? S0[c] ?? 480; i.cin = hh(cur[t]); cur[t] += Math.round((hOf(i) || 1) * 60); }); o.date = d; o.cren = c; C.log('Ordre de travail planifié', `${o.ref} · ${L.length} tâches le ${C.fr(d)}`); C.toast(`${L.length} tâches planifiées le ${C.fr(d)}`); } $('#modal').innerHTML = ''; renderOne(o.id); };
  }

  /* ---------- assistant de création / ajout ---------- */
  function split(N, techs) { const k = techs.length; if (!k) return {}; const q = Math.floor(N / k), r = N % k; const m = {}; techs.forEach((t, j) => m[t] = q + (j < r ? 1 : 0)); return m; }
  function wizard(o) {
    st.addTo = o; st.sel = null; st.techs = []; st.cnt = {};
    if (o) { const L = kids(o); st.type = L[0]?.type || 'Préventif'; }
    draw();
  }
  function cands() {
    return C.INT().filter(i => !i.hist && !done(i) && !i.ot && i.type === st.type && (!st.cat || i.eq?.cat === st.cat) && (!st.bat || (i.eq?.bat || '') === st.bat) && (st.type !== 'Préventif' || i.eq?.statut !== 'Démonté'))
      .sort(cmpL);
  }
  function draw() {
    const all = cands(); if (!st.sel) st.sel = new Set(all.map(i => i.id));
    const S = all.filter(i => st.sel.has(i.id)), N = S.length, techs = C.TECHS();
    const cats = [...new Set(C.EQ().map(e => e.cat).filter(Boolean))].sort(), bats = [...new Set(C.EQ().map(e => e.bat).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
    st.techs = st.techs.filter(t => techs.includes(t));
    const sum = st.techs.reduce((s, t) => s + (+st.cnt[t] || 0), 0);
    const k = st.techs.length, q = k ? Math.floor(N / k) : 0, r = k ? N % k : 0;
    if (!st.titre || st.autoT) { st.autoT = true; st.titre = `${st.type === 'Préventif' ? 'Entretien' : 'Dépannages'} ${st.cat || ''}${st.bat ? ' bât. ' + st.bat : ''} · S${C.isoWeek(st.date ? new Date(st.date) : C.TODAY)}`.replace(/\s+/g, ' '); }
    let start = 0; const share = {}; st.techs.forEach(t => { const n = +st.cnt[t] || 0; share[t] = S.slice(start, start + n); start += n; });
    $('#modal').innerHTML = `<div class="modal"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="wzt" style="max-width:760px"><h2 id="wzt">${st.addTo ? 'Ajouter à ' + esc(st.addTo.ref) : 'Nouvel ordre de travail'}</h2>
      <h3>1. Choisir les interventions</h3><div class="f2"><div class="field"><label for="wz_t">Type</label><select id="wz_t" ${st.addTo ? 'disabled' : ''}>${['Préventif', 'Correctif'].map(t => `<option ${t === st.type ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="field"><label for="wz_c">Catégorie</label><select id="wz_c"><option value="">Toutes</option>${cats.map(c => `<option ${c === st.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
      <div class="field"><label for="wz_b">Bâtiment</label><select id="wz_b"><option value="">Tous</option>${bats.map(c => `<option ${c === st.bat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div></div>
      <div class="row" style="margin:8px 0"><b>${N} / ${all.length} sélectionnée${N > 1 ? 's' : ''}</b><span class="mut">ouvertes, hors autre ordre de travail</span><span class="sp"></span><button class="btn sec s" data-wa="all">Tout</button><button class="btn sec s" data-wa="none">Aucune</button></div>
      <div class="wzl">${all.slice(0, 400).map(i => `<label class="wzi"><input type="checkbox" data-wi="${esc(i.id)}" ${st.sel.has(i.id) ? 'checked' : ''}><span><b>${esc(C.titleOf(i))}</b> <span class="mut">${esc(C.intCode(i))} · ${esc(lieu(i))}${i.t1 ? ' · ' + esc(i.t1) : ''}</span></span></label>`).join('') || '<p class="mut">Aucune intervention ouverte pour ces filtres.</p>'}${all.length > 400 ? `<p class="mut">… ${all.length - 400} autres (affinez les filtres)</p>` : ''}</div>
      <h3>2. Répartir entre techniciens</h3><div class="tchips">${techs.map(t => `<button class="tchip ${st.techs.includes(t) ? 'on' : ''}" data-wt="${esc(t)}"><span class="dot" style="background:${C.COL[t] || '#ccc'}"></span>${esc(t)}</button>`).join('')}</div>
      ${k ? `<div class="f2" style="margin-top:10px">${st.techs.map(t => `<div class="field"><label for="wc_${esc(t)}">${esc(t)} · ${fh(share[t].reduce((s, i) => s + hOf(i), 0))}</label><input id="wc_${esc(t)}" data-wc="${esc(t)}" type="number" min="0" value="${+st.cnt[t] || 0}"></div>`).join('')}</div>
        <div class="formula" style="margin-top:8px">Répartition équitable : N = k × q + r → les r premiers ont q + 1 tâches<br>${N} = ${k} × ${q} + ${r} → ${st.techs.map((t, j) => esc(t) + ' ' + (q + (j < r ? 1 : 0))).join(', ')}<br>Les tâches sont données dans l'ordre des locaux : chacun travaille dans une même zone.
        ${sum !== N ? `<br><b style="color:var(--bad)">Total saisi ${sum} ≠ ${N} sélectionnées</b>` : ''}</div><button class="btn sec s" data-wa="eq" style="margin-top:8px">Répartir équitablement</button>` : '<p class="mut">Sélectionnez un ou plusieurs techniciens (on peut aussi laisser les tâches non affectées).</p>'}
      ${st.addTo ? '' : `<h3>3. Ordre de travail</h3><div class="f2"><div class="field" style="grid-column:1/-1"><label for="wz_n">Titre</label><input id="wz_n" value="${esc(st.titre)}"></div><div class="field"><label for="wz_d">Date prévue (facultatif)</label><input id="wz_d" type="date" value="${esc(st.date)}"></div><div class="field"><label for="wz_r">Créneau</label><select id="wz_r">${Object.entries(C.CREN).map(([k2, v]) => `<option value="${k2}" ${k2 === st.cren ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></div></div>`}
      <div class="row" style="margin-top:14px"><button class="btn sec" data-wx>Annuler</button><span class="sp"></span><button class="btn" data-wy ${N && (!k || sum === N) ? '' : 'disabled'}>${st.addTo ? 'Ajouter' : 'Créer'} ${N} tâche${N > 1 ? 's' : ''}</button></div></div></div>`;
    const Mo = $('#modal');
    Mo.onchange = ev => { const t = ev.target;
      if (t.id === 'wz_t') { st.type = t.value; st.sel = null; } else if (t.id === 'wz_c') { st.cat = t.value; st.sel = null; } else if (t.id === 'wz_b') { st.bat = t.value; st.sel = null; }
      else if (t.dataset.wi) { t.checked ? st.sel.add(t.dataset.wi) : st.sel.delete(t.dataset.wi); }
      else if (t.dataset.wc) { st.cnt[t.dataset.wc] = Math.max(0, +t.value || 0); }
      else if (t.id === 'wz_n') { st.titre = t.value; st.autoT = false; return; } else if (t.id === 'wz_d') st.date = t.value; else if (t.id === 'wz_r') { st.cren = t.value; return; }
      if (['wz_t', 'wz_c', 'wz_b'].includes(t.id) || t.dataset.wi) { st.cnt = split(cands().filter(i => (st.sel || new Set(cands().map(x => x.id))).has(i.id)).length, st.techs); }
      const y = Mo.querySelector('.wzl')?.scrollTop; draw(); if (y) Mo.querySelector('.wzl').scrollTop = y;
    };
    Mo.onclick = ev => { const b = ev.target.closest('button'); if (!b) return;
      if ('wx' in b.dataset) { $('#modal').innerHTML = ''; return; }
      if (b.dataset.wt) { const t = b.dataset.wt; st.techs = st.techs.includes(t) ? st.techs.filter(x => x !== t) : [...st.techs, t]; st.cnt = split(N, st.techs); return draw(); }
      if (b.dataset.wa === 'all') { st.sel = new Set(all.map(i => i.id)); st.cnt = split(all.length, st.techs); return draw(); }
      if (b.dataset.wa === 'none') { st.sel = new Set(); st.cnt = split(0, st.techs); return draw(); }
      if (b.dataset.wa === 'eq') { st.cnt = split(N, st.techs); return draw(); }
      if ('wy' in b.dataset) {
        let o = st.addTo;
        if (!o) { seq++; o = { id: (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); })), _new: true, ref: `OT-${C.TODAY.getFullYear()}-${String(seq).padStart(5, '0')}`, titre: st.titre.trim() || 'Ordre de travail', date: st.date || null, cren: st.cren, cree: C.iso(C.TODAY), par: C.me() }; OTS.push(o); }
        S.forEach(i => { i.ot = o.id; if (o.date && !i.real) { i.plan = o.date; i.cren = o.cren; } });
        st.techs.forEach(t => share[t].forEach(i => { i.t1 = t; }));
        C.log(st.addTo ? 'Tâches ajoutées à l\'ordre' : 'Ordre de travail créé', `${o.ref} · ${N} tâches${k ? ' · ' + st.techs.map(t => t + ' ' + share[t].length).join(', ') : ''}`);
        $('#modal').innerHTML = ''; st.titre = ''; st.date = ''; C.toast(`${o.ref} : ${N} tâches`); C.go('ot', o.id, !st.addTo);
      }
    };
  }
  function banner(i) {
    const o = OTS.find(x => x.id === i.ot); if (!o) return '';
    const L = kids(o); return `<div class="alert" style="margin-top:10px">Tâche de l'ordre de travail <button class="lnk" data-otopen="${o.id}"><b>${esc(o.ref)}</b> · ${esc(o.titre)}</button> · ${L.filter(done).length} / ${L.length} réalisées</div>`;
  }
  return { _dump: () => OTS, init, renderList, renderOne, banner, refOf: i => OTS.find(x => x.id === i.ot)?.ref || '' };
})();
