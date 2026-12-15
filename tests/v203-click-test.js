const fs=require('fs');const {JSDOM}=require('/tmp/ngtest/node_modules/jsdom');
const html=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/index.html','utf8');
const rules=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/firestore.rules','utf8');
const user={uid:'owner1',email:'halshuhiyb@gmail.com'};
let teamWrites=[],resetSent=[],created=[];
const tenant={email:'emp@example.sa',fullName:'موظف تجريبي',mobile:'0501234567',subscriptionNo:'HS-TEST',createdAt:Date.now()};
const dom=new JSDOM(html,{url:'https://halshuhib.github.io/netguard-pro/?v=203',runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){
 w.structuredClone=w.structuredClone||(x=>JSON.parse(JSON.stringify(x)));
 w.Chart=function(){return{destroy(){},update(){},resize(){}}};w.Chart.defaults={font:{}};w.lucide={createIcons(){}};w.DOMPurify={sanitize:x=>x};
 w.HTMLCanvasElement.prototype.getContext=()=>({measureText:t=>({width:String(t).length*14}),fillRect(){},clearRect(){},beginPath(){},arc(){},fill(){},stroke(){},fillText(){}});
 w.HTMLCanvasElement.prototype.toDataURL=()=>'data:image/jpeg;base64,'+Buffer.from('fake').toString('base64');
 const snap=docs=>({empty:!docs.length,docs,forEach(fn){docs.forEach(fn);}});
 const coll=name=>({
  doc:id=>({get:async()=>({exists:false,data:()=>({})}),set:async d=>{if(name==='teamMembers')teamWrites.push({id,d});},update:async d=>{if(name==='teamMembers')teamWrites.push({id,d});}}),
  where:(f,op,v)=>({limit:()=>({get:async()=>snap(name==='tenants'&&v===tenant.email?[{id:'uidEmp',data:()=>tenant}]:[])}),get:async()=>snap([])}),
  orderBy:()=>({limit:()=>({get:async()=>snap([])})}),limit:()=>({get:async()=>snap([])}),get:async()=>snap([]),add:async d=>d});
 const mainAuth={get currentUser(){return user},onAuthStateChanged:fn=>setTimeout(()=>fn(user),0),signOut:async()=>{}};
 const secondAuth={createUserWithEmailAndPassword:async(e,p)=>{created.push({e,p});return{user:{uid:'uidNew',updateProfile:async()=>{}}}},sendPasswordResetEmail:async e=>{resetSent.push(e)},signOut:async()=>{}};
 w.firebase={app:()=>({options:{apiKey:'x'}}),apps:[{name:'[DEFAULT]',options:{apiKey:'x'}}],initializeApp:(o,n)=>({name:n,options:o,auth:()=>secondAuth}),
  auth:()=>mainAuth,firestore:Object.assign(()=>({collection:coll}),{FieldValue:{serverTimestamp:()=>Date.now(),delete:()=>null},Timestamp:{fromMillis:x=>x}})};
 w.fetch=async()=>({ok:true,status:200,text:async()=>"APP_VERSION='2.0.3'",json:async()=>({})});
 Object.defineProperty(w,'crypto',{value:require('crypto').webcrypto,configurable:true});
 w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};w.print=()=>{};w.URL.createObjectURL=()=>'blob:test';w.URL.revokeObjectURL=()=>{};w.open=()=>({});w.confirm=()=>true;
}});
const w=dom.window,tick=ms=>new Promise(r=>setTimeout(r,ms||250));
function assert(x,m){if(!x)throw new Error(m)}
function btnByText(t){return [...w.document.querySelectorAll('button')].find(b=>b.textContent.includes(t))}
(async()=>{
 await tick(2200);const d=w.document;
 assert(w.APP_VERSION==='2.0.3','version');
 // ensure enterprise panel exists (owner)
 assert(d.getElementById('ngTeamEmail'),'team email input');
 d.getElementById('ngTeamEmail').value='emp@example.sa';
 btnByText('جلب بياناته للتحقق').click();await tick(500);
 const card=d.getElementById('ngEmployeeLookup').textContent;
 assert(card.includes('موظف تجريبي')&&card.includes('0501234567')&&card.includes('HS-TEST'),'lookup shows identity: '+card);
 btnByText('إضافة العضو المسجل بعد التحقق').click();await tick(700);
 // confirm modal if present
 const yes=[...d.querySelectorAll('button')].find(b=>b.textContent.includes('هذه بياناته'));if(yes)yes.click();
 await tick(600);
 assert(teamWrites.some(x=>x.id==='emp@example.sa'&&x.d.fullName==='موظف تجريبي'&&x.d.status==='active'),'existing added with identity '+JSON.stringify(teamWrites));
 // new employee email invite
 d.getElementById('ngEmpName').value='موظفة جديدة';d.getElementById('ngEmpEmail').value='new@example.sa';d.getElementById('ngEmpMobile').value='0551234567';d.getElementById('ngEmpMethod').value='email';
 btnByText('تسجيل الموظف وإرسال الدعوة').click();await tick(600);
 const yes2=[...d.querySelectorAll('button')].find(b=>b.textContent.includes('سجل الموظف'));if(yes2)yes2.click();
 await tick(900);
  assert(resetSent.includes('new@example.sa'),'invite email sent');
 assert(teamWrites.some(x=>x.id==='new@example.sa'&&x.d.mustChangePassword===true&&x.d.status==='invited'),'invited must change');
 assert(d.getElementById('ngEmpResult').textContent.includes('دعوة بريد'),'result text');
 // temp password path
 d.getElementById('ngEmpName').value='محاسب جديد';d.getElementById('ngEmpEmail').value='acc@example.sa';d.getElementById('ngEmpMobile').value='0557654321';d.getElementById('ngEmpMethod').value='temp';
 btnByText('تسجيل الموظف وإرسال الدعوة').click();await tick(600);
 const yes3=[...d.querySelectorAll('button')].find(b=>b.textContent.includes('سجل الموظف'));if(yes3)yes3.click();
 await tick(900);
 assert(d.getElementById('ngEmpResult').textContent.includes('Hisn-'),'temp shown once');
 assert(html.includes('ngForcePasswordChange')&&html.includes('غيّر كلمة المرور المؤقتة'),'force change');
 assert(rules.includes('mustChangePassword')&&rules.includes("'fullName','mobile','uid','status'"),'rules fields');
 console.log('v203 click test OK lookup+invite+temp+force');process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
