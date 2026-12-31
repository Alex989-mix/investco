// v31 : nouveau nom sans perte de données, croix dans la liste des 5 imports, frais d'achat sur la fiche d'un actif.
const { openApp, chromium, SRC } = require('./harness');
const fs = require('fs'), path = require('path');
const out = [];
const log = (t, ok, d) => { out.push(ok); console.log((ok ? 'OK  ' : 'BUG ') + t + (d !== undefined && !ok ? '  →  ' + JSON.stringify(d) : '')); };
const N = (s) => String(s || '').replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ');
const H = 'Type,Date,Fuseau horaire,Montant reçu,Monnaie ou jeton reçu,Montant envoyé,Monnaie ou jeton envoyé,Frais,Monnaie ou jeton des frais,Description,Prix du jeton du montant envoyé,Prix du jeton du montant reçu,Prix du jeton des frais,Adresse,Transaction hash,ID Externe\n';
const F = {
  bank: 'Date;Libellé;Montant\n14/10/2026;CB CARREFOUR;-12,00\n13/10/2026;CB FNAC;-8,00\n12/10/2026;VIREMENT SALAIRE;1500,00\n11/10/2026;VIR LIVRET A;-100,00\n',
  saving: 'Livret A n° 1\nRelevé\nDate;Libellé;Débit;Crédit;Solde\n15/03/2026;VIR DEPUIS COMPTE;;500,00;14 500,00\n20/06/2026;RETRAIT GUICHET;300,00;;14 200,00\n10/09/2026;VERSEMENT;;200,00;14 400,00\n',
  ops: H + 'Échange,2026-12-12 10:00:00,GMT,0.002,BTC,101.5,EUR,1.5,EUR,Achat,,50000,,,,a\nÉchange,2026-12-11 10:00:00,GMT,0.004,BTC,203,EUR,3,EUR,Achat,,50000,,,,b\nDépôt,2026-12-09 08:00:00,GMT,0.0002,BTC,,,,,Parrainage,,50000,,,,c\n',
  stk: '"Date opération";"Date valeur";"Opération";"Valeur";"Code ISIN";"Montant";"Quantité";"Cours"\n10/12/2026;12/12/2026;ACHAT COMPTANT;TOTALENERGIES;FR0000120271;-501,99;10;50,00\n05/12/2026;07/12/2026;ACHAT COMPTANT;AMUNDI PEA EMERGENT;FR0013412020;-401,99;20;20,00\n01/12/2026;01/12/2026;VIR VERSEMENT PEA;;;1 200,00;;\n',
  life: 'Contrat Assurance-vie - Relevé des opérations\nDate;Opération;Support;Montant;Nombre de parts\n15/01/2026;Versement libre;Fonds euros;1 000,00;\n16/01/2026;Versement libre;Amundi MSCI World;500,00;4,1234\n17/01/2026;Frais de gestion;Fonds euros;-5,00;\n',
};
(async () => {
  const browser = await chromium.launch();
  const { page, errors } = await openApp(browser, { fixedNow: '2026-12-17T23:15:00+01:00' });
  await page.setViewportSize({ width: 390, height: 844 });
  page.on('dialog', (d) => d.accept());
  // ===== Nom : visible partout, clés internes inchangées =====
  const man = JSON.parse(fs.readFileSync(path.join(SRC, 'manifest.webmanifest'), 'utf8')), src = fs.readFileSync(path.join(SRC, 'index.html'), 'utf8'), sw = fs.readFileSync(path.join(SRC, 'sw.js'), 'utf8');
  log('Nom Patrimeo : onglet, en-tête, démarrage, manifeste ; adresse de départ inchangée', await page.title() === 'Patrimeo' && await page.textContent('h1') === 'Patrimeo' && man.name === 'Patrimeo' && man.short_name === 'Patrimeo' && man.start_url === '/' && !man.id && !/Invest\.co/.test(src));
  log('Clés des données conservées : appareil, sauvegardes, verrouillage, Drive, cache', ["'investco_v1'", "'investco_backups'", 'investco_lock_until', 'investco_seen_version', "name='investco-backup.json'", "name:'investco-backup.json'"].every((k) => src.includes(k)) && /'investco-' \+ self\.APP_VERSION/.test(sw));
  await page.evaluate(() => { document.querySelector('#splash')?.remove(); closeSheet(); DB.settings.onboarded = true; DB.settings.objNet = 0.123; DB.movements.push({ d: '2026-12-01', p: 'Livret A', t: 'Dépôt', q: null, pu: null, m: 77.77, f: 0, n: 'avant renommage' }); save(); backupLocal('Avant Patrimeo'); localStorage.setItem('investco_seen_version', '30.3'); });
  await page.reload(); await page.waitForTimeout(1600);
  const keep = await page.evaluate(() => ({ m: DB.movements.some((m) => m.n === 'avant renommage' && m.m === 77.77), o: DB.settings.objNet, b: listBackups()[0].reason, news: document.querySelector('#sheet').textContent }));
  log('Mise à jour depuis la 30.3 : données, réglages et sauvegardes retrouvés, nouveautés affichées', keep.m && keep.o === 0.123 && keep.b === 'Avant Patrimeo' && /Nouveautés de la version/.test(keep.news), keep);

  // ===== Frais d'achat =====
  await page.evaluate(() => { document.querySelector('#splash')?.remove(); closeSheet(); DB.movements = DB.movements.filter((m) => m.p !== 'Bitcoin');
    DB.movements.push({ d: '2026-01-05', p: 'Bitcoin', t: 'Achat', q: 0.01, pu: null, m: 500, f: 7.5, n: '' }, { d: '2026-02-05', p: 'Bitcoin', t: 'Achat', q: 0.01, pu: null, m: 600, f: 2.5, n: '' }, { d: '2026-02-06', p: 'Bitcoin', t: 'Achat', q: 0.0001, pu: null, m: 0, f: 0, n: '' }); save(); renderAll(); productDetail('Bitcoin'); });
  log('Fiche : « Frais d\'achat, à part : 10,00 € · investi frais compris 1 110,00 € », bonus compris', N(await page.textContent('#fee_line')) === 'Frais d\'achat, à part : 10,00 € · investi frais compris 1 110,00 €', await page.textContent('#fee_line'));
  const half = await page.evaluate(() => { DB.movements = DB.movements.filter((m) => !isFreeMov(m)); DB.movements.push({ d: '2026-03-01', p: 'Bitcoin', t: 'Vente', q: 0.01, pu: null, m: 700, f: 1, n: '' }); const c = assetCalc(DB.assets.find((a) => a.name === 'Bitcoin')); return [c.fees, r2(c.inv)]; });
  log('Après la vente de la moitié : frais et investi au prorata', half.join() === '5,555', half);
  log('Sans frais : aucune ligne', await page.evaluate(() => { DB.movements = DB.movements.filter((m) => m.p !== 'Bitcoin'); DB.movements.push({ d: '2026-01-05', p: 'Bitcoin', t: 'Achat', q: 0.01, pu: null, m: 500, f: 0, n: '' }); productDetail('Bitcoin'); return !document.querySelector('#fee_line'); }));

  // ===== Croix dans les 5 imports =====
  await page.evaluate(() => { closeSheet(); DB.movements = DB.movements.filter((m) => m.p !== 'Bitcoin'); const i = DB.savings.findIndex((s) => s.type === 'Assurance-vie'); if (!DB.savings[i].life) convertLife(i); closeSheet(); save(); });
  const load = (k) => page.evaluate((t) => { closeSheet(); openImport(); $('#imp_txt').value = t; impAnalyze(); }, F[k]);
  const rows = () => page.evaluate(() => IMP_ARR[impMode]().map((r) => r.src)), X = page.locator('#imp_body .rx');
  for (const k of Object.keys(F)) {
    await load(k); await page.waitForTimeout(450); // fin de l'animation d'ouverture : sinon les tailles mesurées sont réduites
    const a = await rows(), mode = await page.evaluate(() => impMode), n0 = await X.count();
    const fit = await page.evaluate(() => [...document.querySelectorAll('#imp_body .rw')].every((r) => { const x = r.querySelector('.rx').getBoundingClientRect(), n = r.querySelector('.t-name').getBoundingClientRect(); return x.right <= 390 && x.height >= 44 && n.width >= 80; }));
    if (process.env.SHOT) { await page.evaluate(() => document.querySelector('#imp_body .rw').scrollIntoView({ block: 'center' })); await page.screenshot({ path: `${process.env.SHOT}/i_${k}.png` }); }
    await X.nth(1).click(); await page.waitForTimeout(60); const b = await rows();
    await X.nth(0).click(); await page.waitForTimeout(60); const c = await rows(), t = await page.textContent('#toast');
    await page.locator('#toast button').click(); await page.waitForTimeout(60); const d = await rows();
    log(`Import ${k} : une croix par ligne, retrait de la bonne ligne, « Annuler » rétablit tout`, mode === k && n0 === a.length && fit && b.join() === a.filter((_, i) => i !== 1).join() && c.join() === b.slice(1).join() && /2 lignes retirées/.test(t) && d.join() === a.join(), { mode, n0, a, b, c, d, fit, t });
  }
  // La ligne retirée n'est pas importée, et ne revient pas quand l'écran est reconstruit
  await load('ops'); await X.nth(1).click(); await page.evaluate(() => impBuildOps());
  log('Crypto : ligne toujours retirée après reconstruction, compteur à jour', (await rows()).length === 2 && /· 2 opérations/.test(N(await page.textContent('#imp_body .hint'))), N(await page.textContent('#imp_body .hint')));
  await page.evaluate(() => impDoOps());
  log('… import : 0,0022 BTC, l\'achat retiré est absent', await page.evaluate(() => r8(assetCalc(DB.assets.find((a) => a.name === 'Bitcoin')).qty) === 0.0022 && !DB.movements.some((m) => m.xid === 'b')));
  await load('ops'); log('Même fichier rechargé : la ligne retirée est proposée de nouveau', await page.evaluate(() => impOps.length === 3 && impOps.filter((o) => o.kind !== 'Ignorer').map((o) => o.id).join() === 'b'));
  await load('stk'); await page.evaluate(() => { impStkT.find((t) => /TOTAL/.test(t.name)).sym = 'TTE'; });
  await page.evaluate(() => impDrop(impStk.rows.findIndex((r) => /EMERGENT/.test(r.name))));
  const st = await page.evaluate(() => ({ t: impStkT.map((x) => x.name + x.sym).join(), n: document.querySelectorAll('[data-stk]').length }));
  log('Actions : le titre sans opération disparaît, le symbole saisi est gardé', st.t === 'TOTALENERGIESTTE' && st.n === 1, st);
  await page.evaluate(() => { impStkUI(); undoCut(); });
  log('Annuler après un changement d\'écran : la ligne revient', (await rows()).length === 3);
  await load('bank'); const nb = await page.evaluate(() => { const a = DB.expenses.length; impDrop(0); impDoBank(); return [DB.expenses.length - a, DB.expenses.some((e) => /CARREFOUR/.test(e.label) && e.amt === 12)]; });
  log('Banque : dépense retirée non importée', nb.join() === '1,false', nb);
  await load('bank'); await page.evaluate(() => { while (impReview.length) impDrop(0); });
  log('Toutes les lignes retirées : message clair', /Vous avez retiré toutes les lignes/.test(await page.textContent('#imp_review')));
  log('Aucune violation de la politique de sécurité', (await page.evaluate(() => window.__csp.length)) === 0);
  log('Aucune erreur JavaScript', errors.length === 0, errors);
  await browser.close();
  process.exitCode = out.every(Boolean) ? 0 : 1;
})();
