/* Mini GMAO · B3.49 · Anneaux de choix de l'Outillage
   Un clic sur une liste courte (8 choix ou moins) ouvre un anneau à la place de la liste déroulante.
   Réglable dans Outillage › Réglages › Anneaux : anneau oui / non par champ, couleur, icône et ordre de chaque choix.
   Au clavier : Entrée ouvre l'anneau, flèches et Entrée pour choisir. Au-delà de 8 choix, la liste classique reste. */
window.OUTR = (() => {
  const MAX = 8;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /* champ (id de la liste) → [groupe de choix, libellé, écran] */
  const F = {
    e_usage: ['usage', 'Usage', 'Fiche matériel'], e_etat: ['etat', 'État', 'Fiche matériel'], e_orig: ['origine', 'Origine', 'Fiche matériel'], e_lieu: ['lieu', 'Lieu de stockage', 'Fiche matériel'], e_motif: ['motif', 'Motif de sortie', 'Fiche matériel'], e_tva: ['tva', 'TVA', 'Fiche matériel'],
    m_type: ['mvt', 'Type de mouvement', 'Mouvements de stock'], m_lieu: ['lieu', 'Lieu', 'Mouvements de stock'], m_or: ['origine', 'Origine', 'Mouvements de stock'], m_tva: ['tva', 'TVA', 'Mouvements de stock'], t_de: ['lieu', 'Transfert : depuis', 'Mouvements de stock'], t_vers: ['lieu', 'Transfert : vers', 'Mouvements de stock'],
    a_type: ['type', 'Type', 'Fiche article'], a_suivi: ['suivi', 'Suivi', 'Fiche article'], a_cat: ['cat', 'Catégorie', 'Fiche article'], a_scat: ['scat', 'Sous-catégorie', 'Fiche article'], a_fam: ['fam', 'Famille métier', 'Fiche article'], a_sfam: ['sfam', 'Sous-famille', 'Fiche article'], a_unite: ['unite', 'Unité', 'Fiche article'], a_tva: ['tva', 'TVA', 'Fiche article'], a_etal: ['ouinon', 'Étalonnage requis', 'Fiche article'], a_vca: ['ouinon', 'VCA requise', 'Fiche article'],
    k_t: ['ctype', 'Type de contrôle', 'Autres écrans'], k_r: ['cres', 'Résultat du contrôle', 'Autres écrans'], d_or: ['dorig', 'Origine de la demande', 'Autres écrans'], d_lieu: ['lieu', 'Lieu de livraison', 'Autres écrans'], s_type: ['ltype', 'Type de lieu', 'Autres écrans'], l_fmt: ['fmt', 'Format d\'étiquettes', 'Autres écrans']
  };
  const G = { etat: 'États du matériel', usage: 'Usage', origine: 'Origine', lieu: 'Lieux de stockage', motif: 'Motifs de sortie', tva: 'Taux de TVA', mvt: 'Types de mouvement', type: 'Types d\'article', suivi: 'Suivi', cat: 'Catégories', scat: 'Sous-catégories', fam: 'Familles métier', sfam: 'Sous-familles', unite: 'Unités', ouinon: 'Oui / Non', ctype: 'Types de contrôle', cres: 'Résultats de contrôle', dorig: 'Origines des demandes', ltype: 'Types de lieu', fmt: 'Formats d\'étiquettes' };
  const DEF = {
    etat: { 'Bon': ['#22c55e', '✓'], 'À réparer': ['#f59e0b', '🔧'], 'Hors service': ['#ef4444', '⛔'], 'Perdu': ['#94a3b8', '❓'], 'Cassé': ['#ef4444', '💥'] },
    usage: { 'Individuel': ['#C7B8FF', '👤'], 'Commun': ['#5CFFD0', '👥'] }, origine: { 'Neuf': ['#5CFFD0', '✨'], 'Récupération': ['#9EF5DA', '♻️'] },
    ouinon: { '1': ['#22c55e', '✓'], '0': ['#94a3b8', '✕'] }, suivi: { 'unite': ['#C7B8FF', '🔢'], 'quantite': ['#FFB8D9', '📦'] },
    mvt: { 'Entrée achat': ['#22c55e', '🛒'], 'Entrée récupération': ['#9EF5DA', '♻️'], 'Retour': ['#7dd3fc', '↩️'], 'Sortie intervention': ['#C7B8FF', '🔧'], 'Sortie ronde': ['#FFB8D9', '🔄'], 'Sortie manuelle': ['#FDE68A', '📤'], 'Perte': ['#94a3b8', '❓'], 'Rebut': ['#ef4444', '🗑️'] },
    type: { 'Outil': ['#C7B8FF', '🔨'], 'Appareil de mesure': ['#7dd3fc', '📏'], 'EPI': ['#FDE68A', '🦺'], 'EPC': ['#f59e0b', '🚧'], 'Consommable': ['#FFB8D9', '📦'], 'Pièce de rechange': ['#9EF5DA', '⚙️'] },
    cres: { 'Conforme': ['#22c55e', '✓'], 'Non conforme': ['#ef4444', '✕'], 'Réparé': ['#f59e0b', '🔧'] },
    ctype: { 'Étalonnage': ['#7dd3fc', '📏'], 'VCA': ['#FDE68A', '🦺'], 'Contrôle EPC': ['#f59e0b', '🚧'], 'Contrôle EPI': ['#FFB8D9', '🦺'], 'Autre': ['#C7B8FF', '•'] },
    motif: { 'Rebut': ['#ef4444', '🗑️'], 'Perte': ['#94a3b8', '❓'], 'Vol': ['#ef4444', '🚨'], 'Vente': ['#22c55e', '💶'], 'Retour fournisseur': ['#7dd3fc', '↩️'] },
    ltype: { 'Magasin': ['#5CFFD0', '🏬'], 'Atelier': ['#C7B8FF', '🛠️'], 'Camionnette': ['#FDE68A', '🚐'], 'Armoire': ['#FFB8D9', '🗄️'], 'Local technique': ['#7dd3fc', '🔌'] }
  };
  const PAL = ['#5CFFD0', '#C7B8FF', '#FFB8D9', '#9EF5DA', '#7dd3fc', '#FDE68A', '#fca5a5', '#a78bfa'];
  const ICONS = ['✓', '✕', '⚠️', '⛔', '❓', '🔧', '🔨', '🛠️', '⚙️', '📏', '🦺', '🚧', '📦', '🛒', '♻️', '✨', '↩️', '📤', '🔄', '🗑️', '👤', '👥', '🏬', '🏠', '🚐', '🗄️', '🔌', '⚡', '💧', '🔥', '❄️', '🌡️', '💶', '🚨', '⭐', '•'];
  const OP = () => (window.OUT2 && OUT2.ready() ? (OUT2._x().OP().anneaux || {}) : {});
  const save = o => { const x = OUT2._x(); x.setOP({ anneaux: { ...OP(), ...o } }); };
  const enabled = () => OP().on !== false;
  const fieldOn = id => !(OP().off || {})[id];
  const styleOf = (g, v, lab, i) => { const s = ((OP().st || {})[g] || {})[v], d = (DEF[g] || {})[v]; return { c: (s && s.c) || (d && d[0]) || PAL[i % PAL.length], i: (s && s.i) || (d && d[1]) || String(lab || v || '•').replace(/^[^A-Za-zÀ-ÿ0-9]+/, '').slice(0, 2) || '•' }; };
  const ordered = (g, opts) => { const o = (OP().ord || {})[g] || []; return opts.slice().sort((a, b) => { const ia = o.indexOf(a.v), ib = o.indexOf(b.v); return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib); }); };
  const inOut = () => document.body.classList.contains('owide') || !!document.querySelector('#main #otc');
  function eligible(sel) {
    if (!sel || sel.tagName !== 'SELECT' || sel.multiple || !enabled() || !inOut()) return false;
    if (!sel.closest('#modal,#main')) return false;
    if (sel.id && !fieldOn(sel.id)) return false;
    const n = [...sel.options].filter(o => o.value !== '' && !o.disabled).length;
    return n >= 2 && n <= MAX;
  }
  const groupOf = sel => (F[sel.id] || ['autre:' + (sel.id || 'liste')])[0];
  const labelOf = sel => { const f = F[sel.id]; if (f) return f[1]; const l = sel.id && document.querySelector(`label[for="${sel.id}"]`); return l ? l.textContent.replace(/\s*\*$/, '') : 'Choisir'; };
  let open = null;
  function close() { const r = document.querySelector('.prs-ring.o4'); if (r) r.remove(); open = null; }
  function show(sel, x, y, preview) {
    close();
    const g = preview ? preview.g : groupOf(sel), title = preview ? preview.t : labelOf(sel);
    let opts = preview ? preview.opts : [...sel.options].filter(o => !o.disabled).map(o => ({ v: o.value, lab: o.textContent.trim() }));
    const blank = opts.find(o => o.v === ''); opts = ordered(g, opts.filter(o => o.v !== ''));
    const items = opts.map((o, i) => ({ ...o, ...styleOf(g, o.v, o.lab, i) }));
    if (blank && !preview) items.push({ v: '', lab: blank.lab || 'Aucun', c: '#64748b', i: '∅' });
    const N = items.length, rad = Math.max(112, Math.min(170, 26 * N)), S = 2 * rad + 150, c0 = S / 2, cur = preview ? null : sel.value;
    const el = document.createElement('div'); el.className = 'prs-ring o4'; el.style.width = el.style.height = S + 'px';
    el.innerHTML = `<div class="prs-rt">${esc(title)}</div><div class="prs-rbg" style="--r:${rad + 70}px"></div><div class="prs-rorb" style="--r:${rad}px"></div>` + items.map((it, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / N, dx = Math.round(rad * Math.cos(a)), dy = Math.round(rad * Math.sin(a));
      return `<button type="button" class="prs-ball${it.v === cur ? ' cur' : ''}" role="menuitemradio" aria-checked="${it.v === cur}" style="--x:${dx}px;--y:${dy}px;--c:${esc(it.c)};--d:${i * 22}ms" data-v="${esc(it.v)}" title="${esc(it.lab)}"><span class="ic">${esc(String(it.i).slice(0, 3))}</span><span class="lb">${esc(String(it.lab).slice(0, 18))}</span></button>`; }).join('')
      + `<button type="button" class="prs-ball prs-core" style="--x:0px;--y:0px;--c:#9B5CFF;--d:0ms" data-x="1" aria-label="Fermer"><span class="ic">✕</span></button>`;
    el.setAttribute('role', 'menu'); el.setAttribute('aria-label', title);
    const vis = rad + 70, small = Math.min(innerWidth, innerHeight) < 700, k = small ? Math.min(1, Math.min(320, 0.88 * Math.min(innerWidth, innerHeight)) / (2 * vis)) : 1;
    if (small) { x = innerWidth / 2; y = innerHeight / 2; }
    if (k < 1) { el.style.transform = `scale(${k.toFixed(3)})`; el.style.transformOrigin = '50% 50%'; el.classList.add('sm'); }
    const hv = vis * k, cx = Math.min(Math.max(hv + 4, x), innerWidth - hv - 4), cy = Math.min(Math.max(hv + 4, y), innerHeight - hv - 4);
    el.style.left = (cx - c0) + 'px'; el.style.top = (cy - c0) + 'px';
    document.body.appendChild(el); open = sel; requestAnimationFrame(() => el.classList.add('on'));
    el.addEventListener('click', ev => { ev.stopPropagation(); const b = ev.target.closest('.prs-ball'); if (!b || b.dataset.x) return close();
      if (!preview && b.dataset.v !== undefined) { sel.value = b.dataset.v; sel.dispatchEvent(new Event('input', { bubbles: true })); sel.dispatchEvent(new Event('change', { bubbles: true })); later(); const bt = sel.nextElementSibling; try { (bt && bt.classList.contains('o4btn') ? bt : sel).focus({ preventScroll: true }); } catch (e) { /* */ } }
      close(); });
    el.addEventListener('keydown', ev => { if (ev.key === 'Escape') { ev.preventDefault(); close(); try { const bt = sel && sel.nextElementSibling; (bt && bt.classList.contains('o4btn') ? bt : sel).focus(); } catch (e) { /* */ } return; }
      const B = [...el.querySelectorAll('.prs-ball:not(.prs-core)')], i = B.indexOf(document.activeElement); if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(ev.key)) { ev.preventDefault(); const d = ['ArrowRight', 'ArrowDown'].includes(ev.key) ? 1 : -1; (B[(i + d + B.length) % B.length] || B[0]).focus(); } });
    setTimeout(() => (el.querySelector('.prs-ball.cur') || el.querySelector('.prs-ball'))?.focus({ preventScroll: true }), 60);
  }
  /* B3.50 : la liste éligible est remplacée par un bouton qui ouvre l'anneau.
     (Safari sur iPad / iPhone et certains Android ouvrent leur propre liste avant que l'application puisse l'intercepter.)
     La liste reste dans la page, cachée : sa valeur et ses événements « change » ne changent pas. */
  document.addEventListener('pointerdown', ev => { if (document.querySelector('.prs-ring.o4') && !ev.target.closest('.prs-ring.o4')) close(); }, true);
  const btnHtml = sel => { const o = sel.options[sel.selectedIndex], v = o ? o.value : '', lab = o ? o.textContent.trim() : '', g = groupOf(sel), idx = [...sel.options].filter(x => x.value !== '').findIndex(x => x.value === v), s = v === '' ? { c: 'transparent', i: '' } : styleOf(g, v, lab, Math.max(0, idx));
    return `${v === '' ? '<span class="o4bd o4be" aria-hidden="true">◌</span>' : `<span class="o4bd" style="--c:${esc(s.c)}" aria-hidden="true">${esc(String(s.i).slice(0, 3))}</span>`}<span class="o4bl">${esc(lab || 'Choisir…')}</span><span class="o4bc" aria-hidden="true">◎</span>`; };
  function enhance(sel) {
    let b = sel.nextElementSibling && sel.nextElementSibling.classList && sel.nextElementSibling.classList.contains('o4btn') ? sel.nextElementSibling : null;
    const ok = eligible(sel);
    if (!ok) { if (b) b.remove(); if (sel.dataset.o4) { sel.style.display = ''; delete sel.dataset.o4; } return; }
    if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = 'o4btn'; b.setAttribute('aria-haspopup', 'menu'); sel.after(b); sel.dataset.o4 = '1'; sel.style.display = 'none';
      b.addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); if (b.disabled) return; const r = b.getBoundingClientRect(); show(sel, r.left + Math.min(r.width / 2, 160), r.top + r.height / 2); });
      if (sel.id) { b.id = sel.id + '__o4'; const l = document.querySelector(`label[for="${sel.id}"]`); if (l) { l.htmlFor = b.id; b.setAttribute('aria-label', l.textContent.replace(/\s*\*$/, '')); } } }
    b.disabled = sel.matches(':disabled');
    const h = btnHtml(sel); if (b.innerHTML !== h) b.innerHTML = h;
  }
  let sch = 0;
  function scan() { sch = 0; document.querySelectorAll('#modal select, #main select').forEach(enhance); document.querySelectorAll('.o4btn').forEach(b => { const s = b.previousElementSibling; if (!s || s.tagName !== 'SELECT') b.remove(); }); }
  const later = () => { if (!sch) sch = requestAnimationFrame(scan); };
  new MutationObserver(later).observe(document.body, { childList: true, subtree: true });
  ['change', 'input', 'click', 'keyup'].forEach(t => document.addEventListener(t, later, true));
  /* après un choix dans l'anneau, le bouton reprend le focus */
  /* ---------- Réglages › Anneaux ---------- */
  const st = { g: 'etat' };
  function valuesOf(g) {
    const x = OUT2._x(), L = t => x.D.LIS.filter(l => l.type === t && l.actif !== false).sort((a, b) => (a.ordre || 0) - (b.ordre || 0) || a.fr.localeCompare(b.fr, 'fr')).map(l => ({ v: l.fr, lab: l.fr }));
    const A = a => a.map(v => Array.isArray(v) ? { v: v[0], lab: v[1] } : { v, lab: v });
    switch (g) {
      case 'etat': return L('etat'); case 'motif': return L('motif'); case 'tva': return L('tva'); case 'unite': return L('unite'); case 'cat': return L('categorie'); case 'scat': return L('sous_categorie'); case 'fam': return L('famille'); case 'sfam': return L('sous_famille');
      case 'lieu': return x.D.LST.filter(l => l.actif !== false).map(l => ({ v: l.id, lab: l.nom }));
      case 'usage': return A(['Individuel', 'Commun']); case 'origine': return A(['Neuf', 'Récupération']); case 'ouinon': return A([['1', 'Oui'], ['0', 'Non']]); case 'suivi': return A([['unite', 'À l\'unité'], ['quantite', 'En quantité']]);
      case 'mvt': return A(['Entrée achat', 'Entrée récupération', 'Retour', 'Sortie intervention', 'Sortie ronde', 'Sortie manuelle', 'Perte', 'Rebut']);
      case 'type': return A(['Outil', 'Appareil de mesure', 'EPI', 'EPC', 'Consommable', 'Pièce de rechange']); case 'ctype': return A(['Étalonnage', 'VCA', 'Contrôle EPC', 'Contrôle EPI', 'Autre']); case 'cres': return A(['Conforme', 'Non conforme', 'Réparé']);
      case 'dorig': return A(['Manuel', 'Stock sous le seuil', 'Besoin à 8 semaines', 'Casse ou perte', 'EPI à renouveler', 'Intervention', 'Ronde', 'Scan magasin']); case 'ltype': return A(['Magasin', 'Atelier', 'Camionnette', 'Armoire', 'Local technique']);
      case 'fmt': return A([['a4-3x8', 'A4 3 × 8'], ['a4-4x10', 'A4 4 × 10'], ['roll-62', 'Rouleau 62 mm']]);
    }
    return [];
  }
  function regAnneaux() {
    const x = OUT2._x(), ed = x.canReg(), o = OP(), scr = {};
    Object.entries(F).forEach(([id, [g, lab, s]]) => (scr[s] = scr[s] || []).push([id, g, lab]));
    const vals = ordered(st.g, valuesOf(st.g)), many = vals.length > MAX;
    return `<div class="card"><div class="row" style="gap:10px;flex-wrap:wrap"><h3 style="margin:0">Anneaux de choix</h3><span class="sp"></span><label class="row" style="min-height:44px"><input type="checkbox" id="o4on" ${enabled() ? 'checked' : ''} ${ed ? '' : 'disabled'} style="width:22px;height:22px"> Anneaux activés</label></div>
      <p class="mut">Un clic sur une liste de ${MAX} choix ou moins ouvre un anneau à la place de la liste déroulante. Au-delà de ${MAX} choix, la liste classique reste. Au clavier : Tab jusqu'au champ, Entrée pour ouvrir l'anneau, flèches pour choisir, Échap pour fermer.</p></div>
      <div class="card"><h3>Anneau oui / non par champ</h3><div class="o4fields">${Object.entries(scr).map(([s, L]) => `<div><div class="mut" style="font-weight:600;margin:8px 0 4px">${esc(s)}</div>${L.map(([id, g, lab]) => `<label class="row" style="min-height:40px;gap:8px"><input type="checkbox" data-o4f="${id}" ${fieldOn(id) ? 'checked' : ''} ${ed ? '' : 'disabled'} style="width:20px;height:20px"> ${esc(lab)} <button type="button" class="lnk mut" data-o2="o4g" data-k="${g}" style="font-size:13px">choix ›</button></label>`).join('')}</div>`).join('')}</div>
        <p class="mut">Les autres listes courtes de l'Outillage (filtres, réception, inventaire…) utilisent aussi l'anneau, avec les couleurs par défaut.</p></div>
      <div class="card" id="o4cfg"><div class="row" style="gap:10px;flex-wrap:wrap"><h3 style="margin:0">Couleur, icône et ordre des choix</h3><span class="sp"></span><select id="o4g" aria-label="Groupe de choix">${x.opt(Object.entries(G).map(([k, l]) => [k, l]), st.g)}</select><button type="button" class="btn sec s" data-o2="o4prev">Aperçu</button></div>
        ${many ? `<div class="alert w">${vals.length} choix : au-delà de ${MAX}, cette liste s'affiche en liste classique (les couleurs servent quand il y en a ${MAX} ou moins, par exemple les sous-catégories d'une catégorie).</div>` : ''}
        <div class="list" style="margin-top:8px">${vals.map((v, i) => { const s = styleOf(st.g, v.v, v.lab, i); return `<div class="item" style="cursor:default;display:flex;gap:10px;align-items:center;flex-wrap:wrap">
          <span class="o4dot" style="--c:${esc(s.c)}">${esc(s.i)}</span><b style="flex:1;min-width:120px">${esc(v.lab)}</b>
          <input type="color" data-o4c="${esc(v.v)}" value="${esc(/^#[0-9a-f]{6}$/i.test(s.c) ? s.c : '#5cffd0')}" ${ed ? '' : 'disabled'} aria-label="Couleur ${esc(v.lab)}" style="width:44px;height:40px;border:1px solid var(--line);border-radius:10px;background:var(--card);padding:2px">
          <select data-o4i="${esc(v.v)}" ${ed ? '' : 'disabled'} aria-label="Icône ${esc(v.lab)}" style="min-height:40px;border:1px solid var(--line);border-radius:10px;background:var(--card);padding:4px 8px">${[...new Set([s.i, ...ICONS])].map(ic => `<option ${ic === s.i ? 'selected' : ''}>${esc(ic)}</option>`).join('')}</select>
          ${ed ? `<button type="button" class="btn sec s" data-o2="o4up" data-k="${esc(v.v)}" ${i ? '' : 'disabled'} aria-label="Monter">▲</button><button type="button" class="btn sec s" data-o2="o4dn" data-k="${esc(v.v)}" ${i < vals.length - 1 ? '' : 'disabled'} aria-label="Descendre">▼</button>` : ''}</div>`; }).join('') || '<p class="mut">Aucune valeur : ajoutez-en dans Réglages › Listes.</p>'}</div>
        ${ed ? '<div class="row" style="margin-top:10px"><button type="button" class="btn sec s" data-o2="o4rst">Revenir aux couleurs par défaut</button></div>' : ''}</div>`;
  }
  function bind() {
    const x = OUT2._x(), $ = s => document.querySelector(s);
    const on = $('#o4on'); if (on) on.onchange = () => { save({ on: on.checked }); x.rer(); };
    document.querySelectorAll('[data-o4f]').forEach(i => { i.onchange = () => { const off = { ...(OP().off || {}) }; if (i.checked) delete off[i.dataset.o4f]; else off[i.dataset.o4f] = true; save({ off }); }; });
    const g = $('#o4g'); if (g) g.onchange = () => { st.g = g.value; x.rer(); };
    const setSt = (v, k, val) => { const all = { ...(OP().st || {}) }, gg = { ...(all[st.g] || {}) }, cur = { ...(gg[v] || {}) }; cur[k] = val; gg[v] = cur; all[st.g] = gg; save({ st: all }); };
    document.querySelectorAll('[data-o4c]').forEach(i => { i.onchange = () => { setSt(i.dataset.o4c, 'c', i.value); x.rer(); }; });
    document.querySelectorAll('[data-o4i]').forEach(i => { i.onchange = () => { setSt(i.dataset.o4i, 'i', i.value); x.rer(); }; });
  }
  function click(k, b) {
    const x = OUT2._x();
    if (k === 'o4g') { st.g = b.dataset.k; x.rer(); setTimeout(() => document.getElementById('o4cfg')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); return true; }
    if (k === 'o4prev') { const r = b.getBoundingClientRect(); show(null, r.left + r.width / 2, r.top + 220, { g: st.g, t: G[st.g], opts: valuesOf(st.g).slice(0, MAX) }); return true; }
    if (k === 'o4up' || k === 'o4dn') { const vals = ordered(st.g, valuesOf(st.g)).map(v => v.v), i = vals.indexOf(b.dataset.k), j = i + (k === 'o4up' ? -1 : 1); if (i < 0 || j < 0 || j >= vals.length) return true; [vals[i], vals[j]] = [vals[j], vals[i]]; save({ ord: { ...(OP().ord || {}), [st.g]: vals } }); x.rer(); return true; }
    if (k === 'o4rst') { if (!window.confirm('Revenir aux couleurs, icônes et ordre par défaut pour « ' + G[st.g] + ' » ?')) return true; const all = { ...(OP().st || {}) }, ord = { ...(OP().ord || {}) }; delete all[st.g]; delete ord[st.g]; save({ st: all, ord }); x.rer(); return true; }
    return false;
  }
  return { regAnneaux, bind, click, close, scan, _show: show, _eligible: eligible };
})();
