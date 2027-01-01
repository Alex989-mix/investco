// v39, lot 3 : listes de projets de crowdfunding. Titres de colonnes plausibles, projets fictifs (aucun format officiel publié).
const R = require('path').resolve(process.argv[2] || require('path').join(__dirname, '../app'), 'js') + '/', X = require(R + 'crowdimp.js'), C = require(R + 'csvimport.js');
let bad = 0; const log = (t, ok, d) => { if (!ok) bad++; console.log((ok ? 'OK  ' : 'BUG ') + t + (ok || d === undefined ? '' : '  →  ' + JSON.stringify(d))); };
const k = (t) => { const r = X.read(t); return (X.looks(t) ? '' : 'non reconnu ') + r.plat + ':' + r.rows.map((x) => [x.name, x.amt, x.rate, x.sub, x.dur, x.st, x.miss.length].join(' ')).join('|') + '#' + r.skipped; };
const T = (t, txt, want) => { const g = k(txt); log(t, g === want, g); };
T('Colonnes françaises, virgule, pourcentage', 'Export Bricks\nProjet;Montant investi;Taux annuel;Date de souscription;Durée (mois);Statut\nRésidence Alpha;1 250,50 €;10,5 %;08/09/2025;24;En cours\nVilla Bêta;500;9;08/01/2026;18;Remboursé\nTotal;1750,50;;;;', 'Bricks:Résidence Alpha 1250.5 0.105 2025-09-08 24 En cours 0|Villa Bêta 500 0.09 2026-01-08 18 Remboursé 0#1');
T('Anglais, taux en fraction, durée calculée par l\'échéance', 'Project name,Invested amount,Interest rate,Investment date,Maturity date,Status\nAlpha,100.00,0.12,2026-01-31,2027-01-31,Late\nBeta,200.00,0.08,2026-01-31,2026-02-28,Cancelled', ':Alpha 100 0.12 2026-01-31 12 Retard 0#1');
T('Durée en années, informations absentes signalées', 'Nom du projet\tMontant\tTaux\tDurée\nAlpha\t100\t8,5\t2 ans\nGamma\t50\t\t', ':Alpha 100 0.085  24 En cours 1|Gamma 50    En cours 3#0');
log('Relevé bancaire, assurance-vie et bourse : pas pris', ['Date;Libellé;Montant\n01/01/2026;Projet;10', 'Support;ISIN;Montant;Taux\nA;FR0000000000;1;1', 'Date;Opération;Valeur;ISIN;Quantité;Montant\n'].every((t) => !X.looks(t)) && !!C);
process.exit(bad ? 1 : 0);
