// v2.1.2: مصدر أسعار واحد platform/pricing يعم الرئيسية واللوحة وإدارة
// الباقات والفاتورة، والأسبوعي/السنوي مشتقان من الشهري.
const fs=require('fs');const {JSDOM,VirtualConsole}=require('/tmp/ngtest/node_modules/jsdom');
const vc=new VirtualConsole();vc.on('jsdomError',e=>console.log('JSDOMERR',e.detail&&e.detail.stack||e.message));
const html=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/index.html','utf8');
const rules=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/firestore.rules','utf8');
let user={uid:'owner1',email:'halshuhiyb@gmail.com',getIdToken:async()=>'t'};
const pricing28={free:{name:'الباقة المجانية',desc:'محدودة',monthly:0,maxDevices:3,maxModems:1,features:{guestWifi:false,parental:false,dnsFilter:false,qos:false,intruderAlert:false,unlimitedSpeed:false}},
 basic:{name:'الباقة الأساسية',desc:'مثالية للشقق والعائلات الصغيرة',monthly:28,maxDevices:10,maxModems:1,features:{guestWifi:true,parental:false,dnsFilter:false,qos:false,intruderAlert:false,unlimitedSpeed:true}},
 silver:{name:'الباقة الفضية',desc:'رقابة أبوية',monthly:59,maxDevices:25,maxModems:2,features:{guestWifi:true,parental:true,dnsFilter:true,qos:false,intruderAlert:true,unlimitedSpeed:true}},
 gold:{name:'الباقة الذهبية',desc:'شاملة',monthly:99,maxDevices:999,maxModems:999,features:{guestWifi:true,parental:true,dnsFilter:true,qos:true,intruderAlert:true,unlimitedSpeed:true}}};
const store={tenants:new Map([['owner1',{email:user.email,state:JSON.stringify({pricing:pricing28,annualDiscountPct:25,userProfile:{fullName:'',email:user.email,mobile:''}})}]]),
 payments:new Map(),refundRequests:new Map(),feedback:new Map(),financeAudit:new Map(),supportTickets:new Map(),
 financeApprovals:new Map(),notifications:new Map(),messages:new Map(),assistantLinks:new Map(),
 referralCodes:new Map(),referrals:new Map(),teamMembers:new Map(),
 platform:new Map([['paymentSettings',{bankName:'بنك',iban:'SA00',wallets:[],whatsapp:'0500000001'}],
  ['coupons',{items:[]}],['banners',{items:[]}],['taxSettings',{enabled:false}]])};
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
const dom=new JSDOM(html,{url:'https://halshuhib.github.io/netguard-pro/?v=212',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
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
 // زرع مصدر الأسعار من أسعار المالك الحالية (28) لا الافتراضي 29
 const seeded=store.platform.get('pricing');
 assert(seeded&&seeded.tiers.basic.monthly===28,'platform/pricing seeded 28, got '+JSON.stringify(seeded&&seeded.tiers.basic));
 assert(w.eval('state.pricing.basic.monthly')===28,'state basic 28');
 // كل الجهات تعرض 28
 assert(d.getElementById('pubPricingGrid').textContent.includes('28'),'public grid 28');
 assert(d.getElementById('pricingCardsGrid').textContent.includes('28'),'dashboard cards 28');
 assert(d.querySelector('[data-plan-monthly="basic"]').value==='28','manage plans input 28');
 assert(!d.getElementById('cfgBasicPrice')&&!d.getElementById('savePricingConfigBtn'),'admin pricing editor locked/removed');
 assert(d.querySelector('[data-plan-monthly="free"]').disabled,'free monthly locked');
 // اشتقاق أسبوعي/سنوي من 28: round(8.96)=9 ، round(28*12*0.75)=252
 assert(w.eval("calcTierPrice('basic','weekly').price")===9,'weekly derived 9');
 assert(w.eval("calcTierPrice('basic','yearly').price")===252,'yearly derived 252');
 // الجهة الوحيدة: إدارة الباقات — شهري 30 ومعاينة حية قبل الحفظ
 const basicInp=d.querySelector('[data-plan-monthly="basic"]');basicInp.value='30';
 basicInp.dispatchEvent(new w.Event('input',{bubbles:true}));
 assert(d.querySelector('[data-plan-derived="basic"]').textContent.includes('سنوي تلقائياً: 270'),'live preview yearly 270');
 d.getElementById('plansAnnualDiscountInput').value='10';
 d.getElementById('plansAnnualDiscountInput').dispatchEvent(new w.Event('input',{bubbles:true}));
 assert(d.querySelector('[data-plan-derived="basic"]').textContent.includes('سنوي تلقائياً: 324'),'live preview discount 10 yearly 324');
 d.getElementById('plansAnnualDiscountInput').value='25';
 d.getElementById('saveAllPlansBtn').click();await tick(600);
 assert(store.platform.get('pricing').tiers.basic.monthly===30,'doc updated 30');
 assert(d.getElementById('pubPricingGrid').textContent.includes('30'),'public grid 30');
 assert(d.getElementById('pricingCardsGrid').textContent.includes('30'),'dashboard cards 30');
 assert(d.querySelector('[data-plan-monthly="basic"]').value==='30','manage plans 30 after quick save');
 assert(d.getElementById('managePlansWorkspace').textContent.includes('سنوي تلقائياً: 270'),'manage yearly derived 270');
 assert(w.eval("calcTierPrice('basic','weekly').price")===10,'weekly derived 10');
 // فاتورة الأساسية بالمبلغ الجديد (مشترك لا مالك)
 user={uid:'cust1',email:'cust@example.com',getIdToken:async()=>'t'};
 w.eval("state.currentAccount='free'");
 assert(w.openCheckoutModal('basic',{}),'checkout opens');
 await tick(300);
 assert(d.getElementById('checkoutSummary').textContent.includes('30 ر.س'),'invoice 30: '+d.getElementById('checkoutSummary').textContent);
 // بث حي: تغيير خارجي للمصدر ينعكس فوراً على الصفحة المفتوحة
 const ext=JSON.parse(JSON.stringify(store.platform.get('pricing')));ext.tiers.basic.monthly=31;
 applySet('platform','pricing',ext,false);await tick(400);
 assert(w.eval('state.pricing.basic.monthly')===31,'live snapshot applied 31');
 assert(d.getElementById('pubPricingGrid').textContent.includes('31'),'public grid live 31');
 assert(d.getElementById('checkoutSummary').textContent.includes('31 ر.س'),'open invoice refreshed 31');
 // القواعد تقرأ المصدر نفسه ولا أسعار ثابتة في listPrice
 assert(rules.includes('platform/pricing'),'rules read platform/pricing');
 assert(rules.includes('monthlyPrice')&&rules.includes('annualDiscountPct()'),'rules derive weekly/yearly');
 assert(!/cycle == 'yearly' \? 261/.test(rules),'no hardcoded yearly in rules');
 assert(!rules.includes('math.max'),'no math.max in rules');
 console.log('V212 SINGLE PRICING EDITOR TEST OK');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
