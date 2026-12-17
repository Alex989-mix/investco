// v30.3 : supprimer une opération par la croix, avec annulation.
const { openApp, chromium } = require('./harness');
const out = [];
const log = (t, ok, d) => { out.push(ok); console.log((ok ? 'OK  ' : 'BUG ') + t + (d !== undefined && !ok ? '  →  ' + JSON.stringify(d) : '')); };
(async () => {
  const browser = await chromium.launch();
  const { page, errors } = await openApp(browser, { fixedNow: '2026-12-17T22:55:00+01:00' });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => { document.querySelector('#splash')?.remove(); closeSheet(); DB.settings.onboarded = true; DB.movements = DB.movements.filter((m) => m.p !== 'Bitcoin');
    for (let k = 1; k <= 28; k++) DB.movements.push({ d: '2026-11-' + String(k).padStart(2, '0'), p: 'Bitcoin', t: 'Achat', q: 0.001 * k, pu: null, m: 50 * k, f: 1.5, n: 'import · Achat par carte' }); save(); renderAll(); productDetail('Bitcoin'); });
  const snap = () => page.evaluate(() => JSON.stringify(DB.movements)), n = () => page.evaluate(() => DB.movements.filter((m) => m.p === 'Bitcoin').length);
  const s0 = await snap(), X = page.locator('#sheet .rows .rx');
  log('Une croix par opération, zone de toucher de 44 px, rien ne déborde', await X.count() === 28 && await page.evaluate(() => { const b = document.querySelector('#sheet .rx').getBoundingClientRect(); return b.width >= 44 && b.height >= 44 && b.right <= 390 && [...document.querySelectorAll('#sheet .rows .rw')].every((r) => r.scrollWidth <= r.clientWidth + 14); }));
  await X.nth(15).scrollIntoViewIfNeeded(); await page.waitForTimeout(100);
  const pos = () => page.evaluate(() => [$('#sheet').scrollTop, $('#ov').scrollTop].join()), p0 = await pos();
  await X.nth(15).click(); await page.waitForTimeout(150);
  log('Croix touchée : la bonne opération (13/11) disparaît, sans ouvrir la fiche de modification', await n() === 27 && await page.evaluate(() => !DB.movements.some((m) => m.p === 'Bitcoin' && m.d === '2026-11-13') && !document.querySelector('#f_d') && /Opérations \(27\)/.test($('#sheet').textContent)));
  log('La liste reste à sa place', await pos() === p0 && p0 !== '0,0', [p0, await pos()]);
  await X.nth(15).click(); await page.waitForTimeout(150);
  const t = await page.textContent('#toast');
  log('Deuxième suppression : « 2 opérations supprimées · Annuler »', /2 opérations supprimées/.test(t) && /Annuler/.test(t) && await n() === 26, t);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '/y.png' });
  await page.locator('#toast button').click(); await page.waitForTimeout(150);
  log('Annuler : les deux opérations reviennent à l\'identique, dans le même ordre', await snap() === s0 && await X.count() === 28);
  await page.evaluate(() => { dropMov(0); toast('Autre message'); undoDel(); });
  log('Un autre message met fin à l\'annulation', await snap() !== s0);
  // Depuis la fenêtre de modification
  const s1 = await snap();
  await page.evaluate(() => editMov(DB.movements.length - 1)); await page.locator('#sheet button', { hasText: 'Supprimer' }).click(); await page.waitForTimeout(100);
  await page.locator('#toast button').click(); await page.waitForTimeout(100);
  log('Bouton « Supprimer » de la modification : annulable aussi', await snap() === s1);
  // Épargne : le solde suit
  const sv = await page.evaluate(() => { DB.movements.push({ d: '2026-12-01', p: 'Livret A', t: 'Dépôt', q: null, pu: null, m: 100, f: 0, n: '' }); save(); renderAll(); const a = findSaving('Livret A').cap; productDetail('Livret A'); document.querySelector('#sheet .rx').click(); const b = findSaving('Livret A').cap; undoDel(); return [r2(a - b), r2(findSaving('Livret A').cap - a)]; });
  log('Livret A : solde −100 € puis rétabli', sv.join() === '100,0', sv);
  // Opération liée à un projet : pas de croix
  const lk = await page.evaluate(() => { DB.movements.push({ d: '2026-12-02', p: 'Livret A', t: 'Retrait', q: null, pu: null, m: 5, f: 0, n: 'projet', link: 'crowd:zz:sub' }); save(); productDetail('Livret A'); const r = [...document.querySelectorAll('#sheet .rows .rw')].find((x) => /projet/.test(x.textContent)); return !!r && !r.querySelector('.rx'); });
  log('Opération créée par un projet de crowdfunding : pas de croix', lk);
  log('Aucune erreur JavaScript', errors.length === 0, errors);
  await browser.close();
  process.exitCode = out.every(Boolean) ? 0 : 1;
})();
