/* Version de l'appli Patrimeo (anciennement Invest.co).
   C'est le SEUL endroit à modifier à chaque nouvelle version : le service worker (sw.js)
   et l'appli (index.html) lisent tous les deux ce fichier. Changer APP_VERSION suffit
   pour que chaque appareil détecte la mise à jour et propose de l'installer.
   Les clés internes « investco… » (données, sauvegardes, Drive, cache) gardent leur nom : les changer ferait perdre les données. */
self.APP_VERSION = '35.0';
self.APP_RELEASE = {
  date: '2026-12-21',
  notes: [
    'Nouvel Accueil en tuiles : votre patrimoine et sa courbe en tête, puis la répartition, le disponible, les revenus passifs, la bourse du jour, l\'épargne du mois, « À faire », la projection, la transmission et l\'analyse.',
    '« À faire » regroupe les alertes, le rappel de sauvegarde et vos objectifs.',
    'Le relevé fiscal et le dossier de transmission adoptent le style de l\'appli : sommaire sur le côté, cases à remplir, marche à suivre, détail par compte.'
  ]
};
