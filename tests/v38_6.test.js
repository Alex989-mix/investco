// v38 : intérêts de l'année terminée, à confirmer dans « À faire ».
const { openApp, chromium } = require('./harness');
const fs = require('fs'), path = require('path'), Fin = require('../app/js/finance.js');
const out = [];
const log = (t, ok, d) => { out.push(!!ok); console.log((ok ? 'OK  ' : 'BUG ') + t + (d !== undefined && !ok ? '  →  ' + JSON.stringify(d).slice(0, 700) : '')); };
const seed = fs.readFileSync(path.join(__dirname, 'fixtures', 'demo_complete.js'), 'utf8');
(async () => {
  const Y = Fin.yearInterest, R = [{ from: '2020-01-01', rate: 0.024 }], A = Fin.paramHistory('rate.Livret A').reverse().map((x) => ({ from: x.from, rate: x.value }));
  log('Solde stable un an : solde × taux', Y([{ d: '2024-05-01', e: 10000 }], R, 2026, true) === 240);
  // Livret A 2026 : 1,7 % en janvier, 1,5 % de février à juillet, 1,7 % ensuite → 2 + 12 + 10 quinzaines
  log('Livret A 2026 : trois périodes de taux', Y([{ d: '2024-05-01', e: 10000 }], A, 2026, true) === 160, Y([{ d: '2024-05-01', e: 10000 }], A, 2026, true));
  log('Dépôt du 10 juin : compte à partir du 16', Y([{ d: '2026-06-10', e: 2400 }], R, 2026, true) === 31.2);
  log('Retrait du 20 juin : la quinzaine en cours est perdue', Y([{ d: '2024-01-01', e: 2400 }, { d: '2026-06-20', e: -2400 }], R, 2026, true) === 26.4);
  log('Opérations de l\'année suivante ignorées', Y([{ d: '2024-05-01', e: 10000 }, { d: '2027-01-01', e: 99999 }], R, 2026, true) === 240);
  log('Compte non réglementé : au jour le jour', Y([{ d: '2025-01-01', e: 10000 }], R, 2026, false) === 240 && Y([{ d: '2026-12-31', e: 36500 }], R, 2026, false) === 2.4);
  log('Solde négatif ou base vide : 0', Y([{ d: '2025-01-01', e: -500 }], R, 2026, true) === 0 && Y([], R, 2026, true) === 0 && Y(null, [], 2026, true) === 0);
  const I = (d, m) => ({ p: 'L', t: 'Intérêts', d, m }), G = (...L) => Fin.interestLogged(L, 'L', 2026);
  log('Déjà versés en fin d\'année : rien à proposer', G(I('2026-12-31', 5)).done && G(I('2027-01-02', 5)).done && !G(I('2026-01-02', 5)).done && !G({ p: 'X', t: 'Intérêts', d: '2026-12-31', m: 5 }).done);
  log('Versements du mois : déduits, sauf celui de janvier', G(I('2026-01-02', 9), I('2026-03-31', 1.1), I('2026-06-30', 2.2)).paid === 3.3);
  log('Les taux de janvier 2026 sont connus', ['Livret A', 'LDDS', 'LEP', 'CEL', 'Livret Jeune'].every((t) => Fin.getParam('rate.' + t, '2026-01-01') > 0));
  const browser = await chromium.launch();
  const start = async (date, ui) => { const o = await openApp(browser, { fixedNow: date }); await o.page.setViewportSize({ width: 390, height: 844 });
    await o.page.evaluate(`(()=>{document.querySelector('#splash')?.remove();closeSheet();${seed};demoSeed();DB.settings.onboarded=true;DB.settings.ui='${ui}';const mv=(p,d,m,t)=>({d,p,t:t||'Dépôt',q:null,pu:null,m,f:0,n:''});
      DB.savings=[['Livret A'],['LEP'],['Livret bancaire','PFU standard',0.02],['LDDS'],['Compte courant']].map(([type,tax,rate])=>({name:type,type,bank:'',cap:0,open:'2020-01-01',rate:rate??null,rates:[],tax:tax||'Exonéré',ceil:null}));
      DB.movements=DB.movements.filter(m=>DB.assets.some(a=>a.name===m.p)).concat([mv('Livret A','2024-05-01',10000),mv('LEP','2026-05-03',5000,'Reprise'),mv('Livret bancaire','2024-05-01',1000),mv('LDDS','2024-05-01',1000),mv('LDDS','2026-12-31',16,'Intérêts'),mv('Compte courant','2024-05-01',900)]);
      save();applyUi&&applyUi();renderAll()})()`.replace('applyUi&&applyUi();', "typeof setUi==='function'&&setUi(" + (ui === 'hz') + ');closeSheet();')); return o; };
  for (const ui of ['hz', 'old']) {
    const N = ui === 'hz' ? 'Nouveau design' : 'Ancien design', { page: p, errors, ctx } = await start('2027-01-01T09:00:00+01:00', ui);
    const al = () => p.evaluate(() => alertsList().filter((a) => /Intérêts/.test(a.txt)).map((a) => a.txt)), a0 = await al();
    log(N + ' : une seule ligne, trois comptes', a0.length === 1 && /Intérêts 2026 à confirmer pour 3 comptes/.test(a0[0]), a0);
    const before = await p.evaluate(() => ({ n: DB.movements.length, c: DB.savings.map((s) => s.cap), v: DB.savings.map((s) => savingCalc(s).versed) }));
    await p.evaluate(() => openTodo()); await p.click('#sheet .al:has-text("Intérêts 2026") button');
    const f = await p.evaluate(() => ({ v: [0, 1, 2].map((k) => document.querySelector('#pi_' + k).value), t: document.querySelector('#sheet').textContent, w: document.querySelector('#sheet').scrollWidth <= document.querySelector('#sheet').clientWidth }));
    // LEP repris le 3 mai : 15 quinzaines à 2,5 % ; livret bancaire : 20 € moins 31,4 %
    log(N + ' : montants préparés, avertissement sur le solde repris', f.v.join('|') === '160,00|78,13|13,72' && /depuis le 03\/05\/2026 seulement/.test(f.t) && /après impôt/.test(f.t) && f.w, f);
    log(N + ' : ouvrir la fenêtre n\'ajoute rien', await p.evaluate(() => DB.movements.length) === before.n);
    await p.fill('#pi_0', ''); await p.click('#pi_ok'); log(N + ' : montant vide refusé', await p.evaluate(() => DB.movements.length) === before.n);
    await p.fill('#pi_0', '161,25'); await p.check('#pk_1'); log(N + ' : total mis à jour', /174,97/.test(await p.textContent('#pi_sum')), await p.textContent('#pi_sum')); await p.click('#pi_ok');
    const af = await p.evaluate(() => ({ n: DB.movements.length, c: DB.savings.map((s) => s.cap), v: DB.savings.map((s) => savingCalc(s).versed), m: DB.movements.slice(-2) }));
    log(N + ' : soldes augmentés, versements inchangés, compte coché intact', af.n === before.n + 2 && af.c[0] === 10161.25 && af.c[1] === before.c[1] && af.c[2] === 1013.72 && af.v.join() === before.v.join() && af.m.every((m) => m.d === '2026-12-31' && m.t === 'Intérêts'), af);
    log(N + ' : plus rien à confirmer', (await al()).length === 0);
    await p.evaluate(() => { const i = DB.savings.findIndex((s) => s.name === 'LEP'); editSaving(i); document.querySelector('#s_name').value = 'LEP famille'; saveSaving(i); });
    log(N + ' : renommer un compte ne repose pas la question', (await al()).length === 0, await al());
    log(N + ' : un relevé importé ensuite ne double pas les intérêts', await p.evaluate(() => impSavDup({ d: '2026-12-31', p: 'Livret A', t: 'Intérêts', m: 161.3 }) && !impSavDup({ d: '2026-12-31', p: 'Livret A', t: 'Dépôt', m: 161.3 })));
    await p.reload(); await p.waitForTimeout(600); log(N + ' : gardé après fermeture', (await al()).length === 0 && await p.evaluate(() => DB.savings[0].cap) === 10161.25);
    await p.evaluate(() => { DB.movements = DB.movements.filter((m) => !(m.p === 'Livret A' && m.t === 'Intérêts')); save(); }); log(N + ' : opération supprimée, la question revient', /pour Livret A/.test((await al())[0] || ''), await al());
    log(N + ' : aucune erreur JavaScript', !errors.length, errors); await ctx.close();
  }
  for (const [d, n] of [['2027-03-31', 1], ['2027-04-01', 0], ['2026-12-31', 1]]) { const { page: p, ctx } = await start(d + 'T12:00:00+02:00', 'hz'); const r = await p.evaluate(() => pastInterest()); log(`Le ${d} : ${d === '2026-12-31' ? 'rien avant la fin de l\'année' : n ? 'encore proposé' : 'plus proposé'}`, d === '2026-12-31' ? r.list.length === 0 : !!r.list.length === !!n, r); await ctx.close(); }
  await browser.close();
  const ok = out.filter(Boolean).length; console.log(`\n${ok}/${out.length} vérifications OK`); process.exit(ok === out.length ? 0 : 1);
})();
