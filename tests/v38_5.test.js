// v38, lot 4 : montants masqués, tuiles de l'Accueil.
const { openApp, chromium } = require('./harness');
const fs = require('fs'), path = require('path'), Fin = require('../app/js/finance.js');
const out = [];
const log = (t, ok, d) => { out.push(!!ok); console.log((ok ? 'OK  ' : 'BUG ') + t + (d !== undefined && !ok ? '  →  ' + JSON.stringify(d).slice(0, 700) : '')); };
const seed = fs.readFileSync(path.join(__dirname, 'fixtures', 'demo_complete.js'), 'utf8');
const P = (k) => `nav('placements');setPlace('${k}')`, SCR = { dash: "nav('dash')", bourse: P('bourse'), epargne: P('epargne'), life: P('life'), per: P('per'), immo: P('immo'), crowd: P('crowd'), budget: "nav('budget')", revente: "nav('revente')", analyse: "nav('analyse')" };
const LI = "DB.savings.findIndex(s=>s.life&&s.type!=='PER')", PI = "DB.savings.findIndex(s=>s.type==='PER')";
const SHEETS = ['hzMore()', 'openTodo()', 'openProjection()', 'openLegacy()', 'taxRecap()', 'hzPea()', 'productDetail(DB.assets[0].name)', 'productDetail(DB.assets[3].name)', 'productDetail("Livret A")', `lifeDetail(${LI})`, `perDetail(${PI})`, 'propDetail(0)', 'loanDetail(0)', 'crowdDetail(0)', 'crowdDetail(3)', 'quickAdd()', 'openTiles()'];
// Montants en chiffres encore visibles : texte, libellés pour lecteur d'écran, graphiques. Les champs de saisie ne comptent pas.
const leaks = (root) => { const L = [], r = document.querySelector(root), re = /\d[\d\s\u00a0\u202f]*(,\d+)?[\s\u00a0\u202f]*(€|euros)/, w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const e = w.currentNode.parentElement; if (e.closest('script,style,textarea') || /^par pas de 50/.test(w.currentNode.data)) continue; const own = e.textContent.replace(/5\s000\s€/g, '').replace(/par pas de 50\s€/g, ''); /* seuil légal et pas du curseur : pas des montants personnels */ if (re.test(own)) L.push(e.textContent.trim().slice(0, 90)); } r.querySelectorAll('[aria-label],[title]').forEach((e) => { const t = (e.getAttribute('aria-label') || '') + ' ' + (e.getAttribute('title') || ''); if (re.test(t)) L.push('aria : ' + t.slice(0, 90)); }); return [...new Set(L)]; };
(async () => {
  { const o = Fin.orderTiles; log('Ordre des tuiles : sans choix, la plus grosse d\'abord', JSON.stringify(o(['a', 'b', 'c'])) === JSON.stringify({ own: false, all: ['a', 'b', 'c'], shown: ['a', 'b', 'c'], hidden: [] }));
    const r = o(['a', 'b', 'c', 'd'], { order: ['c', 'x', 'a', 'c'], hide: ['a', 'y'] }); log('… avec un choix : ordre suivi, doublon et inconnue ignorés, nouvelle à la fin', r.own && r.all.join('') === 'cabd' && r.shown.join('') === 'cbd' && r.hidden.join('') === 'a', r);
    const z = o(['a'], { order: 'abc', hide: null }); log('… un réglage abîmé ne casse rien', !z.own && z.shown.join('') === 'a', z); }
  const browser = await chromium.launch();
  const { page: p, errors } = await openApp(browser, { fixedNow: '2026-12-23T11:00:00+01:00' });
  await p.setViewportSize({ width: 390, height: 844 });
  const go = (k) => p.evaluate((c) => { closeSheet(); (0, eval)(c); scrollTo(0, 0); }, SCR[k]), text = () => p.evaluate(() => document.querySelector('.view.on').textContent);
  await p.evaluate(`(()=>{document.querySelector('#splash')?.remove();closeSheet();${seed};demoSeed();DB.settings.onboarded=true;DB.settings.ui='hz';DB.settings.theme='dark';try{localStorage.setItem('investco_seen_version',APP_V)}catch(e){};histPer='Tout';applyTheme();save();renderAll();})()`);
  const before = {}; for (const k in SCR) { await go(k); before[k] = await text(); }
  const saved = await p.evaluate(() => { const x = Fin.serialize(DB); delete x.meta; return JSON.stringify(x); });
  // ---------- Masquer ----------
  await go('dash'); await p.click('#hz-eye');
  log('L\'œil masque et le dit', await p.evaluate(() => document.querySelector('#hz-eye').getAttribute('aria-pressed') === 'true' && /••••/.test(document.querySelector('#heroval').textContent) && /masqués/.test(document.querySelector('#toast').textContent)));
  let bad = []; for (const k in SCR) { await go(k); const L = await p.evaluate(leaks, '.view.on'); if (L.length) bad.push([k, L]); }
  log('10 écrans : aucun montant lisible, ni affiché ni lu', !bad.length, bad);
  bad = []; for (const s of SHEETS) { await go('dash'); await p.evaluate((c) => (0, eval)(c), s); const on = await p.evaluate(() => document.querySelector('#ov').classList.contains('on')); const L = on ? await p.evaluate(leaks, '#sheet') : ['pas ouverte']; if (L.length) bad.push([s, L]); }
  log(`${SHEETS.length} fenêtres : aucun montant lisible`, !bad.length, bad);
  await go('bourse'); log('Les pourcentages restent', /%/.test(await text()));
  log('Les quantités sont masquées aussi (quantité × cours donnerait le montant)', await p.evaluate(() => { productDetail('Bitcoin'); const t = document.querySelector('#sheet').textContent; closeSheet(); return !/0,0\d{3,}/.test(t); }));
  await go('dash'); await p.evaluate(() => hzRel()); await p.evaluate(() => hzFocus('ep')); bad = await p.evaluate(leaks, '#v-dash'); await p.evaluate(() => hzRel());
  const box = await p.evaluate(() => { const r = document.querySelector('#hzc').getBoundingClientRect(); return { x: r.left + 100, y: r.top + 80 }; }); await p.mouse.move(box.x, box.y); await p.waitForTimeout(60); bad = bad.concat(await p.evaluate(leaks, '#v-dash')); await p.mouse.move(5, 5);
  log('Lecture de la courbe et vue par catégorie : rien ne s\'affiche', !bad.length, bad);
  log('Recherche : rien ne s\'affiche', await p.evaluate(() => { hzSearch(); const i = document.querySelector('#hz-in'); i.value = 'livret'; i.dispatchEvent(new Event('input')); const t = document.querySelector('#hz-out').textContent; hzSearch(false); return /Livret/.test(t) && !/\d[\d\s\u00a0]*(,\d+)?\s*€/.test(t); }));
  await p.evaluate(() => editSaving(0)); log('Formulaire : le solde à modifier reste lisible', await p.evaluate(() => [...document.querySelectorAll('#sheet input')].some((i) => /^\d{4,}/.test(i.value)))); await p.evaluate(() => closeSheet());
  // Import : montants visibles dans la fenêtre, pas derrière
  const im = await p.evaluate(() => { openImport(); document.querySelector('#imp_txt').value = '14/09/2026  VIR LIVRET A  +200,00\n03/09/2026  CARREFOUR  -82,00'; const a = eur(12.5); renderAll(); const back = document.querySelector('#heroval').textContent; const b = eur(12.5); openSheet('<h2>x</h2>'); const c = eur(12.5); openImport(); closeSheet(); return { a, b, back, c, d: eur(12.5), raw: AMT.raw }; });
  log('Import : montants lisibles dans la fenêtre seulement', /12,5/.test(im.a) && /12,5/.test(im.b) && /••••/.test(im.back) && /••••/.test(im.c) && /••••/.test(im.d) && im.raw === 0, im);
  log('PDF : vrais montants, puis tout reste masqué', await p.evaluate(async () => { let seen = ''; const K = window.pdfKit, J = window.jspdf; window.jspdf = {}; window.pdfKit = async () => { seen = eur(1234.5); throw new Error('stop'); }; try { await genFiscalPdf(); } catch (e) {} window.pdfKit = K; window.jspdf = J; return /1\D?234,50/.test(seen) && /••••/.test(eur(1)) && AMT.raw === 0; }));
  log('Le choix ne part ni dans la base ni dans la sauvegarde', await p.evaluate(() => { const x = Fin.serialize(DB); delete x.meta; return JSON.stringify(x); }) === saved && !/hide/.test(await p.evaluate(() => JSON.stringify(DB.settings))));
  // Réouverture : aucun montant, même bref
  await p.addInitScript(() => { window.__seen = []; const re = /\d[\d\s\u00a0\u202f]*(,\d+)?[\s\u00a0\u202f]*€/; new MutationObserver(() => { const v = document.querySelector('#v-dash'); if (v && re.test(v.textContent)) window.__seen.push(v.textContent.slice(0, 60)); }).observe(document, { childList: true, subtree: true, characterData: true }); });
  await p.reload(); await p.waitForTimeout(700);
  // le premier rendu (avant le nouveau design) se fait sous l'écran de démarrage
  const re = await p.evaluate(() => ({ s: window.__seen, t: document.querySelector('#heroval').textContent, h: AMT.hide })); log('Réouverture : choix gardé, aucun montant même bref', re.h && !re.s.length && /••••/.test(re.t), re);
  await go('budget'); const dbl = async () => { await p.click('.view.on .hero3 .h-v'); await p.click('.view.on .hero3 .h-v'); await p.waitForTimeout(60); };
  await dbl(); log('Deux touches sur le grand montant l\'affichent', await p.evaluate(() => !AMT.hide)); await p.waitForTimeout(450);
  await p.click('.view.on .hero3 .h-v'); await p.waitForTimeout(500); await p.click('.view.on .hero3 .h-v'); log('… deux touches lentes ne font rien', await p.evaluate(() => !AMT.hide)); await p.waitForTimeout(450);
  await p.evaluate(() => { histPer = 'Tout'; renderAll(); }); bad = []; for (const k in SCR) { await go(k); if (await text() !== before[k]) bad.push(k); } log('Montants affichés : les 10 écrans sont identiques à avant', !bad.length, bad);
  log('Réglages : même interrupteur', await p.evaluate(() => { openSettings(); const c = document.querySelector('#set_hide'); c.click(); const a = AMT.hide; c.click(); closeSheet(); return a && !AMT.hide; }));
  log('Ancien design : jamais masqué, faute de bouton pour revenir', await p.evaluate(() => { setHide(true); setUi(false); closeSheet(); const t = document.querySelector('#v-dash').textContent; setUi(true); closeSheet(); const u = document.querySelector('#heroval').textContent; setHide(false); return /\d\s*€/.test(t) && !/••••/.test(t) && /••••/.test(u); }));
  // ---------- Tuiles ----------
  const tiles = () => p.evaluate(() => [...document.querySelectorAll('#v-dash .dzs .dz .dh b')].map((b) => b.textContent.trim())), tot = () => p.evaluate(() => [document.querySelector('#heroval').textContent, document.querySelector('.hz-tot>b').textContent].join('|'));
  await go('dash'); const T0 = await tiles(), S0 = await tot(), keys = await p.evaluate(() => hzCats().L.map((x) => x.k));
  await p.click('.hz-pen1'); log('Le crayon ouvre la liste, dans l\'ordre affiché', await p.evaluate(() => [...document.querySelectorAll('#tl_on .hz-tl')].map((r) => r.dataset.k).join()) === keys.join());
  await p.click('#tl_on .hz-tl:nth-child(3) [data-a="up"]'); log('Monter : la tuile avance, le clavier reste dessus', await p.evaluate((k) => document.querySelector('#tl_on .hz-tl:nth-child(2)').dataset.k === k && document.activeElement.closest('.hz-tl').dataset.k === k && /position 2/.test(document.querySelector('#tl_say').textContent), keys[2]));
  await p.evaluate(() => closeSheet()); log('Fermer sans enregistrer ne change rien', (await tiles()).join() === T0.join() && await p.evaluate(() => !DB.settings.tiles));
  await p.click('.hz-pen1'); await p.waitForTimeout(400);
  const hb = await p.evaluate(() => [...document.querySelectorAll('#tl_on .hz-tl .h')].map((h) => { const r = h.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }));
  await p.mouse.move(hb[4].x, hb[4].y); await p.mouse.down(); await p.mouse.move(hb[2].x, hb[2].y, { steps: 5 }); await p.mouse.move(hb[0].x, hb[0].y - 10, { steps: 5 }); await p.mouse.up();
  const want = [keys[4], ...keys.filter((k) => k !== keys[4])]; log('Glisser la cinquième en premier', await p.evaluate(() => [...document.querySelectorAll('#tl_on .hz-tl')].map((r) => r.dataset.k).join()) === want.join());
  await p.click(`.hz-tl[data-k="${keys[1]}"] [data-a="eye"]`); await p.click(`.hz-tl[data-k="${keys[3]}"] [data-a="eye"]`); await p.click('.hz-tla .primary');
  const names = await p.evaluate(() => Object.fromEntries(hzCats().L.map((x) => [x.k, x.n]))), shown = want.filter((k) => k !== keys[1] && k !== keys[3]).map((k) => names[k]);
  log('Accueil : ordre choisi suivi, deux tuiles masquées et signalées', (await tiles()).join() === shown.join() && await p.evaluate(() => /^2 tuiles masquées$/.test(document.querySelector('.hz-hidn').textContent)), [await tiles(), shown]);
  log('Les totaux ne changent pas', await tot() === S0);
  bad = []; for (const [w, h] of [[320, 700], [390, 844], [768, 1024], [1280, 800]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(350); const r = await p.evaluate(() => { const g = document.querySelector('.dzs'), G = g.getBoundingClientRect(), R = [...g.children].map((e) => e.getBoundingClientRect()), A = R.reduce((a, x) => a + (x.width + 10) * (x.height + 10), 0), B = (G.width + 10) * (G.height + 10); const ord = R.every((x, i) => !i || x.top > R[i - 1].top + 2 || x.left > R[i - 1].left); return { ord, fill: A / B, over: document.documentElement.scrollWidth - innerWidth }; }); if (!r.ord || r.fill < .97 || r.over > 0) bad.push([w, r]); }
  log('À 320, 390, 768 et 1 280 px : ordre respecté, aucun trou, rien ne dépasse', !bad.length, bad); await p.setViewportSize({ width: 390, height: 844 });
  await p.reload(); await p.waitForTimeout(600); log('Choix gardé après fermeture', (await tiles()).join() === shown.join());
  await p.click('.hz-hidn'); await p.click('#tl_reset'); await p.click(`#tl_off [data-k="${keys[1]}"] [data-a="eye"]`); await p.click(`#tl_off [data-k="${keys[3]}"] [data-a="eye"]`); await p.click('.hz-tla .primary');
  log('Ordre d\'origine rétabli : l\'Accueil redevient celui d\'avant', (await tiles()).join() === T0.join() && await p.evaluate(() => !DB.settings.tiles && !document.querySelector('.hz-hidn')), await tiles());
  await p.evaluate(() => { openTiles(); hzCats().L.forEach((x) => tileEye(x.k)); tileSave(); }); log('Tout masquer : l\'Accueil reste utilisable', await p.evaluate(() => !document.querySelector('#v-dash .dzs') && /7 tuiles masquées/.test(document.querySelector('.hz-hidn').textContent)) && await tot() === S0);
  log('Aucune erreur JavaScript', errors.length === 0, errors);
  await browser.close();
  const ok = out.filter(Boolean).length; console.log(`\n${ok}/${out.length} vérifications OK`); process.exit(ok === out.length ? 0 : 1);
})();
