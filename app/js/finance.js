/* Patrimeo — calculs financiers purs (sans interface), testés dans tests/finance.test.js.
   Règles du projet :
   - les montants sont stockés en centimes entiers (voir toCents / fromCents et MONEY_FIELDS) ;
   - les taux et plafonds réglementaires ne sont jamais codés en dur dans l'appli : ils viennent de
     PARAM_DEFAULTS (date de validité « from »), complétés par les valeurs ajoutées par l'utilisateur ;
   - l'historique est conservé : une nouvelle valeur s'ajoute avec sa date, elle n'écrase pas l'ancienne. */
(function (root) {
  'use strict';

  // ---------- Arrondis et centimes ----------
  const round2 = (v) => Math.round(Number(((+v || 0) * 100).toPrecision(12))) / 100;
  // toPrecision(12) neutralise les erreurs binaires (1,005 × 100 = 100,4999… → 101 centimes)
  const toCents = (eur) => (eur == null || eur === '' || !isFinite(+eur)) ? eur : Math.round(Number((+eur * 100).toPrecision(12)));
  // Prix unitaires (cours, prix d'une part) : centimes avec 6 décimales — un XRP à 1,1354 € ou un jeton à 0,0712 € ne doit pas être arrondi au centime
  const toUnitCents = (eur) => (eur == null || eur === '' || !isFinite(+eur)) ? eur : Math.round(Number((+eur * 1e8).toPrecision(15))) / 1e6;
  const UNIT_FIELDS = { movements: ['pu'], assets: ['price'], histPx: ['px'], dayPx: ['px'] };
  const fromCents = (c) => (c == null || c === '' || !isFinite(+c)) ? c : (+c) / 100;

  // Champs monétaires de chaque collection : convertis en centimes au stockage (localStorage, export, Drive)
  const MONEY_FIELDS = {
    movements: ['pu', 'm', 'f', 'vg', 'gp'], // gp (v28.1) : part de gains d'un rachat indiquée par l'assureur
    assets: ['price'],
    savings: ['cap', 'ceil'],
    crowd: ['amt'],
    expenses: ['amt'],
    recurring: ['amt'],
    resale: ['buy', 'fees', 'sell', 'sellFees', 'shipFees'],
    loans: ['capital', 'insurance'],
    properties: ['price', 'rent', 'charges', 'notary', 'works', 'copro', 'taxFonciere', 'pno', 'maintenance'],
    goals: ['target'],
    refPrices: ['px'],
    // v34 : courbe du patrimoine (une photo par jour, détail par classe) et cours de fin de mois servant à la reconstituer
    history: ['net', 'bo', 'cr', 'ep', 'av', 'pe', 'cf', 'im', 'dt'],
    histPx: ['px'],
    intraday: ['net', 'bo', 'cr', 'ep', 'av', 'pe', 'cf', 'im', 'dt'], // v38 : relevés horodatés des 7 derniers jours
    dayPx: ['px'], // cours du jour de chaque ligne (nouveau design)
  };
  // Champs monétaires dans des sous-listes : properties[].values[].v
  const NESTED_MONEY = { properties: { values: ['v'] }, crowd: { reps: ['m'], recv: ['m'] } };
  // v28 : supports d'un contrat d'assurance-vie : savings[].life.funds[].px (cours de l'UC) et .vals[].v (valeurs relevées)
  const LIFE_MONEY = { fund: ['px'], vals: ['v'] };
  const SETTINGS_MONEY = ['goal'];
  const SETTINGS_MONEY_MAPS = ['snapshots', 'catBudgets', 'snapFin', 'refManual', 'perPlafond']; // v29 : plafond PER de chaque année (avis d'impôt)

  function mapMoney(db, fn) {
    const out = JSON.parse(JSON.stringify(db));
    for (const [coll, fields] of Object.entries(MONEY_FIELDS)) {
      (out[coll] || []).forEach((row) => {
        fields.forEach((f) => { if (f in row) row[f] = (fn === toCents && (UNIT_FIELDS[coll] || []).includes(f) ? toUnitCents : fn)(row[f]); });
        const nested = NESTED_MONEY[coll];
        if (nested) for (const [sub, sf] of Object.entries(nested)) (row[sub] || []).forEach((x) => sf.forEach((f) => { if (f in x) x[f] = fn(x[f]); }));
        if (coll === 'savings' && row.life && Array.isArray(row.life.funds)) row.life.funds.forEach((f) => {
          LIFE_MONEY.fund.forEach((k) => { if (k in f) f[k] = fn(f[k]); });
          (f.vals || []).forEach((x) => LIFE_MONEY.vals.forEach((k) => { if (k in x) x[k] = fn(x[k]); }));
        });
      });
    }
    const s = out.settings || {};
    SETTINGS_MONEY.forEach((f) => { if (f in s) s[f] = fn(s[f]); });
    SETTINGS_MONEY_MAPS.forEach((m) => { if (s[m]) for (const k of Object.keys(s[m])) s[m][k] = fn(s[m][k]); });
    (out.params || []).forEach((p) => { if (p.unit === '€') p.value = fn(p.value); });
    return out;
  }
  // Données en mémoire (euros) → données stockées (centimes entiers)
  const serialize = (db) => { const o = mapMoney(db, toCents); o.meta = Object.assign({}, o.meta, { money: 'cents' }); return o; };
  // Données stockées → mémoire. Les anciennes sauvegardes (avant v17, en euros) sont reconnues.
  const deserialize = (raw) => {
    if (!(raw && raw.meta && raw.meta.money === 'cents')) return raw;
    const o = mapMoney(raw, fromCents); delete o.meta.money; return o; // en mémoire : euros, sans le marqueur
  };

  // ---------- Paramètres réglementaires datés ----------
  // unit : '%' (fraction : 0.017 = 1,7 %), '€' ou '' (nombre). src : d'où vient la valeur.
  const P = (key, from, value, unit, label, src) => ({ key, from, value, unit, label, src: src || '' });
  const SRC_LIVRETS = 'Taux réglementés publiés au Journal officiel (Banque de France)';
  const SRC_PER = 'CGI art. 163 quatervicies ; loi de finances pour 2026 (report des plafonds non utilisés porté à 5 ans)';
  const SRC_PS = 'LFSS 2026 : CSG portée à 10,6 % sur les revenus du capital (PS 18,6 %, PFU 31,4 %)';
  const PARAM_DEFAULTS = [
    // Taux des livrets (en vigueur à partir de la date)
    P('rate.Livret A', '2023-02-01', 0.03, '%', 'Taux Livret A', SRC_LIVRETS),
    P('rate.Livret A', '2025-02-01', 0.024, '%', 'Taux Livret A', SRC_LIVRETS),
    P('rate.Livret A', '2025-08-01', 0.017, '%', 'Taux Livret A', SRC_LIVRETS),
    P('rate.Livret A', '2026-02-01', 0.015, '%', 'Taux Livret A', SRC_LIVRETS),
    P('rate.Livret A', '2026-08-01', 0.017, '%', 'Taux Livret A', SRC_LIVRETS),
    P('rate.LDDS', '2023-02-01', 0.03, '%', 'Taux LDDS', SRC_LIVRETS),
    P('rate.LDDS', '2025-02-01', 0.024, '%', 'Taux LDDS', SRC_LIVRETS),
    P('rate.LDDS', '2025-08-01', 0.017, '%', 'Taux LDDS', SRC_LIVRETS),
    P('rate.LDDS', '2026-02-01', 0.015, '%', 'Taux LDDS', SRC_LIVRETS),
    P('rate.LDDS', '2026-08-01', 0.017, '%', 'Taux LDDS', SRC_LIVRETS),
    P('rate.LEP', '2025-08-01', 0.027, '%', 'Taux LEP', SRC_LIVRETS),
    P('rate.LEP', '2026-02-01', 0.025, '%', 'Taux LEP', SRC_LIVRETS),
    P('rate.CEL', '2025-08-01', 0.0125, '%', 'Taux CEL', SRC_LIVRETS),
    P('rate.CEL', '2026-02-01', 0.010, '%', 'Taux CEL', SRC_LIVRETS),
    P('rate.CEL', '2026-08-01', 0.0125, '%', 'Taux CEL', SRC_LIVRETS),
    P('rate.Livret Jeune', '2025-08-01', 0.017, '%', 'Taux plancher Livret Jeune', SRC_LIVRETS),
    P('rate.Livret Jeune', '2026-02-01', 0.015, '%', 'Taux plancher Livret Jeune', SRC_LIVRETS),
    P('rate.Livret Jeune', '2026-08-01', 0.017, '%', 'Taux plancher Livret Jeune', SRC_LIVRETS),
    // PEL : taux fixé à l'ouverture (la date d'ouverture du plan sert de date de lecture)
    P('rate.PEL', '2016-08-01', 0.01, '%', 'Taux PEL (à l\'ouverture)', SRC_LIVRETS),
    P('rate.PEL', '2023-01-01', 0.02, '%', 'Taux PEL (à l\'ouverture)', SRC_LIVRETS),
    P('rate.PEL', '2024-01-01', 0.0225, '%', 'Taux PEL (à l\'ouverture)', SRC_LIVRETS),
    P('rate.PEL', '2025-01-01', 0.0175, '%', 'Taux PEL (à l\'ouverture)', SRC_LIVRETS),
    P('rate.PEL', '2026-01-01', 0.02, '%', 'Taux PEL (à l\'ouverture)', SRC_LIVRETS),
    // Plafonds de versement (les intérêts capitalisés peuvent les dépasser)
    P('ceil.Livret A', '2013-01-01', 22950, '€', 'Plafond Livret A', 'Code monétaire et financier'),
    P('ceil.LDDS', '2012-10-01', 12000, '€', 'Plafond LDDS', 'Code monétaire et financier'),
    P('ceil.LEP', '2023-01-01', 10000, '€', 'Plafond LEP', 'Code monétaire et financier'),
    P('ceil.Livret Jeune', '2013-01-01', 1600, '€', 'Plafond Livret Jeune', 'Code monétaire et financier'),
    P('ceil.CEL', '2013-01-01', 15300, '€', 'Plafond CEL', 'Code monétaire et financier'),
    P('ceil.PEL', '2013-01-01', 61200, '€', 'Plafond PEL', 'Code monétaire et financier'),
    P('ceil.PEA', '2014-01-01', 150000, '€', 'Plafond de versements PEA', 'Code monétaire et financier'),
    // Fiscalité des revenus du capital
    P('tax.ir.pfu', '2018-01-01', 0.128, '%', 'Part impôt du PFU', 'CGI art. 200 A'),
    P('tax.ps', '2018-01-01', 0.172, '%', 'Prélèvements sociaux (cas général)', 'CSS'),
    P('tax.ps', '2026-01-01', 0.186, '%', 'Prélèvements sociaux (cas général)', SRC_PS),
    P('tax.ps.reduit', '2018-01-01', 0.172, '%', 'Prélèvements sociaux (assurance-vie, PEL, immobilier)', SRC_PS),
    P('tax.av.abattement', '2018-01-01', 4600, '€', 'Abattement assurance-vie > 8 ans (personne seule)', 'CGI art. 125-0 A'),
    P('tax.av.ir8', '2018-01-01', 0.075, '%', 'Taux d\'impôt assurance-vie > 8 ans (≤ 150 000 €)', 'CGI art. 125-0 A'),
    P('tax.av.abattement.couple', '2018-01-01', 9200, '€', 'Abattement assurance-vie > 8 ans (couple soumis à imposition commune)', 'CGI art. 125-0 A'),
    P('tax.av.seuil', '2018-01-01', 150000, '€', 'Assurance-vie : versements au-delà desquels le taux de 12,8 % s\'applique après 8 ans (tous contrats)', 'CGI art. 125-0 A'),
    // Achat-revente
    // v29 : PER (plan d'épargne retraite) : plafond de déduction des versements (art. 163 quatervicies du CGI).
    // Versements de l'année N : 10 % des revenus d'activité de N−1, entre 10 % du PASS de N−1 et 10 % de 8 PASS de N−1.
    P('per.plafond.taux', '2019-10-01', 0.10, '%', 'PER : plafond de déduction, part des revenus d\'activité de l\'année précédente', SRC_PER),
    P('per.plafond.min', '2025-01-01', 4637, '€', 'PER : plafond de déduction minimal (10 % du PASS 2024)', SRC_PER),
    P('per.plafond.max', '2025-01-01', 37094, '€', 'PER : plafond de déduction maximal (10 % de 8 PASS 2024)', SRC_PER),
    P('per.plafond.min', '2026-01-01', 4710, '€', 'PER : plafond de déduction minimal (10 % du PASS 2025)', SRC_PER),
    P('per.plafond.max', '2026-01-01', 37680, '€', 'PER : plafond de déduction maximal (10 % de 8 PASS 2025)', SRC_PER),
    P('per.plafond.min', '2027-01-01', 4806, '€', 'PER : plafond de déduction minimal (10 % du PASS 2026, 48 060 €)', SRC_PER),
    P('per.plafond.max', '2027-01-01', 38448, '€', 'PER : plafond de déduction maximal (10 % de 8 PASS 2026)', SRC_PER),
    P('revente.microbic.abattement', '2018-01-01', 0.71, '%', 'Abattement micro-BIC (vente de marchandises)', 'CGI art. 50-0'),
    P('revente.dac7.ventes', '2023-01-01', 30, '', 'Seuil DAC7 : nombre de ventes par plateforme et par an', 'Directive (UE) 2021/514 (DAC7)'),
    P('revente.dac7.montant', '2023-01-01', 2000, '€', 'Seuil DAC7 : montant des ventes par plateforme et par an', 'Directive (UE) 2021/514 (DAC7)'),
    P('crypto.seuil.cessions', '2019-01-01', 305, '€', 'Crypto : exonération si le total des cessions de l\'année ne dépasse pas ce montant', 'Article 150 VH bis du CGI'),
    // v34 : hypothèses de la projection (pas des taux réglementaires : des choix modifiables)
    P('proj.rate.prudent', '2026-01-01', 0.02, '%', 'Projection : rendement annuel du scénario prudent', 'Hypothèse Patrimeo, modifiable'),
    P('proj.rate.central', '2026-01-01', 0.04, '%', 'Projection : rendement annuel du scénario central', 'Hypothèse Patrimeo, modifiable'),
    P('proj.rate.dynamique', '2026-01-01', 0.06, '%', 'Projection : rendement annuel du scénario dynamique', 'Hypothèse Patrimeo, modifiable'),
    P('proj.inflation', '2026-01-01', 0.02, '%', 'Projection : inflation annuelle (montants en euros d\'aujourd\'hui)', 'Cible de la BCE, hypothèse modifiable'),
  ];

  // Valeur d'un paramètre à une date (AAAA-MM-JJ) : la plus récente dont « from » ≤ date.
  // Les valeurs de l'utilisateur (userParams) l'emportent à date égale.
  function getParam(key, date, userParams, fallback) {
    const d = date || '9999-12-31';
    let best = null;
    const consider = (p, isUser) => {
      if (p.key !== key || p.from > d) return;
      if (!best || p.from > best.p.from || (p.from === best.p.from && isUser)) best = { p, isUser };
    };
    PARAM_DEFAULTS.forEach((p) => consider(p, false));
    (userParams || []).forEach((p) => consider(p, true));
    return best ? best.p.value : (fallback === undefined ? null : fallback);
  }
  // Historique complet d'un paramètre (défauts + utilisateur), du plus récent au plus ancien
  function paramHistory(key, userParams) {
    return PARAM_DEFAULTS.filter((p) => p.key === key).map((p) => Object.assign({ user: false }, p))
      .concat((userParams || []).filter((p) => p.key === key).map((p) => Object.assign({ user: true }, p)))
      .sort((a, b) => (a.from < b.from ? 1 : a.from > b.from ? -1 : (a.user ? -1 : 1)));
  }
  const paramKeys = () => [...new Set(PARAM_DEFAULTS.map((p) => p.key))];

  // ---------- Dates (chaînes AAAA-MM-JJ, sans fuseau horaire) ----------
  const parseYmd = (s) => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return { y, m, d }; };
  const fmtYmd = (y, m, d) => y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  const lastDay = (y, m) => new Date(y, m, 0).getDate();
  // Ajoute n mois ; jour ramené au dernier jour du mois si besoin (31/01 + 1 mois = 28/02)
  function addMonthsYmd(s, n) {
    const { y, m, d } = parseYmd(s);
    const t = (y * 12 + (m - 1)) + n, ny = Math.floor(t / 12), nm = (t % 12) + 1;
    return fmtYmd(ny, nm, Math.min(d, lastDay(ny, nm)));
  }
  const monthsDiff = (a, b) => { const A = parseYmd(a), B = parseYmd(b); return (B.y - A.y) * 12 + (B.m - A.m) + (B.d >= A.d ? 0 : -1); };

  // ---------- Crédit immobilier (prêt amortissable à mensualités constantes) ----------
  // Mensualité hors assurance : C × t / (1 − (1 + t)^−n), t = taux annuel / 12
  function loanPayment(capital, annualRate, months) {
    if (!(capital > 0) || !(months > 0)) return 0;
    const t = (annualRate || 0) / 12;
    if (t === 0) return round2(capital / months);
    return round2(capital * t / (1 - Math.pow(1 + t, -months)));
  }
  // Tableau d'amortissement, au centime. Échéance n°k le même jour, k mois après le début.
  // La dernière échéance solde exactement le capital restant (pas de reliquat d'arrondi).
  function amortization(loan) {
    const C = +loan.capital || 0, n = +loan.months || 0, t = (+loan.rate || 0) / 12;
    const pay = loanPayment(C, loan.rate, n), ins = +loan.insurance || 0;
    const rows = []; let crd = C;
    for (let k = 1; k <= n; k++) {
      const interest = round2(crd * t);
      let principal = round2(pay - interest);
      if (k === n || principal > crd) principal = crd;
      crd = round2(crd - principal);
      rows.push({ k, date: addMonthsYmd(loan.start, k), payment: round2(principal + interest), interest, principal, insurance: ins, crd });
    }
    return rows;
  }
  // Capital restant dû à une date (après les échéances passées)
  function loanStatus(loan, date) {
    const rows = amortization(loan), past = rows.filter((r) => r.date <= date);
    const crd = past.length ? past[past.length - 1].crd : (+loan.capital || 0);
    const y = String(date).slice(0, 4);
    const year = rows.filter((r) => r.date.slice(0, 4) === y);
    const totalInterest = round2(rows.reduce((a, r) => a + r.interest, 0));
    return {
      payment: loanPayment(+loan.capital, +loan.rate, +loan.months), monthlyTotal: round2(loanPayment(+loan.capital, +loan.rate, +loan.months) + (+loan.insurance || 0)),
      crd, paidCount: past.length, remainingCount: rows.length - past.length,
      interestYear: round2(year.reduce((a, r) => a + r.interest, 0)), principalYear: round2(year.reduce((a, r) => a + r.principal, 0)),
      totalInterest, totalInsurance: round2((+loan.insurance || 0) * rows.length),
      end: rows.length ? rows[rows.length - 1].date : loan.start, next: rows.find((r) => r.date > date) || null,
    };
  }

  // ---------- Bien immobilier locatif ----------
  // Valeur estimée à une date : dernière estimation datée ≤ date, sinon prix d'achat
  function propertyValue(p, date) {
    const v = (p.values || []).filter((x) => x.d <= date).sort((a, b) => (a.d < b.d ? 1 : -1));
    return v.length ? +v[0].v : (+p.price || 0);
  }
  // Bien immobilier complet. Champs : price (prix d'achat), notary (frais de notaire / d'acquisition), works (travaux),
  // regime ('RP' résidence principale, 'nu', 'LMNP', 'SCI'), rent (loyer mensuel hors charges), vacancy (mois vides par an),
  // charges (autres charges mensuelles), taxFonciere / pno / maintenance (annuels), copro (mensuel), mgmt (gestion, % des loyers).
  function propertyCost(p) { return round2((+p.price || 0) + (+p.notary || 0) + (+p.works || 0)); }
  function propertyStats(p, loanMonthly, value) {
    const cost = propertyCost(p), rp = p.regime === 'RP';
    const vac = Math.min(12, Math.max(0, +p.vacancy || 0));
    const rentGrossY = rp ? 0 : (+p.rent || 0) * 12;                       // loyers théoriques sur 12 mois
    const rentY = rp ? 0 : round2((+p.rent || 0) * (12 - vac));            // loyers encaissés, vacance déduite
    const chargesY = round2((+p.charges || 0) * 12 + (+p.copro || 0) * 12 + (+p.taxFonciere || 0) + (+p.pno || 0) + (+p.maintenance || 0) + rentY * (+p.mgmt || 0));
    const v = value == null ? cost : value;
    return {
      cost, rentY, chargesY,
      grossYield: !rp && cost ? rentGrossY / cost : 0,
      netYield: !rp && cost ? (rentY - chargesY) / cost : 0,
      cashflow: round2((rentY - chargesY) / 12 - (loanMonthly || 0)),
      gain: round2(v - cost), gainPct: cost ? (v - cost) / cost : 0,
    };
  }

  // ---------- Achat-revente ----------
  function resaleItem(r) {
    const cost = round2((+r.buy || 0) + (+r.fees || 0));
    const sold = r.st === 'Vendu' && r.sell != null && r.sell !== '';
    const sellCosts = round2((+r.sellFees || 0) + (+r.shipFees || 0));
    const gross = sold ? round2(+r.sell - cost) : 0;           // marge brute : prix de vente − coût d'achat
    const net = sold ? round2(+r.sell - cost - sellCosts) : 0; // marge nette : − frais de plateforme et d'envoi
    let days = null;
    if (sold && r.buyD && r.sellD) days = Math.round((Date.UTC(...ymdArr(r.sellD)) - Date.UTC(...ymdArr(r.buyD))) / 86400000);
    return { cost, sold, sellCosts, gross, net, roi: cost ? net / cost : 0, days };
  }
  const ymdArr = (s) => { const { y, m, d } = parseYmd(s); return [y, m - 1, d]; };
  // Synthèse annuelle : CA, marges, rotation, stock, seuils DAC7 par plateforme, base imposable selon le régime
  function resaleYear(items, year, opts) {
    const o = opts || {};
    const soldY = items.filter((r) => r.st === 'Vendu' && r.sellD && String(r.sellD).slice(0, 4) === String(year));
    const calc = soldY.map(resaleItem);
    const revenue = round2(soldY.reduce((a, r) => a + (+r.sell || 0), 0));
    const gross = round2(calc.reduce((a, c) => a + c.gross, 0)), net = round2(calc.reduce((a, c) => a + c.net, 0));
    const withDays = calc.filter((c) => c.days != null);
    const avgDays = withDays.length ? Math.round(withDays.reduce((a, c) => a + c.days, 0) / withDays.length) : null;
    const stock = items.filter((r) => r.st === 'En vente');
    const stockValue = round2(stock.reduce((a, r) => a + (+r.buy || 0) + (+r.fees || 0), 0));
    const byPlat = {};
    soldY.forEach((r) => { const k = r.plat || 'Autre'; byPlat[k] = byPlat[k] || { count: 0, amount: 0 }; byPlat[k].count++; byPlat[k].amount = round2(byPlat[k].amount + (+r.sell || 0)); });
    const dac7n = o.dac7Count || 30, dac7m = o.dac7Amount || 2000;
    const dac7 = Object.entries(byPlat).map(([plat, v]) => ({ plat, ...v, reported: v.count >= dac7n || v.amount >= dac7m,
      near: v.count >= dac7n * 0.8 || v.amount >= dac7m * 0.8 }));
    // Régime : « occasionnel » = ventes de biens personnels d'occasion, non imposables (hors objet > 5 000 € et
    // bijoux/objets d'art) ; « microbic » = activité d'achat-revente, imposée sur le CA après abattement.
    const taxable = o.regime === 'microbic' ? round2(revenue * (1 - (o.abattement == null ? 0.71 : o.abattement))) : 0;
    return { count: soldY.length, revenue, gross, net, avgDays, stockCount: stock.length, stockValue, byPlat, dac7, taxable };
  }

  // ---------- Plafonds ----------
  // Niveau d'alerte d'un compte plafonné : 'full' (≥ 100 %), 'near' (≥ 90 %), sinon null
  function ceilingStatus(versed, ceil) {
    if (!(ceil > 0)) return null;
    const ratio = versed / ceil;
    return { ratio, room: round2(Math.max(0, ceil - versed)), level: ratio >= 1 ? 'full' : ratio >= 0.9 ? 'near' : null };
  }
  // Versements cumulés sur un PEA (estimation) : pic du montant net investi (achats − ventes), car une vente
  // ne libère pas de plafond et le réinvestissement du produit d'une vente n'est pas un nouveau versement.
  function peaVersements(ops) {
    let cash = 0, peak = 0;
    ops.slice().sort((a, b) => (a.d < b.d ? -1 : 1)).forEach((m) => {
      const g = (m.q != null && m.pu != null) ? m.q * m.pu : (+m.m || 0);
      if (m.t === 'Achat') cash += g + (+m.f || 0); else if (m.t === 'Vente') cash -= g - (+m.f || 0);
      if (cash > peak) peak = cash;
    });
    return round2(peak);
  }

  // ---------- Objectifs d'épargne ----------
  function goalProgress(goal, current, date) {
    const target = +goal.target || 0, left = round2(Math.max(0, target - current));
    const months = goal.deadline ? Math.max(0, monthsDiff(date, goal.deadline)) : null;
    return { current: round2(current), target, ratio: target ? Math.min(1, current / target) : 0, left, months,
      monthly: months ? round2(left / months) : (months === 0 ? left : null), late: !!(goal.deadline && goal.deadline < date && left > 0) };
  }

  // ---------- Gain depuis l'achat (v38) ----------
  // Crypto : gain = valeur − sommes investies hors frais d'achat. Un bonus gratuit augmente la valeur, jamais l'investi.
  // Autres titres : gain = valeur − prix de revient, frais compris. pct = null sans aucune somme investie.
  function gainOf({ cost, fees, value, crypto }) {
    const base = Math.max(0, round2((+cost || 0) - (crypto ? +fees || 0 : 0))), gain = (+value || 0) - base;
    return { base, gain, pct: base > 0 ? gain / base : null };
  }

  // ---------- Portefeuille de plateforme (v38) ----------
  // Photos prises avant la v38 (sans w) : le portefeuille y est compté dans Épargne. Il passe dans Projets à la lecture ;
  // les photos enregistrées ne sont jamais modifiées et le patrimoine net ne change pas.
  function walletToCrowd(hist, balanceAt) {
    return (hist || []).map((h) => { if (h.w || h.ep == null) return h; const b = round2(Math.min(+h.ep || 0, balanceAt(h.d) || 0)); return b ? Object.assign({}, h, { ep: round2(h.ep - b), cf: round2((+h.cf || 0) + b) }) : h; });
  }

  // ---------- Cash-flow mensuel et taux d'épargne ----------
  // Revenus : argent qui entre sur le compte courant (dépôts ; les transferts entre tes comptes sont exclus).
  // Dépenses : dépenses du mois hors « Investissement » (l'argent investi n'est pas consommé).
  function monthCashflow(movements, expenses, ccName, ym) {
    const income = round2(movements.filter((m) => m.p === ccName && m.t === 'Dépôt' && String(m.d).slice(0, 7) === ym).reduce((a, m) => a + (+m.m || 0), 0));
    const out = expenses.filter((e) => String(e.d).slice(0, 7) === ym);
    const spent = round2(out.filter((e) => e.cat !== 'Investissement').reduce((a, e) => a + (+e.amt || 0), 0));
    const invested = round2(out.filter((e) => e.cat === 'Investissement').reduce((a, e) => a + (+e.amt || 0), 0));
    const saved = round2(income - spent);
    return { ym, income, spent, invested, saved, rate: income > 0 ? saved / income : null };
  }
  function cashflowSeries(movements, expenses, ccName, ym, n) {
    const out = []; for (let k = (n || 12) - 1; k >= 0; k--) out.push(monthCashflow(movements, expenses, ccName, addMonthsYmd(ym + '-01', -k).slice(0, 7)));
    const withIncome = out.filter((x) => x.income > 0);
    const inc = withIncome.reduce((a, x) => a + x.income, 0), sav = withIncome.reduce((a, x) => a + x.saved, 0);
    return { months: out, avgRate: inc > 0 ? sav / inc : null };
  }

  // ---------- Tuiles de l'Accueil (v38) ----------
  // keys : catégories présentes, de la plus grosse à la plus petite ; cfg = {order, hide}, choix de l'utilisateur.
  // Une catégorie absente de l'ordre choisi (nouvelle) se place à la fin, toujours visible. own : un ordre a été choisi.
  function orderTiles(keys, cfg) {
    const arr = (x) => (Array.isArray(x) ? x : []), c = cfg || {}, order = arr(c.order).filter((k, i, L) => keys.includes(k) && L.indexOf(k) === i), hide = arr(c.hide), own = order.length > 0;
    const all = own ? order.concat(keys.filter((k) => !order.includes(k))) : keys.slice();
    return { own, all, shown: all.filter((k) => !hide.includes(k)), hidden: all.filter((k) => hide.includes(k)) };
  }

  // ---------- PEA ----------
  // ISIN : 2 lettres pays + 9 caractères + chiffre de contrôle (algorithme de Luhn sur les chiffres convertis)
  function isinValid(code) {
    const s = String(code || '').toUpperCase().replace(/\s/g, '');
    if (!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(s)) return false;
    const digits = s.split('').map((c) => (/\d/.test(c) ? c : String(c.charCodeAt(0) - 55))).join('');
    let sum = 0, dbl = true;
    for (let i = digits.length - 2; i >= 0; i--) { let d = +digits[i]; if (dbl) { d *= 2; if (d > 9) d -= 9; } sum += d; dbl = !dbl; }
    return (10 - (sum % 10)) % 10 === +digits[digits.length - 1];
  }
  // Statut du PEA : versements réels (ou estimation), plafond, liquidités, ancienneté et repère des 5 ans
  function peaStatus(pea, ops, ceil, date) {
    const vers = (pea && pea.versements) || [];
    const versed = round2(vers.reduce((a, v) => a + (+v.m || 0), 0));
    const real = vers.length > 0;
    const estimate = peaVersements(ops);
    let cash = null;
    if (real) {
      let c = versed;
      ops.forEach((m) => { const g = (m.q != null && m.pu != null) ? m.q * m.pu : (+m.m || 0);
        if (m.t === 'Achat') c -= g + (+m.f || 0); else if (m.t === 'Vente') c += g - (+m.f || 0); else if (m.t === 'Dividende') c += (+m.m || 0); });
      cash = round2(c);
    }
    const base = real ? versed : estimate;
    const open = pea && pea.open;
    const years = open ? monthsDiff(open, date) / 12 : null;
    return { versed: base, real, estimate, cash, ceil, room: round2(Math.max(0, ceil - base)), ratio: ceil ? base / ceil : 0,
      open, years, fiveYears: open ? addMonthsYmd(open, 60) : null, mature: years != null && years >= 5 };
  }

  // ---------- Code de verrouillage (haché, jamais stocké en clair) ----------
  async function hashPin(pin, saltHex, iterations) {
    const subtle = (root.crypto || require('crypto').webcrypto).subtle;
    const enc = new TextEncoder(), salt = Uint8Array.from(saltHex.match(/../g).map((h) => parseInt(h, 16)));
    const key = await subtle.importKey('raw', enc.encode(String(pin)), 'PBKDF2', false, ['deriveBits']);
    const bits = await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iterations || 150000 }, key, 256);
    return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  // ---------- Budget ----------
  const ymShift = (ym, n) => addMonthsYmd(ym + '-01', n).slice(0, 7);
  // Prévu vs réel par catégorie pour le mois « ym » (AAAA-MM), avec le mois précédent et la moyenne des 3 mois précédents
  function budgetVsActual(expenses, budgets, ym) {
    const sumBy = (m) => { const o = {}; expenses.forEach((e) => { if (String(e.d).slice(0, 7) === m) o[e.cat] = round2((o[e.cat] || 0) + (+e.amt || 0)); }); return o; };
    const cur = sumBy(ym), prev = sumBy(ymShift(ym, -1)), p3 = [1, 2, 3].map((k) => sumBy(ymShift(ym, -k)));
    const cats = [...new Set([...Object.keys(budgets || {}).filter((k) => budgets[k] > 0), ...Object.keys(cur)])];
    const rows = cats.map((cat) => {
      const plan = +(budgets || {})[cat] || 0, real = cur[cat] || 0;
      return { cat, plan, real, diff: round2(plan - real), over: plan > 0 && real > plan, prev: prev[cat] || 0,
        avg3: round2(p3.reduce((a, o) => a + (o[cat] || 0), 0) / 3) };
    }).sort((a, b) => b.real - a.real || b.plan - a.plan);
    // v38 : l'argent investi n'est pas une dépense. Sa ligne (réel et objectif) est rendue à part, hors de tous les totaux.
    const k = rows.findIndex((r) => r.cat === 'Investissement'), invest = k >= 0 ? rows.splice(k, 1)[0] : null;
    const tot = (f) => round2(rows.reduce((a, r) => a + r[f], 0));
    return { rows, plan: tot('plan'), real: tot('real'), prev: tot('prev'), avg3: tot('avg3'), invest };
  }
  // Dépenses qui reviennent chaque mois (même libellé, montant stable à ±10 %, au moins 3 des 4 derniers mois),
  // pas encore déclarées en dépense récurrente
  function detectRecurring(expenses, ym, knownLabels) {
    const norm = (l) => String(l || '').toLowerCase().replace(/\d+/g, '').replace(/\s+/g, ' ').trim();
    const known = new Set((knownLabels || []).map(norm));
    const months = [1, 2, 3, 4].map((k) => ymShift(ym, -k + 1));
    const groups = {};
    expenses.filter((e) => !e.auto && months.includes(String(e.d).slice(0, 7))).forEach((e) => {
      const k = norm(e.label); if (!k || known.has(k)) return;
      (groups[k] = groups[k] || []).push(e);
    });
    return Object.values(groups).map((list) => {
      const ms = new Set(list.map((e) => String(e.d).slice(0, 7))); if (ms.size < 3) return null;
      const amts = list.map((e) => +e.amt).sort((a, b) => a - b), med = amts[Math.floor(amts.length / 2)];
      if (!amts.every((a) => Math.abs(a - med) <= med * 0.1)) return null;
      const days = list.map((e) => +String(e.d).slice(8, 10)).sort((a, b) => a - b);
      return { label: list[0].label, amt: med, cat: list[0].cat, day: days[Math.floor(days.length / 2)], months: ms.size };
    }).filter(Boolean);
  }
  // Doublon d'import : même date, même montant au centime, même libellé (sans casse ni espaces)
  const sameExpense = (a, b) => String(a.d) === String(b.d) && Math.round(+a.amt * 100) === Math.round(+b.amt * 100)
    && String(a.label || '').toLowerCase().replace(/\s+/g, ' ').trim() === String(b.label || '').toLowerCase().replace(/\s+/g, ' ').trim();

  // ---------- Cours crypto en direct (Kraken) ----------
  // Ticker de l'appli (« BTC-EUR », « btc », « XBT-EUR ») -> paire Kraken « BTC/EUR ».
  // Toujours cotée en euros ; null si le ticker ne ressemble pas à un symbole crypto.
  function krakenPair(ticker) {
    const t = String(ticker || '').trim().toUpperCase();
    const m = t.match(/^([A-Z0-9]{2,10})(?:[-/ ]?(EUR|USD|USDT|USDC))?$/);
    if (!m) return null;
    const base = m[1] === 'XBT' ? 'BTC' : m[1];
    if (base === 'EUR') return null;
    return base + '/EUR';
  }
  // Filtre de sécurité sur un cours reçu : nombre fini, strictement positif, plafonné ;
  // une mise à jour qui s'écarte de plus de 25 % du dernier cours reçu en direct est ignorée
  // (donnée aberrante). Le premier cours de la session (ref null) est accepté s'il est valide.
  function acceptTick(ref, px) {
    const v = typeof px === 'string' ? Number(px) : px;
    if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0 || v > 1e8) return null;
    if (ref != null && ref > 0 && (v > ref * 1.25 || v < ref * 0.75)) return null;
    return v;
  }

  // ---------- Crowdfunding : échéancier avec remboursements anticipés ----------
  // c = {amt, rate (annuel), sub (AAAA-MM-JJ), dur (mois), day (jour de versement), reps:[{d, m}]}
  // Échéance n°k : k mois après la souscription, au jour de versement (ramené à la fin du mois si besoin).
  // Intérêts d'une échéance = capital restant × taux ÷ 12, le capital restant tenant compte des remboursements
  // anticipés faits AVANT la date de l'échéance (« à partir de l'échéance suivante »).
  // L'échéancier s'arrête après la dernière échéance qui précède (ou suit le jour même) un remboursement total.
  function crowdDues(c) {
    const out = [], amt = +c.amt || 0, rate = +c.rate || 0, reps = (c.reps || []).filter((r) => r && r.d && +r.m > 0).slice().sort((a, b) => (a.d < b.d ? -1 : 1));
    const { y, m, d } = parseYmd(c.sub); const day = +c.day || d;
    const capBefore = (date) => round2(amt - reps.filter((r) => r.d < date).reduce((a, r) => a + (+r.m || 0), 0));
    for (let k = 1; k <= (+c.dur || 0); k++) {
      const t = (y * 12 + (m - 1)) + k, ny = Math.floor(t / 12), nm = (t % 12) + 1;
      const date = fmtYmd(ny, nm, Math.min(day, lastDay(ny, nm)));
      const cap = capBefore(date);
      if (cap <= 0.004) break; // capital entièrement remboursé avant cette échéance
      out.push({ k, d: date, mk: date.slice(0, 7), cap, gross: round2(cap * rate / 12) });
    }
    return out;
  }
  // Capital encore placé à une date (montant investi moins les remboursements anticipés jusqu'à cette date incluse)
  function crowdCapitalAt(c, date) { return Math.max(0, round2((+c.amt || 0) - (c.reps || []).filter((r) => r && r.d <= date).reduce((a, r) => a + (+r.m || 0), 0))); }

  // ---------- Crypto : plus-values selon l'article 150 VH bis du CGI (formulaire 2086) ----------
  // ops : opérations crypto en euros, toutes années confondues, triées ou non :
  //   {d, t:'Achat', cost}            acquisition (prix payé, frais inclus ; 0 pour un parrainage)
  //   {d, t:'Vente', price, fees, vg} cession contre euros : prix de cession, frais, valeur globale du portefeuille crypto
  //                                   juste avant la cession.
  // Pour chaque cession : plus-value = (prix − frais) − PTA × prix ÷ VG, PTA = prix total d'acquisition net des
  // fractions déjà imputées sur les cessions précédentes. Exonération si le total des cessions de l'année ≤ seuil.
  function cryptoTax(ops, year, threshold) {
    const L = (ops || []).slice().sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : (a.t === 'Achat' ? -1 : 1)));
    let pta = 0; const lines = [];
    for (const o of L) {
      if (o.t === 'Achat') { pta = round2(pta + (+o.cost || 0)); continue; }
      if (o.t !== 'Vente') continue;
      const price = +o.price || 0, fees = +o.fees || 0, vg = +o.vg || 0;
      if (!(price > 0)) continue;
      const base = vg >= price ? vg : price; // la valeur globale inclut au moins ce qui est vendu
      const frac = round2(pta * price / base);
      const pv = round2(price - fees - frac);
      if (String(o.d).slice(0, 4) === String(year)) lines.push({ d: o.d, price, fees, vg: base, pta, frac, pv });
      pta = round2(pta - frac);
    }
    const cessions = round2(lines.reduce((a, l) => a + l.price, 0));
    const total = round2(lines.reduce((a, l) => a + l.pv, 0));
    const exempt = lines.length > 0 && cessions <= (+threshold || 0);
    return { lines, cessions, total, exempt, taxable: exempt ? 0 : Math.max(0, total) };
  }

  // ---------- Épargne : taux datés, intérêts au jour le jour, quinzaines ----------
  // Taux en vigueur à une date d'après un historique [{from:'AAAA-MM-JJ', rate}] (jamais écrasé).
  // Avant la première date connue, on applique le premier taux (estimation prudente plutôt que zéro).
  function rateOn(rates, date) {
    const R = (rates || []).filter((x) => x && x.from && Number.isFinite(+x.rate)).slice().sort((a, b) => (a.from < b.from ? -1 : 1));
    if (!R.length) return 0;
    let r = +R[0].rate; for (const x of R) { if (x.from <= date) r = +x.rate; else break; } return r;
  }
  const dayIndex = (s) => { const { y, m, d } = parseYmd(s); return Math.round(Date.UTC(y, m - 1, d) / 86400000); };
  // Intérêts calculés au jour le jour entre deux dates incluses : chaque jour rapporte solde × taux du jour / nb de jours de l'année.
  // opening = solde au début de la période ; events = [{d, e}] (+ entrée, − sortie), pris en compte le jour même ;
  // un solde négatif ne rapporte rien. Les jours futurs sont projetés avec le dernier solde connu.
  function dailyInterest(opening, events, rates, from, to) {
    const start = dayIndex(from), end = dayIndex(to); if (!(end >= start)) return 0;
    const ev = (events || []).map((x) => ({ i: dayIndex(x.d), e: +x.e || 0 })).filter((x) => x.i >= start && x.i <= end).sort((a, b) => a.i - b.i);
    let bal = +opening || 0, k = 0, total = 0;
    for (let i = start; i <= end; i++) {
      while (k < ev.length && ev[k].i === i) bal += ev[k++].e;
      if (bal <= 0) continue;
      const dt = new Date(i * 86400000), y = dt.getUTCFullYear(), date = fmtYmd(y, dt.getUTCMonth() + 1, dt.getUTCDate());
      const yd = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 366 : 365;
      total += bal * rateOn(rates, date) / yd;
    }
    return round2(total);
  }
  // Livrets réglementés : un versement rapporte à partir du 1er ou du 16 qui SUIT ; un retrait cesse de rapporter
  // dès le 1er ou le 16 qui PRÉCÈDE (ou le jour même si c'est un 1er ou un 16).
  function quinzStart(date) { const { y, m, d } = parseYmd(date); return d <= 15 ? fmtYmd(y, m, 16) : addMonthsYmd(fmtYmd(y, m, 1), 1); }
  function quinzStop(date) { const { y, m, d } = parseYmd(date); return d <= 15 ? fmtYmd(y, m, 1) : fmtYmd(y, m, 16); }

  // v38 : intérêts bruts d'une année civile terminée, reconstitués depuis les opérations (jamais depuis le solde du jour).
  // events = [{d, e}] depuis l'origine ; quinz = règle des quinzaines (livrets réglementés), sinon calcul au jour le jour.
  function yearInterest(events, rates, year, quinz) {
    const from = year + '-01-01', to = year + '-12-31', ev = (events || []).filter((x) => x && x.d && x.d <= to);
    if (!quinz) return dailyInterest(ev.filter((x) => x.d < from).reduce((a, x) => a + (+x.e || 0), 0), ev.filter((x) => x.d >= from), rates, from, to);
    const pts = ev.map((x) => ({ d: +x.e > 0 ? quinzStart(x.d) : quinzStop(x.d), e: +x.e || 0 })); let total = 0;
    for (let q = 0; q < 24; q++) { const day = fmtYmd(year, Math.floor(q / 2) + 1, q % 2 ? 16 : 1), bal = pts.reduce((a, x) => a + (x.d <= day ? x.e : 0), 0);
      total += Math.max(0, bal) * rateOn(rates, day) / 24; }
    return round2(total);
  }
  // Part de ces intérêts déjà enregistrée. « done » : un versement de fin d'année existe (à partir du 15 décembre), il n'y a plus rien à proposer.
  // Un versement de janvier de la même année rémunère l'année d'avant : il ne compte pas. Ceux de février à décembre (compte payé chaque mois) sont déduits.
  function interestLogged(movements, name, year) {
    const L = (movements || []).filter((m) => m.p === name && m.t === 'Intérêts').map((m) => ({ d: String(m.d).slice(0, 10), m: +m.m || 0 }));
    return { done: L.some((x) => x.d >= year + '-12-15'), paid: round2(L.filter((x) => x.d >= year + '-02-01' && x.d < year + '-12-15').reduce((a, x) => a + x.m, 0)) };
  }

  // ---------- Assurance-vie (v28) : contrat multisupport (fonds en euros + unités de compte) ----------
  // Un contrat = un produit d'épargne de type « Assurance-vie » avec life.funds = [{id, kind:'euro'|'uc', name, rates, sym, px, pxD, vals:[{d,v}]}].
  // Ses opérations sont des mouvements (p = nom du contrat) avec fund = support concerné, fund2 = support d'arrivée d'un arbitrage.
  // Effet sur le support : + Dépôt, Reprise, Intérêts, Ajustement ; − Retrait, Frais ; Arbitrage : − source, + arrivée (neutre pour le contrat).
  const LIFE_PLUS = new Set(['Dépôt', 'Reprise', 'Intérêts', 'Ajustement']), LIFE_MINUS = new Set(['Retrait', 'Frais']);
  const lifeDefaultFund = (life) => { const F = (life && life.funds) || []; const e = F.find((f) => f.kind === 'euro'); return e ? e.id : (F[0] ? F[0].id : null); };
  const d10 = (x) => String(x || '').slice(0, 10);
  // Lignes de chaque support à une date (incluse) : [{fund, d, e (€), u (parts ou null)}]
  function lifeLines(life, movements, name, date) {
    const def = lifeDefaultFund(life), ids = new Set(((life && life.funds) || []).map((f) => f.id)), out = [], D = date || '9999-12-31';
    const fid = (x) => (x && ids.has(x) ? x : def);
    (movements || []).forEach((m) => {
      const d = d10(m.d); if (d > D) return; const v = +m.m || 0, q = (m.q == null || m.q === '') ? null : +m.q;
      if (m.t === 'Transfert') { if (m.p === name) out.push({ fund: fid(m.fund), d, e: -v, u: null }); else if (m.p2 === name) out.push({ fund: fid(m.fund2 || m.fund), d, e: v, u: null }); return; }
      if (m.p !== name) return;
      if (LIFE_PLUS.has(m.t)) out.push({ fund: fid(m.fund), d, e: v, u: q });
      else if (LIFE_MINUS.has(m.t)) out.push({ fund: fid(m.fund), d, e: -v, u: q == null ? null : -q });
      else if (m.t === 'Arbitrage') { const q2 = (m.q2 == null || m.q2 === '') ? null : +m.q2;
        out.push({ fund: fid(m.fund), d, e: -v, u: q == null ? null : -q }); out.push({ fund: fid(m.fund2), d, e: v, u: q2 }); }
    });
    return out.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
  }
  // Valeur d'un contrat à une date. Fonds en euros : somme des opérations. Unité de compte, dans l'ordre :
  // parts détenues × dernier cours connu (si des parts sont saisies et le cours daté au plus tard ce jour-là),
  // sinon dernière valeur relevée (vals) + opérations postérieures, sinon montant net investi (estimation : approx = true).
  function lifeValue(life, movements, name, date) {
    const D = date || '9999-12-31', L = lifeLines(life, movements, name, D);
    let versed = 0;
    (movements || []).forEach((m) => { const d = d10(m.d); if (d > D) return; const v = +m.m || 0;
      if (m.p === name && (m.t === 'Dépôt' || m.t === 'Reprise')) versed += v; else if (m.p === name && (m.t === 'Retrait' || m.t === 'Transfert')) versed -= v;
      else if (m.t === 'Transfert' && m.p2 === name) versed += v; });
    const funds = ((life && life.funds) || []).map((f) => {
      const mine = L.filter((x) => x.fund === f.id), cost = round2(mine.reduce((a, x) => a + x.e, 0));
      const hasUnits = mine.some((x) => x.u != null), units = Math.round(mine.reduce((a, x) => a + (x.u || 0), 0) * 1e6) / 1e6;
      let value = cost, src = f.kind === 'euro' ? 'ops' : 'cost', at = null;
      if (f.kind !== 'euro') {
        const cands = [];
        if (hasUnits && +f.px > 0 && (!f.pxD || f.pxD <= D)) cands.push({ d: f.pxD || D, v: units * +f.px, src: 'px' });
        const vv = (f.vals || []).filter((x) => x && x.d && x.d <= D && Number.isFinite(+x.v)).sort((a, b) => (a.d < b.d ? -1 : 1)).pop();
        if (vv) cands.push({ d: vv.d, v: +vv.v + mine.filter((x) => x.d > vv.d).reduce((a, x) => a + x.e, 0), src: 'val' });
        cands.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : (a.src === 'px' ? 1 : -1)));
        const best = cands.pop(); if (best) { value = round2(best.v); src = best.src; at = best.d; }
      }
      return { id: f.id, kind: f.kind, name: f.name, value: round2(value), cost, units: hasUnits ? units : null, src, at, approx: f.kind !== 'euro' && src === 'cost' && Math.abs(cost) > 0.005 };
    });
    const euro = round2(funds.filter((f) => f.kind === 'euro').reduce((a, f) => a + f.value, 0));
    const uc = round2(funds.filter((f) => f.kind !== 'euro').reduce((a, f) => a + f.value, 0));
    const total = round2(euro + uc);
    return { total, euro, uc, versed: round2(versed), gains: round2(total - versed), funds };
  }
  // Événements de trésorerie du fonds en euros ({d, e}) : base du calcul des intérêts au jour le jour
  function lifeEuroEvents(life, movements, name) { const F = new Set(((life && life.funds) || []).filter((f) => f.kind === 'euro').map((f) => f.id));
    return lifeLines(life, movements, name).filter((x) => F.has(x.fund)).map((x) => ({ d: x.d, e: x.e })); }
  // Date des 8 ans du contrat (fiscalité allégée des rachats) : date d'ouverture + 96 mois
  const life8 = (open) => (open ? addMonthsYmd(d10(open), 96) : null);
  // Part de gains d'un rachat : rachat × (V − P) / V, V = valeur du contrat juste avant, P = versements nets restants (jamais négatif)
  function lifeGainPart(rachat, valueBefore, versedBefore) {
    const R = +rachat || 0, V = +valueBefore || 0, P = +versedBefore || 0; if (!(R > 0) || !(V > 0)) return 0;
    return round2(Math.min(R, R * Math.max(0, V - P) / V)); }
  // Abattement annuel des rachats > 8 ans selon le foyer (« couple » = imposition commune)
  const lifeAbattement = (foyer, date, userParams) => getParam(foyer === 'couple' ? 'tax.av.abattement.couple' : 'tax.av.abattement', date, userParams) || 0;

  // ---------- Assurance-vie (v28.1) : fiscalité d'un rachat, estimation ----------
  // o = {rachat, value (V juste avant), versed (P juste avant), gain (part de gains connue, facultatif), over8, abatLeft,
  //      ir (taux avant 8 ans, 12,8 %), ir8 (7,5 %), ps (17,2 %), seuil (150 000 €), versedAll (versements nets, tous contrats),
  //      ucShare (part des unités de compte : seuls leurs gains supportent les PS au rachat, ceux du fonds en euros les ont déjà payés)}.
  function lifeRachatTax(o) {
    const R = Math.max(0, +o.rachat || 0);
    const known = o.gain != null && o.gain !== '' && Number.isFinite(+o.gain);
    const gain = known ? round2(Math.min(R, Math.max(0, +o.gain))) : lifeGainPart(R, o.value, o.versed);
    let abat = 0, taxable = gain, part7 = 0, ir = 0;
    if (o.over8) {
      abat = round2(Math.min(gain, Math.max(0, +o.abatLeft || 0))); taxable = round2(gain - abat);
      part7 = +o.versedAll > 0 ? Math.min(1, Math.max(0, +o.seuil || 0) / +o.versedAll) : 1; // part des gains liée aux versements ≤ seuil
      ir = round2(taxable * (part7 * (+o.ir8 || 0) + (1 - part7) * (+o.ir || 0)));
    } else ir = round2(gain * (+o.ir || 0));
    const share = Math.min(1, Math.max(0, +o.ucShare || 0)), ps = round2(gain * share * (+o.ps || 0));
    return { rachat: round2(R), gain, known, capital: round2(R - gain), over8: !!o.over8, abat, taxable, part7, ir, ps, tax: round2(ir + ps), net: round2(R - ir - ps) };
  }
  // Rachat le plus élevé dont la part de gains reste couverte par l'abattement restant (après 8 ans)
  function lifeTaxFreeRachat(value, versed, abatLeft) {
    const V = +value || 0, G = V - (+versed || 0), A = Math.max(0, +abatLeft || 0);
    if (!(V > 0)) return 0; if (G <= 0) return round2(V);
    return Math.floor(Math.min(V, A * V / G) * 100) / 100;
  }
  // Récap d'une année : rachats dans l'ordre des dates, l'abattement du foyer se consomme au fil des rachats de plus de 8 ans
  function lifeTaxYear(list, ctx) {
    let left = Math.max(0, +ctx.abattement || 0);
    const lines = (list || []).slice().sort((a, b) => (String(a.d) < String(b.d) ? -1 : 1)).map((x) => {
      const t = lifeRachatTax(Object.assign({}, ctx, x, { abatLeft: left })); left = round2(left - t.abat); return Object.assign({}, x, t); });
    const sum = (k) => round2(lines.reduce((a, l) => a + l[k], 0));
    return { lines, rachat: sum('rachat'), gain: sum('gain'), abat: sum('abat'), taxable: sum('taxable'), ir: sum('ir'), ps: sum('ps'), abatLeft: left, over8: lines.some((l) => l.over8) };
  }

  // Variation du jour d'une action / d'un ETF : écart du dernier cours avec la clôture de la veille,
  // en points de pourcentage arrondis au centième ; null si l'une des deux valeurs est invalide ou aberrante.
  function dayChange(price, prevClose) {
    const p = Number(price), c = Number(prevClose);
    if (!Number.isFinite(p) || !Number.isFinite(c) || p <= 0 || c <= 0) return null;
    const pct = (p / c - 1) * 100;
    if (Math.abs(pct) >= 100) return null;
    return Math.round(pct * 100) / 100;
  }

  // Variation du jour d'un ensemble de lignes : lines = [{value, pct}] (valeur actuelle en €, variation en % ou null).
  // Valeur de la veille d'une ligne = valeur / (1 + pct/100) ; variation = somme(valeur − valeur de la veille).
  // Le pourcentage global est rapporté à la valeur de la veille des seules lignes dont la variation est connue.
  function portfolioDayChange(lines) {
    let amt = 0, prev = 0, covered = 0, missing = 0, missingValue = 0;
    for (const l of lines || []) {
      const v = Number(l && l.value);
      if (!Number.isFinite(v) || v <= 0) continue;
      const p = l.pct == null ? NaN : Number(l.pct);
      if (!Number.isFinite(p) || p <= -100 || Math.abs(p) >= 100) { missing++; missingValue += v; continue; }
      const pv = v / (1 + p / 100);
      amt += v - pv; prev += pv; covered++;
    }
    return { amount: covered ? round2(amt) : null, pct: prev > 0 ? Math.round(amt / prev * 10000) / 100 : null,
      covered, missing, missingValue: round2(missingValue) };
  }

  // ---------- PER (v29) ----------
  // Plafond de déduction estimé d'une année quand l'avis d'impôt n'est pas saisi : 10 % des revenus d'activité
  // de l'année précédente, borné par le minimum et le maximum de l'année (paramètres datés). Revenus inconnus → minimum.
  function perPlafondEstimate(year, income, userParams) {
    const d = year + '-06-30', min = +getParam('per.plafond.min', d, userParams, 0) || 0, max = +getParam('per.plafond.max', d, userParams, 0) || 0,
      t = +getParam('per.plafond.taux', d, userParams, 0.1) || 0, inc = Number(income);
    if (!Number.isFinite(inc) || inc <= 0) return round2(min);
    return round2(Math.min(max > 0 ? max : Infinity, Math.max(min, inc * t)));
  }
  // Économie d'impôt d'une année : versements déductibles retenus dans la limite du plafond disponible, × tranche marginale
  function perDeduction(o) {
    const V = Math.max(0, +o.versed || 0), P = Math.max(0, +o.plafond || 0), tmi = Math.max(0, +o.tmi || 0), ded = Math.min(V, P);
    return { versed: round2(V), plafond: round2(P), deducted: round2(ded), over: round2(V - ded), left: round2(P - ded), saving: round2(ded * tmi) };
  }
  // Versements encore dans le contrat, déduits et non déduits. events = [{d, t:'in', m, ded}] ou [{d, t:'out', m, value}] ;
  // un retrait emporte une part proportionnelle des versements : capital retiré = retrait × versements / valeur juste avant.
  function perBasis(events) {
    let ded = 0, non = 0;
    (events || []).slice().sort((a, b) => (String(a.d) < String(b.d) ? -1 : String(a.d) > String(b.d) ? 1 : (a.t === 'in' ? -1 : 1))).forEach((e) => {
      const m = Math.max(0, +e.m || 0);
      if (e.t === 'in') { if (e.ded === false) non += m; else ded += m; return; }
      const V = +e.value || 0, tot = ded + non; if (!(tot > 0) || !(m > 0)) return;
      const cap = V > tot ? m * tot / V : m, k = Math.min(1, cap / tot); ded -= ded * k; non -= non * k;
    });
    return { ded: round2(ded), non: round2(non), total: round2(ded + non) };
  }
  // Sortie en capital : part des versements déduits → barème (tranche marginale), sans prélèvements sociaux ;
  // part des versements non déduits → exonérée ; part des gains → impôt forfaitaire (12,8 %) + prélèvements sociaux.
  function perExitTax(o) {
    const V = Math.max(0, +o.value || 0), A = Math.min(Math.max(0, +o.amount || 0), V), ded = Math.max(0, +o.ded || 0), non = Math.max(0, +o.non || 0), tot = ded + non;
    if (!(V > 0) || !(A > 0)) return { amount: 0, capDed: 0, capNon: 0, gain: 0, irCap: 0, irGain: 0, ps: 0, tax: 0, net: 0 };
    const capTot = tot >= V ? A : A * tot / V, capDed = tot > 0 ? capTot * ded / tot : 0, capNon = capTot - capDed, gain = A - capTot;
    const irCap = round2(capDed * Math.max(0, +o.tmi || 0)), irGain = round2(gain * Math.max(0, +o.ir || 0)), ps = round2(gain * Math.max(0, +o.ps || 0));
    return { amount: round2(A), capDed: round2(capDed), capNon: round2(capNon), gain: round2(gain), irCap, irGain, ps, tax: round2(irCap + irGain + ps), net: round2(A - irCap - irGain - ps) };
  }

  // ---------- v34 : projection, courbe, dossier de transmission ----------
  // Projection : capital de départ, versement à la fin de chaque mois, rendement annuel composé chaque mois.
  // inflation > 0 : montants exprimés en euros d'aujourd'hui (rendement réel = (1 + r) / (1 + i) − 1).
  function project(o) {
    const start = Math.max(0, +o.start || 0), m = Math.max(0, +o.monthly || 0), years = Math.max(0, Math.round(+o.years || 0));
    const real = (1 + (+o.rate || 0)) / (1 + (+o.inflation || 0)) - 1, rm = Math.pow(1 + real, 1 / 12) - 1, n = years * 12;
    let v = start; const pts = [{ y: 0, v: round2(v) }];
    for (let k = 1; k <= n; k++) { v = v * (1 + rm) + m; if (k % 12 === 0) pts.push({ y: k / 12, v: round2(v) }); }
    const put = round2(start + m * n);
    return { fv: round2(v), put, gain: round2(v - put), pts };
  }
  // Premier jour d'une période de la courbe (null : tout l'historique)
  function periodStart(period, to) {
    if (period === '1J') return to;
    if (period === '1S') { const [y, m, d] = to.split('-').map(Number), x = new Date(Date.UTC(y, m - 1, d - 7)); return x.toISOString().slice(0, 10); }
    const back = { '1M': 1, '6M': 6, '1A': 12 }[period];
    return back ? addMonthsYmd(to, -back) : null;
  }
  // Repères ronds (1, 2, 2,5 ou 5 × 10^n) entre lo et hi : au moins 2, environ n
  function niceTicks(lo, hi, n) {
    if (!(hi > lo)) return [lo];
    const steps = []; for (let e = Math.floor(Math.log10(hi - lo)) + 1; e >= Math.floor(Math.log10(hi - lo)) - 2; e--) [5, 2.5, 2, 1].forEach((k) => steps.push(k * 10 ** e));
    let best = null;
    for (const s of steps) { const L = []; for (let i = Math.ceil(lo / s - 1e-9); i * s <= hi + s * 1e-9; i++) L.push(+(i * s).toFixed(6)); best = L; if (L.length >= Math.max(2, (n || 3) - 1)) break; }
    return best;
  }
  // Points de la courbe sur une période ('1S', '1M', '6M', '1A', 'Tout') jusqu'à « to » (AAAA-MM-JJ), triés par date.
  function historyWindow(hist, period, to) {
    const L = (hist || []).filter((h) => h && h.d && h.net != null && h.d <= to).slice().sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
    const from = periodStart(period, to);
    if (!from) return L;
    const inWin = L.filter((h) => h.d >= from);
    const before = inWin.length && inWin[0].d === from ? null : L.filter((h) => h.d < from).pop(); // point d'ancrage : dernière valeur connue avant la période
    return before ? [before].concat(inWin) : inWin;
  }
  // Dossier de transmission : refuse tout ce qui ressemble à un secret (mot de passe, code, phrase de récupération crypto).
  function looksSecret(text) {
    const t = String(text || '');
    if (!t.trim()) return false;
    if (/(mot\s*de\s*passe|\bmdp\b|password|passcode|code\s*(pin|secret|d'acc[eè]s|confidentiel)|\bpin\b\s*[:=]?\s*\d)/i.test(t)) return true;
    if (/(seed|phrase\s*(de\s*)?(r[eé]cup[eé]ration|secr[eè]te|mn[eé]monique)|mnemonic|cl[eé]\s*priv[eé]e|private\s*key)\s*[:=]/i.test(t)) return true;
    // 12 mots ou plus en minuscules à la suite : forme d'une phrase de récupération
    if (/(?:\b[a-z]{3,8}\b[\s,]+){11,}\b[a-z]{3,8}\b/.test(t) && !/[A-ZÀ-Ü.!?;:]/.test(t.match(/(?:\b[a-z]{3,8}\b[\s,]+){11,}\b[a-z]{3,8}\b/)[0])) return true;
    // clé privée crypto (hexadécimal de 64 caractères)
    if (/\b[0-9a-fA-F]{64}\b/.test(t)) return true;
    return false;
  }

  const api = { round2, periodStart, niceTicks, gainOf, walletToCrowd, budgetVsActual, detectRecurring, sameExpense, toCents, fromCents, MONEY_FIELDS, serialize, deserialize, PARAM_DEFAULTS, getParam, paramHistory, paramKeys,
    addMonthsYmd, monthsDiff, loanPayment, amortization, loanStatus, propertyValue, propertyStats, resaleItem, resaleYear,
    orderTiles, ceilingStatus, peaVersements, goalProgress, propertyCost, monthCashflow, cashflowSeries, isinValid, peaStatus, hashPin, krakenPair, acceptTick, dayChange, rateOn, dailyInterest, quinzStart, quinzStop, yearInterest, interestLogged, crowdDues, crowdCapitalAt, cryptoTax, portfolioDayChange,
    lifeLines, lifeValue, lifeEuroEvents, lifeDefaultFund, life8, lifeGainPart, lifeAbattement, lifeRachatTax, lifeTaxFreeRachat, lifeTaxYear,
    perPlafondEstimate, perDeduction, perBasis, perExitTax, project, historyWindow, looksSecret };
  root.Fin = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
