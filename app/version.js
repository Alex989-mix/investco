/* Version de l'appli Invest.co.
   C'est le SEUL endroit à modifier à chaque nouvelle version : le service worker (sw.js)
   et l'appli (index.html) lisent tous les deux ce fichier. Changer APP_VERSION suffit
   pour que chaque appareil détecte la mise à jour et propose de l'installer. */
self.APP_VERSION = '29.0';
self.APP_RELEASE = {
  date: '2026-12-17',
  notes: [
    'Nouveau module PER : suivez votre plan d\'épargne retraite support par support, avec votre plafond de déduction, l\'économie d\'impôt de l\'année et une simulation de la sortie en capital (à activer dans Réglages ▸ Modules).',
    'Glissez l\'écran vers le bas pour actualiser les cours, sans recharger l\'appli ni changer d\'écran.',
    'Les onglets de Placements défilent : plus aucun nom coupé sur un petit écran.',
    'Les fiches d\'une ligne de bourse, d\'un contrat, d\'un projet, d\'un bien et d\'un crédit adoptent le nouveau design. Touchez un bien ou un crédit pour sa fiche détaillée.'
  ]
};
