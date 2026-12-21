/* Version de l'appli Patrimeo (anciennement Invest.co).
   C'est le SEUL endroit à modifier à chaque nouvelle version : le service worker (sw.js)
   et l'appli (index.html) lisent tous les deux ce fichier. Changer APP_VERSION suffit
   pour que chaque appareil détecte la mise à jour et propose de l'installer.
   Les clés internes « investco… » (données, sauvegardes, Drive, cache) gardent leur nom : les changer ferait perdre les données. */
self.APP_VERSION = '33.1';
self.APP_RELEASE = {
  date: '2026-12-21',
  notes: [
    'Logos des ETF : quand Brandfetch ne connaît pas le fonds, Patrimeo affiche le logo de son émetteur (Amundi, iShares, Lyxor, BNP Paribas, Xtrackers, Vanguard…).',
    'Sinon, les initiales colorées s\'affichent à la place du carré blanc marqué d\'une lettre.'
  ]
};
