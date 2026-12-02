/* Mini GMAO · planning annuel « équipements × semaines » (étape B2.8)
   Lignes : équipements groupés par bâtiment ou par technique. Colonnes : semaines ISO de l'année.
   Cases : P = préventif prévu (mauve, rouge si en retard), C = préventif réalisé (vert, orange si réalisé en retard).
   Chefs et responsables : clic sur une case vide = planifier ; glisser un P = le déplacer ; clic sur P = changer la date. */
window.GRID = (() => {
  let C, $, esc;
  const st = { y: null, by: 'bat', team: '', site: '', bat: '', cat: '', tech: '', par: '', etat: '', q: '', all: false, closed: {} };
  const bk = e => (e.site ? e.site + ' › ' : '') + (e.bat || 'Sans bâtiment');
  function init(ctx) { C = ctx; ({ $, esc } = ctx); if (!st.y) st.y = C.TODAY.getFullYear(); }

  /* semaine ISO et année ISO d'une date « AAAA-MM-JJ » */
  function wk(s) { const d = new Date(s + 'T12:00'); const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const n = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - n); const y = t.getUTCFullYear(); return [y, Math.ceil(((t - Date.UTC(y, 0, 1)) / 864e5 + 1) / 7)]; }
  const nWeeks = y => wk(`${y}-12-28`)[1];
  function monday(y, w) { const j4 = new Date(Date.UTC(y, 0, 4)); const m = new Date(j4); m.setUTCDate(j4.getUTCDate() - ((j4.getUTCDay() || 7) - 1) + (w - 1) * 7); return m.toISOString().slice(0, 10); }
  const add = (s, n) => { const d = new Date(s + 'T12:00'); d.setDate(d.getDate() + n); return C.iso(d); };
  const dow = s => (new Date(s + 'T12:00').getDay() + 6) % 7;
  const ann = i => i.etat?.[0] === 'Annulée';
  const prevOf = () => { const M = {}; C.INT().forEach(i => { if (i.type === 'Préventif' && i.eq && !ann(i)) (M[i.eq.id] = M[i.eq.id] || []).push(i); }); return M; };

  function rows() {
    const T = C.iso(C.TODAY), tol = +C.SET().tol || 7, M = prevOf(), y = st.y;
    return C.EQ().filter(e => e.statut !== 'Démonté').map(e => {
      const L = M[e.id] || [], cells = {};
      const put = (w, o) => { (cells[w] = cells[w] || []).push(o); };
      L.forEach(i => {
        if (i.real) { const [yy, w] = wk(i.real); if (yy === y) put(w, { i, k: 'C', late: !!(i.plan && i.real > add(i.plan, tol)) }); }
        else if (i.plan && !C.isClosed(i)) { const [yy, w] = wk(i.plan); if (yy === y) put(w, { i, k: 'P', late: i.plan < T }); }
      });
      const open = L.filter(i => !i.real && !C.isClosed(i)), late = open.some(i => i.plan && i.plan < T), toPlan = open.some(i => !i.plan), planned = open.some(i => i.plan && i.plan >= T);
      const doneY = L.filter(i => i.real && wk(i.real)[0] === y), doneLate = doneY.some(i => i.plan && i.real > add(i.plan, tol));
      const etat = late ? 'En retard' : toPlan ? 'À planifier' : planned ? 'Planifié' : doneY.length ? (doneLate ? 'Réalisé en retard' : 'Réalisé') : L.length ? '—' : 'Sans préventif';
      const nx = open.filter(i => i.plan).sort((a, b) => a.plan < b.plan ? -1 : 1)[0] || L.filter(i => i.real).sort((a, b) => a.real > b.real ? -1 : 1)[0];
      const techs = nx ? [nx.t1, nx.t2].filter(Boolean) : [];
      return { e, L, cells, etat, techs };
    });
  }
  const CLS = { 'En retard': 's-retard', 'À planifier': 's-plan', 'Planifié': 's-afaire', 'Réalisé': 's-real', 'Réalisé en retard': 's-realr' };

  function render() {
    const y = st.y, W = nWeeks(y), [cy, cw] = wk(C.iso(C.TODAY)), can = C.canPlan();
    const all = rows(), STL = C.STM.all();
    const sites = [...new Set(all.map(r => r.e.site).filter(Boolean))].sort(), bats = [...new Set(all.filter(r => !st.site || r.e.site === st.site).map(r => bk(r.e)))].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true })), cats = [...new Set(all.map(r => r.e.cat).filter(Boolean))].sort(), techs = C.TECHS();
    const TM = st.team && window.TEAMS ? TEAMS.byId(st.team) : null;
    const R = all.filter(r => (st.all || r.L.length) && (!TM || TEAMS.hasEq(TM, r.e)) && (!st.site || r.e.site === st.site) && (!st.bat || bk(r.e) === st.bat) && (!st.cat || r.e.cat === st.cat) && (!st.tech || r.techs.includes(st.tech))
      && (!st.par || (st.par === 'chu' ? !(r.e.stid || r.e.st) : st.par === 'st' ? !!(r.e.stid || r.e.st) : r.e.stid === st.par))
      && (!st.etat || (st.etat === 'Réalisé' ? r.etat.startsWith('Réalisé') : r.etat === st.etat))
      && (!st.q || (C.eqCode(r.e) + ' ' + r.e.nom + ' ' + (r.e.local || '')).toLowerCase().includes(st.q.toLowerCase())));
    const key = r => st.by === 'bat' ? bk(r.e) : (r.e.cat || 'Sans technique');
    const G = {}; R.forEach(r => (G[key(r)] = G[key(r)] || []).push(r));
    const keys = Object.keys(G).sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
    keys.forEach(k => G[k].sort((a, b) => (st.by === 'bat' ? (String(a.e.etage ?? '').localeCompare(String(b.e.etage ?? ''), 'fr', { numeric: true }) || String(a.e.local || '').localeCompare(String(b.e.local || ''), 'fr', { numeric: true })) : 0) || a.e.nom.localeCompare(b.e.nom, 'fr', { numeric: true })));
    const nAct = ['team', 'site', 'bat', 'cat', 'tech', 'par', 'etat', 'q'].filter(k => st[k]).length + (st.all ? 1 : 0);
    const cnt = {}; R.forEach(r => cnt[r.etat] = (cnt[r.etat] || 0) + 1);
    const wcols = [...Array(W)].map((_, k) => k + 1);
    const cell = (r, w) => { const A = r.cells[w], cur = y === cy && w === cw ? ' gcur' : '';
      if (!A) return `<td class="gc${cur}" data-ge="${r.e.id}" data-gw="${w}"></td>`;
      const o = A.find(x => x.k === 'P') || A[0], cl = o.k === 'C' ? (o.late ? 's-realr' : 's-real') : (o.late ? 's-retard' : 's-plan');
      return `<td class="gc ${cl}${cur}" data-ge="${r.e.id}" data-gw="${w}" data-gi="${esc(o.i.id)}" ${o.k === 'P' && can ? 'draggable="true"' : ''} title="${esc(C.intCode(o.i))} · ${o.k === 'P' ? 'prévu le ' + C.fr(o.i.plan) : 'réalisé le ' + C.fr(o.i.real)}${o.i.t1 ? ' · ' + esc(o.i.t1) : ''}">${o.k}${A.length > 1 ? '<sup>' + A.length + '</sup>' : ''}</td>`; };
    const sel = (id, v, opts, all) => `<select data-gf="${id}" style="max-width:190px"><option value="">${all}</option>${opts.map(o => { const [k, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(k)}" ${String(v) === String(k) ? 'selected' : ''}>${esc(l)}</option>`; }).join('')}</select>`;
    return `<div class="card" style="padding:10px 12px">
      <div class="row" style="flex-wrap:wrap;gap:6px;align-items:center"><button class="btn sec s" data-gy="-1">◀</button><b style="font-size:18px">${y}</b><button class="btn sec s" data-gy="1">▶</button>
        <span class="mut" style="margin-left:8px">Grouper par</span>${[['bat', 'Bâtiment'], ['tech', 'Technique']].map(([k, l]) => `<button class="btn ${st.by === k ? '' : 'sec'} s" data-gby="${k}">${l}</button>`).join('')}
        <button class="btn sec s" data-gall="1">Tout déplier</button><button class="btn sec s" data-gall="0">Tout replier</button></div>
      <details class="gflt" ${st.fopen ?? innerWidth >= 700 ? 'open' : ''}><summary class="mut" style="cursor:pointer;margin-top:8px">Filtres${nAct ? ` (${nAct} actif${nAct > 1 ? 's' : ''})` : ''}</summary><div class="row" style="flex-wrap:wrap;gap:6px;margin-top:8px">${window.TEAMS && TEAMS.all().length ? sel('team', st.team, TEAMS.all().filter(t => t.actif).map(t => [t.id, t.nom]), 'Toutes les équipes') : ''}${sites.length > 1 ? sel('site', st.site, sites, 'Tous les sites') : ''}${sel('bat', st.bat, bats, 'Tous les bâtiments')}${sel('cat', st.cat, cats, 'Toutes les techniques')}${sel('tech', st.tech, window.PERS?.techPairs ? PERS.techPairs([st.tech]) : techs, 'Tous les techniciens')}
        ${sel('par', st.par, [['chu', 'Équipe CHU'], ['st', 'Tous les sous-traitants'], ...STL.map(s => [s.id, s.nom])], 'Entretien : tous')}${sel('etat', st.etat, ['En retard', 'À planifier', 'Planifié', 'Réalisé'], 'Tous les états')}
        <input data-gf="q" placeholder="Rechercher…" value="${esc(st.q)}" style="max-width:170px"><label class="row" style="gap:6px"><input type="checkbox" data-gf="all" ${st.all ? 'checked' : ''} style="width:18px;height:18px"> sans préventif aussi</label></div></details>
      <p class="mut" style="margin:8px 0 4px">${R.length} équipement(s) · ${['En retard', 'À planifier', 'Planifié', 'Réalisé', 'Réalisé en retard'].filter(k => cnt[k]).map(k => `<span class="tag ${CLS[k]}">${k} : ${cnt[k]}</span>`).join(' ')}</p>
      <p class="mut" style="font-size:12.5px;margin:0 0 6px">Légende : <span class="tag s-plan">P</span> prévu · <span class="tag s-retard">P</span> en retard · <span class="tag s-real">C</span> réalisé · <span class="tag s-realr">C</span> réalisé en retard (plus de ${+C.SET().tol || 7} j)${can ? ' · clic sur une case vide pour planifier, glisser un P pour le déplacer' : ''}</p>
      <div class="gwrap"><table class="gtab"><thead><tr><th class="g0">Équipement</th><th class="g1">Par</th>${wcols.map(w => `<th class="${y === cy && w === cw ? 'gcur' : ''}">${w}</th>`).join('')}</tr></thead><tbody>
      ${keys.map(k => { const open = st.closed[st.by + k] !== true; return `<tr class="gg"><td class="g0" colspan="2"><button class="lnk" data-gg="${esc(k)}">${open ? '▼' : '▶'} ${esc(k)} <span class="mut">(${G[k].length})</span></button></td><td colspan="${W}"></td></tr>` + (open ? G[k].map(r => `<tr><td class="g0" title="${esc(r.e.nom)}${r.techs.length ? ' · ' + esc(r.techs.join(' / ')) : ''}">${(r.e.stid || r.e.st) ? '<span class="tag s-att gst">ST</span>' : ''}<a data-eq="${r.e.id}" class="lnk">${esc(C.eqCode(r.e).replace('EQ-', ''))}</a> ${esc(r.e.nom)}</td><td class="g1">${(r.e.stid || r.e.st) ? `<span class="tag s-att" title="${esc(C.STM.label(r.e))}">${esc(C.STM.short(r.e)).slice(0, 10)}</span>` : '<span class="mut">CHU</span>'}</td>${wcols.map(w => cell(r, w)).join('')}</tr>`).join('') : ''); }).join('') || `<tr><td class="g0" colspan="2">Aucun équipement</td><td colspan="${W}"></td></tr>`}
      </tbody></table></div></div>`;
  }

  /* fenêtre : planifier / déplacer */
  function planForm(e, w, i) {
    const y = st.y, mon = monday(y, w), date = i && i.plan ? add(mon, dow(i.plan)) : mon, sub = e.stid || e.st;
    const pend = i || C.INT().find(x => x.type === 'Préventif' && x.eq === e && !x.real && !x.plan && !C.isClosed(x));
    const T = C.TECHS();
    $('#modal').innerHTML = `<div class="modal"><div class="sheet" role="dialog" aria-modal="true" style="max-width:480px"><h2>${i ? 'Déplacer' : 'Planifier'} · ${esc(C.eqCode(e))}</h2><p>${esc(e.nom)}<br><span class="mut">${esc(C.lieuPath(e) || '')} · entretien par ${esc(C.STM.label(e))}</span></p>
      ${pend ? `<p class="mut">${esc(C.intCode(pend))}${pend.plan ? ' · prévue le ' + C.fr(pend.plan) : ' · à planifier'}</p>` : '<p class="mut">Aucun préventif à planifier pour cet équipement : un nouveau préventif sera créé.</p>'}
      <div class="f2"><div class="field"><label for="gp_d">Date (semaine ${w})</label><input id="gp_d" type="date" value="${date}" min="${mon}" max="${add(mon, 6)}"></div>
      ${sub ? '' : `<div class="field"><label for="gp_t">Technicien</label><select id="gp_t"><option value="">—</option>${T.map(t => `<option ${t === (pend?.t1 || '') ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>`}</div>
      <div id="gpw"></div><div class="row" style="margin-top:14px"><button class="btn sec" data-gx>Annuler</button>${i ? `<button class="btn sec" data-gopen="${esc(i.id)}">Ouvrir l'intervention</button>` : ''}<span class="sp"></span><button class="btn" data-gok>${i ? 'Déplacer' : 'Planifier'}</button></div></div></div>`;
    $('#modal').onclick = ev => { const b = ev.target.closest('button'); if (!b) return;
      if ('gx' in b.dataset) { $('#modal').innerHTML = ''; return; }
      if (b.dataset.gopen) { $('#modal').innerHTML = ''; C.go('int', b.dataset.gopen); return; }
      if ('gok' in b.dataset) { const d = $('#gp_d').value; if (!d) { $('#gpw').innerHTML = '<div class="alert bad">Choisissez une date.</div>'; return; }
        const t = $('#gp_t') ? $('#gp_t').value || null : null;
        let x = pend; if (x) { x.plan = d; if (!sub && t !== null) x.t1 = t || x.t1; } else { x = C.addInt({ eq: e, type: 'Préventif', plan: d, t1: sub ? null : t, h: e.h || null }); }
        C.log(i ? 'Préventif déplacé' : 'Préventif planifié', `${C.intCode(x)} · ${C.eqCode(e)} · ${C.fr(d)}`);
        $('#modal').innerHTML = ''; C.toast(`${C.intCode(x)} ${i ? 'déplacée' : 'planifiée'} le ${C.fr(d)} (S${w})`); C.changed(); C.rerender(); } };
  }
  function bind(root) {
    root.onclick = ev => {
      const t = ev.target.closest('[data-gy],[data-gby],[data-gg],[data-gall],[data-ge]'); if (!t) return;
      if (t.dataset.gy) { st.y += +t.dataset.gy; return C.rerender(); }
      if (t.dataset.gby) { st.by = t.dataset.gby; return C.rerender(); }
      if (t.dataset.gall) { const R = rows(); const ks = new Set(R.map(r => st.by === 'bat' ? bk(r.e) : (r.e.cat || 'Sans technique'))); ks.forEach(k => st.closed[st.by + k] = t.dataset.gall === '0'); return C.rerender(); }
      if (t.dataset.gg !== undefined) { const k = st.by + t.dataset.gg; st.closed[k] = !(st.closed[k] === true); return C.rerender(); }
      const e = C.EQ().find(x => String(x.id) === t.dataset.ge); if (!e) return; const w = +t.dataset.gw;
      if (t.dataset.gi) { const i = C.INT().find(x => x.id === t.dataset.gi); if (!i) return; if (i.real || !C.canPlan()) return C.go('int', i.id); return planForm(e, w, i); }
      if (C.canPlan()) planForm(e, w, null);
    };
    root.addEventListener('toggle', ev => { if (ev.target.classList?.contains('gflt')) st.fopen = ev.target.open; }, true);
    root.onchange = ev => { const f = ev.target.closest('[data-gf]'); if (!f) return; const k = f.dataset.gf; st[k] = f.type === 'checkbox' ? f.checked : f.value; C.rerender(); };
    let qT; root.oninput = ev => { const f = ev.target.closest('[data-gf="q"]'); if (!f) return; clearTimeout(qT); qT = setTimeout(() => { st.q = f.value; C.rerender(); setTimeout(() => { const n = root.querySelector('[data-gf="q"]'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 0); }, 350); };
    /* glisser-déposer (ordinateur) */
    let drag = null;
    root.ondragstart = ev => { const td = ev.target.closest('td[data-gi][draggable]'); if (!td) return; drag = { i: td.dataset.gi, e: td.dataset.ge }; ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', drag.i); };
    root.ondragover = ev => { const td = ev.target.closest('td[data-gw]'); if (drag && td && td.dataset.ge === drag.e) { ev.preventDefault(); td.classList.add('gdrop'); } };
    root.ondragleave = ev => { const td = ev.target.closest('td[data-gw]'); if (td) td.classList.remove('gdrop'); };
    root.ondrop = ev => { const td = ev.target.closest('td[data-gw]'); if (!drag || !td || td.dataset.ge !== drag.e) return; ev.preventDefault();
      const i = C.INT().find(x => x.id === drag.i); drag = null; if (!i || !i.plan) return; const w = +td.dataset.gw, d = add(monday(st.y, w), dow(i.plan)); if (d === i.plan) return C.rerender();
      const old = i.plan; i.plan = d; C.log('Préventif déplacé', `${C.intCode(i)} · ${C.fr(old)} → ${C.fr(d)}`); C.toast(`${C.intCode(i)} déplacée au ${C.fr(d)} (S${w})`); C.changed(); C.rerender(); };
    root.ondragend = () => { drag = null; };
  }
  return { init, render, bind, wk, st };
})();
