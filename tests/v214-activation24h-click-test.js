// v2.1.4: رسالة التفعيل خلال 24 ساعة حداً أقصى بعد تأكيد التحويل في نجاح الطلب وحالة الانتظار والفاتورة.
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
const dom=new JSDOM(html,{url:'https://halshuhib.github.io/netguard-pro/?v=214',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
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
 const MSG='سيتم التفعيل خلال 24 ساعة حداً أقصى بعد تأكيد التحويل';
 assert(w.APP_VERSION==='2.1.20','version '+w.APP_VERSION);
 // فاتورة الدفع (قبل الإرسال) تحمل الرسالة
 assert(d.getElementById('checkoutModal').textContent.includes(MSG),'checkout modal msg');
 assert(d.getElementById('checkoutModal').textContent.includes('الدفع ليس مباشراً'),'checkout not direct');
 // مشترك يفتح فاتورة الذهبية ويرسل طلب التحويل بالضغط الفعلي
 user={uid:'cust1',email:'cust@example.com',getIdToken:async()=>'t'};
 w.eval("state.currentAccount='free'; state.billingCycle='monthly';");
 assert(w.openCheckoutModal('gold',{}),'checkout opens');await tick(400);
 d.getElementById('confirmCheckoutBtn').click();await tick(1200);
 // نجاح الطلب: المنبثق يحمل الرسالة
 const toast=d.getElementById('toastMsg').textContent;
 assert(toast.includes(MSG),'success toast msg: '+toast);
 assert(toast.includes('قيد')||d.getElementById('popupTitle').textContent.includes('قيد المراجعة'),'success title pending');
 assert(store.payments.size===1,'one payment created');
 const pay=[...store.payments.values()][0];
 assert(pay.status==='pending','payment pending');
 // حالة الانتظار في قائمة الفواتير
 const invList=d.getElementById('invoicesHistoryList');
 assert(invList.textContent.includes('قيد المراجعة')&&invList.textContent.includes(MSG),'pending list msg: '+invList.textContent.slice(0,400));
 // إيصال الفاتورة المعلقة: شريط + حالة
 const viewBtn=invList.querySelector('[data-view-invoice]');assert(viewBtn,'view invoice btn');
 viewBtn.click();await tick(400);
 const banner=d.getElementById('zatcaInvPendingBanner');
 assert(!banner.classList.contains('hidden')&&banner.textContent.includes(MSG),'invoice banner msg');
 assert(d.getElementById('zatcaInvHeader').textContent.includes(MSG),'invoice header msg');
 // فاتورة معتمدة لا تحمل شريط الانتظار
 w.eval("openZatcaInvoiceModal({id:'INV-OK',date:'2026-12-16',tierName:'الباقة الذهبية',cycle:'monthly',method:'تحويل بنكي',amount:99,status:'approved'})");
 await tick(300);
 assert(banner.classList.contains('hidden'),'approved invoice no pending banner');
 // طلب معلق مكرر: الرسالة أيضاً
 assert(w.openCheckoutModal('gold',{renew:true,keepInvoice:true}),'checkout again');await tick(400);
 const btn=d.getElementById('confirmCheckoutBtn');btn.disabled=false;btn.click();await tick(1200);
 assert(d.getElementById('toastMsg').textContent.includes(MSG),'duplicate pending msg: '+d.getElementById('toastMsg').textContent);
 assert(store.payments.size===1,'no duplicate payment');
 console.log('V214 ACTIVATION-24H TEST OK');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
