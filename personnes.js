/* Mini GMAO – table unique des personnes (une fiche par personne pour tous les modules) */
window.PERS = (() => {
  let C, $, esc;
  const P = []; let seq = 0; const nid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
  const st = { q: '', s: '', acc: '', view: 'list' };
  const STATUTS = ['Technicien', 'Étudiant', 'Intérimaire', "Chef d'équipe", 'Responsable', 'Sous-traitant', 'Autre'];
  const PAL = ['#b4cdf8', '#fafbc3', '#E9FFD5', '#e0e0fb', '#d8f9fe', '#f4c7ce', '#cdffcb', '#ffe0b2', '#e1bee7', '#c8e6c9', '#ffccbc', '#b2ebf2'];
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  const lev = (a, b) => { const m = a.length, n = b.length, d = [...Array(n + 1).keys()]; for (let i = 1; i <= m; i++) { let p = d[0]; d[0] = i; for (let j = 1; j <= n; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } } return d[n]; };

  function init(ctx) {
    C = ctx; ({ $, esc } = ctx);
    if (ctx.pers) { P.length = 0; P.push(...ctx.pers); seq = P.length; sync(); return; }
    const COL = C.COL;
    // 1. personnes de la GMAO (prénoms du suivi d'entretien, avec couleur du planning)
    Object.keys(COL).forEach(n => { const etu = /tudiant/i.test(n); P.push({ id: nid(), aff: n, prenom: etu ? n.replace(/\s*[ée]tudiant/i, '') .trim() : n, nom: '', statut: etu ? 'Étudiant' : 'Technicien', metier: 'HVAC', equipe: 'Régie HVAC', langue: 'FR', col: COL[n], plan: true, actif: true, fin: null, alias: [n], user: C.USERS().find(u => u.nom === n)?.id || null, src: 'Suivi d\'entretien' }); });
    // 2. personnes de l'outillage (noms de famille) : fusion automatique si le nom est identique
    C.OUT.techNames().forEach(n => { const same = P.find(p => norm(p.aff) === norm(n)); if (same) { if (!same.alias.includes(n)) same.alias.push(n); return; }
      P.push({ id: nid(), aff: n, prenom: '', nom: n, statut: 'Technicien', metier: '', equipe: '', langue: 'FR', col: PAL[P.length % PAL.length], plan: false, actif: true, fin: null, alias: [n], user: null, src: 'Outillage' }); });
    // 3. utilisateurs sans fiche (chef d'équipe, responsable…)
    C.USERS().forEach(u => { if (P.some(p => p.user === u.id)) return; if (['admin', 'chef', 'resp'].includes(u.role) && !P.some(p => p.aff === u.nom)) P.push({ id: nid(), aff: u.nom, prenom: u.nom, nom: '', statut: u.role === 'chef' ? "Chef d'équipe" : u.role === 'resp' ? 'Responsable' : 'Autre', metier: u.metier || '', equipe: u.equipe || '', langue: 'FR', col: PAL[P.length % PAL.length], plan: false, actif: true, fin: null, alias: [u.nom], user: u.id, src: 'Comptes' }); });
    sync();
  }
  const active = p => p.actif && (!p.fin || p.fin >= C.iso(C.TODAY));
  /* ordre partout : d'abord les actifs (A → Z), puis les inactifs (A → Z) */
  const alpha = (a, b) => String(a).localeCompare(String(b), 'fr', { sensitivity: 'base', numeric: true });
  const cmp = (a, b) => (active(b) - active(a)) || alpha(a.aff, b.aff);
  const techs = () => P.filter(p => p.plan && active(p)).map(p => p.aff).sort(alpha);
  const isActiveName = n => { const p = byAlias(n); return p ? active(p) : true; };
  /* réglage (Paramètres › Personnes) : montrer ou non les inactifs dans les listes de choix */
  const showInact = () => !!(C.SET && C.SET()?.showInact);
  const sortNames = (L, keep = []) => [...L].filter(n => isActiveName(n) || showInact() || keep.includes(n)).sort((a, b) => (isActiveName(b) - isActiveName(a)) || alpha(a, b));
  const ital = 'style="font-style:italic;color:var(--mut)"';
  const nameOpt = (n, cur) => `<option value="${esc(n)}" ${n === cur ? 'selected' : ''} ${isActiveName(n) ? '' : ital}>${esc(n)}${isActiveName(n) ? '' : ' (inactif)'}</option>`;
  const techPairs = (keep = []) => [...techs().map(n => [n, n]), ...P.filter(p => p.plan && !active(p) && (showInact() || keep.includes(p.aff))).sort(cmp).map(p => [p.aff, p.aff + ' (inactif)'])];
  /* liste d'un sélecteur technicien : actifs A → Z, puis groupe « Inactifs » A → Z */
  const techOpts = cur => { const A = P.filter(p => p.plan && active(p)).sort(cmp), I = P.filter(p => !active(p) && ((p.plan && showInact()) || p.aff === cur)).sort(cmp);
    const o = p => `<option value="${esc(p.aff)}" ${p.aff === cur ? 'selected' : ''} ${active(p) ? '' : ital}>${esc(p.aff)}${active(p) ? '' : ' (inactif)'}</option>`;
    return A.map(o).join('') + (I.length ? `<optgroup label="Inactifs">${I.map(o).join('')}</optgroup>` : '') + (cur && !P.some(p => p.aff === cur) ? `<option selected>${esc(cur)}</option>` : ''); };
  function sync() { const COL = C.COL; Object.keys(COL).forEach(k => delete COL[k]); P.filter(p => p.plan && active(p)).forEach(p => { COL[p.aff] = p.col; }); }
  const nInt = n => C.INT().filter(i => !i.hist && (i.t1 === n || i.t2 === n)).length;
  const nOut = p => p.alias.reduce((s, a) => s + C.OUT.affCount(a), 0);
  const byAlias = n => P.find(p => p.alias.includes(n) || p.aff === n);
  function rename(p, nv) { const old = p.aff; if (!nv || nv === old) return; C.INT().forEach(i => { if (i.t1 === old) i.t1 = nv; if (i.t2 === old) i.t2 = nv; }); p.aff = nv; if (!p.alias.includes(old)) p.alias.push(old); C.log('Personne renommée', `${old} → ${nv} (interventions mises à jour)`); }

  function dups() {
    const out = [];
    for (let a = 0; a < P.length; a++) for (let b = a + 1; b < P.length; b++) {
      const x = P[a], y = P[b]; if (x.src === y.src) continue;
      const tx = norm([x.prenom, x.nom, x.aff].join(' ')).split(' '), ty = norm([y.prenom, y.nom, y.aff].join(' ')).split(' ');
      const hit = tx.some(s => s.length > 2 && ty.some(t => t.length > 2 && (s === t || lev(s, t) <= 1)));
      if (hit) out.push([x, y]);
    }
    return out;
  }

  function render(ed) {
    const L = P.slice().sort(cmp).filter(p => (!st.acc || (st.acc === 'u' ? p.acces : !p.acces)) && (!st.s || p.statut === st.s) && (!st.q || norm([p.aff, p.prenom, p.nom, p.alias.join(' '), p.metier, p.equipe].join(' ')).includes(norm(st.q))));
    const D = dups(), nU = P.filter(p => p.acces).length;
    const top = `<div class="row" style="gap:6px;flex-wrap:wrap;margin:8px 0"><button class="btn ${st.view === 'list' ? '' : 'sec'} s" data-pv="list">Liste</button><button class="btn ${st.view === 'org' ? '' : 'sec'} s" data-pv="org">Organigramme</button></div>`;
    if (st.view === 'org') { setTimeout(() => { const b = document.getElementById('orgbox'); if (!b) return; if (!window.ORG) { b.innerHTML = '<div class="alert bad">Le fichier <b>organigramme.js</b> n\'est pas chargé : vérifiez qu\'il a bien été envoyé sur GitHub, puis rechargez la page.</div>'; return; } ORG.render(b); }, 0); return `<div class="card"><div class="row"><h2 style="flex:1;margin:0">Personnes</h2>${ed ? '<button class="btn" data-pe="new">+ Nouvelle personne</button>' : ''}</div>${top}<div id="orgbox"></div></div>`; }
    return `<div class="card"><div class="row"><h2 style="flex:1;margin:0">Personnes</h2>${ed ? '<button class="btn" data-pe="new">+ Nouvelle personne</button><button class="btn sec" data-pe="merge">Fusionner deux fiches</button>' : ''}</div>
      ${top}<p class="mut">Une seule liste : chaque personne peut être choisie partout (interventions, planning, outillage, équipes). Une personne devient <b>utilisateur</b> 🔑 quand on lui ouvre l'accès à l'application (compte, mot de passe, profil, droits). Les « alias » sont les noms utilisés dans les anciens fichiers (prénom dans le suivi d'entretien, nom de famille dans l'outillage). « Planifiable » = proposée comme technicien ou 2ᵉ intervenant.</p>
      <div class="formula">${P.length} fiches = ${P.filter(p => p.src === 'Suivi d\'entretien').length} du suivi d'entretien + ${P.filter(p => p.src === 'Outillage').length} de l'outillage + ${P.filter(p => p.src === 'Comptes').length} des comptes${P.filter(p => p.alias.length > 1).length ? ` · ${P.filter(p => p.alias.length > 1).length} déjà rapprochée(s)` : ''}</div>
      ${D.length ? `<div class="alert w" style="margin-top:10px"><b>${D.length} doublon${D.length > 1 ? 's' : ''} probable${D.length > 1 ? 's' : ''}</b> (même prénom ou nom, à une lettre près) : ${D.slice(0, 8).map(([x, y]) => `<span style="display:inline-flex;gap:6px;align-items:center;margin:4px 8px 0 0">${esc(x.aff)} ↔ ${esc(y.aff)}${ed ? ` <button class="btn sec s" data-pmg="${x.id}|${y.id}">Fusionner</button>` : ''}</span>`).join('')}</div>` : ''}
      <label class="row" style="gap:8px;margin-top:10px"><input type="checkbox" data-pshow ${showInact() ? 'checked' : ''} ${ed ? '' : 'disabled'} style="width:20px;height:20px"> Afficher les personnes inactives dans les listes de choix <span class="mut">(en fin de liste, en italique · décoché : elles n'apparaissent dans aucune liste)</span></label>
      <div class="filters" style="margin-top:10px"><input id="pe_q" placeholder="Rechercher (nom, alias, métier…)" value="${esc(st.q)}"><select id="pe_s"><option value="">Tous statuts</option>${STATUTS.map(s => `<option ${s === st.s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>${[['', `Tous (${P.length})`], ['u', `Utilisateurs 🔑 (${nU})`], ['p', `Sans accès (${P.length - nU})`]].map(([k, l]) => `<button class="btn ${st.acc === k ? '' : 'sec'} s" data-pacc="${k}">${l}</button>`).join('')}</div>
      <div class="scroll"><table class="otb" style="margin-top:8px"><thead><tr><th>Nom affiché</th><th>Statut</th><th>Métier · équipe</th><th>Responsable</th><th>Accès</th><th>Alias</th><th>Interv.</th><th>Outils</th><th></th></tr></thead><tbody>
      ${L.map(p => `<tr style="${active(p) ? '' : 'opacity:.5'}"><td><span class="dot" style="background:${esc(p.col)}"></span><b>${esc(p.aff)}</b>${p.plan ? ' <span class="tag s-afaire">planifiable</span>' : ''}</td>${p.fonction ? `<div class="mut">${esc(p.fonction)}</div>` : ''}</td><td>${esc(p.statut)}${p.fin ? `<div class="mut">jusqu'au ${C.fr(p.fin)}</div>` : ''}</td><td>${esc([p.metier, p.equipe].filter(Boolean).join(' · ') || '—')}</td><td>${esc(P.find(x => x.id === p.resp)?.aff || '—')}${p.respF ? `<div class="mut">fonct. : ${esc(P.find(x => x.id === p.respF)?.aff || '')}</div>` : ''}</td><td>${p.acces ? `🔑 ${esc((C.PROF ? C.PROF()[p.profil || 'tech']?.n : '') || p.profil || '')}` : '<span class="mut">—</span>'}</td><td class="mut">${esc(p.alias.filter(a => a !== p.aff).join(', ') || '—')}</td><td>${nInt(p.aff) || '—'}</td><td>${nOut(p) || '—'}</td><td style="white-space:nowrap">${ed ? `<button class="btn sec s" data-pe="edit" data-id="${p.id}">Modifier</button>${p.acces ? ` <button class="btn sec s" data-pe="rights" data-id="${p.id}" title="Droits individuels">Droits</button>` : ''}` : ''}</td></tr>`).join('')}</tbody></table></div></div>`;
  }
  function bind(rerender) {
    return {
      change: ev => { const t = ev.target; if (t.dataset && t.dataset.pshow != null && C.SET) { C.SET().showInact = t.checked; C.log('Personnes inactives dans les listes', t.checked ? 'affichées' : 'masquées'); C.toast(t.checked ? 'Les inactifs apparaissent en fin de liste, en italique' : 'Les inactifs n\'apparaissent plus dans les listes'); rerender(); return true; } if (t.id === 'pe_q') { st.q = t.value; rerender(); return true; } if (t.id === 'pe_s') { st.s = t.value; rerender(); return true; } return false; },
      click: ev => { const v2 = ev.target.closest('[data-pv],[data-pacc]'); if (v2) { if (v2.dataset.pv) st.view = v2.dataset.pv; else st.acc = v2.dataset.pacc; rerender(); return true; }
        const b = ev.target.closest('[data-pe],[data-pmg]'); if (!b) return false;
        if (b.dataset.pmg) { const [a, c] = b.dataset.pmg.split('|').map(x => P.find(p => p.id === x)); mergeForm(a, c, rerender); return true; }
        if (b.dataset.pe === 'new') { form(null, rerender); return true; }
        if (b.dataset.pe === 'edit') { form(P.find(p => p.id === b.dataset.id), rerender); return true; }
        if (b.dataset.pe === 'rights') { form(P.find(p => p.id === b.dataset.id), rerender); setTimeout(() => { const d = document.getElementById('ovbox'); if (d) d.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 80); return true; }
        if (b.dataset.pe === 'merge') { mergeForm(null, null, rerender); return true; }
        return false; }
    };
  }
  const dt = x => x ? new Date(x).toLocaleString('fr-BE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'jamais';
  async function acc(p, action) {
    const box = $('#pfaccs'); if (!box) return;
    box.innerHTML = action === 'etat' ? 'Lecture de l\'état du compte…' : 'Opération en cours…';
    try {
      if (action !== 'etat' && window.SYNC) await SYNC.flush();
      const r = await DB.compte(action, p.id); if (!$('#pfaccs')) return;
      const btn = (a, t, st) => `<button class="btn sec s" data-acc="${a}" ${st ? `style="${st}"` : ''}>${t}</button>`;
      const K = k => window.can('param.comptes.' + k);
      let h = !r.existe
        ? `<div>Pas encore de compte. Un compte sera créé pour <b>${esc(p.email)}</b> avec un mot de passe provisoire.</div><div class="row" style="margin-top:8px">${K('creer') ? btn('creer', 'Créer le compte') : ''}</div>`
        : `<div>${r.desactive ? '<span class="tag s-retard">Désactivé</span>' : '<span class="tag s-real">Actif</span>'} ${esc(r.email)} · créé le ${dt(r.cree)} · dernière connexion : ${dt(r.derniere_connexion)}${r.a_changer && !r.desactive ? ' · <i>mot de passe provisoire pas encore changé</i>' : ''}</div>
           <div class="row" style="margin-top:8px;gap:6px;flex-wrap:wrap">${r.desactive ? (K('creer') ? btn('reactiver', 'Réactiver') : '') : (K('mdp') ? btn('mdp', 'Nouveau mot de passe') : '') + (K('desact') ? btn('desactiver', 'Désactiver', 'color:var(--bad)') : '')}</div>`;
      if (r.mdp) { h = `<div class="alert" style="margin:6px 0;border:2px solid var(--pri)">Mot de passe provisoire : <b style="font-size:18px;letter-spacing:.5px;user-select:all">${esc(r.mdp)}</b><br><span class="mut">Notez-le et transmettez-le de vive voix : il ne sera plus affiché. ${esc(p.aff)} devra le changer à sa première connexion.</span></div>` + h; C.log('Compte ' + (action === 'creer' ? 'créé' : 'mot de passe réinitialisé'), p.aff); }
      else if (action !== 'etat') { C.log('Compte ' + (action === 'desactiver' ? 'désactivé' : 'réactivé'), p.aff); C.toast(action === 'desactiver' ? 'Compte désactivé' : 'Compte réactivé'); }
      $('#pfaccs').innerHTML = h;
    } catch (e) { if ($('#pfaccs')) $('#pfaccs').innerHTML = `<div class="alert bad">${esc(e.message || e)}</div>${action === 'etat' ? '' : '<button class="btn sec s" data-acc="etat">Réessayer</button>'}`; }
  }
  /* responsable : toutes les personnes actives sauf elle-même et ses subordonnés */
  function respOpts(p, cur) { const no = p && window.ORG ? new Set([p.id, ...ORG.subs(p.id)]) : new Set(p ? [p.id] : []);
    return `<option value="">—</option>${P.filter(x => !no.has(x.id) && (active(x) || showInact() || x.id === cur)).sort(cmp).map(x => `<option value="${x.id}" ${x.id === cur ? 'selected' : ''} ${active(x) ? '' : ital}>${esc(x.aff)}${x.fonction ? ' · ' + esc(x.fonction) : ''}${active(x) ? '' : ' (inactif)'}</option>`).join('')}`; }
  /* où la personne apparaît (empêche une suppression qui viderait l'historique) */
  function usage(p) { const n = p.aff, out = [];
    const I = C.INT().filter(i => i.t1 === n || i.t2 === n || (i.sessions || []).some(s => (s.qui || []).includes(n))).length; if (I) out.push(`${I} intervention(s)`);
    const R = window.RND ? RND._hist().filter(h => h.par === n).length : 0; if (R) out.push(`${R} ronde(s)`);
    const O = nOut(p); if (O) out.push(`${O} outil(s) affecté(s)`);
    const S = P.filter(x => x.resp === p.id || x.respF === p.id).length; if (S) out.push(`l'organigramme (responsable de ${S} personne(s))`);
    const T = window.TEAMS ? TEAMS.all().filter(t => t.resp === p.id || t.adj === p.id).length : 0; if (T) out.push(`${T} équipe(s) comme responsable ou adjoint`);
    return out; }
  /* ouvre / coupe l'accès : compte créé, réactivé ou désactivé (administrateur) */
  async function access(p, wasAcc, wasActif) {
    const want = !!p.acces && p.actif !== false, had = wasAcc && wasActif;
    if (want === had && !(want && !wasAcc)) { C.toast('Enregistré'); return; }
    if (!(window.can(want ? 'param.comptes.creer' : 'param.comptes.desact') && (p.profil !== 'admin' || (C.isAdmin && C.isAdmin())) && window.DB?.compte)) { C.toast(want ? 'Enregistré. Une personne ayant le droit « Comptes de connexion » doit encore créer son compte.' : 'Enregistré'); return; }
    try { if (window.SYNC) { await SYNC.idle(); await SYNC.run(); await SYNC.idle(); }
      const e = await DB.compte('etat', p.id); let r = null;
      if (want) r = !e.existe ? await DB.compte('creer', p.id) : e.desactive ? await DB.compte('reactiver', p.id) : null;
      else if (e.existe && !e.desactive) r = await DB.compte('desactiver', p.id);
      if (r && r.mdp) { C.log('Compte créé', p.aff); $('#modal').innerHTML = `<div class="modal"><div class="sheet" role="dialog" aria-modal="true" style="max-width:480px"><h2>Accès ouvert pour ${esc(p.aff)}</h2><p>Identifiant : <b>${esc(p.email)}</b></p><div class="alert" style="border:2px solid var(--pri)">Mot de passe provisoire : <b style="font-size:20px;user-select:all">${esc(r.mdp)}</b><br><span class="mut">Notez-le et transmettez-le de vive voix : il ne sera plus affiché. ${esc(p.aff)} devra le changer à sa première connexion.</span></div><div class="row" style="margin-top:12px"><span class="sp"></span><button class="btn" onclick="document.getElementById('modal').innerHTML=''">J'ai noté</button></div></div></div>`; }
      else C.toast(want ? (r ? 'Accès réactivé (même mot de passe qu\'avant)' : 'Enregistré') : (r ? 'Accès coupé : le compte est désactivé (historique conservé)' : 'Enregistré'));
    } catch (er) { C.toast('Enregistré, mais le compte n\'a pas pu être mis à jour : ' + (er.message || er)); } }
  function form(p, rerender) {
    const wasAcc = !!p?.acces, wasActif = p ? p.actif !== false : true;
    const isNew = !p, v = p || { acces: false, resp: '', respF: '', fonction: '', aff: '', prenom: '', nom: '', statut: 'Technicien', metier: 'HVAC', equipe: 'Régie HVAC', langue: 'FR', col: PAL[P.length % PAL.length], plan: true, actif: true, fin: null, alias: [], user: null };
    const f = (k, l, inp, full) => `<div class="field" ${full ? 'style="grid-column:1/-1"' : ''}><label for="pf_${k}">${l}</label>${inp}</div>`;
    const inp = (k, t = 'text') => `<input id="pf_${k}" type="${t}" value="${esc(v[k] ?? '')}">`;
    $('#modal').innerHTML = `<div class="modal"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="pft" style="max-width:720px"><h2 id="pft">${isNew ? 'Nouvelle personne' : 'Modifier ' + esc(p.aff)}</h2>
      <div class="f2">${f('aff', 'Nom affiché (planning, interventions) *', inp('aff'), true)}${f('prenom', 'Prénom', inp('prenom'))}${f('nom', 'Nom de famille', inp('nom'))}
      ${f('statut', 'Statut', `<select id="pf_statut">${STATUTS.map(s => `<option ${s === v.statut ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>`)}${f('langue', 'Langue', `<select id="pf_langue">${['FR', 'NL'].map(s => `<option ${s === v.langue ? 'selected' : ''}>${s}</option>`).join('')}</select>`)}
      ${f('fonction', 'Fonction (organigramme)', inp('fonction'))}${f('metier', 'Métier', inp('metier'))}${window.TEAMS ? '' : f('equipe', 'Équipe', inp('equipe'))}${f('col', 'Couleur du planning', `<input id="pf_col" type="color" value="${esc(v.col)}" style="min-height:44px;width:100%">`)}${f('fin', 'Fin de contrat / de stage', `<div class="row" style="gap:6px"><input id="pf_fin" type="date" value="${esc(v.fin || '')}" style="flex:1"><button type="button" class="btn sec s" data-clrfin title="Effacer la date de fin">✕ Effacer</button></div>`)}
      ${f('resp', 'Responsable (N+1)', `<select id="pf_resp">${respOpts(p, v.resp)}</select>`)}${f('respF', 'Responsable fonctionnel', `<select id="pf_respF">${respOpts(p, v.respF)}</select>`)}
      ${window.TEAMS ? TEAMS.personBlock(isNew ? null : p) : ''}
      ${window.CNG && !isNew ? CNG.personBlock(p) : ''}
      ${f('alias', 'Alias (noms dans les anciens fichiers, séparés par des virgules)', `<input id="pf_alias" value="${esc(v.alias.join(', '))}">`, true)}
      <div style="grid-column:1/-1;border:1px solid var(--line);border-radius:12px;padding:10px 12px"><label class="row" style="min-height:44px;gap:10px"><input type="checkbox" id="pf_acces" ${v.acces ? 'checked' : ''} style="width:22px;height:22px"> <b>Accès à l'application (utilisateur 🔑)</b></label>
        <p class="mut" style="margin:0">Décoché : personne « passive », utilisable partout mais sans compte. Coché : compte de connexion, mot de passe provisoire, profil et droits.</p>
        <div id="pfaccbox" class="f2" style="margin-top:8px;${v.acces ? '' : 'display:none'}">
        ${f('email', 'Adresse e-mail (identifiant de connexion) *', `<input id="pf_email" type="email" value="${esc(v.email || '')}" placeholder="prenom.nom@…">`)}
        ${f('ident', 'Identifiant de connexion (alias, facultatif)', `<input id="pf_ident" value="${esc(v.ident || '')}" placeholder="ex. mizmar" autocapitalize="none" spellcheck="false" autocomplete="off">`)}
        ${f('profil', 'Profil d\'accès', `<select id="pf_profil">${Object.entries(C.PROF ? C.PROF() : {}).filter(([k2, x]) => !(x.d && x.d.masque) || k2 === v.profil).map(([k2, x]) => `<option value="${k2}" ${k2 === (v.profil || 'tech') ? 'selected' : ''}>${esc(x.n)}</option>`).join('')}</select>`)}
        ${!isNew && v.email && window.can('param.comptes') && (v.profil !== 'admin' || (C.isAdmin && C.isAdmin())) && window.DB?.compte ? `<div id="pfacc" style="grid-column:1/-1;border:1px solid var(--line);border-radius:10px;padding:10px 12px"><b>Compte de connexion</b><div id="pfaccs" class="mut" style="margin-top:4px">Lecture de l'état du compte…</div></div>` : ''}
        <div id="ovbox" style="grid-column:1/-1">${!isNew && C.overBlock ? C.overBlock(p.id) : ''}</div></div></div>
      <div><label class="row" style="min-height:44px"><input type="checkbox" id="pf_plan" ${v.plan ? 'checked' : ''} style="width:20px;height:20px"> Planifiable</label><label class="row" style="min-height:44px"><input type="checkbox" id="pf_actif" ${v.actif ? 'checked' : ''} style="width:20px;height:20px"> Active</label></div></div>
      ${!isNew ? `<p class="mut">${nInt(p.aff)} intervention(s) · ${nOut(p)} outil(s) affecté(s). Changer le nom affiché met à jour toutes ses interventions.</p>` : ''}<div id="pfw"></div>
      <div class="row" style="margin-top:14px"><button class="btn sec" data-x>Annuler</button>${!isNew && window.can('param.pers.s') ? '<button class="btn sec" data-del style="color:var(--bad)">Supprimer</button>' : ''}<span class="sp"></span><button class="btn" data-y>Enregistrer</button></div></div></div>`;
    if ($('#pfaccs')) acc(p, 'etat');
    $('#pf_acces').onchange = ev => { $('#pfaccbox').style.display = ev.target.checked ? '' : 'none'; };
    $('#modal').onclick = ev => { const b = ev.target.closest('button'); if (!b) return;
      if ('x' in b.dataset) { $('#modal').innerHTML = ''; return; }
      if ('clrfin' in b.dataset) { $('#pf_fin').value = ''; if (!$('#pf_actif').checked) $('#pf_actif').checked = true; C.toast('Date de fin effacée : la personne sera de nouveau active après « Enregistrer »'); return; }
      if ('acc' in b.dataset) { const a = b.dataset.acc;
        if (a === 'desactiver' && !confirm(`Désactiver le compte de ${p.aff} ? Il ne pourra plus se connecter (son historique est conservé).`)) return;
        if (a === 'mdp' && !confirm(`Générer un nouveau mot de passe provisoire pour ${p.aff} ? L'ancien ne fonctionnera plus.`)) return;
        acc(p, a); return; }
      if ('del' in b.dataset) { const U = usage(p);
        if (U.length) { $('#pfw').innerHTML = `<div class="alert w"><b>Suppression impossible</b> : ${esc(p.aff)} apparaît dans ${U.map(esc).join(', ')}. La supprimer effacerait son nom de cet historique.<br>Décochez plutôt « Active » (et indiquez une date de fin) : elle disparaît des listes de choix et perd son accès, mais son nom reste dans l'historique.</div>`; $('#pf_actif').checked = false; $('#pf_actif').closest('label').style.outline = '2px solid var(--pri)'; return; }
        if (!confirm(`Supprimer définitivement la fiche de ${p.aff} ?`)) return;
        P.splice(P.indexOf(p), 1); C.log('Personne supprimée', p.aff); sync(); $('#modal').innerHTML = ''; rerender(); return; }
      if ('y' in b.dataset) { const g = k => $('#pf_' + k).value.trim(); const aff = g('aff');
        if (!aff) { $('#pfw').innerHTML = '<div class="alert bad">Le nom affiché est obligatoire.</div>'; return; }
        if (P.some(x => x !== p && x.aff === aff)) { $('#pfw').innerHTML = '<div class="alert bad">Ce nom affiché existe déjà : utilisez « Fusionner » si c\'est la même personne.</div>'; return; }
        const acces = $('#pf_acces').checked, resp = $('#pf_resp').value, respF = $('#pf_respF').value;
        if (!isNew && window.ORG && (ORG.wouldCycle(p.id, resp) || ORG.wouldCycle(p.id, respF))) { $('#pfw').innerHTML = '<div class="alert bad">Boucle impossible : ce responsable est déjà sous la responsabilité de cette personne.</div>'; return; }
        if (acces && !g('email')) { $('#pfw').innerHTML = '<div class="alert bad">Un utilisateur doit avoir une adresse e-mail (son identifiant de connexion).</div>'; return; }
        const em = g('email').toLowerCase(); if (em && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { $('#pfw').innerHTML = '<div class="alert bad">Adresse e-mail invalide.</div>'; return; } if (em && P.some(x => x !== p && (x.email || '').toLowerCase() === em)) { $('#pfw').innerHTML = '<div class="alert bad">Cette adresse est déjà utilisée par une autre fiche.</div>'; return; }
        const idt = g('ident').toLowerCase(); if (idt && !/^[a-z0-9][a-z0-9._-]{1,39}$/.test(idt)) { $('#pfw').innerHTML = '<div class="alert bad">Identifiant : 2 à 40 caractères, lettres minuscules sans accent, chiffres, point, tiret ou soulignement, sans @ ni espace.</div>'; return; } if (idt && P.some(x => x !== p && (x.ident || '').toLowerCase() === idt)) { $('#pfw').innerHTML = '<div class="alert bad">Cet identifiant est déjà utilisé par une autre fiche.</div>'; return; }
        const o = { acces, resp, respF, fonction: g('fonction'), email: em || null, ident: idt || '', profil: g('profil') || 'tech', prenom: g('prenom'), nom: g('nom'), statut: g('statut'), langue: g('langue'), metier: g('metier'), equipe: window.TEAMS ? (v.equipe || '') : g('equipe'), col: g('col'), fin: g('fin') || null, alias: g('alias').split(',').map(s => s.trim()).filter(Boolean), plan: $('#pf_plan').checked, actif: $('#pf_actif').checked };
        if (isNew) { const x = { id: nid(), aff, src: 'Saisie', ...o }; if (!x.alias.includes(aff)) x.alias.push(aff); P.push(x); C.log('Personne créée', aff); }
        else { Object.assign(p, o); rename(p, aff); if (!p.alias.includes(p.aff)) p.alias.push(p.aff); C.log('Personne modifiée', p.aff); }
        const tgt = isNew ? P[P.length - 1] : p; if (window.TEAMS) { const tx = TEAMS.savePerson(tgt.id); if (tx != null) tgt.equipe = tx; } if (window.CNG && !isNew) CNG.savePerson(tgt.id); const U = C.USERS(); let u = U.find(x => x.id === tgt.id); if (u) { u.role = tgt.profil; u.nom = tgt.aff; u.email = tgt.email; } else if (tgt.email) U.push({ id: tgt.id, nom: tgt.aff, role: tgt.profil, equipe: tgt.equipe || '', metier: tgt.metier || '', actif: tgt.actif, fin: tgt.fin, email: tgt.email, lie: false, over: {} });
        if (u) { u.actif = tgt.actif; u.fin = tgt.fin; } else if (tgt.acces && !U.find(x => x.id === tgt.id)) U.push({ id: tgt.id, nom: tgt.aff, role: tgt.profil, equipe: tgt.equipe || '', metier: tgt.metier || '', actif: tgt.actif, fin: tgt.fin, email: tgt.email, lie: false, over: {} });
        sync(); $('#modal').innerHTML = ''; rerender(); access(tgt, wasAcc, wasActif); }
    };
  }
  function mergeForm(a, b, rerender) {
    const opt = (id, v) => `<select id="${id}"><option value=""></option>${P.map(p => `<option value="${p.id}" ${p === v ? 'selected' : ''}>${esc(p.aff)}${p.nom && p.nom !== p.aff ? ' · ' + esc(p.nom) : ''} (${esc(p.src)})</option>`).join('')}</select>`;
    if (a && b && a.src === 'Outillage' && b.src !== 'Outillage') [a, b] = [b, a];
    $('#modal').innerHTML = `<div class="modal"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="pmt"><h2 id="pmt">Fusionner deux fiches</h2><p class="mut">La fiche B disparaît : ses alias, ses interventions et ses outils passent sur la fiche A ; les champs vides de A sont complétés par B.</p>
      <div class="f2"><div class="field"><label for="pm_a">Fiche conservée (A)</label>${opt('pm_a', a)}</div><div class="field"><label for="pm_b">Fiche fusionnée (B)</label>${opt('pm_b', b)}</div></div>
      <div id="pmw"></div><div class="row" style="margin-top:14px"><button class="btn sec" data-x>Annuler</button><span class="sp"></span><button class="btn" data-y>Fusionner</button></div></div></div>`;
    $('#modal').onclick = ev => { const bt = ev.target.closest('button'); if (!bt) return;
      if ('x' in bt.dataset) { $('#modal').innerHTML = ''; return; }
      if ('y' in bt.dataset) { const A = P.find(p => p.id === $('#pm_a').value), B = P.find(p => p.id === $('#pm_b').value);
        if (!A || !B || A === B) { $('#pmw').innerHTML = '<div class="alert bad">Choisissez deux fiches différentes.</div>'; return; }
        C.INT().forEach(i => { if (i.t1 === B.aff) i.t1 = A.aff; if (i.t2 === B.aff) i.t2 = A.aff; });
        ['prenom', 'nom', 'metier', 'equipe', 'user', 'fin'].forEach(k => { if (!A[k] && B[k]) A[k] = B[k]; });
        A.alias = [...new Set([...A.alias, ...B.alias, B.aff])]; A.plan = A.plan || B.plan;
        P.splice(P.indexOf(B), 1); C.log('Fiches fusionnées', `${B.aff} → ${A.aff}`); sync(); $('#modal').innerHTML = ''; C.toast(`${B.aff} fusionné dans ${A.aff}`); rerender(); }
    };
  }
  /* libellé à afficher dans l'outillage : « Vandeneynde (Peter) » quand la fiche est rapprochée */
  const label = n => { const p = byAlias(n); return p && p.aff !== n ? `${n} (${p.aff})` : n; };
  let lastRer = null;
  const openForm = id => { const p = P.find(x => x.id === id); if (p) form(p, lastRer || (() => C.refresh && C.refresh())); };
  return { techOpts, techPairs, nameOpt, showInact, isActiveName, sortNames, cmp, openForm, setRerender: f => lastRer = f, _dump: () => P, init, techs, render, bind, label, sync, color: n => byAlias(n)?.col || '#ccc', all: () => P };
})();
