// v31.1 : une crypto du fichier ne va jamais dans le Bitcoin par défaut ; réparation par réimport ; exports Kraken.
const { openApp, chromium, SRC } = require('./harness');
const C = require(require('path').resolve(SRC, 'js/csvimport.js'));
const out = [];
const log = (t, ok, d) => { out.push(ok); console.log((ok ? 'OK  ' : 'BUG ') + t + (d !== undefined && !ok ? '  →  ' + JSON.stringify(d) : '')); };
const H = 'Type,Date,Fuseau horaire,Montant reçu,Monnaie ou jeton reçu,Montant envoyé,Monnaie ou jeton envoyé,Frais,Monnaie ou jeton des frais,Description,Prix du jeton du montant envoyé,Prix du jeton du montant reçu,Prix du jeton des frais,Adresse,Transaction hash,ID Externe\n';
const KT = '"txid","ordertxid","pair","aclass","time","type","ordertype","price","cost","fee","vol","margin","misc","ledgers"\n"T1","O1","XXRPZEUR","forex","2026-12-14 23:30:01.1234","buy","market",1.2,36.00,0.40,30.00000000,0,"","L1,L2"\n"T2","O2","XRP/EUR","forex","2026-12-15 10:00:00.1","sell","market",1.3,13.00,0.10,10.0,0,"","L3,L4"\n"T3","O3","SOL/USD","forex","2026-12-15 11:00:00.1","buy","market",100,100,0.4,1.0,0,"","L5,L6"\n';
const KL = '"txid","refid","time","type","subtype","aclass","asset","wallet","amount","fee","balance"\n"L0","D1","2026-12-13 10:00:00","deposit","","currency","EUR","spot",100.00,0,100\n"L1","T1","2026-12-14 12:00:00","spend","","currency","EUR","spot",-36.00,0.40,63.6\n"L2","T1","2026-12-14 12:00:00","receive","","currency","XXRP","spot",30.0,0,30\n"L3","S1","2026-12-16 12:00:00","staking","","currency","SOL.S","spot",0.01,0.001,0.009\n"L4","W1","2026-12-16 13:00:00","withdrawal","","currency","XXRP","spot",-5,0.2,24.8\n';
const G = {
  colonne: 'date,type,fiat_amount,fiat_currency,crypto_amount,crypto_currency,fee,status\n2026-12-14,BUY,36.40,EUR,30.5,XRP,0.40,completed\n2026-12-13,BUY,10.00,EUR,0.0002,BTC,0.15,completed\n',
  paire: 'Date;Type;Paire;Quantité;Montant (EUR);Frais (EUR)\n14/12/2026;Achat;XRP/EUR;30,5;36,40;0,40\n13/12/2026;Achat;BTC/EUR;0,0002;10,00;0,15\n',
  titre: 'Date;Type;Quantité (XRP);Montant (EUR);Frais (EUR)\n14/12/2026;Achat;30,5;36,40;0,40\n13/12/2026;Achat;8,5;10,00;0,15\n',
  sans: 'Date;Type;Quantité;Montant (EUR);Frais (EUR)\n14/12/2026;Achat;30,5;36,40;0,40\n',
};
(async () => {
  const k = (r) => r.rows.map((x) => [x.date, x.kind, x.asset, x.q && Math.round(x.q * 1e8) / 1e8, x.eur, x.fee].join(' ')).join(' | ');
  const t = C.readCrypto(KT), l = C.readCrypto(KL);
  log('Kraken trades : frais ajoutés au coût, vente brute, autre monnaie laissée de côté, heure UTC → jour français', C.looksCrypto(KT) && k(t) === '2026-12-15 Achat XRP 30 36.4 0.4 | 2026-12-15 Vente XRP 10 13 0.1 | 2026-12-15 Ignorer SOL 1  0', k(t));
  log('Kraken ledgers : dépense + réception = un achat, récompense gratuite, dépôt et retrait ignorés', C.looksCrypto(KL) && k(l) === '2026-12-13 Ignorer   100 0 | 2026-12-14 Achat XRP 30 36.4 0.4 | 2026-12-16 Gratuit SOL 0.009  0 | 2026-12-16 Ignorer XRP 5.2  0', k(l));
  log('Symbole lu dans la colonne, la paire ou le titre ; vide si le fichier ne dit rien', C.readCrypto(G.colonne).rows.map((x) => x.asset).join() === 'XRP,BTC' && C.readCrypto(G.paire).rows.map((x) => x.asset).join() === 'XRP,BTC' && C.readCrypto(G.titre).rows.map((x) => x.asset).join() === 'XRP,XRP' && C.readCrypto(G.sans).rows[0].asset === '', Object.values(G).map((g) => C.readCrypto(g).rows.map((x) => x.asset).join()));

  const browser = await chromium.launch();
  const { page, errors } = await openApp(browser, { fixedNow: '2026-12-17T23:30:00+01:00' });
  await page.setViewportSize({ width: 390, height: 844 });
  const reset = () => page.evaluate(() => { document.querySelector('#splash')?.remove(); closeSheet(); DB.settings.onboarded = true; DB.assets = DB.assets.filter((a) => a.type !== 'Crypto' || a.name === 'Bitcoin'); DB.movements = DB.movements.filter((m) => !['Bitcoin', 'Ethereum', 'XRP', 'Solana'].includes(m.p));
    DB.assets.find((a) => a.name === 'Bitcoin').price = 42740; DB.movements.push({ d: '2026-01-05', p: 'Bitcoin', t: 'Achat', q: 0.02, pu: null, m: 1000, f: 15, n: 'import', xid: 'btc-1' }); save(); renderAll(); });
  const load = (x) => page.evaluate((x) => { closeSheet(); openImport(); $('#imp_txt').value = x; impAnalyze(); }, x);
  const st = (n) => page.evaluate((n) => { const a = DB.assets.find((x) => x.name === n); if (!a) return null; const c = assetCalc(a); return [a.ticker, a.type, a.env, r8(c.qty), r2(c.inv), c.fees].join(); }, n);
  const BTC = 'BTC-EUR,Crypto,Bitstack,0.02,1015,15';
  const BX = H + 'Échange,2026-12-14 10:00:00,GMT,30.5,XRP,36.4,EUR,0.4,EUR,Achat par carte,,1.18,,,,x-1\n';
  await reset(); await load(BX);
  log('Fichier avec de l\'XRP : « + Créer XRP » proposé', await page.inputValue('#op_asset') === '__new' && /XRP : ligne de l'appli/.test(await page.textContent('#op_syms')) && await page.inputValue('#op_env') === 'Bitstack');
  if (process.env.SHOT) { await page.evaluate(() => document.querySelector('#op_syms').scrollIntoView()); await page.screenshot({ path: process.env.SHOT + '/z1.png' }); }
  await page.evaluate(() => impDoOps());
  log('XRP créé avec sa quantité, son coût et ses frais ; Bitcoin intact', await st('XRP') === 'XRP-EUR,Crypto,Bitstack,30.5,36.4,0.4' && await st('Bitcoin') === BTC, [await st('XRP'), await st('Bitcoin')]);
  log('Cours XRP : direct Kraken et CoinGecko prêts ; ligne visible dans Crypto', await page.evaluate(() => livePairs().includes('XRP/EUR') && cgId('XRP-EUR') === 'ripple' && /XRP/.test(document.querySelector('#place-body').textContent)));
  await page.evaluate(() => { DB.assets.find((a) => a.name === 'XRP').price = 1.13547; save(); localStorage.setItem('investco_seen_version', self.APP_VERSION); });
  await page.reload(); await page.waitForTimeout(700);
  log('Cours enregistré sans arrondi au centime, affiché 1,1355 €', await page.evaluate(() => { document.querySelector('#splash')?.remove(); closeSheet(); productDetail('XRP'); return DB.assets.find((a) => a.name === 'XRP').price === 1.13547 && /1,1355/.test($('#sheet .h-st').textContent); }));
  if (process.env.SHOT) { await page.waitForTimeout(400); await page.screenshot({ path: process.env.SHOT + '/z2.png' }); }
  // Réparation : l'XRP avait été versé dans le Bitcoin (v31.0)
  for (const [nom, mv] of [['avec identifiant', { xid: 'x-1' }], ['sans identifiant', {}]]) {
    await reset(); await page.evaluate((x) => { DB.movements.push(Object.assign({ d: '2026-12-14', p: 'Bitcoin', t: 'Achat', q: 30.5, pu: null, m: 36, f: 0.4, n: 'import · Achat par carte' }, x)); save(); }, mv);
    await load(BX); const rv = await page.evaluate(() => [impOps[0].kind, document.querySelector('#op_review').textContent]);
    if (process.env.SHOT && mv.xid) { await page.evaluate(() => document.querySelector('#op_syms').scrollIntoView()); await page.screenshot({ path: process.env.SHOT + '/z3.png' }); }
    await page.evaluate(() => impDoOps());
    log(`Réimport (${nom}) : « Corriger » déplace l'XRP, Bitcoin retrouve ses chiffres`, rv[0] === 'Corriger' && /Rangée par erreur dans Bitcoin/.test(rv[1]) && await st('Bitcoin') === BTC && await st('XRP') === 'XRP-EUR,Crypto,Bitstack,30.5,36.4,0.4', [rv, await st('Bitcoin'), await st('XRP')]);
    await load(BX); log('… puis tout est reconnu', await page.evaluate(() => impOps.every((o) => o.kind === 'Ignorer' && o.dupe)));
  }
  await reset(); await load(KL); const env = await page.inputValue('#op_env'); await page.evaluate(() => impDoOps());
  log('Kraken : XRP et Solana créés sur la plateforme Kraken', env === 'Kraken' && await st('XRP') === 'XRP-EUR,Crypto,Kraken,30,36.4,0.4' && await st('Solana') === 'SOL-EUR,Crypto,Kraken,0.009,0,0' && await st('Bitcoin') === BTC, [env, await st('XRP'), await st('Solana')]);
  await reset(); await load(G.paire); const two = await page.evaluate(() => impSyms.map((x) => x.sym + ':' + x.asset).join()); await page.evaluate(() => impDoOps());
  log('Deux cryptos dans un fichier : chacune sur sa ligne', two === 'XRP:,BTC:Bitcoin' && (await st('XRP')).includes(',30.5,36.4,') && (await st('Bitcoin')).includes(',0.0202,1025,'), [two, await st('XRP'), await st('Bitcoin')]);
  await reset(); await load(G.sans);
  log('Crypto non indiquée et prix incohérent : mise de côté avec un avertissement', await page.evaluate(() => impOps[0].kind === 'Ignorer' && /ce n'est sans doute pas du Bitcoin/.test(document.querySelector('#op_review').textContent)));
  await page.evaluate(() => { DB.movements.push({ d: '2026-12-14', p: 'Bitcoin', t: 'Achat', q: 30.5, pu: null, m: 36, f: 0.4, n: 'import · Achat' }); save(); });
  await load(G.sans); await page.selectOption('#op_asset', '__new:XRP'); const man = await page.evaluate(() => impOps[0].kind); await page.evaluate(() => impDoOps());
  log('… « + Créer XRP » choisi à la main : l\'opération déjà rangée dans le Bitcoin est déplacée', man === 'Corriger' && (await st('XRP')).startsWith('XRP-EUR,Crypto,') && (await st('XRP')).endsWith(',30.5,36.4,0.4') && await st('Bitcoin') === BTC, [man, await st('XRP'), await st('Bitcoin')]);
  log('Paires : XRPEUR, XTZEUR, BTCUSDT', ['XRPEUR', 'XTZEUR', 'BTCUSDT', 'XXBTZEUR'].map((x) => C.splitPair(x).join('/')).join() === 'XRP/EUR,XTZ/EUR,BTC/USDT,BTC/EUR');
  // Mêmes proportions que le cas réel : prix moyen hors frais et hors bonus, investi frais compris
  await reset(); const av = await page.evaluate(() => { DB.movements = DB.movements.filter((m) => m.p !== 'Bitcoin'); DB.movements.push({ d: '2026-01-05', p: 'Bitcoin', t: 'Achat', q: 0.02262784, pu: null, m: 1351.75, f: 24.61, n: '' }, { d: '2026-01-06', p: 'Bitcoin', t: 'Achat', q: 0.00030352, pu: null, m: 0, f: 0, n: '' }); productDetail('Bitcoin'); return $('#sheet').textContent.replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' '); });
  log('Bitcoin : prix d\'achat moyen 59 738 € comme Bitstack, investi 1 351,75 € hors frais, point mort 60 020,8 €', /Prix moyen 59 738 € Investi 1 351,75 €/.test(av) && /frais d'achat compris 60 020,8\d €/.test(av) && /investi frais compris 1 376,36 €/.test(av), av.slice(0, 600));
  const half = await page.evaluate(() => { const a = DB.assets.find((x) => x.name === 'Bitcoin'), x = assetCalc(a).avg; DB.movements.push({ d: '2026-02-01', p: 'Bitcoin', t: 'Vente', q: 0.01, pu: null, m: 400, f: 0, n: '' }); return Math.abs(assetCalc(a).avg - x); });
  log('Une vente partielle ne change pas le prix d\'achat moyen', half < 0.01, half);
  log('En-tête : la date ne passe plus sous les boutons', await page.evaluate(() => { const g = document.createRange(); g.selectNodeContents($('#asof')); return g.getBoundingClientRect().right <= document.querySelector('.top .btn.icon').getBoundingClientRect().left; }));
  log('Aucune erreur JavaScript', errors.length === 0, errors);
  await browser.close();
  process.exitCode = out.every(Boolean) ? 0 : 1;
})();
