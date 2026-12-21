/* Planning de la maquette GMAO : vue jour et semaine d'un technicien, vue équipe,
   glisser-déposer à la souris ou au doigt (poignée ⠿), charge par rapport à la disponibilité. */
window.PLAN = (() => {
  let C, $, esc, iso, TODAY, toast;
  const SLOT = 26;                 // hauteur d'un créneau de 30 min (px)
  const H0 = 5 * 60, H1 = 22 * 60; // 05:00 → 22:00, comme la feuille « Planning hebdo »
  const DISPO = 7.6;               // heures disponibles par jour (38 h / 5 j)
  const TECHS = () => { const t = C.techs(), m = st.team === '__mine' ? (window.mineNames ? window.mineNames() : []) : st.team && window.TEAMS ? TEAMS.memberNames(st.team) : null; return m ? t.filter(x => m.includes(x)) : t; };
  const CREN0 = { P1: '06:00', P0: '08:00', P2: '16:30' };
  const st = { mode: null, tech: 'Peter', day: null, we: false, q: '', cat: '', bat: '', only: 'tous' };
  const toMin = t => { const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0); };
  const hhmm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  const dur = i => +i.h || 1;
  const start = i => toMin(i.cin || CREN0[i.cren] || '08:00');
  const addD = (d, n) => { const x = new Date(d + 'T00:00'); x.setDate(x.getDate() + n); return iso(x); };
  const monday = d => { const x = new Date(d + 'T00:00'); const k = (x.getDay() + 6) % 7; x.setDate(x.getDate() - k); return iso(x); };
  const lab = (d, o) => new Date(d + 'T00:00').toLocaleDateString('fr-BE', o);
  const fmtH = h => (Math.round(h * 100) / 100).toString().replace('.', ',') + ' h';
  const PK = m => 'plan.' + (m === 'semaine' ? 'jour' : m), can = () => C.lvl(PK(st.mode)) >= 2;
  const open = () => C.INT().filter(i => !i.hist && !i.real && !['Réalisée', 'Clôturée', 'Annulée'].includes(i.etat?.[0]));
  const on = (tech, d) => open().filter(i => i.plan === d && (i.t1 === tech || i.t2 === tech) && i.cin != null);
  const backlog = () => open().filter(i => !i.plan || i.plan < iso(TODAY) || i.cin == null)
    .filter(i => (!st.q || C.titleOf(i).toLowerCase().includes(st.q)) && (!st.cat || (i.eq?.cat || 'COR') === st.cat) && (!st.bat || i.eq?.bat === st.bat) && (st.only === 'tous' || (st.only === 'retard' ? i.plan && i.plan < iso(TODAY) : st.only === 'attr' ? !i.plan && i.t1 : !i.plan)))
    .sort((a, b) => (a.plan || '9') < (b.plan || '9') ? -1 : 1);
  const load = (tech, d) => on(tech, d).reduce((s, i) => s + dur(i), 0);
  /* B3.22 : disponibilité = heures de l'horaire encodé dans les prestations (0 si absent), sinon valeur standard */
  const dispo = (tech, d) => { const h = window.PRS && PRS.ready() ? PRS.hoursOf(tech, d) : null; if (h != null) return h; const k = new Date(d + 'T00:00').getDay(); return k && k < 6 ? DISPO : 0; };
  const pct = (h, dp) => dp ? Math.round(h / dp * 100) : (h ? 999 : 0);

  function init(ctx) { C = ctx; ({ $, esc, iso, TODAY, toast } = ctx); if (!st.day) { st.day = iso(TODAY); st.mode = 'equipe'; st.view = 'cases'; st.per = innerWidth < 700 ? 'jour' : 'semaine'; if (innerWidth < 700 && st.hideBk == null) st.hideBk = true; } } /* B3.40 : smartphone = vue Jour en cartes, liste À planifier repliée */

  /* ---------- rendu ---------- */
  function card(i) {
    const late = i.plan && i.plan < iso(TODAY);
    return `<div class="pc" data-pi="${esc(i.id)}" style="border-left-color:${C.COL[i.t1] || '#cfd8e3'}">${can() ? '<span class="ph" data-drag="' + esc(i.id) + '" aria-label="Glisser pour planifier">⠿</span>' : ''}<div style="min-width:0"><div class="pt">${esc(C.titleOf(i))}</div><div class="mut" style="font-size:12px">${esc(i.ref || '')} · ${esc(i.eq?.cat || 'COR')} · ${i.eq ? 'Bât. ' + esc(i.eq.bat || '?') : esc(i.lieu || '')} · ${fmtH(dur(i))}${late ? ' · <b style="color:var(--bad)">en retard</b>' : !i.plan ? ' · à planifier' : ''}${i.t1 ? ' · ' + esc(i.t1) : ''}</div></div></div>`;
  }
  function dayCol(tech, d) {
    const L = on(tech, d).sort((a, b) => start(a) - start(b)); let end = 0;
    const blocks = L.map(i => { const s = start(i), e = s + dur(i) * 60; const ov = s < end; end = Math.max(end, e);
      return `<div class="pb${ov ? ' ov' : ''}${selId === i.id ? ' sel' : ''}" data-pi="${esc(i.id)}" ${can() ? `data-drag="${esc(i.id)}"` : ''} style="top:${(s - H0) / 30 * SLOT}px;height:${Math.max(dur(i) * 2 * SLOT - 3, SLOT - 3)}px;background:${C.COL[i.t1] || '#e8edf3'}${ov ? ';left:22%' : ''}"><b>${hhmm(s)}–${hhmm(e)}</b> ${esc(C.titleOf(i))}${ov ? '<br><span style="color:#b00020">chevauchement</span>' : ''}${can() ? `<span class="eg et" data-edge="top" aria-label="Tirer pour changer l'heure de début"></span><span class="eg eb" data-edge="bot" aria-label="Tirer pour changer la durée"></span>` : ''}</div>`; }).join('');
    return `<div class="pcol" data-day="${d}" data-tech="${esc(tech)}" style="height:${(H1 - H0) / 30 * SLOT}px">${d === iso(TODAY) ? `<div class="now" style="top:${Math.max(0, (new Date().getHours() * 60 + new Date().getMinutes() - H0) / 30 * SLOT)}px"></div>` : ''}${blocks}</div>`;
  }
  function charge(tech, d) {
    const h = load(tech, d), dp = dispo(tech, d), p = pct(h, dp);
    return `<div class="cg" title="Charge = ${fmtH(h)} / ${fmtH(dp)}"><div style="width:${Math.min(p, 100)}%;background:${p > 100 ? 'var(--bad)' : p > 85 ? 'var(--org)' : 'var(--ok)'}"></div></div><div class="mut" style="font-size:12px">${fmtH(h)} · <b style="color:${p > 100 ? 'var(--bad)' : 'inherit'}">${p} %</b></div>`;
  }
  function grid(days) {
    const hours = []; for (let m = H0; m < H1; m += 60) hours.push(`<div style="height:${2 * SLOT}px">${hhmm(m)}</div>`);
    return `<div class="pg" style="grid-template-columns:44px repeat(${days.length},minmax(0,1fr))">
      <div></div>${days.map(d => `<div class="phd${d === iso(TODAY) ? ' td' : ''}"><b>${lab(d, { weekday: days.length > 1 ? 'short' : 'long', day: '2-digit', month: '2-digit' })}</b>${charge(st.tech, d)}</div>`).join('')}
      <div class="phr">${hours.join('')}</div>${days.map(d => dayCol(st.tech, d)).join('')}</div>`;
  }
  function team(days) {
    return `<div class="scroll"><table class="pt2"><thead><tr><th>Technicien</th>${days.map(d => `<th${d === iso(TODAY) ? ' class="td"' : ''}>${lab(d, { weekday: 'short', day: '2-digit', month: '2-digit' })}</th>`).join('')}<th>Semaine</th></tr></thead><tbody>${TECHS().map(t => {
      const tot = days.reduce((s, d) => s + load(t, d), 0), dispo = DISPO * days.filter(d => { const k = new Date(d + 'T00:00').getDay(); return k && k < 6; }).length;
      return `<tr><td><span class="sw" style="background:${C.COL[t] || '#ddd'}"></span><b>${esc(t)}</b></td>${days.map(d => { const L = on(t, d); const h = load(t, d), p = Math.round(h / DISPO * 100);
        return `<td class="pcell" data-day="${d}" data-tech="${esc(t)}" data-cell="1"><div class="cg"><div style="width:${Math.min(p, 100)}%;background:${p > 100 ? 'var(--bad)' : p > 85 ? 'var(--org)' : 'var(--ok)'}"></div></div><div style="font-size:12px">${h ? fmtH(h) + ' · ' + p + ' %' : '<span class="mut">libre</span>'}</div>${L.slice(0, 3).map(i => `<div class="chip" data-pi="${esc(i.id)}" ${can() ? `data-drag="${esc(i.id)}"` : ''} style="background:${C.COL[t] || '#eee'}">${hhmm(start(i))} ${esc(C.titleOf(i)).slice(0, 22)}</div>`).join('')}${L.length > 3 ? `<div class="mut" style="font-size:12px">+${L.length - 3}</div>` : ''}</td>`; }).join('')}
      <td class="n"><b>${fmtH(tot)}</b><div class="mut" style="font-size:12px">${dispo ? Math.round(tot / dispo * 100) + ' % de ' + fmtH(dispo) : ''}</div></td></tr>`; }).join('')}</tbody></table></div>`;
  }
  /* paramètres passés à la grille des prestations */
  let lastDays = [];
  /* B3.25 : boutons « liste À planifier » et « Agrandir » dans toutes les vues du planning (mémorisés sur l'appareil) */
  const VB = annual => `${annual || true ? '' : `<button class="btn sec" data-pbk aria-pressed="${!!st.hideBk}" title="Afficher / masquer la liste À planifier">${st.hideBk ? '▶ Afficher À planifier' : '◀ Masquer la liste'}</button>`}<button class="btn sec" data-pfull aria-pressed="${!!st.full}" title="Agrandir : masque le menu de gauche">${st.full ? '⤡ Réduire' : '⛶ Agrandir'}</button>`;
  const toggleFull = () => { st.full = !st.full; try { localStorage.setItem('gmao_plfull', st.full ? '1' : ''); } catch (e) { } };
  /* B3.24 : retirer du planning = date, heure et techniciens effacés ; l'intervention revient dans « À planifier » */
  const unplan = i => { i.plan = null; i.cin = null; i.t1 = null; i.t2 = null; };
  const PP = days => { lastDays = days; const O = window.PRS && PRS.orderTechs ? PRS.orderTechs(TECHS()) : { techs: TECHS() }; return { days, techs: O.techs, groups: O.groups, allTechs: TECHS(), unplan, on, canPlan: can(), canEdit: !!window.can && window.can('plan.equipe.m'), rondes: d => window.RND && RND.assignInfo ? RND.assignInfo(d) : [], forms: window.RND && RND.formsInfo ? RND.formsInfo() : [], sousTraitance: d => C.stOn ? C.stOn(d) : [], openDay: (t, d) => { st.tech = t; st.day = d; st.mode = 'jour'; render(); }, rer: () => render() }; };
  function render() {
    /* B3.31 : un seul écran Planning — Affichage (Cases / Chronologie) × Période (Jour / Semaine / Mois / Année) ; le Plan annuel reste à part */
    const okCases = window.can(PK('equipe')) && !!window.PRS, okChrono = window.can(PK('jour'));
    if (st.mode !== 'annuel') { if (!st.view) st.view = st.mode === 'equipe' ? 'cases' : 'chrono'; if (st.view === 'cases' && !okCases) st.view = 'chrono'; if (st.view === 'chrono' && !okChrono && okCases) st.view = 'cases';
      if (!st.per) st.per = st.mode === 'jour' ? 'jour' : 'semaine';
      if (st.view === 'chrono') { if (!['jour', 'semaine'].includes(st.per)) st.per = 'semaine'; st.mode = st.per; } else { st.mode = 'equipe'; if (window.PRS) PRS.st.span = st.per; } }
    if (!window.can(PK(st.mode))) { const f = ['jour', 'semaine', 'equipe', 'annuel'].find(m => window.can(PK(m))); if (f) st.mode = f; }
    const mon = monday(st.day), N = st.we || st.mode === 'equipe' ? 7 : 5, week = [...Array(N)].map((_, k) => addD(mon, k));
    const span = st.mode === 'equipe' && window.PRS ? PRS.st.span : 'semaine', m0 = st.day.slice(0, 8) + '01', nM = new Date(+st.day.slice(0, 4), +st.day.slice(5, 7), 0).getDate(), month = [...Array(nM)].map((_, k) => addD(m0, k));
    const y0 = st.day.slice(0, 4) + '-01-01', nY = (+st.day.slice(0, 4) % 4 === 0 && (+st.day.slice(0, 4) % 100 !== 0 || +st.day.slice(0, 4) % 400 === 0)) ? 366 : 365, year = [...Array(nY)].map((_, k) => addD(y0, k));
    const span_days = span === 'annee' ? year : span === 'mois' ? month : span === 'jour' ? [st.day] : week;
    const days = st.mode === 'jour' ? [st.day] : week;
    const B = backlog(), cats = [...new Set(open().map(i => i.eq?.cat || 'COR'))], bats = [...new Set(open().map(i => i.eq?.bat).filter(Boolean))].sort();
    const step = st.mode === 'jour' || (st.mode === 'equipe' && span === 'jour') ? 1 : span === 'mois' ? 'm' : span === 'annee' ? 'y' : 7;
    const title = span === 'annee' ? 'Année ' + st.day.slice(0, 4) : span === 'mois' ? new Date(m0 + 'T00:00').toLocaleDateString('fr-BE', { month: 'long', year: 'numeric' }) : st.mode === 'jour' || span === 'jour' ? lab(st.day, { weekday: 'long', day: 'numeric', month: 'long' }) : `Semaine ${C.isoWeek(new Date(mon + 'T00:00'))} · ${lab(week[0], { day: '2-digit', month: '2-digit' })} – ${lab(week[N - 1], { day: '2-digit', month: '2-digit' })}`;
    const wkH = st.mode === 'semaine' ? week.reduce((s, d) => s + load(st.tech, d), 0) : 0, wkD = st.mode === 'semaine' ? week.reduce((s, d) => s + dispo(st.tech, d), 0) : 0;
    if (st.hideBk == null) { try { st.hideBk = localStorage.getItem('gmao_hidebk') === '1'; } catch (e) { st.hideBk = false; } }
    if (window.PRS) PRS.keep();
    if (st.full == null) { try { st.full = localStorage.getItem('gmao_plfull') === '1'; } catch (e) { st.full = false; } } if (window.PRS) PRS.st.full = st.full;
    document.body.classList.add('plwide'); document.body.classList.toggle('plfull', !!st.full);
    $('#main').innerHTML = `<h1>Planning</h1>
    <div class="tabs">${okCases || okChrono ? `<button data-pm="plan" class="${st.mode !== 'annuel' ? 'on' : ''}">Planning</button>` : ''}${window.can(PK('annuel')) ? `<button data-pm="annuel" class="${st.mode === 'annuel' ? 'on' : ''}">Plan annuel</button>` : ''}${window.can('plan.ann') ? '<button data-ringcfg="planning|plan.ann" title="Régler les anneaux du planning (clic droit / appui long)">◎ Anneaux</button>' : ''}</div>
    ${st.mode === 'annuel' ? '' : `<div class="row hs" style="margin-top:12px">
      ${(window.TEAMS && TEAMS.all().length) || (window.mineNames && window.mineNames().length) ? `<select id="pteam" class="who" style="max-width:none"><option value="">Toutes les équipes</option>${window.mineNames && window.mineNames().length ? `<option value="__mine" ${st.team === '__mine' ? 'selected' : ''}>Mes collaborateurs (${window.mineNames().length})</option>` : ''}${(window.TEAMS ? TEAMS.all() : []).filter(t => t.actif).map(t => `<option value="${t.id}" ${t.id === st.team ? 'selected' : ''}>${esc(t.nom)}</option>`).join('')}</select>` : ''}
      ${st.mode !== 'equipe' ? `<select id="ptech" class="who" style="max-width:none">${TECHS().map(t => `<option ${t === st.tech ? 'selected' : ''}>${esc(t)}</option>`).join('')}${window.PERS?.techPairs ? PERS.techPairs([st.tech]).filter(x => x[0] !== x[1]).map(([n, l]) => `<option value="${esc(n)}" ${n === st.tech ? 'selected' : ''} style="font-style:italic">${esc(l)}</option>`).join('') : ''}</select>` : ''}
      <button class="btn sec" data-pn="${step === 'm' ? '-m' : step === 'y' ? '-y' : -step}" aria-label="Précédent">←</button><button class="btn sec" data-pn="0">Aujourd'hui</button><button class="btn sec" data-pn="${step}" aria-label="Suivant">→</button>
      <input type="date" id="pdate" value="${st.day}" style="min-height:46px;border:1px solid var(--line);border-radius:10px;padding:8px;background:var(--card)">
      ${st.mode === 'semaine' ? `<label class="row" style="min-height:44px"><input type="checkbox" id="pwe" ${st.we ? 'checked' : ''} style="width:20px;height:20px"> week-end</label>` : ''}<div class="tg" role="group" aria-label="Affichage">${okCases ? `<button data-pview="cases" class="${st.view === 'cases' ? 'on' : ''}" title="Grille personnes × jours">▦ Cases</button>` : ''}${okChrono ? `<button data-pview="chrono" class="${st.view === 'chrono' ? 'on' : ''}" title="Blocs horaires, glisser-déposer">⏱ Chronologie</button>` : ''}</div>
      <div class="tg" role="group" aria-label="Période">${[['jour', 'Jour'], ['semaine', 'Semaine'], ['mois', 'Mois'], ['annee', 'Année']].filter(([k]) => st.view === 'cases' || ['jour', 'semaine'].includes(k)).map(([k, l]) => `<button data-pper="${k}" class="${st.per === k ? 'on' : ''}">${l}</button>`).join('')}</div>${VB()}<span class="sp"></span><button class="btn sec" data-pprint>🖨 Imprimer (PDF)</button></div><div id="pdfmsg"></div>
    <h2 style="margin-top:12px">${esc(title)}${st.mode === 'semaine' ? ` <span class="mut" style="font-size:15px;font-weight:400">· ${esc(st.tech)} · ${fmtH(wkH)} / ${fmtH(wkD)} (${pct(wkH, wkD)} %)</span>` : ''}</h2>
    ${st.mode === 'equipe' ? '<p class="mut phint">Double-cliquez un jour (ou un nom) pour ouvrir sa chronologie.</p>' : can() ? '<p class="mut">Glissez une intervention avec sa poignée ⠿ vers une heure de la grille. Glissez un bloc pour le déplacer, ou vers la liste pour le retirer. Tirez le bord haut ou bas d\'un bloc pour changer l\'heure ou la durée (crans de 15 min). Double-cliquez (double-tap) pour la paramétrer.</p>' : '<div class="alert w">Lecture seule : la planification est réservée aux profils autorisés.</div>'}
    <div class="pl${st.hideBk ? ' nobk' : ''}">${st.hideBk ? `<button class="pbk-mini" data-pbk aria-label="Afficher la liste À planifier (${B.length})" title="Afficher la liste À planifier (${B.length})">▶</button>` : ''}<aside class="pbk" data-backlog="1"><div class="row" style="align-items:center"><h3 style="margin:0">À planifier (${B.length})</h3><span class="sp"></span><button class="pbk-x" data-pbk aria-label="Masquer la liste À planifier" title="Masquer la liste">◀</button></div>
      <details class="pf" ${innerWidth >= 900 || st.q || st.cat || st.bat || st.only !== 'tous' ? 'open' : ''}><summary>Filtres</summary><div class="filters" style="grid-template-columns:1fr 1fr;margin-top:6px"><input id="pq" placeholder="Rechercher" value="${esc(st.q)}" style="grid-column:1/-1"><select id="pcat"><option value="">Catégorie</option>${cats.map(c => `<option ${c === st.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select><select id="pbat"><option value="">Bâtiment</option>${bats.map(c => `<option ${c === st.bat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select><select id="ponly" style="grid-column:1/-1"><option value="tous">Toutes</option><option value="retard" ${st.only === 'retard' ? 'selected' : ''}>En retard (à replanifier)</option><option value="new" ${st.only === 'new' ? 'selected' : ''}>Jamais planifiées</option><option value="attr" ${st.only === 'attr' ? 'selected' : ''}>Attribuées (technicien, sans date)</option></select></div></details>
      <div class="pbl">${B.slice(0, 60).map(card).join('')}${B.length > 60 ? `<p class="mut">60 premières sur ${B.length} · affinez les filtres</p>` : ''}</div></aside>
    <section>${st.mode === 'equipe' ? (window.PRS ? (P0 => PRS.toolbar(P0) + PRS.grid(span_days, P0.techs, P0))(PP(span_days)) + '<p class="mut prs-help">Souris : Ctrl + clic = ajouter / retirer une case, Ctrl + glisser = ajouter une plage, clic simple = tout désélectionner, clic droit = anneau, Ctrl+Z / Ctrl+Y = annuler / rétablir, Suppr = effacer. Tablette / smartphone : bouton Multi puis toucher les cases, appui long = anneau.</p>' : team(week) + '<p class="mut">Déposez une intervention dans une case : elle est placée au premier horaire libre de la journée. Touchez une case pour ouvrir la journée du technicien.</p>') : grid(days)}
    <div class="formula" style="margin-top:12px">Charge = Σ durées planifiées ÷ disponibilité · ex. 4 h + 0,75 h + 1,5 h = 6,25 h ÷ ${fmtH(DISPO)} = 82 % · au-delà de 100 % la case passe en rouge</div></section></div>`}`;
    if (st.mode === 'equipe' && window.PRS) PRS.after();
    if (st.mode === 'annuel') { C.annual(); const h = $('#main h1'); h.insertAdjacentHTML('afterend', `<div class="row" style="justify-content:flex-end;margin:-4px 0 6px">${VB(true)}</div><div class="tabs">${okCases || okChrono ? `<button data-pm="plan" class="${st.mode !== 'annuel' ? 'on' : ''}">Planning</button>` : ''}${window.can(PK('annuel')) ? `<button data-pm="annuel" class="${st.mode === 'annuel' ? 'on' : ''}">Plan annuel</button>` : ''}${window.can('plan.ann') ? '<button data-ringcfg="planning|plan.ann" title="Régler les anneaux du planning (clic droit / appui long)">◎ Anneaux</button>' : ''}</div>`); $('#main').onclick = ev => { if (ev.target.closest('[data-pfull]')) { toggleFull(); return render(); } const b = ev.target.closest('[data-pm]'); if (b) { st.mode = b.dataset.pm === 'plan' ? (st.view === 'chrono' ? st.per : 'equipe') : b.dataset.pm; render(); } }; $('#main').onpointerdown = null; return; }
    bind();
  }

  /* ---------- glisser-déposer (souris et tactile) ---------- */
  let drag = null, lastTap = {}, selId = null;
  function bind() {
    /* double clic sur un jour (ou un nom) de la grille Cases : ouvre la chronologie */
    $('#main').ondblclick = ev => { const r = ev.target.closest('.prs-grid [data-prs-row]'), c = ev.target.closest('.prs-grid [data-prs-col]'); if (!r && !c) return;
      if (r) { st.day = r.dataset.prsRow; st.per = 'jour'; } else { st.tech = c.dataset.prsCol; st.per = 'semaine'; } st.view = 'chrono'; if (window.PRS) PRS.st.sel.clear(); render(); };
    const M = $('#main');
    const ch = (id, f) => { const e = $('#' + id); if (e) e.onchange = () => { f(e); render(); }; };
    ch('pteam', e => { st.team = e.value; const T = TECHS(); if (T.length && !T.includes(st.tech)) st.tech = T[0]; }); ch('ptech', e => st.tech = e.value); ch('pdate', e => st.day = e.value || iso(TODAY)); ch('pwe', e => st.we = e.checked);
    ch('pq', e => st.q = e.value.toLowerCase()); ch('pcat', e => st.cat = e.value); ch('pbat', e => st.bat = e.value); ch('ponly', e => st.only = e.value);
    M.onclick = ev => {
      if (drag?.moved) return;
      const dz = null;
      if (dz) { const blk = dz.closest('[data-pi]'); const i = C.INT().find(x => x.id === blk.dataset.pi); const s0 = start(i); const h = Math.max(0.5, Math.min(dur(i) + +dz.dataset.dur, (H1 - s0) / 60)); if (h === dur(i)) return; i.h = h; selId = i.id; toast(`Durée : ${fmtH(h)} (${hhmm(s0)}–${hhmm(s0 + h * 60)})`); return render(); }
      if (ev.target.closest('[data-pprint]')) return printWeek();
      const sp = ev.target.closest('[data-pspan]'); if (sp) { PRS.st.span = sp.dataset.pspan; PRS.st.sel.clear(); return render(); }
      const pv = ev.target.closest('[data-pview]'); if (pv) { st.view = pv.dataset.pview; if (window.PRS) PRS.st.sel.clear(); return render(); }
      const pp = ev.target.closest('[data-pper]'); if (pp) { st.per = pp.dataset.pper; if (window.PRS) PRS.st.sel.clear(); return render(); }
      if (ev.target.closest('[data-pbk]')) { st.hideBk = !st.hideBk; try { localStorage.setItem('gmao_hidebk', st.hideBk ? '1' : ''); } catch (e) { } return render(); }
      if (ev.target.closest('[data-pfull]')) { toggleFull(); return render(); }
      if (st.mode === 'equipe' && window.PRS && PRS.handle(ev, PP(lastDays), render)) return;
      const b = ev.target.closest('[data-pm],[data-pn],[data-pi],[data-cell]'); if (!b) return;
      if (b.dataset.pm) { if (b.dataset.pm === 'plan') { st.mode = st.view === 'chrono' ? st.per : 'equipe'; } else st.mode = b.dataset.pm; return render(); }
      if (b.dataset.pn) { const v = b.dataset.pn; if (v === 'y' || v === '-y') { st.day = (+st.day.slice(0, 4) + (v === 'y' ? 1 : -1)) + st.day.slice(4); } else if (v === 'm' || v === '-m') { const x = new Date(st.day.slice(0, 8) + '01T00:00'); x.setMonth(x.getMonth() + (v === 'm' ? 1 : -1)); st.day = iso(x); } else { const n = +v; st.day = n ? addD(st.day, n) : iso(TODAY); } return render(); }
      if (b.dataset.pi) { // double clic (ou double tap) : ouvre le détail ; simple clic : sélectionne
        const t = Date.now(), id = b.dataset.pi;
        if (lastTap.id === id && t - lastTap.t < 400) { lastTap = {}; return detail(C.INT().find(i => i.id === id)); }
        lastTap = { id, t }; selId = id; document.querySelectorAll('.sel').forEach(e => e.classList.remove('sel')); b.classList.add('sel'); return;
      }
      if (b.dataset.cell) { if (b.closest('.prs-grid')) return; st.tech = b.dataset.tech; st.day = b.dataset.day; st.view = 'chrono'; st.per = 'jour'; render(); }
    };
    M.onpointerdown = ev => {
      if (!can() || ev.button > 0) return;
      const edge = ev.target.closest('[data-edge]');
      const src = edge || ev.target.closest('[data-drag]'); if (!src) return;
      const id = edge ? edge.closest('[data-pi]').dataset.pi : src.dataset.drag;
      const i = C.INT().find(x => x.id === id); if (!i) return;
      const blk = src.closest('.pb');
      drag = { i, x: ev.clientX, y: ev.clientY, moved: false, edge: edge ? edge.dataset.edge : null, blk, s0: start(i), h0: dur(i), off: 0, prev: null };
      if (blk && !edge) drag.off = ev.clientY - blk.getBoundingClientRect().top;
      if (edge) ev.preventDefault();
      addEventListener('pointermove', move, { passive: false }); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    };
  }
  const Q = SLOT / 2; // 15 minutes
  function target(x, y) { const el = document.elementFromPoint(x, y); return el && (el.closest('[data-day]') || el.closest('[data-backlog]')); }
  const snapM = (col, y) => { const r = col.getBoundingClientRect(); const m = H0 + Math.round((y - drag.off - r.top) / Q) * 15; return Math.min(Math.max(m, H0), H1 - Math.round(dur(drag.i) * 60)); };
  const label = (el, s, h) => { const b = el.querySelector('b'); if (b) b.textContent = hhmm(s) + '–' + hhmm(s + h * 60); el.dataset.tip = fmtH(h); };
  function move(ev) {
    const d = drag; if (!d) return;
    if (!d.moved && Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 5) return;
    ev.preventDefault();
    if (!d.moved) { d.moved = true; document.body.classList.add('dragging'); if (d.blk) d.blk.classList.add('moving'); }
    d.cx = ev.clientX; d.cy = ev.clientY;
    if (d.edge) { // redimensionnement par le cadre, par crans de 15 min
      const k = Math.round((ev.clientY - d.y) / Q);
      let s = d.s0, h = d.h0;
      if (d.edge === 'bot') h = Math.max(0.25, Math.min(d.h0 + k * 0.25, (H1 - d.s0) / 60));
      else { s = Math.min(Math.max(d.s0 + k * 15, H0), d.s0 + d.h0 * 60 - 15); h = d.h0 - (s - d.s0) / 60; }
      d.ns = s; d.nh = h; d.blk.style.top = (s - H0) / 30 * SLOT + 'px'; d.blk.style.height = (h * 2 * SLOT - 3) + 'px'; label(d.blk, s, h);
      return;
    }
    if (d.blk) d.blk.style.pointerEvents = 'none';
    const t = target(ev.clientX, ev.clientY);
    document.querySelectorAll('.drop').forEach(e => e.classList.remove('drop'));
    if (t && t.classList.contains('pcol')) { // le bloc lui-même suit, par crans de 15 min
      const m = snapM(t, ev.clientY);
      let el = d.blk || d.prev;
      if (!el) { el = document.createElement('div'); el.className = 'pb preview'; el.innerHTML = `<b></b> ${esc(C.titleOf(d.i))}`; el.style.background = C.COL[t.dataset.tech] || '#e8edf3'; el.style.height = (dur(d.i) * 2 * SLOT - 3) + 'px'; d.prev = el; }
      if (el.parentNode !== t) t.appendChild(el);
      el.style.display = ''; el.style.top = (m - H0) / 30 * SLOT + 'px'; label(el, m, dur(d.i)); d.m = m; d.col = t;
      ghost(null);
    } else {
      d.col = null; if (d.prev) d.prev.style.display = 'none'; if (d.blk) d.blk.style.opacity = t ? '.35' : '1';
      if (t) t.classList.add('drop');
      ghost(t ? (t.dataset.cell ? `${t.dataset.tech} · ${lab(t.dataset.day, { weekday: 'short', day: '2-digit' })}` : 'Retirer du planning') : C.titleOf(d.i), ev);
      d.cell = t && t.dataset.cell ? t : null; d.back = t && t.dataset.backlog ? t : null;
    }
    if (d.blk && d.col) d.blk.style.opacity = '1';
    if (!d.raf) { const loop = () => { if (!drag || !drag.moved) return; const v = drag.cy > innerHeight - 80 ? 12 : drag.cy < 140 ? -12 : 0; if (v) scrollBy(0, v); drag.raf = requestAnimationFrame(loop); }; d.raf = requestAnimationFrame(loop); }
  }
  let G = null;
  function ghost(txt, ev) { if (!txt) { if (G) G.style.display = 'none'; return; } if (!G) { G = document.createElement('div'); G.className = 'pghost'; document.body.appendChild(G); } G.style.display = ''; G.textContent = txt; G.style.left = ev.clientX + 10 + 'px'; G.style.top = ev.clientY + 10 + 'px'; }
  function up() {
    const d = drag; removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
    if (!d) return; cancelAnimationFrame(d.raf); document.body.classList.remove('dragging'); ghost(null); document.querySelectorAll('.drop').forEach(e => e.classList.remove('drop'));
    setTimeout(() => { drag = null; }, 0);
    if (!d.moved) return;
    const i = d.i; selId = i.id;
    if (d.edge) { if (d.nh == null || (d.ns === d.s0 && d.nh === d.h0)) return render(); i.cin = hhmm(d.ns); i.h = d.nh; toast(`${hhmm(d.ns)}–${hhmm(d.ns + d.nh * 60)} · ${fmtH(d.nh)}`); C.log?.('Planning', `${C.titleOf(i)} : ${hhmm(d.ns)} · ${fmtH(d.nh)}`); return render(); }
    if (d.back) { if (window.PRS && PRS.remember) PRS.remember([i]); unplan(i); toast('Retiré du planning · renvoyé dans « À planifier »'); C.log?.('Planning', C.titleOf(i) + ' retiré'); return render(); }
    let tech, day, m;
    if (d.col) { tech = d.col.dataset.tech; day = d.col.dataset.day; m = d.m; }
    else if (d.cell) { tech = d.cell.dataset.tech; day = d.cell.dataset.day; const hc = window.PRS && PRS.ready() ? PRS.codeOf(tech, day) : null; m = Math.max(toMin(hc && hc.deb && hc.type === 'horaire' ? hc.deb : CREN0[i.cren] || '07:00'), H0); if (window.PRS && PRS.remember) PRS.remember([i]); for (const x of on(tech, day).filter(x => x !== i).sort((a, b) => start(a) - start(b))) { if (start(x) < m + dur(i) * 60 && start(x) + dur(x) * 60 > m) m = start(x) + dur(x) * 60; } if (m + dur(i) * 60 > H1) { toast('Plus de place libre ce jour-là'); return render(); } }
    else return render();
    i.plan = day; i.cin = hhmm(m); if (i.t1 !== tech && i.t2 !== tech) i.t1 = tech;
    if (!i.cren) i.cren = m < 8 * 60 ? 'P1' : m >= 16 * 60 ? 'P2' : 'P0';
    const h = load(tech, day);
    toast(`${tech} · ${lab(day, { weekday: 'short', day: '2-digit', month: '2-digit' })} · ${hhmm(m)}–${hhmm(m + dur(i) * 60)}${h > dispo(tech, day) ? ' · journée chargée à ' + pct(h, dispo(tech, day)) + ' %' : ''}${window.PRS && PRS.ready() && PRS.codeOf(tech, day)?.type === 'absence' ? ' · ⚠ ' + tech + ' est absent ce jour-là (' + PRS.codeOf(tech, day).lib + ')' : ''}`);
    C.log?.('Planning', `${C.titleOf(i)} → ${tech} ${day} ${hhmm(m)}`);
    render();
  }

  /* ---------- détail d'un bloc ---------- */
  function detail(i) {
    if (!i) return; const ed = can();
    $('#modal').innerHTML = `<div class="modal"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="pdt"><h2 id="pdt">${esc(C.titleOf(i))}</h2><p class="mut"><b>${esc(i.ref || '')}</b> · ${esc(i.type)}${i.eq ? ' · ' + esc(i.eq.cat) + ' · Bât. ' + esc(i.eq.bat || '?') + ' · local ' + esc(i.eq.local ?? '—') : ''}${i.consigne ? '<br>Consignes : ' + esc(i.consigne) : ''}</p>
      <div class="f2"><div class="field"><label>Date (facultatif)</label><input type="date" id="dd" value="${esc(i.plan || '')}" ${ed ? '' : 'disabled'}></div><div class="field"><label>Début (facultatif)</label><input type="time" id="dh" step="900" value="${esc(i.cin || '')}" ${ed ? '' : 'disabled'}></div>
      <div class="field"><label>Durée (h)</label><input type="number" id="du" step="0.25" min="0.25" value="${dur(i)}" ${ed ? '' : 'disabled'}></div><div class="field"><label>Technicien</label><select id="dt" ${ed ? '' : 'disabled'}>${window.PERS ? PERS.techOpts(i.t1) : TECHS().map(t => `<option ${t === i.t1 ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div class="field"><label>Aide</label><select id="d2" ${ed ? '' : 'disabled'}><option value="">—</option>${window.PERS ? PERS.techOpts(i.t2) : TECHS().map(t => `<option ${t === i.t2 ? 'selected' : ''}>${t}</option>`).join('')}</select></div></div>
      <div class="row" style="margin-top:14px"><button class="btn sec" data-dx>Fermer</button>${ed && i.plan ? '<button class="btn sec" data-dr>Retirer du planning</button>' : ''}<button class="btn sec" data-do>Ouvrir l'intervention</button><span class="sp"></span>${ed ? '<button class="btn" data-ds>Enregistrer</button>' : ''}</div></div></div>`;
    $('#modal').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; const cl = () => { $('#modal').innerHTML = ''; };
      if ('dx' in b.dataset) cl();
      if ('do' in b.dataset) { cl(); C.go('int', i.id); }
      if ('dr' in b.dataset) { if (window.PRS && PRS.remember) PRS.remember([i]); unplan(i); cl(); C.log?.('Planning', C.titleOf(i) + ' retiré'); toast('Retiré du planning · renvoyé dans « À planifier »'); render(); }
      if ('ds' in b.dataset) { const dd = $('#dd').value, dh = $('#dh').value, du = +$('#du').value;
        if (du > 0) i.h = du; i.t1 = $('#dt').value; i.t2 = $('#d2').value || null;
        if (!dd) { i.plan = null; i.cin = null; cl(); toast('Enregistré · reste dans « À planifier »'); return render(); }
        i.plan = dd;
        if (dh) i.cin = dh; else { let m = toMin(CREN0[i.cren] || '07:00'); for (const x of on(i.t1, dd).filter(x => x !== i).sort((a, b) => start(a) - start(b))) { if (start(x) < m + dur(i) * 60 && start(x) + dur(x) * 60 > m) m = start(x) + dur(x) * 60; } i.cin = hhmm(Math.min(m, H1 - 30)); }
        cl(); toast(`Planifié : ${i.t1} · ${lab(dd, { weekday: 'short', day: '2-digit', month: '2-digit' })} · ${i.cin}${dh ? '' : ' (premier horaire libre)'}`); render(); } };
  }
  /* impression : une page A4 paysage par technicien, colonnes = jours */
  function printWeek() {
    if (!window.jspdf) return toast('Générateur PDF indisponible');
    const T = s => String(s ?? '').replace(/Σ/g, 'somme des').replace(/›/g, '>').replace(/[’‘]/g, "'").replace(/[–—]/g, '-').replace(/…/g, '...').replace(/[^\x00-\xFF]/g, '?');
    const mon = monday(st.day), N = st.we ? 7 : 5, week = [...Array(N)].map((_, k) => addD(mon, k)), wk = C.isoWeek(new Date(mon + 'T00:00'));
    const techs = st.mode === 'equipe' ? TECHS() : [st.tech];
    const { jsPDF } = window.jspdf; const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
    const M = 10, W = 277, cw = W / N;
    techs.forEach((t, ti) => {
      if (ti) doc.addPage();
      const items = d => C.INT().filter(i => !i.hist && i.plan === d && (i.t1 === t || i.t2 === t) && i.etat?.[0] !== 'Annulée').sort((a, b) => start(a) - start(b));
      const tot = week.reduce((s, d) => s + items(d).reduce((x, i) => x + dur(i), 0), 0);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(14); doc.text(T(`Planning semaine ${wk} · ${t}`), M, 13);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text(T(`${lab(week[0], { day: '2-digit', month: '2-digit' })} - ${lab(week[N - 1], { day: '2-digit', month: '2-digit', year: 'numeric' })} · charge = ${fmtH(tot)} / ${fmtH(DISPO * 5)} = ${Math.round(tot / (DISPO * 5) * 100)} %`), M + W, 13, { align: 'right' });
      week.forEach((d, k) => {
        const x = M + k * cw; let y = 20; const L = items(d), h = L.reduce((s, i) => s + dur(i), 0);
        doc.setFillColor(232, 238, 248); doc.rect(x, y, cw - 1.5, 10, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5);
        doc.text(T(lab(d, { weekday: 'long', day: '2-digit', month: '2-digit' })), x + 2, y + 4.3); doc.setFont('helvetica', 'normal'); doc.setFontSize(8);
        if (h > DISPO) doc.setTextColor(200, 30, 30); doc.text(T(`${fmtH(h)} / ${fmtH(DISPO)}`), x + 2, y + 8.3); doc.setTextColor(0); y += 13;
        L.forEach(i => {
          const ttl = doc.splitTextToSize(T(C.titleOf(i)), cw - 6).slice(0, 3); const sub = T(`${i.ref || ''} · ${i.eq ? 'Bât. ' + (i.eq.bat || '?') + (i.eq.local != null ? ' · local ' + i.eq.local : '') : (i.lieu || '')}${i.t2 && i.t1 !== t ? ' · aide de ' + i.t1 : i.t2 ? ' · aide : ' + i.t2 : ''}`);
          const subL = doc.splitTextToSize(sub, cw - 6).slice(0, 2); const bh = 5 + ttl.length * 3.6 + subL.length * 3.2 + 1.5;
          if (y + bh > 200) { doc.setFontSize(7.5); doc.text('... suite dans la GMAO', x + 2, 203); return; }
          doc.setDrawColor(190); doc.rect(x, y, cw - 1.5, bh); doc.setFontSize(8.5); doc.setFont('helvetica', 'bold');
          doc.text(T(`${hhmm(start(i))}-${hhmm(start(i) + dur(i) * 60)}  ${i.eq?.cat || 'COR'}`), x + 2, y + 4); doc.setFont('helvetica', 'normal'); doc.text(ttl, x + 2, y + 7.8); doc.setFontSize(7.2); doc.setTextColor(100); doc.text(subL, x + 2, y + 7.8 + ttl.length * 3.6); doc.setTextColor(0);
          doc.rect(x + cw - 6.5, y + 1.5, 3.2, 3.2); y += bh + 1.5;
        });
        if (!L.length) { doc.setFontSize(8); doc.setTextColor(150); doc.text('-', x + 2, y + 3); doc.setTextColor(0); }
      });
      doc.setFontSize(7.5); doc.setTextColor(120); doc.text(T(`Mini GMAO · imprimé le ${lab(iso(new Date()), { day: '2-digit', month: '2-digit', year: 'numeric' })} · case à cocher = fait · charge = Σ durées ÷ (7,6 h × 5 j)`), M, 205); doc.setTextColor(0);
    });
    window.PLN.saveBlob(`Planning_S${wk}_${st.mode === 'equipe' ? 'equipe' : st.tech}.pdf`.replace(/[^\wÀ-ÿ.-]+/g, '_'), doc.output('blob'), t => { const m = $('#pdfmsg'); if (m) m.innerHTML = t; else toast(t.replace(/<[^>]+>/g, '')); });
  }
  return { init, render, only: v => { st.only = v; }, on: (t, d) => on(t, d), unplan: i => unplan(i), dispo: (t, d) => dispo(t, d), load: (t, d) => on(t, d).reduce((a, i) => a + (+i.dur || 0), 0) };
})();
