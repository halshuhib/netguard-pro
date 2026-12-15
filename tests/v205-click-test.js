const fs=require('fs');const {JSDOM}=require('/tmp/ngtest/node_modules/jsdom');
const html=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/index.html','utf8');
const user={uid:'owner1',email:'halshuhiyb@gmail.com'};
const dom=new JSDOM(html,{url:'https://halshuhib.github.io/netguard-pro/?v=205',runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){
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
 w.fetch=async()=>({ok:true,status:200,text:async()=>"APP_VERSION='2.0.5'"});
 w.scrollTo=()=>{};w.__scrolled=[];w.HTMLElement.prototype.scrollIntoView=function(){w.__scrolled.push(this.id);};
 w.print=()=>{};w.URL.createObjectURL=()=>'blob:test';w.URL.revokeObjectURL=()=>{};w.open=()=>({});w.confirm=()=>true;
}});
const w=dom.window,tick=ms=>new Promise(r=>setTimeout(r,ms||200));
function assert(x,m){if(!x)throw new Error(m)}
(async()=>{
 await tick(2200);const d=w.document;
 assert(w.APP_VERSION==='2.0.5','version 2.0.5 got '+w.APP_VERSION);
 const group=d.querySelector('#sidebar .ng-admin-group');assert(group,'admin group');
 const labels=[...group.querySelectorAll('.ng-admin-sublabel')].map(e=>e.textContent.trim());
 assert(JSON.stringify(labels)===JSON.stringify(['التشغيل اليومي','الباقات والتسويق','المالية والمحاسبة','الفريق والتواصل','الوثائق والحماية']),'sublabels '+labels.join('|'));
 const keys=[...group.querySelectorAll('.nav-item')].map(e=>e.dataset.navKey);
 const expected=['admin-ops','subscriptions','requests','monitoring','manage-plans','admin-ads','promos','finance','accounting','admin-team','notify-admin','documents','admin-backup'];
 assert(JSON.stringify(keys)===JSON.stringify(expected),'order '+keys.join(','));
 const texts=[...group.querySelectorAll('.nav-item')].map(e=>e.textContent.replace(/\s+/g,' ').trim());
 assert(texts[0].includes('لوحة التشغيل')&&texts[12].includes('النسخ والتصفير'),'first/last labels '+texts.join('|'));
 // owner visibility: all admin items shown
 const hidden=[...group.querySelectorAll('.nav-item.hidden')].map(e=>e.dataset.navKey);
 assert(hidden.length===0,'admin items hidden for owner: '+hidden.join(','));
 // real clicks in logical order, single active each time
 for(const key of expected){
   const btn=group.querySelector(`[data-nav-key="${key}"]`);btn.click();await tick(220);
   assert(btn.classList.contains('active'),'active '+key);
   assert(d.querySelectorAll('#sidebar .nav-item.active').length===1,'single active at '+key);
   const panel=d.getElementById('tab-'+btn.dataset.tab);
   assert(panel&&!panel.classList.contains('hidden'),'panel visible '+key);
 }
 // anchors scrolled to their sections
 for(const id of ['ngEnterprisePanel','ngAdsCard','ngTeamSection','ngSafeResetCard'])
   assert(w.__scrolled.includes(id),'scrolled to '+id+' got '+w.__scrolled.join(','));
 assert(d.getElementById('ngAdsCard'),'ads card id');
 assert(d.getElementById('ngTeamSection'),'team section id');
 console.log('v205 click test OK groups',labels.length,'admin items',keys.length,'scrolled',w.__scrolled.join(','));
 process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
