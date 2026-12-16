// v2.1.9: توحيد البوابتين — صحة شبكة ورفيق نقطة اتصال وتوافق راوتر ومناسبات مجدولة وساعة/صلاة.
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
 financeApprovals:new Map(),routerRequests:new Map([['r1',{brand:'Acme',model:'X1',isp:'زين',firmware:'',consent:true,archived:false,source:'visitor-compat'}],['r2',{brand:'Acme',model:'X1',isp:'STC',firmware:'',consent:true,archived:false,source:'visitor-compat'}]]),notifications:new Map(),messages:new Map(),assistantLinks:new Map(),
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
const dom=new JSDOM(html,{url:'https://halshuhib.github.io/netguard-pro/?v=219',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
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
 const U=w.ngUnify219;assert(U,'ngUnify219 exported');
 // صحة: بلا بيانات --، وببيانات حقيقية درجة وتوصيات مرتبة
 assert(U.networkHealth({}).known===false&&U.networkHealth({}).score===null,'health -- before data');
 const h=U.networkHealth({mbps:3,unknownDevices:2,guestsActive:true,guestIsolated:false,childrenWithoutLimits:1,quotaPct:95,devicesKnown:true,guestsKnown:true,childrenKnown:true});
 assert(h.known&&h.score<50&&h.tips.length>=4,'health score+tips '+JSON.stringify(h));
 assert(U.networkHealth({mbps:200,devicesKnown:true}).score===100,'health perfect');
 assert(d.getElementById('ng219HealthBody').textContent.includes('/100'),'health card rendered');
 // توقع نفاد
 const f=U.quotaForecast(500,1000,15,30);assert(f.known&&f.projectedGB===1000&&f.pct===50,'forecast '+JSON.stringify(f));
 assert(U.quotaForecast(0,1000,15,30).known===false,'forecast unknown without measurement');
 // كلمة قوية وقوة
 const pw=U.genStrongPassword(16);assert(pw.length===16,'gen pw len');
 assert(U.passwordStrength(pw).score>=4,'gen pw strong '+pw);
 assert(U.passwordStrength('1234').score<=1,'weak pw');
 d.getElementById('ng219PwGen').click();await tick(200);
 assert(d.getElementById('ng219PwInput').value.length===16,'pw gen fills');
 assert(d.getElementById('ng219PwResult').textContent.includes('القوة'),'pw result shown');
 // رفيق نقطة الاتصال: توليد + QR + حاسبة جلسة
 d.getElementById('ng219HsSsid').value='MyHotspot';
 d.getElementById('ng219HsGen').click();await tick(200);
 assert(d.getElementById('ng219HsPass').value.length===14,'hotspot pw generated');
 assert(d.getElementById('ng219HsMsg').textContent.includes('الباركود جاهز'),'hotspot qr drawn');
 d.getElementById('ng219SesQuota').value='20';
 d.getElementById('ng219SesCalc').click();await tick(100);
 assert(d.getElementById('ng219SesResult').textContent.includes('GB'),'session calc');
 assert(U.sessionCalc({quota:20,persons:3,hours:2,quality:'video'}).gb===4.2,'session math');
 // حاسبة شريحة
 d.getElementById('ng219SimQuota').value='100';
 d.getElementById('ng219SimCalc').click();await tick(100);
 assert(d.getElementById('ng219SimResult').textContent.includes('يوماً'),'sim calc');
 // توافق راوتر: معروف جزئياً + مجهول + إرسال بموافقة فقط
 const c1=U.checkCompatibility('Huawei','H155-381');assert(c1.level!=='unsupported'&&c1.matched,'compat known '+JSON.stringify(c1));
 const c2=U.checkCompatibility('Acme','ZZZ-999');assert(c2.level==='unsupported','compat unknown');
 d.getElementById('ng219CpBrand').value='Acme';d.getElementById('ng219CpModel').value='ZZZ-999';
 d.getElementById('ng219CpIsp').value='زين';
 d.getElementById('ng219CpCheck').click();await tick(200);
 assert(d.getElementById('ng219CpResult').textContent.includes('غير مدعوم بعد'),'compat result shown');
 // بلا موافقة لا إرسال
 const before=store.routerRequests.size;
 d.getElementById('ng219RrSubmit').click();await tick(300);
 assert(store.routerRequests.size===before,'no send without consent');
 assert(d.getElementById('ng219RrResult').textContent.includes('إقرارك'),'consent message');
 // بموافقة يُرسل تقني فقط
 d.getElementById('ng219RrConsent').checked=true;
 d.getElementById('ng219RrSubmit').click();await tick(400);
 const confBtn=[...d.querySelectorAll('button')].find(b=>b.textContent.includes('نعم، أرسل بإقراري'));
 assert(confBtn,'confirm dialog shown');confBtn.click();await tick(600);
 assert(store.routerRequests.size===before+1,'sent with consent');
 const sent=[...store.routerRequests.values()].pop();
 assert(sent.brand==='Acme'&&sent.model==='ZZZ-999'&&sent.isp==='زين'&&sent.consent===true&&sent.archived===false,'sent fields');
 assert(!('email' in sent)&&!('name' in sent)&&!('password' in sent),'technical only');
 assert(d.getElementById('ng219RrResult').textContent.includes('سُجّل'),'sent message');
 // عرض مالك مجمّع بالأكثر تكراراً
 d.getElementById('ng219OwnerRoutersBtn').click();await tick(600);
 const ownerTxt=d.getElementById('ng219OwnerRouters').textContent;
 assert(ownerTxt.includes('Acme X1')&&ownerTxt.includes('2 مرة'),'owner aggregate '+ownerTxt);
 // ساعة وصلاة ومناسبات مجدولة
 assert(d.getElementById('ng219Clock').textContent.includes('🕐'),'visitor clock');
 assert(d.getElementById('ng219Prayer').textContent.includes('🕌'),'visitor prayer');
 assert(d.getElementById('ng219Dates').textContent.length>5,'visitor dates hijri/greg');
 const pt=U.prayerTimes(new Date(2026,11,16),21.4225,39.8262,3);
 assert(pt['المغرب']>pt['العصر']&&Math.abs((pt['العشاء']-pt['المغرب'])-1.5)<0.001,'umm alqura isha +90');
 assert(U.occasionFor(new Date(2026,8,23)).id==='national_day','national day scheduled');
 assert(U.occasionFor(new Date(2026,11,16))===null||U.occasionFor(new Date(2026,11,16)).id,'occasion null or valid');
 // خريطة تغطية فارغة صريحة
 assert(d.getElementById('ng219CovMsg').textContent.includes('لا قياسات'),'coverage empty state');
 // سياسات موحدة + تواصل v2.1.8 لم ينكسر
 const htmlTxt=d.body.innerHTML;
 assert(htmlTxt.includes('+966564982296')&&htmlTxt.includes('halshuhib@gmail.com'),'contact intact');
 // قواعد routerRequests
 assert(rules.includes('match /routerRequests/{id}'),'rules routerRequests');
 assert(rules.includes("hasOnly(['brand','model','isp','firmware','consent','archived','source','createdAt'])"),'rules whitelist');
 assert(rules.includes('allow delete: if false;'),'no delete');
 console.log('V219 UNIFY-PORTALS TEST OK');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
