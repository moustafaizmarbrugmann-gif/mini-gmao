/* Mini GMAO · photos d'un article, d'un matériel ou d'un équipement (B3.55)
   Une photo principale par fiche. Elle est compressée sur l'appareil (1 600 px, JPEG qualité 0,7, environ 0,3 Mo)
   puis envoyée dans le stockage « fichiers » (pho/<type>/<id>-<horodatage>.jpg). Hors réseau, elle part dès le retour du réseau.
   Quota gratuit Supabase : 1 Go ≈ 1 024 ÷ 0,3 ≈ 3 400 photos. */
window.PHO = (() => {
  const CB = {};
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /* kind : 'art' | 'exe' | 'eq' — o = { get(id), can(), after(obj) } */
  function reg(kind, o) { CB[kind] = o; }
  const on = kind => !!CB[kind] && (!CB[kind].ready || CB[kind].ready());
  function block(kind, obj, title) {
    if (!obj || !on(kind)) return '';
    const ed = CB[kind].can(), id = String(obj.id);
    return `<div class="pho" data-phok="${kind}" data-phoi="${esc(id)}">
      ${obj.photo ? `<a data-fpath="${esc(obj.photo)}" target="_blank" rel="noopener" title="Ouvrir la photo en grand"><img data-fpath="${esc(obj.photo)}" alt="${esc(title || 'Photo')}" class="phoimg"></a>` : `<div class="phoph" aria-hidden="true">📷<span>Pas encore de photo</span></div>`}
      ${ed ? `<div class="row" style="gap:6px;margin-top:6px;flex-wrap:wrap;justify-content:center"><label class="btn sec s" style="cursor:pointer;min-height:40px;display:inline-flex;align-items:center">${obj.photo ? 'Remplacer' : '📷 Ajouter une photo'}<input type="file" accept="image/*" data-pho="up" style="display:none"></label>${obj.photo ? '<button class="btn sec s" type="button" data-pho="rm">Retirer</button>' : ''}</div>` : ''}
      <div class="mut phost" style="text-align:center;font-size:12px"></div></div>`;
  }
  async function shrink(f) {
    if (typeof window.compress === 'function') { const c = await window.compress(f); return c.blob ? { blob: c.blob, txt: c.a + ' → ' + c.b } : null; }
    return { blob: f, txt: '' };
  }
  document.addEventListener('change', async ev => {
    const inp = ev.target; if (!inp.matches || !inp.matches('input[data-pho="up"]')) return;
    const box = inp.closest('.pho'), kind = box?.dataset.phok, c = CB[kind]; if (!c || !inp.files[0]) return;
    const obj = c.get(box.dataset.phoi); if (!obj) return;
    const stEl = box.querySelector('.phost'); if (stEl) stEl.textContent = 'Compression…';
    try {
      const r = await shrink(inp.files[0]); if (!r) { if (stEl) stEl.textContent = 'Image illisible.'; return; }
      const safe = String(obj.id).replace(/[^A-Za-z0-9_-]/g, '_'), path = `pho/${kind}/${safe}-${Date.now().toString(36)}.jpg`;
      await DB.queueUpload(path, r.blob);
      obj.photo = path; if ('modif' in obj) obj.modif = new Date().toISOString();
      if (window.toast) toast('Photo enregistrée' + (r.txt ? ' (' + r.txt + ')' : ''));
      c.after(obj);
    } catch (e) { if (stEl) stEl.textContent = 'Échec : ' + (e.message || e); }
  }, true);
  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('[data-pho="rm"]'); if (!b) return;
    ev.preventDefault(); ev.stopPropagation();
    const box = b.closest('.pho'), c = CB[box?.dataset.phok]; if (!c) return; const obj = c.get(box.dataset.phoi); if (!obj) return;
    if (!window.confirm('Retirer la photo de cette fiche ? (Le fichier reste dans le stockage.)')) return;
    obj.photo = null; if ('modif' in obj) obj.modif = new Date().toISOString(); c.after(obj);
  }, true);
  return { reg, block, on };
})();
