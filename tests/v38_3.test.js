// v38, lot 3 : nouveau design au premier lancement, choix existant conservé.
const { openApp, chromium } = require('./harness');
const fs = require('fs'), path = require('path');
const out = [];
const log = (t, ok, d) => { out.push(!!ok); console.log((ok ? 'OK  ' : 'BUG ') + t + (d !== undefined && !ok ? '  →  ' + JSON.stringify(d).slice(0, 400) : '')); };
const st = (p) => p.evaluate(() => ({ ui: DB.settings.ui, dom: document.documentElement.getAttribute('data-ui'), sheet: document.querySelector('#ov').classList.contains('on') && document.querySelector('#sheet h2').textContent }));
(async () => {
  const browser = await chromium.launch();
  // 1. Première ouverture
  { const { page: p, errors } = await openApp(browser, { newUi: true }); let s = await st(p);
    log('Première ouverture : nouveau design dès l\'écran de bienvenue', s.ui === 'hz' && s.dom === 'hz' && /Bienvenue/.test(s.sheet), s);
    await p.evaluate(() => { document.querySelector('#splash')?.remove(); onboardCompose(); onboardStart(); }); await p.waitForTimeout(150); s = await st(p); log('… et après le choix des modules', s.ui === 'hz' && s.dom === 'hz', s);
    await p.evaluate(() => setUi(false)); s = await st(p); log('Interrupteur : ancien design choisi, noté comme un choix', s.ui === 'old' && s.dom === null, s);
    await p.reload(); await p.waitForTimeout(600); s = await st(p); log('… conservé après fermeture de l\'appli', s.ui === 'old' && s.dom === null, s);
    await p.evaluate(() => setUi(true)); await p.reload(); await p.waitForTimeout(600); s = await st(p); log('… et retour au nouveau design', s.ui === 'hz' && s.dom === 'hz', s);
    log('Aucune erreur JavaScript', errors.length === 0, errors); await p.context().close(); }
  // 2. Bases existantes (v37 et avant)
  const base = await (async () => { const { page: p } = await openApp(browser, {}); const b = await p.evaluate(() => { const x = Fin.serialize(DB); x.meta.schema = 12; x.settings.onboarded = true; delete x.settings.ui; delete x.intraday; return x; }); await p.context().close(); return b; })();
  for (const [t, ui, want] of [['ancien design', undefined, null], ['nouveau design', 'hz', 'hz']]) { const seed = structuredClone(base); if (ui) seed.settings.ui = ui;
    const { page: p } = await openApp(browser, { seed }); const s = await st(p), n = await p.evaluate(() => ({ m: DB.movements.length, sc: DB.meta.schema, bak: listBackups().length }));
    log(`Installation existante en ${t} : rien ne change, copie de sécurité faite`, s.dom === want && s.ui === (ui || 'old') && n.m === base.movements.length && n.bak >= 1, [s, n]); await p.context().close(); }
  // 3. Fichier d'une ancienne version importé dès la première ouverture
  { const { page: p } = await openApp(browser, { newUi: true }); await p.evaluate((x) => { DB = Fin.deserialize(x); load2(); save(); closeSheet(); renderAll(); }, base); const s = await st(p); log('Ancienne sauvegarde importée : son design est repris', s.ui === 'old' && s.dom === null, s);
    await p.evaluate(() => { window.confirm = () => true; resetData(); }); const r = await st(p); log('Réinitialiser les exemples garde le design choisi', r.ui === 'old' && r.dom === null, r); await p.context().close(); }
  await browser.close();
  const ok = out.filter(Boolean).length; console.log(`\n${ok}/${out.length} vérifications OK`); process.exit(ok === out.length ? 0 : 1);
})();
