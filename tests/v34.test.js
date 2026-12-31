// v34 : courbe du patrimoine (photo du jour, passé reconstitué), projection, dossier de transmission.
const { openApp, chromium } = require('./harness');
const F = require('../app/js/finance.js');
const out = [];
const log = (t, ok, d) => { out.push(ok); console.log((ok ? 'OK  ' : 'BUG ') + t + (d !== undefined && !ok ? '  →  ' + JSON.stringify(d) : '')); };
const N = (s) => String(s || '').replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();
(async () => {
  // ===== Fonctions pures =====
  const p = F.project({ start: 10000, monthly: 100, years: 10, rate: 0.04 });
  log('Projection : 10 000 € + 100 €/mois à 4 % sur 10 ans = 29 472,04 € (22 000 € versés)', p.fv === 29472.04 && p.put === 22000 && p.gain === 7472.04 && p.pts.length === 11, p);
  log('Projection en euros d\'aujourd\'hui : rendement égal à l\'inflation → capital constant', F.project({ start: 1000, years: 5, rate: 0.02, inflation: 0.02 }).fv === 1000);
  log('Projection : durée ou versement négatifs ramenés à zéro', F.project({ start: 500, monthly: -50, years: -3, rate: 0.05 }).fv === 500);
  const H = [{ d: '2026-01-31', net: 1 }, { d: '2026-11-30', net: 2 }, { d: '2026-12-20', net: 3 }, { d: '2026-12-25', net: 9 }];
  log('Courbe : période 1M = point d\'ancrage + points du mois, rien après aujourd\'hui', F.historyWindow(H, '1M', '2026-12-21').map((x) => x.d).join() === '2026-01-31,2026-11-30,2026-12-20' && F.historyWindow(H, 'Tout', '2026-12-21').length === 3);
  log('Secrets refusés : mot de passe, PIN, phrase de 12 mots, clé privée', F.looksSecret('mot de passe : azerty') && F.looksSecret('PIN : 1234') && F.looksSecret('abandon ability able about above absent absorb abstract absurd abuse access accident') && F.looksSecret('a'.repeat(0) + 'ff'.repeat(32)));
  log('Textes ordinaires acceptés (dont « phrase de récupération chez le notaire »)', !F.looksSecret('Classeur bleu, tiroir du bureau.') && !F.looksSecret('La phrase de récupération est dans le coffre du notaire') && !F.looksSecret('Maître Dupont, 01 23 45 67 89'));
  log('Historique stocké en centimes, cours de fin de mois à 6 décimales', JSON.stringify(F.serialize({ history: [{ d: '2026-12-21', net: 1234.56, bo: 10.01 }], histPx: [{ name: 'X', m: '2026-11', px: 1.123456 }], meta: {} }).history[0]) === '{"d":"2026-12-21","net":123456,"bo":1001}' && F.serialize({ histPx: [{ name: 'X', m: '2026-11', px: 1.123456 }], meta: {} }).histPx[0].px === 112.3456);

  // ===== Migration 11 → 12 =====
  const browser = await chromium.launch();
  const { page, errors } = await openApp(browser, { fixedNow: '2026-12-21T15:00:00+01:00' });
  await page.setViewportSize({ width: 390, height: 844 });
  const quotes = [];
  await page.route(/netlify\/functions\/quote/, (r) => { const u = new URL(r.request().url()); quotes.push(u.searchParams.get('s') + '@' + u.searchParams.get('d'));
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ price: 100, cur: 'EUR' }) }); });
  const mig = await page.evaluate(() => { const raw = JSON.parse(localStorage.getItem('investco_v1')); raw.meta.schema = 11; delete raw.history; delete raw.histPx; delete raw.legacy;
    raw.settings.snapshots = { 2026: 4800000, '2026-10': 5000000, '2026-11': 5100000 }; raw.settings.histBuilt = true; localStorage.setItem('investco_v1', JSON.stringify(raw));
    load(); return { schema: DB.meta.schema, h: DB.history.map((x) => x.d + ':' + x.net + (x.m ? 'm' : '')), legacy: !!DB.legacy && Array.isArray(DB.legacy.contacts), built: DB.settings.histBuilt, bak: listBackups()[0] && /schéma 11 → 13/.test(listBackups()[0].reason) }; });
  log('Migration 12 : photos mensuelles reprises au dernier jour du mois, copie de sécurité avant', mig.schema === 13 && mig.h.join() === '2026-10-31:50000m,2026-11-30:51000m' && mig.legacy && mig.built === false && mig.bak, mig);

  // ===== Photo du jour =====
  // v38 : les données d'exemple n'entrent jamais dans la courbe ; on part donc de données propres à l'utilisateur
  await page.evaluate(() => { DB.movements.forEach((m) => { if (m.q) m.q = +(m.q * 1.01).toFixed(6); else m.m += 1; }); DB.crowd.forEach((c) => { c.amt += 10; }); save(); });
  const snap = await page.evaluate(() => { DB.history = DB.history.filter((h) => h.m); dailySnap(); const t = DB.history.find((h) => h.d === '2026-12-21'), c = consolidate();
    const sum = t.bo + t.cr + t.ep + t.av + t.pe + t.cf + t.im - t.dt; dailySnap(); return { n: DB.history.filter((h) => h.d === '2026-12-21').length, net: t.net, cnet: c.net, sum: Math.round(sum * 100) / 100 }; });
  log('Photo du jour : une seule par jour, net = somme des classes − dettes = patrimoine net', snap.n === 1 && Math.abs(snap.net - snap.cnet) < 0.01 && Math.abs(snap.sum - snap.net) < 0.02, snap);
  const keep = await page.evaluate(() => { const old = DB.history.find((h) => h.d === '2026-10-31').net; dailySnap(); return old === DB.history.find((h) => h.d === '2026-10-31').net; });
  log('Une photo passée n\'est jamais réécrite', keep);

  // ===== Reconstitution =====
  const rb = await page.evaluate(async () => { DB.settings.histBuilt = false; await rebuildHistory(); const r = DB.history.filter((h) => h.r);
    return { n: r.length, first: r[0] && r[0].d, kept: DB.history.filter((h) => h.d === '2026-10-31' || h.d === '2026-11-30').map((h) => !!h.m).join(), built: DB.settings.histBuilt, px: DB.histPx.length, sorted: DB.history.every((h, i, A) => !i || A[i - 1].d <= h.d) }; });
  log('Passé reconstitué mois par mois, sans toucher aux mois déjà photographiés, trié', rb.n > 12 && rb.kept === 'true,true' && rb.built === true && rb.px > 0 && rb.sorted, rb);
  log('Cours de fin de mois demandés à la fonction quote avec la date (?d=)', quotes.length > 0 && quotes.every((q) => /@\d{4}-\d{2}-01$/.test(q)), quotes.slice(0, 3));
  const again = quotes.length; await page.evaluate(async () => { await rebuildHistory(); });
  log('Reconstitution faite une seule fois', quotes.length === again);
  const off = await page.evaluate(async () => { const save0 = DB.history.length; DB.history = DB.history.filter((h) => !h.r); DB.histPx = []; DB.settings.histBuilt = false; return save0; });
  await page.unroute(/netlify\/functions\/quote/); await page.route(/netlify\/functions\/quote/, (r) => r.fulfill({ status: 503, body: '' }));
  const offl = await page.evaluate(async () => { await rebuildHistory(); return { built: DB.settings.histBuilt, r: DB.history.filter((h) => h.r).length }; });
  log('Hors ligne : rien n\'est inventé, nouvel essai au prochain démarrage', offl.built === false && offl.r === 0, offl);
  await page.unroute(/netlify\/functions\/quote/); await page.route(/netlify\/functions\/quote/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ price: 100, cur: 'EUR' }) }));
  await page.evaluate(async () => { await rebuildHistory(); });

  // ===== Courbe sur l'Accueil =====
  await page.evaluate(() => { document.querySelector('#splash')?.remove(); closeSheet(); DB.settings.onboarded = true; renderAll(); nav('dash'); });
  await page.waitForTimeout(200);
  const cv = await page.evaluate(() => { const c = document.querySelector('#v-dash .hist'); return c && { t: c.textContent.replace(/[\u00a0\u202f]/g, ' '), tabs: [...c.querySelectorAll('.ptab')].map((b) => b.textContent + (b.classList.contains('on') ? '*' : '')).join(), dash: !!c.querySelector('.hdash'), line: !!c.querySelector('.hline') }; });
  log('Accueil : carte « Évolution du patrimoine », six périodes, aucun pointillé', cv && /Évolution du patrimoine/.test(cv.t) && cv.tabs === 'Jour,Semaine,1 mois,6 mois,1 an*,Tout' && !cv.dash && cv.line && !/Reconstitué/.test(cv.t), cv);
  await page.evaluate(() => { const y = DB.history.find((h) => h.m); DB.history.unshift(Object.assign({}, y, { d: '2025-06-30', net: 30000 })); renderAll(); nav('dash'); });
  const g1 = await page.evaluate(() => document.querySelector('.hist .hgain').textContent);
  await page.locator('.hist .ptab', { hasText: 'Tout' }).click(); await page.waitForTimeout(100);
  const g2 = await page.evaluate(() => ({ g: document.querySelector('.hist .hgain').textContent, on: document.querySelector('.hist .ptab.on').textContent, from: document.querySelector('.hist .spread.t-sub span').textContent }));
  log('Changer de période met à jour le gain et la date de départ', g2.on === 'Tout' && g2.g !== g1 && /20\d\d/.test(g2.from), { g1, g2 });
  const tch = await page.evaluate(() => { const s = document.querySelector('.hist svg'), b = s.getBoundingClientRect(); histTouch({ currentTarget: s, clientX: b.left + 2 }); return document.querySelector('#hread').textContent.replace(/[\u00a0\u202f]/g, ' '); });
  log('Toucher la courbe affiche la date et la valeur du point', /\d{4} · .*€/.test(tch), tch);

  // ===== Projection =====
  await page.locator('#v-dash .fiche', { hasText: 'Projection' }).click(); await page.waitForTimeout(450);
  const pj = await page.evaluate(() => ({ t: document.querySelector('#sheet').innerText.replace(/[\u00a0\u202f]/g, ' '), c: document.querySelector('#pj_c').textContent.replace(/[\u00a0\u202f]/g, ' '), paths: document.querySelectorAll('#sheet svg path').length, start: PJ.start, net: consolidate().net }));
  const expC = await page.evaluate(() => eur0(Fin.project({ start: PJ.start, monthly: PJ.m, years: 20, rate: 0.04 }).fv).replace(/[\u00a0\u202f]/g, ' '));
  log('Projection : part du patrimoine net, 3 courbes, scénario central sur 20 ans', pj.paths === 3 && pj.c === expC && Math.abs(pj.start - Math.max(0, pj.net)) < 0.01 && /Prudent/.test(pj.t) && /Dynamique/.test(pj.t) && /n'est pas une prévision/.test(pj.t), { c: pj.c, expC });
  const m0 = await page.evaluate(() => PJ.m);
  await page.locator('#sheet button[aria-label="Augmenter le versement"]').click(); await page.locator('#sheet button[aria-label="Réduire la durée"]').click();
  const st = await page.evaluate(() => ({ m: PJ.m, y: PJ.y, ytxt: document.querySelector('#pj_y').textContent }));
  log('+ et − changent le versement (pas de 50 €) et la durée', st.m === m0 + 50 && st.y === 19 && st.ytxt === '19 ans', st);
  const c1 = await page.evaluate(() => document.querySelector('#pj_c').textContent); await page.click('#pj_real');
  const c2 = await page.evaluate(() => ({ c: document.querySelector('#pj_c').textContent, real: PJ.real }));
  log('« En euros d\'aujourd\'hui » retire l\'inflation (montant plus faible)', c2.real && parseInt(c2.c.replace(/\D/g, '')) < parseInt(c1.replace(/\D/g, '')), { c1, c2 });
  log('Rendements lus dans les paramètres datés (modifiables)', await page.evaluate(() => { DB.params.push({ key: 'proj.rate.central', from: '2026-12-01', value: 0.05, unit: '%', label: 'x' }); const r = projRates()[1][1]; DB.params.pop(); return r === 0.05; }));
  await page.evaluate(() => closeSheet()); await page.waitForTimeout(300);

  // ===== Dossier de transmission =====
  await page.evaluate(() => { DB.savings.push({ name: 'Mon AV', type: 'Assurance-vie', bank: 'Linxea', cap: 0 }); save(); renderAll(); openLegacy(); }); await page.waitForTimeout(450);
  const lg = await page.evaluate(() => ({ t: document.querySelector('#sheet').innerText.replace(/[\u00a0\u202f]/g, ' '), benef: document.querySelectorAll('#sheet [data-benef]').length, avs: DB.savings.filter((s) => s.type === 'Assurance-vie' || s.type === 'PER').length }));
  log('Dossier : comptes repris automatiquement, champ bénéficiaires pour chaque assurance-vie et PER', /Livret A/.test(lg.t) && /crowdfunding/i.test(lg.t) && lg.benef === lg.avs && /Jamais de mot de passe ici/.test(lg.t) && /Complet à \d+ %/.test(lg.t), lg);
  await page.fill('#lg_docs', 'mot de passe : Azerty123'); await page.locator('#sheet button', { hasText: 'Enregistrer' }).click(); await page.waitForTimeout(150);
  log('Un mot de passe est refusé et rien n\'est enregistré', await page.evaluate(() => !/Azerty/.test(JSON.stringify(DB.legacy)) && /Refusé/.test(document.querySelector('#toast').textContent)));
  await page.evaluate(() => document.querySelectorAll('#sheet [data-benef]').forEach((i) => { i.value = 'Mon conjoint, à défaut mes enfants'; }));
  await page.fill('#lg_docs', 'Classeur bleu, bureau ; actes chez le notaire'); await page.fill('#lg_notes', 'Prévenir le notaire en premier.');
  await page.fill('#sheet .lgc [data-c="role"]', 'Notaire'); await page.fill('#sheet .lgc [data-c="name"]', 'Maître Dupont');
  await page.locator('#sheet button', { hasText: 'Enregistrer' }).click(); await page.waitForTimeout(450);
  const sv = await page.evaluate(() => ({ L: DB.legacy, pct: legacyProgress().pct, stored: JSON.parse(localStorage.getItem('investco_v1')).legacy.docs }));
  log('Dossier enregistré (bénéficiaires, contact, documents, consignes) : complet à 100 %', sv.pct === 100 && sv.L.contacts[0].name === 'Maître Dupont' && sv.L.benef['Mon AV'] && /Classeur bleu/.test(sv.stored), sv);
  const pdf = await page.evaluate(async () => { const T = []; let saved = null;
    window.jspdf = { jsPDF: function () { let pages = 1; return new Proxy({}, { get: (o, k) => k === 'splitTextToSize' ? (t) => [t] : k === 'text' ? (t) => { T.push(t); } : k === 'save' ? (n) => { saved = n; } : k === 'getTextWidth' ? (t) => String(t).length * 1.6 : k === 'getNumberOfPages' ? () => pages : k === 'addPage' ? () => { pages++; } : () => {} }); } };
    await legacyPdf(); return { saved, t: T.join(' | ') }; });
  log('PDF créé sur le téléphone : comptes, bénéficiaires, contacts, documents, consignes, sans secret', pdf.saved === 'Patrimeo - Dossier de transmission.pdf' && /Mon AV/.test(pdf.t) && /Mon conjoint/.test(pdf.t) && /Maître Dupont/.test(pdf.t) && /Classeur bleu/.test(pdf.t) && /aucun mot de passe/i.test(pdf.t), pdf);
  await page.evaluate(() => { closeSheet(); openSettings(); }); await page.waitForTimeout(400);
  log('Réglages : ligne « Dossier de transmission » avec son avancement', /Dossier de transmission\s*Complet à 100 %/.test(N(await page.textContent('#sheet'))));
  // ===== Rien ne déborde =====
  for (const w of [320, 390]) {
    await page.setViewportSize({ width: w, height: 800 }); await page.evaluate(() => { closeSheet(); renderAll(); nav('dash'); }); await page.waitForTimeout(150);
    const ov1 = await page.evaluate((w) => document.documentElement.scrollWidth > w, w);
    await page.evaluate(() => openProjection()); await page.waitForTimeout(400);
    const ov2 = await page.evaluate(() => [...document.querySelectorAll('#sheet .pjres > div, #sheet .pjstep')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
    log(`Rien ne déborde à ${w} px (Accueil, projection)`, !ov1 && ov2.length === 0, { ov1, ov2 });
  }
  log('Aucune erreur JavaScript', errors.length === 0, errors);
  await browser.close();
  const ok = out.filter(Boolean).length; console.log(`\n${ok}/${out.length} vérifications OK`); process.exit(ok === out.length ? 0 : 1);
})().catch((e) => { console.log('BUG Test interrompu : ' + e.message); process.exit(1); });
