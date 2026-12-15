const fs=require('fs');const {JSDOM}=require('/tmp/ngtest/node_modules/jsdom');
const html=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/index.html','utf8');
let user=null; const writes=[];
const dom=new JSDOM(html,{url:'https://halshuhib.github.io/netguard-pro/?v=199',runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){
  w.structuredClone=w.structuredClone||(x=>JSON.parse(JSON.stringify(x)));
  w.Chart=function(){return{destroy(){},update(){},resize(){}}};w.Chart.defaults={font:{}};w.lucide={createIcons(){}};
  w.DOMPurify={sanitize:x=>x};
  w.HTMLCanvasElement.prototype.getContext=()=>({measureText:t=>({width:String(t).length*14}),fillRect(){},clearRect(){},beginPath(){},arc(){},fill(){},stroke(){},fillText(){}});w.HTMLCanvasElement.prototype.toDataURL=()=>'data:image/jpeg;base64,'+Buffer.from('fakejpegdata').toString('base64');
  const docRef=name=>({get:async()=>({exists:name==='taxSettings'&&writes.length>0,data:()=>writes.filter(x=>'enabled' in x).slice(-1)[0]||{}}),
    set:async d=>{writes.push(d);},update:async()=>{}});
  const coll=()=>({doc:docRef,where:()=>({get:async()=>({docs:[],forEach(){}})}),
    orderBy:()=>({limit:()=>({get:async()=>({docs:[]})})}),get:async()=>({docs:[],forEach(){}}),add:async d=>d});
  w.firebase={initializeApp(){},auth:()=>({get currentUser(){return user},onAuthStateChanged:fn=>setTimeout(()=>fn(user),0),signOut:async()=>{}}),
    firestore:Object.assign(()=>({collection:coll}),{FieldValue:{serverTimestamp:()=>Date.now(),delete:()=>null},Timestamp:{fromMillis:x=>x}})};
  w.fetch=async()=>({ok:true,status:200,text:async()=>"APP_VERSION='1.9.9'"});
  w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.print=()=>{};
  w.URL.createObjectURL=()=>'blob:test';w.URL.revokeObjectURL=()=>{};
  w.open=()=>({}); w.confirm=()=>true;
}});
const w=dom.window,tick=ms=>new Promise(r=>setTimeout(r,ms||180));
function assert(x,m){if(!x)throw new Error(m)}
(async()=>{
  await tick(1700);
  const d=w.document;
  assert(w.APP_VERSION==='1.9.9','version');
  assert(!d.body.textContent.includes('حسين الشهيب'),'owner name removed');
  assert(d.getElementById('ng-theme-fix-198'),'theme fix css');
  // tax card exists, default off
  const toggle=d.getElementById('zatcaMasterToggle');
  assert(toggle&&!toggle.checked,'tax default off');
  assert(d.getElementById('zatcaVatRate').value==='15','vat rate 15');
  // enabling without vat number is rejected with popup and reverted
  user={uid:'owner1',email:'halshuhiyb@gmail.com'};
  toggle.checked=true;d.getElementById('zatcaSaveBtn').click();await tick(300);
  assert(!toggle.checked,'tax without vat number reverted');
  assert(writes.filter(x=>'enabled' in x).length===0,'no tax write on invalid');
  // valid vat number enables and writes platform/taxSettings
  d.getElementById('zatcaVatNumber').value='300000000000003';
  d.getElementById('zatcaSellerName').value='حِصن الشبكة';
  toggle.checked=true;
  d.getElementById('zatcaSaveBtn').click();await tick(400);
  const tw=writes.filter(x=>'enabled' in x);assert(tw.length===1&&tw[0].enabled===true&&tw[0].vatRate===15,'tax enabled write');
  // disable again
  toggle.checked=false;d.getElementById('zatcaSaveBtn').click();await tick(400);
  const tw2=writes.filter(x=>'enabled' in x);assert(tw2.length===2&&tw2[1].enabled===false,'tax disabled write');
  // documents tab: 7 docs, preview + download buttons
  assert(d.getElementById('documentsNavBtn'),'docs nav');
  assert(d.getElementById('tab-documents'),'docs tab');
  const dl=[...d.querySelectorAll('[data-doc-download]')];
  assert(dl.length>=10,'ten docs '+dl.length);
  assert(d.getElementById('ngDocPreview').textContent.includes('وثيقة نظام'),'doc preview');
  let downloaded=null;const origCreate=d.createElement.bind(d);
  d.getElementById('documentsNavBtn').click();await tick(200);
  assert(!d.getElementById('tab-documents').classList.contains('hidden'),'documents tab activates on click');
  const blob=w.ngOwnerDocs.makePdfBlob(w.ngOwnerDocs.docs.filter(x=>x.id==='handover')[0]);
  assert(blob.type==='application/pdf'&&blob.size>500,'real pdf blob '+blob.size);
  const head=Buffer.from(await blob.arrayBuffer()).slice(0,5).toString();
  assert(head==='%PDF-','pdf header '+head);
  dl[4].click();await tick(200);
  const docHtml=w.ngOwnerDocs.docHtml(w.ngOwnerDocs.docs[4]);
  assert(docHtml.includes('هيئة الزكاة والضريبة والجمارك')&&docHtml.includes('window.print'),'tax doc pdf html');
  // employees guide present in code (panel renders for owner)
  assert(html.includes('دليل استلام المبرمج')&&html.includes('ng-contrast-199'),'handover+contrast');
  assert(html.includes('مساعد إداري')&&html.includes('كيف تضيف موظفاً'),'employee guide');
  assert(html.includes('تجهيز تجربتك هذا الأسبوع'),'trial checklist');
  assert(!d.body.textContent.includes('[object Object]'),'no object');
  console.log('v1.9.9 click test OK');
})().catch(e=>{console.error(e);process.exit(1)});
