const fs=require('fs');const {JSDOM}=require('/tmp/ngtest/node_modules/jsdom');
const html=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/index.html','utf8');
const user={uid:'owner1',email:'halshuhiyb@gmail.com'};
const dom=new JSDOM(html,{url:'https://halshuhib.github.io/netguard-pro/?v=201',runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){
 w.structuredClone=w.structuredClone||(x=>JSON.parse(JSON.stringify(x)));
 w.Chart=function(){return{destroy(){},update(){},resize(){}}};w.Chart.defaults={font:{}};w.lucide={createIcons(){}};
 w.DOMPurify={sanitize:x=>x};
 w.HTMLCanvasElement.prototype.getContext=()=>({measureText:t=>({width:String(t).length*14}),fillRect(){},clearRect(){},beginPath(){},arc(){},fill(){},stroke(){},fillText(){}});
 w.HTMLCanvasElement.prototype.toDataURL=()=>'data:image/jpeg;base64,'+Buffer.from('fake').toString('base64');
 const snap=docs=>({docs,forEach(fn){docs.forEach(fn);}});
 const coll=()=>({doc:()=>({get:async()=>({exists:false,data:()=>({})}),set:async()=>{},update:async()=>{}}),
  where:()=>({get:async()=>snap([])}),orderBy:()=>({limit:()=>({get:async()=>snap([])})}),
  limit:()=>({get:async()=>snap([])}),get:async()=>snap([]),add:async d=>d});
 w.firebase={initializeApp(){},auth:()=>({get currentUser(){return user},onAuthStateChanged:fn=>setTimeout(()=>fn(user),0),signOut:async()=>{}}),
  firestore:Object.assign(()=>({collection:coll}),{FieldValue:{serverTimestamp:()=>Date.now(),delete:()=>null},Timestamp:{fromMillis:x=>x}})};
 w.fetch=async()=>({ok:true,status:200,text:async()=>"APP_VERSION='2.0.1'"});
 w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.print=()=>{};
 w.URL.createObjectURL=()=>'blob:test';w.URL.revokeObjectURL=()=>{};w.open=()=>({});w.confirm=()=>true;
}});
const w=dom.window,tick=ms=>new Promise(r=>setTimeout(r,ms||200));
function assert(x,m){if(!x)throw new Error(m)}
(async()=>{
 await tick(1800);const d=w.document;
 assert(w.APP_VERSION==='2.0.1','version 2.0.1');
 assert(d.getElementById('ng-sidebar-201'),'sidebar css block');
 const items=[...d.querySelectorAll('#sidebar .nav-item')];
 assert(items.length>=20,'nav items '+items.length);
 const admin=[...d.querySelectorAll('#sidebar .ng-admin-group .nav-item')];
 assert(admin.length>=8,'admin group items '+admin.length);
 assert(html.includes('.ng-admin-group .nav-item{background:#FFF6E3'),'admin distinct amber light');
 assert(html.includes('min-height:48px')&&html.includes('border-radius:999px!important'),'capsule uniform');
 // real clicks: upper item then admin item, active moves and only one active
 const upper=d.querySelector('[data-tab="appearance"]');upper.click();await tick(250);
 assert(upper.classList.contains('active'),'upper active after click');
 const adm=d.querySelector('[data-tab="finance"]');adm.click();await tick(350);
 assert(adm.classList.contains('active'),'admin finance active after click');
 assert(!upper.classList.contains('active'),'only one active');
 assert(d.querySelectorAll('#sidebar .nav-item.active').length===1,'single active nav');
 const docs=d.querySelector('[data-tab="documents"]');
 if(docs&&!docs.classList.contains('hidden')){docs.click();await tick(250);assert(docs.classList.contains('active'),'documents active');}
 console.log('v201 click test OK items',items.length,'admin',admin.length);process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
