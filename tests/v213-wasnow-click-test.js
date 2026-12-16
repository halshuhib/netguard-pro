// v2.1.3: سعر أساسي مشطوب وسعر جديد عند الخصم السنوي والكوبون في البطاقات والفاتورة.
const fs=require('fs');const {JSDOM,VirtualConsole}=require('/tmp/ngtest/node_modules/jsdom');
const vc=new VirtualConsole();vc.on('jsdomError',e=>console.log('JSDOMERR',e.detail&&e.detail.stack||e.message));
const html=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/index.html','utf8');
const rules=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/firestore.rules','utf8');
let user={uid:'owner1',email:'halshuhiyb@gmail.com',getIdToken:async()=>'t'};
const pricing28={free:{name:'الباقة المجانية',desc:'محدودة',monthly:0,maxDevices:3,maxModems:1,features:{guestWifi:false,parental:false,dnsFilter:false,qos:false,intruderAlert:false,unlimitedSpeed:false}},
 basic:{name:'الباقة الأساسية',desc:'مثالية للشقق والعائلات الصغيرة',monthly:28,maxDevices:10,maxModems:1,features:{guestWifi:true,parental:false,dnsFilter:false,qos:false,intruderAlert:false,unlimitedSpeed:true}},
 silver:{name:'الباقة الفضية',desc:'رقابة أبوية',monthly:59,maxDevices:25,maxModems:2,features:{guestWifi:true,parental:true,dnsFilter:true,qos:false,intruderAlert:true,unlimitedSpeed:true}},
 gold:{name:'الباقة الذهبية',desc:'شاملة',monthly:99,maxDevices:999,maxModems:999,features:{guestWifi:true,parental:true,dnsFilter:true,qos:true,intruderAlert:true,unlimitedSpeed:true}}};
const store={tenants:new Map([['owner1',{email:user.email,state:JSON.stringify({pricing:pricing28,annualDiscountPct:25,promoCodes:[{code:'TEST10',discountPct:10,active:true,hidden:false,targetTier:'all',startsAt:'',expiresAt:'2099-12-31',maxUses:0,usedCount:0}],userProfile:{fullName:'',email:user.email,mobile:''}})}]]),
 payments:new Map(),refundRequests:new Map(),feedback:new Map(),financeAudit:new Map(),supportTickets:new Map(),
 financeApprovals:new Map(),notifications:new Map(),messages:new Map(),assistantLinks:new Map(),
 referralCodes:new Map(),referrals:new Map(),teamMembers:new Map(),
 platform:new Map([['paymentSettings',{bankName:'بنك',iban:'SA00',wallets:[],whatsapp:'0500000001'}],
  ['coupons',{items:[{code:'TEST10',pct:10,active:true,hidden:false,targetTier:'all',startsAt:'',expiresAt:'2099-12-31',maxUses:0,usedCount:0}]}],['banners',{items:[]}],['taxSettings',{enabled:false}]])};
const listeners=[];
function fireSnap(col,id){listeners.filter(l=>l.col===col&&l.id===id).forEach(l=>l.fn({exists:store[col].has(id),data:()=>store[col].get(id)}));}
const DEL={__del:1};
function applySet(col,id,data,merge){const cur=merge?(store[col].get(id)||{}):{};const next=Object.assign({},cur);
 Object.keys(data||{}).forEach(k=>{if(data[k]===DEL)delete next[k];else next[k]=data[k];});store[col].set(id,next);fireSnap(col,id);}
const snap=docs=>({docs,forEach(fn){docs.forEach(fn);},size:docs.length,empty:!docs.length});
function docsOf(col,filter){let arr=[...store[col].entries()].map(([id,data])=>({id,data:()=>data,exists:true,ref:{__col:col,id}}));
 if(filter)arr=arr.filter(d=>filter(d.data()));return snap(arr);}
function coll(name){const q={where:(f,op,v)=>{const r={get:async()=>docsOf(name,d=>d[f]===v),limit:()=>r,where:()=>r};return r;},
  orderBy:()=>({limit:()=>({get:async()=>docsOf(name)})}),limit:()=>({get:async()=>docsOf(name)}),
  get:async()=>docsOf(name),add:async d=>{const id='x'+Math.random();store[name].set(id,d);return{id};},
  doc:id=>({id,__col:name,get:async()=>({exists:store[name].has(id),data:()=>store[name].get(id)}),
   set:async(data,opt)=>applySet(name,id,data,opt&&opt.merge),
   update:async data=>applySet(name,id,data,true),
   onSnapshot:(fn,err)=>{listeners.push({col:name,id,fn});return()=>{};}})};return q;}
function batch(){const ops=[];return{set:(ref,data,opt)=>ops.push(()=>applySet(ref.__col,ref.id,data,opt&&opt.merge)),
 update:(ref,data)=>ops.push(()=>applySet(ref.__col,ref.id,data,true)),commit:async()=>{ops.forEach(o=>o());}};}
const dom=new JSDOM(html,{url:'https://halshuhib.github.io/netguard-pro/?v=213',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
 w.addEventListener('unhandledrejection',e=>console.log('UNHANDLED',e.reason&&e.reason.stack||e.reason));
 w.structuredClone=w.structuredClone||(x=>JSON.parse(JSON.stringify(x)));
 w.Chart=function(){return{destroy(){},update(){},resize(){}}};w.Chart.defaults={font:{}};w.lucide={createIcons(){}};
 w.DOMPurify={sanitize:x=>x};
 w.HTMLCanvasElement.prototype.getContext=()=>({measureText:t=>({width:String(t).length*14}),fillRect(){},clearRect(){},beginPath(){},arc(){},fill(){},stroke(){},fillText(){}});
 w.HTMLCanvasElement.prototype.toDataURL=()=>'data:image/jpeg;base64,'+Buffer.from('fake').toString('base64');
 w.firebase={initializeApp(){},apps:[],auth:()=>({get currentUser(){return user},onAuthStateChanged:fn=>setTimeout(()=>fn(user),800),signOut:async()=>{}}),
  firestore:Object.assign(()=>({collection:coll,batch}),{FieldValue:{serverTimestamp:()=>Date.now(),delete:()=>DEL,arrayUnion:x=>x},
   Timestamp:{fromMillis:x=>({seconds:x/1000,toMillis:()=>x,toDate:()=>new Date(x)})},GeoPoint:function(lat,lng){this.latitude=lat;this.longitude=lng;}})};
 w.fetch=async()=>({ok:true,status:200,text:async()=>"APP_VERSION='2.1.20'"});
 w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=function(){};
 w.print=()=>{};w.URL.createObjectURL=()=>'blob:test';w.URL.revokeObjectURL=()=>{};w.open=()=>({});w.confirm=()=>true;
 try{Object.defineProperty(w,'crypto',{value:require('crypto').webcrypto,configurable:true});}catch(e){}
}});
const w=dom.window,tick=ms=>new Promise(r=>setTimeout(r,ms||200));
function assert(x,m){if(!x)throw new Error(m)}

(async()=>{
 await tick(4500);const d=w.document;
 assert(w.APP_VERSION==='2.1.20','version '+w.APP_VERSION);
 assert(store.platform.get('pricing').tiers.basic.monthly===28,'seeded 28');
 // شهري بلا خصم: لا كان/أصبح
 let pub=d.getElementById('pubPricingGrid'), dash=d.getElementById('pricingCardsGrid');
 assert(!pub.querySelector('[data-was-now]'),'monthly no was/now public');
 assert(!dash.querySelector('[data-was-now]'),'monthly no was/now dash');
 // اضغط سنوي في الرئيسية: ذهبية كان 1188 أصبح 891، فضية كان 708 أصبح 531، أساسية كان 336 أصبح 252
 d.querySelector('[data-pub-cycle="yearly"]').click();await tick(300);
 assert(!pub.textContent.includes('كان')&&!pub.textContent.includes('أصبح')&&pub.textContent.includes('1188')&&pub.textContent.includes('891'),'public yearly gold was/now: '+pub.textContent.slice(0,400));
 assert(pub.querySelectorAll('[data-was-now] s.line-through').length===3,'public 3 struck prices');
 assert(pub.textContent.includes('وفّرت 297'),'public saving 297');
 assert(dash.textContent.includes('1188')&&dash.textContent.includes('891'),'dash yearly was/now');
 assert(dash.querySelectorAll('[data-was-now] s.line-through').length===3,'dash 3 struck');
 // إدارة الباقات: معاينة كان/أصبح
 const derived=d.querySelector('[data-plan-derived="gold"]');
 assert(!derived.textContent.includes('كان')&&!derived.textContent.includes('أصبح')&&derived.textContent.includes('1188')&&derived.textContent.includes('891'),'manage derived was/now: '+derived.textContent);
 // طبّق كوبون TEST10 على الذهبية من بطاقة الرئيسية بالضغط الفعلي
 const inp=d.getElementById('couponInput-pub-gold');assert(inp,'coupon input gold');
 inp.value='TEST10';
 d.querySelector('[data-card-coupon-apply="gold"][data-coupon-ctx="pub"]').click();await tick(800);
 // كان 1188 أصبح 891-89=802 ، التوفير 386
 assert(pub.textContent.includes('802'),'public gold after coupon 802: '+pub.textContent.slice(0,600));
 assert(pub.textContent.includes('كوبون TEST10 10%'),'public coupon badge');
 assert(pub.textContent.includes('وفّرت 386'),'public total saving 386');
 assert(dash.textContent.includes('802'),'dash gold 802');
 // الأساسية لم تتأثر بالكوبون (عزل باقة)
 assert(w.eval("ngAppliedPromoCode('basic')")==='','coupon isolated to gold');
 // فاتورة الذهبية سنوي + كوبون (مشترك لا مالك)
 user={uid:'cust1',email:'cust@example.com',getIdToken:async()=>'t'};
 w.eval("state.currentAccount='free'");
 assert(w.openCheckoutModal('gold',{}),'checkout opens');await tick(400);
 const inv=d.getElementById('checkoutSummary');
 assert(!inv.textContent.includes('كان')&&!inv.textContent.includes('أصبح')&&inv.textContent.includes('السعر الأساسي:')&&inv.textContent.includes('1188'),'invoice was 1188: '+inv.textContent);
 assert(inv.querySelector('[data-was-now] s.line-through'),'invoice struck');
 assert(inv.textContent.includes('خصم الاشتراك السنوي (25%)')&&inv.textContent.includes('-297'),'invoice annual -297');
 assert(inv.textContent.includes('السعر بعد الخصم السنوي')&&inv.textContent.includes('891'),'invoice after annual 891');
 assert(inv.textContent.includes('خصم الكوبون (TEST10 — 10%)')&&inv.textContent.includes('-89'),'invoice coupon -89');
 assert(inv.textContent.includes('الإجمالي')&&inv.textContent.includes('802'),'invoice now 802');
 // شهري + كوبون فقط: كان 99 أصبح 89
 d.querySelector('[data-pub-cycle="monthly"]').click();await tick(300);
 assert(!pub.textContent.includes('كان')&&!pub.textContent.includes('أصبح')&&pub.textContent.includes('99')&&pub.textContent.includes('89'),'public monthly coupon was/now');
 assert(w.openCheckoutModal('gold',{renew:true,keepInvoice:true}),'checkout monthly');await tick(400);
 assert(!inv.textContent.includes('كان')&&!inv.textContent.includes('أصبح')&&inv.textContent.includes('السعر الأساسي:')&&inv.textContent.includes('99'),'invoice monthly was 99: '+inv.textContent);
 assert(!inv.textContent.includes('خصم الاشتراك السنوي'),'invoice monthly no annual line');
 assert(inv.textContent.includes('الإجمالي')&&inv.textContent.includes('89'),'invoice monthly now 89');
 // إلغاء الكوبون يرجع بلا كان/أصبح شهرياً
 const inp2=d.getElementById('couponInput-pub-gold');inp2.value='';
 const sel=d.querySelector('[data-card-coupon-select="gold"][data-coupon-ctx="pub"]');if(sel)sel.value='';
 d.querySelector('[data-card-coupon-apply="gold"][data-coupon-ctx="pub"]').click();await tick(600);
 assert(!d.getElementById('pubPricingGrid').querySelector('[data-was-now]'),'coupon removed no was/now');
 console.log('V213 WAS-NOW DISCOUNT TEST OK');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
