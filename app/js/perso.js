/* Patrimeo — ce que chacun règle à son goût (v38) : montants masqués, tuiles de l'Accueil.
   Affichage seulement. Le calcul de l'ordre des tuiles est dans finance.js (orderTiles). */
(() => {
  const W = window, wrap = HZK.wrap;
  ICO.eye = '<path d="M2 12s3.500-7 10-7 10 7 10 7-3.500 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>';
  ICO.eyeOff = '<path d="M3 3l18 18M10.600 5.100A10 10 0 0 1 12 5c6.500 0 10 7 10 7a17 17 0 0 1-3 3.800M6.500 6.600A17 17 0 0 0 2 12s3.500 7 10 7a10 10 0 0 0 5-1.400M9.900 9.900a3 3 0 0 0 4.200 4.200"/>';

  // ---------- Masquer les montants ----------
  W.setHide = (on) => { AMT.hide = !!on; try { on ? localStorage.setItem('investco_hide', '1') : localStorage.removeItem('investco_hide'); } catch (e) {} keepScroll(() => renderAll()); };
  const say = () => toast(AMT.hide ? 'Montants masqués' : 'Montants affichés');
  W.toggleHide = () => { setHide(!AMT.hide); say(); };
  wrap('renderDash', (o) => { o(); const r = $('#v-dash .hero3 .h-row'); if (r) r.insertAdjacentHTML('beforeend', `<button type="button" class="hz-eye" id="hz-eye" onclick="toggleHide()" aria-pressed="${AMT.hide}" aria-label="Masquer les montants">${svgI(AMT.hide ? 'eyeOff' : 'eye')}</button>`); });
  // Geste : deux touches rapides sur le grand montant d'un écran
  let last = 0; document.addEventListener('click', (e) => { if (!HZ.on || !e.target.closest || !e.target.closest('.view .hero3 .h-v')) { last = 0; return; } const t = e.timeStamp; if (last && t - last < 400) { last = 0; toggleHide(); } else last = t; });

  // Import : il faut voir les montants pour vérifier chaque ligne. Ils se masquent à nouveau dès qu'une autre fenêtre s'ouvre ou que celle-ci se ferme.
  // Les écrans derrière la fenêtre, eux, restent masqués.
  let imp = false; const raw = (on) => { if (imp === on) return; imp = on; AMT.raw += on ? 1 : -1; };
  wrap('openSheet', (o, h) => { raw(/id="imp_(result|any)"/.test(h)); o(h); });
  wrap('closeSheet', (o) => { raw(false); o(); });
  ['renderDash', 'renderPlacements', 'renderBudget', 'renderRevente', 'renderAnalyse'].forEach((n) => wrap(n, (o, ...a) => { const r = AMT.raw; AMT.raw = 0; try { return o(...a); } finally { AMT.raw = r; } }));
  // PDF : des documents à garder ou à remettre, toujours avec leurs montants
  ['genFiscalPdf', 'legacyPdf'].forEach((n) => wrap(n, async (o, ...a) => { AMT.raw++; try { return await o(...a); } finally { AMT.raw--; } }));
  wrap('openSettings', (o) => { o(); const f = $('#set_ui') && $('#set_ui').closest('.field'); if (f) f.insertAdjacentHTML('beforebegin', `<div class="field"><label class="hz-sw"><span>Masquer les montants<span class="hint">Sur cet appareil seulement. Les pourcentages restent visibles.</span></span><span class="switch"><input type="checkbox" id="set_hide" ${AMT.hide ? 'checked' : ''} onchange="setHide(this.checked)"><span></span></span></label></div>`); });

  AMT.boot = false; if (AMT.hide) renderAll();

  // ---------- Tuiles de l'Accueil ----------
  let D = null; // brouillon : rien n'est enregistré avant « Enregistrer »
  const names = () => Object.fromEntries(hzCats().L.map((x) => [x.k, x]));
  const live = (t) => { const l = $('#tl_say'); if (l) l.textContent = t; };
  const rowT = (x, off, i, n) => `<div class="hz-tl${off ? ' off' : ''}" data-k="${x.k}" style="--c:${x.c}">${off ? '' : `<span class="h" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span>`}<b>${x.n}</b>`
    + (off ? '' : `<button type="button" data-a="up" aria-label="Monter ${x.n}" ${i ? '' : 'disabled'} onclick="tileMove('${x.k}',-1)">${svgI('up')}</button><button type="button" data-a="down" aria-label="Descendre ${x.n}" ${i < n - 1 ? '' : 'disabled'} onclick="tileMove('${x.k}',1)">${svgI('down')}</button>`)
    + `<button type="button" data-a="eye" aria-label="${off ? 'Afficher' : 'Masquer'} ${x.n}" onclick="tileEye('${x.k}')">${svgI(off ? 'eyeOff' : 'eye')}</button></div>`;
  const draw = (k, a) => { const N = names(), S = D.all.filter((x) => !D.hide.includes(x)), M = D.all.filter((x) => D.hide.includes(x));
    $('#tl_on').innerHTML = S.map((x, i) => rowT(N[x], false, i, S.length)).join('') || '<div class="hint">Aucune tuile affichée.</div>';
    $('#tl_off').innerHTML = M.length ? `<div class="hz-sec"><h3>Masquées</h3><b>${M.length}</b></div>` + M.map((x) => rowT(N[x], true)).join('') : '';
    $('#tl_reset').disabled = !D.own;
    if (k) { const r = $(`#sheet .hz-tl[data-k="${k}"]`), b = r && ([...r.querySelectorAll(`[data-a="${a}"]`)].find((e) => !e.disabled) || r.querySelector('button:not(:disabled)')); if (b) b.focus({ preventScroll: true }); } };
  const put = (k, to) => { const S = D.all.filter((x) => !D.hide.includes(x)), M = D.all.filter((x) => D.hide.includes(x)), from = S.indexOf(k); if (from < 0 || to < 0 || to >= S.length || to === from) return false; S.splice(from, 1); S.splice(to, 0, k); D.all = S.concat(M); D.own = true; live(`${names()[k].n}, position ${to + 1} sur ${S.length}`); return true; };
  W.openTiles = () => { const o = Fin.orderTiles(hzCats().L.map((x) => x.k), DB.settings.tiles); D = { all: o.all, hide: o.hidden.slice(), own: o.own };
    openSheet(sheetTop('Tuiles de l\'Accueil', '') + `<p class="hint hz-tlp">Glissez une tuile par sa poignée ou utilisez les flèches. Une tuile masquée reste comptée dans votre patrimoine.</p><div id="tl_on"></div><div id="tl_off"></div><div id="tl_say" class="sr" aria-live="polite"></div>
      <div class="acts hz-tla"><button type="button" class="btn" id="tl_reset" onclick="tileReset()">Rétablir l'ordre d'origine</button><button type="button" class="btn primary" onclick="tileSave()">Enregistrer</button></div>`); draw(); };
  W.tileMove = (k, d) => { const S = D.all.filter((x) => !D.hide.includes(x)); if (put(k, S.indexOf(k) + d)) draw(k, d < 0 ? 'up' : 'down'); };
  W.tileEye = (k) => { const off = D.hide.includes(k); D.hide = off ? D.hide.filter((x) => x !== k) : D.hide.concat(k); live(names()[k].n + (off ? ' affichée' : ' masquée')); draw(k, 'eye'); };
  W.tileReset = () => { D.all = hzCats().L.map((x) => x.k); D.own = false; live('Ordre d\'origine rétabli'); draw(); };
  // Une catégorie choisie puis vidée (plus d'argent dedans) garde son réglage pour le jour où elle revient
  W.tileSave = () => { const old = DB.settings.tiles || {}, here = new Set(D.all), gone = (L) => (Array.isArray(L) ? L : []).filter((k) => !here.has(k)), t = { order: D.own ? D.all.concat(gone(old.order)) : [], hide: D.hide.concat(gone(old.hide)) };
    if (t.order.length || t.hide.length) DB.settings.tiles = t; else delete DB.settings.tiles; save(); closeSheet(); keepScroll(() => renderDash()); toast('Tuiles enregistrées'); };
  // Glisser : la ligne suit le doigt, les autres s'écartent
  let g = null; const rows = () => [...document.querySelectorAll('#tl_on .hz-tl')];
  document.addEventListener('pointerdown', (e) => { const h = e.target.closest && e.target.closest('#tl_on .h'); if (!h || e.button) return; e.preventDefault(); const r = h.parentElement, L = rows(); g = { r, id: e.pointerId, y: e.clientY, i: L.indexOf(r), to: L.indexOf(r), L, T: L.map((x) => x.offsetTop), s: L.length > 1 ? L[1].offsetTop - L[0].offsetTop : 0 }; h.setPointerCapture(e.pointerId); r.classList.add('drag'); });
  document.addEventListener('pointermove', (e) => { if (!g || e.pointerId !== g.id) return; const n = g.L.length, d = Math.max(-g.i * g.s, Math.min((n - 1 - g.i) * g.s, e.clientY - g.y)); g.to = g.s ? g.i + Math.round(d / g.s) : g.i; g.L.forEach((x, j) => { x.style.transform = x === g.r ? `translateY(${d}px)` : j > g.i && j <= g.to ? `translateY(${-g.s}px)` : j < g.i && j >= g.to ? `translateY(${g.s}px)` : ''; }); });
  const drop = (e) => { if (!g || e.pointerId !== g.id) return; const k = g.r.dataset.k, to = e.type === 'pointerup' ? g.to : g.i; g = null; put(k, to); draw(); };
  document.addEventListener('pointerup', drop); document.addEventListener('pointercancel', drop);
})();
