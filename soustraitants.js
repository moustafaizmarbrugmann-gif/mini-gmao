/* Mini GMAO · module Sous-traitance (étape B2.9)
   Sociétés, contacts, contrats (reconduction tacite, préavis), équipements par contrat, interventions et rapports,
   documents obligatoires (expiration), liens entre sociétés, suivi de qualité, coûts (niveau complet seulement). */
window.STM = (() => {
  let C, $, esc;
  let D = { S: [], CT: [], K: [], FIN: [], LN: [], DOC: [], EV: [], CO: [] };
  const st = { q: '', type: '', tab: 'soc', y: null, bat: '', cat: '', eq: '' };
  const TYPES = ['Sous-traitant', 'Fournisseur', 'Fabricant', 'Bureau d\'études', 'Autre'];
  const ROLES = ['Responsable de contrat', 'Commercial', 'Technicien', 'Astreinte / urgences', 'Facturation', 'Direction', 'Autre'];
  const DOCT = ['Contrat', 'Avenant', 'Assurance RC', 'Attestation VCA', 'Agrément', 'Certificat', 'Offre / devis', 'Rapport', 'Autre'];
  const LINKT = ['Maison mère', 'Filiale', 'Partenaire', 'Fournisseur', 'Distributeur', 'Fabricant', 'Sous-traitant (2e rang)', 'Autre'];
  const STAT = ['Actif', 'En renouvellement', 'Résilié', 'Échu'];
  function init(ctx, data) { C = ctx; ({ $, esc } = ctx); if (data) D = { S: [], CT: [], K: [], FIN: [], LN: [], DOC: [], EV: [], CO: [], ...data }; if (!st.y) st.y = C.TODAY.getFullYear(); }

  /* ---------- outils ---------- */
  const T = () => C.iso(C.TODAY);
  const soc = id => D.S.find(s => s.id === id) || null;
  const kOf = sid => D.K.filter(k => k.soc === sid);
  const kById = id => D.K.find(k => k.id === id) || null;
  const finOf = kid => D.FIN.find(f => f.contrat === kid) || null;
  const eqOfK = kid => C.EQ().filter(e => e.contrat === kid && e.statut !== 'Démonté');
  const eqOfS = sid => C.EQ().filter(e => e.stid === sid && e.statut !== 'Démonté');
  const intOfS = sid => C.INT().filter(i => i.eq && i.eq.stid === sid);
  const ed = () => C.lvl('st.' + ({ soc: 'soc', ct: 'soc', k: 'k', eq: 'eq', int: 'int', co: 'prix' }[st.tab] || 'soc')) >= 2, money = () => !!window.can('st.prix');
  const days = d => d ? Math.round((new Date(d + 'T12:00') - new Date(T() + 'T12:00')) / 864e5) : null;
  const addM = (d, n) => { if (!d) return null; const x = new Date(d + 'T12:00'); const day = x.getDate(); x.setDate(1); x.setMonth(x.getMonth() + n); const last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate(); x.setDate(Math.min(day, last)); return C.iso(x); };
  const nb = v => v === '' || v == null ? null : +String(v).replace(',', '.');
  const eur = v => v == null || v === '' ? '—' : (+v).toLocaleString('fr-BE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  const fr = d => d ? C.fr(d) : '—';
  const limite = k => k.tacite && k.fin && nb(k.preavis) ? addM(k.fin, -nb(k.preavis)) : null;
  const dureeM = k => nb(k.recon) || 12;
  const renouv = k => k.tacite && k.fin ? addM(k.fin, dureeM(k)) : null;
  const statut = k => k.statut === 'Actif' && k.fin && k.fin < T() && !k.tacite ? 'Échu' : k.statut;
  const tagS = s => ({ 'Actif': 's-real', 'En renouvellement': 's-att', 'Résilié': 's-plan', 'Échu': 's-retard' })[s] || 's-plan';
  const lbl = (k) => [k.num, k.objet].filter(Boolean).join(' · ') || 'Contrat';

  /* alertes : préavis, fin de contrat, documents, préventifs en retard */
  function alerts(sid) {
    const A = [], S = sid ? [soc(sid)] : D.S.filter(s => s.actif);
    for (const s of S) {
      for (const k of kOf(s.id)) { if (['Résilié'].includes(k.statut)) continue;
        const l = limite(k), dl = days(l), df = days(k.fin);
        if (l && dl <= 60 && df >= 0) A.push({ s, lvl: dl < 0 ? 'bad' : 'w', t: dl < 0 ? `${lbl(k)} : date limite de résiliation dépassée (${fr(l)}) → reconduit jusqu'au ${fr(renouv(k))}` : `${lbl(k)} : à dénoncer avant le ${fr(l)} (dans ${dl} j) si vous ne voulez pas le reconduire` });
        else if (!k.tacite && k.fin && df <= 60) A.push({ s, lvl: df < 0 ? 'bad' : 'w', t: df < 0 ? `${lbl(k)} : échu depuis le ${fr(k.fin)}` : `${lbl(k)} : se termine le ${fr(k.fin)} (dans ${df} j)` });
      }
      for (const d of D.DOC.filter(d => d.soc === s.id && d.exp)) { const n = days(d.exp); if (n <= 60) A.push({ s, lvl: n < 0 ? 'bad' : 'w', t: `${d.type}${d.nom ? ' « ' + d.nom + ' »' : ''} : ${n < 0 ? 'expiré depuis le' : 'expire le'} ${fr(d.exp)}` }); }
      const late = intOfS(s.id).filter(i => i.type === 'Préventif' && i.plan && i.plan < T() && !i.real && !C.isClosed(i)).length;
      if (late) A.push({ s, lvl: 'w', t: `${late} visite(s) préventive(s) en retard` });
    }
    return A;
  }
  const alertBox = A => A.length ? `<div class="card" style="border-left:5px solid var(--bad)"><b>À surveiller (${A.length})</b>${A.map(a => `<div style="margin-top:6px"><span class="tag ${a.lvl === 'bad' ? 's-retard' : 's-att'}">${a.lvl === 'bad' ? 'Urgent' : 'Bientôt'}</span> <a class="lnk" data-stgo="${a.s.id}">${esc(a.s.nom)}</a> · ${esc(a.t)}</div>`).join('')}</div>` : '';

  /* ---------- liste des sociétés ---------- */
  function list() {
    const V = D.S.filter(s => (!st.type || s.type === st.type) && (!st.q || [s.nom, s.dom, s.ville].join(' ').toLowerCase().includes(st.q.toLowerCase()))).sort((a, b) => (b.actif - a.actif) || a.nom.localeCompare(b.nom, 'fr'));
    $('#main').innerHTML = `<h1>Sous-traitance</h1>${alertBox(alerts())}
      <div class="row" style="flex-wrap:wrap;gap:6px;margin:10px 0"><input id="stq" placeholder="Rechercher une société, un domaine…" value="${esc(st.q)}" style="max-width:260px"><select id="stt"><option value="">Tous les types</option>${TYPES.map(t => `<option ${t === st.type ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select><span class="sp"></span>${ed() ? '<button class="btn" data-sta="newS">+ Nouvelle société</button>' : ''}</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:10px">${V.map(s => { const K = kOf(s.id).filter(k => !['Résilié', 'Échu'].includes(statut(k))), c = D.CT.find(x => x.soc === s.id && x.princ) || D.CT.find(x => x.soc === s.id), n = alerts(s.id).length;
        return `<button class="card" data-stgo="${s.id}" style="text-align:left;margin:0;cursor:pointer;${s.actif ? '' : 'opacity:.55'}"><div class="row" style="justify-content:space-between;gap:6px"><b style="font-size:16px">${esc(s.nom)}</b>${n ? `<span class="tag s-retard">${n} alerte${n > 1 ? 's' : ''}</span>` : ''}</div>
          <div class="mut" style="margin-top:2px">${esc(s.type)}${s.dom ? ' · ' + esc(s.dom) : ''}</div><div style="margin-top:6px">${K.length} contrat(s) actif(s) · ${eqOfS(s.id).length} équipement(s)</div>${c ? `<div class="mut" style="margin-top:4px">${esc(c.nom)}${c.role ? ' (' + esc(c.role) + ')' : ''}${c.gsm || c.tel ? ' · ' + esc(c.gsm || c.tel) : ''}</div>` : ''}</button>`; }).join('') || '<p class="mut">Aucune société.</p>'}</div>`;
    const q = $('#stq'); let tq; q.oninput = () => { clearTimeout(tq); tq = setTimeout(() => { st.q = q.value; list(); const n = $('#stq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); };
    $('#stt').onchange = ev => { st.type = ev.target.value; list(); };
  }

  /* ---------- fiche société ---------- */
  function fiche(p) {
    const id = typeof p === 'object' && p ? p.id : p; if (p && p.tab) st.tab = p.tab; const s = soc(id); if (!s) return list();
    const K = kOf(s.id), tabs = [['soc', 'Société'], ['ct', `Contacts (${D.CT.filter(c => c.soc === s.id).length})`], ['k', `Contrats (${K.length})`], ['eq', `Équipements (${eqOfS(s.id).length})`], ['int', 'Interventions et rapports'], ['doc', `Documents (${D.DOC.filter(d => d.soc === s.id).length})`], ['ln', `Liens (${D.LN.filter(l => l.soc === s.id || l.cible === s.id).length})`], ['q', 'Qualité'], ...(money() ? [['co', 'Coûts']] : [])].filter(t => window.can('st.' + ({ soc: 'soc', ct: 'soc', k: 'k', eq: 'eq', int: 'int', co: 'prix' }[t[0]] || 'soc')));
    if (!tabs.some(t => t[0] === st.tab)) st.tab = tabs[0]?.[0] || 'soc';
    const body = { soc: tSoc, ct: tCt, k: tK, eq: tEq, int: tInt, doc: tDoc, ln: tLn, q: tQ, co: tCo }[st.tab](s);
    $('#main').innerHTML = `<p><a class="lnk" data-stlist>← Sous-traitance</a></p><h1 style="margin-bottom:2px">${esc(s.nom)}</h1><p class="mut">${esc(s.type)}${s.dom ? ' · ' + esc(s.dom) : ''}${s.actif ? '' : ' · <b>inactive</b>'}</p>
      ${alertBox(alerts(s.id))}<div class="tabs" style="flex-wrap:wrap">${tabs.map(([k, l]) => `<button data-sttab="${k}" class="${k === st.tab ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>${body}`;
    $('#main').dataset.stsoc = s.id;
  }
  const kv = (rows) => `<dl class="kv">${rows.filter(r => r[1]).map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
  function tSoc(s) {
    const web = s.web ? `<a href="${esc(/^https?:/.test(s.web) ? s.web : 'https://' + s.web)}" target="_blank" rel="noopener">${esc(s.web)}</a>` : '';
    const adr = [s.adr, [s.cp, s.ville].filter(Boolean).join(' '), s.pays].filter(Boolean).map(esc).join('<br>');
    return `<div class="card">${kv([['Raison sociale', esc(s.nom)], ['Type', esc(s.type)], ['N° TVA / entreprise', esc(s.tva)], ['Adresse', adr], ['Téléphone', s.tel ? `<a href="tel:${esc(s.tel)}">${esc(s.tel)}</a>` : ''], ['E-mail', s.email ? `<a href="mailto:${esc(s.email)}">${esc(s.email)}</a>` : ''], ['Site web', web], ['Domaines', esc(s.dom)], ['Spécificités (accès, horaires, badge…)', esc(s.spec).replace(/\n/g, '<br>')], ['Remarque', esc(s.rem)], ['Statut', s.actif ? 'Active' : 'Inactive']])}
      ${ed() ? `<div class="row" style="margin-top:10px"><button class="btn sec" data-sta="editS">Modifier</button></div>` : ''}</div>`;
  }
  function tCt(s) {
    const L = D.CT.filter(c => c.soc === s.id).sort((a, b) => (b.princ - a.princ) || a.nom.localeCompare(b.nom, 'fr'));
    return `<div class="card">${ed() ? '<button class="btn" data-sta="newC">+ Ajouter un contact</button>' : ''}<div style="overflow:auto;margin-top:8px"><table><thead><tr><th>Nom</th><th>Rôle</th><th>Téléphone</th><th>GSM</th><th>E-mail</th><th></th></tr></thead><tbody>${L.map(c => `<tr><td>${c.princ ? '★ ' : ''}<b>${esc(c.nom)}</b>${c.rem ? `<div class="mut">${esc(c.rem)}</div>` : ''}</td><td>${esc(c.role)}</td><td>${c.tel ? `<a href="tel:${esc(c.tel)}">${esc(c.tel)}</a>` : ''}</td><td>${c.gsm ? `<a href="tel:${esc(c.gsm)}">${esc(c.gsm)}</a>` : ''}</td><td>${c.email ? `<a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : ''}</td><td>${ed() ? `<button class="btn sec s" data-sta="editC" data-id="${c.id}">Modifier</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="mut">Aucun contact.</td></tr>'}</tbody></table></div><p class="mut" style="margin-top:6px">★ = contact principal (affiché dans la liste des sociétés).</p></div>`;
  }
  function kCard(k) {
    const l = limite(k), r = renouv(k), f = finOf(k.id), s2 = statut(k), n = eqOfK(k.id).length;
    const rec = k.tacite ? (k.fin && nb(k.preavis) ? `Reconduction tacite · préavis ${nb(k.preavis)} mois → <b>à dénoncer avant le ${fr(l)}</b><div class="mut">Calcul : fin ${fr(k.fin)} − ${nb(k.preavis)} mois = ${fr(l)}. Sans dénonciation, reconduit pour ${dureeM(k)} mois : ${fr(k.fin)} + ${dureeM(k)} mois = ${fr(r)}.</div>` : 'Reconduction tacite (indiquez la date de fin et le préavis pour calculer la date limite)') : 'Pas de reconduction tacite';
    return `<div class="card"><div class="row" style="justify-content:space-between;gap:6px;flex-wrap:wrap"><h3 style="margin:0">${esc(lbl(k))}</h3><span class="tag ${tagS(s2)}">${esc(s2)}</span></div>
      ${kv([['Signature', fr(k.sig)], ['Période', `${fr(k.debut)} → ${fr(k.fin)}`], ['Reconduction', rec], ['Visites prévues', k.visites !== '' && k.visites != null ? `${k.visites} par an et par équipement` : ''], ['Délais d\'intervention', [k.du !== '' && k.du != null ? `urgence ${k.du} h` : '', k.dn !== '' && k.dn != null ? `normal ${k.dn} h` : ''].filter(Boolean).join(' · ')], ['Astreinte 24/7', k.astreinte ? 'Oui' : ''], ['Résumé', esc(k.resume).replace(/\n/g, '<br>')], ['Spécificités', esc(k.spec).replace(/\n/g, '<br>')], ...(money() ? [['Montant annuel HTVA', f ? eur(f.montant) : '—'], ['Indexation', esc(f?.index || '')]] : []), ['Équipements couverts', String(n)]])}
      <div class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap">${ed() ? `<button class="btn sec s" data-sta="editK" data-id="${k.id}">Modifier</button><button class="btn sec s" data-sta="eqK" data-id="${k.id}">Équipements du contrat</button>` : ''}</div></div>`;
  }
  const tK = s => `${ed() ? '<button class="btn" data-sta="newK">+ Nouveau contrat</button>' : ''}${kOf(s.id).sort((a, b) => (a.fin || '9') < (b.fin || '9') ? 1 : -1).map(kCard).join('') || '<div class="card mut">Aucun contrat.</div>'}`;
  function tEq(s) {
    const grp = [...kOf(s.id).map(k => [lbl(k), eqOfK(k.id), k]), ['Sans contrat précisé', eqOfS(s.id).filter(e => !e.contrat || !kById(e.contrat)), null]].filter(g => g[1].length || g[2]);
    return grp.map(([t, E, k]) => `<div class="card"><div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:6px"><h3 style="margin:0">${esc(t)} <span class="mut">(${E.length})</span></h3>${k && ed() ? `<button class="btn sec s" data-sta="eqK" data-id="${k.id}">Gérer les équipements</button>` : ''}</div>
      ${E.length ? `<div style="overflow:auto;max-height:50vh;margin-top:6px"><table><thead><tr><th>Équipement</th><th>Lieu</th><th>Technique</th><th>Prochain préventif</th></tr></thead><tbody>${E.sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { numeric: true })).map(e => { const nx = C.INT().filter(i => i.eq === e && i.type === 'Préventif' && !i.real && !C.isClosed(i)).sort((a, b) => (a.plan || '9') < (b.plan || '9') ? -1 : 1)[0];
        return `<tr><td><a class="lnk" data-eq="${e.id}">${esc(C.eqCode(e))}</a> ${esc(e.nom)}</td><td>${esc([e.bat, e.local].filter(Boolean).join(' · '))}</td><td>${esc(e.cat || '')}</td><td>${nx ? (nx.plan ? `<span class="${nx.plan < T() ? 'tag s-retard' : ''}">${fr(nx.plan)}</span>` : '<span class="tag s-plan">à planifier</span>') : '—'}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="mut">Aucun équipement.</p>'}</div>`).join('') || '<div class="card mut">Aucun équipement rattaché. Créez un contrat puis « Équipements du contrat ».</div>';
  }
  const ySel = () => `<div class="row" style="gap:6px;margin-bottom:8px"><button class="btn sec s" data-sty="-1">◀</button><b>${st.y === 0 ? 'Toutes les années' : st.y}</b><button class="btn sec s" data-sty="1">▶</button><button class="btn sec s" data-sty="0">${st.y === 0 ? 'Année en cours' : 'Toutes'}</button></div>`;
  function tInt(s) {
    const inY = i => st.y === 0 || String(i.real || i.plan || '').startsWith(String(st.y));
    const L = intOfS(s.id).filter(inY).sort((a, b) => (b.real || b.plan || '') > (a.real || a.plan || '') ? 1 : -1);
    const files = i => (i.scans || []).map(f => `<a class="btn sec s" ${f.url ? `href="${f.url}"` : `href="#" data-fpath="${esc(f.path || '')}"`} target="_blank" rel="noopener" title="${esc(f.name)}">${f.rapport ? 'Rapport' : 'PDF'}</a>`).join(' ');
    return `<div class="card">${ySel()}<p class="mut">${L.length} intervention(s) · ${L.filter(i => (i.scans || []).length).length} avec rapport joint. Pour joindre le rapport du sous-traitant : ouvrir l'intervention › « Fiche papier scannée ».</p>
      <div style="overflow:auto"><table><thead><tr><th>Date</th><th>Intervention</th><th>Équipement</th><th>État</th><th>Intervenant</th><th>N° bon</th><th>Rapports</th></tr></thead><tbody>${L.map(i => { const [stt, cl] = C.stOf(i); return `<tr><td>${fr(i.real || i.plan)}</td><td><a class="lnk" data-int="${esc(i.id)}">${esc(C.intCode(i))}</a> <span class="mut">${esc(i.type)}</span>${i.hc ? ' <span class="tag s-att">hors contrat</span>' : ''}</td><td>${esc(i.eq?.nom || '')}</td><td><span class="tag ${cl}">${esc(stt)}</span></td><td>${esc(i.stInt)}</td><td>${esc(i.stBon)}</td><td>${files(i)}</td></tr>`; }).join('') || '<tr><td colspan="7" class="mut">Aucune intervention sur la période.</td></tr>'}</tbody></table></div></div>`;
  }
  function tDoc(s) {
    const L = D.DOC.filter(d => d.soc === s.id).sort((a, b) => (a.exp || '9') < (b.exp || '9') ? -1 : 1);
    return `<div class="card">${ed() ? '<button class="btn" data-sta="newD">+ Ajouter un document</button>' : ''}<div style="overflow:auto;margin-top:8px"><table><thead><tr><th>Type</th><th>Document</th><th>Contrat</th><th>Date</th><th>Expiration</th><th></th></tr></thead><tbody>${L.map(d => { const n = days(d.exp), k = kById(d.contrat);
      return `<tr><td>${esc(d.type)}</td><td>${d.path ? `<a href="#" data-fpath="${esc(d.path)}" target="_blank" rel="noopener">${esc(d.nom || 'Ouvrir')}</a>` : esc(d.nom)}${d.rem ? `<div class="mut">${esc(d.rem)}</div>` : ''}</td><td>${k ? esc(lbl(k)) : ''}</td><td>${fr(d.date)}</td><td>${d.exp ? `<span class="${n < 0 ? 'tag s-retard' : n <= 60 ? 'tag s-att' : ''}">${fr(d.exp)}${n < 0 ? ' · expiré' : n <= 60 ? ' · dans ' + n + ' j' : ''}</span>` : '—'}</td><td>${ed() ? `<button class="btn sec s" data-sta="editD" data-id="${d.id}">Modifier</button>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="6" class="mut">Aucun document.</td></tr>'}</tbody></table></div><p class="mut" style="margin-top:6px">Une alerte apparaît 60 jours avant l'expiration (assurance, VCA, agréments…).</p></div>`;
  }
  function tLn(s) {
    const out = D.LN.filter(l => l.soc === s.id), inc = D.LN.filter(l => l.cible === s.id);
    return `<div class="card">${ed() ? '<button class="btn" data-sta="newL">+ Ajouter un lien</button>' : ''}<div style="margin-top:8px">${out.map(l => `<div class="item"><div><a class="lnk" data-stgo="${l.cible}"><b>${esc(soc(l.cible)?.nom || '?')}</b></a> est <b>${esc(l.type.toLowerCase())}</b> de ${esc(s.nom)}${l.rem ? `<div class="mut">${esc(l.rem)}</div>` : ''}</div>${ed() ? `<button class="btn sec s" data-sta="delL" data-id="${l.id}">Retirer</button>` : ''}</div>`).join('')}
      ${inc.map(l => `<div class="item"><div>${esc(s.nom)} est <b>${esc(l.type.toLowerCase())}</b> de <a class="lnk" data-stgo="${l.soc}"><b>${esc(soc(l.soc)?.nom || '?')}</b></a>${l.rem ? `<div class="mut">${esc(l.rem)}</div>` : ''}</div></div>`).join('')}
      ${out.length + inc.length ? '' : '<p class="mut">Aucun lien. Exemple : « Société X est maison mère de Société Y », « Société Z est fournisseur de Société Y ».</p>'}</div></div>`;
  }
  /* qualité par contrat et par année */
  function qual(k, y) {
    const E = new Set(eqOfK(k.id).map(e => e.id)), I = C.INT().filter(i => i.eq && E.has(i.eq.id) && i.etat?.[0] !== 'Annulée');
    const inY = d => d && d.startsWith(String(y));
    const pv = I.filter(i => i.type === 'Préventif' && inY(i.plan)), pvF = pv.filter(i => i.real);
    const prom = nb(k.dn) != null ? Math.ceil(nb(k.dn) / 24) : null;
    const co = I.filter(i => i.type === 'Correctif' && inY(i.real) && i.dem && i.dem <= i.real).map(i => ({ i, d: Math.round((new Date(i.real) - new Date(i.dem)) / 864e5) }));
    const ok = prom == null ? null : co.filter(x => x.d <= prom).length;
    const visits = I.filter(i => i.type === 'Préventif' && i.real);
    const pannes = I.filter(i => i.type === 'Correctif' && inY(i.dem || i.real) && visits.some(v => v.eq === i.eq && v.real <= (i.dem || i.real) && (new Date(i.dem || i.real) - new Date(v.real)) / 864e5 <= 30)).length;
    return { E: E.size, pv: pv.length, pvF: pvF.length, co: co.length, ok, prom, pannes, att: nb(k.visites) != null ? nb(k.visites) * E.size : null };
  }
  function tQ(s) {
    const y = st.y || C.TODAY.getFullYear(), K = kOf(s.id);
    return `<div class="card">${ySel().replace('Toutes les années', String(y))}${K.map(k => { const q = qual(k, y), ev = D.EV.find(v => v.contrat === k.id && v.annee === y), pct = (a, b) => b ? Math.round(a / b * 100) + ' %' : '—';
      return `<div style="border-top:1px solid var(--line);padding-top:10px;margin-top:10px"><h3 style="margin:0 0 6px">${esc(lbl(k))} <span class="mut">(${q.E} équip.)</span></h3>
        ${kv([['Visites faites', `<b>${pct(q.pvF, q.pv)}</b> <span class="mut">= ${q.pvF} réalisées ÷ ${q.pv} prévues en ${y}${q.att != null ? ` · contrat : ${k.visites} visite(s)/an × ${q.E} équip. = ${q.att}` : ''}</span>`],
          ['Délais respectés', q.prom == null ? '<span class="mut">indiquez le délai normal (h) dans le contrat</span>' : `<b>${pct(q.ok, q.co)}</b> <span class="mut">= ${q.ok} correctif(s) réalisé(s) en ≤ ${q.prom} j (${k.dn} h ÷ 24, arrondi au jour supérieur) ÷ ${q.co}</span>`],
          ['Pannes après visite', `<b>${q.pannes}</b> <span class="mut">correctif(s) dans les 30 jours qui suivent une visite préventive</span>`],
          ['Note annuelle', ed() ? `<select data-stev="${k.id}" style="max-width:120px"><option value="">—</option>${[5, 4, 3, 2, 1].map(n => `<option value="${n}" ${ev?.note === n ? 'selected' : ''}>${'★'.repeat(n)}${'☆'.repeat(5 - n)}</option>`).join('')}</select> <input data-stevc="${k.id}" placeholder="Commentaire" value="${esc(ev?.com || '')}" style="max-width:320px">` : ev ? `${'★'.repeat(ev.note || 0)} ${esc(ev.com)}` : '—']])}</div>`; }).join('') || '<p class="mut">Aucun contrat.</p>'}</div>`;
  }
  function tCo(s) {
    const y = st.y || C.TODAY.getFullYear(), K = kOf(s.id), CO = D.CO.filter(c => c.soc === s.id && String(c.date).startsWith(String(y)));
    const act = K.filter(k => !['Résilié'].includes(k.statut) && (!k.debut || k.debut <= y + '-12-31') && (!k.fin || k.fin >= y + '-01-01' || k.tacite));
    const tk = act.reduce((a, k) => a + (nb(finOf(k.id)?.montant) || 0), 0), th = CO.reduce((a, c) => a + (+c.montant || 0), 0);
    const byT = {}; CO.forEach(c => { const i = C.INT().find(x => x.id === c.int); const t = i?.eq?.cat || 'Non attribué'; byT[t] = (byT[t] || 0) + (+c.montant || 0); });
    return `<div class="card">${ySel().replace('Toutes les années', String(y))}
      ${kv([['Contrats', `${eur(tk)} <span class="mut">(${act.map(k => esc(lbl(k)) + ' : ' + eur(finOf(k.id)?.montant)).join(' · ') || 'aucun montant'})</span>`], ['Hors contrat', `${eur(th)} <span class="mut">(${CO.length} ligne(s))</span>`], ['Total ' + y, `<b>${eur(tk + th)}</b> <span class="mut">= ${eur(tk)} + ${eur(th)}</span>`]])}
      ${Object.keys(byT).length ? `<h3>Hors contrat par technique</h3>${Object.entries(byT).sort((a, b) => b[1] - a[1]).map(([t, v]) => `<div class="row" style="justify-content:space-between"><span>${esc(t)}</span><b>${eur(v)}</b></div>`).join('')}` : ''}
      <div class="row" style="justify-content:space-between;margin-top:12px"><h3 style="margin:0">Dépenses hors contrat ${y}</h3>${money() ? '<button class="btn sec s" data-sta="newCo">+ Ajouter</button>' : ''}</div>
      <table style="margin-top:6px"><thead><tr><th>Date</th><th>Description</th><th>Intervention</th><th>Montant</th><th></th></tr></thead><tbody>${CO.sort((a, b) => a.date < b.date ? 1 : -1).map(c => { const i = C.INT().find(x => x.id === c.int); return `<tr><td>${fr(c.date)}</td><td>${esc(c.desc)}</td><td>${i ? `<a class="lnk" data-int="${esc(i.id)}">${esc(C.intCode(i))}</a>` : ''}</td><td>${eur(c.montant)}</td><td><button class="btn sec s" data-sta="editCo" data-id="${c.id}">Modifier</button></td></tr>`; }).join('') || '<tr><td colspan="5" class="mut">Aucune dépense.</td></tr>'}</tbody></table>
      <p class="mut" style="margin-top:6px">Les montants ne sont visibles qu'avec le niveau « complet » sur le module Sous-traitance.</p></div>`;
  }

  /* ---------- formulaires ---------- */
  const fld = (id, l, v, t = 'text', full, extra = '') => `<div class="field" ${full ? 'style="grid-column:1/-1"' : ''}><label for="${id}">${l}</label>${t === 'area' ? `<textarea id="${id}" rows="3" ${extra}>${esc(v ?? '')}</textarea>` : `<input id="${id}" type="${t}" value="${esc(v ?? '')}" ${extra}>`}</div>`;
  const selF = (id, l, v, opts, full) => `<div class="field" ${full ? 'style="grid-column:1/-1"' : ''}><label for="${id}">${l}</label><select id="${id}">${opts.map(o => { const [k, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(k)}" ${String(k) === String(v ?? '') ? 'selected' : ''}>${esc(t)}</option>`; }).join('')}</select></div>`;
  const chk = (id, l, v) => `<div class="field"><label class="row" style="min-height:44px"><input type="checkbox" id="${id}" ${v ? 'checked' : ''} style="width:20px;height:20px"> ${l}</label></div>`;
  const g = id => { const e = $('#' + id); return e ? (e.type === 'checkbox' ? e.checked : e.value.trim()) : undefined; };
  function modal(title, html, onSave, onDel, wide) {
    $('#modal').innerHTML = `<div class="modal"><div class="sheet" role="dialog" aria-modal="true" style="max-width:${wide ? 760 : 640}px"><h2>${title}</h2><div class="f2">${html}</div><div id="stw"></div>
      <div class="row" style="margin-top:14px"><button class="btn sec" data-mx>Annuler</button>${onDel ? '<button class="btn sec" data-md style="color:var(--bad)">Supprimer</button>' : ''}<span class="sp"></span><button class="btn" data-my>Enregistrer</button></div></div></div>`;
    $('#modal').onclick = async ev => { const b = ev.target.closest('button'); if (!b) return;
      if ('mx' in b.dataset) { $('#modal').innerHTML = ''; return; }
      if ('md' in b.dataset) { if (!confirm('Supprimer définitivement ?')) return; onDel(); $('#modal').innerHTML = ''; C.refresh(); return; }
      if ('my' in b.dataset) { const err = await onSave(); if (err) { $('#stw').innerHTML = `<div class="alert bad">${err}</div>`; return; } $('#modal').innerHTML = ''; C.toast('Enregistré'); C.refresh(); } };
  }
  function formS(s) {
    const v = s || { type: 'Sous-traitant', pays: 'Belgique', actif: true };
    modal(s ? 'Modifier ' + esc(s.nom) : 'Nouvelle société', fld('s_nom', 'Raison sociale *', v.nom, 'text', true) + selF('s_type', 'Type', v.type, TYPES) + fld('s_tva', 'N° TVA / entreprise', v.tva) + fld('s_adr', 'Adresse (rue, n°)', v.adr, 'text', true) + fld('s_cp', 'Code postal', v.cp) + fld('s_ville', 'Ville', v.ville) + fld('s_pays', 'Pays', v.pays) + fld('s_tel', 'Téléphone général', v.tel, 'tel') + fld('s_email', 'E-mail général', v.email, 'email') + fld('s_web', 'Site web', v.web) + fld('s_dom', 'Domaines (ex. ascenseurs, groupes froids)', v.dom, 'text', true) + fld('s_spec', 'Spécificités (accès au site, horaires, badge, accompagnement…)', v.spec, 'area', true) + fld('s_rem', 'Remarque', v.rem, 'text', true) + chk('s_actif', 'Société active', v.actif),
      () => { const nom = g('s_nom'); if (!nom) return 'La raison sociale est obligatoire.'; if (D.S.some(x => x !== s && x.nom.toLowerCase() === nom.toLowerCase())) return 'Cette société existe déjà.';
        const o = { nom, type: g('s_type'), tva: g('s_tva'), adr: g('s_adr'), cp: g('s_cp'), ville: g('s_ville'), pays: g('s_pays'), tel: g('s_tel'), email: g('s_email'), web: g('s_web'), dom: g('s_dom'), spec: g('s_spec'), rem: g('s_rem'), actif: g('s_actif') };
        if (s) { Object.assign(s, o); C.log('Société modifiée', nom); } else { const n = { id: window.uuid(), contact: '', contrat: '', fin: '', ...o }; D.S.push(n); C.log('Société créée', nom); setTimeout(() => C.go('stf', n.id), 0); } },
      s && !kOf(s.id).length && !eqOfS(s.id).length ? () => { D.S.splice(D.S.indexOf(s), 1); ['CT', 'LN', 'DOC', 'CO'].forEach(k => D[k] = D[k].filter(x => x.soc !== s.id && x.cible !== s.id)); C.log('Société supprimée', s.nom); setTimeout(() => C.go('st'), 0); } : null, true);
  }
  function formC(s, c) {
    const v = c || { princ: !D.CT.some(x => x.soc === s.id) };
    modal(c ? 'Modifier le contact' : 'Nouveau contact', fld('c_nom', 'Nom et prénom *', v.nom, 'text', true) + `<div class="field"><label for="c_role">Rôle</label><input id="c_role" list="c_roles" value="${esc(v.role || '')}"><datalist id="c_roles">${ROLES.map(r => `<option>${esc(r)}</option>`).join('')}</datalist></div>` + fld('c_tel', 'Téléphone', v.tel, 'tel') + fld('c_gsm', 'GSM', v.gsm, 'tel') + fld('c_email', 'E-mail', v.email, 'email') + fld('c_rem', 'Remarque', v.rem, 'text', true) + chk('c_princ', 'Contact principal', v.princ),
      () => { const nom = g('c_nom'); if (!nom) return 'Le nom est obligatoire.'; const o = { nom, role: g('c_role'), tel: g('c_tel'), gsm: g('c_gsm'), email: g('c_email'), rem: g('c_rem'), princ: g('c_princ') };
        if (o.princ) D.CT.filter(x => x.soc === s.id && x !== c).forEach(x => x.princ = false);
        if (c) Object.assign(c, o); else D.CT.push({ id: window.uuid(), soc: s.id, ...o }); C.log('Contact ' + (c ? 'modifié' : 'ajouté'), s.nom + ' · ' + nom); },
      c ? () => { D.CT.splice(D.CT.indexOf(c), 1); } : null);
  }
  function formK(s, k) {
    const v = k || { objet: 'Contrat d\'entretien', statut: 'Actif', tacite: false }, f = k ? finOf(k.id) : null;
    modal(k ? 'Modifier le contrat' : 'Nouveau contrat', fld('k_objet', 'Objet *', v.objet, 'text', true) + fld('k_num', 'N° / référence', v.num) + selF('k_statut', 'Statut', v.statut, STAT) + fld('k_sig', 'Date de signature', v.sig, 'date') + fld('k_debut', 'Début', v.debut, 'date') + fld('k_fin', 'Fin', v.fin, 'date') + chk('k_tacite', 'Reconduction tacite', v.tacite) + fld('k_pre', 'Préavis de résiliation (mois)', v.preavis, 'number', false, 'min="0" step="1"') + fld('k_rec', 'Durée de chaque reconduction (mois, 12 par défaut)', v.recon, 'number', false, 'min="1" step="1"') + fld('k_vis', 'Visites par an et par équipement', v.visites, 'number', false, 'min="0" step="1"') + fld('k_du', 'Délai d\'intervention urgence (h)', v.du, 'number', false, 'min="0"') + fld('k_dn', 'Délai d\'intervention normal (h)', v.dn, 'number', false, 'min="0"') + chk('k_ast', 'Astreinte 24/7', v.astreinte)
      + (money() ? fld('k_mt', 'Montant annuel HTVA (€)', f?.montant, 'number', false, 'min="0" step="0.01"') + fld('k_idx', 'Indexation (ex. Agoria, 2 %/an)', f?.index) : '') + fld('k_res', 'Résumé du contrat (ce qui est compris, exclusions…)', v.resume, 'area', true) + fld('k_spec', 'Spécificités', v.spec, 'area', true),
      () => { const objet = g('k_objet'); if (!objet) return 'L\'objet est obligatoire.'; if (g('k_debut') && g('k_fin') && g('k_fin') < g('k_debut')) return 'La date de fin est avant le début.';
        const o = { objet, num: g('k_num'), statut: g('k_statut'), sig: g('k_sig'), debut: g('k_debut'), fin: g('k_fin'), tacite: g('k_tacite'), preavis: g('k_pre'), recon: g('k_rec'), visites: g('k_vis'), du: g('k_du'), dn: g('k_dn'), astreinte: g('k_ast'), resume: g('k_res'), spec: g('k_spec') };
        let kk = k; if (k) Object.assign(k, o); else { kk = { id: window.uuid(), soc: s.id, ...o }; D.K.push(kk); }
        if (money()) { let ff = finOf(kk.id); const m = g('k_mt'), ix = g('k_idx'); if (ff) { ff.montant = m; ff.index = ix; } else if (m || ix) D.FIN.push({ contrat: kk.id, montant: m, index: ix, rem: '' }); }
        C.log('Contrat ' + (k ? 'modifié' : 'créé'), s.nom + ' · ' + objet); },
      k && !eqOfK(k.id).length ? () => { D.K.splice(D.K.indexOf(k), 1); D.FIN = D.FIN.filter(x => x.contrat !== k.id); D.EV = D.EV.filter(x => x.contrat !== k.id); } : null, true);
  }
  function formD(s, d) {
    const v = d || { type: 'Assurance RC' };
    modal(d ? 'Modifier le document' : 'Nouveau document', selF('d_type', 'Type', v.type, DOCT) + selF('d_k', 'Contrat concerné', v.contrat, [['', '—'], ...kOf(s.id).map(k => [k.id, lbl(k)])]) + fld('d_nom', 'Nom / description', v.nom, 'text', true) + fld('d_date', 'Date du document', v.date, 'date') + fld('d_exp', 'Date d\'expiration', v.exp, 'date') + `<div class="field" style="grid-column:1/-1"><label for="d_file">${d?.path ? 'Remplacer le fichier (facultatif)' : 'Fichier (PDF, photo…) — 10 Mo max.'}</label><input id="d_file" type="file"></div>` + fld('d_rem', 'Remarque', v.rem, 'text', true),
      async () => { const file = $('#d_file').files[0]; if (file && file.size > 10485760) return 'Fichier trop lourd (10 Mo maximum).';
        const o = { type: g('d_type'), contrat: g('d_k'), nom: g('d_nom') || file?.name || '', date: g('d_date'), exp: g('d_exp'), rem: g('d_rem') };
        let dd = d; if (d) Object.assign(d, o); else { dd = { id: window.uuid(), soc: s.id, path: null, bytes: null, ...o }; D.DOC.push(dd); }
        if (file) { const ext = (file.name.split('.').pop() || 'pdf').toLowerCase().replace(/[^a-z0-9]/g, ''); dd.path = `st/${s.id}/${dd.id}-${Date.now()}.${ext}`; dd.bytes = file.size; await DB.queueUpload(dd.path, file); }
        C.log('Document ' + (d ? 'modifié' : 'ajouté'), s.nom + ' · ' + o.type); },
      d ? () => { D.DOC.splice(D.DOC.indexOf(d), 1); } : null);
  }
  function formL(s) {
    const others = D.S.filter(x => x.id !== s.id).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
    if (!others.length) return C.toast('Créez d\'abord l\'autre société dans la liste.');
    modal('Nouveau lien', selF('l_c', 'Société liée', '', others.map(x => [x.id, x.nom]), true) + selF('l_t', `Cette société est … de ${esc(s.nom)}`, 'Partenaire', LINKT, true) + fld('l_rem', 'Remarque', '', 'text', true),
      () => { D.LN.push({ id: window.uuid(), soc: s.id, cible: g('l_c'), type: g('l_t'), rem: g('l_rem') }); C.log('Lien ajouté', s.nom); });
  }
  function formCo(s, c) {
    const v = c || { date: T() }, I = intOfS(s.id).sort((a, b) => (b.real || b.plan || '') > (a.real || a.plan || '') ? 1 : -1).slice(0, 200);
    modal(c ? 'Modifier la dépense' : 'Dépense hors contrat', fld('co_d', 'Date', v.date, 'date') + fld('co_m', 'Montant HTVA (€) *', v.montant, 'number', false, 'min="0" step="0.01"') + selF('co_k', 'Contrat', v.contrat, [['', '—'], ...kOf(s.id).map(k => [k.id, lbl(k)])]) + selF('co_i', 'Intervention', v.int, [['', '—'], ...I.map(i => [i.id, C.intCode(i) + ' · ' + (i.eq?.nom || i.titre || '')])]) + fld('co_desc', 'Description (pièce, dépannage, devis n°…)', v.desc, 'text', true),
      () => { const m = nb(g('co_m')); if (m == null || isNaN(m)) return 'Indiquez un montant.'; const o = { date: g('co_d') || T(), montant: m, contrat: g('co_k'), int: g('co_i'), desc: g('co_desc') };
        if (c) Object.assign(c, o); else D.CO.push({ id: window.uuid(), soc: s.id, ...o }); C.log('Coût sous-traitance', s.nom + ' · ' + eur(m)); },
      c ? () => { D.CO.splice(D.CO.indexOf(c), 1); } : null);
  }
  /* équipements d'un contrat (en lot) */
  function eqK(k) {
    const s = soc(k.soc), E = C.EQ().filter(e => e.statut !== 'Démonté'), bats = [...new Set(E.map(e => e.bat).filter(Boolean))].sort(), cats = [...new Set(E.map(e => e.cat).filter(Boolean))].sort();
    const sel = new Set(E.filter(e => e.contrat === k.id).map(e => e.id));
    const vis = () => E.filter(e => (!st.bat || e.bat === st.bat) && (!st.cat || e.cat === st.cat) && (!st.eq || (C.eqCode(e) + ' ' + e.nom + ' ' + (e.local || '')).toLowerCase().includes(st.eq.toLowerCase())));
    const draw = () => { const V = vis();
      $('#stl').innerHTML = `<p class="mut">${V.length} équipement(s) affiché(s) · ${sel.size} coché(s) au total</p>` + V.slice(0, 400).map(e => { const o = e.contrat && e.contrat !== k.id ? kById(e.contrat) : null, os = !o && e.stid && e.stid !== k.soc ? soc(e.stid) : null; return `<label class="row" style="gap:8px;min-height:36px;border-bottom:1px solid var(--line)"><input type="checkbox" data-se="${e.id}" ${sel.has(e.id) ? 'checked' : ''} style="width:20px;height:20px"><span><b>${esc(C.eqCode(e))}</b> ${esc(e.nom)} <span class="mut">· ${esc(e.bat || '')} ${esc(e.local || '')} · ${esc(e.cat || '')}</span>${o || os ? ` <span class="tag s-att">actuellement : ${esc(o ? (soc(o.soc)?.nom || '') + ' · ' + lbl(o) : os.nom)}</span>` : ''}</span></label>`; }).join('') + (V.length > 400 ? '<p class="mut">Affinez les filtres pour voir les autres.</p>' : ''); };
    $('#modal').innerHTML = `<div class="modal"><div class="sheet" role="dialog" aria-modal="true" style="max-width:760px"><h2>Équipements couverts · ${esc(s?.nom || '')} · ${esc(lbl(k))}</h2>
      <div class="row" style="flex-wrap:wrap;gap:6px"><select id="stb"><option value="">Tous les bâtiments</option>${bats.map(b => `<option ${b === st.bat ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select><select id="stc"><option value="">Toutes les techniques</option>${cats.map(c => `<option ${c === st.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select><input id="steq" placeholder="Rechercher…" value="${esc(st.eq)}" style="max-width:200px"></div>
      <div class="row" style="margin:8px 0;gap:6px"><button class="btn sec s" data-sall>Cocher tout l'affichage</button><button class="btn sec s" data-snone>Décocher tout l'affichage</button></div>
      <div id="stl" style="max-height:52vh;overflow:auto"></div>
      <div class="row" style="margin-top:14px"><button class="btn sec" data-sx>Annuler</button><span class="sp"></span><button class="btn" data-sok>Enregistrer</button></div></div></div>`;
    draw();
    $('#stb').onchange = ev => { st.bat = ev.target.value; draw(); }; $('#stc').onchange = ev => { st.cat = ev.target.value; draw(); }; $('#steq').oninput = ev => { st.eq = ev.target.value; draw(); };
    $('#modal').onchange = ev => { const c = ev.target.closest('[data-se]'); if (!c) return; const id = E.find(e => String(e.id) === c.dataset.se)?.id; if (c.checked) sel.add(id); else sel.delete(id); draw(); };
    $('#modal').onclick = ev => { const b = ev.target.closest('button'); if (!b) return;
      if ('sx' in b.dataset) { $('#modal').innerHTML = ''; return; }
      if ('sall' in b.dataset) { vis().forEach(e => sel.add(e.id)); draw(); return; }
      if ('snone' in b.dataset) { vis().forEach(e => sel.delete(e.id)); draw(); return; }
      if ('sok' in b.dataset) { let a = 0, r = 0;
        E.forEach(e => { if (sel.has(e.id) && e.contrat !== k.id) { e.contrat = k.id; e.stid = k.soc; e.st = true; a++; } else if (!sel.has(e.id) && e.contrat === k.id) { e.contrat = null; e.stid = null; e.st = false; r++; } });
        C.log('Sous-traitance', `${s?.nom} · ${lbl(k)} : +${a} / −${r} équipement(s)`); $('#modal').innerHTML = ''; C.toast(`${a} ajouté(s), ${r} retiré(s)`); C.refresh(); } };
  }

  /* ---------- bloc « sous-traitance » sur une intervention ---------- */
  function intCard(i) {
    const e = i.eq; if (!e || !(e.stid || e.st)) return '';
    const s = soc(e.stid), k = kById(e.contrat), w = C.lvl('int') >= 2, co = D.CO.find(c => c.int === i.id);
    return `<div class="card"><h2>Sous-traitance</h2><p class="mut">Entretien par <b>${esc(s?.nom || 'sous-traitant')}</b>${k ? ' · ' + esc(lbl(k)) : ''}${s ? ` · <a class="lnk" data-stgo="${s.id}">voir la fiche</a>` : ''}</p>
      <div class="f2">${fld('sti_int', 'Technicien de la société', i.stInt, 'text', false, `data-sti="stInt" ${w ? '' : 'disabled'}`)}${fld('sti_bon', 'N° de bon de passage', i.stBon, 'text', false, `data-sti="stBon" ${w ? '' : 'disabled'}`)}
      <div class="field"><label class="row" style="min-height:44px"><input type="checkbox" data-sti="hc" ${i.hc ? 'checked' : ''} ${w ? '' : 'disabled'} style="width:20px;height:20px"> Hors contrat</label></div>
      ${money() && s ? fld('sti_cout', 'Coût hors contrat HTVA (€)', co?.montant ?? '', 'number', false, 'data-sti="cout" min="0" step="0.01"') : ''}</div>
      <p class="mut">Rapport du sous-traitant : joignez-le ci-dessous dans « Fiche papier scannée ».</p></div>`;
  }
  document.addEventListener('change', ev => { const f = ev.target.closest('[data-sti],[data-stev],[data-stevc]'); if (!f) return;
    if (f.dataset.sti) { const i = C.INT().find(x => x.id === C.curInt()); if (!i) return; const k = f.dataset.sti;
      if (k === 'hc') i.hc = f.checked; else if (k === 'cout') { const s = soc(i.eq?.stid); if (!s) return; let c = D.CO.find(x => x.int === i.id); const m = nb(f.value);
        if (c) { if (m == null) D.CO.splice(D.CO.indexOf(c), 1); else c.montant = m; } else if (m != null) D.CO.push({ id: window.uuid(), soc: s.id, contrat: i.eq.contrat || '', int: i.id, date: i.real || T(), montant: m, desc: 'Intervention ' + C.intCode(i) }); }
      else i[k] = f.value.trim(); return; }
    const kid = f.dataset.stev || f.dataset.stevc, y = st.y || C.TODAY.getFullYear(); let v = D.EV.find(x => x.contrat === kid && x.annee === y);
    if (!v) { v = { id: window.uuid(), contrat: kid, annee: y, note: null, com: '', par: C.me() }; D.EV.push(v); }
    if (f.dataset.stev) v.note = f.value ? +f.value : null; else v.com = f.value.trim(); v.par = C.me(); C.toast('Évaluation enregistrée'); });

  /* ---------- fiche équipement : « Entretien par » = contrat ---------- */
  const options = e => { const v = e?.contrat ? 'k:' + e.contrat : e?.stid ? 's:' + e.stid : '';
    return `<option value="">Équipe CHU</option>` + D.S.filter(s => s.actif || s.id === e?.stid).sort((a, b) => a.nom.localeCompare(b.nom, 'fr')).map(s => { const K = kOf(s.id).filter(k => k.statut !== 'Résilié' || k.id === e?.contrat);
      return `<optgroup label="${esc(s.nom)}">${K.map(k => `<option value="k:${k.id}" ${v === 'k:' + k.id ? 'selected' : ''}>${esc(s.nom)} · ${esc(lbl(k))}</option>`).join('')}<option value="s:${s.id}" ${v === 's:' + s.id ? 'selected' : ''}>${esc(s.nom)} · sans contrat précisé</option></optgroup>`; }).join(''); };
  const apply = (o, v) => { if (!v) { o.contrat = null; o.stid = null; o.st = false; } else if (v.startsWith('k:')) { const k = kById(v.slice(2)); o.contrat = k?.id || null; o.stid = k?.soc || null; o.st = !!k; } else { o.contrat = null; o.stid = v.slice(2); o.st = true; } };
  const label = e => { if (!e) return ''; const s = e.stid && soc(e.stid), k = e.contrat && kById(e.contrat); return s ? s.nom + (k ? ' · ' + lbl(k) : '') : e.st ? 'Sous-traitant (non précisé)' : 'Équipe CHU'; };
  const short = e => { const s = e.stid && soc(e.stid); return s ? s.nom : e.st ? 'ST' : 'CHU'; };

  /* ---------- clics ---------- */
  document.addEventListener('click', ev => {
    const b = ev.target.closest('[data-sta],[data-stgo],[data-stlist],[data-sttab],[data-sty]'); if (!b || b.closest('#modal')) return;
    if (b.dataset.stgo) { ev.preventDefault(); st.tab = 'soc'; return C.go('stf', b.dataset.stgo); }
    if ('stlist' in b.dataset) return C.go('st');
    const s = soc($('#main').dataset.stsoc);
    if (b.dataset.sttab) { st.tab = b.dataset.sttab; return fiche(s.id); }
    if (b.dataset.sty) { const d = +b.dataset.sty; st.y = d === 0 ? (st.y === 0 ? C.TODAY.getFullYear() : 0) : (st.y || C.TODAY.getFullYear()) + d; return fiche(s.id); }
    const a = b.dataset.sta, id = b.dataset.id;
    if (a === 'newS') return formS(null);
    if (!s) return;
    ({ editS: () => formS(s), newC: () => formC(s), editC: () => formC(s, D.CT.find(x => x.id === id)), newK: () => formK(s), editK: () => formK(s, kById(id)), eqK: () => eqK(kById(id)),
      newD: () => formD(s), editD: () => formD(s, D.DOC.find(x => x.id === id)), newL: () => formL(s), delL: () => { if (!confirm('Retirer ce lien ?')) return; D.LN = D.LN.filter(x => x.id !== id); C.refresh(); },
      newCo: () => formCo(s), editCo: () => formCo(s, D.CO.find(x => x.id === id)) })[a]?.();
  });

  return { init, list, fiche, intCard, options, apply, label, short, alerts, all: () => D.S, _dump: () => D, byId: soc };
})();
