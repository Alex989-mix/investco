/* Version de l'appli Patrimeo (anciennement Invest.co).
   C'est le SEUL endroit à modifier à chaque nouvelle version : le service worker (sw.js)
   et l'appli (index.html) lisent tous les deux ce fichier. Changer APP_VERSION suffit
   pour que chaque appareil détecte la mise à jour et propose de l'installer.
   Les clés internes « investco… » (données, sauvegardes, Drive, cache) gardent leur nom : les changer ferait perdre les données. */
self.APP_VERSION = '38.0';
self.APP_RELEASE = {
  date: '2027-01-01',
  notes: [
    'Nouveau sur ordinateur et tablette : le menu est sur le côté et les pages s\'affichent en colonnes. L\'affichage sur téléphone reste le même.',
    'L\'œil de l\'Accueil masque vos montants sur tous les écrans. Touchez deux fois le grand montant d\'une page pour les masquer ou les afficher. Ce choix reste sur votre appareil.',
    'Le crayon de l\'Accueil règle l\'ordre des tuiles et masque celles que vous ne voulez pas voir. Votre patrimoine total ne change pas.',
    'Du 1er janvier au 31 mars, « À faire » propose les intérêts de l\'année pour chaque livret. Vous vérifiez le montant calculé, puis vous confirmez.',
    'L\'argent investi n\'est plus compté comme une dépense. Budget et Analyse affichent les mêmes chiffres : entrées, dépenses, investi et épargné.',
    'La courbe de l\'Accueil ne montre que vos données enregistrées, avec des dates, des montants et les périodes « Jour » et « Semaine ». Les pointillés ont disparu.',
    'Le gain des cryptos se calcule hors frais d\'achat. Les frais restent visibles sur la fiche, et le calcul des impôts ne change pas.',
    'Les logos de 81 banques, assureurs et plateformes s\'affichent sans réglage. Brandfetch fournit les images et ne reçoit ni montant ni nom de compte.'
  ]
};
