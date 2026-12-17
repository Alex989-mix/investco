/* Version de l'appli Patrimeo (anciennement Invest.co).
   C'est le SEUL endroit à modifier à chaque nouvelle version : le service worker (sw.js)
   et l'appli (index.html) lisent tous les deux ce fichier. Changer APP_VERSION suffit
   pour que chaque appareil détecte la mise à jour et propose de l'installer.
   Les clés internes « investco… » (données, sauvegardes, Drive, cache) gardent leur nom : les changer ferait perdre les données. */
self.APP_VERSION = '31.1';
self.APP_RELEASE = {
  date: '2026-12-17',
  notes: [
    'Fiche d\'une crypto : « Prix moyen », hors frais et hors bonus, pour comparer directement avec Bitstack. « Investi » et les seuils de revente restent frais compris.',
    'Import crypto corrigé : chaque crypto du fichier (XRP, Ethereum, Solana…) a sa propre ligne, créée si besoin avec son cours en direct. Elle n\'est plus jamais ajoutée au Bitcoin.',
    'Une opération rangée par erreur dans le Bitcoin ? Importez de nouveau le même fichier : « Corriger » la déplace vers la bonne crypto.',
    'Exports Kraken reconnus (trades et ledgers). Les cours des cryptos à faible prix s\'affichent avec 4 décimales.'
  ]
};
