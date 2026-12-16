// v2.1.10: الفتح الأول — المبدل والبطاقات متفقان فوراً دون أي ضغطة.
// إعادة إنتاج بلاغ حسين: دورة «سنوي» محفوظة من جلسة سابقة في localStorage،
// فكانت البطاقات سنوية بينما زر «شهري» مظلَّل. الأسعار من لقطته: أساسية
// شهرية 15 وفضية 59 وخصم سنوي 20% (سنوي أساسية 180→144، فضية 708→566).
const fs=require('fs');const {JSDOM,VirtualConsole}=require('/tmp/ngtest/node_modules/jsdom');
const vc=new VirtualConsole();vc.on('jsdomError',e=>console.log('JSDOMERR',e.detail&&e.detail.stack||e.message));
const html=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/index.html','utf8');
const tiers={free:{name:'الباقة المجانية',desc:'محدودة',monthly:0,maxDevices:3,maxModems:1,features:{guestWifi:false,parental:false,dnsFilter:false,qos:false,intruderAlert:false,unlimitedSpeed:false}},
 basic:{name:'الباقة الأساسية',desc:'مثالية للشقق والعائلات الصغيرة',monthly:15,maxDevices:10,maxModems:1,features:{guestWifi:true,parental:false,dnsFilter:false,qos:false,intruderAlert:false,unlimitedSpeed:true}},
 silver:{name:'الباقة الفضية',desc:'رقابة أبوية كاملة وحجب مواقع وتطبيقات',monthly:59,maxDevices:25,maxModems:2,features:{guestWifi:true,parental:true,dnsFilter:true,qos:false,intruderAlert:true,unlimitedSpeed:true}},
 gold:{name:'الباقة الذهبية',desc:'شاملة',monthly:99,maxDevices:999,maxModems:999,features:{guestWifi:true,parental:true,dnsFilter:true,qos:true,intruderAlert:true,unlimitedSpeed:true}}};
const store={tenants:new Map(),payments:new Map(),refundRequests:new Map(),feedback:new Map(),
 financeAudit:new Map(),supportTickets:new Map(),financeApprovals:new Map(),notifications:new Map(),
 messages:new Map(),assistantLinks:new Map(),referralCodes:new Map(),referrals:new Map(),
 teamMembers:new Map(),routerRequests:new Map(),
 platform:new Map([['pricing',{tiers,annualDiscountPct:20}],
  ['paymentSettings',{bankName:'بنك',iban:'SA00',wallets:[],whatsapp:'0500000001'}],
  ['coupons',{items:[]}],['banners',{items:[]}],['taxSettings',{enabled:false}]])};
const listeners=[];
function fireSnap(col,id){listeners.filter(l=>l.col===col&&l.id===id).forEach(l=>l.fn({exists:store[col].has(id),data:()=>store[col].get(id)}));}
const DEL={__del:1};
function applySet(col,id,data,merge){const cur=merge?(store[col].get(id)||{}):{};const next=Object.assign({},cur);
 Object.keys(data||{}).forEach(k=>{if(data[k]===DEL)delete next[k];else next[k]=data[k];});store[col].set(id,next);fireSnap(col,id);}
const snap=docs=>({docs,forEach(fn){docs.forEach(fn);},size:docs.length,empty:!docs.length});
function docsOf(col,filter){let arr=[...store[col].entries()].map(([id,data])=>({id,data:()=>data,exists:true,ref:{__col:col,id}}));
 if(filter)arr=arr.filter(d=>filter(d.data()));return snap(arr);}
function coll(name){if(!store[name])store[name]=new Map();
 const q={where:(f,op,v)=>{const r={get:async()=>docsOf(name,d=>d[f]===v),limit:()=>r,where:()=>r};return r;},
  orderBy:()=>({limit:()=>({get:async()=>docsOf(name)})}),limit:()=>({get:async()=>docsOf(name)}),
  get:async()=>docsOf(name),add:async d=>{const id='x'+Math.random();store[name].set(id,d);return{id};},
  doc:id=>({id,__col:name,get:async()=>({exists:store[name].has(id),data:()=>store[name].get(id)}),
   set:async(data,opt)=>applySet(name,id,data,opt&&opt.merge),
   update:async data=>applySet(name,id,data,true),
   onSnapshot:(fn,err)=>{listeners.push({col:name,id,fn});return()=>{};}})};return q;}
function batch(){const ops=[];return{set:(ref,data,opt)=>ops.push(()=>applySet(ref.__col,ref.id,data,opt&&opt.merge)),
 update:(ref,data)=>ops.push(()=>applySet(ref.__col,ref.id,data,true)),commit:async()=>{ops.forEach(o=>o());}};}
const dom=new JSDOM(html,{url:'https://halshuhib.github.io/netguard-pro/?v=2110',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
 w.addEventListener('unhandledrejection',e=>console.log('UNHANDLED',e.reason&&e.reason.stack||e.reason));
 w.structuredClone=w.structuredClone||(x=>JSON.parse(JSON.stringify(x)));
 // حالة حسين: جلسة سابقة تركت الدورة «سنوي» محفوظة
 w.localStorage.setItem('netguard_pro_state_v1',JSON.stringify({billingCycle:'yearly',pricing:tiers,annualDiscountPct:20}));
 w.Chart=function(){return{destroy(){},update(){},resize(){}}};w.Chart.defaults={font:{}};w.lucide={createIcons(){}};
 w.DOMPurify={sanitize:x=>x};
 w.HTMLCanvasElement.prototype.getContext=()=>({measureText:t=>({width:String(t).length*14}),fillRect(){},clearRect(){},beginPath(){},arc(){},fill(){},stroke(){},fillText(){}});
 w.HTMLCanvasElement.prototype.toDataURL=()=>'data:image/jpeg;base64,'+Buffer.from('fake').toString('base64');
 w.firebase={initializeApp(){},apps:[],auth:()=>({currentUser:null,onAuthStateChanged:fn=>setTimeout(()=>fn(null),800),signOut:async()=>{}}),
  firestore:Object.assign(()=>({collection:coll,batch}),{FieldValue:{serverTimestamp:()=>Date.now(),delete:()=>DEL,arrayUnion:x=>x},
   Timestamp:{fromMillis:x=>({seconds:x/1000,toMillis:()=>x,toDate:()=>new Date(x)})},GeoPoint:function(lat,lng){this.latitude=lat;this.longitude=lng;}})};
 w.fetch=async()=>({ok:true,status:200,text:async()=>"APP_VERSION='2.1.20'"});
 w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=function(){};
 w.print=()=>{};w.URL.createObjectURL=()=>'blob:test';w.URL.revokeObjectURL=()=>{};w.open=()=>({});w.confirm=()=>true;
 try{Object.defineProperty(w,'crypto',{value:require('crypto').webcrypto,configurable:true});}catch(e){}
}});
const w=dom.window,tick=ms=>new Promise(r=>setTimeout(r,ms||200));
function assert(x,m){if(!x)throw new Error(m)}
function pubActive(d){const b=[...d.querySelectorAll('.pub-cycle-btn')].find(x=>x.className.includes('bg-cyan-500'));return b&&b.dataset.pubCycle;}
function dashActive(d){const b=[...d.querySelectorAll('.cycle-btn')].find(x=>x.className.includes('bg-cyan-500'));return b&&b.dataset.cycle;}
(async()=>{
 await tick(4500);const d=w.document;
 assert(w.APP_VERSION==='2.1.20','version '+w.APP_VERSION);
 // قبل أي ضغطة وبعد وصول أسعار platform/pricing: شهري مظلَّل والأسعار شهرية
 assert(w.eval('state.billingCycle')==='monthly','initial cycle monthly, got '+w.eval('state.billingCycle'));
 assert(pubActive(d)==='monthly','pub switcher monthly, got '+pubActive(d));
 assert(dashActive(d)==='monthly','dash switcher monthly, got '+dashActive(d));
 const grid=d.getElementById('pubPricingGrid').textContent;
 assert(grid.includes('15')&&grid.includes('59'),'monthly prices 15/59 in grid');
 assert(!grid.includes('144')&&!grid.includes('566'),'no yearly prices 144/566 before click');
 assert(!grid.includes('خصم سنوي'),'no annual badge before click');
 assert(!grid.includes('/ سنة'),'no per-year unit before click');
 // محاكاة وصول أسعار حية جديدة عبر البث: يبقى الاتساق شهرياً
 store.platform.set('pricing',{tiers:Object.assign({},tiers,{basic:Object.assign({},tiers.basic,{monthly:16})}),annualDiscountPct:20});
 fireSnap('platform','pricing');await tick(400);
 const grid2=d.getElementById('pubPricingGrid').textContent;
 assert(pubActive(d)==='monthly'&&grid2.includes('16')&&!grid2.includes('خصم سنوي'),'after live pricing arrival still monthly 16');
 // التبديل لسنوي: الأسعار السنوية والشارة، والمبدلان متفقان
 d.querySelector('[data-pub-cycle="yearly"]').click();await tick(300);
 const gridY=d.getElementById('pubPricingGrid').textContent;
 assert(pubActive(d)==='yearly'&&dashActive(d)==='yearly','both switchers yearly');
 assert(gridY.includes('154')&&gridY.includes('566'),'yearly prices 154 (16*12*0.8) and 566');
 assert(gridY.includes('خصم سنوي 20%'),'annual badge on yearly');
 // الرجوع لشهري ثم أسبوعي ثم شهري: متسق في الاتجاهين
 d.querySelector('[data-pub-cycle="monthly"]').click();await tick(300);
 assert(pubActive(d)==='monthly'&&!d.getElementById('pubPricingGrid').textContent.includes('خصم سنوي'),'back to monthly no badge');
 d.querySelector('[data-pub-cycle="weekly"]').click();await tick(300);
 assert(pubActive(d)==='weekly'&&dashActive(d)==='weekly','both switchers weekly');
 d.querySelector('[data-cycle="monthly"]').click();await tick(300);
 assert(pubActive(d)==='monthly'&&dashActive(d)==='monthly','dash toggle syncs public');
 console.log('PASS v2110 initial cycle consistent monthly, live pricing, toggles both ways');process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1);});
