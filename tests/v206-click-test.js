const fs=require('fs');const {JSDOM}=require('/tmp/ngtest/node_modules/jsdom');
const html=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/index.html','utf8');
let tokenRefresh=0;
const user={uid:'owner1',email:'halshuhiyb@gmail.com',getIdToken:async()=>{tokenRefresh++;return 't';}};
let tenantsCalls=0;
const circ={name:'x'};circ.self=circ;
const docsByCol={
 tenants:[{id:'owner1',data:()=>({email:'halshuhiyb@gmail.com',plan:'gold',createdAt:{seconds:1,toMillis:()=>1000},loc:{latitude:26.4,longitude:50.1},ref:{path:'tenants/owner1',firestore:{}},circ})}],
 payments:[{id:'p1',data:()=>({amount:29,status:'approved'})}],
 refundRequests:[],feedback:[{id:'f1',data:()=>({status:'new',text:'hi'})}],
 financeAudit:[],supportTickets:[],financeApprovals:[],notifications:[],messages:[]};
const snap=docs=>({docs,forEach(fn){docs.forEach(fn);}});
function coll(name){return{
 doc:()=>({get:async()=>({exists:true,data:()=>({ok:true})}),set:async()=>{},update:async()=>{}}),
 where:()=>({get:async()=>snap([])}),orderBy:()=>({limit:()=>({get:async()=>snap([])})}),
 limit:()=>({get:async()=>snap([])}),add:async d=>d,
 get:async()=>{
   if(name==='tenants'){tenantsCalls++;
     if(!tokenRefresh){const e=new Error('denied');e.code='permission-denied';throw e;}}
   return snap(docsByCol[name]||[]);}};}
const dom=new JSDOM(html,{url:'https://halshuhib.github.io/netguard-pro/?v=206',runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){
 w.structuredClone=w.structuredClone||(x=>JSON.parse(JSON.stringify(x)));
 w.Chart=function(){return{destroy(){},update(){},resize(){}}};w.Chart.defaults={font:{}};w.lucide={createIcons(){}};
 w.DOMPurify={sanitize:x=>x};
 w.HTMLCanvasElement.prototype.getContext=()=>({measureText:t=>({width:String(t).length*14}),fillRect(){},clearRect(){},beginPath(){},arc(){},fill(){},stroke(){},fillText(){}});
 w.HTMLCanvasElement.prototype.toDataURL=()=>'data:image/jpeg;base64,'+Buffer.from('fake').toString('base64');
 w.firebase={initializeApp(){},auth:()=>({get currentUser(){return user},onAuthStateChanged:fn=>setTimeout(()=>fn(user),0),signOut:async()=>{}}),
  firestore:Object.assign(()=>({collection:coll}),{FieldValue:{serverTimestamp:()=>Date.now(),delete:()=>null},Timestamp:{fromMillis:x=>({seconds:x/1000,toMillis:()=>x})},GeoPoint:function(lat,lng){this.latitude=lat;this.longitude=lng;}})};
 w.fetch=async()=>({ok:true,status:200,text:async()=>"APP_VERSION='2.0.6'"});
 w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=function(){};
 w.print=()=>{};w.__blobs=[];w.URL.createObjectURL=b=>{w.__blobs.push(b);return 'blob:test'+w.__blobs.length;};
 w.URL.revokeObjectURL=()=>{};w.open=()=>({});w.confirm=()=>true;
 try{Object.defineProperty(w,'crypto',{value:require('crypto').webcrypto,configurable:true});}catch(e){}
}});
const w=dom.window,tick=ms=>new Promise(r=>setTimeout(r,ms||200));
function assert(x,m){if(!x)throw new Error(m)}
(async()=>{
 await tick(2200);const d=w.document;
 assert(w.APP_VERSION==='2.0.6','version '+w.APP_VERSION);
 const pass=d.getElementById('ngBackupPass');assert(pass,'backup pass field');
 pass.value='test-pass-123';
 d.getElementById('ngExportBackupBtn').click();
 for(let i=0;i<40&&!w.__blobs.length;i++)await tick(250);
 const toast=d.getElementById('toastMsg').textContent;
 assert(w.__blobs.length>=1,'export produced download, popup: '+toast);
 assert(tenantsCalls>=2,'auto-fix retry happened, tenantsCalls='+tenantsCalls);
 assert(tokenRefresh>=1,'token refreshed by auto-fix');
 assert(w.__blobs.length>=1,'backup blob downloaded');
 const blob=w.__blobs[w.__blobs.length-1];
 const text=await blob.text();
 const env=JSON.parse(text);
 assert(env.format==='hisn-alshabaka-backup-encrypted','envelope format');
 assert(env.counts.tenants===1&&env.counts.payments===1,'counts '+JSON.stringify(env.counts));
 assert(!text.includes('test-pass-123'),'password not in file');
 // restore preview with same file + password
 const file=new w.File([text],'hisn-backup-test.json',{type:'application/json'});
 const input=d.getElementById('ngRestoreFile');
 Object.defineProperty(input,'files',{value:[file],configurable:true});
 d.getElementById('ngRestorePass').value='test-pass-123';
 d.getElementById('ngRestorePreviewBtn').click();
 for(let i=0;i<40&&d.getElementById('ngRestorePreview').classList.contains('hidden');i++)await tick(250);
 const prev=d.getElementById('ngRestorePreview');
 assert(!prev.classList.contains('hidden'),'preview visible');
 assert(prev.textContent.includes('معاينة النسخة')&&prev.textContent.includes('مشتركون'),'preview counts: '+prev.textContent.slice(0,200));
 // wrong password gives precise reason
 d.getElementById('ngRestorePass').value='wrong-pass-999';
 d.getElementById('ngRestorePreviewBtn').click();
 for(let i=0;i<40&&!d.getElementById('toastMsg').textContent.includes('كلمة تشفير');i++)await tick(250);
 const toast2=d.getElementById('toastMsg').textContent;
 assert(toast2.includes('كلمة تشفير'),'precise wrong-pass reason: '+toast2);
 console.log('v206 click test OK export+autofix+decrypt+preview, tenantsCalls',tenantsCalls,'blobBytes',blob.size);
 process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
