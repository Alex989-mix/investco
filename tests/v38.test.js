// v38, lot 1 : cryptos hors frais, portefeuille Bricks dans Projets, « Investi » à part dans le budget, courbe sans données d'exemple.
const { openApp, chromium } = require('./harness');
const fs = require('fs'), path = require('path');
const out = [];
const log = (t, ok, d) => { out.push(!!ok); console.log((ok ? 'OK  ' : 'BUG ') + t + (d !== undefined && !ok ? '  →  ' + JSON.stringify(d).slice(0, 500) : '')); };
const N = (s) => String(s || '').replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ');
const seed = fs.readFileSync(path.join(__dirname, 'fixtures', 'demo_complete.js'), 'utf8');
const NOW = '2026-12-28T11:00:00+01:00';
const demo = (p, ui) => p.evaluate(`(()=>{document.querySelector('#splash')?.remove();closeSheet();${seed};demoSeed();DB.settings.onboarded=true;${ui ? "DB.settings.ui='hz';" : 'delete DB.settings.ui;'}try{localStorage.setItem('investco_seen_version',APP_V)}catch(e){};save();renderAll();})()`);
const go = async (p, c) => { await p.evaluate(`(()=>{closeSheet();${c}})()`); await p.waitForTimeout(120); };
const T = async (p, s) => N(await p.evaluate((q) => (document.querySelector(q) || {}).textContent, s));
(async () => {
  const browser = await chromium.launch();
  const { page: p, errors, ctx } = await openApp(browser, { fixedNow: NOW });
  await p.setViewportSize({ width: 390, height: 844 });
  await demo(p, true);

  // ---------- 1. Cryptos hors frais ----------
  const cx = await p.evaluate(() => { const keep = structuredClone(DB); DB.assets = [{ name: 'Test', ticker: 'BTC-EUR', type: 'Crypto', env: 'Bitstack', price: 100, sellFee: 0 }];
    DB.movements = [{ d: '2026-12-01', p: 'Test', t: 'Achat', q: 1, pu: 100, m: null, f: 2 }, { d: '2026-12-02', p: 'Test', t: 'Achat', q: .05, pu: null, m: null, f: 0 }];
    const c = assetCalc(DB.assets[0]), B = consolidate(); renderAll(); nav('placements'); setPlace('bourse'); const page = document.querySelector('#place-body').textContent; productDetail('Test'); const sheet = document.querySelector('#sheet').textContent; closeSheet();
    DB.assets[0].type = 'ETF'; const e = assetCalc(DB.assets[0]); DB = keep; renderAll(); return { base: c.base, gain: c.gain, gainp: c.gainp, inv: c.inv, pm: c.pm, fees: c.fees, tot: r2(B.bV - B.bB), page, sheet, etf: [e.base, e.gain] }; });
  log('Crypto : 100 € investis, 2 € de frais, 5 € de bonus → investi 100 €, gain +5 € (+5 %)', cx.base === 100 && Math.abs(cx.gain - 5) < 1e-9 && Math.abs(cx.gainp - .05) < 1e-9 && cx.tot === 5, cx);
  log('… le point mort et le prix de revient gardent les frais', cx.inv === 102 && Math.abs(cx.pm - 102 / 1.05) < 1e-9 && cx.fees === 2, cx);
  log('… une action ou un ETF garde ses frais dans le calcul', cx.etf[0] === 102 && Math.abs(cx.etf[1] - 3) < 1e-9, cx.etf);
  log('… écran Crypto : +5 € et « Investi, hors frais d\'achat »', /Depuis l'achat\s*▲ \+5,0 %\+5 €/.test(N(cx.page)) && /Investi, hors frais d'achat\s*100 €/.test(N(cx.page)), N(cx.page).slice(0, 400));
  log('… fiche : +5 €, frais montrés à part', /Depuis l'achat\s*▲ \+5,0 %\+5 €/.test(N(cx.sheet)) && /Frais d'achat, à part\s*2 €/.test(N(cx.sheet)), N(cx.sheet).slice(0, 600));
  const mix = await p.evaluate(() => { nav('placements'); setPlace('bourse'); const L = DB.assets.map((a) => assetCalc(a)); return { t: document.querySelector('#place-body').textContent, g: sgnEur(L.reduce((a, c) => a + c.gain, 0)), b: eur(L.reduce((a, c) => a + c.base, 0)), dash: consolidate().bB, sum: L.reduce((a, c) => a + c.base, 0) + (peaCalc().real ? peaCalc().cash : 0) }; });
  log('Bourse et crypto ensemble : la somme des bases de chaque ligne', /Depuis l'achat[^€]*?%/.test(N(mix.t)) && N(mix.t).includes('%' + N(mix.g)) && N(mix.t).includes('Investi, cryptos hors frais' + N(mix.b)) && Math.abs(mix.dash - mix.sum) < .01, [mix.g, mix.b, N(mix.t).slice(0, 300)]);

  // ---------- 2. Portefeuille Bricks ----------
  const w = await p.evaluate(() => { const W = DB.savings.find((s) => s.type === WALLET), B = breakdownNow(), at = breakdownAt('2026-12-29', '2026-12-28', (a) => a.price), ep = DB.savings.filter((s) => !['Assurance-vie', 'PER', WALLET].includes(s.type)).reduce((a, s) => a + s.cap, 0), cap = DB.crowd.filter(crowdActive).reduce((a, c) => a + crowdCalc(c).capital, 0);
    nav('placements'); setPlace('epargne'); const e = document.querySelector('#place-body').textContent; setPlace('crowd'); const c = document.querySelector('#place-body').textContent; nav('dash');
    const R = repartition(), sum = B.bo + B.cr + B.ep + B.av + B.pe + B.cf + B.im - B.dt; return { cap: W.cap, name: W.name, B, at, ep: r2(ep), cf: r2(cap + W.cap), dispo: r2(consolidate().dispo), e, c, tot: eur0(r2(cap + W.cap)), hero: eur0(r2(ep)), rep: R.find((x) => /Crowd/.test(x.name)).val, liq: R.find((x) => x.name === 'Liquidités').val, liqE: DB.savings.find((s) => s.type === 'Compte courant').cap + (peaCalc().real ? peaCalc().cash : 0), sum: r2(sum), net: consolidate().net, leg: legacyAccounts().find((a) => a.n === W.name).k }; });
  log('Bricks : le portefeuille a un solde dans l\'exemple', w.cap > 0, w.cap);
  log('… absent de la page Épargne et de son total', !w.e.includes(w.name) && N(w.e).includes(N(w.hero)), [w.hero, N(w.e).slice(0, 200)]);
  log('… présent dans Projets, et dans son total', w.c.includes(w.name) && N(w.c).includes(N(w.tot)), [w.tot, N(w.c).slice(0, 200)]);
  log('… tuiles de l\'Accueil : Épargne sans lui, Projets avec lui', w.B.ep === w.ep && w.B.cf === w.cf && w.at.ep === w.ep && w.at.cf === w.cf, [w.B, w.at, w.ep, w.cf]);
  log('… hors « Disponible », et une seule fois dans la répartition', w.dispo === w.ep && Math.abs(w.rep - w.cf) < .01 && Math.abs(w.liq - w.liqE) < .01, [w.dispo, w.ep, w.rep, w.liq, w.liqE]);
  log('… patrimoine net inchangé, classé avec les projets dans le dossier de transmission', Math.abs(w.sum - w.net) < .02 && w.leg === 'cf', [w.sum, w.net, w.leg]);
  const hv = await p.evaluate(() => { const old = { d: '2026-12-20', net: 1000, ep: 700, cf: 300 }, nw = { d: '2026-12-27', net: 1000, ep: 650, cf: 350, w: 1 }, src = JSON.stringify([old, nw]); const L = Fin.walletToCrowd([old, nw], (d) => d < '2026-12-25' ? 50 : 999); return { L, same: JSON.stringify([old, nw]) === src }; });
  log('… anciennes photos corrigées à la lecture, jamais réécrites', hv.same && hv.L[0].ep === 650 && hv.L[0].cf === 350 && hv.L[0].net === 1000 && hv.L[1].ep === 650 && hv.L[1].cf === 350, hv);

  // ---------- 3. Budget et Analyse ----------
  for (const ui of [true, false]) { const q = await openApp(browser, { fixedNow: '2026-12-23T11:00:00+01:00' }); await q.page.setViewportSize({ width: 390, height: 844 }); await demo(q.page, ui); const nm = ui ? 'nouveau design' : 'ancien design';
    const m = await q.page.evaluate(() => { const M = cashflowData().months.at(-1); nav('budget'); const b = document.querySelector('#v-budget').textContent; nav('analyse'); const a = document.querySelector('#v-analyse').textContent; return { M, a, b }; }), b = N(m.b), sp = (s) => N(s).replace(/(Entrées|Dépenses|Investi|Épargné)(?=[\d+−-])/g, '$1 '), a = sp(m.a), num = ui ? { d: '-1 276,03 €', i: '151,50 €', s: '+1 173,97 €' } : { d: '−1 276 €', i: '152 €', s: '+1 174 €' };
    log(`Décembre (${nm}) : dépenses 1 276,03 €, investi 151,50 €, épargné 1 173,97 €`, m.M.spent === 1276.03 && m.M.invested === 151.5 && m.M.saved === 1173.97, m.M);
    log(`… Budget (${nm}) montre ces chiffres`, sp(b).includes('Dépenses ' + num.d) && sp(b).includes('Investi ' + num.i) && sp(b).includes('Épargné ' + num.s) && !/1 427,53|1 428 €|1 022/.test(b), b.slice(0, 500));
    log(`… Analyse (${nm}) aussi`, (ui ? ['Entrées 2 450 €', 'Dépenses 1 276,03 €', 'Investi 151,50 €', 'Épargné +1 173,97 €'] : ['Entrées 2 450 €', 'Dépenses 1 276 €', 'Investi 152 €', 'Épargné +1 174 €']).every((x) => a.includes(x)), (a.match(/Cash.{0,300}|Entrées et sorties.{0,300}/) || [])[0]);
    if (ui) { const x = await q.page.evaluate(() => { nav('budget'); const v = document.querySelector('#v-budget'), sec = (t) => [...v.querySelectorAll('.hz-sec')].find((s) => s.textContent.startsWith(t)); const ring = v.querySelector('.hz-ringbox').textContent, bars = [...v.querySelectorAll('.hz-bars button')].at(-1).getAttribute('aria-label'); DB.expenses.push({ d: '2026-12-22', label: 'x', amt: 1, cat: 'Investissement' }); DB.movements.push({ d: '2026-12-22', p: 'Livret A', t: 'Transfert', p2: 'Compte courant', m: 500, q: null, pu: null, f: 0 }); DB.settings.catBudgets.Investissement = 300; renderBudget(); const t = v.textContent; const al = alertsList().map((z) => z.txt).join(); DB.settings.catBudgets.Investissement = 100; const al2 = alertsList().map((z) => z.txt).join(); return { ring, bars, inv: !!sec('Investi'), t, al2, plan: Object.entries(DB.settings.catBudgets).filter(([k]) => k !== 'Investissement').reduce((s, [, n]) => s + n, 0) }; });
      log('… « Investi » a sa section, hors de l\'anneau et des barres', x.inv && !/Investissement/.test(x.ring) && N(x.bars).includes('1 276,03 €'), [x.inv, x.ring, x.bars]);
      log('… un transfert entre comptes n\'est pas une entrée', N(x.t).includes('Entrées+2 450 €'), N(x.t).slice(0, 300));
      log('… l\'objectif d\'investissement reste hors du « Reste à dépenser »', N(x.t).includes('sur ' + N(x.plan.toLocaleString('fr-FR')) + ' € de budget') && /Objectif du mois\s*300 €/.test(N(x.t)), [x.plan, N(x.t).slice(0, 200)]);
      log('… dépasser son objectif d\'investissement n\'est pas une alerte', !/Investissement/.test(x.al2), x.al2); }
    errors.push(...q.errors); await q.ctx.close(); }

  // ---------- 4. Courbe de l'Accueil ----------
  const c1 = await p.evaluate(() => { histPer = 'Tout'; nav('dash'); renderDash(); const v = document.querySelector('#v-dash'); return { r: DB.history.filter((h) => h.r).length, dash: !!v.querySelector('.hdash'), est: /estimation|reconstitu/i.test(v.querySelector('.hist').textContent), tabs: [...v.querySelectorAll('.hper .ptab')].map((b) => b.textContent).join(), x: [...v.querySelectorAll('.hzc .ax')].map((t) => t.textContent), y: [...v.querySelectorAll('.hzc .ay')].map((t) => t.textContent), first: document.querySelector('.hline').getAttribute('d').slice(1).split(' L').length, vis: DB.history.filter((h) => !h.r).length }; });
  log('Courbe : plus de pointillés, points reconstitués masqués mais conservés', c1.r > 0 && !c1.dash && !c1.est && c1.first === c1.vis, c1);
  log('… Jour, Semaine, 1 mois, 6 mois, 1 an, Tout', c1.tabs === 'Jour,Semaine,1 mois,6 mois,1 an,Tout', c1.tabs);
  log('… des dates en bas et des montants sur le côté', c1.x.length >= 3 && c1.x.every((t) => /\d/.test(t)) && c1.y.length >= 2 && c1.y.every((t) => /€/.test(t)), [c1.x, c1.y]);
  const wk = await p.evaluate(() => { setHistPer('1S'); const v = document.querySelector('#v-dash'); return { n: v.querySelector('.hline').getAttribute('d').split(' L').length, x: [...v.querySelectorAll('.hzc .ax')].map((t) => t.textContent) }; });
  log('… Semaine : les photos quotidiennes des 7 derniers jours', wk.n === 8 && wk.x.length >= 3, wk);
  const day = await p.evaluate(() => { DB.intraday = []; const n0 = DB.history.length; setHistPer('1J'); const empty = document.querySelector('#v-dash .hist').textContent; intraSnap(); const one = document.querySelector('#v-dash .hist').textContent; return { empty, n: DB.intraday.length, same: DB.history.length === n0 }; });
  await p.clock.setFixedTime(new Date('2026-12-28T14:30:00+01:00'));
  const day2 = await p.evaluate(() => { DB.assets[0].price += 10; intraSnap(); renderDash(); const v = document.querySelector('#v-dash'), S = JSON.parse(localStorage.getItem('investco_v1') || '{}'); save(); const C = JSON.parse(localStorage.getItem('investco_v1')).intraday.at(-1); return { n: DB.intraday.length, pts: (v.querySelector('.hline') || { getAttribute: () => '' }).getAttribute('d').split(' L').length, x: [...v.querySelectorAll('.hzc .ax')].map((t) => t.textContent), cents: C.net, net: consolidate().net }; });
  log('… Jour : aucun point inventé, l\'appli le dit', /relevé/.test(day.empty) && day.n === 1 && day.same, day);
  log('… puis la courbe se dessine avec les heures', day2.n === 2 && day2.pts === 2 && day2.x.length >= 2 && day2.x.every((t) => /\d h/.test(t)), day2);
  log('… relevés enregistrés en centimes', day2.cents === Math.round(day2.net * 100), [day2.cents, day2.net]);
  const old = await p.evaluate(() => { DB.intraday.unshift({ t: Date.now() - 30 * 864e5, net: 1 }); intraSnap(true); return DB.intraday.every((x) => Date.now() - x.t < 8 * 864e5); });
  log('… relevés gardés 7 jours, l\'historique quotidien n\'est pas touché', old);
  log('… les autres grandes courbes ont aussi dates et montants', await p.evaluate(() => { histPer = 'Tout'; return ['bourse', 'epargne', 'life', 'crowd'].every((k) => { nav('placements'); setPlace(k); const h = document.querySelector('#place-body .hzc'); return h && h.querySelectorAll('.ax').length >= 2 && h.querySelectorAll('.ay').length >= 2; }); }));
  for (const [wd, big] of [[320, 1], [390, 40], [1280, 1]]) { await p.setViewportSize({ width: wd, height: 844 }); const o = await p.evaluate((k) => { const keep = JSON.stringify(DB.history); DB.history.forEach((h) => { h.net *= k; }); histPer = 'Tout'; nav('dash'); renderDash(); const s = document.querySelector('#v-dash .hzc svg').getBoundingClientRect(), T = [...document.querySelectorAll('#v-dash .hzc text')].map((t) => t.getBoundingClientRect()), X = [...document.querySelectorAll('#v-dash .hzc .ax')].map((t) => t.getBoundingClientRect()).sort((a, b) => a.left - b.left); DB.history = JSON.parse(keep); return { out: T.filter((r) => r.left < s.left - 1 || r.right > s.right + 1).length, hit: X.some((r, i) => i && r.left < X[i - 1].right + 2), over: document.documentElement.scrollWidth > innerWidth, tabs: [...document.querySelectorAll('#v-dash .hper .ptab')].some((b) => b.scrollWidth > b.clientWidth + 1) }; }, big); log(`… repères lisibles à ${wd} px`, !o.out && !o.hit && !o.over && !o.tabs, o); }
  await ctx.close();

  // Première ouverture : l'exemple ne laisse aucun point dans la courbe
  const f = await openApp(browser, { fixedNow: NOW }), q = f.page;
  const a0 = await q.evaluate(() => ({ h: DB.history.length, d: (DB.dayPx || []).length, i: (DB.intraday || []).length, ex: hasExample() }));
  log('Première ouverture : aucune photo des données d\'exemple', a0.h === 0 && a0.d === 0 && a0.i === 0 && a0.ex, a0);
  await q.evaluate(() => { onboardDemo(); dailySnap(); intraSnap(); });
  await q.reload(); await q.waitForTimeout(3300);
  const a1 = await q.evaluate(() => { renderDash(); return { h: DB.history.length, t: document.querySelector('#v-dash .hist').textContent }; });
  log('… ni en explorant l\'exemple, même après un redémarrage', a1.h === 0 && /exemple/.test(a1.t), a1);
  const a2 = await q.evaluate(() => { DB.history.push({ d: '2026-12-01', net: 1 }); DB.dayPx = [{ name: 'Bitcoin', d: '2026-12-01', px: 1 }]; DB.histPx = [{ name: 'Bitcoin', m: '2026-11', px: 1 }]; DB.goals = [{ id: 'g', name: 'x', target: 5 }]; obPreset('saver'); onboardStart(); return { h: DB.history.filter((h) => h.d !== '2026-12-28'), t: DB.history.filter((h) => h.d === '2026-12-28').map((h) => h.net), px: DB.dayPx.length + DB.histPx.length, g: DB.goals.length, ex: hasExample(), bak: listBackups().length }; });
  log('… « Partir de mes données » vide aussi la courbe et les cours, après une copie', !a2.h.length && a2.t.every((x) => x === 0) && !a2.px && !a2.g && !a2.ex && a2.bak > 0, a2);
  // Points de l'exemple déjà présents : montrés, retirés seulement après accord
  const a3 = await q.evaluate(() => { DB.history = [{ d: '2026-11-02', net: 52098, ep: 31850, av: EX_MARK.av, bo: 1, cr: 1, pe: 0, cf: EX_MARK.cf, im: 0, dt: 0 }, { d: '2026-11-03', net: 50, ep: 50, av: 0, bo: 0, cr: 0, pe: 0, cf: 0, im: 0, dt: 0 }]; const n = examplePoints().length; renderDash(); const link = /exemple/.test(document.querySelector('#v-dash').textContent); openExamplePoints(); const t = document.querySelector('#sheet').textContent, still = DB.history.length; dropExamplePoints(); return { n, link, t, still, left: DB.history.map((h) => h.d), bak: listBackups()[0].reason }; });
  log('Anciens points d\'exemple : montrés, puis retirés sur accord, avec copie', a3.n === 1 && a3.link && /2 nov/.test(N(a3.t)) && a3.still === 2 && a3.left[0] === '2026-11-03' && /exemple/.test(a3.bak), a3);
  errors.push(...f.errors); await f.ctx.close();

  // Base v37 : migration sans perte
  const old37 = await (async () => { const z = await openApp(browser, { fixedNow: NOW }); await demo(z.page, true); const s = await z.page.evaluate(() => { save(); const o = JSON.parse(localStorage.getItem('investco_v1')); delete o.intraday; o.meta.schema = 12; const W = DB.savings.find((s) => s.type === WALLET).name, bal = (d) => Math.round(DB.movements.filter((m) => m.d <= d).reduce((x, m) => x + (movEffect(m, W) || 0), 0) * 100); o.history.forEach((h) => { delete h.w; const b = bal(h.d); h.ep += b; h.cf -= b; }); return { o, net: consolidate().net, h: o.history.filter((h) => h.d !== '2026-12-28').map((h) => h.d + h.net + '/' + h.ep).join() }; }); await z.ctx.close(); return s; })();
  const u = await openApp(browser, { fixedNow: NOW, seed: old37.o });
  const mg = await u.page.evaluate(() => { save(); const o = JSON.parse(localStorage.getItem('investco_v1')); return { s: DB.meta.schema, net: consolidate().net, h: o.history.filter((h) => h.d !== '2026-12-28').map((h) => h.d + h.net + '/' + h.ep).join(), i: Array.isArray(DB.intraday), bak: listBackups().some((b) => /schéma 12/.test(b.reason)), step: (() => { const L = histRead().filter((h) => h.ep != null).slice(-3); return Math.abs(L.at(-1).cf - L.at(-2).cf); })() }; });
  log('Base v37 : même patrimoine, historique intact, copie avant migration', mg.s === 13 && mg.net === old37.net && mg.h === old37.h && mg.i && mg.bak, [mg.s, mg.net, old37.net, mg.i, mg.bak]);
  log('… aucune marche dans la courbe Projets le jour de la mise à jour', mg.step < 60, mg.step);
  errors.push(...u.errors); await u.ctx.close();
  log('Aucune erreur JavaScript', !errors.length, errors);
  await browser.close(); process.exitCode = out.every(Boolean) ? 0 : 1;
})();
