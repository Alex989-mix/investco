/* Patrimeo — exports CSV des plateformes crypto dont les colonnes sont connues (Bitstack et Kraken : voir csvimport.js).
   Fonctions pures, testées dans tests/cryptofmt.test.js. Résultat identique à CsvImp.readCrypto :
   rows = [{ src, date, kind, q, eur, fee, asset, raw, id }]. Achat : eur = montant débité, frais inclus. Vente : eur = montant brut, avant frais.
   Une opération sans prix en euros (échange entre cryptos, achat en dollars) est mise de côté avec la raison, jamais estimée. */
(function (root) {
  'use strict';
  const C = root.CsvImp || (typeof require !== 'undefined' ? require('./csvimport.js') : null);
  const strip = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const cents = (x) => Math.round(x * 100) / 100, r10 = (x) => Math.round(x * 1e10) / 1e10;
  const sym = (v) => { const t = C.normSym(v); return t === 'EURX' ? 'EUR' : t; };
  const FIAT = /^(EUR|USD|GBP|CHF|CAD|AUD|JPY|PLN|SEK|NOK|DKK|CZK|HUF|RON|TRY|BRL)$/;
  const curOf = (v) => { const s = String(v || ''); return /€|eur/i.test(s) ? 'EUR' : /£|gbp/i.test(s) ? 'GBP' : /\$|usd/i.test(s) ? 'USD' : ''; };
  // « 0.001BTC », « 80 EUR » → [quantité, monnaie]. 1INCH et autres noms à chiffres : la monnaie attendue aide à couper.
  const split = (v) => { const m = String(v || '').replace(/,/g, '').trim().match(/^(-?\d+(?:\.\d+)?(?:e-?\d+)?)\s*([A-Za-z][A-Za-z0-9]*|1INCH|1000[A-Z]+)$/i); return m ? { a: +m[1], c: sym(m[2]) } : null; };
  const MAN = ' : à saisir à la main';

  // Ce qui entre, ce qui sort, les frais → une ou deux lignes. x.out et x.fee sont des montants positifs.
  // x.net : les frais sont déjà compris dans les montants (débité pour un achat, reçu pour une vente)
  function move(x, name) {
    const I = x.inn, O = x.out, F = x.fee && x.fee.a ? x.fee : null, base = { date: x.date, q: null, eur: null, fee: 0, asset: '', kind: 'Ignorer', raw: x.raw || '', id: x.id || undefined };
    const row = (o) => [Object.assign({}, base, o)], fiat = (l) => l && FIAT.test(l.c);
    if (!x.date || (!I && !O) || (I && !(I.a > 0)) || (O && !(O.a > 0))) return null;
    if (I && O && fiat(O) !== fiat(I)) {
      const buy = !fiat(I), co = buy ? I : O, fi = buy ? O : I, what = (buy ? 'Achat ' : 'Vente ') + name;
      if (fi.c !== 'EUR') return row({ asset: co.c, q: r10(co.a), raw: what + ' en ' + fi.c + MAN });
      const unit = fi.a / co.a; let q = co.a, fee = 0, note = '';
      if (F) {
        if (F.c === 'EUR') fee = F.a;
        else if (F.c === co.c) { fee = F.a * unit; if (!x.net) q += buy ? -F.a : F.a; }
        else note = ' (frais de ' + F.a + ' ' + F.c + ' non comptés)';
      }
      const inEur = F && F.c === 'EUR';
      return row({ kind: buy ? 'Achat' : 'Vente', asset: co.c, q: r10(q), fee: cents(fee), raw: what + note,
        eur: cents(buy ? (inEur && !x.net ? fi.a + fee : fi.a) : (x.net ? fi.a + fee : inEur ? fi.a : fi.a + fee)) });
    }
    if (I && O && !fiat(I)) { const t = 'Échange ' + O.c + ' contre ' + I.c + MAN; return row({ asset: O.c, q: r10(O.a), raw: t }).concat(row({ asset: I.c, q: r10(I.a), raw: t, id: x.id ? x.id + '-2' : undefined })); }
    if (I && O) return row({ eur: null, q: null, raw: 'Change de monnaie' });
    const l = I || O; if (fiat(l)) return row({ eur: l.c === 'EUR' ? cents(l.a) : null, raw: x.raw || (I ? 'Dépôt' : 'Retrait') });
    return row({ asset: l.c, q: r10(l.a), kind: I && x.gift ? 'Gratuit' : 'Ignorer' });
  }

  // ---------- Lecteurs. get(r, 'titre') = cellule ; n(r, 'titre') = nombre, sans le signe ----------
  const GIFT = /(reward|bonus|staking income|interest|earn$|learn|cashback|airdrop|referral|rebate|payout|dividend|recompense|parrain|distribution)/;
  const BUY = /^(buy|achat|acheter|achete|acquisto|compra|kauf)/, SELL = /^(sell|vente|vendre|vendu|vendita|venta|venda|verkauf)/;
  // Montant avec ou sans frais ? Le prix unitaire tranche ; sans prix exploitable, les frais sont en plus.
  const feesIn = (v, fee, q, price, sell) => price > 0 && q > 0 && fee > 0 && Math.abs(q * price - (sell ? v + fee : v - fee)) < Math.abs(q * price - v);

  const F = [
    { name: 'Revolut', has: [['symbol', 'symbole'], ['type'], ['quantity', 'quantite'], ['price', 'prix'], ['value', 'valeur'], ['fees', 'frais'], ['date']],
      row: (g) => { const t = strip(g.s(1)), q = g.n(2), v = g.n(4), c = curOf(g.s(4)) || curOf(g.s(3)) || 'EUR', a = sym(g.s(0)), fee = g.n(5) || 0, buy = BUY.test(t), sell = SELL.test(t), date = g.date(6);
        if (!a || !(q > 0)) return null;
        if (!buy && !sell) return { date, raw: g.s(1), gift: GIFT.test(t), [/(^send|envo|sortie|withdraw|retrait)/.test(t) ? 'out' : 'inn']: { a: q, c: a } };
        if (!(v > 0)) return null;
        const inc = feesIn(v, fee, q, g.n(3), sell), V = { a: inc ? (buy ? v - fee : v + fee) : v, c }, k = { a: q, c: a };
        return { date, inn: buy ? k : V, out: buy ? V : k, fee: { a: fee, c: curOf(g.s(5)) || c } }; } },
    { name: 'Coinbase', has: [['timestamp'], ['transaction type'], ['asset'], ['quantity transacted'], ['price currency', 'spot price currency'], ['subtotal'], ['total (inclusive of fees and/or spread)', 'total (inclusive of fees)'], ['fees and/or spread', 'fees']], opt: ['notes', 'id'],
      row: (g) => { const t = strip(g.s(1)).replace(/^advanced? trade /, ''), notes = g.o('notes'), k = { a: g.n(3), c: sym(g.s(2)) }, cur = sym(g.s(4)) || 'EUR', date = g.utc(0), id = g.o('id') || undefined, x = { date, id, raw: g.s(1) };
        const paid = notes.match(/ for [£€$]?[\d.,]+ ([A-Za-z0-9]+)/), pay = paid ? sym(paid[1]) : cur, sub = g.n(5), fee = { a: g.n(7) || 0, c: cur };
        if (/^(buy|sell)$/.test(t)) { if (!(sub > 0)) return null; const V = { a: sub, c: cur };
          if (pay !== cur) { const w = { a: sub, c: pay }; return t === 'buy' ? Object.assign(x, { inn: k, out: w }) : Object.assign(x, { inn: w, out: k }); }
          return Object.assign(x, { fee }, t === 'buy' ? { inn: k, out: V } : { inn: V, out: k }); }
        if (t === 'convert') { const m = notes.match(/ to ([\d.,]+) ([A-Za-z0-9]+)/); return m ? Object.assign(x, { out: k, inn: { a: +m[1].replace(/,/g, ''), c: sym(m[2]) } }) : Object.assign(x, { out: k, raw: 'Échange' + MAN }); }
        const sent = /(send|withdrawal$|debit|donation)/.test(t) && !/^(exchange|pro) /.test(t) || /^(exchange|pro) deposit/.test(t) || g.neg(3);
        return Object.assign(x, { gift: GIFT.test(t) || /coinbase (referral|earn|rewards)/i.test(notes), [sent ? 'out' : 'inn']: k }); } },
    { name: 'Binance', has: [['date(utc)'], ['pair'], ['side'], ['price'], ['executed'], ['amount'], ['fee']],
      row: (g) => { const e = split(g.s(4)), a = split(g.s(5)), f = split(g.s(6)); if (!e || !a) return null; const buy = /buy/i.test(g.s(2)); return { date: g.utc(0), inn: buy ? e : a, out: buy ? a : e, fee: f }; } },
    { name: 'Binance', has: [['date(utc)'], ['market'], ['type'], ['price'], ['amount'], ['total'], ['fee'], ['fee coin']],
      row: (g) => { const p = C.splitPair(g.s(1)); if (!p[0]) return null; const e = { a: g.n(4), c: p[0] }, a = { a: g.n(5), c: p[1] }, buy = /buy/i.test(g.s(2)); return { date: g.utc(0), inn: buy ? e : a, out: buy ? a : e, fee: { a: g.n(6), c: sym(g.s(7)) } }; } },
    { name: 'Binance', has: [['date'], ['pair'], ['type'], ['sell'], ['buy'], ['price'], ['status']],
      row: (g) => { if (!/success/i.test(g.s(6))) return null; const i = split(g.s(4)), o = split(g.s(3)); return i && o ? { date: g.utc(0), inn: i, out: o } : null; } },
    { name: 'Binance', has: [['utc_time'], ['account'], ['operation'], ['coin'], ['change']], all: binance },
    { name: 'Bitpanda', has: [['transaction type', 'type'], ['in/out'], ['amount fiat'], ['fiat'], ['amount asset'], ['asset'], ['timestamp', 'created at'], ['fee']], opt: ['asset market price', 'fee asset', 'asset class', 'transaction id', 'id', 'status'],
      row: (g) => { const t = strip(g.s(0)), k = { a: g.n(4), c: sym(g.s(5)) }, V = { a: g.n(2), c: sym(g.s(3)) }, fa = sym(g.o('fee asset')) || V.c, fee = g.n(7) || 0, date = g.utc(6), x = { date, id: g.o('transaction id') || g.o('id') || undefined, raw: g.s(0) }, cls = strip(g.o('asset class'));
        if (g.o('status') && !/finished/i.test(g.o('status'))) return null;
        if (cls && !/^(crypto|fiat|-)/.test(cls) && k.a) return { date, out: k, raw: g.s(0) + ' · action ou métal' + MAN, id: x.id };
        if (/^(buy|sell)$/.test(t)) { if (!(V.a > 0) || !(k.a > 0)) return null; const p = C.parseAmount(g.o('asset market price'), '.'), same = fa === V.c, buy = t === 'buy', inc = same && feesIn(V.a, fee, k.a, p, !buy);
          const W = { a: inc ? (buy ? V.a - fee : V.a + fee) : V.a, c: V.c }; return Object.assign(x, { fee: { a: fee, c: fa } }, buy ? { inn: k, out: W } : { inn: W, out: k }); }
        const l = k.a > 0 ? k : V; return l.a > 0 ? Object.assign(x, { gift: GIFT.test(t), [/out/i.test(g.s(1)) ? 'out' : 'inn']: l }) : null; } },
    { name: 'Crypto.com', has: [['timestamp (utc)'], ['transaction description'], ['currency'], ['amount'], ['to currency'], ['to amount'], ['native currency'], ['native amount'], ['transaction kind']],
      row: (g) => { const t = strip(g.s(8)), k = { a: g.n(3), c: sym(g.s(2)) }, to = { a: g.n(5), c: sym(g.s(4)) }, nat = { a: g.n(7), c: sym(g.s(6)) }, x = { date: g.utc(0), raw: g.s(1) };
        if (to.a > 0 && to.c && to.c !== k.c) return Object.assign(x, { inn: to, out: k });
        if (/^crypto_purchase|^dust_conversion/.test(t) && nat.a > 0) return Object.assign(x, g.neg(3) ? { inn: nat, out: k } : { inn: k, out: nat });
        // placements Earn, blocage, retour : la crypto reste la vôtre
        const gift = !g.neg(3) && !/revert/.test(t) && /(interest_paid|reward|bonus|referral|cashback|compound_interest|rewards_platform|campaign|reimbursement|admin_wallet)/.test(t);
        return Object.assign(x, { gift, [g.neg(3) ? 'out' : 'inn']: k }); } },
    { name: 'Nexo', has: [['transaction'], ['type'], ['input currency'], ['input amount'], ['output currency'], ['output amount'], ['details']], opt: ['date / time', 'date / time (utc)', 'fee', 'fee currency'],
      row: (g) => { if (/rejected/i.test(g.s(6))) return null; const t = strip(g.s(1)), i = { a: g.n(5), c: sym(g.s(4)) }, o = { a: g.n(3), c: sym(g.s(2)) }, date = C.parisDay(g.o('date / time (utc)') || g.o('date / time'), g.o('date / time (utc)') ? 'UTC' : 'local'), x = { date, id: g.s(0) || undefined, raw: g.s(1) };
        if (/^exchange( |$)/.test(t) && !/cashback|deposit/.test(t) && i.c !== o.c) return Object.assign(x, { inn: i, out: o, fee: { a: C.parseAmount(g.o('fee'), '.') || 0, c: sym(g.o('fee currency')) }, net: true });
        return Object.assign(x, { gift: GIFT.test(t), [/withdraw|sent/.test(t) ? 'out' : 'inn']: i.a > 0 ? i : o }); } },
    { name: 'SwissBorg', has: [['time in utc'], ['type'], ['currency'], ['gross amount'], ['fee'], ['net amount'], ['note']], all: swissborg },
    { name: 'Bitstamp', has: [['type'], ['subtype'], ['datetime'], ['amount'], ['amount currency'], ['value'], ['value currency'], ['fee'], ['fee currency']], opt: ['id'],
      row: (g) => { const k = { a: g.n(3), c: sym(g.s(4)) }, V = { a: g.n(5), c: sym(g.s(6)) }, t = strip(g.s(0)), x = { date: g.utc(2), id: g.o('id') || undefined, raw: g.s(0) };
        if (t === 'market') { const buy = /buy/i.test(g.s(1)); return Object.assign(x, { fee: { a: g.n(7) || 0, c: sym(g.s(8)) || V.c } }, buy ? { inn: k, out: V } : { inn: V, out: k }); }
        return Object.assign(x, { gift: GIFT.test(t), [/withdraw|payment/.test(t) ? 'out' : 'inn']: k }); } },
    { name: 'Bitvavo', has: [['date'], ['type'], ['currency'], ['amount'], ['received / paid currency'], ['received / paid amount'], ['fee currency'], ['fee amount'], ['status']], opt: ['transaction id', 'quote price', 'timezone', 'time'],
      row: (g) => { if (/(cancel|fail|reject|pending)/i.test(g.s(8))) return null; const t = strip(g.s(1)), k = { a: g.n(3), c: sym(g.s(2)) }, V = { a: g.n(5), c: sym(g.s(4)) }, x = { date: C.parisDay(g.s(0) + ' ' + g.o('time'), g.o('timezone')), id: g.o('transaction id') || undefined, raw: g.s(1) };
        if (/^(buy|sell)$/.test(t)) { if (!(V.a > 0)) return null; const buy = t === 'buy', fee = g.n(7) || 0, fc = sym(g.s(6)) || V.c, p = C.parseAmount(g.o('quote price'), '.'), inc = fc === V.c && feesIn(V.a, fee, k.a, p, !buy);
          const W = { a: inc ? (buy ? V.a - fee : V.a + fee) : V.a, c: V.c }; return Object.assign(x, { fee: { a: fee, c: fc } }, buy ? { inn: k, out: W } : { inn: W, out: k }); }
        return Object.assign(x, { gift: GIFT.test(t), [/withdraw/.test(t) || g.neg(3) ? 'out' : 'inn']: k }); } },
    { name: 'Ledger', has: [['operation date'], ['currency ticker'], ['operation type'], ['operation amount'], ['operation fees'], ['operation hash']], opt: ['status'],
      row: (g) => { const t = strip(g.s(2)); if (/^nft/.test(t) || (g.o('status') && !/confirm/i.test(g.o('status')))) return null;
        return { date: g.utc(0), id: g.s(5) || undefined, gift: t === 'reward', raw: t === 'in' ? 'Reçu sur Ledger' : t === 'out' ? 'Envoyé depuis Ledger' : g.s(2), [t === 'in' || t === 'reward' ? 'inn' : 'out']: { a: g.n(3), c: sym(g.s(1)) } }; } },
  ];

  // Relevé Binance : une opération = plusieurs lignes à la même seconde (parfois une ou deux secondes d'écart)
  function binance(R) {
    const TR = /^(buy|sell|fee|transaction |binance convert|large otc|small assets|buy crypto|stablecoins auto|liquid swap sell|swap farming transaction)/, out = [], G = new Map();
    R.forEach((g) => { const op = strip(g.s(2)), c = sym(g.s(3)), a = g.n(4) * (g.neg(4) ? -1 : 1), date = g.utc(0), sec = Date.parse(date + 'T' + ((g.s(0).match(/\d{2}:\d{2}:\d{2}/) || ['00:00:00'])[0]) + 'Z') / 1000;
      if (!date || !c || !a) { out.push({ src: g.src, x: null }); return; }
      if (TR.test(op)) { const k = op.startsWith('binance convert') ? 'c' + sec : 't' + sec; if (!G.has(k)) G.set(k, { src: g.src, date, sec, k: k[0], net: {}, fee: {} }); const o = G.get(k), b = /fee$/.test(op) ? o.fee : o.net; b[c] = (b[c] || 0) + (b === o.fee ? -a : a); return; }
      const gift = a > 0 && /(interest|reward|airdrop|distribution|rebate|kickback|commission|mining|voucher|referral|campaign)/.test(op) && !/token swap/.test(op);
      out.push({ src: g.src, x: { date, gift, raw: g.s(2), [a > 0 ? 'inn' : 'out']: { a: Math.abs(a), c } } }); });
    const side = (o) => { const v = Object.values(o.net); return v.some((n) => n > 0) ? (v.some((n) => n < 0) ? 2 : 1) : -1; }, L = [...G.values()].sort((a, b) => a.sec - b.sec);
    for (let i = 0; i + 1 < L.length; i++) { const a = L[i], b = L[i + 1]; if (a.k === b.k && b.sec - a.sec <= 2 && side(a) + side(b) === 0) { ['net', 'fee'].forEach((p) => Object.keys(b[p]).forEach((c) => { a[p][c] = (a[p][c] || 0) + b[p][c]; })); L.splice(i + 1, 1); } }
    L.forEach((o) => { const E = Object.entries(o.net).filter((e) => Math.abs(e[1]) > 1e-12), I = E.filter((e) => e[1] > 0), O = E.filter((e) => e[1] < 0), fe = Object.entries(o.fee).filter((e) => e[1]);
      if (I.length === 1 && O.length === 1) { const P = { inn: { a: I[0][1], c: I[0][0] }, out: { a: -O[0][1], c: O[0][0] } }; out.push({ src: o.src, x: Object.assign({ date: o.date, fee: fe.length ? { a: fe[0][1], c: fe[0][0] } : null }, P) }); return; }
      E.forEach((e) => out.push({ src: o.src, x: { date: o.date, raw: (I.length && O.length ? 'Plusieurs opérations à la même seconde' : 'Contrepartie absente du fichier') + MAN, [e[1] > 0 ? 'inn' : 'out']: { a: Math.abs(e[1]), c: e[0] } } })); });
    return out;
  }
  // SwissBorg : une vente d'euros et un achat de crypto à la même heure = un achat
  function swissborg(R) {
    const out = [], T = new Map();
    R.forEach((g) => { const t = strip(g.s(1)), c = sym(g.s(2)), date = g.utc(0);
      if (t === 'buy' || t === 'sell') { const k = g.s(0); if (!T.has(k)) T.set(k, { src: g.src, date, b: [], s: [] }); T.get(k)[t[0]].push({ gross: g.n(3), fee: g.n(4) || 0, c }); return; }
      out.push({ src: g.src, x: { date, gift: t === 'payouts', raw: g.s(6) || g.s(1), [/withdraw/.test(t) ? 'out' : 'inn']: { a: g.n(5), c } } }); });
    T.forEach((o) => { const b = o.b[0], s = o.s[0];
      if (o.b.length === 1 && o.s.length === 1) out.push({ src: o.src, x: { date: o.date, inn: { a: b.gross, c: b.c }, out: { a: s.gross, c: s.c }, fee: b.fee ? { a: b.fee, c: b.c } : s.fee ? { a: s.fee, c: s.c } : null } });
      else o.b.concat(o.s).forEach((l) => out.push({ src: o.src, x: { date: o.date, raw: 'Plusieurs opérations à la même heure' + MAN, [o.b.includes(l) ? 'inn' : 'out']: { a: l.gross, c: l.c } } })); });
    return out;
  }

  function find(text) {
    const delim = C.detectDelim(text), rows = C.parseCSV(text, delim);
    for (let h = 0; h < Math.min(rows.length, 30); h++) { if (rows[h].length < 5) continue;
      const hs = rows[h].map((c) => strip(c).replace(/^\ufeff/, ''));
      for (const f of F) { const at = f.has.map((n) => hs.findIndex((c) => n.includes(c))); if (at.every((j) => j >= 0)) return { f, at, hs, rows, h, delim }; } }
    return null;
  }
  const num0 = (v) => String(v == null ? '' : v).replace(/[£$€]/g, '').trim();
  const looks = (text) => !!find(text);
  function read(text) {
    const m = find(text); if (!m) return null;
    const data = m.rows.slice(m.h + 1), dec = m.f.name === 'Revolut' ? C.decimalOf([].concat(...[2, 3, 4, 5].map((i) => data.map((r) => num0(r[m.at[i]]))))) : '.', ord = C.dateOrder(data.map((r) => r[m.at[m.f.has.findIndex((n) => /date|time/.test(n[0]))]]));
    const G = data.map((r, src) => { const s = (i) => { const v = r[m.at[i]]; return String(v == null ? '' : v).trim(); };
      const full = (v) => v.replace(/^(\d\d)-(\d\d)-(\d\d)(?=[ T])/, '20$1-$2-$3'); // dates « 26-03-02 » de Binance
      return { src, s, n: (i) => { const t = num0(s(i)), v = /^-?[\d.]+e[-+]?\d+$/i.test(t) ? +t : C.parseAmount(t, dec); return v == null ? null : Math.abs(v); }, neg: (i) => /^\s*[-−(]/.test(s(i)),
        o: (n) => { const j = m.hs.indexOf(n); return j >= 0 ? String(r[j] == null ? '' : r[j]).trim() : ''; }, date: (i) => C.parseDate(s(i), ord), utc: (i) => C.parisDay(full(s(i)).replace(/\.\d+/, '').replace(/ ?(UTC|Z)$/, '').replace(/[+-]\d\d:?\d\d$/, ''), /[+-]\d\d:?\d\d$/.test(s(i)) && !/[+-]00:?00$/.test(s(i)) ? 'local' : 'UTC') }; })
      .filter((g) => data[g.src].length >= Math.min(4, m.hs.length) && data[g.src].some((c) => String(c || '').trim()));
    const L = m.f.all ? m.f.all(G) : G.map((g) => ({ src: g.src, x: m.f.row(g) })), rows = []; let skipped = 0;
    L.sort((a, b) => a.src - b.src).forEach((l) => { const R = l.x && move(l.x, m.f.name); if (!R) { skipped++; return; } R.forEach((o, i) => rows.push(Object.assign({ src: l.src + (i ? 0.5 : 0) }, o))); });
    return { rows, skipped, delim: m.delim, headerRow: m.h, header: m.rows[m.h], map: {}, columns: m.rows[m.h], fmt: m.f.name, label: m.f.name };
  }
  const api = { looks, read };
  root.CryptoFmt = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
