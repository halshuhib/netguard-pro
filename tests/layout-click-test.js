const fs=require('fs');const {JSDOM}=require('/tmp/ngtest/node_modules/jsdom');
const html=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/index.html','utf8');
let user=null;
const dom=new JSDOM(html,{url:'https://halshuhib.github.io/netguard-pro/?v=197',runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){
  w.structuredClone=w.structuredClone||(x=>JSON.parse(JSON.stringify(x)));
  w.Chart=function(){return{destroy(){},update(){},resize(){}}};w.Chart.defaults={font:{}};w.lucide={createIcons(){}};
  w.DOMPurify={sanitize:x=>x};
  w.HTMLCanvasElement.prototype.getContext=()=>({measureText:()=>({width:10}),fillRect(){},clearRect(){},beginPath(){},arc(){},fill(){},stroke(){},fillText(){}});
  const coll=()=>({doc:()=>({get:async()=>({exists:false,data:()=>({})}),set:async()=>{},update:async()=>{}}),
    where:()=>({get:async()=>({docs:[],forEach(){}})}),orderBy:()=>({limit:()=>({get:async()=>({docs:[]})})}),
    get:async()=>({docs:[],forEach(){}}),add:async d=>d});
  w.firebase={initializeApp(){},auth:()=>({get currentUser(){return user},onAuthStateChanged:fn=>setTimeout(()=>fn(user),0),signOut:async()=>{}}),
    firestore:Object.assign(()=>({collection:coll}),{FieldValue:{serverTimestamp:()=>Date.now()}})};
  w.fetch=async()=>({ok:true,status:200,text:async()=>"APP_VERSION='1.9.7'"});
  w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.print=()=>{};
}});
const w=dom.window,tick=ms=>new Promise(r=>setTimeout(r,ms||150));
function assert(x,m){if(!x)throw new Error(m)}
(async()=>{
  await tick(1600);
  const d=w.document;
  assert(w.APP_VERSION==='1.9.7','version');
  assert(d.getElementById('ng-identity-196'),'identity css');
  assert(d.body.classList.contains('theme-light'),'visitor light identity');
  assert(d.body.classList.contains('theme-hisn'),'visitor hisn theme');
  assert(d.querySelector('[data-theme-id="hisn"]'),'hisn theme card');
  assert(d.querySelector('#pub-hero h1').textContent.includes('تحت سيطرتك'),'hero');
  assert(d.getElementById('pub-bento'),'dark contrast section');
  // hero start as visitor opens register
  d.getElementById('heroStartBtn').click();await tick();
  const reg=d.getElementById('registerModal');
  assert(!reg.classList.contains('hidden'),'register opens');
  // theme cycle: hisn -> dark -> back through order eventually hisn
  const before=d.body.classList.contains('theme-hisn');
  d.getElementById('pubThemeCycleBtn').click();await tick();
  assert(before && !d.body.classList.contains('theme-hisn'),'cycle leaves hisn');
  for(let i=0;i<6;i++){d.getElementById('pubThemeCycleBtn').click();await tick(60);}
  assert(d.body.classList.contains('theme-hisn'),'cycle returns hisn');
  // pricing buttons still clickable (visitor -> register flow, no crash)
  const planBtn=[...d.querySelectorAll('#pubPricingGrid button')][0];
  assert(planBtn,'plan button exists');planBtn.click();await tick();
  assert(!d.body.textContent.includes('[object Object]'),'no object');
  
  // v1.9.7 layout structure
  assert(d.getElementById('ng-layout-197'),'layout css');
  assert(d.querySelector('.ng-bento .ng-guard'),'bento guard panel');
  assert(d.querySelectorAll('.ng-bento-card').length===4,'bento side cards');
  assert(d.querySelectorAll('.ng-service').length===6,'six services');
  assert(d.querySelectorAll('.ng-step').length===4,'four steps');
  assert(d.querySelectorAll('.ng-faq details').length===5,'faq accordion');
  assert(d.querySelector('.ng-final-cta'),'final cta');
  assert(d.querySelectorAll('.ng-nav-label').length>=4,'sidebar labels');
  // compare toggle click
  d.querySelector('[data-compare="after"]').click();await tick();
  assert(!d.querySelector('[data-compare-panel="after"]').classList.contains('hidden'),'compare after shows');
  assert(d.querySelector('[data-compare-panel="before"]').classList.contains('hidden'),'compare before hides');
  d.querySelector('[data-compare="before"]').click();await tick();
  assert(!d.querySelector('[data-compare-panel="before"]').classList.contains('hidden'),'compare back');
  // faq opens
  const det=d.querySelector('.ng-faq details');det.querySelector('summary').click();await tick();
  assert(det.open,'faq opens');
  // final cta opens register like hero
  d.querySelector('[data-ng-final-start]').click();await tick();
  assert(!d.getElementById('registerModal').classList.contains('hidden'),'final cta register');
  console.log('layout click test PASS');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1)});
