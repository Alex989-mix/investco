// v30.2 : un bonus compte dans la quantité et la valeur, jamais dans la somme investie (saisie, import, correction).
const { openApp, chromium } = require('./harness');
const out = [];
const log = (t, ok, d) => { out.push(ok); console.log((ok ? 'OK  ' : 'BUG ') + t + (d !== undefined && !ok ? '  →  ' + JSON.stringify(d) : '')); };
const H = 'Type,Date,Fuseau horaire,Montant reçu,Monnaie ou jeton reçu,Montant envoyé,Monnaie ou jeton envoyé,Frais,Monnaie ou jeton des frais,Description,Prix du jeton du montant envoyé,Prix du jeton du montant reçu,Prix du jeton des frais,Adresse,Transaction hash,ID Externe\nÉchange,2026-12-12 10:00:00,GMT,0.002,BTC,101.5,EUR,1.5,EUR,Achat par carte,,50000,,,,a\nDépôt,2026-12-09 08:00:00,GMT,0.0002,BTC,,,,,Parrainage,,50000,,,,b\n';
(async () => {
  const browser = await chromium.launch();
  const { page, errors } = await openApp(browser, { fixedNow: '2026-12-17T22:50:00+01:00' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { document.querySelector('#splash')?.remove(); closeSheet(); DB.settings.onboarded = true; DB.movements = DB.movements.filter((m) => m.p !== 'Bitcoin'); DB.assets.find((a) => a.name === 'Bitcoin').price = 50000;
    DB.movements.push({ d: '2026-12-01', p: 'Bitcoin', t: 'Achat', q: 0.001, pu: null, m: 50, f: 0, n: '' }); save(); renderAll(); });
  const st = () => page.evaluate(() => { const c = assetCalc(DB.assets.find((a) => a.name === 'Bitcoin')); return [r8(c.qty), r2(c.inv), r2(c.value), r2(c.pv)].join(); });
  // Saisie à la main
  await page.evaluate(() => addOpFor('Bitcoin', 'Achat'));
  await page.fill('#f_q', '0,0004'); await page.fill('#f_m', '20'); await page.check('#f_free');
  log('Case cochée : prix, montant et frais masqués', !(await page.isVisible('#f_m')) && !(await page.isVisible('#f_pu')) && !(await page.isVisible('#f_f')) && await page.isVisible('#f_q'));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/x1.png' });
  await page.locator('#sheet button', { hasText: 'Enregistrer' }).click(); await page.waitForTimeout(150);
  log('Bonus saisi : quantité +0,0004, valeur 70 €, investi toujours 50 €', await st() === '0.0014,50,70,20', await st());
  const ap = await page.evaluate(() => { const a = consolidate().apports, i = DB.movements.length - 1, m = DB.movements.splice(i, 1)[0], b = consolidate().apports; DB.movements.push(m); return a - b; });
  log('Un bonus ne compte pas dans l\'épargne versée de l\'année', ap === 0, ap);
  await page.evaluate(() => editMov(DB.movements.length - 1));
  log('Rouvrir le bonus : la case est cochée', await page.isChecked('#f_free'));
  await page.evaluate(() => { $('#f_t').value = 'Vente'; movFields(); });
  log('Case réservée aux achats', !(await page.isVisible('#f_free')) && await page.isVisible('#f_m'));
  // Bonus ancien enregistré comme un achat payant, puis import du fichier Bitstack
  await page.evaluate(() => { closeSheet(); DB.movements.push({ d: '2026-12-09', p: 'Bitcoin', t: 'Achat', q: 0.0002, pu: null, m: 10, f: 0, n: 'parrain' }); save(); });
  log('Avant correction : le bonus payant gonfle l\'investi (60 €)', await st() === '0.0016,60,80,20', await st());
  const load = async () => { await page.evaluate((h) => { closeSheet(); openImport(); $('#imp_txt').value = h; impAnalyze(); }, H); };
  await load();
  const rv = await page.evaluate(() => ({ k: impOps.map((o) => o.kind).join(), t: document.querySelector('#op_review').textContent.replace(/[\u00a0\u202f]/g, ' ') }));
  log('Import : « Corriger » proposé avec l\'explication', rv.k === 'Achat,Corriger' && /Bonus enregistré comme un achat de 10,00 €/.test(rv.t), rv);
  await page.evaluate(() => { impDoOps(); }); const toast = await page.textContent('#toast');
  log('Après import : investi 151,50 € (achats seuls), 0,0036 BTC, rien en double', await st() === '0.0036,151.5,180,28.5' && /1 ligne corrigée/.test(toast), [await st(), toast]);
  await load(); log('Réimport : tout est reconnu', await page.evaluate(() => impOps.every((o) => o.kind === 'Ignorer' && o.dupe)));
  await page.evaluate(() => { closeSheet(); productDetail('Bitcoin'); }); await page.waitForTimeout(400);
  const f = (await page.textContent('#sheet')).replace(/[\u00a0\u202f]/g, ' ');
  log('Fiche : bonus reçus 0,0006 BTC (30,00 €), lignes « Bonus » et montant des achats', /Dont bonus reçus : 0,0006 BTC \(30,00 €\)/.test(f) && (f.match(/Bonus\s+\d/g) || []).length === 2 && /frais 1,50 €[^B]*101,50 €/.test(f), f.slice(0, 900));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/x2.png' });
  log('Aucune erreur JavaScript', errors.length === 0, errors);
  await browser.close();
  process.exitCode = out.every(Boolean) ? 0 : 1;
})();
