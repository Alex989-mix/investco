# Génère docs/guide/guide.html au design « néobanque » (v27.4) : 20 pages A4.
# Usage : python3 docs/guide/generer_guide.py, puis node docs/build.js
# Le texte du guide se modifie ici (pas directement dans guide.html, qui est réécrit).
import json, os
D = os.path.dirname(os.path.abspath(__file__))
ico = json.load(open(os.path.join(D, 'src', 'icones.json')))
QZ = open(os.path.join(D, 'src', 'quinzaines.html'), encoding='utf-8').read()
OUT = os.path.join(D, 'guide.html')
I = lambda k: f'<svg viewBox="0 0 24 24">{ico[k]}</svg>'
PH = lambda img, cls='': f'<div class="phone {cls}"><div class="scr"><img src="img/{img}"></div></div>'

CSS = """
@font-face{font-family:'Sora';src:url('fonts/sora-latin-400-normal.woff2') format('woff2');font-weight:400}
@font-face{font-family:'Sora';src:url('fonts/sora-latin-600-normal.woff2') format('woff2');font-weight:600}
@font-face{font-family:'Sora';src:url('fonts/sora-latin-700-normal.woff2') format('woff2');font-weight:700}
@font-face{font-family:'Sora';src:url('fonts/sora-latin-800-normal.woff2') format('woff2');font-weight:800}
@font-face{font-family:'Inter';src:url('../../app/Inter.woff2') format('woff2');font-weight:100 900}
:root{--navy:#0B1420;--navy2:#111C2A;--line:#1F2C3C;--line2:#2A3A4E;--or:#F7931A;--orange:#F7931A;--ink:#F4F6F8;--ink2:#9AABBD;--ink3:#6B7D90;--card:#111C2A}
@page{size:A4;margin:0}*{box-sizing:border-box;margin:0;padding:0}
html,body{background:var(--navy);color:var(--ink);font-family:'Inter',sans-serif;font-size:10pt;line-height:1.55;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.page{width:210mm;height:297mm;position:relative;overflow:hidden;page-break-after:always;background:var(--navy)}
.page:last-child{page-break-after:auto}
h1,h2,h3,.num,.big{font-family:'Sora',sans-serif;letter-spacing:-.03em}
.foot{position:absolute;left:20mm;right:20mm;bottom:11mm;display:flex;justify-content:space-between;font-size:7.5pt;color:var(--ink3)}
.logo{display:flex;align-items:center;gap:3mm;font:700 15pt 'Sora';letter-spacing:-.02em}
.logo i{width:10mm;height:10mm;border-radius:50%;background:var(--navy);display:flex;align-items:center;justify-content:center}.logo i svg{width:5.5mm;height:5.5mm}
.phone{position:absolute;border-radius:9mm;background:#000;padding:2.2mm;box-shadow:0 30px 60px rgba(0,0,0,.45),0 0 0 1px #2B3746;z-index:2}
.phone .scr{border-radius:7mm;overflow:hidden;aspect-ratio:390/760}.phone .scr img{width:100%;height:100%;object-fit:cover;object-position:top;display:block}
.phone.short .scr{aspect-ratio:auto}.phone.short .scr img{height:auto}
b{color:var(--ink);font-weight:600}
.path{color:var(--ink);font-weight:600;white-space:nowrap}
.k{display:inline-block;border:1px solid var(--line2);border-radius:4px;padding:0 4px;color:var(--ink);font-size:8.5pt;line-height:1.5}
/* couverture */
.cover .top{position:absolute;left:0;right:0;top:0;height:178mm;background:var(--or)}
.cover .logo{position:absolute;left:20mm;top:18mm;color:var(--navy)}
.cover h1{position:absolute;left:20mm;top:60mm;width:104mm;font:800 46pt 'Sora';line-height:.98;color:var(--navy);letter-spacing:-.045em}
.cover .tag{position:absolute;left:20mm;top:150mm;font:600 10pt 'Sora';color:var(--navy);opacity:.75}
.cover .phone{right:20mm;top:96mm;width:66mm}
.cover .bot{position:absolute;left:20mm;right:20mm;bottom:22mm}
.cover .bot .kk{font:600 8pt 'Inter';letter-spacing:.22em;text-transform:uppercase;color:var(--or)}
.cover .bot .t{font:700 26pt 'Sora';margin-top:2mm;letter-spacing:-.03em;line-height:1.1}
.cover .bot .s{color:var(--ink2);margin-top:3mm;width:100mm}
.cover .bot .v{position:absolute;right:0;bottom:0;text-align:right;color:var(--ink3);font-size:8pt}
/* sommaire */
.toc{position:absolute;left:20mm;right:20mm;top:24mm}
.toc h2{font:800 40pt 'Sora';letter-spacing:-.045em}
.toc .intro{color:var(--ink2);margin-top:3mm;width:120mm}
.toc .list{display:grid;grid-template-columns:1fr 1fr;grid-auto-flow:column;grid-template-rows:repeat(6,auto);column-gap:12mm;margin-top:13mm}
.toc .it{display:flex;align-items:baseline;gap:5mm;padding:4.2mm 0;border-top:1px solid var(--line)}
.toc .it .num{font:700 20pt 'Sora';color:var(--or);width:13mm;flex:none}
.toc .it b{display:block;font:600 11.5pt 'Sora';letter-spacing:-.02em}.toc .it span{font-size:8.5pt;color:var(--ink3)}
.toc .it .pg{margin-left:auto;font:600 9pt 'Sora';color:var(--ink3)}
.prof{position:absolute;left:20mm;right:20mm;bottom:28mm;background:var(--navy2);border-radius:6mm;padding:7mm 8mm;display:flex;gap:7mm;align-items:center}
.prof h3{font:700 13pt 'Sora';width:36mm;flex:none}
.prof .p{flex:1}.prof .p b{display:block;font:600 10pt 'Sora'}.prof .p span{font-size:8.5pt;color:var(--or)}
/* ouverture de chapitre */
.band{position:absolute;left:0;right:0;top:0;height:112mm;background:var(--navy2)}
.open .n{position:absolute;left:20mm;top:20mm;font:800 92pt 'Sora';color:var(--or);line-height:1;letter-spacing:-.06em}
.open .mod{position:absolute;left:20mm;top:62mm;font:600 8pt 'Inter';letter-spacing:.2em;text-transform:uppercase;color:var(--ink2)}
.open h2{position:absolute;left:20mm;top:69mm;width:105mm;font:800 32pt 'Sora';line-height:1.02;letter-spacing:-.045em}
.open .lead{position:absolute;left:20mm;top:97mm;width:100mm;font-size:11pt;color:var(--ink2);line-height:1.5}
.open .phone{right:20mm;top:24mm;width:56mm}
/* page suite */
.cont .hd{position:absolute;left:20mm;top:16mm;font:600 8pt 'Inter';letter-spacing:.2em;text-transform:uppercase;color:var(--ink3)}
.cont .hd b{color:var(--or);font-family:'Sora';letter-spacing:0;margin-right:2mm}
.cont .phone{right:20mm;top:26mm;width:54mm}
/* zone de texte qui contourne le téléphone */
.flow{position:absolute;left:20mm;right:20mm}
.flow::before{content:'';float:right;width:var(--w,66mm);height:var(--h,0mm)}
.flow h3{font:700 12.5pt 'Sora';margin:5.5mm 0 1.8mm;letter-spacing:-.02em}.flow>h3:first-child,.flow>.first{margin-top:0}
.flow p{color:var(--ink2);margin-bottom:2.4mm}
.flow ul{list-style:none;margin:0 0 2.6mm}.flow li{position:relative;padding-left:5mm;color:var(--ink2);margin-bottom:1.4mm}
.flow li::before{content:'';position:absolute;left:0;top:2.1mm;width:2mm;height:2mm;border-radius:50%;background:var(--or)}
.steps .st{display:flex;gap:5mm;padding:3.4mm 0;border-top:1px solid var(--line)}
.steps .st .num{font:700 14pt 'Sora';color:var(--or);width:8mm;flex:none;line-height:1.2}
.steps .st b{display:block;font:600 10.3pt 'Sora';letter-spacing:-.01em;margin-bottom:.4mm}.steps .st p{font-size:9.2pt;color:var(--ink2);line-height:1.45;margin:0}
.figs{clear:both;display:grid;grid-template-columns:repeat(3,1fr);gap:5mm;margin:5mm 0}
.figs.two{grid-template-columns:1fr 1fr}
.fig{background:var(--or);color:var(--navy);border-radius:6mm;padding:5.5mm 6mm}
.fig.alt{background:var(--navy2);color:var(--ink)}
.fig .big{font:800 18pt 'Sora';letter-spacing:-.045em;line-height:1;white-space:nowrap}.fig p{font-size:8.6pt;margin:2.5mm 0 0;line-height:1.4;color:inherit;opacity:.85}
.cols{clear:both;display:grid;grid-template-columns:1fr 1fr;gap:10mm}
.cols p{font-size:9.4pt}
.rows{margin:1mm 0 3mm;overflow:hidden}
.rows .r{display:grid;grid-template-columns:38mm 1fr;gap:4mm;padding:2.8mm 0;border-top:1px solid var(--line)}
.rows .r b{font:600 9.6pt 'Sora'}.rows .r span{color:var(--ink2);font-size:9.2pt}
.tip{overflow:hidden;border-radius:6mm;padding:5mm 7mm;background:rgba(247,147,26,.1);display:flex;gap:5mm;align-items:baseline;margin:4mm 0}
.tip b{font:700 10.5pt 'Sora';color:var(--or);flex:none}.tip p{color:var(--ink);font-size:9.4pt;margin:0}
.tip.abs{position:absolute;left:20mm;right:20mm;bottom:22mm;margin:0}
.mods{display:grid;grid-template-columns:repeat(3,1fr);gap:4.5mm 6mm}
.mods .m{display:flex;align-items:center;gap:3mm;font:600 9.5pt 'Sora';letter-spacing:-.01em}
.ico{width:9mm;height:9mm;border-radius:50%;background:rgba(247,147,26,.14);display:flex;align-items:center;justify-content:center;flex:none}
.ico svg{width:4.6mm;height:4.6mm;stroke:var(--or);fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.mods .m span:not(.ico){display:block;font:400 7.8pt 'Inter';color:var(--ink3)}
.os{display:grid;grid-template-columns:1fr 1fr 1fr;gap:5mm}
.os .o{border-top:2px solid var(--or);padding-top:4mm}.os .o h4{font:700 12pt 'Sora';margin:3mm 0 2mm}.os .o p{font-size:9pt}
.os .o ol{list-style:none;counter-reset:s}.os .o li{counter-increment:s;padding-left:6mm;position:relative;color:var(--ink2);font-size:9pt;margin-bottom:1.6mm}
.os .o li::before{content:counter(s);position:absolute;left:0;top:0;font:700 9pt 'Sora';color:var(--or);background:none;width:auto;height:auto}
.qa{break-inside:avoid;margin-bottom:5mm}.qa h4{font:700 10.5pt 'Sora';margin-bottom:1.2mm;letter-spacing:-.01em}.qa p{font-size:9.2pt;color:var(--ink2);margin:0}
.qcols{columns:2;column-gap:10mm}
/* quinzaines */
.qz{margin:3mm 0 2mm;clear:both}.qz .row{display:grid;grid-template-columns:30mm repeat(4,1fr);gap:1.4mm;align-items:center;margin-bottom:5.5mm}
.qz .lab{font-size:8.3pt;color:var(--ink);font-weight:600;line-height:1.3}
.qz .seg{height:9mm;border-radius:2.5mm;position:relative;display:flex;align-items:center;justify-content:center;font-size:7.6pt;font-weight:600}
.qz .on{background:var(--or);color:#0B1420}.qz .off{background:var(--navy2);color:var(--ink3)}
.qz .mk{position:absolute;top:-4.3mm;font-size:7.3pt;color:var(--ink);font-weight:700;white-space:nowrap}
.qz .head .seg{height:auto;background:none;color:var(--ink3);font-weight:500}
.qz .leg{display:flex;gap:6mm;font-size:8pt;color:var(--ink2)}.qz .leg i{display:inline-block;width:3.2mm;height:3.2mm;border-radius:1mm;margin-right:1.5mm;vertical-align:-.4mm}
.small{font-size:8pt;color:var(--ink3)}
"""

pages = []
def foot(n): return f'<div class="foot"><span>Patrimeo, guide utilisateur v{{{{VERSION}}}}</span><span>{n}</span></div>'
def opener(num, mod, title, lead, img, body, top=122, h=26, short=False):
    pages.append(('open', f'''<div class="band"></div><div class="n">{num}</div><div class="mod">{mod}</div><h2>{title}</h2><p class="lead">{lead}</p>
  {PH(img, 'short' if short else '')}
  <div class="flow" style="top:{top}mm;--h:{h}mm">{body}</div>'''))
def cont(num, label, img, body, h=128, short=False, extra=''):
    ph = PH(img, 'short' if short else '') if img else ''
    pages.append(('cont', f'''<div class="hd"><b>{num}</b>{label}</div>{ph}
  <div class="flow" style="top:30mm;--h:{h if img else 0}mm">{body}</div>{extra}'''))
st = lambda items: '<div class="steps">' + ''.join(f'<div class="st"><span class="num">{i+1}</span><div><b>{a}</b><p>{b}</p></div></div>' for i, (a, b) in enumerate(items)) + '</div>'
figs = lambda items, cls='': f'<div class="figs {cls}">' + ''.join(f'<div class="fig{" alt" if i else ""}"><div class="big">{a}</div><p>{b}</p></div>' for i, (a, b) in enumerate(items)) + '</div>'
rows = lambda items: '<div class="rows">' + ''.join(f'<div class="r"><b>{a}</b><span>{b}</span></div>' for a, b in items) + '</div>'
tip = lambda a, b, cls='': f'<div class="tip {cls}"><b>{a}</b><p>{b}</p></div>'

# 1 · couverture
pages.append(('cover', f'''<div class="top"></div>
  <div class="logo"><i><svg viewBox="0 0 24 24" fill="none" stroke="#F7931A" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15l5-5 3 3 6-7"/><circle cx="18" cy="6" r="1.7" fill="#F7931A" stroke="none"/></svg></i>Patrimeo</div>
  <h1>Votre patrimoine au même endroit.</h1>
  <div class="tag">Épargne · Bourse · Crypto · Immobilier · Budget</div>
  {PH('tableau.png')}
  <div class="bot"><div class="kk">Guide utilisateur</div><div class="t">Prise en main<br>en 20 minutes</div><div class="s">Installez l'appli, choisissez vos modules et importez vos comptes.</div>
    <div class="v">Version {{{{VERSION}}}}<br>Édition {{{{EDITION}}}}</div></div>'''))
# 2 · sommaire
TOC = [('01', "Installer l'appli", 'Android, iPhone, ordinateur', 3), ('02', 'Votre appli à la carte', 'Modules et profils', 4), ('03', 'Premiers réglages', 'Données, fiscalité', 6),
       ('04', 'Épargne, assurance-vie et PER', 'Quinzaines, contrats, retraite', 7), ('05', 'Bourse et crypto', 'PEA, dividendes, direct', 12), ('06', 'Importer vos relevés', 'Banques, plateformes, assureurs', 13),
       ('07', 'Budget', 'Prévu et réel, récurrentes', 16), ('08', 'Immobilier et projets', 'Biens, crédits, crowdfunding', 17), ('09', 'Accueil, analyse et sécurité', 'Courbe, projection, transmission', 20),
       ('10', 'Questions fréquentes', 'Confidentialité, appareils', 24), ('11', 'Informations importantes', 'Limites et avertissements', 25)]
pages.append(('tocp', '<div class="toc"><h2>Sommaire</h2><p class="intro">Le guide a onze chapitres. Commencez par les deux premiers, puis lisez ceux de vos modules. Les écrans montrés sont ceux du nouveau design. Il s\'active dans Réglages si vous utilisez encore l\'ancien.</p><div class="list">'
  + ''.join(f'<div class="it"><span class="num">{n}</span><div><b>{t}</b><span>{d}</span></div><span class="pg">{p}</span></div>' for n, t, d, p in TOC) + '''</div></div>
  <div class="prof"><h3>Votre parcours</h3><div class="p"><b>Épargnant</b><span>02 · 04 · 07</span></div><div class="p"><b>Bourse</b><span>02 · 05 · 06</span></div><div class="p"><b>Immobilier</b><span>02 · 08</span></div><div class="p"><b>Tout</b><span>Tout le guide</span></div></div>'''))
# 3 · 01 installer
OS = [('Android', 'Chrome', ["Ouvrez le lien d'accès dans <b>Chrome</b>.", 'Menu <span class="k">⋮</span> › <b>Installer l\'application</b>.', 'Lancez Patrimeo depuis son icône.']),
      ('iPhone', 'Safari', ["Ouvrez le lien d'accès dans <b>Safari</b>.", '<span class="k">Partager</span> › <b>Sur l\'écran d\'accueil</b>.', 'Lancez Patrimeo depuis son icône.']),
      ('Ordinateur', 'Chrome, Edge, Safari', ["Ouvrez le lien d'accès.", 'Chrome et Edge proposent de l\'installer.', 'Le menu passe sur le côté et les pages en colonnes.', 'Chaque appareil garde ses propres données.'])]
opener('01', 'Socle commun', "Installer<br>l'appli", "Une application web qui s'installe sur votre écran d'accueil, sans passer par un store.", 'accueil.png',
  '<div class="os" style="clear:both;margin-top:14mm">' + ''.join(f'<div class="o"><span class="ico">{I("screen" if i == 2 else "phone")}</span><h4>{a}</h4><p class="small" style="margin-bottom:3mm">{b}</p><ol>' + ''.join(f'<li>{x}</li>' for x in L) + '</ol></div>' for i, (a, b, L) in enumerate(OS)) + '</div>'
  + figs([('Hors ligne', "L'appli s'ouvre sans réseau. Seuls les cours ont besoin d'une connexion."), ('Mises à jour', 'Touchez le bandeau orange « Nouvelle version ».'), ('Sauvegarde', 'L\'appli copie vos données avant chaque mise à jour.')]), h=0, short=True)
# 4 · 02 à la carte
MODS = [('bank', 'Épargne', '04'), ('shield', 'Assurance-vie', '04'), ('sun', 'Retraite (PER)', '04'), ('chart', 'Bourse', '05'), ('bolt', 'Crypto', '05'), ('home', 'Immobilier', '08'), ('build', 'Projets', '08'), ('wallet', 'Budget', '07'), ('bag', 'Achat-revente', '09'), ('pie', 'Analyse', '09'), ('upload', 'Import', '06')]
opener('02', 'Démarrer · modules', 'Votre appli<br>à la carte', "Affichez ce que vous suivez. Masquez un module à tout moment, sans perdre de données.", 'composer.png',
  st([('Partir de vos données', 'Au premier lancement, touchez « Partir de mes données ».'), ('Choisir un point de départ', 'Épargnant, Bourse, Immobilier ou Tout.'), ('Ajuster', 'Touchez les tuiles pour ajouter ou retirer un module.'), ('Continuer', "L'appli s'ouvre avec vos seuls onglets.")])
  + '<h3 style="clear:both;margin-top:9mm">Onze modules au choix</h3><div class="mods">' + ''.join(f'<div class="m"><span class="ico">{I(k)}</span><div>{n}<span>Chapitre {c}</span></div></div>' for k, n, c in MODS) + '</div>'
  + '<p class="small" style="margin-top:4mm">En préparation : SCPI, or, comptes à l\'étranger, autres actifs.</p>', top=120, h=30)
# 5 · 02 suite
cont('02', 'Votre appli à la carte', 'modules.png',
  '<h3>Changer de modules à tout moment</h3><p>Ouvrez <span class="path">Réglages › Modules</span>.</p><ul><li><b>Dans votre appli.</b> Touchez Masquer pour retirer un module. Les flèches règlent l\'ordre des onglets.</li><li><b>Catalogue.</b> Touchez une tuile pour la rajouter.</li><li><b>Prévus.</b> Cette liste montre les modules à venir.</li></ul>'
  + '<h3>Modules liés</h3><p><b>Projets et Épargne</b>. Les Projets sont vos placements en crowdfunding. Masquer l\'Épargne les masque aussi, car son portefeuille est un compte d\'épargne.</p><p><b>Bourse et Crypto</b> partagent un onglet, « Crypto » si vous ne gardez que la Crypto.</p>'
  + figs([('Rien supprimé', 'Un module masqué garde toutes ses données.'), ('Total inchangé', 'Sa valeur reste dans votre patrimoine, ligne « Modules masqués ».'), ('Fiscalité', 'L\'écran « Impôts » compte toujours tout.')])
  + '<h3>Vous ne trouvez pas un écran ?</h3>' + rows([("L'onglet Budget", 'Activez le module Budget'), ("L'onglet Revente", 'Activez Achat-revente'), ('Le bouton Analyse', 'Activez Analyse et fiscalité'), ('Un onglet de Placements', 'Activez Épargne, Assurance-vie, Retraite (PER), Bourse, Crypto, Immobilier ou Projets'), ('Importer un relevé', 'Activez Import de relevés')]), h=124)
# 6 · 03 premiers réglages
opener('03', 'Socle commun', 'Premiers<br>réglages', "Indiquez vos données de départ et votre situation fiscale. Comptez deux minutes.", 'reglages.png',
  "<h3>Partir de vos données</h3><p>Avec <b>Partir de mes données</b>, l'appli démarre avec un compte courant vide. Les exemples sont effacés.</p>"
  + '<h3 style="clear:both;margin-top:10mm">Votre situation fiscale</h3><p>Ouvrez <span class="path">Réglages › Ma fiscalité</span> et renseignez ces cinq points :</p>'
  + rows([("Tranche d'imposition", 'Votre TMI, sur votre avis d\'impôt : 0, 11, 30, 41 ou 45 %.'), ('Crypto, compte-titres', 'Prélèvement forfaitaire unique (PFU) ou barème.'), ('Crowdfunding', 'PFU ou barème pour les intérêts.'), ('Achat-revente', 'Ventes occasionnelles ou activité (micro-BIC).'), ('Foyer fiscal', 'Personne seule ou couple : abattement de l\'assurance-vie après 8 ans.')])
  + '<h3>Le nouveau design</h3><p>Dans <span class="path">Réglages › Nouveau design</span>, un interrupteur affiche l\'appli en tuiles. Il est activé sur une nouvelle installation. Vos données ne changent pas. Éteignez-le pour revenir à l\'ancien design. Ce guide décrit le nouveau.</p>'
  + tip('Taux à jour', 'L\'appli fournit les taux des livrets, les plafonds et les prélèvements avec leur date. Consultez-les dans Réglages › Ma fiscalité › Paramètres réglementaires.'), h=30)
# 7 · 04 épargne
opener('04', 'Module Épargne réglementée', 'Épargne<br>et livrets', 'Vos livrets, PEL, assurance-vie et liquidités, avec les intérêts de l\'année.', 'epargne.png',
  st([('Ajouter un produit', '<span class="path">Placements › Épargne › Ajouter</span> : type, établissement, date.'), ('Saisir le solde', 'Laissez cochée « Argent déjà détenu ». Le solde ne compte alors ni comme épargne nouvelle, ni comme gain.'), ('Suivre les opérations', 'Versements et retraits se saisissent sur la fiche du produit.')])
  + figs([('Quinzaines', 'L\'appli calcule les intérêts des livrets par quinzaine.'), ('Plafonds', 'Une alerte prévient quand un livret approche de son plafond.'), ('Taux datés', 'Un nouveau taux s\'applique à partir de sa date. L\'ancien reste valable avant.')]), h=28)
# 8 · 04 suite quinzaines
cont('04', 'Épargne et livrets', None,
  '<h3>Les intérêts à la quinzaine</h3><p style="max-width:150mm">Sur les livrets réglementés (Livret A, LDDS, LEP, Livret Jeune, CEL), les intérêts se calculent par quinzaine, du 1<sup>er</sup> au 15 et du 16 à la fin du mois.</p>'
  + QZ + figs([('Versement', 'Il rapporte dès la quinzaine suivante. Versé le 10 mars, il rapporte dès le 16.'), ('Retrait', 'Il cesse de rapporter dès le début de la quinzaine en cours.')], 'two')
  + tip('Le bon réflexe', 'Versez le 15 ou le dernier jour du mois, retirez le 1<sup>er</sup> ou le 16. Les intérêts sont versés le 31 décembre.')
  + '<h3>Ajouter les intérêts de l\'année</h3><p>Du 1<sup>er</sup> janvier au 31 mars, <b>À faire</b> propose les intérêts calculés pour chaque compte. Comparez avec votre relevé, corrigez le montant si besoin, puis touchez <b>Confirmer</b>. Si votre solde les contient déjà, cochez « Déjà compris dans le solde ».</p>'
  + '<h3>Comptes au jour le jour</h3><p>Livrets bancaires, assurance-vie et portefeuilles de plateforme rapportent chaque jour le taux annuel divisé par le nombre de jours de l\'année.</p>'
  + '<h3>Les aides de l\'appli</h3><p>Dans l\'appli, touchez les boutons <span class="k">?</span> à côté des titres. Votre saisie en cours est conservée.</p>')
# 8 bis · 04 assurance-vie (v28)
cont('04', 'Assurance-vie', 'assurance_vie.png',
  '<h3>Un contrat, plusieurs supports</h3><p>Le module <b>Assurance-vie</b> suit chaque support de vos contrats, le fonds en euros et vos unités de compte (ETF, fonds, SCPI).</p>'
  + st([('Convertir ou créer', 'Sur la fiche de votre assurance-vie, touchez « Convertir en contrat complet ». Le solde devient le fonds en euros. Pour un nouveau contrat, ouvrez <span class="path">Ajouter › Assurance-vie</span>.'),
        ('Ajouter les supports', 'Sous « Supports », touchez « Ajouter ». Choisissez un fonds en euros avec son taux, ou une unité de compte avec son symbole.'), ('Saisir les opérations', 'Versement, rachat, arbitrage, frais ou intérêts, depuis la fiche du contrat.')])
  + '<h3>La valeur des unités de compte</h3>' + rows([('Avec un symbole', 'Parts détenues × cours, mis à jour par « Cours » ou Actualiser.'), ('Sans symbole', 'La valeur lue sur votre relevé, avec sa date.'), ('Ni l\'un ni l\'autre', 'Estimée au montant investi. La fiche le signale.')]), h=128)
cont('04', 'Assurance-vie', None,
  '<h3>Les types d\'opérations</h3>' + rows([('Versement', 'Argent nouveau. Il compte dans votre épargne de l\'année.'), ('Rachat', 'Argent retiré. Seule la part de gains est imposable.'), ('Arbitrage', 'Passage d\'un support à l\'autre. La valeur du contrat ne change pas.'),
    ('Frais', 'Prélevés par l\'assureur. Ils réduisent la valeur sans être un retrait.'), ('Intérêts', 'Crédités sur le fonds en euros, nets de prélèvements sociaux. Ils comptent comme un gain.')])
  + figs([('8 ans', 'La date figure sur chaque contrat. Ensuite, les rachats sont moins imposés.'), ('4 600 €', 'Abattement annuel sur les gains rachetés, 9 200 € pour un couple, tous contrats confondus.'), ('Chaque année', 'Les prélèvements sociaux du fonds en euros sont déjà retenus.')])
  + '<h3>Ce qui est imposé lors d\'un rachat</h3><p style="max-width:160mm">Seule la part de gains est imposée. Elle vaut le rachat × (valeur du contrat − versements) ÷ valeur. Avant 8 ans, elle relève du prélèvement forfaitaire. Après 8 ans, l\'abattement de votre foyer s\'applique d\'abord, puis un taux réduit jusqu\'à 150 000 € de versements. Choisissez votre foyer dans <span class="path">Réglages › Ma fiscalité</span>.</p>'
  + '<h3>Simuler un rachat</h3><p style="max-width:160mm">Sur la fiche du contrat, touchez <b>Simuler un rachat</b> et saisissez un montant. L\'appli affiche le capital, les gains, l\'abattement, l\'impôt, les prélèvements sociaux et le net perçu. Elle indique aussi le montant que vous pouvez retirer cette année sans impôt. Une fois le rachat fait, saisissez la <b>part de gains indiquée par l\'assureur</b>. L\'écran « Impôts » l\'utilise.</p>'
  + tip('Une unité de compte « estimée » ?', 'Sans cours ni valeur relevée, l\'appli retient le montant investi. Ouvrez le support et indiquez son symbole Yahoo Finance ou la valeur de votre dernier relevé.')
  + tip('Masquer le module', 'Vos contrats restent comptés dans votre patrimoine net et vos impôts, sur la ligne « Modules masqués ».'))
# 8 ter · 04 PER (v29)
cont('04', 'Retraite (PER)', 'per.png',
  '<h3>Votre épargne retraite</h3><p>Le module <b>Retraite (PER)</b> suit chaque plan comme une assurance-vie, support par support. Activez-le dans <span class="path">Réglages › Modules</span>, puis ouvrez <span class="path">Placements › Retraite › Ajouter</span>.</p>'
  + st([('Votre plafond', 'Touchez la tuile « Encore déductible ». Indiquez le plafond de votre avis d\'impôt et votre tranche d\'imposition.'), ('Vos versements', 'Touchez « Versement » sur la fiche du plan. Le versement est déduit de vos revenus par défaut.'), ('La sortie', '« Simuler une sortie en capital » affiche l\'impôt, les prélèvements sociaux et le net perçu.')])
  + rows([('Économie d\'impôt', 'Versements déduits, dans la limite du plafond, × votre tranche.'), ('Au-delà du plafond', 'L\'appli le signale. Cette part n\'est pas déductible cette année.'), ('Non déduit', 'Aucune économie d\'impôt cette année. Ce capital sortira sans impôt.'), ('Impôts', 'Le montant à reporter case 6NS ou 6NT.')])
  + tip('Où trouver le plafond ?', 'Avis d\'impôt, cadre « Plafond épargne retraite », reports compris. Sans lui, l\'appli l\'estime (10 % de vos revenus d\'activité, sans les reports).'), h=128)
# 9 · 05 bourse
opener('05', 'Modules Bourse et Crypto', 'Bourse<br>et crypto', "Vos titres regroupés par enveloppe, avec leur logo, la variation du jour et le gain depuis l'achat.", 'pea.png',
  '<div style="height:12mm"></div>' + figs([('150 000 €', 'Plafond de versements du PEA.'), ('5 ans', 'Avant 5 ans, un retrait clôture le PEA.'), ('En direct', 'Les cours crypto se mettent à jour en continu.')])
  + '<div class="cols"><div><h3 class="first">Ajouter un titre</h3><p><span class="path">Placements › Bourse › Ajouter</span> : nom, symbole et enveloppe. Un ETF parisien se saisit avec son code Euronext, par exemple <b>CW8</b>.</p><h3>Suivre vos titres</h3><p>Touchez un titre pour ouvrir sa fiche : prix moyen, frais, <b>seuils de revente</b>, opérations. La <b>croix</b> supprime une opération. Glissez l\'écran vers le bas pour actualiser.</p></div>'
  + '<div><h3 class="first">Lire la page</h3><p>La <b>barre</b> montre la part de chaque enveloppe. Les boutons « Actions et fonds » et « Crypto » filtrent la liste. Les logos s\'affichent sans réglage. Pour les cryptos, le gain se calcule hors frais d\'achat.</p><h3>La fiche PEA</h3><p>Indiquez l\'ouverture et vos versements. L\'appli calcule le plafond restant, les liquidités et l\'âge.</p><h3>Dividendes</h3><p><span class="path">Ajouter › Opération › Dividende</span>, montant net reçu. Le total apparaît dans l\'écran « Impôts ».</p></div></div>'
  + tip('Astuce', 'Pour ne voir que vos cryptos, masquez la Bourse dans Réglages › Modules.'), h=0)
# 10 · 06 import
opener('06', 'Module Import de relevés', 'Importer<br>vos relevés', 'Importez le relevé de votre banque au lieu de tout saisir. L\'appli reconnaît le format.', 'import_banque.png',
  st([('Exporter', 'Depuis votre banque, téléchargez vos opérations en CSV ou votre relevé en PDF.'), ('Importer', '<span class="path">Ajouter › Importer un relevé › Choisir un fichier</span>.'), ('Vérifier', 'Chaque ligne reçoit un type et une catégorie, modifiables. La croix retire une ligne.'), ('Valider', 'Touchez Importer.')])
  + figs([('Doublons', 'L\'appli ignore les opérations déjà importées.'), ('Investissements', 'Les virements vers vos plateformes vont en « Investissement », à part des dépenses.'), ('Formats lus', 'Débit / crédit, montant signé, dates françaises ou anglaises.')]), top=120, h=30)
# 11 · 06 suite
cont('06', 'Importer vos relevés', 'import_bitstack.png',
  '<h3>Export d\'une plateforme crypto</h3><p>Exemple avec Bitstack :</p>' + st([('Demander l\'export', 'Compte › Documents › Déclaration fiscale : le fichier arrive par e-mail.'), ('Importer le CSV', 'L\'appli ouvre l\'onglet Plateforme.'), ('Vérifier et valider', 'Chaque crypto (Bitcoin, XRP…) a sa ligne, créée si besoin.')])
  + rows([('Achat', 'Ponctuel, programmé ou arrondi. Il s\'ajoute au prix de revient.'), ('Gratuit', 'Parrainage ou bonus. Il compte dans la valeur, pas dans la somme investie.'), ('Vente', 'Plus-value calculée au prix de revient moyen.'), ('Ignorer', 'Retrait vers votre portefeuille, dépôt d\'euros.')])
  + '<h3>Historique d\'un PEA ou compte-titres</h3><p>Chez BoursoBank par exemple, exportez l\'<b>historique des opérations</b> en CSV (pas le relevé de positions). L\'onglet <b>Actions et ETF</b> s\'ouvre. Choisissez l\'enveloppe, reliez ou créez chaque titre, puis contrôlez les quantités après import. Une opération déjà saisie est signalée et ignorée. Les <b>avis d\'opéré PDF</b> reçus après chaque ordre se chargent avec le même bouton.</p>'
  + '<h3>Relevé d\'un livret</h3><p>Ouvrez l\'onglet <b>Épargne</b> de l\'import, puis choisissez le compte. L\'appli rattache les versements, retraits, intérêts et virements sans les compter deux fois. Elle compare le solde à celui du relevé.</p>', h=126)
# 11 bis · 06 relevé d'assurance-vie (v28.2)
cont('06', 'Importer vos relevés', 'import_av.png',
  '<h3>Relevé d\'une assurance-vie</h3><p>Depuis l\'espace client de votre assureur, exportez l\'historique des opérations ou la situation du contrat en CSV, ou chargez le PDF.</p>'
  + st([('Importer', '<span class="path">Placements › Assurance-vie › Importer</span>, ou <span class="path">Ajouter › Importer un relevé</span>.'), ('Vérifier', 'Dans l\'onglet « Assurance-vie » de l\'import, choisissez le contrat. Contrôlez la nature et le support de chaque ligne.'), ('Valider', 'Touchez « Importer sur ce contrat ». L\'appli fait d\'abord une copie de sécurité.')])
  + rows([('Arbitrage', 'Les lignes de sortie et d\'entrée d\'une même date deviennent un seul arbitrage.'), ('Prélèvements sociaux', 'Classés en frais. Ils réduisent la valeur sans être un retrait.'), ('Situation', 'La valeur de chaque unité de compte est enregistrée à la date du relevé. Un écart du fonds en euros devient un ajustement daté.'),
    ('Support inconnu', 'L\'appli le crée comme argent déjà détenu. Il ne compte ni comme versement, ni comme gain.'), ('Doublons', 'Un relevé déjà importé est reconnu, à trois jours près.')])
  + tip('Contrat complet', 'Le relevé s\'importe sur un contrat complet. Convertissez d\'abord votre assurance-vie depuis sa fiche.'), h=126)
# 12 · 07 budget
opener('07', 'Module Budget', 'Budget', 'Vos dépenses du mois, vos dépenses récurrentes et l\'écart avec vos budgets.', 'budget.png',
  '<h3>Fixer vos budgets</h3><p>Touchez <b>Budgets</b> et donnez un montant à chaque catégorie. Une catégorie dépassée s\'affiche en rouge et en premier. L\'Accueil la signale dans « À faire ».</p>'
  + figs([('Prévu et réel', 'Chaque catégorie a une barre, avec le reste ou le dépassement.'), ('Récurrentes', 'L\'appli enregistre le loyer et les abonnements à chaque échéance.'), ('Automatique', 'L\'appli classe les libellés. Vos règles passent en priorité.')])
  + '<div class="cols"><div><h3 class="first">Dépenses récurrentes</h3><p>Ouvrez <b>Tous les mois</b> en bas de l\'écran, puis <b>Ajouter</b>. L\'appli repère aussi celles qui reviennent chaque mois et vous propose de les ajouter.</p></div><div><h3 class="first">Vos règles</h3><p><span class="path">Réglages › Ma fiscalité › Règles de catégories</span> : par exemple « boulangerie » vers Courses.</p></div></div>'
  + tip('Investissements à part', 'L\'argent investi n\'est pas une dépense. Budget et Analyse affichent les entrées, les dépenses, l\'investi et l\'épargné.'), h=28)
# 13 · 08 immobilier
opener('08', 'Modules Immobilier et Projets', 'Immobilier<br>et projets', 'Vos biens, leurs loyers et leurs crédits, puis vos projets de financement participatif.', 'immo.png',
  '<h3>Ajouter un bien</h3><p><span class="path">Placements › Immobilier › Bien</span>, puis le régime : résidence principale, location nue ou LMNP.</p>'
  + figs([('Rendement net', 'Loyers encaissés moins toutes les charges, sur le coût de revient.'), ('Cash-flow', 'Les loyers moins les charges et la mensualité du crédit.'), ('Plus-value', 'Valeur estimée moins le coût de revient.')])
  + '<div class="cols"><div><h3 class="first">Coût d\'acquisition</h3><p>Prix d\'achat, frais de notaire et travaux, saisis séparément. Leur somme forme le coût de revient.</p></div><div><h3 class="first">Loyers et charges</h3><p>Loyer hors charges, vacance en mois par an, gestion, taxe foncière, assurance PNO, entretien, copropriété.</p></div></div>'
  + tip('Avant impôt', 'Rendement et cash-flow sont calculés avant impôt sur les revenus fonciers ou BIC. Touchez un bien ou un crédit pour sa fiche détaillée.'), h=28)
# 14 · 08 suite crédits
cont('08', 'Immobilier et projets', 'bricks.png',
  '<h3>Crédits</h3><p>Touchez <b>Crédit</b> et saisissez le capital, taux nominal, durée, date de déblocage et assurance, puis rattachez-le à son bien. L\'appli calcule la mensualité, le tableau d\'amortissement et le capital restant dû, déduit de votre patrimoine net.</p>'
  + tip('À vérifier', 'Le capital restant dû doit concorder avec le tableau de votre banque.')
  + '<h3>Valeur estimée</h3><p>Ajoutez une estimation datée à chaque nouvelle évaluation. L\'appli garde les précédentes et utilise la plus récente.</p>'
  + '<h3>Projets (crowdfunding)</h3><p><span class="path">Placements › Projets</span> : capital placé, revenus mensuels nets, portefeuille de la plateforme et une tuile par projet avec sa progression.</p><p>La tuile signale les versements à pointer et le capital à récupérer.</p>', h=124)
# 15 · 08 suite projets
cont('08', 'Projets', 'bricks_detail.png',
  '<h3>L\'échéancier d\'un projet</h3><p>Touchez un projet pour voir ses versements, du plus récent au plus ancien, avec le montant net de chacun.</p>'
  + '<h3>Versements automatiques</h3><p>Activez l\'option. Chaque échéance d\'un projet « En cours » est comptée reçue à sa date et créditée sur le portefeuille. Vous devez pointer les projets en retard. <b>Tout pointer</b> pointe toutes les échéances dues.</p>'
  + '<h3>Un mois différent</h3><p>Touchez la ligne du mois pour saisir le montant reçu, ou « pas encore reçu ». Seul ce mois change.</p>'
  + figs([('Partiel', 'Le capital remboursé revient au portefeuille. Les intérêts sont recalculés.'), ('Total', 'Le projet passe en « Remboursé ». Les échéances suivantes disparaissent.')], 'two')
  + '<h3>Le portefeuille</h3><p>L\'argent non investi reste dans le portefeuille et rapporte chaque jour. L\'achat d\'un projet le débite. Les versements le créditent.</p>', h=124)
# 16 · 09 accueil
opener('09', 'Socle · Analyse · Achat-revente', 'Accueil, analyse<br>et sécurité', 'Votre patrimoine net, sa variation du jour et sa variation depuis le 1<sup>er</sup> janvier.', 'tuiles.png',
  '<div style="height:26mm"></div>' + figs([('Disponible', 'Livrets et comptes, exprimés en mois de dépenses.'), ('Revenus passifs', 'Intérêts, crowdfunding et dividendes, par mois.'), ('Épargné', 'Ce mois-ci, face à votre moyenne.')])
  + '<div class="cols"><div><h3 class="first">Un Accueil en tuiles</h3><p>Votre patrimoine et sa courbe sont en tête. Les tuiles montrent où est votre argent, avec un dessin par catégorie : votre part du bien, vos livrets, les 8 ans de l\'assurance-vie. Touchez une tuile pour l\'ouvrir. Le <b>crayon</b> règle leur ordre et masque celles de votre choix. L\'<b>œil</b> masque les montants sur tous les écrans. <b>À faire</b> regroupe les alertes et vos <b>objectifs</b>. Les trois chiffres ci-dessus sont dans <b>Plus de détails</b>.</p></div>'
  + '<div><h3 class="first">L\'écran Analyse</h3><p>Gains de l\'année, évolution, répartition brute ou nette de crédits, performance, entrées et sorties, <b>impôts</b>. Ouvrez-le depuis <b>Plus de détails</b>. L\'<b>Achat-revente</b> a son onglet « Revente ».</p></div></div>', h=0)
# 17 · 09 suite chiffres
cont('09', 'Accueil, analyse et sécurité', 'cashflow.png',
  '<h3>Comprendre vos chiffres</h3>' + rows([('Valeur au 1<sup>er</sup> janvier', 'Calculée par l\'appli. Modifiable dans Réglages › Avancé.'), ('Épargne versée', 'Ce que vous avez mis de côté dans l\'année.'), ('Gain', 'Le reste de la variation de votre patrimoine.'), ('Reprise d\'existant', 'Un compte que vous aviez déjà. Il ne compte ni comme épargne, ni comme gain.'), ('Performance', 'Placements financiers seuls, après trois mois de recul.')])
  + '<h3>Plus-values crypto</h3><p>Calculées sur tout le portefeuille (formulaire 2086). Si vos ventes de l\'année ne dépassent pas 305 €, rien n\'est imposable.</p>'
  + '<h3>Entrées et sorties</h3><p>Revenus, dépenses courantes et montant épargné, mois par mois sur un an.</p>', h=124)
# 18 · 09 suite sécurité
cont('09', 'Accueil, analyse et sécurité', 'verrou.png',
  '<h3>Verrouiller l\'appli</h3>' + st([('Activer', '<span class="path">Réglages › Verrouillage</span> › Activer le verrouillage par code.'), ('Choisir un code', 'De 4 à 6 chiffres, à confirmer.'), ('Empreinte ou visage', 'Si votre appareil le permet.')])
  + '<p style="margin-top:2mm">L\'appli demande le code une fois, à l\'ouverture. Après cinq erreurs, la saisie est bloquée 30 secondes.</p>'
  + '<h3 style="clear:both">Sauvegarder vos données</h3>' + figs([('Export', 'Réglages › Exporter mes données crée un fichier à garder.'), ('Google Drive', 'Synchronisation dans un dossier privé de votre Drive.'), ('Automatique', 'L\'appli fait une copie avant chaque mise à jour et chaque import. Vous pouvez restaurer la plus récente dans les Réglages.')])
  + tip('Changer d\'appareil', 'Exportez sur l\'ancien, importez sur le nouveau, ou activez Google Drive sur les deux.')
  + '<p class="small">Le verrouillage protège l\'écran, il ne chiffre pas les données. Protégez aussi votre téléphone par un code.</p>', h=120)
# 19 bis · 09 suite : courbe, projection, transmission (v34)
cont('09', 'Accueil, analyse et sécurité', 'courbe.png',
  '<h3>La courbe de votre patrimoine</h3><p>La courbe de l\'Accueil montre votre patrimoine net sur un jour, une semaine, 1 mois, 6 mois, 1 an ou depuis le début. Touchez la courbe pour lire une date. L\'appli enregistre un point chaque jour où vous l\'ouvrez. La courbe commence au premier point enregistré. Elle ne contient aucune estimation.</p>'
  + '<h3>Projection</h3><p><span class="path">Accueil › Plus de détails › Projection</span> : réglez le versement mensuel et la durée avec + et −. Trois scénarios (prudent, central, dynamique) partent de votre patrimoine actuel. Leurs rendements se modifient dans les paramètres. Les montants sont avant impôts. Une projection n\'est pas une prévision.</p>'
  + '<h3>Dossier de transmission</h3><p><span class="path">Accueil › Plus de détails › Transmission</span> : l\'appli y reprend vos comptes. Ajoutez les bénéficiaires de vos contrats, des contacts, l\'emplacement de vos documents et vos consignes. Créez ensuite le PDF à remettre à un proche.</p>'
  + tip('Jamais de mot de passe', 'Le dossier refuse les mots de passe, les codes et les phrases de récupération. Indiquez seulement où ils sont rangés.'), h=110)
# 19 · 10 FAQ
QA = [('Où sont mes données ?', 'Uniquement sur votre appareil. Si vous activez la synchronisation, une copie va dans un dossier privé de votre Google Drive.'),
      ('Que quitte mon appareil ?', 'Les symboles de vos actifs (« CW8 », « BTC/EUR ») vont aux services de cours. Pour les logos, Brandfetch reçoit le site de votre banque ou le code ISIN de vos titres. Aucun montant ni nom de compte.'),
      ('Les cours sont-ils en temps réel ?', 'Oui pour les cryptos, tant que l\'appli est ouverte. Actions et ETF : environ 15 minutes de différé. Glissez l\'écran vers le bas pour les actualiser.'),
      ('J\'ai oublié mon code', 'Touchez « Code oublié ? ». La seule issue est d\'effacer les données de l\'appli, puis de les restaurer depuis un export ou Google Drive.'),
      ('Plusieurs appareils ?', 'Oui. Chaque appareil a ses propres données. Utilisez l\'export ou Google Drive pour les retrouver partout.'),
      ('Le geste retour ferme l\'appli ?', 'Non. Il ferme la fenêtre ouverte, sinon revient à l\'Accueil. Pour quitter, passez par l\'écran des applis récentes.'),
      ('Mon relevé est mal lu', 'Pour un CSV, corrigez les colonnes dans l\'écran d\'import. Pour un PDF, contrôlez chaque montant et son sens.'),
      ('Partager un appareil ?', 'Sur un même appareil et un même navigateur, les données sont les mêmes. Chacun doit avoir son appareil ou son profil de navigateur.'),
      ('Tout supprimer ?', 'Réglages › Réinitialiser, puis une base vide. Exportez d\'abord une sauvegarde si besoin.'),
      ('Téléphone perdu ?', 'Vos données se récupèrent depuis une sauvegarde exportée ou Google Drive. Sauvegardez régulièrement.')]
pages.append(('open', '<div class="band" style="height:80mm"></div><div class="n">10</div><h2 style="top:50mm">Questions<br>fréquentes</h2>'
  + '<div class="flow" style="top:94mm"><div class="qcols">' + ''.join(f'<div class="qa"><h4>{q}</h4><p>{a}</p></div>' for q, a in QA) + '</div></div>'))
# 20 · 11 informations
INFO = [('Un outil de suivi, pas de conseil', 'Patrimeo organise vos finances personnelles. Ce n\'est ni un conseil en investissement, ni un conseil fiscal, juridique ou patrimonial, et aucun produit n\'est recommandé. Les performances passées ne préjugent pas des performances futures. Tout investissement comporte un risque de perte en capital.'),
        ('Des estimations fiscales', 'Les montants nets d\'impôt et l\'écran « Impôts » sont estimés d\'après les règles en vigueur et vos réglages. Ils ne remplacent pas votre déclaration. Vérifiez sur impots.gouv.fr et consultez un professionnel en cas de doute.'),
        ('L\'exactitude des données', 'Les calculs reposent sur ce que vous saisissez ou importez. Les cours viennent de sources tierces, sans garantie. Taux et plafonds sont mis à jour avec l\'appli et consultables dans les Réglages.'),
        ('Confidentialité', 'Vos données restent sur votre appareil et ne sont pas collectées. Protégez l\'accès à votre téléphone et gardez vos exports en lieu sûr. Ils contiennent toutes vos informations en clair.'),
        ('Marques', 'Bitstack, Google Drive, Chrome, Safari et les autres noms cités sont des marques de leurs propriétaires. Leur mention est informative et n\'implique aucun partenariat.')]
pages.append(('open', '<div class="band" style="height:80mm"></div><div class="n">11</div><h2 style="top:50mm">Informations<br>importantes</h2>'
  + '<div class="flow" style="top:94mm">' + ''.join(f'<h3>{a}</h3><p style="max-width:160mm">{b}</p>' for a, b in INFO)
  + '<p class="small" style="margin-top:8mm">Guide utilisateur Patrimeo, édition {{EDITION}}, version {{VERSION}} de l\'appli. Les écrans présentés utilisent des données fictives.</p></div>'))

body = ''
for i, (kind, h) in enumerate(pages):
    f = '' if kind == 'cover' else foot(i + 1)
    body += f'<section class="page {kind}">\n  {h}\n  {f}\n</section>\n'
# Espaces insécables dans les guillemets : jamais de « ou de » seul en bout de ligne
body = body.replace('« ', '«\u00a0').replace(' »', '\u00a0»')
html = f'<!doctype html>\n<html lang="fr"><head><meta charset="utf-8"><title>Patrimeo, guide utilisateur</title>\n<style>{CSS}</style></head><body>\n{body}</body></html>\n'
open(OUT, 'w', encoding='utf-8').write(html)
print(len(pages), 'pages')
