/* Patrimeo — lecture de relevés CSV de toute banque et des exports crypto (Bitstack…).
   Fonctions pures, testées dans tests/csvimport.test.js. Aucune hypothèse sur une banque précise :
   on détecte l'encodage, le séparateur, la ligne de titres (après d'éventuelles lignes d'en-tête),
   puis le rôle de chaque colonne d'après son titre ET son contenu. */
(function (root) {
  'use strict';

  // ---------- Encodage ----------
  // UTF-8 (avec ou sans BOM), UTF-16 (BOM), sinon Windows-1252 (exports Excel / banques françaises)
  function decode(bytes) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    if (u8[0] === 0xFF && u8[1] === 0xFE) return new TextDecoder('utf-16le').decode(u8.subarray(2));
    if (u8[0] === 0xFE && u8[1] === 0xFF) return new TextDecoder('utf-16be').decode(u8.subarray(2));
    const body = (u8[0] === 0xEF && u8[1] === 0xBB && u8[2] === 0xBF) ? u8.subarray(3) : u8;
    try { return new TextDecoder('utf-8', { fatal: true }).decode(body); }
    catch (e) { return new TextDecoder('windows-1252').decode(body); }
  }

  // ---------- Découpage CSV (guillemets, "" échappés, retours à la ligne dans un champ) ----------
  function parseCSV(text, delim) {
    const rows = []; let row = [], f = '', q = false;
    const t = String(text).replace(/^﻿/, '');
    for (let i = 0; i < t.length; i++) {
      const c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; continue; }
      if (c === '"' && f.trim() === '') { q = true; f = ''; continue; }
      if (c === delim) { row.push(f); f = ''; continue; }
      if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; continue; }
      f += c;
    }
    if (f !== '' || row.length) { row.push(f); rows.push(row); }
    return rows.map((r) => r.map((x) => x.replace(/^="?|"$/g, (m) => (m === '="' || m === '=' ? '' : m)).trim()))
      .filter((r) => r.some((x) => x !== ''));
  }
  // Séparateur : celui qui donne le nombre de colonnes le plus régulier (> 1) sur les premières lignes
  // Texte d'un relevé PDF : toutes les virgules sont des décimales (« 23,40 »), ce n'est donc pas un tableau séparé par des virgules
  function looksPlainText(txt) {
    const L = String(txt || '').split(/\r?\n/).map((l) => l.trim()).filter((l) => l.includes(','));
    if (!L.length) return false;
    const dec = L.filter((l) => (l.match(/,/g) || []).length === (l.match(/\d,\d{2}(?=\s|€|-|\)|$)/g) || []).length).length;
    return dec / L.length >= 0.8;
  }
  // Une ligne de relevé en texte libre → {date, amount, sign, label}. Deux montants ou plus : le dernier est le solde.
  function textLine(line) {
    line = String(line || '').replace(/\s+/g, ' ').trim(); if (!line) return null;
    // Pas de « (?<! » dans les expressions : Safari avant iOS 16.4 refuserait tout le fichier
    const D = /(^|[^\d,.])(\d{1,2}[\/.-]\d{1,2}(?:[\/.-]\d{2,4})?)(?![\d,])/g, date = (D.exec(line) || [])[2] || null; D.lastIndex = 0;
    const rest = line.replace(D, '$1 ').replace(/\s+/g, ' ').trim(), A = [];
    const R = /(?:([-+−(]\s?)|(^|[^\d.,]))(\d{1,3}(?:[ .]\d{3})+[.,]\d{2}|\d+[.,]\d{2})(?!\d)\s?€?\s?(-(?=\s|$)|−(?=\s|$)|\))?/g;
    for (let m; (m = R.exec(rest));) { A.push([m[0].slice((m[2] || '').length), m[1], m[3], m[4]]); if (/[\s)€]$/.test(m[0])) R.lastIndex--; }
    if (!A.length) return null;
    const k = A.length >= 2 ? A[A.length - 2] : A[0], amount = parseAmount(k[2]); if (amount == null) return null;
    const b = (k[1] || '').trim(), e = k[3] || '', sign = /[-−(]/.test(b) || /[-−)]/.test(e) ? -1 : b === '+' ? 1 : 0;
    let label = rest; A.forEach((x) => { label = label.replace(x[0], ' '); });
    return { date, amount: Math.abs(amount), sign, label: label.replace(/€/g, ' ').replace(/\s+/g, ' ').trim() || 'Opération' };
  }
  function detectDelim(text) {
    const sample = String(text).split(/\r?\n/).filter((l) => l.trim()).slice(0, 60).join('\n');
    let best = ',', bestScore = -1;
    for (const d of [';', ',', '\t', '|']) {
      const rows = parseCSV(sample, d), counts = {};
      rows.forEach((r) => { if (r.length > 1) counts[r.length] = (counts[r.length] || 0) + 1; });
      const [n, freq] = Object.entries(counts).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0] || [1, 0];
      const score = freq * Math.min(+n, 12);
      if (score > bestScore) { bestScore = score; best = d; }
    }
    return best;
  }

  // ---------- Nombres ----------
  const strip = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  // Montant au format français, anglais ou bancaire : « -1 234,56 », « 1.234,56 », « 1,234.56 », « (12,00) »,
  // « 82,40- », « +12 € », « −5 » (signe moins typographique), « 1234.5 EUR ». decimal : ',' ou '.' si connu.
  function parseAmount(v, decimal) {
    if (v == null) return null;
    let s = String(v).trim().replace(/[−‒–—]/g, '-').replace(/[\s  ']/g, '')
      .replace(/(eur|euros?|€|\$|usd|btc)$/i, '').replace(/^(eur|€|\$)/i, '');
    if (!s) return null;
    let neg = false;
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
    if (/-$/.test(s)) { neg = !neg; s = s.slice(0, -1); }
    if (/^[+-]/.test(s)) { if (s[0] === '-') neg = !neg; s = s.slice(1); }
    if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null;
    const lc = s.lastIndexOf(','), ld = s.lastIndexOf('.');
    let dec = null;
    if (lc >= 0 && ld >= 0) dec = lc > ld ? ',' : '.';
    else if (lc >= 0) dec = (s.match(/,/g).length > 1) ? null : (decimal === '.' && /^\d{1,3}(,\d{3})+$/.test(s) ? null : ',');
    else if (ld >= 0) dec = (s.match(/\./g).length > 1) ? null : (decimal === ',' && /^\d{1,3}(\.\d{3})+$/.test(s) ? null : '.');
    const thou = dec === ',' ? '.' : ',';
    s = s.split(thou).join('');
    if (dec) s = s.replace(dec, '.'); else s = s.replace(/[.,]/g, '');
    const n = Number(s);
    return isFinite(n) ? (neg ? -n : n) : null;
  }

  // ---------- Dates ----------
  const MONTHS = { jan: 1, janv: 1, janvier: 1, january: 1, feb: 2, fev: 2, fevr: 2, fevrier: 2, february: 2, mar: 3, mars: 3, march: 3,
    apr: 4, avr: 4, avril: 4, april: 4, may: 5, mai: 5, jun: 6, juin: 6, june: 6, jul: 7, juil: 7, juillet: 7, july: 7, aug: 8, aou: 8, aout: 8, august: 8,
    sep: 9, sept: 9, septembre: 9, september: 9, oct: 10, octobre: 10, october: 10, nov: 11, novembre: 11, november: 11, dec: 12, decembre: 12, december: 12 };
  const valid = (y, m, d) => y >= 1990 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= new Date(y, m, 0).getDate();
  const fmt = (y, m, d) => y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  // order : 'DMY' (France, par défaut) ou 'MDY'
  function parseDate(v, order) {
    if (v == null) return null;
    const s = strip(v).trim();
    let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ t].*)?$/);
    if (m) return valid(+m[1], +m[2], +m[3]) ? fmt(+m[1], +m[2], +m[3]) : null;
    m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})(?:[ t].*)?$/);
    if (m) {
      let a = +m[1], b = +m[2], y = +m[3]; if (y < 100) y += 2000;
      let d = a, mo = b; if (order === 'MDY') { d = b; mo = a; }
      if (!valid(y, mo, d) && valid(y, d, mo)) { const t = d; d = mo; mo = t; }
      return valid(y, mo, d) ? fmt(y, mo, d) : null;
    }
    m = s.match(/^(\d{1,2})(?:er)?[ -]([a-z]+)\.?[ -](\d{4})/);
    if (m && MONTHS[m[2]]) return valid(+m[3], MONTHS[m[2]], +m[1]) ? fmt(+m[3], MONTHS[m[2]], +m[1]) : null;
    m = s.match(/^([a-z]+)\.? (\d{1,2}),? (\d{4})/);
    if (m && MONTHS[m[1]]) return valid(+m[3], MONTHS[m[1]], +m[2]) ? fmt(+m[3], MONTHS[m[1]], +m[2]) : null;
    if (/^\d{8}$/.test(s)) { const y = +s.slice(0, 4), mo = +s.slice(4, 6), d = +s.slice(6); if (valid(y, mo, d)) return fmt(y, mo, d); }
    return null;
  }
  // Ordre jour/mois d'une colonne : MDY seulement si une valeur a un « mois » > 12 en 2e position
  function dateOrder(values) {
    let dmy = 0, mdy = 0;
    values.forEach((v) => { const m = strip(v).match(/^(\d{1,2})[-/.](\d{1,2})[-/.]\d{2,4}/); if (!m) return; if (+m[1] > 12) dmy++; if (+m[2] > 12) mdy++; });
    return mdy > dmy ? 'MDY' : 'DMY';
  }
  // Séparateur décimal majoritaire d'une colonne de montants
  function decimalOf(values) {
    let c = 0, d = 0;
    values.forEach((v) => { const s = String(v).replace(/[\s  ]/g, ''); if (/,\d{1,8}\)?-?(€|eur)?$/i.test(s) && !/\.\d{1,2}$/.test(s)) c++; else if (/\.\d{1,8}\)?-?(€|eur)?$/i.test(s)) d++; });
    return c >= d ? ',' : '.';
  }

  // ---------- Rôles des colonnes ----------
  const has = (h, words) => words.some((w) => h.includes(w));
  const H = {
    date: ['date', 'jour', 'day', 'dateop', 'booking'],
    dateLow: ['valeur', 'value', 'started', 'debut'],                       // date de valeur : seulement à défaut
    label: ['libelle', 'label', 'description', 'intitule', 'motif', 'nature', 'payee', 'beneficiaire', 'contrepartie', 'counterparty', 'merchant', 'commercant', 'tiers', 'name', 'nom'],
    detail: ['detail', 'information', 'reference', 'memo', 'commentaire', 'complement', 'note'],
    amount: ['montant', 'amount', 'somme', 'total', 'valeur de l', 'mouvement', 'transaction'],
    notAmount: ['solde', 'balance', 'franc', 'foreign', 'etrang', 'origin', 'devise', 'currency', 'cours', 'rate', 'taux', 'numero', 'number', 'compte', 'account', 'reference'],
    debit: ['debit', 'depense', 'sortie', 'withdrawal', 'paid out', 'money out', 'retrait'],
    credit: ['credit', 'recette', 'entree', 'deposit', 'paid in', 'money in', 'versement'],
    sens: ['sens', 'side', 'debit/credit', 'd/c', 'cr/dr', 'direction'],
    fee: ['frais', 'fee', 'commission'],
    state: ['state', 'statut', 'status', 'etat'],
    currency: ['devise', 'currency', 'monnaie'],
    category: ['categorie', 'category'],
  };
  const SENS_VALUES = /^(d|c|db|cr|dr|debit|credit|debiteur|crediteur|\+|-|in|out|entree|sortie|incoming|outgoing)$/;
  const HEADER_WORDS = ['support', 'date', 'libell', 'montant', 'debit', 'credit', 'amount', 'description', 'label', 'operation', 'valeur', 'solde', 'devise', 'type', 'categ',
    'quantit', 'prix', 'frais', 'fee', 'balance', 'currency', 'reference', 'detail', 'statut', 'state', 'payee', 'btc', 'eur', 'sens', 'nature', 'intitul', 'motif'];

  function profile(rows, j) {
    const vals = rows.map((r) => r[j]).filter((v) => v != null && String(v).trim() !== '');
    const n = vals.length || 1;
    const dec = decimalOf(vals);
    const nums = vals.map((v) => parseAmount(v, dec));
    return {
      filled: vals.length / Math.max(1, rows.length),
      dateRatio: vals.filter((v) => parseDate(v)).length / n,
      numRatio: nums.filter((x) => x != null).length / n,
      decRatio: vals.filter((v) => /[.,]\d{1,8}\)?-?\s*(€|eur)?$/i.test(String(v).trim())).length / n,
      negRatio: nums.filter((x) => x != null && x < 0).length / n,
      sensRatio: vals.filter((v) => SENS_VALUES.test(strip(v).trim())).length / n,
      textLen: vals.reduce((a, v) => a + (/[a-z]/i.test(v) ? String(v).length : 0), 0) / n,
      distinct: new Set(vals.map((v) => strip(v))).size,
      dec,
    };
  }

  // Ligne de titres : la plus « titre » parmi les 40 premières (au moins 2 mots-clés, pas de montants)
  function findHeader(rows) {
    let best = -1, bestScore = 1;
    rows.slice(0, 40).forEach((r, i) => {
      if (r.length < 2) return;
      const hits = r.filter((c) => { const h = strip(c); return h.length < 60 && HEADER_WORDS.some((w) => h.includes(w)); }).length;
      const numeric = r.filter((c) => parseAmount(c) != null && /\d[.,]\d/.test(c)).length;
      const dates = r.filter((c) => parseDate(c)).length;
      const score = hits * 2 - numeric * 3 - dates * 3;
      if (hits >= 2 && score > bestScore) { bestScore = score; best = i; }
    });
    // Titres inconnus : une ligne sans date ni nombre, suivie d'une ligne de même longueur avec une date et un montant
    if (best < 0) for (let i = 0; i + 1 < Math.min(rows.length, 15); i++) { const r = rows[i], n = rows[i + 1];
      if (r.length > 2 && r.length === n.length && r.filter((c) => String(c).trim()).length >= r.length - 1 && !r.some((c) => parseDate(c) || parseAmount(c) != null) && n.some((c) => parseDate(c)) && n.some((c) => !parseDate(c) && parseAmount(c) != null)) return i; }
    return best;
  }

  // Analyse d'un tableau bancaire : renvoie le rôle de chaque colonne
  function mapBank(header, data) {
    const cols = Math.max(header ? header.length : 0, ...data.slice(0, 200).map((r) => r.length));
    const P = Array.from({ length: cols }, (_, j) => profile(data.slice(0, 300), j));
    const hs = Array.from({ length: cols }, (_, j) => strip(header ? header[j] : ''));
    const pick = (test, score) => { let b = -1, bs = -Infinity; for (let j = 0; j < cols; j++) if (test(j)) { const sc = score(j); if (sc > bs) { bs = sc; b = j; } } return b; };
    const map = { date: -1, label: -1, details: [], amount: -1, debit: -1, credit: -1, sens: -1, fee: -1, state: -1, currency: -1, balance: -1 };
    // Date : titre « date » (pas « valeur ») et contenu de dates ; sinon la colonne la plus « dates »
    map.date = pick((j) => P[j].dateRatio > 0.6 && has(hs[j], H.date) && !has(hs[j], H.dateLow), (j) => P[j].dateRatio + (has(hs[j], ['operation', 'op', 'completed', 'comptab', 'booking']) ? 1 : 0) - j * 0.01);
    if (map.date < 0) map.date = pick((j) => P[j].dateRatio > 0.6, (j) => P[j].dateRatio - (has(hs[j], H.dateLow) ? 0.5 : 0) - j * 0.01);
    const used = (j) => Object.values(map).some((v) => v === j) || map.details.includes(j);
    // Débit / Crédit
    map.debit = pick((j) => !used(j) && has(hs[j], H.debit) && !has(hs[j], H.credit) && (P[j].numRatio > 0.5 || !P[j].filled), (j) => -j);
    map.credit = pick((j) => !used(j) && has(hs[j], H.credit) && !has(hs[j], H.debit) && (P[j].numRatio > 0.5 || !P[j].filled), (j) => -j);
    // une des deux colonnes peut être vide (aucun crédit sur la période), jamais les deux
    if (map.debit >= 0 && map.credit >= 0 && !P[map.debit].filled && !P[map.credit].filled) { map.debit = -1; map.credit = -1; }
    // Sens (D/C, debit/credit…) : par le titre ou par le contenu
    map.sens = pick((j) => !used(j) && P[j].sensRatio > 0.8 && P[j].distinct <= 4, (j) => (has(hs[j], H.sens) ? 2 : 0) + P[j].sensRatio);
    if (map.debit < 0 || map.credit < 0) {
      map.debit = map.debit >= 0 && map.credit >= 0 ? map.debit : -1; map.credit = map.debit >= 0 ? map.credit : -1;
      // Montant : titre « montant/amount » hors solde/devise étrangère, contenu numérique avec décimales
      map.amount = pick((j) => !used(j) && j !== map.sens && P[j].numRatio > 0.8 && !has(hs[j], H.notAmount) && !has(hs[j], H.fee),
        (j) => (has(hs[j], H.amount) ? 3 : 0) + (/eur/.test(hs[j]) ? 1 : 0) + P[j].decRatio + P[j].negRatio * 0.5 - j * 0.01);
      // Sans titres, deux colonnes numériques rarement remplies ensemble = débit / crédit
      if (map.amount >= 0 && !header) {
        const nums = Array.from({ length: cols }, (_, j) => j).filter((j) => !used(j) && j !== map.amount && P[j].numRatio > 0.8 && P[j].decRatio > 0.8 && P[j].filled < 0.9);
        if (P[map.amount].filled < 0.9 && nums.length === 1) {
          const a = map.amount, b = nums[0], both = data.filter((r) => String(r[a] || '').trim() && String(r[b] || '').trim()).length;
          if (both / data.length < 0.1) { map.debit = Math.min(a, b); map.credit = Math.max(a, b); map.amount = -1; }
        }
      }
    }
    map.fee = pick((j) => !used(j) && has(hs[j], H.fee) && P[j].numRatio > 0.5, (j) => -j);
    map.balance = pick((j) => !used(j) && has(hs[j], ['solde', 'balance']) && P[j].numRatio > 0.5, (j) => -j); // solde après opération (facultatif)
    map.state = pick((j) => !used(j) && has(hs[j], H.state), (j) => -j);
    map.currency = pick((j) => !used(j) && has(hs[j], H.currency) && !has(hs[j], H.amount) && P[j].numRatio < 0.2, (j) => -j);
    // Libellé : titre de libellé et le plus de texte ; à défaut, la colonne la plus textuelle
    map.label = pick((j) => !used(j) && P[j].textLen > 2 && !has(hs[j], H.category) && !has(hs[j], H.detail) && !has(hs[j], H.currency) && !has(hs[j], H.state),
      (j) => (has(hs[j], H.label) ? 50 : 0) + P[j].textLen + P[j].distinct * 0.01);
    map.details = Array.from({ length: cols }, (_, j) => j).filter((j) => !used(j) && j !== map.label && has(hs[j], H.detail) && P[j].textLen > 2);
    return { map, profiles: P };
  }

  function signFromBalance(rows) {
    const near = (a, b) => Math.abs(a - b) < 0.011, L = rows[0].date <= rows[rows.length - 1].date ? [rows, rows.slice().reverse()] : [rows.slice().reverse(), rows];
    const ok = L.find((A) => A.every((x, i) => !i || near(Math.abs(x.balance - A[i - 1].balance), x.amount))); if (!ok) return;
    const S = ok.map((x, i) => (i ? Math.sign(x.balance - ok[i - 1].balance) : 0));
    ok.forEach((x, i) => { if (S[i] < 0) x.amount = -x.amount; if (!S[i]) x.unsure = true; }); // première ligne : solde d'avant inconnu
  }
  // Lignes dont le solde ne suit pas le montant : { n: lignes contrôlées, bad: lignes en désaccord }, null sans colonne de solde
  function balanceBreaks(rows) {
    const R = (rows || []).filter((r) => r.balance != null); if (R.length < 2 || R.length !== rows.length) return null;
    const bad = (L) => L.filter((x, i) => i && Math.abs(L[i - 1].balance + x.amount - x.balance) > 0.011).length;
    return { n: R.length - 1, bad: Math.min(bad(R), bad(R.slice().reverse())) };
  }
  const SKIP_STATE = /(declin|refus|revert|cancel|annul|fail|echou|rejet)/;
  // Relevé bancaire complet → opérations { date, label, amount (signé : − dépense, + revenu) }
  function readBank(text, opts) {
    const o = opts || {};
    const delim = o.delim || detectDelim(text);
    const rows = parseCSV(text, delim);
    const h = findHeader(rows);
    const header = h >= 0 ? rows[h] : null;
    const data = rows.slice(h + 1).filter((r) => r.length > 1);
    const { map, profiles } = mapBank(header, data);
    const m = Object.assign({}, map, o.map || {});
    const dateOrd = dateOrder(data.map((r) => r[m.date]));
    const decOf = (j) => (j >= 0 ? profiles[j].dec : ',');
    const out = []; let skipped = 0;
    data.forEach((r, src) => {
      const date = m.date >= 0 ? parseDate(r[m.date], dateOrd) : null;
      let amount = null;
      if (m.debit >= 0 || m.credit >= 0) {
        const d = m.debit >= 0 ? parseAmount(r[m.debit], decOf(m.debit)) : null, c = m.credit >= 0 ? parseAmount(r[m.credit], decOf(m.credit)) : null;
        if (d != null || c != null) amount = Math.abs(c || 0) - Math.abs(d || 0); // les débits notés « -82,40 » restent des débits
      } else if (m.amount >= 0) {
        amount = parseAmount(r[m.amount], decOf(m.amount));
        if (amount != null && m.sens >= 0) { const s = strip(r[m.sens]).trim(); const isDebit = /^(d|db|dr|debit|debiteur|-|out|sortie|outgoing)$/.test(s); amount = isDebit ? -Math.abs(amount) : Math.abs(amount); }
      }
      if (amount != null && m.fee >= 0) { const f = parseAmount(r[m.fee], decOf(m.fee)); if (f) amount -= Math.abs(f); }
      if (m.state >= 0 && SKIP_STATE.test(strip(r[m.state]))) { skipped++; return; }
      if (!date || amount == null || amount === 0) { skipped++; return; }
      const parts = [m.label >= 0 ? r[m.label] : ''].concat(m.details.map((j) => r[j])).map((x) => String(x || '').replace(/\s+/g, ' ').trim()).filter(Boolean);
      const label = [...new Set(parts)].join(' · ') || 'Opération';
      const bal = m.balance >= 0 ? parseAmount(r[m.balance], decOf(m.balance)) : null;
      out.push({ src, raw: r, date, label, amount: Math.round(amount * 100) / 100, currency: m.currency >= 0 ? String(r[m.currency] || '').toUpperCase() : 'EUR', balance: bal == null ? null : Math.round(bal * 100) / 100 });
    });
    // Montants sans signe mais solde après chaque ligne : le sens se déduit de l'évolution du solde
    if (out.length > 1 && m.debit < 0 && m.credit < 0 && m.sens < 0 && out.every((x) => x.amount > 0 && x.balance != null)) signFromBalance(out);
    const unsigned = out.length > 2 && m.debit < 0 && m.credit < 0 && m.sens < 0 && out.every((x) => x.amount > 0);
    return { rows: out, skipped, delim, headerRow: h, header, map: m, unsigned, columns: header || (data[0] || []).map((_, j) => 'Colonne ' + (j + 1)) };
  }

  // ---------- Exports crypto (Bitstack et autres plateformes) ----------
  const CH = {
    type: ['type', 'operation', 'transaction', 'nature', 'sens', 'side', 'kind', 'categorie', 'category', 'action', 'libelle', 'description', 'label'],
    qty: ['quantite', 'quantity', 'qty', 'btc', 'sats', 'satoshi', 'crypto', 'volume', 'amount (btc', 'montant btc', 'montant en btc', 'received', 'recu'],
    eur: ['eur', '€', 'fiat', 'montant', 'amount', 'total', 'valeur', 'value', 'cost', 'cout', 'investi', 'spent', 'depense', 'paye'],
    price: ['prix', 'price', 'cours', 'rate', 'taux'],
    fee: ['frais', 'fee', 'commission'],
    asset: ['asset', 'actif', 'crypto', 'token', 'jeton', 'coin', 'symbol', 'symbole', 'ticker', 'devise', 'currency'],
    state: ['state', 'statut', 'status', 'etat'],
  };
  // Type d'opération → Achat, Vente, Gratuit (bonus : coût nul) ou Ignorer (retrait vers un portefeuille, dépôt d'euros…)
  function cryptoKind(v) {
    const s = strip(v);
    if (!s) return null;
    if (/(vente|vendre|sell|sale|cession|vendu)/.test(s)) return 'Vente';
    if (/(bonus|parrain|referral|cashback|reward|recompense|cadeau|gift|airdrop|offert|promo|staking|interet)/.test(s)) return 'Gratuit';
    if (/(retrait|withdraw|envoi|send|sent|transfert|transfer|sortie|depot|deposit|reception|receive|virement|frais|fee|envoy|recevoir|\brecu\b)/.test(s)) return 'Ignorer';
    if (/(achat|achet|buy|bought|purchase|dca|arrondi|round|recurr|programm|investissement|invest|epargne|ponctuel|instant|order|ordre)/.test(s)) return 'Achat';
    return null;
  }
  function readCrypto(text, opts) {
    const o = opts || {};
    const delim = o.delim || detectDelim(text);
    const rows = parseCSV(text, delim);
    const h = findHeader(rows);
    const header = h >= 0 ? rows[h] : null;
    const data = rows.slice(h + 1).filter((r) => r.length > 1);
    const sr = sentRecvMap(header);
    if (sr) return Object.assign(readSentRecv(header, data, sr), { delim, headerRow: h, header, map: sr, columns: header, fmt: 'recu-envoye' });
    const kr = krakenMap(header);
    if (kr) return Object.assign(readKraken(data, kr), { delim, headerRow: h, header, map: kr, columns: header, fmt: 'kraken' });
    const cols = Math.max(header ? header.length : 0, ...data.slice(0, 50).map((r) => r.length));
    const P = Array.from({ length: cols }, (_, j) => profile(data.slice(0, 300), j));
    const hs = Array.from({ length: cols }, (_, j) => strip(header ? header[j] : ''));
    const taken = new Set();
    const pick = (test, score) => { let b = -1, bs = -Infinity; for (let j = 0; j < cols; j++) if (!taken.has(j) && test(j)) { const sc = score(j); if (sc > bs) { bs = sc; b = j; } } if (b >= 0) taken.add(b); return b; };
    const map = {};
    map.date = pick((j) => P[j].dateRatio > 0.6, (j) => P[j].dateRatio + (has(hs[j], ['date']) ? 1 : 0) - j * 0.01);
    map.type = pick((j) => P[j].textLen > 1 && data.filter((r) => cryptoKind(r[j])).length / Math.max(1, data.length) > 0.6, (j) => (has(hs[j], CH.type) ? 2 : 0) - j * 0.01);
    map.fee = pick((j) => has(hs[j], CH.fee) && P[j].numRatio > 0.5, (j) => (/eur|€/.test(hs[j]) ? 1 : 0) - j * 0.01);
    map.price = pick((j) => has(hs[j], CH.price) && P[j].numRatio > 0.5, (j) => -j);
    // Quantité de crypto : titre (btc, quantité, sats) ou petits nombres à beaucoup de décimales
    const smallMany = (j) => data.filter((r) => { const v = String(r[j] || ''); const n = parseAmount(v, P[j].dec); return n != null && Math.abs(n) < 5 && /[.,]\d{5,}/.test(v); }).length / Math.max(1, data.length);
    map.qty = pick((j) => P[j].numRatio > 0.6 && (has(hs[j], CH.qty) && !/eur|€/.test(hs[j]) || smallMany(j) > 0.6), (j) => (has(hs[j], CH.qty) ? 2 : 0) + smallMany(j) - j * 0.01);
    map.eur = pick((j) => P[j].numRatio > 0.6 && !has(hs[j], ['solde', 'balance']) && (has(hs[j], CH.eur) || !header), (j) => (/eur|€|fiat/.test(hs[j]) ? 3 : 0) + (has(hs[j], CH.eur) ? 1 : 0) + P[j].decRatio - j * 0.01);
    // Colonne de la crypto : jamais une colonne qui ne contient que des monnaies (EUR…) ; à défaut, la paire (XRP/EUR) ou le titre « Quantité (XRP) »
    const symRatio = (j, f) => data.filter((r) => f(r[j])).length / Math.max(1, data.length), isSym = (v) => { const t = normSym(v); return t && !FIAT_SYM.test(t); };
    map.asset = pick((j) => has(hs[j], CH.asset) && P[j].numRatio < 0.2 && symRatio(j, isSym) > 0.2, (j) => symRatio(j, isSym) - j * 0.01);
    map.pair = pick((j) => /^(pair|paire|market|marche|produit|product|instrument)/.test(hs[j]) && symRatio(j, (v) => splitPair(v)[0]) > 0.5, (j) => -j);
    const headSym = (() => { const q = header && map.qty >= 0 ? String(header[map.qty]).match(/[(\s]([A-Za-z0-9]{3,6})\)?\s*$/) : null, t = q ? normSym(q[1]) : ''; return t && !FIAT_SYM.test(t) && /^[A-Z0-9]{3,6}$/.test(q[1]) ? t : ''; })();
    map.state = pick((j) => has(hs[j], CH.state), (j) => -j);
    Object.assign(map, o.map || {});
    const sats = map.qty >= 0 && /sat/.test(hs[map.qty]);
    const dateOrd = dateOrder(data.map((r) => r[map.date]));
    const out = []; let skipped = 0, apart = 0; // apart > 0 : les frais s'ajoutent au montant (quantité × prix = montant)
    data.forEach((r, src) => {
      const date = map.date >= 0 ? parseDate(r[map.date], dateOrd) : null;
      if (!date) { skipped++; return; }
      if (map.state >= 0 && SKIP_STATE.test(strip(r[map.state]))) { skipped++; return; }
      let q = map.qty >= 0 ? parseAmount(r[map.qty], P[map.qty].dec) : null; if (q != null && sats) q = q / 1e8;
      let eur = map.eur >= 0 ? parseAmount(r[map.eur], P[map.eur].dec) : null;
      const price = map.price >= 0 ? parseAmount(r[map.price], P[map.price].dec) : null;
      const fee = map.fee >= 0 ? Math.abs(parseAmount(r[map.fee], P[map.fee].dec) || 0) : 0;
      if (eur == null && q != null && price != null) eur = Math.abs(q) * price;
      let kind = map.type >= 0 ? cryptoKind(r[map.type]) : null;
      if (!kind) kind = (q != null && q < 0) || (eur != null && eur > 0 && q != null && q < 0) ? 'Vente' : 'Achat';
      if (q == null && eur == null) { skipped++; return; }
      if (kind === 'Achat' && fee > 0 && q && eur != null && price > 0) { const g = Math.abs(q) * price, e = Math.abs(eur); apart += Math.abs(g - e) < Math.abs(g - (e - fee)) ? 1 : -1; }
      out.push({ src, date, kind, q: q == null ? null : Math.abs(q), eur: eur == null ? null : Math.round(Math.abs(eur) * 100) / 100, fee: Math.round(fee * 100) / 100,
        asset: (map.asset >= 0 && isSym(r[map.asset]) ? normSym(r[map.asset]) : '') || (map.pair >= 0 ? splitPair(r[map.pair])[0] : '') || headSym, raw: map.type >= 0 ? String(r[map.type] || '') : '' });
    });
    return { rows: out, skipped, feeApart: apart > 0, delim, headerRow: h, header, map, columns: header || (data[0] || []).map((_, j) => 'Colonne ' + (j + 1)) };
  }
  // Fichier crypto plutôt que bancaire ? On regarde la STRUCTURE (titres de colonnes, quantités à 5+ décimales),
  // jamais les libellés : un relevé bancaire qui mentionne « Bitstack » reste un relevé bancaire.
  function looksCrypto(text) {
    const delim = detectDelim(text), rows = parseCSV(text, delim), h = findHeader(rows);
    if (h >= 0) {
      if (sentRecvMap(rows[h]) || krakenMap(rows[h])) return true;
      const hs = rows[h].map(strip);
      return hs.some((c) => /(\bbtc\b|\(btc\)|\bsats?\b|satoshi|crypto|quantit|quantity|\bcoin\b|\basset\b|\bfiat)/.test(c));
    }
    const data = rows.filter((r) => r.length > 1).slice(0, 100);
    if (!data.length) return false;
    const cols = Math.max(...data.map((r) => r.length));
    for (let j = 0; j < cols; j++) {
      const small = data.filter((r) => /^-?0[.,]\d{5,}$/.test(String(r[j] || '').trim())).length;
      if (small / data.length > 0.6) return true;
    }
    return false;
  }

  // ---------- Symboles de crypto (v31.1) ----------
  // Chaque opération garde SA crypto : jamais de repli silencieux sur le Bitcoin.
  const FIAT_SYM = /^(EUR|USD|GBP|CHF|CAD|AUD|JPY)$/;
  function normSym(v) {
    let t = String(v == null ? '' : v).trim().toUpperCase().replace(/\.(S|F|M|B|P|HOLD)$/, '');
    const K = { XBT: 'BTC', XXBT: 'BTC', XXRP: 'XRP', XETH: 'ETH', XLTC: 'LTC', XXLM: 'XLM', XXDG: 'DOGE', XDG: 'DOGE', XETC: 'ETC', XXMR: 'XMR', XZEC: 'ZEC', ETH2: 'ETH', ZEUR: 'EUR', ZUSD: 'USD', ZGBP: 'GBP', BITCOIN: 'BTC', ETHEREUM: 'ETH', RIPPLE: 'XRP' };
    if (K[t]) t = K[t];
    return /^[A-Z0-9]{2,10}$/.test(t) ? t : '';
  }
  // « XRP/EUR », « XXRPZEUR », « BTC-EUR » → [crypto, monnaie]
  function splitPair(v) {
    const t = String(v || '').trim().toUpperCase(), m = t.match(/^([A-Z0-9.]+)[/_\- ]([A-Z0-9.]+)$/) || t.match(/^(X[A-Z]{3})(ZEUR|ZUSD|ZGBP)$/) || t.match(/^([A-Z0-9]{2,}?)(USDT|USDC|EUR|USD|GBP|CHF)$/);
    return m ? [normSym(m[1]), normSym(m[2])] : ['', ''];
  }
  // ---------- Exports Kraken : « trades » et « ledgers » (v31.1) ----------
  function krakenMap(header) {
    const hs = (header || []).map((x) => strip(x).trim()), at = (n) => hs.indexOf(n);
    const base = { time: at('time'), type: at('type'), fee: at('fee'), id: at('txid'), ref: at('refid'), pair: at('pair'), cost: at('cost'), vol: at('vol'), asset: at('asset'), amount: at('amount') };
    if (base.time < 0 || base.type < 0 || base.fee < 0) return null;
    if (base.pair >= 0 && base.cost >= 0 && base.vol >= 0) return Object.assign(base, { kind: 'trades' });
    if (base.ref >= 0 && base.asset >= 0 && base.amount >= 0) return Object.assign(base, { kind: 'ledgers' });
    return null;
  }
  function readKraken(data, m) {
    const out = []; let skipped = 0;
    const cell = (r, j) => (j >= 0 ? String(r[j] == null ? '' : r[j]).trim() : ''), num = (r, j) => parseAmount(cell(r, j), '.') || 0;
    if (m.kind === 'trades') {
      data.forEach((r, src) => {
        const date = parisDay(cell(r, m.time), 'UTC'), [asset, cur] = splitPair(cell(r, m.pair)), q = Math.abs(num(r, m.vol)), cost = Math.abs(num(r, m.cost)), fee = cents(Math.abs(num(r, m.fee))), type = cell(r, m.type).toLowerCase();
        if (!date || !q || !asset) { skipped++; return; }
        const sell = type === 'sell', ok = cur === 'EUR' && (sell || type === 'buy');
        out.push({ src, date, kind: ok ? (sell ? 'Vente' : 'Achat') : 'Ignorer', q, eur: cur === 'EUR' ? cents(sell ? cost : cost + fee) : null, fee: ok ? fee : 0, asset, raw: ok ? (sell ? 'Vente Kraken' : 'Achat Kraken') : 'Échange contre ' + (cur || '?') + ' : à saisir à la main', id: cell(r, m.id) || undefined });
      });
      return { rows: out, skipped };
    }
    const G = new Map();
    data.forEach((r, src) => {
      const asset = normSym(cell(r, m.asset)), amt = num(r, m.amount), id = cell(r, m.ref), date = parisDay(cell(r, m.time), 'UTC');
      if (!date || !asset || (!amt && !num(r, m.fee))) { skipped++; return; }
      const k = id || 'l' + src; if (!G.has(k)) G.set(k, { src, id, date, type: cell(r, m.type).toLowerCase(), legs: [] });
      G.get(k).legs.push({ asset, amt, fee: Math.abs(num(r, m.fee)) });
    });
    G.forEach((g) => {
      const sum = (L) => L.reduce((a, x) => ({ asset: x.asset, amt: a.amt + x.amt, fee: a.fee + x.fee }), { amt: 0, fee: 0 });
      const syms = [...new Set(g.legs.filter((l) => !FIAT_SYM.test(l.asset)).map((l) => l.asset))], cash = g.legs.filter((l) => l.asset === 'EUR'), E = sum(cash);
      const row = (x) => out.push(Object.assign({ src: g.src, date: g.date, q: null, eur: null, fee: 0, asset: '', raw: g.type, id: g.id || undefined, kind: 'Ignorer' }, x));
      if (syms.length === 1 && cash.length) {
        const c = sum(g.legs.filter((l) => l.asset === syms[0]));
        if (c.amt > 0 && E.amt < 0) { const eur = -E.amt + E.fee; return row({ kind: 'Achat', asset: syms[0], q: c.amt - c.fee, eur: cents(eur), fee: cents(E.fee + c.fee * (-E.amt / c.amt)), raw: 'Achat Kraken' }); }
        if (c.amt < 0 && E.amt > 0) return row({ kind: 'Vente', asset: syms[0], q: -c.amt + c.fee, eur: cents(E.amt), fee: cents(E.fee), raw: 'Vente Kraken' });
      }
      syms.forEach((a) => { const c = sum(g.legs.filter((l) => l.asset === a)), gift = /(staking|earn|reward|dividend)/.test(g.type) && c.amt > 0 && syms.length === 1 && g.legs.length === 1; row({ asset: a, q: Math.abs(c.amt - c.fee), kind: gift ? 'Gratuit' : 'Ignorer', raw: gift ? 'Récompense Kraken' : g.type + (syms.length > 1 ? ' entre cryptos : à saisir à la main' : '') }); });
      if (!syms.length) row({ eur: cents(Math.abs(E.amt)) });
    });
    return { rows: out, skipped };
  }

  // ---------- Export « reçu / envoyé » (Bitstack, v30) ----------
  // Une ligne = ce qui entre (montant + monnaie ou jeton) et ce qui sort. Colonnes réelles de Bitstack :
  // Type, Date, Fuseau horaire, Montant reçu, Monnaie…, Montant envoyé, Monnaie…, Frais, Monnaie…, Description, Prix du jeton (×3), Adresse, Transaction, ID Externe
  const FIAT = /^(eur|usd|gbp|chf|€|\$)$/;
  function sentRecvMap(header) {
    const hs = (header || []).map((x) => strip(x).trim());
    const find = (rx, from) => { for (let j = from || 0; j < hs.length; j++) if (rx.test(hs[j])) return j; return -1; };
    const m = { inn: find(/^(montant re[cç]?u|received amount|amount received)/), out: find(/^(montant env|montant emis|sent amount|amount sent)/), date: find(/^date/), type: find(/^type/) };
    if (m.inn < 0 || m.out < 0 || m.date < 0) return null;
    const cur = (j) => (j >= 0 && /^(monnaie|devise|jeton|currency|token)/.test(hs[j + 1] || '') ? j + 1 : -1);
    m.innCur = cur(m.inn); m.outCur = cur(m.out);
    if (m.innCur < 0 || m.outCur < 0) return null;
    m.fee = find(/^(frais|fee)/); m.feeCur = cur(m.fee); m.desc = find(/^(description|libelle|label)/); m.tz = find(/^(fuseau|timezone)/);
    m.priceOut = find(/^prix du jeton.*(env|emis)/); m.priceIn = find(/^prix du jeton.*re[cç]?u/); m.id = find(/^(id externe|external id)/);
    return m;
  }
  // Heure GMT → jour en France (un achat du 31/12 à 23 h 30 GMT date du 1er janvier)
  function parisDay(v, tz) {
    const d = parseDate(v), t = String(v || '').match(/(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/);
    if (!d || !t || !/^(gmt|utc|z)?$/i.test(String(tz || '').trim())) return d;
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.UTC(+t[1], +t[2] - 1, +t[3], +t[4], +t[5]))); } catch (e) { return d; }
  }
  const cents = (x) => Math.round(x * 100) / 100;
  function readSentRecv(header, data, m) {
    const out = []; let skipped = 0;
    const cell = (r, j) => (j >= 0 ? String(r[j] == null ? '' : r[j]).trim() : '');
    const num = (r, j) => { const n = parseAmount(cell(r, j), '.'); return n == null ? null : Math.abs(n); };
    data.forEach((r, src) => {
      const date = parisDay(cell(r, m.date), cell(r, m.tz));
      const inn = num(r, m.inn), outA = num(r, m.out), inC = normSym(cell(r, m.innCur)), outC = normSym(cell(r, m.outCur));
      if (!date || (!inn && !outA)) { skipped++; return; }
      const inF = FIAT.test(strip(inC)), outF = FIAT.test(strip(outC)), desc = cell(r, m.desc), type = cell(r, m.type);
      let fee = num(r, m.fee) || 0; const pIn = num(r, m.priceIn), pOut = num(r, m.priceOut);
      if (fee && m.feeCur >= 0 && cell(r, m.feeCur) && !FIAT.test(strip(cell(r, m.feeCur)))) fee *= (outF ? pIn : pOut) || 0; // frais prélevés en crypto
      fee = cents(fee);
      let kind = 'Ignorer', q = null, eur = null, asset = '';
      if (inn && !inF && outA && outF) { kind = 'Achat'; q = inn; eur = outA; asset = inC; }          // montant débité, frais inclus
      else if (outA && !outF && inn && inF) { kind = 'Vente'; q = outA; asset = outC; eur = inn;
        if (pOut && fee && Math.abs(inn + fee - outA * pOut) < Math.abs(inn - outA * pOut)) eur = inn + fee; } // reçu net de frais → montant brut
      else if (inn && !inF && !outA) { q = inn; asset = inC; kind = [desc, type].some((x) => cryptoKind(x) === 'Gratuit') ? 'Gratuit' : 'Ignorer'; }
      else if (outA && !outF && !inn) { q = outA; asset = outC; }
      else { eur = inn || outA; }
      out.push({ src, date, kind, q, eur: eur == null ? null : cents(eur), fee, asset, raw: desc || type, id: cell(r, m.id) || undefined });
    });
    return { rows: out, skipped };
  }

  // ---------- Historique d'opérations de bourse (BoursoBank, Bourse Direct…, v30) ----------
  function stockKind(v, amount) {
    const s = strip(v);
    if (!s.trim()) return null;
    if (/annul/.test(s)) return 'Ignorer';
    if (/(taxe|\bttf\b|frais|droits? de garde|courtage|commission|prelev|impot)/.test(s)) return 'Ignorer';
    if (/(coupon|dividend|distribution)/.test(s)) return 'Dividende';
    if (/(vente|rachat|\bsell\b|cession)/.test(s)) return 'Vente';
    if (/(achat|souscription|\bbuy\b|purchase)/.test(s)) return 'Achat';
    if (/(\bvir|versement|depot|apport|deposit|retrait|withdraw)/.test(s)) return /(retrait|withdraw)/.test(s) || amount < 0 ? 'Ignorer' : 'Versement';
    return null;
  }
  const stockHead = (text) => { const delim = detectDelim(text), rows = parseCSV(text, delim), h = rows.slice(0, 40).findIndex((r) => r.length > 3 && r.some((c) => /\bisin\b/.test(strip(c)))); return { delim, rows, h, hs: h >= 0 ? rows[h].map((x) => strip(x).trim()) : [] }; };
  // Historique d'opérations : un titre de colonne « ISIN », une date, une quantité (jamais d'après les libellés)
  function looksStocks(text) { const { h, hs } = stockHead(text); return h >= 0 && hs.some((x) => /^date/.test(x)) && hs.some((x) => /(quantit|qte|quantity)/.test(x)) && !hs.some((x) => /support/.test(x)); }
  // Relevé de positions (aucune date d'achat) : reconnu pour expliquer quel fichier exporter
  function looksPositions(text) { const { h, hs } = stockHead(text); return h >= 0 && !hs.some((x) => /^date/.test(x)) && hs.some((x) => /(quantit|qte|quantity)/.test(x)) && hs.some((x) => /(buyingprice|pru|prix de revient)/.test(x)); }
  function readStocks(text, opts) {
    const o = opts || {}, H0 = stockHead(text); if (o.any && H0.h < 0) { H0.h = findHeader(H0.rows); H0.hs = (H0.rows[H0.h] || []).map((x) => strip(x).trim()); } // sans code ISIN : colonnes confirmées à l'écran
    const { delim, rows, hs } = H0, h = H0.h, header = rows[h] || [];
    const data = rows.slice(h + 1).filter((r) => r.length > 2), head = strip(rows.slice(0, Math.max(0, h)).map((r) => r.join(' ')).join(' '));
    const find = (...rx) => { for (const x of rx) { const j = hs.findIndex((c) => x.test(c)); if (j >= 0) return j; } return -1; };
    const map = Object.assign({ date: find(/^date (d')?oper/, /^date(?! (de )?valeur)/, /^date/), type: find(/^(operation|type d'operation|type|sens|nature)/), name: find(/^valeur$/, /^(libelle|nom|titre|instrument|designation|name)/),
      isin: find(/\bisin\b/), qty: find(/^(quantit|qte|quantity)/, /^(nombre|nb|parts|volume|shares)/), price: find(/^(cours|prix|price)/), net: find(/^montant net/, /^montant(?! brut)/, /^(net|amount|total)/, /^montant/), fee: find(/^(frais|courtage|commission|fee)/) }, o.map || {});
    const cell = (r, j) => (j >= 0 ? String(r[j] == null ? '' : r[j]).trim() : '');
    const dec = {}; ['qty', 'price', 'net', 'fee'].forEach((k) => { dec[k] = decimalOf(data.map((r) => cell(r, map[k]))); });
    const num = (r, k) => parseAmount(cell(r, map[k]), dec[k]), ord = dateOrder(data.map((r) => cell(r, map.date)));
    let out = [], skipped = 0;
    data.forEach((r, src) => {
      const date = parseDate(cell(r, map.date), ord), net = num(r, 'net'), q0 = num(r, 'qty'), pu = num(r, 'price'), raw = cell(r, map.type);
      if (!date) { skipped++; return; }
      const q = q0 ? Math.abs(q0) : null, gross = q != null && pu != null ? cents(q * pu) : null;
      let total = net != null ? cents(Math.abs(net)) : gross, kind = stockKind(raw, net || 0);
      const check = kind == null; if (check) kind = 'Ignorer';                                            // opération sur titres, etc. : à décider à la main
      if ((kind === 'Achat' || kind === 'Vente') && (q == null || total == null)) { skipped++; return; }
      if (total == null) { if (kind !== 'Ignorer') { skipped++; return; } total = 0; }
      // Frais = écart entre le montant net et quantité × cours ; le net du relevé est toujours respecté au centime
      let fee = map.fee >= 0 ? Math.abs(num(r, 'fee') || 0) : 0;
      if (!fee && gross != null && net != null) { const d = cents(kind === 'Achat' ? total - gross : gross - total); if (d > 0 && d <= Math.max(10, gross * 0.02)) fee = d; }
      const m = kind === 'Achat' ? cents(total - fee) : kind === 'Vente' ? cents(total + fee) : total;
      const isin = cell(r, map.isin).toUpperCase().replace(/\s/g, '');
      out.push({ src, date, kind, name: cell(r, map.name), isin: /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(isin) ? isin : '', q: kind === 'Achat' || kind === 'Vente' ? q : null, pu, m, fee: kind === 'Achat' || kind === 'Vente' ? cents(fee) : 0, raw, check });
    });
    // Ordre chronologique (le relevé va souvent du plus récent au plus ancien) : indispensable au prix de revient moyen
    if (out.length > 1 && out[0].date > out[out.length - 1].date) out.reverse();
    out = out.map((x, i) => [x, i]).sort((a, b) => (a[0].date < b[0].date ? -1 : a[0].date > b[0].date ? 1 : a[1] - b[1])).map((x) => x[0]);
    const env = /\bpea\b/.test(head) ? 'PEA' : /(compte.?titres|\bcto\b)/.test(head) ? 'CTO' : null;
    return { rows: out, skipped, delim, headerRow: h, header, columns: header, map, env };
  }
  const stockType = (name) => (/(\betf\b|ucits|\bmsci\b|ishares|lyxor|amundi|\bspdr\b|xtrackers|vanguard|\bs&p\b|stoxx|\btracker\b|easy)/i.test(name || '') ? 'ETF' : 'Action');

  // ---------- Avis d'opéré en PDF (BoursoBank et formats proches, v31.2) ----------
  // Texte extrait par pdf.js, une ligne par hauteur sur la page : on lit chaque avis par ses libellés, jamais par position de colonne.
  const AVIS_START = /^(achat|vente|souscription|rachat)( au)?( comptant)?( etr(anger)?)?$/;
  function looksAvis(text) { const t = strip(text); return /(achat|vente)( au)? comptant/.test(t) && /code isin/.test(t) && /cours execute/.test(t); }
  function readAvis(text) {
    const lines = String(text || '').split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean), blocks = [];
    lines.forEach((l, i) => { if (AVIS_START.test(strip(l))) blocks.push({ start: i, kind: /vente|rachat/.test(strip(l)) ? 'Vente' : 'Achat', raw: l }); else if (blocks.length) (blocks[blocks.length - 1].L = blocks[blocks.length - 1].L || []).push(l); });
    const num = (s) => parseAmount(s, ','), out = []; let skipped = 0;
    blocks.forEach((b, src) => {
      const L = b.L || [], T = L.join('\n'), S = strip(T);
      const isinM = T.match(/\b([A-Z]{2}[A-Z0-9]{9}\d)\b/), pu = num((S.match(/cours execute\s*:?\s*([\d .,]+)/) || [])[1]);
      const dl = L.find((l) => /\b\d{2}\/\d{2}\/\d{4}\b/.test(l)) || '', date = parseDate((dl.match(/\b\d{2}\/\d{2}\/\d{4}\b/) || [])[0], 'DMY');
      // Montants : ligne qui suit « Montant brut … Montant net » ; le premier est le brut, le dernier le net (la case « Frais » peut être vide)
      const hi = L.findIndex((l) => /montant brut/.test(strip(l))); let brut = null, net = null;
      if (hi >= 0) { const v = L.slice(hi + 1, hi + 3).join(' ').match(/-?\d[\d  .]*,\d{2}(?=\s*(eur|€))/gi) || []; if (v.length >= 2) { brut = Math.abs(num(v[0])); net = Math.abs(num(v[v.length - 1])); } }
      if (brut == null) { brut = num((S.match(/montant brut\s*:?\s*([\d .,]+)/) || [])[1]); net = num((S.match(/montant net[^:\d]*:?\s*([\d .,]+)/) || [])[1]); if (net == null) net = brut; }
      if (!date || !pu || brut == null) { skipped++; return; }
      // Quantité : le nombre qui suit la date, s'il est cohérent avec quantité × cours ≈ brut ; sinon le nombre du bloc qui l'est
      const ok = (q) => q > 0 && Math.abs(q * pu - brut) <= Math.max(0.05, brut * 0.005);
      const after = dl.split(/\b\d{2}\/\d{2}\/\d{4}\b/)[1] || '', qm = after.match(/^\s*([\d  ]*\d(?:,\d+)?)\s+(.*)$/);
      let q = qm && ok(num(qm[1])) ? num(qm[1]) : null;
      if (q == null) q = (T.match(/\d[\d  ]*(?:,\d+)?/g) || []).map(num).find(ok) || null;
      if (q == null && ok(Math.round(brut / pu))) q = Math.round(brut / pu);
      if (q == null) { skipped++; return; }
      let name = qm ? qm[2].replace(/\s*r[ée]f[ée]rence\s*:.*$/i, '').trim() : '';
      if (!name) { const il = L.findIndex((l) => /code isin/i.test(l)); name = il > 0 ? L[il - 1].replace(/\s*(type d'ordre|r[ée]f[ée]rence).*$/i, '').trim() : ''; }
      const fee = cents(Math.abs((net == null ? brut : net) - brut));
      out.push({ src, date, kind: b.kind, name, isin: isinM && /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(isinM[1]) ? isinM[1] : '', q, pu, m: cents(brut), fee, raw: b.raw.toUpperCase(), check: false });
    });
    const env = /\bpea\b/i.test(text) ? 'PEA' : /(compte.?titres|\bcto\b)/i.test(strip(text)) ? 'CTO' : null;
    return { rows: out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.src - b.src)), skipped, env, headerRow: -1, header: [], columns: [], map: {}, fmt: 'avis' };
  }

  // ---------- Opérations déjà présentes ----------
  // ops et movements : { d, p, t, q, m, pu, f, xid }. Renvoie, pour chaque opération, l'indice du mouvement déjà enregistré (ou -1).
  // Un mouvement ne sert qu'une fois : deux achats identiques le même jour restent deux achats.
  function matchOps(ops, movements) {
    const used = new Set(), res = ops.map(() => -1), day = (d) => Date.parse(d + 'T00:00:00Z') / 864e5;
    const gross = (x) => (x.q != null && x.pu != null ? x.q * x.pu : +x.m || 0);
    const money = (x) => [gross(x), gross(x) + (x.t === 'Vente' ? -1 : 1) * (+x.f || 0)];
    const near = (a, b) => money(a).some((x) => money(b).some((y) => Math.abs(x - y) < 0.021));
    const qRel = (a, b) => (a.q && b.q ? Math.abs(a.q - b.q) / Math.max(a.q, b.q) : null);
    const pass = (test) => ops.forEach((o, i) => { if (res[i] >= 0) return;
      const j = movements.findIndex((m, k) => !used.has(k) && m.p === o.p && m.t === o.t && test(o, m)); if (j >= 0) { used.add(j); res[i] = j; } });
    const ids = (o, m) => o.xid && m.xid;
    pass((o, m) => ids(o, m) && o.xid === m.xid);
    pass((o, m) => !ids(o, m) && m.d === o.d && (o.q == null || Math.abs((m.q || 0) - o.q) < 1e-9) && near(o, m));
    // saisies à la main : jour voisin, quantité ou montant arrondis
    pass((o, m) => { if (ids(o, m) || /^import/.test(m.n || '') && m.d !== o.d) return false; const dd = Math.abs(day(m.d) - day(o.d)), r = qRel(o, m);
      if (o.t === 'Dividende') return dd <= 3 && near(o, m);
      if (/^import/.test(m.n || '')) return r != null && r < 1e-6 && near(o, m);
      return dd <= 1 && (r != null ? r < 0.005 || (r < 0.05 && near(o, m)) : near(o, m)); });
    return res;
  }

  // ---------- Relevé d'un compte d'épargne (Livret A, LDDS…) ----------
  const strip2 = (x) => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  // Nature d'une ligne vue depuis le livret : intérêts, virement avec le compte courant, versement ou retrait
  function savingKind(label, amount) {
    const l = strip2(label);
    if (/interet|remuneration|capitalisation|interets crediteurs/.test(l)) return 'Intérêts';
    if (/\bvir\b|virement|vir\.|\bvrt\b|transfert/.test(l)) return 'Transfert';
    return amount >= 0 ? 'Dépôt' : 'Retrait';
  }
  // Relevé d'épargne ? (titre du relevé ou majorité de virements / intérêts)
  function looksSaving(text) {
    // seulement l'en-tête du relevé (lignes AVANT la ligne de titres des colonnes), jamais les libellés des opérations
    const t = String(text || ''), h = findHeader(parseCSV(t, detectDelim(t)));
    if (h <= 0) return false;
    const head = strip2(t.split(/\r?\n/).slice(0, Math.min(h, 3)).join(' '));
    if (/livret|ldds|\blep\b|compte sur livret|epargne|\bpel\b|\bcel\b/.test(head) && !/compte (courant|de depot|cheque)/.test(head)) return true;
    return false;
  }
  // Soldes du relevé : ordre chronologique cohérent avec la colonne « Solde », solde de départ et solde final
  function balanceInfo(rows) {
    const R = (rows || []).filter((r) => r && r.balance != null);
    if (R.length < 1 || R.length !== rows.length) return null;
    const score = (L) => { let ok = 0; for (let i = 1; i < L.length; i++) if (Math.abs(L[i - 1].balance + L[i].amount - L[i].balance) < 0.011) ok++; return ok; };
    const asc = rows.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const cands = [rows.slice(), rows.slice().reverse(), asc].filter((L) => L[0].date <= L[L.length - 1].date);
    let best = null, bs = -1; cands.forEach((L) => { const sc = score(L); if (sc > bs) { bs = sc; best = L; } });
    if (!best || (best.length > 1 && bs < (best.length - 1) * 0.8)) return null;
    const round = (x) => Math.round(x * 100) / 100;
    return { opening: round(best[0].balance - best[0].amount), closing: best[best.length - 1].balance, from: best[0].date, to: best[best.length - 1].date };
  }

  // ---------- Relevé d'assurance-vie (v28.2) : opérations ou situation (valeur de chaque support) ----------
  // Nature d'une ligne : versement, rachat, arbitrage, frais (dont prélèvements sociaux), intérêts (participation aux bénéfices)
  function lifeKind(label, amount) {
    const l = strip2(label);
    if (/arbitrage|desinvest|reinvest|reallocation|reorientation|switch|transfert (entre|inter) ?supports?|changement de support/.test(l)) return 'Arbitrage';
    if (/prelevements? sociaux|\bcsg\b|\bcrds\b|frais|commission|droits? d.entree|chargement|cotisation (de )?gestion/.test(l)) return 'Frais';
    if (/participation aux benefices|\bpb\b|revalorisation|interets?|remuneration|rendement|attribution de benefices|dividende|coupon|loyers? (de )?scpi/.test(l)) return 'Intérêts';
    if (/rachat|retrait|remboursement partiel|capital verse au beneficiaire/.test(l)) return 'Retrait';
    if (/versement|prime|cotisation|apport|souscription|investissement initial|adhesion/.test(l)) return 'Dépôt';
    return amount >= 0 ? 'Dépôt' : 'Retrait';
  }
  // Sens d'une ligne d'arbitrage : « out » = le support est vendu, « in » = il reçoit l'argent
  function lifeLeg(label, amount) { const l = strip2(label);
    if (amount < 0 || /desinvest|sortie|vente|cession|depuis|origine/.test(l)) return 'out'; return 'in'; }
  // Relevé d'assurance-vie ? (seulement l'en-tête du relevé, ou les titres des colonnes)
  function looksLife(text) {
    const t = String(text || ''), rows = parseCSV(t, detectDelim(t)), h = findHeader(rows);
    const head = strip2(t.split(/\r?\n/).slice(0, Math.max(1, Math.min(h, 4))).join(' ')), hdr = h >= 0 ? strip2(rows[h].join(' ')) : '';
    return /assurance.?vie|contrat d.assurance|\badhesion\b|unites? de compte|fonds (en )?euros?/.test(head) || /\bsupport\b|unite de compte|valeur liquidative/.test(hdr);
  }
  const LH = { support: ['support', 'fonds', 'isin', 'placement', 'unite de compte', 'libelle du support', 'nom du support'], units: ['nombre de parts', 'nb parts', 'parts', 'quantite', 'nombre d.unites', 'unites'],
    vl: ['valeur liquidative', 'vl', 'cours', 'prix de la part', 'valeur de la part'], value: ['montant', 'valorisation', 'encours', 'epargne atteinte', 'valeur de rachat', 'valeur atteinte', 'valeur', 'solde'],
    label: ['operation', 'libelle', 'nature', 'type', 'mouvement', 'description'] };
  function lifeCols(header) { const hs = (header || []).map((x) => strip2(x)), find = (words, not) => hs.findIndex((h) => words.some((w) => new RegExp('(^|[^a-z])' + w + '([^a-z]|$)').test(h)) && !(not || []).some((w) => h.includes(w)));
    const support = find(LH.support, ['date']), units = find(LH.units), vl = find(LH.vl, ['date']), label = find(LH.label, ['date', 'support']);
    const value = hs.findIndex((h, j) => j !== vl && j !== units && j !== support && LH.value.some((w) => h.includes(w)) && !/liquidative|de la part|date/.test(h));
    return { support, units, vl, value, label }; }
  function readLife(text, opts) {
    const o = opts || {}, t = String(text || ''), delim = o.delim || detectDelim(t), rows = parseCSV(t, delim), h = findHeader(rows), header = h >= 0 ? rows[h] : null;
    const c = Object.assign(lifeCols(header), o.cols || {}), dec = (v) => parseAmount(v);
    const data = rows.slice(h + 1).filter((r) => r.length > 1), dateOrd = dateOrder(data.map((r) => r.find((x) => parseDate(x)) || ''));
    const hasDateCol = header ? header.some((x, j) => /date/.test(strip2(x)) && data.filter((r) => parseDate(r[j], dateOrd)).length >= Math.max(1, data.length * 0.6)) : false;
    const headDate = (() => { for (const line of t.split(/\r?\n/).slice(0, Math.max(1, h))) { const m = line.match(/(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}|\d{4}-\d{2}-\d{2})/); if (m) { const d = parseDate(m[1], 'dmy'); if (d) return d; } } return null; })();
    // Situation : un support par ligne et sa valeur, sans colonne de dates (date en tête du relevé)
    if (c.support >= 0 && c.value >= 0 && !hasDateCol) {
      const positions = data.map((r, src) => ({ src, support: String(r[c.support] || '').replace(/\s+/g, ' ').trim(), value: dec(r[c.value]), units: c.units >= 0 ? dec(r[c.units]) : null, vl: c.vl >= 0 ? dec(r[c.vl]) : null }))
        .filter((x) => x.support && x.value != null && !/^total/.test(strip2(x.support)));
      return { mode: 'situation', date: headDate, positions, cols: c, header, columns: header || [] };
    }
    const B = readBank(t, Object.assign({}, o, { delim }));
    const ops = B.rows.map((r) => { const label = c.label >= 0 && c.label !== B.map.label ? [r.raw[c.label], r.label].filter(Boolean).join(' · ') : r.label;
      const support = c.support >= 0 ? String(r.raw[c.support] || '').replace(/\s+/g, ' ').trim() : '', units = c.units >= 0 ? dec(r.raw[c.units]) : null;
      const kind = lifeKind(label, r.amount); return { src: r.src, date: r.date, label, amount: r.amount, support, units: units == null ? null : Math.abs(units), kind, leg: kind === 'Arbitrage' ? lifeLeg(label, r.amount) : null }; });
    return { mode: 'ops', ops, cols: c, map: B.map, header, columns: B.columns, skipped: B.skipped, date: headDate };
  }
  // Arbitrages : les lignes « sortie » et « entrée » d'une même date sont appariées (le total doit concorder à 1 € près)
  function lifePairArbitrages(legs) {
    const byDate = {}; (legs || []).forEach((x, i) => { (byDate[x.date] = byDate[x.date] || []).push(Object.assign({ i }, x)); });
    const out = [], bad = [];
    Object.keys(byDate).sort().forEach((d) => { const L = byDate[d], O = L.filter((x) => x.leg === 'out'), I = L.filter((x) => x.leg === 'in');
      const so = O.reduce((a, x) => a + Math.abs(x.amount), 0), si = I.reduce((a, x) => a + Math.abs(x.amount), 0);
      if (!O.length || !I.length || Math.abs(so - si) > 1) { L.forEach((x) => bad.push(x.i)); return; }
      // chaque entrée est financée par les sorties, au prorata
      I.forEach((x) => O.forEach((y) => out.push({ date: d, from: y.support, to: x.support, amount: Math.round(Math.abs(x.amount) * Math.abs(y.amount) / so * 100) / 100,
        unitsOut: y.units != null ? Math.round(y.units * Math.abs(x.amount) / si * 1e6) / 1e6 : null, unitsIn: x.units != null ? Math.round(x.units * Math.abs(y.amount) / so * 1e6) / 1e6 : null, src: [y.i, x.i] }))); });
    return { arbitrages: out, bad };
  }

  const api = { looksPlainText, textLine, looksAvis, readAvis, normSym, splitPair, readStocks, looksStocks, looksPositions, stockKind, stockType, matchOps, lifeKind, lifeLeg, looksLife, readLife, lifePairArbitrages, savingKind, looksSaving, balanceInfo, balanceBreaks, decode, parseCSV, detectDelim, parseAmount, parseDate, dateOrder, findHeader, mapBank, readBank, readCrypto, cryptoKind, looksCrypto, parisDay, decimalOf };
  root.CsvImp = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
