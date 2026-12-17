/* Version de l'appli Patrimeo (anciennement Invest.co).
   C'est le SEUL endroit à modifier à chaque nouvelle version : le service worker (sw.js)
   et l'appli (index.html) lisent tous les deux ce fichier. Changer APP_VERSION suffit
   pour que chaque appareil détecte la mise à jour et propose de l'installer.
   Les clés internes « investco… » (données, sauvegardes, Drive, cache) gardent leur nom : les changer ferait perdre les données. */
self.APP_VERSION = '31.0';
self.APP_RELEASE = {
  date: '2026-12-17',
  notes: [
    'Invest.co devient Patrimeo. Vos données, vos sauvegardes et vos réglages restent en place. Le nom sous l\'icône peut mettre quelques jours à changer : ne désinstallez pas l\'appli.',
    'Import : une croix retire une ligne de la liste avant d\'importer, avec 7 secondes pour annuler. Rien n\'est supprimé dans l\'appli.',
    'Fiche d\'une ligne : vos frais d\'achat sont indiqués, avec la somme investie hors frais, pour comparer avec votre plateforme.'
  ]
};
