// v30.1 : les chiffres des cartes ne se chevauchent plus (fiche Bitcoin à 8 décimales), sur toutes les fiches et tailles d'écran.
const { openApp, chromium } = require('./harness');
const out = [];
const log = (t, ok, d) => { out.push(ok); console.log((ok ? 'OK  ' : 'BUG ') + t + (d !== undefined && !ok ? '  →  ' + JSON.stringify(d) : '')); };
(async () => {
  const browser = await chromium.launch();
  const { page, errors } = await openApp(browser, { fixedNow: '2026-12-17T22:40:00+01:00' });
  await page.evaluate(() => { document.querySelector('#splash')?.remove(); closeSheet(); DB.settings.onboarded = true;
    DB.movements = DB.movements.filter((m) => m.p !== 'Bitcoin'); DB.movements.push({ d: '2026-01-05', p: 'Bitcoin', t: 'Achat', q: 0.02345678, pu: null, m: 1400, f: 0, n: '' }); DB.assets.find((a) => a.name === 'Bitcoin').price = 43210; save(); renderAll(); });
  // Chaque valeur doit tenir dans sa colonne, sans toucher la suivante ni sortir de la carte
  const bad = () => page.evaluate(() => { const L = []; document.querySelectorAll('.hero3').forEach((h) => { const H = h.getBoundingClientRect(); if (!H.width) return; const R = [...h.querySelectorAll('.h-st .v')].map((v) => { const g = document.createRange(); g.selectNodeContents(v); const b = g.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, x: v.textContent }; });
    R.forEach((a, i) => { if (a.r > H.right - 4) L.push('hors carte : ' + a.x); const n = R[i + 1]; if (n && Math.abs(n.t - a.t) < 5 && a.r > n.l - 2) L.push(a.x + ' / ' + n.x); }); }); return L; });
  for (const w of [320, 360, 390]) {
    await page.setViewportSize({ width: w, height: 844 }); const pb = [];
    for (const n of await page.evaluate(() => [...DB.assets, ...DB.savings].map((x) => x.name))) { await page.evaluate((x) => { closeSheet(); productDetail(x); }, n); await page.waitForTimeout(40); (await bad()).forEach((x) => pb.push(n + ' : ' + x)); if (process.env.SHOT && n === 'Bitcoin') { await page.waitForTimeout(500); await page.screenshot({ path: `${process.env.SHOT}/w${w}.png` }); } }
    await page.evaluate(() => closeSheet());
    for (const t of ['bourse', 'epargne', 'life', 'per', 'immo', 'crowd']) { await page.evaluate((x) => { nav('placements'); setPlace(x); }, t); await page.waitForTimeout(40); (await bad()).forEach((x) => pb.push(t + ' : ' + x)); }
    for (const v of await page.evaluate(() => [...document.querySelectorAll('.view')].map((x) => x.id.slice(2)).filter((x) => x !== 'placements'))) { await page.evaluate((x) => nav(x), v); await page.waitForTimeout(40); (await bad()).forEach((x) => pb.push(v + ' : ' + x)); }
    log(`Écran de ${w} px : aucun chiffre qui se chevauche dans les cartes`, pb.length === 0, pb);
  }
  const t = await page.evaluate(() => { productDetail('Bitcoin'); return document.querySelector('#sheet .h-st').textContent.replace(/[\u00a0\u202f]/g, ' '); });
  log('Bitcoin : quantité exacte, unité dessous, cours et prix de revient sans centimes', /0,02345678\s*BTC/.test(t) && /43 210 €/.test(t) && /59 684 €/.test(t), t);
  log('Aucune erreur JavaScript', errors.length === 0, errors);
  await browser.close();
  process.exitCode = out.every(Boolean) ? 0 : 1;
})();
