const fs=require('fs');const {JSDOM,VirtualConsole}=require('/tmp/ngtest/node_modules/jsdom');const vc=new VirtualConsole();vc.on('jsdomError',e=>console.log('JSDOMERR',e.detail&&e.detail.stack||e.message));vc.on('error',(...a)=>console.log('PAGELOG',...a));
const html=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/index.html','utf8');
const rules=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/firestore.rules','utf8');
let user={uid:'new1',email:'new@example.com',getIdToken:async()=>'t'};
const now=Date.now();
const trial={id:'WELCOME-new1',kind:'welcome_trial',tier:'gold',tierName:'الباقة الذهبية',days:7,
 reason:'welcome',reasonLabel:'تجربة كاملة الخصائص 7 أيام مجاناً',
 startedAt:new Date(now-6*86400000).toISOString(),expiresAt:new Date(now+1*86400000).toISOString(),
 couponCode:'AHLAN20-TEST1',couponPct:20};
const store={
 tenants:new Map([['new1',{email:'new@example.com',fullName:'مشترك جديد',mobile:'0500000003',
   createdAt:now-6*86400000,trialEntitlement:trial,
   state:JSON.stringify({userProfile:{fullName:'مشترك جديد',email:'new@example.com',mobile:'0500000003'}})}]]),
 payments:new Map(),refundRequests:new Map(),feedback:new Map(),financeAudit:new Map(),
 supportTickets:new Map(),financeApprovals:new Map(),notifications:new Map(),messages:new Map(),
 assistantLinks:new Map(),referralCodes:new Map(),referrals:new Map(),teamMembers:new Map(),
 platform:new Map([['paymentSettings',{bankName:'بنك',iban:'SA00',wallets:[],whatsapp:'0500000001'}],
  ['coupons',{items:[]}],['banners',{items:[]}],['taxSettings',{enabled:false}]])};
const DEL={__del:1};
function applySet(col,id,data,merge){const cur=merge?(store[col].get(id)||{}):{};const next=Object.assign({},cur);
 Object.keys(data||{}).forEach(k=>{if(data[k]===DEL)delete next[k];else next[k]=data[k];});store[col].set(id,next);}
const snap=docs=>({docs,forEach(fn){docs.forEach(fn);},size:docs.length,empty:!docs.length});
function docsOf(col,filter){let arr=[...store[col].entries()].map(([id,data])=>({id,data:()=>data,exists:true,ref:{__col:col,id}}));
 if(filter)arr=arr.filter(d=>filter(d.data()));return snap(arr);}
function coll(name){
 const q={where:(f,op,v)=>{const r={get:async()=>docsOf(name,d=>d[f]===v),limit:()=>r,where:()=>r};return r;},
  orderBy:()=>({limit:()=>({get:async()=>docsOf(name)})}),limit:()=>({get:async()=>docsOf(name)}),
  get:async()=>docsOf(name),add:async d=>{const id='x'+Math.random();store[name].set(id,d);return{id};},
  doc:id=>({id,__col:name,get:async()=>({exists:store[name].has(id),data:()=>store[name].get(id)}),
   set:async(data,opt)=>applySet(name,id,data,opt&&opt.merge),
   update:async data=>applySet(name,id,data,true)})};
 return q;}
function batch(){const ops=[];return{
 set:(ref,data,opt)=>ops.push(()=>applySet(ref.__col,ref.id,data,opt&&opt.merge)),
 update:(ref,data)=>ops.push(()=>applySet(ref.__col,ref.id,data,true)),
 commit:async()=>{ops.forEach(o=>o());}};}
const dom=new JSDOM(html,{url:'https://halshuhib.github.io/netguard-pro/?v=210',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
 w.addEventListener('unhandledrejection',e=>console.log('UNHANDLED',e.reason&&e.reason.stack||e.reason));w.addEventListener('error',e=>console.log('PAGEERR',e.message));w.structuredClone=w.structuredClone||(x=>JSON.parse(JSON.stringify(x)));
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
 // تجربة نشطة: ذهبية كاملة الخصائص ومتبقي يوم
 assert(w.__ngTrial&&w.__ngTrial.active,'trial active');
 assert(w.__ngTrial.daysLeft===1,'trial daysLeft=1 got '+(w.__ngTrial&&w.__ngTrial.daysLeft));
 assert(w.__ngSub&&w.__ngSub.tier==='gold'&&w.__ngSub.active,'effective gold during trial');
 // صندوق الاشتراك يعرض التجربة والكود
 const box=d.getElementById('ngSubBox');
 assert(box,'sub box exists');
 assert(box.textContent.includes('تجربة كاملة الخصائص'),'sub box trial text: '+box.textContent);
 assert(box.textContent.includes('AHLAN20-TEST1'),'sub box coupon code');
 assert(box.textContent.includes('الباقة الذهبية'),'sub box tier name ar');
 // تنبيه قرب الانتهاء ظهر مرة (منبثق)
 assert(d.body.textContent.includes('AHLAN20-TEST1'),'ending notice/code visible');
 // الكود الشخصي محقون مخفياً ويُطبق يدوياً على باقة
 const promo=(w.eval('state.promoCodes')||[]).find(c=>c.source==='welcome');
 assert(promo&&promo.hidden&&promo.discountPct===20,'welcome coupon injected hidden 20%');
 assert(w.ngWelcomeCouponCode('new1').startsWith('AHLAN20-'),'coupon code derived');
 const made=w.ngWelcomeTrial({uid:'abc123'});
 assert(made.tier==='gold'&&made.days===7&&made.couponPct===20,'welcome trial shape');
 assert(Math.abs((made.expiresAt.toMillis()-made.startedAt.toMillis())-7*86400000)<1000,'trial exactly 7 days');
 // تطبيق الكود داخل بطاقة الأساسية
 if(w.renderPricingCards)w.renderPricingCards();
 await tick(300);
 const inp=d.getElementById('couponInput-card-basic')||d.querySelector('[data-card-coupon-input="basic"]');
 assert(inp,'basic coupon input exists');
 inp.value='AHLAN20-TEST1';
 await w.ngCardCouponChanged('basic',inp,'card');
 await tick(300);
 assert(w.ngAppliedPromoCode('basic')==='AHLAN20-TEST1','welcome coupon applied to basic');
 assert(w.ngAppliedPromoCode('silver')==='','coupon not leaked to silver before applying there');
 // بعد أول اشتراك معتمد يختفي الكود
 w.ngSyncWelcomeCoupon(trial,true);
 assert(!(w.eval('state.promoCodes')||[]).some(c=>c.source==='welcome'),'coupon removed after approved payment');
 // قواعد: مرة واحدة و7 أيام وذهبية
 assert(rules.includes('welcomeTrialOk')&&rules.includes("ent.tier == 'gold'")&&rules.includes("duration.value(7, 'd')"),'rules trial limits');
 assert(rules.includes("!('trialEntitlement' in resource.data)"),'rules trial once only');
 // قواعد: لا دوال قيمة عظمى/صغرى غير موجودة في لغة Firestore
 assert(!/math\.(max|min)\s*\(/.test(rules)&&rules.includes('function prorationExpected'),'rules no invalid math max/min');
 console.log('v2.1.0 trial click test PASS');
 process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
