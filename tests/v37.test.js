// v37 : épuration du nouveau design. Rien de décoratif ne doit revenir (dégradé, flou, ombre), et aucun nom saisi ne doit être modifié.
const { openApp, chromium } = require('./harness');
const fs = require('fs'), path = require('path');
const out = [];
const log = (t, ok, d) => { out.push(!!ok); console.log((ok ? 'OK  ' : 'BUG ') + t + (d !== undefined && !ok ? '  →  ' + JSON.stringify(d).slice(0, 400) : '')); };
const V = { accueil: "nav('dash')", bourse: "nav('placements');setPlace('bourse')", epargne: "nav('placements');setPlace('epargne')", vie: "nav('placements');setPlace('life')", immo: "nav('placements');setPlace('immo')", projets: "nav('placements');setPlace('crowd')", budget: "nav('budget')", revente: "nav('revente')", analyse: "nav('analyse')", details: 'hzMore()', ajouter: 'quickAdd()', importer: 'openImport()', fiche: 'productDetail(DB.assets[0].name)', reglages: 'openSettings()' };
(async () => {
  const browser = await chromium.launch();
  const { page: p, errors } = await openApp(browser, { fixedNow: '2026-12-23T11:00:00+01:00' });
  await p.setViewportSize({ width: 390, height: 844 });
  const seed = fs.readFileSync(path.join(__dirname, 'fixtures', 'demo_complete.js'), 'utf8');
  await p.evaluate(`(()=>{document.querySelector('#splash')?.remove();closeSheet();${seed};demoSeed();DB.settings.onboarded=true;DB.settings.ui='hz';try{localStorage.setItem('investco_seen_version',APP_V)}catch(e){};renderAll();})()`);
  for (const theme of ['dark', 'light']) {
    const bad = [];
    for (const [n, c] of Object.entries(V)) {
      await p.evaluate(`(()=>{closeSheet();DB.settings.theme='${theme}';applyTheme();${c}})()`); await p.waitForTimeout(120);
      bad.push(...await p.evaluate((n) => { const L = []; const see = (el, ps) => { const s = getComputedStyle(el, ps); if (ps && (s.content === 'none' || s.display === 'none')) return; const w = [];
        if (/gradient/.test(s.backgroundImage)) w.push('dégradé'); if (s.backdropFilter && s.backdropFilter !== 'none') w.push('flou'); if (/rgba?\([^)]*\) 0px [1-9]\d*px [1-9]/.test(s.boxShadow)) w.push('ombre'); if (w.length) L.push(n + ' ' + (el.id || el.className) + (ps || '') + ' ' + w); };
        document.querySelectorAll('.top,.top *,.nav,.nav *,.view.on *,.ov.on,.ov.on *').forEach((e) => { if (e.offsetParent === null && getComputedStyle(e).position !== 'fixed') return; if (/^(INPUT|SELECT|OPTION)$/.test(e.tagName)) return; see(e); see(e, '::before'); }); return L; }, n));
    }
    log(`Ni dégradé, ni flou, ni ombre portée (${theme === 'dark' ? 'sombre' : 'clair'})`, !bad.length, [...new Set(bad)]);
  }
  const names = await p.evaluate(() => { DB.savings[0].name = 'Livret · Léa'; DB.expenses[0].label = 'Cours · piano'; closeSheet(); renderAll(); nav('placements'); setPlace('epargne'); return document.querySelector('#place-body').textContent.includes('Livret · Léa'); });
  log('Un nom saisi avec « · » reste tel quel', names);
  log('Le montant de l\'accueil est exact dès l\'affichage', await p.evaluate(() => { dashAnimated = false; nav('dash'); renderDash(); const f = (s) => s.replace(/\s/g, ''); return f(document.querySelector('#heroval').textContent) === f(eur(consolidate().net)); }));
  log('Couleur d\'une catégorie stable si un module est masqué', await p.evaluate(() => { const c = () => { quickAdd(); return [...document.querySelectorAll('.hz-tools button')].find((b) => /editProperty/.test(b.getAttribute('onclick'))).style.getPropertyValue('--c'); }, a = c(); DB.settings.modules = Mods.setOn(DB.settings.modules, 'crowd', false); return a === c() && a === '#B08A4E'; }));
  const html = fs.readFileSync(path.join(__dirname, '..', 'app', 'index.html'), 'utf8'), dry = [...html.matchAll(/toast\('((?:[^'\\]|\\.)*)',true\)/g)].map((m) => m[1]).filter((m) => /^[^.(]{1,40} \?$|invalide$/.test(m));
  log('Messages d\'erreur : aucune question en deux mots', !dry.length, dry);
  log('Une erreur dit quoi faire et tient dans l\'écran', await p.evaluate(() => { closeSheet(); editSaving(-1); document.querySelector('#s_name').value = ''; saveSaving(-1); const t = document.querySelector('#toast'), b = t.getBoundingClientRect(); return t.textContent === 'Donnez un nom au compte.' && b.left >= 0 && b.right <= innerWidth; }));
  // Tuiles à dessin : aucune case vide, quelle que soit la combinaison de catégories ; montants et parts toujours affichés
  const grid = await p.evaluate(() => { closeSheet(); DB.settings.modules = Mods.setOn(DB.settings.modules, 'crowd', true); nav('dash'); const o = hzCats, C = o(), bad = []; for (let m = 1; m < 1 << C.L.length; m++) { for (const h of [0, 1]) { const L = C.L.filter((_, i) => m >> i & 1), tot = L.reduce((a, x) => a + x.v, 0) + h * 50; window.hzCats = () => ({ L, hid: h ? [{ n: 'Crypto' }] : [], hv: h * 50, tot, debt: 0, net: tot }); renderDash();
        const g = document.querySelector('.dzs'), G = g.getBoundingClientRect(), T = [...g.children].map((e) => e.getBoundingClientRect()), area = T.reduce((a, r) => a + (r.width + 10) * (r.height + 10), 0); if (Math.abs(area - (G.width + 10) * (G.height + 10)) > 50) bad.push(L.map((x) => x.k).join() + h); if (g.querySelectorAll('strong').length !== L.length + h || g.querySelectorAll('.dv em').length !== L.length + h) bad.push('montant ' + m); } } window.hzCats = o; renderDash(); return bad; });
  log('Tuiles : aucun trou, 254 combinaisons', !grid.length, grid.slice(0, 5));
  // Vu sur un iPhone SE : « Livret A » coupé à un pixel près
  const cut = []; for (const w of [320, 360, 375, 390]) { await p.setViewportSize({ width: w, height: 700 }); await p.evaluate(() => { nav('dash'); renderDash(); }); cut.push(...await p.evaluate((w) => { const L = [...document.querySelectorAll('.jars b')]; return L.length ? L.filter((e) => e.scrollWidth > e.clientWidth).map((e) => w + ' ' + e.textContent) : ['aucun livret à ' + w]; }, w)); } await p.setViewportSize({ width: 390, height: 844 });
  log('Tuile Épargne : noms des livrets entiers de 320 à 390 px', !cut.length, cut);
  log('Tuiles : données manquantes sans erreur', await p.evaluate(() => { const k = ['loans', 'crowd', 'history', 'dayPx', 'histPx'], o = k.map((x) => DB[x]), sv = DB.savings.map((s) => s.open); DB.loans = []; DB.history = []; DB.dayPx = []; DB.histPx = []; DB.savings.forEach((s) => { s.open = ''; }); renderDash(); const a = document.querySelector('.dzs').textContent; nav('placements'); setPlace('bourse'); const b = document.querySelector('#place-body').textContent; k.forEach((x, i) => { DB[x] = o[i]; }); DB.savings.forEach((s, i) => { s.open = sv[i]; }); renderAll(); return /entièrement à vous/.test(a) && !/NaN|undefined|Invalid/.test(a + b); }));
  log('Bourse : chaque ligne montre jour et total', await p.evaluate(() => { nav('placements'); setPlace('bourse'); const n = DB.assets.filter((a) => assetCalc(a).qty > 0).length; return [...document.querySelectorAll('#place-body .jt, #place-body .dzs .hz-tile .ft')].filter((e) => /Jour/.test(e.textContent) && /Total/.test(e.textContent)).length === n; }));
  // En-tête opaque une fois la page défilée : sinon les montants transparaissent derrière le titre
  const head = []; for (const theme of ['dark', 'light']) for (const v of ['dash', 'budget', 'placements']) { await p.evaluate(([t, v]) => { DB.settings.theme = t; applyTheme(); nav(v); scrollTo(0, 600); }, [theme, v]); await p.waitForTimeout(350); const r = await p.evaluate(() => { const s = getComputedStyle(document.querySelector('.top')); return [scrollY > 0, s.backgroundColor, s.backdropFilter]; }); if (!r[0] || !/^rgb\(/.test(r[1]) || r[2] !== 'none') head.push([theme, v, r]); }
  log('En-tête opaque au défilement (sombre et clair)', !head.length, head);
  log('Aucune erreur JavaScript', !errors.length, errors);
  await browser.close(); process.exitCode = out.every(Boolean) ? 0 : 1;
})();
