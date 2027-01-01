// v39, lots 3 et 4 : crypto, crowdfunding, Excel, OFX, et colonnes retenues dans l'écran d'import. Fichiers fictifs.
const { openApp, chromium } = require('./harness'), path = require('path'), fs = require('fs');
const out = []; const log = (t, ok, d) => { out.push(ok); console.log((ok ? 'OK  ' : 'BUG ') + t + (ok || d === undefined ? '' : '  →  ' + JSON.stringify(d))); };
(async () => {
  const b = await chromium.launch();
  for (const ui of ['hz', 'old']) {
    const { page: p, errors, ctx } = await openApp(b, { fixedNow: '2027-01-20T12:00:00+01:00' });
    await p.setViewportSize({ width: 390, height: 844 });
    await p.evaluate((ui) => { document.querySelector('#splash')?.remove(); closeSheet(); DB.settings.onboarded = true; DB.settings.ui = ui;
      DB.savings = [{ name: 'Compte courant', type: 'Compte courant', bank: '', cap: 0, open: null, rate: null, tax: 'Exonéré', ceil: null }];
      DB.movements = []; DB.expenses = []; DB.assets = []; DB.crowd = []; Mods.MODULES.forEach((m) => { if (DB.settings.modules[m.id]) DB.settings.modules[m.id].on = true; }); save(); renderAll(); }, ui);
    const load = async (name, data) => { await p.evaluate(() => { closeSheet(); openImport(); }); await p.setInputFiles(ui === 'hz' ? '#imp_any' : '#imp_csv', { name, mimeType: 'application/octet-stream', buffer: Buffer.from(data) }); await p.waitForTimeout(150);
      return p.evaluate(() => ({ mode: impMode, body: $('#imp_result').innerText })); };
    const T = (t, ok, d) => log((ui === 'hz' ? '' : 'Ancien design, ') + t, ok, d);
    let s = await load('r.csv', 'Symbol,Type,Quantity,Price,Value,Fees,Date\nXRP,Buy,32.327685,€1.1937,€38.59,€1.99,"Sep 12, 2026, 2:03:04 PM"\n'), k;
    T('Revolut reconnu, plateforme proposée', s.mode === 'ops' && /Export Revolut reconnu/.test(s.body) && await p.evaluate(() => $('#op_env').value === 'Revolut'), s);
    await p.evaluate(() => impDoOps()); k = await p.evaluate(() => { const m = DB.movements[0], a = DB.assets[0]; return [a.env, a.type, m.q, m.m, m.f, r2(assetCalc(a).inv)].join(' '); }); T('Revolut importé : 40,58 € investis dont 1,99 € de frais', k === 'Revolut Crypto 32.327685 38.59 1.99 40.58', k);
    s = await load('r.csv', 'Symbol,Type,Quantity,Price,Value,Fees,Date\nXRP,Buy,32.327685,€1.1937,€38.59,€1.99,"Sep 12, 2026, 2:03:04 PM"\n'); T('même fichier : doublon ignoré', await p.evaluate(() => impOps[0].kind === 'Ignorer' && !!impOps[0].dupe));
    const CW = 'Export Bricks\nProjet;Montant investi;Taux annuel;Date de souscription;Durée (mois);Statut\nAlpha;1 250,50 €;10,5 %;08/09/2025;24;En cours\nBêta;500;9;;18;En cours\n';
    s = await load('p.csv', CW); T('projets reconnus, projet incomplet signalé', s.mode === 'crowd' && /2 projets/.test(s.body) && /Il manque la date de souscription/.test(s.body) && await p.evaluate(() => $('#cw_plat').value === 'Bricks'), s);
    if (ui === 'hz') await p.screenshot({ path: '/tmp/lab/crowd.png' });
    await p.evaluate(() => impDoCrowd()); k = await p.evaluate(() => DB.crowd.map((c) => [c.name, c.plat, c.amt, c.rate, c.sub, c.dur, c.day, crowdCalc(c).capital].join(' ')).join('|')); T('projet complet ajouté', k === 'Alpha Bricks 1250.5 0.105 2025-09-08 24 8 1250.5', k);
    s = await load('p.csv', CW); T('même liste : déjà dans vos projets', await p.evaluate(() => impCwd.rows[0].kind === 'Ignorer' && impCwd.rows[0].dup));
    s = await load('c.xlsx', fs.readFileSync(path.join(__dirname, 'fixtures/classeur.xlsx'))); T('Excel : feuille la plus remplie, autre feuille au choix', s.mode === 'bank' && /contient 2 tableaux/.test(s.body) && await p.evaluate(() => impReview.length === 3 && impReview[0].amount === -82.1), s);
    await p.evaluate(() => impPdfPick(1)); k = await p.evaluate(() => impMode + impCwd.rows[0].rate); T('Excel : feuille des projets', k === 'crowd0.105', k);
    s = await load('c.ofx', 'OFXHEADER:100\n<OFX><STMTRS><CURDEF>EUR<ACCTID>0001234<STMTTRN><DTPOSTED>20260914<TRNAMT>-82.10<NAME>CARREFOUR</STMTTRN><STMTTRN><DTPOSTED>20260915<TRNAMT>1500.00<NAME>VIR SALAIRE</STMTTRN></STMTRS></OFX>');
    k = await p.evaluate(() => impReview.map((r) => r.kind + r.amount).join()); T('OFX : dépense et revenu', /^Dépense-82.1,Revenu1500$/.test(k), [k, s]);
    for (const [n, d, rx] of [['v.xls', '\xD0\xCF\x11\xE0', /ancien format/], ['v.xlsx', 'PK\x03\x04abc', /n'a pas pu être lu/], ['s.txt', '{"meta":{},"assets":[]}', /sauvegarde de l'appli/]]) { s = await load(n, Buffer.from(d, 'latin1')); T('message clair : ' + n, rx.test(s.body), s.body); }
    // Format inconnu : colonnes choisies à la main, retenues au fichier suivant
    const U = (d) => 'Jour;Truc;Machin;Bidule\n' + d + ';A12;CAFE DU PORT;-4,50\n' + d + ';A13;LOYER;-500,00\n';
    s = await load('u.csv', U('14/09/2026')); const auto = await p.evaluate(() => impBankMap.label);
    await p.evaluate(() => { const e = [...document.querySelectorAll('#imp_body select')].find((x) => /impBankMap\.label/.test(x.getAttribute('onchange'))); e.value = impBankMap.label === 1 ? '2' : '1'; e.onchange(); impDoBank(); });
    s = await load('u.csv', U('14/10/2026')); k = await p.evaluate(() => impBankMap.label); T('colonne corrigée une fois, reprise au fichier suivant', k !== auto && /sont reprises/.test(s.body), [auto, k, s.body.slice(0, 200)]);
    await p.evaluate(() => impForget()); k = await p.evaluate(() => impBankMap.label + ',' + Object.keys(DB.settings.impMaps).length + ',' + !!$('#imp_memo')); T('réglage oublié', k === auto + ',0,false', k);
    s = await load('b.csv', 'Date;Sens;Titre;Nombre;Cours;Montant\n14/09/2026;Achat;Société Fictive;10;5,00;50,99\n'); await p.evaluate(() => setImpMode('stk')); k = await p.evaluate(() => impStk.rows.map((r) => [r.kind, r.name, r.q, r.m, r.fee].join(' ')).join('|') + /pas de code ISIN/.test($('#imp_body').innerText)); T('bourse sans code ISIN : lue avec un avertissement', k.startsWith('Achat Société Fictive') && k.endsWith('true'), k);
    k = await p.evaluate(() => document.documentElement.scrollWidth <= 391); T('aucun débordement', k);
    T('aucune erreur JavaScript', !errors.length, errors); await ctx.close();
  }
  await b.close(); process.exitCode = out.every(Boolean) ? 0 : 1;
})().catch((e) => { console.log('BUG Test interrompu : ' + e.message.slice(0, 400)); process.exit(1); });
