// v32 : la page ne remonte plus (cours en direct, enregistrement) ; modèle B (cartes, blocs Aujourd'hui / Depuis l'achat) ; nom affiché.
const { openApp, chromium } = require('./harness');
const out = [];
const log = (t, ok, d) => { out.push(ok); console.log((ok ? 'OK  ' : 'BUG ') + t + (d !== undefined && !ok ? '  →  ' + JSON.stringify(d) : '')); };
const N = (s) => String(s || '').replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();
(async () => {
  const browser = await chromium.launch();
  const { page, errors } = await openApp(browser, { fixedNow: '2026-12-20T22:55:00+01:00' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { document.querySelector('#splash')?.remove(); closeSheet(); DB.settings.onboarded = true;
    DB.assets.push({ name: 'AM.P.NAS.-100 UC.ETF S ACC FCP', ticker: 'PNAS', type: 'ETF', env: 'PEA', cur: 'EUR', price: 6.683, prev: 6.369, chg: 4.93, chgT: Date.now(), sellFee: 0.005, src: 'auto', isin: 'FR0013412038' },
      { name: 'XRP', ticker: 'XRP-EUR', type: 'Crypto', env: 'Revolut', cur: 'EUR', price: 0.7053, prev: 0.70636, chg: -0.15, chgT: Date.now(), sellFee: 0.01, src: 'auto' });
    DB.movements.push({ d: '2026-12-01', p: 'AM.P.NAS.-100 UC.ETF S ACC FCP', t: 'Achat', q: 32, pu: null, m: 210.93, f: 0, n: '' }, { d: '2026-09-12', p: 'XRP', t: 'Achat', q: 32.327685, pu: null, m: 38.59, f: 1.99, n: '' });
    save(); renderAll(); nav('placements'); setPlace('bourse'); });
  // ===== Défilement =====
  await page.evaluate(() => window.scrollTo(0, 900)); await page.waitForTimeout(100);
  const y0 = await page.evaluate(() => window.scrollY);
  await page.evaluate(() => { LIVE.dirty = true; livePaint(); }); await page.waitForTimeout(100);
  const y1 = await page.evaluate(() => window.scrollY);
  await page.evaluate(() => renderAll()); await page.waitForTimeout(100);
  const y2 = await page.evaluate(() => window.scrollY);
  log('Cours en direct puis enregistrement : la page reste à sa place', y0 > 500 && y1 === y0 && y2 === y0, [y0, y1, y2]);
  await page.evaluate(() => nav('budget')); log('Changer d\'écran ramène toujours en haut', await page.evaluate(() => window.scrollY) === 0);
  await page.evaluate(() => { nav('placements'); setPlace('bourse'); });
  // ===== Modèle B =====
  const card = (re) => page.evaluate((re) => { const f = [...document.querySelectorAll('#place-body .fiche')].find((x) => new RegExp(re).test(x.textContent)); return f && { t: f.innerText.replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' '), b: [...f.querySelectorAll('.pbox')].map((x) => x.className.replace('pbox ', '')), ini: f.querySelector('.ini').textContent }; }, re);
  const n = await card('PNAS|NAS');
  log('Carte ETF : initiales, quantité × cours, « Aujourd\'hui ▲ +4,93 % +10,05 € » vert, « Depuis l\'achat ▲ +1,4 % +2,93 € » vert', n && n.ini === 'PN' && /32 parts × 6,683 €/.test(n.t) && /Aujourd'hui ▲ \+4,93 % \+10,05 €/.test(n.t) && /Depuis l'achat ▲ \+1,4 % \+2,93 €/.test(n.t) && n.b.join() === 'pos,pos', n);
  const x = await card('XRP');
  log('Carte XRP : deux blocs rouges, ▼ −0,15 % et ▼ −43,8 %', x && /Aujourd'hui ▼ -0,15 % -0,03 €/.test(x.t) && /Depuis l'achat ▼ -43,8 % -17,78 €/.test(x.t) && x.b.join() === 'neg,neg', x);
  const h = await page.evaluate(() => ({ t: document.querySelector('#place-body .hero3').innerText.replace(/[\u00a0\u202f]/g, ' '), b: [...document.querySelectorAll('#place-body .hero3 .pbox')].map((x) => x.className), g: [...document.querySelectorAll('#place-body .gperf')].map((x) => x.innerText.replace(/[\u00a0\u202f]/g, ' ')) }));
  log('Totaux globaux colorés selon le sens, totaux d\'enveloppe aussi', h.b.length === 2 && h.b.every((c) => /pos|neg|mut/.test(c)) && h.g.some((g) => /depuis l'achat ▼ -17,78 €/.test(g)), h);
  log('Pastille de couleur par enveloppe', await page.evaluate(() => [...document.querySelectorAll('#place-body .gdot')].map((d) => d.style.background).filter(Boolean).length >= 3));
  // ===== Nom affiché, sans perdre de champ =====
  await page.evaluate(() => editAsset(DB.assets.findIndex((a) => a.ticker === 'PNAS'))); await page.fill('#a_short', 'Amundi Nasdaq-100');
  await page.locator('#sheet button', { hasText: 'Enregistrer' }).click(); await page.waitForTimeout(150);
  const s = await page.evaluate(() => { const a = DB.assets.find((x) => x.ticker === 'PNAS'); productDetail(a.name); return { short: a.short, prev: a.prev, name: a.name, top: document.querySelector('#sheet h2').textContent, sub: document.querySelector('#sheet .t-sub').textContent, list: [...document.querySelectorAll('#place-body .t-name')].map((e) => e.textContent).join('|') }; });
  log('Nom affiché enregistré, nom complet et cours de la veille conservés', s.short === 'Amundi Nasdaq-100' && s.prev === 6.369 && s.name === 'AM.P.NAS.-100 UC.ETF S ACC FCP' && s.top === 'Amundi Nasdaq-100' && /AM\.P\.NAS/.test(s.sub) && /Amundi Nasdaq-100/.test(s.list), s);
  const fb = await page.evaluate(() => [...document.querySelectorAll('#sheet .hero3 .pbox')].map((x) => x.innerText.replace(/\s+/g, ' ')).join(' | '));
  log('Fiche : mêmes blocs « Aujourd\'hui » et « Depuis l\'achat »', /Aujourd'hui ▲ \+4,93 %/.test(fb) && /Depuis l'achat ▲ \+1,4 %/.test(fb), fb);
  // ===== Toutes les pages en cartes, en sombre et en clair =====
  for (const th of ['dark', 'light']) {
    await page.evaluate((th) => { closeSheet(); document.documentElement.dataset.theme = th; }, th);
    const tabs = await page.evaluate(() => { const R = {}; ['bourse', 'epargne', 'life', 'per', 'immo', 'crowd'].forEach((t) => { setPlace(t); const f = document.querySelector('#place-body .lgrp .fiche'); R[t] = f ? getComputedStyle(f).borderRadius : 'aucune'; }); return R; });
    log(`Thème ${th} : les listes de chaque onglet sont des cartes arrondies`, Object.values(tabs).every((r) => r === '18px' || r === 'aucune'), tabs);
  }
  log('Aucune erreur JavaScript', errors.length === 0, errors);
  await browser.close();
  process.exitCode = out.every(Boolean) ? 0 : 1;
})();
