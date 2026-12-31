// v38, lot 3 : ordinateur et tablette (disposition, clavier, souris) ; le téléphone ne change pas.
const { openApp, chromium } = require('./harness');
const fs = require('fs'), path = require('path');
const out = [];
const log = (t, ok, d) => { out.push(!!ok); console.log((ok ? 'OK  ' : 'BUG ') + t + (d !== undefined && !ok ? '  →  ' + JSON.stringify(d).slice(0, 500) : '')); };
const css = fs.readFileSync(path.join(__dirname, '..', 'app', 'css', 'desktop.css'), 'utf8');
const seed = fs.readFileSync(path.join(__dirname, 'fixtures', 'demo_complete.js'), 'utf8');
const P = (k) => `nav('placements');setPlace('${k}')`, SCR = { dash: "nav('dash')", bourse: P('bourse'), epargne: P('epargne'), life: P('life'), per: P('per'), immo: P('immo'), crowd: P('crowd'), budget: "nav('budget')", revente: "nav('revente')", analyse: "nav('analyse')" };
(async () => {
  log('desktop.css : seulement les sept tailles de texte, ni dégradé, ni ombre, ni flou', (css.match(/font-size:[^;}]+/g) || []).every((x) => /^font-size:var\(--t[1-7]\)$/.test(x)) && !/gradient|blur|box-shadow|color-mix/.test(css));
  const browser = await chromium.launch();
  const { page: p, errors } = await openApp(browser, { fixedNow: '2026-12-23T11:00:00+01:00' });
  p.on('console', (m) => { if (/Mise en colonnes/.test(m.text())) errors.push(m.text()); });
  const size = async (w, h) => { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(350); };
  const go = (k) => p.evaluate((c) => { closeSheet(); (0, eval)(c); scrollTo(0, 0); }, SCR[k]);
  const words = () => p.evaluate(() => { const w = document.createTreeWalker(document.querySelector('.view.on'), NodeFilter.SHOW_TEXT), L = []; while (w.nextNode()) { const n = w.currentNode, e = n.parentElement; if (n.data.trim() && !e.closest('svg,.subtabs,script,.hz-more') && !/connexion|direct/.test(e.closest('.h-row,.h-l,span')?.textContent || '')) L.push(n.data.trim()); } return L.sort().join('|'); });
  await size(390, 844);
  await p.evaluate(`(()=>{document.querySelector('#splash')?.remove();closeSheet();${seed};demoSeed();DB.settings.onboarded=true;DB.settings.ui='hz';DB.settings.theme='dark';try{localStorage.setItem('investco_seen_version',APP_V)}catch(e){};histPer='Tout';applyTheme();save();renderAll();})()`);
  // Téléphone : aucune trace de la version ordinateur, droit ou couché
  const ref = {}; let bad = [];
  for (const k in SCR) { await go(k); ref[k] = await words(); if (await p.evaluate(() => !!document.documentElement.dataset.desk || !!document.querySelector('.dk-g') || !!document.querySelector('#side').offsetWidth || !document.querySelector('#nav').offsetWidth)) bad.push(k); }
  await size(844, 390); await go('dash'); if (await p.evaluate(() => !!document.documentElement.dataset.desk)) bad.push('couché');
  log('Téléphone, droit ou couché : écrans et barre du bas inchangés', !bad.length, bad);
  // Ordinateur et tablette
  for (const [n, w, h, l] of [['Tablette 768 px', 768, 1024, 'tab'], ['Ordinateur 1 100 px', 1100, 800, 'pc'], ['Ordinateur 1 280 px', 1280, 800, 'pc'], ['Grand écran 1 920 px', 1920, 1080, 'pc']]) { await size(w, h); bad = [];
    for (const k in SCR) { await go(k); await p.waitForTimeout(60);
      const s = await p.evaluate(() => { const v = document.querySelector('.view.on'), W = innerWidth, sd = document.querySelector('#side').getBoundingClientRect(), cut = [...v.querySelectorAll('*')].filter((e) => e.offsetWidth && !e.closest('svg,.subtabs') && (e.getBoundingClientRect().right > W + 1 || e.getBoundingClientRect().left < sd.right - 1)).map((e) => e.className); return { d: document.documentElement.dataset.desk, g: v.querySelectorAll('.dk-g').length, over: document.documentElement.scrollWidth - W, cut: cut.slice(0, 3), nav: document.querySelector('#nav').offsetWidth, cw: v.offsetWidth, cur: [...document.querySelectorAll('#side [aria-current]')].map((e) => e.dataset.k).join() }; });
      const cur = SCR[k].startsWith("nav('placements')") ? (l === 'pc' ? 'placements,p-' + k : 'placements') : k;
      if (s.d !== l || s.g !== 1 || s.over > 0 || s.cut.length || s.nav || s.cw > 1180 || s.cur !== cur) bad.push([k, s]);
      if (w === 1280) { const t = await words(); if (t !== ref[k]) { const A = ref[k].split('|'), B = t.split('|'); bad.push([k, 'texte', A.filter((x) => !B.includes(x)), B.filter((x) => !A.includes(x))]); } } }
    log(`${n} : 10 écrans rangés, rien ne dépasse${w === 1280 ? ', mêmes textes que sur téléphone' : ''}`, !bad.length, bad); }
  // Clavier
  await size(1280, 800); await go('dash');
  await p.focus('#side [data-k="placements"]'); await p.keyboard.press('Enter'); await p.waitForTimeout(80);
  log('Clavier : Entrée ouvre un écran et garde la place dans le menu', await p.evaluate(() => document.querySelector('.view.on').id === 'v-placements' && document.activeElement.dataset.k === 'placements'));
  await p.focus('#side [data-k="p-epargne"]'); await p.keyboard.press('Enter'); await p.waitForTimeout(80);
  log('… les écrans de Placements s\'ouvrent depuis le menu', await p.evaluate(() => placeTab === 'epargne' && document.activeElement.dataset.k === 'p-epargne'));
  await go('dash'); const per = await p.evaluate(() => { const b = [...document.querySelectorAll('#v-dash .hper .ptab')].find((x) => /1 mois/.test(x.textContent)); b.focus(); return !!b; }); await p.keyboard.press('Enter'); await p.waitForTimeout(80);
  log('… changer de période ne perd pas l\'élément choisi', per && await p.evaluate(() => document.activeElement.textContent.trim() === '1 mois' && document.activeElement.isConnected && document.activeElement.getAttribute('aria-selected') === 'true'));
  log('Tout ce qui se touche s\'atteint au clavier', await p.evaluate(() => ['dash', 'placements', 'budget', 'revente', 'analyse'].every((v) => { nav(v); return [...document.querySelectorAll('.view.on [onclick]')].every((e) => e.tabIndex >= 0); })));
  await go('dash'); await p.focus('#side [data-k="add"]'); await p.keyboard.press('Enter'); await p.waitForTimeout(500);
  const s1 = await p.evaluate(() => { const s = document.querySelector('#sheet'), r = s.getBoundingClientRect(); return { on: document.querySelector('#ov').classList.contains('on'), f: s.contains(document.activeElement), c: Math.abs((r.left + r.right) / 2 - innerWidth / 2), t: r.top, b: innerHeight - r.bottom, n: s.getAttribute('aria-label') }; });
  log('Fenêtre centrée, nommée, et le clavier passe dedans', s1.on && s1.f && s1.c < 2 && s1.t >= 20 && Math.abs(s1.t - s1.b) < 3 && s1.n === 'Ajouter', s1);
  let inside = true; for (let i = 0; i < 16; i++) { await p.keyboard.press('Tab'); inside = inside && await p.evaluate(() => document.querySelector('#sheet').contains(document.activeElement)); }
  await p.keyboard.press('Shift+Tab'); inside = inside && await p.evaluate(() => document.querySelector('#sheet').contains(document.activeElement));
  log('… Tab reste dans la fenêtre', inside);
  await p.keyboard.press('Escape'); await p.waitForTimeout(80);
  log('… Échap la ferme et revient au bouton d\'origine', await p.evaluate(() => !document.querySelector('#ov').classList.contains('on') && document.activeElement.dataset.k === 'add'));
  await p.evaluate(() => { document.querySelector('#side [data-k="add"]').focus(); quickAdd(); openImport(); editSaving(-1); closeSheet(); });
  log('… même après plusieurs fenêtres à la suite', await p.evaluate(() => document.activeElement.dataset.k === 'add'));
  await p.evaluate(() => editSaving(-1)); await p.focus('#s_bank'); await p.keyboard.type('credi'); await p.keyboard.press('Escape');
  log('Échap ferme d\'abord la liste des banques, pas le formulaire', await p.evaluate(() => document.querySelector('#ov').classList.contains('on') && document.querySelector('#s_bank').value === 'credi'));
  // Souris
  const box = await p.evaluate(() => { const r = document.querySelector('#s_bank').getBoundingClientRect(); return { x: r.left + 40, y: r.top + r.height / 2 }; });
  await p.mouse.move(box.x, box.y); await p.mouse.down(); await p.mouse.move(box.x - 700, box.y, { steps: 4 }); await p.mouse.up();
  log('Sélectionner du texte jusqu\'en dehors ne ferme pas le formulaire', await p.evaluate(() => document.querySelector('#ov').classList.contains('on') && document.querySelector('#s_bank').value === 'credi'));
  await p.mouse.click(20, 780); log('Un vrai clic en dehors le ferme', await p.evaluate(() => !document.querySelector('#ov').classList.contains('on')));
  await go('dash'); await p.evaluate(() => setHistPer('Tout')); const c = await p.evaluate(() => { const r = document.querySelector('#hzc').getBoundingClientRect(); return { x: r.left + 200, y: r.top + 80 }; });
  const v0 = await p.evaluate(() => document.querySelector('#v-dash .h-l').textContent); await p.mouse.move(c.x, c.y); await p.waitForTimeout(80);
  const v1 = await p.evaluate(() => document.querySelector('#v-dash .h-l').textContent); await p.mouse.move(c.x, 5); await p.waitForTimeout(80);
  log('Survoler la courbe donne la date et la valeur, en sortir revient à aujourd\'hui', /octobre|novembre/.test(v1) && await p.evaluate(() => document.querySelector('#v-dash .h-l').textContent) === v0, [v0, v1]);
  await go('budget'); const t = p.locator('#v-budget .hz-tile').first(), b0 = await t.evaluate((e) => getComputedStyle(e).backgroundColor); await t.hover(); await p.waitForTimeout(300); log('Une tuile réagit au survol', b0 !== await t.evaluate((e) => getComputedStyle(e).backgroundColor));
  // Changement de taille et de design
  await go('budget'); await size(390, 844); log('Fenêtre réduite : on retrouve l\'écran du téléphone', await p.evaluate(() => !document.querySelector('.view.on .dk-g') && !document.documentElement.dataset.desk && document.querySelector('#nav').offsetWidth > 0) && await words() === ref.budget);
  await size(1280, 800); await p.evaluate(() => { setUi(false); closeSheet(); }); await p.waitForTimeout(100);
  log('Ancien design sur ordinateur : inchangé', await p.evaluate(() => !document.documentElement.dataset.desk && !document.querySelector('.view.on .dk-g') && !document.querySelector('#side').offsetWidth && document.querySelector('#nav').offsetWidth > 0));
  await p.evaluate(() => { setUi(true); closeSheet(); }); await p.waitForTimeout(100); log('… et le nouveau revient avec son menu', await p.evaluate(() => document.documentElement.dataset.desk === 'pc' && !!document.querySelector('#v-dash .dk-g') && document.querySelector('#side').offsetWidth === 232));
  // Base vide
  await p.evaluate(() => { onboardCompose(); onboardStart(); }); await p.waitForTimeout(200); bad = [];
  for (const k of ['dash', 'epargne', 'budget', 'revente', 'analyse']) { await go(k); const o = await p.evaluate(() => [document.documentElement.scrollWidth - innerWidth, document.querySelector('.view.on').textContent.trim().length]); if (o[0] > 0 || o[1] < 10) bad.push([k, o]); }
  log('Base vide sur ordinateur : aucun écran cassé', !bad.length, bad);
  log('Aucune erreur JavaScript', errors.length === 0, errors);
  await browser.close();
  const ok = out.filter(Boolean).length; console.log(`\n${ok}/${out.length} vérifications OK`); process.exit(ok === out.length ? 0 : 1);
})();
