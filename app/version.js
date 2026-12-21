/* Version de l'appli Patrimeo (anciennement Invest.co).
   C'est le SEUL endroit à modifier à chaque nouvelle version : le service worker (sw.js)
   et l'appli (index.html) lisent tous les deux ce fichier. Changer APP_VERSION suffit
   pour que chaque appareil détecte la mise à jour et propose de l'installer.
   Les clés internes « investco… » (données, sauvegardes, Drive, cache) gardent leur nom : les changer ferait perdre les données. */
self.APP_VERSION = '33.0';
self.APP_RELEASE = {
  date: '2026-12-21',
  notes: [
    'Nouvelle page Bourse et crypto : un anneau montre la répartition entre vos enveloppes, et des onglets Tout / Actions et ETF / Crypto filtrent la liste.',
    'Chaque enveloppe réunit ses lignes dans une seule carte : logo, nom, valeur, puis les colonnes « Jour » et « Total », en pourcentage et en euros.',
    'Vrais logos : les cryptos ont le leur ; pour les actions et ETF, collez votre identifiant Brandfetch gratuit dans Réglages.',
    'Épargne et Assurance-vie ont aussi leur anneau de répartition, et toutes les listes passent en cartes groupées.'
  ]
};
