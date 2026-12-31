// v38, lot 2 : livrets, logos des établissements, sept tailles de texte, champs nommés, texte agrandi.
const { openApp, chromium } = require('./harness');
const fs = require('fs'), path = require('path'), APP = path.resolve(process.argv[2]);
const E = require(path.join(APP, 'js', 'establishments.js'));
const out = [];
const log = (t, ok, d) => { out.push(!!ok); console.log((ok ? 'OK  ' : 'BUG ') + t + (d !== undefined && !ok ? '  →  ' + JSON.stringify(d).slice(0, 500) : '')); };
const N = (s) => String(s || '').replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();
const seed = fs.readFileSync(path.join(__dirname, 'fixtures', 'demo_complete.js'), 'utf8');
const demo = (p, ui) => p.evaluate(`(()=>{document.querySelector('#splash')?.remove();closeSheet();${seed};demoSeed();DB.settings.onboarded=true;${ui ? "DB.settings.ui='hz';" : 'delete DB.settings.ui;'}try{localStorage.setItem('investco_seen_version',APP_V)}catch(e){};save();renderAll();})()`);
(async () => {
  // ---------- 1. Reconnaître un établissement ----------
  const who = (t) => (E.findEstablishment(t) || {}).name;
  const cas = [['Boursorama', 'BoursoBank'], ['CRÉDIT AGRICOLE Centre Loire', 'Crédit Agricole'], ['credit-agricole', 'Crédit Agricole'], ['creditagricole', 'Crédit Agricole'], ['CA', 'Crédit Agricole'], ['Caisse d’Épargne', "Caisse d'Épargne"], ['caisse epargne', "Caisse d'Épargne"], ['SG', 'Société Générale'], ['societe generale', 'Société Générale'], ['LBP', 'La Banque Postale'], ['BNP', 'BNP Paribas'], ['BNP Paribas Cardif', 'BNP Paribas Cardif'], ['BRED Banque Populaire', 'BRED'], ['Hello Bank', 'Hello bank!'], ['Linxea / Spirica', 'Linxea'], ['ag2r', 'AG2R La Mondiale'], ['Swisslife', 'Swiss Life'], ['Trade republic', 'Trade Republic'], ['bricks', 'Bricks']];
  log('Établissements : accents, majuscules, tirets et abréviations', cas.every(([a, b]) => who(a) === b), cas.filter(([a, b]) => who(a) !== b).map(([a]) => [a, who(a)]));
  log('… pas de faux positif', ['', 'X', 'Compte CA', 'Sagacité', 'Tricks', 'Livret A', 'Commune'].every((t) => !who(t)), ['Compte CA', 'Sagacité', 'Tricks'].map(who));
  log('… chaque nom proposé se reconnaît lui-même, domaines bien formés et sans doublon', E.establishments.every((e) => who(e.name) === e.name && (e.domain === '' || /^[a-z0-9.-]+\.[a-z]+$/.test(e.domain))) && new Set(E.establishments.map((e) => e.name)).size === E.establishments.length, E.establishments.filter((e) => who(e.name) !== e.name).map((e) => e.name));

  // ---------- 2. Sept tailles ----------
  const css = fs.readFileSync(path.join(APP, 'css', 'horizon.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const vars = [...css.matchAll(/--t(\d):([^;}]+)/g)].map((m) => m[2]), bad = [...css.replace(/\[style[^\]]*\]/g, '').matchAll(/font-size\s*:\s*([^;}]+)/g)].map((m) => m[1].trim()).filter((v) => !/^var\(--t[1-7]\)(!important)?$/.test(v));
  log('horizon.css : sept tailles en rem, 12, 14, 16, 18, 22, 28 et 44 px', vars.length === 7 && vars.every((v) => /rem$/.test(v)) && vars.map((v) => parseFloat(v) * 16).join() === '12,14,16,18,22,28,44', vars);
  log('… aucune autre taille, ni en px, ni en em, ni en clamp()', bad.length === 0 && !/[;{]\s*font\s*:[^;}]*\d(px|em|rem)/.test(css), bad);

  const browser = await chromium.launch(), { page: p, errors, ctx } = await openApp(browser, { fixedNow: '2026-12-28T11:00:00+01:00' }), calls = [];
  await ctx.route('https://cdn.brandfetch.io/**', (r) => { calls.push({ u: r.request().url(), ref: r.request().headers().referer || '' }); return /palatine/.test(r.request().url()) ? r.fulfill({ status: 404, body: '' }) : r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="#0A7"/></svg>' }); });
  await p.setViewportSize({ width: 390, height: 844 }); const APPID = await p.evaluate(() => { const k = Estab.BRANDFETCH_ID; Estab.BRANDFETCH_ID = ''; return k; }); await demo(p, true);

  // ---------- 3. Livrets ----------
  const sav = (L) => p.evaluate((L) => { const keep = structuredClone(DB); DB.savings = L.map(([name, type, cap]) => ({ name, type, cap, bank: 'X', open: '2020-01-01' })); renderAll(); nav('placements'); setPlace('epargne');
    const r = [...document.querySelectorAll('#place-body .hz-grp')].map((g) => ({ h: g.querySelector('h3').textContent, b: g.querySelector('.hz-sec b').textContent, hs: getComputedStyle(g.querySelector('h3')).fontSize, bs: getComputedStyle(g.querySelector('.hz-sec b')).fontSize, top: getComputedStyle(g).borderTopWidth, t: [...g.querySelectorAll('.hz-tile')].map((t) => ({ n: t.querySelector('b').textContent, w: Math.round(t.getBoundingClientRect().width), add: t.classList.contains('add') })) })); DB = keep; renderAll(); return r; }, L);
  for (const [k, L] of [['pair', [['LEP', 'LEP', 100], ['Livret A', 'Livret A', 300], ['LDDS', 'LDDS', 900], ['CEL', 'CEL', 200], ['Courant', 'Compte courant', 50]]], ['impair', [['LEP', 'LEP', 100], ['Livret A', 'Livret A', 300], ['LDDS', 'LDDS', 900], ['Courant', 'Compte courant', 50]]]]) {
    const g = await sav(L), t = g[0].t, real = t.filter((x) => !x.add);
    log(`Livrets, nombre ${k} : le plus gros montant en premier et en grand, puis par montant décroissant`, real[0].n === 'LDDS' && real[0].w > 300 && real.map((x) => x.n).join() === (k === 'pair' ? 'LDDS,Livret A,CEL,LEP' : 'LDDS,Livret A,LEP'), t);
    log('… aucune autre tuile agrandie, la place vide propose un ajout', t.slice(1).every((x) => x.w < 200) && t.some((x) => x.add) === (k === 'pair'), t);
    log('… titre et total en 22 px, comptes séparés par un filet', g[0].h === 'Livrets' && g[1].h === 'Comptes' && g[0].hs === '22px' && g[0].bs === '22px' && g[1].top === '1px', g.map((x) => [x.h, x.hs, x.bs, x.top]));
  }

  // ---------- 4. Logos ----------
  await p.evaluate(() => { closeSheet(); editSaving(-1); }); await p.waitForTimeout(150);
  await p.locator('#s_bank').pressSequentially('credit m'); await p.waitForTimeout(80);
  const sug = await p.evaluate(() => [...document.querySelectorAll('#s_bank_sug li')].map((l) => l.textContent));
  log('Saisie : « credit m » propose Crédit Mutuel, sans tenir compte des accents', sug[0] === 'Crédit Mutuel' && sug.includes('Crédit Mutuel Arkéa'), sug);
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter');
  log('… choix au clavier, liste refermée, feuille toujours ouverte', await p.evaluate(() => document.querySelector('#s_bank').value === 'Crédit Mutuel' && document.querySelector('#s_bank_sug').hidden && document.querySelector('#ov').classList.contains('on') && document.querySelector('.est-l .ini').textContent === 'Cr'.toUpperCase()));
  log('Sans identifiant : initiales, aucune requête vers Brandfetch', calls.length === 0 && await p.evaluate(() => !document.querySelector('.est-l img')), calls);
  await p.evaluate(() => { closeSheet(); DB.settings.brandfetchId = 'idTEST'; save(); editSaving(-1); }); await p.waitForTimeout(100);
  await p.fill('#s_name', 'Livret secret 1234'); await p.fill('#s_cap', '98765'); await p.locator('#s_bank').pressSequentially('boursorama'); await p.waitForTimeout(250);
  log('Avec identifiant : le logo apparaît dans le formulaire dès que le nom est reconnu', await p.evaluate(() => { const i = document.querySelector('.est-l img'); return !!i && i.naturalWidth > 0; }) && calls.length === 1, calls);
  await p.locator('#s_bank_sug li').first().click(); await p.evaluate(() => saveSaving(-1)); await p.waitForTimeout(150); await p.evaluate(() => { closeSheet(); nav('placements'); setPlace('epargne'); }); await p.waitForTimeout(300);
  log('… puis sur la tuile du livret', await p.evaluate(() => { const t = [...document.querySelectorAll('.hz-tile')].find((x) => /Livret secret/.test(x.textContent)); return !!t && t.querySelector('img')?.naturalWidth > 0; }));
  await p.evaluate(() => { productDetail('Livret secret 1234'); }); await p.waitForTimeout(250);
  log('… et sur la fiche', await p.evaluate(() => !!document.querySelector('#sheet .hz-lo img')));
  log('Brandfetch ne reçoit que le domaine, avec l\'adresse du site sans la page', calls.length > 0 && calls.every((c) => /^https:\/\/cdn\.brandfetch\.io\/(domain|isin)\/[A-Za-z0-9.-]+\/w\/80\/h\/80\/fallback\/404\?c=idTEST$/.test(c.u) && /^https?:\/\/[^/]+\/$/.test(c.ref)) && !/secret|1234|98765|boursorama/i.test(JSON.stringify(calls)), calls);
  await p.evaluate(() => { closeSheet(); editSaving(-1); }); await p.waitForTimeout(80); await p.fill('#s_bank', 'Palatine'); await p.waitForTimeout(250);
  log('Logo introuvable : les initiales restent', await p.evaluate(() => !document.querySelector('.est-l img') && document.querySelector('.est-l .ini').textContent === 'BA'));
  await p.fill('#s_bank', 'Ma petite banque'); log('Banque inconnue : aucun logo, saisie libre', await p.evaluate(() => document.querySelector('.est-l').innerHTML === '' && document.querySelector('#s_bank').value === 'Ma petite banque'));

  const own = await p.evaluate((k) => { closeSheet(); Estab.BRANDFETCH_ID = k; const mine = hzBrand('LCL'); delete DB.settings.brandfetchId; const app = hzBrand('LCL'); return { mine, app }; }, APPID);
  log('Identifiant intégré : utilisé sans réglage, celui de Réglages passe avant', /^1id[\w-]+$/.test(APPID) && own.app.endsWith('?c=' + encodeURIComponent(APPID)) && own.mine.endsWith('?c=idTEST'), own);

  // ---------- 5. Champs nommés ----------
  const FORMS = ['editSaving(-1)', 'editSaving(0)', 'editLife(-1)', 'editPer(-1)', 'editPea()', 'editAsset(-1)', 'editAsset(0)', 'editCrowd(-1)', 'editExpense(-1)', 'editBudgets()', 'editResale(-1)', 'editLoan(-1)', 'editProperty(-1)', 'editGoal(-1)', 'editRecurring(-1)', 'editMov(0)', 'openRules()', 'openParams()', 'openSettings()', 'openTaxSettings()', 'openLegacy()', 'openProjection()', 'openDrive()', 'openImport()', "addOpFor(DB.assets[0].name,'Achat')", 'editLifeOp(DB.savings.findIndex(s=>s.life),-1)'];
  for (const ui of [true, false]) { await demo(p, ui); const miss = [], none = [];
    for (const f of FORMS) { const r = await p.evaluate(async (f) => { closeSheet(); try { (0, eval)(f); } catch (e) { return e.message; } await new Promise((z) => setTimeout(z, 20)); const s = document.querySelector('#sheet');
      return [...s.querySelectorAll('input,select,textarea')].filter((e) => !['hidden', 'submit', 'button'].includes(e.type) && e.style.display !== 'none' && !(e.getAttribute('aria-label') || '').trim() && !(e.title || '').trim() && ![...e.labels].some((l) => l.textContent.trim())).map((e) => e.id || e.outerHTML.slice(0, 60)); }, f); if (typeof r === 'string') none.push(f + ' ' + r); else if (r.length) miss.push([f, r]); }
    log(`Lecteur d'écran : chaque champ des ${FORMS.length} formulaires a un nom, design ${ui ? 'nouveau' : 'd\'origine'}`, !miss.length && !none.length, miss.concat(none)); }
  log('… et ce nom est celui écrit au-dessus, sans le « ? »', await p.evaluate(() => { closeSheet(); editSaving(-1); const l = document.querySelector('label[for=s_cap]'); return !!l && document.querySelector('#s_cap').getAttribute('aria-label') === 'Solde actuel (€)' && document.querySelector('label[for=s_name]').textContent === 'Nom'; }));
  log('… un champ ajouté après l\'ouverture est nommé aussi', await p.evaluate(async () => { closeSheet(); openLegacy(); [...document.querySelectorAll('#sheet button')].find((b) => /Ajouter un contact/.test(b.textContent)).click(); await new Promise((z) => setTimeout(z, 30)); const L = [...document.querySelectorAll('.lgc input')]; return L.length >= 3 && L.every((e) => e.labels.length === 1); }));

  // ---------- 6. Texte agrandi de 30 % ----------
  await demo(p, true);
  for (const w of [320, 375, 390]) { await p.setViewportSize({ width: w, height: 844 });
    const r = await p.evaluate(async () => { document.documentElement.style.fontSize = '20.8px'; hzBigText(); const bad = [], hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
      for (const [k, f] of [['Accueil', () => nav('dash')], ['Épargne', () => { nav('placements'); setPlace('epargne'); }], ['Assurance-vie', () => { nav('placements'); setPlace('life'); }], ['Budget', () => nav('budget')], ['Analyse', () => nav('analyse')]]) { closeSheet(); f(); await new Promise((z) => setTimeout(z, 40));
        if (document.documentElement.scrollWidth > innerWidth) bad.push(k + ' : la page déborde'); const s = document.createRange(); s.selectNodeContents(document.querySelector('#asof')); const d = s.getBoundingClientRect();
        if (d.width) document.querySelectorAll('.top button').forEach((b) => { if (b.getClientRects().length && hit(d, b.getBoundingClientRect())) bad.push(k + ' : date sous ' + (b.title || 'bouton')); });
        document.querySelectorAll('.view.on b,.view.on h3,.view.on strong').forEach((e) => [...e.childNodes].filter((n) => n.nodeType === 3).forEach((n) => { for (const m of n.data.matchAll(/[A-Za-zÀ-ÿ]{4,}/g)) { const g = document.createRange(); g.setStart(n, m.index); g.setEnd(n, m.index + m[0].length); if (new Set([...g.getClientRects()].map((q) => Math.round(q.top))).size > 1) bad.push(k + ' : mot coupé ' + m[0]); } }));
        const nl = [...document.querySelectorAll('.nav .nl')].map((e) => e.getBoundingClientRect()); if (nl.some((a, i) => nl[i + 1] && hit(a, nl[i + 1]))) bad.push(k + ' : menu du bas'); }
      return bad; });
    log(`Texte agrandi de 30 %, ${w} px : date dégagée, aucun mot coupé, rien ne déborde`, r.length === 0, r); }
  log('À 100 %, deux colonnes comme avant', await p.evaluate(() => { document.documentElement.style.fontSize = ''; hzBigText(); return !document.documentElement.hasAttribute('data-big'); }));
  log('Aucune erreur JavaScript', errors.length === 0, errors);
  await browser.close();
  const ok = out.filter(Boolean).length; console.log(`\n${ok}/${out.length} vérifications OK`); process.exit(ok === out.length ? 0 : 1);
})();
