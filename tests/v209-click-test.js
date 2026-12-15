const fs=require('fs');const {JSDOM}=require('/tmp/ngtest/node_modules/jsdom');
const html=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/index.html','utf8');
let user={uid:'owner1',email:'halshuhiyb@gmail.com',getIdToken:async()=>'t'};
const now=Date.now();
const store={
 tenants:new Map([
  ['owner1',{email:'halshuhiyb@gmail.com',state:JSON.stringify({userProfile:{fullName:'المالك',email:'halshuhiyb@gmail.com'}})}],
  ['test1',{email:'archived@example.com',fullName:'مشترك تجريبي مؤرشف',mobile:'0500000000',subscriptionArchived:true,accountArchived:true,createdAt:now,state:'{}'}],
  ['act1',{email:'active@example.com',fullName:'مشترك نشط',mobile:'0500000002',createdAt:now,state:JSON.stringify({userProfile:{fullName:'مشترك نشط',email:'active@example.com',mobile:'0500000002'}})}]]),
 payments:new Map([
  ['p1',{uid:'test1',email:'archived@example.com',status:'approved',amount:29,invoiceId:'INV-A',tier:'basic',createdAt:now,expiresAt:new Date(now+86400000*20).toISOString()}],
  ['p2',{uid:'test1',email:'archived@example.com',status:'pending',amount:59,invoiceId:'INV-B',tier:'silver',createdAt:now}],
  ['p3',{uid:'act1',email:'active@example.com',status:'approved',amount:59,invoiceId:'INV-C',tier:'silver',createdAt:now,expiresAt:new Date(now+86400000*20).toISOString()}]]),
 refundRequests:new Map(),feedback:new Map(),financeAudit:new Map(),supportTickets:new Map(),
 financeApprovals:new Map(),notifications:new Map(),messages:new Map(),assistantLinks:new Map(),
 referralCodes:new Map(),referrals:new Map(),teamMembers:new Map(),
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
const dom=new JSDOM(html,{url:'https://halshuhib.github.io/netguard-pro/?v=209',runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){
 w.structuredClone=w.structuredClone||(x=>JSON.parse(JSON.stringify(x)));
 w.Chart=function(){return{destroy(){},update(){},resize(){}}};w.Chart.defaults={font:{}};w.lucide={createIcons(){}};
 w.DOMPurify={sanitize:x=>x};
 w.HTMLCanvasElement.prototype.getContext=()=>({measureText:t=>({width:String(t).length*14}),fillRect(){},clearRect(){},beginPath(){},arc(){},fill(){},stroke(){},fillText(){}});
 w.HTMLCanvasElement.prototype.toDataURL=()=>'data:image/jpeg;base64,'+Buffer.from('fake').toString('base64');
 w.firebase={initializeApp(){},apps:[],auth:()=>({get currentUser(){return user},onAuthStateChanged:fn=>setTimeout(()=>fn(user),0),signOut:async()=>{}}),
  firestore:Object.assign(()=>({collection:coll,batch}),{FieldValue:{serverTimestamp:()=>Date.now(),delete:()=>DEL,arrayUnion:x=>x},
   Timestamp:{fromMillis:x=>({seconds:x/1000,toMillis:()=>x})},GeoPoint:function(lat,lng){this.latitude=lat;this.longitude=lng;}})};
 w.fetch=async()=>({ok:true,status:200,text:async()=>"APP_VERSION='2.0.9'"});
 w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=function(){};
 w.print=()=>{};w.URL.createObjectURL=()=>'blob:test';w.URL.revokeObjectURL=()=>{};w.open=()=>({});w.confirm=()=>true;
 try{Object.defineProperty(w,'crypto',{value:require('crypto').webcrypto,configurable:true});}catch(e){}
}});
const w=dom.window,tick=ms=>new Promise(r=>setTimeout(r,ms||200));
function assert(x,m){if(!x)throw new Error(m)}
(async()=>{
 await tick(4500);const d=w.document;
 assert(w.APP_VERSION==='2.0.9','version '+w.APP_VERSION);
 // مركز التواصل: النشط فقط
 const cc=d.getElementById('ccList');
 assert(cc,'contact center exists');
 assert(cc.textContent.includes('مشترك نشط'),'active in contact: '+cc.textContent);
 assert(!cc.textContent.includes('مؤرشف')&&!cc.textContent.includes('archived@example.com'),'archived excluded from contact: '+cc.textContent);
 // لوحة التشغيل
 const ops=d.getElementById('ngOpsPanel');
 assert(ops,'ops panel exists');
 const opsText=ops.textContent.replace(/\s+/g,' ');
 assert(/المشتركون\s*1/.test(opsText)||opsText.includes('1المشتركون'),'ops subscribers=1: '+opsText);
 assert(!opsText.includes('88')&&!opsText.includes('٨٨'),'ops revenue excludes archived 29: '+opsText);
 // التقارير الشهرية: جدد الشهر الحالي 1 وإيرادات 59 لا 88
 const rep=d.getElementById('ngReports');
 assert(rep,'reports exists');
 const repText=rep.textContent.replace(/\s+/g,' ');
 assert(!repText.includes('88')&&!repText.includes('٨٨'),'reports revenue excludes archived: '+repText);
 assert(repText.includes('59')||repText.includes('٥٩'),'reports revenue active 59: '+repText);
 // المراقبة وطلبات الترقية
 if(w.ngReloadSubscriptions)w.ngReloadSubscriptions();
 await tick(1500);
 const kpis=d.getElementById('reqKpis').textContent.replace(/\s+/g,' ');
 assert(kpis.includes('إجمالي المشتركين')&&!kpis.includes('88')&&!kpis.includes('٨٨'),'monitoring kpis: '+kpis);
 const pendTitle=d.getElementById('reqPendingTitle').textContent;
 assert(pendTitle.includes('(0)'),'pending title zero: '+pendTitle);
 const apprTitle=d.getElementById('reqApprovedTitle').textContent;
 assert(apprTitle.includes('(1)'),'approved title one: '+apprTitle);
 assert(!d.getElementById('reqApprovedList').textContent.includes('archived@example.com'),'archived payment excluded from approved list');
 // صندوق الطلبات المعلقة والشارة
 if(w.ngRenderPendingPayments)await w.ngRenderPendingPayments();
 await tick(800);
 const pendBox=d.getElementById('pendingPaymentsList');
 assert(pendBox&&pendBox.textContent.includes('لا طلبات معلقة'),'pending box empty: '+(pendBox&&pendBox.textContent));
 const badges=[...d.querySelectorAll('.pending-badge')].map(b=>b.textContent).join('');
 assert(!badges.includes('1'),'pending badge zero: '+badges);
 // ملخص إدارة الاشتراكات
 const sum=d.getElementById('subsSummary');
 assert(sum&&sum.textContent.includes('العملاء النشطون: 1'),'subs summary active=1: '+(sum&&sum.textContent));
 assert(sum.textContent.includes('طلبات ترقية معلقة بانتظار اعتمادك: 0'),'subs summary pending=0: '+sum.textContent);
 console.log('v209 click test OK archived-excluded contact+ops+reports+monitoring+pending');
 process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
