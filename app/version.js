/* Version de l'appli Invest.co.
   C'est le SEUL endroit à modifier à chaque nouvelle version : le service worker (sw.js)
   et l'appli (index.html) lisent tous les deux ce fichier. Changer APP_VERSION suffit
   pour que chaque appareil détecte la mise à jour et propose de l'installer. */
self.APP_VERSION = '30.3';
self.APP_RELEASE = {
  date: '2026-12-17',
  notes: [
    'Opérations : touchez la croix à droite d\'une ligne pour la supprimer. Un bouton « Annuler » reste affiché 7 secondes.',
    'Vous pouvez supprimer plusieurs opérations à la suite : la liste reste à sa place, et « Annuler » les rétablit toutes.'
  ]
};
