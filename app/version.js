/* Version de l'appli Invest.co.
   C'est le SEUL endroit à modifier à chaque nouvelle version : le service worker (sw.js)
   et l'appli (index.html) lisent tous les deux ce fichier. Changer APP_VERSION suffit
   pour que chaque appareil détecte la mise à jour et propose de l'installer. */
self.APP_VERSION = '30.1';
self.APP_RELEASE = {
  date: '2026-12-17',
  notes: [
    'Fiche d\'une ligne de bourse ou de crypto : la quantité ne chevauche plus le cours sur téléphone.',
    'Import Bitstack corrigé : le fichier CSV de Bitstack est désormais reconnu tout seul (achats, frais, parrainages, cadeaux). Les dépôts d\'euros sont ignorés.',
    'Nouveau : importez l\'historique de votre PEA ou compte-titres en CSV (BoursoBank et formats proches). Achats, ventes, dividendes et versements PEA sont lus, et les titres manquants sont créés.',
    'Les opérations déjà présentes, même saisies à la main, sont signalées avant l\'import pour ne pas être comptées deux fois.'
  ]
};
