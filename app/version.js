/* Version de l'appli Invest.co.
   C'est le SEUL endroit à modifier à chaque nouvelle version : le service worker (sw.js)
   et l'appli (index.html) lisent tous les deux ce fichier. Changer APP_VERSION suffit
   pour que chaque appareil détecte la mise à jour et propose de l'installer. */
self.APP_VERSION = '29.1';
self.APP_RELEASE = {
  date: '2026-12-17',
  notes: [
    'À surveiller : une alerte de plafond d\'un compte disparaît dès que vous l\'avez touchée. Elle revient seulement si le compte repasse sous le plafond puis l\'atteint de nouveau.',
    'Réglages : « Ma situation fiscale » et « Synchronisation Google Drive » deviennent deux lignes ; touchez-en une pour retrouver tous ses réglages.',
    'Réglages : seule la dernière sauvegarde de sécurité est affichée, pour un écran plus simple. Les copies précédentes restent conservées sur l\'appareil.'
  ]
};
