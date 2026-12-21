/* Mini GMAO · Demandes clients (B3.62)
   Un client dépose une demande (objet, description, lieu, photos, urgence) et la suit pas à pas.
   La régie la prend en charge, crée l'intervention, répond, la marque résolue avec un rapport en résumé, ou la refuse.
   Statuts : envoyee → prise → planifiee → encours → resolue → cloturee (ou refusee).
   Sécurité dans la base (script 34) : un client ne lit que SES demandes ; il ne peut que commenter et donner son avis. */
window.DEM = (() => {
  let C = {};
  const D = { L: null, ready: false, loading: null, err: null, at: 0 };
  const st = { tab: null, q: '', open: null, notes: {} };
  const init = c => { C = c || {}; };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = s => document.querySelector(s);
  const toast = t => C.toast && C.toast(t);
  const me = () => (C.me && C.me()) || {};
  const can = k => { try { return !!(C.isAdmin && C.isAdmin()) || !!window.can(k); } catch (e) { return false; } };
  const canMes = () => can('dem.mes'), canCre = () => can('dem.mes.cre'), canTr = () => can('dem.trait');
  const ST = { envoyee: ['Envoyée', 's-afaire'], prise: ['Prise en charge', 's-att'], planifiee: ['Intervention planifiée', 's-att'], encours: ['En cours', 's-att'], resolue: ['Résolue — à confirmer', 's-real'], cloturee: ['Clôturée', 's-plan'], refusee: ['Refusée', 's-retard'] };
  const URG = ['Normale', 'Urgente', 'Danger / sécurité'], PRIO = { 'Normale': 'Normale', 'Urgente': 'Urgente', 'Danger / sécurité': 'Urgente' };
  const STEPS = ['envoyee', 'prise', 'planifiee', 'encours', 'resolue', 'cloturee'];
  const tag = s => `<span class="tag ${(ST[s] || ['', ''])[1]}">${esc((ST[s] || [s])[0])}</span>`;
  const utag = u => u && u !== 'Normale' ? `<span class="tag ${u === 'Urgente' ? 's-att' : 's-retard'}">${u === 'Urgente' ? '⚡' : '⚠️'} ${esc(u)}</span>` : '';
  const frDT = iso => { try { return new Date(iso).toLocaleString('fr-BE', { dateStyle: 'short', timeStyle: 'short' }); } catch (e) { return iso || ''; } };
  const ago = iso => { const m = Math.round((Date.now() - new Date(iso).getTime()) / 6e4); return m < 60 ? `il y a ${Math.max(1, m)} min` : m < 1440 ? `il y a ${Math.round(m / 60)} h` : `il y a ${Math.round(m / 1440)} j`; };
  const geo = () => { try { return C.geo() || { LIEUX: [], TECH: [] }; } catch (e) { return { LIEUX: [], TECH: [] }; } };
  const lieuTxt = d => d.lieu_id ? (C.locPath ? C.locPath(d.lieu_id) : '') || d.lieu_txt || '' : d.lieu_txt || '';
  const techTxt = d => { const t = geo().TECH.find(x => x.id === d.technique_id); return t ? t.nom : ''; };
  const INT = () => { try { return C.INT() || []; } catch (e) { return []; } };
  const intOf = d => d.intervention_id ? INT().find(i => i.id === d.intervention_id) : null;
  const isMine = d => d.demandeur_id === me().id;
  const clientView = d => !canTr() || (isMine(d) && st.tab === 'mes');
  const jr = (d, o) => [...(d.journal || []), { at: new Date().toISOString(), par: me().nom || '', ...o }];
  const notifyClient = (d, titre, texte) => { try { if (window.NTF && d.demandeur_id && d.demandeur_id !== me().id) { NTF.send(d.demandeur_id, { type: 'Demande', titre, texte: texte || d.objet, lien: 'dem:' + d.id }); C.changed && C.changed(); } } catch (e) { /* notification facultative */ } };
  const modal = h => { $('#modal').innerHTML = `<div class="modal"><div class="sheet" role="dialog" aria-modal="true" style="max-width:720px">${h}</div></div>`; };
  const close = () => { $('#modal').innerHTML = ''; };

  /* ---------- chargement ---------- */
  async function load(force) {
    if (!(canMes() || canTr())) return [];
    if (D.loading) return D.loading;
    if (!force && D.L && Date.now() - D.at < 15000) return D.L;
    D.loading = (async () => {
      try { const L = await DB.dem.list(); D.ready = L !== null; D.L = L || []; D.err = null; D.at = Date.now(); if (canTr()) await autoSteps(); }
      catch (e) { D.err = DB.isNet && DB.isNet(e) ? 'Hors réseau : les demandes ne sont pas disponibles.' : (e.message || String(e)); if (!D.L) D.L = []; }
      finally { D.loading = null; }
      try { C.navRefresh && C.navRefresh(); } catch (e) { /* menu */ }
      return D.L;
    })();
    return D.loading;
  }
  /* étapes automatiques (faites par la régie) : intervention démarrée → En cours ; Résolue sans réponse depuis 7 jours → Clôturée */
  async function autoSteps() {
    if (!can('dem.trait.prise')) return;
    for (const d of D.L) {
      try {
        const i = intOf(d);
        if (d.statut === 'planifiee' && i && ((i.sessions || []).length || (C.isClosed && C.isClosed(i)) || i.real)) {
          const n = await DB.dem.update(d.id, { statut: 'encours', journal: jr(d, { type: 'etape', statut: 'encours', txt: 'Intervention commencée' }) }); Object.assign(d, n); notifyClient(d, `Votre demande ${d.ref} est en cours`, 'Un technicien a commencé l\'intervention.');
        }
        if (d.statut === 'resolue') { const e = [...(d.journal || [])].sort((a, b) => new Date(b.at) - new Date(a.at)).find(x => x.statut === 'resolue'); if (e && Date.now() - new Date(e.at).getTime() > 7 * 864e5) { const n = await DB.dem.update(d.id, { statut: 'cloturee', journal: jr(d, { type: 'etape', statut: 'cloturee', txt: 'Clôturée d\'office : pas de réponse du demandeur pendant 7 jours' }) }); Object.assign(d, n); } }
      } catch (e) { /* on réessaiera au prochain chargement */ }
    }
  }
  const badge = () => { if (!D.L) return 0; if (canTr()) return D.L.filter(d => d.statut === 'envoyee').length; return D.L.filter(d => isMine(d) && d.statut === 'resolue').length; };

  /* ---------- liste ---------- */
  const TABS = () => [...(canTr() ? [['trait', 'À traiter', d => d.statut === 'envoyee' || (d.statut === 'prise' && d.avis === 'non_resolu')], ['cours', 'En cours', d => ['prise', 'planifiee', 'encours'].includes(d.statut)], ['conf', 'À confirmer', d => d.statut === 'resolue'], ['fini', 'Terminées', d => ['cloturee', 'refusee'].includes(d.statut)], ['tout', 'Toutes', () => true]] : []), ...(canMes() ? [['mes', 'Mes demandes', isMine]] : [])];
  async function render(p) {
    const M = $('#main');
    if (!(canMes() || canTr())) { M.innerHTML = '<h1>Demandes</h1><div class="alert w">Votre profil n\'a pas accès aux demandes (Profils et droits › Demandes clients).</div>'; return; }
    if (!D.L) M.innerHTML = '<h1>Demandes</h1><p class="mut">Chargement…</p>';
    await load(!!p);
    if (p) return detail(p);
    draw();
  }
  function draw() {
    const M = $('#main'); if (!M) return; st.open = null;
    if (!D.ready && !D.err) { M.innerHTML = '<h1>Demandes</h1><div class="alert w">Le module Demandes démarre après le script SQL <b>34_demandes_clients.sql</b>.</div>'; return; }
    const T = TABS(); if (!T.some(t => t[0] === st.tab)) st.tab = (T.find(t => t[0] === 'trait' && D.L.some(t[2])) || T[0])[0];
    const cur = T.find(t => t[0] === st.tab), q = st.q.toLowerCase();
    const L = D.L.filter(cur[2]).filter(d => !q || [d.ref, d.objet, d.description, d.demandeur_nom, lieuTxt(d)].join(' ').toLowerCase().includes(q))
      .sort((a, b) => (st.tab === 'trait' ? (URG.indexOf(b.urgence) - URG.indexOf(a.urgence)) : 0) || String(b.cree).localeCompare(String(a.cree)));
    M.innerHTML = `<div class="row" style="gap:8px;flex-wrap:wrap"><h1 style="flex:1">Demandes</h1>${canCre() ? '<button class="btn" data-dm="new">+ Nouvelle demande</button>' : ''}</div>
      ${D.err ? `<div class="alert w">${esc(D.err)}</div>` : ''}
      ${T.length > 1 ? `<div class="tabs">${T.map(([k, l, f]) => { const n = D.L.filter(f).length; return `<button data-dmt="${k}" class="${k === st.tab ? 'on' : ''}">${esc(l)}${n && k !== 'tout' ? ` (${n})` : ''}</button>`; }).join('')}</div>` : ''}
      ${canTr() && D.L.length > 8 ? `<input id="dm_q" type="search" placeholder="Rechercher (n°, objet, lieu, demandeur…)" value="${esc(st.q)}" style="width:100%;max-width:420px;min-height:44px;margin:6px 0">` : ''}
      ${L.length ? `<div class="dm-list">${L.map(d => card(d)).join('')}</div>` : `<div class="card"><p class="mut">${st.tab === 'mes' ? 'Vous n\'avez pas encore de demande.' + (canCre() ? ' Utilisez « + Nouvelle demande ».' : '') : 'Aucune demande ici.'}</p></div>`}`;
  }
  function card(d) {
    const i = canTr() ? intOf(d) : null, done = i && ((C.isClosed && C.isClosed(i)) || i.real) && ['planifiee', 'encours'].includes(d.statut);
    return `<button class="card dm-card" data-dmo="${esc(d.id)}" style="display:block;width:100%;text-align:left;cursor:pointer;margin:8px 0;padding:12px;border:1px solid var(--line)">
      <div class="row" style="gap:6px;flex-wrap:wrap;align-items:center"><b>${esc(d.ref || '…')}</b>${tag(d.statut)}${utag(d.urgence)}${done ? '<span class="tag s-real">Intervention terminée : rapport à envoyer</span>' : ''}<span class="sp"></span><span class="mut" style="font-size:13px">${esc(ago(d.cree))}</span></div>
      <div style="font-weight:600;margin-top:4px">${esc(d.objet)}</div>
      <div class="mut" style="font-size:13px;margin-top:2px">${esc([lieuTxt(d), canTr() && !isMine(d) ? d.demandeur_nom : ''].filter(Boolean).join(' · '))}</div></button>`;
  }

  /* ---------- détail ---------- */
  async function detail(id) {
    const d = D.L.find(x => x.id === id), M = $('#main'); st.open = id;
    if (!d) { M.innerHTML = `<h1>Demandes</h1><div class="alert w">Demande introuvable (supprimée, ou pas accessible avec votre profil).</div><button class="btn sec" data-dm="back">← Retour</button>`; return; }
    const cv = clientView(d), i = canTr() ? intOf(d) : null, open = !['cloturee', 'refusee'].includes(d.statut);
    const k = STEPS.indexOf(d.statut);
    const steps = d.statut === 'refusee' ? `<div class="alert bad">Demande refusée.</div>` : `<div class="dm-steps" style="display:flex;gap:4px;margin:10px 0;flex-wrap:wrap">${STEPS.map((s, j) => `<span class="tag ${j < k ? 's-real' : j === k ? (ST[s] || [])[1] : ''}" style="${j > k ? 'opacity:.45' : ''}">${j < k ? '✓ ' : ''}${esc(ST[s][0].replace(' — à confirmer', ''))}</span>`).join('')}</div>`;
    const who = e => cv && !e.client ? 'Régie technique' : e.par || '';
    const J = [...(d.journal || [])].sort((a, b) => new Date(a.at) - new Date(b.at));
    const photos = L => L && L.length ? `<div class="dm-ph" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">${L.map(p => `<a data-fpath="${esc(p)}" target="_blank" rel="noopener"><img data-fpath="${esc(p)}" alt="Photo" style="width:96px;height:96px;object-fit:cover;border-radius:8px;border:1px solid var(--line);background:var(--bg)"></a>`).join('')}</div>` : '';
    const act = [];
    if (!cv && canTr() && open) {
      if (d.statut === 'envoyee' && can('dem.trait.prise')) act.push('<button class="btn" data-dm="prise">✋ Prendre en charge</button>');
      if (!d.intervention_id && can('dem.trait.int') && ['envoyee', 'prise'].includes(d.statut)) act.push('<button class="btn" data-dm="int">🛠 Créer l\'intervention</button>');
      if (d.intervention_id && i) act.push('<button class="btn sec" data-dm="goint">Ouvrir l\'intervention</button>');
      if (['prise', 'planifiee', 'encours'].includes(d.statut) && can('dem.trait.prise')) act.push('<button class="btn" data-dm="resolve">✅ Marquer résolue</button>');
      if (d.statut === 'resolue' && can('dem.trait.prise')) act.push('<button class="btn sec" data-dm="close">Clôturer</button>');
      if (can('dem.trait.com')) act.push('<button class="btn sec" data-dm="com">💬 Répondre au demandeur</button>');
      if (['envoyee', 'prise'].includes(d.statut) && can('dem.trait.ref')) act.push('<button class="btn sec" data-dm="refuse">Refuser</button>');
    }
    if (cv && isMine(d) && open) {
      if (d.statut === 'resolue') act.push('<button class="btn" data-dm="ok">✅ Problème résolu</button><button class="btn sec" data-dm="ko">❌ Pas résolu</button>');
      act.push('<button class="btn sec" data-dm="ccom">💬 Ajouter un commentaire / une photo</button>');
    }
    const done = i && ((C.isClosed && C.isClosed(i)) || i.real) && ['planifiee', 'encours'].includes(d.statut);
    M.innerHTML = `<div class="row" style="gap:8px;flex-wrap:wrap;align-items:center"><button class="btn sec" data-dm="back">← Demandes</button><h1 style="flex:1;margin:0">${esc(d.ref || 'Demande')}</h1>${tag(d.statut)}${utag(d.urgence)}</div>
      ${steps}
      ${done ? `<div class="alert ok">L'intervention ${esc(i.ref || '')} est terminée : envoyez le rapport au demandeur avec « Marquer résolue ».</div>` : ''}
      ${d.statut === 'resolue' && cv ? '<div class="alert ok"><b>La régie a marqué votre demande comme résolue.</b> Confirmez si le problème est réglé. Sans réponse, elle sera clôturée d\'office après 7 jours.</div>' : ''}
      ${act.length ? `<div class="row" style="gap:8px;flex-wrap:wrap;margin:8px 0">${act.join('')}</div>` : ''}
      <div class="card"><h2 style="margin-top:0">${esc(d.objet)}</h2>
        <table class="kv"><tbody>
          <tr><th>Envoyée le</th><td>${esc(frDT(d.cree))}</td></tr>
          ${!cv || !isMine(d) ? `<tr><th>Demandeur</th><td>${esc(d.demandeur_nom || '')}</td></tr>` : ''}
          <tr><th>Lieu</th><td>${esc(lieuTxt(d) || '—')}</td></tr>
          ${techTxt(d) ? `<tr><th>Domaine</th><td>${esc(techTxt(d))}</td></tr>` : ''}
          ${d.tel ? `<tr><th>Téléphone</th><td><a href="tel:${esc(d.tel)}">${esc(d.tel)}</a></td></tr>` : ''}
          ${!cv && d.prise_par ? `<tr><th>Pris en charge par</th><td>${esc(d.prise_par)}</td></tr>` : ''}
          ${!cv && d.intervention_id ? `<tr><th>Intervention</th><td>${i ? esc(i.ref || '') + ' · ' + esc((i.etat || [])[0] || (i.real ? 'Réalisée' : 'Planifiée')) : 'liée (pas encore synchronisée)'}</td></tr>` : ''}
        </tbody></table>
        <p style="white-space:pre-wrap;margin-top:10px">${esc(d.description || '')}</p>${photos((J[0] && J[0].photos) || []).length ? '' : ''}${photos(d.photos.filter(p => !J.some(e => (e.photos || []).includes(p))))}</div>
      ${d.rapport ? `<div class="card"><h2 style="margin-top:0">Rapport</h2><p class="mut">${esc(frDT(d.rapport.date || ''))}</p><p style="white-space:pre-wrap">${esc(d.rapport.resume || '')}</p>${photos(d.rapport.photos || [])}</div>` : ''}
      <div class="card"><h2 style="margin-top:0">Suivi</h2>${J.map(e => `<div class="dm-ev" style="border-left:3px solid ${e.type === 'com' ? 'var(--pri)' : 'var(--line)'};padding:4px 0 8px 10px;margin:6px 0">
        <div class="mut" style="font-size:13px">${esc(frDT(e.at))} · ${esc(who(e))}${e.statut ? ' · ' + esc((ST[e.statut] || [e.statut])[0]) : ''}</div>
        <div style="white-space:pre-wrap">${e.type === 'com' ? '💬 ' : ''}${esc(e.txt || '')}</div>${photos(e.photos)}</div>`).join('') || '<p class="mut">—</p>'}</div>
      ${!cv && can('dem.trait.interne') ? `<div class="card"><div class="row" style="gap:8px;align-items:center"><h2 style="margin:0;flex:1">Notes internes</h2><button class="btn sec" data-dm="note">📝 Ajouter</button></div><p class="mut" style="margin:4px 0">Invisibles pour le demandeur.</p><div id="dm_notes"><p class="mut">Chargement…</p></div></div>` : ''}`;
    if (!cv && can('dem.trait.interne')) { try { const N = await DB.dem.notes(d.id); const box = $('#dm_notes'); if (box) box.innerHTML = N.length ? N.map(n => `<div style="border-left:3px solid #b26a00;padding:4px 0 6px 10px;margin:6px 0"><div class="mut" style="font-size:13px">${esc(frDT(n.cree))} · ${esc(n.par || '')}</div><div style="white-space:pre-wrap">${esc(n.texte)}</div></div>`).join('') : '<p class="mut">Aucune note.</p>'; } catch (e) { const box = $('#dm_notes'); if (box) box.innerHTML = `<p class="mut">${esc(e.message)}</p>`; } }
  }

  /* ---------- photos : compression puis envoi dans dem/<id>/ ---------- */
  async function prepPhotos(id, files, pre) {
    const out = [];
    for (const f of [...files].slice(0, 5)) {
      let blob = f; try { if (typeof window.compress === 'function') { const c = await window.compress(f); if (c && c.blob) blob = c.blob; } } catch (e) { /* on envoie l'original */ }
      out.push({ path: `dem/${id}/${pre}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}.jpg`, blob });
    }
    return out;
  }
  async function sendPhotos(id, files, pre) { const B = await prepPhotos(id, files, pre); for (const x of B) await DB.queueUpload(x.path, x.blob); return B.map(x => x.path); }
  const phInput = (id, n) => `<div class="field"><label for="${id}">Photos (${n} maximum, facultatif)</label><input id="${id}" type="file" accept="image/*" multiple style="min-height:44px"><div id="${id}_pv" style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px"></div></div>`;
  const preview = id => { const inp = $('#' + id), pv = $('#' + id + '_pv'); if (!inp || !pv) return; inp.onchange = () => { pv.innerHTML = ''; [...inp.files].slice(0, 5).forEach(f => { const u = URL.createObjectURL(f); pv.insertAdjacentHTML('beforeend', `<img src="${u}" alt="" style="width:72px;height:72px;object-fit:cover;border-radius:8px">`); }); if (inp.files.length > 5) toast('5 photos maximum : les suivantes sont ignorées'); }; };

  /* ---------- nouvelle demande ---------- */
  function newForm() {
    if (!canCre()) return toast('Votre profil ne permet pas de déposer une demande');
    const G = geo(), sites = G.LIEUX.filter(n => n.type === 'site'), techs = G.TECH.filter(t => t.type === 'tech'), tel = (C.SET && C.SET().dangerTel) || '';
    const kids = (pid, ty) => G.LIEUX.filter(n => n.parent === pid && (!ty || n.type === ty)).sort((a, b) => String(a.nom).localeCompare(String(b.nom), 'fr', { numeric: true }));
    const sel = (id, lab, L) => `<div class="field"><label for="${id}">${lab}</label><select id="${id}"><option value="">—</option>${L.map(n => `<option value="${esc(n.id)}">${esc(n.nom)}${n.code && n.code !== n.nom ? ' (' + esc(n.code) + ')' : ''}</option>`).join('')}</select></div>`;
    modal(`<h2>Nouvelle demande</h2>
      <div class="field"><label for="dm_o">Objet *</label><input id="dm_o" maxlength="120" placeholder="ex. Fuite sous le lavabo"></div>
      <div class="field"><label for="dm_d">Description *</label><textarea id="dm_d" rows="4" maxlength="4000" placeholder="Que se passe-t-il ? Depuis quand ? Où exactement ?"></textarea></div>
      <fieldset style="border:1px solid var(--line);border-radius:10px;padding:10px;margin:8px 0"><legend>Lieu</legend>
        <div class="f2" id="dm_lsel">${sel('dm_l1', 'Site', sites)}<div id="dm_l2w"></div><div id="dm_l3w"></div><div id="dm_l4w"></div></div>
        <label class="row" style="gap:8px;min-height:44px;flex-wrap:nowrap"><input type="checkbox" id="dm_lx" style="width:22px;height:22px;flex:none"> <span>Le lieu n'est pas dans la liste</span></label>
        <div class="field" id="dm_ltw" style="display:none"><label for="dm_lt">Lieu (en clair)</label><input id="dm_lt" maxlength="200" placeholder="ex. Bâtiment A, 2e étage, couloir près de l'ascenseur"></div></fieldset>
      ${techs.length ? `<div class="field"><label for="dm_t">Domaine (facultatif)</label><select id="dm_t"><option value="">Je ne sais pas</option>${techs.map(t => `<option value="${esc(t.id)}">${esc(t.nom)}</option>`).join('')}</select></div>` : ''}
      <div class="field"><span style="font-weight:600">Urgence</span><div class="row" style="gap:6px;flex-wrap:wrap;margin-top:4px">${URG.map((u, j) => `<label style="min-height:44px;display:inline-flex;align-items:center;gap:8px;cursor:pointer;padding:6px 12px;border:1px solid var(--line);border-radius:22px;white-space:nowrap"><input type="radio" name="dm_u" value="${esc(u)}" ${j === 0 ? 'checked' : ''} style="width:20px;height:20px;min-height:0;flex:none;margin:0"> ${esc(u)}</label>`).join('')}</div></div>
      <div id="dm_dg" class="alert bad" style="display:none">⚠️ <b>Danger immédiat (fuite d'eau importante, odeur de gaz, fumée, électricité…) :</b> ${tel ? `appelez aussi tout de suite le <a href="tel:${esc(tel)}"><b>${esc(tel)}</b></a>.` : 'appelez aussi tout de suite la régie technique par téléphone.'} Cette demande ne remplace pas l'appel.</div>
      <div class="field"><label for="dm_p">Téléphone pour vous joindre (facultatif)</label><input id="dm_p" type="tel" maxlength="40"></div>
      ${phInput('dm_f', 5)}
      <div id="dm_w"></div><div class="row" style="gap:8px;margin-top:12px"><button class="btn sec" data-dm="x">Annuler</button><span class="sp"></span><button class="btn" data-dm="send">Envoyer la demande</button></div>`);
    preview('dm_f');
    const lvl = [['dm_l2w', 'bat', 'Bâtiment'], ['dm_l3w', 'etage', 'Étage'], ['dm_l4w', 'loc', 'Local']];
    const onSel = j => { const v = $('#dm_l' + (j + 1)).value; for (let k = j; k < 3; k++) $('#' + lvl[k][0]).innerHTML = ''; if (!v || j >= 3) return; const L = kids(v); if (L.length) $('#' + lvl[j][0]).innerHTML = sel('dm_l' + (j + 2), lvl[j][2], L); const s2 = $('#dm_l' + (j + 2)); if (s2) s2.onchange = () => onSel(j + 1); };
    $('#dm_l1').onchange = () => onSel(0);
    if (sites.length === 1) { $('#dm_l1').value = sites[0].id; onSel(0); }
    $('#dm_lx').onchange = ev => { $('#dm_ltw').style.display = ev.target.checked ? '' : 'none'; $('#dm_lsel').style.opacity = ev.target.checked ? .4 : 1; };
    document.querySelectorAll('input[name=dm_u]').forEach(r => { r.onchange = () => { $('#dm_dg').style.display = $('input[name=dm_u]:checked').value === URG[2] ? '' : 'none'; }; });
  }
  async function sendNew(b) {
    const o = $('#dm_o').value.trim(), ds = $('#dm_d').value.trim(), w = $('#dm_w');
    if (!o || !ds) { w.innerHTML = '<div class="alert bad">L\'objet et la description sont obligatoires.</div>'; return; }
    let lieu = null; for (let k = 4; k >= 1; k--) { const s = $('#dm_l' + k); if (s && s.value) { lieu = s.value; break; } }
    const lx = $('#dm_lx').checked, lt = $('#dm_lt').value.trim();
    if (lx && !lt) { w.innerHTML = '<div class="alert bad">Décrivez le lieu.</div>'; return; }
    if (!lx && !lieu) { w.innerHTML = '<div class="alert bad">Choisissez le lieu (au moins le site), ou cochez « Le lieu n\'est pas dans la liste ».</div>'; return; }
    if (!navigator.onLine) { w.innerHTML = '<div class="alert bad">Pas de réseau : la demande ne peut pas être envoyée maintenant.</div>'; return; }
    b.disabled = true; b.textContent = 'Envoi…';
    try {
      const id = crypto.randomUUID(), files = $('#dm_f').files;
      const row = { id, objet: o, description: ds, lieu_id: lx ? null : lieu, lieu_txt: lx ? lt : (C.locPath ? C.locPath(lieu) : null), technique_id: ($('#dm_t') || {}).value || null, urgence: $('input[name=dm_u]:checked').value, tel: $('#dm_p').value.trim() || null, photos: [] };
      const B = await prepPhotos(id, files || [], 'p'); row.photos = B.map(x => x.path);
      const n = await DB.dem.insert(row);
      for (const x of B) await DB.queueUpload(x.path, x.blob); /* après la création : le stockage vérifie que la demande existe */
      D.L = [n, ...(D.L || []).filter(x => x.id !== id)];
      close(); C.log && C.log('Demande envoyée', `${n.ref} · ${o}`); toast(`Demande ${n.ref} envoyée : la régie est prévenue`); st.tab = 'mes'; C.go('dem', id);
    } catch (e) { b.disabled = false; b.textContent = 'Envoyer la demande'; w.innerHTML = `<div class="alert bad">Envoi impossible : ${esc(e.message || e)}</div>`; }
  }

  /* ---------- actions ---------- */
  const cur = () => D.L.find(x => x.id === st.open);
  async function save(d, o, msg, notif) {
    try { const n = await DB.dem.update(d.id, o); Object.assign(d, n); if (notif) notifyClient(d, notif[0], notif[1]); if (msg) toast(msg); C.log && C.log('Demande', `${d.ref} · ${msg || ''}`); }
    catch (e) { toast('Enregistrement impossible : ' + (e.message || e)); }
    detail(d.id);
  }
  function textForm(title, label, req, ok, withPh, extra) {
    modal(`<h2>${esc(title)}</h2>${extra || ''}<div class="field"><label for="dm_tx">${esc(label)}${req ? ' *' : ''}</label><textarea id="dm_tx" rows="4" maxlength="4000"></textarea></div>${withPh ? phInput('dm_tf', 5) : ''}<div id="dm_w"></div><div class="row" style="gap:8px;margin-top:12px"><button class="btn sec" data-dm="x">Annuler</button><span class="sp"></span><button class="btn" id="dm_tok">Enregistrer</button></div>`);
    if (withPh) preview('dm_tf');
    $('#dm_tok').onclick = async ev => { const t = $('#dm_tx').value.trim(), f = withPh ? $('#dm_tf').files : null; if (req && !t && !(f && f.length)) { $('#dm_w').innerHTML = '<div class="alert bad">Champ obligatoire.</div>'; return; } ev.target.disabled = true; try { await ok(t, f); } catch (e) { ev.target.disabled = false; $('#dm_w').innerHTML = `<div class="alert bad">${esc(e.message || e)}</div>`; } };
  }
  function resolveForm(d) {
    const i = intOf(d), IP = i ? (i.photos || []).map(p => p.path).filter(Boolean) : [], all = [...new Set([...IP])];
    const pre = i ? `${i.titre || d.objet}\nIntervention ${i.ref || ''}${i.real ? ' réalisée le ' + new Date(i.real).toLocaleDateString('fr-BE') : ''}.` : '';
    modal(`<h2>Marquer résolue · ${esc(d.ref)}</h2><p class="mut">Le demandeur reçoit ce résumé (sans le nom du technicien) et doit confirmer. Sans réponse, la demande est clôturée d'office après 7 jours.</p>
      <div class="field"><label for="dm_rs">Résumé des travaux pour le demandeur *</label><textarea id="dm_rs" rows="5" maxlength="4000">${esc(pre)}</textarea></div>
      ${all.length ? `<div class="field"><span style="font-weight:600">Photos de l'intervention à montrer (facultatif)</span><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px">${all.map((p, k) => `<label style="display:flex;flex-direction:column;align-items:center;gap:4px;cursor:pointer"><img data-fpath="${esc(p)}" alt="" style="width:96px;height:96px;object-fit:cover;border-radius:8px;border:1px solid var(--line)"><input type="checkbox" data-rph="${k}" style="width:22px;height:22px"></label>`).join('')}</div></div>` : ''}
      ${phInput('dm_rf', 5)}
      <div id="dm_w"></div><div class="row" style="gap:8px;margin-top:12px"><button class="btn sec" data-dm="x">Annuler</button><span class="sp"></span><button class="btn" id="dm_rok">Envoyer au demandeur</button></div>`);
    preview('dm_rf');
    $('#dm_rok').onclick = async ev => {
      const r = $('#dm_rs').value.trim(); if (!r) { $('#dm_w').innerHTML = '<div class="alert bad">Le résumé est obligatoire.</div>'; return; }
      ev.target.disabled = true; const P = [...document.querySelectorAll('[data-rph]:checked')].map(x => all[+x.dataset.rph]); const f = $('#dm_rf').files; if (f && f.length) P.push(...await sendPhotos(d.id, f, 'r'));
      close(); await save(d, { statut: 'resolue', rapport: { resume: r, date: new Date().toISOString(), photos: P }, journal: jr(d, { type: 'etape', statut: 'resolue', txt: 'Résolue : ' + r }) }, 'Demande marquée résolue', [`Votre demande ${d.ref} est résolue`, 'Merci de confirmer si le problème est réglé.']);
    };
  }

  /* ---------- évènements ---------- */
  document.addEventListener('click', ev => {
    const t = ev.target.closest && ev.target.closest('[data-dm],[data-dmo],[data-dmt]'); if (!t) return;
    if (!t.closest('#main') && !t.closest('#modal')) return;
    ev.preventDefault();
    if (t.dataset.dmt) { st.tab = t.dataset.dmt; return draw(); }
    if (t.dataset.dmo) return C.go('dem', t.dataset.dmo);
    const k = t.dataset.dm, d = cur();
    if (k === 'new') return newForm();
    if (k === 'x') return close();
    if (k === 'send') return void sendNew(t);
    if (k === 'back') return C.go('dem');
    if (!d) return;
    if (k === 'prise') return void save(d, { statut: 'prise', prise_par: me().nom, journal: jr(d, { type: 'etape', statut: 'prise', txt: 'Prise en charge par la régie' }) }, 'Demande prise en charge', [`Votre demande ${d.ref} est prise en charge`, d.objet]);
    if (k === 'int') {
      if (!C.newInt) return toast('Création d\'intervention indisponible');
      return C.newInt({ titre: `${d.objet}\n${d.description || ''}`.trim().slice(0, 500), lieu: lieuTxt(d), prio: PRIO[d.urgence] || 'Normale', bi: d.ref, note: `Depuis la demande ${d.ref} de ${d.demandeur_nom || ''}. Choisissez l'équipement s'il est connu, le technicien et la date.`,
        after: i => { const o = { intervention_id: i.id, statut: 'planifiee', journal: jr(d, { type: 'etape', statut: 'planifiee', txt: 'Intervention planifiée' + (i.plan ? ' pour le ' + new Date(i.plan).toLocaleDateString('fr-BE') : '') }) }; if (d.statut === 'envoyee') o.prise_par = me().nom; DB.dem.update(d.id, o).then(n => { Object.assign(d, n); notifyClient(d, `Intervention planifiée pour votre demande ${d.ref}`, d.objet); }).catch(e => toast('Lien demande → intervention non enregistré : ' + e.message)); } });
    }
    if (k === 'goint' && d.intervention_id) return C.go('int', d.intervention_id);
    if (k === 'resolve') return resolveForm(d);
    if (k === 'close') { if (!window.confirm('Clôturer cette demande sans attendre la confirmation du demandeur ?')) return; return void save(d, { statut: 'cloturee', journal: jr(d, { type: 'etape', statut: 'cloturee', txt: 'Clôturée par la régie' }) }, 'Demande clôturée', [`Votre demande ${d.ref} est clôturée`, d.objet]); }
    if (k === 'refuse') return textForm(`Refuser ${d.ref}`, 'Motif du refus (le demandeur le verra)', true, async txt => { close(); await save(d, { statut: 'refusee', journal: jr(d, { type: 'etape', statut: 'refusee', txt: 'Refusée : ' + txt }) }, 'Demande refusée', [`Votre demande ${d.ref} a été refusée`, txt]); });
    if (k === 'com') return textForm(`Répondre · ${d.ref}`, 'Message pour le demandeur', true, async (txt, f) => { const P = f && f.length ? await sendPhotos(d.id, f, 'c') : []; close(); await save(d, { journal: jr(d, { type: 'com', client: false, txt, photos: P }) }, 'Réponse envoyée', [`Réponse de la régie · ${d.ref}`, txt]); }, true);
    if (k === 'note') return textForm(`Note interne · ${d.ref}`, 'Note (invisible pour le demandeur)', true, async txt => { await DB.dem.note({ demande_id: d.id, par: me().nom, texte: txt }); close(); toast('Note ajoutée'); detail(d.id); });
    if (k === 'ccom') return textForm(`Commentaire · ${d.ref}`, 'Votre message', true, async (txt, f) => { const P = f && f.length ? await sendPhotos(d.id, f, 'c') : []; await DB.dem.rpc('dem_commenter', { p_id: d.id, p_txt: txt, p_photos: P }); close(); toast('Commentaire envoyé à la régie'); await load(true); detail(d.id); }, true);
    if (k === 'ok' || k === 'ko') return textForm(k === 'ok' ? 'Problème résolu' : 'Pas résolu', k === 'ok' ? 'Un mot pour la régie (facultatif)' : 'Qu\'est-ce qui ne va pas encore ?', k === 'ko', async txt => { await DB.dem.rpc('dem_avis', { p_id: d.id, p_avis: k === 'ok' ? 'resolu' : 'non_resolu', p_txt: txt || null }); close(); toast(k === 'ok' ? 'Merci ! Demande clôturée.' : 'La régie est prévenue.'); await load(true); detail(d.id); });
  });
  document.addEventListener('input', ev => { if (ev.target.id === 'dm_q') { st.q = ev.target.value; clearTimeout(st.qt); st.qt = setTimeout(() => { const p = ev.target.selectionStart; draw(); const q = $('#dm_q'); if (q) { q.focus(); try { q.setSelectionRange(p, p); } catch (e) { /* champ */ } } }, 250); } });
  return { init, render, load, badge, _dump: () => D };
})();
