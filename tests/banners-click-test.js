const fs=require('fs');const {JSDOM}=require('jsdom');
const html=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/index.html','utf8');
let bannerDoc=null;
const dom=new JSDOM(html,{url:'https://halshuhib.github.io/netguard-pro/?v=191',runScripts:'dangerously',resources:undefined,pretendToBeVisual:true,beforeParse(w){
  w.structuredClone=w.structuredClone||(x=>JSON.parse(JSON.stringify(x)));
  w.Chart=function(){return{destroy(){},update(){},resize(){}}};w.Chart.defaults={font:{}};w.lucide={createIcons(){}};
  w.DOMPurify={sanitize:x=>x};
  w.HTMLCanvasElement.prototype.getContext=()=>({measureText:()=>({width:10}),fillRect(){},clearRect(){},beginPath(){},arc(){},fill(){},stroke(){},fillText(){}});
  const coll=name=>({
    doc:id=>({get:async()=>({exists:name==='platform'&&id==='banners'&&!!bannerDoc,data:()=>bannerDoc||{}}),
      set:async d=>{if(name==='platform'&&id==='banners')bannerDoc=d;},update:async()=>{}}),
    where:()=>({get:async()=>({docs:[],forEach(){}})}),
    orderBy:()=>({limit:()=>({get:async()=>({docs:[]})})}),
    get:async()=>({docs:[],forEach(){}}),add:async d=>d
  });
  w.firebase={initializeApp(){},auth:()=>({currentUser:{uid:'owner1',email:'halshuhiyb@gmail.com'},onAuthStateChanged:fn=>setTimeout(()=>fn({uid:'owner1',email:'halshuhiyb@gmail.com'}),0),signOut:async()=>{}}),
    firestore:Object.assign(()=>({collection:coll}),{FieldValue:{serverTimestamp:()=>Date.now()}})};
  w.fetch=async()=>({ok:true,status:200,text:async()=>"APP_VERSION='1.9.1'"});
  w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
  const old=new Date(Date.now()-2*86400000).toISOString(),first=new Date(Date.now()-9*86400000).toISOString();
  w.localStorage.setItem('netguard_pro_state_v1',JSON.stringify({discoveredNetwork:{ssid:'mobily.sh',gatewayIp:'192.168.43.1',signal:'81%',radio:'802.11ac',scannedAt:old,firstLinkedAt:first,devices:[{ip:'192.168.43.2',mac:'AA:BB:CC:DD:EE:FF',name:'جوال حسين'}]},
    devices:[{id:'dev1',name:'جوال حسين',personName:'',ip:'192.168.43.2',mac:'AA:BB:CC:DD:EE:FF',group:'family',status:'online',source:'assistant',firstSeenAt:first,lastSeenAt:old,scanCount:3,connectionType:'Wi-Fi 5',signal:'72%'}]}));
}});
const w=dom.window,tick=()=>new Promise(r=>setTimeout(r,80));
function assert(x,m){if(!x)throw new Error(m)}
(async()=>{
 await tick();await tick();
 assert(w.document.getElementById('pubAdTitle').textContent.includes('شبكتك'),'public banner 1');
 assert(w.document.querySelectorAll('#pubAdDots button').length===4,'4 public dots');
 // click next + CTA actual
 w.document.getElementById('pubAdNextBtn').click();await tick();
 assert(w.document.getElementById('pubAdTitle').textContent.includes('حماية أبنائك'),'next banner');
 w.document.getElementById('pubAdActionBtn').click();await tick();
 // admin render/edit/archive/restore/toggle
 assert(w.document.querySelectorAll('#adminAdsList [data-edit-ad]').length===4,'4 admin banners');
 const firstEdit=w.document.querySelector('#adminAdsList [data-edit-ad]');firstEdit.click();await tick();
 assert(w.document.getElementById('adEditingId').value==='hisn-banner-free','edit fills');
 w.document.getElementById('adTitleInput').value='شبكتك… تحت سيطرتك دائماً';
 w.document.getElementById('addAdForm').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await tick();await tick();
 assert(bannerDoc&&bannerDoc.items.length===4,'platform publish 4');
 assert(w.document.body.textContent.includes('تحت سيطرتك دائماً'),'edited title shown');
 // confirm modal actual click for archive
 w.document.querySelector('[data-archive-ad="hisn-banner-free"]').click();await tick();
 assert(!w.document.getElementById('ngConfirmOverlay').classList.contains('hidden'),'archive warning');
 w.document.getElementById('ngConfirmOkBtn').click();await tick();await tick();
 assert(w.document.querySelectorAll('#pubAdDots button').length===3,'archived hidden carousel');
 w.document.querySelector('[data-archive-ad="hisn-banner-free"]').click();await tick();
 w.document.getElementById('ngConfirmOkBtn').click();await tick();await tick();
 assert(w.document.querySelectorAll('#adminAdsList [data-edit-ad]').length===4,'restored');
 const body=w.document.body.textContent;
 assert(body.includes('ملخص اتصال الشبكة')&&body.includes('mobily.sh')&&body.includes('منذ أول ربط معروف'),'network summary');
 assert(body.includes('أول ظهور معروف')&&body.includes('المدة منذ آخر فحص')&&body.includes('غير مؤكد الآن'),'device connection info');
 assert(body.includes('Wi-Fi 5')&&body.includes('72%'),'device type/signal');
 console.log('BANNERS+DEVICES CLICK TEST PASS: 4 defaults, next, CTA, edit+publish, archive/restore, connection summary');
 w.close();
})().catch(e=>{console.error(e);process.exit(1)});
