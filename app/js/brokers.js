/* Patrimeo — documents propres à un courtier, quand la lecture générale par colonnes ne suffit pas :
   avis d'opéré, coupons, exports CSV particuliers. Fonctions pures, testées dans tests/brokers.test.js.
   Résultat identique à CsvImp.readStocks : { rows: [{ date, kind, name, isin, q, pu, m (hors frais), fee, raw, check }], env, label }.
   Un document n'est reconnu que par ses libellés propres. Une ligne incomplète est comptée dans « skipped », jamais complétée au hasard. */
(function (root) {
  'use strict';
  const C = root.CsvImp || (typeof require !== 'undefined' ? require('./csvimport.js') : null), T = root.PdfTab || (typeof require !== 'undefined' ? require('./pdftable.js') : null);
  const strip = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ').trim();
  const cents = (x) => Math.round(x * 100) / 100, r8 = (x) => Math.round(x * 1e8) / 1e8;
  const ISIN = /\b([A-Z]{2}[A-Z0-9]{9}\d)\b/, AMT = '[-+−]?\\s?(?:\\d{1,3}(?:[ .]\\d{3})+|\\d+)(?:[.,]\\d+)?';
  const num = (s) => (s == null ? null : C.parseAmount(String(s).trim()));
  const day = (s) => { const m = String(s || '').match(/\d{1,2}[/.-]\d{1,2}[/.-]\d{4}|\d{4}-\d{2}-\d{2}/); return m ? C.parseDate(m[0]) : null; };
  const envOf = (t) => (/\bpea\b/i.test(t) ? 'PEA' : /compte.?titres|\bcto\b/.test(strip(t)) ? 'CTO' : null);
  const eurs = (l) => (String(l).match(new RegExp(AMT + '\\s?(?:EUR|€)', 'g')) || []).map((x) => Math.abs(num(x)));
  // Opération complète : total = montant débité ou crédité, fee = frais compris dans ce total
  function trade(o) {
    const sell = o.kind === 'Vente', fee = cents(Math.abs(o.fee || 0)), m = cents(sell ? o.total + fee : o.total - fee);
    if (!o.date || !(o.q > 0) || !(o.total > 0) || !(m > 0)) return null;
    return { date: o.date, kind: o.kind, name: (o.name || '').trim(), isin: o.isin || '', q: r8(o.q), pu: m / o.q, m, fee, raw: o.raw || '', check: false };
  }
  const coupon = (o) => (o.date && o.m > 0 ? { date: o.date, kind: 'Dividende', name: (o.name || '').trim(), isin: o.isin || '', q: null, pu: null, m: cents(o.m), fee: 0, raw: o.raw || 'Dividende', check: false } : null);
  const aside = (o) => ({ date: o.date, kind: 'Ignorer', name: o.name || '', isin: o.isin || '', q: null, pu: null, m: cents(Math.abs(o.m || 0)), fee: 0, raw: o.raw, check: true });
  const pack = (L, label, env, x) => { const rows = L.filter(Boolean); return Object.assign({ rows, skipped: L.length - rows.length, label, env, other: 0 }, x); };
  const blocks = (L, start) => { const B = []; L.forEach((l) => { if (start(l)) B.push([l]); else if (B.length) B[B.length - 1].push(l); }); return B; };

  // ---------- BoursoBank ----------
  const B_START = /^(achat|vente|souscription|rachat|reprise)\b.*\b(comptant|sicav|f\.?c\.?p|opc|opcvm)\b/;
  function boursoAvis(L, text) {
    return pack(blocks(L, (l) => B_START.test(strip(l)) && !/\d/.test(l)).map((B) => {
      const S = B.map(strip), kind = /^(vente|rachat|reprise)/.test(S[0]) ? 'Vente' : 'Achat', dl = B.find((l) => /^\d{2}\/\d{2}\/\d{4}\b/.test(l)) || '';
      const m = dl.match(/^\S+\s+((?:\d{1,3}(?: \d{3})+|\d+)(?:,\d+)?)\s+(.*)$/), i = S.findIndex((l) => /montant net au (debit|credit)/.test(l)); if (!m || i < 0) return null;
      let net = null; for (let k = i; k < i + 3 && net == null; k++) { const v = eurs(B[k] || ''); if (v.length) net = v[v.length - 1]; }
      const f = S.findIndex((l) => /montant total des frais/.test(l)); let fee = null;
      if (f >= 0) { const v = eurs(B[f + 1] || ''); if (v.length) fee = v[v.length - 1]; } else { const v = eurs(B[i + 1] || ''); if (v.length > 1) fee = Math.abs(net - v[0]); }
      if (fee == null) return null;
      return trade({ kind, date: day(dl), q: num(m[1]), name: m[2].replace(/\s*r[ée]f[ée]rence\s*:.*$/i, ''), isin: (B.join(' ').match(/Code ISIN\s*:\s*([A-Z0-9]{12})/) || [])[1], total: net, fee, raw: B[0] });
    }), 'Avis d\'opéré', envOf(text));
  }
  const boursoCoupons = (L, text) => pack(L.filter((l) => /^\d{2}\/\d{2}\/\d{4} /.test(l) && /\([A-Z]{2}[A-Z0-9]{9}\d\)/.test(l)).map((l) => {
    const m = l.match(/^(\S+) ([\d ]+(?:,\d+)?) (.+?) \(([A-Z0-9]{12})\)(.*)$/), v = m ? m[5].match(/(?:\d{1,3}(?: \d{3})+|\d+),\d{2}/g) : null; return v ? coupon({ date: day(m[1]), name: m[3], isin: m[4], m: num(v[v.length - 1]), raw: 'Coupon' }) : null; }), 'Relevé de coupons', envOf(text));

  // ---------- Fortuneo ----------
  function fortuneo(L, text) {
    const out = [], coup = /encaissement (de dividende|coupon|des dividendes)/.test(strip(text)); let name = '', isin = '', date = null, o = {};
    const ost = text.match(/souscription de ([\d ]+) titre\(s\) (.+?)\s*\(([A-Z0-9]{12})\)/), net = text.match(/montant net de\s*:\s*-\s?([\d ]+,\d{2}) EUR/i); // opération sur titres
    if (ost && net) return pack([trade({ kind: 'Achat', date: C.parseDate((text.match(/^Au (\d{1,2}(?:er)? \S+ \d{4})/m) || [])[1]), q: num(ost[1]), name: ost[2], isin: ost[3], total: num(net[1]), fee: 0, raw: 'Souscription' })], 'Avis d\'opéré', envOf(text));
    L.forEach((l) => { const s = strip(l), h = l.match(/^(.*?)\s*\(([A-Z]{2}[A-Z0-9]{9}\d)\)/), d = l.match(/^\d{2}[-/]\d{2}[-/]\d{4}/); let m;
      if (h) { isin = h[2]; name = h[1].replace(/^[^A-Za-z]*\s*(?:n\s+)?(?:[A-Za-zÉé]+\s*:\s*|ACTION\s+|TRACKER\s+|OPCVM\s+)?/, ''); if (coup) { date = null; o = {}; } }
      if (d) { date = day(d[0]); if (!coup) o = {}; }
      if (/^(?:.* )?taxe transaction financiere/.test(s)) o.ttf = true;
      if (o.ttf && o.tv == null && (m = l.match(new RegExp('^(?:Montant de la TTF\\s*:?\\s*)?(' + AMT + ')$'))) && /,\d{2}$/.test(m[1])) { o.tv = num(m[1]); out.push(aside({ date, name, isin, m: o.tv, raw: 'Taxe sur les transactions financières' })); }
      if ((m = s.match(/\bsens (achat|vente|souscription|rachat)/))) o.kind = /vente|rachat/.test(m[1]) ? 'Vente' : 'Achat';
      if ((m = l.match(/Quantité ((?:\d{1,3}(?: \d{3})+|\d+)(?:,\d+)?)/))) o.q = num(m[1]);
      if (/^montant brut/.test(s)) o.brut = eurs(l)[0];
      if (/montant net/.test(s)) { const v = eurs(l)[0]; if (coup) out.push(coupon({ date, name, isin, m: v, raw: 'Dividende' })); else if (o.kind) { out.push(o.brut == null ? null : trade({ kind: o.kind, date, q: o.q, name, isin, total: v, fee: Math.abs(v - o.brut), raw: o.kind })); } } });
    return pack(out, coup ? 'Avis de dividende' : 'Avis d\'opéré', envOf(text));
  }

  // ---------- Bourse Direct ----------
  function bourseDirect(L, text, bank) {
    const kinds = /^(\d{2}\/\d{2}\/\d{4}) +(ACHAT|VENTE|SOUSCRIPTION|RACHAT|COUPONS?|DIVIDENDES?|INVESTISSEMENT|VIREMENT|RETRAIT|TAXE)\b(.*)$/;
    return pack(blocks(L, (l) => kinds.test(l)).map((B) => { const m = B[0].match(kinds), rest = m[3], date = day(m[1]), x = B.join('\n'), g = (k) => { const v = x.match(new RegExp('(?:^|\\s)' + k + '\\s*:\\s*([-+]?[\\d ]+(?:,\\d+)?)')); return v ? Math.abs(num(v[1])) : null; };
      const isin = (rest.match(ISIN) || [])[1] || '', tail = isin ? rest.slice(rest.indexOf(isin) + 12).trim() : rest.trim(), last = (tail.match(/(?:\d{1,3}(?: \d{3})+|\d+),\d{2}$/) || [])[0], name = tail.replace(/\s*(?:\d{1,3}(?: \d{3})+|\d+),\d{2}$/, '');
      if (/^(ACHAT|VENTE|SOUSC|RACHAT)/.test(m[2])) { const kind = /^(VENTE|RACHAT)/.test(m[2]) ? 'Vente' : 'Achat', brut = g('BRUT'), fee = cents((g('COURTAGE') || 0) + (g('TVA') || 0) + (g('TAXE ETRANG') || 0)); if (brut == null) return null;
        const total = cents(kind === 'Achat' ? brut + fee : brut - fee); if (!last || !new RegExp('(^|\\D)' + total.toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, ' ?') + '$').test(tail)) return null; // le montant passé au compte doit concorder
        return trade({ kind, date, q: g('QUANTITE'), name, isin, total, fee, raw: B[0].slice(11).split(isin)[0].trim() }); }
      if (/^(COUPON|DIVID)/.test(m[2])) return last ? coupon({ date, name, isin, m: num(last), raw: 'Coupon' }) : null;
      if (/^TAXE/.test(m[2])) return last ? aside({ date, name: 'Taxe sur les transactions financières', isin, m: num(last), raw: 'Taxe' }) : null;
      const v = num(last), b = (bank || []).find((r) => r.date === date && Math.abs(Math.abs(r.amount) - v) < 0.005), inn = b ? b.amount > 0 : /^INVEST/.test(m[2]);
      return v ? (inn ? { date, kind: 'Versement', name: '', isin: '', q: null, pu: null, m: v, fee: 0, raw: 'Versement', check: false } : aside({ date, m: v, raw: 'Virement à vérifier' })) : null; }), 'Avis d\'opération', envOf(text));
  }

  // ---------- Caisse d'Épargne, Banque Populaire (même document) ----------
  function bpce(L, text) {
    return pack(blocks(L, (l) => /nature de l'?op.?.?ration\s*:/.test(strip(l))).map((B) => { const x = B.join('\n'), g = (k) => (x.match(new RegExp(k + '\\s*:\\s*([^\\n]+)', 'i')) || [])[1] || '', kind = /vente|rachat/i.test(B[0]) ? 'Vente' : /achat|souscription/i.test(B[0]) ? 'Achat' : null;
      const last = (k) => { const l = B.find((y) => k.test(y)) || '', v = l.match(/(?:\d{1,3}(?:[ .]\d{3})+|\d+),\d{2}$/); return v ? num(v[0]) : null; }, brut = last(/^MONTANT BRUT/i), net = last(/^NET PASS/i);
      return kind && brut != null && net != null ? trade({ kind, date: day(g("DATE ET HEURE D'EX.?.?CUTION")), q: num(g('QUANTITE')), name: g('LIBELL.?.? DE LA VALEUR'), isin: (g('CODE VALEUR').match(ISIN) || [])[1], total: net, fee: Math.abs(net - brut), raw: B[0].replace(/^.*?:\s*/, '') }) : null; }), 'Avis d\'opéré', envOf(text));
  }

  // ---------- Trade Republic ----------
  function trAvis(L, text) {
    const s = strip(text), div = /dividende en especes/.test(s), isin = (text.match(new RegExp('ISIN\\s*:?\\s*([A-Z]{2}[A-Z0-9]{9}\\d)')) || text.match(ISIN) || [])[1] || '', P = L.findIndex((l) => /^(position|intitule) quantite/.test(strip(l)));
    const k = L.findIndex((l) => /^compte.*date de (valeur|paiement) montant/.test(strip(l))), end = k >= 0 ? L[k + 1] || '' : '', v = eurs(end), total = v.length ? v[v.length - 1] : null;
    if (div) { const name = (L[P + 1] || '').replace(new RegExp('\\s+' + AMT + ' [A-Z]{3}.*$'), ''); return pack([coupon({ date: day(end), name, isin, m: total, raw: 'Dividende' })], 'Avis de dividende', 'CTO'); }
    const line = L.slice(P + 1, P + 4).find((l) => /\d\s*(?:titre\(s\)\s*)?\d[\d ]*[.,]\d+ EUR .*EUR$/.test(l)) || '', m = line.match(/^(.*?)\s+((?:\d{1,3}(?: \d{3})+|\d+)(?:[.,]\d+)?)\s*(?:titre\(s\)|unit\.)?\s+((?:\d{1,3}(?: \d{3})+|\d+)(?:[.,]\d+)?) EUR ((?:\d{1,3}(?: \d{3})+|\d+)[.,]\d{2}) EUR$/);
    const kind = /\bvente le\b/.test(s) ? 'Vente' : 'Achat', dt = (s.match(/(?:achat|vente|programme) le (\d{2}[/.]\d{2}[/.]\d{4})/) || [])[1];
    return pack([m && total != null ? trade({ kind, date: day(dt), q: num(m[2]), name: m[1], isin, total, fee: Math.abs(total - num(m[4])), raw: kind }) : null], 'Avis d\'opéré', /\bpea\b/i.test(text) ? 'PEA' : 'CTO');
  }

  // ---------- Degiro : relevé de transactions ----------
  function degiro(L, text) {
    return pack(L.filter((l) => /^\d{2}-\d{2}-\d{4} \d{2}:\d{2} /.test(l) && ISIN.test(l)).map((l) => { const isin = l.match(ISIN)[1], i = l.indexOf(isin), name = l.slice(17, i).trim(), tail = l.slice(i + 12).trim().replace(/^(?:[A-Z]{3,4}\s+){0,2}/, '');
      const A = []; const rx = new RegExp('(' + AMT + ')\\s([A-Z]{3})\\b', 'g'); let first = tail.search(/[A-Z]{3}\b/), head = tail.slice(0, first).trim().split(/\s+/), rest = tail.slice(first + 3), m; const cur = tail.slice(first, first + 3);
      while ((m = rx.exec(rest))) A.push([Math.abs(num(m[1])), m[2]]); const loc = A[0], E = A.filter((a) => a[1] === 'EUR'); if (!loc || !E.length || !/EUR$/.test(tail)) return null; // compte tenu dans une autre monnaie : jamais lu comme des euros
      let q = null; for (let k = 1; k < head.length; k++) { const a = num(head.slice(0, k).join(' ')), p = num(head.slice(k).join(' ')); if (a && p && Math.abs(Math.abs(a) * p - loc[0]) <= Math.max(0.02, loc[0] * 0.002)) { q = a; break; } }
      if (q == null) return null; const gross = E[0][0], total = E[E.length - 1][0];
      return trade({ kind: q < 0 ? 'Vente' : 'Achat', date: day(l), q: Math.abs(q), name, isin, total, fee: Math.abs(total - gross), raw: cur === 'EUR' ? '' : 'Coté en ' + cur }); }), 'Transactions', envOf(text));
  }

  // ---------- Revolut : confirmation d'ordre ----------
  const revolut = (L, text) => pack(L.filter((l) => /\b(Buy|Sell)\b/.test(l) && ISIN.test(l)).map((l) => { const isin = l.match(ISIN)[1], m = l.slice(l.indexOf(isin) + 12).match(/^\s*(Buy|Sell)\s+([\d.,]+)\s+€([\d.,]+)\s+€([\d.,]+)/), f = text.match(/Total Fee charged\s+€([\d.,]+)/i), n = (x) => C.parseAmount(x, '.');
    if (!m || !f) return null; const sell = m[1] === 'Sell', g = n(m[4]), fee = n(f[1]), name = l.slice(0, l.indexOf(isin)).trim().replace(/^\S+\s+/, ''), e = (text.match(/Execution details[\s\S]*?(\d{1,2} [A-Z][a-z]{2} \d{4})/) || [])[1];
    return trade({ kind: sell ? 'Vente' : 'Achat', date: C.parseDate(e), q: n(m[2]), name, isin, total: cents(sell ? g - fee : g + fee), fee, raw: m[1] === 'Sell' ? 'Vente' : 'Achat' }); }), 'Confirmation d\'ordre', 'CTO');

  // ---------- Relevé de compte d'un courtier : les titres sont décrits dans le libellé ----------
  // rows : lignes de readBank ; head : en-tête du relevé. null si aucun achat ni vente n'y est décrit.
  function fromLabels(rows, head) {
    const titres = /\bpea\b|compte.?titres|liquidites/.test(strip(head)), out = []; let n = 0, other = 0;
    (rows || []).forEach((r) => { const l = r.label, isin = (l.match(ISIN) || [])[1] || '', amt = Math.abs(r.amount); let m;
      const add = (kind, q, name) => { n++; out.push(trade({ kind, date: r.date, q, name, isin, total: amt, fee: 0, raw: kind })); };
      if ((m = l.match(/(Savings plan execution|Buy trade|Sell trade|Ex[ée]cution.*?|Achat|Vente)\s+([A-Z]{2}[A-Z0-9]{9}\d)\s+(.+?),\s*quantit(?:y|é)\s*:\s*([\d.]+)/i))) return add(/sell|vente/i.test(m[1]) ? 'Vente' : 'Achat', num(m[4]), m[3]);
      if ((m = l.match(/\b(Achat|Vente) ([\d ]+(?:,\d+)?) (.+?)@([\d., ]+) ([A-Z]{3}) \(([A-Z0-9]{12})\)/))) return m[5] === 'EUR' ? add(m[1], num(m[2]), m[3]) : out.push(aside({ date: r.date, name: m[3], isin: m[6], m: amt, raw: m[1] + ' en ' + m[5] }));
      if (isin && /dividend/i.test(l) && r.amount > 0 && !/imp[oô]t|tax/i.test(l)) { n++; out.push(coupon({ date: r.date, name: l.replace(/.*Dividend\w* for ISIN\s*/i, '').replace(isin, '').replace(/dividendes?|·/gi, '').trim() || isin, isin, m: amt })); return; }
      if (titres && (m = l.match(/^(ACHAT|VENTE) ((?:\d{1,3}(?: \d{3})+|\d+)(?:,\d+)?) (.+)$/i))) return add(/vente/i.test(m[1]) ? 'Vente' : 'Achat', num(m[2]), m[3]);
      if (titres && (m = l.match(/^DIVIDENDE (?:[\d ]+(?:,\d+)? )?(.+)$/i)) && r.amount > 0) { n++; out.push(coupon({ date: r.date, name: m[1], m: amt })); return; }
      if (titres && /\bpea\b/.test(strip(head)) && /^(versement|virement)/i.test(l) && r.amount > 0) { out.push({ date: r.date, kind: 'Versement', name: '', isin: '', q: null, pu: null, m: amt, fee: 0, raw: 'Versement', check: false }); return; }
      if (isin || titres) out.push(aside({ date: r.date, name: l.slice(0, 60), isin, m: amt, raw: 'À vérifier' })); else other++; });
    return n ? pack(out, 'Opérations sur titres', envOf(head), { other }) : null;
  }

  // ---------- Exports CSV particuliers ----------
  function csv(text) {
    const delim = C.detectDelim(text), R = C.parseCSV(text, delim), i = R.slice(0, 15).findIndex((r) => r.length > 6 && r.some((c) => /^(datetime|code isin|isin)$/.test(strip(c)))); if (i < 0) return null;
    const H = R[i].map(strip), at = (...rx) => { for (const x of rx) { const j = H.findIndex((h) => x.test(h)); if (j >= 0) return j; } return -1; }, D = R.slice(i + 1).filter((r) => r.length > 3), g = (r, j) => (j >= 0 ? r[j] || '' : '');
    if (H.includes('asset_class') && H.includes('transaction_id')) { // Trade Republic, export des transactions
      const c = {}; ['date', 'category', 'type', 'asset_class', 'name', 'symbol', 'shares', 'amount', 'fee', 'tax', 'currency', 'description'].forEach((k) => { c[k] = H.indexOf(k); }); const n = (r, k) => C.parseAmount(g(r, c[k]), '.') || 0; let other = 0;
      const L = []; D.forEach((r) => { const t = g(r, c.type), cls = g(r, c.asset_class), date = day(g(r, c.date)), isin = (g(r, c.symbol).match(ISIN) || [])[1] || '', name = g(r, c.name), o = { date, name, isin, m: n(r, 'amount') };
        if (cls === 'CRYPTO') return L.push(aside(Object.assign(o, { raw: 'Crypto, à ajouter à la main' })));
        if ((t === 'BUY' || t === 'SELL') && g(r, c.currency) === 'EUR') { const k = t === 'SELL' ? 'Vente' : 'Achat', fee = Math.abs(n(r, 'fee')) + Math.max(0, -n(r, 'tax')), a = Math.abs(n(r, 'amount')); return L.push(trade({ kind: k, date, q: Math.abs(n(r, 'shares')), name, isin, total: cents(k === 'Achat' ? a + fee : a - fee), fee, raw: k })); }
        if (/^(DIVIDEND|DISTRIBUTION|DIVIDEND_EQUIVALENT_PAYMENT)$/.test(t) && isin) { const m = cents(n(r, 'amount') + n(r, 'tax') + n(r, 'fee')); return L.push(m > 0 ? coupon({ date, name, isin, m }) : aside(Object.assign(o, { raw: 'Dividende annulé ou corrigé' }))); }
        if (isin) return L.push(aside(Object.assign(o, { raw: t }))); other++; });
      return pack(L, 'Trade Republic', 'CTO', { other }); }
    const q = at(/^quantite$/, /^quantity$/, /^no\. of shares$/);
    if (q >= 0 && at(/^action$/) >= 0 && at(/^price \/ share$/) >= 0) { // Trading 212
      const c = { a: at(/^action$/), t: at(/^time/), is: at(/^isin$/), n: at(/^name$/), tot: at(/^total( \(eur\))?$/), cur: at(/^currency \(total\)$/) }; let other = 0; const fees = H.map((h, j) => (/(fee|tax|duty|commission)/.test(h) && !/^currency \(/.test(h) ? j : -1)).filter((j) => j >= 0), L = [];
      D.forEach((r) => { const a = strip(g(r, c.a)), o = { date: day(g(r, c.t)), name: g(r, c.n), isin: g(r, c.is), m: C.parseAmount(g(r, c.tot), '.') }, eur = c.cur < 0 || /eur/i.test(g(r, c.cur)) || /eur/.test(H[c.tot]);
        if (!/buy|sell|dividend/.test(a)) { other++; return; } if (!eur) return L.push(aside(Object.assign(o, { raw: 'Montant en devise' }))); if (/dividend/.test(a)) return L.push(coupon(o));
        const fee = fees.filter((j) => !/withholding/.test(H[j]) && (!/^currency/.test(H[j + 1] || '') || /eur|^$/i.test(r[j + 1] || ''))).reduce((s, j) => s + Math.abs(C.parseAmount(r[j], '.') || 0), 0); L.push(trade({ kind: /sell/.test(a) ? 'Vente' : 'Achat', date: o.date, q: C.parseAmount(g(r, q), '.'), name: o.name, isin: o.isin, total: Math.abs(o.m), fee, raw: g(r, c.a) })); });
      return pack(L, 'Trading 212', 'CTO', { other }); }
    const neg = at(/^montant negocie/, /^total( eur)?$/), val = at(/^montant( eur)?$/, /^valeur( eur)?$/, /^value( eur)?$/);
    if (q >= 0 && neg >= 0 && val >= 0 && at(/^place/, /^reference exchange/, /^bourse/) >= 0) { // Degiro : la quantité est négative pour une vente ; les montants en euros seulement
      const c = { d: at(/^date$/), n: at(/^produit$/, /^product$/), is: at(/^(code )?isin$/) }, dec = D.some((r) => /,\d/.test(g(r, neg))) ? ',' : '.', n = (r, j) => C.parseAmount(g(r, j), dec), eur = (r, j) => /eur/.test(H[j]) || /^eur$/i.test((r[j + 1] || '').trim());
      return pack(D.map((r) => { const a = n(r, q), tot = n(r, neg), v = n(r, val); return a && tot != null && v != null && eur(r, neg) && eur(r, val) ? trade({ kind: a < 0 ? 'Vente' : 'Achat', date: day(g(r, c.d)), q: Math.abs(a), name: g(r, c.n), isin: g(r, c.is), total: Math.abs(tot), fee: Math.abs(tot - v), raw: '' }) : null; }), 'Degiro', null); }
    return null;
  }

  // Texte ligne par ligne d'un PDF → opérations, ou null si aucun document connu. bank : lignes lues par colonnes (sens des virements)
  function pdf(text, bank) {
    const L = String(text || '').split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean), s = strip(text); let r = null;
    if (/detail coupons/.test(s) && /net client/.test(s)) r = boursoCoupons(L, text);
    else if (/informations sur la valeur/.test(s) && /code isin/.test(s)) { r = C.looksAvis(text) ? Object.assign({ label: 'Avis d\'opéré', other: 0 }, C.readAvis(text)) : null; if (!r || r.skipped || !r.rows.length) r = boursoAvis(L, text); }
    else if (/fortuneo/.test(s) && /(avis d'operations|encaissement|taxe transaction financiere|resultat d'ost)/.test(s) && ISIN.test(text)) r = fortuneo(L, text);
    else if (/bourse direct/.test(s) && /avis d'operation|releve d'operations/.test(s)) r = bourseDirect(L, text, bank);
    else if (/nature de l'?op.{0,2}ration ?:/.test(s) && /code valeur/.test(s)) r = bpce(L, text);
    else if (/trade republic/.test(s) && /dividende en especes|releve de transaction|investissement programme/.test(s) && !/synthese du releve/.test(s)) r = trAvis(L, text);
    else if (/degiro/.test(s) && /transactions du/.test(s)) r = degiro(L, text);
    else if (/revolut/.test(s) && /trade confirmation/.test(s)) r = revolut(L, text);
    return r && (r.rows.length || r.skipped) ? finish(r) : null;
  }
  const finish = (r) => { r.rows.forEach((x, i) => { x.src = i; }); r.rows = r.rows.map((x) => x).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.src - b.src)); return Object.assign({ columns: [], map: {}, header: [] }, r); };
  const api = { pdf, csv: (t) => { const r = csv(t); return r && finish(r); }, fromLabels: (a, b) => { const r = fromLabels(a, b); return r && finish(r); } };
  root.Brokers = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
