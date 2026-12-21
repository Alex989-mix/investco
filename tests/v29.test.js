// Parcours v29 : module PER (plan d'épargne retraite), glisser pour actualiser les cours,
// onglets de Placements qui défilent, fiches de détail au design v22 (ligne, contrat, projet, bien, crédit).
const { openApp, chromium } = require('./harness');
const out = [];
const log = (t, ok, d) => { out.push(ok); console.log((ok ? 'OK  ' : 'BUG ') + t + (d !== undefined && !ok ? '  →  ' + JSON.stringify(d) : '')); };
const N = (s) => String(s || '').replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const near = (a, b, e = 0.011) => Math.abs(a - b) < e;

(async () => {
  const browser = await chromium.launch();
  const { page, errors } = await openApp(browser, { fixedNow: '2026-12-17T19:30:00+01:00' });
  await page.setViewportSize({ width: 360, height: 780 });
  page.on('dialog', (d) => d.accept());
  await page.route('**/.netlify/functions/quote*', (r) => { const sy = new URL(r.request().url()).searchParams.get('s');
    const Q = { 'CW8.PA': { price: 520, prev: 515 }, 'AAPL': { price: 200, prev: 198 }, 'EURUSD=X': { price: 1.1, prev: 1.1 } }, q = Q[sy];
    return q ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ price: q.price, prev: q.prev, cur: sy === 'AAPL' ? 'USD' : 'EUR', sym: sy }) }) : r.fulfill({ status: 404, body: '{}' }); });
  await page.route('https://api.coingecko.com/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify({ bitcoin: { eur: 60000, eur_24h_change: 2 }, ethereum: { eur: 3000, eur_24h_change: -1 } }) }));
  await page.evaluate(() => { document.querySelector('#splash')?.remove(); closeSheet(); DB.settings.onboarded = true; DB.settings.liveCrypto = false; save(); renderAll(); nav('dash'); });
  await sleep(200);

  // ===== 1. Migration : module PER masqué tant qu'aucun plan n'existe =====
  const m0 = await page.evaluate(() => ({ schema: DB.meta.schema, per: DB.settings.modules.per, soon: MOD_SOON.map((x) => x[1]), tabs: Mods.placeTabs(DB.settings.modules).map((t) => t.label) }));
  log('Schéma 11 : installation neuve (exemples) → module PER visible comme les autres, plus annoncé « Prévu »', m0.schema === 11 && m0.per && m0.per.on === true && !m0.soon.includes('PER') && m0.tabs.includes('PER'), m0);
  const mig = await page.evaluate(() => { const keep = JSON.stringify(DB), f0 = isFresh; isFresh = false; DB.settings.modules.per.on = true; MIGRATIONS[11]();
    const a = DB.settings.modules.per.on; DB.savings.push({ name: 'X', type: 'PER', cap: 0 }); MIGRATIONS[11](); const b = DB.settings.modules.per.on; isFresh = f0; DB = JSON.parse(keep); return { a, b }; });
  log('Migration 11 pour un utilisateur existant : PER masqué sans plan, visible s\'il en suit déjà un', mig.a === false && mig.b === true, mig);
  await page.evaluate(() => { DB.settings.modules = Mods.setOn(DB.settings.modules, 'per', false); save(); renderAll(); });
  const ref = await page.evaluate(() => ({ net: consolidate().net }));

  // ===== 2. Créer un plan au doigt =====
  await page.evaluate(() => { openModules(); }); await sleep(150);
  const cat = N(await page.textContent('#sheet'));
  log('Réglages ▸ Modules : « PER » au catalogue', cat.includes('PER') && cat.includes('économie d\'impôt'), cat.slice(0, 300));
  await page.evaluate(() => { closeSheet(); editPer(-1); }); await sleep(150);
  await page.fill('#p_name', 'PER Linxea Spirit'); await page.fill('#p_bank', 'Linxea'); await page.fill('#p_open', '2024-02-01');
  await page.fill('#p_cap', '8 000'); await page.fill('#p_rate', '2,5');
  await page.locator('#sheet button', { hasText: 'Enregistrer' }).click(); await sleep(250);
  const c1 = await page.evaluate(() => { const s = findSaving('PER Linxea Spirit'); return { type: s.type, on: modOn('per'), tab: placeTab, cap: s.cap, title: document.querySelector('#sheet h2').textContent,
    mv: DB.movements.filter((m) => m.p === s.name).map((m) => [m.t, m.m, m.ded === false ? 'non' : 'ded']), tabs: [...document.querySelectorAll('#v-placements .subtab')].map((t) => t.textContent.trim()) }; });
  log('Nouveau plan : type PER, module activé, onglet « PER » après Assurance-vie, fiche ouverte', c1.type === 'PER' && c1.on && c1.tab === 'per' && c1.title === 'PER Linxea Spirit' && c1.tabs.join() === 'Bourse,Épargne,Assurance-vie,PER,Immobilier,Crowdfunding', c1);
  log('Solde de départ : 8 000 € d\'argent déjà détenu, versements déduits', near(c1.cap, 8000) && JSON.stringify(c1.mv) === '[["Reprise",8000,"ded"]]', c1.mv);

  // Deux versements de l'année : 3 000 € déduits, 2 000 € non déduits
  const i = await page.evaluate(() => DB.savings.findIndex((s) => s.name === 'PER Linxea Spirit'));
  await page.evaluate((i) => editLifeOp(i, -1, 'Dépôt'), i); await sleep(120);
  const opUi = await page.evaluate(() => ({ ded: !!document.querySelector('#o_ded') && document.querySelector('#o_ded').checked, gp: getComputedStyle(document.querySelector('#o_wgp')).display, h: document.querySelector('#o_h').textContent }));
  log('Versement sur un PER : case « Versement déduit de mes revenus » cochée par défaut, explication du plafond', opUi.ded && /plafond/.test(opUi.h), opUi);
  await page.fill('#o_d', '2026-03-10'); await page.fill('#o_m', '3 000'); await page.locator('#sheet button', { hasText: 'Enregistrer' }).click(); await sleep(150);
  await page.evaluate((i) => editLifeOp(i, -1, 'Dépôt'), i); await sleep(120);
  await page.fill('#o_d', '2026-09-15'); await page.fill('#o_m', '2 000'); await page.locator('#o_ded').uncheck(); await page.locator('#sheet button', { hasText: 'Enregistrer' }).click(); await sleep(150);
  const Y = await page.evaluate(() => perYear(2026));
  log('Année 2026 : 3 000 € déductibles, 2 000 € non déduits, plafond estimé au minimum (4 710 €), reste 1 710 €', Y.versed === 3000 && Y.nonDed === 2000 && Y.plafond === 4710 && Y.src === 'estimation' && Y.left === 1710 && Y.tmi === null, Y);
  const det = await page.evaluate((i) => { perDetail(i); return { rows: [...document.querySelectorAll('#sheet .rows .rw')].map((r) => r.textContent.replace(/\s+/g, ' ').trim()), hero: document.querySelector('#sheet .hero3').textContent.replace(/[\u00a0\u202f]/g, ' ') }; }, i);
  log('Fiche du plan : carte (valeur, versements déduits 11 000 €, non déduits 2 000 €), opérations en lignes marquées « déduit » / « non déduit »',
    /Versements déduits 11 000 €/.test(det.hero) && /Non déduits 2 000 €/.test(det.hero) && det.rows.some((r) => /non déduit/.test(r)) && det.rows.filter((r) => /Versement/.test(r)).length === 2, det);

  // ===== 3. Plafond de l'avis et tranche d'imposition =====
  await page.evaluate(() => { closeSheet(); nav('placements'); setPlace('per'); perTax(); }); await sleep(120);
  await page.fill('#pt_plaf', '2 500'); await page.fill('#pt_tmi', '30'); await page.locator('#sheet button', { hasText: 'Enregistrer' }).click(); await sleep(200);
  const Y2 = await page.evaluate(() => ({ y: perYear(2026), plaf: DB.settings.perPlafond, tmi: DB.settings.perTmi, body: document.querySelector('#place-body').textContent.replace(/[\u00a0\u202f]/g, ' ') }));
  log('Plafond de l\'avis (2 500 €) et tranche 30 % : 2 500 € déduits, 500 € au-delà, économie 750 €', Y2.y.src === 'avis' && Y2.y.deducted === 2500 && Y2.y.over === 500 && Y2.y.saving === 750 && Y2.tmi === 0.3, Y2.y);
  log('Onglet PER : économie d\'impôt, « 500 € versés au-delà du plafond » signalés', /Économie d'impôt ?750 €/.test(Y2.body) && /500 € versés au-delà du plafond/.test(Y2.body), N(Y2.body).slice(0, 500));
  const ser = await page.evaluate(() => JSON.parse(localStorage.getItem('investco_v1')).settings.perPlafond['2026']);
  log('Plafond stocké en centimes', ser === 250000, ser);

  // ===== 4. Patrimoine, disponible, accueil, autres onglets =====
  const P = await page.evaluate(() => { const s = findSaving('PER Linxea Spirit'); nav('dash'); const home = [...document.querySelectorAll('#v-dash .lgrp .fiche .t-name')].map((x) => x.textContent.trim());
    nav('placements'); setPlace('life'); const life = document.querySelector('#place-body').textContent; setPlace('epargne'); const ep = document.querySelector('#place-body').textContent;
    return { net: consolidate().net, cap: s.cap, home, life: life.includes('PER Linxea'), ep: ep.includes('PER Linxea'), cat: savingCalc(s).cat }; });
  log('Patrimoine net : + 13 000 € (8 000 + 3 000 + 2 000) ; ligne « PER » sur l\'accueil ; absent des onglets Assurance-vie et Épargne',
    near(P.net - ref.net, 13000) && near(P.cap, 13000) && P.home.includes('PER') && !P.life && !P.ep && P.cat === 'PER', P);
  const masked = await page.evaluate(() => { const n0 = consolidate().net, t0 = fiscalData().totalTaxable; DB.settings.modules = Mods.setOn(DB.settings.modules, 'per', false); renderAll();
    const r = { dn: consolidate().net - n0, dt: fiscalData().totalTaxable - t0, tab: Mods.placeTabs(DB.settings.modules).some((t) => t.tab === 'per') }; DB.settings.modules = Mods.setOn(DB.settings.modules, 'per', true); renderAll(); return r; });
  log('Masquer le module PER : onglet retiré, patrimoine et récap fiscal inchangés', masked.dn === 0 && masked.dt === 0 && !masked.tab, masked);

  // ===== 5. Récap fiscal =====
  const fis = await page.evaluate(() => { const f = fiscalData(); return { per: f.per, txt: fiscSections(f).map((x) => x.t + ' ' + x.lines.join(' ') + ' ' + x.c).join(' | ') }; });
  log('Récap fiscal : « Votre épargne retraite (PER) », 2 500 € déductibles, économie 750 €, case 6NS', fis.per.deducted === 2500 && /épargne retraite \(PER\)/.test(fis.txt) && /case 6NS/.test(fis.txt) && /750 €/.test(N(fis.txt)), N(fis.txt).slice(0, 400));

  // ===== 6. Simulation d'une sortie en capital, puis un retrait =====
  await page.evaluate((i) => { perDetail(i); }, i);
  await page.locator('#sheet button', { hasText: 'Simuler une sortie en capital' }).click(); await sleep(150);
  await page.fill('#ps_tmi', '11'); await page.evaluate((i) => perSimCalc(i), i);
  const sim = await page.evaluate((i) => { const s = DB.savings[i], B = perBaseOf(s, ymd(today())); return { B, T: perSimCalc(i), txt: document.querySelector('#ps_r').textContent.replace(/[\u00a0\u202f]/g, ' ') }; }, i);
  log('Simulation (tout le plan, tranche 11 %) : versements déduits au barème, non déduits exonérés, gains à 12,8 % + 18,6 %',
    near(sim.T.amount, sim.B.value) && near(sim.T.capDed + sim.T.capNon + sim.T.gain, sim.B.value) && near(sim.T.irCap, Math.round(sim.T.capDed * 0.11 * 100) / 100) && near(sim.T.ps, Math.round(sim.T.gain * 0.186 * 100) / 100) && /exonérés/.test(sim.txt) && /Vous recevez/.test(sim.txt), sim);
  const r1 = await page.evaluate((i) => { const s = DB.savings[i]; DB.movements.push({ d: '2026-12-01', p: s.name, t: 'Retrait', q: null, pu: null, m: 1300, f: 0, n: '', fund: 'f1' }); recalcBalances(); save();
    const B = perBaseOf(s, '2026-12-17'); return { B, cap: s.cap }; }, i);
  log('Retrait de 1 300 € (10 % du plan) : 10 % des versements sortent, au prorata déduits / non déduits', near(r1.B.ded, 9900, 1) && near(r1.B.non, 1800, 1) && near(r1.cap, 11700, 1), r1);

  // ===== 7. Glisser pour actualiser =====
  await page.evaluate(() => { closeSheet(); nav('placements'); setPlace('bourse'); window.scrollTo(0, 0); window.__marker = 'pas de rechargement'; });
  const px0 = await page.evaluate(() => DB.assets.find((a) => a.ticker === 'CW8').price);
  const css = await page.evaluate(() => getComputedStyle(document.documentElement).overscrollBehaviorY);
  log('Rechargement du navigateur par glissement désactivé (overscroll-behavior-y : contain)', css === 'contain', css);
  const pull = async (dy) => page.evaluate(async (dy) => { const t = document.body; const mk = (y) => new Touch({ identifier: 1, target: t, clientX: 180, clientY: y });
    t.dispatchEvent(new TouchEvent('touchstart', { touches: [mk(100)], changedTouches: [mk(100)], bubbles: true }));
    for (let y = 100; y <= 100 + dy; y += 20) t.dispatchEvent(new TouchEvent('touchmove', { touches: [mk(y)], changedTouches: [mk(y)], bubbles: true }));
    const shown = document.getElementById('ptr') && document.getElementById('ptr').textContent;
    t.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [mk(100 + dy)], bubbles: true })); return shown; }, dy);
  const shortTxt = await pull(60); await sleep(300);
  log('Petit glissement : rien n\'est actualisé', (await page.evaluate(() => DB.assets.find((a) => a.ticker === 'CW8').price)) === px0 && /Tirez pour actualiser/.test(shortTxt), shortTxt);
  const longTxt = await pull(220); await sleep(1200);
  const pr = await page.evaluate(() => ({ px: DB.assets.find((a) => a.ticker === 'CW8').price, btc: DB.assets.find((a) => a.ticker === 'BTC-EUR').price, marker: window.__marker, view: document.querySelector('.view.on').id, tab: placeTab,
    time: (document.querySelector('#place-body .ptr-time') || {}).textContent || '', busy: PTR.busy }));
  log('Grand glissement en haut de Bourse : « Relâchez pour actualiser », cours des actions, ETF et cryptos actualisés', /Relâchez pour actualiser/.test(longTxt) && pr.px === 520 && pr.btc === 60000 && !pr.busy, { longTxt, pr });
  log('… sans recharger la page ni changer d\'écran, avec l\'heure : « Cours actualisés à 19 h 30 »', pr.marker === 'pas de rechargement' && pr.view === 'v-placements' && pr.tab === 'bourse' && /Cours actualisés à 19 h 30/.test(pr.time), pr);
  await page.evaluate(async () => { DB.assets.find((a) => a.ticker === 'CW8').price = 1; productDetail('Apple'); return true; });
  await pull(220); await sleep(600);
  log('Fenêtre ouverte : le glissement ne déclenche rien', (await page.evaluate(() => DB.assets.find((a) => a.ticker === 'CW8').price)) === 1);
  await page.evaluate(() => { closeSheet(); DB.assets.find((a) => a.ticker === 'CW8').price = 520; window.scrollTo(0, 400); });

  // ===== 8. Onglets de Placements : la barre défile, rien n'est coupé =====
  await page.evaluate(() => { window.scrollTo(0, 0); nav('placements'); setPlace('crowd'); }); await sleep(100);
  const bar = await page.evaluate(() => { const b = document.querySelector('#v-placements .subtabs'), T = [...b.querySelectorAll('.subtab')], on = b.querySelector('.subtab.on'), br = b.getBoundingClientRect(), r = on.getBoundingClientRect();
    return { scroll: b.scrollWidth > b.clientWidth, overflowX: getComputedStyle(b).overflowX, cut: T.filter((t) => t.scrollWidth > t.clientWidth + 1).map((t) => t.textContent.trim()), visible: r.left >= br.left - 1 && r.right <= br.right + 1, n: T.length, page: document.documentElement.scrollWidth <= window.innerWidth }; });
  log('6 onglets sur un écran de 360 px : la barre défile, aucun nom coupé, « Crowdfunding » ouvert et visible, pas de défilement de la page', bar.scroll && bar.overflowX === 'auto' && !bar.cut.length && bar.visible && bar.n === 6 && bar.page, bar);
  await page.evaluate(() => setPlace('bourse'));
  const bar2 = await page.evaluate(() => { const b = document.querySelector('#v-placements .subtabs'), r = b.querySelector('.subtab.on').getBoundingClientRect(), br = b.getBoundingClientRect(); return r.left >= br.left - 1 && r.right <= br.right + 1; });
  log('Retour sur « Bourse » : onglet visible', bar2);

  // ===== 9. Fiches de détail au design v22 =====
  const ld = await page.evaluate(() => { productDetail('Amundi MSCI World (CW8)'); const h = document.querySelector('#sheet .hero3'); return { hero: !!h, txt: (h && h.textContent || '').replace(/[\u00a0\u202f]/g, ' '), acts: [...document.querySelectorAll('#sheet .acts .btn')].map((b) => b.textContent.trim()), rows: document.querySelectorAll('#sheet .rows .rw').length, table: !!document.querySelector('#sheet table') }; });
  log('Fiche d\'une ligne : carte (valeur, quantité, cours, prix de revient), boutons Achat / Vente, seuils et opérations en lignes, plus de tableau',
    ld.hero && /Quantité/.test(ld.txt) && /Prix moyen/.test(ld.txt) && ld.acts.slice(0, 2).join() === 'Achat,Vente' && ld.rows >= 4 && !ld.table, ld);
  const sv = await page.evaluate(() => { productDetail('LDDS'); return document.querySelector('#sheet').textContent.replace(/[\u00a0\u202f]/g, ' '); });
  log('Fiche d\'un livret : solde, versé net, intérêts perçus', /Solde/.test(sv) && /Versé net/.test(sv) && /Intérêts perçus/.test(sv), N(sv).slice(0, 200));
  const cd = await page.evaluate(() => { crowdDetail(0); return { hero: !!document.querySelector('#sheet .hero3'), txt: document.querySelector('#sheet').textContent.replace(/[\u00a0\u202f]/g, ' '), li: document.querySelectorAll('#sheet .lst .li').length }; });
  log('Fiche d\'un projet Bricks : carte (capital restant, versement mensuel, perçu), échéancier en lignes', cd.hero && /Capital restant/.test(cd.txt) && /Versement mensuel/.test(cd.txt) && cd.li > 0, { hero: cd.hero, li: cd.li });
  await page.evaluate(() => { closeSheet();
    DB.properties = [{ id: 'p1', name: 'Studio Lyon 7e', type: 'Appartement', regime: 'LMNP', surface: 24, price: 128000, notary: 9600, works: 6500, buyD: '2023-05-15', rent: 690, vacancy: 0.5, mgmt: 0.07, charges: 0, copro: 65, taxFonciere: 720, pno: 110, maintenance: 250, values: [{ d: '2023-05-15', v: 128000 }, { d: '2026-11-01', v: 139000 }] }];
    DB.loans = [{ id: 'l1', name: 'Crédit studio', capital: 120000, rate: 0.0385, months: 240, start: '2023-06-01', insurance: 18, propertyId: 'p1' }]; save(); renderAll(); nav('placements'); setPlace('immo'); });
  const im = await page.evaluate(() => ({ fiches: [...document.querySelectorAll('#place-body .lgrp .fiche .t-name')].map((x) => x.textContent), cards: document.querySelectorAll('#place-body .card.pad').length }));
  log('Onglet Immobilier : bien et crédit en fiches compactes', im.fiches.join() === 'Studio Lyon 7e,Crédit studio' && im.cards === 0, im);
  await page.locator('#place-body :is(.fiche,.prow)', { hasText: 'Studio Lyon 7e' }).click(); await sleep(150);
  const pdx = N(await page.textContent('#sheet'));
  log('Fiche du bien : valeur, plus-value, rendements, loyers, charges, cash-flow, crédit lié', /Valeur estimée/.test(pdx) && /Rendement brut/.test(pdx) && /Rendement net/.test(pdx) && /Cash-flow/.test(pdx) && /Crédit studio/.test(pdx), pdx.slice(0, 400));
  await page.locator('#sheet .rw', { hasText: 'Crédit studio' }).click(); await sleep(150);
  const lnx = N(await page.textContent('#sheet'));
  log('Fiche du crédit (depuis le bien) : restant dû, mensualité, intérêts de l\'année, tableau d\'amortissement', /Restant dû/.test(lnx) && /Mensualité/.test(lnx) && /Intérêts 2026/.test(lnx) && /Tableau d'amortissement/.test(lnx), lnx.slice(0, 300));
  await page.locator('#sheet button', { hasText: 'Tableau d\'amortissement' }).click(); await sleep(150);
  log('… le tableau d\'amortissement s\'ouvre', /Restant dû fin d'année/.test(N(await page.textContent('#sheet'))));
  await page.evaluate(() => closeSheet());

  // ===== 10. Aides, sécurité =====
  const help = await page.evaluate(() => ['per', 'perPlafond', 'perDed'].map((k) => { showHelp(k); const t = document.querySelector('#hlp').textContent; hideHelp(); return t; }).join(' ').replace(/[\u00a0\u202f]/g, ' '));
  log('Aides « ? » du PER : plafond 4 710 € à 37 680 € (paramètres), report, 70 ans, case 6NS, déduit ou non', /4 710 €/.test(help) && /37 680 €/.test(help) && /70 ans/.test(help) && /6NS/.test(help) && /non déduit/.test(help), help.slice(0, 300));
  log('Aucune violation de la politique de sécurité', (await page.evaluate(() => window.__csp.length)) === 0, await page.evaluate(() => window.__csp));
  log('Aucune erreur JavaScript', errors.length === 0, errors);
  await browser.close();
  process.exitCode = out.every(Boolean) ? 0 : 1;
})();
