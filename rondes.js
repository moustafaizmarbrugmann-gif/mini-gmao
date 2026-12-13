/* Mini GMAO – rondes : reprise complète de l'outil Rondes techniques V30
   Encodage (fiche visuelle / tableau), brouillon, horodatage par champ, sections repliables, matrices (chaudières, produits),
   appels, seuils, historique, export / import CSV, et paramétrage complet dans Paramètres › Rondes. */
window.RND = (() => {
  /* bouton ± : garde le clavier ouvert, inverse le signe puis prévient la saisie (enregistrement et seuils comme une frappe) */
  document.addEventListener('wheel', () => { const a = document.activeElement; if (a && a.type === 'number' && a.closest('.rnum')) a.blur(); }, { passive: true });
  document.addEventListener('pointerdown', ev => { if (ev.target.closest('[data-rpm]')) ev.preventDefault(); }, true);
  document.addEventListener('click', ev => { const b = ev.target.closest('[data-rpm]'); if (!b) return; ev.preventDefault(); const i = b.parentElement.querySelector('input'); if (!i || i.disabled) return;
    const v = i.value.trim(); if (!v) { i.focus(); return; } i.value = v.startsWith('-') || v.startsWith('−') ? v.slice(1) : '-' + v; i.focus(); try { if (i.type !== 'number') i.setSelectionRange(i.value.length, i.value.length); } catch (e) {}
    i.dispatchEvent(new Event('input', { bubbles: true })); if (i.value !== '-') i.dispatchEvent(new Event('change', { bubbles: true })); }, true);
  const K = k => !!(window.can && window.can(k)); /* B3.17 : droits détaillés */
  let C, $, esc;
  const HIST = []; let seq = 0; const draft = {}; const st = { f: '', cur: '', closed: {}, af: '', aopen: {}, oosOpen: {}, clip: null, h: { f: '', d1: '', d2: '', q: '', p: 0 }, e: { mode: 'mois', y: 0, m: 0, f: '', t: '' } };
  let CFG = { order: [], forms: {} }, ORIG = null;
  const TYPES = { text: 'Texte', number: 'Nombre', select: 'Liste', combo: 'Liste + saisie libre', checkbox: 'Case à cocher', textarea: 'Texte long', time: 'Heure', date: 'Date' };
  const EDIT = { none: 'Non (responsable uniquement)', day: 'Le jour même', friday: "Jusqu'au vendredi suivant", days: 'Pendant N jours' };
  const CALLC = [['heure', 'Heure', 'time'], ['bon', 'n° de bon', 'text'], ['tel', 'n° de tél.', 'text'], ['batiment', 'Bâtiment', 'bat'], ['probleme_solution', 'Problème et solution', 'textarea']];
  const init = ctx => { C = ctx; ({ $, esc } = ctx); if (ctx.rcfg) { CFG = ctx.rcfg; ORIG = null; HIST.length = 0; HIST.push(...(ctx.hist || [])); seq = HIST.length; bkClean(); return; } ORIG = JSON.parse(JSON.stringify(C.D().rondes)); CFG = convert(ORIG); };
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
  const flat = f => f.layout === 'table' ? [] : f.sections.flatMap(s => s.mode === 'matrice' ? [...s.cols.flatMap(c => s.rows.filter(r => !na(r, c)).map(r => ({ ...r, ...cov(r, c), key: c.key + '_' + r.key, label: c.label + ' – ' + (r.bat ? r.bat + ' · ' : '') + r.label, sec: s }))), ...s.fields.map(x => ({ ...x, sec: s }))] : s.mode === 'appels' ? [] : s.fields.map(x => ({ ...x, sec: s })));
  const lastOf = (k, before) => HIST.filter(h => h.form === k && h !== before && h.etat !== 'En cours' && h.etat !== 'Annulée').at(-1);

  /* ---------- brouillon ---------- */
  function D(k) {
    if (!draft[k]) { const f = F(k); draft[k] = { date: C.iso(C.TODAY), tech: C.me(), note: '', vals: {}, ts: {}, rows: f.layout === 'table' ? f.rows.map(r => ({ ...r })) : [], appels: {}, eq: {}, edit: null, at: null };
      flat(f).filter(x => /^(nom|nom_rondeur|technicien|agent)$/i.test(x.key) || /^nom$/i.test(x.label)).forEach(x => { draft[k].vals[x.key] = C.me(); draft[k].ts[x.key] = now(); });
      if (f.layout !== 'table') f.sections.filter(s => s.mode === 'appels').forEach(s => { draft[k].appels[s.id] = [...Array(s.lignes || 3)].map(() => ({})); }); }
    return draft[k];
  }
  const filled = v => v !== '' && v != null && v !== false;
  /* consigne « si hors seuil » d'un champ : message au technicien, case à cocher, texte ajouté à l'anomalie */
  const oosOf = (f, key) => { const x = flat(f).find(y => y.key === key); return x && x.oos && (x.oos.msg || x.oos.ck || x.oos.an) ? x.oos : null; };
  const anTxt = (f, vals, a) => { const o = oosOf(f, a.key); let t = `Ronde ${f.nom} : ${a.txt}`; if (o) { if (o.an) t += ' · ' + o.an; if (o.ck) t += ` · ${o.ck} : ${vals[a.key + '__ok'] === 'Oui' ? 'fait' : 'pas fait'}`; } return t; };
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
  function perSet(v) { const t = new Date(C.TODAY), d = new Date(t);
    if (v === 'tout') { st.h.d1 = st.h.d2 = ''; } else if (v === 'auj') { st.h.d1 = st.h.d2 = C.iso(t); } else { if (v === '7' || v === '30') d.setDate(d.getDate() - (+v - 1)); if (v === 'mois') d.setDate(1); if (v === 'an') { d.setMonth(0); d.setDate(1); } st.h.d1 = C.iso(d); st.h.d2 = C.iso(t); }
        $('#rh_d1').value = st.h.d1; $('#rh_d2').value = st.h.d2; st.h.p = 0; drawHist(); }
  function renderList() {
    autoFinish();
    const ed = C.lvl('ronde') >= 2, today = C.iso(C.TODAY);
    $('#main').innerHTML = `<div class="row"><h1 style="flex:1">Rondes</h1>${K('ronde.param') ? '<button class="btn sec" data-rgo="param">⚙ Paramétrer les rondes</button>' : ''}</div>${banner()}
    <div class="list">${CFG.order.filter(k => F(k)).map(k => { const f = F(k), n = f.layout === 'table' ? f.rows.length + ' lignes × ' + f.columns.length + ' colonnes' : f.sections.length + ' sections · ' + flat(f).length + ' champs', l = lastOf(k), r = runAny(k), rs = r ? stateOf(r) : null, dn = doneOf(k, today);
      return `<button class="item" data-ronde="${esc(k)}"><div class="cat">${f.layout === 'table' ? 'TAB' : 'R'}</div><div><div class="t">${esc(f.nom)}</div><div class="mut">${n}${f.freq ? ' · ' + esc(f.freq) : ''}${l ? ` · dernière : ${C.fr(l.date)} ${esc(l.heure)} (${esc(l.par)})` : ''}</div></div>${rs === 'En cours' ? '<span class="tag s-cours">en cours</span>' : rs === 'En pause' ? '<span class="tag s-att">en pause</span>' : dn ? '<span class="tag s-real">faite aujourd\'hui</span>' : '<span></span>'}</button>`; }).join('')}</div>
    <div class="card"><div class="hhead"><h2>Données · historique</h2><div class="hbtn"><button class="btn sec" data-rblank>🖨 Fiches vierges</button><button class="btn sec" data-rprintall>🖨 Imprimer la sélection</button><button class="btn sec" data-rxls>⬇ Export Excel</button><button class="btn sec" data-rcsv>⬇ Export CSV</button></div></div>
    <div class="hfil"><label>Ronde<select id="rh_f"><option value="">Toutes les rondes</option>${CFG.order.filter(F).map(k => `<option value="${k}" ${k === st.h.f ? 'selected' : ''}>${esc(F(k).nom)}</option>`).join('')}</select></label><label>Du<input type="date" id="rh_d1" value="${esc(st.h.d1)}"></label><label>Au<input type="date" id="rh_d2" value="${esc(st.h.d2)}"></label><label class="hq">Mot-clé<input id="rh_q" type="search" value="${esc(st.h.q)}" placeholder="Technicien, note, référence, valeur…"></label></div>
    <div class="row rh-perb" style="gap:6px;margin-top:6px;flex-wrap:wrap"><span class="mut">Période :</span>${[['auj', 'Aujourd\'hui'], ['7', '7 jours'], ['30', '30 jours'], ['mois', 'Ce mois'], ['an', 'Cette année'], ['tout', 'Tout']].map(([v, l]) => `<button class="btn sec s" data-rper="${v}">${l}</button>`).join('')}</div>
    <label class="rh-pers">Période<select id="rh_per" onchange="this.value&&window.RND&&RND.perSet(this.value)"><option value="">Choisir une période…</option>${[['auj', 'Aujourd\'hui'], ['7', '7 derniers jours'], ['30', '30 derniers jours'], ['mois', 'Ce mois'], ['an', 'Cette année'], ['tout', 'Tout']].map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label>
    <div id="rh_list"></div></div>`;
    drawHist(); if (window.ANA) ANA.tabs('rel');
    const M = $('#main');
    if (!K('ronde.rel')) M.querySelector('.list')?.remove();
    if (!K('ronde.hist')) M.querySelector('.hhead')?.closest('.card')?.remove();
    [['data-rblank', 'blank'], ['data-rprintall', 'print'], ['data-rxls', 'export'], ['data-rcsv', 'export']].forEach(([a, k]) => { if (!K('ronde.hist.' + k)) M.querySelector('[' + a + ']')?.remove(); });
    M.onchange = ev => { const t = ev.target; if (t.id === 'rh_f') st.h.f = t.value; if (t.id === 'rh_d1') st.h.d1 = t.value; if (t.id === 'rh_d2') st.h.d2 = t.value; if (/^rh_[fd]/.test(t.id)) { st.h.p = 0; drawHist(); } };
    M.oninput = ev => { if (ev.target.id === 'rh_q') { st.h.q = ev.target.value; st.h.p = 0; clearTimeout(st.qt); st.qt = setTimeout(drawHist, 200); } };
    M.onclick = ev => { if (ev.target.closest('[data-rgo]')) return C.go('param', { tab: 'Rondes' });
      if (ev.target.closest('[data-rprintall]')) return printMany();
      if (ev.target.closest('[data-rcsv]')) { const L = histFiltered(); if (!L.length) return C.toast('Aucune ronde à exporter'); return dl(csvOf(L.slice().reverse()), `rondes_${st.h.f || 'toutes'}_${C.iso(C.TODAY)}.csv`); }
      const pg = ev.target.closest('[data-rpg]'); if (pg) { st.h.p = +pg.dataset.rpg; drawHist(); return $('#rh_list').scrollIntoView({ block: 'start' }); }
      const pr = ev.target.closest('[data-rper]'); if (pr) return perSet(pr.dataset.rper);
      if (ev.target.closest('[data-rblank]')) return printBlank();
      if (ev.target.closest('[data-rxls]')) return exportXlsx(); };
  }
  /* historique : filtres (ronde, période, mot-clé) et pages de 10 */
  function histFiltered() {
    const { f, d1, d2 } = st.h, q = st.h.q.trim().toLowerCase();
    return HIST.filter(h => h.etat !== 'Annulée' && (!f || h.form === f) && (!d1 || h.date >= d1) && (!d2 || h.date <= d2) && (!q || [h.ref, h.par, whoTxt(h), h.note, F(h.form)?.nom, h.src, C.fr(h.date), ...Object.values(h.vals || {}), ...Object.values(h.appels || {}).flat().map(a => a && a.probleme_solution)].filter(Boolean).join(' ').toLowerCase().includes(q)))
      .sort((a, b) => (b.date + (b.heure || '')).localeCompare(a.date + (a.heure || '')));
  }
  function drawHist() {
    const box = $('#rh_list'); if (!box) return; const L = histFiltered(), n = L.length, P = 10, pages = Math.max(1, Math.ceil(n / P)); st.h.p = Math.max(0, Math.min(st.h.p, pages - 1)); const p = st.h.p, V = L.slice(p * P, p * P + P);
    const nums = [...new Set([0, p - 2, p - 1, p, p + 1, p + 2, pages - 1])].filter(x => x >= 0 && x < pages).sort((a, b) => a - b);
    const pager = pages > 1 ? `<div class="row" style="justify-content:center;gap:6px;margin-top:12px;flex-wrap:wrap"><button class="btn sec s" data-rpg="${p - 1}" ${p ? '' : 'disabled'} aria-label="Page précédente">◀</button>${nums.map((x, i) => `${i && x - nums[i - 1] > 1 ? '<span class="mut">…</span>' : ''}<button class="btn ${x === p ? '' : 'sec'} s" data-rpg="${x}" ${x === p ? 'aria-current="page"' : ''}>${x + 1}</button>`).join('')}<button class="btn sec s" data-rpg="${p + 1}" ${p < pages - 1 ? '' : 'disabled'} aria-label="Page suivante">▶</button></div>` : '';
    box.innerHTML = `<p class="mut" style="margin:10px 0 6px">${n} ronde${n > 1 ? 's' : ''}${n ? ` · ${p * P + 1} à ${Math.min(n, (p + 1) * P)}` : ''}${pages > 1 ? ` · page ${p + 1} / ${pages}` : ''}</p><div class="list">${V.map(h => { const rs = stateOf(h);
      return `<button class="item" data-ronde="${esc(h.etat === 'En cours' ? h.form : h.id)}"><div class="cat">${F(h.form)?.layout === 'table' ? 'TAB' : 'R'}</div><div><div class="t">${esc(F(h.form)?.nom || h.form)} · ${C.fr(h.date)} ${esc(h.heure)}</div><div class="mut"><b style="color:var(--ink)">${esc(whoTxt(h))}</b> · ${esc(h.ref || '…')} · ${h.nf} / ${h.total} valeurs${h.note ? ' · ' + esc(h.note) : ''}${h.src ? ' · ' + esc(h.src) : ''}${h.sel ? ' · ' + h.sel.sacs + ' sacs de sel' : ''}</div></div>${rs === 'En cours' ? '<span class="tag s-cours">en cours</span>' : rs === 'En pause' ? '<span class="tag s-att">en pause</span>' : h.alerts.length ? `<span class="tag s-retard">${h.alerts.length} hors seuil</span>` : '<span class="tag s-real">OK</span>'}</button>`; }).join('') || '<p class="mut">Aucune ronde ne correspond aux filtres.</p>'}</div>${pager}`;
  }

  /* ---------- démarrer / pause / reprendre / terminer : la ronde est une intervention de maintenance ---------- */
  const intOf = h => h && h.int ? (C.INT() || []).find(i => i.id === h.int) : null;
  /* état d'une ronde : celui de son intervention (une pause ou une fin depuis l'écran Interventions s'applique à la ronde) */
  function stateOf(h) {
    if (!h) return null; if (h.etat === 'Annulée') return 'Annulée'; if (h.etat !== 'En cours') return 'Terminée';
    const i = intOf(h); if (!i) return 'En cours'; const e = (i.etat && i.etat[0]) || '';
    if (/^Réalis|^Clôtur/.test(e)) return 'Terminée'; if (/^Annul/.test(e)) return 'Annulée';
    const s = i.sessions && i.sessions.at(-1); return s && !s.fin ? 'En cours' : 'En pause';
  }
  const runAny = k => HIST.filter(h => h.form === k && h.etat === 'En cours').sort((a, b) => a.date.localeCompare(b.date))[0];
  const doneOf = (k, date) => HIST.find(h => h.form === k && h.date === date && h.etat !== 'En cours' && h.etat !== 'Annulée');
  const spent = i => (i.sessions || []).reduce((t, x) => t + ((x.fin || Date.now()) - x.deb), 0);
  /* personnes ayant travaillé sur la ronde : temps de chacune = somme de ses sessions */
  const parts = (h, i) => { const m = new Map(); if (h && h.par) m.set(h.par, 0); (i && i.sessions || []).forEach(x => (x.qui && x.qui.length ? x.qui : [h.par]).forEach(q => m.set(q, (m.get(q) || 0) + ((x.fin || Date.now()) - x.deb)))); return [...m.entries()].filter(([n]) => n); };
  const whoTxt = h => { const P = parts(h, intOf(h)); return P.length ? P.map(p => p[0]).join(', ') : (h.par || '—'); };
  const hm = ms => { const m = Math.max(0, Math.round(ms / 6e4)); return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`; };
  const dt = v => { if (!v) return '—'; const d = new Date(v); return isNaN(d) ? '—' : d.toLocaleDateString('fr-BE', { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' }); };
  const uuid = () => crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });
  /* équipement « Ronde » propre à chaque type de ronde : il porte l'historique de ses interventions */
  function eqRonde(f) {
    const nom = 'Ronde · ' + f.nom; let e = C.EQ().find(x => x.cat === 'Ronde' && x.nom === nom);
    if (!e) { const lieu = (f.sections || []).find(x => x.lieu)?.lieu ?? null; e = C.addEqRaw({ nom, cat: 'Ronde', statut: 'Actif', lieu }); C.log('Équipement créé', nom); }
    return e;
  }
  /* ---------- B3.27 : protection des saisies (hors réseau, connexion expirée, plusieurs appareils) ----------
     Chaque champ est comparé à sa « base » (dernière valeur connue du serveur) : modifié ici → on le garde ; sinon → on prend la valeur du serveur.
     Les saisies sont aussi copiées sur l'appareil (localStorage) jusqu'à la fin de la ronde, et remises si la ronde revient vide. */
  const SEP = '\u0001', BK = 'gmao_rd_';
  function FL(o) { const m = {}, put = (p, v) => { if (v !== undefined && v !== null && v !== '') m[p] = v; };
    Object.entries(o.vals || {}).forEach(([k, v]) => put('v' + SEP + k, v)); Object.entries(o.ts || {}).forEach(([k, v]) => put('t' + SEP + k, v)); Object.entries(o.eq || {}).forEach(([k, v]) => put('e' + SEP + k, v));
    (o.rows || []).forEach((r, j) => Object.entries(r || {}).forEach(([c, v]) => put('r' + SEP + j + SEP + c, v)));
    Object.entries(o.appels || {}).forEach(([s0, a]) => (a || []).forEach((r, j) => Object.entries(r || {}).forEach(([c, v]) => put('a' + SEP + s0 + SEP + j + SEP + c, v)))); return m; }
  function setP(d, p, v) { const [t, a, b, c] = p.split(SEP), del = v === undefined;
    if (t === 'v' || t === 't' || t === 'e') { const o = t === 'v' ? (d.vals = d.vals || {}) : t === 't' ? (d.ts = d.ts || {}) : (d.eq = d.eq || {}); if (del) delete o[a]; else o[a] = v; return; }
    if (t === 'r') { d.rows = d.rows || []; while (d.rows.length <= +a) d.rows.push({}); if (del) delete d.rows[+a][b]; else d.rows[+a][b] = v; return; }
    if (t === 'a') { d.appels = d.appels || {}; const L = d.appels[a] = d.appels[a] || []; while (L.length <= +b) L.push({}); if (del) delete L[+b][c]; else L[+b][c] = v; } }
  function refreshDraft(k, h) { const d = draft[k]; if (!d || !h || d.run !== h.id) return 0; d.base = d.base || {}; d.orig = d.orig || {}; const H = FL(h), L = FL(d); let n = 0;
    new Set([...Object.keys(H), ...Object.keys(L), ...Object.keys(d.base)]).forEach(p => { const loc = L[p], b = d.base[p];
      if (loc !== b && !(p in d.orig)) d.orig[p] = b === undefined ? null : b; /* valeur du serveur au moment de la saisie ici */
      if (loc === b) { if (H[p] !== loc) { setP(d, p, H[p]); n++; } if (H[p] === undefined) delete d.base[p]; else d.base[p] = H[p]; }
      else if (H[p] === loc) { if (loc === undefined) delete d.base[p]; else d.base[p] = loc; } });
    return n; }
  const bkSave = (k, h) => { try { const d = draft[k]; if (d && h) localStorage.setItem(BK + h.id, JSON.stringify({ form: k, at: Date.now(), L: FL(d), base: d.base || {}, orig: d.orig || {} })); } catch (e) { } };
  const bkLoad = id => { try { return JSON.parse(localStorage.getItem(BK + id) || 'null'); } catch (e) { return null; } };
  const bkDel = id => { try { localStorage.removeItem(BK + id); } catch (e) { } };
  function bkClean() { try { Object.keys(localStorage).filter(x => x.startsWith(BK)).forEach(x => { const id = x.slice(BK.length), v = bkLoad(id), h = HIST.find(y => String(y.id) === id);
    if (!v || Date.now() - (v.at || 0) > 3 * 864e5 || (HIST.length && h && h.etat !== 'En cours')) bkDel(id); }); } catch (e) { } }
  function fromRec(k, h) {
    const f = F(k); draft[k] = { date: h.date, tech: h.par, note: h.note || '', vals: { ...(h.vals || {}) }, ts: { ...(h.ts || {}) }, rows: (h.rows && h.rows.length ? h.rows : (f.layout === 'table' ? f.rows : [])).map(r => ({ ...r })), appels: JSON.parse(JSON.stringify(h.appels || {})), eq: { ...(h.eq || {}) }, edit: null, at: null, run: h.id };
    if (f.layout !== 'table') f.sections.filter(x => x.mode === 'appels').forEach(x => { const a = draft[k].appels[x.id] = draft[k].appels[x.id] || []; while (a.length < (x.lignes || 3)) a.push({}); });
    const d = draft[k], H = FL(h); d.base = { ...H };
    /* saisies gardées sur l'appareil et pas encore arrivées sur le serveur : on les remet */
    const bk = bkLoad(h.id); let n = 0;
    /* règle : un champ saisi ici est remis si le serveur ne l'a pas (vide) ou n'a pas changé depuis la saisie (pas modifié par quelqu'un d'autre) */
    if (bk && h.etat === 'En cours') { d.orig = { ...(bk.orig || {}) }; Object.keys(d.orig).forEach(p => { const loc = (bk.L || {})[p], o = d.orig[p] === null ? undefined : d.orig[p];
      if (loc !== H[p] && (H[p] === undefined || H[p] === o)) { setP(d, p, loc); n++; } }); }
    if (n) setTimeout(() => { push(k); try { typeof SYNC !== 'undefined' && SYNC.run(); } catch (e) { } C.toast(`${n} valeur(s) saisie(s) sur cet appareil récupérée(s) et renvoyée(s)`); }, 50);
    /* ronde perdue (refusée, annulée…) mais saisies gardées sur l'appareil : on propose de les reprendre dans la nouvelle ronde */
    if (!bk && h.etat === 'En cours') { let orphan = null; try { orphan = Object.keys(localStorage).filter(x => x.startsWith(BK)).map(x => ({ id: x.slice(BK.length), v: bkLoad(x.slice(BK.length)) }))
        .filter(o => o.v && o.v.form === k && o.id !== String(h.id) && Date.now() - (o.v.at || 0) < 18 * 36e5 && !HIST.some(y => String(y.id) === o.id && y.etat === 'En cours') && Object.keys(o.v.L || {}).some(p => p.startsWith('v' + SEP) || p.startsWith('r' + SEP) || p.startsWith('a' + SEP))).sort((x, y) => y.v.at - x.v.at)[0]; } catch (e) { }
      if (orphan) setTimeout(() => { const t = new Date(orphan.v.at).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' }); const H2 = FL(h), m = Object.entries(orphan.v.L || {}).filter(([p, v]) => /^[vrae]\u0001/.test(p) && H2[p] !== v && !/^v\u0001(nom|nom_rondeur|technicien|agent)$/i.test(p));
        if (m.length && confirm(`${m.length} valeur(s) de « ${F(k)?.nom || k} » saisie(s) sur cet appareil à ${t} n'ont pas été enregistrées.\n\nOK = les reprendre dans cette ronde · Annuler = les oublier`)) { const d2 = draft[k]; if (d2 && d2.run === h.id) { m.forEach(([p, v]) => setP(d2, p, v)); push(k); try { typeof SYNC !== 'undefined' && SYNC.run(); } catch (e) { } C.toast(`${m.length} valeur(s) reprise(s)`); try { C.go('ronde', k, false); } catch (e) { } } }
        bkDel(orphan.id); }, 300); }
  }
  /* la ronde en cours reçoit chaque saisie : elle est enregistrée sur le serveur et peut être reprise d'un autre appareil */
  function push(k) { const d = draft[k]; if (!d || !d.run) return; const h = HIST.find(x => x.id === d.run); if (!h) return; refreshDraft(k, h); const s0 = snap(k, {}); Object.assign(h, { date: d.date, par: d.tech, note: d.note, vals: s0.vals, ts: s0.ts, rows: s0.rows, appels: s0.appels, eq: s0.eq, nf: s0.nf, total: s0.total }); bkSave(k, h); }
  function attachRun(k) {
    const d0 = draft[k]; if (d0 && d0.edit) return null;
    let h = d0 && d0.run && HIST.find(x => x.id === d0.run && x.etat === 'En cours');
    if (h) refreshDraft(k, h); /* valeurs saisies ailleurs : affichées, sans toucher à ce qui est modifié ici */
    if (!h) { if (d0 && d0.run) { if (!HIST.some(x => x.id === d0.run)) bkSave(k, { id: d0.run }); delete draft[k]; } h = runAny(k); if (h) fromRec(k, h); }
    if (!h) return null; const s0 = stateOf(h);
    if (s0 === 'Terminée') { finalize(h, true); return null; }
    if (s0 === 'Annulée') { h.etat = 'Annulée'; delete draft[k]; C.log('Ronde annulée', `${h.ref} · intervention annulée`); return null; }
    return h;
  }
  function autoFinish() { HIST.filter(h => h.etat === 'En cours').forEach(h => { const s0 = stateOf(h); if (s0 === 'Terminée') finalize(h, true); else if (s0 === 'Annulée') { h.etat = 'Annulée'; if (draft[h.form] && draft[h.form].run === h.id) delete draft[h.form]; } }); }
  function start(k) {
    const f = F(k), d = D(k);
    if (!K('ronde.rel.start')) return C.toast('Votre profil ne permet pas de démarrer une ronde');
    const ex = HIST.find(h => h.form === k && h.date === d.date && h.etat === 'En cours'); if (ex) { fromRec(k, ex); return renderForm(k); }
    const dn = doneOf(k, d.date); if (dn) return confirmBox(`${f.nom} du ${C.fr(d.date)} est déjà faite`, `${dn.ref || 'Ronde'} par ${dn.par}. Une seule ronde par jour : vous pouvez la consulter et la corriger.`, () => C.go('ronde', dn.id), 'Ouvrir la ronde', 'btn');
    const e = eqRonde(f), t = now();
    const i = C.addInt({ type: 'Préventif', sous: 'Ronde', eq: e, titre: `${f.nom} du ${C.fr(d.date)}`, lieu: '', plan: d.date, t1: d.tech, cin: t, prio: 'Normale', sessions: [{ deb: Date.now(), qui: [d.tech] }], etat: ['En cours', 's-cours'] });
    seq++; const s0 = snap(k, {});
    const h = { id: uuid(), _new: true, ref: `RD-${d.date.slice(0, 4)}-${String(seq).padStart(5, '0')}`, ...s0, heure: t, alerts: [], etat: 'En cours', int: i.id, debut: new Date().toISOString(), fin: null };
    HIST.push(h); d.run = h.id;
    C.log('Ronde démarrée', `${f.nom} du ${C.fr(d.date)} · ${C.intCode(i)}`); C.toast(`Ronde démarrée · intervention ${C.intCode(i)}`); renderForm(k);
  }
  /* fin de ronde : anomalies pour les valeurs hors seuil, intervention réalisée */
  function finalize(h, auto, k) {
    if (!h) return; const f = F(h.form); if (!f) return; if (k) push(k);
    h.etat = 'Terminée'; h.fin = h.fin || new Date().toISOString(); if (!h.heure) h.heure = now();
    const al = f.layout === 'table' ? check(f, { __rows: h.rows }) : check(f, h.vals);
    al.forEach(a => { if (h.alerts.some(x => x.key === a.key)) return; const eid = a.sec ? ((h.eq || {})[a.sec.id] ?? a.sec.eq) : null; const e = C.EQ().find(x => x.id == eid) || null; const an = C.addAnom({ eq: e, txt: anTxt(f, h.vals, a), src: h.ref }); h.alerts.push({ key: a.key, txt: a.txt, an: an.id }); });
    if (f.columns?.some(c => c.key === 'sel_kg') && !h.sel) { const kg = h.rows.reduce((t, r) => t + (num(r.sel_kg) || 0), 0), sacs = Math.ceil(kg / 25); if (sacs) { C.OUT.take('SEL-25', sacs, { qui: h.par, src: 'Ronde ' + h.ref }); h.sel = { kg, sacs }; C.log('Sortie de stock', `${sacs} sacs de sel (${fmt(kg)} kg) · ${h.ref}`); } }
    const i = intOf(h);
    if (i && !auto) { const x = i.sessions.at(-1); if (x && !x.fin) x.fin = Date.now(); if (!/^Réalis|^Clôtur/.test((i.etat && i.etat[0]) || '')) { i.etat = ['Réalisée', 's-real']; i.real = C.iso(C.TODAY); } }
    C.log('Ronde terminée', `${h.ref} · ${f.nom} · ${h.nf}/${h.total}${h.alerts.length ? ' · ' + h.alerts.length + ' hors seuil' : ''}${auto ? ' · terminée depuis l\'intervention' : ''}`);
    if (draft[h.form] && draft[h.form].run === h.id) delete draft[h.form]; bkDel(h.id);
    if (!auto) { C.toast(`${h.ref} terminée${i ? ' · ' + C.intCode(i) + ' réalisée' : ''}${h.alerts.length ? ' · ' + h.alerts.length + ' anomalie(s)' : ''}`); C.go('ronde', h.id, false); }
  }
  function runBar(h, rs, ed0) {
    const i = intOf(h), ls = i && i.sessions && i.sessions.at(-1), other = rs === 'En cours' && ls && !ls.fin && ls.qui && ls.qui.length && !ls.qui.includes(C.me()) ? ls.qui.join(', ') : '', P = parts(h, i);
    return `<div class="rrun"><span class="tag ${rs === 'En cours' ? 's-cours' : 's-att'}">${rs === 'En cours' ? '● En cours' : '⏸ En pause'}</span><span class="mut">démarrée le ${dt(h.debut)} par ${esc(h.par)}${i ? ` · intervention <button class="lnk" data-int="${esc(i.id)}">${esc(C.intCode(i))}</button> · temps passé = ${P.length > 1 ? P.map(p => esc(p[0]) + ' ' + hm(p[1])).join(' + ') + ' = ' : 'Σ des sessions = '}<b>${hm(spent(i))}</b>` : ''}${other ? ` · <b>en cours par ${esc(other)}</b>` : ''}</span><span class="sp"></span>${ed0 ? (other ? (K('ronde.rel.take') ? '<button class="btn" data-ra="take">Reprendre à mon nom</button>' : '') + '<button class="btn sec" data-ra="pause">⏸ Pause</button>' : rs === 'En cours' ? '<button class="btn sec" data-ra="pause">⏸ Pause</button>' : '<button class="btn" data-ra="resume">▶ Reprendre</button>') : ''}</div>${rs === 'En pause' ? '<p class="mut" style="margin:6px 0 0">Ronde en pause : la saisie est bloquée jusqu\'à la reprise.</p>' : ''}`;
  }

  /* ---------- encodage ---------- */
  /* B3.21 : valeur de la ronde précédente sous une case de tableau, avec l'écart */
  const pvc = (pv, v, ty) => { if (!filled(pv) || ty === 'checkbox' || ty === 'textarea') return ''; const a = num(v), b = num(pv); return `<div class="rpv" title="Valeur de la ronde précédente">préc. ${esc(fv(pv))}${ty === 'number' && a != null && b != null ? ` · Δ ${a - b >= 0 ? '+' : ''}${fmt(a - b)}` : ''}</div>`; };
  const hint = (f, d, x, prev) => { if (!prev) return ''; const v = prev.vals[x.key]; if (!filled(v) || x.type === 'textarea' || x.type === 'time') return ''; const a = num(d.vals[x.key]), b = num(v); return `préc. ${esc(fv(v))}${x.unit ? ' ' + esc(x.unit) : ''}${x.type === 'number' && a != null && b != null ? ` · <b>Δ = ${fmt(a)} − ${fmt(b)} = ${a - b >= 0 ? '+' : ''}${fmt(a - b)}</b>` : ''}`; };
  function input(x, v, ed, attr) {
    const a = `${attr} ${ed ? '' : 'disabled'} aria-label="${esc(x.label)}"`;
    if (x.type === 'select') return `<select ${a}><option value=""></option>${(x.options || []).map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    if (x.type === 'combo') return `<input ${a} enterkeyhint="next" value=""${esc(v || '')}" list="dl_${esc(x.key)}" placeholder="${esc(x.placeholder || 'Choisir ou encoder')}"><datalist id="dl_${esc(x.key)}">${(x.options || []).map(o => `<option value="${esc(o)}">`).join('')}</datalist>`;
    if (x.type === 'textarea') return `<textarea ${a} rows="3" placeholder="${esc(x.placeholder || '')}">${esc(v || '')}</textarea>`;
    if (x.type === 'checkbox') return x.inTable ? `<label class="rck rck-t" title="${esc(x.label || '')}"><input type="checkbox" ${a} ${v === 'Oui' || v === true ? 'checked' : ''} aria-label="${esc(x.label || 'Cocher')}"></label>` : `<label class="rck"><input type="checkbox" ${a} ${v === 'Oui' || v === true ? 'checked' : ''}><span>Cocher</span></label>`;
    /* B3.20 (essai) : champ « nombre » → la tablette affiche un pavé numérique avec le signe − ; une ancienne valeur non numérique (ex. « 0°dH ») reste en champ texte pour rester visible */
    const isN = x.type === 'number', sv = String(v ?? '').trim(), nOk = isN && (sv === '' || /^[-−]?\d+([.,]\d+)?$/.test(sv));
    const inp = `<input ${a} enterkeyhint="next" value=""${esc(nOk ? sv.replace(',', '.').replace('−', '-') : (v || ''))}" type="${x.type === 'time' ? 'time' : x.type === 'date' ? 'date' : nOk ? 'number' : 'text'}" ${nOk ? 'step="any" lang="fr"' : isN ? 'inputmode="decimal"' : ''} placeholder="${esc(x.placeholder || (x.min != null || x.max != null ? (x.min != null ? 'min ' + fmt(x.min) : '') + (x.min != null && x.max != null ? ' – ' : '') + (x.max != null ? 'max ' + fmt(x.max) : '') : ''))}">`;
    /* B3.19 : le pavé décimal des tablettes n'a pas de signe moins → bouton ± qui inverse le signe */
    return x.type === 'number' && ed ? `<span class="rnum">${inp}<button type="button" class="rpm" data-rpm tabindex="-1" aria-label="Changer le signe (positif / négatif)">±</button></span>` : inp;
  }
  function box(f, d, x, prev, ed, bad) {
    return `<div class="rf${x.wide ? ' rf-w' : ''}${bad.has(x.key) ? ' rf-bad' : ''}"><div class="rf-l"><label>${esc(x.label)}</label>${x.unit ? `<span class="unit">${esc(x.unit)}</span>` : ''}</div>${input(x, d.vals[x.key], ed, `data-rk="${esc(x.key)}"`)}${bad.has(x.key) && x.oos && (x.oos.msg || x.oos.ck) ? `<div class="roos">${x.oos.msg ? `<b>${esc(x.oos.msg)}</b>` : ''}${x.oos.ck ? `<label class="rck"><input type="checkbox" data-rk="${esc(x.key)}__ok" ${d.vals[x.key + '__ok'] === 'Oui' ? 'checked' : ''} ${ed ? '' : 'disabled'}> ${esc(x.oos.ck)}</label>` : ''}</div>` : ''}<div class="rf-f"><span data-hp="${esc(x.key)}">${hint(f, d, x, prev)}</span><span class="rts" data-ts="${esc(x.key)}">${d.ts[x.key] ? 'encodé ' + esc(d.ts[x.key]) : ''}</span></div></div>`;
  }
  /* B3.41 : smartphone — en-tête replié, sommaire des sections, tableaux en cartes par ligne */
  const PH = () => innerWidth < 700;
  function tocOpen(k) {
    const f = F(k), d = D(k); document.querySelectorAll('.rtoc').forEach(x => x.remove());
    const el = document.createElement('div'); el.className = 'rtoc'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Sections de la ronde');
    const sec = f.sections.map(s => { const keys = s.mode === 'matrice' ? [...s.cols.flatMap(c => s.rows.filter(r => !na(r, c)).map(r => c.key + '_' + r.key)), ...s.fields.map(x => x.key)] : s.mode === 'appels' ? [] : s.fields.map(x => x.key);
      const nf = s.mode === 'appels' ? (d.appels[s.id] || []).filter(a => a.probleme_solution || a.bon).length : keys.filter(x => filled(d.vals[x])).length, tot = s.mode === 'appels' ? (d.appels[s.id] || []).length : keys.length;
      return `<button class="rtoc-i" data-tocs="${esc(s.id)}"><span>${esc(s.title)}</span><span class="tag ${nf && nf === tot ? 's-real' : nf ? 's-cours' : 's-plan'}">${nf} / ${tot}</span></button>`; }).join('');
    el.innerHTML = `<div class="rtoc-b"><div class="row" style="align-items:center"><b style="font-size:17px">Sections</b><span class="sp"></span><button class="btn sec s" data-tocx>✕ Fermer</button></div><div class="rtoc-l">${sec}</div></div>`;
    el.addEventListener('click', ev => { const b = ev.target.closest('[data-tocs],[data-tocx]'); if (!b && ev.target !== el) return; el.remove(); if (!b || b.dataset.tocx != null) return;
      const id = b.dataset.tocs; st.closed[k][id] = false; const h = document.querySelector(`.rsh[data-sec="${CSS.escape(id)}"]`); if (!h) return; const sc = h.closest('.rsec'); if (sc.classList.contains('closed')) h.click(); setTimeout(() => sc.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30); });
    document.body.appendChild(el);
  }
  function renderForm(k) {
    const f = F(k), run = attachRun(k), rs = run ? stateOf(run) : null, d = D(k), prev = d.edit ? lastOf(k, HIST.find(h => h.id === d.edit)) : lastOf(k, run), ed0 = K('ronde.rel.m'), ed = ed0 && (!!d.edit || rs === 'En cours'), edH = ed0 && !run;
    st.cur = k; st.closed[k] = st.closed[k] || {};
    const al = f.layout === 'table' ? check(f, { __rows: d.rows }) : check(f, d.vals), bad = new Set(al.map(a => a.key));
    const people = C.people(); const eqDl = `<datalist id="rd_eq">${C.EQ().filter(e => e.statut !== 'Démonté').map(e => `<option value="${esc(C.eqCode(e) + ' · ' + e.nom)}">`).join('')}</datalist>`;
    const eqLab = i => { const e = C.EQ().find(x => x.id == i); return e ? C.eqCode(e) + ' · ' + e.nom : ''; };
    const hcol = PH() && (run || d.edit) && !st.hdOpen;
    const head = `<div class="card rhead${hcol ? ' rcol' : ''}">${PH() && (run || d.edit) ? `<button class="rhsum" data-ra="hd" aria-expanded="${!hcol}"><span><b>${esc(C.fr(d.date))}</b> · ${esc(d.tech || '')}${d.note ? ' · ' + esc(d.note) : ''}</span><span class="chev">${hcol ? '▸ modifier' : '▾'}</span></button>` : ''}<div class="rmeta"><div class="field"><label for="rf_type">Type de ronde</label><select id="rf_type">${CFG.order.filter(F).map(x => `<option value="${x}" ${x === k ? 'selected' : ''}>${esc(F(x).nom)}</option>`).join('')}</select></div>
      <div class="field"><label for="rf_date">Date de ronde</label><input id="rf_date" type="date" value="${esc(d.date)}" ${edH || d.edit ? '' : 'disabled'}></div>
      <div class="field"><label for="rf_tech">Technicien</label><select id="rf_tech" ${edH || d.edit ? '' : 'disabled'}>${window.PERS && PERS.sortNames ? PERS.sortNames([...new Set([d.tech, ...PERS.all().map(p => p.aff)])].filter(Boolean), [d.tech]).map(p => PERS.nameOpt(p, d.tech)).join('') : [...new Set([d.tech, ...people])].filter(Boolean).map(p => `<option ${p === d.tech ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></div>
      <div class="field" style="grid-column:1/-1"><label for="rf_note">Note facultative</label><input id="rf_note" value="${esc(d.note)}" placeholder="Ex : ronde normale, contrôle complémentaire…" ${ed0 ? '' : 'disabled'}></div></div>
      ${d.edit ? '' : run ? runBar(run, rs, ed0) : K('ronde.rel.start') ? `<div class="rstart"><button class="btn big" data-ra="start">▶ Démarrer la ronde</button><span class="mut">La saisie s'ouvre au démarrage. Une intervention de maintenance est créée et vous est attribuée${Object.keys(d.vals).length > 1 ? ' ; les valeurs déjà notées dans ce brouillon sont reprises' : ''}.</span></div>` : ''}
      <div class="row" style="margin-top:10px">${ed0 && !run && !d.edit && Object.keys(d.vals).length > 1 ? '<button class="btn sec" data-ra="clear">Effacer brouillon</button>' : ''}${f.layout !== 'table' ? '<button class="btn sec" data-ra="fold">Tout replier</button><button class="btn sec" data-ra="unfold">Tout déplier</button>' : ''}<button class="btn sec" data-ra="csv">⬇ CSV</button></div>
      <p class="mut" style="margin:8px 0 0">${d.edit ? 'Modification de ' + esc(HIST.find(h => h.id === d.edit)?.ref) + ' · ' : run ? 'Chaque saisie est enregistrée : la ronde peut être reprise depuis un autre appareil.' : ''}${prev ? ` · valeurs précédentes : ${C.fr(prev.date)} ${esc(prev.heure)} (${esc(prev.par)})` : ''}</p></div>`;
    let body;
    if (f.layout === 'table' && PH() && d.rows.length) {
      st.trow = st.trow || {}; const j = Math.min(Math.max(0, st.trow[k] || 0), d.rows.length - 1); st.trow[k] = j; const r = d.rows[j];
      const done = rr => f.columns.filter(c => !c.fixe).every(c => filled(rr[c.key])), nd = d.rows.filter(done).length;
      const fieldRow = c => `<div class="rf${bad.has(c.key + '#' + j) ? ' rf-bad' : ''}"><div class="rf-l"><label>${esc(c.label)}</label>${c.unit ? `<span class="unit">${esc(c.unit)}</span>` : ''}</div>${input(c, r[c.key], ed, `data-rr="${j}" data-c="${esc(c.key)}"`)}</div>`;
      body = `<div class="card rtcard"><div class="rtnav"><button class="btn sec" data-ra="trow" data-d="-1" ${j ? '' : 'disabled'} aria-label="Ligne précédente">←</button><select class="rtsel" data-rtj aria-label="Aller à la ligne">${d.rows.map((x, i) => `<option value="${i}" ${i === j ? 'selected' : ''}>${i + 1}. ${esc(x.nom || '')}${done(x) ? ' ✓' : ''}</option>`).join('')}</select><button class="btn sec" data-ra="trow" data-d="1" ${j < d.rows.length - 1 ? '' : 'disabled'} aria-label="Ligne suivante">→</button></div>
        <div class="rtprog"><b>Ligne ${j + 1} / ${d.rows.length}</b> · ${nd} complète(s)</div>
        <h3 style="margin:6px 0 2px">${esc(r.nom || '')}</h3><div class="mut">${esc([C.locBat(r.lieu), C.locCode(r.lieu)].filter(Boolean).join(' · '))}${r._note ? ' · ' + esc(r._note) : ''}</div>
        <div class="rgrid">${f.columns.map(fieldRow).join('')}</div>
        ${j < d.rows.length - 1 ? `<button class="btn big" data-ra="trow" data-d="1" style="width:100%;margin-top:10px">Ligne suivante →</button>` : ''}
        ${ed ? '<button class="btn sec" data-ra="addrow" style="margin-top:10px">+ Ajouter une ligne</button>' : ''}</div>`;
    } else if (f.layout === 'table') {
      const lastLine = r => { for (let j = HIST.length - 1; j >= 0; j--) { const h = HIST[j]; if (h.form !== k) continue; const x = h.rows.find(y => y.lieu === r.lieu && y.nom === r.nom && f.columns.some(c => filled(y[c.key]) && !c.fixe)); if (x) return h.date; } return null; };
      const salt = f.columns.find(c => c.key === 'sel_kg'); const kg = salt ? d.rows.reduce((s, r) => s + (num(r.sel_kg) || 0), 0) : 0, sacs = Math.ceil(kg / 25), stock = salt ? C.OUT.consList().find(x => x.ref === 'SEL-25') : null;
      body = `<div class="card"><div class="scroll"><table class="rtab"><thead><tr><th>Installation</th><th>Bâtiment</th><th>Local</th>${f.columns.map(c => `<th>${esc(c.label)}${c.unit ? ' (' + esc(c.unit) + ')' : ''}</th>`).join('')}<th>Dernier encodage</th></tr></thead><tbody>${d.rows.map((r, j) => `<tr><td><b>${esc(r.nom || '')}</b>${r._note ? `<div class="mut">${esc(r._note)}</div>` : ''}</td><td>${esc(C.locBat(r.lieu))}</td><td>${esc(C.locCode(r.lieu))}</td>${f.columns.map(c => `<td class="${bad.has(c.key + '#' + j) ? 'rbad' : ''}">${input(c, r[c.key], ed, `data-rr="${j}" data-c="${esc(c.key)}"`)}${pvc(prev && prev.rows && prev.rows[j] ? prev.rows[j][c.key] : null, r[c.key], c.type)}<div class="rts">${d.ts[j + '.' + c.key] ? esc(d.ts[j + '.' + c.key]) : ''}</div></td>`).join('')}<td class="mut">${lastLine(r) ? C.fr(lastLine(r)) : '—'}</td></tr>`).join('')}</tbody></table></div>
        ${ed ? '<button class="btn sec" data-ra="addrow" style="margin-top:10px">+ Ajouter une ligne</button>' : ''}</div>
        ${salt ? `<div class="card"><h3>Sortie de stock automatique à l'enregistrement</h3><div class="formula" id="rsel">sacs = ⌈ Σ sel ajouté (kg) ÷ 25 kg ⌉ = ⌈ ${fmt(kg)} ÷ 25 ⌉ = <b>${sacs} sac${sacs > 1 ? 's' : ''}</b><br>Stock « ${esc(stock?.nom || 'Sel adoucisseur')} » : ${stock?.qte ?? '?'} − ${sacs} = <b>${stock ? stock.qte - sacs : '?'}</b> ${stock && stock.qte - sacs <= stock.min ? `<b style="color:var(--bad)">≤ seuil ${stock.min} : à commander</b>` : ''}</div></div>` : ''}`;
    } else {
      body = f.sections.map(s => {
        const closed = st.closed[k][s.id], keys = s.mode === 'matrice' ? [...s.cols.flatMap(c => s.rows.filter(r => !na(r, c)).map(r => c.key + '_' + r.key)), ...s.fields.map(x => x.key)] : s.mode === 'appels' ? [] : s.fields.map(x => x.key);
        const nf = s.mode === 'appels' ? (d.appels[s.id] || []).filter(a => a.probleme_solution || a.bon).length : keys.filter(x => filled(d.vals[x])).length, tot = s.mode === 'appels' ? (d.appels[s.id] || []).length : keys.length;
        let inner = '';
        if (s.mode === 'matrice') { const hb = s.rows.some(r => r.bat); inner = `<div class="scroll"><table class="rmat"><thead><tr>${hb ? '<th class="rbat">Bât.</th>' : ''}<th></th><th class="mut">${esc(s.cibleLabel || 'Cible')}</th>${s.cols.map(c => `<th${c.type === 'checkbox' ? ' style="width:96px"' : ''}>${esc(c.label)}</th>`).join('')}</tr></thead><tbody>${s.rows.map(r => `<tr>${hb ? `<td class="rbat">${esc(r.bat || '')}</td>` : ''}<th>${esc(r.label)}</th><td class="mut">${esc(r.cible || (r.min != null || r.max != null ? `${r.min ?? ''}–${r.max ?? ''}` : ''))}</td>${s.cols.map(c => { const key = c.key + '_' + r.key; if (na(r, c)) return '<td class="rna" title="Non applicable">—</td>'; return `<td class="${bad.has(key) ? 'rbad' : ''}">${input({ ...r, ...cov(r, c), key, label: c.label + ' ' + r.label, inTable: true }, d.vals[key], ed, `data-rk="${esc(key)}"`)}${pvc(prev && prev.vals ? prev.vals[key] : null, d.vals[key], c.type || r.type)}<div class="rts" data-ts="${esc(key)}">${d.ts[key] ? esc(d.ts[key]) : ''}</div></td>`; }).join('')}</tr>`).join('')}</tbody></table></div>${s.fields.length ? `<div class="rgrid" style="margin-top:10px">${s.fields.map(x => box(f, d, x, prev, ed, bad)).join('')}</div>` : ''}`; }
        else if (s.mode === 'appels') inner = `<div class="scroll"><table class="rtab rcalls"><thead><tr>${CALLC.map(([, l]) => `<th>${l}</th>`).join('')}<th></th></tr></thead><tbody>${(d.appels[s.id] || []).map((a, j) => `<tr>${CALLC.map(([ck, , t]) => `<td>${t === 'textarea' ? `<textarea rows="1" data-ap="${s.id}|${j}|${ck}" ${ed ? '' : 'disabled'}>${esc(a[ck] || '')}</textarea>` : t === 'bat' ? `<input list="rd_bat" data-ap="${s.id}|${j}|${ck}" value="${esc(a[ck] || '')}" ${ed ? '' : 'disabled'}>` : `<input type="${t}" data-ap="${s.id}|${j}|${ck}" value="${esc(a[ck] || '')}" ${ed ? '' : 'disabled'}>`}</td>`).join('')}<td>${a.int ? `<span class="tag s-real">${esc(a.int)}</span>` : ed && (a.probleme_solution || '').trim() ? `<button class="btn sec s" data-ac="${s.id}|${j}">→ Correctif</button>` : ''}</td></tr>`).join('')}</tbody></table></div><datalist id="rd_bat">${C.bats().map(b => `<option value="${esc(b)}">`).join('')}</datalist>${ed ? `<button class="btn sec s" data-ra="addcall" data-s="${s.id}" style="margin-top:8px">+ Ajouter une ligne</button>` : ''}`;
        else inner = `<div class="rgrid">${s.fields.map(x => box(f, d, x, prev, ed, bad)).join('')}</div>`;
        return `<section class="rsec ${closed ? 'closed' : ''}"><button class="rsh" data-sec="${s.id}" aria-expanded="${!closed}"><span class="rst"><b>${esc(s.title)}</b><span class="mut">${esc([s.subtitle, s.lieu ? 'Local ' + C.locCode(s.lieu) : ''].filter(Boolean).join(' · '))}</span></span><span class="tag ${nf && nf === tot ? 's-real' : nf ? 's-cours' : 's-plan'}">${nf} / ${tot}</span><span class="chev">${closed ? '▸' : '▾'}</span></button>
          <div class="rsb">${s.warning ? `<div class="alert w">${esc(s.warning)}</div>` : ''}${s.lieu || s.eq || d.eq[s.id] ? '' : ''}${s.lieu ? `<div class="field" style="max-width:520px"><label>Équipement lié (facultatif)</label><input list="rd_eq" data-req="${s.id}" value="${esc(eqLab(d.eq[s.id] ?? s.eq))}" placeholder="Tapez EQ-… ou un nom" ${ed ? '' : 'disabled'}></div>` : ''}${inner}
          ${al.filter(a => a.sec === s).map(a => { const o = oosOf(f, a.key); return `<div class="alert bad">Hors seuil : ${esc(a.txt)}.${o && o.msg ? ` <b>→ ${esc(o.msg)}.</b>` : ''} Une anomalie « À traiter » sera créée à la fin de la ronde${o && o.an ? ` (${esc(o.an)})` : ''}.</div>`; }).join('')}</div></section>`;
      }).join('');
    }
    $('#main').innerHTML = `<button class="back" data-back>← Rondes</button><div class="rhero"><div><h1 style="margin:0">${esc(f.nom)}</h1><div>${esc([f.source, f.freq].filter(Boolean).join(' · '))}</div></div></div>${eqDl}${head}${body}
      ${f.layout === 'table' && al.length ? al.map(a => `<div class="alert bad">Hors seuil : ${esc(a.txt)}</div>`).join('') : ''}
      ${ed0 && (d.edit || run) ? `<div class="rfoot">${PH() && f.layout !== 'table' ? '<button class="btn sec rtocb" data-ra="toc">☰ Sections</button>' : ''}${d.edit ? '<button class="btn big" data-rsave>Enregistrer les modifications</button>' : (K('ronde.rel.finish') ? '<button class="btn big" data-ra="finish">✓ Terminer la ronde</button>' : '<span class="mut">Votre profil ne permet pas de terminer la ronde.</span>')}<span class="mut">${(() => { const fl = flat(f); const n = f.layout === 'table' ? d.rows.reduce((s, r) => s + f.columns.filter(c => filled(r[c.key])).length, 0) : fl.filter(x => filled(d.vals[x.key])).length; const t = f.layout === 'table' ? d.rows.length * f.columns.length : fl.length; return `${n} / ${t} valeurs`; })()}</span></div>` : ed0 ? '' : '<p class="mut">Lecture seule.</p>'}`;
    document.body.classList.toggle('rsaisie', !!(PH() && ed0 && (d.edit || run)));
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
      if (t.dataset.rk) { const key = t.dataset.rk; d.vals[key] = t.type === 'checkbox' ? (t.checked ? 'Oui' : '') : t.value; stamp(d, key); push(k); const hp = M.querySelector(`[data-hp="${CSS.escape(key)}"]`); if (hp && FX[key]) hp.innerHTML = hint(f, d, FX[key], prev);
        const x = FX[key]; if (ev.type === 'change' && x && (x.min != null || x.max != null || x.ref || flat(f).some(y => y.ref === key))) rerSoon(); return; }
      if (t.dataset.rr) { const j = +t.dataset.rr, c = t.dataset.c; d.rows[j][c] = t.value; if (!d.ts[j + '.' + c]) d.ts[j + '.' + c] = now(); push(k); if (ev.type === 'change' && (c === 'sel_kg' || f.columns.find(x => x.key === c && (x.min != null || x.max != null)))) rerSoon(); return; }
      if (t.dataset.ap) { const [s, j, ck] = t.dataset.ap.split('|'); d.appels[s][+j][ck] = t.value; push(k); if (t.tagName === 'TEXTAREA') fitRow(t.closest('tr')); return; }
    };
    M.onkeydown = ev => { if (ev.key !== 'Enter' || !ev.target.matches('input[data-rk],input[data-rr],select[data-rk]')) return; ev.preventDefault();
      const L = [...M.querySelectorAll('input[data-rk]:not([type=checkbox]):not([disabled]),input[data-rr]:not([type=checkbox]):not([disabled]),select[data-rk]:not([disabled])')].filter(x => x.offsetParent), i = L.indexOf(ev.target);
      const n = L[i + 1]; if (n) { n.focus(); n.scrollIntoView({ block: 'center', behavior: 'smooth' }); } else ev.target.blur(); };
    M.oninput = onv; M.querySelectorAll('.rcalls tbody tr').forEach(fitRow);
    M.onchange = ev => { const t = ev.target; onv(ev);
      if (t.id === 'rf_type') { return C.go('ronde', t.value, false); }
      if (t.dataset.rtj != null) { st.trow = st.trow || {}; st.trow[k] = +t.value; return renderForm(k); }
      if (t.id === 'rf_date') d.date = t.value; if (t.id === 'rf_tech') d.tech = t.value; if (t.id === 'rf_note') d.note = t.value; if (/^rf_(date|tech|note)$/.test(t.id)) push(k);
      if (t.dataset.req) { const e = C.EQ().find(x => t.value.startsWith(C.eqCode(x))); d.eq[t.dataset.req] = e ? e.id : null; if (t.value && !e) C.toast('Équipement introuvable : choisissez dans la liste'); }
      if (t.dataset.ap && t.dataset.ap.endsWith('probleme_solution')) rerSoon();
    };
    M.onclick = ev => { const b = ev.target.closest('[data-sec],[data-ra],[data-rsave],[data-ac]'); if (!b) return;
      if (b.dataset.sec) { st.closed[k][b.dataset.sec] = !st.closed[k][b.dataset.sec]; const sec = b.closest('.rsec'); sec.classList.toggle('closed'); b.querySelector('.chev').textContent = sec.classList.contains('closed') ? '▸' : '▾'; b.setAttribute('aria-expanded', !sec.classList.contains('closed')); return; }
      const a = b.dataset.ra;
      if (a === 'start') return start(k);
      if (a === 'hd') { st.hdOpen = !st.hdOpen; return renderForm(k); }
      if (a === 'toc') return tocOpen(k);
      if (a === 'trow') { st.trow[k] = (st.trow[k] || 0) + +b.dataset.d; renderForm(k); window.scrollTo({ top: (document.querySelector('.rtcard')?.offsetTop || 0) - 70 }); return; }
      if (a === 'take') { const h = HIST.find(x => x.id === d.run), i = intOf(h); if (!i) return; const x = i.sessions.at(-1), prevQ = x && x.qui ? x.qui.join(', ') : ''; if (x && !x.fin) x.fin = Date.now(); i.sessions.push({ deb: Date.now(), qui: [C.me()] }); i.etat = ['En cours', 's-cours']; if (i.t1 !== C.me() && !i.t2) i.t2 = C.me();
        C.log('Ronde reprise', `${h.ref} · ${C.me()} reprend la ronde de ${prevQ}`); C.toast('Ronde reprise à votre nom'); push(k); return renderForm(k); }
      if (a === 'pause' || a === 'resume') { const h = HIST.find(x => x.id === d.run), i = intOf(h); if (!i) return;
        if (a === 'pause') { const x = i.sessions.at(-1); if (x && !x.fin) x.fin = Date.now(); C.log('Ronde en pause', `${h.ref} · ${C.intCode(i)}`); C.toast('Ronde en pause'); }
        else { i.sessions.push({ deb: Date.now(), qui: [C.me()] }); i.etat = ['En cours', 's-cours']; if (i.t1 !== C.me() && !i.t2) i.t2 = C.me(); C.log('Ronde reprise', `${h.ref} · ${C.intCode(i)}`); C.toast('Ronde reprise'); }
        push(k); return renderForm(k); }
      if (a === 'finish') { const h = HIST.find(x => x.id === d.run); if (!h) return; push(k); const i = intOf(h), msg = `${i ? `L'intervention ${C.intCode(i)} passera à « Réalisée ». ` : ''}Les valeurs hors seuil créeront des anomalies.`;
        return confirmBox('Terminer la ronde ?', h.nf < h.total ? `${h.nf} valeur(s) sur ${h.total} renseignée(s). ${msg}` : msg, () => finalize(h, false, k), 'Terminer', 'btn'); }
      if (a === 'fold' || a === 'unfold') { f.sections.forEach(s => st.closed[k][s.id] = a === 'fold'); return rer(); }
      if (a === 'csv') return dl(csvOf([snap(k, { ref: 'brouillon', heure: now() })]), `${slug(f.nom)}_${d.date}_${slug(d.tech)}.csv`);
      if (a === 'addrow') { d.rows.push({ nom: '', lieu: null }); return rer(); }
      if (a === 'addcall') { d.appels[b.dataset.s].push({}); return rer(); }
      if (a === 'new' || a === 'clear') return confirmBox(a === 'new' ? `Créer une nouvelle ronde « ${f.nom} » ?` : `Effacer le brouillon de « ${f.nom} » ?`, 'Les valeurs encodées et non enregistrées seront perdues.', () => { delete draft[k]; C.toast(a === 'new' ? 'Nouvelle fiche vide' : 'Brouillon effacé'); renderForm(k); });
      if (b.dataset.ac) { const [s, j] = b.dataset.ac.split('|'); const ap = d.appels[s][+j]; const i = C.addInt({ type: 'Correctif', eq: null, lieu: ap.batiment || '', titre: ap.probleme_solution, bi: ap.bon || null, plan: null, t1: null, sous: 'Dépannage', prio: 'Normale', src: f.nom }); ap.int = C.intCode(i); C.log('Correctif créé depuis une ronde', ap.int); C.toast(`${ap.int} créé`); return rer(); }
      if ('rsave' in b.dataset) save(k);
    };
  }
  function confirmBox(t, p, ok, lab, cls) { $('#modal').innerHTML = `<div class="modal"><div class="sheet"><h2>${esc(t)}</h2><p>${esc(p)}</p><div class="row" style="margin-top:14px"><button class="btn sec" data-x>Annuler</button><span class="sp"></span><button class="${cls || 'btn r'}" data-y>${esc(lab || 'Confirmer')}</button></div></div></div>`; $('#modal').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; $('#modal').innerHTML = ''; if ('y' in b.dataset) ok(); }; }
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
    al.forEach(a => { if (h.alerts.some(x => x.key === a.key)) return; const eid = a.sec ? (d.eq[a.sec.id] ?? a.sec.eq) : null; const e = C.EQ().find(x => x.id == eid) || null; const an = C.addAnom({ eq: e, txt: anTxt(f, d.vals, a), src: h.ref }); h.alerts.push({ key: a.key, txt: a.txt, an: an.id }); });
    if (f.columns?.some(c => c.key === 'sel_kg') && !h.sel) { const kg = h.rows.reduce((s, r) => s + (num(r.sel_kg) || 0), 0), sacs = Math.ceil(kg / 25); if (sacs) { C.OUT.take('SEL-25', sacs, { qui: h.par, src: 'Ronde ' + h.ref }); h.sel = { kg, sacs }; C.log('Sortie de stock', `${sacs} sacs de sel (${fmt(kg)} kg) · ${h.ref}`); } }
    C.log(d.edit ? 'Ronde modifiée' : 'Ronde enregistrée', `${h.ref} · ${f.nom} · ${h.nf}/${h.total}${h.alerts.length ? ' · ' + h.alerts.length + ' hors seuil' : ''}`);
    delete draft[k]; C.toast(`${h.ref} enregistrée${h.alerts.length ? ' · ' + h.alerts.length + ' anomalie(s)' : ''}`); C.go('ronde', h.id, false);
  }

  /* ---------- consultation ---------- */
  function renderOne(id) {
    const h = HIST.find(x => x.id === id); if (!h) return renderList(); const f = F(h.form); if (!f) return renderList();
    if (h.etat === 'En cours') { autoFinish(); if (h.etat === 'En cours') return C.go('ronde', h.form, false); }
    const ih = intOf(h), AN = C.ANOM ? C.ANOM() : [];
    const prev = HIST.slice(0, HIST.indexOf(h)).filter(x => x.form === h.form).at(-1);
    const lim = editUntil(f, h), ed = K('ronde.rel.fix') || (K('ronde.rel.m') && lim && C.iso(C.TODAY) <= lim);
    const eqLab = i => { const e = C.EQ().find(x => x.id == i); return e ? C.eqCode(e) + ' · ' + e.nom : ''; };
    const line = x => { const v = h.vals[x.key]; if (!filled(v)) return ''; const a = num(v), p = prev?.vals[x.key], b = num(p), bad = h.alerts.some(z => z.key === x.key);
      return `<tr><td>${esc(x.label)}</td><td style="${bad ? 'color:var(--bad);font-weight:600' : ''}">${esc(fv(v))}${x.unit ? ' ' + esc(x.unit) : ''}</td><td class="mut">${h.ts?.[x.key] ? esc(h.ts[x.key]) : ''}</td><td class="mut">${filled(p) ? 'préc. ' + esc(fv(p)) + (x.type === 'number' && a != null && b != null ? ` (Δ ${a - b >= 0 ? '+' : ''}${fmt(a - b)})` : '') : ''}</td></tr>`; };
    let body;
    if (f.layout === 'table') body = `<div class="card scroll"><table class="rtab"><thead><tr><th>Installation</th><th>Local</th>${f.columns.map(c => `<th>${esc(c.label)}</th>`).join('')}</tr></thead><tbody>${h.rows.map(r => `<tr><td>${esc(r.nom || '')}</td><td>${esc(C.locCode(r.lieu) || r._loc || '')}</td>${f.columns.map(c => `<td>${esc(fv(r[c.key]))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${h.sel ? `<div class="formula">Sel : ⌈ ${fmt(h.sel.kg)} kg ÷ 25 ⌉ = <b>${h.sel.sacs} sacs</b> sortis du stock</div>` : ''}`;
    else body = f.sections.map(s => { const fl = flat(f).filter(x => x.sec === s); const L = fl.map(line).join(''); const ap = (h.appels?.[s.id] || []).filter(a => a.probleme_solution || a.bon);
      if (!L && !ap.length && !h.eq[s.id]) return ''; return `<div class="card"><h2>${esc(s.title)}</h2>${h.eq[s.id] ? `<p class="mut">Équipement : <button class="lnk" data-eq="${h.eq[s.id]}">${esc(eqLab(h.eq[s.id]))}</button></p>` : ''}${L ? `<table class="otb"><tbody>${L}</tbody></table>` : ''}${ap.map(a => `<div class="item" style="cursor:default"><div class="cat">${esc(a.heure || '—')}</div><div><div class="t">${esc(a.probleme_solution || '')}</div><div class="mut">${[a.bon && 'Bon ' + a.bon, a.tel && 'tél. ' + a.tel, a.batiment, a.int].filter(Boolean).map(esc).join(' · ')}</div></div><span></span></div>`).join('')}</div>`; }).join('');
    $('#main').innerHTML = `<button class="back" data-back>← Rondes</button><h1>${esc(f.nom)}</h1>
      <div class="rwho"><div class="rwho-n"><span class="mut">Faite par</span><b>${esc(whoTxt(h))}</b></div>${(() => { const P = parts(h, ih); return P.length > 1 ? `<div><span class="mut">Temps par personne</span><b>${P.map(p => esc(p[0]) + ' ' + hm(p[1])).join(' + ')} = ${hm(P.reduce((t, p) => t + p[1], 0))}</b></div>` : ''; })()}<div><span class="mut">Date</span><b>${C.fr(h.date)}</b></div><div><span class="mut">${h.debut ? 'Début → fin' : 'Heure'}</span><b>${h.debut ? dt(h.debut).slice(6) + ' → ' + (h.fin ? dt(h.fin).slice(6) : '…') : esc(h.heure || '—')}</b></div>${h.debut && h.fin ? `<div><span class="mut">Durée</span><b>${hm(new Date(h.fin) - new Date(h.debut))}</b></div>` : ''}<div><span class="mut">Valeurs</span><b>${h.nf} / ${h.total}</b></div>${ih ? `<div><span class="mut">Intervention</span><b><button class="lnk" data-int="${esc(ih.id)}">${esc(C.intCode(ih))}</button></b></div>` : ''}</div>
      <p class="mut"><b>${esc(h.ref)}</b> · ${C.fr(h.date)} ${esc(h.heure)} · ${esc(h.par)} · ${h.nf} / ${h.total} valeurs${h.note ? ' · ' + esc(h.note) : ''}${h.modif ? ` · modifiée par ${esc(h.modif.par)} à ${esc(h.modif.at)}` : ''}${h.src ? ' · importée de ' + esc(h.src) : ''}</p>${h.debut ? `<p class="mut">Début ${dt(h.debut)} · fin ${dt(h.fin)}${h.fin ? ` · durée = fin − début = <b>${hm(new Date(h.fin) - new Date(h.debut))}</b>` : ''}${ih ? ` · intervention <button class="lnk" data-int="${esc(ih.id)}">${esc(C.intCode(ih))}</button> (${esc((ih.etat && ih.etat[0]) || '—')})${ih.sessions?.length ? ` · temps passé = Σ sessions = ${hm(spent(ih))}` : ''}` : ''}</p>` : ''}
      ${h.alerts.map(a => { const an = a.an ? AN.find(x => x.id === a.an) : null, cor = an && an.cor; return `<div class="alert bad ralert"><span>Hors seuil : ${esc(a.txt)}${(() => { const o = oosOf(f, a.key); return o && o.ck ? ` · ${esc(o.ck)} : <b>${h.vals[a.key + '__ok'] === 'Oui' ? 'fait' : 'pas fait'}</b>` : ''; })()}${a.an ? ' → anomalie ' + esc(a.an) : ''}${cor ? ' → correctif ' + esc(cor) : ''}</span>${!cor && K('int.cor.a') ? (an ? `<button class="btn sec s" data-corfrom="${esc(an.id)}">+ Intervention corrective</button>` : `<button class="btn sec s" data-rcor="${esc(a.key)}">+ Intervention corrective</button>`) : ''}</div>`; }).join('')}
      <div class="row">${ed ? `<button class="btn sec" data-redit>Modifier</button>` : ''}${K('ronde.hist.print') ? '<button class="btn sec" data-rprint>🖨 Imprimer le relevé</button>' : ''}${K('ronde.hist.export') ? '<button class="btn sec" data-rcsv1>⬇ CSV</button>' : ''}${K('ronde.rel.s') ? '<button class="btn sec" data-rdel style="color:var(--bad)">Supprimer</button>' : ''}${!K('ronde.rel.fix') && lim && ed ? `<span class="mut">modifiable jusqu'au ${C.fr(lim)}</span>` : ''}</div>
      ${lim ? `<div class="formula">Modification par les techniciens (${esc(EDIT[f.edit])}) : ${C.fr(h.date)} + ${Math.round((new Date(lim) - new Date(h.date)) / 864e5)} j = <b>${C.fr(lim)}</b></div>` : !K('ronde.rel.fix') ? '<p class="mut">Cette ronde ne peut être corrigée que par un responsable (règle définie dans Paramètres › Rondes).</p>' : ''}${body}`;
    $('#main').onclick = ev => { if (ev.target.closest('[data-rcsv1]')) return dl(csvOf([h]), `${h.ref}.csv`);
      if (ev.target.closest('[data-rprint]')) return printSheet(h);
      if (ev.target.closest('[data-rdel]') && K('ronde.rel.s')) return confirmBox(`Supprimer ${h.ref} ?`, `${f.nom} du ${C.fr(h.date)} par ${h.par || '—'}. La ronde est supprimée définitivement ; son intervention et ses anomalies sont conservées.`, () => { const i = HIST.indexOf(h); if (i >= 0) HIST.splice(i, 1); C.log('Ronde supprimée', `${h.ref} · ${f.nom} du ${C.fr(h.date)} · ${h.par || ''}`); C.toast(`${h.ref} supprimée`); C.go('ronde', null, false); }, 'Supprimer');
      const rc = ev.target.closest('[data-rcor]'); if (rc) { const a = h.alerts.find(x => x.key === rc.dataset.rcor), x = flat(f).find(y => y.key === rc.dataset.rcor), sec = x && x.sec; const eid = sec ? ((h.eq || {})[sec.id] ?? sec.eq) : null; return C.newCor(eid ?? eqRonde(f).id, `Ronde ${f.nom} du ${C.fr(h.date)} : ${a ? a.txt : ''}`, null); }
      if (ev.target.closest('[data-redit]')) { draft[h.form] = { date: h.date, tech: h.par, note: h.note || '', vals: { ...h.vals }, ts: { ...(h.ts || {}) }, rows: h.rows.map(r => ({ ...r })), appels: JSON.parse(JSON.stringify(h.appels || {})), eq: { ...h.eq }, edit: h.id, at: null }; C.go('ronde', h.form); } };
  }

  /* ---------- impression du relevé : la fiche remplie, au format A4 ---------- */
  /* ---------- impression : une ronde, ou toutes les rondes filtrées (une page par ronde, sommaire en tête) ---------- */
  const PCSS = `
@page{size:A4;margin:11mm}*{box-sizing:border-box}body{font:9.5pt/1.3 Arial,Helvetica,sans-serif;color:#111;margin:0}
header{border:2px solid #111;display:grid;grid-template-columns:1fr auto;margin-bottom:8px}header .t{padding:6px 10px;border-right:2px solid #111}header h1{margin:0;font-size:16pt}header .s{font-size:9pt;color:#333}
header table{border-collapse:collapse;font-size:9pt}header td{border-bottom:1px solid #111;padding:3px 8px}header tr:last-child td{border-bottom:0}
section{break-inside:avoid;margin-top:7px}h2{font-size:10.5pt;margin:0;padding:3px 6px;background:#e8ecef;border:1px solid #111;border-bottom:0}h2 small{font-weight:400;color:#444}
table.g,table.m{width:100%;border-collapse:collapse;table-layout:fixed}table.g td,table.m td,table.m th{border:1px solid #111;padding:3px 5px;vertical-align:top}
table.g td{width:25%;height:34px}.l{font-size:7.5pt;color:#444}.l i{font-style:normal;color:#666}.v{font-size:10.5pt;font-weight:700;margin-top:2px}
table.m th{background:#f3f5f6;font-size:8pt;text-align:left}table.m td{height:20px}.c{color:#555;font-size:8pt}td.na{background:repeating-linear-gradient(45deg,#ddd 0 2px,#fff 2px 6px)}td.e{border:0!important}
.bad{color:#b00020;background:#fdecee}.bad .v{color:#b00020}.al{margin-top:8px;border:1px solid #b00020;padding:5px 8px;color:#b00020}
footer{margin-top:10px;display:grid;grid-template-columns:1fr 1fr;gap:12px}footer div{border:1px solid #111;height:46px;padding:3px 6px;font-size:8pt;color:#444}
@media screen{body{max-width:200mm;margin:10px auto}.np{text-align:center;margin:8px}.pg{border-bottom:2px dashed #999;padding-bottom:14px;margin-bottom:14px}}@media print{.np{display:none}}
.v.o{font-size:8.5pt;font-weight:400}header table.bl td{min-width:42mm;height:20px}header table.bl td:first-child{min-width:0}.pg{break-after:page}.pg:last-child{break-after:auto}.toc{width:100%;border-collapse:collapse;font-size:9pt}.toc th,.toc td{border:1px solid #111;padding:3px 6px;text-align:left}.toc th{background:#f3f5f6}.toc td.n{text-align:right}h1.c{font-size:18pt;margin:0 0 4px}`;
  function sheetBody(h, blank) {
    const f = F(h.form), bad = new Set(h.alerts.map(a => a.key)), ih = intOf(h);
    const cell = x => { const v = h.vals[x.key], b = bad.has(x.key); if (blank) return `<td><div class="l">${esc(x.label)}${x.unit ? ' <i>' + esc(x.unit) + '</i>' : ''}${x.min != null || x.max != null ? ` <i>[${x.min ?? ''}–${x.max ?? ''}]</i>` : ''}</div><div class="v o">${x.type === 'checkbox' ? '☐' : (x.type === 'select' || x.type === 'combo') && x.options?.length ? x.options.map(o => '☐ ' + esc(o)).join('&nbsp; ') : '&nbsp;'}</div></td>`; return `<td class="${b ? 'bad' : ''}"><div class="l">${esc(x.label)}${x.unit ? ' <i>' + esc(x.unit) + '</i>' : ''}</div><div class="v">${filled(v) ? esc(v === 'Oui' && x.type === 'checkbox' ? '☑' : fv(v)) : '&nbsp;'}</div>${b && x.oos && x.oos.ck ? `<div class="l">${h.vals[x.key + '__ok'] === 'Oui' ? '☑' : '☐'} ${esc(x.oos.ck)}</div>` : ''}</td>`; };
    const grid = L => { const R = []; for (let i = 0; i < L.length; i += 4) R.push(L.slice(i, i + 4)); return `<table class="g">${R.map(r => `<tr>${r.map(cell).join('')}${'<td class="e"></td>'.repeat(4 - r.length)}</tr>`).join('')}</table>`; };
    let body = '';
    if (f.layout === 'table') body = `<table class="m"><tr><th>Installation</th><th>Local</th>${f.columns.map(c => `<th>${esc(c.label)}${c.unit ? ' (' + esc(c.unit) + ')' : ''}</th>`).join('')}</tr>${h.rows.map((r, j) => `<tr><td>${esc(r.nom || '')}</td><td>${esc(C.locCode(r.lieu) || '')}</td>${f.columns.map(c => `<td class="${bad.has(c.key + '#' + j) ? 'bad' : ''}">${blank && c.type !== 'text' ? '' : esc(fv(r[c.key]))}</td>`).join('')}</tr>`).join('')}</table>`;
    else body = f.sections.map(x => {
      let inner = '';
      if (x.mode === 'matrice') { const hb = x.rows.some(r => r.bat); inner = `<table class="m"><tr>${hb ? '<th style="width:9%">Bât.</th>' : ''}<th></th><th>${esc(x.cibleLabel || 'Cible')}</th>${x.cols.map(c => `<th>${esc(c.label)}</th>`).join('')}</tr>${x.rows.map(r => `<tr>${hb ? `<td>${esc(r.bat || '')}</td>` : ''}<th>${esc(r.label)}</th><td class="c">${esc(r.cible || (blank && (r.min != null || r.max != null) ? `[${r.min ?? ''}–${r.max ?? ''}]` : ''))}</td>${x.cols.map(c => { const key = c.key + '_' + r.key; if (na(r, c)) return '<td class="na"></td>'; const v = h.vals[key], ty = c.type || r.type; return `<td class="${bad.has(key) ? 'bad' : ''}">${blank ? (ty === 'checkbox' ? '☐' : '') : filled(v) ? esc(v === 'Oui' && ty === 'checkbox' ? '☑' : fv(v)) : ''}</td>`; }).join('')}</tr>`).join('')}</table>${x.fields.length ? grid(x.fields) : ''}`; }
      else if (x.mode === 'appels') { const A = blank ? [...Array(x.lignes || 5)].map(() => ({})) : (h.appels?.[x.id] || []).filter(a => a && (a.probleme_solution || a.bon || a.heure)); inner = `<table class="m"><tr>${CALLC.map(([, l]) => `<th>${l}</th>`).join('')}</tr>${(A.length ? A : [{}, {}, {}]).map(a => `<tr>${CALLC.map(([ck]) => `<td>${esc(a[ck] || '')}</td>`).join('')}</tr>`).join('')}</table>`; }
      else inner = grid(x.fields);
      return `<section><h2>${esc(x.title)}${x.subtitle ? ' <small>' + esc(x.subtitle) + '</small>' : ''}${x.lieu ? ' <small>· local ' + esc(C.locCode(x.lieu)) + '</small>' : ''}</h2>${inner}</section>`; }).join('');
    return `<div class="pg"><header><div class="t"><h1>${esc(f.nom)}</h1><div class="s">${esc([f.source, f.freq].filter(Boolean).join(' · '))}</div></div>${blank ? '<table class="bl"><tr><td>Date</td><td></td></tr><tr><td>Heure début</td><td></td></tr><tr><td>Heure fin</td><td></td></tr><tr><td>Technicien(s)</td><td></td></tr></table>' : `<table><tr><td>Réf.</td><td><b>${esc(h.ref)}</b></td></tr><tr><td>Date</td><td><b>${C.fr(h.date)}</b> ${esc(h.heure || '')}</td></tr><tr><td>Technicien${parts(h, ih).length > 1 ? 's' : ''}</td><td><b>${esc(whoTxt(h))}</b></td></tr><tr><td>Début / fin</td><td>${h.debut ? dt(h.debut) + ' → ' + dt(h.fin) : '—'}</td></tr>${ih ? `<tr><td>Intervention</td><td>${esc(C.intCode(ih))}</td></tr>` : ''}</table>`}</header>
${blank ? '<p style="border-bottom:1px solid #111;padding-bottom:14px"><b>Note :</b></p>' : h.note ? `<p><b>Note :</b> ${esc(h.note)}</p>` : ''}${body}
${h.alerts.length ? `<div class="al"><b>Valeurs hors seuil (${h.alerts.length})</b><br>${h.alerts.map(a => '• ' + esc(a.txt)).join('<br>')}</div>` : ''}
<footer><div>Signature du technicien</div><div>Visa du responsable</div></footer>
</div>`;
  }
  function printDoc(title, html) {
    if (window.printPage) return window.printPage(title, PCSS, html);
    const w = window.open('', '_blank'); if (!w) { C.toast('Autorisez les fenêtres pour imprimer'); return; }
    w.document.write(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${PCSS}</style></head><body><div class="np"><button onclick="print()">Imprimer / enregistrer en PDF</button></div>${html}<script>setTimeout(function(){print()},500)<\/script></body></html>`);
    w.document.close();
  }
  function printSheet(h) { printDoc(`${h.ref} · ${F(h.form)?.nom || ''}`, sheetBody(h)); }
  /* fiches vierges : la ronde choisie dans le filtre, sinon toutes, prêtes à remplir à la main */
  function printBlank() {
    const K = st.h.f ? [st.h.f] : CFG.order.filter(F);
    const pages = K.map(k => { const f = F(k); return sheetBody({ ref: '', form: k, date: '', heure: '', par: '', note: '', vals: {}, alerts: [], appels: {}, eq: {}, rows: f.layout === 'table' ? (f.rows || []).map(r => ({ ...r })) : [] }, true); });
    printDoc(st.h.f ? 'Fiche vierge · ' + F(st.h.f).nom : 'Fiches vierges des rondes', pages.join(''));
    C.log('Impression rondes', `${K.length} fiche(s) vierge(s)`);
  }
  /* export Excel : un onglet par ronde, une ligne par ronde, une colonne par mesure (champs retirés depuis inclus) */
  async function exportXlsx() {
    let X; try { X = await needXlsx(); } catch (e) { return C.toast('Impossible de charger le module Excel : ' + e.message); }
    const L = histFiltered().slice().reverse(); if (!L.length) return C.toast('Aucune ronde à exporter avec ces filtres');
    const wb = X.utils.book_new(), used = new Set(['Résumé']), by = {}; L.forEach(h => (by[h.form] = by[h.form] || []).push(h));
    const per = st.h.d1 || st.h.d2 ? `${st.h.d1 ? C.fr(st.h.d1) : '…'} → ${st.h.d2 ? C.fr(st.h.d2) : '…'}` : 'toutes dates';
    const sum = [['Export des rondes · Mini GMAO'], ['Période', per], ['Exporté le', C.fr(C.iso(C.TODAY))], ['Rondes', L.length], [], ['Ronde', 'Nombre', 'Hors seuil']];
    Object.keys(by).forEach(k => sum.push([F(k)?.nom || k, by[k].length, by[k].reduce((t, h) => t + h.alerts.length, 0)]));
    X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(sum), 'Résumé');
    Object.keys(by).forEach(k => { const f = F(k); if (!f) return; const H = by[k];
      let cols;
      if (f.layout === 'table') { cols = []; (f.rows || []).forEach((r, j) => f.columns.filter(c => c.type !== 'text').forEach(c => cols.push({ get: h => (h.rows?.[j] || {})[c.key], lab: `${r.nom} › ${c.label}${c.unit ? ' (' + c.unit + ')' : ''}`, num: c.type === 'number' }))); }
      else { const FL = flat(f), known = new Set(FL.map(x => x.key)); cols = FL.map(x => ({ get: h => h.vals[x.key], lab: `${x.sec.title} › ${x.label}${x.unit ? ' (' + x.unit + ')' : ''}`, num: x.type === 'number' }));
        [...new Set(H.flatMap(h => Object.keys(h.vals || {})))].filter(key => !known.has(key) && !key.endsWith('__ok')).forEach(key => cols.push({ get: h => h.vals[key], lab: `[champ retiré] ${key}`, num: false })); }
      const head = ['Date', 'Heure', 'Technicien(s)', 'Référence', 'État', 'Valeurs', 'Hors seuil', 'Note', ...cols.map(c => c.lab)];
      const rows = H.map(h => [h.date, h.heure || '', whoTxt(h), h.ref || '', stateOf(h), `${h.nf}/${h.total}`, h.alerts.length, h.note || '', ...cols.map(c => { const v = c.get(h); if (v == null || v === '') return ''; if (c.num) { const n = num(v); return n == null ? String(v) : n; } return String(v); })]);
      const ws = X.utils.aoa_to_sheet([head, ...rows]); ws['!cols'] = head.map((_, i) => ({ wch: i < 8 ? [11, 7, 18, 15, 10, 8, 9, 24][i] : 14 })); ws['!autofilter'] = { ref: X.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length, c: head.length - 1 } }) };
      X.utils.book_append_sheet(wb, ws, sheetName(f, used)); });
    X.writeFile(wb, `rondes_${st.h.f || 'toutes'}_${st.h.d1 || 'debut'}_${st.h.d2 || C.iso(C.TODAY)}.xlsx`);
    C.log('Export Excel rondes', `${L.length} ronde(s) · ${per}`); C.toast(`${L.length} ronde(s) exportée(s)`);
  }
  /* impression groupée : rondes filtrées, rangées par type de ronde puis par date */
  function printMany() {
    const ord = k => { const i = CFG.order.indexOf(k); return i < 0 ? 99 : i; };
    const L = histFiltered().filter(h => h.etat !== 'En cours' && F(h.form)).sort((a, b) => ord(a.form) - ord(b.form) || (a.date + (a.heure || '')).localeCompare(b.date + (b.heure || '')));
    if (!L.length) return C.toast('Aucune ronde terminée à imprimer avec ces filtres');
    const { d1, d2, f, q } = st.h, per = d1 || d2 ? `${d1 ? C.fr(d1) : '…'} → ${d2 ? C.fr(d2) : '…'}` : 'toutes dates', pages = L.length + 1, hs = L.reduce((t, h) => t + h.alerts.length, 0);
    const go = () => {
      const byF = {}; L.forEach(h => (byF[h.form] = byF[h.form] || []).push(h));
      const toc = `<div class="pg"><h1 class="c">Rondes · ${esc(per)}</h1><p>${L.length} ronde(s)${f ? ' · ' + esc(F(f).nom) : ' · tous les types'}${q ? ' · mot-clé « ' + esc(q) + ' »' : ''} · ${hs} valeur(s) hors seuil · imprimé le ${C.fr(C.iso(C.TODAY))}</p>
        <table class="toc"><tr><th>Ronde</th><th>Nombre</th><th>Hors seuil</th></tr>${Object.keys(byF).map(k => `<tr><td>${esc(F(k).nom)}</td><td class="n">${byF[k].length}</td><td class="n">${byF[k].reduce((t, h) => t + h.alerts.length, 0)}</td></tr>`).join('')}</table><br>
        <table class="toc"><tr><th>Fiche</th><th>Ronde</th><th>Date</th><th>Technicien</th><th>Réf.</th><th>Valeurs</th><th>Hors seuil</th></tr>${L.map((h, i) => `<tr><td class="n">${i + 1}</td><td>${esc(F(h.form).nom)}</td><td>${C.fr(h.date)} ${esc(h.heure || '')}</td><td>${esc(whoTxt(h))}</td><td>${esc(h.ref || '')}</td><td class="n">${h.nf} / ${h.total}</td><td class="n" style="${h.alerts.length ? 'color:#b00020;font-weight:700' : ''}">${h.alerts.length || ''}</td></tr>`).join('')}</table></div>`;
      printDoc(`Rondes ${per}`, toc + L.map(sheetBody).join(''));
      C.log('Impression rondes', `${L.length} ronde(s) · ${per}`);
    };
    confirmBox(`Imprimer ${L.length} ronde${L.length > 1 ? 's' : ''} ?`, `Période : ${per}. Rangées par type de ronde puis par date, une ronde par page, avec un sommaire en tête : au moins ${pages} pages A4 (une ronde longue peut en prendre deux). ${pages > 30 ? 'Conseil : choisissez « Enregistrer en PDF » plutôt que l\'imprimante.' : ''}`, go, 'Imprimer', 'btn');
  }

  /* ---------- état des rondes : tableau ronde × jour (ou × semaine) ---------- */
  /* périodicité : samedi, hebdomadaire, sinon du lundi au vendredi */
  function plan(f) { if (Array.isArray(f.jours) && f.jours.length) return 'c:' + f.jours.join(','); if (f.periode === 'samedi') return 'sam'; if (f.periode === 'hebdo') return 'sem'; if (f.periode === 'jours') return 'jours'; const q = [f.periode, f.freq, f.nom].filter(Boolean).join(' ').toLowerCase(); return /samedi/.test(q) ? 'sam' : /hebdo|semaine/.test(q) ? 'sem' : 'jours'; }
  const isoD = d => C.iso(d), addD = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const monday = d => { const x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  function expected(p, d) { const g = d.getDay(); if (p.startsWith('c:')) return p.slice(2).split(',').includes(String(g)); return p === 'sam' ? g === 6 : p === 'sem' ? g === 5 : g >= 1 && g <= 5; }
  /* B3.21 : heure limite du jour (« 11:00 ») dépassée ? */
  const pastLim = (f, d) => { if (!f || !f.limite) return false; const n = new Date(), t = new Date(d); return isoD(t) === isoD(n) && n.toTimeString().slice(0, 5) > f.limite; };
  /* délai : une ronde doit être clôturée avant que la suivante ne soit due */
  function nextDue(p, d) { let x = addD(d, 1); for (let n = 0; n < 14 && !expected(p, x); n++) x = addD(x, 1); return x; }
  const WEEK = d => { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return Math.ceil(((t - y0) / 864e5 + 1) / 7); };
  function cellState(k, p, d, tech) {
    const today = new Date(C.TODAY); today.setHours(0, 0, 0, 0); const ds = isoD(d), due = nextDue(p, d);
    const rec = HIST.filter(h => h.form === k && h.date === ds && h.etat !== 'Annulée').sort((a, b) => (a.etat === 'En cours') - (b.etat === 'En cours'))[0];
    if (rec) { if (tech && rec.par !== tech) return { c: 'autre', rec };
      const s0 = stateOf(rec), late = today >= due;
      if (s0 === 'En cours' || s0 === 'En pause') return { c: late ? 'nc' : s0 === 'En cours' ? 'cours' : 'pause', rec };
      const fin = rec.fin ? new Date(rec.fin) : null; return { c: fin && fin >= due ? 'tard' : 'ok', rec }; }
    if (!expected(p, d) || !CFG.order.includes(k)) return { c: 'np' };
    if (ds > isoD(today)) return { c: 'avenir' }; if (today >= due) return { c: 'ko' }; if (pastLim(F(k), d)) return { c: 'late' }; return { c: 'afaire' };
  }
  const initials = w => w.split(/\s*[,+·]\s*/).filter(Boolean).slice(0, 2).map(n => { const p = n.trim().split(/\s+/); return (p.length > 1 ? p[0][0] + p[p.length - 1][0] : p[0].slice(0, 2)).toUpperCase(); }).join('·');
  const CEL = { ok: ['●', 'Terminée à temps'], tard: ['◐', 'Terminée en retard'], cours: ['▶', 'En cours'], pause: ['⏸', 'En pause'], nc: ['!', 'Non clôturée à temps'], late: ['!', 'Heure limite dépassée'], ko: ['✕', 'Pas faite'], afaire: ['○', 'À faire'], avenir: ['', 'À venir'], np: ['·', 'Non prévue'], autre: ['–', 'Faite par un autre technicien'] };
  function renderEtat() {
    autoFinish();
    const e = st.e, T = new Date(C.TODAY); if (!e.y) { e.y = T.getFullYear(); e.m = T.getMonth(); }
    const arch = Object.keys(CFG.forms).filter(k => !CFG.order.includes(k) && HIST.some(h => h.form === k && +h.date.slice(0, 4) === e.y && (e.mode !== 'mois' || +h.date.slice(5, 7) === e.m + 1)));
    const forms = [...CFG.order, ...arch].filter(k => F(k) && (!e.f || k === e.f)), MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
    const techs = [...new Set(HIST.map(h => h.par).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr'));
    const years = [...new Set([T.getFullYear(), ...HIST.map(h => +h.date.slice(0, 4))])].sort();
    let head = '', rows = '';
    const today = new Date(T); today.setHours(0, 0, 0, 0);
    if (e.mode === 'mois') {
      const n = new Date(e.y, e.m + 1, 0).getDate(), days = [...Array(n)].map((_, i) => new Date(e.y, e.m, i + 1));
      head = `<tr><th class="rn">Ronde</th>${days.map(d => `<th class="${d.getDay() % 6 === 0 ? 'we' : ''} ${isoD(d) === isoD(today) ? 'td' : ''}"><span>${'DLMMJVS'[d.getDay()]}</span>${d.getDate()}</th>`).join('')}<th>Taux</th></tr>`;
      rows = forms.map(k => { const f = F(k), p = plan(f); let ok = 0, due = 0;
        const tds = days.map(d => { const c = cellState(k, p, d, e.t); if (expected(p, d) && d <= today && c.c !== 'afaire' && c.c !== 'autre') { due++; if (c.c === 'ok' || c.c === 'tard') ok++; } else if (c.c === 'ok' || c.c === 'tard') { ok++; due++; }
          const tgt = c.rec ? (c.rec.etat === 'En cours' ? k : c.rec.id) : (['ko', 'afaire', 'late'].includes(c.c) ? k + '|' + isoD(d) : '');
          const who = c.rec ? whoTxt(c.rec) : '', ini = who ? initials(who) : '';
          return `<td><button class="ec ec-${c.c}${ini ? ' eci' : ''}" ${tgt ? `data-ec="${esc(tgt)}"` : 'tabindex="-1"'} title="${esc(f.nom)} · ${C.fr(isoD(d))} · ${CEL[c.c][1]}${who ? ' · ' + esc(who) : ''}${!c.rec && ['ko', 'afaire', 'late', 'avenir'].includes(c.c) && prevus(k, isoD(d)).length ? ' · prévu : ' + esc(prevus(k, isoD(d)).join(', ')) : ''}${c.rec && c.rec.fin ? ' · fin ' + esc(String(c.rec.fin).slice(11, 16)) : ''}">${ini || CEL[c.c][0]}</button></td>`; }).join('');
        return `<tr><th class="rn">${esc(f.nom)}${arch.includes(k) ? ' <span class="mut">(archivée)</span>' : ''}</th>${tds}<td class="tx">${due ? `${ok}/${due} = <b>${fmt(ok / due * 100)} %</b>` : '—'}</td></tr>`; }).join('');
    } else {
      const w0 = monday(new Date(e.y, 0, 4)), W = []; for (let x = new Date(w0); x.getFullYear() <= e.y && !(x.getFullYear() === e.y + 1 && x.getMonth() === 0 && x.getDate() > 3) && W.length < 53; x = addD(x, 7)) W.push(new Date(x));
      head = `<tr><th class="rn">Ronde</th>${W.map(w => `<th class="${isoD(monday(today)) === isoD(w) ? 'td' : ''}"><span>S</span>${WEEK(w)}</th>`).join('')}<th>Taux</th></tr>`;
      rows = forms.map(k => { const f = F(k), p = plan(f); let OK = 0, DUE = 0;
        const tds = W.map(w => { let ok = 0, due = 0, late = 0, ko = 0, run = 0, fut = 0;
          for (let i = 0; i < 7; i++) { const d = addD(w, i); const c = cellState(k, p, d, e.t).c; if (c === 'np' || c === 'autre') continue; if (c === 'avenir' || c === 'afaire') { fut++; continue; } due++; if (c === 'ok') ok++; else if (c === 'tard') { ok++; late++; } else if (c === 'ko' || c === 'nc' || c === 'late') ko++; else run++; }
          OK += ok; DUE += due; const cls = !due ? (fut ? 'avenir' : 'np') : ko ? 'ko' : run ? 'cours' : late ? 'tard' : 'ok';
          return `<td><button class="ec ec-${cls}" data-ew="${isoD(w)}" title="${esc(f.nom)} · semaine ${WEEK(w)} · ${ok}/${due} faite(s)${ko ? ' · ' + ko + ' manquante(s)' : ''}">${due ? ok : ''}</button></td>`; }).join('');
        return `<tr><th class="rn">${esc(f.nom)}</th>${tds}<td class="tx">${DUE ? `${OK}/${DUE} = <b>${fmt(OK / DUE * 100)} %</b>` : '—'}</td></tr>`; }).join('');
    }
    $('#main').innerHTML = `<div class="row"><h1 style="flex:1">Rondes</h1></div>
      <div class="card"><div class="filters"><div class="tg" role="group" aria-label="Vue"><button data-em="mois" class="${e.mode === 'mois' ? 'on' : ''}">Mois</button><button data-em="an" class="${e.mode === 'an' ? 'on' : ''}">Année</button></div>
      <select id="et_y" aria-label="Année">${years.map(y => `<option ${y === e.y ? 'selected' : ''}>${y}</option>`).join('')}</select>
      ${e.mode === 'mois' ? `<select id="et_m" aria-label="Mois">${MOIS.map((m, i) => `<option value="${i}" ${i === e.m ? 'selected' : ''}>${m}</option>`).join('')}</select>` : ''}
      <select id="et_f" aria-label="Ronde"><option value="">Toutes les rondes</option>${CFG.order.filter(F).map(k => `<option value="${k}" ${k === e.f ? 'selected' : ''}>${esc(F(k).nom)}</option>`).join('')}</select>
      <select id="et_t" aria-label="Technicien"><option value="">Tous les techniciens</option>${techs.map(t => `<option ${t === e.t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
      ${e.mode === 'mois' ? '<div class="tg" role="group" aria-label="Naviguer"><button data-enav="-1" aria-label="Mois précédent">◀</button><button data-enav="0">Aujourd\'hui</button><button data-enav="1" aria-label="Mois suivant">▶</button></div>' : ''}</div>
      <h2 style="margin:6px 0 10px">${e.mode === 'mois' ? MOIS[e.m] + ' ' + e.y : 'Année ' + e.y + ' · une colonne par semaine'}</h2>
      <div class="scroll"><table class="etab">${head}${rows || `<tr><td class="mut">Aucune ronde</td></tr>`}</table></div>
      <div class="elg">${(e.mode === 'mois' ? ['ok', 'tard', 'cours', 'pause', 'nc', 'late', 'ko', 'afaire', 'avenir', 'np'] : ['ok', 'tard', 'cours', 'ko', 'avenir']).map(c => `<span><b class="ec ec-${c}">${e.mode === 'an' && c !== 'avenir' ? '3' : CEL[c][0]}</b>${e.mode === 'an' ? { ok: 'Semaine complète', tard: 'Faites, dont en retard', cours: 'Ronde en cours', ko: 'Au moins une manquante', avenir: 'À venir' }[c] : CEL[c][1]}</span>`).join('')}</div>
      <div class="formula" style="margin-top:10px">Retard : une ronde est en retard si elle n'est pas clôturée quand la suivante est due (jour ouvrable suivant ; samedi suivant pour la ronde du samedi).<br>Taux = rondes terminées ÷ rondes prévues jusqu'à aujourd'hui. Ex. : 19 terminées ÷ 21 prévues = 90,5 %.<br>Les initiales dans une case = qui a fait la ronde (nom complet et heure de fin au survol ou au toucher long). « ! » rouge le jour même = heure limite dépassée sans ronde démarrée.${e.mode === 'an' ? '<br>En vue année, le chiffre de la case = nombre de rondes faites dans la semaine.' : ''}</div></div>`;
    if (window.ANA) ANA.tabs('etat');
    const M = $('#main');
    M.onchange = ev => { const t = ev.target; if (t.id === 'et_y') e.y = +t.value; if (t.id === 'et_m') e.m = +t.value; if (t.id === 'et_f') e.f = t.value; if (t.id === 'et_t') e.t = t.value; if (/^et_/.test(t.id)) renderEtat(); };
    M.onclick = ev => { const b = ev.target.closest('[data-em],[data-enav],[data-ec],[data-ew]'); if (!b) return;
      if (b.dataset.em) { e.mode = b.dataset.em; return renderEtat(); }
      if (b.dataset.enav) { const v = +b.dataset.enav; if (!v) { e.y = T.getFullYear(); e.m = T.getMonth(); } else { const x = new Date(e.y, e.m + v, 1); e.y = x.getFullYear(); e.m = x.getMonth(); } return renderEtat(); }
      if (b.dataset.ew) { const w = new Date(b.dataset.ew); e.mode = 'mois'; e.y = w.getFullYear(); e.m = w.getMonth(); return renderEtat(); }
      const v = b.dataset.ec; if (v.includes('|')) { const [k, d] = v.split('|'); const dr = D(k); if (!dr.run && !dr.edit) dr.date = d; return C.go('ronde', k); } C.go('ronde', v); };
  }


  /* ---------- indicateurs pour le tableau de bord : même calcul que l'onglet État ---------- */
  function stats(d1, d2) {
    const T = new Date(C.TODAY); T.setHours(0, 0, 0, 0); const end = new Date(d2 + 'T12:00') < T ? new Date(d2 + 'T12:00') : new Date(T);
    return CFG.order.filter(F).map(k => { const f = F(k), p = plan(f), r = { k, nom: f.nom, prev: 0, ok: 0, tard: 0, ko: 0, cours: 0 };
      for (let d = new Date(d1 + 'T12:00'); d <= end; d = addD(d, 1)) { const c = cellState(k, p, d).c;
        if (c === 'np' || c === 'avenir') { continue; } if (c === 'afaire') continue;
        r.prev++; if (c === 'ok') r.ok++; else if (c === 'tard') r.tard++; else if (c === 'ko' || c === 'nc' || c === 'late') r.ko++; else r.cours++; }
      return r; });
  }
  /* B3.21 : rondes prévues aujourd'hui pas encore terminées → bandeau de rappel et pastille du menu */
  /* B3.22 : qui est prévu pour une ronde (horaire de la ronde × prestations du jour) */
  const court = f => { const c = f.court || String(f.nom || '').replace(/^Ronde\s+(du\s+|de\s+la\s+|d')?/i, '').slice(0, 14); return c.charAt(0).toUpperCase() + c.slice(1); };
  /* B3.23 : une personne désignée sur la ronde l'emporte sur « à tous ceux de l'horaire » */
  const prevus = (k, d) => { const f = F(k); if (!f || !window.PRS || !PRS.ready()) return []; const dz = PRS.designated ? PRS.designated(k, d) : []; if (dz.length) return dz; return f.horaire ? PRS.onDuty(f.horaire, d) : []; };
  const formsInfo = () => CFG.order.filter(F).map(k => ({ k, nom: F(k).nom, court: court(F(k)), horaire: F(k).horaire || '' }));
  function assignInfo(d) { const x = new Date(d + 'T12:00'); return CFG.order.filter(F).map(k => ({ k, f: F(k) })).filter(o => o.f.horaire && expected(plan(o.f), x)).map(o => ({ k: o.k, nom: o.f.nom, court: court(o.f), horaire: o.f.horaire })); }
  function due() { if (!K('ronde.rel')) return []; const td = C.iso(C.TODAY), me = C.me ? C.me() : ''; return today().filter(x => ['afaire', 'late', 'pause', 'cours'].includes(x.c)).map(x => { const pv = prevus(x.k, td); return { ...x, lim: F(x.k).limite || '', prevus: pv, mine: pv.includes(me) }; }); }
  function banner() {
    const R = { late: 0, afaire: 1, pause: 2, cours: 3 }, L = due().sort((a, b) => (b.mine - a.mine) || (R[a.c] - R[b.c])); if (!L.length) return '';
    return `<div class="rdue">${L.map(x => { const late = x.c === 'late', run = x.c === 'cours' || x.c === 'pause';
      return `<button class="rdue-i ${late ? 'late' : run ? 'run' : ''}" data-rdue="${esc(x.k)}"><b>${late ? '⚠ ' : run ? '▶ ' : '○ '}${esc(x.nom)}</b><span>${late ? `heure limite ${esc(x.lim)} dépassée · pas encore démarrée` : run ? (x.c === 'pause' ? 'en pause · à terminer aujourd\'hui' : 'en cours · à terminer') : x.lim ? `à faire avant ${esc(x.lim)}` : 'à faire aujourd\'hui'}</span>${x.mine ? '<span class="rdue-me">pour vous</span>' : ''}${x.prevus.length ? `<span class="rdue-p">prévu : ${esc(x.prevus.join(', '))}</span>` : ''}</button>`; }).join('')}</div>`;
  }
  document.addEventListener('click', ev => { const b = ev.target.closest('[data-rdue]'); if (b) { ev.preventDefault(); C.go('ronde', b.dataset.rdue); } });
  function today() {
    const T = new Date(C.TODAY); T.setHours(12, 0, 0, 0);
    return CFG.order.filter(F).map(k => { const f = F(k), p = plan(f), c = cellState(k, p, T); return { k, nom: f.nom, c: c.c, lab: CEL[c.c][1], rec: c.rec || null, prevu: expected(p, T) }; }).filter(x => x.prevu || x.rec);
  }
  /* B3.13 : un équipement « Ronde » pour chaque ronde ; ronde adoucisseur le samedi */
  function migrate313() {
    if (C.lvl('param') < 2) return false; let ch = false;
    const ad = CFG.forms.ronde_adoucisseur; if (ad && !ad._m313) { ad.periode = 'samedi'; ad._m313 = true; ch = true; C.log('Rondes', 'Ronde adoucisseur : à faire le samedi (B3.13)'); }
    CFG.order.filter(F).forEach(k => { const f = F(k); if (!C.EQ().some(x => x.cat === 'Ronde' && x.nom === 'Ronde · ' + f.nom)) { eqRonde(f); ch = true; } });
    return ch;
  }
  /* ---------- import Excel : un onglet par ronde ---------- */
  function needXlsx() { return window.XLSX ? Promise.resolve(window.XLSX) : new Promise((ok, ko) => { const sc = document.createElement('script'); sc.src = 'xlsx.full.min.js'; sc.onload = () => ok(window.XLSX); sc.onerror = () => ko(new Error('bibliothèque Excel introuvable')); document.head.appendChild(sc); }); }
  const xfields = f => flat(f);
  const sheetName = (f, used) => { let n = f.nom.replace(/[\[\]:*?\/\\]/g, ' ').slice(0, 31).trim() || 'Ronde'; let m = n, i = 2; while (used.has(m)) m = n.slice(0, 28) + ' ' + i++; used.add(m); return m; };
  async function template() {
    let X; try { X = await needXlsx(); } catch (e) { return C.toast('Impossible de charger le module Excel : ' + e.message); }
    const wb = X.utils.book_new(), used = new Set(['Lisez-moi']);
    const info = [['Modèle d\'import des rondes · ' + C.fr(C.iso(C.TODAY))], [''], ['• Un onglet par ronde. Ne modifiez pas les 3 premières lignes (ronde, clés, libellés).'], ['• Une ligne par ronde à partir de la ligne 4 : date (AAAA-MM-JJ ou JJ/MM/AAAA), heure, technicien, note, puis les valeurs.'], ['• Nombres avec virgule ou point. Cases à cocher : Oui. Listes : une des valeurs indiquées entre [ ].'], ['• Une seule ronde par jour : une date déjà enregistrée est ignorée.'], ['• Les valeurs hors seuil sont signalées en rouge dans la ronde, sans créer d\'anomalie (historique).']];
    X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(info), 'Lisez-moi');
    CFG.order.filter(k => F(k) && F(k).layout !== 'table').forEach(k => { const f = F(k), L = xfields(f);
      const ws = X.utils.aoa_to_sheet([['__ronde', k, f.nom], ['date', 'heure', 'technicien', 'note', ...L.map(x => x.key)], ['Date', 'Heure', 'Technicien', 'Note', ...L.map(x => `${x.sec.title} › ${x.label}${x.unit ? ' (' + x.unit + ')' : ''}${(x.type === 'select' || x.type === 'combo') && x.options?.length ? ' [' + x.options.join('|') + ']' : x.type === 'checkbox' ? ' [Oui]' : ''}${x.min != null || x.max != null ? ` {${x.min ?? ''}–${x.max ?? ''}}` : ''}`)]]);
      ws['!cols'] = [{ wch: 12 }, { wch: 8 }, { wch: 16 }, { wch: 24 }, ...L.map(() => ({ wch: 18 }))]; ws['!rows'] = [{ hidden: false }, { hpt: 14 }, { hpt: 48 }];
      X.utils.book_append_sheet(wb, ws, sheetName(f, used)); });
    X.writeFile(wb, `modele_import_rondes_${C.iso(C.TODAY)}.xlsx`); C.toast('Modèle Excel téléchargé');
  }
  const xdate = v => { if (v == null || v === '') return null; if (v instanceof Date && !isNaN(v)) return C.iso(new Date(v.getFullYear(), v.getMonth(), v.getDate(), 12)); if (typeof v === 'number') { const d = new Date(Math.round((v - 25569) * 864e5)); return C.iso(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12)); }
    const t = String(v).trim(); let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`; m = t.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})/); if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; return null; };
  const xtime = v => { if (v == null || v === '') return ''; if (v instanceof Date) return v.toTimeString().slice(0, 5); if (typeof v === 'number') { const m = Math.round((v % 1) * 1440); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); } const m = String(v).match(/(\d{1,2})\s*[h:]\s*(\d{2})/); return m ? m[1].padStart(2, '0') + ':' + m[2] : ''; };
  const xval = (x, v) => { if (v == null || v === '') return ''; if (typeof v === 'number') return x.type === 'number' ? fmt(v) : String(v); if (v instanceof Date) return x.type === 'time' ? v.toTimeString().slice(0, 5) : C.iso(v); const t = String(v).trim(); if (x.type === 'checkbox') return /^(oui|x|✓|1|vrai|true)$/i.test(t) ? 'Oui' : ''; return t; };
  async function importXlsx(file) {
    let X; try { X = await needXlsx(); } catch (e) { return C.toast('Impossible de charger le module Excel : ' + e.message); }
    let wb; try { wb = X.read(await file.arrayBuffer(), { type: 'array', cellDates: true }); } catch (e) { return C.toast('Fichier illisible : ' + e.message); }
    const plan0 = [], R = [];
    wb.SheetNames.forEach(sn => { const A = X.utils.sheet_to_json(wb.Sheets[sn], { header: 1, raw: true, defval: '' }); if (!A.length || A[0][0] !== '__ronde') return;
      const k = A[0][1], f = F(k); if (!f || f.layout === 'table') { plan0.push({ sn, nom: A[0][2] || k, err: 'ronde inconnue dans l\'appli' }); return; }
      const keys = A[1] || [], FX = Object.fromEntries(flat(f).map(x => [x.key, x])); const P = { sn, nom: f.nom, n: 0, dup: 0, nodate: 0, al: 0, vals: 0, unk: keys.slice(4).filter(x => x && !FX[x]).length }; const seen = new Set();
      A.slice(3).forEach(row => { if (!row.some(c => c !== '' && c != null)) return; const date = xdate(row[0]); if (!date) { P.nodate++; return; }
        if (seen.has(date) || HIST.some(h => h.form === k && h.date === date && h.etat !== 'Annulée')) { P.dup++; return; } seen.add(date);
        const vals = {}; keys.forEach((key, c) => { if (c < 4 || !FX[key]) return; const v = xval(FX[key], row[c]); if (filled(v)) vals[key] = v; });
        if (!Object.keys(vals).length) { P.nodate++; return; }
        const fl = flat(f), alerts = check(f, vals).map(a => ({ key: a.key, txt: a.txt }));
        R.push({ id: uuid(), _new: true, ref: '', form: k, date, heure: xtime(row[1]) || '—', par: String(row[2] || '').trim(), note: String(row[3] || '').trim(), vals, ts: {}, rows: [], appels: {}, eq: {}, nf: fl.filter(x => filled(vals[x.key])).length, total: fl.length, alerts, src: 'import Excel', etat: 'Terminée' });
        P.n++; P.vals += Object.keys(vals).length; P.al += alerts.length; });
      plan0.push(P); });
    if (!plan0.length) return C.toast('Aucun onglet de ronde reconnu : utilisez le modèle Excel de l\'appli');
    $('#modal').innerHTML = `<div class="modal"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="xit"><h2 id="xit">Import Excel · aperçu</h2><p class="mut">${esc(file.name)}</p>
      <div class="scroll"><table class="otb"><thead><tr><th>Onglet</th><th>À importer</th><th>Valeurs</th><th>Hors seuil</th><th>Ignorées</th></tr></thead><tbody>${plan0.map(p => p.err ? `<tr><td>${esc(p.sn)}</td><td colspan="4" class="mut">${esc(p.err)}</td></tr>` : `<tr><td>${esc(p.nom)}</td><td><b>${p.n}</b></td><td>${p.vals}</td><td>${p.al}</td><td class="mut">${p.dup ? p.dup + ' déjà enregistrée(s)' : ''}${p.dup && p.nodate ? ' · ' : ''}${p.nodate ? p.nodate + ' sans date ou vide(s)' : ''}${p.unk ? ' · ' + p.unk + ' colonne(s) inconnue(s)' : ''}</td></tr>`).join('')}</tbody></table></div>
      <p class="mut">Les rondes importées sont marquées « import Excel ». Les valeurs hors seuil sont signalées dans la ronde, sans créer d'anomalie.</p>
      <div class="row" style="margin-top:12px"><button class="btn sec" data-x>Annuler</button><span class="sp"></span><button class="btn" data-y ${R.length ? '' : 'disabled'}>Importer ${R.length} ronde${R.length > 1 ? 's' : ''}</button></div></div></div>`;
    $('#modal').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; $('#modal').innerHTML = ''; if (!('y' in b.dataset)) return;
      R.forEach(h => { seq++; h.ref = `RD-${h.date.slice(0, 4)}-${String(seq).padStart(5, '0')}`; HIST.push(h); }); HIST.sort((a, b) => (a.date + (a.heure || '')).localeCompare(b.date + (b.heure || '')));
      C.log('Import Excel rondes', `${R.length} ronde(s) · ${file.name}`); C.toast(`${R.length} ronde(s) importée(s)`); renderList(); };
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
    const fieldsTable = (p, L) => `<div class="scroll"><table class="atab"><thead><tr><th>Clé</th><th>Libellé</th><th>Type</th><th>Unité</th><th>Options (séparées par |)</th><th>Indication</th><th>Min</th><th>Max</th><th>Doit être ≥ champ</th><th>Large</th><th></th></tr></thead><tbody>${L.map((x, i) => `<tr><td>${I(`${p}.${i}.key`, x.key, 'style="width:150px"')}</td><td>${I(`${p}.${i}.label`, x.label, 'style="min-width:200px"')}</td><td>${T(`${p}.${i}.type`, x.type)}</td><td>${I(`${p}.${i}.unit`, x.unit, 'style="width:70px"')}</td><td>${['select', 'combo'].includes(x.type) ? O(`${p}.${i}.options`, x.options) : '<span class="mut">—</span>'}</td><td>${I(`${p}.${i}.placeholder`, x.placeholder, 'style="width:120px"')}</td><td>${x.type === 'number' ? N(`${p}.${i}.min`, x.min) : ''}</td><td>${x.type === 'number' ? N(`${p}.${i}.max`, x.max) : ''}</td><td>${x.type === 'number' ? I(`${p}.${i}.ref`, x.ref, 'list="ra_keys" style="width:150px" data-ref="1"') : ''}${x.sauto ? `<button class="btn sec s" data-sval="${p}.${i}" title="Seuil déduit de la fiche papier : cliquez pour le valider">auto · ✓ valider</button>` : ''}${x.type === 'number' ? `<button class="btn sec s" data-oost="${p}.${i}" title="Consigne, case à cocher et texte d'anomalie si la valeur sort du seuil">${x.oos && (x.oos.msg || x.oos.ck || x.oos.an) ? '⚑ Si hors seuil' : '+ Si hors seuil'}</button>` : ''}</td><td><input type="checkbox" data-p="${p}.${i}.wide" data-t="bool" ${x.wide ? 'checked' : ''} ${dis}></td><td>${mv(p, i, L.length)}</td></tr>${st.oosOpen[st.af + '|' + p + '.' + i] ? `<tr class="oosr"><td colspan="11"><div class="f3"><div class="field"><label>Consigne affichée au technicien</label><input data-oos="${p}.${i}|msg" value="${esc(x.oos?.msg || '')}" placeholder="Ex : Permuter les bonbonnes mixbed" ${dis}></div><div class="field"><label>Case à cocher (si hors seuil)</label><input data-oos="${p}.${i}|ck" value="${esc(x.oos?.ck || '')}" placeholder="Ex : Bonbonnes mixbed permutées" ${dis}></div><div class="field"><label>Texte ajouté à l'anomalie</label><input data-oos="${p}.${i}|an" value="${esc(x.oos?.an || '')}" placeholder="Ex : Commander de nouvelles bouteilles mixbed" ${dis}></div></div></td></tr>` : ''}`).join('')}</tbody></table></div>${ed ? `<button class="btn sec s" data-add="${p}" style="margin-top:6px">+ Champ</button>` : ''}`;
    const keysDl = `<datalist id="ra_keys">${flat(f).map(x => `<option value="${esc(x.key)}">${esc(x.label)}</option>`).join('')}</datalist>`;
    const pz = at => st.clip && ed && f.layout !== 'table' ? `<button class="apaste" data-apaste="${at}">⤵ Coller ici « ${esc(st.clip.sec.title)} »</button>` : '';
    let body;
    if (f.layout === 'table') body = `<div class="card"><h3>Colonnes</h3><p class="mut">Les colonnes Installation, Bâtiment et Local sont fixes : le bâtiment et le local viennent de Paramètres › Arborescences. « Dernier encodage » est calculé.</p>${fieldsTable('columns', f.columns)}</div>
      <div class="card"><h3>Lignes préremplies (${f.rows.length})</h3><div class="scroll"><table class="atab"><thead><tr><th>Installation</th><th>Local (Paramètres)</th><th>Bâtiment</th>${f.columns.filter(c => c.type === 'text' && c.key !== 'remarque').map(c => `<th>${esc(c.label)}</th>`).join('')}<th>Note</th><th></th></tr></thead><tbody>${f.rows.map((r, i) => `<tr><td>${I(`rows.${i}.nom`, r.nom)}</td><td><input list="ra_loc" data-loc="rows.${i}.lieu" value="${esc(C.locCode(r.lieu))}" ${dis} style="width:110px"></td><td class="mut">${esc(C.locBat(r.lieu))}</td>${f.columns.filter(c => c.type === 'text' && c.key !== 'remarque').map(c => `<td>${I(`rows.${i}.${c.key}`, r[c.key], 'style="width:90px"')}</td>`).join('')}<td>${I(`rows.${i}._note`, r._note)}</td><td>${mv('rows', i, f.rows.length)}</td></tr>`).join('')}</tbody></table></div>${ed ? '<button class="btn sec s" data-addrow style="margin-top:6px">+ Ligne</button>' : ''}</div>`;
    else body = f.sections.map((s, si) => { const p = `sections.${si}`, open = st.aopen[s.id];
      return `<div class="card asec"><div class="row"><button class="rsh" data-aopen="${s.id}" style="flex:1"><span class="rst"><b>${si + 1}. ${esc(s.title)}</b><span class="mut">${{ champs: 'Champs', matrice: 'Matrice', appels: 'Appels' }[s.mode]} · ${s.mode === 'matrice' ? s.rows.length + ' lignes × ' + s.cols.length + ' colonnes' + (s.fields.length ? ' + ' + s.fields.length + ' champs' : '') : s.mode === 'appels' ? (s.lignes || 3) + ' lignes au départ' : s.fields.length + ' champs'}${s.lieu ? ' · local ' + esc(C.locCode(s.lieu)) : ''}</span></span><span class="chev">${open ? '▾' : '▸'}</span></button>${ed ? `<button class="btn sec s" data-acopy="${si}" title="Copier cette section pour la coller ailleurs">Copier</button>` : ''}${mv('sections', si, f.sections.length)}</div>
      ${open ? `<div class="af2" style="margin-top:8px"><div class="field"><label>Titre</label>${I(p + '.title', s.title)}</div><div class="field"><label>Sous-titre</label>${I(p + '.subtitle', s.subtitle)}</div>
        <div class="field"><label>Local (Paramètres › Arborescences)</label><input list="ra_loc" data-loc="${p}.lieu" value="${esc(C.locCode(s.lieu))}" placeholder="ex. 0Z10" ${dis}><div class="mut">${esc(C.locPath(s.lieu))}</div></div>
        <div class="field"><label>Affichage</label><select data-p="${p}.mode" ${dis}>${[['champs', 'Champs'], ['matrice', 'Matrice (lignes × colonnes)'], ['appels', 'Appels (tableau)']].map(([v, l]) => `<option value="${v}" ${v === s.mode ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="field" style="grid-column:1/-1"><label>Message d'avertissement</label>${I(p + '.warning', s.warning)}</div></div>
        ${s.mode === 'appels' ? `<div class="field" style="max-width:240px"><label>Lignes au départ</label>${N(p + '.lignes', s.lignes)}</div><p class="mut">Colonnes : ${CALLC.map(c => c[1]).join(', ')}. Chaque appel peut devenir un correctif.</p>` : ''}
        ${s.mode === 'matrice' ? `<h4>Colonnes</h4><div class="scroll"><table class="atab"><thead><tr><th>Clé</th><th>Libellé</th><th></th></tr></thead><tbody>${s.cols.map((c, i) => `<tr><td>${I(`${p}.cols.${i}.key`, c.key)}</td><td>${I(`${p}.cols.${i}.label`, c.label)}</td><td>${mv(p + '.cols', i, s.cols.length)}</td></tr>`).join('')}</tbody></table></div>${ed ? `<button class="btn sec s" data-add="${p}.cols">+ Colonne</button>` : ''}
          <h4>Lignes</h4><div class="scroll"><table class="atab"><thead><tr><th>Clé</th><th>Bât.</th><th>Libellé</th><th>Type</th><th>Unité</th><th>Options</th><th>Cible affichée</th><th>Min</th><th>Max</th><th></th></tr></thead><tbody>${s.rows.map((r, i) => `<tr><td>${I(`${p}.rows.${i}.key`, r.key, 'style="width:110px"')}</td><td>${I(`${p}.rows.${i}.bat`, r.bat, 'style="width:60px"')}</td><td>${I(`${p}.rows.${i}.label`, r.label)}</td><td>${T(`${p}.rows.${i}.type`, r.type)}</td><td>${I(`${p}.rows.${i}.unit`, r.unit, 'style="width:60px"')}</td><td>${['select', 'combo'].includes(r.type) ? O(`${p}.rows.${i}.options`, r.options) : ''}</td><td>${I(`${p}.rows.${i}.cible`, r.cible)}</td><td>${r.type === 'number' ? N(`${p}.rows.${i}.min`, r.min) : ''}</td><td>${r.type === 'number' ? N(`${p}.rows.${i}.max`, r.max) : ''}</td><td>${mv(p + '.rows', i, s.rows.length)}</td></tr>`).join('')}</tbody></table></div>${ed ? `<button class="btn sec s" data-add="${p}.rows">+ Ligne</button>` : ''}
          <p class="mut">Clé enregistrée = clé de colonne + « _ » + clé de ligne, ex. ${esc(s.cols[0]?.key || 'chaudiere1')}_${esc(s.rows[0]?.key || 'etat')}.</p><h4>Autres champs de la section</h4>` : ''}
        ${s.mode !== 'appels' ? fieldsTable(p + '.fields', s.fields) : ''}` : ''}</div>`; }).map((h0, si) => (pz(si) + h0)).join('') + pz(f.sections.length) + (ed ? '<button class="btn sec" data-addsec>+ Section</button>' : '');
    if (st.clip && f.layout !== 'table') body = `<div class="alert w row" style="gap:8px;align-items:center"><span style="flex:1">Section « ${esc(st.clip.sec.title)} » copiée depuis ${esc(st.clip.from)}. Choisissez « Coller ici » à l'endroit voulu, dans cette ronde ou dans une autre (changez de ronde ci-dessus).</span><button class="btn sec s" data-aclip>Annuler</button></div>` + body;
    const nA = Object.values(CFG.forms).reduce((a, g) => a + (g.sections || []).reduce((b, sc) => b + (sc.fields || []).filter(x => x.sauto).length + (sc.rows || []).filter(x => x.sauto).length, 0) + (g.columns || []).filter(x => x.sauto).length, 0);
    const nS = Object.values(CFG.forms).reduce((a, g) => a + flat(g).filter(x => x.min != null || x.max != null || x.ref).length + (g.columns || []).filter(x => x.min != null || x.max != null).length, 0);
    return `<div class="card"><div class="row"><h2 style="flex:1;margin:0">Rondes</h2>${ed ? '<button class="btn" data-ra2="new">+ Nouvelle ronde</button>' : ''}</div>
      <div class="row" style="gap:8px;flex-wrap:wrap;align-items:center;margin-top:6px"><span class="mut">${nS} seuil(s) actif(s)${nA ? ` · <b>${nA} à valider</b> (déduits de la fiche papier, marqués « auto » ci-dessous)` : ' · tous validés'}</span>${nA && ed ? '<button class="btn sec s" data-ra2="valall">✓ Tout valider</button>' : ''}</div>
      <div class="row" style="margin-top:10px"><select id="ra_f" aria-label="Ronde">${CFG.order.map(x => `<option value="${x}" ${x === k ? 'selected' : ''}>${esc(F(x).nom)}</option>`).join('')}</select>${ed ? `<button class="btn sec s" data-ra2="up">↑</button><button class="btn sec s" data-ra2="down">↓</button><button class="btn sec" data-ra2="dup">Dupliquer</button><button class="btn sec" data-ra2="del" style="color:var(--bad)">Supprimer</button>` : ''}</div></div>
      ${locDl}${keysDl}<div class="card"><div class="af2"><div class="field"><label>Nom</label>${I('nom', f.nom)}</div><div class="field"><label>Type de ronde</label><select data-p="layout" ${dis}><option value="fiche" ${f.layout !== 'table' ? 'selected' : ''}>Fiche visuelle</option><option value="table" ${f.layout === 'table' ? 'selected' : ''}>Tableau</option></select></div>
        <div class="field"><label>Source / référence</label>${I('source', f.source)}</div><div class="field"><label>Fréquence (texte affiché)</label>${I('freq', f.freq, 'placeholder="ex. Quotidienne 6-14"')}</div>
        <div class="field"><label>Jours prévus</label><div class="rjours">${[[1, 'L'], [2, 'M'], [3, 'M'], [4, 'J'], [5, 'V'], [6, 'S'], [0, 'D']].map(([g, l]) => `<label title="${['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'][g]}"><input type="checkbox" data-rjour="${g}" ${(Array.isArray(f.jours) && f.jours.length ? f.jours.includes(g) : expected(plan(f), new Date(2026, 0, 4 + (g || 7)))) ? 'checked' : ''} ${dis}><span>${l}</span></label>`).join('')}</div></div>
        <div class="field"><label>Horaires de la ronde (qui la fait)</label>${window.PRS && PRS.ready() ? `<div class="rjours rhor">${PRS.codes().filter(c => c.type !== 'absence').map(c => `<label title="${esc(c.lib)}${c.deb ? ' ' + esc(c.deb) + '–' + esc(c.fin) : ''}"><input type="checkbox" data-rhor="${esc(c.code)}" ${String(f.horaire || '').split(',').includes(c.code) ? 'checked' : ''} ${dis}><span>${esc(c.code)}</span></label>`).join('')}</div><div class="mut" style="font-size:12.5px">Plusieurs horaires possibles : la ronde va à tous ceux qui ont l'un d'eux ce jour-là, sauf si quelqu'un est désigné dans le planning.</div>` : '<div class="mut">Prestations non installées (script SQL 19)</div>'}</div>
        <div class="field"><label>Heure limite (rappel, retard le jour même)</label><input type="time" data-p="limite" value="${esc(f.limite || '')}" ${dis}></div>
        <div class="field"><label>Modification par les techniciens après enregistrement</label><select data-p="edit" ${dis}>${Object.entries(EDIT).map(([v, l]) => `<option value="${v}" ${v === f.edit ? 'selected' : ''}>${l}</option>`).join('')}</select></div>${f.edit === 'days' ? `<div class="field"><label>N jours</label>${N('editN', f.editN)}</div>` : ''}</div></div>
      ${body}`;
  }
  const walk = (o, p) => { const a = p.split('.'); const last = a.pop(); for (const x of a) o = o[isNaN(x) ? x : +x]; return [o, isNaN(last) ? last : +last]; };
  /* coller une section : nouvel identifiant de section, clés de champs renommées si elles existent déjà dans la ronde */
  function pasteSec(f, at) {
    const s0 = JSON.parse(JSON.stringify(st.clip.sec)), used = new Set(); let n = 0;
    f.sections.forEach(x => { (x.fields || []).forEach(y => used.add(y.key)); (x.cols || []).forEach(c => used.add(c.key)); });
    const map = {}, uniq = k => { let v = k, i = 2; while (used.has(v)) v = k + '_' + i++; used.add(v); if (v !== k) { map[k] = v; n++; } return v; };
    (s0.fields || []).forEach(y => y.key = uniq(y.key)); (s0.cols || []).forEach(c => c.key = uniq(c.key));
    (s0.fields || []).forEach(y => { if (y.ref && map[y.ref]) y.ref = map[y.ref]; });
    s0.id = 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5); s0.eq = null;
    f.sections.splice(Math.max(0, Math.min(at, f.sections.length)), 0, s0); st.aopen[s0.id] = true; return n;
  }
  function bindAdmin(rer) {
    return {
      change: ev => { const t = ev.target;
        if (t.dataset.oos) { if (!K('ronde.param.m')) return true; const f = F(st.af), [path, part] = t.dataset.oos.split('|'), [o, k] = walk(f, path); const x = o[k]; x.oos = x.oos || {}; x.oos[part] = t.value.trim(); if (!x.oos.msg && !x.oos.ck && !x.oos.an) delete x.oos; C.log('Rondes', `${f.nom} · ${x.key} · si hors seuil (${part}) = ${t.value.trim()}`); return true; }
        if (t.dataset.rhor != null) { if (!K('ronde.param.m')) return true; const f = F(st.af), L = String(f.horaire || '').split(',').filter(Boolean), c = t.dataset.rhor; const N = t.checked ? [...new Set([...L, c])] : L.filter(x => x !== c); f.horaire = N.join(','); C.log('Rondes', `${f.nom} · horaires = ${f.horaire || 'aucun'}`); rer(); return true; }
        if (t.dataset.rjour != null) { if (!K('ronde.param.m')) return true; const f = F(st.af), J = [0, 1, 2, 3, 4, 5, 6].filter(g => (Array.isArray(f.jours) && f.jours.length ? f.jours.includes(g) : expected(plan(f), new Date(2026, 0, 4 + (g || 7))))); const g = +t.dataset.rjour; f.jours = (t.checked ? [...new Set([...J, g])] : J.filter(x => x !== g)).sort(); C.log('Rondes', `${f.nom} · jours prévus = ${f.jours.map(x => 'DLMMJVS'[x]).join(' ') || 'aucun'}`); rer(); return true; }
        if (!t.closest('.card') || !(t.dataset.p || t.dataset.loc || t.id === 'ra_f' || t.id === 'ra_imp')) return false;
        if (t.id === 'ra_f') { st.af = t.value; rer(); return true; }
        if (t.id === 'ra_imp') { const fl = t.files[0]; if (fl) fl.text().then(txt => { try { const j = JSON.parse(txt.replace(/^﻿/, '')); if (!j.forms) throw 0; CFG = convert(j); st.af = ''; C.log('Rondes', 'configuration importée (' + Object.keys(j.forms).length + ' rondes)'); C.toast('Configuration importée'); rer(); } catch (e) { C.toast('Fichier JSON invalide : choisissez config-rondes.json'); } }); return true; }
        if (!K('ronde.param.m')) return true; const f = F(st.af);
        if (t.dataset.loc) { const [o, k] = walk(f, t.dataset.loc); o[k] = t.value.trim() ? C.ensureLoc(t.value.trim()) : null; C.log('Rondes', `${f.nom} · local ${t.value}`); rer(); return true; }
        const [o, k] = walk(f, t.dataset.p); let v = t.type === 'checkbox' ? t.checked : t.value;
        if (t.dataset.t === 'num') v = v === '' ? null : num(v); if (t.dataset.t === 'list') v = v.split('|').map(x => x.trim()).filter(Boolean);
        if (k === 'key') { v = slug(v); }
        if (t.dataset.p === 'layout' && v !== f.layout) { if (v === 'table') { f.columns = f.columns || [{ key: 'valeur', label: 'Valeur', type: 'number', unit: '', options: [] }]; f.rows = f.rows || []; } else f.sections = f.sections || [{ id: nsid(), title: 'Section 1', subtitle: '', lieu: null, eq: null, warning: '', mode: 'champs', fields: [] }]; }
        o[k] = v; if (['min', 'max', 'ref'].includes(k)) o.sauto = false; if (k === 'ref') o.cmp = v ? '>=' : '';
        C.log('Rondes', `${f.nom} · ${t.dataset.p} = ${Array.isArray(v) ? v.join('|') : v}`);
        if (['type', 'mode', 'layout', 'edit', 'title', 'nom'].includes(k)) rer(); return true; },
      click: ev => { const b = ev.target.closest('[data-oost],[data-acopy],[data-apaste],[data-aclip],[data-sval],[data-ra2],[data-mv],[data-rm],[data-add],[data-addsec],[data-addrow],[data-aopen]'); if (!b) return false; const f = F(st.af);
        if (b.dataset.oost) { const k = st.af + '|' + b.dataset.oost; st.oosOpen[k] = !st.oosOpen[k]; rer(); return true; }
        if (b.dataset.acopy) { const sc = f.sections[+b.dataset.acopy]; st.clip = { sec: JSON.parse(JSON.stringify(sc)), from: f.nom }; C.toast(`Section « ${sc.title} » copiée : choisissez « Coller ici » (dans cette ronde ou une autre)`); rer(); return true; }
        if ('aclip' in b.dataset) { st.clip = null; rer(); return true; }
        if (b.dataset.apaste && st.clip && K('ronde.param.m')) { const at = +b.dataset.apaste, n = pasteSec(f, at); C.log('Rondes', `${f.nom} · section « ${st.clip.sec.title} » collée depuis ${st.clip.from} (${n} identifiant(s) renommé(s))`); C.toast(`Section collée${n ? ' · ' + n + ' identifiant(s) renommé(s) pour rester uniques' : ''}`); st.clip = null; rer(); return true; }
        if (b.dataset.aopen) { st.aopen[b.dataset.aopen] = !st.aopen[b.dataset.aopen]; rer(); return true; }
        if (b.dataset.ra2 === 'export') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ appName: 'Mini GMAO · rondes', version: 'GMAO-1', formOrder: CFG.order, forms: Object.fromEntries(Object.entries(CFG.forms).map(([k, g]) => [k, toV30(g)])) }, null, 1)], { type: 'application/json' })); a.download = 'config-rondes.json'; document.body.appendChild(a); a.click(); a.remove(); return true; }
        if (!K('ronde.param.m')) { C.toast('Lecture seule'); return true; }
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
  const byInt = id => HIST.find(h => h.int === id);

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
  /* B3.15 : consignes « si hors seuil » pré-remplies (osmoseur STERILI, niveau NaOH) */
  function migrate315() {
    if (C.lvl('param') < 2) return false; let ch = false;
    const PRE = { st_osmoseur: { msg: 'Permuter les bonbonnes mixbed (et mettre l\'affiche)', ck: 'Bonbonnes mixbed permutées', an: 'Commander de nouvelles bouteilles mixbed' }, labo_naoh_niveau: { msg: 'Veuillez remplir et diluer le NaOH', ck: 'NaOH rempli et dilué', an: '' } };
    Object.values(CFG.forms).forEach(g => { if (g._m315 || g.layout === 'table') return; (g.sections || []).forEach(x => (x.fields || []).forEach(y => { if (PRE[y.key] && !y.oos) { y.oos = { ...PRE[y.key] }; ch = true; } })); g._m315 = true; ch = true; });
    if (ch) C.log('Rondes', 'Consignes « si hors seuil » ajoutées : osmoseur STERILI, niveau NaOH (B3.15)'); return ch;
  }
  /* B3.16 : ronde GTC, le bâtiment devient une colonne (« Z · Prod chaud » → Bât. Z | Prod chaud) ; les identifiants ne changent pas */
  function migrate316() {
    const g = CFG.forms.ronde_gtc_qop; if (!g || g._m316 || C.lvl('param') < 2 || g.layout === 'table') return false;
    (g.sections || []).filter(x => x.mode === 'matrice').forEach(x => x.rows.forEach(r => { const m = /^([A-Za-zÉé]{1,5})\s·\s(.+)$/.exec(r.label || ''); if (m && !r.bat) { r.bat = m[1]; r.label = m[2]; } }));
    g._m316 = true; C.log('Rondes', 'Ronde GTC : colonne Bât. séparée du libellé (B3.16)'); return true;
  }
  /* B3.21 : la ronde QOP rejoint la ronde GTC (une seule ronde du lundi au samedi, limite 11:00).
     Les sections QOP sont copiées à la fin de la ronde GTC (clés renommées « qop_… » seulement en cas de doublon) ;
     l'ancienne ronde QOP sort de la liste mais garde tout son historique (consultable, exportable, visible dans État des rondes). */
  function migrate321() {
    const g = CFG.forms.ronde_gtc_qop, q = CFG.forms.ronde_qop; if (!g || g._m321 || C.lvl('param') < 2 || g.layout === 'table') return false;
    if (q && q.layout !== 'table' && CFG.order.includes('ronde_qop')) {
      const used = new Set(flat(g).map(x => x.key)), ids = new Set((g.sections || []).map(x => x.id).filter(Boolean));
      (q.sections || []).forEach(sec0 => { const sec = JSON.parse(JSON.stringify(sec0));
        const keys = flat({ sections: [sec] }).map(x => x.key);
        if (keys.some(k => used.has(k))) { (sec.fields || []).forEach(x => { x.key = 'qop_' + x.key; }); (sec.rows || []).forEach(r => { r.key = 'qop_' + r.key; }); }
        if (sec.id && ids.has(sec.id)) sec.id = 'qop_' + sec.id;
        if (!/qop/i.test(sec.title || '')) sec.title = 'QOP · ' + (sec.title || 'relevés');
        flat({ sections: [sec] }).forEach(x => used.add(x.key)); g.sections.push(sec); });
      CFG.order = CFG.order.filter(k => k !== 'ronde_qop');
    }
    const old = g.nom; g.nom = 'Ronde GTC / QOP';
    const e = C.EQ().find(x => x.cat === 'Ronde' && x.nom === 'Ronde · ' + old); if (e && old !== g.nom) e.nom = 'Ronde · ' + g.nom;
    if (!Array.isArray(g.jours) || !g.jours.length) g.jours = [1, 2, 3, 4, 5, 6]; if (!g.limite) g.limite = '11:00';
    g._m321 = true; C.log('Rondes', 'Rondes GTC et QOP regroupées : « Ronde GTC / QOP », du lundi au samedi, limite 11:00 (B3.21)'); return true;
  }
  /* B3.22 : chaque ronde reçoit l'horaire de l'équipe qui la fait (une seule fois, modifiable ensuite) */
  function migrate322() {
    if (!window.PRS || !PRS.ready() || C.lvl('param') < 2) return false; let ch = false; const has = c => !!PRS.code(c);
    const map = { ronde_matin: 'M', ronde_gtc_qop: 'M', ronde_soir: 'S', ronde_samedi: 'SA', ronde_adoucisseur: 'SA' };
    Object.entries(map).forEach(([k, c]) => { const f = CFG.forms[k]; if (f && !f._m322) { if (!f.horaire && has(c)) f.horaire = c; f._m322 = true; ch = true; } });
    if (ch) C.log('Rondes', 'Horaire attribué aux rondes : Matin (matin, GTC/QOP), Soir, Samedi (samedi, adoucisseur) (B3.22)'); return ch;
  }
  /* B3.24 : le samedi, les techniciens sont souvent en Matin : la ronde du samedi et l'adoucisseur vont à « SA ou M » */
  function migrate324() {
    if (!window.PRS || !PRS.ready() || C.lvl('param') < 2) return false; let ch = false;
    ['ronde_samedi', 'ronde_adoucisseur'].forEach(k => { const f = CFG.forms[k]; if (f && !f._m324) { if (f.horaire === 'SA' && PRS.code('M')) f.horaire = 'SA,M'; f._m324 = true; ch = true; } });
    if (ch) C.log('Rondes', 'Ronde du samedi et adoucisseur : horaires Samedi ou Matin (B3.24)'); return ch;
  }
  function migrate() { const a = migrate38(), b = migrate310(), c = migrate311(), d = migrate313(), e = migrate315(), f6 = migrate316(), g7 = migrate321(), h8 = migrate322(), i9 = migrate324(); return a || b || c || d || e || f6 || g7 || h8 || i9; }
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
  return { perSet, assignInfo, formsInfo, prevus, due, banner, who: h => whoTxt(h), stats, today, etat: renderEtat, byInt, stateOf, migrate, flat, num, F, _dump: () => CFG, _hist: () => HIST, init, render, renderAdmin, bindAdmin, forEq: e => HIST.filter(h => h.etat !== 'Annulée' && (Object.values(h.eq || {}).some(x => x == e.id) || (e.cat === 'Ronde' && F(h.form) && e.nom === 'Ronde · ' + F(h.form).nom))) };
})();
