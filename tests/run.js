// Lance tous les tests sur le dossier app/ : node tests/run.js
// À exécuter avant chaque publication ; un seul « BUG » = on ne publie pas.
const { execFileSync } = require('child_process'), path = require('path'), fs = require('fs'), os = require('os');
const ROOT = path.resolve(__dirname, '..'), APP = path.join(ROOT, 'app');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'investco-'));
const env = { ...process.env, NO_PROXY: '127.0.0.1,localhost', no_proxy: '127.0.0.1,localhost' };
let failed = 0;
// v34 : contrôle de syntaxe des scripts de la page avant tout (un « // » glissé au milieu d'une ligne casse toute l'appli)
{ const html = fs.readFileSync(path.join(APP, 'index.html'), 'utf8'); let bad = 0;
  [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].forEach((m, i) => { try { new Function(m[1]); } catch (e) { bad++; console.log('BUG Syntaxe du script ' + i + ' : ' + e.message); } });
  if (bad) { console.log('\n✗ Erreur de syntaxe : ne pas publier.'); process.exit(1); } console.log('OK  Syntaxe des scripts de la page'); }
for (const [name, args] of [
  ['Calculs (finance.js)', [path.join(__dirname, 'finance.test.js')]],
  ['Lecture CSV (csvimport.js)', [path.join(__dirname, 'csvimport.test.js')]],
  ['Tableaux des PDF (pdftable.js)', [path.join(__dirname, 'pdftable.test.js')]],
  ['Documents de courtiers (brokers.js)', [path.join(__dirname, 'brokers.test.js')]],
  ['Plateformes crypto (cryptofmt.js)', [path.join(__dirname, 'cryptofmt.test.js')]],
  ['Projets de crowdfunding (crowdimp.js)', [path.join(__dirname, 'crowdimp.test.js')]],
  ['Excel, OFX et QIF (filefmt.js)', [path.join(__dirname, 'filefmt.test.js')]],
  ['Registre des modules (modules.js)', [path.join(__dirname, 'modules.test.js')]],
  ['Bricks', [path.join(__dirname, 'bricks.test.js'), APP]],
  ['Autres modules', [path.join(__dirname, 'others.test.js'), APP]],
  ['Parcours utilisateur', [path.join(__dirname, 'ui.test.js'), APP]],
  ['Nouveautés v17', [path.join(__dirname, 'v17.test.js'), APP]],
  ['Nouveautés v18', [path.join(__dirname, 'v18.test.js'), APP]],
  ['Nouveautés v19 (direct, sécurité)', [path.join(__dirname, 'v19.test.js'), APP]],
  ['Nouveautés v20 (épargne, portefeuille, aide)', [path.join(__dirname, 'v20.test.js'), APP]],
  ['Nouveautés v21 (fiabilité, accueil, fiches, Bricks)', [path.join(__dirname, 'v21.test.js'), APP]],
  ['Relevé d\'un compte d\'épargne (v21.1)', [path.join(__dirname, 'v21_1.test.js'), APP]],
  ['Nouveau design et vouvoiement (v22)', [path.join(__dirname, 'v22.test.js'), APP]],
  ['Design des écrans restants, sans emoji (v22.1)', [path.join(__dirname, 'v221.test.js'), APP]],
  ['Variation du jour et actualisation sur place (v22.2)', [path.join(__dirname, 'v222.test.js'), APP]],
  ['Appli modulable : registre des modules (v24)', [path.join(__dirname, 'v24.test.js'), APP]],
  ['Réglages ▸ Modules, piste Catalogue (v25)', [path.join(__dirname, 'v25.test.js'), APP]],
  ['Premier écran « Composez votre appli » (v26)', [path.join(__dirname, 'v26.test.js'), APP]],
  ['Crypto masquable seule (v27)', [path.join(__dirname, 'v27.test.js'), APP]],
  ['Assurance-vie complète (v28)', [path.join(__dirname, 'v28.test.js'), APP]],
  ['Rachats d\'assurance-vie et geste retour (v28.1)', [path.join(__dirname, 'v28_1.test.js'), APP]],
  ['Relevés d\'assureur (v28.2)', [path.join(__dirname, 'v28_2.test.js'), APP]],
  ['PER, glisser pour actualiser, onglets et fiches (v29)', [path.join(__dirname, 'v29.test.js'), APP]],
  ['Alertes de plafond vues, dernière sauvegarde (v29.1)', [path.join(__dirname, 'v29_1.test.js'), APP]],
  ['Export Bitstack réel et historique de bourse (v30)', [path.join(__dirname, 'v30.test.js'), APP]],
  ['Cartes sans chevauchement (v30.1)', [path.join(__dirname, 'v30_1.test.js'), APP]],
  ['Bonus hors somme investie (v30.2)', [path.join(__dirname, 'v30_2.test.js'), APP]],
  ['Suppression par la croix (v30.3)', [path.join(__dirname, 'v30_3.test.js'), APP]],
  ['Patrimeo, croix à l\'import, frais d\'achat (v31)', [path.join(__dirname, 'v31.test.js'), APP]],
  ['Une ligne par crypto, exports Kraken (v31.1)', [path.join(__dirname, 'v31_1.test.js'), APP]],
  ['Valeur au centime, avis d\'opéré PDF (v31.2)', [path.join(__dirname, 'v31_2.test.js'), APP]],
  ['Centimes et chasse aux défauts d\'affichage (v31.3)', [path.join(__dirname, 'v31_3.test.js'), APP]],
  ['Modèle B et défilement stable (v32)', [path.join(__dirname, 'v32.test.js'), APP]],
  ['Le mélange : anneau, onglets, lignes par enveloppe, logos (v33)', [path.join(__dirname, 'v33.test.js'), APP]],
  ['Courbe, projection, dossier de transmission (v34)', [path.join(__dirname, 'v34.test.js'), APP]],
  ['Accueil en tuiles, documents PDF (v35)', [path.join(__dirname, 'v35.test.js'), APP]],
  ['Nouveau design en tuiles, import PDF (v36)', [path.join(__dirname, 'v36.test.js'), APP]],
  ['Nouveau design épuré (v37)', [path.join(__dirname, 'v37.test.js'), APP]],
  ['Chiffres justes : crypto, Bricks, budget, courbe (v38)', [path.join(__dirname, 'v38.test.js'), APP]],
  ['Lot 2 : livrets, logos, tailles de texte, accessibilité (v38)', [path.join(__dirname, 'v38_2.test.js'), APP]],
  ['Lot 3 : nouveau design au premier lancement (v38)', [path.join(__dirname, 'v38_3.test.js'), APP]],
  ['Lot 3 : ordinateur et tablette (v38)', [path.join(__dirname, 'v38_4.test.js'), APP]],
  ['Lot 4 : montants masqués et tuiles de l\'Accueil (v38)', [path.join(__dirname, 'v38_5.test.js'), APP]],
  ['Intérêts annuels à confirmer (v38)', [path.join(__dirname, 'v38_6.test.js'), APP]],
  ['Lot 1 : import PDF dans toutes les sections (v39)', [path.join(__dirname, 'v39_1.test.js'), APP]],
  ['Lot 2 : documents de courtiers (v39)', [path.join(__dirname, 'v39_2.test.js'), APP]],
  ['Import : crypto, crowdfunding, Excel, colonnes retenues (v39, lots 3 et 4)', [path.join(__dirname, 'v39_3.test.js'), APP]],
  ['Import de relevés', [path.join(__dirname, 'import.test.js'), APP]],
  ['Mises à jour', [path.join(__dirname, 'update.test.js'), path.join(__dirname, 'fixtures', 'v16'), APP, path.join(tmp, 'serve')]],
]) {
  console.log('\n=== ' + name);
  try { process.stdout.write(execFileSync('node', args, { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n').filter(l => /^(OK|BUG|INFO)/.test(l)).join('\n') + '\n'); }
  catch (e) { failed++; console.log('ÉCHEC (code ' + e.status + ')'); process.stdout.write(String(e.stdout || '').split('\n').filter(l => /^(OK|BUG|INFO)/.test(l)).join('\n') + '\n'); }
}
console.log(failed ? `\n✗ ${failed} série(s) en échec : ne pas publier.` : '\n✓ Tous les tests passent.');
process.exitCode = failed ? 1 : 0;
