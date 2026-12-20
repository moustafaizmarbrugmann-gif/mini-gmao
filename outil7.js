/* Mini GMAO · Outillage V4 (B3.56)
   - panier de commande : plusieurs articles d'un coup, par scan, par recherche (catalogue, stock, techniciens, catalogues fournisseurs) ou en ligne libre
   - liens « Chercher chez Cebeo / Facq… » (adresses réglables)
   - import d'une liste de prix fournisseur (CSV, XLS, XLSX : fichier exporté du webshop Cebeo ou autre) : mise à jour des prix + catalogue fournisseur consultable
   - logo et en-tête sur les documents imprimés (bon de commande, fiche de remise, liste à récupérer, étiquettes) */
window.OUTV = (() => {
  let C = null, $, esc, fr, iso, TODAY, toast;
  const X = () => OUT2._x(), D = () => OUT2._dump();
  const lv = k => X().lv(k);
  function init(ctx) { C = ctx; ({ $, esc, fr, iso, TODAY, toast } = ctx); }
  const on = () => !!(window.OUT2 && OUT2.ready());

  /* ================= logo ================= */
  const LOGO = {
    img: () => (on() && X().OP().logoImg) || null,
    txt: () => (on() && X().OP().logoTxt) || 'CHU Brugmann – Régie technique',
    /* dessine le logo dans un PDF jsPDF, aligné à droite sur xr ; renvoie la largeur utilisée */
    pdf(doc, xr, y, h) { const im = LOGO.img(); if (!im) return 0; try { const p = doc.getImageProperties(im), w = h * p.width / p.height; doc.addImage(im, p.fileType || 'PNG', xr - w, y, w, h); return w; } catch (e) { return 0; } },
    html: () => { const im = LOGO.img(); return `<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #ccc;padding-bottom:6px;margin-bottom:10px"><b>${esc(LOGO.txt())}</b>${im ? `<img src="${im}" alt="" style="height:48px">` : ''}</div>`; }
  };
  function regLogo() {
    const x = X(), o = x.OP(), ed = x.canReg();
    return `<div class="card"><h3>Logo et en-tête des documents</h3><p class="mut">Apparaît sur le bon de commande, la fiche de remise / restitution, la liste à récupérer au départ et les étiquettes (format avec ligne d'en-tête). L'image est réduite à 600 px de large maximum avant d'être enregistrée.</p>
      <div class="o6top" style="align-items:center"><div style="width:220px;max-width:100%;text-align:center">${o.logoImg ? `<img src="${o.logoImg}" alt="Logo" style="max-width:100%;max-height:90px">` : '<div class="phoph" style="height:90px">🖼️<span>Pas de logo</span></div>'}</div>
        <div style="flex:1;min-width:220px"><div class="f2">${x.fld('lg_t', 'Texte d\'en-tête', `<input id="lg_t" value="${esc(o.logoTxt || 'CHU Brugmann – Régie technique')}" ${ed ? '' : 'disabled'}>`, true)}</div>
        ${ed ? `<div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap"><label class="btn sec" style="cursor:pointer">🖼️ ${o.logoImg ? 'Remplacer le logo' : 'Choisir le logo'}<input type="file" id="lg_f" accept="image/png,image/jpeg,image/webp,image/svg+xml" style="display:none"></label>${o.logoImg ? '<button class="btn sec" data-o7="lgDel">Retirer le logo</button>' : ''}<span class="sp"></span><button class="btn" data-o7="lgOk">Enregistrer le texte</button></div>` : ''}</div></div>
      <div id="lg_w" class="mut"></div></div>`;
  }
  function logoFile(f) {
    const img = new Image(); img.onload = () => {
      const k = Math.min(1, 600 / img.width, 240 / img.height), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      let u = c.toDataURL('image/png'); if (u.length > 150000) u = c.toDataURL('image/jpeg', 0.85);
      X().setOP({ logoImg: u }); toast(`Logo enregistré (${Math.round(u.length * 0.75 / 1024)} Ko)`); X().rer();
    }; img.onerror = () => toast('Image illisible'); img.src = URL.createObjectURL(f);
  }

  /* ================= liens de recherche chez les fournisseurs ================= */
  const SHOPS0 = [{ nom: 'Cebeo', url: 'https://www.google.com/search?q=site%3Acebeo.be+{q}' }, { nom: 'Facq', url: 'https://www.google.com/search?q=site%3Afacq.be+{q}' }];
  const shops = () => { const s = on() && X().OP().shops; return Array.isArray(s) && s.length ? s : SHOPS0; };
  const shopUrl = (s, q) => s.url.replace('{q}', encodeURIComponent(q || ''));
  const shopLinks = (q, small) => q ? shops().filter(s => s.url).map(s => `<a class="btn sec ${small ? 's' : ''}" href="${esc(shopUrl(s, q))}" target="_blank" rel="noopener" title="Chercher « ${esc(q)} » chez ${esc(s.nom)}">🔗 ${esc(s.nom)}</a>`).join('') : '';

  /* ================= catalogues fournisseurs (sur cet appareil) ================= */
  const IDB = (() => { let p; const db = () => p || (p = new Promise((ok, ko) => { const r = indexedDB.open('gmao_fourn', 1); r.onupgradeneeded = () => r.result.createObjectStore('cat'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); }));
    const tx = async (mode, f) => { const d = await db(); return new Promise((ok, ko) => { const t = d.transaction('cat', mode), s = t.objectStore('cat'), r = f(s); t.oncomplete = () => ok(r && r.result); t.onerror = () => ko(t.error); }); };
    return { get: k => tx('readonly', s => s.get(k)), put: (k, v) => tx('readwrite', s => s.put(v, k)), del: k => tx('readwrite', s => s.delete(k)), keys: () => tx('readonly', s => s.getAllKeys()) }; })();
  let CATS = null;
  async function loadCats() { if (CATS) return CATS; CATS = {}; try { for (const k of await IDB.keys()) CATS[k] = await IDB.get(k); } catch (e) { /* pas d'IndexedDB */ } return CATS; }
  const norm = v => String(v ?? '').toUpperCase().replace(/[\s.\-\/_]/g, '');
  const num = v => { if (v == null || v === '') return null; if (typeof v === 'number') return v; let s = String(v).replace(/[€\s]/g, ''); if (/,\d{1,4}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/,/g, ''); const n = parseFloat(s); return isNaN(n) ? null : n; };
  const loadXLSX = () => window.XLSX ? Promise.resolve() : new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'xlsx.full.min.js'; s.onload = ok; s.onerror = () => ko(new Error('lecteur Excel indisponible')); document.head.appendChild(s); });
  const GUESS = { r: /^(r[ée]f(\.|[ée]rence)?( ?(fournisseur|article|cebeo|facq))?|artikel ?(nummer|nr|code)?|code ?(article|artikel)?|n° ?(d'?)?article|item|sku|productcode)$/i, d: /d[ée]signation|omschrijving|description|libell|naam|product ?name|benaming/i, p: /prix ?net|netto|net ?price|prix|prijs|price|tarif/i, m: /^(marque|merk|brand)$/i, u: /unit[ée]|eenheid|^unit$|uom|verpakkingseenheid/i, e: /ean|gtin|barcode|code ?barre/i, f: /r[ée]f.*fab|fabr.*(ref|nr|code)|manufacturer|leveranciersref|typenummer/i };
  const FLD = [['r', 'Référence fournisseur *'], ['d', 'Désignation *'], ['p', 'Prix HTVA'], ['m', 'Marque'], ['u', 'Unité'], ['e', 'EAN'], ['f', 'Réf. fabricant']];
  const IMP = {};
  async function readFile(f) {
    await loadXLSX(); let wb;
    if (/\.(csv|txt)$/i.test(f.name)) {
      const buf = await f.arrayBuffer(); let t = new TextDecoder('utf-8').decode(buf); if (t.includes('\uFFFD')) t = new TextDecoder('windows-1252').decode(buf);
      const l1 = t.split(/\r?\n/)[0] || '', cnt = c => l1.split(c).length; const FS = [';', '\t', ','].sort((a, b) => cnt(b) - cnt(a))[0];
      wb = XLSX.read(t, { type: 'string', FS, raw: true });
    } else wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
    const ws = wb.Sheets[wb.SheetNames[0]], rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
    let h = rows.findIndex((r, i) => i < 15 && r.filter(c => typeof c === 'string' && c.trim()).length >= 3); if (h < 0) h = 0;
    const head = rows[h].map(c => String(c).trim()), map = {};
    FLD.forEach(([k]) => { const i = head.findIndex((c, j) => GUESS[k].test(c) && !Object.values(map).includes(j)); if (i >= 0) map[k] = i; });
    if (map.p == null) { const i = head.findIndex(c => /net/i.test(c)); if (i >= 0) map.p = i; }
    Object.assign(IMP, { file: f.name, head, body: rows.slice(h + 1).filter(r => r.some(c => String(c).trim())), map });
  }
  function impRows() { const m = IMP.map, g = (r, k) => m[k] == null ? '' : r[m[k]]; return IMP.body.map(r => ({ r: String(g(r, 'r')).trim(), d: String(g(r, 'd')).trim(), p: num(g(r, 'p')), m: String(g(r, 'm')).trim(), u: String(g(r, 'u')).trim(), e: String(g(r, 'e')).trim(), f: String(g(r, 'f')).trim() })).filter(o => o.r && o.d); }
  function impPlan() {
    const x = X(), soc = IMP.soc, R = impRows(), byRef = new Map(R.map(o => [norm(o.r), o])), byFab = new Map(R.filter(o => o.f).map(o => [norm(o.f), o]));
    const price = [], link = [];
    D().ART.filter(a => !a.archive).forEach(a => {
      const mine = x.afou(a) === soc;
      if (mine && a.ref_fournisseur) { const o = byRef.get(norm(a.ref_fournisseur)); if (o && o.p != null && Math.abs((+a.prix_htva || 0) - o.p) > 0.0001) price.push({ a, o }); return; }
      if (!a.ref_fournisseur && a.ref_fabricant) { const o = byFab.get(norm(a.ref_fabricant)); if (o && (!x.afou(a) || mine)) link.push({ a, o }); }
    });
    return { R, price, link };
  }
  function regFourn() {
    const x = X(), ed = x.canReg(), S = shops(), canP = x.canPrix() && x.canEdit() && (x.isAdmin() || x.can('stock.list.fourn'));
    return `<div class="card"><h3>Liens « Chercher chez… »</h3><p class="mut">Dans le panier de commande, chaque ligne propose un bouton par fournisseur. <b>{q}</b> est remplacé par la référence ou la désignation. Par défaut la recherche passe par Google (site du fournisseur) ; pour aller directement dans le webshop : faites une recherche sur le site du fournisseur, copiez l'adresse obtenue et remplacez le mot cherché par {q}.</p>
      <table class="stack" style="margin-top:8px"><thead><tr><th>Fournisseur</th><th>Adresse de recherche</th><th></th></tr></thead><tbody>${S.map((s, i) => `<tr><td><input data-sh="nom" data-i="${i}" value="${esc(s.nom)}" ${ed ? '' : 'disabled'}></td><td><input data-sh="url" data-i="${i}" value="${esc(s.url)}" ${ed ? '' : 'disabled'} style="width:100%"></td><td><a class="btn sec s" href="${esc(shopUrl(s, 'disjoncteur 16A'))}" target="_blank" rel="noopener">Tester</a></td></tr>`).join('')}</tbody></table>
      ${ed ? `<div class="row" style="gap:8px;margin-top:8px;flex-wrap:wrap"><button class="btn sec s" data-o7="shAdd">+ Ajouter un fournisseur</button><button class="btn sec s" data-o7="shRst">Revenir aux adresses par défaut</button><span class="sp"></span><button class="btn" data-o7="shOk">Enregistrer</button></div>` : ''}</div>
      <div class="card"><h3>Importer une liste de prix fournisseur</h3><p class="mut">Fichier CSV, XLS ou XLSX exporté du webshop (Cebeo, Facq…) ou envoyé par le fournisseur. Les articles du catalogue liés à ce fournisseur (même référence fournisseur) reçoivent le nouveau prix ; la liste reste consultable sur cet appareil dans le panier de commande.</p>
      <div class="f2">${x.fld('cf_soc', 'Fournisseur *', `<select id="cf_soc">${x.fouOpts(IMP.soc || null)}</select>`)}<div class="field"><label>Fichier</label><label class="btn sec" style="cursor:pointer;min-height:46px;display:flex;align-items:center;justify-content:center">📄 Choisir le fichier<input type="file" id="cf_f" accept=".csv,.txt,.xls,.xlsx,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" style="display:none"></label></div></div>
      ${!canP ? '<p class="mut">Mise à jour des prix réservée aux profils qui peuvent modifier le catalogue et voir les prix.</p>' : ''}<div id="cf_w"></div></div>
      <div class="card"><h3>Catalogues fournisseurs sur cet appareil</h3><div id="cf_list" class="mut">Chargement…</div></div>`;
  }
  async function fillCatList() { const el = $('#cf_list'); if (!el) return; const L = await loadCats(), K = Object.keys(L);
    el.innerHTML = K.length ? `<div class="list">${K.map(k => `<div class="item" style="cursor:default"><div class="cat">📒</div><div style="flex:1"><div class="t">${esc(L[k].nom)}</div><div class="mut">${L[k].rows.length.toLocaleString('fr-BE')} lignes · ${esc(L[k].file || '')} · importé le ${fr(String(L[k].at).slice(0, 10))}</div></div><button class="btn sec s" data-o7="cfDel" data-k="${esc(k)}">Retirer</button></div>`).join('')}</div>` : '<p class="mut">Aucun catalogue importé sur cet appareil.</p>'; }
  function impPreview() {
    const x = X(), el = $('#cf_w'); if (!el) return; const P = impPlan(), canP = x.canPrix() && x.canEdit() && (x.isAdmin() || x.can('stock.list.fourn')), soc = x.fou(IMP.soc) || {};
    const ex = P.price.slice(0, 12).map(({ a, o }) => { const old = +a.prix_htva || 0, pct = old ? (o.p - old) / old * 100 : null; return `<tr><td class="o2t"><b>${esc(a.fr)}</b><div class="mut">${esc(a.ref_fournisseur)}</div></td><td>${old ? x.num2(old) : '—'}</td><td><b>${x.num2(o.p)}</b></td><td>${pct == null ? '—' : `(${x.num2(o.p)} − ${x.num2(old)}) ÷ ${x.num2(old)} × 100 = <b style="color:${pct > 0 ? 'var(--bad)' : 'var(--ok)'}">${pct > 0 ? '+' : ''}${pct.toFixed(1).replace('.', ',')} %</b>`}</td></tr>`; }).join('');
    el.innerHTML = `<h3 style="margin-top:12px">Colonnes reconnues · ${esc(IMP.file)}</h3><div class="f2">${FLD.map(([k, l]) => x.fld('cfm_' + k, l, `<select data-cfm="${k}"><option value="">—</option>${IMP.head.map((h, i) => `<option value="${i}" ${IMP.map[k] === i ? 'selected' : ''}>${esc(h || 'colonne ' + (i + 1))}</option>`).join('')}</select>`)).join('')}</div>
      <div class="grid" style="margin-top:10px"><div class="kpi"><b>${P.R.length.toLocaleString('fr-BE')}</b><span>lignes lues (référence + désignation)</span></div><div class="kpi"><b>${P.price.length}</b><span>prix à mettre à jour (articles liés à ${esc(soc.nom || '?')})</span></div><div class="kpi"><b>${P.link.length}</b><span>articles trouvés par réf. fabricant, à lier</span></div></div>
      ${ex ? `<table class="stack o2tbl" style="margin-top:8px"><thead><tr><th>Article</th><th>Ancien prix</th><th>Nouveau prix</th><th>Écart</th></tr></thead><tbody>${ex}</tbody></table>${P.price.length > 12 ? `<p class="mut">… et ${P.price.length - 12} autre(s)</p>` : ''}` : ''}
      ${canP && P.price.length ? `<label class="row" style="min-height:44px;gap:8px"><input type="checkbox" id="cf_up" checked style="width:22px;height:22px"> Mettre à jour les ${P.price.length} prix</label>` : ''}
      ${x.canEdit() && P.link.length ? `<label class="row" style="min-height:44px;gap:8px"><input type="checkbox" id="cf_ln" checked style="width:22px;height:22px"> Lier ${P.link.length} article(s) à ${esc(soc.nom || '')} (réf. fournisseur et prix repris du fichier)</label>` : ''}
      <label class="row" style="min-height:44px;gap:8px"><input type="checkbox" id="cf_keep" checked style="width:22px;height:22px"> Garder la liste sur cet appareil pour la recherche dans le panier de commande</label>
      <div class="row" style="margin-top:10px"><span class="sp"></span><button class="btn" data-o7="cfOk" ${P.R.length ? '' : 'disabled'}>Appliquer</button></div>`;
  }
  async function impApply() {
    const x = X(), P = impPlan(), soc = x.fou(IMP.soc) || {}; let np = 0, nl = 0;
    if ($('#cf_up') && $('#cf_up').checked) P.price.forEach(({ a, o }) => { a.prix_htva = o.p; a.modif = x.nowTs(); np++; });
    if ($('#cf_ln') && $('#cf_ln').checked) P.link.forEach(({ a, o }) => { x.setAfou(a, IMP.soc); a.ref_fournisseur = o.r; if (o.p != null && x.canPrix()) a.prix_htva = o.p; a.modif = x.nowTs(); nl++; });
    if ($('#cf_keep') && $('#cf_keep').checked) { const v = { nom: soc.nom || IMP.soc, soc: IMP.soc, file: IMP.file, at: new Date().toISOString(), rows: P.R }; try { await IDB.put(IMP.soc, v); (await loadCats())[IMP.soc] = v; } catch (e) { toast('Liste non gardée sur cet appareil : ' + (e.message || e)); } }
    if (C.log) C.log('Outillage', `Liste de prix ${soc.nom || ''} (${IMP.file}) : ${np} prix mis à jour, ${nl} article(s) lié(s)`);
    toast(`Liste ${soc.nom || ''} : ${np} prix mis à jour, ${nl} article(s) lié(s)`); IMP.body = null; x.rer();
  }

  /* ================= panier de commande ================= */
  const PK = { lines: [] };
  const lineLab = l => l.kind === 'art' ? (X().art(l.aid) || {}).fr || l.aid : l.kind === 'cat' ? l.sup.d : l.des;
  const lineRef = l => { const a = l.kind === 'art' ? X().art(l.aid) || {} : {}; return l.kind === 'art' ? a.ref_fournisseur || a.ref_fabricant || a.fr : l.kind === 'cat' ? l.sup.r : l.ref || l.des; };
  const linePrice = l => l.kind === 'art' ? (X().art(l.aid) || {}).prix_htva ?? null : l.kind === 'cat' ? l.sup.p : l.p ?? null;
  const lineFou = l => { const x = X(); if (l.kind === 'art') return (x.fou(x.afou(x.art(l.aid) || {})) || {}).nom || ''; if (l.kind === 'cat') return (x.fou(l.sup.soc) || {}).nom || l.sup.nom || ''; return ''; };
  function techHolders(aid) { if (!(window.OUTS && OUTS.on())) return []; return D().EXE.filter(e => e.article_id === aid && !e.date_sortie).map(e => OUTS.empOf(e)).filter(p => p.type === 'Technicien').map(p => p.lib); }
  function stockTxt(a) { const x = X(); if (a.suivi === 'quantite') { const M = x.stockMap(), L = []; M.forEach((v, k) => { if (k.startsWith(a.id + '@') && v) L.push((x.lieu(k.split('@')[1]) || {}).nom + ' ' + x.fq(v)); }); return 'stock ' + x.fq(x.qTot(a.id)) + (L.length ? ' (' + L.join(', ') + ')' : ''); }
    const E = D().EXE.filter(e => e.article_id === a.id && !e.date_sortie); return E.length + ' matériel' + (E.length > 1 ? 's' : ''); }
  async function search(q) {
    const el = $('#pk_res'); if (!el) return; q = q.trim(); if (q.length < 2) { el.innerHTML = ''; return; }
    const x = X(), t = q.toLowerCase(), nq = norm(q);
    const A = D().ART.filter(a => !a.archive && ([a.id, a.fr, a.nl, a.marque, a.modele, a.ref_fabricant, a.ref_fournisseur, a.ancienne_ref, x.notreRef(a)].join(' ').toLowerCase().includes(t))).slice(0, 8);
    const L = await loadCats(), S = []; Object.entries(L).forEach(([k, c]) => { let n = 0; for (const o of c.rows) { if (n >= 8) break; if (norm(o.r) === nq || norm(o.f) === nq || o.e === q || o.d.toLowerCase().includes(t) || norm(o.r).includes(nq)) { S.push({ ...o, soc: k, nom: c.nom }); n++; } } });
    el.innerHTML = `${A.length ? `<div class="mut" style="margin-top:8px">Catalogue</div><div class="list">${A.map(a => { const h = techHolders(a.id); return `<div class="item" style="cursor:default;display:flex;gap:10px;align-items:center"><div style="flex:1;min-width:0"><b>${esc(a.fr)}</b><div class="mut">${esc(x.notreRef(a) || a.id)}${a.ref_fournisseur ? ' · réf. fourn. ' + esc(a.ref_fournisseur) : ''} · ${esc(stockTxt(a))}${h.length ? ' · chez technicien' + (h.length > 1 ? 's' : '') + ' : ' + esc([...new Set(h)].slice(0, 4).join(', ')) + (h.length > 4 ? '…' : '') : ''}</div></div><button class="btn sec s" data-o7="pkA" data-id="${esc(a.id)}">+ Ajouter</button></div>`; }).join('')}</div>` : ''}
      ${S.length ? `<div class="mut" style="margin-top:8px">Catalogues fournisseurs (sur cet appareil)</div><div class="list">${S.map((o, i) => `<div class="item" style="cursor:default;display:flex;gap:10px;align-items:center"><div style="flex:1;min-width:0"><b>${esc(o.d)}</b><div class="mut">${esc(o.nom)} · ${esc(o.r)}${o.m ? ' · ' + esc(o.m) : ''}${o.p != null && x.canPrix() ? ' · ' + x.eur(o.p) : ''}</div></div><button class="btn sec s" data-o7="pkS" data-i="${i}">+ Ajouter</button></div>`).join('')}</div>` : ''}
      ${!A.length && !S.length ? '<p class="mut">Rien trouvé au catalogue.</p>' : ''}<div class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap"><span class="mut">Chercher « ${esc(q)} » :</span>${shopLinks(q, true)}<button class="btn sec s" data-o7="pkL">+ En ligne libre</button></div>`;
    PK.found = S;
  }
  function addLine(l) { const same = PK.lines.find(z => z.kind === l.kind && ((l.kind === 'art' && z.aid === l.aid) || (l.kind === 'cat' && z.sup.r === l.sup.r && z.sup.soc === l.sup.soc))); if (same) same.q += 1; else PK.lines.push({ q: 1, ...l }); draw(); toast('Ajouté au panier : ' + lineLab(l)); }
  function codeToArt(c) { const x = X(), m = String(c || '').match(/OT-\d{4,}|ART-[A-Z0-9]+/i); if (m) { const k = m[0].toUpperCase(); if (k.startsWith('OT-')) { const e = D().EXE.find(z => z.id === k); return e ? e.article_id : null; } return x.art(k) ? k : null; }
    const a = D().ART.find(z => [z.ancienne_ref, x.notreRef(z), z.ref_fournisseur, z.ref_fabricant].some(v => v && norm(v) === norm(c))); return a ? a.id : null; }
  function panier(reset) {
    if (!window.OUT3 || !OUT3.canDem()) return toast('Accès refusé');
    if (reset || !PK.init) Object.assign(PK, { init: true, lines: [], lieu: X().OP().lieuDefaut || '', resp: '', orig: 'Manuel', lien: '', rem: '' });
    loadCats(); draw();
  }
  function keep() { ['lieu', 'resp', 'orig', 'lien', 'rem'].forEach(k => { const e = $('#pk_' + k); if (e) PK[k] = e.value; }); document.querySelectorAll('[data-plq]').forEach(i => { const l = PK.lines[+i.dataset.plq]; if (l) l.q = Math.max(0, +String(i.value).replace(',', '.') || 0); }); document.querySelectorAll('[data-pld]').forEach(i => { const l = PK.lines[+i.dataset.pld]; if (l) l.des = i.value; }); }
  function draw() {
    const x = X(), mont = OUT3.canMont(), q0 = ($('#pk_q') || {}).value || '';
    const tot = PK.lines.reduce((s, l) => s + (linePrice(l) != null ? l.q * linePrice(l) : 0), 0);
    x.sheet(`<h2>🛒 Panier de commande</h2><p class="mut">Ajoutez plusieurs articles, puis envoyez : une demande d'achat est créée par ligne (circuit habituel : validée → commandée → reçue). Les lignes d'un catalogue fournisseur deviennent des articles du catalogue.</p>
      <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn sec" data-o7="pkScan">📷 Scanner</button><button class="btn sec" data-o7="pkL">✍️ Ligne libre</button></div>
      <div class="field" style="margin-top:8px"><label for="pk_q">Rechercher : article, référence, marque (catalogue, stock, techniciens, catalogues fournisseurs)</label><input id="pk_q" value="${esc(q0)}" placeholder="ex. disjoncteur 16A, CHU-H-00012, 5SL6116…" autocomplete="off"></div><div id="pk_res"></div>
      <h3 style="margin-top:12px">Lignes (${PK.lines.length})</h3>
      ${PK.lines.length ? `<table class="stack o2tbl"><thead><tr><th>Article</th><th>Quantité</th><th>Fournisseur</th>${mont ? '<th>Prix HTVA</th>' : ''}<th>Chercher</th><th></th></tr></thead><tbody>${PK.lines.map((l, i) => `<tr><td class="o2t">${l.kind === 'libre' ? `<input data-pld="${i}" value="${esc(l.des || '')}" placeholder="Désignation">` : `<b>${esc(lineLab(l))}</b>`}<div class="mut">${l.kind === 'art' ? esc(x.notreRef(x.art(l.aid)) || l.aid) : l.kind === 'cat' ? 'catalogue ' + esc(l.sup.nom) + ' · ' + esc(l.sup.r) + (D().ART.some(z => x.afou(z) === l.sup.soc && z.ref_fournisseur && norm(z.ref_fournisseur) === norm(l.sup.r)) ? ' · déjà au catalogue' : ' → nouvel article') : 'ligne libre'}</div></td>
        <td><input data-plq="${i}" type="number" inputmode="decimal" min="0" step="any" value="${l.q}" style="max-width:110px"></td><td>${esc(lineFou(l) || '—')}</td>${mont ? `<td>${linePrice(l) != null ? x.eur(linePrice(l)) + (l.q !== 1 ? `<div class="mut">${x.fq(l.q)} × ${x.num2(linePrice(l))} = ${x.eur(Math.round(l.q * linePrice(l) * 100) / 100)}</div>` : '') : '—'}</td>` : ''}
        <td><div class="row" style="gap:4px;flex-wrap:wrap">${shopLinks(lineRef(l), true)}</div></td><td><button class="btn sec s" data-o7="pkX" data-i="${i}" aria-label="Retirer la ligne">✕</button></td></tr>`).join('')}</tbody></table>
        ${mont && tot ? `<p style="text-align:right">Total estimé : <b>${x.eur(Math.round(tot * 100) / 100)} HTVA</b></p>` : ''}` : '<p class="mut">Panier vide : scannez une étiquette, cherchez un article ou ajoutez une ligne libre.</p>'}
      <div class="f2" style="margin-top:8px">${x.fld('pk_lieu', 'Lieu de livraison', `<select id="pk_lieu">${x.opt(D().LST.filter(l => l.actif !== false).map(l => [l.id, l.nom]), PK.lieu, true)}</select>`)}${x.fld('pk_resp', 'Responsable (qui valide)', `<input id="pk_resp" list="pk_resp_l" value="${esc(PK.resp)}"><datalist id="pk_resp_l">${(window.PERS ? PERS._dump() : []).filter(p => p.actif !== false && p.aff).map(p => `<option value="${esc(p.aff)}">`).join('')}</datalist>`)}
        ${x.fld('pk_orig', 'Origine', `<select id="pk_orig">${x.opt(['Manuel', 'Stock sous le seuil', 'Casse ou perte', 'Intervention', 'Ronde', 'Scan magasin'], PK.orig)}</select>`)}${x.fld('pk_lien', 'Lien (intervention, chantier…)', x.inp('pk_lien', PK.lien))}${x.fld('pk_rem', 'Remarque', x.inp('pk_rem', PK.rem), true)}</div>
      <div id="pk_w"></div><div class="row" style="margin-top:14px;gap:8px"><button class="btn sec" data-o7="pkClose">Fermer</button>${PK.lines.length ? '<button class="btn sec" data-o7="pkClear">Vider</button>' : ''}<span class="sp"></span><button class="btn" data-o7="pkSend" ${PK.lines.length ? '' : 'disabled'}>Envoyer ${PK.lines.length} demande${PK.lines.length > 1 ? 's' : ''}</button></div>`, true);
    $('#modal').onclick = null; $('#modal').onchange = null;
    const qi = $('#pk_q'); let tm; qi.oninput = () => { clearTimeout(tm); tm = setTimeout(() => search(qi.value), 200); }; if (q0) search(q0);
  }
  function send() {
    keep(); const x = X(), w = m => { $('#pk_w').innerHTML = `<div class="alert bad">${esc(m)}</div>`; };
    const L = PK.lines.filter(l => l.q > 0); if (!L.length) return w('Toutes les quantités sont à 0.');
    if (L.some(l => l.kind === 'libre' && !String(l.des || '').trim())) return w('Une ligne libre n\'a pas de désignation.');
    const made = []; let na = 0;
    L.forEach(l => {
      let aid = l.kind === 'art' ? l.aid : null, des = l.kind === 'libre' ? l.des.trim() : null, rem = PK.rem || null;
      if (l.kind === 'cat') { const o = l.sup; let a = D().ART.find(z => x.afou(z) === o.soc && z.ref_fournisseur && norm(z.ref_fournisseur) === norm(o.r));
        if (!a && x.canEdit()) { a = { id: x.nextId(D().ART, 'ART-', 6), type: 'Consommable', suivi: 'quantite', fr: o.d, marque: o.m || null, unite: o.u || 'pc', tva: 21, ref_fournisseur: o.r, ref_fabricant: o.f || null, prix_htva: o.p, archive: false, ancienne_ref: null, cree: x.nowTs(), modif: x.nowTs() }; x.setAfou(a, o.soc); if (x.V28() && x.nextNumero) { const nb = x.nextNumero(a); if (nb) a.numero = nb; } D().ART.unshift(a); na++; }
        if (a) aid = a.id; else { des = o.d; rem = [o.nom + ' réf. ' + o.r, rem].filter(Boolean).join(' · '); } }
      const p = OUT3.canMont() ? (linePrice(l) ?? null) : undefined;
      made.push(OUT3.newDa({ article_id: aid || null, designation: des, qte: l.q, lieu_id: PK.lieu || null, origine: PK.orig || 'Manuel', lien: PK.lien || null, responsable: PK.resp || null, centre_cout: null, remarque: rem, ...(p !== undefined ? { prix_htva: p } : {}) }));
    });
    toast(`${made.length} demande${made.length > 1 ? 's' : ''} envoyée${made.length > 1 ? 's' : ''}${na ? ' · ' + na + ' article(s) ajouté(s) au catalogue' : ''}`);
    PK.init = false; x.close(); x.rer();
  }

  /* ================= réglages : tuiles ================= */
  const tiles = () => on() ? [['logo', '🖼️', 'Logo et en-tête', X().OP().logoImg ? 'Logo enregistré' : 'Pas de logo', 'Sur le bon de commande, la fiche de remise, la liste de départ et les étiquettes'],
    ...(window.OUT3 && OUT3.on() ? [['fourn', '📒', 'Catalogues fournisseurs', shops().map(s => s.nom).join(', '), 'Liens « Chercher chez… », import des listes de prix (Cebeo, Facq…)']] : [])] : [];
  function body(k) { if (k === 'logo') return regLogo(); if (k === 'fourn') { setTimeout(() => { fillCatList(); if (IMP.body) impPreview(); }, 0); return regFourn(); } return null; }

  /* ================= événements ================= */
  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('[data-o7]'); if (!b || !on()) return;
    ev.preventDefault(); ev.stopPropagation(); const k = b.dataset.o7, x = X();
    if (k === 'pk') return panier();
    if (k === 'pkClose') { keep(); return x.close(); }
    if (k === 'pkClear') { PK.lines = []; return draw(); }
    if (k === 'pkA') { keep(); return addLine({ kind: 'art', aid: b.dataset.id }); }
    if (k === 'pkS') { keep(); const o = (PK.found || [])[+b.dataset.i]; if (o) addLine({ kind: 'cat', sup: o }); return; }
    if (k === 'pkL') { keep(); PK.lines.push({ kind: 'libre', des: ($('#pk_q') || {}).value || '', q: 1 }); return draw(); }
    if (k === 'pkX') { keep(); PK.lines.splice(+b.dataset.i, 1); return draw(); }
    if (k === 'pkScan') { keep(); return x.scan(code => { const aid = codeToArt(code); if (aid) { PK.lines.find(l => l.kind === 'art' && l.aid === aid) ? PK.lines.find(l => l.aid === aid).q++ : PK.lines.push({ kind: 'art', aid, q: 1 }); toast('Ajouté : ' + (x.art(aid) || {}).fr); } else toast('Code inconnu : ' + code); draw(); }, 'Scanner un article à commander'); }
    if (k === 'pkSend') return send();
    if (k === 'lgOk') { x.setOP({ logoTxt: ($('#lg_t') || {}).value || null }); toast('En-tête enregistré'); return x.rer(); }
    if (k === 'lgDel') { if (!window.confirm('Retirer le logo des documents ?')) return; x.setOP({ logoImg: null }); return x.rer(); }
    if (k === 'shAdd' || k === 'shOk' || k === 'shRst') { const S = shops().map(s => ({ ...s })); document.querySelectorAll('[data-sh]').forEach(i => { S[+i.dataset.i][i.dataset.sh] = i.value.trim(); });
      if (k === 'shAdd') { S.push({ nom: 'Nouveau', url: 'https://www.google.com/search?q=site%3Aexemple.be+{q}' }); x.setOP({ shops: S }); return x.rer(); }
      if (k === 'shRst') { x.setOP({ shops: null }); toast('Adresses par défaut'); return x.rer(); }
      const bad = S.find(s => s.url && !/^https:\/\/.+\{q\}/.test(s.url)); if (bad) return toast(`Adresse de ${bad.nom} : elle doit commencer par https:// et contenir {q}`);
      x.setOP({ shops: S.filter(s => s.nom && s.url) }); toast('Liens enregistrés'); return x.rer(); }
    if (k === 'cfOk') return impApply();
    if (k === 'cfDel') { if (!window.confirm('Retirer ce catalogue de cet appareil ?')) return; IDB.del(b.dataset.k).then(() => { if (CATS) delete CATS[b.dataset.k]; fillCatList(); }); return; }
  }, true);
  document.addEventListener('change', async ev => {
    const t = ev.target; if (!on()) return;
    if (t.id === 'lg_f' && t.files[0]) return logoFile(t.files[0]);
    if (t.id === 'cf_soc') { IMP.soc = t.value; if (IMP.body) impPreview(); return; }
    if (t.id === 'cf_f' && t.files[0]) { const f = t.files[0]; t.value = ''; IMP.soc = ($('#cf_soc') || {}).value; if (!IMP.soc) return toast('Choisissez d\'abord le fournisseur'); const w = $('#cf_w'); if (w) w.innerHTML = '<p class="mut">Lecture du fichier…</p>';
      try { await readFile(f); impPreview(); } catch (e) { if (w) w.innerHTML = `<div class="alert bad">Fichier illisible : ${esc(e.message || e)}</div>`; } return; }
    if (t.dataset && t.dataset.cfm) { IMP.map[t.dataset.cfm] = t.value === '' ? null : +t.value; return impPreview(); }
    if (t.dataset && (t.dataset.plq || t.dataset.pld)) keep();
  });

  return { init, LOGO, panier, tiles, body, shopLinks, _imp: IMP, _cats: loadCats };
})();
