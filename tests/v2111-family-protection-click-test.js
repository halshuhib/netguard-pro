// v2.1.11 حماية الأسرة: حساب واحد لكل شبكة ببصمة MAC المودم، منع ربط
// شبكة مالك آخر مع طلب ربط واعتماد/رفض بتحذير، أبناء بلا أي صلاحية
// ووضع ابن مقفل، وأجهزة MAC جديدة pending باعتماد المالك.
// محاكاة حسابات متعددة (أب/غريب/ابن) على مخزن Firestore واحد مشترك،
// بضغط فعلي على الأزرار وبطاقات التأكيد.
const fs=require('fs');const {JSDOM,VirtualConsole}=require('/tmp/ngtest/node_modules/jsdom');
const html=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/index.html','utf8');
const rules=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/firestore.rules','utf8');
const bat=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/assistant/hisn-assistant.bat','utf8');
const known={id:'dev_known',name:'KnownPhone',personName:'',ip:'192.168.1.50',mac:'11:22:33:44:55:66',
 group:'family',status:'online',source:'assistant',approvalStatus:'approved',trusted:true,
 firstSeenAt:'2026-12-15T10:00:00Z',lastSeenAt:'2026-12-15T10:00:00Z',scanCount:3,usedGb:null,limitMbps:null};
const store={tenants:new Map([['parentA',{email:'a@family.test',
   state:JSON.stringify({devices:[known],modems:[],familyChildren:[]})}]]),
 payments:new Map(),refundRequests:new Map(),feedback:new Map(),financeAudit:new Map(),
 supportTickets:new Map(),financeApprovals:new Map(),notifications:new Map(),messages:new Map(),
 assistantLinks:new Map(),referralCodes:new Map(),referrals:new Map(),teamMembers:new Map(),
 routerRequests:new Map(),networkRegistry:new Map(),networkLinkRequests:new Map(),familyMembers:new Map(),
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
function coll(name){if(!store[name])store[name]=new Map();
 const q={where:(f,op,v)=>{const r={get:async()=>docsOf(name,d=>d[f]===v),limit:()=>r,where:()=>r};return r;},
  orderBy:()=>({limit:()=>({get:async()=>docsOf(name)})}),limit:()=>({get:async()=>docsOf(name)}),
  get:async()=>docsOf(name),add:async d=>{const id='req'+Math.random().toString(36).slice(2,9);store[name].set(id,d);return{id};},
  doc:id=>({id,__col:name,get:async()=>({exists:store[name].has(id),data:()=>store[name].get(id)}),
   set:async(data,opt)=>applySet(name,id,data,opt&&opt.merge),
   create:async data=>{if(store[name].has(id))throw{code:'already-exists'};applySet(name,id,data,false);},
   update:async data=>applySet(name,id,data,true),
   onSnapshot:(fn,err)=>{listeners.push({col:name,id,fn});return()=>{};}})};return q;}
function batch(){const ops=[];return{set:(ref,data,opt)=>ops.push(()=>applySet(ref.__col,ref.id,data,opt&&opt.merge)),
 update:(ref,data)=>ops.push(()=>applySet(ref.__col,ref.id,data,true)),commit:async()=>{ops.forEach(o=>o());}};}
const tick=ms=>new Promise(r=>setTimeout(r,ms||200));
function assert(x,m){if(!x)throw new Error(m)}
function makeDom(user){
 const vc=new VirtualConsole();vc.on('jsdomError',e=>console.log('JSDOMERR',user.uid,e.detail&&e.detail.message||e.message));
 const dom=new JSDOM(html,{url:'https://halshuhib.github.io/netguard-pro/?v=2111',runScripts:'dangerously',
  pretendToBeVisual:true,virtualConsole:vc,beforeParse(w){
  w.addEventListener('unhandledrejection',e=>console.log('UNHANDLED',user.uid,e.reason&&e.reason.message||e.reason));
  w.structuredClone=w.structuredClone||(x=>JSON.parse(JSON.stringify(x)));
  w.Chart=function(){return{destroy(){},update(){},resize(){}}};w.Chart.defaults={font:{}};
  w.lucide={createIcons(){}};w.DOMPurify={sanitize:x=>x};
  w.HTMLCanvasElement.prototype.getContext=()=>({measureText:t=>({width:String(t).length*14}),fillRect(){},clearRect(){},beginPath(){},arc(){},fill(){},stroke(){},fillText(){}});
  w.HTMLCanvasElement.prototype.toDataURL=()=>'data:image/jpeg;base64,'+Buffer.from('fake').toString('base64');
  w.firebase={initializeApp(){},apps:[],
   auth:()=>({get currentUser(){return user},onAuthStateChanged:fn=>setTimeout(()=>fn(user),300),signOut:async()=>{}}),
   firestore:Object.assign(()=>({collection:coll,batch}),
    {FieldValue:{serverTimestamp:()=>Date.now(),delete:()=>DEL,arrayUnion:x=>x},
     Timestamp:{fromMillis:x=>({seconds:x/1000,toMillis:()=>x,toDate:()=>new Date(x)}),
                fromDate:d=>({seconds:d.getTime()/1000,toMillis:()=>d.getTime(),toDate:()=>d})},
     GeoPoint:function(lat,lng){this.latitude=lat;this.longitude=lng;}})};
  w.fetch=async()=>({ok:true,status:200,text:async()=>"APP_VERSION='2.1.11'"});
  w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=function(){};
  w.print=()=>{};w.URL.createObjectURL=()=>'blob:test';w.URL.revokeObjectURL=()=>{};
  w.open=()=>({});w.confirm=()=>true;
  try{Object.defineProperty(w,'crypto',{value:require('crypto').webcrypto,configurable:true});}catch(e){}
 }});
 return dom;
}
async function confirmClick(w,labelPart){
 await tick(350);const d=w.document;
 const ov=d.getElementById('ngConfirmOverlay');
 assert(ov&&!ov.classList.contains('hidden'),'confirm overlay visible');
 const msg=d.getElementById('ngConfirmMsg').textContent;
 if(labelPart)assert(msg.includes(labelPart),'confirm msg mentions '+labelPart+': '+msg);
 d.getElementById('ngConfirmOkBtn').click();await tick(600);
 return msg;
}
function toastText(w){return w.document.getElementById('toastMsg').textContent;}
const scan1={format:'hisn-assistant',ssid:'HomeNet',gatewayIp:'192.168.1.1',gatewayMac:'aa-bb-cc-dd-ee-ff',
 scannedAt:'2026-12-16T10:00:00Z',devices:[
  {ip:'192.168.1.1',mac:'AA:BB:CC:DD:EE:FF',name:'Modem',role:'gateway'},
  {ip:'192.168.1.50',mac:'11:22:33:44:55:66',name:'KnownPhone',role:''},
  {ip:'192.168.1.60',mac:'22:33:44:55:66:77',name:'NewTablet',role:''}]};

(async()=>{
 // ---------- الأب: حجز شبكة + جهاز جديد pending + معروف يبقى approved ----------
 let dom=makeDom({uid:'parentA',email:'a@family.test',getIdToken:async()=>'t'});
 let w=dom.window;await tick(4200);let d=w.document;
 assert(w.APP_VERSION==='2.1.18','version '+w.APP_VERSION);
 const F=w.ngFamily2111;assert(F,'ngFamily2111 exported');
 assert(await F.sha256Hex('abc')==='ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad','sha256 vector');
 assert(F.normMac('aa-bb-cc-dd-ee-ff')==='AA:BB:CC:DD:EE:FF','normMac dashes');
 assert(F.normMac('aabb.ccdd.eeff')==='AA:BB:CC:DD:EE:FF','normMac dots');
 assert(F.normMac('XYZ')===''&&F.normMac('FF:FF:FF:FF:FF:FF')==='','normMac invalid');
 const r1=await w.ngMergeScan(JSON.parse(JSON.stringify(scan1)));await tick(400);
 assert(r1.added===2&&r1.pending===1,'scan added/pending '+JSON.stringify(r1));
 const reg=[...store.networkRegistry.values()];
 assert(reg.length===1&&reg[0].ownerUid==='parentA'&&reg[0].fingerprintSource==='modem-mac'
   &&reg[0].gatewayMac==='AA:BB:CC:DD:EE:FF'&&reg[0].status==='active','registry modem-mac claim '+JSON.stringify(reg));
 const st=w.ngGetState();
 const knownAfter=st.devices.find(x=>x.mac==='11:22:33:44:55:66');
 const newAfter=st.devices.find(x=>x.mac==='22:33:44:55:66:77');
 assert(knownAfter.approvalStatus==='approved','known device stays approved');
 assert(newAfter.approvalStatus==='pending'&&!newAfter.trusted,'new MAC pending untrusted');
 assert(!d.getElementById('ng2111PendingDevCard').classList.contains('hidden'),'pending card visible');
 assert(d.getElementById('ng2111PendingDevCount').textContent==='1','pending counter 1');
 assert(d.getElementById('navDeviceCount').textContent==='2','trusted count excludes pending (gateway+known)');
 assert(d.getElementById('devicesList').textContent.includes('بانتظار الاعتماد'),'pending badge in devices list');
 // اعتماد الجهاز الجديد بضغط + تحذير
 d.querySelector('[data-ng2111-approve-dev]').click();
 await confirmClick(w,'NewTablet');
 assert(newAfter.approvalStatus==='approved'&&newAfter.trusted,'device approved by owner');
 assert(d.getElementById('ng2111PendingDevCard').classList.contains('hidden'),'pending card hidden after approve');
 // جهاز جديد آخر: رفض/أرشفة ثم استعادة ثم اعتماد الكل مع جهاز ثانٍ
 const scan2=JSON.parse(JSON.stringify(scan1));
 scan2.devices=[scan2.devices[0],{ip:'192.168.1.61',mac:'33:44:55:66:77:88',name:'StrangerCam',role:''}];
 const r2=await w.ngMergeScan(scan2);await tick(400);
 assert(r2.pending===1,'second new pending');
 d.querySelector('[data-ng2111-reject-dev]').click();
 await confirmClick(w,'StrangerCam');
 const stranger=st.devices.find(x=>x.mac==='33:44:55:66:77:88');
 assert(stranger.archived&&stranger.approvalStatus==='pending','rejected device archived not deleted');
 assert(!d.getElementById('devicesList').textContent.includes('StrangerCam'),'archived excluded from devices list');
 d.querySelector('[data-ng2111-restore-dev]').click();
 await confirmClick(w,'StrangerCam');
 assert(!stranger.archived&&stranger.approvalStatus==='pending','restored to pending');
 const scan3=JSON.parse(JSON.stringify(scan1));
 scan3.devices=[scan3.devices[0],{ip:'192.168.1.62',mac:'44:55:66:77:88:99',name:'KidsWatch',role:''}];
 await w.ngMergeScan(scan3);await tick(400);
 assert(d.getElementById('ng2111PendingDevCount').textContent==='2','two pending');
 d.querySelector('[data-ng2111-approve-all-dev]').click();
 await confirmClick(w,'2');
 assert(F.pendingDevices().length===0,'approve all works');
 // ---------- ابن ببريد: familyMembers + أرشفة/استعادة ----------
 w.switchTab('parental');await tick(300);
 assert(d.getElementById('tab-parental').textContent.includes('بلا أي صلاحية إطلاقاً'),'explicit no-permission text');
 d.getElementById('ng2111ChildName').value='عبدالعزيز';
 d.getElementById('ng2111ChildEmail').value='Kid@Family.test';
 d.getElementById('ng2111ChildSaveBtn').click();
 await confirmClick(w,'عبدالعزيز');
 const fm=store.familyMembers.get('kid@family.test');
 assert(fm&&fm.ownerUid==='parentA'&&fm.role==='child'&&fm.permissions==='none'&&fm.status==='active',
   'familyMembers child none '+JSON.stringify(fm));
 assert(d.getElementById('ng2111ChildrenBody').textContent.includes('بلا أي صلاحية إدارة'),'child list badge');
 d.querySelector('[data-ng2111-archive-child]').click();
 await confirmClick(w,'عبدالعزيز');
 assert(store.familyMembers.get('kid@family.test').status==='archived','archive child archives familyMembers');
 d.querySelector('[data-ng2111-restore-child]').click();
 await confirmClick(w,'عبدالعزيز');
 assert(store.familyMembers.get('kid@family.test').status==='active','restore child reactivates familyMembers');
 // ---------- مودم يدوي: MAC خاطئ يُرفض، وبصمة بديلة ثم ترقية لـMAC ----------
 w.eval('state.modems=[];renderModems();'); // تجاوز حد الباقة المجانية في إعداد الاختبار فقط
 w.switchTab('modems');await tick(300);
 d.getElementById('openAddModemBtn').click();await tick(300);
 d.getElementById('newModemLabel').value='مودم الاستراحة';
 d.getElementById('newModemSsid').value='AltNet';
 d.getElementById('newModemIp').value='192.168.8.1';
 d.getElementById('newModemMac').value='XYZ';
 d.getElementById('addModemForm').dispatchEvent(new w.Event('submit',{cancelable:true,bubbles:true}));
 await tick(500);
 assert(toastText(w).includes('صيغة MAC'),'invalid MAC toast: '+toastText(w));
 assert(st.modems.length===0,'invalid MAC modem not added');
 d.getElementById('newModemMac').value='';
 d.getElementById('addModemForm').dispatchEvent(new w.Event('submit',{cancelable:true,bubbles:true}));
 await tick(800);
 const altModem=st.modems.find(m=>m.ssid==='AltNet');assert(altModem&&altModem.fingerprintSource==='ssid-gateway','manual modem alt fingerprint modems='+JSON.stringify(st.modems)+' toast='+toastText(w));
 const altReg=[...store.networkRegistry.values()].find(x=>x.ssid==='AltNet');
 assert(altReg&&altReg.fingerprintSource==='ssid-gateway'&&altReg.ownerUid==='parentA','alt registry doc');
 const up=await F.claimNetwork({ssid:'AltNet',gatewayIp:'192.168.8.1',gatewayMac:'AA:BB:CC:DD:EE:00'});
 assert(up.ok&&up.upgraded&&up.source==='modem-mac','upgrade alt to modem-mac '+JSON.stringify(up));
 const altAfter=[...store.networkRegistry.values()].find(x=>x.ssid==='AltNet'&&x.fingerprintSource==='ssid-gateway');
 const macAfter=[...store.networkRegistry.values()].find(x=>x.gatewayMac==='AA:BB:CC:DD:EE:00');
 assert(altAfter.status==='archived'&&macAfter.status==='active'&&macAfter.ownerUid==='parentA','alt archived, mac active');
 await tick(1600);dom.window.close();

 // ---------- غريب يحاول ربط شبكة الأب: منع + طلب، بلا استيراد ----------
 dom=makeDom({uid:'otherB',email:'b@other.test',getIdToken:async()=>'t'});
 w=dom.window;await tick(4200);d=w.document;
 const rb=await w.ngMergeScan(JSON.parse(JSON.stringify(scan1)));
 const blockedToast=toastText(w);await tick(400);
 assert(rb.blocked&&rb.added===0,'other owner blocked '+JSON.stringify(rb));
 assert(w.ngGetState().devices.length===0,'no devices imported for other');
 assert(!w.ngGetState().discoveredNetwork,'network not saved for other');
 assert(blockedToast.includes('مسجلة بحساب مالك آخر'),'blocked popup Arabic: '+blockedToast);
 let reqs=[...store.networkLinkRequests.values()];
 assert(reqs.length===1&&reqs[0].status==='pending'&&reqs[0].ownerUid==='parentA'
   &&reqs[0].requesterUid==='otherB'&&reqs[0].requesterEmail==='b@other.test','link request created');
 await w.ngMergeScan(JSON.parse(JSON.stringify(scan1)));await tick(400);
 assert(store.networkLinkRequests.size===1,'no duplicate pending request');
 await tick(1600);dom.window.close();

 // ---------- الأب يرفض الطلب بتحذير، الملكية تبقى ----------
 dom=makeDom({uid:'parentA',email:'a@family.test',getIdToken:async()=>'t'});
 w=dom.window;await tick(4200);d=w.document;
 assert(!d.getElementById('ng2111LinkReqCard').classList.contains('hidden'),'link req card visible to owner');
 assert(d.getElementById('ng2111LinkReqCount').textContent==='1','link req counter 1');
 assert(d.getElementById('ng2111LinkReqBody').textContent.includes('b@other.test'),'requester email shown');
 d.querySelector('[data-ng2111-reject-req]').click();
 await confirmClick(w,'b@other.test');
 reqs=[...store.networkLinkRequests.values()];
 assert(reqs[0].status==='rejected','request rejected');
 assert([...store.networkRegistry.values()].find(x=>x.ssid==='HomeNet').ownerUid==='parentA','ownership stays after reject');
 await tick(1600);dom.window.close();

 // ---------- الغريب يعيد الطلب، الأب يعتمد فينتقل التسجيل ----------
 dom=makeDom({uid:'otherB',email:'b@other.test',getIdToken:async()=>'t'});
 w=dom.window;await tick(4200);
 await w.ngMergeScan(JSON.parse(JSON.stringify(scan1)));await tick(400);
 assert(store.networkLinkRequests.size===2,'new request after rejection');
 await tick(1600);dom.window.close();
 dom=makeDom({uid:'parentA',email:'a@family.test',getIdToken:async()=>'t'});
 w=dom.window;await tick(4200);d=w.document;
 d.querySelector('[data-ng2111-approve-req]').click();
 await confirmClick(w,'b@other.test');
 const homeReg=[...store.networkRegistry.values()].find(x=>x.ssid==='HomeNet');
 assert(homeReg.ownerUid==='otherB','ownership transferred on approve');
 assert([...store.networkLinkRequests.values()].some(x=>x.status==='approved'),'request approved');
 await tick(1600);dom.window.close();

 // ---------- الابن يدخل ببريده: وضع مقفل بلا أي صلاحية ----------
 dom=makeDom({uid:'child1',email:'kid@family.test',getIdToken:async()=>'t'});
 w=dom.window;await tick(4200);d=w.document;
 assert(w.__ngChildMode===true&&w.ngFamily2111.isChildMode(),'child mode on');
 assert(!d.getElementById('ng2111ChildBanner').classList.contains('hidden'),'child banner visible');
 assert(d.querySelector('.nav-item[data-tab="pricing"]').classList.contains('hidden'),'pricing tab hidden for child');
 assert(d.querySelector('.nav-item[data-tab="parental"]').classList.contains('hidden'),'parental tab hidden for child');
 assert(d.querySelector('.nav-item[data-tab="finance"]').classList.contains('hidden'),'finance tab hidden for child');
 w.switchTab('pricing');
 const guardToast=toastText(w);await tick(400);
 assert(d.getElementById('tab-pricing').classList.contains('hidden'),'switchTab pricing blocked');
 assert(!d.getElementById('tab-dashboard').classList.contains('hidden'),'child stays on dashboard');
 assert(guardToast.includes('صلاحية إدارة له'),'child guard popup: '+guardToast);
 const pausedBefore=!!w.ngGetState().kidsPaused;
 d.getElementById('quickKidsPauseBtn').click();await tick(400);
 assert(!!w.ngGetState().kidsPaused===pausedBefore,'child click cannot pause kids');
 w.saveState();await tick(1600);
 const childTenant=store.tenants.get('child1');
 assert(!childTenant||!childTenant.state,'child saveState writes nothing');
 const rc=await w.ngMergeScan(JSON.parse(JSON.stringify(scan1)));await tick(300);
 assert(rc.blocked&&rc.claim&&rc.claim.reason==='child','child cannot link network');
 w.switchTab('guide');await tick(300);
 assert(!d.getElementById('tab-guide').classList.contains('hidden'),'guide allowed for child');
 dom.window.close();

 // ---------- قواعد ومساعد ----------
 assert(rules.includes('match /networkRegistry/{fingerprint}'),'rules networkRegistry');
 assert(rules.includes("hasOnly(['ownerUid','ssid','gatewayIp','gatewayMac','fingerprintSource','status','createdAt','updatedAt'])"),'rules registry whitelist');
 assert(rules.includes('match /networkLinkRequests/{id}'),'rules link requests');
 assert(rules.includes("hasOnly(['fingerprint','ssid','requesterUid','requesterEmail','ownerUid','status','createdAt','decidedAt'])"),'rules request whitelist');
 assert(rules.includes('match /familyMembers/{email}'),'rules familyMembers');
 assert(rules.includes("request.resource.data.role == 'child'")&&rules.includes("request.resource.data.permissions == 'none'"),'rules child none');
 assert((rules.match(/allow delete: if false;/g)||[]).length>=10,'no delete rules');
 assert(bat.includes('gatewayMac=$gatewayMac'),'assistant sends gatewayMac');
 console.log('PASS v2111 family protection: registry modem-mac + alt upgrade, block+request, reject/approve transfer, child none + locked mode, pending device approve/reject/restore/approve-all');
 process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1);});
