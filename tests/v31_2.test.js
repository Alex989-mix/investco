// v31.2 : avis d'opéré PDF (texte tel qu'extrait par pdf.js d'un avis fictif au format BoursoBank), valeur au centime.
const { openApp, chromium, SRC } = require('./harness');
const path = require('path'), fs = require('fs'), C = require(path.resolve(SRC, 'js/csvimport.js'));
const out = [];
const log = (t, ok, d) => { out.push(ok); console.log((ok ? 'OK  ' : 'BUG ') + t + (d !== undefined && !ok ? '  →  ' + JSON.stringify(d) : '')); };
const AV = fs.readFileSync(path.join(__dirname, 'fixtures', 'avis_boursobank.txt'), 'utf8');
(async () => {
  const r = C.readAvis(AV), k = r.rows.map((x) => [x.date, x.kind, x.name, x.isin, x.q, x.pu, x.m, x.fee].join(' ')).join(' | ');
  log('Avis BoursoBank : reconnu, ni relevé bancaire ni historique CSV', C.looksAvis(AV) && !C.looksStocks(AV) && !C.looksAvis('Date;Libellé;Montant\n01/01/2026;ACHAT COMPTANT;-1,00\n'));
  log('Deux avis : achat sans frais (63 × 6,284 = 395,89 €), vente avec 1,99 € de frais, PEA', k === '2026-12-04 Achat AMUNDI PEA MONDE UCITS ETF EUR FR001400U5Q4 63 6.284 395.89 0 | 2026-12-10 Vente TOTALENERGIES SE FR0000120271 10 55.1 551 1.99' && r.env === 'PEA', k);
  // Mise en page différente : heure collée, quantité séparée de la date, cases dans un autre ordre
  const AV2 = 'Compte-titres\nACHAT COMPTANT ETR\n05/12/2026\n16:47:35 Référence : 1\nAPPLE INC\nCode ISIN : US0378331005\nQuantité 3\nCours exécuté : 180,50 EUR\nMontant brut Commission Frais Montant net au débit de votre compte\n541,50 EUR 2,50 EUR 1,00 EUR 545,00 EUR\n';
  const r2 = C.readAvis(AV2).rows[0];
  log('Autre mise en page : quantité retrouvée par le calcul, frais = net − brut, compte-titres', r2 && r2.q === 3 && r2.m === 541.5 && r2.fee === 3.5 && r2.name === 'APPLE INC' && C.readAvis(AV2).env === 'CTO', [r2, C.readAvis(AV2).env]);

  const browser = await chromium.launch();
  const { page, errors } = await openApp(browser, { fixedNow: '2026-12-17T23:55:00+01:00' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { document.querySelector('#splash')?.remove(); closeSheet(); DB.settings.onboarded = true; DB.pea = { open: '2022-01-01', bank: 'BoursoBank', versements: [{ d: '2026-01-02', m: 5000 }] };
    DB.assets = DB.assets.filter((a) => a.isin !== 'FR0000120271'); DB.assets.push({ name: 'TotalEnergies', ticker: 'TTE', type: 'Action', env: 'PEA', cur: 'EUR', price: 56, sellFee: 0.005, src: 'auto', isin: 'FR0000120271' });
    DB.movements.push({ d: '2026-06-01', p: 'TotalEnergies', t: 'Achat', q: 20, pu: null, m: 1000, f: 2, n: '' }); save(); renderAll(); });
  await page.evaluate((t) => { closeSheet(); openImport(); $('#imp_txt').value = t; impAnalyze(); }, AV);
  const s = await page.evaluate(() => ({ mode: impMode, env: $('#stk_env').value, hint: $('#imp_body .hint').textContent, det: !!$('#imp_body details'), t: impStkT.map((x) => x.name + ':' + (x.asset || 'nouveau')).join() }));
  log('Écran Actions et ETF : « Avis d\'opéré reconnu », PEA, TotalEnergies relié par son ISIN, Amundi à créer', s.mode === 'stk' && s.env === 'PEA' && /Avis d'opéré reconnu · 2 opérations/.test(s.hint) && !s.det && s.t === 'AMUNDI PEA MONDE UCITS ETF EUR:nouveau,TOTALENERGIES SE:TotalEnergies', s);
  if (process.env.SHOT) { await page.evaluate(() => $('#stk_body').scrollIntoView()); await page.screenshot({ path: process.env.SHOT + '/av.png' }); }
  await page.evaluate(() => impDoStk());
  const a = await page.evaluate(() => { const g = (i) => { const x = DB.assets.find((y) => y.isin === i), c = assetCalc(x); return [x.type, x.env, c.qty, r2(c.inv)].join(); }; return [g('FR001400U5Q4'), g('FR0000120271')]; });
  log('Import : ETF 63 parts pour 395,89 €, TotalEnergies 20 − 10 = 10 actions', a[0] === 'ETF,PEA,63,395.89' && a[1] === 'Action,PEA,10,501', a);
  await page.evaluate((t) => { closeSheet(); openImport(); $('#imp_txt').value = t; impAnalyze(); }, AV);
  log('Même PDF rechargé : les deux ordres sont reconnus comme déjà présents', await page.evaluate(() => impStk.rows.every((o) => o.kind === 'Ignorer' && o.dupe)));
  // Valeur au centime, y compris un montant long sur un petit écran
  for (const w of [320, 390]) {
    await page.setViewportSize({ width: w, height: 844 });
    const v = await page.evaluate(() => { closeSheet(); const b = DB.assets.find((x) => x.name === 'Bitcoin'); b.price = 42740.13; DB.movements = DB.movements.filter((m) => m.p !== 'Bitcoin'); DB.movements.push({ d: '2026-01-05', p: 'Bitcoin', t: 'Achat', q: 34.01768236, pu: null, m: 1390.35, f: 26.59, n: '' }); productDetail('Bitcoin');
      const h = $('#sheet .h-v'), c = $('#sheet .hero3').getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(h); return { t: h.textContent.replace(/[\u00a0\u202f]/g, ' '), p: $('#sheet .hero3 .pbox:last-child').textContent.replace(/[\u00a0\u202f]/g, ' '), fit: g.getBoundingClientRect().right <= c.right - 8 }; });
    log(`Fiche à ${w} px : valeur et plus-value au centime, sans dépasser`, /^1 453 920,17 €$/.test(v.t) && /\+1 452 503,23 €/.test(v.p) && v.fit, v);
  }
  log('Aucune erreur JavaScript', errors.length === 0, errors);
  await browser.close();
  process.exitCode = out.every(Boolean) ? 0 : 1;
})();
