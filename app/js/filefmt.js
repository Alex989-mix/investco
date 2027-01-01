/* Patrimeo — fichiers autres que CSV et PDF : Excel (.xlsx), OFX, QIF, page web enregistrée en .xls.
   Chaque fichier est ramené à des tableaux séparés par des tabulations, lus ensuite comme un CSV.
   Fonctions pures, sans bibliothèque ni connexion, testées dans tests/filefmt.test.js. Rien n'est envoyé. */
(function (root) {
  'use strict';
  const MAX = 80e6; // taille maximale après décompression (fichier piégé ou abîmé)
  const cell = (v) => String(v == null ? '' : v).replace(/[\t\r\n]+/g, ' ').trim();
  const tsv = (R) => R.map((r) => r.map(cell).join('\t')).join('\n');
  const strip = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const ent = (s) => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, c) => { if (c[0] === '#') { const n = /^#x/i.test(c) ? parseInt(c.slice(2), 16) : +c.slice(1); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; }
    const k = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', euro: '€', eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', ccedil: 'ç', ocirc: 'ô', ucirc: 'û', icirc: 'î', deg: '°' }[c.toLowerCase()]; return k === undefined ? m : k; });

  // Nature du fichier d'après son contenu, jamais d'après son nom seul
  function sniff(u8, name) {
    const b = (i) => u8[i], head = String.fromCharCode.apply(null, Array.from(u8.slice(0, 3000)));
    if (head.slice(0, 1024).includes('%PDF-')) return 'pdf';
    if (b(0) === 0x50 && b(1) === 0x4B) return 'xlsx';
    if (b(0) === 0xD0 && b(1) === 0xCF && b(2) === 0x11 && b(3) === 0xE0) return 'xls';
    if ((b(0) === 0xFF && b(1) === 0xD8) || head.slice(1, 4) === 'PNG' || head.slice(4, 8) === 'ftyp') return 'image';
    const t = head.replace(/^(\xEF\xBB\xBF|\s)+/, '');
    if (/^OFXHEADER|<OFX>/i.test(t)) return 'ofx';
    if (/^!(type|account|option|clear)/i.test(t)) return 'qif';
    if (/^(<!doctype html|<html|<table|<meta)/i.test(t) || (/\.xls$/i.test(name || '') && /<t(able|r)\b/i.test(t))) return 'html';
    if (/^\{/.test(t) && /"(assets|movements|savings)"/.test(t)) return 'backup';
    return 'text';
  }

  // ---------- Décompression « deflate » (RFC 1951) : les anciens iPhone n'en ont pas dans le navigateur ----------
  const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  const DB_ = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], DX = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  function huff(len) { const count = new Uint16Array(16), sym = new Uint16Array(len.length), off = new Uint16Array(16); len.forEach((l) => { count[l]++; }); count[0] = 0;
    for (let i = 1; i < 16; i++) off[i] = off[i - 1] + count[i - 1]; len.forEach((l, s) => { if (l) sym[off[l]++] = s; }); return { count, sym }; }
  function inflate(src, size) {
    let out = new Uint8Array(Math.min(MAX, Math.max(1024, size || src.length * 4))), n = 0, pos = 0, buf = 0, cnt = 0;
    const bits = (k) => { while (cnt < k) { if (pos >= src.length) throw new Error('fichier incomplet'); buf |= src[pos++] << cnt; cnt += 8; } const v = buf & ((1 << k) - 1); buf >>>= k; cnt -= k; return v; };
    const room = (k) => { if (n + k > MAX) throw new Error('fichier trop gros'); if (n + k > out.length) { const o = new Uint8Array(Math.min(MAX, Math.max(n + k, out.length * 2))); o.set(out); out = o; } };
    const dec = (h) => { let code = 0, first = 0, idx = 0; for (let l = 1; l < 16; l++) { code |= bits(1); const c = h.count[l]; if (code - c < first) return h.sym[idx + code - first]; idx += c; first = (first + c) << 1; code <<= 1; } throw new Error('code inconnu'); };
    let FL, FD, last;
    do { last = bits(1); const type = bits(2);
      if (type === 0) { buf = 0; cnt = 0; const l = src[pos] | (src[pos + 1] << 8); pos += 4; if (!(pos + l <= src.length)) throw new Error('fichier incomplet'); room(l); out.set(src.subarray(pos, pos + l), n); n += l; pos += l; continue; }
      let hl, hd;
      if (type === 1) { if (!FL) { const a = []; for (let i = 0; i < 288; i++) a.push(i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8); FL = huff(a); FD = huff(Array(30).fill(5)); } hl = FL; hd = FD; }
      else if (type === 2) { const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, L = Array(19).fill(0), O = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]; for (let i = 0; i < nc; i++) L[O[i]] = bits(3);
        const h = huff(L), A = []; while (A.length < nl + nd) { const s = dec(h); if (s < 16) A.push(s); else { const v = s === 16 ? A[A.length - 1] : 0; let r = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); while (r--) A.push(v); } }
        hl = huff(A.slice(0, nl)); hd = huff(A.slice(nl, nl + nd)); }
      else throw new Error('bloc inconnu');
      for (;;) { const s = dec(hl); if (s === 256) break; if (s < 256) { room(1); out[n++] = s; continue; } const l = LB[s - 257] + bits(LX[s - 257]), d = dec(hd), dist = DB_[d] + bits(DX[d]); if (!(dist <= n)) throw new Error('distance inconnue'); room(l); for (let i = 0; i < l; i++, n++) out[n] = out[n - dist]; }
    } while (!last);
    return out.subarray(0, n);
  }
  function unzip(u8) {
    const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), F = {}; let e = u8.length - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('archive illisible');
    let p = v.getUint32(e + 16, true); const n = v.getUint16(e + 10, true), td = new TextDecoder();
    for (let i = 0; i < n && v.getUint32(p, true) === 0x02014b50; i++) { const m = v.getUint16(p + 10, true), cs = v.getUint32(p + 20, true), us = v.getUint32(p + 24, true), nl = v.getUint16(p + 28, true), off = v.getUint32(p + 42, true), name = td.decode(u8.subarray(p + 46, p + 46 + nl)), enc = v.getUint16(p + 8, true) & 1;
      F[name.replace(/^\//, '')] = () => { if (enc) throw new Error('protégé'); const s = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true), d = u8.subarray(s, s + cs); return td.decode(m === 0 ? d : inflate(d, us)); };
      p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true); }
    return F;
  }

  // ---------- Excel ----------
  const attr = (s, n) => { const m = s.match(new RegExp('(?:^|[\\s:])' + n + '="([^"]*)"')); return m ? ent(m[1]) : ''; };
  const texts = (s) => (s.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, '').match(/<(?:\w+:)?t(?:\s[^>]*)?>[\s\S]*?<\/(?:\w+:)?t>/g) || []).map((t) => ent(t.replace(/^<[^>]*>|<\/[^>]*>$/g, ''))).join('');
  const colOf = (r) => { let n = 0; for (const c of r.replace(/\d+$/, '')) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
  const numStr = (v) => { const n = Number(v); if (!isFinite(n)) return v; const t = String(Number(n.toPrecision(15))); return /e/i.test(t) ? n.toFixed(18).replace(/0+$/, '').replace(/\.$/, '') : t; };
  function serial(v, d1904) { const d = new Date(Math.round((+v - (d1904 ? 24107 : 25569)) * 864e5)), p = (x) => String(x).padStart(2, '0'); if (isNaN(d)) return String(v); const t = +v % 1 ? ' ' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes()) + ':' + p(d.getUTCSeconds()) : ''; return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate()) + t; }
  function xlsx(u8) {
    const F = unzip(u8), get = (n) => (F[n] ? F[n]() : ''), wb = get('xl/workbook.xml'); if (!wb) throw new Error('pas un classeur');
    const d1904 = /date1904="(1|true)"/.test(wb), rels = {}; (get('xl/_rels/workbook.xml.rels').match(/<(?:\w+:)?Relationship\b[^>]*>/g) || []).forEach((r) => { rels[attr(r, 'Id')] = attr(r, 'Target').replace(/^\/?(xl\/)?/, 'xl/'); });
    const SS = (get('xl/sharedStrings.xml').match(/<(?:\w+:)?si\b[^>]*?(?:\/>|>[\s\S]*?<\/(?:\w+:)?si>)/g) || []).map(texts), st = get('xl/styles.xml'), fmts = {};
    (st.match(/<(?:\w+:)?numFmt\b[^>]*>/g) || []).forEach((f) => { fmts[attr(f, 'numFmtId')] = attr(f, 'formatCode'); });
    const XF = ((st.match(/<(?:\w+:)?cellXfs\b[\s\S]*?<\/(?:\w+:)?cellXfs>/) || [''])[0].match(/<(?:\w+:)?xf\b[^>]*>/g) || []).map((x) => { const id = +attr(x, 'numFmtId'), f = (fmts[id] || '').replace(/"[^"]*"|\[[^\]]*\]|\\./g, ''); return (id >= 14 && id <= 17) || id === 22 || (id >= 27 && id <= 36) || (id >= 50 && id <= 58) || /[dy]/i.test(f) && !/[#0]/.test(f) ? 'd' : id === 9 || id === 10 || /%/.test(f) ? '%' : ''; });
    const out = [];
    (wb.match(/<(?:\w+:)?sheet\b[^>]*>/g) || []).forEach((s) => { const xml = get(rels[attr(s, 'id')] || ''), R = []; if (!xml || /hidden/i.test(attr(s, 'state'))) return;
      (xml.match(/<(?:\w+:)?row\b[^>]*>[\s\S]*?<\/(?:\w+:)?row>/g) || []).forEach((r) => { const L = []; let j = -1;
        (r.match(/<(?:\w+:)?c\b(?:[^>]*\/>|[^>]*>[\s\S]*?<\/(?:\w+:)?c>)/g) || []).forEach((c) => { const h = c.match(/^<[^>]*>/)[0], ref = attr(h, 'r'); j = ref ? colOf(ref) : j + 1; if (j > 200) return; const t = attr(h, 't'), m = c.match(/<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/), v = m ? ent(m[1]) : '', k = XF[+attr(h, 's') || 0];
          L[j] = t === 's' ? SS[+v] || '' : t === 'inlineStr' ? texts(c) : t === 'd' ? v.slice(0, 19).replace('T', ' ') : t === 'str' || t === 'b' || t === 'e' ? (t === 'e' ? '' : v) : v === '' ? '' : k === 'd' ? serial(v, d1904) : k === '%' ? numStr(+v * 100) + ' %' : numStr(v); });
        for (let i = 0; i < L.length; i++) if (L[i] === undefined) L[i] = ''; if (L.some((x) => x !== '')) R.push(L); });
      if (!R.length) return; const w = Math.max(...R.map((r) => r.length)); R.forEach((r) => { while (r.length < w) r.push(''); }); out.push(section(attr(s, 'name'), R)); });
    return out;
  }
  const section = (title, R) => ({ title: cell(title), text: tsv(R), count: Math.max(0, R.length - 1), head: [], book: true });

  // ---------- OFX (versions 1 et 2), QIF ----------
  function ofx(text) {
    const tag = (s, n) => { const m = s.match(new RegExp('<' + n + '>([^<\\r\\n]*)', 'i')); return m ? ent(m[1]).trim() : ''; }, out = [];
    (text.match(/<(CC)?STMTRS>[\s\S]*?(<\/(CC)?STMTRS>|$)/gi) || []).forEach((s) => { const id = tag(s, 'ACCTID'), cur = tag(s, 'CURDEF') || 'EUR', R = [['Date', 'Libellé', 'Montant', 'Devise']];
      s.split(/<STMTTRN>/i).slice(1).forEach((t) => { t = t.split(/<\/STMTTRN>|<\/BANKTRANLIST>/i)[0]; const d = tag(t, 'DTPOSTED'), a = tag(t, 'TRNAMT'), n = tag(t, 'NAME'), m = tag(t, 'MEMO'); if (!/^\d{8}/.test(d) || !/\d/.test(a)) return;
        R.push([d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6, 8), (m && !strip(m).includes(strip(n)) ? n + ' ' + m : m || n) || 'Opération', a.replace(',', '.').replace(/^\+/, ''), cur]); });
      if (R.length > 1) out.push(section((/^<CC/i.test(s) ? 'Carte' : 'Compte') + (id ? ' …' + id.slice(-4) : ''), R)); });
    return out;
  }
  function qif(text) {
    const out = []; let R = null, acc = '', inAcc = false, type = 'bank', o = {}, invest = false;
    const open = () => { if (!R) { R = [['Date', 'Libellé', 'Montant']]; out.push({ title: acc || 'Compte', R }); } };
    text.split(/\r\n|\r|\n/).forEach((l) => { const c = l[0], v = l.slice(1).trim();
      if (c === '!') { const t = v.toLowerCase(); o = {}; if (/^account/.test(t)) { inAcc = true; return; } if (/^type:/.test(t)) { inAcc = false; type = t.slice(5).trim(); R = null; } return; }
      if (c === '^') { if (inAcc) { acc = o.N || acc; } else if (/^(bank|ccard|cash|oth)/.test(type)) { if (o.D && /\d/.test(o.T || '')) { open(); R.push([o.D.replace(/['’]\s?/, '/').replace(/\s/g, ''), [o.P, o.M].filter((x, i, A) => x && A.indexOf(x) === i).join(' ') || o.L || 'Opération', o.T]); } } else if (/^invst/.test(type)) invest = true; o = {}; return; }
      if (c && !(c in o)) o[c === 'U' ? 'T' : c] = v; });
    const S = out.filter((x) => x.R.length > 1).map((x) => section(x.title, x.R)); S.invest = invest; return S;
  }
  // « .xls » de certaines banques : en réalité une page web avec un tableau
  function html(text) {
    return (text.replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>/gi, '').match(/<table\b[\s\S]*?(?=<table\b|<\/table>|$)/gi) || []).map((t, i) => { const R = (t.match(/<tr\b[\s\S]*?(?=<tr\b|<\/tr>|$)/gi) || []).map((r) => (r.match(/<t[dh]\b[\s\S]*?(?=<t[dh]\b|<\/t[dh]>|$)/gi) || []).map((c) => ent(c.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim())).filter((r) => r.some(Boolean)); return section('Tableau ' + (i + 1), R); }).filter((s) => s.count > 0);
  }
  const api = { sniff, inflate, xlsx, ofx, qif, html };
  root.FileFmt = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
