/* Patrimeo — liste de projets de crowdfunding (Bricks, La Première Brique, Homunity…), en CSV, Excel ou PDF.
   Aucun format officiel n'est publié : les colonnes sont reconnues par leur titre et restent modifiables à l'écran.
   Un projet sans date, taux ou durée n'est jamais complété au hasard : « miss » dit ce qui manque. Testé dans tests/crowdimp.test.js. */
(function (root) {
  'use strict';
  const C = root.CsvImp || (typeof require !== 'undefined' ? require('./csvimport.js') : null);
  const strip = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ').trim();
  const PL = [['Bricks', /\bbricks\b/], ['La Première Brique', /premiere brique/], ['Homunity', /homunity/], ['Raizers', /raizers/], ['Anaxago', /anaxago/], ['Fundimmo', /fundimmo/], ['ClubFunding', /club ?funding/], ['Wiseed', /wiseed/], ['Lendosphere', /lendosphere/], ['Enerfip', /enerfip/], ['Lendopolis', /lendopolis/], ['October', /\boctober\b/], ['Mintos', /mintos/], ['Tantiem', /tantiem/], ['Baltis', /baltis/]];
  const RX = { name: [/^(nom|intitule|titre|libelle) (du |de l'?|de la )?(projet|operation|emprunt)/, /^(projet|project)( name)?$/, /(projet|project|loan|emprunteur)(?!.*(date|taux|montant|statut|duree|type))/, /^(nom|name|intitule|titre)$/],
    amt: [/montant (investi|souscrit|place|prete)/, /(investi|souscrit|prete)(e|s)?( \(?(eur|€)\)?)?$/, /(invested|investment) amount|amount invested|^(investissement|souscription|investment)( \(?(eur|€)\)?)?$/, /^(montant|amount|capital|mise)(?!.*(rest|recu|rembours|interet|outstanding))/],
    rate: [/^taux (d'interet |de rendement |annuel|nominal|brut)?/, /(rendement|interest rate|\brate\b|\btri\b|taux)/],
    sub: [/date (de |d')?(la )?(souscription|investissement|placement|achat|signature)/, /^(souscrit|investi|prete) le/, /(investment|subscription|purchase) date/, /date (de )?(debut|depart|demarrage|lancement)|start date/, /^date$/],
    dur: [/^duree/, /(duration|^term\b|maturite \(mois|nombre de mois)/], end: [/(date (d'|de )?(echeance|fin|remboursement)|echeance|maturity|end date|fin prevue|remboursement prevu)/],
    st: [/^(statut|etat|status)/], plat: [/^(plateforme|platform)/] };
  function table(text) { const delim = C.detectDelim(text), rows = C.parseCSV(text, delim); let best = null;
    rows.slice(0, 30).forEach((r, h) => { if (r.length < 3) return; const hs = r.map(strip), map = {}, used = new Set(); Object.keys(RX).forEach((k) => { map[k] = -1; for (const x of RX[k]) { const j = hs.findIndex((c, i) => !used.has(i) && c.length < 60 && x.test(c)); if (j >= 0) { map[k] = j; used.add(j); break; } } });
      const n = Object.values(map).filter((j) => j >= 0).length; if (!best || n > best.n) best = { n, h, hs, map }; });
    return best ? Object.assign(best, { delim, rows }) : null; }
  function looks(text) { const t = table(text); return !!t && t.map.name >= 0 && t.map.amt >= 0 && t.map.rate >= 0 && t.hs.some((c) => /(projet|project|loan|emprunt)/.test(c)) && !t.hs.some((c) => /\bisin\b/.test(c)); }
  const status = (v) => { const s = strip(v); return /annul|cancel|refus/.test(s) ? null : /defaut|default|contentieux|liquidation|perte/.test(s) ? 'Défaut' : /retard|late|delay|prolong/.test(s) ? 'Retard' : /(en cours|non|attente|partiel).*rembours/.test(s) ? 'En cours' : /rembours|repaid|termine|clos|finished|solde/.test(s) ? 'Remboursé' : 'En cours'; };
  const months = (a, b) => { const x = a.split('-').map(Number), y = b.split('-').map(Number); return (y[0] - x[0]) * 12 + y[1] - x[1] + (y[2] - x[2] >= 15 ? 1 : x[2] - y[2] > 15 ? -1 : 0); };
  function read(text, opts) {
    const t = table(text); if (!t) return { rows: [], skipped: 0, columns: [], map: {}, plat: '' };
    const map = Object.assign({}, t.map, (opts || {}).map), data = t.rows.slice(t.h + 1).filter((r) => r.length > 2), at = (r, k) => (map[k] >= 0 ? String(r[map[k]] == null ? '' : r[map[k]]).trim() : ''), vals = (k) => data.map((r) => at(r, k)), head = (k) => (map[k] >= 0 ? t.hs[map[k]] : '');
    const clean = (v) => v.replace(/%.*$/, '').trim(), dA = C.decimalOf(vals('amt')), dR = C.decimalOf(vals('rate').map(clean)), oS = C.dateOrder(vals('sub')), oE = C.dateOrder(vals('end'));
    const rates = vals('rate').filter((v) => /\d/.test(v)), frac = rates.length > 0 && !rates.some((v) => /%/.test(v)) && !/%/.test(head('rate')) && rates.every((v) => { const n = C.parseAmount(v, dR); return n != null && n <= 0.3; });
    const out = []; let skipped = 0;
    data.forEach((r, src) => { const name = at(r, 'name'), amt = C.parseAmount(at(r, 'amt'), dA), st = map.st >= 0 ? status(at(r, 'st')) : 'En cours'; if (!name || /^(total|sous-total)/.test(strip(name)) || !(amt > 0) || !st) { if (name || amt) skipped++; return; }
      const sub = C.parseDate(at(r, 'sub'), oS), end = C.parseDate(at(r, 'end'), oE), rv = C.parseAmount(clean(at(r, 'rate')), dR), D = at(r, 'dur'), dn = (strip(D).match(/\d+(?:[.,]\d+)?/) || [''])[0].replace(',', '.'); let dur = null;
      if (dn) dur = Math.round(+dn * (/\ban(s|nees?)?\b|year/.test(strip(D)) || (!/mois|month/.test(strip(D)) && /\ban(s|nees?)?\b|year/.test(head('dur'))) ? 12 : 1)); else if (sub && end && end > sub) dur = months(sub, end);
      const rate = rv == null ? null : Math.round((frac ? rv : rv / 100) * 1e6) / 1e6, o = { src, name, plat: at(r, 'plat'), amt: Math.round(amt * 100) / 100, rate: rate >= 0 && rate <= 0.3 ? rate : null, sub, dur: dur > 0 && dur < 400 ? dur : null, st };
      o.miss = [!o.sub && 'la date de souscription', o.rate == null && 'le taux', !o.dur && 'la durée'].filter(Boolean); out.push(o); });
    const all = strip(text); return { rows: out, skipped, columns: t.rows[t.h], map, plat: (PL.find((p) => p[1].test(all)) || [''])[0] };
  }
  const api = { looks, read };
  root.CrowdImp = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
