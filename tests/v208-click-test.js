const fs=require('fs');const {JSDOM}=require('/tmp/ngtest/node_modules/jsdom');
const html=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/index.html','utf8');
let user={uid:'owner1',email:'halshuhiyb@gmail.com',getIdToken:async()=>'t'};
let failBigBatch=true;
const ownerState={userProfile:{fullName:'المالك',mobile:'0500000001',email:'halshuhiyb@gmail.com'},
 devices:[{id:'d1',mac:'AA:BB:CC:DD:EE:01',source:'assistant',name:'جوال'},{id:'d2',mac:'AA:BB:CC:DD:EE:02',source:'assistant',name:'تلفاز'}],
 modems:[{id:'m1',label:'mobily.sh',source:'assistant',active:true}],
 discoveredNetwork:{ssid:'mobily.sh',gatewayIp:'192.168.43.1',devices:[{mac:'AA:BB:CC:DD:EE:01'}]},
 subscribers:[{id:'s1',email:'test@example.com',name:'تجريبي'}],
 promoCodes:[{code:'LEGACY10',pct:10,active:true}],
 invoices:[{id:'INV-1',amount:29}],financeTransactions:[{id:'f1',amount:29}]};
const store={
 tenants:new Map([
  ['owner1',{email:'halshuhiyb@gmail.com',state:JSON.stringify(ownerState)}],
  ['test1',{email:'test@example.com',fullName:'مشترك تجريبي',state:JSON.stringify({devices:[{id:'x'}]}),giftSubscription:{tier:'gold'}}]]),
 payments:new Map([['p1',{uid:'test1',email:'test@example.com',status:'approved',amount:29,invoiceId:'INV-1'}]]),
 refundRequests:new Map(),feedback:new Map([['f1',{status:'new',message:'hi'}]]),
 financeAudit:new Map(),supportTickets:new Map([['t1',{status:'new',uid:'test1'}]]),
 financeApprovals:new Map([['a1',{status:'pending',createdBy:'x@y.z'}]]),
 notifications:new Map([['n1',{uid:'test1',archived:false,status:'unread'}]]),
 messages:new Map([['m1',{fromUid:'test1',toUid:'owner',archivedByFrom:false,archivedByTo:false,status:'unread'}]]),
 assistantLinks:new Map([['L1',{uid:'test1',status:'pending'}]]),
 referralCodes:new Map([['REF-AAAAA-BBBBB',{uid:'test1',tier:'gold',usedCount:2,paidExpiresAt:Date.now()+86400000}]]),
 referrals:new Map([['test1',{status:'rewarded',referrerUid:'owner1'}]]),
 teamMembers:new Map([['acc@example.com',{role:'accountant',archived:false}]]),
 platform:new Map([
  ['paymentSettings',{bankName:'بنك',iban:'SA00',wallets:[{name:'برق',mobile:'0500000001'}],whatsapp:'0500000001'}],
  ['coupons',{items:[{code:'HUSSIN',pct:15,archived:false},{code:'OLD5',pct:5,archived:true}]}],
  ['banners',{items:[{id:'b1',title:'بنر',active:true,archived:false,impressions:9,clicks:2}]}],
  ['taxSettings',{enabled:true,vatRate:15,sellerName:'منشأة',vatNumber:'300000000000003',crNumber:'1',address:'x',phase:'phase1'}]])};
const DEL={__del:1};
function applySet(col,id,data,merge){
 const cur=merge?(store[col].get(id)||{}):{};
 const next=Object.assign({},cur);
 Object.keys(data||{}).forEach(k=>{if(data[k]===DEL)delete next[k];else next[k]=data[k];});
 store[col].set(id,next);}
const snap=docs=>({docs,forEach(fn){docs.forEach(fn);},size:docs.length,empty:!docs.length});
function docsOf(col,filter){let arr=[...store[col].entries()].map(([id,data])=>({id,data:()=>data,exists:true}));
 if(filter)arr=arr.filter(d=>filter(d.data()));return snap(arr);}
function coll(name){
 const q={where:(f,op,v)=>({get:async()=>docsOf(name,d=>d[f]===v),limit:()=>({get:async()=>docsOf(name,d=>d[f]===v)})}),
  orderBy:()=>({limit:()=>({get:async()=>docsOf(name)})}),limit:()=>({get:async()=>docsOf(name)}),
  get:async()=>docsOf(name),add:async d=>{const id='x'+Math.random();store[name].set(id,d);return{id};},
  doc:id=>({id,get:async()=>({exists:store[name].has(id),data:()=>store[name].get(id)}),
   set:async(data,opt)=>applySet(name,id,data,opt&&opt.merge),
   update:async data=>applySet(name,id,data,true)})};
 return q;}
function batch(){const ops=[];return{
 set:(ref,data,opt)=>ops.push(()=>applySet(ref.__col,ref.id,data,opt&&opt.merge)),
 update:(ref,data)=>ops.push(()=>applySet(ref.__col,ref.id,data,true)),
 commit:async()=>{if(failBigBatch&&ops.length>5){failBigBatch=false;const e=new Error('denied');e.code='permission-denied';throw e;}ops.forEach(o=>o());}};}
// doc refs need collection tag for batch
const origColl=coll;
function coll2(name){const c=origColl(name);const od=c.doc;c.doc=id=>{const r=od(id);r.__col=name;return r;};return c;}
function makeDom(seed){return new JSDOM(html,{url:'https://halshuhib.github.io/netguard-pro/?v=208',runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){
 if(seed){try{Object.keys(seed).forEach(k=>w.localStorage.setItem(k,seed[k]));}catch(e){}}
 w.structuredClone=w.structuredClone||(x=>JSON.parse(JSON.stringify(x)));
 w.Chart=function(){return{destroy(){},update(){},resize(){}}};w.Chart.defaults={font:{}};w.lucide={createIcons(){}};
 w.DOMPurify={sanitize:x=>x};
 w.HTMLCanvasElement.prototype.getContext=()=>({measureText:t=>({width:String(t).length*14}),fillRect(){},clearRect(){},beginPath(){},arc(){},fill(){},stroke(){},fillText(){}});
 w.HTMLCanvasElement.prototype.toDataURL=()=>'data:image/jpeg;base64,'+Buffer.from('fake').toString('base64');
 w.firebase={initializeApp(){},auth:()=>({get currentUser(){return user},onAuthStateChanged:fn=>setTimeout(()=>fn(user),0),signOut:async()=>{}}),
  firestore:Object.assign(()=>({collection:coll2,batch}),{FieldValue:{serverTimestamp:()=>Date.now(),delete:()=>DEL,arrayUnion:x=>x},
   Timestamp:{fromMillis:x=>({seconds:x/1000,toMillis:()=>x})},GeoPoint:function(lat,lng){this.latitude=lat;this.longitude=lng;}})};
 w.fetch=async()=>({ok:true,status:200,text:async()=>"APP_VERSION='2.0.8'"});
 w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=function(){};
 w.print=()=>{};w.__blobs=[];w.URL.createObjectURL=b=>{w.__blobs.push(b);return 'blob:test'+w.__blobs.length;};
 w.URL.revokeObjectURL=()=>{};w.open=()=>({});w.confirm=()=>true;
 try{Object.defineProperty(w,'crypto',{value:require('crypto').webcrypto,configurable:true});}catch(e){}
}});}
const dom=makeDom(null);
const w=dom.window,tick=ms=>new Promise(r=>setTimeout(r,ms||200));
function assert(x,m){if(!x)throw new Error(m)}
(async()=>{
 await tick(2500);const d=w.document;
 assert(w.APP_VERSION==='2.0.8','version '+w.APP_VERSION);
 w.ngConfirmAction=async()=>true;
 w.localStorage.setItem('ngModemVault202','vault');w.localStorage.setItem('ngRooms','[]');
 // معاينة قبل
 d.getElementById('ngResetPreviewBtn').click();
 for(let i=0;i<40&&d.getElementById('ngResetPreview').classList.contains('hidden');i++)await tick(250);
 const prev=d.getElementById('ngResetPreview').textContent;
 assert(prev.includes('مشتركون نشطون 1'),'preview subscribers: '+prev);
 assert(prev.includes('أجهزة 2')&&prev.includes('مودمات 1'),'preview devices/modems: '+prev);
 assert(prev.includes('موظفون 1'),'preview team: '+prev);
 // نسخة مشفرة ثم تصفير
 d.getElementById('ngBackupPass').value='test-pass-123';
 d.getElementById('ngExportBackupBtn').click();
 for(let i=0;i<40&&!w.__blobs.length;i++)await tick(250);
 assert(w.__blobs.length>=1,'backup downloaded');
 d.getElementById('ngBackupSavedChk').checked=true;
 d.getElementById('ngBackupSavedChk').dispatchEvent(new w.Event('change'));
 const type=d.getElementById('ngResetType');type.value='تصفير';
 type.dispatchEvent(new w.Event('input',{bubbles:true}));
 const btn=d.getElementById('ngSafeResetBtn');
 assert(!btn.disabled,'reset enabled');
 btn.click();
 for(let i=0;i<60&&!d.getElementById('toastMsg').textContent.includes('تم التصفير الشامل');i++)await tick(250);
 const toast=d.getElementById('toastMsg').textContent;
 assert(toast.includes('تم التصفير الشامل'),'reset done: '+toast);
 assert(toast.includes('مشتركون نشطون 0')&&toast.includes('أكواد خصم نشطة 0')&&toast.includes('أجهزة 0')&&toast.includes('مودمات 0'),'after zeros: '+toast);
 const t=store.tenants.get('test1');
 assert(t.accountArchived&&t.subscriptionArchived&&t.state==='{}'&&t.archivedState,'tenant archived with archivedState');
 assert(!('giftSubscription' in t),'gift removed');
 assert(store.platform.get('coupons').items.every(c=>c.archived),'coupons archived');
 assert(store.platform.get('banners').items.every(b=>b.archived&&!b.active),'banners archived');
 assert(store.platform.get('taxSettings').enabled===false&&store.platform.get('taxSettings').vatNumber==='','tax off');
 assert(store.platform.get('paymentSettings').iban==='SA00','payment settings kept');
 assert(store.teamMembers.get('acc@example.com').archived,'team archived');
 assert(store.referrals.get('test1').status==='archived','referral archived');
 assert(store.referralCodes.get('REF-AAAAA-BBBBB').archived,'referral code archived');
 assert(store.assistantLinks.get('L1').status==='archived','assistant link archived');
 assert(store.payments.get('p1').status==='archived','payment archived');
 assert(store.supportTickets.get('t1').status==='archived','ticket archived');
 const own=JSON.parse(store.tenants.get('owner1').state);
 assert(own.devices.length===0&&own.modems.length===0&&own.promoCodes.length===0&&own.subscribers.length===0,'owner state fresh');
 assert(!w.localStorage.getItem('ngModemVault202')&&!w.localStorage.getItem('ngRooms'),'local wiped');
 const local=JSON.parse(w.localStorage.getItem('netguard_pro_state_v1')||'{}');
 assert((local.devices||[]).length===0&&(local.modems||[]).length===0,'local state fresh');
 const afterPrev=d.getElementById('ngResetPreview').textContent;
 assert(afterPrev.includes('بعد التصفير')&&afterPrev.includes('مشتركون نشطون 0'),'after preview: '+afterPrev);

 // إعادة تحميل التجريبي المؤرشف بذاكرة جهاز قديمة: لا أجهزة ولا رفع فوق السحابة
 const oldLocal=JSON.stringify({devices:[{id:'d1',name:'جوال قديم'},{id:'d2',name:'تلفاز قديم'},{id:'d3',name:'آيفون قديم'}],
  modems:[{id:'m1',label:'mobily.sh'}],promoCodes:[{code:'HUSSIN',discountPct:15,active:true}],
  invoices:[{id:'INV-1',amount:29}],subscribers:[{email:'x@y.z'}]});
 user={uid:'test1',email:'test@example.com',getIdToken:async()=>'t'};
 const dom2=makeDom({netguard_pro_state_v1:oldLocal,ngStateOwnerUid:'test1'});
 await tick(3000);
 const ls2=JSON.parse(dom2.window.localStorage.getItem('netguard_pro_state_v1')||'{}');
 assert((ls2.devices||[]).length===0&&(ls2.modems||[]).length===0&&(ls2.promoCodes||[]).length===0,'archived reload local fresh: '+JSON.stringify(ls2.devices));
 assert(store.tenants.get('test1').state==='{}','archived cloud not overwritten: '+store.tenants.get('test1').state);
 assert(!dom2.window.document.body.textContent.includes('جوال قديم'),'archived devices not rendered');
 dom2.window.close();
 // إعادة تحميل المالك بذاكرة قديمة: السحابة المصفرة تنتصر والأكواد مؤرشفة مخفية
 user={uid:'owner1',email:'halshuhiyb@gmail.com',getIdToken:async()=>'t'};
 const dom3=makeDom({netguard_pro_state_v1:oldLocal,ngStateOwnerUid:'owner1'});
 await tick(3500);
 const ls3=JSON.parse(dom3.window.localStorage.getItem('netguard_pro_state_v1')||'{}');
 assert((ls3.devices||[]).length===0&&(ls3.modems||[]).length===0,'owner reload devices zero');
 assert(store.platform.get('coupons').items.every(c=>c.archived),'coupons stay archived after reload');
 const adminList=dom3.window.document.getElementById('couponsAdminList');
 assert(!adminList||!adminList.textContent.includes('HUSSIN — خصم'),'archived coupon hidden in admin list: '+(adminList&&adminList.textContent));
 const ownAfter=JSON.parse(store.tenants.get('owner1').state);
 assert(ownAfter.devices.length===0&&ownAfter.promoCodes.length===0,'owner cloud still fresh after reload');
 dom3.window.close();
 console.log('v208 click test OK reset-fallback+archived-reload+owner-reload');
 process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
