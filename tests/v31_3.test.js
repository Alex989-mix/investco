// v31.3 : centimes dans la Bourse ; chasse aux défauts d'affichage sur TOUS les écrans et fiches
// (« -0 € », « -0,0 % », « +-», NaN, undefined, Infinity, null, chiffres qui débordent de leur carte).
const { openApp, chromium } = require('./harness');
const out = [];
const log = (t, ok, d) => { out.push(ok); console.log((ok ? 'OK  ' : 'BUG ') + t + (d !== undefined && !ok ? '  →  ' + JSON.stringify(d) : '')); };
const BAD = [[/(^|[^\d,])[-−]0(,0+)?\s?(€|%)/, 'moins zéro'], [/\+\s?[-−]/, '+-'], [/\bNaN\b/, 'NaN'], [/\bundefined\b/, 'undefined'], [/Infinity/, 'Infinity'], [/(^|\s)null(\s|$)/, 'null'], [/\[object/, 'objet']];
(async () => {
  const browser = await chromium.launch();
  const { page, errors } = await openApp(browser, { fixedNow: '2026-12-18T10:30:00+01:00' });
  await page.setViewportSize({ width: 390, height: 844 });
  // Cas limites : un titre sans variation (plus-value nulle à l'arrondi), une crypto à petit cours, un PEA avec liquidités
  await page.evaluate(() => { document.querySelector('#splash')?.remove(); closeSheet(); DB.settings.onboarded = true;
    DB.assets.push({ name: 'Zéro pile', ticker: 'ZZZ', type: 'ETF', env: 'PEA', cur: 'EUR', price: 34.96, prev: 34.96, sellFee: 0.005, src: 'auto' }, { name: 'XRP', ticker: 'XRP-EUR', type: 'Crypto', env: 'Revolut', cur: 'EUR', price: 0.7053, sellFee: 0.01, src: 'auto' });
    DB.movements.push({ d: '2026-12-01', p: 'Zéro pile', t: 'Achat', q: 6, pu: null, m: 209.761, f: 0, n: '' }, { d: '2026-09-12', p: 'XRP', t: 'Achat', q: 32.327685, pu: null, m: 38.59, f: 1.99, n: '' }); save(); renderAll(); });
  const scan = (where) => page.evaluate(([B, where]) => { const R = B.map(([s, n]) => [new RegExp(s.slice(1, s.lastIndexOf('/')), s.slice(s.lastIndexOf('/') + 1)), n]), L = [];
    const root = document.querySelector('#ov.on #sheet') || document.querySelector('.view.on') || document.body;
    const t = root.innerText.replace(/[\u00a0\u202f]/g, ' ');
    t.split('\n').forEach((line) => R.forEach(([r, n]) => { if (r.test(line)) L.push(where + ' : ' + n + ' « ' + line.trim().slice(0, 70) + ' »'); }));
    root.querySelectorAll('.hero3,.fiche,.card').forEach((c) => { const C = c.getBoundingClientRect(); if (!C.width) return; c.querySelectorAll('.fv,.h-v,.h-st .v,b').forEach((v) => { const g = document.createRange(); g.selectNodeContents(v); const r = g.getBoundingClientRect(); if (r.width && r.right > C.right + 1) L.push(where + ' : déborde « ' + v.textContent.trim().slice(0, 30) + ' »'); }); });
    return L; }, [BAD.map(([r, n]) => [String(r), n]), where]);
  const pb = [];
  for (const w of [320, 390]) {
    await page.setViewportSize({ width: w, height: 844 });
    const views = await page.evaluate(() => [...document.querySelectorAll('.view')].map((x) => x.id.slice(2)));
    for (const v of views) { await page.evaluate((v) => { closeSheet(); nav(v); }, v); await page.waitForTimeout(60); pb.push(...await scan(w + ' px ' + v)); }
    for (const t of ['bourse', 'epargne', 'life', 'per', 'immo', 'crowd']) { await page.evaluate((t) => { nav('placements'); setPlace(t); }, t); await page.waitForTimeout(60); pb.push(...await scan(w + ' px placements/' + t)); }
    for (const n of await page.evaluate(() => [...DB.assets, ...DB.savings].map((x) => x.name))) { await page.evaluate((n) => { closeSheet(); productDetail(n); }, n); await page.waitForTimeout(40); pb.push(...await scan(w + ' px fiche ' + n)); }
  }
  log('Aucun « -0 € », « -0,0 % », NaN, undefined… ni débordement, sur tous les écrans et fiches à 320 et 390 px', pb.length === 0, [...new Set(pb)].slice(0, 15));
  await page.setViewportSize({ width: 390, height: 844 });
  const b = await page.evaluate(() => { closeSheet(); nav('placements'); setPlace('bourse'); const f = [...document.querySelectorAll('.fiche')].find((x) => /Zéro pile/.test(x.textContent)), x = [...document.querySelectorAll('.fiche')].find((x) => /XRP/.test(x.textContent)), T = (e) => e.innerText.replace(/[\u00a0\u202f]/g, ' ');
    return { z: T(f), zc: f.querySelectorAll('.pbox')[1].className.replace('pbox ', ''), x: T(x), g: [...document.querySelectorAll('#v-placements .grp')].map(T).join(' | ') }; });
  log('Ligne au centime : 209,76 €, plus-value nulle « 0,00 € · 0,0 % » sans couleur', /209,76 €/.test(b.z) && /Depuis l'achat\s*• 0,0 %\s*0,00 €/.test(b.z) && !/[+-]0,00/.test(b.z) && b.zc === 'mut', b);
  log('XRP : 22,80 €, −17,78 € · −43,8 %, groupe « Crypto · Revolut »', /22,80 €/.test(b.x) && /▼ -43,8 %\s*-17,78 €/.test(b.x) && /Crypto · Revolut[^|]*22,80 €/.test(b.g), b);
  log('Totaux des groupes au centime', b.g.split(' | ').every((g) => /\d,\d\d €$/.test(g)), b.g);
  log('Aucune erreur JavaScript', errors.length === 0, errors);
  await browser.close();
  process.exitCode = out.every(Boolean) ? 0 : 1;
})();
