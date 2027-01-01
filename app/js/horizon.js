/* Patrimeo — nouveau design « Horizon ».
   Ce fichier ne contient que de l'affichage : aucun calcul financier, aucune écriture de données hors du réglage settings.ui.
   Chaque fonction d'affichage de l'appli est enveloppée : quand le réglage est éteint, la version d'origine s'exécute telle quelle. */
(() => {
  const W = window, H = {};
  const wrap = (name, fn) => { const o = W[name]; if (typeof o !== 'function') { console.error('Horizon : fonction absente ' + name); return; }
    H[name] = o; W[name] = function (...a) { return HZ.on ? fn.call(this, o, ...a) : o.apply(this, a); }; };
  const strip = (s) => String(s == null ? '' : s).replace(/<[^>]+>/g, '');
  const dLong = (d) => String(d).includes('T') ? histDate(d) : pd(d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const dShort = (d) => String(d).includes('T') ? hourOf(d) : pd(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }).replace(/^1 /, '1er ');
  const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);

  // ---------- Grand chiffre : centimes en petit ----------
  // Le texte reste identique (« 47 190,78 € »), seule la taille des centimes change.
  const big = (s) => { if (String(s).includes(AMT.DOTS)) return String(s).replace(/^(.*?)([\s\u00a0]*€)$/, '<span class="msk">$1</span><span class="ct">$2</span>'); const m = /^([+\-−]?[\d\s\u00a0\u202f]+)(,\d+)?([\s\u00a0\u202f]*€)$/.exec(String(s)); return m ? m[1] + `<span class="ct${m[2] ? '' : ' r'}">${m[2] || ''}${m[3]}</span>` : s; };
  wrap('heroCard', (o, a) => {
    const t = a.pill && a.pill.tone || (a.boxes || []).map((b) => (/pbox (pos|neg)/.exec(b) || [])[1]).find(Boolean) || '';
    const len = Math.max(0, ...(a.stats || []).map((x) => strip(x.v).replace(/&nbsp;/g, ' ').length)), long = len > 11 ? ' long' : len > 8 ? ' mid' : '';
    return o(Object.assign({}, a, { value: big(a.value) })).replace('class="hero3"', `class="hero3${t === 'pos' || t === 'neg' ? ' t-' + t : ''}"`).replace('class="h-st"', `class="h-st${long}"`);
  });
  wrap('countUp', (o, el, to) => { if (!el) return; el.innerHTML = big(eur(to)); }); // le montant exact s'affiche tout de suite, sans compteur animé

  // ---------- Barre du bas ----------
  wrap('renderNav', (o) => { o(); document.querySelectorAll('#nav a').forEach((a) => { const l = a.textContent.trim(); a.setAttribute('aria-label', l); a.innerHTML = a.querySelector('svg').outerHTML + `<span class="nl">${l}</span>`; }); });

  // ---------- Courbes ----------
  const xAt = (pts, X, x) => pts.reduce((b, p) => Math.abs(X(p.d) - x) < Math.abs(X(b.d) - x) ? p : b, pts[0]);
  const yOn = (pts, X, Y, x) => { let i = 0; while (i < pts.length - 2 && X(pts[i + 1].d) < x) i++; const a = pts[i], b = pts[i + 1] || a, w = X(b.d) - X(a.d); return Y(a.v) + (Y(b.v) - Y(a.v)) * (w ? Math.max(0, Math.min(1, (x - X(a.d)) / w)) : 0); };
  const time = (d) => pd(d).getTime();
  const width = () => W.hzCol || Math.min(W.innerWidth, 1000); // hzCol : colonne des courbes sur ordinateur et tablette (desktop.js)
  // Échelle honnête : une variation minuscule ne doit pas ressembler à une montagne (étendue minimale : 2 % de la valeur)
  const scale = (vs, top, bot, min) => { let lo = Math.min(...vs), hi = Math.max(...vs); const need = Math.max(Math.abs(hi) * (min || 0), 1); if (hi - lo < need) { const c = (hi + lo) / 2; lo = c - need / 2; hi = c + need / 2; } return { lo, hi, Y: (v) => bot - (v - lo) / (hi - lo) * (bot - top) }; };
  const pathOf = (pts, X, Y) => 'M' + pts.map((p) => X(p.d).toFixed(1) + ',' + Y(p.v).toFixed(1)).join(' L');

  // Repères d'une courbe (v38) : montants ronds à droite, dates (ou heures) en bas. Aucun repère hors de la courbe.
  const money = (v) => masked() ? AMT.DOTS + '\u00a0€' : new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(v).replace(/\u202f/g, '\u00a0') + '\u00a0€';
  let TK = 1; // taille réelle du texte par rapport à 100 % (voir bigText) : les axes réservent la place qu'il faut
  const yMarks = (S) => { const L = Fin.niceTicks(S.lo, S.hi, 4).map((v) => ({ v, t: money(v) })); return { L, gut: Math.max(...L.map((x) => x.t.length)) * 6.3 * TK + 18 }; };
  const yAxis = (Y, S, CW, w) => Y.L.map(({ v, t }) => { const y = S.Y(v).toFixed(1); return `<line x1="0" x2="${CW}" y1="${y}" y2="${y}" class="gl"/><text class="ay" x="${w - 8}" y="${+y + 4}" text-anchor="end">${t}</text>`; }).join('');
  const xAxis = (d0, d1, X, CW, y) => { const t0 = time(d0), t1 = time(d1), hr = String(d0).includes('T'), days = Math.round((t1 - t0) / 864e5), max = Math.max(2, Math.min(7, Math.floor(CW / (82 * TK)))), n = hr ? Math.min(max, 4) : Math.min(max, days + 1);
    const f = (d) => hr ? hourOf(d) : days <= 8 ? pd(d).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' }) : days <= 330 ? pd(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }).replace(/^1 /, '1er ') : pd(d).toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' });
    const L = []; for (let i = 0; i < n; i++) { const t = t0 + (t1 - t0) * i / Math.max(1, n - 1), d = i === 0 ? d0 : i === n - 1 ? d1 : hr ? isoAt(t) : ymd(new Date(t + 36e5)), s = f(d); if (!L.some((x) => x.s === s)) L.push({ d, s }); }
    let edge = -9; return L.map(({ d, s }, i) => { const x = X(d), wd = s.length * 6.4, a = i === 0 ? 'start' : x + wd / 2 > CW + 30 ? 'end' : 'middle', l = Math.max(8, a === 'start' ? 8 : a === 'end' ? x - wd : x - wd / 2); if (l < edge + 6) return ''; edge = l + wd; return `<text class="ax" x="${(a === 'start' ? 8 : x).toFixed(1)}" y="${y}" text-anchor="${a}">${s}</text>`; }).join(''); };

  const REL = [['ep', 'Épargne', '#2A93A3', 'epargne', 'savings'], ['av', 'Assurance-vie', '#6474CE', 'life', 'life'], ['pe', 'PER', '#8963BC', 'per', 'per'], ['im', 'Immobilier', '#B08A4E', 'immo', 'realty'],
    ['bo', 'Bourse', '#3474D0', 'bourse', 'stocks'], ['cr', 'Crypto', '#C77A24', 'bourse', 'crypto'], ['cf', 'Projets', '#71849C', 'crowd', 'crowd']];
  let RS = null, focus = null, relOn = false; // relOn : reliefs par catégorie affichés (éteint à l'ouverture)
  wrap('histCard', (o, inl) => {
    if (!inl) return o(inl);
    const ex = hasExample(); if (!ex && !histRead().length) return '';
    const L = ex ? [] : histWin(histPer);
    const tabs = `<div class="ptabs hper hz-bar" role="tablist" aria-label="Période">${Object.keys(HPER).map((p) => `<button type="button" role="tab" aria-selected="${histPer === p}" class="ptab${histPer === p ? ' on' : ''}" onclick="setHistPer('${p}')">${HPER[p]}</button>`).join('')}</div>`;
    if (L.length < 2) { RS = null; return `<div class="hist in"><div class="hz-read">${histNote(L.length)}</div>${ex ? '' : tabs}${exLink()}</div>`; }
    const w = width(), tot = L.map((h) => ({ d: h.d, v: +h.net })), S = scale(tot.map((p) => p.v), 26, 150, .01), YM = yMarks(S), CW = w - YM.gut;
    const t0 = time(L[0].d), t1 = Math.max(t0 + 1, time(L[L.length - 1].d)), X = (d) => (time(d) - t0) / (t1 - t0) * CW;
    const cls0 = REL.filter(([k, , , , m]) => modOn(m)).map(([k, n, c, tab]) => ({ k, n, c, tab, pts: L.filter((h) => h[k] != null).map((h) => ({ d: h.d, v: +h[k] })) })).filter((r) => r.pts.length > 1 && r.pts.some((p) => p.v > .5)), cls = relOn ? cls0 : [];
    if (!cls.some((r) => r.k === focus)) focus = null;
    const h = cls.length ? 176 + 34 * Math.max(2, cls.length) : 170, step = cls.length ? (h - 200) / Math.max(1, cls.length - 1 || 1) : 0;
    cls.forEach((r, i) => { const base = cls.length === 1 ? h - 24 : 200 + step * i; r.S = scale(r.pts.map((p) => p.v), base - 44, base, .02); });
    const last = tot[tot.length - 1], H1 = h + 22;
    const rel = cls.map((r) => { const e = r.pts[r.pts.length - 1], d = pathOf(r.pts, X, r.S.Y); return `<g data-k="${r.k}" class="hz-rel"><path d="${d} L${X(e.d).toFixed(1)},${h} L${X(r.pts[0].d).toFixed(1)},${h} Z" fill="${r.c}" fill-opacity=".16"/><path d="${d}" fill="none" stroke="${r.c}" stroke-width="1.7" stroke-linejoin="round"/></g>`; }).join('');
    const ty = S.Y(last.v), ink = relOn ? 'var(--ink)' : '#D98324';
    RS = { L, tot, cls, X, S, CW, h, w, net: r2(consolidate().net) };
    return `<div class="hist in"><div class="hzc" id="hzc"><svg width="${w}" height="${H1}" viewBox="0 0 ${w} ${H1}" role="img" aria-label="Évolution de votre patrimoine net, de ${eur(tot[0].v)} à ${eur(last.v)}, ${histSpan(L)}">
      ${yAxis(YM, S, CW, w)}${relOn ? '' : `<path d="${pathOf(tot, X, S.Y)} V${h} H0 Z" fill="#D98324" fill-opacity=".13"/>`}${rel}
      <path class="hline" d="${pathOf(tot, X, S.Y)}" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${CW}" cy="${ty}" r="5" fill="#D98324"/>
      ${xAxis(L[0].d, L[L.length - 1].d, X, CW, H1 - 5)}<g id="hzx" style="display:none"></g></svg></div>
      <div class="hz-read" id="hzr">${defRead()}</div>${tabs}
      ${cls.length ? `<div class="hz-leg">${cls.map((r) => `<button data-k="${r.k}" onclick="hzFocus('${r.k}')"><i style="background:${r.c}"></i>${r.n}</button>`).join('')}</div>
      <div class="hz-hint">Chaque relief a sa propre échelle. Leurs hauteurs ne se comparent pas entre elles.</div>` : ''}
      <div class="hz-foot"><span>${exLink()}</span>${cls0.length ? `<button type="button" class="hz-lnk" aria-expanded="${relOn}" onclick="hzRel()">${relOn ? 'Masquer le détail' : 'Voir par catégorie'}</button>` : ''}</div></div>`;
  });
  W.hzRel = () => { relOn = !relOn; focus = null; keepScroll(() => renderDash()); };
  const defRead = () => { const f = RS.tot[0], l = RS.tot[RS.tot.length - 1], g = r2(RS.net - f.v); return `<b class="${tone(g)}">${sgnEur(g)}${f.v ? ' (' + sgnPct(g / Math.abs(f.v)) + ')' : ''}</b> ${histSpan(RS.L)}, versements compris${relOn ? `<br>${dShort(f.d)} : ${eur(f.v)}, ${dShort(l.d)} : ${eur(l.v)}` : ''}`; };
  W.hzFocus = (k) => { if (!RS) return; if (k && k === focus) { const r = RS.cls.find((x) => x.k === k); nav('placements'); setPlace(r.tab); focus = null; return; }
    focus = k; document.querySelectorAll('.hz-rel').forEach((g) => { g.style.opacity = !k || g.dataset.k === k ? 1 : .22; });
    document.querySelectorAll('.hz-leg button').forEach((b) => { b.classList.toggle('on', b.dataset.k === k); const n = REL.find((r) => r[0] === b.dataset.k)[1]; b.lastChild.textContent = b.dataset.k === k ? 'Ouvrir ' + n + ' ›' : n; });
    const el = $('#hzr'); if (!el) return; if (!k) { el.innerHTML = defRead(); return; }
    const r = RS.cls.find((x) => x.k === k), v = r.pts[r.pts.length - 1].v, g = r2(v - r.pts[0].v); el.innerHTML = `<b>${r.n} : ${eur(v)}</b>, <span class="${tone(g)}">${sgnEur(g)}</span> ${histSpan(RS.L)}, versements compris`; };
  // Lecture au doigt : on s'arrête toujours sur une valeur réellement enregistrée
  const scrubEnd = () => { const x = $('#hzx'), v = $('#heroval'); if (!x || !v || !v.dataset.scrub) return; x.style.display = 'none'; delete v.dataset.scrub; v.innerHTML = big(eur(RS.net)); const l = $('#v-dash .h-l'); if (l && l.dataset.o) { l.innerHTML = l.dataset.o; delete l.dataset.o; } focus ? (() => { const k = focus; focus = null; W.hzFocus(k); })() : ($('#hzr').innerHTML = defRead()); };
  const scrub = (px) => { const v = $('#heroval'), g = $('#hzx'); if (!v || !g) return; const p = xAt(RS.tot, RS.X, px), x = RS.X(p.d), diff = r2(p.v - RS.net); v.dataset.scrub = '1'; v.innerHTML = big(eur(p.v));
    const l = $('#v-dash .h-l'); if (l && !l.dataset.o) l.dataset.o = l.innerHTML; if (l) l.textContent = cap1(dLong(p.d));
    g.style.display = ''; g.innerHTML = `<line x1="${x}" x2="${x}" y1="14" y2="${RS.h}" stroke="var(--ink2)"/>` + RS.cls.map((r) => r.pts.some((q) => q.d === p.d) ? `<circle cx="${x}" cy="${yOn(r.pts, RS.X, r.S.Y, x)}" r="4" fill="${r.c}" stroke="var(--bg)" stroke-width="2"/>` : '').join('') + `<circle cx="${x}" cy="${RS.S.Y(p.v)}" r="5.5" fill="var(--ink)" stroke="var(--bg)" stroke-width="2"/>`;
    const h = RS.L.find((q) => q.d === p.d), k = focus && RS.cls.find((r) => r.k === focus);
    $('#hzr').innerHTML = k && h[k.k] != null ? `<b>${k.n} : ${eur(+h[k.k])}</b> à cette date` : Math.abs(diff) < .005 ? "Valeur d'aujourd'hui" : `<b>${eur(Math.abs(diff))}</b> de ${diff < 0 ? 'moins' : 'plus'} que maintenant`; };
  const hit = (x, y) => { for (let i = RS.cls.length - 1; i >= 0; i--) { const r = RS.cls[i]; if (y >= yOn(r.pts, RS.X, r.S.Y, x) - 3) return r.k; } return null; };

  // Petite courbe d'un écran ou d'une fiche ; pts = [{d, v, buy}]
  const SP = {}; let spN = 0;
  const spark = (pts, col, note) => { if (!pts || pts.length < 2) return `<div class="hz-read">${note && note.empty || 'La courbe se construit. L\'appli ajoute un point chaque jour.'}</div>`;
    const id = 'sp' + (++spN), w = Math.min(width(), note && note.sheet ? 560 : 1000), h = 150, S = scale(pts.map((p) => p.v), 14, 128, .02), YM = yMarks(S), CW = w - YM.gut, t0 = time(pts[0].d), t1 = Math.max(t0 + 1, time(pts[pts.length - 1].d)), X = (d) => (time(d) - t0) / (t1 - t0) * CW, last = pts[pts.length - 1], d = pathOf(pts, X, S.Y);
    const buys = (note && note.buys || []).filter((b) => time(b) >= t0).map((b) => `<circle cx="${X(b).toFixed(1)}" cy="${yOn(pts, X, S.Y, X(b)).toFixed(1)}" r="3.6" fill="#F7931A" stroke="var(--bg)" stroke-width="1.6"/>`).join('');
    const g = r2(last.v - pts[0].v), def = `<b class="${tone(g)}">${sgnEur(g)}</b> depuis ${String(pts[0].d).includes('T') ? '' : 'le '}${dShort(pts[0].d)}${note && note.txt ? ', ' + note.txt : ''}`;
    SP[id] = { pts, X, S, w, h, def };
    return `<div class="hzc" data-sp="${id}"><svg width="${w}" height="${h + 22}" viewBox="0 0 ${w} ${h + 22}" role="img" aria-label="Évolution de ${eur(pts[0].v)} à ${eur(last.v)}">
      ${yAxis(YM, S, CW, w)}<path d="${d} V${h} H0 Z" fill="${col}" fill-opacity=".15"/><path d="${d}" fill="none" stroke="${col}" stroke-width="2.2" stroke-linejoin="round"/>${buys}<circle cx="${X(last.d).toFixed(1)}" cy="${S.Y(last.v).toFixed(1)}" r="4.5" fill="${col}"/>${xAxis(pts[0].d, last.d, X, CW, h + 17)}<g class="sx"></g></svg></div><div class="hz-read" id="r${id}">${def}</div>`; };
  const spScrub = (box, px) => { const s = SP[box.dataset.sp]; if (!s) return; const p = xAt(s.pts, s.X, px), x = s.X(p.d); box.querySelector('.sx').innerHTML = `<line x1="${x}" x2="${x}" y1="0" y2="${s.h}" stroke="var(--ink2)"/><circle cx="${x}" cy="${s.S.Y(p.v)}" r="5" fill="var(--ink)" stroke="var(--bg)" stroke-width="2"/>`; $('#r' + box.dataset.sp).innerHTML = `<b>${eur(p.v)}</b> ${String(p.d).includes('T') ? 'à' : 'le'} ${dShort(p.d)}`; };
  const spEnd = (box) => { const s = SP[box.dataset.sp]; if (!s) return; box.querySelector('.sx').innerHTML = ''; const r = $('#r' + box.dataset.sp); if (r) r.innerHTML = s.def; };

  // Un seul gestionnaire de gestes pour toutes les courbes
  let down = null;
  const boxOf = (e) => HZ.on && e.target.closest && e.target.closest('.hzc');
  const move = (box, e) => { const x = (e.clientX - box.getBoundingClientRect().left); box.id === 'hzc' ? scrub(x) : spScrub(box, x); };
  const end = (box) => box.id === 'hzc' ? scrubEnd() : spEnd(box);
  document.addEventListener('pointerdown', (e) => { const b = boxOf(e); down = b ? { b, x: e.clientX, y: e.clientY, m: false } : null; });
  document.addEventListener('pointermove', (e) => { if (down) { const dx = Math.abs(e.clientX - down.x), dy = Math.abs(e.clientY - down.y); if (!down.m && dx > 7 && dx > dy) down.m = true; if (down.m) move(down.b, e); return; }
    if (e.pointerType === 'mouse') { const b = boxOf(e); if (b) { move(b, e); W.__hzHover = b; } else if (W.__hzHover) { end(W.__hzHover); W.__hzHover = null; } } });
  document.addEventListener('pointerup', (e) => { const d = down; down = null; if (!d) return; if (d.m) { end(d.b); return; }
    if (d.b.id === 'hzc') { const r = d.b.getBoundingClientRect(), k = hit(e.clientX - r.left, e.clientY - r.top); scrubEnd(); W.hzFocus(k); } else { move(d.b, e); const b = d.b; setTimeout(() => { if (!down) end(b); }, 1800); } });
  document.addEventListener('pointercancel', () => { if (down && down.m) end(down.b); down = null; });

  // ---------- Séries réelles d'un écran, d'un titre, d'un compte ----------
  const classPts = (ks) => { const L = histWin(histPer).filter((h) => ks.some((k) => h[k] != null)); return L.map((h) => ({ d: h.d, v: r2(ks.reduce((a, k) => a + (+h[k] || 0), 0)) })); };
  const assetPts = (a) => { const M = new Map(); (DB.histPx || []).filter((p) => p.name === a.name).forEach((p) => { const { R, eve } = monthEnd(p.m), q = qtyAt(a, R); if (q > 1e-12) M.set(eve, q * p.px); });
    (DB.dayPx || []).filter((p) => p.name === a.name).forEach((p) => { const q = qtyAt(a, ymd(new Date(pd(p.d).getTime() + 36e5 * 30))); if (q > 1e-12) M.set(p.d, q * p.px); });
    const c = assetCalc(a); if (c.qty) M.set(ymd(today()), c.value); return [...M].map(([d, v]) => ({ d, v: r2(v) })).sort((x, y) => x.d < y.d ? -1 : 1); };
  const savingPts = (s) => { const E = {}; DB.movements.forEach((m) => { const v = movEffect(m, s.name); if (v) E[m.d] = (E[m.d] || 0) + v; }); if (s.type === 'Compte courant') (DB.expenses || []).forEach((e) => { E[e.d] = (E[e.d] || 0) - (+e.amt || 0); });
    const out = []; let b = 0; Object.keys(E).sort().forEach((d) => { if (out.length) { const eve = ymd(new Date(pd(d).getTime() - 36e5 * 12)); if (eve > out[out.length - 1].d) out.push({ d: eve, v: r2(b) }); } b += E[d]; out.push({ d, v: r2(b) }); }); const t = ymd(today()); if (out.length && out[out.length - 1].d < t) out.push({ d: t, v: r2(b) }); return out; };
  const inHero = (root, html) => { const h = root && root.querySelector('.hero3'); if (!h || h.querySelector('.hzc')) return; const ref = h.querySelector('.pboxes, .h-sep'); const box = document.createElement('div'); box.innerHTML = html; ref ? h.insertBefore(box, ref) : h.appendChild(box); };

  // ---------- Logos des banques et plateformes (Brandfetch, seul le nom de domaine est envoyé) ----------
  // La liste des établissements est dans establishments.js
  W.hzBrand = (n) => { const f = Estab.findEstablishment(n), k = brandKey(); return f && f.domain && k ? `https://cdn.brandfetch.io/domain/${f.domain}/w/80/h/80/fallback/404?c=${encodeURIComponent(k)}` : ''; };
  const img = (u) => `<img src="${esc(u)}" alt="" loading="lazy" referrerpolicy="${refPol(u)}" onerror="this.closest('.pf')?this.closest('.pf').remove():this.remove()">`;
  wrap('logoHtml', (o, a) => { const u = W.hzBrand(a.env === 'PEA' ? (DB.pea || {}).bank : a.env); return `<span class="hz-lo">${o(a)}${u ? `<span class="pf">${img(u)}</span>` : ''}</span>`; });
  const bankLogo = (root, re) => root.querySelectorAll('.lgrp > .fiche').forEach((f) => { const m = re.exec(f.getAttribute('onclick') || ''), s = m && DB.savings[+m[1]], sp = f.querySelector('.spread'); if (!s || !sp || sp.querySelector('.hz-lo')) return; const u = W.hzBrand(s.bank);
    const el = document.createElement('span'); el.className = 'hz-lo'; el.innerHTML = `<span class="ini" style="background:#71849C">${esc((s.bank || s.name).replace(/[^A-Za-zÀ-ÿ0-9]/g, '').slice(0, 2).toUpperCase())}${u ? img(u) : ''}</span>`; sp.firstElementChild.style.flex = '1'; sp.prepend(el); });

  // ---------- Champ « Établissement » : noms proposés pendant la saisie, logo dès que le nom est reconnu ----------
  const BANKF = ['s_bank', 'l_bank', 'p_bank', 'pe_bank', 'c_plat'];
  const ini2 = (n) => esc((n || '?').replace(/[^A-Za-zÀ-ÿ0-9]/g, '').slice(0, 2).toUpperCase());
  const suggest = (q) => { const k = Estab.normName(q); if (!k) return []; const L = Estab.establishments.map((e) => ({ e, n: Estab.normName(e.name) })), hit = Estab.findEstablishment(q), a = L.filter((x) => x.n.startsWith(k)), b = L.filter((x) => !a.includes(x) && (' ' + x.n).includes(' ' + k));
    const R = [...(hit ? [hit.name] : []), ...a.concat(b).map((x) => x.e.name)].filter((n, i, A) => A.indexOf(n) === i).slice(0, 4); return R.length === 1 && Estab.normName(R[0]) === k ? [] : R; };
  const bankField = (el) => { if (!el || el.closest('.est')) return; const w = document.createElement('div'); w.className = 'est'; el.replaceWith(w); w.innerHTML = `<span class="est-l" aria-hidden="true"></span><ul class="est-s" role="listbox" id="${el.id}_sug" aria-label="Établissements proposés" hidden></ul>`; w.prepend(el);
    const lg = w.querySelector('.est-l'), ul = w.querySelector('.est-s'); let k = -1, last = null;
    Object.entries({ role: 'combobox', 'aria-autocomplete': 'list', 'aria-expanded': 'false', 'aria-controls': ul.id, autocomplete: 'off', spellcheck: 'false' }).forEach(([a, v]) => el.setAttribute(a, v));
    const logo = () => { const f = Estab.findEstablishment(el.value), n = f ? f.name : ''; if (n === last) return; last = n; w.classList.toggle('has', !!f); const u = f && W.hzBrand(f.name); lg.innerHTML = f ? `<span class="ini" style="background:#5C6F86">${ini2(f.name)}${u ? img(u) : ''}</span>` : ''; };
    const close = () => { ul.hidden = true; k = -1; el.setAttribute('aria-expanded', 'false'); el.removeAttribute('aria-activedescendant'); };
    const pick = (n) => { el.value = n; el.dispatchEvent(new Event('change', { bubbles: true })); logo(); close(); };
    const draw = () => { const R = suggest(el.value); k = -1; el.removeAttribute('aria-activedescendant'); ul.innerHTML = R.map((n, i) => `<li role="option" id="${ul.id}${i}" aria-selected="false">${esc(n)}</li>`).join(''); ul.hidden = !R.length; el.setAttribute('aria-expanded', String(!!R.length));
      [...ul.children].forEach((li, i) => { li.onpointerdown = (e) => e.preventDefault(); li.onclick = () => pick(R[i]); }); };
    el.addEventListener('input', () => { logo(); draw(); }); el.addEventListener('blur', close);
    el.addEventListener('keydown', (e) => { const L = [...ul.children]; if (ul.hidden || !L.length) return;
      if (e.key === 'Escape') { e.stopPropagation(); close(); } else if (e.key === 'Enter' && k >= 0) { e.preventDefault(); pick(L[k].textContent); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); k = (k + (e.key === 'ArrowDown' ? 1 : k < 0 ? 0 : -1) + L.length) % L.length; L.forEach((li, i) => li.setAttribute('aria-selected', String(i === k))); el.setAttribute('aria-activedescendant', L[k].id); } });
    logo(); };
  wrap('openSheet', (o, h) => { o(h); BANKF.forEach((id) => bankField($('#' + id))); });

  // ---------- Accueil simplifié : combien, où, quoi faire. Le reste est dans « Plus de détails ». ----------
  // Mots simples pour chaque catégorie (aucun jargon sur l'Accueil)
  const WHAT = { ep: 'Livrets et comptes', av: 'Moyen et long terme', pe: 'Jusqu\'à la retraite', im: 'Valeur estimée', bo: 'Actions et fonds', cr: 'Bitcoin et autres', cf: 'Argent prêté' };
  const LONG = { pe: 'Retraite (PER)', cf: 'Projets' };
  const row = (on, ic, t, d, v, cls) => `<button type="button" class="hz-row" onclick="${on}">${ic}<span class="m"><b>${t}</b>${d ? `<small>${d}</small>` : ''}</span>${v ? `<span class="v ${cls || ''}">${v}</span>` : ''}<i class="go" aria-hidden="true">›</i></button>`;
  const ico = (n) => `<span class="ricon">${svgI(n)}</span>`;
  W.hzCats = () => { const B = breakdownNow(), all = REL.map(([k, n, c, tab, m]) => ({ k, n: LONG[k] || n, c, tab, on: modOn(m), v: B[k] })).filter((x) => x.v > .5), L = all.filter((x) => x.on).sort((a, b) => b.v - a.v), hid = all.filter((x) => !x.on);
    return { L, hid, hv: r2(hid.reduce((a, x) => a + x.v, 0)), tot: r2(all.reduce((a, x) => a + x.v, 0)), debt: B.dt, net: B.net }; };
  const ICN = { ep: 'bank', av: 'shield', pe: 'sun', im: 'home', bo: 'chart', cr: 'gem', cf: 'build' };
  const disc = (n, c) => `<span class="dc" style="--c:${c}">${svgI(n)}</span>`;
  const pctOf = (v, t) => v / t < .01 ? '< 1 %' : fin(Math.round(v / t * 100)) + '\u00a0%';
  // ---------- Tuiles à dessin : chaque catégorie montre ce qui compte pour elle ----------
  // Tous les montants viennent des calculs de l'appli ; une donnée absente retire le dessin, jamais le montant.
  const mini = (pts, c, h, lab) => { if (!pts || pts.length < 2) return ''; const X = (() => { const t0 = time(pts[0].d), t1 = Math.max(t0 + 1, time(pts[pts.length - 1].d)); return (d) => (time(d) - t0) / (t1 - t0) * 300; })(), S = scale(pts.map((p) => p.v), 5, h - 5, .02), d = pathOf(pts, X, S.Y);
    return `<svg class="mini" viewBox="0 0 300 ${h}" preserveAspectRatio="none" style="height:${h}px" role="img" aria-label="${lab}, de ${eur(pts[0].v)} à ${eur(pts[pts.length - 1].v)}"><path d="${d} V${h} H0 Z" fill="${c}" fill-opacity=".2"/><path d="${d}" fill="none" stroke="${c}" stroke-width="2.2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`; };
  const segs = (n, done) => `<span class="segs">${Array.from({ length: n }, (_, i) => `<i><u style="width:${(Math.max(0, Math.min(1, done - i)) * 100).toFixed(0)}%"></u></i>`).join('')}</span>`;
  const yearsSince = (d) => Math.max(0, (today() - pd(d)) / 31557600000);
  const recent = (k) => { const from = ymd(new Date(today().getTime() - 60 * 864e5)); return histRead().filter((h) => h[k] != null && h.d >= from).map((h) => ({ d: h.d, v: +h[k] })); };
  const dayOf = (cr) => { const D = dayStats(DB.assets.filter((a) => (a.type === 'Crypto') === cr)); return D.amount == null ? null : D; };
  const ART = {
    im: () => { const R = realEstate(), own = r2(R.value - R.debt); if (!(R.value > 0)) return ''; if (R.debt < .5) return '<small class="nt">Sans crédit, entièrement à vous</small>';
      const p = Math.max(0, Math.min(1, own / R.value)); return `<span class="own"><i style="flex:${p}"></i><u style="flex:${1 - p}"></u></span><span class="two"><span><small>À vous</small><b>${eur(own)}</b></span><span><small>À la banque</small><b>${eur(R.debt)}</b></span></span>`; },
    ep: () => { const L = DB.savings.filter((s) => !s.life).map((s) => ({ s, x: ceilingInfo(s) })).filter((r) => r.x), free = r2(L.reduce((a, r) => a + Math.max(0, ceilFor(r.s) * (1 - r.x.ratio)), 0)); if (!L.length) return '';
      const T = L.map((r) => r.s.type), top = L.slice().sort((a, b) => (b.s.cap || 0) - (a.s.cap || 0)).slice(0, 3);
      return `<span class="jars">${top.map(({ s, x }) => `<span><i><u style="height:${Math.max(0, Math.min(100, x.ratio * 100)).toFixed(0)}%"></u></i><b>${esc(T.filter((t) => t === s.type).length > 1 ? s.name : s.type)}</b><small>${fin(Math.round(x.ratio * 100))} %</small></span>`).join('')}</span><small class="nt">${free > 0 ? `Encore ${eur(free)} de place sur vos livrets` : 'Vos livrets sont pleins'}</small>`; },
    av: () => { const L = DB.savings.filter((s) => s.type === 'Assurance-vie' && s.open).sort((a, b) => (b.cap || 0) - (a.cap || 0)), s = L[0]; if (!s) return ''; const d8 = Fin.life8(s.open), ok = d8 <= ymd(today());
      return segs(8, ok ? 8 : yearsSince(s.open)) + `<small class="nt">${L.length > 1 ? esc(s.name) + ' : ' : ''}${ok ? (L.length > 1 ? 'plus' : 'Plus') + ' de 8 ans' : '8 ans le ' + pd(d8).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er ')}</small>`; },
    pe: () => { const Y = perYear(); if (!(Y.plafond > 0)) return ''; const p = Math.max(0, Math.min(1, Y.deducted / Y.plafond)), K = Math.PI * 46;
      return `<svg class="arc" viewBox="0 0 112 62" role="img" aria-label="${Math.round(p * 100)} % du plafond ${Y.y} utilisé"><path d="M10 56A46 46 0 0 1 102 56" class="tr"/><path d="M10 56A46 46 0 0 1 102 56" stroke="var(--c)" stroke-dasharray="${(K * p).toFixed(1)} ${K.toFixed(1)}"/><text x="56" y="54" text-anchor="middle">${Math.round(p * 100)} %</text></svg><small class="nt">${Y.left > 0 ? eur(Y.left) + ' encore déductibles' : 'Plafond ' + Y.y + ' atteint'}</small>`; },
    cf: () => { const A = DB.crowd.filter((c) => crowdActive(c)).map((c) => ({ c, k: crowdCalc(c) })); if (!A.length) return ''; const bad = (r) => r.k.mature || r.c.st === 'Retard' || r.c.st === 'Défaut', back = r2(A.filter(bad).reduce((a, r) => a + r.k.capital, 0));
      const L = A.sort((a, b) => bad(b) - bad(a) || b.k.capital - a.k.capital), rest = L.length > 5 ? L.length - 4 : 0;
      return `<span class="prj">${(rest ? L.slice(0, 4) : L).map((r) => `<span${bad(r) ? ' class="bad"' : ''}><i><u style="width:${(r.k.total ? Math.min(1, r.k.elapsed / r.k.total) * 100 : 0).toFixed(0)}%"></u></i><small>${esc(r.c.name)}</small></span>`).join('')}</span><small class="nt${back > 0 ? ' bad' : ''}">${back > 0 ? eur(back) + ' à récupérer' : rest ? `et ${rest} autres projets` : 'Durée écoulée de chaque projet'}</small>`; },
    bo: () => mini(recent('bo'), 'var(--c)', 70, 'Bourse sur deux mois'), cr: () => mini(recent('cr'), 'var(--c)', 70, 'Crypto sur deux mois') };
  const EDGE = { bo: 1, cr: 1 };   // la courbe touche les bords de la tuile
  const catTile = (x, tot, cls) => { let art = ''; try { art = ART[x.k] ? ART[x.k]() : ''; } catch (e) { console.error('Dessin ' + x.k, e); } const D = x.k === 'bo' ? dayOf(false) : x.k === 'cr' ? dayOf(true) : null;
    return `<button type="button" class="dz ${cls}${art && EDGE[x.k] ? ' edge' : ''}" style="--c:${x.c}" onclick="${x.on || `nav('placements');setPlace('${x.tab}')`}"><span class="dh"><span class="ti">${svgI(ICN[x.k] || 'grid')}</span><b>${x.n}</b></span><span class="dv"><strong>${eur(x.v)}</strong><em>${pctOf(x.v, tot)}</em></span>${D ? `<span class="dd ${tone(D.amount)}">${sgnEur(D.amount)}${D.pct != null ? ' (' + sgnPct2(D.pct / 100) + ')' : ''} aujourd'hui</span>` : ''}${art || (x.d ? `<small class="nt">${x.d}</small>` : '')}</button>`; };
  // Mise en page sans trou : une grande tuile, une tuile haute à côté de deux petites, puis des paires ; une tuile seule passe en pleine largeur
  // v38 : tuiles choisies par l'utilisateur. Les totaux et les pourcentages viennent toujours de toutes les catégories.
  const plain = (x) => Object.assign({ d: WHAT[x.k] }, x, { on: '' });
  const hidTile = (C) => C.hid.length ? [{ k: 'hid', n: 'Modules masqués', c: '#71849C', v: C.hv, d: C.hid.map((x) => x.n).join(', '), on: 'openModules()' }] : [];
  const ownTiles = (C, keys) => { const L = keys.map((k) => C.L.find((x) => x.k === k)).filter(Boolean).map(plain).concat(hidTile(C)); if (!L.length) return '';
    const wide = (x) => (x.k === 'ep' && DB.savings.some((s) => !s.life && ceilingInfo(s))) || (x.k === 'bo' && recent('bo').length > 1), out = [catTile(L[0], C.tot, 'w big')];
    // deux petites tuiles côte à côte, sinon pleine largeur : l'ordre choisi n'est jamais modifié pour remplir un trou
    for (let i = 1; i < L.length; i++) { const x = L[i], y = L[i + 1]; if (!wide(x) && y && !wide(y)) { out.push(catTile(x, C.tot, ''), catTile(y, C.tot, '')); i++; } else out.push(catTile(x, C.tot, 'w')); }
    return `<div class="dzs own">${out.join('')}</div>`; };
  const homeTiles = (C) => { const o = Fin.orderTiles(C.L.map((x) => x.k), DB.settings.tiles), n = o.hidden.length;
    return (o.own ? ownTiles(C, o.shown) : dashTiles(Object.assign({}, C, { L: C.L.filter((x) => !o.hidden.includes(x.k)) })))
      + (n ? `<button type="button" class="hz-lnk hz-hidn" onclick="openTiles()">${n > 1 ? n + ' tuiles masquées' : '1 tuile masquée'}</button>` : ''); };
  const dashTiles = (C) => { const L = C.L.map((x) => Object.assign({ d: WHAT[x.k] }, x, { on: '' })).concat(hidTile(C)); if (!L.length) return '';
    const one = (x, cls) => catTile(x, C.tot, cls || ''), first = L.shift(), out = [], tall = L.find((x) => x.k === 'ep' && DB.savings.some((s) => !s.life && ceilingInfo(s))), wide = L.filter((x) => x.k === 'bo' && recent('bo').length > 1), S = L.filter((x) => x !== tall && !wide.includes(x));
    if (tall) { if (S.length > 1) { const a = S.splice(0, 2); out.push([tall.v, one(tall, 'tall') + a.map((x) => one(x)).join('')]); } else out.push([tall.v, one(tall, 'w')]); }
    wide.forEach((x) => out.push([x.v, one(x, 'w')])); while (S.length) { const a = S.splice(0, 2); out.push([a[0].v, a.map((x) => one(x, a.length === 1 ? 'w' : '')).join('')]); }
    return `<div class="dzs">${one(first, 'w big')}${out.sort((a, b) => b[0] - a[0]).map((x) => x[1]).join('')}</div>`; };
  wrap('renderDash', () => {
    const C = W.hzCats(), todo = todoItems(alertsList());
    const cats = C.tot > 0 ? homeTiles(C) : '';
    const debt = C.debt > .5 ? `<div class="hz-debt">${row(modOn('realty') ? "nav('placements');setPlace('immo')" : 'openModules()', disc('card', '#E86C64'), 'Crédits', 'Reste à rembourser', '-' + eur(C.debt), 'neg')}</div>` : '';
    $('#v-dash').innerHTML = heroCard({ label: 'Votre patrimoine', value: eur0(C.net), valueId: 'heroval', sub: C.debt > .5 ? 'Ce que vous possédez, moins vos crédits' : 'Tout ce que vous possédez', after: histCard(true) })
      + (todo.n ? `<div class="hz-list todo">${row('openTodo()', `<span class="nb">${todo.n}</span>`, 'À faire', todo.txt)}</div>` : '')
      + `<div class="grp hz-tot"><span>Où est votre argent${C.L.length > 1 ? `<button type="button" class="hz-pen1" onclick="openTiles()" aria-label="Choisir les tuiles de l'Accueil">${svgI('pen')}</button>` : ''}</span>${C.tot > 0 ? `<b>${eur(C.tot)}</b>` : ''}</div>`
      + (cats ? `${cats}${debt}` : `<div class="hz-list">${row('quickAdd()', ico('plus'), 'Ajoutez votre premier compte', 'Un livret, un placement ou un bien')}</div>`)
      + (modOn('import') ? `<button type="button" class="hz-imp" onclick="openImport()"><span class="m"><b>Importer un relevé</b><small>PDF ou CSV</small></span><span class="up">${svgI('upload')}</span></button>` : '')
      + `<div class="hz-list act">${row('hzMore()', ico('pie'), 'Plus de détails', 'Gains, impôts, projection')}</div>`;
    if (!dashAnimated) { countUp($('#heroval'), C.net); dashAnimated = true; }
  });
  W.hzMore = () => { const H = homeStats(), c = H.c, R = c.ref, d = R && R.value != null ? r2(c.net - R.value) : null, D = dayStats(), mo = today().toLocaleDateString('fr-FR', { month: 'long' }), G = DB.goals || [], hasM = H.m.income || H.m.spent;
    const to = (f) => `closeSheet();${f}`;
    const nums = [d != null && row(modOn('analyse') ? to("nav('analyse')") : 'openTodo()', ico('up'), 'Depuis le 1<sup>er</sup> janvier', `${eur(Math.max(0, c.apports))} mis de côté${c.yearGain != null ? ` et ${eur(Math.abs(c.yearGain))} de ${c.yearGain < 0 ? 'pertes' : 'gains'}` : ''}${R.approx.length ? ' · estimation' : ''}`, sgnEur(d), tone(d)),
      (modOn('stocks') || modOn('crypto')) && DB.assets.length && row(to("nav('placements');setPlace('bourse')"), ico('chart'), 'Bourse et crypto aujourd\'hui', c.bB ? `${sgnEur(c.bV - c.bB)} depuis l'achat` : '', D.amount != null ? sgnEur(D.amount) : 'Pas encore coté', D.amount != null ? tone(D.amount) : ''),
      row(modOn('savings') ? to("nav('placements');setPlace('epargne')") : 'openModules()', ico('bank'), 'Disponible', H.months != null ? (H.months > 24 ? 'Plus de 2 ans de dépenses' : fin(Math.round(H.months * 10) / 10) + ' mois de dépenses') : 'Livrets et comptes courants', eur(c.dispo)),
      row(modOn('analyse') ? to("nav('analyse')") : 'openModules()', ico('repeat'), 'Revenus de vos placements', 'Intérêts, projets, dividendes, par mois', eur(H.passive)),
      modOn('budget') && row(to("nav('budget')"), ico('wallet'), 'Épargné en ' + mo, H.avgSaved != null ? 'Moyenne : ' + eur(H.avgSaved) + ' par mois' : 'Revenus moins dépenses', hasM ? sgnEur(H.m.saved) : '—', hasM ? tone(H.m.saved) : '')].filter(Boolean).join('');
    const tools = [modOn('analyse') && row(to("nav('analyse')"), ico('pie'), 'Analyse', 'Performance, répartition, rentrées et sorties d\'argent'), row('taxRecap()', ico('file'), 'Impôts', 'Les cases à remplir'), row('openTodo()', ico('target'), 'Objectifs', G.length ? G.map((g) => esc(g.name) + ' ' + PCT1(Fin.goalProgress(g, goalCurrent(g), ymd(today())).ratio)).join(' · ') : 'Fixez un montant à atteindre'), row('openProjection()', ico('up'), 'Projection', 'Votre patrimoine dans 20 ans'), row('openLegacy()', ico('shield'), 'Transmission', legacySummary().replace(/ · .*/, ''))].filter(Boolean).join('');
    openSheet(`${sheetTop('Plus de détails', '')}<div class="grp"><span>Vos chiffres</span></div><div class="hz-list">${nums}</div><div class="grp"><span>Outils</span></div><div class="hz-list">${tools}</div>`); };

  // ---------- Import : un seul bouton pour CSV et PDF, le reste du parcours est inchangé ----------
  W.hzPick = (e) => { const f = e.target.files[0]; if (!f) return; const n = f.name.toLowerCase();
    if (/\.(xlsx?|ods|numbers)$/.test(n)) { toast('Ce tableur n\'est pas lisible. Exportez-le en CSV', true); e.target.value = ''; return; }
    if (/\.(jpe?g|png|heic|webp)$/.test(n) || /^image\//.test(f.type)) { toast('Les photos ne sont pas lisibles. Choisissez un PDF ou un CSV', true); e.target.value = ''; return; }
    $('#hz-file').textContent = f.name; impFile(e, /\.pdf$/.test(n) || f.type === 'application/pdf' ? 'pdf' : 'csv'); };
  wrap('openImport', () => { colOpen = false; const b = listBackups()[0], last = b && /^Avant import/.test(b.reason) ? b : null;
    openSheet(`<div class="spread"><h2>Importer un relevé ${hq('import')}</h2><button class="btn sm" onclick="closeSheet()">Fermer</button></div>
      <button type="button" class="hz-drop" onclick="$('#imp_any').click()">${svgI('upload')}<b>Choisir un fichier</b><small id="hz-file">PDF ou CSV, téléchargé depuis votre banque ou votre plateforme</small></button>
      <input type="file" id="imp_any" accept=".csv,.txt,.pdf,text/csv,text/comma-separated-values,application/pdf" style="display:none" onchange="hzPick(event)">
      <ul class="hz-safe"><li>${svgI('shield')}Le fichier est lu sur votre appareil. Il n'est envoyé nulle part.</li><li>${svgI('check')}Vous vérifiez chaque opération avant de l'ajouter.</li><li>${svgI('repeat')}Une copie de vos données est gardée avant l'import.</li></ul>
      <details class="hz-paste"><summary>Coller du texte à la place</summary><textarea id="imp_txt" rows="5" aria-label="Texte du relevé" placeholder="14/09/2026  VIR LIVRET A  +200,00&#10;03/09/2026  CARREFOUR  -82,00"></textarea><button class="btn primary" style="width:100%;margin-top:8px" onclick="impAnalyze()">Analyser</button></details>
      <div id="imp_result"></div>
      ${last ? `<div class="hz-list" id="hz-undo" style="margin-top:16px">${row('restoreBackup(0)', ico('repeat'), 'Revenir avant le dernier import', new Date(last.at).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) + '. Ce que vous avez ajouté depuis sera aussi retiré.')}</div>` : ''}`); });
  wrap('impRender', (o) => { const u = $('#hz-undo'); if (u) u.remove(); const s = $('.hz-safe'); if (s) s.remove(); o(); });
  // Colonnes reconnues : les listes de réglage sont repliées, mais restent accessibles
  let colOpen = false;
  wrap('impBankUI', (o) => { o(); const B = $('#imp_body'), m = impTabular && impCsv && impCsv.map; if (!B || !m || !(m.date >= 0 && (m.amount >= 0 || m.debit >= 0 || m.credit >= 0))) return;
    const h = B.querySelector('.hint'), T = [...B.querySelectorAll('.two')].filter((x) => x.querySelector('select[onchange*="impBankMap"]')); if (!h || !T.length) return;
    const n = impCsv.rows.length, ok = document.createElement('div'), d = document.createElement('details'); ok.className = 'hz-ok'; ok.textContent = `✓ Fichier reconnu, ${n} opération${n > 1 ? 's' : ''}`;
    d.className = 'hz-paste'; d.innerHTML = '<summary>Une date ou un montant est faux ? Corriger les colonnes</summary>'; d.open = colOpen; d.ontoggle = () => { colOpen = d.open; }; h.before(ok, d); d.append(h, ...T); });

  // ---------- Placements ----------
  const body = () => $('#place-body'), lbl = () => ({ txt: 'versements compris' });
  const rowsOf = (card) => [...card.querySelectorAll('.prow')].map((r) => DB.assets[+(/DB\.assets\[(\d+)\]/.exec(r.getAttribute('onclick')) || [])[1]]).filter(Boolean);
  wrap('placeBourse', (o) => { o(); const B = body(), ks = [modOn('stocks') && 'bo', modOn('crypto') && 'cr'].filter(Boolean); inHero(B, spark(classPts(ks), '#F7931A', lbl()));
    B.querySelectorAll('.pcard').forEach((card) => { const L = rowsOf(card), D = dayStats(L), inv = L.reduce((a, x) => a + assetCalc(x).base, 0), v = L.reduce((a, x) => a + assetCalc(x).value, 0), el = document.createElement('div'); el.className = 'envd';
      el.innerHTML = `<span class="${D.amount != null ? tone(D.amount) : 'muted'}">${D.amount != null ? `${tone(D.amount) === 'pos' ? '▲ ' : tone(D.amount) === 'neg' ? '▼ ' : ''}${sgnEur(D.amount)}${D.pct != null ? ' · ' + sgnPct2(D.pct / 100) : ''} aujourd'hui` : "Pas encore coté aujourd'hui"}</span>${inv ? `<span class="${tone(v - inv)}">${sgnEur(v - inv)} depuis l'achat</span>` : ''}`;
      const prev = card.previousElementSibling, grp = prev && prev.classList.contains('gsub') ? prev.previousElementSibling : prev; grp.after(el); });
    const lnk = B.querySelector('.gsub .lnk[onclick="editPea()"]'); if (lnk) { const P = peaCalc(), g = lnk.closest('.gsub'), b = document.createElement('button'); b.className = 'peab'; b.type = 'button'; b.onclick = W.hzPea;
      b.innerHTML = `<span class="t"><span>${P.versed ? eur(P.versed) + ' versés' + (P.real ? '' : ' (estimation)') : 'Versements à renseigner'}</span><span>Fiche PEA ›</span></span><span class="bar"><i style="width:${Math.min(100, P.ceil ? P.versed / P.ceil * 100 : 0).toFixed(1)}%"></i></span><span class="m">Plafond ${eur(P.ceil)}${P.real && P.cash ? ' · ' + eur(P.cash) + ' de liquidités' : ''}<br>${P.open ? (P.mature ? 'Plus de 5 ans ✓' : '5 ans le ' + pd(P.fiveYears).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })) : "Date d'ouverture à renseigner"}</span>`; g.replaceWith(b); } });
  W.hzPea = () => { const P = peaCalc(), L = DB.assets.filter((a) => a.env === 'PEA'), v = L.reduce((a, x) => a + assetCalc(x).value, 0), inv = L.reduce((a, x) => a + assetCalc(x).inv, 0), D = dayStats(L), V = ((DB.pea || {}).versements || []).slice().sort((a, b) => a.d < b.d ? 1 : -1), mo = P.open ? Math.max(0, monthsBetween(P.open, today())) : null, y = mo != null ? Math.floor(mo / 12) : 0;
    const kv = (a, b) => `<div class="kvr"><span>${a}</span><b>${b}</b></div>`;
    openSheet(sheetTop('PEA' + ((DB.pea || {}).bank ? ' · ' + esc(DB.pea.bank) : ''), `${L.length} titre${L.length > 1 ? 's' : ''}`) + heroCard({ label: 'Titres', value: eur(v), boxes: [pbox("Aujourd'hui", D.amount, D.pct != null ? D.pct / 100 : null), inv ? pbox("Depuis l'achat", v - inv, (v - inv) / inv) : pbox("Depuis l'achat", null, null, 'Aucun achat')] }) +
      `<div class="acts"><button class="btn primary" onclick="editPea()">Ajouter un versement</button></div>
      <div class="grp"><span>Versements ${hq('peaVers')}</span></div><div class="card pad">${kv(P.real ? 'Versé' : 'Versé (estimation)', eur(P.versed))}${kv('Reste avant le plafond', eur(Math.max(0, P.ceil - P.versed)))}${P.real ? kv('Liquidités non investies', eur(P.cash || 0)) : ''}${kv('Plafond', eur(P.ceil))}</div>
      <div class="grp"><span>Ancienneté</span></div><div class="card pad">${P.open ? kv('Ouvert le', dShort(P.open)) + kv('Âge du plan', (y ? y + ' an' + (y > 1 ? 's' : '') : '') + (mo % 12 || !y ? (y ? ' et ' : '') + mo % 12 + ' mois' : '')) + kv('5 ans', P.mature ? 'atteints ✓' : dShort(P.fiveYears)) : '<div class="t-sub">Indiquez la date d\'ouverture dans la fiche.</div>'}<div class="hint" style="margin-top:8px">Avant 5 ans, un retrait clôture le PEA.</div></div>
      ${L.length ? `<div class="grp"><span>Titres</span></div><div class="pcard"><div class="phead" aria-hidden="true"><span>Position</span><span>Jour</span><span>Total</span></div>${L.map((a) => posRow(a)).join('')}</div>` : ''}
      ${V.length ? `<div class="grp"><span>Historique des versements</span></div><div class="card pad">${V.map((x) => kv(dShort(x.d), eur(x.m))).join('')}</div>` : ''}`); };
  const CL = { placeEpargne: ['ep', '#2A93A3', /productDetail\(DB\.savings\[(\d+)\]/], placeLife: ['av', '#6474CE', /lifeDetail\((\d+)\)/], placePer: ['pe', '#8963BC', /(?:perDetail|lifeDetail)\((\d+)\)/], placeImmo: ['im', '#B08A4E'], placeCrowd: ['cf', '#71849C'] };
  Object.keys(CL).forEach((n) => wrap(n, (o) => { o(); const [k, c, re] = CL[n], P = classPts([k]); if (P.some((p) => p.v > .5)) inHero(body(), spark(P, c, lbl())); if (re) bankLogo(body(), re); }));

  // ---------- Fiches ----------
  wrap('productDetail', (o, name) => { o(name); const a = DB.assets.find((x) => x.name === name), s = DB.savings.find((x) => x.name === name), S = $('#sheet');
    if (a) { const P = assetPts(a), buys = DB.movements.filter((m) => m.p === name && m.t === 'Achat').map((m) => m.d); inHero(S, spark(P, grpColor(assetGroup(a)), { sheet: 1, buys, txt: 'achats compris' })); }
    else if (s && !s.life) inHero(S, spark(savingPts(s), '#2A93A3', { sheet: 1, txt: 'versements compris', empty: 'Aucune opération pour tracer la courbe.' })); });

  // ---------- Analyse : police des graphiques ----------
  wrap('renderAnalyse', (o) => { if (W.Chart && Chart.defaults) { Chart.defaults.font = Object.assign(Chart.defaults.font || {}, { family: "'Hanken Grotesk',system-ui,sans-serif" }); } o(); });

  // ---------- Premier lancement : les reliefs poussent avec les modules choisis ----------
  const obArt = (on) => { const R = [['savings', '#2A93A3', 'M0,150 L0,96 Q90,84 190,72 T560,48 L560,150 Z'], ['life', '#6474CE', 'M0,150 L0,112 Q120,74 240,96 T420,78 L560,88 L560,150 Z'], ['stocks', '#F7931A', 'M0,150 L0,104 L50,118 L90,98 L140,124 L200,102 L250,128 L320,108 L380,126 L450,104 L510,122 L560,110 L560,150 Z'], ['crowd', '#71849C', 'M0,150 L0,134 Q160,122 300,130 T560,120 L560,150 Z']];
    return `<svg class="hz-ob" viewBox="0 0 560 150" preserveAspectRatio="none" width="calc(100% + 40px)" style="width:calc(100% + 40px);display:block" aria-hidden="true">${R.map(([m, c, d]) => `<path d="${d}" fill="${c}" fill-opacity=".28" stroke="${c}" stroke-width="2" vector-effect="non-scaling-stroke" style="transform:scaleY(${on(m) ? 1 : .12})"/>`).join('')}</svg>`; };
  let obPrev = () => false;
  const art = (on) => { const S = $('#sheet'), d = document.createElement('div'); d.innerHTML = obArt(obPrev); S.prepend(d); requestAnimationFrame(() => requestAnimationFrame(() => { d.innerHTML && d.querySelectorAll('path').forEach((p, i) => { p.style.transform = `scaleY(${on(['savings', 'life', 'stocks', 'crowd'][i]) ? 1 : .12})`; }); })); obPrev = on; };
  wrap('maybeOnboard', (o, f) => { const was = $('#ov').classList.contains('on'); o(f); if ((f || !was) && $('#ov').classList.contains('on') && /Bienvenue/.test($('#sheet').textContent)) art(() => true); });
  wrap('onboardCompose', (o) => { o(); if (!obSel) return; const m = JSON.parse(JSON.stringify(obSel)); if (!$('#sheet .hz-ob')) art((id) => Mods.isOn(m, id) || (id === 'stocks' && Mods.isOn(m, 'crypto')) || (id === 'crowd' && Mods.isOn(m, 'realty'))); });

  W.HZK = { mini, segs, yearsSince, assetPts, wrap, spark, classPts, big, row, ico, disc, pctOf, REL, img, dShort, inHero, body };

  // ---------- Recherche ----------
  const box = document.createElement('div'); box.id = 'hz-s'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Recherche');
  box.innerHTML = '<div class="in"><div class="sb"><input id="hz-in" type="search" placeholder="Compte, opération, question…" autocomplete="off" aria-label="Rechercher"><button class="btn" type="button" onclick="hzSearch(false)">Fermer</button></div><div id="hz-out"></div></div>'; document.body.appendChild(box);
  const norm = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  let IX = [];
  const go = (v, tab) => () => { nav(v); if (tab) setPlace(tab); };
  const buildIx = () => { const L = [], add = (t, s, r, fn, kw, ic) => L.push({ t: String(t), s: String(s || ''), r: r || '', fn, k: norm(t + ' ' + (s || '') + ' ' + (kw || '')), ic: ic || 'list' });
    DB.assets.filter(assetShown).forEach((a) => add(a.short || a.name, `${a.type}, ${assetGroup(a).replace(/^Crypto · /, '')}`, eur(assetCalc(a).value), () => productDetail(a.name), a.name + ' ' + (a.ticker || '') + ' ' + (a.isin || ''), 'chart'));
    DB.savings.filter((s) => modOn(s.type === WALLET ? 'crowd' : s.type === 'PER' ? 'per' : s.life ? 'life' : 'savings')).forEach((s) => add(s.name, `${s.type}${s.bank ? ', ' + s.bank : ''}`, eur(s.cap || 0), () => productDetail(s.name), 'livret compte', 'bank'));
    if (modOn('crowd')) DB.crowd.forEach((c, i) => add(c.name, `Projet, ${c.st.toLowerCase()}`, eur(c.amt), () => crowdDetail(i), c.plat, 'build'));
    if (modOn('realty')) { (DB.properties || []).forEach((p, i) => add(p.name, 'Bien immobilier', eur(propertyCalc(p).value), () => propDetail(i), 'immobilier logement', 'home')); (DB.loans || []).forEach((l, i) => add(l.name, 'Crédit', eur(loanCalc(l).crd), () => loanDetail(i), 'emprunt pret immobilier', 'bank')); }
    [['Budget', 'Dépenses, prévu et réel, récurrentes', go('budget'), 'budget', 'wallet'], ['Achat-revente', 'Articles, marge, seuils', go('revente'), 'resale', 'bag'], ['Analyse', 'Évolution, performance, cash-flow', go('analyse'), 'analyse', 'pie'], ['Importer un relevé', 'Banque, plateforme, assureur, avis PDF', () => openImport(), 'import', 'upload']].forEach(([t, s, f, m, i]) => { if (modOn(m)) add(t, s, '', f, 'csv', i); });
    [['Récap fiscal', 'Cases à remplir', () => taxRecap(), 'impot impots declaration 2tr 6ns 2086', 'file'], ['Projection', 'Et dans 20 ans ?', () => openProjection(), 'simulation avenir retraite', 'up'], ['Dossier de transmission', 'Pour vos proches', () => openLegacy(), 'succession notaire beneficiaire heritage', 'shield'], ['À faire', 'Alertes, sauvegarde, objectifs', () => openTodo(), 'objectif alerte', 'check'], ['Fiche PEA', 'Versements, plafond, 5 ans', () => W.hzPea(), 'pea plan epargne actions', 'chart'],
      ['Réglages', 'Thème, sources des cours, sauvegarde', () => openSettings(), 'parametres theme sombre clair', 'sliders'], ['Modules', "Choisir ce que l'appli affiche", () => openModules(), '', 'grid'], ['Ma situation fiscale', "Tranche, foyer, régimes", () => openTaxSettings(), 'tmi impot', 'receipt'], ['Paramètres réglementaires', 'Taux et plafonds datés', () => openParams(), 'taux plafond livret', 'sliders'], ['Synchronisation Google Drive', 'Sauvegarde', () => openDrive(), 'drive cloud', 'cloud'], ['Règles de catégories', 'Classement des dépenses', () => openRules(), 'categorie', 'tag'], ['Exporter mes données', 'Un fichier à garder', () => exportData(), 'sauvegarde backup', 'download']].forEach(([t, s, f, k, i]) => { if (t !== 'Fiche PEA' || modOn('stocks')) add(t, s, '', f, k, i); });
    DB.movements.map((m, i) => ({ m, i })).sort((a, b) => a.m.d < b.m.d ? 1 : -1).forEach(({ m, i }) => add(`${m.t} ${m.p}`, `${dShort(m.d)}${m.n ? ', ' + m.n : ''}`, m.q != null && m.pu != null ? eur(m.q * m.pu) : m.m != null ? eur(m.m) : '', () => editMov(i), 'operation', 'repeat'));
    if (modOn('budget')) (DB.expenses || []).map((e, i) => ({ e, i })).sort((a, b) => a.e.d < b.e.d ? 1 : -1).forEach(({ e, i }) => add(e.label, `${e.cat}, ${dShort(e.d)}`, eur(e.amt), () => editExpense(i), 'depense', 'receipt'));
    return L; };
  // Réponses directes : uniquement des calculs que l'appli fait déjà
  const QS = [[/interet/, () => { const L = DB.savings.map((s) => ({ s, n: savingCalc(s).net })).filter((x) => x.n > .005).sort((a, b) => b.n - a.n), t = r2(L.reduce((a, x) => a + x.n, 0)); return ['Intérêts estimés de ' + today().getFullYear() + ', nets', eur(t), L.slice(0, 4).map((x) => esc(x.s.name) + ' ' + eur(x.n)).join(', '), go('placements', 'epargne')]; }],
    [/plafond|place|verser/, () => { const L = DB.savings.map((s) => ({ s, c: ceilingInfo(s) })).filter((x) => x.c).map((x) => ({ n: x.s.name, r: Math.max(0, r2(ceilFor(x.s) - Math.max(x.s.cap || 0, x.c.ratio * ceilFor(x.s)))) })); return ['Place restante sur vos livrets', eur(r2(L.reduce((a, x) => a + x.r, 0))), L.map((x) => esc(x.n) + ' ' + eur(x.r)).join(', '), go('placements', 'epargne')]; }],
    [/impot|declar|fisc/, () => ['Ce qu\'il faut déclarer', 'Récap fiscal ' + today().getFullYear(), 'Cases à remplir, montants et relevé en PDF.', () => taxRecap()]],
    [/passif|dividende|loyer/, () => { const h = homeStats(); return ['Revenus passifs', eur(h.passive) + ' par mois', 'Intérêts, crowdfunding et dividendes.', go('analyse')]; }],
    [/disponible|liquidit/, () => { const h = homeStats(); return ['Disponible tout de suite', eur(h.c.dispo), h.months != null ? 'Soit ' + fin(Math.round(h.months * 10) / 10) + ' mois de dépenses.' : 'Livrets et comptes courants.', go('placements', 'epargne')]; }],
    [/epargne.*(mois|combien)|mis de cote/, () => { const h = homeStats(); return ['Épargné ce mois-ci', sgnEur(h.m.saved), h.avgSaved != null ? 'Moyenne : ' + eur(h.avgSaved) + ' par mois.' : '', go('budget')]; }],
    [/aujourd|du jour/, () => { const D = dayStats(); return ['Bourse et crypto aujourd\'hui', D.amount != null ? sgnEur(D.amount) : 'Pas encore coté', D.pct != null ? sgnPct2(D.pct / 100) : '', go('placements', 'bourse')]; }],
    [/combien|patrimoine|total|vaut/, () => { const c = consolidate(); return ['Votre patrimoine net', eur(c.net), c.debt > 0 ? `Actifs ${eur(c.value)} − crédits ${eur(c.debt)}` : '', go('dash')]; }]];
  const hl = (t, q) => { const i = q ? norm(t).indexOf(q) : -1; return i < 0 ? esc(t) : esc(t.slice(0, i)) + '<mark>' + esc(t.slice(i, i + q.length)) + '</mark>' + esc(t.slice(i + q.length)); };
  const run = (f) => { W.hzSearch(false); f(); };
  const draw = () => { const raw = $('#hz-in').value.trim(), q = norm(raw), out = $('#hz-out');
    if (!q) { const T = ["Combien d'intérêts cette année ?", 'Place sur mes livrets', 'Mes impôts', 'Revenus passifs', 'Variation du jour']; out.innerHTML = `<div class="grp"><span>Essayez</span></div><div class="sq">${T.map((t) => `<button type="button">${esc(t)}</button>`).join('')}</div>`; out.querySelectorAll('.sq button').forEach((b, i) => { b.onclick = () => { $('#hz-in').value = T[i]; draw(); }; }); return; }
    const A = QS.find(([r]) => r.test(q)), a = A && A[1](), ws = q.split(/\s+/), R = IX.filter((x) => ws.every((w) => x.k.includes(w))).slice(0, 30);
    out.innerHTML = (a ? `<div class="ans" role="button" tabindex="0"><span class="t-sub">${a[0]}</span><b>${a[1]}</b><span class="t-sub">${a[2]}</span></div>` : '') + (R.length ? `<div class="grp"><span>${R.length === 30 ? '30 premiers résultats' : R.length + ' résultat' + (R.length > 1 ? 's' : '')}</span></div><div class="lgrp rows">${R.map((x) => `<div class="rw" role="button" tabindex="0"><span class="ricon">${svgI(x.ic)}</span><div class="m"><div class="n">${hl(x.t, q)}</div><div class="d">${hl(x.s, q)}</div></div>${x.r ? `<div class="r"><div class="a">${x.r}</div></div>` : ''}</div>`).join('')}</div>` : a ? '' : '<div class="emptybox">Aucun résultat. Essayez un nom de compte, une opération ou une question.</div>');
    if (a) out.querySelector('.ans').onclick = () => run(a[3]); out.querySelectorAll('.rw').forEach((el, i) => { el.onclick = () => run(R[i].fn); }); };
  W.hzSearch = (on) => { box.classList.toggle('on', on !== false); if (on !== false) { IX = buildIx(); $('#hz-in').value = ''; draw(); setTimeout(() => $('#hz-in').focus(), 60); } else $('#hz-in').blur(); };
  $('#hz-in').addEventListener('input', draw);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && box.classList.contains('on')) W.hzSearch(false); });
  wrap('backHandle', (o) => { if (box.classList.contains('on') && !$('#lock').classList.contains('on')) { W.hzSearch(false); return; } o(); });
  const sb = document.createElement('button'); sb.className = 'btn icon'; sb.id = 'hz-search'; sb.title = 'Rechercher'; sb.setAttribute('aria-label', 'Rechercher'); sb.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.5-4.5"/></svg>'; sb.onclick = () => W.hzSearch();
  const bar = $('#themebtn') && $('#themebtn').parentElement; // la loupe n'existe dans la page que si le nouveau design est actif

  // Couleurs lisibles sur fond sombre comme clair (répartition de l'Analyse, catégories du Budget) ; celles d'origine sont rétablies si on éteint
  const PAL0 = PAL.slice(), CAT0 = Object.assign({}, CATCOL), PALH = ['#3474D0', '#7FC4E8', '#F7931A', '#71849C', '#B08A4E', '#2A93A3', '#6474CE', '#8963BC', '#4A8190', '#71849C'];
  const dark = (c) => { const m = /^#(..)(..)(..)$/.exec(c || ''); return m && (parseInt(m[1], 16) * .3 + parseInt(m[2], 16) * .59 + parseInt(m[3], 16) * .11) < 95; };
  const paint = (on) => { PAL.splice(0, PAL.length, ...(on ? PALH : PAL0)); let k = 0; Object.keys(CATCOL).forEach((c) => { CATCOL[c] = on && dark(CAT0[c]) ? ['#6474CE', '#4A8190', '#8963BC', '#B08A4E'][k++ % 4] : CAT0[c]; }); };
  // Barre du haut : transparente sur l'en-tête, opaque dès qu'on défile
  const onScroll = () => document.documentElement.toggleAttribute('data-scrolled', W.scrollY > 24);
  W.addEventListener('scroll', onScroll, { passive: true });
  // Texte agrandi : on mesure la taille réelle d'une ligne, car Android agrandit le texte sans changer les valeurs du CSS.
  // Moins de 305 px utiles une fois le texte ramené à 100 % : une seule colonne.
  const probe = document.createElement('span'); probe.id = 'hz-probe'; probe.setAttribute('aria-hidden', 'true'); probe.textContent = 'MMMMMMMMMM'; probe.style.cssText = 'position:absolute;left:0;top:-99px;visibility:hidden;white-space:nowrap;letter-spacing:0;font:400 1rem monospace!important'; document.body.appendChild(probe);
  const cv = document.createElement('canvas').getContext('2d');
  const bigText = () => { if (!cv) return; cv.font = '16px monospace'; const k = probe.offsetWidth / (cv.measureText(probe.textContent).width || 1), was = TK; TK = W.hzScale = Math.max(1, k); document.documentElement.toggleAttribute('data-big', k > 1.1 && document.documentElement.clientWidth / k < 305); return Math.abs(TK - was) > .02; };
  const bigAgain = () => { if (bigText() && HZ.on) renderAll(); };
  bigText(); W.addEventListener('resize', bigAgain); document.addEventListener('visibilitychange', bigAgain); W.hzBigText = bigAgain;
  // ---------- Interrupteur ----------
  const apply = () => { HZ.on = DB.settings.ui === 'hz'; HZ.on ? document.documentElement.setAttribute('data-ui', 'hz') : document.documentElement.removeAttribute('data-ui'); if (bar) HZ.on ? bar.prepend(sb) : sb.remove(); paint(HZ.on); applyTheme(); };
  // Données remplacées (restauration, Drive, réinitialisation) : le design suit le réglage qu'elles contiennent
  const ra0 = W.renderAll; W.renderAll = function () { if (HZ.on !== (DB.settings.ui === 'hz')) { apply(); if (W.hzPal) W.hzPal(); } return ra0.apply(this, arguments); };
  W.setUi = (on) => { DB.settings.ui = on ? 'hz' : 'old'; save(); apply(); renderAll(); openSettings(); toast(on ? 'Nouveau design activé' : 'Ancien design rétabli'); };
  let rz; W.addEventListener('resize', () => { if (!HZ.on) return; clearTimeout(rz); const w = W.innerWidth; if (w === W.__hzW) return; rz = setTimeout(() => { W.__hzW = W.innerWidth; keepScroll(() => renderAll()); }, 200); }); W.__hzW = W.innerWidth;
  setInterval(() => { if (DB && DB.settings.theme === 'auto' && document.documentElement.getAttribute('data-theme') !== themeNow()) applyTheme(); }, 60000);
  try { apply(); if (HZ.on) { dashAnimated = false; renderAll(); if ($('#ov').classList.contains('on') && /Bienvenue/.test($('#sheet').textContent)) maybeOnboard(true); } } catch (e) { console.error(e); HZ.on = false; document.documentElement.removeAttribute('data-ui'); }
})();
