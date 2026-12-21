/* Mini GMAO · Paramètres › Sauvegarde (B3.61)
   Sauvegarde complète en un fichier .zip : toutes les tables (données, paramétrage, droits, rondes, magasin…),
   le journal et l'historique, les photos et documents, et les réglages de l'appareil.
   Restauration par l'administrateur : aperçu table par table, puis
   « Compléter » (remet seulement ce qui manque) ou « Revenir à la sauvegarde » (remet aussi les anciennes valeurs).
   Jamais de suppression ; une copie de l'état actuel est téléchargée juste avant. */
window.SAV = (() => {
  let X = {};
  const init = c => { X = c || {}; };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = s => document.querySelector(s);
  const toast = t => X.toast && X.toast(t);
  const logJ = (a, d) => { try { X.log && X.log(a, d); } catch (e) { /* journal indisponible */ } };
  const canK = k => { try { return !!X.can(k); } catch (e) { return false; } };
  const isAdm = () => { try { const m = X.me(); return !!m && m.role === 'admin'; } catch (e) { return false; } };
  const canExp = () => isAdm() || canK('param.sauv.exp');
  const canRest = () => isAdm() || canK('param.sauv.rest');
  const SETo = () => { try { return X.SET() || {}; } catch (e) { return {}; } };
  const loadZ = () => window.JSZip ? Promise.resolve(window.JSZip) : new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'jszip.min.js'; s.onload = () => ok(window.JSZip); s.onerror = () => ko(new Error('bibliothèque zip introuvable')); document.head.appendChild(s); });
  const NORESTORE = new Set(['historique', 'compteurs', 'out_version']); /* audit, compteurs de références et version du schéma : jamais restaurés */
  const LAB = { profils: 'Profils et droits', personnes: 'Personnes', parametres: 'Paramètres (général, congés, planning…)', lieux: 'Lieux', techniques: 'Techniques', plans: 'Plans de travail', rondes_config: 'Configuration des rondes', equipements: 'Équipements', interventions: 'Interventions', sessions: 'Temps passés', materiel_intervention: 'Matériel des interventions', anomalies: 'Anomalies', ordres_travail: 'Ordres de travail', rondes: 'Rondes (relevés)', fichiers: 'Fichiers (liste)', outils: 'Outils (ancien)', outils_affectations: 'Par technicien', emprunts: 'Emprunts', epi_dotations: 'EPI remis', epc: 'EPC (ancien)', consommables: 'Consommables (ancien)', mouvements_stock: 'Mouvements (ancien)', fiches_outillage: 'Fiches outillage', sous_traitants: 'Sociétés', st_contacts: 'Contacts des sociétés', st_contrats: 'Contrats', st_contrats_fin: 'Contrats (montants)', st_liens: 'Liens sociétés', st_documents: 'Documents sociétés', st_evaluations: 'Évaluations', st_couts: 'Coûts', equipes: 'Équipes', equipe_lieux: 'Équipes › lieux', equipe_techniques: 'Équipes › techniques', equipe_membres: 'Équipes › membres', ronde_vues: 'Vues d\'analyse', horaires: 'Horaires', prestations: 'Planning (prestations)', jours_fermes: 'Jours fériés / fermés', conges_demandes: 'Congés (demandes)', conges_soldes: 'Congés (soldes)', out_listes: 'Magasin › listes', out_lieux: 'Magasin › lieux de stockage', out_fournisseurs: 'Magasin › fournisseurs', out_articles: 'Magasin › catalogue', out_exemplaires: 'Magasin › matériel numéroté', out_mouvements: 'Magasin › mouvements de stock', out_seuils: 'Magasin › seuils', out_parametres: 'Magasin › réglages', out_demandes: 'Demandes d\'achat', out_commandes: 'Commandes', out_controles: 'Contrôles', out_reservations: 'Réservations', out_plans_conso: 'Besoins planifiés', notifications: 'Notifications', demandes: 'Demandes clients', demandes_notes: 'Demandes › notes internes', journal: 'Journal', historique: 'Historique (archive, non restauré)', compteurs: 'Compteurs de références (non restaurés)', out_version: 'Version du schéma' };
  const lab = t => LAB[t] || t;
  const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}h${p(d.getMinutes())}`; };
  const frDT = iso => { try { return new Date(iso).toLocaleString('fr-BE', { dateStyle: 'short', timeStyle: 'short' }); } catch (e) { return iso; } };
  const ageDays = iso => iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 864e5) : null;
  const sizeTxt = b => b > 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' Mo' : Math.max(1, Math.round(b / 1024)) + ' ko';
  const save = async (blob, name) => {
    try { if (matchMedia('(pointer:coarse)').matches && navigator.canShare) { const f = new File([blob], name, { type: blob.type }); if (navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: name }); return; } } } catch (e) { if (e && e.name === 'AbortError') throw new Error('partage annulé'); }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 8000);
  };
  /* chemins des photos et documents cités dans les données (bucket « fichiers ») */
  const PATH = /^[a-z]{2,6}\/[^\s"'<>:]{1,220}\.[A-Za-z0-9]{2,5}$/;
  function paths(raw) {
    const S = new Set(); const walk = v => { if (v == null) return; if (typeof v === 'string') { if (PATH.test(v)) S.add(v); return; } if (Array.isArray(v)) return v.forEach(walk); if (typeof v === 'object') Object.values(v).forEach(walk); };
    Object.entries(raw).forEach(([t, L]) => { if (t === 'historique' || !Array.isArray(L)) return; L.forEach(walk); });
    (raw.fichiers || []).forEach(f => { if (f.chemin) S.add(f.chemin); });
    return [...S].sort();
  }
  const localPrefs = () => { const o = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^sb-|^mockses$|token|auth/i.test(k)) continue; o[k] = localStorage.getItem(k); } } catch (e) { /* stockage indisponible */ } return o; };

  /* ---------- fenêtre de progression ---------- */
  const modal = h => { $('#modal').innerHTML = `<div class="modal"><div class="sheet" role="dialog" aria-modal="true" style="max-width:780px">${h}</div></div>`; };
  const close = () => { $('#modal').innerHTML = ''; };
  const prog = (title, txt, pc) => { if (!$('#sv_p')) modal(`<h2>${esc(title)}</h2><p id="sv_p" class="mut"></p><div style="height:10px;background:var(--line);border-radius:6px;overflow:hidden"><div id="sv_b" style="height:100%;width:0;background:var(--pri);transition:width .2s"></div></div><p class="mut" style="margin-top:8px">Gardez cette page ouverte jusqu'à la fin.</p>`); $('#sv_p').textContent = txt; if (pc != null) $('#sv_b').style.width = Math.round(pc) + '%'; };

  /* ---------- sauvegarde ---------- */
  async function backup(opt = {}) {
    if (!canExp()) { toast('Sauvegarde non autorisée (Profils et droits › Paramètres › Sauvegarde et restauration)'); return null; }
    if (!navigator.onLine) { toast('Sauvegarde impossible hors réseau'); return null; }
    const title = opt.title || 'Sauvegarde complète', withFiles = opt.files !== false;
    let Z; try { Z = await loadZ(); } catch (e) { toast('Sauvegarde impossible : ' + e.message); return null; }
    try {
      prog(title, 'Lecture des tables…', 2);
      const raw = await DB.backupRaw(t => prog(title, 'Lecture : ' + t, 8)); const zip = new Z();
      const P = withFiles ? paths(raw) : [], miss = []; let done = 0, bytes = 0;
      const next = async () => { while (P.length) { const p = P.shift(); try { const b = await DB.fileGet(p); bytes += b.size; zip.file('fichiers/' + p, b, { compression: 'STORE' }); } catch (e) { miss.push(p); } done++; prog(title, `Photos et documents : ${done} / ${done + P.length}`, 15 + 75 * done / Math.max(1, done + P.length)); } };
      const nP = P.length; await Promise.all([next(), next(), next(), next()]);
      const m = X.me ? X.me() : null, meta = { app: 'Mini GMAO', format: 2, version: (window.GMAO_CONFIG && GMAO_CONFIG.version) || '', exporte_le: new Date().toISOString(), par: m ? m.nom : '', tables: Object.fromEntries(Object.entries(raw).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, v.length])), fichiers: nP - miss.length, fichiers_absents: miss, avec_fichiers: withFiles };
      zip.file('LISEZ-MOI.txt', `Mini GMAO — sauvegarde du ${frDT(meta.exporte_le)} par ${meta.par}\n\nCe fichier se restaure dans l'application : Paramètres › Sauvegarde › Restaurer.\nNe pas modifier son contenu.\n\n- donnees.json : toutes les tables (${Object.values(meta.tables).reduce((a, b) => a + b, 0)} lignes)\n- fichiers/ : photos et documents (${meta.fichiers})\n- appareil.json : réglages de l'appareil qui a fait la sauvegarde\n\nNon compris : les comptes de connexion (mots de passe), gérés par Supabase.\n`);
      zip.file('donnees.json', JSON.stringify({ meta, ...raw }));
      let prefs = {}; try { prefs = await DB.prefGet(); } catch (e) { /* préférences indisponibles */ }
      zip.file('appareil.json', JSON.stringify({ local: localPrefs(), compte: prefs }));
      prog(title, 'Compression…', 93);
      const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
      const name = (opt.prefix || 'Mini-GMAO_sauvegarde_') + stamp() + '.zip';
      await save(blob, name);
      const n = Object.values(meta.tables).reduce((a, b) => a + b, 0), S = SETo();
      if (!opt.noMark) { S.sauvegarde = { at: meta.exporte_le, par: meta.par, lignes: n, fichiers: meta.fichiers, taille: blob.size }; X.changed && X.changed(); }
      logJ(opt.prefix ? 'Copie avant restauration' : 'Sauvegarde complète', `${n} lignes, ${meta.fichiers} fichier(s), ${sizeTxt(blob.size)}${miss.length ? `, ${miss.length} fichier(s) introuvable(s)` : ''}`);
      if (!opt.keep) close();
      toast(`Sauvegarde téléchargée : ${name} (${sizeTxt(blob.size)})${miss.length ? ` — ${miss.length} photo(s) / document(s) introuvable(s) dans le stockage` : ''}`);
      return meta;
    } catch (e) { close(); toast((DB.isNet && DB.isNet(e) ? 'Sauvegarde impossible hors réseau' : 'Sauvegarde impossible : ' + (e.message || e))); throw e; }
  }

  /* ---------- lecture d'une sauvegarde (.zip ou ancien .json) ---------- */
  async function readBackup(file) {
    if (/\.json$/i.test(file.name) || file.type === 'application/json') { const o = JSON.parse(await file.text()); const { meta = {}, ...rest } = o; return { meta, tables: rest, zip: null, files: [], device: null }; }
    const Z = await loadZ(), zip = await Z.loadAsync(await file.arrayBuffer()); const d = zip.file('donnees.json'); if (!d) throw new Error('ce fichier n\'est pas une sauvegarde de la Mini GMAO (donnees.json absent)');
    const o = JSON.parse(await d.async('string')); const { meta = {}, ...rest } = o; let device = null; try { const a = zip.file('appareil.json'); if (a) device = JSON.parse(await a.async('string')); } catch (e) { device = null; }
    const files = Object.keys(zip.files).filter(n => n.startsWith('fichiers/') && !zip.files[n].dir).map(n => n.slice(9));
    return { meta, tables: rest, zip, files, device };
  }
  const norm = v => v === undefined ? null : typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v);
  const IGN = new Set(['updated_at']); /* date de mise à jour automatique : ne compte pas comme une différence */
  const same = (a, b) => Object.keys(a).every(k => IGN.has(k) || !(k in b) || norm(a[k]) === norm(b[k]));
  /* ---------- restauration : comparaison ---------- */
  let PL = null;
  async function restoreStart(file) {
    if (!canRest()) return toast('Restauration réservée à l\'administrateur (Profils et droits › Paramètres › Sauvegarde et restauration › Restaurer)');
    if (!navigator.onLine) return toast('Restauration impossible hors réseau');
    if (window.SYNC && SYNC.pending && SYNC.pending() > 0) return toast('Des modifications sont encore en cours d\'envoi : attendez qu\'elles soient enregistrées (indicateur en haut), puis recommencez.');
    let B; try { prog('Restauration', 'Lecture de la sauvegarde…', 5); B = await readBackup(file); } catch (e) { close(); return toast('Fichier illisible : ' + (e.message || e)); }
    const order = DB.RORDER(), T = Object.keys(B.tables).filter(t => Array.isArray(B.tables[t]) && order.includes(t) && !NORESTORE.has(t)).sort((a, b) => order.indexOf(a) - order.indexOf(b));
    const res = []; let i = 0;
    try {
      for (const t of T) {
        prog('Restauration', 'Comparaison : ' + lab(t), 5 + 85 * (i++) / Math.max(1, T.length));
        let cur; try { cur = await DB.tableRows(t); } catch (e) { if (DB.isNet && DB.isNet(e)) throw e; res.push({ t, err: e.message, miss: [], diff: [], extra: 0, total: B.tables[t].length }); continue; }
        const kc = DB.pkOf(t).split(','), key = r => kc.map(k => String(r[k])).join('|'), M = new Map(cur.map(r => [key(r), r])), inB = new Set();
        const miss = [], diff = [];
        B.tables[t].forEach(r0 => { let r = r0; const k = key(r); inB.add(k); const c = M.get(k);
          /* la date de la dernière sauvegarde reste celle d'aujourd'hui (pas celle du fichier) */
          if (c && t === 'parametres' && r.cle === 'general' && r.valeur && typeof r.valeur === 'object') { r = { ...r, valeur: { ...r.valeur } }; if (c.valeur && c.valeur.sauvegarde) r.valeur.sauvegarde = c.valeur.sauvegarde; else delete r.valeur.sauvegarde; }
          if (!c) miss.push(r); else if (!same(r, c)) diff.push({ r, c }); });
        res.push({ t, miss, diff, extra: cur.filter(r => !inB.has(key(r))).length, total: B.tables[t].length, on: true });
      }
    } catch (e) { close(); return toast(DB.isNet && DB.isNet(e) ? 'Réseau perdu pendant la comparaison' : 'Comparaison impossible : ' + (e.message || e)); }
    PL = { B, res, file: file.name, mode: 'completer', files: true, device: false };
    preview();
  }
  function preview() {
    const P = PL, B = P.B, act = P.res.filter(r => r.miss.length || r.diff.length), nm = act.reduce((a, r) => a + r.miss.length, 0), nd = act.reduce((a, r) => a + r.diff.length, 0);
    const old = B.meta.exporte_le ? `du ${frDT(B.meta.exporte_le)}${B.meta.par ? ' par ' + esc(B.meta.par) : ''}` : '(ancien format .json)';
    modal(`<h2>Restaurer une sauvegarde</h2><p class="mut">${esc(P.file)} · sauvegarde ${old}${B.meta.version ? ' · version ' + esc(B.meta.version) : ''}</p>
      <div class="f2" style="margin-top:8px">
        <label class="card" style="margin:0;padding:12px;cursor:pointer;min-height:44px"><input type="radio" name="sv_mode" value="completer" ${P.mode === 'completer' ? 'checked' : ''} style="width:20px;height:20px"> <b>Compléter</b> (recommandé)<br><span class="mut">Remet seulement ce qui a disparu : <b>${nm}</b> ligne(s). Ce qui a été modifié depuis est gardé tel quel.</span></label>
        <label class="card" style="margin:0;padding:12px;cursor:pointer;min-height:44px"><input type="radio" name="sv_mode" value="revenir" ${P.mode === 'revenir' ? 'checked' : ''} style="width:20px;height:20px"> <b>Revenir à la sauvegarde</b><br><span class="mut">Remet ce qui a disparu <b>et</b> les anciennes valeurs : ${nm} + <b>${nd}</b> ligne(s). Ce qui a été créé depuis est gardé.</span></label>
      </div>
      <h3 style="margin-top:14px">Tables</h3>
      ${act.length ? `<div class="scroll"><table class="stack"><thead><tr><th>Restaurer</th><th>Table</th><th>À remettre</th><th>Différentes</th><th>Créées depuis (gardées)</th></tr></thead><tbody>${P.res.map((r, k) => r.err ? `<tr><td></td><td>${esc(lab(r.t))}</td><td colspan="3" style="color:var(--bad)">illisible : ${esc(r.err)}</td></tr>` : (r.miss.length || r.diff.length) ? `<tr><td><input type="checkbox" data-svt="${k}" ${r.on ? 'checked' : ''} style="width:22px;height:22px" aria-label="Restaurer ${esc(lab(r.t))}"></td><td><b>${esc(lab(r.t))}</b></td><td>${r.miss.length || '—'}</td><td>${r.diff.length ? (P.mode === 'revenir' ? r.diff.length : `<span class="mut">${r.diff.length} (gardées)</span>`) : '—'}</td><td class="mut">${r.extra || '—'}</td></tr>` : '').join('')}</tbody></table></div>
        <details style="margin-top:6px"><summary class="mut" style="cursor:pointer">Tables identiques à la sauvegarde (${P.res.filter(r => !r.err && !r.miss.length && !r.diff.length).length})</summary><p class="mut">${esc(P.res.filter(r => !r.err && !r.miss.length && !r.diff.length).map(r => lab(r.t)).join(' · '))}</p></details>`
        : '<div class="alert ok">Les données sont identiques à la sauvegarde : rien à remettre.</div>'}
      ${B.files.length ? `<label class="row" style="min-height:44px;gap:8px;margin-top:10px;flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" id="sv_f" ${P.files ? 'checked' : ''} style="width:22px;height:22px;flex:none"> <span style="flex:1">Remettre les photos et documents absents (${B.files.length} dans la sauvegarde ; ceux déjà présents ne sont pas touchés)</span></label>` : '<p class="mut" style="margin-top:8px">Pas de photos ni de documents dans ce fichier.</p>'}
      ${B.device ? `<label class="row" style="min-height:44px;gap:8px;flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" id="sv_d" ${P.device ? 'checked' : ''} style="width:22px;height:22px;flex:none"> <span style="flex:1">Remettre aussi les réglages de l'appareil (thème, filtres, anneaux perso…) sur cet appareil</span></label>` : ''}
      <div class="alert w" style="margin-top:10px">Rien n'est supprimé. Une copie de l'état actuel (données, sans les photos) est téléchargée juste avant. Les comptes de connexion et l'historique automatique ne sont pas concernés. L'application se recharge à la fin.</div>
      <div id="sv_w"></div><div class="row" style="margin-top:14px;gap:8px"><button class="btn sec" data-sv="x">Annuler</button><span class="sp"></span><button class="btn" data-sv="go" ${act.length || B.files.length || B.device ? '' : 'disabled'}>Restaurer</button></div>`);
  }
  async function restoreApply() {
    const P = PL; if (!P) return; const B = P.B, sel = P.res.filter(r => r.on && !r.err && (r.miss.length || (P.mode === 'revenir' && r.diff.length)));
    const nm = sel.reduce((a, r) => a + r.miss.length, 0), nd = P.mode === 'revenir' ? sel.reduce((a, r) => a + r.diff.length, 0) : 0;
    if (!window.confirm(`${P.mode === 'revenir' ? 'Revenir à la sauvegarde' : 'Compléter'} : ${nm} ligne(s) à remettre${nd ? ` et ${nd} à remettre aux anciennes valeurs` : ''}${P.files && B.files.length ? ', photos et documents absents' : ''}. Continuer ?`)) return;
    try { await backup({ files: false, prefix: 'Mini-GMAO_copie_avant_restauration_', title: 'Copie de l\'état actuel', keep: true, noMark: true }); }
    catch (e) { if (!window.confirm('La copie de l\'état actuel a échoué (' + (e.message || e) + '). Restaurer quand même ?')) return; }
    const fails = []; let done = 0, nf = 0, nfx = 0; const tot = sel.length * 2 + (P.files ? B.files.length : 0) || 1;
    try {
      /* deux passages : une ligne refusée parce qu'elle dépend d'une autre (ex. intervention → équipement) passe au second tour */
      let todo = sel.map(r => ({ t: r.t, add: r.miss, rep: P.mode === 'revenir' ? r.diff.map(d => d.r) : [] }));
      for (let pass = 0; pass < 2 && todo.length; pass++) {
        const again = [];
        for (const x of todo) {
          prog('Restauration', `${pass ? 'Second passage' : 'Remise'} : ${lab(x.t)}`, 100 * (done++) / tot);
          const f1 = x.add.length ? await DB.writeRows(x.t, x.add, 'ajout') : [], f2 = x.rep.length ? await DB.writeRows(x.t, x.rep, 'remplace') : [];
          if (f1.length || f2.length) { if (pass === 0) again.push({ t: x.t, add: f1.map(f => f.row), rep: f2.map(f => f.row) }); else [...f1, ...f2].forEach(f => fails.push(`${lab(x.t)} : ${f.err}`)); }
        }
        todo = again;
      }
      if (P.files && B.zip) for (const p of B.files) { prog('Restauration', `Photos et documents : ${nf + nfx + 1} / ${B.files.length}`, 100 * (done++) / tot); try { const blob = await B.zip.file('fichiers/' + p).async('blob'); const r = await DB.filePut(p, blob); if (r === 'ok') nf++; else nfx++; } catch (e) { fails.push(`Fichier ${p} : ${e.message || e}`); } }
      if (P.device && B.device && B.device.local) Object.entries(B.device.local).forEach(([k, v]) => { try { localStorage.setItem(k, v); } catch (e) { /* stockage plein */ } });
    } catch (e) { fails.push('Arrêt : ' + (e.message || e)); }
    logJ('Restauration', `${P.file} · ${P.mode === 'revenir' ? 'revenir à la sauvegarde' : 'compléter'} · ${nm} ligne(s) remises${nd ? `, ${nd} remises aux anciennes valeurs` : ''}, ${nf} fichier(s)${fails.length ? `, ${fails.length} refus` : ''}`);
    PL = null;
    modal(`<h2>Restauration terminée</h2><p>${nm} ligne(s) remise(s)${nd ? `, ${nd} remise(s) aux anciennes valeurs` : ''}. Photos et documents : ${nf} remis, ${nfx} déjà présents.</p>
      ${fails.length ? `<div class="alert bad"><b>${fails.length} élément(s) non restauré(s)</b><ul style="margin:4px 0 0 18px">${fails.slice(0, 25).map(t => `<li>${esc(t)}</li>`).join('')}${fails.length > 25 ? `<li>… et ${fails.length - 25} autre(s)</li>` : ''}</ul></div>` : '<div class="alert ok">Tout a été restauré.</div>'}
      <p class="mut">L'application doit se recharger pour afficher les données restaurées.</p><div class="row" style="margin-top:12px"><span class="sp"></span><button class="btn" data-sv="reload">Recharger maintenant</button></div>`);
  }

  /* ---------- page Paramètres › Sauvegarde ---------- */
  function render() {
    const S = SETo().sauvegarde, age = S ? ageDays(S.at) : null;
    return `<div class="card"><h2>Sauvegarde</h2>
      ${S ? `<p>Dernière sauvegarde complète : <b>${esc(frDT(S.at))}</b>${S.par ? ' par ' + esc(S.par) : ''} — ${S.lignes || 0} lignes, ${S.fichiers || 0} photo(s) / document(s)${S.taille ? ', ' + sizeTxt(S.taille) : ''}.</p>${age >= 7 ? `<div class="alert w">La dernière sauvegarde date de ${age} jours : pensez à en faire une.</div>` : ''}` : '<div class="alert w">Aucune sauvegarde complète enregistrée pour le moment.</div>'}
      <p class="mut">Un seul fichier .zip avec : toutes les tables (données, paramétrage, droits, rondes, magasin, congés…), le journal et l'historique, les photos et documents, et les réglages de cet appareil. Non compris : les mots de passe (comptes Supabase).</p>
      <p class="mut">Sur l'offre gratuite de Supabase, il n'y a pas de sauvegarde automatique : gardez ce fichier hors de l'application (réseau du service, clé USB…), par exemple une fois par semaine. Un rappel s'affiche après 7 jours.</p>
      ${canExp() ? '<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:10px"><button class="btn" data-sv="full">⬇ Sauvegarde complète (.zip)</button><button class="btn sec" data-sv="data">⬇ Données seulement (plus rapide, sans photos)</button></div>' : '<div class="alert w">Votre profil ne permet pas de télécharger une sauvegarde.</div>'}</div>
      <div class="card"><h2>Restaurer</h2>
      <p class="mut">Choisissez un fichier de sauvegarde (.zip, ou ancien .json). Vous verrez d'abord ce qui sera remis, table par table, puis vous choisirez :</p>
      <ul style="margin:4px 0 0 18px"><li><b>Compléter</b> : remet seulement ce qui a disparu (une suppression par erreur). Ce qui a été modifié depuis est gardé.</li><li><b>Revenir à la sauvegarde</b> : remet aussi les anciennes valeurs (après un import raté, par exemple). Ce qui a été créé depuis est gardé.</li></ul>
      <p class="mut" style="margin-top:6px">Rien n'est jamais supprimé, et une copie de l'état actuel est téléchargée juste avant.</p>
      ${canRest() ? '<label class="btn sec" style="cursor:pointer;margin-top:10px">📂 Choisir une sauvegarde à restaurer<input type="file" id="svimp" accept=".zip,.json,application/zip,application/json" style="display:none"></label>' : '<div class="alert w">Restauration réservée à l\'administrateur (droit « Restaurer une sauvegarde »).</div>'}</div>`;
  }
  /* rappel : dernière sauvegarde de plus de 7 jours (pour qui peut sauvegarder) */
  function nag() {
    if (!canExp()) return ''; const S = SETo().sauvegarde, age = S ? ageDays(S.at) : null;
    if (S && age < 7) return '';
    return `<div class="alert w" id="svnag" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span style="flex:1;min-width:200px">💾 ${S ? `Dernière sauvegarde il y a <b>${age} jours</b>.` : 'Aucune sauvegarde complète enregistrée.'} Pensez à en faire une.</span><button class="btn sec" data-sv="gopage">Paramètres › Sauvegarde</button></div>`;
  }
  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('[data-sv]'); if (!b) return; ev.preventDefault(); ev.stopPropagation(); const k = b.dataset.sv;
    if (k === 'full') { b.disabled = true; backup().catch(() => { }).finally(() => { if (X.refresh) X.refresh(); }); return; }
    if (k === 'data') { b.disabled = true; backup({ files: false }).catch(() => { }).finally(() => { if (X.refresh) X.refresh(); }); return; }
    if (k === 'x') { PL = null; return close(); }
    if (k === 'go') { b.disabled = true; restoreApply().finally(() => { if (b.isConnected) b.disabled = false; }); return; }
    if (k === 'reload') { location.reload(); return; }
    if (k === 'gopage') { if (X.goPage) X.goPage(); }
  }, true);
  document.addEventListener('change', ev => {
    const t = ev.target;
    if (t.id === 'svimp' && t.files[0]) { const f = t.files[0]; t.value = ''; restoreStart(f); return; }
    if (!PL) return;
    if (t.name === 'sv_mode') { PL.mode = t.value; return preview(); }
    if (t.dataset && t.dataset.svt != null) { PL.res[+t.dataset.svt].on = t.checked; return; }
    if (t.id === 'sv_f') { PL.files = t.checked; return; }
    if (t.id === 'sv_d') { PL.device = t.checked; }
  }, true);
  return { init, render, backup, nag, _paths: paths };
})();
