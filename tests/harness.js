// Banc de test v16 : charge l'appli dans Chromium (fr-FR, Europe/Paris), sans réseau.
const { chromium } = (()=>{try{return require('playwright');}catch(e){return require('/opt/npm-tools/node_modules/playwright');}})();
const fs = require('fs'), path = require('path');
const SRC = process.argv[2];

// Stub Chart.js (CDN inaccessible ici) : objet neutre
const CHART_STUB = `window.Chart=function(){return{destroy(){},update(){},data:{datasets:[]},options:{}}};`;

// v38 : une base neuve s'ouvre avec le nouveau design. Les séries écrites pour l'ancien le remettent ; newUi: true garde le premier lancement réel.
async function openApp(browser, { seed, fixedNow, newUi } = {}) {
  const ctx = await browser.newContext({ locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  await ctx.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === 'app.local') {
      const p = path.join(SRC, u.pathname === '/' ? 'index.html' : u.pathname);
      if (fs.existsSync(p)) return route.fulfill({ path: p });
      return route.fulfill({ status: 404, body: '' });
    }
    if (u.href.includes('chart.umd')) return route.fulfill({ body: CHART_STUB, contentType: 'text/javascript' });
    return route.fulfill({ status: 503, body: '' }); // pas de réseau
  });
  // Flux Kraken simulé : aucune connexion réelle ; le test pilote les messages (window.__ws)
  await ctx.addInitScript(() => {
    window.__ws = []; window.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(e.violatedDirective + ' ' + e.blockedURI));
    class FakeWS {
      constructor(url) { this.url = url; this.sent = []; this.readyState = 0; this.closed = false; window.__ws.push(this); }
      send(d) { this.sent.push(d); }
      close() { if (this.closed) return; this.closed = true; this.readyState = 3; setTimeout(() => this.onclose && this.onclose({}), 0); }
      fakeOpen() { this.readyState = 1; this.onopen && this.onopen({}); }
      fakeMsg(o) { this.onmessage && this.onmessage({ data: typeof o === 'string' ? o : JSON.stringify(o) }); }
      fakeDrop() { this.readyState = 3; this.onclose && this.onclose({}); }
    }
    window.WebSocket = FakeWS;
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  if (fixedNow) await page.clock.setFixedTime(new Date(fixedNow));
  if (seed) await page.addInitScript((s) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('investco_v1', s); sessionStorage.setItem('seeded', '1'); } }, JSON.stringify(seed));
  await page.goto('https://app.local/index.html');
  await page.waitForTimeout(600);
  if (!seed && !newUi) await page.evaluate(() => { if (typeof DB === 'object' && DB.settings) { DB.settings.ui = 'old'; save(); renderAll(); } });
  return { ctx, page, errors };
}
module.exports = { openApp, chromium, SRC };
// Un test qui plante doit apparaître comme un échec, jamais passer inaperçu
process.on('unhandledRejection', (e) => { console.log('BUG Test interrompu : ' + String(e && e.message || e).split('\n')[0]); process.exit(1); });
