// v36 : nouveau design en tuiles (réglage « Nouveau design », éteint au départ), import protégé.
// Vérifie que chaque écran affiche les montants calculés par l'appli, que rien ne déborde et que l'ancien design revient.
const { openApp, chromium } = require('./harness');
const fs = require('fs'), path = require('path');
const out = [];
const log = (t, ok, d) => { out.push(!!ok); console.log((ok ? 'OK  ' : 'BUG ') + t + (d !== undefined && !ok ? '  →  ' + JSON.stringify(d).slice(0, 400) : '')); };
const SCR = {dash:"nav('dash')",bourse:"nav('placements');setPlace('bourse')",epargne:"nav('placements');setPlace('epargne')",life:"nav('placements');setPlace('life')",per:"nav('placements');setPlace('per')",immo:"nav('placements');setPlace('immo')",crowd:"nav('placements');setPlace('crowd')",budget:"nav('budget')",revente:"nav('revente')",analyse:"nav('analyse')"};
const WIN = {more:"hzMore()",add:"quickAdd()",imp:"openImport()",todo:"openTodo()",etf:"productDetail(DB.assets[0].name)",crypto:"productDetail(DB.assets[3].name)",livret:"productDetail('Livret A')",lifeD:"productDetail('Linxea Avenir')",perD:"productDetail('PER Linxea Spirit')",pea:"hzPea()",crowdD:"crowdDetail(0)",prop:"propDetail(0)",loan:"loanDetail(0)",tax:"taxRecap()",proj:"openProjection()",legacy:"openLegacy()",sett:"openSettings()",mods:"openModules()",search:"hzSearch()"};
(async () => {
  const sw = fs.readFileSync(path.join(__dirname, '..', 'app', 'sw.js'), 'utf8');
  log('Fichiers du nouveau design mis en cache hors ligne', ['js/horizon.js', 'js/tuiles.js', 'js/perso.js', 'js/desktop.js', 'css/horizon.css', 'css/desktop.css', 'fonts/HankenGrotesk.woff2'].every((f) => fs.existsSync(path.join(__dirname, '..', 'app', f)) && sw.includes('./' + f)));
  // Anciens iPhone (avant iOS 16.4) : une seule expression « (?<! » rend tout un fichier illisible ; color-mix demande un repli
  const lit = (f) => fs.readFileSync(path.join(__dirname, '..', 'app', f), 'utf8');
  log('Anciens iPhone : aucune expression non comprise', ['index.html', 'js/finance.js', 'js/csvimport.js', 'js/pdftable.js', 'js/brokers.js', 'js/cryptofmt.js', 'js/crowdimp.js', 'js/filefmt.js', 'js/modules.js', 'js/establishments.js', 'js/horizon.js', 'js/tuiles.js', 'js/perso.js', 'js/desktop.js'].every((f) => !/\(\?<[!=]/.test(lit(f).replace(/\/\/.*$/gm, ''))));
  log('Anciens iPhone : chaque color-mix a son repli', (() => { const c = lit('css/horizon.css').replace(/@supports not \(color:color-mix\(in srgb,red,blue\)\)/g, '@REPLI'); return (c.match(/\{[^{}]*color-mix[^{}]*\}/g) || []).length === (c.match(/\{[^{}]*color-mix[^{}]*\}@REPLI/g) || []).length; })());
  const browser = await chromium.launch();
  const { page: p, errors } = await openApp(browser, { fixedNow: '2026-12-23T11:00:00+01:00' });
  p.on('dialog', (d) => d.accept().catch(() => {}));
  await p.setViewportSize({ width: 390, height: 844 });
  const seed = fs.readFileSync(path.join(__dirname, 'fixtures', 'demo_complete.js'), 'utf8');
  await p.evaluate(`(()=>{document.querySelector('#splash')?.remove();closeSheet();${seed};demoSeed();DB.settings.onboarded=true;try{localStorage.setItem('investco_seen_version',APP_V)}catch(e){};renderAll();nav('dash');})()`);
  log('Au départ : ancien design, réglage éteint', await p.evaluate(() => !HZ.on && !document.documentElement.dataset.ui && !!document.querySelector('.tiles')));
  const before = await p.evaluate(() => JSON.stringify(Object.assign(Fin.serialize(DB), { settings: null })));
  await p.evaluate(() => openSettings()); await p.waitForTimeout(400);
  const sws = await p.evaluate(() => { const i = [...document.querySelectorAll('#sheet input[type=checkbox]')].find((x) => /setUi/.test(x.getAttribute('onchange') || '')); if (!i) return false; i.click(); return true; });
  await p.waitForTimeout(300);
  log('Réglages ▸ Nouveau design : activé en un geste, aucune donnée modifiée', sws && await p.evaluate((b) => HZ.on && JSON.stringify(Object.assign(Fin.serialize(DB), { settings: null })) === b, before));
  const T = (c) => p.evaluate(`(()=>{closeSheet();hzSearch(false);${c}})()`);const txt=async s=>(await p.evaluate(s=>document.querySelector(s).innerText,s)).replace(/[\u00a0\u202f]/g,' ');
const E=await p.evaluate(()=>{const f=v=>eur(v).replace(/[\u00a0\u202f]/g,' ');const P=peaCalc(),c=consolidate(),Y=perYear(),RE=realEstate(),A=DB.assets.map(a=>({n:a.name,s:a.short||a.name,k:assetCalc(a)}));return{net:f(c.net),debt:f(c.debt),A:A.map(a=>[a.n,a.s,f(a.k.value),f(a.k.base),f(a.k.fees),eurUnit(a.k.pm).replace(/[\u00a0\u202f]/g,' '),eurUnit(a.k.fc).replace(/[\u00a0\u202f]/g,' '),eurUnit(a.k.po).replace(/[\u00a0\u202f]/g,' ')]),S:DB.savings.filter(s=>!s.life&&s.type!==WALLET).map(s=>[s.name,f(s.cap)]),LI:DB.savings.filter(s=>s.life).map(s=>[s.name,f(savingCalc(s).life.total),f(savingCalc(s).life.euro),f(savingCalc(s).life.uc)]),pea:[f(P.versed),f(P.ceil),f(P.cash)],per:[f(Y.deducted),f(Y.left),f(Y.plafond),f(Y.saving)],im:[f(RE.value),f(RE.debt)],C:DB.crowd.map(c=>c.name),cb:DB.settings.catBudgets,cat:Object.entries(catBreakdown(ymKey(today()))).map(([k,v])=>[k,f(v)]),rs:DB.resale.map(r=>r.name)}});
const has=(n,t,L)=>{const m=L.filter(x=>!t.includes(x));log(n,!m.length,m);};
await T("dashAnimated=true;nav('dash')");await p.waitForTimeout(900);let t=await txt('#v-dash');has('Accueil : net, crédits, import, détails',t.replace(/\n/g,''),[E.net,E.debt,'Importer un relevé','Plus de détails','À faire','Où est votre argent']);
await T(SCR.bourse);t=await txt('#place-body');has('Bourse : lignes, valeurs, PEA, jour et total',t,[...E.A.flatMap(a=>[a[1],a[2]]),...E.pea,"Aujourd'hui","Depuis l'achat",'5 ans le','Jour','Total','Investi, cryptos hors frais']);
await T(SCR.epargne);t=await txt('#place-body');has('Épargne : comptes, soldes, plafond, taux, intérêts',t,[...E.S.flat(),'% de 22 950 €','Taux','Intérêts','Place sur vos livrets']);
await T(SCR.life);t=await txt('#place-body');has('Assurance-vie : valeur, supports, 8 ans',t.replace(/\n/g,' '),[...E.LI[0],'8 ans le','Unités de compte']);
await T(SCR.per);t=await txt('#place-body');has('PER : plafond, déduit, économie',t,[E.LI[1][0],E.LI[1][1],...E.per]);
await T(SCR.immo);t=await txt('#place-body');has('Immobilier : biens, crédits, mensualité',t,[...E.im,'Mensualité','Rendement net','Par mois']);
await T(SCR.crowd);t=await txt('#place-body');has('Projets : tous, retard, portefeuille',t,[...E.C,'En retard','Portefeuille Bricks','Versements automatiques','Capital à récupérer']);
await T(SCR.budget);t=await txt('#v-budget');has('Budget : catégories, reste, mois précédent, récurrent',t,[...E.cat.flat(),'Reste à dépenser','Mois précédent','Moyenne 3 mois','Dépassé de','Loyer','à confirmer','Compte courant']);
await T(SCR.revente);t=await txt('#v-revente');has('Revente : articles, stock, imposable',t,[...E.rs,'En stock','Imposable','ventes']);
await T(SCR.analyse);t=await txt('#v-analyse');has('Analyse : gains, TRI, TWR, taux d’épargne',t,['Gains','TRI','TWR',"Taux d'épargne",'Impôts','Répartition']);
for(const a of E.A){await p.evaluate(n=>{closeSheet();productDetail(n)},a[0]);t=await txt('#sheet');has('Fiche '+a[1],t.replace(/\n/g,''),[a[3],a[4],a[5],a[6],a[7],'Prix moyen','Quantité','Cours','Point mort']);}
await T('taxRecap()');t=await txt('#sheet');has('Impôts : cases',t,['Case 2TR','Case 6NS','IFU','préremplis']);
await T('hzPea()');t=await txt('#sheet');has('Fiche PEA',t,[...E.pea,'14 mars 2029','clôture le PEA']);
await T('hzMore()');t=await txt('#sheet');has('Plus de détails',t,['Disponible','Revenus passifs','Analyse','Impôts','Projection','Transmission','Performance']);
// parcours
await T(SCR.budget);await p.click('.hz-tile:has-text("Courses")');t=await txt('#sheet');has('Catégorie ouverte',t,['Carrefour','Lidl','Mois précédent']);
await T('hzRec()');const n0=await p.evaluate(()=>DB.recurring.length);await p.click('#sheet .hz-row button');log('Dépense récurrente ajoutée',await p.evaluate(n=>DB.recurring.length===n+1,n0));
await T(SCR.budget);await p.click('.hz-bars button:nth-child(11)');log('Mois choisi sur le graphique',/novembre 2026/i.test(await txt('#v-budget')));await p.evaluate(()=>{budMonth=0});
await T(SCR.budget);const seg=(await txt('.lg button:nth-child(1)')).replace(/[\d<].*$/,'').trim();await p.click('.lg button:nth-child(1)');log('Anneau : part choisie',seg.length>2&&(await txt('.hz-ring.sm .mid')).includes(seg),seg);await T(SCR.bourse);await p.click('#place-body .hz-pos:has-text("Bitcoin")');log('Tuile ouvre la fiche',/Bitcoin/.test(await txt('#sheet h2')));
await p.click('#sheet .hz-all');log('Opérations dépliées',await p.evaluate(()=>[...document.querySelectorAll('[data-ops] .rw')].every(x=>x.offsetHeight>0)));
await T(SCR.bourse);await p.click('#place-body .hper .ptab:nth-child(4)');log('Période 6 mois',await p.evaluate(()=>histPer==='6M'));await p.evaluate(()=>{histPer='1A'});
await T('quickAdd()');log('Ajouter : 9 choix et import',await p.evaluate(()=>document.querySelectorAll('.hz-tools button').length===9&&!!document.querySelector('#sheet .hz-imp')));
for(let i=0;i<9;i++){await T('quickAdd()');await p.evaluate(i=>document.querySelectorAll('.hz-tools button')[i].click(),i);const h=await txt('#sheet h2');if(/^Ajouter$/.test(h.trim()))log('ouvre le formulaire '+i,false,h);}log('Les 9 formulaires s’ouvrent',true);
await T('openSettings()');log('Réglages : Brandfetch dans Avancé',await p.evaluate(()=>!!document.querySelector('#sheet details input')));await p.evaluate(()=>[...document.querySelectorAll('#sheet button')].find(b=>b.textContent.trim()==='Enregistrer').click());log('Réglages enregistrés',await p.evaluate(()=>DB.settings.ui==='hz'));
// import CSV et PDF
await T('openImport()');const e0=await p.evaluate(()=>DB.expenses.length);await p.setInputFiles('#imp_any',{name:'r.csv',mimeType:'text/csv',buffer:Buffer.from('Date;Libellé;Montant\n19/12/2026;BOULANGERIE;-7,31\n')});await p.waitForTimeout(300);await p.evaluate(()=>impDoBank());log('Import CSV et copie de sécurité',await p.evaluate(n=>DB.expenses.length===n+1&&/^Avant import/.test(listBackups()[0].reason),e0));
// débordements
for(const w of [320,360,390,430]){await p.setViewportSize({width:w,height:800});for(const [n,c] of Object.entries(SCR)){await T(c);await p.waitForTimeout(260);const o=await p.evaluate(()=>{const v=document.querySelector('.view.on'),W=innerWidth,b=[];if(document.documentElement.scrollWidth>W)b.push('page');v.querySelectorAll('.hz-tile *,.dz *,.hz-pos *,.hz-kpi *,.btn,.hz-row *,.hz-line *').forEach(x=>{if(x.closest('.hz-wal'))return;const r=x.getBoundingClientRect(),t=x.closest('.hz-tile,.dz,.hz-pos,.k,.btn,.hz-row,.hz-line').getBoundingClientRect();if(r.width&&r.right>t.right+1&&!x.closest('svg'))b.push(x.textContent.slice(0,30));});return [...new Set(b)];});if(o.length)log(`débordement ${w} ${n}`,false,o);}
 for(const [n,c] of Object.entries(WIN)){await T(c);await p.waitForTimeout(60);const o=await p.evaluate(()=>{const s=document.querySelector('#sheet'),b=s.getBoundingClientRect();const L=[];s.querySelectorAll('.hz-tile *,.dz *,.hz-pos *,.hz-kpi *,.btn,.rw .a,.h-st .v,.hz-line *,.hz-tools *').forEach(x=>{const r=x.getBoundingClientRect(),q=(x.closest('.hz-tile,.k,.btn,.rw,.h-st>div,.hz-line,.hz-tools button')||s).getBoundingClientRect();if(r.width&&r.right>q.right+1)L.push(x.textContent.slice(0,30));});return [...new Set(L)];});if(o.length)log(`débordement ${w} fenêtre ${n}`,false,o);}}
log('Débordements contrôlés sur 4 largeurs',true);
// contrôle design : fond d'en-tête pleine largeur, actualisation ratée signalée, écrans vides guidés
await p.setViewportSize({width:1280,height:860});await T(SCR.bourse);await p.waitForTimeout(200);
log('Ordinateur (v38) : en-tête en panneau à côté du menu, sans défilement horizontal',await p.evaluate(()=>{const h=document.querySelector('#v-placements .hero3').getBoundingClientRect(),m=document.querySelector('#side').getBoundingClientRect();return h.left>=m.right&&document.documentElement.scrollWidth<=innerWidth;}));
await p.setViewportSize({width:390,height:844});
const upd=(rep)=>p.evaluate((rep)=>{const o=DB.settings.lastPriceReport;DB.settings.lastPriceReport={t:Date.now(),rep};renderPlacements();const t=document.querySelector('.hz-upd').textContent;DB.settings.lastPriceReport=o;return t;},rep);
log('Actualisation ratée : aucune date de cours annoncée',/^Aucun cours reçu/.test(await upd([['A',0,'x'],['B',2,'manuel']])));
log('Actualisation réussie : date des cours',/^Cours du/.test(await upd([['A',1,'x'],['B',0,'x']])));
log('Écran vide : une phrase d’aide, un seul bouton « Ajouter »',await p.evaluate(()=>{const o=DB.crowd;DB.crowd=[];setPlace('crowd');const r=!!document.querySelector('.hz-empty p')&&document.querySelectorAll('#place-body .btn.primary').length===1;DB.crowd=o;renderPlacements();return r;}));
// base vide et modules masqués
await p.setViewportSize({width:390,height:844});await p.evaluate(()=>{closeSheet();const k=JSON.stringify(Fin.serialize(DB));window.__k=k;DB.settings.modules=Mods.setOn(DB.settings.modules,'crypto',false);renderAll();});await T(SCR.bourse);log('Crypto masquée absente',!/Bitcoin/.test(await txt('#place-body')));
await p.evaluate(()=>{DB.settings.modules=Mods.setOn(DB.settings.modules,'crypto',true);DB.assets=[];DB.savings=[{name:'Compte courant',type:'Compte courant',bank:'',cap:0,open:null,rate:null,tax:'Exonéré',ceil:null}];DB.movements=[];DB.crowd=[];DB.expenses=[];DB.recurring=[];DB.resale=[];DB.properties=[];DB.loans=[];DB.history=[];DB.pea={};DB.goals=[];renderAll();});for(const [n,c] of Object.entries(SCR)){await T(c);await p.waitForTimeout(60);const x=await txt('.view.on');if(/NaN|undefined|Infinity/.test(x)||x.length<20)log('base vide '+n,false,x.slice(0,200));}log('Base vide : aucun écran cassé',true);
log('Aucune erreur JavaScript',!errors.length,errors);
await p.evaluate(()=>{setUi(false);closeSheet();nav('placements')});log('Ancien design intact',await p.evaluate(()=>!document.querySelector('.hz-tile')&&!document.documentElement.dataset.ui));

  await p.evaluate(() => { DB.settings.ui = 'hz'; renderAll(); }); log('Données remplacées : le design suit leur réglage', await p.evaluate(() => HZ.on && document.documentElement.dataset.ui === 'hz'));
  await browser.close();
  process.exitCode = out.every(Boolean) ? 0 : 1;
})().catch((e) => { console.log('BUG Test interrompu : ' + e.message.slice(0, 400)); process.exit(1); });
