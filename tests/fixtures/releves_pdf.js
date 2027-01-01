// Relevés PDF entièrement fictifs, décrits comme pdf.js les rend : des mots posés à une position, sans colonnes.
// L(y, [texte, x]) = aligné à gauche ; un x négatif = aligné à droite sur |x|. Largeur moyenne d'un caractère : 4.
const W = 4, H = 8;
const L = (y, ...c) => c.map(([s, x]) => ({ str: s, width: s.length * W, height: H, transform: [H, 0, 0, H, x < 0 ? -x - s.length * W : x, y] }));
const page = (...l) => [].concat(...l);
const COLS = (y) => L(y, ['Date', 40], ['Libellé', 100], ['Débit', -430], ['Crédit', -520]);
module.exports = {
  L, page,
  // Débit et crédit ne se distinguent que par leur colonne ; libellé sur deux lignes ; deux pages ; passage d'année ; texte légal
  banque: [page(L(800, ['RELEVE DE COMPTE CHEQUES n° 00000000000', 40]), L(786, ['du 10 décembre 2026 au 10 janvier 2027', 40]), L(772, ['Banque Exemple au capital de 1 234 567,00 €', 40]), COLS(750),
    L(736, ['SOLDE CREDITEUR AU 10/12/2026', 100], ['1 000,00', -520]), L(722, ['12/12', 40], ['MUTUELLE EXEMPLE', 100], ['42,00', -430]), L(711, ['REF 11.12 DOSSIER 0000', 100]), L(697, ['28/12', 40], ['MARTIN JEAN', 100], ['60,50', -520]),
    L(60, ['Sous réserve de bonne fin', 40]), [{ str: 'REF 12 345,67', width: 60, height: 8, transform: [0, 8, -8, 0, 15, 300] }]),
  page(L(800, ['RELEVE DE COMPTE CHEQUES n° 00000000000', 40]), COLS(770), L(756, ['05/01', 40], ['CHEQUE 0000123', 100], ['310,00', -430]), L(742, ['SOLDE CREDITEUR AU 10/01/2027', 100], ['708,50', -520]))],
  // Un seul PDF, deux comptes
  deuxComptes: [page(L(810, ['Vos comptes au 30 novembre 2026', 40]), L(790, ['COMPTE COURANT N° 11111111111', 40]), COLS(770), L(756, ['SOLDE PRECEDENT AU 31/10/2026', 100], ['500,00', -520]), L(742, ['03/11', 40], ['CARTE BOULANGERIE', 100], ['12,50', -430]), L(728, ['NOUVEAU SOLDE AU 30/11/2026', 100], ['487,50', -520]),
    L(690, ['LIVRET A N° 22222222222', 40]), COLS(670), L(656, ['SOLDE PRECEDENT AU 31/10/2026', 100], ['10 000,00', -520]), L(642, ['15/11', 40], ['VERSEMENT', 100], ['200,00', -520]), L(628, ['20/11', 40], ['RETRAIT', 100], ['50,00', -430]), L(614, ['NOUVEAU SOLDE AU 30/11/2026', 100], ['10 150,00', -520]))],
  bourse: [page(L(800, ['Historique des opérations - Compte PEA', 40]), L(770, ['Date opération', 40], ['Opération', 110], ['Valeur', 190], ['Code ISIN', 320], ['Quantité', -430], ['Cours', -480], ['Montant net', -545]),
    L(756, ['04/12/2026', 40], ['ACHAT COMPTANT', 110], ['ETF MONDE EXEMPLE', 190], ['FR001400U5Q4', 320], ['63', -430], ['6,284', -480], ['-395,89', -545]), L(742, ['10/12/2026', 40], ['VENTE COMPTANT', 110], ['ACTION EXEMPLE', 190], ['FR0000120271', 320], ['10', -430], ['55,10', -480], ['549,01', -545]))],
  crypto: [page(L(800, ['Relevé crypto', 40]), L(770, ['Date', 40], ['Type', 110], ['Crypto', 170], ['Quantité', -290], ['Prix (EUR)', -370], ['Montant (EUR)', -450], ['Frais (EUR)', -530]),
    L(756, ['12/09/2026', 40], ['Achat', 110], ['XRP', 170], ['32,327685', -290], ['1,1937', -370], ['38,59', -450], ['1,99', -530]), L(742, ['01/10/2026', 40], ['Achat', 110], ['BTC', 170], ['0,00123400', -290], ['81 037,28', -370], ['100,00', -450], ['1,00', -530]))],
  vie: [page(L(800, ['Contrat assurance-vie - situation au 30/11/2026', 40]), L(770, ['Support', 40], ['Code ISIN', 220], ['Nombre de parts', -370], ['Valeur liquidative', -460], ['Montant', -540]),
    L(756, ['Fonds en euros Exemple', 40], ['8 000,00', -540]), L(742, ['ETF MONDE EXEMPLE', 40], ['FR001400U5Q4', 220], ['120,0000', -370], ['25,10', -460], ['3 012,00', -540]))],
  // Dates coupées en deux lignes, tableau récapitulatif avant les opérations, solde à chaque ligne
  dateCoupee: [page(L(800, ['DATE 01 juil. 2026 - 14 août 2026', 40]), L(770, ['PRODUIT', 40], ['SOLDE DÉBUT', 150], ['ENTRÉE', 290], ['SORTIE', 390], ['SOLDE FIN', 480]), L(756, ['Compte titres', 40], ['396,00 €', 150], ['1,24 €', 290], ['50,00 €', 390], ['347,24 €', 480]),
    L(700, ['DATE', 40], ['TYPE', 85], ['DESCRIPTION', 140], ['ENTRÉE', 400], ['SORTIE', 450], ['SOLDE', 520]), L(691, ["D'ARGENT", 400], ["D'ARGENT", 450]),
    L(674, ['01 juil.', 40]), L(669, ['Intérêts', 85], ['Interest payment', 140], ['1,24 €', 400], ['397,24 €', 520]), L(664, ['2026', 40]), L(640, ['03 août', 40]), L(635, ['Commerce', 85], ['Plan DE0008430026 EXEMPLE', 140], ['50,00 €', 450], ['347,24 €', 520]), L(630, ['2026', 40]))],
  // Montants sans colonne débit/crédit ni signe, sans solde
  sansSens: [page(L(800, ['Relevé de compte au 30/11/2026', 40]), L(770, ['Date', 40], ['Libellé', 100], ['Montant', -430]), L(756, ['02/11', 40], ['CARTE EPICERIE', 100], ['12,00', -430]), L(742, ['04/11', 40], ['MARTIN JEAN', 100], ['60,00', -430]), L(728, ['05/11', 40], ['VIR RECU EMPLOYEUR', 100], ['900,00', -430]))],
  // Titres sur trois hauteurs, date centrée en face d'un libellé de deux lignes
  centre: [page(L(820, ['Extrait de compte au 30/11/2026', 40]), L(800, ['Date', 100], ['Débit', -430], ['Crédit', -520]), L(796, ['Date', 40], ['Libellé', 160]), L(791, ['valeur', 100], ['(€)', -430], ['(€)', -520]),
    L(776, ['Carte épicerie avec un libellé très long', 160]), L(771.5, ['02/11/2026', 40], ['02/11/2026', 100], ['1 012,50', -430]), L(767, ['passé sur deux lignes', 160]), L(752, ['03/11/2026', 40], ['04/11/2026', 100], ['Virement M. Exemple', 160], ['75,00', -520]))],
  // Aucun tableau : lecture ligne par ligne
  texte: [page(L(800, ['Relevé au 05/01/2027', 40]), L(780, ['SA au capital de 51 171,60 €', 40]), L(760, ['28/12 CARTE EPICERIE 12,00', 40]), L(740, ['02/01 DUPONT 30,00', 40]))],
  // Avis Bourse Direct (fictif) : le montant débité n'a pas de colonne « quantité » ni « ISIN »
  avisBD: [page(L(800, ["Avis d'Opération - Compte PEA", 40]), L(770, ['Date', 40], ['Désignation', 100], ['Débit (€)', -430], ['Crédit (€)', -520]), L(756, ['10/12/2026', 40], ['ACHAT COMPTANT', 100], ['FR0011550193', 190], ['ETF STOXX 600', 260], ['4 090,80', -430]),
    L(745, ['QUANTITE : +250', 100]), L(734, ['COURS : +16,348', 100], ['BRUT : +4 087,00', 200]), L(723, ['COURTAGE : +3,80', 100], ['TVA : +0,00', 200]), L(709, ['10/12/2026', 40], ['VIREMENT ESPECES', 100], ['VIRT M EXEMPLE', 190], ['5 000,00', -520]), L(60, ['Bourse Direct, SA', 40]))],
  // Relevé de compte d'un courtier : achat décrit dans le libellé, virement à côté
  compteTitres: [page(L(800, ['Relevé de compte au 14/08/2026', 40]), L(770, ['DATE', 40], ['TYPE', 100], ['DESCRIPTION', 160], ['ENTRÉE', -430], ['SORTIE', -490], ['SOLDE', -550]), L(756, ['02/08/2026', 40], ['Virement', 100], ['Paiement accepté', 160], ['500,00 €', -430], ['900,00 €', -550]),
    L(742, ['03/08/2026', 40], ['Commerce', 100], ['Savings plan execution DE0008430026', 160], ['50,00 €', -490], ['850,00 €', -550]), L(731, ['EXEMPLE RE, quantity: 0.110668', 160]))],
  scan: [[]],
};
