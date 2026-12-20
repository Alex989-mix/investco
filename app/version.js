/* Version de l'appli Patrimeo (anciennement Invest.co).
   C'est le SEUL endroit à modifier à chaque nouvelle version : le service worker (sw.js)
   et l'appli (index.html) lisent tous les deux ce fichier. Changer APP_VERSION suffit
   pour que chaque appareil détecte la mise à jour et propose de l'installer.
   Les clés internes « investco… » (données, sauvegardes, Drive, cache) gardent leur nom : les changer ferait perdre les données. */
self.APP_VERSION = '32.0';
self.APP_RELEASE = {
  date: '2026-12-17',
  notes: [
    'Nouvelle présentation : chaque produit est une carte, avec « Aujourd\'hui » et « Depuis l\'achat » côte à côte, en vert quand ça monte et en rouge quand ça baisse.',
    'Les totaux de Bourse et crypto, et ceux de chaque enveloppe, suivent la même règle. Toutes les pages adoptent les cartes.',
    'Nom affiché : donnez un nom court à une ligne (ex. Amundi Nasdaq-100) avec ✎, le nom complet reste sur la fiche.',
    'Corrigé : la page ne remonte plus toute seule pendant la mise à jour des cours en direct.'
  ]
};
