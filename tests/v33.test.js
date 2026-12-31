// v33 : « le mélange » (anneau de répartition, onglets, lignes groupées par enveloppe avec colonnes Jour / Total), logos.
const { openApp, chromium } = require('./harness');
const out = [];
const log = (t, ok, d) => { out.push(ok); console.log((ok ? 'OK  ' : 'BUG ') + t + (d !== undefined && !ok ? '  →  ' + JSON.stringify(d) : '')); };
const N = (s) => String(s || '').replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();
(async () => {
  const browser = await chromium.launch();
  const { page, errors } = await openApp(browser, { fixedNow: '2026-12-21T15:00:00+01:00' });
  await page.setViewportSize({ width: 390, height: 844 });
  // Aucune requête de logo ne doit partir vers l'extérieur pendant le test : on les intercepte et on note l'adresse
  const calls = [];
  await page.route(/brandfetch|coingecko/, (r) => { calls.push(r.request().url());
    if (/coins\/markets/.test(r.request().url())) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ id: 'ripple', image: 'https://coin-images.coingecko.com/coins/images/44/large/xrp.png' }, { id: 'ripple2', image: 'https://evil.example/x.png' }]) });
    return r.fulfill({ status: 404, body: '' }); });
  await page.evaluate(() => { document.querySelector('#splash')?.remove(); closeSheet(); Estab.BRANDFETCH_ID = ''; /* v38 : l'identifiant de l'appli est testé dans v38_2 */ DB.settings.onboarded = true; localStorage.removeItem('investco_logos'); LOGOS = {}; logoTried = false; DB.assets = []; DB.movements = []; DB.savings = [];
    DB.assets.push({ name: 'AM.P.NAS.-100 UC.ETF S ACC FCP', short: 'Amundi Nasdaq-100', ticker: 'PNAS', type: 'ETF', env: 'PEA', cur: 'EUR', price: 6.683, prev: 6.369, chg: 4.93, chgT: Date.now(), sellFee: 0.005, src: 'auto', isin: 'FR0013412038' },
      { name: 'XRP', ticker: 'XRP-EUR', type: 'Crypto', env: 'Revolut', cur: 'EUR', price: 0.7053, prev: 0.70636, chg: -0.15, chgT: Date.now(), sellFee: 0.01, src: 'auto' });
    DB.movements.push({ d: '2026-12-01', p: 'AM.P.NAS.-100 UC.ETF S ACC FCP', t: 'Achat', q: 32, pu: null, m: 210.93, f: 0, n: '' }, { d: '2026-09-12', p: 'XRP', t: 'Achat', q: 32.327685, pu: null, m: 38.59, f: 1.99, n: '' });
    save(); renderAll(); nav('placements'); setPlace('bourse'); });
  await page.waitForTimeout(300);
  // ===== Répartition =====
  const rep = await page.evaluate(() => { const r = document.querySelector('#place-body .rep'); return r && { arcs: r.querySelectorAll('circle[stroke-dasharray]').length, t: r.innerText.replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ') }; });
  log('Anneau de répartition : une part par enveloppe, montant et pourcentage', rep && rep.arcs === 2 && /PEA 213,86 € 90 %/.test(rep.t) && /Revolut 22,80 € 10 %/.test(rep.t), rep);
  // ===== Lignes =====
  const row = (re) => page.evaluate((re) => { const f = [...document.querySelectorAll('#place-body .prow')].find((x) => new RegExp(re).test(x.textContent)); return f && { t: f.innerText.replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' '), c: [...f.querySelectorAll('.pc')].map((x) => x.className.replace('pc ', '')), ini: f.querySelector('.ini').textContent }; }, re);
  const n = await row('Nasdaq');
  log('Ligne ETF : nom affiché, valeur, Jour ▲ +4,93 % +10,05 €, Total ▲ +1,4 % +2,93 €, en vert', n && /^PN Amundi Nasdaq-100 213,86 € ▲ \+4,93 % \+10,05 € ▲ \+1,4 % \+2,93 €$/.test(n.t) && n.c.join() === 'pos,pos', n);
  const x = await row('XRP');
  log('Ligne XRP : deux colonnes rouges', x && /▼ -0,15 % -0,03 €/.test(x.t) && /▼ -40,9 % -15,79 €/.test(x.t) && x.c.join() === 'neg,neg', x);
  const g = await page.evaluate(() => [...document.querySelectorAll('#place-body .grp.hasdot')].map((e) => e.innerText.replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ')));
  log('Lignes regroupées par enveloppe avec leur total', g.length === 2 && /PEA.*213,86 €/.test(g[0]) && /Crypto · Revolut 22,80 €/.test(g[1]), g);
  log('En-têtes de colonnes Position / Jour / Total', await page.evaluate(() => document.querySelectorAll('#place-body .pcard .phead').length === 2 && /Position\s*Jour\s*Total/.test(document.querySelector('.phead').innerText)));
  // ===== Onglets =====
  await page.locator('#place-body .ptab', { hasText: 'Crypto' }).click(); await page.waitForTimeout(100);
  const onlyC = await page.evaluate(() => [...document.querySelectorAll('#place-body .prow b')].map((e) => e.textContent));
  await page.locator('#place-body .ptab', { hasText: 'Actions et ETF' }).click(); await page.waitForTimeout(100);
  const onlyS = await page.evaluate(() => [...document.querySelectorAll('#place-body .prow b')].map((e) => e.textContent));
  const tot = await page.evaluate(() => document.querySelector('#place-body .hero3 .h-v').textContent.replace(/[\u00a0\u202f]/g, ' '));
  log('Onglets : Crypto ne montre que XRP, Actions et ETF que l\'ETF, le total reste global', onlyC.join() === 'XRP' && onlyS.join() === 'Amundi Nasdaq-100' && tot === '236,66 €', { onlyC, onlyS, tot });
  await page.locator('#place-body .ptab', { hasText: 'Tout' }).click();
  // ===== Ligne → fiche =====
  await page.locator('.prow', { hasText: 'XRP' }).click(); await page.waitForTimeout(450);
  log('Toucher une ligne ouvre sa fiche', await page.evaluate(() => /XRP/.test(document.querySelector('#sheet h2')?.textContent || '')));
  await page.evaluate(() => closeSheet()); await page.waitForTimeout(300);
  // ===== Logos =====
  await page.waitForTimeout(300);
  const lg = { x: calls.filter((u) => /coin-images/.test(u)), stored: await page.evaluate(() => localStorage.getItem('investco_logos')) };
  log('Logo crypto depuis CoinGecko, mémorisé ; adresse d\'image d\'un autre site refusée', /coin-images\.coingecko\.com/.test(lg.x.join()) && /ripple/.test(lg.stored) && !/evil/.test(lg.stored), lg);
  log('Sans identifiant Brandfetch, aucune requête Brandfetch', !calls.some((u) => /brandfetch/.test(u)), calls);
  await page.evaluate(() => { openSettings(); }); await page.waitForTimeout(400);
  await page.fill('#set_bf', '  idTEST123 '); await page.evaluate(() => saveSettings()); await page.waitForTimeout(200);
  await page.evaluate(() => { closeSheet(); nav('placements'); setPlace('bourse'); }); await page.waitForTimeout(300);
  const bf = { id: await page.evaluate(() => DB.settings.brandfetchId), src: calls.filter((u) => /brandfetch/.test(u)).join(' ') };
  log('Identifiant Brandfetch enregistré ; seul l\'ISIN part dans l\'adresse', bf.id === 'idTEST123' && /cdn\.brandfetch\.io\/isin\/FR0013412038\/w\/80\/h\/80\/fallback\/404\?c=idTEST123/.test(bf.src), bf);
  await page.waitForTimeout(300);
  log('ISIN inconnu : repli sur le logo de l\'émetteur (Amundi), puis initiales', calls.some((u) => /cdn\.brandfetch\.io\/domain\/amundi\.com\/w\/80\/h\/80\/fallback\/404\?c=idTEST123/.test(u)), calls);
  log('Émetteur lu dans le nom : AM./Amundi, iShares, Lyxor ; rien pour une action ou une crypto', await page.evaluate(() => issuerDomain({ name: 'AM.PEA MSCI EMERG.ESG', type: 'ETF' }) === 'amundi.com' && issuerDomain({ name: 'iShares Core MSCI World', type: 'ETF' }) === 'ishares.com' && issuerDomain({ name: 'LYXOR PEA NASDAQ', type: 'ETF' }) === 'lyxor.com' && issuerDomain({ name: 'Apple', type: 'Action' }) === null && issuerDomain({ name: 'XRP', type: 'Crypto' }) === null));
  log('Logo introuvable (404) : l\'image disparaît, les initiales restent', await page.evaluate(() => { const r = [...document.querySelectorAll('.prow')].find((x) => /Nasdaq/.test(x.textContent)); return !r.querySelector('img') && r.querySelector('.ini').textContent === 'PN'; }));
  log('CSP : images Brandfetch et CoinGecko autorisées', await page.evaluate(() => /img-src[^;]*cdn\.brandfetch\.io[^;]*coin-images\.coingecko\.com/.test(document.querySelector('meta[http-equiv="Content-Security-Policy"]').content)));
  // ===== Rien ne dépasse, à 320 et 390 px =====
  for (const w of [320, 390]) {
    await page.setViewportSize({ width: w, height: 800 }); await page.evaluate(() => renderAll()); await page.waitForTimeout(150);
    const ov = await page.evaluate((w) => [...document.querySelectorAll('#place-body .prow > *, #place-body .rep .ri')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.className + ':' + e.textContent).concat(document.documentElement.scrollWidth > w ? ['page'] : []), w);
    log(`Rien ne déborde à ${w} px`, ov.length === 0, ov);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  // ===== Autres pages =====
  await page.evaluate(() => { DB.savings.push({ name: 'Mon livret test', type: 'Livret A', cap: 5000, bank: 'X' }, { name: 'Mon AV test', type: 'Assurance-vie', cap: 2000, bank: 'Y' }); DB.movements.push({ d: '2026-01-05', p: 'Mon livret test', t: 'Dépôt', q: null, pu: null, m: 5000, f: 0, n: '' }, { d: '2026-01-05', p: 'Mon AV test', t: 'Dépôt', q: null, pu: null, m: 2000, f: 0, n: '' }); save(); renderAll(); nav('placements'); setPlace('epargne'); });
  await page.waitForTimeout(150);
  const ep = await page.evaluate(() => ({ t: (document.querySelector('#place-body .rep')?.innerText || '').replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' '), rep: !!document.querySelector('#place-body .rep'), card: getComputedStyle(document.querySelector('#place-body .lgrp')).borderTopWidth, sep: [...document.querySelectorAll('#place-body .lgrp .fiche')].map((f) => getComputedStyle(f).borderTopWidth) }));
  log('Épargne : anneau de répartition, lignes réunies dans une carte avec séparateurs', ep.rep && /Épargne réglementée 5 000 € 71 %/.test(ep.t) && ep.card === '1px' && ep.sep.length >= 1 && ep.sep[0] === '0px', ep);
  log('Aucune erreur JavaScript', errors.length === 0, errors);
  await browser.close();
  const ok = out.filter(Boolean).length; console.log(`\n${ok}/${out.length} vérifications OK`); process.exit(ok === out.length ? 0 : 1);
})();
