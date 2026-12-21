/* Version de l'appli Patrimeo (anciennement Invest.co).
   C'est le SEUL endroit à modifier à chaque nouvelle version : le service worker (sw.js)
   et l'appli (index.html) lisent tous les deux ce fichier. Changer APP_VERSION suffit
   pour que chaque appareil détecte la mise à jour et propose de l'installer.
   Les clés internes « investco… » (données, sauvegardes, Drive, cache) gardent leur nom : les changer ferait perdre les données. */
self.APP_VERSION = '34.0';
self.APP_RELEASE = {
  date: '2026-12-21',
  notes: [
    'Courbe du patrimoine en tête de l\'Accueil : 1 mois, 6 mois, 1 an ou depuis le début. Votre passé est reconstitué une fois (en pointillés), puis une photo est prise chaque jour.',
    'Projection : réglez votre versement mensuel et la durée, et voyez trois scénarios (prudent, central, dynamique) en partant de votre patrimoine actuel.',
    'Dossier de transmission : vos comptes repris automatiquement, bénéficiaires, contacts, documents et consignes, puis un PDF à remettre à un proche. Aucun mot de passe accepté.',
    'Logos des ETF : celui de l\'émetteur (Amundi, iShares…) quand le fonds est inconnu, sinon les initiales colorées.'
  ]
};
