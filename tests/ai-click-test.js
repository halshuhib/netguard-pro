const fs=require('fs');const {JSDOM}=require('jsdom');
const html=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/index.html','utf8');
const dom=new JSDOM(html,{url:'https://halshuhib.github.io/netguard-pro/?v=195',runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){
  w.structuredClone=w.structuredClone||(x=>JSON.parse(JSON.stringify(x)));
  w.Chart=function(){return{destroy(){},update(){},resize(){}}};w.Chart.defaults={font:{}};w.lucide={createIcons(){}};
  w.DOMPurify={sanitize:x=>x};
  w.HTMLCanvasElement.prototype.getContext=()=>({measureText:()=>({width:10}),fillRect(){},clearRect(){},beginPath(){},arc(){},fill(){},stroke(){},fillText(){}});
  const coll=()=>({doc:()=>({get:async()=>({exists:false,data:()=>({})}),set:async()=>{},update:async()=>{}}),
    where:()=>({get:async()=>({docs:[],forEach(){}})}),orderBy:()=>({limit:()=>({get:async()=>({docs:[]})})}),
    get:async()=>({docs:[],forEach(){}}),add:async d=>d});
  w.firebase={initializeApp(){},auth:()=>({currentUser:{uid:'owner1',email:'halshuhiyb@gmail.com'},onAuthStateChanged:fn=>setTimeout(()=>fn({uid:'owner1',email:'halshuhiyb@gmail.com'}),0),signOut:async()=>{}}),
    firestore:Object.assign(()=>({collection:coll}),{FieldValue:{serverTimestamp:()=>Date.now()}})};
  w.fetch=async()=>({ok:true,status:200,text:async()=>"APP_VERSION='1.9.5'"});
  w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.print=()=>{};
}});
const w=dom.window,tick=ms=>new Promise(r=>setTimeout(r,ms||150));
function assert(x,m){if(!x)throw new Error(m)}
(async()=>{
  await tick(1500);
  const d=w.document;
  assert(w.APP_VERSION==='1.9.5','version 1.9.5');
  const now=Date.now();
  w.localStorage.setItem('netguard_pro_state_v1',JSON.stringify({
    currentAccount:'gold',
    discoveredNetwork:{ssid:'Zain-5G-test',scannedAt:'2026-12-15',devices:[
      {name:'iPhone',ip:'192.168.1.10',mac:'AA:BB:CC:DD:EE:01'},
      {name:'Unknown',ip:'192.168.1.99',mac:'AA:BB:CC:DD:EE:99'}]},
    speedHistory:[{label:'a',down:40,up:30},{label:'b',down:42,up:31},{label:'c',down:10,up:8}],
    coupons:[{code:'SOON15',expiresAt:new Date(now+2*86400000).toISOString(),archived:false}]
  }));
  w.localStorage.setItem('ngOutages',JSON.stringify([{at:new Date(now-86400000).toISOString()},{at:new Date(now-2*86400000).toISOString()},{at:new Date(now-3*86400000).toISOString()}]));
  w.localStorage.setItem('ngOwnerTasks',JSON.stringify([{text:'مهمة',done:false}]));
  assert(typeof w.ngOpenAI==='function','ngOpenAI');
  const alerts=w.ngProactiveAlerts();
  const keys=alerts.map(a=>a.key);
  ['stranger','speed','outage','backup','wifi','tasks'].forEach(k=>assert(keys.includes(k),'alert '+k+' in '+keys));
  assert(keys.some(k=>k.startsWith('coupon')),'coupon alert');
  w.ngOpenAI();await tick();
  const body=d.getElementById('ngAiBody');
  ['تنبيهات استباقية','مساعد الإعداد واختيار الباقة','تحليل السرعة والانقطاع','تقرير أسرة لطيف','تصنيف تذاكر الدعم','اقتراحات مالك المنصة','رسائل جاهزة بنقرة']
    .forEach(t=>assert(body.textContent.includes(t),'section '+t));
  assert(body.textContent.includes('شذوذ سرعة'),'anomaly speed');
  assert(body.textContent.includes('شذوذ انقطاع'),'anomaly outage');
  assert(!body.textContent.includes('[object Object]'),'no object');
  // plan assistant
  [...body.querySelectorAll('button')].find(b=>b.textContent.includes('عندي أبناء')).click();await tick();
  assert(body.textContent.includes('الفضية أو الذهبية'),'plan recommendation');
  // classifier billing urgent
  const ta=body.querySelector('textarea');ta.value='دفعت الفاتورة ولم يتفعل اشتراكي، الموضوع عاجل';
  [...body.querySelectorAll('button')].find(b=>b.textContent.includes('صنّف')).click();await tick();
  assert(body.textContent.includes('الدفع والاشتراك'),'classify billing');
  assert(body.textContent.includes('عالية'),'priority high');
  const c=w.ngClassifyTicket('نسيت كلمة المرور ولا أستطيع الدخول');
  assert(c.cat==='account','classify account');
  console.log('ai click test PASS');
})().catch(e=>{console.error(e);process.exit(1)});
