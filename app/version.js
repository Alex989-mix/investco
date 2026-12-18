/* Version de l'appli Patrimeo (anciennement Invest.co).
   C'est le SEUL endroit à modifier à chaque nouvelle version : le service worker (sw.js)
   et l'appli (index.html) lisent tous les deux ce fichier. Changer APP_VERSION suffit
   pour que chaque appareil détecte la mise à jour et propose de l'installer.
   Les clés internes « investco… » (données, sauvegardes, Drive, cache) gardent leur nom : les changer ferait perdre les données. */
self.APP_VERSION = '31.3';
self.APP_RELEASE = {
  date: '2026-12-17',
  notes: [
    'Bourse et crypto : valeurs, plus-values, variations du jour, totaux et liquidités du PEA s\'affichent avec les centimes.',
    'Fini les « -0 € » et « -0,0 % » : un montant nul s\'affiche 0,00 €, sans signe ni couleur.',
    'Nouvelle plateforme crypto : Revolut. Choisissez-la avec ✎ sur la fiche de votre XRP.',
    'Import : le cours s\'affiche sans arrondi dans la liste à vérifier (6,284 €).'
  ]
};
