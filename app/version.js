/* Version de l'appli Patrimeo (anciennement Invest.co).
   C'est le SEUL endroit à modifier à chaque nouvelle version : le service worker (sw.js)
   et l'appli (index.html) lisent tous les deux ce fichier. Changer APP_VERSION suffit
   pour que chaque appareil détecte la mise à jour et propose de l'installer.
   Les clés internes « investco… » (données, sauvegardes, Drive, cache) gardent leur nom : les changer ferait perdre les données. */
self.APP_VERSION = '31.2';
self.APP_RELEASE = {
  date: '2026-12-17',
  notes: [
    'Fiche d\'une ligne : la valeur et la plus-value s\'affichent avec les centimes.',
    'Import : les avis d\'opéré PDF de BoursoBank (achat ou vente comptant) sont lus. Plusieurs avis peuvent être dans le même fichier, et un ordre déjà présent est signalé.'
  ]
};
