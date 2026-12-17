/* Version de l'appli Invest.co.
   C'est le SEUL endroit à modifier à chaque nouvelle version : le service worker (sw.js)
   et l'appli (index.html) lisent tous les deux ce fichier. Changer APP_VERSION suffit
   pour que chaque appareil détecte la mise à jour et propose de l'installer. */
self.APP_VERSION = '30.2';
self.APP_RELEASE = {
  date: '2026-12-17',
  notes: [
    'Bonus (parrainage, cadeau) : ils comptent dans la quantité et la valeur, mais jamais dans la somme investie. Cochez « Reçu gratuitement » à la saisie d\'un achat.',
    'Import Bitstack : un bonus que vous aviez enregistré comme un achat payant est repéré et corrigé, après votre vérification.',
    'Fiche d\'une ligne : les bonus reçus sont indiqués, et chaque achat importé affiche son montant.'
  ]
};
