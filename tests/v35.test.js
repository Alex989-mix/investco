// v35 : Accueil en tuiles ; relevé fiscal et dossier de transmission au style de l'appli, police Inter intégrée.
const { openApp, chromium } = require('./harness');
const fs = require('fs'), path = require('path');
const out = [];
const log = (t, ok, d) => { out.push(ok); console.log((ok ? 'OK  ' : 'BUG ') + t + (d !== undefined && !ok ? '  →  ' + JSON.stringify(d) : '')); };
const N = (s) => String(s || '').replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();
(async () => {
  const sw = fs.readFileSync(path.join(__dirname, '..', 'app', 'sw.js'), 'utf8');
  log('Polices Inter du PDF présentes et mises en cache hors ligne', ['Inter-400Regular', 'Inter-600SemiBold', 'Inter-700Bold'].every((f) => fs.statSync(path.join(__dirname, '..', 'app', 'fonts', f + '.ttf')).size > 10000 && sw.includes('./fonts/' + f + '.ttf')));
  const browser = await chromium.launch();
  const { page, errors } = await openApp(browser, { fixedNow: '2026-12-21T15:00:00+01:00' });
  await page.setViewportSize({ width: 390, height: 900 });
  await page.evaluate(() => { document.querySelector('#splash')?.remove(); closeSheet(); DB.settings.onboarded = true; renderAll(); nav('dash'); });
  await page.waitForTimeout(300);
  const d = await page.evaluate(() => ({ tiles: [...document.querySelectorAll('#v-dash .tiles > .tile')].map((t) => (t.classList.contains('w2') ? '2:' : '1:') + (t.querySelector('.tl, .t-name, .tk') || t).textContent.trim().slice(0, 30)), hero: !!document.querySelector('#v-dash .hero3 .hist'), stats: !!document.querySelector('#v-dash .hero3 .h-st') }));
  log('Accueil : carte de tête avec la courbe, puis tuiles (répartition, disponible, revenus, bourse, épargné, à faire, projection, transmission, analyse)', d.hero && !d.stats && d.tiles.length === 9 && /^2:Où est votre argent/.test(d.tiles[0]) && d.tiles.some((t) => /Disponible/.test(t)) && d.tiles.some((t) => /Revenus passifs/.test(t)) && d.tiles.some((t) => /^2:.*faire/.test(t)) && d.tiles.some((t) => /Projection/.test(t)) && d.tiles.some((t) => /Transmission/.test(t)) && /^2:Analyse/.test(d.tiles[d.tiles.length - 1]), d);
  const go = async (sel, txt) => { await page.locator('#v-dash .tile', { hasText: txt }).first().click(); await page.waitForTimeout(400); return page.evaluate(() => ({ view: document.querySelector('main .view.on, .view.on')?.id, sheet: document.querySelector('#ov').classList.contains('on') ? document.querySelector('#sheet h2')?.textContent : null, place: typeof placeTab !== 'undefined' ? placeTab : null })); };
  let r = await go(null, 'À faire'); log('« À faire » ouvre alertes, sauvegarde et objectifs', r.sheet === 'À faire' && N(await page.textContent('#sheet')).includes('Objectifs'), r); await page.evaluate(() => closeSheet()); await page.waitForTimeout(250);
  r = await go(null, 'Projection'); log('Tuile Projection → projection', r.sheet === 'Projection', r); await page.evaluate(() => closeSheet()); await page.waitForTimeout(250);
  r = await go(null, 'Transmission'); log('Tuile Transmission → dossier', r.sheet === 'Dossier de transmission', r); await page.evaluate(() => closeSheet()); await page.waitForTimeout(250);
  r = await go(null, 'Bourse et crypto'); log('Tuile Bourse et crypto → onglet Bourse', r.view === 'v-placements' && r.place === 'bourse', r);
  await page.evaluate(() => nav('dash')); r = await go(null, 'Analyse'); log('Tuile Analyse → écran Analyse', r.view === 'v-analyse', r);
  const odd = await page.evaluate(() => { DB.settings.modules = Mods.setOn(DB.settings.modules, 'budget', false); renderAll(); nav('dash'); const h = [...document.querySelectorAll('#v-dash .tiles > .tile:not(.trep):not(.todo)')].slice(0, 3); const res = h.map((t) => t.classList.contains('w2')); DB.settings.modules = Mods.setOn(DB.settings.modules, 'budget', true); renderAll(); return res; });
  log('Nombre impair de petites tuiles : la dernière prend toute la largeur', odd.join() === 'false,false,true', odd);
  for (const w of [320, 390]) { await page.setViewportSize({ width: w, height: 800 }); await page.evaluate(() => { renderAll(); nav('dash'); }); await page.waitForTimeout(150);
    const ov = await page.evaluate((w) => [...document.querySelectorAll('#v-dash .tile, #v-dash .tile *')].filter((e) => e.getBoundingClientRect().right > w + 0.5).map((e) => e.className + ':' + e.textContent.slice(0, 20)), w);
    log(`Accueil : rien ne déborde à ${w} px`, ov.length === 0, ov.slice(0, 3)); }
  // ===== PDF : jsPDF simulé, on relève textes, polices et couleurs
  const mock = () => { window.__T = []; window.__F = []; window.__saved = null; window.__bad = [];
    window.jspdf = { jsPDF: function () { let pages = 1; return new Proxy({}, { get: (o, k) => k === 'splitTextToSize' ? (t) => [t] : k === 'text' ? (t) => { window.__T.push(t); } : k === 'save' ? (n) => { window.__saved = n; } : k === 'getTextWidth' ? (t) => String(t).length * 1.6 : k === 'getNumberOfPages' ? () => pages : k === 'addPage' ? () => { pages++; } : k === 'addFileToVFS' ? (n) => { window.__F.push(n); } : (k === 'setFillColor' || k === 'setDrawColor' || k === 'setTextColor') ? (...a) => { if (a.length !== 3 || a.some((x) => typeof x !== 'number' || isNaN(x))) window.__bad.push(k + ':' + a.join(',')); } : () => {} }); } }; };
  await page.evaluate(mock);
  const f = await page.evaluate(async () => { await genFiscalPdf(); return { saved: window.__saved, t: window.__T.join(' | '), fonts: window.__F, bad: window.__bad }; });
  log('Relevé fiscal : nom du fichier, police Inter intégrée (3 graisses), aucune couleur invalide', f.saved === 'Patrimeo - Relevé fiscal 2026.pdf' && f.fonts.length === 3 && f.bad.length === 0, { saved: f.saved, fonts: f.fonts, bad: f.bad.slice(0, 3) });
  log('Relevé fiscal : sommaire, cases à remplir, rien à déclarer, marche à suivre, détail par compte, plus de « Invest.co »', ['Votre déclaration', 'Cases à remplir', 'Rien à déclarer', 'Marche à suivre', 'Détail par compte', '2TR', 'Total imposable', 'Patrimeo'].every((x) => f.t.includes(x)) && !/Invest\.co|Invest \|/.test(f.t), f.t.slice(0, 300));
  await page.evaluate(mock);
  const l = await page.evaluate(async () => { DB.legacy = { benef: {}, contacts: [{ role: 'Notaire', name: 'Maître Dupont', tel: '01 23 45 67 89' }], docs: 'Classeur bleu', notes: 'Prévenir le notaire.' }; save(); openLegacy(); await new Promise((r) => setTimeout(r, 300)); await legacyPdf(); return { saved: window.__saved, t: window.__T.join(' | '), bad: window.__bad }; });
  log('Dossier de transmission : premier contact, étapes, comptes « Ce que c\'est », bénéficiaires, contacts et documents', l.saved === 'Patrimeo - Dossier de transmission.pdf' && ['À CONTACTER EN PREMIER', 'Contacter le notaire', 'Où se trouve l\'argent', 'Épargne disponible', 'Les bénéficiaires', 'Classeur bleu', 'Prévenir le notaire.'].every((x) => l.t.includes(x)) && l.bad.length === 0, l.t.slice(0, 300));
  const off = await page.evaluate(async () => { PDF_FONTS = null; const f0 = window.fetch; window.fetch = () => Promise.reject(new Error('hors ligne')); window.__F = []; await genFiscalPdf(); window.fetch = f0; const r = { saved: window.__saved, fonts: window.__F.length }; PDF_FONTS = null; return r; });
  log('Hors ligne sans police en cache : le PDF est quand même créé (Helvetica)', off.saved && off.fonts === 0, off);
  log('Aucune erreur JavaScript', errors.length === 0, errors);
  await browser.close();
  const ok = out.filter(Boolean).length; console.log(`\n${ok}/${out.length} vérifications OK`); process.exit(ok === out.length ? 0 : 1);
})().catch((e) => { console.log('BUG Test interrompu : ' + e.message); process.exit(1); });
