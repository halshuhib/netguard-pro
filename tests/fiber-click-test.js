const fs=require('fs');const {JSDOM}=require('jsdom');
const html=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/index.html','utf8');
const dom=new JSDOM(html,{url:'https://halshuhib.github.io/netguard-pro/?v=194',runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){
  w.structuredClone=w.structuredClone||(x=>JSON.parse(JSON.stringify(x)));
  w.Chart=function(){return{destroy(){},update(){},resize(){}}};w.Chart.defaults={font:{}};w.lucide={createIcons(){}};
  w.DOMPurify={sanitize:x=>x};
  w.HTMLCanvasElement.prototype.getContext=()=>({measureText:()=>({width:10}),fillRect(){},clearRect(){},beginPath(){},arc(){},fill(){},stroke(){},fillText(){}});
  const coll=()=>({doc:()=>({get:async()=>({exists:false,data:()=>({})}),set:async()=>{},update:async()=>{}}),
    where:()=>({get:async()=>({docs:[],forEach(){}})}),orderBy:()=>({limit:()=>({get:async()=>({docs:[]})})}),
    get:async()=>({docs:[],forEach(){}}),add:async d=>d});
  w.firebase={initializeApp(){},auth:()=>({currentUser:{uid:'owner1',email:'halshuhiyb@gmail.com'},onAuthStateChanged:fn=>setTimeout(()=>fn({uid:'owner1',email:'halshuhiyb@gmail.com'}),0),signOut:async()=>{}}),
    firestore:Object.assign(()=>({collection:coll}),{FieldValue:{serverTimestamp:()=>Date.now()}})};
  w.fetch=async()=>({ok:true,status:200,text:async()=>"APP_VERSION='1.9.4'"});
  w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.print=()=>{};
}});
const w=dom.window,tick=ms=>new Promise(r=>setTimeout(r,ms||150));
function assert(x,m){if(!x)throw new Error(m)}
(async()=>{
  await tick(1500);
  const d=w.document;
  assert(w.APP_VERSION==='1.9.4','version 1.9.4');
  w.localStorage.setItem('netguard_pro_state_v1',JSON.stringify({
    currentAccount:'gold',
    discoveredNetwork:{ssid:'Zain-5G-test',scannedAt:'2026-12-15',devices:[
      {name:'iPhone',ip:'192.168.1.10',mac:'AA:BB:CC:DD:EE:01'},
      {name:'Unknown',ip:'192.168.1.99',mac:'AA:BB:CC:DD:EE:99'}]},
    speedHistory:[{label:'اليوم',down:32.6,up:32.3}]
  }));
  assert(typeof w.ngOpenFiber==='function','ngOpenFiber exists');
  w.ngOpenFiber();await tick();
  const body=d.getElementById('ngFiberBody');
  assert(body,'fiber body');
  ['حارس الأجهزة الغريبة','تقرير الأسرة الأسبوعي','QR ضيوف A4','أوضاع النوم والامتحانات والتركيز','خريطة تغطية الغرف','مساعد إعداد ألياف','فحص أمان الشبكة','سجل الانقطاع والسرعة']
    .forEach(t=>assert(body.textContent.includes(t),'section: '+t));
  assert(body.textContent.includes('2 جهاز غريب')||body.textContent.includes('غريب'),'strangers shown');
  assert(body.textContent.includes('32.6'),'real speed in report/log');
  assert(!body.textContent.includes('[object Object]'),'no object Object');
  // name a device -> known
  const nameInp=[...body.querySelectorAll('input')].find(i=>i.placeholder.includes('اسم الأسرة'));
  assert(nameInp,'name input');nameInp.value='جوال حسين';
  [...body.querySelectorAll('button')].find(b=>b.textContent==='حفظ الاسم').click();await tick();
  assert((w.localStorage.getItem('ngDeviceNames')||'').includes('جوال حسين'),'name saved');
  assert(d.getElementById('ngFiberBody').textContent.includes('جوال حسين'),'name shown after rerender');
  // fiber assistant Zain steps
  let b2=d.getElementById('ngFiberBody');
  [...b2.querySelectorAll('button')].find(b=>b.textContent.includes('زين')).click();await tick();
  assert(b2.textContent.includes('GPON'),'zain steps shown');
  // room measurement
  const roomInp=[...b2.querySelectorAll('input')].find(i=>i.placeholder==='اسم الغرفة');
  const sigInp=[...b2.querySelectorAll('input')].find(i=>i.placeholder.includes('قوة الإشارة'));
  roomInp.value='المجلس';sigInp.value='85';
  [...b2.querySelectorAll('button')].find(b=>b.textContent==='إضافة قياس').click();await tick();
  assert((w.localStorage.getItem('ngRooms')||'').includes('المجلس'),'room saved');
  // outage log
  b2=d.getElementById('ngFiberBody');
  [...b2.querySelectorAll('button')].find(b=>b.textContent.includes('سجل انقطاعاً الآن')).click();await tick();
  assert(JSON.parse(w.localStorage.getItem('ngOutages')||'[]').length===1,'outage saved');
  // mode toggle sleep
  b2=d.getElementById('ngFiberBody');
  const modeBtn=[...b2.querySelectorAll('button')].find(b=>b.textContent.includes('تشغيل'));
  assert(modeBtn,'mode button');modeBtn.click();await tick();
  assert(d.getElementById('ngFiberBody').textContent.includes('يعمل الآن'),'mode running badge');
  // security checkbox
  b2=d.getElementById('ngFiberBody');
  const cb=[...b2.querySelectorAll('input[type=checkbox]')].find(c=>c.parentElement.textContent.includes('الافتراضية'));
  cb.checked=true;cb.dispatchEvent(new w.Event('change',{bubbles:true}));await tick();
  assert(d.getElementById('ngFiberBody').textContent.includes('1/4'),'security score updates');
  console.log('fiber click test PASS');
})().catch(e=>{console.error(e);process.exit(1)});
