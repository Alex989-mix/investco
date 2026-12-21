// Parcours v29.1 : une alerte de plafond touchée disparaît de « À surveiller » (et revient si la situation change),
// une seule sauvegarde de sécurité affichée dans les Réglages.
const { openApp, chromium } = require('./harness');
const out = [];
const log = (t, ok, d) => { out.push(ok); console.log((ok ? 'OK  ' : 'BUG ') + t + (d !== undefined && !ok ? '  →  ' + JSON.stringify(d) : '')); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch();
  const { page, errors } = await openApp(browser, { fixedNow: '2026-12-17T21:00:00+01:00' });
  await page.setViewportSize({ width: 390, height: 844 });
  page.on('dialog', (d) => d.accept());
  await page.evaluate(() => { document.querySelector('#splash')?.remove(); closeSheet(); DB.settings.onboarded = true; save(); renderAll(); nav('dash'); });
  // Livret A rempli jusqu'au plafond (22 950 € versés)
  const fill = () => page.evaluate(() => { const s = findSaving('Livret A'), v = savingCalc(s).versed, c = ceilFor(s);
    DB.movements.push({ d: '2026-12-10', p: 'Livret A', t: 'Dépôt', q: null, pu: null, m: Math.round((c - v) * 100) / 100, f: 0, n: 'test plafond' }); recalcBalances(); save(); renderAll(); nav('dash'); });
  await fill(); await sleep(150);
  const txts = () => page.evaluate(() => alertsList().map((a) => a.txt));
  const a0 = await txts();
  log('Livret A au plafond : alerte « plafond de versements atteint » dans À surveiller', a0.some((t) => /Livret A : plafond de versements atteint/.test(t)), a0);
  // On touche l'alerte (bouton de la ligne, sur l'accueil ou dans « Voir les N alertes »)
  const where = await page.evaluate(() => { const rows = [...document.querySelectorAll('#v-dash .al')]; const r = rows.find((x) => /Livret A : plafond/.test(x.textContent)); if (!r) { allAlerts(); return 'sheet'; } return 'dash'; });
  const sel = where === 'dash' ? '#v-dash .al' : '#sheet .al';
  await page.locator(sel, { hasText: 'Livret A : plafond' }).locator('button').click(); await sleep(250);
  const a1 = await page.evaluate(() => ({ list: alertsList().map((a) => a.txt), view: document.querySelector('.view.on').id, tab: placeTab, seen: Object.keys(DB.settings.alertSeen || {}) }));
  log('Alerte touchée : l\'écran Épargne s\'ouvre et l\'alerte disparaît', a1.view === 'v-placements' && a1.tab === 'epargne' && !a1.list.some((t) => /Livret A : plafond/.test(t)) && a1.seen.some((k) => /Livret%20A:full|Livret A:full/.test(decodeURIComponent(k))), a1);
  await page.evaluate(() => nav('dash'));
  const home = await page.evaluate(() => document.querySelector('#v-dash').textContent);
  log('… et sur l\'accueil', !/Livret A : plafond/.test(home));
  await page.reload(); await sleep(900); await page.evaluate(() => { document.querySelector('#splash')?.remove(); closeSheet(); });
  log('Après rechargement : l\'alerte reste masquée', !(await txts()).some((t) => /Livret A : plafond/.test(t)));
  // Situation qui change : retrait sous le seuil (l'alerte s'efface d'elle-même), puis nouveau plafond atteint → elle revient
  await page.evaluate(() => { DB.movements.push({ d: '2026-12-12', p: 'Livret A', t: 'Retrait', q: null, pu: null, m: 5000, f: 0, n: '' }); recalcBalances(); save(); renderAll(); });
  const mid = await page.evaluate(() => ({ list: alertsList().map((a) => a.txt), seen: Object.keys(DB.settings.alertSeen || {}).filter((k) => decodeURIComponent(k).includes('Livret A')) }));
  log('Retrait sous le plafond : plus d\'alerte, la mémoire « vue » est effacée', !mid.list.some((t) => /Livret A : plafond/.test(t)) && mid.seen.length === 0, mid);
  await fill(); await sleep(100);
  log('Plafond atteint de nouveau : l\'alerte revient', (await txts()).some((t) => /Livret A : plafond de versements atteint/.test(t)));
  // Les autres alertes ne sont pas concernées
  const other = await page.evaluate(() => alertsList().filter((a) => !a.key).length >= 0 && alertsList().filter((a) => a.key).every((a) => a.key.startsWith('ceil:')));
  log('Seules les alertes de plafond se masquent au toucher', other);

  // ===== Sauvegardes de sécurité : la dernière seulement =====
  await page.evaluate(() => { backupLocal('Copie A'); backupLocal('Copie B'); backupLocal('Copie C'); openSettings(); });
  await sleep(200);
  const bk = await page.evaluate(() => { const f = [...document.querySelectorAll('#sheet .field')].find((x) => /sauvegarde de sécurité/i.test(x.textContent));
    return { stored: listBackups().length, shown: f ? f.querySelectorAll('button').length : -1, txt: f ? f.textContent : '' }; });
  log('Réglages : une seule sauvegarde affichée (la plus récente), les copies restent conservées', bk.stored === 3 && bk.shown === 1 && /Copie C/.test(bk.txt) && !/Copie B/.test(bk.txt) && /Dernière sauvegarde de sécurité/.test(bk.txt), bk);
  // ===== Réglages : deux lignes « Ma situation fiscale » et « Synchronisation Google Drive » =====
  await page.evaluate(() => { closeSheet(); openSettings(); }); await sleep(150);
  const st = await page.evaluate(() => ({ rows: [...document.querySelectorAll('#sheet .lgrp .fiche .t-name')].map((x) => x.textContent.trim()), tmi: !!document.querySelector('#sheet #set_tmi'), gid: !!document.querySelector('#sheet #set_gid'),
    sub: [...document.querySelectorAll('#sheet .lgrp .fiche .t-sub')].map((x) => x.textContent.replace(/[\u00a0\u202f]/g, ' ')) }));
  log('Réglages : lignes Modules, Ma situation fiscale, Synchronisation Google Drive ; plus aucun champ fiscal ni Drive sur l\'écran', st.rows.slice(0, 3).join('|') === 'Modules|Ma situation fiscale|Synchronisation Google Drive' && !st.tmi && !st.gid && /TMI \d+ %/.test(st.sub[1]) && /Non configurée|synchro/i.test(st.sub[2]), st);
  await page.locator('#sheet .fiche', { hasText: 'Ma situation fiscale' }).click(); await sleep(150);
  const fx = await page.evaluate(() => ({ h: document.querySelector('#sheet h2').textContent, ids: ['set_tmi', 'set_obj', 'set_foyer', 'set_crypto', 'set_crowdtax', 'set_resale'].every((i) => document.getElementById(i)), txt: document.querySelector('#sheet').textContent }));
  log('Ma situation fiscale : toutes les infos (TMI, objectif de revente, foyer, crypto, crowdfunding, achat-revente, taux, paramètres réglementaires)', fx.h === 'Ma situation fiscale' && fx.ids && /Paramètres réglementaires/.test(fx.txt) && /prélèvements sociaux/.test(fx.txt), fx.h);
  await page.selectOption('#set_tmi', '0.41'); await page.selectOption('#set_foyer', 'couple');
  await page.locator('#sheet button', { hasText: 'Enregistrer' }).click(); await sleep(200);
  const fx2 = await page.evaluate(() => ({ tmi: DB.settings.tmi, foyer: DB.settings.foyer, h: document.querySelector('#sheet h2').textContent, sub: [...document.querySelectorAll('#sheet .lgrp .fiche .t-sub')][1].textContent }));
  log('Enregistrer : TMI 41 %, couple, retour aux Réglages avec le résumé à jour', fx2.tmi === 0.41 && fx2.foyer === 'couple' && fx2.h === 'Réglages' && /TMI 41 %/.test(fx2.sub) && /couple/.test(fx2.sub), fx2);
  await page.locator('#sheet .fiche', { hasText: 'Synchronisation Google Drive' }).click(); await sleep(150);
  const dr = await page.evaluate(() => ({ h: document.querySelector('#sheet h2').textContent, gid: !!document.getElementById('set_gid'), auto: !!document.getElementById('set_auto'), txt: document.querySelector('#sheet').textContent }));
  log('Synchronisation Google Drive : ID client, synchroniser, déconnecter, sauvegarde auto, guide', dr.h === 'Synchronisation Google Drive' && dr.gid && dr.auto && /Synchroniser maintenant/.test(dr.txt) && /Déconnecter/.test(dr.txt) && /Guide/.test(dr.txt), dr.h);
  await page.fill('#set_gid', 'test-123.apps.googleusercontent.com'); await page.locator('#set_auto').check();
  await page.locator('#sheet button', { hasText: 'Enregistrer' }).click(); await sleep(200);
  const dr2 = await page.evaluate(() => ({ id: DB.settings.gdriveClientId, auto: DB.settings.autoSync, h: document.querySelector('#sheet h2').textContent }));
  log('Enregistrer : ID client et synchro automatique conservés, retour aux Réglages', dr2.id === 'test-123.apps.googleusercontent.com' && dr2.auto === true && dr2.h === 'Réglages', dr2);
  await page.evaluate(() => { document.getElementById('set_theme').value = 'light'; saveSettings(); });
  log('Enregistrer les Réglages ne modifie pas la situation fiscale ni Drive', await page.evaluate(() => DB.settings.tmi === 0.41 && DB.settings.foyer === 'couple' && DB.settings.gdriveClientId === 'test-123.apps.googleusercontent.com' && DB.settings.theme === 'light'));
  log('Aucune violation de la politique de sécurité', (await page.evaluate(() => window.__csp.length)) === 0, await page.evaluate(() => window.__csp));
  log('Aucune erreur JavaScript', errors.length === 0, errors);
  await browser.close();
  process.exitCode = out.every(Boolean) ? 0 : 1;
})();
