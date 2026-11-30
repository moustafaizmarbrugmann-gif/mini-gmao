/* Mini GMAO – rapport d'intervention signé (signature au doigt, PDF archivé sur l'intervention) */
window.RAP = (() => {
  let C, $, esc;
  const init = ctx => { C = ctx; ({ $, esc } = ctx); };
  const T = s => String(s ?? '').replace(/Σ/g, 'somme des').replace(/→/g, '->').replace(/›/g, '>').replace(/[’‘]/g, "'").replace(/[“”«»]/g, '"').replace(/…/g, '...').replace(/œ/g, 'oe').replace(/[–—]/g, '-').replace(/√/g, 'V').replace(/[≈]/g, '~').replace(/[^\x00-\xFF]/g, '?');
  const fh = h => (Math.round(h * 100) / 100).toString().replace('.', ',') + ' h';
  const hm = t => new Date(t).toLocaleTimeString('fr-BE', { hour: '2-digit', minute: '2-digit' });
  const dur = i => i.sessions.reduce((s, x) => s + ((x.fin || Date.now()) - x.deb), 0) / 36e5;

  function card(i, editable) {
    if (!i.sessions.length && !i.real) return '';
    const s = i.sig;
    if (s) return `<div class="card"><h2>Rapport d'intervention</h2><p>Signé le ${C.fr(s.date)} à ${esc(s.at)} par <b>${esc(s.techNom)}</b>${s.cliNom ? ` et ${esc(s.cliNom)}${s.cliSvc ? ' (' + esc(s.cliSvc) + ')' : ''}` : ''}. Le PDF est archivé dans « Fiche papier scannée ».</p>
      <div class="row"><button class="btn sec" data-rap="pdf">📄 Télécharger le rapport</button>${editable ? '<button class="btn sec" data-rap="resign">Signer à nouveau</button>' : ''}</div><div id="rapmsg"></div></div>`;
    if (!editable) return `<div class="card"><h2>Rapport d'intervention</h2><p class="mut">Pas encore signé.</p></div>`;
    return `<div class="card"><h2>Rapport d'intervention</h2><p class="mut">Signature au doigt sur la tablette. Le rapport PDF reprend la LMRA, les sessions, la gamme, les remarques, le matériel et les photos.</p>
      <div class="f2"><div><label class="mut">Technicien · ${esc(C.me())} *</label><canvas data-sigc="t" width="600" height="220" class="sigc"></canvas><button class="btn sec s" data-rap="clr-t">Effacer</button></div>
      <div><label class="mut">Service prévenu / demandeur (facultatif)</label><canvas data-sigc="c" width="600" height="220" class="sigc"></canvas><button class="btn sec s" data-rap="clr-c">Effacer</button></div></div>
      <div class="f2" style="margin-top:8px"><div class="field"><label for="rap_n">Nom du signataire</label><input id="rap_n" placeholder="ex. Infirmière en chef"></div><div class="field"><label for="rap_s">Service</label><input id="rap_s" placeholder="ex. Stérilisation"></div></div>
      <div class="row" style="margin-top:12px"><button class="btn" data-rap="sign">✍ Signer et générer le rapport</button></div><div id="rapmsg"></div></div>`;
  }
  const drawn = {};
  function bind(i, rerender) {
    document.querySelectorAll('[data-sigc]').forEach(cv => {
      const k = cv.dataset.sigc, g = cv.getContext('2d'); g.lineWidth = 3.2; g.lineCap = 'round'; g.strokeStyle = '#111'; drawn[k] = false; let on = false;
      const pt = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * cv.width / r.width, (e.clientY - r.top) * cv.height / r.height]; };
      cv.onpointerdown = e => { on = true; cv.setPointerCapture(e.pointerId); g.beginPath(); g.moveTo(...pt(e)); e.preventDefault(); };
      cv.onpointermove = e => { if (!on) return; g.lineTo(...pt(e)); g.stroke(); drawn[k] = true; };
      cv.onpointerup = cv.onpointercancel = () => { on = false; };
    });
    return ev => {
      const b = ev.target.closest('[data-rap]'); if (!b) return false; const a = b.dataset.rap;
      if (a.startsWith('clr-')) { const cv = document.querySelector(`[data-sigc="${a.slice(4)}"]`); cv.getContext('2d').clearRect(0, 0, cv.width, cv.height); drawn[a.slice(4)] = false; return true; }
      if (a === 'pdf') { save(i); return true; }
      if (a === 'resign') { i.sig = null; rerender(); return true; }
      if (a === 'sign') {
        if (!drawn.t) { C.toast('La signature du technicien est obligatoire'); return true; }
        const cn = $('#rap_n').value.trim();
        if (drawn.c && !cn) { C.toast('Indiquez le nom du signataire'); return true; }
        const d = new Date();
        i.sig = { tech: document.querySelector('[data-sigc="t"]').toDataURL('image/png'), techNom: C.me(), cli: drawn.c ? document.querySelector('[data-sigc="c"]').toDataURL('image/png') : null, cliNom: drawn.c ? cn : '', cliSvc: drawn.c ? $('#rap_s').value.trim() : '', date: C.iso(d), at: hm(d) };
        C.log('Rapport signé', C.intCode(i)); save(i, true).then(rerender); return true;
      }
      return false;
    };
  }
  async function dataUrl(u) { const r = await fetch(u); const bl = await r.blob(); return new Promise(res => { const f = new FileReader(); f.onload = () => res(f.result); f.readAsDataURL(bl); }); }

  async function build(i) {
    const { jsPDF } = window.jspdf; const doc = new jsPDF({ unit: 'mm', format: 'a4' }); const M = 14, W = 182; let y = 16; const e = i.eq, p = i.type === 'Préventif' ? C.PLN.planOf(i) : null;
    const tx = (s, x, yy, o) => doc.text(T(s), x, yy, o);
    const need = h => { if (y + h > 276) { doc.addPage(); y = 18; } };
    const h2 = t => { need(14); y += 3; doc.setFillColor(232, 238, 248); doc.rect(M, y - 4.5, W, 6.5, 'F'); doc.setFont('helvetica', 'bold'); doc.setFontSize(10); tx(t, M + 2, y); y += 6; doc.setFont('helvetica', 'normal'); doc.setFontSize(9); };
    const kv = (rows, w1 = 42) => rows.forEach(([k, v]) => { const L = doc.splitTextToSize(T(v), W - w1); need(L.length * 4.4 + 1); doc.setTextColor(110); tx(k, M, y); doc.setTextColor(0); doc.text(L, M + w1, y); y += L.length * 4.4 + 0.8; });
    doc.setFont('helvetica', 'bold'); doc.setFontSize(15); tx("RAPPORT D'INTERVENTION", M, y); doc.setFontSize(11); tx(C.intCode(i), M + W, y, { align: 'right' }); y += 6;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10); tx(C.titleOf(i), M, y); y += 7; doc.setFontSize(9);
    const real = dur(i), prev = +String(i.h || p?.duree || 0).replace(',', '.') || 0;
    kv([['Équipement', e ? C.eqCode(e) + ' · ' + e.nom : (i.lieu || '—')], ['Lieu', e ? C.lieuPath(e) : (i.lieu || '—')], ['Type', i.type + (i.sous ? ' · ' + i.sous : '') + (p ? ' · ' + p.nom + ' (rév. ' + p.rev + ')' : '') + (i.prio ? ' · priorité ' + i.prio : '')], ['N° BI', i.bi || '—'],
      ['Technicien(s)', [i.t1, i.t2].filter(Boolean).join(' + ') || C.me()], ['Planifiée / réalisée', (i.plan ? C.fr(i.plan) : '—') + ' / ' + (i.real ? C.fr(i.real) : 'en cours')], ['État', C.stOf(i)[0]]]);
    if (i.consigne) kv([['Consignes', i.consigne]]);
    h2('Sécurité · LMRA');
    if (i.lmraAns) C.LMRA().forEach(([q, ok], k) => { const a = i.lmraAns[k] || '—'; need(5); tx((k + 1) + '. ' + q, M, y); if (!ok.includes(a)) doc.setTextColor(200, 30, 30); doc.setFont('helvetica', 'bold'); tx(a, M + W, y, { align: 'right' }); doc.setFont('helvetica', 'normal'); doc.setTextColor(0); y += 4.6; });
    tx(i.lmra ? 'LMRA validée à ' + i.lmra : 'LMRA non enregistrée', M, y); y += 5;
    h2('Temps passé');
    i.sessions.forEach((s, k) => { need(5); tx(`Session ${k + 1} : ${hm(s.deb)} → ${s.fin ? hm(s.fin) : 'en cours'}   ${fh(((s.fin || Date.now()) - s.deb) / 36e5)}${s.qui ? '   ' + s.qui.join(' + ') : ''}`, M, y); y += 4.6; });
    const HB = {}; i.sessions.forEach(s => { const hh = ((s.fin || Date.now()) - s.deb) / 36e5; (s.qui || [i.t1, i.t2].filter(Boolean)).forEach(n => HB[n] = (HB[n] || 0) + hh); });
    if (Object.keys(HB).length > 1) { need(6); tx('Heures par personne (somme des sessions où elle est présente) : ' + Object.entries(HB).map(([n, v]) => n + ' ' + fh(v)).join(' · ') + ' = ' + fh(Object.values(HB).reduce((a, b) => a + b, 0)) + " de main-d'oeuvre", M, y); y += 5; }
    need(10); doc.setFont('helvetica', 'bold'); const parts = i.sessions.map(s => fh(((s.fin || Date.now()) - s.deb) / 36e5));
    tx(`Durée réelle = Σ sessions = ${parts.length > 1 ? parts.join(' + ') + ' = ' : ''}${fh(real)}${prev ? ` pour ${fh(prev)} prévues (${Math.round(real / prev * 100)} %)` : ''}`, M, y); doc.setFont('helvetica', 'normal'); y += 6;
    if (p && p.points.length) { h2(`Gamme · ${p.nom}`); const [ok, tot] = C.PLN.count(i);
      p.points.forEach((pt, k) => { const v = i.rep['p' + k]; const L = doc.splitTextToSize(T((k + 1) + '. ' + pt.l), W - 40); need(L.length * 4.3 + 0.8); doc.text(L, M, y); doc.setFont('helvetica', 'bold'); if (v === 'NOK' || v === 'R') doc.setTextColor(190, 90, 0); tx(v ? v + (pt.t === 'mesure' && pt.u ? ' ' + pt.u : '') : '—', M + W, y, { align: 'right' }); doc.setTextColor(0); doc.setFont('helvetica', 'normal'); y += L.length * 4.3 + 0.8; });
      need(6); tx(`${ok} / ${tot} points renseignés`, M, y); y += 5; }
    if (i.rep.U && i.rep.I) { const P = Math.sqrt(3) * i.rep.U * i.rep.I * (i.rep.C || 0); h2('Mesures moteur GP'); kv([['Puissance', `P = V3 x U x I x cos phi = 1,732 x ${i.rep.U} x ${i.rep.I} x ${i.rep.C} = ${Math.round(P)} W${i.rep.N ? ` · P / Pnom = ${(P / 1000).toFixed(2).replace('.', ',')} / ${i.rep.N} = ${Math.round(P / 10 / i.rep.N)} %` : ''}`]]); }
    h2('Remarques'); if (i.rems.length) i.rems.forEach(r => kv([[r.e, r.t + (r.an ? ' (' + r.an + ')' : '')]], 30)); else { tx('Aucune remarque.', M, y); y += 5; }
    if (i.mat.length) { h2('Matériel et stock'); i.mat.forEach(m => kv([[m.a, `${m.n} × ${m.q}${m.libre ? ' (saisie libre)' : ''}`]], 34)); }
    if (i.photos.length) { h2(`Photos (${i.photos.length})`); const P = i.photos.slice(0, 6); for (let k = 0; k < P.length; k++) { if (k % 2 === 0) need(62); try { const u = await dataUrl(P[k].url); doc.addImage(u, 'JPEG', M + (k % 2) * (W / 2 + 2), y, W / 2 - 2, 58, undefined, 'FAST'); } catch (err) { } if (k % 2 === 1 || k === P.length - 1) y += 62; } if (i.photos.length > 6) { tx(`+ ${i.photos.length - 6} photo(s) dans la GMAO`, M, y); y += 5; } }
    h2('Signatures'); need(50); const s = i.sig;
    if (s) { tx(`Technicien : ${s.techNom}`, M, y); doc.addImage(s.tech, 'PNG', M, y + 2, 75, 27.5); if (s.cli) { tx(`${s.cliNom}${s.cliSvc ? ' · ' + s.cliSvc : ''}`, M + W / 2, y); doc.addImage(s.cli, 'PNG', M + W / 2, y + 2, 75, 27.5); } y += 32; tx(`Signé le ${C.fr(s.date)} à ${s.at}`, M, y); y += 5; }
    const n = doc.getNumberOfPages(); for (let k = 1; k <= n; k++) { doc.setPage(k); doc.setFontSize(7.5); doc.setTextColor(120); tx(`Mini GMAO · rapport ${C.intCode(i)}${e ? ' · ' + C.eqCode(e) : ''} · généré le ${C.fr(C.iso(new Date()))} · page ${k}/${n}`, M, 290); doc.setTextColor(0); }
    return doc.output('blob');
  }
  async function save(i, archive) {
    const msg = t => { const m = $('#rapmsg'); if (m) m.innerHTML = t; else C.toast(t.replace(/<[^>]+>/g, '')); };
    if (!window.jspdf) return msg('<div class="alert bad">Le générateur PDF n\'a pas pu être chargé.</div>');
    let blob; try { blob = await build(i); } catch (err) { console.error(err); return msg('<div class="alert bad">Erreur de génération du rapport.</div>'); }
    const name = `Rapport_${C.intCode(i)}${i.eq ? '_' + C.eqCode(i.eq) : ''}_${(i.real || C.iso(C.TODAY)).replaceAll('-', '')}.pdf`;
    if (archive) { i.scans = i.scans || []; const id = window.uuid(), path = `int/${i.id}/${id}.pdf`; const url = window.DB ? await DB.queueUpload(path, blob) : URL.createObjectURL(blob); i.scans.push({ id, path, name, orig: 'rapport signé', url, bytes: blob.size, size: Math.round(blob.size / 1024) + ' ko', rapport: true }); C.toast('Rapport signé et archivé sur l\'intervention'); }
    return C.PLN.saveBlob(name, blob, msg);
  }
  return { init, card, bind };
})();
