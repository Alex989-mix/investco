// Jeu d'exemple complet, exécuté DANS la page (fonctions de l'appli). Aucune donnée réelle.
const demoSeed=()=>{
 const t=today(),Y=t.getFullYear(),mAgo=(k,day)=>{const d=addMonths(t,-k);return ymKey(d)+'-'+String(day).padStart(2,'0');},ok=d=>d<=ymd(t);
 const mv=(d,p,ty,o)=>Object.assign({d,p,t:ty,q:null,pu:null,m:null,f:0,n:''},o);
 DB.movements=[];DB.expenses=[];
 DB.assets=[{name:'Amundi MSCI World UCITS ETF',short:'Amundi MSCI World',ticker:'CW8',type:'ETF',env:'PEA',price:505.56,sellFee:.005,cur:'EUR',src:'auto',isin:'LU1681043599'},{name:'Amundi PEA S&P 500 UCITS ETF',short:'Amundi S&P 500',ticker:'PE500',type:'ETF',env:'PEA',price:53,sellFee:.005,cur:'EUR',src:'auto'},
  {name:'TotalEnergies',ticker:'TTE',type:'Action',env:'CTO',price:56.2,sellFee:.005,cur:'EUR',src:'auto'},{name:'Bitcoin',ticker:'BTC-EUR',type:'Crypto',env:'Bitstack',price:84100,sellFee:.01,cur:'EUR'},{name:'XRP',ticker:'XRP-EUR',type:'Crypto',env:'Revolut',price:1.95,sellFee:.015,cur:'EUR'}];
 const [A,S,T,B,X]=DB.assets.map(a=>a.name);
 for(let k=18;k>=1;k--)DB.movements.push(mv(mAgo(k,14),A,'Achat',{q:.2,pu:[455,462,470,459,466,474,480,476,488,492,485,496,501,498,494,503,499,502][18-k],f:.99,n:'Achat mensuel'}));
 DB.movements.push(mv(mAgo(7,9),S,'Achat',{q:2,pu:48.6,f:.99}),mv(mAgo(2,3),S,'Achat',{q:2,pu:51.2,f:.99}),mv(mAgo(14,20),T,'Achat',{q:10,pu:54.1,f:1.99}),mv(mAgo(9,2),T,'Dividende',{m:7.9}),mv(mAgo(3,2),T,'Dividende',{m:8.1}));
 for(let k=12;k>=1;k--)DB.movements.push(mv(mAgo(k,15),B,'Achat',{q:+(150/[98000,104000,101000,95000,99000,106000,112000,108000,101000,97000,92000,88000][12-k]).toFixed(6),pu:[98000,104000,101000,95000,99000,106000,112000,108000,101000,97000,92000,88000][12-k],f:1.5,n:'Achat programmé'}));
 DB.movements.push(mv(mAgo(1,2),B,'Achat',{q:.0001,n:'Bonus de parrainage'}),mv(mAgo(8,2),X,'Achat',{q:80,pu:2.15,f:2.5}),mv(mAgo(4,6),X,'Achat',{q:80,pu:1.98,f:2.5}));
 DB.pea={open:(Y-2)+'-03-14',bank:'BoursoBank',versements:Array.from({length:9},(_,i)=>({d:mAgo(18-2*i,10),m:250}))};
 const s=(name,type,bank,open,o)=>Object.assign({name,type,bank,cap:0,open,rate:null,tax:'Exonéré',ceil:null},o);
 DB.savings=[s('Livret A','Livret A','Banque Populaire','2015-06-01',{ceil:22950}),s('LDDS','LDDS','Banque Populaire','2018-03-12',{ceil:12000}),s('LEP','LEP','Banque Populaire',(Y-1)+'-03-12',{ceil:10000}),s('Compte courant','Compte courant','Banque Populaire',null,{}),
  s('Linxea Avenir','Assurance-vie','Linxea','2019-03-10',{tax:'PFU assurance-vie',life:{since:ymd(t),funds:[{id:'f1',kind:'euro',name:'Fonds en euros',rates:[{from:'2019-03-10',rate:.025}]},{id:'f2',kind:'uc',name:'ETF MSCI World',sym:'',px:112.5,pxD:ymd(t),vals:[],rates:[]}]}}),
  s('PER Linxea Spirit','PER','Linxea',(Y-2)+'-02-01',{tax:'PER',rates:[],life:{since:ymd(t),funds:[{id:'f1',kind:'euro',name:'Fonds en euros',rates:[{from:(Y-2)+'-02-01',rate:.025}]},{id:'f2',kind:'uc',name:'ETF Monde',sym:'',px:110,pxD:ymd(t),vals:[],rates:[]}]}}),
  s('Portefeuille Bricks','Portefeuille plateforme','Bricks',(Y-1)+'-11-10',{rate:.024,rates:[{from:(Y-1)+'-11-10',rate:.024}],tax:'PFU standard'})];
 DB.movements.push(mv('2015-06-01','Livret A','Reprise',{m:9400}),mv('2018-03-12','LDDS','Reprise',{m:5000}),mv((Y-1)+'-03-12','LEP','Dépôt',{m:4000}),mv((Y-2)+'-01-01','Compte courant','Reprise',{m:1200}),mv('2019-03-10','Linxea Avenir','Reprise',{m:12400,fund:'f1'}),mv(mAgo(10,8),'Linxea Avenir','Arbitrage',{m:3000,fund:'f1',fund2:'f2',q2:28}),mv(mAgo(4,8),'Linxea Avenir','Dépôt',{m:600,fund:'f1'}),mv(mAgo(3,8),'Linxea Avenir','Frais',{m:18.4,fund:'f1',n:'Frais de gestion'}),
  mv((Y-2)+'-02-01','PER Linxea Spirit','Reprise',{m:2000,fund:'f1'}),mv(mAgo(9,10),'PER Linxea Spirit','Dépôt',{m:1200,q:12,fund:'f2'}),mv((Y-1)+'-11-10','Portefeuille Bricks','Dépôt',{m:3100}));
 for(let k=18;k>=0;k--){const sal=mAgo(k,1);if(ok(sal))DB.movements.push(mv(sal,'Compte courant','Dépôt',{m:2450,n:'Salaire'}));if(ok(mAgo(k,6)))DB.movements.push(mv(mAgo(k,6),'Compte courant','Transfert',{m:[300,200,250][k%3],p2:k%4===0?'LDDS':'Livret A',n:'Épargne'}));
  const j=[0,140,-90,60,210,-40,110,30,-120,180,70,-60][k%12];[['05','Loyer',820,'Logement'],['07','Navigo',86.4,'Transport'],['09','Carrefour',142.35+j/4,'Courses'],['12','Bitstack',151.5,'Investissement'],['14','Free Mobile',19.99,'Abonnements'],['16','Lidl',96.8+j/5,'Courses'],['18','Restaurant',74.5+j/6,'Restau'],['20','Spotify',11.99,'Abonnements'],['21','Cinéma',24,'Loisirs'],['24','Monoprix',88.2,'Courses'],['26','Vêtements',110+j/3,'Divers'],['27','Achat PEA',110,'Investissement']].forEach(([d,label,amt,cat])=>{const dd=mAgo(k,d);if(ok(dd))DB.expenses.push({d:dd,label,amt:r2(amt),cat});});}
 DB.settings.catBudgets={Courses:350,Restau:70,Transport:120,Abonnements:40,Loisirs:80,Logement:820};
 DB.recurring=[{label:'Loyer',amt:820,cat:'Logement',day:5,start:mAgo(18,5),active:true},{label:'Spotify',amt:11.99,cat:'Abonnements',day:20,start:mAgo(18,20),active:true}];DB.settings.lastProc=ymd(t);
 DB.crowd=[['Résidence Lyon 7',800,.095,13,24,'En cours'],['Immeuble Nantes',700,.1,10,18,'En cours'],['Local Toulouse',500,.11,9,36,'En cours'],['Villa Bordeaux',400,.105,12,12,'Retard'],['Studio Lille',300,.09,11,24,'En cours']].map(([name,amt,rate,ago,dur,st],k)=>({id:'c'+k,name,plat:'Bricks',amt,rate,sub:mAgo(ago,8),dur,day:8,st,paid:[],wallet:'Portefeuille Bricks'}));
 DB.properties=[{id:'p1',name:'Studio Lyon 7e',type:'Appartement',regime:'LMNP',surface:24,price:108000,notary:8300,works:4500,buyD:(Y-3)+'-05-15',rent:640,vacancy:.5,mgmt:.07,charges:0,copro:65,taxFonciere:720,pno:110,maintenance:250,values:[{d:(Y-3)+'-05-15',v:108000},{d:mAgo(8,1),v:118000}]}];
 DB.loans=[{id:'l1',name:'Crédit studio Lyon',capital:98000,rate:.0365,months:240,start:(Y-3)+'-06-01',insurance:16,propertyId:'p1'}];
 DB.resale=[{name:'iPhone 13 reconditionné',buyD:mAgo(4,1),buy:280,fees:8,sellD:mAgo(3,20),sell:410,st:'Vendu',plat:'Leboncoin'},{name:'Nike Dunk Low',buyD:mAgo(1,5),buy:110,fees:5,sellD:null,sell:null,st:'En vente',plat:'Vinted'},{name:'Console Switch',buyD:mAgo(6,2),buy:140,fees:0,sellD:mAgo(5,1),sell:195,st:'Vendu',plat:'Leboncoin'}];
 DB.goals=[{id:'g1',name:'Apport immobilier',target:30000,deadline:ymd(addMonths(t,18)),accounts:['Livret A','LDDS']}];
 DB.legacy={benef:{'Linxea Avenir':'Mes enfants, par parts égales'},contacts:[{role:'Notaire',name:'Étude Martin, Lyon',tel:'01 23 45 67 89'}],docs:'Classeur bleu, bureau',notes:'',upd:ymd(t)};
 Object.assign(DB.settings,{onboarded:true,lastBackup:ymd(new Date(t.getTime()-3*864e5)),tmi:.11,perTmi:.11,perPlafond:{[Y]:4710},modules:Mods.defaults(),histBuilt:true});['life','per'].forEach(m=>{DB.settings.modules=Mods.setOn(DB.settings.modules,m,true);});
 DB.assets.forEach((a,k)=>{a.chg=[.4,.6,-.8,-2.1,-.9][k];a.chgT=Date.now();});
 DB.crowd.forEach((c,i)=>{crowdSchedule(c).filter(q=>q.d<=today()).forEach((q,n,L)=>{if(c.st==='Retard'&&n>=L.length-2)return;if(!(c.paid||[]).includes(q.mk))togglePaid(i,q.mk);});});
 // cours d'exemple, puis courbe calculée par les fonctions de l'appli
 let sd=11;const R=()=>{sd=sd*16807%2147483647;return sd/2147483647-.5;};const VOL=[.012,.012,.02,.05,.06],DR=[.006,.007,.002,-.012,-.008],P={};
 DB.assets.forEach((a,k)=>{const L=[];let p=a.price;for(let i=0;i<620;i++){L.push(p);p=p/(1+DR[k]/30+R()*VOL[k]*.55);}P[a.name]=L;});
 const pxAt=(a,d)=>+P[a.name][Math.max(0,Math.min(619,Math.round((pd(ymd(t))-pd(d))/864e5)))].toFixed(6);
 DB.history=[];DB.histPx=[];DB.dayPx=[];recalcBalances();
 for(let k=18;k>=1;k--){const m=ymKey(addMonths(t,-k)),{R:Rr,eve}=monthEnd(m);DB.assets.forEach(a=>{if(qtyAt(a,Rr)>1e-12)DB.histPx.push({name:a.name,m,px:pxAt(a,eve)});});if(k>2){const b=breakdownAt(Rr,eve,a=>pxAt(a,eve));DB.history.push(Object.assign({d:eve,r:1,w:1},b));}}
 for(let i=Math.round((pd(ymd(t))-pd(ymKey(addMonths(t,-2))+'-01'))/864e5);i>=1;i--){const d=ymd(new Date(pd(ymd(t)).getTime()-i*864e5+36e5)),n=ymd(new Date(pd(d).getTime()+36e5*30));DB.history.push(Object.assign({d,w:1},breakdownAt(n,d,a=>pxAt(a,d))));DB.assets.forEach(a=>{if(qtyAt(a,n)>1e-12)DB.dayPx.push({name:a.name,d,px:pxAt(a,d)});});}
 DB.settings.snapshots={};DB.history.forEach(h=>{DB.settings.snapshots[h.d.slice(0,7)]=h.net;});
 DB.history.forEach(h=>{delete h.approx;});hSort(DB.history);dailySnap();save();
};
