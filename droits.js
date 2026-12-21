/* Mini GMAO · droits détaillés (B3.17)
   Arbre : onglet › partie › action. Chaque case : héritée (absente), autorisée (true) ou refusée (false).
   Profils : PROF[code].d._g = { clé: true|false }.  Personne : over._g = { clé: { v: true|false, fin: 'aaaa-mm-jj'|null } }.
   Résolution : l'exception de la personne la plus précise sur le chemin l'emporte ; sinon la case du profil la plus précise ; sinon refusé.
   Les anciens niveaux par module (0 à 3) restent calculés et enregistrés à côté : la base (RLS) continue de s'en servir. */
window.DR = (() => {
  let C;
  const B = { v: ['Voir', 1], a: ['Ajouter', 2], m: ['Modifier', 2], s: ['Supprimer', 3] };
  const P = (k, l, mod, acts, x = [], o = {}) => ({ k, l, mod, acts: acts.split(''), x, ...o });
  const V4 = 'vams';
  const TREE = [
    { k: 'home', l: 'Accueil', parts: [P('acc', 'Accueil', 'home', 'v'), P('tdb', 'Tableau de bord', 'home', 'v', [], { lv: { v: 0 } })] },
    { k: 'eq', l: 'Équipements', parts: [P('fiche', 'Fiches', 'eq', V4), P('doc', 'Photos et documents', 'eq', 'vas'), P('rem', 'Remarques', 'eq', V4), P('hist', 'Historique', 'eq', 'v')] },
    { k: 'int', l: 'Interventions', parts: [P('cor', 'Correctifs', 'int', V4), P('prev', 'Préventifs', 'int', V4), P('plans', 'Plans de travail', 'plans', V4), P('temps', 'Temps passé (pointer)', 'int', V4),
      P('valid', 'Validation et clôture', 'valid', 'v', [['close', 'Clôturer', 2], ['refuse', 'Renvoyer au technicien', 2], ['cancel', 'Annuler / rétablir', 2]]), P('anom', 'Anomalies', 'anom', V4), P('pdf', 'Rapport PDF', 'int', 'v')] },
    { k: 'dem', l: 'Demandes clients', parts: [P('mes', 'Mes demandes (déposer et suivre ses propres demandes)', 'dem_cli', 'v', [['cre', 'Déposer une demande', 2]]),
      P('trait', 'Traiter les demandes (régie)', 'dem', 'v', [['prise', 'Prendre en charge, changer le statut, marquer résolue', 2], ['int', 'Créer l\'intervention', 2], ['ref', 'Refuser une demande', 2], ['com', 'Répondre au demandeur', 2], ['interne', 'Notes internes (invisibles pour le demandeur)', 1]])] },
    { k: 'plan', l: 'Planning', parts: [P('jour', 'Jour / semaine', 'plan', V4), P('equipe', 'Équipe', 'plan', V4), P('annuel', 'Vue annuelle', 'plan', V4), P('ot', 'Ordres de travail', 'plan', V4), P('ann', 'Anneaux du planning (clic droit / appui long)', 'plan', 'v', [['m', 'Modifier les anneaux', 3]])] },
    { k: 'conges', l: 'Congés', parts: [P('mes', 'Onglet « Mes congés » (demander pour soi)', 'conges', 'v'),
      P('val', 'Onglet « À valider » (ses personnes dans la ligne hiérarchique, ou valideur coché dans la fiche)', 'conges', 'v', [['ok', 'Valider / refuser', 2]]),
      P('cal', 'Onglet « Calendrier »', 'conges', 'v', [['moi', 'Voir ses congés', 1], ['equipe', 'Voir son équipe (collègues directs)', 1], ['resp', 'Voir ses responsables', 1], ['tous', 'Voir les autres équipes', 1]]),
      P('tous', 'Onglet « Toutes les demandes »', 'conges', 'v'),
      P('enc', 'Encoder pour une autre personne', 'conges', 'v', [['ok', 'Encoder', 2]]),
      P('sol', 'Onglet « Soldes »', 'conges', 'v', [['moi', 'Voir son solde', 1], ['equipe', 'Voir son équipe', 1], ['tous', 'Voir tout le monde', 1], ['m', 'Modifier les soldes', 3]]),
      P('reg', 'Onglet « Réglages »', 'conges', 'v', [['m', 'Modifier les réglages', 3]]), P('ann', 'Anneaux des congés (clic droit / appui long)', 'conges', 'v', [['m', 'Modifier les anneaux', 3]])] },
    { k: 'ronde', l: 'Rondes', parts: [P('rel', 'Relevés', 'ronde', V4, [['start', 'Démarrer', 2], ['take', 'Reprendre la ronde d\'un autre', 2], ['finish', 'Terminer', 2], ['fix', 'Corriger une ronde terminée', 3]], { lv: { s: 4 } }),
      P('hist', 'Historique', 'ronde', 'v', [['print', 'Imprimer', 1], ['blank', 'Fiches vierges', 1], ['export', 'Export Excel / CSV', 1]]),
      P('ana', 'Analyses', 'ronde', 'v', [['vue', 'Enregistrer une vue', 1], ['pub', 'Publier une vue partagée', 3]]), P('etat', 'État des rondes', 'ronde', 'v'), P('param', 'Paramétrage (champs, seuils, consignes)', 'param', V4)] },
    { k: 'stock', l: 'Magasin', parts: [P('dash', 'Tableau de bord (alertes, fenêtre d\'action)', 'o_dash', 'v'), P('tech', 'Par technicien (attributions, fiche de remise, départ)', 'o_tech', V4), P('fiche', 'Fiches signées', 'o_fiche', V4), P('com', 'Outillage commun', 'o_com', V4), P('emp', 'Emprunts', 'o_emp', V4),
      P('cat', 'Catalogue et matériel numéroté', 'o_cat', V4, [['prix', 'Voir les prix et les fournisseurs', 1], ['photo', 'Ajouter ou retirer des photos (articles, matériel)', 2], ['deplacer', 'Déplacer le matériel (lieu, véhicule, technicien, société, équipement)', 2], ['ctl', 'Saisir les contrôles, envoyer en étalonnage ou réparation, bloquer', 2]]), P('exe', 'Matériel numéroté (dans Stock)', 'o_cat', V4), P('epi', 'EPI (remise, dotations, renouvellement)', 'o_epi', V4, [['remettre', 'Remettre un EPI (sortie de stock + dotation)', 2]]), P('epc', 'EPC (ancien onglet, repris dans le Stock)', 'o_epc', V4), P('cons', 'Stock en quantité (entrées, sorties, transferts)', 'o_cons', V4, [['inv', 'Faire un inventaire', 2], ['retrait', 'Sortir du stock pour une demande d\'achat (retrait)', 2]]), P('achat', 'Achats (demandes d\'achat et commandes)', 'o_achat', V4, [['demander', 'Faire une demande d\'achat ou un panier', 1], ['valider', 'Valider les demandes (ligne hiérarchique)', 3], ['cmd', 'Commander (service achat)', 2], ['refuser', 'Refuser au nom du service achat', 2], ['reception', 'Réceptionner les livraisons (entrée en stock)', 2], ['montants', 'Voir les montants', 1]]), P('list', 'Réglages (listes, lieux, sociétés, références, logo, catalogues fournisseurs)', 'o_list', V4, [['xlx', 'Exporter vers Excel (correction en masse)', 1], ['xli', 'Importer depuis Excel (modifie les données en masse)', 3], ['fourn', 'Importer les listes de prix fournisseurs', 2], ['reprise', 'Faire les reprises uniques (EPC, EPI)', 3]])] },
    { k: 'st', l: 'Sous-traitance', parts: [P('soc', 'Sociétés et contacts', 'st', V4), P('k', 'Contrats', 'st', V4), P('prix', 'Prix et montants', 'st', 'vm', [], { min: 3 }), P('eq', 'Équipements', 'st', 'v'), P('int', 'Interventions et rapports', 'st', V4)] },
    { k: 'param', l: 'Paramètres', parts: [P('droits', 'Profils et droits', 'param', 'vm'), P('pers', 'Personnes', 'param', V4), P('comptes', 'Comptes de connexion', 'param', 'v', [['creer', 'Créer / réactiver', 3], ['mdp', 'Nouveau mot de passe', 3], ['desact', 'Désactiver', 3]], { lv: { v: 3 } }),
      P('equipes', 'Équipes', 'param', V4), P('arbo', 'Arborescences', 'param', V4), P('gen', 'Général', 'param', 'vm'), P('lmra', 'LMRA', 'param', V4), P('journal', 'Journal', 'param', 'v'), P('xl', 'Export / import Excel (correction en masse)', 'param', 'v', [['xlx', 'Exporter vers Excel (personnel, équipes, arborescences, droits)', 2], ['xli', 'Importer depuis Excel (modifie les données en masse)', 3]]), P('sauv', 'Sauvegarde et restauration', 'param', 'v', [['exp', 'Télécharger une sauvegarde complète', 2], ['rest', 'Restaurer une sauvegarde (administrateur conseillé)', 3]])] }
  ];
  const TAB = Object.fromEntries(TREE.map(t => [t.k, t]));
  const PART = {}; TREE.forEach(t => t.parts.forEach(p => { PART[t.k + '.' + p.k] = { ...p, t: t.k, key: t.k + '.' + p.k }; }));
  const MODP = {}; Object.values(PART).forEach(p => (MODP[p.mod] = MODP[p.mod] || []).push(p));
  const actsOf = p => [...p.acts, ...p.x.map(x => x[0])];
  const aLbl = (p, a) => B[a] ? B[a][0] : (p.x.find(x => x[0] === a) || [, a])[1];
  const legacy = (p, a) => p.lv?.[a] ?? (B[a] ? B[a][1] : (p.x.find(x => x[0] === a) || [, , 3])[2]);
  const need = (p, a) => Math.max(p.min || 0, legacy(p, a));
  const today = () => C.today();
  const init = ctx => { C = ctx; };

  /* ---------- conversion des anciens niveaux (une fois) ---------- */
  function fromLevels(get, mk) { /* get(mod) → niveau ou undefined (= pas d'avis) ; mk(bool, mod) → valeur stockée */
    const G = {};
    TREE.forEach(t => {
      const out = [];
      t.parts.forEach(p => { const L = get(p.mod); if (L == null) return out.push(null); const vals = actsOf(p).map(a => L >= need(p, a)); out.push(vals.every(Boolean) ? true : vals.every(v => !v) ? false : vals); });
      const fin = t.parts.map(p => get(p.mod, true));
      if (out.every(v => v === true) || out.every(v => v === false)) { if (fin.every(f => f === fin[0])) { G[t.k] = mk(out[0], t.parts[0].mod); return; } }
      t.parts.forEach((p, i) => { const v = out[i], key = t.k + '.' + p.k; if (v == null) return; if (typeof v === 'boolean') G[key] = mk(v, p.mod); else actsOf(p).forEach((a, j) => { G[key + '.' + a] = mk(v[j], p.mod); }); });
    });
    return G;
  }
  const profG = code => { const pr = C.PROF()[code]; if (!pr) return {}; if (!pr.d._g) Object.defineProperty(pr, '_gc', { value: pr._gc || fromLevels(m => pr.d[m] ?? 0, v => v), configurable: true, writable: true }); return pr.d._g || pr._gc; };
  const overOk = o => o && (!o.fin || o.fin >= today());
  const persG = u => { const o = u.over || {}; if (o._g) return o._g; if (!u._gc) Object.defineProperty(u, '_gc', { value: fromLevels((m, f) => o[m] ? (f ? o[m].fin || null : o[m].l) : undefined, (v, m) => ({ v, fin: o[m]?.fin || null })), configurable: true, writable: true }); return u._gc; };

  /* ---------- résolution ---------- */
  const EXPLICIT = ['param.xl', 'param.sauv', 'plan.ann', 'conges.ann'];
  /* tant qu'une de ces actions n'est pas réglée, elle reprend le droit d'avant B3.61 (anneaux et sauvegarde étaient dans Paramètres › Général) ; « Restaurer » reste réservé à l'administrateur */
  const FALLBACK = { 'plan.ann.v': 'param.gen.v', 'plan.ann.m': 'param.gen.m', 'conges.ann.v': 'param.gen.v', 'conges.ann.m': 'param.gen.m', 'param.sauv.v': 'param.gen.v', 'param.sauv.exp': 'param.gen.v' }; /* parties sensibles : jamais héritées d'un réglage « tout l'onglet » (réservées à l'administrateur tant qu'elles ne sont pas cochées) */
  function res(u, key, noPerson) {
    let path = key.split('.').map((_, i, a) => a.slice(0, i + 1).join('.')).reverse();
    if (EXPLICIT.some(e => key.startsWith(e + '.'))) path = path.filter(k => k.split('.').length > 1);
    if (!noPerson) { const G = persG(u); for (const k of path) { const o = G[k]; if (overOk(o)) return o.v; } }
    const G = profG(u.role); for (const k of path) if (k in G) return G[k];
    if (FALLBACK[key]) return res(u, FALLBACK[key], noPerson);
    return false;
  }
  /* une action ajoutée après coup et jamais réglée dans un profil prend le niveau habituel de la partie (pas de perte d'accès) */
  function decided(u, key, noPerson) {
    let path = key.split('.').map((_, i, a) => a.slice(0, i + 1).join('.')).reverse();
    if (EXPLICIT.some(e => key.startsWith(e + '.'))) path = path.filter(k => k.split('.').length > 1);
    if (!noPerson) { const G = persG(u); if (path.some(k => overOk(G[k]))) return true; }
    const G = profG(u.role); return path.some(k => k in G);
  }
  function canU(u, key, noPerson) {
    if (!u) return false; if (u.role === 'admin') return true;
    const n = key.split('.');
    if (n.length === 1) { const t = TAB[key]; return !!t && t.parts.some(p => p.k !== 'ann' && canU(u, key + '.' + p.k, noPerson)); } /* les anneaux seuls n'ouvrent pas l'onglet */
    if (n.length === 2) return res(u, key + '.v', noPerson);
    if (n[2] !== 'v' && !res(u, n[0] + '.' + n[1] + '.v', noPerson)) return false;
    const p = PART[n[0] + '.' + n[1]];
    if (p && !EXPLICIT.includes(p.key) && !B[n[2]] && p.x.some(x => x[0] === n[2]) && !decided(u, key, noPerson)) return Math.max(0, ...(MODP[p.mod] || [p]).map(q => baseLvl(u, q.key, noPerson))) >= need(p, n[2]);
    return res(u, key, noPerson);
  }
  function partLvl(u, key, noPerson) {
    const p = PART[key]; if (!p) return 0; if (u.role === 'admin') return 3; if (!canU(u, key + '.v', noPerson)) return 0;
    if (p.min) return 3;
    const has = a => p.acts.includes(a) && canU(u, key + '.' + a, noPerson);
    return has('s') ? 3 : has('a') || has('m') || p.x.some(x => (x[2] ?? 3) >= 2 && canU(u, key + '.' + x[0], noPerson)) ? 2 : 1;
  }
  /* niveau d'une partie d'après Voir / Ajouter / Modifier / Supprimer seulement (sert de valeur par défaut aux actions jamais réglées) */
  function baseLvl(u, key, noPerson) {
    const p = PART[key]; if (!p) return 0; if (u.role === 'admin') return 3; if (!res(u, key + '.v', noPerson)) return 0; if (p.min) return 3;
    const has = a => p.acts.includes(a) && res(u, key + '.' + a, noPerson);
    return has('s') ? 3 : has('a') || has('m') ? 2 : 1;
  }
  /* niveau 0-3 : clé de module (« ronde », « o_epi »…), d'onglet ou de partie (« ronde.hist ») */
  function lvlU(u, k, noPerson) {
    if (!u) return 0; if (u.role === 'admin') return 3;
    if (PART[k]) return partLvl(u, k, noPerson);
    if (MODP[k]) return Math.max(0, ...MODP[k].map(p => partLvl(u, p.key, noPerson)));
    if (TAB[k]) return Math.max(0, ...TAB[k].parts.map(p => partLvl(u, k + '.' + p.k, noPerson)));
    return 0;
  }

  /* ---------- enregistrement : cases + niveaux par module recalculés pour la base ---------- */
  function deriveProf(code) { const pr = C.PROF()[code]; if (!pr || code === 'admin') return; const G = profG(code); pr.d._g = G; delete pr._gc; const fake = { role: code, over: {} }; C.MODS.forEach(([m]) => { pr.d[m] = lvlU(fake, m, true); }); }
  function derivePers(u) {
    const o = u.over = u.over || {}; const G = persG(u); o._g = G; delete u._gc;
    C.MODS.forEach(([m]) => {
      const ps = MODP[m] || [], keys = Object.keys(G).filter(k => ps.some(p => k === p.t || k === p.key || k.startsWith(p.key + '.')));
      if (!keys.length) { delete o[m]; return; }
      const fins = keys.map(k => G[k].fin); o[m] = { l: lvlU(u, m), fin: fins.some(f => !f) ? null : fins.sort()[0] };
    });
  }
  function setProf(code, key, v) { const G = profG(code); if (v == null) delete G[key]; else G[key] = v; deriveProf(code); }
  function setPers(u, key, v, fin) { const G = persG(u); if (v == null) delete G[key]; else G[key] = { v, fin: fin ?? G[key]?.fin ?? null }; derivePers(u); }
  function setFin(u, tab, fin) { const G = persG(u); Object.keys(G).forEach(k => { if (k === tab || k.startsWith(tab + '.')) G[k].fin = fin || null; }); derivePers(u); }
  function resetProf(code, levels) { const pr = C.PROF()[code]; pr.d = { ...levels }; delete pr._gc; deriveProf(code); }
  /* migration unique : écrit les cases converties (administrateur) */
  function migrate(USERS) {
    let ch = false; Object.keys(C.PROF()).forEach(code => { if (code !== 'admin' && !C.PROF()[code].d._g) { deriveProf(code); ch = true; } });
    USERS.forEach(u => { if (u.role !== 'admin' && !(u.over || {})._g) { derivePers(u); ch = true; } }); return ch;
  }

  /* ---------- écran ---------- */
  const SYM = { 1: '✓', 0: '✕' };
  function cell(mode, id, key, explicit, eff, ed, title) {
    const st = explicit == null ? 'i' : explicit ? 'y' : 'n';
    return `<button type="button" class="tri t-${st} ${eff ? 'e-y' : 'e-n'}" data-dr="${mode}|${id}|${key}" ${ed ? '' : 'disabled'} title="${title} : ${st === 'i' ? 'hérité (' + (eff ? 'autorisé' : 'refusé') + ')' : st === 'y' ? 'autorisé' : 'refusé'}" aria-label="${title}">${st === 'i' ? (eff ? '✓' : '✕') : SYM[+explicit]}</button>`;
  }
  function treeHTML(mode, id, ed, open = []) {
    const u = mode === 'p' ? { role: id, over: {} } : C.USERS().find(x => x.id === id), G = mode === 'p' ? profG(id) : persG(u), noP = mode === 'p';
    const ex = k => { const o = G[k]; return o == null ? null : mode === 'p' ? o : o.v; };
    const expd = k => mode === 'u' && G[k] && !overOk(G[k]);
    return `<div class="drleg mut">Cliquez une case pour passer de <span class="tri t-i e-y">✓</span> hérité à <span class="tri t-y e-y">✓</span> autorisé puis <span class="tri t-n e-n">✕</span> refusé. Une case héritée (pâle) reprend la case du dessus${mode === 'u' ? ', puis le profil' : ''}.</div>` + TREE.map(t => {
      const nOk = t.parts.filter(p => canU(u, t.k + '.' + p.k, noP)).length, fins = Object.keys(G).filter(k => k === t.k || k.startsWith(t.k + '.')), finV = mode === 'u' && fins.length ? G[fins[0]].fin || '' : '';
      return `<details class="drt" data-drt="${t.k}" ${open.includes(t.k) ? 'open' : ''}><summary>${cell(mode, id, t.k, ex(t.k), canU(u, t.k, noP), ed, t.l)}<b>${t.l}</b><span class="mut">${nOk}/${t.parts.length} partie(s)${fins.length && mode === 'u' ? ` · ${fins.length} exception(s)` : ''}</span></summary>
        ${mode === 'u' && fins.length ? `<label class="drfin">Exceptions de cet onglet jusqu'au <input type="date" data-drf="${id}|${t.k}" value="${esc(finV)}" ${ed ? '' : 'disabled'}> ${fins.some(expd) ? '<span class="tag s-retard">expirée</span>' : ''}</label>` : ''}
        <div class="scroll"><table class="drtab"><thead><tr><th>Partie</th>${Object.values(B).map(b => `<th>${b[0]}</th>`).join('')}<th>Autres actions</th></tr></thead><tbody>${t.parts.map(p => { const pk = t.k + '.' + p.k;
          return `<tr><th>${cell(mode, id, pk, ex(pk), canU(u, pk, noP), ed, p.l)} ${esc(p.l)}</th>${Object.keys(B).map(a => `<td>${p.acts.includes(a) ? cell(mode, id, pk + '.' + a, ex(pk + '.' + a), canU(u, pk + '.' + a, noP), ed, p.l + ' › ' + B[a][0]) : '<span class="mut">—</span>'}</td>`).join('')}
            <td class="drx">${p.x.map(x => `<span>${cell(mode, id, pk + '.' + x[0], ex(pk + '.' + x[0]), canU(u, pk + '.' + x[0], noP), ed, p.l + ' › ' + x[1])} ${esc(x[1])}</span>`).join('') || '<span class="mut">—</span>'}</td></tr>`; }).join('')}</tbody></table></div></details>`;
    }).join('');
  }
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const label = key => { const n = key.split('.'), t = TAB[n[0]], p = n[1] && PART[n[0] + '.' + n[1]]; return [t?.l, p?.l, n[2] && p ? aLbl(p, n[2]) : null].filter(Boolean).join(' › '); };
  /* clic sur une case : hérité → autorisé → refusé → hérité */
  function click(btn) {
    const [mode, id, key] = btn.dataset.dr.split('|');
    if (mode === 'p') { const G = profG(id), cur = key in G ? G[key] : null, nx = cur == null ? true : cur ? false : null; setProf(id, key, nx); C.log('Droit de profil modifié', `${C.PROF()[id].n} · ${label(key)} → ${nx == null ? 'hérité' : nx ? 'autorisé' : 'refusé'}`); }
    else { const u = C.USERS().find(x => x.id === id), G = persG(u), cur = G[key] ? G[key].v : null, nx = cur == null ? true : cur ? false : null, t = key.split('.')[0], fin = Object.keys(G).filter(k => k === t || k.startsWith(t + '.')).map(k => G[k].fin)[0] ?? null;
      setPers(u, key, nx, fin); C.log('Droit particulier modifié', `${u.nom} · ${label(key)} → ${nx == null ? 'selon le profil' : nx ? 'autorisé' : 'refusé'}`); }
  }
  const openOf = root => [...(root?.querySelectorAll('details.drt[open]') || [])].map(d => d.dataset.drt);
  const nEx = u => Object.keys(persG(u)).filter(k => overOk(persG(u)[k])).length;
  /* B3.29 : cadre « Congés » séparé du Planning — on recopie une fois les anciennes cases plan.conges.* (tout le monde garde « Mes congés ») */
  function migrateConges(USERS) {
    let ch = false; const MAP = [['plan.conges.val', ['conges.val.v', 'conges.val.ok']], ['plan.conges.autres', ['conges.enc.v', 'conges.enc.ok']], ['plan.conges.tout', ['conges.tout.v']], ['plan.conges.soldes', ['conges.sol.v', 'conges.sol.m']]];
    Object.keys(C.PROF()).forEach(code => { if (code === 'admin') return; const pr = C.PROF()[code]; if (!pr.d._g) return; const G = pr.d._g; if (Object.keys(G).some(k => k === 'conges' || k.startsWith('conges.'))) return;
      G['conges.mes.v'] = true; MAP.forEach(([o, ks]) => { if (G[o] === true) ks.forEach(k => G[k] = true); }); deriveProf(code); ch = true; }); /* seules les cases cochées explicitement sont recopiées */
    USERS.forEach(u => { if (u.role === 'admin') return; const G = (u.over || {})._g; if (!G || Object.keys(G).some(k => k.startsWith('conges.'))) return; let any = false;
      MAP.forEach(([o, ks]) => { const x = G[o]; if (x) { ks.forEach(k => G[k] = { v: x.v, fin: x.fin || null }); any = true; } }); if (any) { derivePers(u); ch = true; } });
    return ch;
  }
  /* B3.31 : droits Congés par onglet et par portée ; recopie depuis B3.29 (une seule fois par profil) */
  function migrateConges2(USERS) {
    let ch = false; const DER = G => { if (Object.keys(G).some(k => k.startsWith('conges.cal') || k.startsWith('conges.reg'))) return false; let any = false; const on = k => G[k] && (G[k] === true || G[k].v === true), put = (k, src) => { G[k] = src === true ? true : { v: true, fin: src.fin || null }; any = true; };
      if (on('conges.mes.v')) { put('conges.sol.v', G['conges.mes.v']); put('conges.sol.moi', G['conges.mes.v']); }
      if (on('conges.val.ok') || on('conges.enc.ok')) { const s = G['conges.val.ok'] || G['conges.enc.ok']; ['conges.cal.v', 'conges.cal.moi', 'conges.cal.equipe', 'conges.cal.resp'].forEach(k => put(k, s)); }
      if (on('conges.tout.v')) { ['conges.tous.v', 'conges.cal.v', 'conges.cal.tous', 'conges.cal.moi', 'conges.cal.equipe', 'conges.cal.resp', 'conges.sol.equipe', 'conges.sol.tous'].forEach(k => put(k, G['conges.tout.v'])); }
      if (on('conges.sol.m')) { ['conges.sol.v', 'conges.sol.moi', 'conges.sol.equipe', 'conges.sol.tous', 'conges.reg.v', 'conges.reg.m'].forEach(k => put(k, G['conges.sol.m'])); }
      return any; };
    Object.keys(C.PROF()).forEach(code => { if (code === 'admin') return; const pr = C.PROF()[code]; if (pr.d._g && DER(pr.d._g)) { deriveProf(code); ch = true; } });
    USERS.forEach(u => { if (u.role === 'admin') return; const G = (u.over || {})._g; if (G && DER(G)) { derivePers(u); ch = true; } });
    return ch;
  }
  return { setProf, setPers, persG, TREE, PART, init, can: canU, lvl: lvlU, treeHTML, click, setFin, migrate, migrateConges, migrateConges2, resetProf, openOf, nEx, label, derivePers, deriveProf };
})();
