/* Mini GMAO – rondes : reprise complète de l'outil Rondes techniques V30
   Encodage (fiche visuelle / tableau), brouillon, horodatage par champ, sections repliables, matrices (chaudières, produits),
   appels, seuils, historique, export / import CSV, et paramétrage complet dans Paramètres › Rondes. */
window.RND = (() => {
  let C, $, esc;
  const HIST = []; let seq = 0; const draft = {}; const st = { f: '', cur: '', closed: {}, af: '', aopen: {} };
  let CFG = { order: [], forms: {} }, ORIG = null;
  const TYPES = { text: 'Texte', number: 'Nombre', select: 'Liste', combo: 'Liste + saisie libre', checkbox: 'Case à cocher', textarea: 'Texte long', time: 'Heure', date: 'Date' };
  const EDIT = { none: 'Non (responsable uniquement)', day: 'Le jour même', friday: "Jusqu'au vendredi suivant", days: 'Pendant N jours' };
  const CALLC = [['heure', 'Heure', 'time'], ['bon', 'n° de bon', 'text'], ['tel', 'n° de tél.', 'text'], ['batiment', 'Bâtiment', 'bat'], ['probleme_solution', 'Problème et solution', 'textarea']];
  const init = ctx => { C = ctx; ({ $, esc } = ctx); if (ctx.rcfg) { CFG = ctx.rcfg; ORIG = null; HIST.length = 0; HIST.push(...(ctx.hist || [])); seq = HIST.length; return; } ORIG = JSON.parse(JSON.stringify(C.D().rondes)); CFG = convert(ORIG); };
  const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isNaN(n) ? null : n; };
  const fmt = n => String(Math.round(n * 100) / 100).replace('.', ',');
  const now = () => new Date().toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' });
  const fv = v => v === true ? '✓' : v == null || v === '' || v === false ? '—' : String(v);
  const slug = s => String(s || 'champ').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'champ';
  let sid = 0; const nsid = () => 's' + (++sid);

  /* ---------- conversion de la configuration V30 ---------- */
  function seuil(ph) {
    const p = String(ph || '').trim(), n = s => parseFloat(String(s).replace(',', '.')); let m;
    if ((m = p.match(/^\[\s*(-?[\d,.]+)\s*-\s*(-?[\d,.]+)\s*\]$/))) return { min: n(m[1]), max: n(m[2]) };
    if ((m = p.match(/^(-?[\d,.]+)\s*°?C?\s*<\s*T°\s*<\s*(-?[\d,.]+)/))) return { min: n(m[1]), max: n(m[2]) };
    if ((m = p.match(/^<\s*(-?[\d,.]+)/))) return { max: n(m[1]) };
    if ((m = p.match(/^>\s*(\d+)\s*\/\s*(\d+)/))) return { min: Math.round(+m[1] / +m[2] * 1000) / 10 };
    if ((m = p.match(/^min\.?\s*(-?[\d,.]+)/i))) return { min: n(m[1]) };
    if ((m = p.match(/^\[\s*(-?[\d,.]+)\s*°?\w*\s*\]$/))) return { max: n(m[1]) };
    if (/courbe/i.test(p)) return { ref: 'temp_courbe_chauffe', cmp: '>=' };
    return {};
  }
  const fld = f => { const s = f.type === 'number' ? seuil(f.placeholder) : {}; return { key: f.key, label: f.label || f.key, type: f.type || 'text', unit: f.unit || '', options: (f.options || []).filter(o => o !== ''), placeholder: f.placeholder || '', wide: !!f.wide || f.type === 'textarea', min: s.min ?? null, max: s.max ?? null, ref: s.ref || '', cmp: s.cmp || '', sauto: Object.keys(s).length > 0 }; };
  function convert(src) {
    const out = { order: [...(src.order || src.formOrder || Object.keys(src.forms))], forms: {} };
    for (const [k, f] of Object.entries(src.forms)) {
      const g = { nom: f.nom || k, layout: f.layout || 'fiche', source: f.source || '', freq: k === 'ronde_matin' ? 'Quotidienne (équipe 6-14)' : k === 'ronde_adoucisseur' ? 'Hebdomadaire' : k === 'ronde_samedi' ? 'Samedi' : '', edit: k === 'ronde_samedi' ? 'friday' : 'none', editN: 1 };
      if (g.layout === 'table') {
        g.columns = (f.columns || []).filter(c => !['batiment', 'local', 'date'].includes(c.key)).map(fld);
        g.rows = (f.defaultRows || []).map(r => { const o = { nom: r.batiment || '', lieu: C.ensureLoc((r.local || (f.locals || {})[r.batiment]?.[0] || '')) }; g.columns.forEach(c => { if (r[c.key] != null && c.key !== 'remarque') o[c.key] = r[c.key]; }); if (r.remarque) o._note = r.remarque; return o; });
      } else {
        g.sections = (f.sections || []).map(s => {
          const S = { id: nsid(), title: s.title || 'Section', subtitle: s.subtitle || '', lieu: s.local ? C.ensureLoc(s.local) : null, eq: null, warning: s.warning || '', mode: 'champs', fields: [] };
          const F = s.fields || [];
          if (/appels|probl[eè]mes|solutions/i.test(s.title || '')) { S.mode = 'appels'; S.lignes = Math.max(...F.map(x => x.callRow || 0), 3); return S; }
          const boil = /chaudi/i.test(s.title || '') && F.some(x => /^chaudiere[1-4]_/.test(x.key));
          const prod = /traitement d[’']eau/i.test(s.title || '') && F.some(x => /^(corshield|optiguard|depositrol)_/.test(x.key));
          if (boil || prod) {
            S.mode = 'matrice';
            S.cols = boil ? [1, 2, 3, 4].map(n => ({ key: 'chaudiere' + n, label: 'Chaudière ' + n })) : [['corshield', 'CORSHIELD MD4151'], ['optiguard', 'OPTIGUARD MCP5071'], ['depositrol', 'DEPOSITROL']].map(([key, label]) => ({ key, label }));
            const RD = boil ? [['etat', 'État', 'Marche / Stand by / Alarme'], ['ok', 'OK ?', 'Oui / Non'], ['heure', 'Heure', ''], ['code', 'Code', ''], ['air', 'Air', '°C'], ['gaz', 'Gaz', '°C'], ['var', 'Variation', 'Hz'], ['flam', 'Flamme', '%']]
              : [['etat', 'État', 'OK / NOK / NA'], ['test_pompe', 'Test pompe', 'OK / NOK / NA'], ['fuite', 'Fuite', 'Oui / Non'], ['niveau', 'Niveau', '%'], ['commentaire', 'Commentaires', '']];
            const used = new Set();
            S.rows = RD.map(([rk, label, cible]) => { const ex = S.cols.map(c => F.find(x => x.key === c.key + '_' + rk)).filter(Boolean); ex.forEach(x => used.add(x.key)); const b = fld(ex.find(x => x.placeholder) || ex[0] || { key: rk, type: 'text' }); return { key: rk, label, cible, type: b.type, unit: b.unit, options: b.options, min: b.min, max: b.max, sauto: b.sauto, ph: (ex.find(x => x.placeholder) || {}).placeholder || '' }; });
            S.fields = F.filter(x => !used.has(x.key)).map(fld);
            return S;
          }
          S.fields = F.map(fld); return S;
        });
      }
      out.forms[k] = g;
    }
    return out;
  }
  const F = k => CFG.forms[k];
  /* matrice : une colonne peut imposer son type, ses options, son unité et son seuil ; une case peut être « non applicable » */
  const cov = (r, c) => c.type || c.min != null || c.max != null || c.unit ? { type: c.type || r.type, options: c.options || (c.type ? [] : r.options) || [], min: c.min ?? null, max: c.max ?? null, unit: c.unit ?? r.unit } : {};
  const na = (r, c) => (r.skip || []).includes(c.key);
  const flat = f => f.layout === 'table' ? [] : f.sections.flatMap(s => s.mode === 'matrice' ? [...s.cols.flatMap(c => s.rows.filter(r => !na(r, c)).map(r => ({ ...r, ...cov(r, c), key: c.key + '_' + r.key, label: c.label + ' – ' + r.label, sec: s }))), ...s.fields.map(x => ({ ...x, sec: s }))] : s.mode === 'appels' ? [] : s.fields.map(x => ({ ...x, sec: s })));
  const lastOf = (k, before) => HIST.filter(h => h.form === k && h !== before).at(-1);

  /* ---------- brouillon ---------- */
  function D(k) {
    if (!draft[k]) { const f = F(k); draft[k] = { date: C.iso(C.TODAY), tech: C.me(), note: '', vals: {}, ts: {}, rows: f.layout === 'table' ? f.rows.map(r => ({ ...r })) : [], appels: {}, eq: {}, edit: null, at: null };
      flat(f).filter(x => /^(nom|nom_rondeur|technicien|agent)$/i.test(x.key) || /^nom$/i.test(x.label)).forEach(x => { draft[k].vals[x.key] = C.me(); draft[k].ts[x.key] = now(); });
      if (f.layout !== 'table') f.sections.filter(s => s.mode === 'appels').forEach(s => { draft[k].appels[s.id] = [...Array(s.lignes || 3)].map(() => ({})); }); }
    return draft[k];
  }
  const filled = v => v !== '' && v != null && v !== false;
  function check(f, vals) {
    const out = [];
    flat(f).forEach(x => { const a = num(vals[x.key]); if (a == null) return;
      if (x.min != null && a < x.min) out.push({ key: x.key, txt: `${x.label} = ${fmt(a)}${x.unit ? ' ' + x.unit : ''} < min ${fmt(x.min)}`, sec: x.sec });
      if (x.max != null && a > x.max) out.push({ key: x.key, txt: `${x.label} = ${fmt(a)}${x.unit ? ' ' + x.unit : ''} > max ${fmt(x.max)}`, sec: x.sec });
      if (x.ref) { const b = num(vals[x.ref]); const rl = flat(f).find(y => y.key === x.ref)?.label || x.ref; if (b != null && ((x.cmp === '>=' && a < b) || (x.cmp === '<=' && a > b))) out.push({ key: x.key, txt: `${x.label} = ${fmt(a)} ${x.cmp === '>=' ? '<' : '>'} ${rl} = ${fmt(b)}`, sec: x.sec }); } });
    if (f.layout === 'table') (vals.__rows || []).forEach((r, j) => f.columns.forEach(c => { const a = num(r[c.key]); if (a == null) return; if ((c.min != null && a < c.min) || (c.max != null && a > c.max)) out.push({ key: c.key + '#' + j, txt: `${r.nom || 'ligne ' + (j + 1)} · ${c.label} = ${fmt(a)} hors [${c.min ?? '−∞'} ; ${c.max ?? '+∞'}]`, sec: null, lieu: r.lieu }); }));
    return out;
  }
  function editUntil(f, h) { const e = f.edit; if (e === 'none' || !e) return null; const d = new Date(h.date + 'T00:00'); if (e === 'day') return h.date; if (e === 'days') { d.setDate(d.getDate() + (+f.editN || 1)); return C.iso(d); } do d.setDate(d.getDate() + 1); while (d.getDay() !== 5); return C.iso(d); }

  /* ---------- liste + historique + données ---------- */
  function renderList() {
    const ed = C.lvl('ronde') >= 2, H = HIST.filter(h => !st.f || h.form === st.f).slice().reverse();
    $('#main').innerHTML = `<div class="row"><h1 style="flex:1">Rondes</h1>${window.ANA ? '' : ''}${C.lvl('param') >= 1 ? '<button class="btn sec" data-rgo="param">⚙ Paramétrer les rondes</button>' : ''}</div><p class="mut">Reprise de l'outil Rondes techniques V30 : brouillon par ronde, heure d'encodage de chaque champ, sections repliables, seuils, export CSV. La structure des rondes se modifie dans Paramètres › Rondes.</p>
    <div class="list">${CFG.order.filter(k => F(k)).map(k => { const f = F(k), n = f.layout === 'table' ? f.rows.length + ' lignes × ' + f.columns.length + ' colonnes' : f.sections.length + ' sections · ' + flat(f).length + ' champs', l = lastOf(k), d = draft[k];
      return `<button class="item" data-ronde="${esc(k)}"><div class="cat">${f.layout === 'table' ? 'TAB' : 'R'}</div><div><div class="t">${esc(f.nom)}</div><div class="mut">${n}${f.freq ? ' · ' + esc(f.freq) : ''}${l ? ` · dernière : ${C.fr(l.date)} ${esc(l.heure)} (${esc(l.par)})` : ''}</div></div>${d ? '<span class="tag s-cours">brouillon</span>' : '<span></span>'}</button>`; }).join('')}</div>
    <div class="card"><div class="row"><h2 style="flex:1;margin:0">Données · historique</h2><select id="rh_f" aria-label="Filtrer par ronde"><option value="">Toutes les rondes</option>${CFG.order.map(k => `<option value="${k}" ${k === st.f ? 'selected' : ''}>${esc(F(k)?.nom || k)}</option>`).join('')}</select><button class="btn sec" data-rcsv ${H.length ? '' : 'disabled'}>⬇ Export CSV (${H.length})</button>${ed ? '<label class="btn sec">⬆ Importer CSV V30<input type="file" accept=".csv,text/csv" id="rh_imp" hidden multiple></label>' : ''}</div>
    <div id="rmsg"></div><div class="list" style="margin-top:10px">${H.map(h => `<button class="item" data-ronde="${esc(h.id)}"><div class="cat">${F(h.form)?.layout === 'table' ? 'TAB' : 'R'}</div><div><div class="t">${esc(F(h.form)?.nom || h.form)} · ${C.fr(h.date)} ${esc(h.heure)}</div><div class="mut">${esc(h.ref)} · ${esc(h.par)} · ${h.nf} / ${h.total} valeurs${h.note ? ' · ' + esc(h.note) : ''}${h.src ? ' · importée' : ''}${h.sel ? ' · ' + h.sel.sacs + ' sacs de sel' : ''}</div></div>${h.alerts.length ? `<span class="tag s-retard">${h.alerts.length} hors seuil</span>` : '<span class="tag s-real">OK</span>'}</button>`).join('') || '<p class="mut">Aucune ronde enregistrée. Vous pouvez importer les CSV exportés par l\'outil V30.</p>'}</div></div>`;
    const M = $('#main');
    M.onchange = ev => { const t = ev.target; if (t.id === 'rh_f') { st.f = t.value; renderList(); } if (t.id === 'rh_imp') importCsv([...t.files]); };
    M.onclick = ev => { if (ev.target.closest('[data-rgo]')) { C.go('param', { tab: 'Rondes' }); } if (ev.target.closest('[data-rcsv]')) dl(csvOf(H.slice().reverse()), `rondes_${st.f || 'toutes'}_${C.iso(C.TODAY)}.csv`); };
  }

  /* ---------- encodage ---------- */
  const hint = (f, d, x, prev) => { if (!prev) return ''; const v = prev.vals[x.key]; if (!filled(v) || x.type === 'textarea' || x.type === 'time') return ''; const a = num(d.vals[x.key]), b = num(v); return `préc. ${esc(fv(v))}${x.unit ? ' ' + esc(x.unit) : ''}${x.type === 'number' && a != null && b != null ? ` · <b>Δ = ${fmt(a)} − ${fmt(b)} = ${a - b >= 0 ? '+' : ''}${fmt(a - b)}</b>` : ''}`; };
  function input(x, v, ed, attr) {
    const a = `${attr} ${ed ? '' : 'disabled'} aria-label="${esc(x.label)}"`;
    if (x.type === 'select') return `<select ${a}><option value=""></option>${(x.options || []).map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    if (x.type === 'combo') return `<input ${a} value="${esc(v || '')}" list="dl_${esc(x.key)}" placeholder="${esc(x.placeholder || 'Choisir ou encoder')}"><datalist id="dl_${esc(x.key)}">${(x.options || []).map(o => `<option value="${esc(o)}">`).join('')}</datalist>`;
    if (x.type === 'textarea') return `<textarea ${a} rows="3" placeholder="${esc(x.placeholder || '')}">${esc(v || '')}</textarea>`;
    if (x.type === 'checkbox') return `<label class="rck"><input type="checkbox" ${a} ${v === 'Oui' || v === true ? 'checked' : ''}><span>Cocher</span></label>`;
    return `<input ${a} value="${esc(v || '')}" type="${x.type === 'time' ? 'time' : x.type === 'date' ? 'date' : 'text'}" ${x.type === 'number' ? 'inputmode="decimal"' : ''} placeholder="${esc(x.placeholder || (x.min != null || x.max != null ? (x.min != null ? 'min ' + fmt(x.min) : '') + (x.min != null && x.max != null ? ' – ' : '') + (x.max != null ? 'max ' + fmt(x.max) : '') : ''))}">`;
  }
  function box(f, d, x, prev, ed, bad) {
    return `<div class="rf${x.wide ? ' rf-w' : ''}${bad.has(x.key) ? ' rf-bad' : ''}"><div class="rf-l"><label>${esc(x.label)}</label>${x.unit ? `<span class="unit">${esc(x.unit)}</span>` : ''}</div>${input(x, d.vals[x.key], ed, `data-rk="${esc(x.key)}"`)}<div class="rf-f"><span data-hp="${esc(x.key)}">${hint(f, d, x, prev)}</span><span class="rts" data-ts="${esc(x.key)}">${d.ts[x.key] ? 'encodé ' + esc(d.ts[x.key]) : ''}</span></div></div>`;
  }
  function renderForm(k) {
    const f = F(k), d = D(k), prev = d.edit ? lastOf(k, HIST.find(h => h.id === d.edit)) : lastOf(k), ed = C.lvl('ronde') >= 2;
    st.cur = k; st.closed[k] = st.closed[k] || {};
    const al = f.layout === 'table' ? check(f, { __rows: d.rows }) : check(f, d.vals), bad = new Set(al.map(a => a.key));
    const people = C.people(); const eqDl = `<datalist id="rd_eq">${C.EQ().filter(e => e.statut !== 'Démonté').map(e => `<option value="${esc(C.eqCode(e) + ' · ' + e.nom)}">`).join('')}</datalist>`;
    const eqLab = i => { const e = C.EQ().find(x => x.id == i); return e ? C.eqCode(e) + ' · ' + e.nom : ''; };
    const head = `<div class="card rhead"><div class="rmeta"><div class="field"><label for="rf_type">Type de ronde</label><select id="rf_type">${CFG.order.filter(F).map(x => `<option value="${x}" ${x === k ? 'selected' : ''}>${esc(F(x).nom)}</option>`).join('')}</select></div>
      <div class="field"><label for="rf_date">Date de ronde</label><input id="rf_date" type="date" value="${esc(d.date)}" ${ed ? '' : 'disabled'}></div>
      <div class="field"><label for="rf_tech">Technicien</label><select id="rf_tech" ${ed ? '' : 'disabled'}>${window.PERS && PERS.sortNames ? PERS.sortNames([...new Set([d.tech, ...PERS.all().map(p => p.aff)])].filter(Boolean), [d.tech]).map(p => PERS.nameOpt(p, d.tech)).join('') : [...new Set([d.tech, ...people])].filter(Boolean).map(p => `<option ${p === d.tech ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></div>
      <div class="field" style="grid-column:1/-1"><label for="rf_note">Note facultative</label><input id="rf_note" value="${esc(d.note)}" placeholder="Ex : ronde normale, contrôle complémentaire…" ${ed ? '' : 'disabled'}></div></div>
      <div class="row" style="margin-top:10px">${ed ? '<button class="btn sec" data-ra="new">Nouvelle ronde</button><button class="btn sec" data-ra="clear">Effacer brouillon</button>' : ''}${f.layout !== 'table' ? '<button class="btn sec" data-ra="fold">Tout replier</button><button class="btn sec" data-ra="unfold">Tout déplier</button>' : ''}<button class="btn sec" data-ra="csv">⬇ CSV</button></div>
      <p class="mut" style="margin:8px 0 0">${d.edit ? 'Modification de ' + esc(HIST.find(h => h.id === d.edit)?.ref) + ' · ' : ''}${d.at ? 'Brouillon conservé : ' + esc(d.at) : 'Le brouillon est conservé pour chaque ronde : vous pouvez changer de ronde et revenir.'}${prev ? ` · valeurs précédentes : ${C.fr(prev.date)} ${esc(prev.heure)} (${esc(prev.par)})` : ''}</p></div>`;
    let body;
    if (f.layout === 'table') {
      const lastLine = r => { for (let j = HIST.length - 1; j >= 0; j--) { const h = HIST[j]; if (h.form !== k) continue; const x = h.rows.find(y => y.lieu === r.lieu && y.nom === r.nom && f.columns.some(c => filled(y[c.key]) && !c.fixe)); if (x) return h.date; } return null; };
      const salt = f.columns.find(c => c.key === 'sel_kg'); const kg = salt ? d.rows.reduce((s, r) => s + (num(r.sel_kg) || 0), 0) : 0, sacs = Math.ceil(kg / 25), stock = salt ? C.OUT.consList().find(x => x.ref === 'SEL-25') : null;
      body = `<div class="card"><div class="scroll"><table class="rtab"><thead><tr><th>Installation</th><th>Bâtiment</th><th>Local</th>${f.columns.map(c => `<th>${esc(c.label)}${c.unit ? ' (' + esc(c.unit) + ')' : ''}</th>`).join('')}<th>Dernier encodage</th></tr></thead><tbody>${d.rows.map((r, j) => `<tr><td><b>${esc(r.nom || '')}</b>${r._note ? `<div class="mut">${esc(r._note)}</div>` : ''}</td><td>${esc(C.locBat(r.lieu))}</td><td>${esc(C.locCode(r.lieu))}</td>${f.columns.map(c => `<td class="${bad.has(c.key + '#' + j) ? 'rbad' : ''}">${input(c, r[c.key], ed, `data-rr="${j}" data-c="${esc(c.key)}"`)}<div class="rts">${d.ts[j + '.' + c.key] ? esc(d.ts[j + '.' + c.key]) : ''}</div></td>`).join('')}<td class="mut">${lastLine(r) ? C.fr(lastLine(r)) : '—'}</td></tr>`).join('')}</tbody></table></div>
        ${ed ? '<button class="btn sec" data-ra="addrow" style="margin-top:10px">+ Ajouter une ligne</button>' : ''}</div>
        ${salt ? `<div class="card"><h3>Sortie de stock automatique à l'enregistrement</h3><div class="formula" id="rsel">sacs = ⌈ Σ sel ajouté (kg) ÷ 25 kg ⌉ = ⌈ ${fmt(kg)} ÷ 25 ⌉ = <b>${sacs} sac${sacs > 1 ? 's' : ''}</b><br>Stock « ${esc(stock?.nom || 'Sel adoucisseur')} » : ${stock?.qte ?? '?'} − ${sacs} = <b>${stock ? stock.qte - sacs : '?'}</b> ${stock && stock.qte - sacs <= stock.min ? `<b style="color:var(--bad)">≤ seuil ${stock.min} : à commander</b>` : ''}</div></div>` : ''}`;
    } else {
      body = f.sections.map(s => {
        const closed = st.closed[k][s.id], keys = s.mode === 'matrice' ? [...s.cols.flatMap(c => s.rows.filter(r => !na(r, c)).map(r => c.key + '_' + r.key)), ...s.fields.map(x => x.key)] : s.mode === 'appels' ? [] : s.fields.map(x => x.key);
        const nf = s.mode === 'appels' ? (d.appels[s.id] || []).filter(a => a.probleme_solution || a.bon).length : keys.filter(x => filled(d.vals[x])).length, tot = s.mode === 'appels' ? (d.appels[s.id] || []).length : keys.length;
        let inner = '';
        if (s.mode === 'matrice') inner = `<div class="scroll"><table class="rmat"><thead><tr><th></th><th class="mut">${esc(s.cibleLabel || 'Cible')}</th>${s.cols.map(c => `<th${c.type === 'checkbox' ? ' style="width:96px"' : ''}>${esc(c.label)}</th>`).join('')}</tr></thead><tbody>${s.rows.map(r => `<tr><th>${esc(r.label)}</th><td class="mut">${esc(r.cible || (r.min != null || r.max != null ? `${r.min ?? ''}–${r.max ?? ''}` : ''))}</td>${s.cols.map(c => { const key = c.key + '_' + r.key; if (na(r, c)) return '<td class="rna" title="Non applicable">—</td>'; return `<td class="${bad.has(key) ? 'rbad' : ''}">${input({ ...r, ...cov(r, c), key, label: c.label + ' ' + r.label }, d.vals[key], ed, `data-rk="${esc(key)}"`)}<div class="rts" data-ts="${esc(key)}">${d.ts[key] ? esc(d.ts[key]) : ''}</div></td>`; }).join('')}</tr>`).join('')}</tbody></table></div>${s.fields.length ? `<div class="rgrid" style="margin-top:10px">${s.fields.map(x => box(f, d, x, prev, ed, bad)).join('')}</div>` : ''}`;
        else if (s.mode === 'appels') inner = `<div class="scroll"><table class="rtab rcalls"><thead><tr>${CALLC.map(([, l]) => `<th>${l}</th>`).join('')}<th></th></tr></thead><tbody>${(d.appels[s.id] || []).map((a, j) => `<tr>${CALLC.map(([ck, , t]) => `<td>${t === 'textarea' ? `<textarea rows="1" data-ap="${s.id}|${j}|${ck}" ${ed ? '' : 'disabled'}>${esc(a[ck] || '')}</textarea>` : t === 'bat' ? `<input list="rd_bat" data-ap="${s.id}|${j}|${ck}" value="${esc(a[ck] || '')}" ${ed ? '' : 'disabled'}>` : `<input type="${t}" data-ap="${s.id}|${j}|${ck}" value="${esc(a[ck] || '')}" ${ed ? '' : 'disabled'}>`}</td>`).join('')}<td>${a.int ? `<span class="tag s-real">${esc(a.int)}</span>` : ed && (a.probleme_solution || '').trim() ? `<button class="btn sec s" data-ac="${s.id}|${j}">→ Correctif</button>` : ''}</td></tr>`).join('')}</tbody></table></div><datalist id="rd_bat">${C.bats().map(b => `<option value="${esc(b)}">`).join('')}</datalist>${ed ? `<button class="btn sec s" data-ra="addcall" data-s="${s.id}" style="margin-top:8px">+ Ajouter une ligne</button>` : ''}`;
        else inner = `<div class="rgrid">${s.fields.map(x => box(f, d, x, prev, ed, bad)).join('')}</div>`;
        return `<section class="rsec ${closed ? 'closed' : ''}"><button class="rsh" data-sec="${s.id}" aria-expanded="${!closed}"><span class="rst"><b>${esc(s.title)}</b><span class="mut">${esc([s.subtitle, s.lieu ? 'Local ' + C.locCode(s.lieu) : ''].filter(Boolean).join(' · '))}</span></span><span class="tag ${nf && nf === tot ? 's-real' : nf ? 's-cours' : 's-plan'}">${nf} / ${tot}</span><span class="chev">${closed ? '▸' : '▾'}</span></button>
          <div class="rsb">${s.warning ? `<div class="alert w">${esc(s.warning)}</div>` : ''}${s.lieu || s.eq || d.eq[s.id] ? '' : ''}${s.lieu ? `<div class="field" style="max-width:520px"><label>Équipement lié (facultatif)</label><input list="rd_eq" data-req="${s.id}" value="${esc(eqLab(d.eq[s.id] ?? s.eq))}" placeholder="Tapez EQ-… ou un nom" ${ed ? '' : 'disabled'}></div>` : ''}${inner}
          ${al.filter(a => a.sec === s).map(a => `<div class="alert bad">Hors seuil : ${esc(a.txt)}. Une anomalie « À traiter » sera créée à l'enregistrement.</div>`).join('')}</div></section>`;
      }).join('');
    }
    $('#main').innerHTML = `<button class="back" data-back>← Rondes</button><div class="rhero"><div><h1 style="margin:0">${esc(f.nom)}</h1><div>${esc([f.source, f.freq].filter(Boolean).join(' · '))}</div></div></div>${eqDl}${head}${body}
      ${f.layout === 'table' && al.length ? al.map(a => `<div class="alert bad">Hors seuil : ${esc(a.txt)}</div>`).join('') : ''}
      ${ed ? `<div class="rfoot"><button class="btn big" data-rsave>${d.edit ? 'Enregistrer les modifications' : 'Enregistrer la ronde'}</button><span class="mut">${(() => { const fl = flat(f); const n = f.layout === 'table' ? d.rows.reduce((s, r) => s + f.columns.filter(c => filled(r[c.key])).length, 0) : fl.filter(x => filled(d.vals[x.key])).length; const t = f.layout === 'table' ? d.rows.length * f.columns.length : fl.length; return `${n} / ${t} valeurs`; })()}</span></div>` : '<p class="mut">Lecture seule.</p>'}`;
    bindForm(k);
  }
  function stamp(d, key) { if (!d.ts[key]) { d.ts[key] = now(); const t = document.querySelector(`[data-ts="${CSS.escape(key)}"]`); if (t) t.textContent = 'encodé ' + d.ts[key]; } d.at = C.fr(C.iso(new Date())) + ' ' + now(); }
  /* appels : la ligne grandit avec le texte « Problème et solution », toutes ses cases à la même hauteur */
  function fitRow(tr) {
    if (!tr) return; const ta = tr.querySelector('textarea'), els = tr.querySelectorAll('input,textarea'); if (!ta) return;
    ta.style.height = '44px'; const h = Math.max(44, ta.scrollHeight + 2); els.forEach(e => e.style.height = h + 'px');
  }
  function bindForm(k) {
    const f = F(k), d = D(k), M = $('#main'), prev = d.edit ? lastOf(k, HIST.find(h => h.id === d.edit)) : lastOf(k);
    const FX = Object.fromEntries(flat(f).map(x => [x.key, x]));
    const rer = () => { const y = scrollY, a = document.activeElement, sel = a && (a.dataset.rk ? `[data-rk="${a.dataset.rk}"]` : a.dataset.rr ? `[data-rr="${a.dataset.rr}"][data-c="${a.dataset.c}"]` : null); renderForm(k); scrollTo(0, y); if (sel) { const n = M.querySelector(sel); n?.focus(); try { n?.setSelectionRange(99, 99); } catch (e) { } } };
    /* re-rendu différé après une saisie : un appui direct sur « Enregistrer » n'est plus perdu */
    const rerSoon = () => { clearTimeout(st.rt); st.rt = setTimeout(() => { const ty = document.querySelector('#rf_type'); if (ty && ty.value === k && document.contains(M)) rer(); }, 300); };
    const onv = ev => { const t = ev.target;
      if (t.dataset.rk) { const key = t.dataset.rk; d.vals[key] = t.type === 'checkbox' ? (t.checked ? 'Oui' : '') : t.value; stamp(d, key); const hp = M.querySelector(`[data-hp="${CSS.escape(key)}"]`); if (hp && FX[key]) hp.innerHTML = hint(f, d, FX[key], prev);
        const x = FX[key]; if (ev.type === 'change' && x && (x.min != null || x.max != null || x.ref || flat(f).some(y => y.ref === key))) rerSoon(); return; }
      if (t.dataset.rr) { const j = +t.dataset.rr, c = t.dataset.c; d.rows[j][c] = t.value; if (!d.ts[j + '.' + c]) d.ts[j + '.' + c] = now(); if (ev.type === 'change' && (c === 'sel_kg' || f.columns.find(x => x.key === c && (x.min != null || x.max != null)))) rerSoon(); return; }
      if (t.dataset.ap) { const [s, j, ck] = t.dataset.ap.split('|'); d.appels[s][+j][ck] = t.value; if (t.tagName === 'TEXTAREA') fitRow(t.closest('tr')); return; }
    };
    M.oninput = onv; M.querySelectorAll('.rcalls tbody tr').forEach(fitRow);
    M.onchange = ev => { const t = ev.target; onv(ev);
      if (t.id === 'rf_type') { return C.go('ronde', t.value, false); }
      if (t.id === 'rf_date') d.date = t.value; if (t.id === 'rf_tech') d.tech = t.value; if (t.id === 'rf_note') d.note = t.value;
      if (t.dataset.req) { const e = C.EQ().find(x => t.value.startsWith(C.eqCode(x))); d.eq[t.dataset.req] = e ? e.id : null; if (t.value && !e) C.toast('Équipement introuvable : choisissez dans la liste'); }
      if (t.dataset.ap && t.dataset.ap.endsWith('probleme_solution')) rerSoon();
    };
    M.onclick = ev => { const b = ev.target.closest('[data-sec],[data-ra],[data-rsave],[data-ac]'); if (!b) return;
      if (b.dataset.sec) { st.closed[k][b.dataset.sec] = !st.closed[k][b.dataset.sec]; const sec = b.closest('.rsec'); sec.classList.toggle('closed'); b.querySelector('.chev').textContent = sec.classList.contains('closed') ? '▸' : '▾'; b.setAttribute('aria-expanded', !sec.classList.contains('closed')); return; }
      const a = b.dataset.ra;
      if (a === 'fold' || a === 'unfold') { f.sections.forEach(s => st.closed[k][s.id] = a === 'fold'); return rer(); }
      if (a === 'csv') return dl(csvOf([snap(k, { ref: 'brouillon', heure: now() })]), `${slug(f.nom)}_${d.date}_${slug(d.tech)}.csv`);
      if (a === 'addrow') { d.rows.push({ nom: '', lieu: null }); return rer(); }
      if (a === 'addcall') { d.appels[b.dataset.s].push({}); return rer(); }
      if (a === 'new' || a === 'clear') return confirmBox(a === 'new' ? `Créer une nouvelle ronde « ${f.nom} » ?` : `Effacer le brouillon de « ${f.nom} » ?`, 'Les valeurs encodées et non enregistrées seront perdues.', () => { delete draft[k]; C.toast(a === 'new' ? 'Nouvelle fiche vide' : 'Brouillon effacé'); renderForm(k); });
      if (b.dataset.ac) { const [s, j] = b.dataset.ac.split('|'); const ap = d.appels[s][+j]; const i = C.addInt({ type: 'Correctif', eq: null, lieu: ap.batiment || '', titre: ap.probleme_solution, bi: ap.bon || null, plan: null, t1: null, sous: 'Dépannage', prio: 'Normale', src: f.nom }); ap.int = C.intCode(i); C.log('Correctif créé depuis une ronde', ap.int); C.toast(`${ap.int} créé`); return rer(); }
      if ('rsave' in b.dataset) save(k);
    };
  }
  function confirmBox(t, p, ok) { $('#modal').innerHTML = `<div class="modal"><div class="sheet"><h2>${esc(t)}</h2><p>${esc(p)}</p><div class="row" style="margin-top:14px"><button class="btn sec" data-x>Annuler</button><span class="sp"></span><button class="btn r" data-y>Confirmer</button></div></div></div>`; $('#modal').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; $('#modal').innerHTML = ''; if ('y' in b.dataset) ok(); }; }
  function snap(k, extra) {
    const f = F(k), d = D(k), fl = flat(f);
    const total = f.layout === 'table' ? d.rows.length * f.columns.length : fl.length;
    const nf = f.layout === 'table' ? d.rows.reduce((s, r) => s + f.columns.filter(c => filled(r[c.key])).length, 0) : fl.filter(x => filled(d.vals[x.key])).length;
    return { form: k, date: d.date, heure: now(), par: d.tech, note: d.note, vals: { ...d.vals }, ts: { ...d.ts }, rows: d.rows.map(r => ({ ...r })), appels: JSON.parse(JSON.stringify(d.appels)), eq: { ...d.eq }, nf, total, alerts: [], ...extra };
  }
  function save(k) {
    const f = F(k), d = D(k), s0 = snap(k, {});
    if (!s0.nf && !Object.values(d.appels).flat().some(a => a.probleme_solution)) return C.toast('Ronde vide : renseignez au moins une valeur');
    let h = d.edit && HIST.find(x => x.id === d.edit);
    if (!h) { seq++; h = { id: (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); })), _new: true, ref: `RD-${C.TODAY.getFullYear()}-${String(seq).padStart(5, '0')}`, ...s0 }; HIST.push(h); }
    else { const al0 = h.alerts, sel0 = h.sel; Object.assign(h, s0, { alerts: al0, sel: sel0, modif: { par: C.me(), at: now() } }); }
    const al = f.layout === 'table' ? check(f, { __rows: d.rows }) : check(f, d.vals);
    al.forEach(a => { if (h.alerts.some(x => x.key === a.key)) return; const eid = a.sec ? (d.eq[a.sec.id] ?? a.sec.eq) : null; const e = C.EQ().find(x => x.id == eid) || null; const an = C.addAnom({ eq: e, txt: `Ronde ${f.nom} : ${a.txt}`, src: h.ref }); h.alerts.push({ key: a.key, txt: a.txt, an: an.id }); });
    if (f.columns?.some(c => c.key === 'sel_kg') && !h.sel) { const kg = h.rows.reduce((s, r) => s + (num(r.sel_kg) || 0), 0), sacs = Math.ceil(kg / 25); if (sacs) { C.OUT.take('SEL-25', sacs, { qui: h.par, src: 'Ronde ' + h.ref }); h.sel = { kg, sacs }; C.log('Sortie de stock', `${sacs} sacs de sel (${fmt(kg)} kg) · ${h.ref}`); } }
    C.log(d.edit ? 'Ronde modifiée' : 'Ronde enregistrée', `${h.ref} · ${f.nom} · ${h.nf}/${h.total}${h.alerts.length ? ' · ' + h.alerts.length + ' hors seuil' : ''}`);
    delete draft[k]; C.toast(`${h.ref} enregistrée${h.alerts.length ? ' · ' + h.alerts.length + ' anomalie(s)' : ''}`); C.go('ronde', h.id, false);
  }

  /* ---------- consultation ---------- */
  function renderOne(id) {
    const h = HIST.find(x => x.id === id); if (!h) return renderList(); const f = F(h.form); if (!f) return renderList();
    const prev = HIST.slice(0, HIST.indexOf(h)).filter(x => x.form === h.form).at(-1);
    const lim = editUntil(f, h), ed = C.lvl('ronde') >= 3 || (C.lvl('ronde') >= 2 && lim && C.iso(C.TODAY) <= lim);
    const eqLab = i => { const e = C.EQ().find(x => x.id == i); return e ? C.eqCode(e) + ' · ' + e.nom : ''; };
    const line = x => { const v = h.vals[x.key]; if (!filled(v)) return ''; const a = num(v), p = prev?.vals[x.key], b = num(p), bad = h.alerts.some(z => z.key === x.key);
      return `<tr><td>${esc(x.label)}</td><td style="${bad ? 'color:var(--bad);font-weight:600' : ''}">${esc(fv(v))}${x.unit ? ' ' + esc(x.unit) : ''}</td><td class="mut">${h.ts?.[x.key] ? esc(h.ts[x.key]) : ''}</td><td class="mut">${filled(p) ? 'préc. ' + esc(fv(p)) + (x.type === 'number' && a != null && b != null ? ` (Δ ${a - b >= 0 ? '+' : ''}${fmt(a - b)})` : '') : ''}</td></tr>`; };
    let body;
    if (f.layout === 'table') body = `<div class="card scroll"><table class="rtab"><thead><tr><th>Installation</th><th>Local</th>${f.columns.map(c => `<th>${esc(c.label)}</th>`).join('')}</tr></thead><tbody>${h.rows.map(r => `<tr><td>${esc(r.nom || '')}</td><td>${esc(C.locCode(r.lieu) || r._loc || '')}</td>${f.columns.map(c => `<td>${esc(fv(r[c.key]))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${h.sel ? `<div class="formula">Sel : ⌈ ${fmt(h.sel.kg)} kg ÷ 25 ⌉ = <b>${h.sel.sacs} sacs</b> sortis du stock</div>` : ''}`;
    else body = f.sections.map(s => { const fl = flat(f).filter(x => x.sec === s); const L = fl.map(line).join(''); const ap = (h.appels?.[s.id] || []).filter(a => a.probleme_solution || a.bon);
      if (!L && !ap.length && !h.eq[s.id]) return ''; return `<div class="card"><h2>${esc(s.title)}</h2>${h.eq[s.id] ? `<p class="mut">Équipement : <button class="lnk" data-eq="${h.eq[s.id]}">${esc(eqLab(h.eq[s.id]))}</button></p>` : ''}${L ? `<table class="otb"><tbody>${L}</tbody></table>` : ''}${ap.map(a => `<div class="item" style="cursor:default"><div class="cat">${esc(a.heure || '—')}</div><div><div class="t">${esc(a.probleme_solution || '')}</div><div class="mut">${[a.bon && 'Bon ' + a.bon, a.tel && 'tél. ' + a.tel, a.batiment, a.int].filter(Boolean).map(esc).join(' · ')}</div></div><span></span></div>`).join('')}</div>`; }).join('');
    $('#main').innerHTML = `<button class="back" data-back>← Rondes</button><h1>${esc(f.nom)}</h1><p class="mut"><b>${esc(h.ref)}</b> · ${C.fr(h.date)} ${esc(h.heure)} · ${esc(h.par)} · ${h.nf} / ${h.total} valeurs${h.note ? ' · ' + esc(h.note) : ''}${h.modif ? ` · modifiée par ${esc(h.modif.par)} à ${esc(h.modif.at)}` : ''}${h.src ? ' · importée de ' + esc(h.src) : ''}</p>
      ${h.alerts.map(a => `<div class="alert bad">Hors seuil : ${esc(a.txt)}${a.an ? ' → anomalie ' + esc(a.an) : ''}</div>`).join('')}
      <div class="row">${ed ? `<button class="btn sec" data-redit>Modifier</button>` : ''}<button class="btn sec" data-rcsv1>⬇ CSV</button>${C.lvl('ronde') < 3 && lim && ed ? `<span class="mut">modifiable jusqu'au ${C.fr(lim)}</span>` : ''}</div>
      ${lim ? `<div class="formula">Modification par les techniciens (${esc(EDIT[f.edit])}) : ${C.fr(h.date)} + ${Math.round((new Date(lim) - new Date(h.date)) / 864e5)} j = <b>${C.fr(lim)}</b></div>` : C.lvl('ronde') < 3 ? '<p class="mut">Cette ronde ne peut être corrigée que par un responsable (règle définie dans Paramètres › Rondes).</p>' : ''}${body}`;
    $('#main').onclick = ev => { if (ev.target.closest('[data-rcsv1]')) return dl(csvOf([h]), `${h.ref}.csv`);
      if (ev.target.closest('[data-redit]')) { draft[h.form] = { date: h.date, tech: h.par, note: h.note || '', vals: { ...h.vals }, ts: { ...(h.ts || {}) }, rows: h.rows.map(r => ({ ...r })), appels: JSON.parse(JSON.stringify(h.appels || {})), eq: { ...h.eq }, edit: h.id, at: null }; C.go('ronde', h.form); } };
  }

  /* ---------- CSV (même format que l'outil V30) ---------- */
  const HEAD = ['id_ronde', 'type_ronde', 'nom_ronde', 'date_ronde', 'technicien', 'note', 'mode', 'section', 'batiment', 'local', 'ligne', 'champ_key', 'champ_label', 'valeur', 'unite', 'date_heure_encodage', 'remarque'];
  const ce = s => { s = String(s ?? ''); return /[;"\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  function csvOf(L) {
    const out = [];
    L.forEach(h => { const f = F(h.form); if (!f) return; const base = { id_ronde: h.ref, type_ronde: h.form, nom_ronde: f.nom, date_ronde: h.date, technicien: h.par, note: h.note || '' };
      if (f.layout === 'table') h.rows.forEach((r, j) => f.columns.forEach(c => out.push({ ...base, mode: 'table', batiment: r.nom, local: C.locCode(r.lieu), ligne: j + 1, champ_key: c.key, champ_label: c.label, valeur: r[c.key] ?? '', unite: c.unit, date_heure_encodage: h.ts?.[j + '.' + c.key] ? h.date + ' ' + h.ts[j + '.' + c.key] : '', remarque: r.remarque || '' })));
      else { flat(f).forEach(x => out.push({ ...base, mode: 'fiche', section: x.sec.title, local: C.locCode(x.sec.lieu), champ_key: x.key, champ_label: x.label, valeur: h.vals[x.key] === true ? 'Oui' : h.vals[x.key] ?? '', unite: x.unit, date_heure_encodage: h.ts?.[x.key] ? h.date + ' ' + h.ts[x.key] : '' }));
        f.sections.filter(s => s.mode === 'appels').forEach(s => (h.appels?.[s.id] || []).forEach((a, j) => CALLC.forEach(([ck, l]) => out.push({ ...base, mode: 'fiche', section: s.title, champ_key: `appel_${j + 1}_${ck}`, champ_label: `Appel ${j + 1} – ${l}`, valeur: a[ck] || '' })))); } });
    return '﻿' + HEAD.join(';') + '\n' + out.map(r => HEAD.map(k => ce(r[k])).join(';')).join('\n') + '\n';
  }
  function dl(txt, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 3000); C.toast('CSV téléchargé : ' + name); }
  function parseCsv(t) { const rows = []; let r = [], c = '', q = false; t = t.replace(/^﻿/, ''); for (let i = 0; i < t.length; i++) { const ch = t[i]; if (q) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; } else if (ch === '"') q = true; else if (ch === ';') { r.push(c); c = ''; } else if (ch === '\n' || ch === '\r') { if (ch === '\r' && t[i + 1] === '\n') i++; r.push(c); rows.push(r); r = []; c = ''; } else c += ch; } if (c || r.length) { r.push(c); rows.push(r); } return rows.filter(x => x.some(Boolean)); }
  async function importCsv(files) {
    let n = 0, skip = 0;
    for (const file of files) { const R = parseCsv(await file.text()); const H = R.shift(); const ix = Object.fromEntries(H.map((h, i) => [h.trim(), i])); if (ix.id_ronde == null || ix.champ_key == null) { skip++; continue; }
      const by = {}; R.forEach(r => { (by[r[ix.id_ronde]] = by[r[ix.id_ronde]] || []).push(r); });
      for (const [rid, L] of Object.entries(by)) { if (HIST.some(h => h.src === rid)) { skip++; continue; } const g = k => L[0][ix[k]] || ''; const form = g('type_ronde'), f = F(form); if (!f) { skip++; continue; }
        const h = { id: 'RD' + (++seq), ref: `RD-${(g('date_ronde') || C.iso(C.TODAY)).slice(0, 4)}-${String(seq).padStart(5, '0')}`, src: rid, form, date: g('date_ronde') || C.iso(C.TODAY), heure: '', par: g('technicien'), note: g('note'), vals: {}, ts: {}, rows: [], appels: {}, eq: {}, alerts: [] };
        L.forEach(r => { const k = r[ix.champ_key], v = r[ix.valeur], ts = (r[ix.date_heure_encodage] || '').slice(11, 16);
          if (g('mode') === 'table' || r[ix.mode] === 'table') { const j = (+r[ix.ligne] || 1) - 1; h.rows[j] = h.rows[j] || { nom: r[ix.batiment], lieu: C.ensureLoc(r[ix.local]) }; if (k !== 'batiment' && k !== 'local' && k !== 'date') h.rows[j][k] = v; if (ts) h.ts[j + '.' + k] = ts; return; }
          const m = k.match(/^appel_(\d+)_(.+)$/); if (m) { const s = f.sections?.find(x => x.mode === 'appels'); if (s && v) { const a = (h.appels[s.id] = h.appels[s.id] || []); a[+m[1] - 1] = a[+m[1] - 1] || {}; a[+m[1] - 1][m[2]] = v; } return; }
          if (v !== '') h.vals[k] = v; if (ts) h.ts[k] = ts; if (ts && (!h.heure || ts < h.heure)) h.heure = ts; });
        Object.keys(h.appels).forEach(s => h.appels[s] = h.appels[s].filter(Boolean)); h.rows = h.rows.filter(Boolean); h.heure = h.heure || '—';
        const fl = flat(f); h.total = f.layout === 'table' ? h.rows.length * f.columns.length : fl.length; h.nf = f.layout === 'table' ? h.rows.reduce((s, r) => s + f.columns.filter(c => filled(r[c.key])).length, 0) : fl.filter(x => filled(h.vals[x.key])).length;
        (f.layout === 'table' ? check(f, { __rows: h.rows }) : check(f, h.vals)).forEach(a => h.alerts.push({ key: a.key, txt: a.txt }));
        HIST.push(h); n++; } }
    HIST.sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure));
    C.log('Import CSV rondes', `${n} ronde(s) importée(s)${skip ? ', ' + skip + ' ignorée(s)' : ''}`); C.toast(`${n} ronde(s) importée(s)${skip ? ' · ' + skip + ' ignorée(s) (déjà importée ou ronde inconnue)' : ''}`); renderList();
  }

  /* ====================== PARAMÈTRES › RONDES ====================== */
  function renderAdmin(ed) {
    const k = st.af && F(st.af) ? st.af : CFG.order[0]; st.af = k; const f = F(k);
    const locs = C.locs(); const locDl = `<datalist id="ra_loc">${locs.map(l => `<option value="${esc(l.code)}">${esc(l.path)}</option>`).join('')}</datalist>`;
    const dis = ed ? '' : 'disabled';
    const I = (p, v, extra = '') => `<input data-p="${p}" value="${esc(v ?? '')}" ${dis} ${extra}>`;
    const N = (p, v) => `<input data-p="${p}" data-t="num" inputmode="decimal" value="${v ?? ''}" ${dis} style="width:70px">`;
    const T = (p, v) => `<select data-p="${p}" ${dis}>${Object.entries(TYPES).map(([t, l]) => `<option value="${t}" ${t === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    const O = (p, v) => `<input data-p="${p}" data-t="list" value="${esc((v || []).join(' | '))}" placeholder="Oui | Non" ${dis}>`;
    const mv = (p, i, n) => ed ? `<span class="gpb"><button class="btn sec s" data-mv="${p}|${i}|-1" ${i ? '' : 'disabled'} aria-label="Monter">↑</button><button class="btn sec s" data-mv="${p}|${i}|1" ${i < n - 1 ? '' : 'disabled'} aria-label="Descendre">↓</button><button class="btn sec s" data-rm="${p}|${i}" style="color:var(--bad)" aria-label="Supprimer">×</button></span>` : '';
    const fieldsTable = (p, L) => `<div class="scroll"><table class="atab"><thead><tr><th>Clé</th><th>Libellé</th><th>Type</th><th>Unité</th><th>Options (séparées par |)</th><th>Indication</th><th>Min</th><th>Max</th><th>Doit être ≥ champ</th><th>Large</th><th></th></tr></thead><tbody>${L.map((x, i) => `<tr><td>${I(`${p}.${i}.key`, x.key, 'style="width:150px"')}</td><td>${I(`${p}.${i}.label`, x.label, 'style="min-width:200px"')}</td><td>${T(`${p}.${i}.type`, x.type)}</td><td>${I(`${p}.${i}.unit`, x.unit, 'style="width:70px"')}</td><td>${['select', 'combo'].includes(x.type) ? O(`${p}.${i}.options`, x.options) : '<span class="mut">—</span>'}</td><td>${I(`${p}.${i}.placeholder`, x.placeholder, 'style="width:120px"')}</td><td>${x.type === 'number' ? N(`${p}.${i}.min`, x.min) : ''}</td><td>${x.type === 'number' ? N(`${p}.${i}.max`, x.max) : ''}</td><td>${x.type === 'number' ? I(`${p}.${i}.ref`, x.ref, 'list="ra_keys" style="width:150px" data-ref="1"') : ''}${x.sauto ? `<button class="btn sec s" data-sval="${p}.${i}" title="Seuil déduit de la fiche papier : cliquez pour le valider">auto · ✓ valider</button>` : ''}</td><td><input type="checkbox" data-p="${p}.${i}.wide" data-t="bool" ${x.wide ? 'checked' : ''} ${dis}></td><td>${mv(p, i, L.length)}</td></tr>`).join('')}</tbody></table></div>${ed ? `<button class="btn sec s" data-add="${p}" style="margin-top:6px">+ Champ</button>` : ''}`;
    const keysDl = `<datalist id="ra_keys">${flat(f).map(x => `<option value="${esc(x.key)}">${esc(x.label)}</option>`).join('')}</datalist>`;
    let body;
    if (f.layout === 'table') body = `<div class="card"><h3>Colonnes</h3><p class="mut">Les colonnes Installation, Bâtiment et Local sont fixes : le bâtiment et le local viennent de Paramètres › Arborescences. « Dernier encodage » est calculé.</p>${fieldsTable('columns', f.columns)}</div>
      <div class="card"><h3>Lignes préremplies (${f.rows.length})</h3><div class="scroll"><table class="atab"><thead><tr><th>Installation</th><th>Local (Paramètres)</th><th>Bâtiment</th>${f.columns.filter(c => c.type === 'text' && c.key !== 'remarque').map(c => `<th>${esc(c.label)}</th>`).join('')}<th>Note</th><th></th></tr></thead><tbody>${f.rows.map((r, i) => `<tr><td>${I(`rows.${i}.nom`, r.nom)}</td><td><input list="ra_loc" data-loc="rows.${i}.lieu" value="${esc(C.locCode(r.lieu))}" ${dis} style="width:110px"></td><td class="mut">${esc(C.locBat(r.lieu))}</td>${f.columns.filter(c => c.type === 'text' && c.key !== 'remarque').map(c => `<td>${I(`rows.${i}.${c.key}`, r[c.key], 'style="width:90px"')}</td>`).join('')}<td>${I(`rows.${i}._note`, r._note)}</td><td>${mv('rows', i, f.rows.length)}</td></tr>`).join('')}</tbody></table></div>${ed ? '<button class="btn sec s" data-addrow style="margin-top:6px">+ Ligne</button>' : ''}</div>`;
    else body = f.sections.map((s, si) => { const p = `sections.${si}`, open = st.aopen[s.id];
      return `<div class="card asec"><div class="row"><button class="rsh" data-aopen="${s.id}" style="flex:1"><span class="rst"><b>${si + 1}. ${esc(s.title)}</b><span class="mut">${{ champs: 'Champs', matrice: 'Matrice', appels: 'Appels' }[s.mode]} · ${s.mode === 'matrice' ? s.rows.length + ' lignes × ' + s.cols.length + ' colonnes' + (s.fields.length ? ' + ' + s.fields.length + ' champs' : '') : s.mode === 'appels' ? (s.lignes || 3) + ' lignes au départ' : s.fields.length + ' champs'}${s.lieu ? ' · local ' + esc(C.locCode(s.lieu)) : ''}</span></span><span class="chev">${open ? '▾' : '▸'}</span></button>${mv('sections', si, f.sections.length)}</div>
      ${open ? `<div class="af2" style="margin-top:8px"><div class="field"><label>Titre</label>${I(p + '.title', s.title)}</div><div class="field"><label>Sous-titre</label>${I(p + '.subtitle', s.subtitle)}</div>
        <div class="field"><label>Local (Paramètres › Arborescences)</label><input list="ra_loc" data-loc="${p}.lieu" value="${esc(C.locCode(s.lieu))}" placeholder="ex. 0Z10" ${dis}><div class="mut">${esc(C.locPath(s.lieu))}</div></div>
        <div class="field"><label>Affichage</label><select data-p="${p}.mode" ${dis}>${[['champs', 'Champs'], ['matrice', 'Matrice (lignes × colonnes)'], ['appels', 'Appels (tableau)']].map(([v, l]) => `<option value="${v}" ${v === s.mode ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="field" style="grid-column:1/-1"><label>Message d'avertissement</label>${I(p + '.warning', s.warning)}</div></div>
        ${s.mode === 'appels' ? `<div class="field" style="max-width:240px"><label>Lignes au départ</label>${N(p + '.lignes', s.lignes)}</div><p class="mut">Colonnes : ${CALLC.map(c => c[1]).join(', ')}. Chaque appel peut devenir un correctif.</p>` : ''}
        ${s.mode === 'matrice' ? `<h4>Colonnes</h4><div class="scroll"><table class="atab"><thead><tr><th>Clé</th><th>Libellé</th><th></th></tr></thead><tbody>${s.cols.map((c, i) => `<tr><td>${I(`${p}.cols.${i}.key`, c.key)}</td><td>${I(`${p}.cols.${i}.label`, c.label)}</td><td>${mv(p + '.cols', i, s.cols.length)}</td></tr>`).join('')}</tbody></table></div>${ed ? `<button class="btn sec s" data-add="${p}.cols">+ Colonne</button>` : ''}
          <h4>Lignes</h4><div class="scroll"><table class="atab"><thead><tr><th>Clé</th><th>Libellé</th><th>Type</th><th>Unité</th><th>Options</th><th>Cible affichée</th><th>Min</th><th>Max</th><th></th></tr></thead><tbody>${s.rows.map((r, i) => `<tr><td>${I(`${p}.rows.${i}.key`, r.key, 'style="width:110px"')}</td><td>${I(`${p}.rows.${i}.label`, r.label)}</td><td>${T(`${p}.rows.${i}.type`, r.type)}</td><td>${I(`${p}.rows.${i}.unit`, r.unit, 'style="width:60px"')}</td><td>${['select', 'combo'].includes(r.type) ? O(`${p}.rows.${i}.options`, r.options) : ''}</td><td>${I(`${p}.rows.${i}.cible`, r.cible)}</td><td>${r.type === 'number' ? N(`${p}.rows.${i}.min`, r.min) : ''}</td><td>${r.type === 'number' ? N(`${p}.rows.${i}.max`, r.max) : ''}</td><td>${mv(p + '.rows', i, s.rows.length)}</td></tr>`).join('')}</tbody></table></div>${ed ? `<button class="btn sec s" data-add="${p}.rows">+ Ligne</button>` : ''}
          <p class="mut">Clé enregistrée = clé de colonne + « _ » + clé de ligne, ex. ${esc(s.cols[0]?.key || 'chaudiere1')}_${esc(s.rows[0]?.key || 'etat')}.</p><h4>Autres champs de la section</h4>` : ''}
        ${s.mode !== 'appels' ? fieldsTable(p + '.fields', s.fields) : ''}` : ''}</div>`; }).join('') + (ed ? '<button class="btn sec" data-addsec>+ Section</button>' : '');
    const nA = Object.values(CFG.forms).reduce((a, g) => a + (g.sections || []).reduce((b, sc) => b + (sc.fields || []).filter(x => x.sauto).length + (sc.rows || []).filter(x => x.sauto).length, 0) + (g.columns || []).filter(x => x.sauto).length, 0);
    const nS = Object.values(CFG.forms).reduce((a, g) => a + flat(g).filter(x => x.min != null || x.max != null || x.ref).length + (g.columns || []).filter(x => x.min != null || x.max != null).length, 0);
    return `<div class="card"><div class="row"><h2 style="flex:1;margin:0">Rondes</h2>${ed ? '<button class="btn" data-ra2="new">+ Nouvelle ronde</button>' : ''}</div>
      <div class="row" style="gap:8px;flex-wrap:wrap;align-items:center;margin-top:6px"><span class="mut">${nS} seuil(s) actif(s)${nA ? ` · <b>${nA} à valider</b> (déduits de la fiche papier, marqués « auto » ci-dessous)` : ' · tous validés'}</span>${nA && ed ? '<button class="btn sec s" data-ra2="valall">✓ Tout valider</button>' : ''}</div>
      <div class="row" style="margin-top:10px"><select id="ra_f" aria-label="Ronde">${CFG.order.map(x => `<option value="${x}" ${x === k ? 'selected' : ''}>${esc(F(x).nom)}</option>`).join('')}</select>${ed ? `<button class="btn sec s" data-ra2="up">↑</button><button class="btn sec s" data-ra2="down">↓</button><button class="btn sec" data-ra2="dup">Dupliquer</button><button class="btn sec" data-ra2="del" style="color:var(--bad)">Supprimer</button>` : ''}</div></div>
      ${locDl}${keysDl}<div class="card"><div class="af2"><div class="field"><label>Nom</label>${I('nom', f.nom)}</div><div class="field"><label>Type de ronde</label><select data-p="layout" ${dis}><option value="fiche" ${f.layout !== 'table' ? 'selected' : ''}>Fiche visuelle</option><option value="table" ${f.layout === 'table' ? 'selected' : ''}>Tableau</option></select></div>
        <div class="field"><label>Source / référence</label>${I('source', f.source)}</div><div class="field"><label>Fréquence</label>${I('freq', f.freq, 'placeholder="ex. Quotidienne 6-14"')}</div>
        <div class="field"><label>Modification par les techniciens après enregistrement</label><select data-p="edit" ${dis}>${Object.entries(EDIT).map(([v, l]) => `<option value="${v}" ${v === f.edit ? 'selected' : ''}>${l}</option>`).join('')}</select></div>${f.edit === 'days' ? `<div class="field"><label>N jours</label>${N('editN', f.editN)}</div>` : ''}</div></div>
      ${body}`;
  }
  const walk = (o, p) => { const a = p.split('.'); const last = a.pop(); for (const x of a) o = o[isNaN(x) ? x : +x]; return [o, isNaN(last) ? last : +last]; };
  function bindAdmin(rer) {
    return {
      change: ev => { const t = ev.target; if (!t.closest('.card') || !(t.dataset.p || t.dataset.loc || t.id === 'ra_f' || t.id === 'ra_imp')) return false;
        if (t.id === 'ra_f') { st.af = t.value; rer(); return true; }
        if (t.id === 'ra_imp') { const fl = t.files[0]; if (fl) fl.text().then(txt => { try { const j = JSON.parse(txt.replace(/^﻿/, '')); if (!j.forms) throw 0; CFG = convert(j); st.af = ''; C.log('Rondes', 'configuration importée (' + Object.keys(j.forms).length + ' rondes)'); C.toast('Configuration importée'); rer(); } catch (e) { C.toast('Fichier JSON invalide : choisissez config-rondes.json'); } }); return true; }
        if (C.lvl('param') < 2) return true; const f = F(st.af);
        if (t.dataset.loc) { const [o, k] = walk(f, t.dataset.loc); o[k] = t.value.trim() ? C.ensureLoc(t.value.trim()) : null; C.log('Rondes', `${f.nom} · local ${t.value}`); rer(); return true; }
        const [o, k] = walk(f, t.dataset.p); let v = t.type === 'checkbox' ? t.checked : t.value;
        if (t.dataset.t === 'num') v = v === '' ? null : num(v); if (t.dataset.t === 'list') v = v.split('|').map(x => x.trim()).filter(Boolean);
        if (k === 'key') { v = slug(v); }
        if (t.dataset.p === 'layout' && v !== f.layout) { if (v === 'table') { f.columns = f.columns || [{ key: 'valeur', label: 'Valeur', type: 'number', unit: '', options: [] }]; f.rows = f.rows || []; } else f.sections = f.sections || [{ id: nsid(), title: 'Section 1', subtitle: '', lieu: null, eq: null, warning: '', mode: 'champs', fields: [] }]; }
        o[k] = v; if (['min', 'max', 'ref'].includes(k)) o.sauto = false; if (k === 'ref') o.cmp = v ? '>=' : '';
        C.log('Rondes', `${f.nom} · ${t.dataset.p} = ${Array.isArray(v) ? v.join('|') : v}`);
        if (['type', 'mode', 'layout', 'edit', 'title', 'nom'].includes(k)) rer(); return true; },
      click: ev => { const b = ev.target.closest('[data-sval],[data-ra2],[data-mv],[data-rm],[data-add],[data-addsec],[data-addrow],[data-aopen]'); if (!b) return false; const f = F(st.af);
        if (b.dataset.aopen) { st.aopen[b.dataset.aopen] = !st.aopen[b.dataset.aopen]; rer(); return true; }
        if (b.dataset.ra2 === 'export') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ appName: 'Mini GMAO · rondes', version: 'GMAO-1', formOrder: CFG.order, forms: Object.fromEntries(Object.entries(CFG.forms).map(([k, g]) => [k, toV30(g)])) }, null, 1)], { type: 'application/json' })); a.download = 'config-rondes.json'; document.body.appendChild(a); a.click(); a.remove(); return true; }
        if (C.lvl('param') < 2) { C.toast('Lecture seule'); return true; }
        if (b.dataset.sval) { const [o, k] = walk(f, b.dataset.sval); o[k].sauto = false; C.log('Rondes', `${f.nom} · seuil ${o[k].label || o[k].key} validé`); rer(); return true; }
        if (b.dataset.ra2 === 'valall') { let n = 0; Object.values(CFG.forms).forEach(g => { [...(g.sections || []).flatMap(sc => [...(sc.fields || []), ...(sc.rows || [])]), ...(g.columns || [])].forEach(x => { if (x.sauto) { x.sauto = false; n++; } }); }); C.log('Rondes', n + ' seuils validés'); C.toast(n + ' seuil(s) validé(s)'); rer(); return true; }
        const a = b.dataset.ra2, i0 = CFG.order.indexOf(st.af);
        if (a === 'new') { const k = 'ronde_' + Date.now().toString(36); CFG.forms[k] = { nom: 'Nouvelle ronde', layout: 'fiche', source: '', freq: '', edit: 'none', editN: 1, sections: [{ id: nsid(), title: 'Informations générales', subtitle: '', lieu: null, eq: null, warning: '', mode: 'champs', fields: [{ key: 'heure_debut', label: 'Heure début', type: 'time', unit: '', options: [], placeholder: '', wide: false, min: null, max: null, ref: '' }] }] }; CFG.order.push(k); st.af = k; C.log('Rondes', 'ronde créée'); rer(); return true; }
        if (a === 'dup') { const k = st.af + '_copie_' + Date.now().toString(36).slice(-3); CFG.forms[k] = JSON.parse(JSON.stringify(f)); CFG.forms[k].nom += ' (copie)'; (CFG.forms[k].sections || []).forEach(s => s.id = nsid()); CFG.order.splice(i0 + 1, 0, k); st.af = k; rer(); return true; }
        if (a === 'del') { confirmBox(`Supprimer la ronde « ${f.nom} » ?`, HIST.some(h => h.form === st.af) ? 'Elle a un historique : elle sera masquée mais ses rondes enregistrées restent consultables.' : 'Elle n\'a pas encore été encodée.', () => { CFG.order.splice(i0, 1); if (!HIST.some(h => h.form === st.af)) delete CFG.forms[st.af]; C.log('Rondes', 'ronde supprimée : ' + f.nom); st.af = ''; rer(); }); return true; }
        if (a === 'up' || a === 'down') { const j = i0 + (a === 'up' ? -1 : 1); if (j < 0 || j >= CFG.order.length) return true; [CFG.order[i0], CFG.order[j]] = [CFG.order[j], CFG.order[i0]]; rer(); return true; }
        if (a === 'reset') { confirmBox('Restaurer la configuration d\'origine (V30) ?', 'Toutes les modifications de structure seront perdues ; l\'historique reste.', () => { CFG = convert(JSON.parse(JSON.stringify(ORIG))); st.af = ''; C.log('Rondes', 'configuration d\'origine restaurée'); rer(); }); return true; }
        if (b.dataset.mv) { const [p, i, d] = b.dataset.mv.split('|'); const [o, k] = walk(f, p); const L = o[k], j = +i + +d; [L[+i], L[j]] = [L[j], L[+i]]; rer(); return true; }
        if (b.dataset.rm) { const [p, i] = b.dataset.rm.split('|'); const [o, k] = walk(f, p); const L = o[k]; confirmBox('Supprimer cet élément ?', `${L[+i].title || L[+i].label || L[+i].nom || L[+i].key || ''}`, () => { L.splice(+i, 1); C.log('Rondes', `${f.nom} · suppression dans ${p}`); rer(); }); return true; }
        if (b.dataset.add) { const [o, k] = walk(f, b.dataset.add); const L = o[k]; const n = L.length + 1; if (/cols$/.test(b.dataset.add)) L.push({ key: 'col' + n, label: 'Colonne ' + n }); else if (/rows$/.test(b.dataset.add)) L.push({ key: 'ligne' + n, label: 'Ligne ' + n, type: 'text', unit: '', options: [], cible: '', min: null, max: null }); else { let key = 'champ_' + n; while (flat(f).some(x => x.key === key) || (f.columns || []).some(x => x.key === key)) key += '_'; L.push({ key, label: 'Nouveau champ', type: 'text', unit: '', options: [], placeholder: '', wide: false, min: null, max: null, ref: '' }); } rer(); return true; }
        if ('addsec' in b.dataset) { const s = { id: nsid(), title: 'Nouvelle section', subtitle: '', lieu: null, eq: null, warning: '', mode: 'champs', fields: [] }; f.sections.push(s); st.aopen[s.id] = true; rer(); return true; }
        if ('addrow' in b.dataset) { f.rows.push({ nom: 'Nouvelle ligne', lieu: null }); rer(); return true; }
        return false; }
    };
  }
  function toV30(g) {
    const fx = x => ({ key: x.key, label: x.label, type: x.type, ...(x.unit ? { unit: x.unit } : {}), ...(x.options?.length ? { options: ['', ...x.options] } : {}), ...(x.placeholder ? { placeholder: x.placeholder } : {}), ...(x.min != null ? { min: x.min } : {}), ...(x.max != null ? { max: x.max } : {}), ...(x.ref ? { ref: x.ref, cmp: x.cmp } : {}) });
    if (g.layout === 'table') return { nom: g.nom, layout: 'table', source: g.source, columns: [{ key: 'batiment', label: 'Bâtiment', type: 'select' }, { key: 'local', label: 'Local', type: 'select' }, ...g.columns.map(fx), { key: 'date', label: 'Date', type: 'date', auto: 'lastEncodedForLine' }], defaultRows: g.rows.map(r => ({ ...r, batiment: r.nom, local: C.locCode(r.lieu), lieu: undefined })), buildings: [...new Set(g.rows.map(r => r.nom))], locals: Object.fromEntries(g.rows.map(r => [r.nom, [C.locCode(r.lieu)]])), edit: g.edit };
    return { nom: g.nom, layout: 'fiche', source: g.source, edit: g.edit, sections: g.sections.map(s => ({ title: s.title, subtitle: s.subtitle, local: C.locCode(s.lieu), warning: s.warning || undefined, fields: s.mode === 'appels' ? [...Array(s.lignes || 3)].flatMap((_, j) => CALLC.map(([ck, l, t]) => ({ key: `appel_${j + 1}_${ck}`, label: `Appel ${j + 1} – ${l}`, type: t === 'bat' ? 'text' : t, callRow: j + 1, callCol: ck }))) : s.mode === 'matrice' ? [...s.cols.flatMap(c => s.rows.map(r => fx({ ...r, key: c.key + '_' + r.key, label: c.label + ' – ' + r.label }))), ...s.fields.map(fx)] : s.fields.map(fx) })) };
  }

  const render = p => !p ? renderList() : F(p) ? renderForm(p) : renderOne(p);

  /* B3.10 : Ronde du soir, Ronde du samedi et GTC/QOP construites d'après les fiches papier.
     Appliqué une seule fois, et uniquement aux rondes encore vides (structure de départ V30). */
  const isEmptyForm = g => g && g.layout !== 'table' && (g.sections || []).length === 2 && g.sections[0].title === 'Informations générales' && g.sections[0].subtitle === 'Structure de départ à adapter';
  const Fd = (key, label, type = 'text', o = {}) => ({ cmp: '', key, max: o.max ?? null, min: o.min ?? null, ref: '', type, unit: o.unit || '', wide: !!o.wide, label, sauto: o.min != null || o.max != null, options: o.opts || (type === 'select' ? ['Oui', 'Non'] : []), placeholder: o.ph || '' });
  const Rw = (key, label, type, o = {}) => ({ ph: o.ph || '', key, max: o.max ?? null, min: o.min ?? null, type, unit: o.unit || '', cible: o.cible || '', label, sauto: o.min != null || o.max != null, options: o.opts || [] });
  const Sec = (title, mode, x = {}) => ({ eq: null, id: '', lieu: x.lieu || null, mode, title, fields: x.fields || [], warning: x.warning || '', subtitle: x.subtitle || '', ...(x.cols ? { cols: x.cols, rows: x.rows } : {}), ...(x.lignes ? { lignes: x.lignes } : {}), ...(x.cibleLabel ? { cibleLabel: x.cibleLabel } : {}) });
  function newForms(M) {
    const cl = o => JSON.parse(JSON.stringify(o));
    /* section de la Ronde du matin qui contient le champ (ou la colonne) donné : on reprend sa version actuelle */
    const fromM = (key, edit) => { const sc = (M && M.sections || []).find(sc => (sc.fields || []).some(x => x.key === key) || (sc.cols || []).some(c => c.key === key) || (sc.mode === key)); if (!sc) return null; const c = cl(sc); if (edit) edit(c); return c; };
    const head = team => fromM('heure_controle', c => { c.subtitle = 'C.H.U. Brugmann site Victor Horta – Centrale d’énergie – ' + team; c.fields = c.fields.filter(x => x.key !== 'nom_rondeur'); });
    const YN = ['Oui', 'Non'], KEY = { opts: ['Auto', 'Off', 'On'] }, BAT = { opts: ['Vert', 'Rouge'] }, OKN = { opts: ['OK', 'NOK'] };
    const ye = Sec('Bâtiment YE – groupes électrogènes', 'champs', { subtitle: 'Clé sur auto (off / on : pas OK) · batteries : vert OK, rouge pas OK', fields: [
      Fd('ye_d1_cle', 'D1 – clé', 'select', KEY), Fd('ye_d1_heures', 'D1 – heures de service', 'number', { unit: 'h' }), Fd('ye_d1_batt1', 'D1 – batterie 1', 'select', BAT), Fd('ye_d1_batt2', 'D1 – batterie 2', 'select', BAT),
      Fd('ye_d2_cle', 'D2 – clé', 'select', KEY), Fd('ye_d2_heures', 'D2 – heures de service', 'number', { unit: 'h' }), Fd('ye_d2_batt1', 'D2 – batterie 1', 'select', BAT), Fd('ye_d2_batt2', 'D2 – batterie 2', 'select', BAT),
      Fd('ye_mazout', 'Réservoir mazout', 'number', { unit: 'L' })] });
    const gaz = (p, bat, o2min, rack) => Sec('Gaz médicaux – le long du bât. ' + bat, 'champs', { fields: [
      Fd(p + '_en_service', 'Batterie en service', 'select', { opts: ['Gauche', 'Droite'] }), Fd(p + '_remplace', 'Remplacé', 'checkbox'),
      Fd(p + '_n2o_gauche', 'N2O batterie gauche', 'number', { unit: 'bar', min: 12, max: 60, ph: '[min 12 bar - max 60 bar]' }), Fd(p + '_n2o_droite', 'N2O batterie droite', 'number', { unit: 'bar', min: 12, max: 60, ph: '[min 12 bar - max 60 bar]' }),
      Fd(p + '_n2o_reserve', 'N2O réserve', 'number', { unit: 'bar', min: 50, max: 60, ph: '[min 50 bar - max 60 bar]' }), Fd(p + '_pression_reseau', 'Pression du réseau', 'number', { unit: 'bar', min: 3.5, ph: '[min 3,5 bar]' }),
      Fd(p + '_bouteille_ref', 'Nouvelle bouteille – réf.', 'text', { ph: 'N2O PQ3' }), Fd(p + '_bouteille_exp', 'Nouvelle bouteille – expiration', 'text'), Fd(p + '_etancheite', 'Étanchéité OK', 'select'),
      Fd(p + '_stock_plein', 'Stock plein', 'number', { unit: 'bouteilles', min: 3, ph: '[>2]' }),
      Fd(p + '_o2_contenu', 'O2 contenu du réservoir', 'number', { unit: '%', min: o2min, ph: `[min ${o2min}%]` }), Fd(p + '_o2_depart', 'O2 pression départ réseau', 'number', { unit: 'bar', min: 8, ph: '[min 8 bar]' }),
      ...(rack ? [Fd(p + '_o2_rack', 'O2 pression rack de réserve', 'number', { unit: 'bar', min: 150, ph: '[min 150 bar]' }), Fd(p + '_glace', 'Glace éliminée sur l’échangeur', 'select'), Fd(p + '_changement_echangeur', 'Changement d’échangeur', 'select')] : [])] });
    const labo = Sec('LABO V+2', 'champs', { fields: [
      Fd('labo_adou_dh', 'Adoucisseur', 'number', { unit: '°dH', max: 0, ph: '[0°dH]' }), Fd('labo_adou_sacs', 'Adoucisseur – remplissage sacs', 'number', { unit: 'sacs' }), Fd('labo_adou_niveau', 'Adoucisseur – niveau', 'number', { unit: '%', min: 80, ph: '[>80%]' }), Fd('labo_testomat', 'Testomat', 'select', OKN),
      Fd('labo_osmoseur', 'Osmoseur', 'number', { unit: 'µS/cm', max: 50, ph: '[<50µS/cm]' }), Fd('labo_bache', 'Niveau bâche', 'number', { unit: '%' }), Fd('labo_edi', 'EDI', 'select', OKN),
      Fd('labo_naoh_cond', 'Après NaOH', 'number', { unit: 'µS/cm', max: 5, ph: '[<5µS/cm]' }), Fd('labo_naoh_niveau', 'Niveau NaOH', 'number', { unit: '%', min: 20, ph: '[>20%] → remplir et diluer' })] });
    const appels = () => fromM('appels') || Sec('Appels / problèmes / solutions', 'appels', { lignes: 5, subtitle: 'Lister tous les appels – ajouter une ligne si nécessaire' });
    const fin = (key, label) => { const c = fromM('signature_en_ordre') || Sec('Remarques finales', 'champs', { fields: [Fd('remarques_finales', 'Remarques : alarmes Desigo, fuites, problèmes, actions, commandes', 'textarea', { wide: true }), Fd('signature_en_ordre', 'Signature - en ordre', 'select')] });
      c.fields = c.fields.filter(x => !/^controle_\d+h$/.test(x.key)); c.fields.push(Fd(key, label, 'select')); return c; };
    const chauf = () => fromM('cogen_marche'), chaud = () => fromM('chaudiere1'), vase = () => fromM('vase_exp_remplissage');
    const P = [['p1', 'P1 · Sortie adoucisseurs Quadruplex'], ['p2', 'P2 · Sortie adoucisseurs Osmoseur'], ['p3', 'P3 · Collecteur eau adoucie'], ['p4', 'P4 · Collecteur eau chaude'], ['p5', 'P5 · Cuve tampon eau osmosée'], ['p6', 'P6 · Sortie mixbed eau osmosée'], ['p7', 'P7 · Collecteur 1 eau osmosée'], ['p8', 'P8 · Collecteur 2 eau osmosée'], ['p9', 'P9 · Pression']].map(([key, label]) => ({ key, label }));
    const steri = Sec('STERILI LT-2C', 'champs', { fields: [
      Fd('st_adou1_dh', 'ADOU1 (ECS / machines)', 'number', { unit: '°dH', max: 0, ph: '[0°dH]' }), Fd('st_adou1_sacs', 'ADOU1 – remplissage sacs', 'number', { unit: 'sacs' }), Fd('st_adou1_niveau', 'ADOU1 – niveau', 'number', { unit: '%', min: 80, ph: '[>80%]' }),
      Fd('st_adou2_dh', 'ADOU2 (osmose)', 'number', { unit: '°dH', max: 0, ph: '[0°dH]' }), Fd('st_adou2_sacs', 'ADOU2 – remplissage sacs', 'number', { unit: 'sacs' }), Fd('st_adou2_niveau', 'ADOU2 – niveau', 'number', { unit: '%', min: 80, ph: '[>80%]' }),
      Fd('st_bache_verte', 'Niveau bâche verte', 'number', { unit: '%' }), Fd('st_osmoseur', 'Osmoseur : test', 'number', { unit: 'µS/cm', max: 5, ph: '[<5µS/cm] → permuter mixbed, mettre affiche + commander' })] });
    const steriP = Sec('STERILI LT-2C – points de test', 'matrice', { cols: P, rows: [Rw('cond', 'Conductivité', 'number', { unit: 'µS/cm', cible: 'µS/cm' }), Rw('durete', 'Dureté', 'number', { unit: '°dH', cible: '°dH' })] });
    const z14 = fromM('traitement_dh', c => { c.mode = 'champs'; delete c.cols; delete c.rows; });
    const soir = { nom: 'Ronde du soir', freq: 'équipe 13:30 - 21:30', source: '', sections: [head('Équipe 13:30 - 21:30'), chauf(), chaud(), vase(), ye, gaz('gk', 'K', 25, true), gaz('gc', 'C', 60, false), steri, steriP, cl(labo), appels(), fin('controle_22h', 'Infos transmises à l’équipe du matin')] };
    const sam = { nom: 'Ronde du samedi', freq: 'équipe 07:00 - 15:00', source: '', sections: [head('Équipe samedi 07:00 - 15:00'), chauf(), fromM('det_gaz_ch1'), chaud(), vase(), fromM('det_gaz_local_compteur'), fromM('0zc_fuite_eau'), fromM('1zc_fuite_eau'), z14, fromM('adoucisseur_ecs_adou1'), fromM('compresseurs_pression'), cl(ye), gaz('gk', 'K', 25, true), gaz('gc', 'C', 60, false), cl(labo), appels(), fin('controle_14h', 'Infos transmises à l’équipe suivante')] };
    const VC = [{ key: 'v', label: 'V', type: 'checkbox' }, { key: 'rem', label: 'Remarque – action', type: 'text' }];
    const it = (key, bat, page, crit) => Rw(key, (bat ? bat + ' · ' : '') + page, 'checkbox', { cible: crit });
    const gtc = { nom: 'Ronde GTC et QOP', freq: 'matin 06:30 - 14:00', source: '', sections: [
      Sec('Contrôle prioritaire GTC', 'matrice', { subtitle: 'Cocher V quand la page GTC est vérifiée · criticité = délai d’intervention', cibleLabel: 'Criticité', cols: VC, rows: [
        it('z_prod_chaud', 'Z', 'Prod chaud Chaudières / Cogen', '3h'), it('z_transport', 'Z', 'Transport : pompes Z', '3h'), it('z_air_med', 'Z', 'Air comprimé médical', '2h'), it('x_salle_it', 'X', 'Salle IT', '1h'),
        it('x_coll_eg', 'X', 'Collecteur eau glacée X', '1h'), it('x_prod_eg', 'X', 'Prod eau glacée X (+ free-chilling)', '2h'), it('k_gaz_med', 'K', 'Gaz médicaux K/C', '1h'), it('e_rmn2', 'E', 'Coll froid RMN circ7 RMN2', '2h'),
        it('e_rmn1', 'E', 'Coll froid RMN circ10 RMN1', '2h'), it('eaeb_c11', 'EAEB', 'Coll froid EB circ11 vers E', '2h'), it('eaeb_scanner', 'EAEB', 'Coll froid EB circ10 scanner', '2h'), it('eaeb_c5', 'EAEB', 'Coll froid EB C5 bât V, C4 UPS', '2h'),
        it('eaeb_mf', 'EAEB', 'MF1 et 2 EB', '2h'), it('elem_mf1el', 'ELEM', 'MF1EL', '2h'), it('elem_gpge', 'ELEM', 'GPGE10.4', '4h'), it('ed_fluides', 'ED', 'Fluides méd. + chambre froide', '4h'),
        it('eg_mf', 'EG', 'MF EG', '4h'), it('ej_vaccum', 'EJ', 'Vacuum centrale EJ-2', '1h'), it('j_gp_pharma', 'J', 'GP Pharma', '4h'), it('px_com', 'PX', 'Com PX', '')] }),
      Sec('En cas de microcoupure, en plus en priorité', 'matrice', { subtitle: 'À remplir uniquement après une microcoupure', cibleLabel: 'Criticité', cols: VC, rows: [
        it('mc_tgbt', 'EN', 'Tous les TGBT OK ? (sur place), en particulier HV, Y', ''), it('mc_cogen', 'Z', 'Redémarrage cogen', ''), it('mc_brand', 'ED', 'Brand (booster on → reset PC pompier)', ''), it('mc_gp0ed', 'ED', 'GP 0ED arrêt ou pas → PC pompier', ''),
        it('mc_pv', 'Elec', 'Compteurs panneaux PV', ''), it('mc_froid', '', 'Froid', ''), it('mc_chaud', '', 'Chaud', ''), it('mc_ventil', '', 'Ventil', ''), it('mc_ecs', '', 'ECS', '')] }),
      Sec('Remarques', 'champs', { fields: [Fd('gtc_remarques', 'Remarques – actions', 'textarea', { wide: true })] })] };
    const fix = g => { g.sections = g.sections.filter(Boolean).map((sc, i) => ({ ...sc, id: 's' + (i + 1) })); return g; };
    return { ronde_soir: fix(soir), ronde_samedi: fix(sam), ronde_gtc_qop: fix(gtc) };
  }
  function migrate310() {
    if (C.lvl('param') < 2) return false; const N = newForms(CFG.forms.ronde_matin); let n = 0;
    Object.keys(N).forEach(k => { const g = CFG.forms[k]; if (!isEmptyForm(g) || g._m310) return; Object.assign(g, N[k], { layout: 'fiche', _m310: true }); n++; C.log('Rondes', `${g.nom} : structure créée d’après la fiche papier (B3.10)`); });
    return n > 0;
  }

  /* B3.8 : ajustements de la Ronde du matin, appliqués une seule fois (structure uniquement : l'historique n'est pas touché) */

  /* B3.11 : la ronde GTC et QOP est séparée en « Ronde GTC » et « Ronde QOP » (feuille des salles du quartier opératoire) */
  function qopForm() {
    const T = { type: 'number', unit: '°C' }, N = (key, label, o = {}) => ({ key, label, ...o });
    const room = (key, label, ge, skip) => Rw(key, label, 'number', { cible: ge, ...(skip ? {} : {}) });
    const R1 = [['a', 'A · Vasculaire', 'GP/GE 1'], ['b', 'B · Spoedgevallen', 'GP/GE 2'], ['c', 'C · Cardiologie', 'GP/GE 3'], ['d', 'D · Orthopédie', 'GP/GE 4'], ['e', 'E · Plastische Heelkunde', 'GP/GE 5', ['test']], ['g', 'G · Spijsstelsel', 'GP/GE 7', ['hmi', 'test']], ['i', 'I · Urologie', 'GP/GE 9', ['hmi', 'test']], ['reveil', 'Réveil', 'GP/GE 10', ['press', 'hmi', 'statut', 'test']]]
      .map(([k, l, g, sk]) => ({ ...room(k, l, g), sauto: false, ...(sk ? { skip: sk } : {}) }));
    const R2 = [['j', 'J · One day', 'GP/GE 28'], ['k', 'K · One day', 'GP/GE 29'], ['l', 'L · One day', 'GP/GE 11']].map(([k, l, g]) => ({ ...room(k, l, g), sauto: false }));
    const C1 = [N('tp_mes', 'T° pulsion mesurée', { ...T, min: 17, max: 21 }), N('tp_cons', 'T° pulsion consigne', T), N('vit', 'Vitesse', { type: 'number', unit: 'm/s' }),
      N('press', 'Surpression / dépression', { type: 'select', options: ['Surpression', 'Dépression'] }), N('hmi', 'HMI / GTC', { type: 'select', options: ['HMI', 'GTC'] }),
      N('statut', 'Statut actuel', { type: 'combo', options: ['Ready', 'Stand by', 'Stop', 'Com'] }), N('test', 'Test écran à distance', { type: 'select', options: ['OK', 'NOK'] }), N('com', 'Commentaires', { type: 'text' })];
    const C2 = [N('tp_mes', 'T° pulsion mesurée', { ...T, min: 17, max: 21 }), N('vit', 'Vitesse ou ΔP', { type: 'number', unit: 'm/s ou Pa' }), N('te_mes', 'T° extraction mesurée', { ...T, min: 17, max: 21 }), N('te_cons', 'T° extraction consigne', T),
      N('pot', 'Position potentiomètre', { type: 'number', unit: '-3/+3', min: -3, max: 3 }), N('inter', 'Position interrupteur salle QOP', { type: 'text' }), N('com', 'Commentaires', { type: 'text' })];
    const g = { nom: 'Ronde QOP', freq: 'matin 06:30 - 14:00', source: '', layout: 'fiche', edit: 'none', editN: 1, _m311: true, sections: [
      Sec('Salles d’opération', 'matrice', { cols: C1, rows: R1, cibleLabel: 'GP/GE', subtitle: 'Consigne pulsion : entre 17 °C et 21 °C', warning: 'En cas de souci technique, la Régie contacte le bloc opératoire via le desk, joignable 24h/24 au 72336 ou 72337.' }),
      Sec('One day', 'matrice', { cols: C2, rows: R2, cibleLabel: 'GP/GE', subtitle: 'Consigne extraction : entre 17 °C et 21 °C' }),
      Sec('Remarques', 'champs', { fields: [Fd('qop_remarques', 'Remarques – actions', 'textarea', { wide: true })] })] };
    g.sections.forEach((sc, i) => sc.id = 's' + (i + 1)); return g;
  }
  function migrate311() {
    if (C.lvl('param') < 2) return false; let ch = false;
    const gtc = CFG.forms.ronde_gtc_qop; if (gtc && gtc.nom === 'Ronde GTC et QOP') { gtc.nom = 'Ronde GTC'; ch = true; C.log('Rondes', 'Ronde GTC et QOP renommée « Ronde GTC » (B3.11)'); }
    if (!CFG.forms.ronde_qop) { CFG.forms.ronde_qop = qopForm(); const i = CFG.order.indexOf('ronde_gtc_qop'); if (i >= 0) CFG.order.splice(i + 1, 0, 'ronde_qop'); else CFG.order.push('ronde_qop'); ch = true; C.log('Rondes', 'Ronde QOP créée d’après la feuille papier (B3.11)'); }
    return ch;
  }
  function migrate() { const a = migrate38(), b = migrate310(), c = migrate311(); return a || b || c; }
  function migrate38() {
    const f = CFG.forms.ronde_matin; if (!f || f._m38 || C.lvl('param') < 2 || f.layout === 'table') return false;
    f.source = ''; f.freq = 'équipe 6:30 - 14:30';
    (f.sections || []).forEach(sc => {
      if (sc.mode === 'appels') sc.lignes = 5;
      if (sc.fields) sc.fields = sc.fields.filter(x => x.key !== 'nom_rondeur');
      (sc.fields || []).forEach(x => { if (x.key === 'controle_14h') x.label = 'Infos transmises à la personne du soir'; });
    });
    f._m38 = true; C.log('Rondes', 'Ronde du matin : ajustements B3.8 (titre, 5 lignes d\'appels, champ Nom retiré, libellé 14 h)'); return true;
  }
  return { migrate, flat, num, F, _dump: () => CFG, _hist: () => HIST, init, render, renderAdmin, bindAdmin, forEq: e => HIST.filter(h => Object.values(h.eq || {}).some(x => x == e.id)) };
})();
