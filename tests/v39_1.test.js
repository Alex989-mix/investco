// v39, lot 1 : import d'un PDF dans chaque section, avec un faux pdf.js qui rend des mots et leur position (relevés fictifs).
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
    let s = await load(F.banque), k = await p.evaluate(() => impReview.map((r) => [r.date, r.kind, r.amount].join(' ')).join('|'));
    T('compte courant : sens justes et soldes vérifiés', s.mode === 'bank' && k === '2026-12-12 Dépense -42|2026-12-28 Revenu 60.5|2027-01-05 Dépense -310' && /^✓/.test(s.chk), [s.chk, k]);
    await p.evaluate(() => impDoBank()); k = await p.evaluate(() => [DB.expenses.map((e) => e.amt).join(), DB.movements.map((m) => m.t + m.m).join()].join()); T('compte courant : importé', k === '42,310,Dépôt60.5', k);
    s = await load(F.deuxComptes); T('deux comptes : choix proposé', await p.evaluate(() => $('#imp_sec').options.length === 2) && s.mode === 'bank');
    await p.selectOption('#imp_sec', '1'); k = await p.evaluate(() => [impMode, impSav.acc, impSav.bi && impSav.bi.opening, impSav.bi && impSav.bi.closing, impSav.rows.map((r) => r.kind + r.amount).join(), $('#is_open').value.replace(/\s/g, '')].join());
    T('livret : soldes du relevé repris', k.startsWith('saving,Livret A,10000,10150,Dépôt200,Retrait-50,10000'), k);
    await p.evaluate(() => impDoSaving()); k = await p.evaluate(() => [DB.savings[1].cap, /Les soldes concordent/.test($('#sheet').textContent)].join()); T('livret : importé, 10 150 €, soldes concordants', k === '10150,true', k);
    s = await load(F.bourse); T('bourse : historique reconnu, deux opérations', s.mode === 'stk' && await p.evaluate(() => impStk.rows.length === 2 && impStkEnv === 'PEA'), s);
    s = await load(F.crypto); T('crypto : deux achats rattachés à XRP et BTC', s.mode === 'ops' && await p.evaluate(() => impOps.map((o) => o.kind + o.asset).join() === 'AchatXRP,AchatBTC'), s);
    s = await load(F.dateCoupee); k = await p.evaluate(() => impReview.map((r) => r.kind).join()); T('titres sur un relevé de compte : ignorés, pas en dépenses', k === 'Revenu,Ignorer' && /achats ou des ventes de titres/.test(s.body), [k, s.mode]);
    s = await load(F.sansSens); k = await p.evaluate(() => impReview.map((r) => r.kind + (r.unsure ? '?' : '')).join()); T('sens inconnu : signalé, jamais deviné', k === 'Dépense,Ignorer?,Revenu' && /1 montant sans sens clair/.test(s.body), k);
    await p.click('#imp_review button:has-text("Sortie")'); k = await p.evaluate(() => impReview[1].kind + impReview[1].amount + impReview[1].unsure); T('sens choisi en un geste', k === 'Dépense-60false', k);
    k = await p.evaluate(() => { const s = $('#sheet'); return s.scrollWidth <= s.clientWidth + 1; }); T('aucun débordement à 390 px', k);
    s = await load(F.texte); k = await p.evaluate(() => impReview.map((r) => r.date + r.kind).join()); T('PDF sans tableau : dates complétées, capital social écarté', k === '2026-12-28Dépense,2027-01-02Ignorer', k);
    s = await load(F.scan); T('PDF scanné : expliqué', /document scanné/.test(s.body), s.body);
    s = await load([[]], { name: 'PasswordException' }); T('PDF protégé : expliqué', /protégé par un mot de passe/.test(s.body), s.body);
    k = await p.evaluate(() => { $('#imp_txt').value = 'Date;Libellé;Montant\n19/12/2026;BOULANGERIE;-7,31\n'; impAnalyze(); return [impMode, impPdf, impReview[0].amount].join(); }); T('un texte collé ensuite est lu normalement', k === 'bank,,-7.31', k);
    T('aucune erreur JavaScript', !errors.length, errors); await ctx.close();
  }
  await b.close(); process.exitCode = out.every(Boolean) ? 0 : 1;
})().catch((e) => { console.log('BUG Test interrompu : ' + e.message.slice(0, 400)); process.exit(1); });
