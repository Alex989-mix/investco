/* Version de l'appli Patrimeo (anciennement Invest.co).
   C'est le SEUL endroit à modifier à chaque nouvelle version : le service worker (sw.js)
   et l'appli (index.html) lisent tous les deux ce fichier. Changer APP_VERSION suffit
   pour que chaque appareil détecte la mise à jour et propose de l'installer.
   Les clés internes « investco… » (données, sauvegardes, Drive, cache) gardent leur nom : les changer ferait perdre les données. */
self.APP_VERSION = '36.0';
self.APP_RELEASE = {
  date: '2026-12-23',
  notes: [
    'Un nouveau design est disponible. Activez-le dans Réglages ▸ Nouveau design. Vos données ne changent pas et vous pouvez revenir à l\'ancien design quand vous voulez.',
    'Dans ce design, l\'Accueil montre votre patrimoine, sa répartition et ce qu\'il y a à faire. Les autres écrans affichent une tuile par compte, titre ou catégorie.',
    'Relevés bancaires en PDF : les montants à virgule sont maintenant bien lus. Avant, 23,40 € pouvait devenir 40 €. Vérifiez les relevés PDF déjà importés.',
    'L\'appli garde aussi une copie de vos données avant l\'import d\'un relevé bancaire.'
  ]
};
