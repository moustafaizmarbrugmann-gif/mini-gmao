/* Mini GMAO · B3.22 · Prestations : horaires et absences par personne et par jour, jours fériés et de fermeture.
   Utilisé par Planning › Équipe (grille jours × techniciens), par les rondes (qui est de service) et par la charge (heures disponibles).
   Données : tables horaires, prestations, jours_fermes (script SQL 19). Sans le script, la grille s'affiche mais l'encodage est bloqué. */
window.PRS = (() => {
  let C, D = { ready: false, codes: [], rows: [], fermes: [] }, IDX = new Map(), GRAVE = new Map();
  const st = { sel: new Set(), plage: false, anchor: null, span: 'semaine' };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const K = (pid, d) => pid + '|' + d;
  const reindex = () => { IDX = new Map(D.rows.map(r => [K(r.pid, r.d), r])); };
  function init(ctx, data) { C = ctx; if (data) { D = { ready: !!data.ready, codes: data.codes || [], rows: data.rows || [], fermes: data.fermes || [] }; } D.codes.sort((a, b) => (a.ordre || 0) - (b.ordre || 0)); reindex(); }
  const code = c => D.codes.find(x => x.code === c) || null;
  const codes = (all) => D.codes.filter(c => all || c.actif !== false);
  const pers = () => (C.PERS() || []);
  const pidOf = name => { const p = pers().find(x => x.aff === name); return p ? p.id : null; };
  const nameOf = pid => { const p = pers().find(x => x.id === pid); return p ? p.aff : ''; };
  const rowOf = (name, d) => { const id = pidOf(name); return id ? IDX.get(K(id, d)) || null : null; };
  const codeOf = (name, d) => { const r = rowOf(name, d); return r ? code(r.code) : null; };
  /* heures disponibles d'une personne un jour donné : celles de son horaire ; 0 si absente ; null si rien d'encodé */
  const hoursOf = (name, d) => { const c = codeOf(name, d); return c ? (c.pres === false ? 0 : +c.h || 0) : null; };
  const onDuty = (cod, d) => { if (!cod) return []; const L = String(cod).split(',').map(s => s.trim()); return D.rows.filter(r => r.d === d && L.includes(r.code)).map(r => nameOf(r.pid)).filter(Boolean).sort((a, b) => a.localeCompare(b, 'fr')); };

  /* ---------- jours fériés belges (calculés) + jours de fermeture encodés ---------- */
  function easter(y) { const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1; return new Date(y, mo - 1, da); }
  const iso = d => { const x = new Date(d); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  const add = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const HOL = {};
  function holidays(y) {
    if (!HOL[y]) { const e = easter(y); HOL[y] = { [`${y}-01-01`]: 'Nouvel An', [iso(add(e, 1))]: 'Lundi de Pâques', [`${y}-05-01`]: 'Fête du Travail', [iso(add(e, 39))]: 'Ascension', [iso(add(e, 50))]: 'Lundi de Pentecôte', [`${y}-07-21`]: 'Fête nationale', [`${y}-08-15`]: 'Assomption', [`${y}-11-01`]: 'Toussaint', [`${y}-11-11`]: 'Armistice', [`${y}-12-25`]: 'Noël' }; }
    return HOL[y];
  }
  const ferie = d => { const f = D.fermes.find(x => x.d === d); return f ? f.lib : holidays(+d.slice(0, 4))[d] || null; };

  /* ---------- encodage ---------- */
  function set(cells, cod, note) { /* cells : [{tech, day}] ; cod : code, '' pour effacer, undefined pour ne changer que la note */
    let n = 0;
    cells.forEach(({ tech, day }) => { const pid = pidOf(tech); if (!pid) return; const k = K(pid, day); let r = IDX.get(k);
      if (cod === '') { if (r) { D.rows.splice(D.rows.indexOf(r), 1); IDX.delete(k); GRAVE.set(k, r.id); n++; } return; }
      if (!r) { if (cod === undefined) return; r = { id: GRAVE.get(k) || (crypto.randomUUID ? crypto.randomUUID() : 'p' + Date.now() + Math.random()), pid, d: day, code: cod, note: '' }; GRAVE.delete(k); D.rows.push(r); IDX.set(k, r); }
      else if (cod !== undefined) r.code = cod;
      if (note !== undefined) r.note = note; n++; });
    return n;
  }

  /* ---------- grille jours × techniciens ---------- */
  const sev = c => c && c.type === 'absence';
  const shortDay = d => new Date(d + 'T00:00').toLocaleDateString('fr-BE', { weekday: 'short', day: '2-digit', month: '2-digit' });
  function grid(days, techs, P) { /* P : { on(tech,d), canPlan, canEdit, st, rondes(d) → [{k,court,horaire}], sousTraitance(d) → [i] } */
    const today = C.iso(C.TODAY), sel = st.sel;
    const head = `<tr><th class="prs-d">Jour</th>${techs.map(t => `<th class="prs-t" data-prs-col="${esc(t)}" title="Sélectionner toute la colonne"><span class="sw" style="background:${C.COL[t] || '#ddd'}"></span>${esc(t)}</th>`).join('')}<th class="prs-st">Sous-traitance</th></tr>`;
    const rows = days.map(d => {
      const fer = ferie(d), dow = new Date(d + 'T00:00').getDay(), we = dow === 0 || dow === 6;
      const R = P.rondes ? P.rondes(d) : [];
      const warn = codes().filter(c => c.min != null && c.min !== '' && +c.min > 0 && (c.type === 'horaire') && !we && !fer).map(c => ({ c, n: techs.length ? pers().filter(p => IDX.get(K(p.id, d))?.code === c.code).length : 0 })).filter(x => x.n < +x.c.min);
      const any = D.rows.some(r => r.d === d), R0 = any ? R.filter(r => !onDuty(r.horaire, d).length) : [];
      const cells = techs.map(t => {
        const r = rowOf(t, d), c = r ? code(r.code) : null, L = P.on(t, d), key = t + '|' + d;
        const tags = c ? R.filter(x => String(x.horaire).split(',').includes(c.code)) : [];
        const bg = c ? c.col : '';
        const conflict = sev(c) && L.length;
        return `<td class="pcell prs-c${sel.has(key) ? ' prs-sel' : ''}${sev(c) ? ' prs-abs' : ''}${d === today ? ' td' : ''}" data-day="${d}" data-tech="${esc(t)}" data-cell="1" style="${bg ? 'background:' + bg : ''}">
          ${c ? `<div class="prs-code" title="${esc(c.lib)}${c.deb ? ' ' + esc(c.deb) + '–' + esc(c.fin) : ''}"><b>${esc(c.code)}</b> ${esc(c.lib)}${c.deb ? ` <span>${esc(c.deb)}–${esc(c.fin)}</span>` : ''}</div>` : ''}
          ${r && r.note ? `<div class="prs-note" title="Note">✎ ${esc(r.note)}</div>` : ''}
          ${tags.map(x => `<span class="prs-r" title="Ronde prévue : ${esc(x.nom)}">◷ ${esc(x.court)}</span>`).join('')}
          ${L.slice(0, 3).map(i => `<div class="chip" data-pi="${esc(i.id)}" ${P.canPlan ? `data-drag="${esc(i.id)}"` : ''} style="background:${C.COL[t] || '#eee'}">${esc(i.cin || '')} ${esc(C.titleOf(i)).slice(0, 24)}</div>`).join('')}${L.length > 3 ? `<div class="mut" style="font-size:11px">+${L.length - 3} autre(s)</div>` : ''}
          ${conflict ? '<div class="prs-warn">⚠ intervention sur une absence</div>' : ''}</td>`;
      }).join('');
      const S = P.sousTraitance ? P.sousTraitance(d) : [];
      return `<tr class="${fer ? 'prs-fer' : we ? 'prs-we' : ''}"><th class="prs-d${d === today ? ' td' : ''}" data-prs-row="${d}" title="Sélectionner toute la ligne"><b>${esc(shortDay(d))}</b>${fer ? `<div class="prs-ferl">${esc(fer)}</div>` : ''}${warn.map(w => `<div class="prs-min">⚠ ${esc(w.c.lib)} ${w.n}/${w.c.min}</div>`).join('')}${R0.map(r => `<div class="prs-min" title="Personne n'est prévu sur l'horaire de cette ronde">⚠ ${esc(r.court)} : personne</div>`).join('')}</th>${cells}
        <td class="prs-st">${S.map(i => `<div class="chip" data-pi="${esc(i.id)}" style="background:#eef0f3">${esc(i.cin || '')} ${esc(C.titleOf(i)).slice(0, 26)}${i.t1 ? ' · ' + esc(i.t1) : ''}</div>`).join('') || ''}</td></tr>`;
    }).join('');
    /* compteurs de la période */
    const foot = `<tr class="prs-foot"><th class="prs-d">Période</th>${techs.map(t => { let h = 0, dispo = 0; const ab = {}; days.forEach(d => { const c = codeOf(t, d); if (!c) return; if (c.pres !== false) h += +c.h || 0; else ab[c.code] = (ab[c.code] || 0) + 1; });
      return `<td><b>${fmtH(h)}</b> prévues${Object.keys(ab).length ? `<div class="mut">${Object.entries(ab).map(([k, n]) => `${esc(k)} ${n} j`).join(' · ')}</div>` : ''}</td>`; }).join('')}<td></td></tr>`;
    return `<div class="scroll prs-wrap"><table class="prs-grid">${head}${rows}${foot}</table></div>`;
  }
  const fmtH = h => (Math.round(h * 100) / 100).toString().replace('.', ',') + ' h';

  /* barre d'outils de la sélection */
  function toolbar(P) {
    const n = st.sel.size, ed = P.canEdit && D.ready;
    if (!D.ready) return `<div class="alert w">Prestations pas encore installées : exécutez le script SQL <b>19_prestations.sql</b> dans Supabase pour pouvoir encoder les horaires et les absences.</div>`;
    return `<div class="prs-bar">
      <div class="row" style="gap:6px;flex-wrap:wrap;align-items:center"><b>${n ? `${n} case(s) sélectionnée(s)` : 'Touchez des cases pour les sélectionner'}</b>
        <button class="btn sec s ${st.plage ? 'on' : ''}" data-prs-plage aria-pressed="${st.plage}" title="Touchez une première case puis une dernière : tout le rectangle est sélectionné">▭ Plage</button>
        ${n ? '<button class="btn sec s" data-prs-clear>Désélectionner</button>' : ''}${n === 1 ? '<button class="btn sec s" data-prs-day>Ouvrir la journée</button>' : ''}</div>
      ${ed && n ? `<div class="prs-codes">${codes().map(c => `<button class="prs-cb${c.type === 'absence' ? ' abs' : ''}" data-prs-set="${esc(c.code)}" style="background:${esc(c.col)}" title="${esc(c.lib)}${c.deb ? ' ' + esc(c.deb) + '–' + esc(c.fin) : ''}"><b>${esc(c.code)}</b> ${esc(c.lib)}</button>`).join('')}<button class="prs-cb" data-prs-set="" style="background:#fff">✕ Effacer</button><button class="prs-cb" data-prs-note style="background:#fff">✎ Note</button></div>` : ''}
      ${ed ? '<div class="row" style="gap:6px;flex-wrap:wrap;margin-top:6px"><button class="btn sec s" data-prs-rot>↻ Rotation</button><button class="btn sec s" data-prs-codes>Codes horaires</button><button class="btn sec s" data-prs-fer>Jours de fermeture</button><button class="btn sec s" data-prs-xls>⬇ Export Excel</button></div>' : '<div class="row" style="margin-top:6px"><button class="btn sec s" data-prs-xls>⬇ Export Excel</button></div>'}
    </div>`;
  }

  /* ---------- événements (délégués sur la grille) ---------- */
  function cellsOf(keys) { return [...keys].map(k => { const i = k.lastIndexOf('|'); return { tech: k.slice(0, i), day: k.slice(i + 1) }; }); }
  function handle(ev, P, rer) {
    const t = ev.target;
    if (t.closest('[data-pi]')) return false; /* les interventions gardent leur comportement (sélection, double-tap, glisser) */
    const cell = t.closest('.prs-c'), colH = t.closest('[data-prs-col]'), rowH = t.closest('[data-prs-row]');
    if (cell) { const k = cell.dataset.tech + '|' + cell.dataset.day;
      if (st.plage && st.anchor) { const [ta, da] = [st.anchor.slice(0, st.anchor.lastIndexOf('|')), st.anchor.slice(st.anchor.lastIndexOf('|') + 1)], T = P.techs, Dy = P.days;
        const t0 = Math.min(T.indexOf(ta), T.indexOf(cell.dataset.tech)), t1 = Math.max(T.indexOf(ta), T.indexOf(cell.dataset.tech)), d0 = Math.min(Dy.indexOf(da), Dy.indexOf(cell.dataset.day)), d1 = Math.max(Dy.indexOf(da), Dy.indexOf(cell.dataset.day));
        for (let a = t0; a <= t1; a++) for (let b = d0; b <= d1; b++) st.sel.add(T[a] + '|' + Dy[b]); st.anchor = null; }
      else { if (st.sel.has(k)) st.sel.delete(k); else st.sel.add(k); st.anchor = k; }
      rer(); return true; }
    if (colH) { const tech = colH.dataset.prsCol, ks = P.days.map(d => tech + '|' + d), all = ks.every(k => st.sel.has(k)); ks.forEach(k => all ? st.sel.delete(k) : st.sel.add(k)); rer(); return true; }
    if (rowH) { const d = rowH.dataset.prsRow, ks = P.techs.map(x => x + '|' + d), all = ks.every(k => st.sel.has(k)); ks.forEach(k => all ? st.sel.delete(k) : st.sel.add(k)); rer(); return true; }
    const b = t.closest('[data-prs-plage],[data-prs-clear],[data-prs-day],[data-prs-set],[data-prs-note],[data-prs-rot],[data-prs-codes],[data-prs-fer],[data-prs-xls]'); if (!b) return false;
    if (b.dataset.prsPlage != null) { st.plage = !st.plage; st.anchor = null; rer(); return true; }
    if (b.dataset.prsClear != null) { st.sel.clear(); st.anchor = null; rer(); return true; }
    if (b.dataset.prsDay != null) { const [c] = cellsOf(st.sel); P.openDay(c.tech, c.day); return true; }
    if (b.dataset.prsSet != null) { if (!P.canEdit) return true; const L = cellsOf(st.sel), c = b.dataset.prsSet, n = set(L, c); const cc = code(c);
      C.log('Prestations', `${n} case(s) · ${cc ? cc.code + ' ' + cc.lib : 'effacées'} · ${[...new Set(L.map(x => x.tech))].join(', ')} · ${[...new Set(L.map(x => x.day))].sort().map(C.fr).join(', ')}`);
      const abs = cc && cc.type === 'absence' && L.some(x => P.on(x.tech, x.day).length); if (abs) C.toast('⚠ Des interventions sont planifiées sur ces jours d\'absence'); else C.toast(cc ? `${cc.lib} appliqué à ${n} case(s)` : `${n} case(s) effacée(s)`);
      st.sel.clear(); rer(); C.changed(); return true; }
    if (b.dataset.prsNote != null) { if (!P.canEdit) return true; const L = cellsOf(st.sel), r0 = rowOf(L[0].tech, L[0].day); modal('Note', `<div class="field"><label for="prs_nt">Note pour ${L.length} case(s)</label><input id="prs_nt" value="${esc(r0?.note || '')}" placeholder="ex. remplace Peter, formation Atlas…"></div><p class="mut">La note s'ajoute aux cases qui ont déjà un horaire ou une absence.</p>`, () => { const v = document.getElementById('prs_nt').value.trim(); const n = set(L, undefined, v); C.log('Prestations', `note « ${v} » sur ${n} case(s)`); st.sel.clear(); rer(); C.changed(); }); return true; }
    if (b.dataset.prsRot != null) { rotation(P, rer); return true; }
    if (b.dataset.prsCodes != null) { editCodes(rer); return true; }
    if (b.dataset.prsFer != null) { editFermes(rer); return true; }
    if (b.dataset.prsXls != null) { exportXlsx(P); return true; }
    return false;
  }

  /* ---------- fenêtres ---------- */
  function modal(title, body, ok, okLab = 'Enregistrer') {
    const M = document.getElementById('modal');
    M.innerHTML = `<div class="modal"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="prs_mt" style="max-width:760px"><h2 id="prs_mt">${esc(title)}</h2>${body}<div class="row" style="margin-top:14px;justify-content:flex-end;gap:8px"><button class="btn sec" data-prs-x>${ok ? 'Annuler' : 'Fermer'}</button>${ok ? `<button class="btn" data-prs-ok>${esc(okLab)}</button>` : ''}</div></div></div>`;
    M.onclick = ev => { if (ev.target.closest('[data-prs-x]') || ev.target.classList.contains('modal')) { M.innerHTML = ''; M.onclick = null; return; } if (ev.target.closest('[data-prs-ok]')) { if (ok() === false) return; M.innerHTML = ''; M.onclick = null; } };
  }
  function rotation(P, rer) {
    const C7 = c => `<select data-rw="${c}"><option value="">—</option>${codes().map(x => `<option value="${esc(x.code)}">${esc(x.code)} · ${esc(x.lib)}</option>`).join('')}</select>`;
    const sel = [...new Set(cellsOf(st.sel).map(x => x.tech))];
    const days = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
    modal('Rotation', `<p class="mut">Remplit les jours d'une ou plusieurs personnes avec une suite de semaines qui se répète. Exemple : semaine A = Matin du lundi au vendredi, semaine B = Soir → une semaine sur deux. Les jours fériés et les absences déjà encodées sont gardés.</p>
      <div class="field"><label>Personnes</label><div class="prs-ppl">${P.techs.map(t => `<label class="rck"><input type="checkbox" data-rp="${esc(t)}" ${sel.includes(t) ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('')}</div></div>
      <div class="row" style="gap:10px;flex-wrap:wrap"><div class="field"><label for="rt_d1">Du (lundi conseillé)</label><input type="date" id="rt_d1" value="${P.days[0]}"></div><div class="field"><label for="rt_d2">Au</label><input type="date" id="rt_d2" value="${C.iso(add(new Date(P.days[0] + 'T00:00'), 83))}"></div>
      <div class="field"><label for="rt_n">Nombre de semaines du motif</label><select id="rt_n">${[1, 2, 3, 4].map(n => `<option ${n === 2 ? 'selected' : ''}>${n}</option>`).join('')}</select></div></div>
      <div class="scroll"><table class="atab"><thead><tr><th></th>${days.map(d => `<th>${d}</th>`).join('')}</tr></thead><tbody>${['A', 'B', 'C', 'D'].map((w, i) => `<tr data-rwk="${i}"><th>Semaine ${w}</th>${days.map((_, j) => `<td>${C7(i + '_' + j)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <label class="rck" style="margin-top:8px"><input type="checkbox" id="rt_ov"><span>Remplacer aussi les absences déjà encodées</span></label>`, () => {
      const q = s => document.querySelector(s), people = [...document.querySelectorAll('[data-rp]:checked')].map(x => x.dataset.rp), d1 = q('#rt_d1').value, d2 = q('#rt_d2').value, N = +q('#rt_n').value, ov = q('#rt_ov').checked;
      if (!people.length || !d1 || !d2 || d2 < d1) { C.toast('Choisissez au moins une personne et une période valide'); return false; }
      const W = [...Array(N)].map((_, i) => [...Array(7)].map((_, j) => q(`[data-rw="${i}_${j}"]`).value));
      if (!W.flat().some(Boolean)) { C.toast('Le motif est vide'); return false; }
      let n = 0; const start = new Date(d1 + 'T00:00'), mon0 = add(start, -((start.getDay() + 6) % 7));
      for (let x = new Date(start); iso(x) <= d2; x = add(x, 1)) { const d = iso(x); if (ferie(d)) continue; const wk = Math.floor((x - mon0) / (7 * 864e5)) % N, cod = W[wk][(x.getDay() + 6) % 7];
        people.forEach(t => { const cur = codeOf(t, d); if (cur && cur.type === 'absence' && !ov) return; if (!cod) return; n += set([{ tech: t, day: d }], cod); }); }
      C.log('Prestations', `rotation ${N} semaine(s) · ${people.join(', ')} · ${C.fr(d1)} → ${C.fr(d2)} · ${n} jour(s)`); C.toast(`${n} jour(s) remplis`); st.sel.clear(); rer(); C.changed();
    }, 'Appliquer');
    const upd = () => { const N = +document.getElementById('rt_n').value; document.querySelectorAll('[data-rwk]').forEach(tr => tr.style.display = +tr.dataset.rwk < N ? '' : 'none'); };
    document.getElementById('rt_n').onchange = upd; upd();
  }
  function editCodes(rer) {
    const T = { horaire: 'Horaire', absence: 'Absence', autre: 'Autre' };
    const row = (c, i) => `<tr data-ci="${i}"><td><input data-cf="code" value="${esc(c.code)}" style="width:56px" ${c._new ? '' : 'readonly'}></td><td><input data-cf="lib" value="${esc(c.lib)}"></td><td><select data-cf="type">${Object.entries(T).map(([k, l]) => `<option value="${k}" ${k === c.type ? 'selected' : ''}>${l}</option>`).join('')}</select></td><td><input type="color" data-cf="col" value="${esc(c.col)}"></td><td><input type="time" data-cf="deb" value="${esc(c.deb)}"></td><td><input type="time" data-cf="fin" value="${esc(c.fin)}"></td><td><input data-cf="h" inputmode="decimal" value="${esc(c.h)}" style="width:56px"></td><td><input type="checkbox" data-cf="pres" ${c.pres !== false ? 'checked' : ''}></td><td><input data-cf="min" inputmode="numeric" value="${esc(c.min ?? '')}" style="width:50px"></td><td><input type="checkbox" data-cf="actif" ${c.actif !== false ? 'checked' : ''}></td></tr>`;
    const L = D.codes.map(c => ({ ...c }));
    const draw = () => `<p class="mut">Heures = heures comptées dans la disponibilité. « Présent » décoché = absence (0 h). Effectif min = nombre minimal de personnes sur cet horaire en semaine (alerte sinon). Un code utilisé ne peut pas être supprimé : décochez « Actif ».</p><div class="scroll"><table class="atab"><thead><tr><th>Code</th><th>Libellé</th><th>Type</th><th>Couleur</th><th>Début</th><th>Fin</th><th>Heures</th><th>Présent</th><th>Effectif min</th><th>Actif</th></tr></thead><tbody id="prs_cb">${L.map(row).join('')}</tbody></table></div><button class="btn sec s" id="prs_cadd" style="margin-top:8px">+ Ajouter un code</button>`;
    modal('Codes horaires et absences', draw(), () => {
      const out = [...document.querySelectorAll('#prs_cb tr')].map((tr, i) => { const g = f => tr.querySelector(`[data-cf="${f}"]`); return { ...L[i], code: g('code').value.trim().toUpperCase(), lib: g('lib').value.trim(), type: g('type').value, col: g('col').value, deb: g('deb').value, fin: g('fin').value, h: +String(g('h').value).replace(',', '.') || 0, pres: g('pres').checked, min: g('min').value === '' ? null : +g('min').value, actif: g('actif').checked, ordre: i + 1 }; });
      if (out.some(c => !c.code || !c.lib)) { C.toast('Chaque code doit avoir un code et un libellé'); return false; }
      if (new Set(out.map(c => c.code)).size !== out.length) { C.toast('Deux codes identiques'); return false; }
      out.forEach(c => delete c._new); D.codes = out; C.log('Prestations', 'codes horaires modifiés'); rer(); C.changed();
    });
    document.getElementById('prs_cadd').onclick = () => { L.push({ code: '', lib: '', type: 'horaire', col: '#e8edf3', deb: '', fin: '', h: 8, pres: true, min: null, actif: true, _new: true }); const tb = document.getElementById('prs_cb'); tb.insertAdjacentHTML('beforeend', row(L.at(-1), L.length - 1)); };
  }
  function editFermes(rer) {
    const y = new Date(C.TODAY).getFullYear(), H = { ...holidays(y), ...holidays(y + 1) };
    modal('Jours fériés et de fermeture', `<p class="mut">Les jours fériés belges sont calculés automatiquement (dont Pâques, Ascension, Pentecôte). Ajoutez ici les jours de fermeture propres au service.</p>
      <div class="scroll" style="max-height:200px"><table class="atab"><tbody>${Object.entries(H).sort().map(([d, l]) => `<tr><td>${C.fr(d)}</td><td>${esc(l)}</td><td class="mut">férié</td></tr>`).join('')}</tbody></table></div>
      <h3 style="margin:12px 0 6px">Jours de fermeture</h3><div id="prs_fl">${D.fermes.slice().sort((a, b) => a.d < b.d ? -1 : 1).map(f => `<div class="row" style="gap:6px;margin-bottom:4px"><span style="min-width:110px">${C.fr(f.d)}</span><span style="flex:1">${esc(f.lib)}</span><button class="btn sec s" data-fdel="${f.d}" aria-label="Supprimer">×</button></div>`).join('') || '<p class="mut">Aucun.</p>'}</div>
      <div class="row" style="gap:6px;flex-wrap:wrap;margin-top:8px"><input type="date" id="prs_fd"><input id="prs_fn" placeholder="Libellé (ex. pont, fermeture)" style="flex:1;min-width:160px"><button class="btn sec" id="prs_fa">+ Ajouter</button></div>`, null);
    const M = document.getElementById('modal');
    M.querySelector('#prs_fa').onclick = () => { const d = M.querySelector('#prs_fd').value, l = M.querySelector('#prs_fn').value.trim() || 'Fermeture'; if (!d) return; if (!D.fermes.some(f => f.d === d)) D.fermes.push({ d, lib: l }); C.log('Prestations', `jour de fermeture ${C.fr(d)} · ${l}`); C.changed(); rer(); editFermes(rer); };
    M.querySelectorAll('[data-fdel]').forEach(b => b.onclick = () => { D.fermes = D.fermes.filter(f => f.d !== b.dataset.fdel); C.log('Prestations', `jour de fermeture retiré ${C.fr(b.dataset.fdel)}`); C.changed(); rer(); editFermes(rer); });
  }

  /* ---------- export Excel (couleurs comprises) ---------- */
  const needExcel = () => window.ExcelJS ? Promise.resolve(window.ExcelJS) : new Promise((ok, ko) => { const sc = document.createElement('script'); sc.src = 'exceljs.min.js'; sc.onload = () => ok(window.ExcelJS); sc.onerror = () => ko(new Error('bibliothèque Excel introuvable')); document.head.appendChild(sc); });
  async function exportXlsx(P) {
    let X; try { X = await needExcel(); } catch (e) { return C.toast(e.message); }
    const wb = new X.Workbook(), ws = wb.addWorksheet('Planning équipe', { views: [{ state: 'frozen', xSplit: 1, ySplit: 2 }] }), T = P.techs, Dy = P.days;
    const argb = h => 'FF' + String(h || '#ffffff').replace('#', '').toUpperCase().padEnd(6, 'F').slice(0, 6);
    ws.addRow([`Planning équipe · ${C.fr(Dy[0])} → ${C.fr(Dy.at(-1))}`]); ws.getRow(1).font = { bold: true, size: 13 };
    ws.addRow(['Jour', ...T, 'Sous-traitance']); ws.getRow(2).font = { bold: true }; ws.getRow(2).eachCell(c => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEF4FD' } }; c.alignment = { horizontal: 'center', wrapText: true }; });
    Dy.forEach(d => { const fer = ferie(d);
      const vals = T.map(t => { const r = rowOf(t, d), c = r ? code(r.code) : null, L = P.on(t, d); return [c ? `${c.code} ${c.lib}${c.deb ? ' ' + c.deb + '–' + c.fin : ''}` : '', r && r.note ? '✎ ' + r.note : '', ...L.map(i => `${i.cin || ''} ${C.titleOf(i)}`)].filter(Boolean).join('\n'); });
      const S = (P.sousTraitance ? P.sousTraitance(d) : []).map(i => `${i.cin || ''} ${C.titleOf(i)}`).join('\n');
      const row = ws.addRow([`${shortDay(d)}${fer ? ' · ' + fer : ''}`, ...vals, S]); row.alignment = { vertical: 'top', wrapText: true };
      T.forEach((t, j) => { const c = codeOf(t, d); const cell = row.getCell(j + 2); if (c) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(c.col) } }; else if (fer) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE5E7EB' } }; });
      if (fer) row.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE5E7EB' } }; });
    const tot = ws.addRow(['Heures prévues', ...T.map(t => Dy.reduce((s, d) => { const c = codeOf(t, d); return s + (c && c.pres !== false ? +c.h || 0 : 0); }, 0)), '']); tot.font = { bold: true };
    ws.getColumn(1).width = 22; T.forEach((_, j) => { ws.getColumn(j + 2).width = 26; }); ws.getColumn(T.length + 2).width = 30;
    ws.eachRow(r => r.eachCell(c => { c.border = { top: { style: 'thin', color: { argb: 'FFD4D3CC' } }, left: { style: 'thin', color: { argb: 'FFD4D3CC' } }, bottom: { style: 'thin', color: { argb: 'FFD4D3CC' } }, right: { style: 'thin', color: { argb: 'FFD4D3CC' } } }; }));
    const lg = wb.addWorksheet('Codes'); lg.addRow(['Code', 'Libellé', 'Type', 'Début', 'Fin', 'Heures']).font = { bold: true };
    codes(true).forEach(c => { const r = lg.addRow([c.code, c.lib, c.type, c.deb, c.fin, c.h]); r.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(c.col) } }; }); lg.columns.forEach(c => c.width = 16);
    const buf = await wb.xlsx.writeBuffer(), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = `planning_equipe_${Dy[0]}_${Dy.at(-1)}.xlsx`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    C.log('Export Excel planning', `${C.fr(Dy[0])} → ${C.fr(Dy.at(-1))} · ${T.length} personne(s)`); C.toast('Planning exporté');
  }

  return { init, grid, toolbar, handle, st, set, codeOf, hoursOf, onDuty, ferie, holidays, codes, code, ready: () => D.ready, _dump: () => D, rowOf };
})();
