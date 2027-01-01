// v39, lot 2 : documents de courtiers dans l'écran d'import (PDF par un faux pdf.js, CSV), tous fictifs.
const { openApp, chromium } = require('./harness'), F = require('./fixtures/releves_pdf.js');
const out = []; const log = (t, ok, d) => { out.push(ok); console.log((ok ? 'OK  ' : 'BUG ') + t + (ok || d === undefined ? '' : '  →  ' + JSON.stringify(d))); };
(async () => {
  const b = await chromium.launch();
  for (const ui of ['hz', 'old']) {
    const { page: p, errors, ctx } = await openApp(b, { fixedNow: '2027-01-20T12:00:00+01:00' });
    await p.setViewportSize({ width: 390, height: 844 });
    await p.evaluate((ui) => { document.querySelector('#splash')?.remove(); closeSheet(); DB.settings.onboarded = true; DB.settings.ui = ui;
      DB.savings = [{ name: 'Compte courant', type: 'Compte courant', bank: '', cap: 0, open: null, rate: null, tax: 'Exonéré', ceil: null }, { name: 'Livret A', type: 'Livret A', bank: '', cap: 0, open: null, rate: 0.015, tax: 'Exonéré', ceil: 22950 }];
      DB.movements = []; DB.expenses = []; DB.assets = []; save(); renderAll();
      window.pdfjsLib = { getDocument: () => ({ promise: window.__err ? Promise.reject(window.__err) : Promise.resolve({ numPages: window.__pdf.length, getPage: async (i) => ({ getTextContent: async () => ({ items: window.__pdf[i - 1] }) }) }) }) }; }, ui);
    const load = async (pages, err) => { await p.evaluate(([x, e]) => { closeSheet(); window.__pdf = x; window.__err = e; openImport(); }, [pages, err]);
      await p.setInputFiles(ui === 'hz' ? '#imp_any' : '#imp_pdf', { name: 'r.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-') }); await p.waitForTimeout(150);
      return p.evaluate(() => ({ mode: impMode, chk: ($('#imp_chk') || {}).textContent || '', body: $('#imp_result').innerText })); };
    const T = (t, ok, d) => log((ui === 'hz' ? '' : 'Ancien design, ') + t, ok, d);
    const row = () => p.evaluate(() => impStk.rows.map((r) => [r.kind, r.q || '', r.m, r.fee].join(' ')).join('|'));
    let s = await load(F.avisBD), k = await row(); T('avis Bourse Direct : achat, frais, versement au PEA', s.mode === 'stk' && k === 'Achat 250 4087 3.8|Versement  5000 0' && await p.evaluate(() => impStkEnv === 'PEA') && /Avis d'opération reconnu/.test(s.body) && !/Lequel importer/.test(s.body), [k, s]);
    await p.evaluate(() => impDoStk()); k = await p.evaluate(() => { const a = DB.assets.find((x) => x.isin === 'FR0011550193'), c = a && assetCalc(a); return a && [a.type, a.env, c.qty, r2(c.inv), DB.expenses.length].join(); }); T('avis Bourse Direct : 250 parts pour 4 090,80 €, aucune dépense', k === 'ETF,PEA,250,4090.8,0', k);
    s = await load(F.avisBD); T('même avis rechargé : déjà présent', await p.evaluate(() => impStk.rows.filter((r) => r.kind0 === 'Achat').every((r) => r.kind === 'Ignorer' && r.dupe)));
    s = await load(F.compteTitres); k = await row(); T('relevé de compte d\'un courtier : achat lu, virement annoncé', s.mode === 'stk' && k === 'Achat 0.110668 50 0' && /1 autre ligne/.test(s.body), [k, s.mode]);
    await p.evaluate(() => setImpMode('bank')); k = await p.evaluate(() => impReview.map((r) => r.kind + r.amount).join()); T('onglet Relevé bancaire : virement gardé, titre ignoré', k === 'Revenu500,Ignorer-50', k);
    await p.evaluate(() => { closeSheet(); openImport(); }); const csv = 'datetime;date;account_type;category;type;asset_class;name;symbol;shares;price;amount;fee;tax;currency;original_amount;original_currency;fx_rate;description;transaction_id\n2026-05-01T00:00:00Z;2026-05-01;DEFAULT;TRADING;BUY;FUND;ETF Exemple;IE00B5BMR087;0.5;100;-50.00;-1.00;;EUR;;;;Buy;id1\n';
    await p.setInputFiles(ui === 'hz' ? '#imp_any' : '#imp_csv', { name: 't.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) }); await p.waitForTimeout(150); k = await row(); T('CSV Trade Republic : compte-titres, frais séparés', k === 'Achat 0.5 50 1' && await p.evaluate(() => impMode === 'stk' && impStkEnv === 'CTO'), k);
    await p.evaluate(() => impDrop(0)); k = await p.evaluate(() => impStk.rows.length + ',' + impBrk.rows.length); await p.evaluate(() => undoCut()); T('croix puis Annuler', k === '0,1' && await row() === 'Achat 0.5 50 1', k);
    T('aucune erreur JavaScript', !errors.length, errors); await ctx.close();
  }
  await b.close(); process.exitCode = out.every(Boolean) ? 0 : 1;
})().catch((e) => { console.log('BUG Test interrompu : ' + e.message.slice(0, 400)); process.exit(1); });
