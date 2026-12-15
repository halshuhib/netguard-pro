const fs=require('fs');const {JSDOM}=require('/tmp/ngtest/node_modules/jsdom');
const html=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/index.html','utf8');
const user={uid:'owner1',email:'halshuhiyb@gmail.com'};
const blobs=[];
const payments=[
 {id:'p1',invoiceId:'INV-2026-4210',email:'customer@example.sa',amount:29,status:'approved',tier:'basic',tierName:'الأساسية',cycle:'monthly',createdAt:'2026-12-14T10:00:00Z',reviewedAt:'2026-12-14T11:00:00Z',subscriptionNo:'HS-TEST1-00001'},
 {id:'p2',invoiceId:'INV-2026-1058',email:'customer@example.sa',amount:29,status:'rejected',tier:'basic',tierName:'الأساسية',cycle:'monthly',createdAt:'2026-12-14T09:00:00Z',reviewedAt:'2026-12-14T11:05:00Z',subscriptionNo:'HS-TEST1-00001',note:'مكرر'}];
const dom=new JSDOM(html,{url:'https://halshuhib.github.io/netguard-pro/?v=204',runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){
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
  w.fetch=async()=>({ok:true,status:200,text:async()=>"APP_VERSION='2.0.4'"});
  w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.print=()=>{};
  w.URL.createObjectURL=b=>{blobs.push(b);return 'blob:test'+blobs.length;};w.URL.revokeObjectURL=()=>{};
  w.open=()=>({});w.confirm=()=>true;
}});
const w=dom.window,tick=ms=>new Promise(r=>setTimeout(r,ms||200));
function assert(x,m){if(!x)throw new Error(m)}
(async()=>{
  await tick(1800);
  const d=w.document;
  assert(w.APP_VERSION==='2.0.4','version 2.0.4');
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
  // strict OOXML checks Excel enforces (v2.0.4 repair fix)
  const zlib=require('zlib');
  function unzip(buf){const out={};let i=0;
    while(i<buf.length-4&&buf.readUInt32LE(i)===0x04034b50){
      const nlen=buf.readUInt16LE(i+26),elen=buf.readUInt16LE(i+28),size=buf.readUInt32LE(i+18);
      const name=buf.slice(i+30,i+30+nlen).toString();
      out[name]=buf.slice(i+30+nlen+elen,i+30+nlen+elen+size).toString();
      i+=30+nlen+elen+size;}
    return out;}
  for(const [label,buf] of [['journal',jbuf],['finance',fbuf]]){
    const parts=unzip(buf);
    assert(parts['[Content_Types].xml']&&parts['xl/workbook.xml']&&parts['xl/styles.xml'],label+' parts');
    const sheet=parts['xl/worksheets/sheet1.xml'];
    assert(sheet.includes('<dimension ref="A1:'),label+' dimension');
    assert(!sheet.includes('<C>'),label+' no invalid footer element');
    assert(sheet.includes('<oddFooter>&amp;C&amp;P / &amp;N</oddFooter>'),label+' footer text');
    assert(sheet.indexOf('<pageMargins')<sheet.indexOf('<pageSetup'),label+' margins before setup');
    assert(sheet.indexOf('<autoFilter')<sheet.indexOf('<mergeCells'),label+' filter before merges');
    const styles=parts['xl/styles.xml'];
    assert(styles.indexOf('<name val="Calibri"/>')<styles.indexOf('<sz '),label+' font element order');
    assert(styles.includes('<bgColor rgb="FF0B2230"/>'),label+' solid fill bgColor');
    assert(styles.includes('<diagonal/>'),label+' border diagonal');
    assert(styles.includes('<tableStyles'),label+' tableStyles');
  }
  console.log('v2.0.4 click test OK: journal+finance XLSX strict OOXML');
  process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
