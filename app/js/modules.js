/* Invest.co — registre des modules (v24), sans interface, testé dans tests/modules.test.js.
   Un module apporte des onglets, des entrées dans « Ajouter » et des données ; le socle (accueil,
   patrimoine net, compte courant, objectifs, sauvegardes, verrouillage) est toujours présent.
   Règles :
   - désactiver un module MASQUE ses écrans, il ne supprime jamais ses données ;
   - le patrimoine net et le récap fiscal se calculent toujours sur TOUTES les données ;
   - un identifiant de module est stable : on ne le renomme jamais (il est enregistré dans les réglages). */
(function (root) {
  'use strict';
  // nav : entrée de la barre du bas (null = pas d'onglet propre) ; place : sous-onglet de Placements ;
  // add : entrées de « Ajouter » (fn = fonction de l'appli ouverte au toucher) ; data : clés de DB qui lui appartiennent
  const MODULES = [
    { id: 'savings', label: 'Épargne réglementée', desc: 'Livrets A, LDDS, LEP, PEL, assurance-vie', icon: 'bank', tier: 'base', requires: [],
      place: { tab: 'epargne', label: 'Épargne', order: 20 }, add: [], data: ['savings'] },
    { id: 'stocks', label: 'Bourse', desc: 'PEA, compte-titres, ETF, actions, dividendes', icon: 'chart', tier: 'base', requires: [],
      place: { tab: 'bourse', label: 'Bourse', order: 10 },
      add: [{ id: 'mov', label: 'Opération', sub: 'achat, vente, dépôt, retrait, transfert', icon: 'chart', fn: 'editMov', order: 10 }], data: ['pea'],
      has: (db) => (db.assets || []).some((a) => !isCryptoAsset(a)) },
    // v27 : la Crypto partage l'onglet de la Bourse (« Bourse » si les deux sont actifs, « Crypto » si elle est seule)
    { id: 'crypto', label: 'Crypto', desc: 'Cours en direct, plus-values (formulaire 2086)', icon: 'bolt', tier: 'plus', requires: [],
      place: { tab: 'bourse', label: 'Crypto', order: 10, shared: true },
      add: [{ id: 'mov', label: 'Opération', sub: 'achat, vente, dépôt, retrait, transfert', icon: 'chart', fn: 'editMov', order: 10 }], data: [],
      has: (db) => (db.assets || []).some(isCryptoAsset) },
    // v28 : contrats d'assurance-vie multisupports (fonds en euros, unités de compte, arbitrages, frais)
    { id: 'life', label: 'Assurance-vie', desc: 'Fonds en euros et unités de compte, arbitrages, 8 ans', icon: 'shield', tier: 'plus', requires: [],
      place: { tab: 'life', label: 'Assurance-vie', order: 25 },
      add: [{ id: 'life', label: 'Contrat d\'assurance-vie', sub: 'fonds en euros, unités de compte', icon: 'shield', fn: 'editLife', order: 25 }], data: [],
      has: (db) => (db.savings || []).some((s) => s && s.type === 'Assurance-vie') },
    // v29 : plans d'épargne retraite (mêmes supports que l'assurance-vie ; versements déductibles, plafond, sortie en capital)
    { id: 'per', label: 'PER', desc: 'Épargne retraite : économie d\'impôt, plafond, sortie en capital', icon: 'sun', tier: 'plus', requires: [],
      place: { tab: 'per', label: 'PER', order: 27 },
      add: [{ id: 'per', label: 'Plan d\'épargne retraite (PER)', sub: 'versements déductibles, plafond', icon: 'sun', fn: 'editPer', order: 27 }], data: [],
      has: (db) => (db.savings || []).some((s) => s && s.type === 'PER') },
    { id: 'realty', label: 'Immobilier et crédits', desc: 'Résidence, locatif nu ou LMNP, emprunts', icon: 'home', tier: 'plus', requires: [],
      place: { tab: 'immo', label: 'Immobilier', order: 30 },
      add: [{ id: 'property', label: 'Bien immobilier', icon: 'home', fn: 'editProperty', order: 30 }, { id: 'loan', label: 'Crédit', icon: 'bank', fn: 'editLoan', order: 40 }],
      data: ['properties', 'loans'] },
    { id: 'crowd', label: 'Crowdfunding', desc: 'Bricks et plateformes de prêt, échéancier', icon: 'build', tier: 'plus', requires: ['savings'],
      place: { tab: 'crowd', label: 'Crowdfunding', order: 40 },
      add: [{ id: 'crowd', label: 'Projet Bricks / crowdfunding', icon: 'build', fn: 'editCrowd', order: 20 }], data: ['crowd'] },
    { id: 'budget', label: 'Budget', desc: 'Catégories, prévu et réel, dépenses récurrentes', icon: 'wallet', tier: 'base', requires: [],
      nav: { v: 'budget', label: 'Budget', order: 30 },
      add: [{ id: 'expense', label: 'Dépense du compte courant', icon: 'receipt', fn: 'editExpense', order: 50 }, { id: 'recurring', label: 'Dépense récurrente', icon: 'repeat', fn: 'editRecurring', order: 70 }],
      data: ['expenses', 'recurring'] },
    { id: 'resale', label: 'Achat-revente', desc: 'Marge, micro-BIC, seuils DAC7', icon: 'bag', tier: 'plus', requires: [],
      nav: { v: 'revente', label: 'Revente', order: 40 },
      add: [{ id: 'resale', label: 'Article d\'achat-revente', icon: 'bag', fn: 'editResale', order: 60 }], data: ['resale'] },
    { id: 'analyse', label: 'Analyse et fiscalité', desc: 'Évolution, répartition, performance, récap fiscal', icon: 'pie', tier: 'plus', requires: [],
      add: [], data: [] },
    { id: 'import', label: 'Import de relevés', desc: 'CSV ou PDF de banque, de livret, de plateforme crypto', icon: 'upload', tier: 'base', requires: [],
      add: [{ id: 'import', label: 'Importer un relevé', sub: 'CSV ou PDF', icon: 'upload', fn: 'openImport', order: 80 }], data: [] },
  ];
  // Une crypto hors PEA (les ETP crypto logés dans un PEA restent de la Bourse)
  const isCryptoAsset = (a) => !!a && a.type === 'Crypto' && a.env !== 'PEA';
  const byId = (id) => MODULES.find((m) => m.id === id) || null;
  const ids = () => MODULES.map((m) => m.id);

  // Contrôle du registre : identifiants uniques, dépendances connues et sans cycle, onglets uniques
  function validate(list = MODULES) {
    const errors = [], seen = new Set(), tabs = new Set(), known = new Set(list.map((m) => m.id));
    list.forEach((m) => {
      if (!/^[a-z]+$/.test(m.id)) errors.push('identifiant invalide : ' + m.id);
      if (seen.has(m.id)) errors.push('identifiant en double : ' + m.id); seen.add(m.id);
      (m.requires || []).forEach((r) => { if (!known.has(r)) errors.push(m.id + ' dépend d\'un module inconnu : ' + r); });
      const t = m.place && !m.place.shared && m.place.tab; if (t) { if (tabs.has(t)) errors.push('onglet en double : ' + t); tabs.add(t); }
    });
    const visit = (id, path) => { if (path.includes(id)) { errors.push('dépendance circulaire : ' + path.concat(id).join(' → ')); return; }
      const m = list.find((x) => x.id === id); (m && m.requires || []).forEach((r) => visit(r, path.concat(id))); };
    list.forEach((m) => visit(m.id, []));
    return errors;
  }
  // Un module est-il utilisé ? (au moins une ligne dans l'une de ses données)
  function hasData(db, id) { const m = byId(id); if (!m || !db) return false;
    return (m.has ? m.has(db) : false) || m.data.some((k) => k === 'pea' ? !!(db.pea && db.pea.open) : Array.isArray(db[k]) && db[k].length > 0); }
  // Réglages par défaut : tous les modules d'aujourd'hui sont actifs (rien ne change pour un utilisateur existant)
  function defaults() { const o = {}; MODULES.forEach((m, i) => { o[m.id] = { on: true, order: m.place ? m.place.order : (i + 1) * 10 }; }); return o; }
  // Réglages complétés : un module apparu dans une version récente reçoit sa valeur par défaut, sans toucher aux choix existants
  function normalize(settings) {
    const cur = (settings && typeof settings === 'object') ? settings : {}, d = defaults(), out = {};
    Object.keys(cur).forEach((k) => { out[k] = Object.assign({}, cur[k]); }); // un module inconnu est conservé tel quel (version plus récente)
    Object.keys(d).forEach((k) => { if (!out[k] || typeof out[k].on !== 'boolean') out[k] = Object.assign({}, d[k], out[k] && typeof out[k].order === 'number' ? { order: out[k].order } : {}); });
    return out;
  }
  // Actif = coché ET ses dépendances actives
  function isOn(settings, id, _path = []) {
    const m = byId(id); if (!m) return false; const s = normalize(settings)[id];
    if (!s.on) return false; if (_path.includes(id)) return false;
    return (m.requires || []).every((r) => isOn(settings, r, _path.concat(id)));
  }
  const active = (settings) => MODULES.filter((m) => isOn(settings, m.id));
  // Activer un module active aussi ses dépendances ; désactiver un module désactive ceux qui en dépendent
  function setOn(settings, id, on) {
    const s = normalize(settings); if (!byId(id)) return s;
    const turnOn = (x) => { s[x].on = true; (byId(x).requires || []).forEach(turnOn); };
    const turnOff = (x) => { s[x].on = false; MODULES.filter((m) => (m.requires || []).includes(x)).forEach((m) => { if (s[m.id].on) turnOff(m.id); }); };
    if (on) turnOn(id); else turnOff(id);
    return s;
  }
  // Ce que l'interface affiche, construit depuis les modules actifs
  // Un onglet partagé (Bourse + Crypto) n'apparaît qu'une fois : libellé et ordre du module principal s'il est actif
  function placeTabs(settings) { const s = normalize(settings), out = [];
    active(settings).filter((m) => m.place).forEach((m) => { const t = { tab: m.place.tab, label: m.place.label, module: m.id, order: s[m.id].order };
      const k = out.findIndex((x) => x.tab === t.tab);
      if (k < 0) out.push(t); else if (!m.place.shared) out[k] = Object.assign(t, { shared: out[k].module }); else out[k].shared = m.id; });
    return out.sort((a, b) => a.order - b.order || a.label.localeCompare(b.label)); }
  function addEntries(settings) { const seen = new Set();
    return active(settings).flatMap((m) => m.add.map((a) => Object.assign({ module: m.id }, a))).filter((a) => !seen.has(a.id) && seen.add(a.id)).sort((a, b) => a.order - b.order); }
  // Barre du bas : Accueil, Placements (si au moins un sous-onglet), modules à onglet propre, Ajouter
  function navEntries(settings) {
    const out = [{ v: 'dash', label: 'Accueil' }];
    if (placeTabs(settings).length) out.push({ v: 'placements', label: 'Placements' });
    active(settings).filter((m) => m.nav).sort((a, b) => a.nav.order - b.nav.order).forEach((m) => out.push({ v: m.nav.v, label: m.nav.label, module: m.id }));
    out.push({ v: 'add', label: 'Ajouter' });
    return out;
  }
  const api = { MODULES, isCryptoAsset, byId, ids, validate, hasData, defaults, normalize, isOn, active, setOn, placeTabs, addEntries, navEntries };
  root.Mods = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
