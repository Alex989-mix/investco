/* Version de l'appli Patrimeo (anciennement Invest.co).
   C'est le SEUL endroit à modifier à chaque nouvelle version : le service worker (sw.js)
   et l'appli (index.html) lisent tous les deux ce fichier. Changer APP_VERSION suffit
   pour que chaque appareil détecte la mise à jour et propose de l'installer.
   Les clés internes « investco… » (données, sauvegardes, Drive, cache) gardent leur nom : les changer ferait perdre les données. */
self.APP_VERSION = '37.0';
self.APP_RELEASE = {
  date: '2026-12-24',
  notes: [
    'Dans le nouveau design, chaque tuile de l\'Accueil a son dessin : votre part du bien immobilier, le remplissage de vos livrets, les 8 ans de l\'assurance-vie, la courbe de la bourse.',
    'Dans la Bourse, une barre montre la part de chaque enveloppe. Votre plus gros placement s\'affiche en grand, et les titres hors PEA tiennent sur une ligne.',
    'Quand une saisie est incomplète, le message indique ce qu\'il faut remplir. Il reste affiché 5 secondes.',
    'Si aucun cours n\'est reçu, la Bourse le signale au lieu d\'afficher la date du jour.',
    'Pour voir le nouveau design, ouvrez Réglages ▸ Nouveau design. Vos données ne changent pas.'
  ]
};
