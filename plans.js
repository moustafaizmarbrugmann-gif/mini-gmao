/* Mini GMAO – plans de travail (gammes) : éditeur, application aux interventions, fiche papier PDF */
window.PLN = (() => {
  let C, $, esc, DL = null;
  const PL = []; let seq = 0; const nid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
  const st = { sel: null, cat: '' };
  const TYPES = { CR: 'C / R (contrôlé / réparé-remplacé)', OKNOK: 'OK / NOK / S.O.', mesure: 'Mesure (valeur + unité)', choix: 'Choix (options séparées par /)', texte: 'Texte libre' };
  const KINDS = ['Grand entretien', 'Petit entretien', 'Contrôle réglementaire', 'Autre'];
  const PERS = [[365, 'annuel'], [182, 'semestriel'], [91, 'trimestriel'], [30, 'mensuel'], [7, 'hebdomadaire']];
  const perLabel = n => (PERS.find(([d]) => Math.abs(d - n) <= 1) || [0, n + ' j'])[1];

  function guess(l) {
    const m = l.match(/^(.*?):\s*(.+\/.+)$/);
    if (m) return { l: m[1].trim(), t: 'choix', o: m[2].split('/').map(s => s.trim()).filter(Boolean).join(' / ') };
    if (/temp[ée]rature/i.test(l)) return { l: l.replace(/:\s*$/, ''), t: 'mesure', u: '°C' };
    if (/%/.test(l)) return { l, t: 'mesure', u: '%' };
    if (/^(contr[oô]l|test)/i.test(l)) return { l, t: 'OKNOK' };
    if (/remplac.*nettoy/i.test(l)) return { l: l.replace(/\?$/, ''), t: 'choix', o: 'Remplacé / Nettoyé / Rien' };
    return { l: l.replace(/:\s*$/, ''), t: 'texte' };
  }

  function init(ctx) {
    C = ctx; ({ $, esc } = ctx);
    if (ctx.plans) { const keep = st.sel; PL.length = 0; PL.push(...ctx.plans); for (const i of C.INT()) if (i.type === 'Préventif' && i.eq && !i.pid) i.pid = defaultFor(i.eq.cat)?.id || null; st.sel = PL.some(p => p.id === keep) ? keep : PL[0]?.id; try { window.claude?.use?.('downloads').then(d => { DL = d; }).catch(() => {}); } catch (e) {} return; }
    PL.push({ id: nid(), nom: 'CTA · entretien semestriel', cat: 'CTA', kind: 'Grand entretien', perio: 182, duree: '', actif: true, cons: '', rev: 1, points: C.D().cta.map(([l, a]) => ({ l, a, t: 'CR' })) });
    PL.push({ id: nid(), nom: 'VC · entretien annuel', cat: 'VC', kind: 'Grand entretien', perio: 365, duree: '', actif: true, cons: '', rev: 1, points: C.D().vc.map(guess) });
    for (const c of ['PLEN', 'Désh', 'Cuve']) PL.push({ id: nid(), nom: c + ' · entretien annuel', cat: c, kind: 'Grand entretien', perio: 365, duree: '', actif: true, cons: '', rev: 1, points: [] });
    for (const i of C.INT()) if (i.type === 'Préventif' && i.eq && !i.pid) i.pid = defaultFor(i.eq.cat)?.id || null;
    st.sel = PL[0].id;
    try { window.claude?.use?.('downloads').then(d => { DL = d; }).catch(() => {}); } catch (e) {}
  }
  const defaultFor = cat => PL.find(p => p.cat === cat && p.actif && p.kind === 'Grand entretien') || PL.find(p => p.cat === cat && p.actif);
  const planOf = i => (i && PL.find(p => p.id === i.pid)) || (i?.eq ? defaultFor(i.eq.cat) : null);
  const opts = pt => pt.t === 'CR' ? ['C', 'R'] : pt.t === 'OKNOK' ? ['OK', 'NOK', 'S.O.'] : pt.t === 'choix' ? (pt.o || '').split('/').map(s => s.trim()).filter(Boolean) : [];
  const eqsOf = p => C.EQ().filter(e => e.cat === p.cat && e.statut !== 'Démonté');
  function count(i) { const p = planOf(i); if (!p) return [0, 0]; const tot = p.points.length; const ok = p.points.filter((_, k) => String(i.rep['p' + k] ?? '').trim()).length; return [ok, tot]; }
  const perio = i => planOf(i)?.perio || 365;

  /* ---------- dans l'intervention ---------- */
  function gammeHtml(i) {
    const p = planOf(i);
    if (!p) return `<p class="mut">Aucun plan de travail pour la catégorie ${esc(i.eq?.cat || '—')}. Créez-en un dans Interventions › Plans de travail.</p>`;
    if (!p.points.length) return `<div class="alert w">Ce plan n'a encore aucun point de contrôle : complétez-le dans Interventions › Plans de travail.</div>`;
    return p.points.map((pt, k) => {
      const key = 'p' + k, v = i.rep[key] ?? '';
      const ctl = opts(pt).length ? `<div class="tg">${opts(pt).map(o => `<button data-rep="${key}" data-v="${esc(o)}" class="${v === o ? 'on' : ''}">${esc(o)}</button>`).join('')}</div>`
        : pt.t === 'mesure' ? `<div class="row" style="gap:6px;flex-wrap:nowrap"><input data-in="${key}" inputmode="decimal" value="${esc(v)}" style="width:96px" aria-label="${esc(pt.l)}"><span class="mut">${esc(pt.u || '')}</span></div>`
        : `<input data-in="${key}" value="${esc(v)}" style="min-width:150px" aria-label="${esc(pt.l)}">`;
      return `<div class="chk"><div><b>${k + 1}. ${esc(pt.l)}</b>${pt.a ? `<div class="mut">${esc(pt.a)}</div>` : ''}</div>${ctl}<span></span></div>`;
    }).join('');
  }
  function gammeCard(i, editable) {
    const p = planOf(i), L = PL.filter(x => x.cat === i.eq?.cat && x.actif), [ok, tot] = count(i);
    const sel = editable && L.length > 1 && !i.sessions.length && !Object.keys(i.rep).some(k => k[0] === 'p')
      ? `<select data-pidsel aria-label="Plan de travail">${L.map(x => `<option value="${x.id}" ${x === p ? 'selected' : ''}>${esc(x.nom)}</option>`).join('')}</select>` : '';
    return `<div class="card"><div class="row"><h2 style="flex:1;margin:0">${p ? esc(p.nom) : 'Gamme'}${p ? ` <span class="mut" style="font-size:14px;font-weight:400">rév. ${p.rev}</span>` : ''}</h2>${p ? '<button class="btn sec s" data-act="pdf">📄 Fiche papier (PDF)</button>' : ''}</div>
      ${p ? `<div class="mut" style="margin:6px 0 4px">${esc(p.kind)} · ${esc(perLabel(p.perio))} (${p.perio} j) · ${tot ? `<span id="gcnt">${ok} / ${tot}</span> points renseignés` : 'aucun point'}</div>` : ''}${sel ? `<div class="field" style="max-width:420px"><label>Plan de travail appliqué</label>${sel}</div>` : ''}
      ${p?.cons ? `<div class="alert w">${esc(p.cons)}</div>` : ''}<div id="pdfmsg"></div>${gammeHtml(i)}</div>`;
  }

  /* ---------- éditeur ---------- */
  function render() {
    const ed = C.lvl('plans') >= 2, del = C.lvl('plans') >= 3;
    const cats = C.cats();
    const list = PL.filter(p => !st.cat || p.cat === st.cat);
    const p = PL.find(x => x.id === st.sel) || list[0]; if (p) st.sel = p.id;
    const n = p ? eqsOf(p).length : 0;
    const ex = C.iso(C.TODAY), nx = p ? C.iso(new Date(C.TODAY.getTime() + p.perio * 864e5)) : '';
    const dur = p ? (+p.duree || 0) : 0, freq = p ? 365 / p.perio : 0;
    const used = p ? C.INT().filter(i => i.pid === p.id).length : 0;
    $('#main').innerHTML = `<div class="row"><h1>Plans de travail</h1><span class="sp"></span>${ed ? '<button class="btn" data-pa="new">+ Nouveau plan</button>' : ''}</div>
    <p class="mut">Un plan = une gamme (liste de points de contrôle) + une périodicité, appliqué à tous les équipements d'une catégorie. Un équipement peut avoir un grand entretien et plusieurs petits entretiens.</p>
    <div class="eqg"><div class="card eqt"><div class="field"><label for="pl_c">Catégorie</label><select id="pl_c"><option value="">Toutes</option>${cats.map(c => `<option ${c === st.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
      <div class="list" style="margin-top:10px">${list.map(x => `<button class="item ${x === p ? 'on' : ''}" data-psel="${x.id}" style="${x === p ? 'outline:2px solid var(--pri)' : ''}"><div class="cat ${esc(x.cat)}">${esc(x.cat)}</div><div><div class="t">${esc(x.nom)}</div><div class="mut">${esc(x.kind)} · ${esc(perLabel(x.perio))} · ${x.points.length} pts · ${eqsOf(x).length} éq.</div></div>${!x.actif ? '<span class="tag s-plan">inactif</span>' : !x.points.length ? '<span class="tag s-att">à compléter</span>' : '<span></span>'}</button>`).join('') || '<p class="mut">Aucun plan.</p>'}</div></div>
    <div>${p ? `<div class="card" style="margin-top:0"><div class="f2 plf">
      <div class="field" style="grid-column:1/-1"><label for="pf_nom">Nom du plan</label><input id="pf_nom" data-pf="nom" value="${esc(p.nom)}" ${ed ? '' : 'disabled'}></div>
      <div class="field"><label for="pf_cat">Catégorie d'équipements</label><select id="pf_cat" data-pf="cat" ${ed && !used ? '' : 'disabled'}>${cats.map(c => `<option ${c === p.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
      <div class="field"><label for="pf_kind">Type</label><select id="pf_kind" data-pf="kind" ${ed ? '' : 'disabled'}>${KINDS.map(k => `<option ${k === p.kind ? 'selected' : ''}>${k}</option>`).join('')}</select></div>
      <div class="field"><label for="pf_perio">Périodicité (jours)</label><input id="pf_perio" data-pf="perio" type="number" min="1" value="${p.perio}" ${ed ? '' : 'disabled'}><div class="mut" style="font-size:13px">365 annuel · 182 semestriel · 91 trimestriel · 30 mensuel</div></div>
      <div class="field"><label for="pf_duree">Durée par défaut (h)</label><input id="pf_duree" data-pf="duree" type="number" min="0" step="0.25" value="${esc(p.duree)}" ${ed ? '' : 'disabled'}><div class="mut" style="font-size:13px">Utilisée si l'équipement n'a pas sa propre durée</div></div>
      <div class="field" style="grid-column:1/-1"><label for="pf_cons">Consignes générales (imprimées sur la fiche)</label><input id="pf_cons" data-pf="cons" value="${esc(p.cons)}" placeholder="ex. Consigner le tableau HVAC avant ouverture des caissons" ${ed ? '' : 'disabled'}></div>
      <label class="row" style="gap:8px"><input type="checkbox" data-pf="actif" ${p.actif ? 'checked' : ''} ${ed ? '' : 'disabled'}> Plan actif</label></div>
      <div class="formula" style="margin-top:12px">Entretien suivant = date de réalisation + périodicité<br>ex. ${C.fr(ex)} + ${p.perio} j = <b>${C.fr(nx)}</b>
      ${dur ? `<br><br>Charge annuelle = nb d'équipements × (365 ÷ périodicité) × durée<br>= ${n} × (365 ÷ ${p.perio}) × ${String(dur).replace('.', ',')} h = ${n} × ${freq.toFixed(2).replace('.', ',')} × ${String(dur).replace('.', ',')} = <b>${Math.round(n * freq * dur).toLocaleString('fr-BE')} h/an</b> ≈ ${(n * freq * dur / 7.6).toFixed(0)} jours à 7,6 h` : '<br><span class="mut">Renseignez une durée par défaut pour calculer la charge annuelle.</span>'}</div>
      <div class="row" style="margin-top:12px"><button class="btn sec" data-pa="pdf">📄 Fiche vierge (PDF)</button>${ed ? `<button class="btn sec" data-pa="dup">Dupliquer</button><button class="btn sec" data-pa="gen">Créer les interventions (${n} éq.)</button>` : ''}${del ? `<span class="sp"></span><button class="btn sec" data-pa="del" style="color:var(--bad)">Supprimer</button>` : ''}</div><div id="pdfmsg"></div></div>
      <div class="card"><div class="row"><h2 style="flex:1;margin:0">Points de contrôle <span class="mut" style="font-size:14px;font-weight:400">${p.points.length} · rév. ${p.rev}</span></h2>${ed ? '<button class="btn sec s" data-pa="addpt">+ Point</button>' : ''}</div>
      ${p.points.length ? '' : '<p class="mut">Aucun point. Ajoutez les contrôles à réaliser, dans l\'ordre de la tournée.</p>'}
      <div class="gpts">${p.points.map((pt, k) => `<div class="gpt"><span class="gpn">${k + 1}</span>
        <input data-pp="${k}" data-k="l" value="${esc(pt.l)}" placeholder="Point de contrôle" aria-label="Point ${k + 1}" ${ed ? '' : 'disabled'}>
        <input data-pp="${k}" data-k="a" value="${esc(pt.a || '')}" placeholder="Consigne / aide (facultatif)" aria-label="Consigne ${k + 1}" ${ed ? '' : 'disabled'}>
        <select data-pp="${k}" data-k="t" aria-label="Type de réponse ${k + 1}" ${ed ? '' : 'disabled'}>${Object.entries(TYPES).map(([t, l]) => `<option value="${t}" ${t === pt.t ? 'selected' : ''}>${l}</option>`).join('')}</select>
        ${pt.t === 'mesure' ? `<input data-pp="${k}" data-k="u" value="${esc(pt.u || '')}" placeholder="Unité (°C, A, bar…)" aria-label="Unité ${k + 1}" ${ed ? '' : 'disabled'}>` : pt.t === 'choix' ? `<input data-pp="${k}" data-k="o" value="${esc(pt.o || '')}" placeholder="Option 1 / Option 2" aria-label="Options ${k + 1}" ${ed ? '' : 'disabled'}>` : '<span></span>'}
        ${ed ? `<span class="gpb"><button class="btn sec s" data-mv="${k}|-1" aria-label="Monter" ${k ? '' : 'disabled'}>↑</button><button class="btn sec s" data-mv="${k}|1" aria-label="Descendre" ${k < p.points.length - 1 ? '' : 'disabled'}>↓</button><button class="btn sec s" data-rm="${k}" aria-label="Supprimer le point" style="color:var(--bad)">×</button></span>` : ''}</div>`).join('')}</div>
      ${used ? `<p class="mut" style="margin-top:10px">${used} intervention${used > 1 ? 's' : ''} utilise${used > 1 ? 'nt' : ''} ce plan. Modifier les points fait passer à la révision suivante ; les interventions clôturées gardent leurs réponses.</p>` : ''}</div>` : '<div class="card">Sélectionnez un plan.</div>'}</div></div>`;

    const M = $('#main');
    M.onchange = ev => {
      const t = ev.target;
      if (t.id === 'pl_c') { st.cat = t.value; st.sel = null; return render(); }
      if (!p || C.lvl('plans') < 2) return;
      if (t.dataset.pf) { const k = t.dataset.pf; p[k] = k === 'actif' ? t.checked : k === 'perio' ? Math.max(1, +t.value || 365) : k === 'duree' ? (t.value === '' ? '' : +t.value) : t.value.trim(); C.log('Plan de travail', p.nom + ' · ' + k); return render(); }
      if (t.dataset.pp) { const pt = p.points[+t.dataset.pp]; pt[t.dataset.k] = t.value.trim(); bump(p); if (t.dataset.k === 't') render(); }
    };
    M.onclick = ev => {
      const b = ev.target.closest('[data-psel],[data-pa],[data-mv],[data-rm]'); if (!b) return;
      if (b.dataset.psel) { st.sel = b.dataset.psel; return render(); }
      const a = b.dataset.pa;
      if (a === 'pdf') return savePdf(null, p);
      if (C.lvl('plans') < 2) return C.toast('Accès en lecture seule');
      if (a === 'new') { const cat = st.cat || p?.cat || cats[0]; const x = { id: nid(), nom: cat + ' · petit entretien', cat, kind: 'Petit entretien', perio: 91, duree: '', actif: true, cons: '', rev: 1, points: [] }; PL.push(x); st.sel = x.id; C.log('Plan de travail créé', x.nom); return render(); }
      if (a === 'dup') { const x = JSON.parse(JSON.stringify(p)); x.id = nid(); x.nom = p.nom + ' (copie)'; x.rev = 1; PL.push(x); st.sel = x.id; C.log('Plan de travail dupliqué', x.nom); return render(); }
      if (a === 'addpt') { p.points.push({ l: '', a: '', t: 'CR' }); bump(p); render(); const L = M.querySelectorAll('[data-k="l"]'); L[L.length - 1]?.focus(); return; }
      if (b.dataset.mv) { const [k, d] = b.dataset.mv.split('|').map(Number); const P = p.points; [P[k], P[k + d]] = [P[k + d], P[k]]; bump(p); return render(); }
      if (b.dataset.rm) { p.points.splice(+b.dataset.rm, 1); bump(p); return render(); }
      if (a === 'gen') return genForm(p);
      if (a === 'del') {
        if (used) { p.actif = false; C.toast('Plan utilisé par des interventions : il est désactivé au lieu d\'être supprimé'); C.log('Plan de travail désactivé', p.nom); return render(); }
        PL.splice(PL.indexOf(p), 1); st.sel = null; C.log('Plan de travail supprimé', p.nom); C.toast('Plan supprimé'); return render();
      }
    };
  }
  function bump(p) { if (C.INT().some(i => i.pid === p.id && (i.real || Object.keys(i.rep || {}).length))) { if (!p._b) { p.rev++; p._b = true; } } }

  function genForm(p) {
    const has = new Set(C.INT().filter(i => i.pid === p.id && !i.real && !C.isClosed(i)).map(i => i.eq));
    const E = eqsOf(p).filter(e => !has.has(e));
    if (!p.points.length) C.toast('Attention : ce plan n\'a encore aucun point');
    $('#modal').innerHTML = `<div class="modal"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="gft"><h2 id="gft">Créer les interventions · ${esc(p.nom)}</h2>
      <p>${E.length} équipement${E.length > 1 ? 's' : ''} ${esc(p.cat)} sans intervention ouverte pour ce plan${has.size ? ` (${has.size} en ont déjà une)` : ''}. Chaque intervention est créée « À planifier », puis glissée dans le planning.</p>
      <div class="field"><label for="gf_d">Première échéance</label><input id="gf_d" type="date" value="${C.iso(C.TODAY)}"></div>
      <div class="row" style="margin-top:14px"><button class="btn sec" data-gx>Annuler</button><span class="sp"></span><button class="btn" data-gy ${E.length ? '' : 'disabled'}>Créer ${E.length} intervention${E.length > 1 ? 's' : ''}</button></div></div></div>`;
    $('#modal').onclick = ev => { const b = ev.target.closest('button'); if (!b) return;
      if ('gx' in b.dataset) $('#modal').innerHTML = '';
      if ('gy' in b.dataset) { const d = $('#gf_d').value || C.iso(C.TODAY); E.forEach(e => C.addInt({ eq: e, type: 'Préventif', pid: p.id, plan: d, h: e.h || p.duree || '', consigne: e.consigne, t1: null, etat: null })); $('#modal').innerHTML = ''; C.log('Interventions créées', `${E.length} × ${p.nom}`); C.toast(`${E.length} interventions créées (Interventions › Préventif)`); render(); }
    };
  }

  /* ---------- fiche papier PDF ---------- */
  const pdfTxt = s => String(s ?? '').replace(/›/g, '>').replace(/[’‘]/g, "'").replace(/[“”«»]/g, '"').replace(/…/g, '...').replace(/œ/g, 'oe').replace(/[–—]/g, '-').replace(/[^\x00-\xFF]/g, '?');
  function buildPdf(i, p) { const { jsPDF } = window.jspdf; const doc = new jsPDF({ unit: 'mm', format: 'a4' }); drawFiche(doc, i, p, true); return doc.output('blob'); }
  function drawFiche(doc, i, p, first) {
    if (!first) doc.addPage(); const p0 = doc.getNumberOfPages(); const T = (s, x, y, o) => doc.text(pdfTxt(s), x, y, o);
    const M = 12, W = 186, e = i?.eq; let y = 15;
    const box = (x, yy, on) => { doc.setDrawColor(60); doc.rect(x, yy - 3, 3.4, 3.4); if (on) { doc.line(x, yy - 3, x + 3.4, yy + 0.4); doc.line(x + 3.4, yy - 3, x, yy + 0.4); } };
    const blank = '..............................';
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13); T("FICHE D'INTERVENTION", M, y);
    doc.setFontSize(10); T(i ? C.intCode(i) : 'N° : ' + blank, M + W, y, { align: 'right' }); y += 6;
    doc.setFontSize(11); T(p.nom + '  (rév. ' + p.rev + ')', M, y); y += 4;
    const tech = i ? [i.t1, i.t2].filter(Boolean).join(' + ') : '';
    const info = [['Équipement', e ? C.eqCode(e) + ' · ' + e.nom : blank + blank], ['Lieu', e ? C.lieuPath(e) : blank + blank], ['Technique', e ? C.techPath(e) : p.cat], ['Type', p.kind + ' · ' + perLabel(p.perio) + ' (' + p.perio + ' j)'],
      ['Date prévue', i?.plan ? C.fr(i.plan) : '..... / ..... / ..........'], ['Technicien(s)', tech || blank], ['Durée prévue', (i?.h || p.duree) ? String(i?.h || p.duree).replace('.', ',') + ' h' : '........ h'], ['N° BI', i?.bi || '........']];
    doc.setDrawColor(170); doc.rect(M, y, W, 4 * 6 + 3); doc.setFontSize(8.5);
    info.forEach(([k, v], n) => { const x = M + 2 + (n % 2) * (W / 2), yy = y + 5 + Math.floor(n / 2) * 6; doc.setFont('helvetica', 'normal'); doc.setTextColor(110); T(k, x, yy); doc.setTextColor(0); doc.setFont('helvetica', 'bold'); T(doc.splitTextToSize(pdfTxt(v), W / 2 - 30)[0], x + 25, yy); });
    y += 4 * 6 + 8;
    const cons = [e?.consigne, p.cons].filter(Boolean).join(' · ');
    if (cons) { doc.setFont('helvetica', 'bold'); doc.setFontSize(9); const L = doc.splitTextToSize(pdfTxt('Consignes : ' + cons), W); doc.text(L, M, y); y += L.length * 4 + 2; }
    // LMRA
    doc.setFillColor(255, 243, 205); doc.rect(M, y - 4, W, 6, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5); T('LMRA - à remplir AVANT de commencer', M + 2, y); y += 6;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
    C.LMRA().forEach(([q], k) => { T((k + 1) + '. ' + q, M + 2, y); ['Oui', 'Non', 'S.O.'].forEach((o, j) => { box(M + 136 + j * 17, y, false); T(o, M + 141 + j * 17, y); }); y += 5.2; });
    y += 3;
    // gamme
    const cols = [9, 95, 82];
    const head = () => { doc.setFillColor(232, 238, 248); doc.rect(M, y - 4, W, 6.5, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(9); T('N°', M + 1.5, y); T('Point de contrôle', M + cols[0] + 1, y); T('Réponse', M + cols[0] + cols[1] + 1, y); y += 6; };
    head();
    if (!p.points.length) { doc.setFont('helvetica', 'italic'); T('Plan sans point de contrôle : à compléter dans la GMAO.', M + 2, y); y += 8; }
    p.points.forEach((pt, k) => {
      doc.setFontSize(9); const L1 = doc.splitTextToSize(pdfTxt(pt.l || '-'), cols[1] - 2); doc.setFontSize(7.5); const L2 = pt.a ? doc.splitTextToSize(pdfTxt(pt.a), cols[1] - 2) : [];
      const O = opts(pt), wrapO = O.length > 4;
      const h = Math.max(L1.length * 3.9 + L2.length * 3.3 + 2.5, wrapO ? 13 : 8);
      if (y + h > 272) { doc.addPage(); y = 16; head(); }
      const v = i ? String(i.rep['p' + k] ?? '') : '';
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9); T(String(k + 1), M + 1.5, y);
      doc.setFont('helvetica', 'bold'); doc.text(L1, M + cols[0] + 1, y); if (L2.length) { doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(100); doc.text(L2, M + cols[0] + 1, y + L1.length * 3.9); doc.setTextColor(0); }
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9); const x0 = M + cols[0] + cols[1] + 1;
      if (O.length) { let x = x0, yy = y; O.forEach(o => { const w = doc.getTextWidth(pdfTxt(o)) + 9; if (x + w > M + W) { x = x0; yy += 5; } box(x, yy, v === o); T(o, x + 4.6, yy); x += w; }); }
      else if (pt.t === 'mesure') { if (v) { doc.setFont('helvetica', 'bold'); T(v, x0 + 1, y); doc.setFont('helvetica', 'normal'); } doc.setDrawColor(150); doc.line(x0, y + 1, x0 + 34, y + 1); T(pt.u || '', x0 + 36, y); }
      else { if (v) { doc.setFont('helvetica', 'bold'); T(doc.splitTextToSize(pdfTxt(v), cols[2] - 3)[0], x0 + 1, y); doc.setFont('helvetica', 'normal'); } doc.setDrawColor(150); doc.line(x0, y + 1, M + W - 2, y + 1); }
      y += h; doc.setDrawColor(215); doc.line(M, y - 4, M + W, y - 4);
    });
    // pied : remarques, matériel, temps, signatures
    if (y > 205) { doc.addPage(); y = 18; }
    y += 2; doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5);
    const area = (title, hh, lines) => { T(title, M, y); doc.setDrawColor(170); doc.rect(M, y + 1.5, W, hh); doc.setDrawColor(225); for (let k = 1; k <= lines; k++) doc.line(M + 2, y + 1.5 + k * hh / (lines + 1), M + W - 2, y + 1.5 + k * hh / (lines + 1)); y += hh + 7; };
    area('Remarques / constats (à traiter, en ordre, pièce à commander...)', 24, 3);
    area('Matériel et pièces utilisés (réf. et quantité)', 14, 1);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); T('Début : ....... h .......     Fin : ....... h .......     Pauses : ....... min     Durée réelle : ....... h', M, y); y += 9;
    doc.setFont('helvetica', 'bold'); T('Technicien (nom + signature)', M, y); T("Chef d'équipe - validation", M + W / 2 + 2, y);
    doc.setDrawColor(170); doc.rect(M, y + 2, W / 2 - 3, 20); doc.rect(M + W / 2 + 2, y + 2, W / 2 - 2, 20);
    const nm = i ? C.scanName(i, { name: 'x.pdf' }) : 'INT-AAAA-NNNNN_EQ-NNNNNN_CAT_aaaammjj.pdf';
    const n = doc.getNumberOfPages() - p0 + 1; for (let k = 1; k <= n; k++) { doc.setPage(p0 + k - 1); doc.setFontSize(7.5); doc.setFont('helvetica', 'normal'); doc.setTextColor(120); T(`Mini GMAO · ${i ? C.intCode(i) : 'fiche vierge'} · ${p.nom} rév. ${p.rev} · imprimée le ${C.fr(C.iso(C.TODAY))} · page ${k}/${n}`, M, 289); T('Après remplissage : scanner et joindre à l\'intervention (nom automatique ' + nm + ')', M, 292.5); doc.setTextColor(0); }
    doc.setPage(doc.getNumberOfPages());
  }
  async function saveBlob(name, blob, msg) {
    window._lastPdf = blob;
    /* B3.42 : smartphone / tablette → menu Partager du téléphone (Imprimer, Enregistrer dans Fichiers…) */
    try { if (matchMedia('(pointer:coarse)').matches && navigator.canShare) { const fl = new File([blob], name, { type: 'application/pdf' }); if (navigator.canShare({ files: [fl] })) { await navigator.share({ files: [fl], title: name }); return msg('<div class="alert ok">PDF prêt : ' + esc(name) + '</div>'); } } } catch (err) { if (err && err.name === 'AbortError') return msg('<div class="alert w">Partage annulé.</div>'); }
    if (!DL) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); return msg('<div class="alert ok">PDF téléchargé : ' + esc(name) + '</div>'); }
    try { await DL.save({ filename: name, data: blob }); msg('<div class="alert ok">PDF enregistré : ' + esc(name) + '</div>'); }
    catch (err) { msg(err?.code === 'declined' ? '<div class="alert w">Téléchargement annulé.</div>' : err?.code === 'host_unavailable' ? '<div class="alert w">Cette application ne peut pas enregistrer de fichier : ouvrez la maquette dans un navigateur.</div>' : '<div class="alert bad">Téléchargement impossible (' + esc(err?.code || 'erreur') + ').</div>'); }
  }
  async function pdfMany(list, name) {
    const msg = t => { const m = $('#pdfmsg'); if (m) m.innerHTML = t; else C.toast(t.replace(/<[^>]+>/g, '')); };
    if (!window.jspdf) return msg('<div class="alert bad">Le générateur PDF n\'a pas pu être chargé.</div>');
    const L = list.filter(i => planOf(i)); if (!L.length) return msg('<div class="alert w">Aucune intervention avec un plan de travail.</div>');
    let blob; try { const { jsPDF } = window.jspdf; const doc = new jsPDF({ unit: 'mm', format: 'a4' }); L.forEach((i, k) => drawFiche(doc, i, planOf(i), !k)); blob = doc.output('blob'); } catch (err) { console.error(err); return msg('<div class="alert bad">Erreur de génération du PDF.</div>'); }
    return saveBlob(name.replace(/[^\wÀ-ÿ-]+/g, '_') + '.pdf', blob, msg);
  }
  async function savePdf(i, p) {
    p = p || planOf(i);
    const msg = t => { const m = $('#pdfmsg'); if (m) m.innerHTML = t; else C.toast(t.replace(/<[^>]+>/g, '')); };
    if (!p) return msg('<div class="alert w">Aucun plan de travail pour cet équipement.</div>');
    if (!window.jspdf) return msg('<div class="alert bad">Le générateur PDF n\'a pas pu être chargé.</div>');
    const name = (i ? `Fiche_${C.intCode(i)}_${i.eq ? C.eqCode(i.eq) : ''}` : `Fiche_vierge_${p.nom}`).replace(/[^\wÀ-ÿ-]+/g, '_') + '.pdf';
    let blob; try { blob = buildPdf(i, p); } catch (err) { console.error(err); return msg('<div class="alert bad">Erreur de génération du PDF.</div>'); }
    window._lastPdf = blob;
    if (!DL) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); return msg('<div class="alert ok">PDF téléchargé : ' + esc(name) + '</div>'); }
    try { await DL.save({ filename: name, data: blob }); msg('<div class="alert ok">PDF enregistré : ' + esc(name) + '</div>'); }
    catch (err) { msg(err?.code === 'declined' ? '<div class="alert w">Téléchargement annulé.</div>' : err?.code === 'host_unavailable' ? '<div class="alert w">Cette application ne peut pas enregistrer de fichier : ouvrez la maquette dans un navigateur.</div>' : '<div class="alert bad">Téléchargement impossible (' + esc(err?.code || 'erreur') + ').</div>'); }
  }

  return { _dump: () => PL, init, render, planOf, count, perio, gammeCard, pdf: i => savePdf(i), pdfMany, saveBlob, plans: () => PL, perLabel };
})();
