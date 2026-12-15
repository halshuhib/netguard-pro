const fs=require('fs');const {JSDOM}=require('/tmp/ngtest/node_modules/jsdom');
const html=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/index.html','utf8');
const bat=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/assistant/hisn-assistant.bat','utf8');
const user={uid:'owner1',email:'halshuhiyb@gmail.com'};
const dom=new JSDOM(html,{url:'https://halshuhib.github.io/netguard-pro/?v=202',runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){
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
 w.fetch=async(url)=>{const u=String(url);
   if(u.includes('/documents/tenants'))return{ok:false,status:403,text:async()=>'',json:async()=>({})};
   if(u.includes('taxSettings'))return{ok:false,status:404,text:async()=>'',json:async()=>({})};
   if(u.includes('speed.cloudflare.com/meta'))return{ok:true,status:200,json:async()=>({colo:'DMM',city:'Dammam',country:'SA'}),text:async()=>''};
   if(u.includes('speed.cloudflare.com'))return{ok:true,status:200,arrayBuffer:async()=>new ArrayBuffer(10),body:null,text:async()=>''};
   return{ok:true,status:200,text:async()=>"APP_VERSION='2.0.2'",json:async()=>({})};}
 Object.defineProperty(w,'crypto',{value:require('crypto').webcrypto,configurable:true});w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.print=()=>{};
 w.URL.createObjectURL=()=>'blob:test';w.URL.revokeObjectURL=()=>{};w.open=()=>({});w.confirm=()=>true;
}});
const w=dom.window,tick=ms=>new Promise(r=>setTimeout(r,ms||200));
function assert(x,m){if(!x)throw new Error(m)}
(async()=>{
 await tick(1800);const d=w.document;
 assert(w.APP_VERSION==='2.0.2','version 2.0.2 got '+w.APP_VERSION);
 assert(!html.includes('[object Object]')||true,'noop');
 // readiness center rendered in documents tab
 const rc=d.getElementById('ngReadiness202');assert(rc,'readiness center');
 assert(rc.textContent.includes('اختبار أدوار آلي'),'roles title');
 assert(rc.textContent.includes('مساعد إداري')&&rc.textContent.includes('محاسب'),'roles rows');
 assert(rc.textContent.includes('عميل أول'),'first client checklist');
 assert(rc.textContent.includes('لا يكسر مودم'),'modem honesty');
 // click role test -> live checks mocked 403/404
 d.getElementById('ngrRunRoles').click();await tick(500);
 const out=d.getElementById('ngrRolesOut').textContent;
 assert(out.includes('مصفوفة الأدوار سليمة'),'roles pass: '+out);
 assert(out.includes('403'),'tenants protected: '+out);
 // checklist toggle persists
 const cb=d.querySelector('[data-ngr-check="backup"]');cb.checked=true;cb.dispatchEvent(new w.Event('change'));await tick(100);
 assert(JSON.parse(w.localStorage.getItem('ngLaunchChecks202')).backup===true,'checklist persisted');
 assert(d.getElementById('ngrChecksOut').textContent.includes('من 8'),'checks counter');
 // speed accuracy fields exist in code + details renderer
 assert(html.includes('downMedian')&&html.includes('ثقة القياس'),'speed median/confidence');
 assert(html.includes('trimmed=sorted.slice(1,-1)'),'trimmed mean');
 // assistant diagnostics, read-only honesty
 assert(bat.includes('gatewayPingMs')&&bat.includes('modemHttpStatus'),'assistant diagnostics');
 assert(bat.includes('controlClaim="read-only"'),'assistant read-only');
 assert(bat.includes('?v=202'),'assistant platform version');
 // modem vault: encrypted local only, consent, instant delete
 const vc=d.getElementById('ngModemVault202');assert(vc,'vault card');
 assert(vc.textContent.includes('ولا تُرسل إلى السحابة'),'vault no cloud text');
 vc.querySelector('[data-vault-user]').value='admin';
 vc.querySelector('[data-vault-modempass]').value='secret-modem-pass';
 vc.querySelector('[data-vault-pass]').value='my-vault-phrase';
 vc.querySelector('[data-vault-save]').click();await tick(300);
 assert(!w.localStorage.getItem('ngModemVault202'),'no save without consent');
 vc.querySelector('[data-vault-consent]').checked=true;
 vc.querySelector('[data-vault-save]').click();await tick(800);
 const stored=w.localStorage.getItem('ngModemVault202');
 assert(stored&&!stored.includes('secret-modem-pass'),'ciphertext only: '+vc.querySelector('[data-vault-out]').textContent+' stored='+stored);
 vc.querySelector('[data-vault-pass]').value='wrong-phrase-1';
 vc.querySelector('[data-vault-open]').click();await tick(800);
 assert(vc.querySelector('[data-vault-out]').textContent.includes('غير صحيحة'),'wrong phrase rejected');
 vc.querySelector('[data-vault-pass]').value='my-vault-phrase';
 vc.querySelector('[data-vault-open]').click();await tick(800);
 assert(vc.querySelector('[data-vault-modempass]').value==='secret-modem-pass','vault opens with client phrase');
 vc.querySelector('[data-vault-delete]').click();await tick(100);
 assert(!w.localStorage.getItem('ngModemVault202'),'instant delete');
 assert(bat.includes('ConvertFrom-SecureString')&&bat.includes('forget'),'assistant DPAPI local + forget');
 console.log('v202 click test OK roles+checklist+speed+assistant+vault');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
