const fs=require('fs');const {JSDOM}=require('/tmp/ngtest/node_modules/jsdom');
const html=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/index.html','utf8');
const user={uid:'owner1',email:'halshuhiyb@gmail.com'};
const blobs=[];
const payments=[
 {id:'p1',invoiceId:'INV-2026-4210',email:'customer@example.sa',amount:29,status:'approved',tier:'basic',tierName:'الأساسية',cycle:'monthly',createdAt:'2026-12-14T10:00:00Z',reviewedAt:'2026-12-14T11:00:00Z',subscriptionNo:'HS-TEST1-00001'},
 {id:'p2',invoiceId:'INV-2026-1058',email:'customer@example.sa',amount:29,status:'rejected',tier:'basic',tierName:'الأساسية',cycle:'monthly',createdAt:'2026-12-14T09:00:00Z',reviewedAt:'2026-12-14T11:05:00Z',subscriptionNo:'HS-TEST1-00001',note:'مكرر'}];
const dom=new JSDOM(html,{url:'https://halshuhib.github.io/netguard-pro/?v=200',runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){
  w.structuredClone=w.structuredClone||(x=>JSON.parse(JSON.stringify(x)));
  w.Chart=function(){return{destroy(){},update(){},resize(){}}};w.Chart.defaults={font:{}};w.lucide={createIcons(){}};
  w.DOMPurify={sanitize:x=>x};
  w.HTMLCanvasElement.prototype.getContext=()=>({measureText:t=>({width:String(t).length*14}),fillRect(){},clearRect(){},beginPath(){},arc(){},fill(){},stroke(){},fillText(){}});
  w.HTMLCanvasElement.prototype.toDataURL=()=>'data:image/jpeg;base64,'+Buffer.from('fake').toString('base64');
  w.localStorage.setItem('netguard_pro_state_v1',JSON.stringify({financeTransactions:[
    {id:'FIN-1',date:'2026-12-14',type:'subscription',desc:'اعتماد دفع اشتراك الأساسية',method:'تحويل بنكي',amount:29,ref:'INV-2026-4210'},
    {id:'FIN-2',date:'2026-12-15',type:'expense',desc:'مصروفات تشغيلية, خوادم "تجريبية"',method:'محفظة',amount:10.5}]}));
  const snap=docs=>({docs,forEach(fn){docs.forEach(fn);}});
  const taxStore={};
  const coll=name=>({doc:(id)=>({get:async()=>({exists:!!taxStore[id],data:()=>taxStore[id]||{}}),set:async d=>{taxStore[id]=d;},update:async()=>{}}),
    where:()=>({get:async()=>snap([])}),orderBy:()=>({limit:()=>({get:async()=>snap([])})}),
    limit:()=>({get:async()=>snap([])}),
    get:async()=>snap(name==='payments'?payments.map(p=>({id:p.id,data:()=>({...p})})):[]),add:async d=>d});
  w.firebase={initializeApp(){},auth:()=>({get currentUser(){return user},onAuthStateChanged:fn=>setTimeout(()=>fn(user),0),signOut:async()=>{}}),
    firestore:Object.assign(()=>({collection:coll}),{FieldValue:{serverTimestamp:()=>Date.now(),delete:()=>null},Timestamp:{fromMillis:x=>x}})};
  w.fetch=async()=>({ok:true,status:200,text:async()=>"APP_VERSION='2.0.0'"});
  w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.print=()=>{};
  w.URL.createObjectURL=b=>{blobs.push(b);return 'blob:test'+blobs.length;};w.URL.revokeObjectURL=()=>{};
  w.open=()=>({});w.confirm=()=>true;
}});
const w=dom.window,tick=ms=>new Promise(r=>setTimeout(r,ms||200));
function assert(x,m){if(!x)throw new Error(m)}
(async()=>{
  await tick(1800);
  const d=w.document;
  assert(w.APP_VERSION==='2.0.0','version 2.0.0');
  assert(typeof w.ngExportXlsx==='function','xlsx helper');
  assert(d.getElementById('acctCsvBtn').textContent.includes('Excel'),'journal button Excel');
  // journal export by real click
  d.getElementById('acctReloadBtn').click();await tick(400);
  assert(d.getElementById('acctJournalBody').textContent.includes('JE-2026-'),'journal rows loaded');
  d.getElementById('acctCsvBtn').click();await tick(200);
  assert(blobs.length===1,'journal blob');
  const jbuf=Buffer.from(await blobs[0].arrayBuffer());
  assert(jbuf.slice(0,2).toString()==='PK','journal xlsx zip signature');
  fs.writeFileSync('/tmp/hisn-journal-test.xlsx',jbuf);
  // finance export by real click
  d.getElementById('exportFinanceCsvBtn').click();await tick(200);
  assert(blobs.length===2,'finance blob');
  const fbuf=Buffer.from(await blobs[1].arrayBuffer());
  assert(fbuf.slice(0,2).toString()==='PK','finance xlsx zip signature');
  fs.writeFileSync('/tmp/hisn-finance-test.xlsx',fbuf);
  // tax toggle: off locks fields, on unlocks immediately, save reads back, off locks again
  const toggle=d.getElementById('zatcaMasterToggle'),vat=d.getElementById('zatcaVatNumber');
  assert(vat.disabled,'tax fields locked while off');
  toggle.click();await tick(150);
  assert(toggle.checked&&!vat.disabled&&!d.getElementById('zatcaSellerName').disabled
    &&!d.getElementById('zatcaPhaseSelect').disabled,'tax on unlocks fields');
  vat.value='300000000000003';vat.dispatchEvent(new w.Event('input',{bubbles:true}));
  d.getElementById('zatcaSellerName').value='حِصن الشبكة';
  d.getElementById('zatcaSaveBtn').click();await tick(400);
  assert(toggle.checked&&!vat.disabled,'tax stays enabled after save');
  assert(d.getElementById('zatcaMasterBadge').textContent.includes('مفعّلة'),'tax badge enabled');
  toggle.click();await tick(150);
  assert(!toggle.checked&&vat.disabled,'tax off locks fields');
  d.getElementById('zatcaSaveBtn').click();await tick(400);
  assert(!toggle.checked&&vat.disabled,'tax off saved and locked');
  // re-enable with invalid number: fields stay open and typed value is kept
  toggle.click();await tick(150);vat.value='123';
  d.getElementById('zatcaSaveBtn').click();await tick(300);
  assert(toggle.checked&&!vat.disabled&&vat.value==='123','invalid vat keeps fields open');
  // bento operates in place; below workbench stays
  assert(d.getElementById('pub-workbench'),'workbench below stays');
  assert(d.querySelectorAll('[data-bento]').length>=8,'bento interactive cards');
  d.querySelector('[data-bento="qr"]').click();await tick(200);
  assert(!d.getElementById('ngBentoPanel').hidden&&d.getElementById('bentoQrCanvas'),'bento QR panel opens in place');
  d.querySelector('[data-bento="family"]').click();await tick(200);
  assert(d.querySelector('[data-bento-mode="sleep"]'),'bento family modes');
  d.querySelector('[data-bento-mode="sleep"]').click();await tick(200);
  assert(d.querySelector('[data-mode-state="sleep"]').textContent.includes('يعمل الآن'),'family mode on badge');
  w.ngRealSpeed=async cb=>{cb('قياس التحميل',40);await tick(60);cb('قياس الرفع',80);await tick(60);
    return {down:32.6,downMax:35.1,up:32.3,upMax:34,ping:51,jitter:4,server:'DMM',usedMB:80};};
  d.querySelector('button[data-bento="speed"]').click();await tick(200);
  assert(d.getElementById('bentoSpeedBtn'),'bento speed panel');
  d.getElementById('bentoSpeedBtn').click();await tick(120);
  assert(d.getElementById('ngBusyPill').classList.contains('on'),'hourglass busy pill during speed');
  await tick(500);
  assert(d.getElementById('bentoDown').textContent==='32.6','bento speed result in place');
  assert(d.getElementById('bentoSpeedFill').style.width==='100%','speed progress complete');
  assert(d.getElementById('heroLiveDown').textContent==='32.6','guard metric synced');
  console.log('v200 click test OK journal',jbuf.length,'finance',fbuf.length,'tax+bento+busy OK');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
