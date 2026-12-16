// v2.1.8: بيانات التواصل والروابط بمصدر واحد platform/contact + خدماتنا ومشاريعنا في التذييل.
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
const dom=new JSDOM(html,{url:'https://halshuhib.github.io/netguard-pro/?v=218',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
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
 // التذييل: الرقم والبريد والروابط الافتراضية ظاهرة للزائر
 const wa=[...d.querySelectorAll('[data-contact-wa]')];
 assert(wa.length>=3&&wa.every(a=>a.href.startsWith('https://wa.me/966564982296')),'wa links '+wa.map(a=>a.href));
 const tel=[...d.querySelectorAll('[data-contact-tel]')];
 assert(tel.length>=2&&tel.every(a=>a.getAttribute('href')==='tel:+966564982296'),'tel links');
 const mail=[...d.querySelectorAll('[data-contact-mail]')];
 assert(mail.length>=2&&mail.every(a=>a.getAttribute('href')==='mailto:halshuhib@gmail.com'),'mail links');
 assert(d.body.textContent.includes('+966564982296'),'mobile text visible');
 assert(d.body.textContent.includes('halshuhib@gmail.com'),'email text visible');
 const social=k=>[...d.querySelectorAll('[data-contact-social="'+k+'"]')];
 assert(social('facebook').every(a=>a.href==='https://facebook.com/halshuhiyb2'&&!a.classList.contains('hidden')),'facebook');
 assert(social('instagram').every(a=>a.href==='https://instagram.com/halshuhiyb'&&!a.classList.contains('hidden')),'instagram');
 assert(social('tiktok').every(a=>a.href==='https://www.tiktok.com/@halshuhiyb'&&!a.classList.contains('hidden')),'tiktok');
 assert(social('snapchat').every(a=>a.href==='https://www.snapchat.com/add/halshuhiyb'&&!a.classList.contains('hidden')),'snapchat');
 // من خدماتنا ومشاريعنا
 const ft=d.querySelector('footer').textContent;
 ['من خدماتنا','مشاريعنا','حافلتي الذكية','شبكتي المنزلية','التقويم السعودي'].forEach(t=>assert(ft.includes(t),'footer has '+t));
 const proj=[...d.querySelectorAll('footer a[target="_blank"]')].map(a=>a.href);
 ['https://halshuhib.github.io/smart-bus/','https://halshuhib.github.io/home-net/','https://halshuhib.github.io/saudi-calendar/'].forEach(u=>assert(proj.includes(u),'project link '+u));
 assert(!ft.includes('finance'),'no private finance project');
 // زرع platform/contact تلقائياً بدخول المالك
 await tick(800);
 const seeded=store.platform.get('contact');
 assert(seeded&&seeded.mobile==='+966564982296'&&seeded.email==='halshuhib@gmail.com','contact seeded '+JSON.stringify(seeded));
 // محرر المالك: حقول ممتلئة، تعديل وحفظ يعم التذييل
 assert(d.getElementById('ngContactCard'),'contact editor card');
 assert(d.getElementById('setContactMobile').value==='+966564982296','editor mobile filled');
 d.getElementById('setContactMobile').value='0551234567';
 d.getElementById('setContactSnapchat').value='';
 d.getElementById('saveContactBtn').click(); await tick(900);
 const saved=store.platform.get('contact');
 assert(saved.mobile==='+966551234567','saved normalized mobile '+saved.mobile);
 assert(wa.every(a=>a.href.startsWith('https://wa.me/966551234567')),'footer updated after save');
 assert(social('snapchat').every(a=>a.classList.contains('hidden')),'empty snapchat hidden');
 // بريد خاطئ يُرفض قبل الحفظ ولا يغير المخزن
 d.getElementById('setContactEmail').value='not-an-email';
 d.getElementById('saveContactBtn').click(); await tick(500);
 assert(store.platform.get('contact').email==='halshuhib@gmail.com','invalid email not saved');
 // رابط غير https يُرفض
 d.getElementById('setContactEmail').value='halshuhib@gmail.com';
 d.getElementById('setContactTiktok').value='http://tiktok.com/@x';
 d.getElementById('saveContactBtn').click(); await tick(500);
 assert(store.platform.get('contact').tiktok==='https://www.tiktok.com/@halshuhiyb','non-https not saved');
 // القواعد: platform/contact قراءة عامة وكتابة مالك بحقول بيضاء
 assert(rules.includes('match /platform/contact'),'rules contact match');
 assert(rules.includes("hasOnly(['mobile','email','facebook','instagram','tiktok','snapchat','updatedAt'])"),'rules whitelist');
 console.log('V218 CONTACT-SERVICES-PROJECTS TEST OK');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
