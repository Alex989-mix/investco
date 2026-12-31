/* Patrimeo : banques, assureurs, courtiers et plateformes connus, avec le domaine qui donne leur logo.
   Domaines contrôlés un par un dans l'index de Brandfetch le 31/12/2026. Domaine vide : logo introuvable, les initiales restent.
   Seul le nom de domaine part chez Brandfetch, jamais ce que vous saisissez.
   Une ligne = [nom proposé pendant la saisie, domaine, autres écritures].
   Une écriture qui commence par « = » ne vaut que si elle est seule dans le champ : « CA » oui, « Compte CA » non. */
(function (root) {
  'use strict';
  // Identifiant client Brandfetch de l'appli. Il est public par nature : leur documentation permet de le mettre dans une page web.
  // Celui saisi dans Réglages, s'il y en a un, passe avant.
  const BRANDFETCH_ID = '1idqpYmnKZozV1XVLHW';
  const LIST = [
    // Banques
    ['BoursoBank', 'boursobank.com', 'boursorama', 'bourso'],
    ['Fortuneo', 'fortuneo.fr'],
    ['Hello bank!', 'hellobank.com', 'hello bank', 'hellobank'],
    ['Monabanq', 'monabanq.com'],
    ['BforBank', 'bforbank.com', 'b for bank'],
    ['Crédit Agricole', 'credit-agricole.fr', '=ca', 'cr agricole'],
    ['LCL', 'lcl.fr', 'credit lyonnais', 'le credit lyonnais'],
    ['BNP Paribas', 'group.bnpparibas', 'bnp', 'bnpp'],
    ['Société Générale', 'societegenerale.com', 'sg', 'socgen', 'soc gen', 'ste generale', 'credit du nord'],
    ["Caisse d'Épargne", 'caisse-epargne.fr', '=ce', '=cep', 'caisse epargne', 'caisse dep'],
    ['Banque Populaire', 'banquepopulaire.fr', '=bp', 'banque pop', 'bq populaire'],
    ['BRED', 'bred.fr', 'bred banque populaire'],
    ['CASDEN', 'casden.fr', 'casden banque populaire'],
    ['Crédit Mutuel', 'creditmutuel.com', '=cm'],
    ['Crédit Mutuel Arkéa', 'arkea.com', 'arkea', 'credit mutuel de bretagne', '=cmb'],
    ['CIC', 'cic.fr'],
    ['La Banque Postale', 'labanquepostale.com', 'banque postale', 'lbp', 'la poste'],
    ['Louvre Banque Privée', 'louvrebanqueprivee.fr', 'louvre banque', '=bpe'],
    ['CCF', 'ccf.fr'],
    ['HSBC', 'hsbc.com'],
    ['Crédit Coopératif', 'credit-cooperatif.coop', 'credit coop'],
    ['Banque Palatine', 'palatine.fr', 'palatine'],
    ['Milleis Banque', 'milleis.fr', 'milleis'],
    ['Nickel', 'nickel.eu', 'compte nickel'],
    ['Revolut', 'revolut.com'],
    ['N26', 'n26.com'],
    ['Sumeria', 'sumeria.eu', 'lydia'],
    ['Wise', 'wise.com', 'transferwise'],
    ['Distingo Bank', 'distingobank.fr', 'distingo', 'psa banque'],
    ['Mobilize Financial Services', 'mobilize-fs.com', 'mobilize', 'renault bank'],
    ['Cofidis', 'cofidis.fr'],
    // Courtiers
    ['Trade Republic', 'traderepublic.com', '=tr'],
    ['Bourse Direct', ''],
    ['Saxo Banque', 'home.saxo', 'saxo'],
    ['DEGIRO', 'degiro.com', 'de giro', 'flatexdegiro'],
    ['Interactive Brokers', 'interactivebrokers.com', 'ibkr'],
    ['eToro', 'etoro.com'],
    ['Trading 212', 'trading212.com', 't212'],
    ['XTB', ''],
    ['EasyBourse', ''],
    // Assureurs
    ['AXA', 'axa.fr', 'axa france', 'axa banque'],
    ['Allianz', 'allianz.fr'],
    ['Generali', 'generali.fr'],
    ['CNP Assurances', 'cnp.fr', 'cnp'],
    ['Suravenir', 'suravenir.fr'],
    ['Spirica', 'spirica.fr'],
    ['Swiss Life', 'swisslife.com', 'swisslife'],
    ['MAIF', 'maif.fr'],
    ['Macif', 'macif.fr', 'mutavie'],
    ['MAAF', 'maaf.fr'],
    ['GMF', 'gmf.fr'],
    ['MMA', 'mma.fr'],
    ['Groupama', 'groupama.fr'],
    ['Matmut', 'matmut.fr'],
    ['AG2R La Mondiale', 'ag2rlamondiale.fr', 'ag2r', 'la mondiale'],
    ['Malakoff Humanis', 'malakoffhumanis.com', 'malakoff'],
    ['Abeille Assurances', 'abeille-assurances.fr', 'abeille', 'aviva'],
    ['Apicil', 'apicil.com'],
    ['BNP Paribas Cardif', 'bnpparibascardif.com', 'cardif'],
    ['Crédit Agricole Assurances', 'ca-assurances.com', 'predica'],
    ['Afer', 'afer.fr', 'gie afer'],
    ['MACSF', 'macsf.fr'],
    ['Garance', 'garance-mutuelle.fr'],
    ['Le Conservateur', 'conservateur.fr', 'conservateur'],
    ['Carac', 'carac.fr'],
    ['Natixis', 'natixis.com', 'natixis interepargne'],
    ['Amundi', 'amundi.com', 'amundi ee'],
    // Contrats en ligne
    ['Linxea', 'linxea.com'],
    ['Lucya (assurancevie.com)', 'assurancevie.com', 'lucya', 'assurancevie com'],
    ['Placement-direct.fr', 'placement-direct.fr', 'placement direct'],
    ['Altaprofits', 'altaprofits.com', 'alta profits'],
    ['Meilleurtaux Placement', 'meilleurtaux.com', 'meilleurtaux', 'mes placements'],
    ['Yomoni', 'yomoni.fr'],
    ['Nalo', 'nalo.fr'],
    ['Ramify', 'ramify.fr'],
    ['Goodvest', 'goodvest.fr'],
    // Cryptos et projets
    ['Bitstack', 'bitstack-app.com'],
    ['Kraken', 'kraken.com'],
    ['Coinbase', 'coinbase.com'],
    ['Binance', 'binance.com'],
    ['Bitpanda', 'bitpanda.com'],
    ['Bricks', 'bricks.co'],
    ['La Première Brique', 'lapremierebrique.fr', 'premiere brique', '=lpb'],
    ['ClubFunding', 'clubfunding.eu', 'club funding'],
  ];
  // « Crédit-Agricole », « CREDIT AGRICOLE » et « crédit agricole » deviennent la même écriture
  const norm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const KEYS = [];
  LIST.forEach(([name, domain, ...alias]) => [name, ...alias].forEach((a) => { const alone = a[0] === '=', k = norm(a); KEYS.push({ k, c: k.replace(/ /g, ''), alone, e: { name, domain } }); }));
  // Établissement reconnu dans un texte : le premier cité, et à égalité le nom le plus long (« BNP Paribas Cardif » avant « BNP Paribas »)
  const findEstablishment = (text) => {
    const n = norm(text); if (!n) return null; const t = ' ' + n + ' ', c = n.replace(/ /g, ''); let best = null;
    KEYS.forEach((x) => { let at = -1; if (x.alone) at = n === x.k ? 0 : -1; else { at = t.indexOf(' ' + x.k + ' '); if (at < 0 && x.c.length >= 6 && c.indexOf(x.c) === 0) at = 0; }
      if (at >= 0 && (!best || at < best.at || (at === best.at && x.k.length > best.k.length))) best = { at, k: x.k, e: x.e }; });
    return best ? best.e : null;
  };
  const api = { BRANDFETCH_ID, establishments: LIST.map(([name, domain]) => ({ name, domain })), normName: norm, findEstablishment };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Estab = api;
})(typeof window !== 'undefined' ? window : globalThis);
