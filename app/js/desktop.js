/* Patrimeo — version ordinateur et tablette du nouveau design (v38).
   Affichage seulement : aucun calcul, aucune donnée écrite. Les écrans gardent leur contenu, ce fichier le range en colonnes.
   data-desk="pc"  : menu complet à gauche, deux colonnes.
   data-desk="tab" : bande d'icônes à gauche, une colonne principale.
   Sans data-desk (téléphone, ancien design) : rien ne change à l'écran. */
(() => {
  const W = window, R = document.documentElement, wrap = HZK.wrap, SIDE = { pc: 232, tab: 88 }, PAD = { pc: 32, tab: 24 }, MAX = 1180, RIGHT = 340, GAP = 24;
  const all = (s, r) => [...(r || document).querySelectorAll(s)];

  // ---------- Quelle disposition ? ----------
  // Un téléphone couché dépasse 768 px de large : c'est le petit côté de l'écran qui distingue une tablette.
  // Texte agrandi : la place utile diminue d'autant.
  const level = () => { if (!HZ.on || Math.min(screen.width, screen.height) < 600) return ''; const w = R.clientWidth / (W.hzScale || 1); return w >= 1100 ? 'pc' : w >= 768 ? 'tab' : ''; };
  const measure = () => { const l = level(), w = R.clientWidth;
    if (l) R.dataset.desk = l; else delete R.dataset.desk;
    // largeur de la colonne des courbes, lue par horizon.js
    W.hzCol = l === 'pc' ? Math.min(w - SIDE.pc - 2 * PAD.pc, MAX) - RIGHT - GAP : l === 'tab' ? w - SIDE.tab - 2 * PAD.tab : 0; return l; };

  // ---------- Menu de gauche ----------
  const I = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const ICO = { analyse: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>', find: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.5-4.5"/>', sync: '<path d="M21 12a9 9 0 1 1-2.6-6.4"/><path d="M21 3v6h-6"/>' };
  const side = document.createElement('nav'); side.id = 'side'; side.setAttribute('aria-label', 'Menu principal'); document.body.prepend(side);
  let sideHtml = '';
  const paintSide = () => { if (!R.dataset.desk) { if (sideHtml) side.innerHTML = sideHtml = ''; return; }
    const v = (($('.view.on') || {}).id || 'v-dash').slice(2), st = DB.settings.modules, E = Mods.navEntries(st), add = E.find((e) => e.v === 'add');
    const it = (k, l, ic, fn, on, c) => `<button type="button" data-k="${k}" class="it${c || ''}${on ? ' on' : ''}"${on ? ' aria-current="page"' : ''} onclick="${fn}">${ic ? I(ic) : ''}<span>${l}</span></button>`;
    const h = `<div class="lg">${$('.brandmark').outerHTML}<b>Patrimeo</b></div>` + E.filter((e) => e !== add).map((e) => it(e.v, e.label, NAV_ICO[e.v], `nav('${e.v}')`, e.v === v)
      + (e.v === 'placements' && v === e.v && R.dataset.desk === 'pc' ? `<div class="sb">${Mods.placeTabs(st).map((t) => it('p-' + t.tab, all('#v-placements .subtab').filter((x) => x.getAttribute('onclick') === `setPlace('${t.tab}')`).map((x) => x.textContent.trim())[0] || t.label, '', `setPlace('${t.tab}');scrollTo(0,0)`, t.tab === placeTab, ' s')).join('')}</div>` : '')).join('')
      + (Mods.isOn(st, 'analyse') ? it('analyse', 'Analyse', ICO.analyse, "nav('analyse')", v === 'analyse') : '')
      + (add ? `<button type="button" data-k="add" class="btn primary" onclick="quickAdd()" aria-label="Ajouter">${I(NAV_ICO.add)}<span>Ajouter</span></button>` : '') + '<i></i>'
      + it('find', 'Rechercher', ICO.find, 'hzSearch()') + it('sync', 'Actualiser', ICO.sync, 'refreshPrices()') + it('set', 'Réglages', $('.top [title="Réglages"] svg').innerHTML, 'openSettings()') + `<small>${esc($('#asof').textContent.replace(/^m/, 'M'))}</small>`;
    if (h !== sideHtml) keepFocus(() => { side.innerHTML = sideHtml = h; }); };

  // ---------- Clavier : un écran redessiné ne fait pas perdre l'élément en cours ----------
  const FOC = 'button,a[href],input,select,textarea,summary,[tabindex="0"]';
  const keyOf = (e) => e && e !== document.body && (e.id ? '#' + e.id : e.getAttribute('onclick') || e.textContent.trim().slice(0, 40));
  const mark = () => { const e = document.activeElement, z = e && e.closest && e.closest('.view,#side'); if (!z) return null; const k = keyOf(e); return { e, z: '#' + z.id, k, n: all(FOC, z).filter((x) => keyOf(x) === k).indexOf(e) }; };
  const back = (m) => { if (!m || m.e.isConnected) return; const z = $(m.z), e = z && all(FOC, z).filter((x) => keyOf(x) === m.k)[Math.max(0, m.n)]; if (e) e.focus({ preventScroll: true }); };
  const keepFocus = (fn) => { const m = mark(); const r = fn(); reach(); back(m); return r; };
  // Ce qui se touche du doigt s'atteint aussi avec Tab et s'ouvre avec Entrée ou Espace
  const reach = () => all('.view [onclick],#sheet [onclick]').forEach((e) => { if (e.matches('button,a[href],input,select,textarea,label,summary,[tabindex]')) return; e.tabIndex = 0; if (!e.hasAttribute('role')) e.setAttribute('role', 'button'); });
  document.addEventListener('keydown', (e) => { const t = e.target; if (!HZ.on || (e.key !== 'Enter' && e.key !== ' ') || !t.matches || !t.matches('[onclick][tabindex]') || t.matches('button,a[href],input,select,textarea,summary')) return; e.preventDefault(); t.click(); });

  // ---------- Rangement en colonnes ----------
  const box = (c, L) => { const d = document.createElement('div'); d.className = c; L.forEach((x) => x && d.append(x)); return d; };
  // Une section = son titre et tout ce qui le suit jusqu'au titre suivant
  const sections = (L) => { const o = []; L.forEach((x) => { if (!o.length || x.matches('.hz-sec,.grp,section')) o.push(box('dk-s', [])); o[o.length - 1].append(x); }); return o; };
  const named = (S, re) => S.filter((s) => s.firstElementChild && re.test(s.firstElementChild.textContent.trim()));
  // Deux colonnes : chaque section va dans la moins haute, dans l'ordre. Un écran caché n'a pas de hauteur : il est rangé à son ouverture.
  const fill = (g) => { const [a, b] = g.children, S = g.__s; S.forEach((s) => a.append(s)); if (!g.offsetWidth) return; const h = S.map((s) => s.offsetHeight); let x = 0, y = 0; S.forEach((s, i) => { if (x <= y) { a.append(s); x += h[i] + GAP; } else { b.append(s); y += h[i] + GAP; } }); };
  const cols = (S) => { if (S.length < 2) return S[0]; const g = box('dk-c', [box('dk-k', []), box('dk-k', [])]); g.__s = S; S.forEach((s) => g.firstChild.append(s)); return g; };
  // La dernière tuile occupe la place restée vide au bout de sa ligne
  const stretch = (g) => { const T = [...g.children], l = T[T.length - 1]; if (!l || !g.offsetWidth) return; l.style.gridColumn = ''; const r = l.getBoundingClientRect(), G = g.getBoundingClientRect(); if (r.right > G.right - 8 || T.some((t) => { const q = t.getBoundingClientRect(); return t !== l && q.left >= r.right && q.bottom > r.top + 4 && q.top < r.bottom - 4; })) return;
    const n = getComputedStyle(g).gridTemplateColumns.split(' ').length, c = Math.round((r.left - G.left) / ((G.width + 10) / n)) + 1; l.style.gridColumn = `${c} / -1`; };
  const settle = (v) => { all('.dk-c', v).forEach(fill); all('.dzs', v).forEach(stretch); };

  // left / right / rest : ce qui va à côté de la courbe, dans la colonne de droite, puis dessous
  const lay = (v, left, right, rest) => { const pc = R.dataset.desk === 'pc', r = right.filter(Boolean), g = box('dk-g', [box('dk-l', left)]);
    if (r.length) g.append(pc ? box('dk-r', r) : cols(r.map((x) => x.matches('.dk-s') ? x : box('dk-s', [x])))); v.append(g, ...rest.filter(Boolean)); };
  const SCREENS = {
    dash: (v) => { const K = [...v.children], h = $('.hero3', v), r = K.filter((x) => x.matches('.hz-list.todo,.hz-debt,.hz-imp,.hz-list.act')); lay(v, [h], r, K.filter((x) => x !== h && !r.includes(x))); },
    placements: () => { const v = $('#place-body'), h = v && v.querySelector(':scope>.hero3'); if (!h) return; const K = [...v.children].filter((x) => x !== h), i = K.findIndex((x) => x.matches('.hz-sec,.grp,section,.ptabs')), top = i < 0 ? K : K.slice(0, i), low = i < 0 ? [] : K.slice(i), tabs = low[0] && low[0].matches('.ptabs') ? low.shift() : null;
      const foot = low.length && low[low.length - 1].matches('.hz-line') ? low.pop() : null, S = sections(low), near = named(S, { per: /^Plafond/, immo: /^Crédits/, crowd: /^Portefeuille/ }[placeTab] || /^$/);
      const pc = R.dataset.desk === 'pc', acts = pc ? [] : top.filter((x) => x.matches('.acts'));
      lay(v, [h, ...acts], [h.querySelector('.pboxes'), ...top.filter((x) => !acts.includes(x)), ...near], [tabs, cols(S.filter((s) => !near.includes(s))), foot]); },
    budget: (v) => { const h = v.querySelector(':scope>.hero3'); if (!h) return; const K = [...v.children].filter((x) => x !== h), i = K.findIndex((x) => x.matches('.hz-sec')), top = i < 0 ? K : K.slice(0, i), S = sections(i < 0 ? [] : K.slice(i)), pc = R.dataset.desk === 'pc';
      const side = named(S, /^(Investi|Dépenses \d|Tous les mois)/), acts = top.filter((x) => x.matches('.acts')), ring = top.filter((x) => x.matches('.hz-ringbox')), t = top.filter((x) => !acts.includes(x) && !ring.includes(x));
      const main = S.filter((s) => !side.includes(s)); lay(v, [h, ...(pc ? [] : acts), ...t, ...(pc ? main : [])], [...(pc ? acts : []), ...ring, ...side], pc ? [] : main); },
    revente: (v) => { const h = v.querySelector(':scope>.hero3'); if (!h) return; const K = [...v.children].filter((x) => x !== h), i = K.findIndex((x) => x.matches('.hz-sec')); lay(v, [h], i < 0 ? K : K.slice(0, i), [i < 0 ? null : cols(sections(K.slice(i)))]); },
    analyse: (v) => { const h = v.querySelector(':scope>.hero3'); if (!h) return; const K = [...v.children], n = K.indexOf(h), S = sections(K.slice(n + 1)), r = named(S, /^(Répartition|Performance|Impôts)/); lay(v, [h, ...S.filter((s) => !r.includes(s))], r, []); },
  };
  const arrange = (k) => { const v = $('#v-' + k); if (!R.dataset.desk || !v || v.querySelector('.dk-g')) return; try { SCREENS[k](v); settle(v); } catch (e) { console.error('Mise en colonnes ' + k, e); } };
  [['renderDash', 'dash'], ['renderPlacements', 'placements'], ['renderBudget', 'budget'], ['renderRevente', 'revente'], ['renderAnalyse', 'analyse']].forEach(([f, k]) => wrap(f, (o, ...a) => keepFocus(() => { measure(); const r = o(...a); arrange(k); if (k === 'placements') paintSide(); return r; })));
  wrap('renderNav', (o) => { o(); measure(); paintSide(); });
  wrap('nav', (o, v) => { o(v); paintSide(); settle($('#v-' + v)); });

  // ---------- Fenêtres : clavier et souris ----------
  const ov = $('#ov'), sh = $('#sheet'); let from = null, down = null;
  const isOn = (s) => { const e = $(s); return !!e && e.classList.contains('on'); };
  sh.tabIndex = -1; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true');
  wrap('openSheet', (o, h) => { if (!isOn('#ov')) from = mark() || { e: document.activeElement }; o(h); reach(); const t = sh.querySelector('h2'); t ? sh.setAttribute('aria-label', t.textContent.trim()) : sh.removeAttribute('aria-label'); if (!sh.contains(document.activeElement)) sh.focus({ preventScroll: true }); });
  wrap('closeSheet', (o) => { const was = isOn('#ov'); o(); if (!was || !from) return; const m = from; from = null; if (m.e && m.e.isConnected && m.e !== document.body && m.e.focus) m.e.focus({ preventScroll: true }); else if (m.z) back(m); else if (document.activeElement) document.activeElement.blur(); });
  W.addEventListener('keydown', (e) => { if (!HZ.on || !isOn('#ov') || isOn('#lock') || isOn('#hlp') || isOn('#hz-s')) return;
    if (e.key === 'Escape') { if (e.target.getAttribute && e.target.getAttribute('aria-expanded') === 'true' && e.target.matches('input')) return; e.preventDefault(); closeSheet(); }
    if (e.key === 'Tab') { const L = all(FOC, sh).filter((x) => !x.disabled && x.offsetWidth), a = L[0], b = L[L.length - 1], c = document.activeElement; if (!a) return; if (!sh.contains(c) || (e.shiftKey && (c === a || c === sh))) { e.preventDefault(); (e.shiftKey ? b : a).focus(); } else if (!e.shiftKey && c === b) { e.preventDefault(); a.focus(); } } }, true);
  // Sélectionner du texte et relâcher la souris hors de la fenêtre ne doit pas fermer un formulaire en cours de saisie
  document.addEventListener('pointerdown', (e) => { down = e.target; }, true);
  document.addEventListener('click', (e) => { if (HZ.on && e.target === ov && down && down !== ov) e.stopImmediatePropagation(); down = null; }, true);

  // ---------- Démarrage, changement de taille ----------
  // Passage d'une disposition à l'autre : tout l'écran est redessiné. Dans la même disposition, horizon.js s'en charge.
  W.addEventListener('resize', () => { const a = R.dataset.desk || '', l = measure() || ''; if (a !== l) keepScroll(() => { renderAll(); }); });
  const ui = W.setUi; W.setUi = function (on) { const r = ui.apply(this, arguments); measure(); paintSide(); return r; };
  if (HZ.on) { measure(); if (R.dataset.desk) keepScroll(() => renderAll()); else reach(); }
})();
