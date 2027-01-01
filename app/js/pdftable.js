/* Patrimeo — reconstruit les tableaux d'un relevé PDF (fonctions pures, testées dans tests/pdftable.test.js).
   Un PDF ne contient pas de colonnes, seulement des mots posés sur la page. On regroupe les mots par ligne,
   on trouve la ligne de titres, puis chaque valeur rejoint la colonne sous laquelle elle est écrite.
   Le résultat est un texte à tabulations, lu ensuite par les mêmes lecteurs que les CSV (csvimport.js).
   Entrée : pages = [[{ s: texte, x, y, w: largeur, h: hauteur }]], y croît vers le haut comme dans pdf.js. */
(function (root) {
  'use strict';
  const strip = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’]/g, "'").trim();
  const clean = (s) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  const pad = (n) => String(n).padStart(2, '0');

  // ---------- Dates d'un relevé : « 02/11 », « 02.11.26 », « 1er juil. 2024 », « Sep 12, 2026 » ----------
  const MON = { jan: 1, janv: 1, janvier: 1, january: 1, fev: 2, fevr: 2, fevrier: 2, feb: 2, february: 2, mar: 3, mars: 3, march: 3, avr: 4, avril: 4, apr: 4, april: 4, mai: 5, may: 5,
    juin: 6, jun: 6, june: 6, juil: 7, juillet: 7, jul: 7, july: 7, aou: 8, aout: 8, aug: 8, august: 8, sep: 9, sept: 9, septembre: 9, september: 9, oct: 10, octobre: 10, october: 10,
    nov: 11, novembre: 11, november: 11, dec: 12, decembre: 12, december: 12 };
  const TIME = '(?:,? ?(?:a )?\\d{1,2}[:h]\\d{2}(?::\\d{2})?(?: ?[ap]m)?(?: ?(?:utc|gmt|cet|cest))?)?';
  const RX_NUM = new RegExp('^(\\d{1,2})[/.\\-](\\d{1,2})(?:[/.\\-](\\d{4}|\\d{2}))?' + TIME + '(?= |$)');
  const RX_ISO = new RegExp('^(\\d{4})-(\\d{2})-(\\d{2})(?:t[\\d:.]+z?)?' + TIME + '(?= |$)');
  const RX_TXT = new RegExp('^(\\d{1,2})(?:er)? ([a-z]{3,9})\\.?(?:,? (\\d{4}))?' + TIME + '(?= |$)');
  const RX_US = new RegExp('^([a-z]{3,9})\\.? (\\d{1,2}),? (\\d{4})' + TIME + '(?= |$)');
  const okDay = (d, m, y) => m >= 1 && m <= 12 && d >= 1 && d <= new Date(y || 2024, m, 0).getDate();
  // Date au début d'un texte → { d, m, y (ou null), len } ; len = nombre de caractères occupés
  function dateAt(text) {
    const s = strip(text); let m;
    const mk = (d, mo, y, len) => { const yy = y == null ? null : +y < 100 ? 2000 + +y : +y; return okDay(+d, +mo, yy) ? { d: +d, m: +mo, y: yy, len } : null; };
    if ((m = RX_ISO.exec(s))) return mk(m[3], m[2], m[1], m[0].length);
    if ((m = RX_NUM.exec(s))) return mk(m[1], m[2], m[3], m[0].length);
    if ((m = RX_TXT.exec(s)) && MON[m[2]]) return mk(m[1], MON[m[2]], m[3], m[0].length);
    if ((m = RX_US.exec(s)) && MON[m[1]]) return mk(m[2], MON[m[1]], m[3], m[0].length);
    return null;
  }
  const isDate = (t) => { const d = dateAt(t); return d && d.len === strip(t).length ? d : null; };
  // Date de fin du relevé : la plus tardive des dates complètes écrites avant le premier tableau, à défaut dans tout le document
  function refDate(lines, max) {
    let best = null;
    lines.forEach((l) => { const s = strip(l); for (let i = 0; i < s.length; i++) { if (i && /[a-z0-9]/.test(s[i - 1])) continue; const x = dateAt(s.slice(i)); if (!x || !x.y || x.y < 1990) continue;
      const k = x.y + '-' + pad(x.m) + '-' + pad(x.d); if ((!max || k <= max) && (!best || k > best)) best = k; } });
    return best;
  }
  // Jour et mois sans année : l'année qui place la date dans les douze mois avant la fin du relevé (un relevé de janvier contient des lignes de décembre)
  function withYear(x, ref) {
    if (x.y) return x.y + '-' + pad(x.m) + '-' + pad(x.d);
    const y = +ref.slice(0, 4), md = pad(x.m) + '-' + pad(x.d);
    // dix jours de marge : date de valeur ou achat en attente, après la fin du relevé
    const lim = new Date(Date.parse(ref + 'T00:00:00Z') + 10 * 864e5).toISOString().slice(0, 10);
    for (let k = y + 1; k >= y - 1; k--) if (k + '-' + md <= lim) return k + '-' + md;
    return y + '-' + md;
  }

  // ---------- Nature d'un texte ----------
  const RX_AMT = /^[-+−–(]?\s?[€$£]?\s?(?:\d{1,3}(?:[ .,'’]\d{3})+|\d+)(?:[.,]\d+)?\s?[-+−)]?\s?(?:€|\$|£|%|[A-Za-z]{2,5})?\s?[-+−)]?$/;
  const isNum = (t) => RX_AMT.test(clean(t)) && !isDate(t);
  const isMoney = (t) => isNum(t) && /[.,]\d{1,8}\b|[€$£]/.test(t);
  const HEAD = /^(date|jour|libelle|designation|description|operation|nature|detail|type|debit|credit|montant|solde|valeur|valorisation|quantite|qte|cours|prix|code|isin|support|fonds|parts?\b|nombre|nb\b|frais|commission|courtage|crypto|actif|asset|produit|projet|entree|sortie|devise|sens\b|reference|ref\b|titre|instrument|total|net\b|brut|balance|amount|fees?\b|price|quantity|symbol|side\b|status|statut|money|paid|token|coin|categorie|intitule|mouvement|versement|retrait|depot\b|recu\b|value|time\b|heure|motif|pru\b|plus.?value|\+\/-|taxe|impot|interets|capital\b|place\b|d\.?e\.?$)/;
  const MONEYCOL = /^(debit|credit|montant|solde|entree|sortie|amount|balance|money|paid|total|net\b|brut|valorisation|frais|fees?\b|commission|courtage|value|mouvement|versement|retrait|depot\b|taxe|interets|capital\b|plus.?value|recu\b)/;
  const QTYCOL = /^(quantite|qte|cours|prix|price|quantity|nombre|nb\b|parts?\b|pru\b|valeur (liquidative|de la part)|vl\b)/;
  const TEXTCOL = /^(libelle|designation|description|operation|nature|detail|type|support|fonds|projet|intitule|motif|titre|instrument|produit|nom\b)/;
  const HEAD2 = /^(valeur|operation|comptable|comptabilisation|eur|euros?|€|\(€\)|\(eur\)|en euros?|d'argent|liquidative|net|nette|brut|brute|parts|de parts|isin|unitaire|d'execution|execution|des operations|de l'operation|ttc|ht|eur ttc)$/;

  // ---------- Lignes et cellules ----------
  // Un texte qui contient deux espaces ou plus est un tableau écrit d'un seul trait : il est redécoupé à largeur proportionnelle
  function pieces(items) {
    const out = [];
    items.forEach((it) => { const s = String(it.s || ''); if (!s.trim()) return; const cw = it.w / Math.max(1, s.length), rx = /\S+(?:\s\S+)*/g; let m;
      while ((m = rx.exec(s))) out.push({ s: clean(m[0]), a: it.x + m.index * cw, b: it.x + (m.index + m[0].length) * cw, y: it.y, h: it.h || 9 }); });
    return out;
  }
  function toRows(items) {
    const P = pieces(items).sort((p, q) => q.y - p.y || p.a - q.a), rows = [];
    P.forEach((p) => { const r = rows[rows.length - 1]; if (r && Math.abs(r.y - p.y) <= Math.max(1.5, Math.min(r.h, p.h) * 0.3)) { r.p.push(p); r.h = Math.max(r.h, p.h); } else rows.push({ y: p.y, h: p.h, p: [p] }); });
    return rows.map((r) => { r.p.sort((p, q) => p.a - q.a); return { y: r.y, h: r.h, c: glue(r.p), p: r.p }; });
  }
  const cell = (ps) => ({ s: clean(ps.reduce((t, p, i) => t + (i && p.a - ps[i - 1].b > p.h * 0.12 ? ' ' : '') + p.s, '')), a: ps[0].a, b: ps[ps.length - 1].b, ps });
  function glue(P) {
    const G = [];
    P.forEach((p) => { const g = G[G.length - 1], q = g && g[g.length - 1];
      const unit = /^(€|eur)$/i.test(p.s) && q && /\d$/.test(q.s), sign = q && g.length === 1 && /^[-+−–]$/.test(q.s) && /^\d/.test(p.s);
      if (q && (p.a - q.b <= p.h * 0.55 || (unit || sign) && p.a - q.b <= p.h * 1.5)) g.push(p); else G.push([p]); });
    return G.map(cell);
  }
  // « 02/11 03/11 CARTE… » dans une même cellule → trois cellules
  function splitDates(c) {
    const out = []; let s = c.s, a = c.a; const cw = (c.b - c.a) / Math.max(1, c.s.length);
    for (let d; s && (d = dateAt(s)) && d.len < s.length;) { out.push({ s: s.slice(0, d.len), a, b: a + d.len * cw }); const rest = s.slice(d.len), k = rest.length - rest.trimStart().length; a += (d.len + k) * cw; s = rest.trim(); }
    if (s) out.push(out.length ? { s, a, b: c.b } : c);
    return out;
  }

  // ---------- Ligne de titres ----------
  function headCells(r) { // titres trop serrés : « Débit » et « Crédit » collés sont séparés
    const P = [];
    r.p.forEach((p) => { const q = P[P.length - 1]; if (q && p.a - q[q.length - 1].b <= p.h * 0.55 && !/^(debit|credit|montant|solde|libelle|quantite|cours|date|nature|isin)\b/.test(strip(p.s))) q.push(p); else P.push([p]); });
    return P.map(cell);
  }
  function asHeader(r) {
    const c = headCells(r); if (c.length < 2 || c.length > 16) return null;
    if (c.some((x) => x.s.length > 48 || isMoney(x.s) || isDate(x.s))) return null;
    const hs = c.map((x) => strip(x.s)), hit = hs.filter((h) => HEAD.test(h)).length;
    if (hit < 2 || hit / c.length < 0.6) return null;
    const money = hs.some((h) => MONEYCOL.test(h)), first = hs.some((h) => /^(date|jour|time)/.test(h)), sup = hs.some((h) => /^(support|fonds|isin|code isin|titre|instrument|designation|libelle du support|nom du support)/.test(h));
    return money && (first || (sup && c.length >= 3)) || first && hs.some((h) => QTYCOL.test(h)) && c.length >= 4 ? c.map((x) => ({ s: x.s, a: x.a, b: x.b })) : null;
  }
  // Titres étalés sur deux ou trois hauteurs (« Date » à gauche, « Libellé » plus bas, « opération » dessous)
  function stackHeader(R, i) {
    let best = null;
    for (let k = 1; k <= 2 && R[i + k]; k++) {
      if (R[i + k - 1].y - R[i + k].y > R[i].h * 1.7) break;
      const L = R.slice(i, i + k + 1); if (!L.every((r) => headCells(r).every((x) => HEAD.test(strip(x.s)) || HEAD2.test(strip(x.s))))) break;
      const G = []; L.forEach((r) => headCells(r).forEach((x) => { const g = G.find((o) => x.a < o.b + 2 && x.b > o.a - 2); if (g) { g.s += ' ' + x.s; g.a = Math.min(g.a, x.a); g.b = Math.max(g.b, x.b); } else G.push({ s: x.s, a: x.a, b: x.b, h: x.ps[0].h, y: r.y }); }));
      G.sort((p, q) => p.a - q.a); const cols = asHeader({ p: G.map((g) => ({ s: g.s, a: g.a, b: g.b, h: 0 })) });
      if (cols) best = { cols, k }; }
    return best;
  }
  // Titres écrits sur deux lignes (« Date » au-dessus de « valeur »)
  function joinHead(cols, r, before) {
    const L = r.c.map((x) => ({ x, j: cols.findIndex((h) => x.a < h.b + 2 && x.b > h.a - 2) }));
    if (!L.every(({ x, j }) => j >= 0 && (HEAD2.test(strip(x.s)) || before && HEAD.test(strip(x.s)) && x.s.length < 25))) return false;
    L.forEach(({ x, j }) => { const h = cols[j]; h.s = clean(before ? x.s + ' ' + h.s : h.s + ' ' + x.s); h.a = Math.min(h.a, x.a); h.b = Math.max(h.b, x.b); });
    return true;
  }

  // ---------- Compte d'un tableau ----------
  const HASMONEY = /\d[.,]\d{2}(?![\d/.])/; // une ligne avec un montant n'est pas un titre
  function accountOf(line) {
    const s = strip(line); if (s.length > 110 || HASMONEY.test(s)) return null;
    const m = s.match(/livret [a-z]+|ldds?\b|\blep\b|\bpel\b|\bcel\b|compte sur livret|compte (?:courant|cheques?|de depot|titres)|compte-titres|\bpea\b|assurance.?vie|plan d.epargne (?:logement|retraite|en actions)|compte epargne/);
    if (!m) return null;
    const n = (s.replace(/\d{1,2}[/.]\d{1,2}[/.]\d{2,4}/g, ' ').match(/\d[\d ]{4,}\d/) || [''])[0].replace(/ /g, '');
    return { title: clean(line), kind: m[0], n };
  }
  const sameAccount = (a, b) => !a || !b || (a.n && b.n ? a.n === b.n : a.kind === b.kind);

  const NOTOP = /^(?:(?:ancien|nouveau|votre) )?solde\b|^(?:sous.?)?total\b|^totaux\b|^report\b|^a reporter\b|^solde (?:crediteur|debiteur|precedent|initial|final)|^opening balance|^closing balance/;
  const num = (t) => { let s = clean(t).replace(/[€$£]|eur$/gi, '').replace(/[\s'’]/g, ''), neg = /[-−–)]$/.test(s) || /^[-−–(]/.test(s); s = s.replace(/[-+−–()]/g, '');
    const k = Math.max(s.lastIndexOf(','), s.lastIndexOf('.')); s = k >= 0 && s.length - k - 1 !== 3 ? s.slice(0, k).replace(/[.,]/g, '') + '.' + s.slice(k + 1) : s.replace(/[.,]/g, ''); const n = Number(s); return s && isFinite(n) ? (neg ? -n : n) : null; };

  // Place les cellules des lignes sous les titres. Les nombres d'une même colonne partagent leur bord droit : ils sont placés ensemble.
  function fill(sec) {
    const cols = sec.cols, H = cols.map((c) => strip(c.s)), labelCol = (() => { let j = H.findIndex((h) => /^(libelle|designation|description|nature|detail|intitule|motif|operation)/.test(h)); if (j < 0) j = H.findIndex((h) => TEXTCOL.test(h)); return j; })();
    const gap = (h, x) => Math.max(0, h.a - x.b, x.a - h.b), edge = (h, x) => Math.min(Math.abs(h.a - x.a), Math.abs(h.b - x.b), Math.abs((h.a + h.b - x.a - x.b) / 2));
    const near = (x, ok) => { let L = cols.map((h, j) => ({ j, g: gap(h, x), e: edge(h, x) })).filter((o) => ok(H[o.j], o.j)); L.sort((p, q) => p.g - q.g || p.e - q.e); return L; };
    const numOk = (h) => !/^(date|jour|time|heure|isin|code isin)/.test(h) && !(TEXTCOL.test(h) && !/^operation$/.test(h));
    // Bords droits des nombres
    const C = [];
    sec.rows.forEach((r) => r.c.forEach((x) => { if (!isNum(x.s) || !isMoney(x.s)) return; let k = C.find((k) => Math.abs(k.b - x.b) <= 2.5); if (!k) C.push(k = { b: x.b, n: 0, xs: [] }); k.n++; k.xs.push(x); }));
    C.forEach((k) => { const box = { a: Math.min(...k.xs.map((x) => x.a)), b: k.b }, L = near(box, numOk); k.j = L.length ? L[0].j : -1;
      k.unsure = L.length > 1 && /^(debit|credit|entree|sortie|retrait|versement|depot)/.test(H[L[0].j]) && /^(debit|credit|entree|sortie|retrait|versement|depot)/.test(H[L[1].j]) && Math.abs(L[0].g - L[1].g) < 2 && Math.abs(L[0].e - L[1].e) < 4; });
    const put = (x) => {
      if (isDate(x.s)) { const L = near(x, (h) => !MONEYCOL.test(h) && !QTYCOL.test(h)); return L.length ? L[0].j : 0; }
      if (isNum(x.s)) { const k = C.find((k) => Math.abs(k.b - x.b) <= 2.5); if (k && k.j >= 0) { if (k.unsure) x.unsure = true; return k.j; }
        const L = near(x, (h) => numOk(h) && !/^(debit|credit|solde)/.test(h)); if (L.length && L[0].g < 12) return L[0].j; }
      let L = near(x, (h) => !/^(date|jour|time)/.test(h) && !(MONEYCOL.test(h) || QTYCOL.test(h)));
      if (!L.length) return labelCol >= 0 ? labelCol : cols.length - 1;
      const over = L.filter((o) => o.g === 0); if (over.length > 1) return over.sort((p, q) => Math.abs(cols[p.j].a - x.a) - Math.abs(cols[q.j].a - x.a))[0].j;
      return L[0].j; };
    // Montant collé à la fin d'un libellé trop long : séparé s'il est aligné sur une colonne de nombres
    sec.rows.forEach((r) => { r.c = r.c.reduce((A, x) => { if (x.ps && x.ps.length > 1 && !isNum(x.s)) for (let i = 1; i < x.ps.length; i++) { const t = cell(x.ps.slice(i)); if (isMoney(t.s) && C.some((k) => k.n > 1 && Math.abs(k.b - t.b) <= 1.5)) return A.concat(cell(x.ps.slice(0, i)), t); } return A.concat(x); }, []); });
    return { H, labelCol, put };
  }

  // Lignes d'un tableau → opérations. Une date ouvre une opération ; les lignes suivantes sans date la complètent.
  function build(sec, ref) {
    const { H, labelCol, put } = fill(sec), n = H.length, out = [], dated = H.some((h) => /^(date|jour|time)/.test(h));
    const dcol = (h) => /^(debit|sortie|retrait|depense)/.test(h), ccol = (h) => /^(credit|entree|versement|depot|recette)/.test(h), money = (j) => MONEYCOL.test(H[j]);
    const info = { opening: null, closing: null, debit: null, credit: null, unsure: [] };
    let cur = null, lastY = null, page = null, minA = Infinity, lineH = 9;
    const dateIn = (r) => r.c.length && dateAt(r.c[0].s) && put({ s: '01/01/2000', a: r.c[0].a, b: r.c[0].b }) === Math.max(0, H.findIndex((h) => /^(date|jour|time)/.test(h)));
    const balance = (r, txt) => { const A = r.c.filter((x) => isMoney(x.s)); if (!A.length) return; const x = A[A.length - 1], v = num(x.s), j = put(x); if (v == null) return;
      if (/^(?:sous.?)?total|^totaux/.test(txt)) { A.forEach((y) => { const k = put(y); if (dcol(H[k])) info.debit = Math.abs(num(y.s)); if (ccol(H[k])) info.credit = Math.abs(num(y.s)); }); return; }
      if (/report/.test(txt)) return; const s = dcol(H[j]) || /debiteur/.test(txt) ? -Math.abs(v) : v; if (info.opening == null && !out.length) info.opening = s; else info.closing = s; };
    // Date centrée en face d'un libellé de plusieurs lignes : les lignes du dessus appartiennent à l'opération qui suit si elles en sont plus proches
    if (dated) for (let i = sec.rows.length - 2; i >= 0; i--) { const r = sec.rows[i], q = sec.rows[i + 1], p = sec.rows[i - 1]; if (q.page !== r.page || r.c.some((x) => isMoney(x.s)) || dateAt(r.c[0].s) || /^(?:19|20)\d{2}$/.test(r.c[0].s) || NOTOP.test(strip(r.c[0].s))) continue;
      const up = p && p.page === r.page ? p.y - r.y : Infinity, down = r.y - q.y; r.pre = (q.pre || dateIn(q)) && down <= r.h * 1.5 && down < up * 0.75; }
    let wait = [];
    sec.rows.forEach((r) => {
      if (r.pre) { wait = wait.concat(r.c); return; }
      let c = r.c.reduce((A, x) => A.concat(splitDates(x)), []); const row = { c }, full = strip(c.map((x) => x.s).join(' '));
      if (!dated) { // situation : une ligne par support
        const L = Array(n).fill(''); c.forEach((x) => { const j = put(x); L[j] = clean(L[j] + ' ' + x.s); });
        if (c.some((x) => isNum(x.s)) && !NOTOP.test(full)) out.push({ L, cont: false }); else if (out.length && c.length === 1 && r.page === page && lastY - r.y <= lineH * 1.9 && c[0].a < 2 + (cur || {}).a) { const o = out[out.length - 1].L, j = put(c[0]); o[j] = clean(o[j] + ' ' + c[0].s); }
        cur = { a: c[0].a }; lastY = r.y; page = r.page; lineH = r.h; return; }
      const has = dateIn(row), noDate = has ? strip(c.slice(1).filter((x) => !isDate(x.s)).map((x) => x.s).join(' ')) : full;
      if (NOTOP.test(noDate)) { balance(row, noDate); cur = null; return; }
      const close = r.page === page && lastY != null && lastY - r.y <= Math.max(lineH, r.h) * 2.1, year = c.length && /^(?:19|20)\d{2}$/.test(c[0].s) ? c[0] : null;
      // « 01 juil. » puis « 2024 » sur la ligne suivante
      if (!has && year && cur && cur.part && close) { cur.date.y = +year.s; cur.part = false; c = c.slice(1); }
      if (has) { const d = dateAt(c[0].s); cur = { date: d, part: !d.y, L: Array(n).fill(''), set: false }; cur.dj = put(c[0]); out.push(cur); c = wait.concat(c.slice(1)); wait = []; c.forEach((x) => { if (!isDate(x.s) && !isNum(x.s)) minA = Math.min(minA, x.a); }); }
      else if (!cur) return;
      else {
        const M = c.filter((x) => isMoney(x.s) && money(put(x))), T = c.filter((x) => !isNum(x.s));
        if (M.length && cur.set) { // deuxième opération du même jour, date non répétée
          if (!T.length || !close) return; cur = { date: cur.date, part: false, L: Array(n).fill(''), set: false, dj: cur.dj }; out.push(cur); }
        else if (!M.length && (!close || c.length && c[0].a < minA - 6)) { cur = null; return; } // pied de page, mention légale
      }
      c.forEach((x) => { const j = put(x); if (x.unsure) cur.unsure = true; if (isDate(x.s)) { if (j !== cur.dj && !cur.L[j]) cur.L[j] = { d: isDate(x.s) }; return; }
        if (isMoney(x.s) && money(j)) { cur.set = true; if (!cur.L[j]) cur.L[j] = x.s; return; }
        if (typeof cur.L[j] === 'object') cur.L[j] = ''; cur.L[j] = clean(cur.L[j] + ' ' + x.s); });
      lastY = r.y; page = r.page; lineH = r.h; });
    const fr = (x) => withYear(x, ref).split('-').reverse().join('/');
    const rows = out.filter((o) => !o.date || o.L.some((v) => v && typeof v === 'string' && /\d/.test(v))).map((o) => { const L = o.L.map((v) => (v && v.d ? fr(v.d) : v)); if (o.date) L[o.dj] = fr(o.date); return { L, unsure: !!o.unsure }; });
    // Contrôle : solde de départ + opérations = solde final, ou totaux des colonnes
    const r2 = (x) => Math.round(x * 100) / 100, D = H.findIndex(dcol), K = H.findIndex(ccol), sum = (j) => r2(rows.reduce((a, o) => a + Math.abs(num(o.L[j]) || 0), 0)); let check = null;
    if (D >= 0 && K >= 0 && rows.length) { const d = sum(D), k = sum(K);
      if (info.opening != null && info.closing != null) check = { ok: Math.abs(info.opening + k - d - info.closing) < 0.011, gap: r2(info.closing - info.opening - k + d) };
      else if (info.debit != null && info.credit != null) check = { ok: Math.abs(info.debit - d) < 0.011 && Math.abs(info.credit - k) < 0.011, gap: r2(Math.abs(info.debit - d) + Math.abs(info.credit - k)) }; }
    return { header: sec.cols.map((x) => x.s), rows, opening: info.opening, closing: info.closing, check, labelCol, dated };
  }

  const safe = (s) => clean(s).replace(/"/g, "'");
  // pages → { plain: texte ligne par ligne, sections: [{ title, text (tabulations), count, opening, closing, check, unsure: [n° de ligne] }], ref }
  function read(pages, today) {
    const secs = [], plain = []; let cur = null, before = [], first = null;
    (pages || []).forEach((items, p) => { const R = toRows(items); let used = -1; cur && (cur.open = false);
      R.forEach((r, i) => { plain.push(r.c.map((x) => x.s).join(' ')); r.page = p; if (i <= used) return;
        let cols = asHeader(r); const st = stackHeader(R, i); if (st && (!cols || st.cols.length > cols.length)) { cols = st.cols; used = i + st.k; }
        if (cols) {
          if (i && R[i - 1].y - r.y <= r.h * 2 && !R[i - 1].inTable) joinHead(cols, R[i - 1], true);
          const e = Math.max(i, used); if (R[e + 1] && R[e].y - R[e + 1].y <= r.h * 2 && joinHead(cols, R[e + 1], false)) used = e + 1;
          let acc = null; for (let k = before.length - 1; k >= 0 && !acc; k--) acc = accountOf(before[k]);
          if (first == null) first = before.slice();
          const sig = cols.map((x) => strip(x.s)).join('|');
          if (cur && cur.sig === sig && sameAccount(cur.acc, acc)) { cur.parts.push({ cols, rows: [] }); cur.acc = cur.acc || acc; }
          else secs.push(cur = { sig, acc: acc || (cur && cur.acc) || null, head: before.slice(-6), parts: [{ cols, rows: [] }] });
          cur.open = true; before = []; return; }
        before.push(plain[plain.length - 1]);
        if (cur && cur.open) { r.inTable = true; cur.parts[cur.parts.length - 1].rows.push(r); } }); });
    const all = plain.map(clean).filter(Boolean), ref = refDate(first || [], null) || refDate(all, today) || today;
    let S = secs.map((s) => { const B = s.parts.map((q) => build(q, ref)), f = B.find((b) => b.opening != null), l = B.slice().reverse().find((b) => b.closing != null || b.opening != null), rows = [].concat(...B.map((b) => b.rows)), h = B[0];
      let check = B.length === 1 ? h.check : null; const o = f ? f.opening : null, c = l ? (l.closing != null ? l.closing : l !== f ? l.opening : null) : null;
      if (B.length > 1) { const H = h.header.map(strip), D = H.findIndex((x) => /^(debit|sortie|retrait)/.test(x)), K = H.findIndex((x) => /^(credit|entree|versement|depot)/.test(x));
        if (D >= 0 && K >= 0 && o != null && c != null) { const g = Math.round((c - o - rows.reduce((a, r) => a + Math.abs(num(r.L[K]) || 0) - Math.abs(num(r.L[D]) || 0), 0)) * 100) / 100; check = { ok: Math.abs(g) < 0.011, gap: g }; } }
      const top = (first || []).concat(s.head).map(clean).filter((x) => /assurance|contrat|\bpea\b|compte|livret|situation|releve|historique|crypto|\d{1,2}[/.]\d{1,2}[/.]\d{2,4}/i.test(strip(x)) && x.length < 110 && !HASMONEY.test(x));
      const head = [...new Set([s.acc && s.acc.title].concat(top.filter((x) => !s.acc || !accountOf(x))).filter(Boolean))].slice(0, 4).map(safe);
      return { title: s.acc ? s.acc.title : '', dated: h.dated, head, header: h.header, count: rows.length, opening: o, closing: c, check, unsure: rows.map((r, i) => (r.unsure ? i : -1)).filter((i) => i >= 0),
        text: head.concat([h.header.map(safe).join('\t')], rows.map((r) => r.L.map(safe).join('\t'))).join('\n') }; }).filter((s) => s.count);
    // Un tableau récapitulatif sans date (« solde début, solde fin ») ne sert à rien quand le relevé contient les opérations
    if (S.some((s) => s.dated)) S = S.filter((s) => s.dated || /isin|support|fonds|parts/.test(strip(s.header.join(' '))));
    return { plain: all.join('\n'), sections: S, ref, empty: all.join('').replace(/\s/g, '').length < 20 };
  }
  // Élément de pdf.js → mot ; le texte vertical des marges est écarté
  const fromPdfjs = (items) => (items || []).filter((i) => i.str && Math.abs(i.transform[1]) < 0.01 && i.transform[0] > 0).map((i) => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: Math.abs(i.transform[3]) || i.height || 9 }));

  const api = { read, fromPdfjs, dateAt, withYear, refDate, toRows };
  root.PdfTab = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
