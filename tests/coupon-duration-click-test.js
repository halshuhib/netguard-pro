const fs=require('fs');const {JSDOM}=require('jsdom');
const html=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/index.html','utf8');
let couponDoc={items:[{code:'HUSSIN',pct:15,conditions:'كود متابعي حسين',targetTier:'all',maxUses:0,usedCount:0,startsAt:'',expiresAt:'2026-05-12',archived:false,hidden:true}]};
let saves=0;
const dom=new JSDOM(html,{url:'https://halshuhib.github.io/netguard-pro/?v=193',runScripts:'dangerously',pretendToBeVisual:true,beforeParse(w){
  w.structuredClone=w.structuredClone||(x=>JSON.parse(JSON.stringify(x)));
  w.Chart=function(){return{destroy(){},update(){},resize(){}}};w.Chart.defaults={font:{}};w.lucide={createIcons(){}};
  w.DOMPurify={sanitize:x=>x};
  w.HTMLCanvasElement.prototype.getContext=()=>({measureText:()=>({width:10}),fillRect(){},clearRect(){},beginPath(){},arc(){},fill(){},stroke(){},fillText(){}});
  const coll=name=>({
    doc:id=>({get:async()=>({exists:name==='platform'&&id==='coupons',data:()=>couponDoc}),
      set:async d=>{if(name==='platform'&&id==='coupons'){couponDoc=d;saves++;}},update:async()=>{}}),
    where:()=>({get:async()=>({docs:[],forEach(){}})}),
    orderBy:()=>({limit:()=>({get:async()=>({docs:[]})})}),
    get:async()=>({docs:[],forEach(){}}),add:async d=>d
  });
  w.firebase={initializeApp(){},auth:()=>({currentUser:{uid:'owner1',email:'halshuhiyb@gmail.com'},onAuthStateChanged:fn=>setTimeout(()=>fn({uid:'owner1',email:'halshuhiyb@gmail.com'}),0),signOut:async()=>{}}),
    firestore:Object.assign(()=>({collection:coll}),{FieldValue:{serverTimestamp:()=>Date.now()}})};
  w.fetch=async()=>({ok:true,status:200,text:async()=>"APP_VERSION='1.9.3'"});
  w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
}});
const w=dom.window,tick=ms=>new Promise(r=>setTimeout(r,ms||120));
function assert(x,m){if(!x)throw new Error(m)}
function addDaysStr(base,d){const t=base.split('-').map(Number);return new Date(Date.UTC(t[0],t[1]-1,t[2]+d)).toISOString().slice(0,10)}
(async()=>{
  await tick(1500);
  const d=w.document;
  assert(d.getElementById('cpDurationDays'),'duration input exists');
  assert(!d.getElementById('cpExpires')&&!d.getElementById('cpStarts'),'no manual date inputs');
  assert(d.getElementById('cpDurationDays').min==='5','min=5');
  const today=w.ngTodayRiyadh();
  // preview default 30
  assert(d.getElementById('cpExpiryPreview').value.includes(addDaysStr(today,30)),'preview +30: '+d.getElementById('cpExpiryPreview').value);
  const saveBtn=[...d.querySelectorAll('#couponsAdminBox button')].find(b=>b.textContent.includes('حفظ الكود'));
  assert(saveBtn,'save button');
  // duration 3 rejected with popup, no save
  d.getElementById('cpCode').value='TEST15';d.getElementById('cpPct').value='15';
  const dur=d.getElementById('cpDurationDays');dur.value='3';dur.dispatchEvent(new w.Event('input',{bubbles:true}));
  assert(d.getElementById('cpExpiryPreview').value.includes('5 أيام على الأقل'),'preview warns <5');
  const before=saves;saveBtn.click();await tick();
  assert(saves===before,'no save for 3 days');
  assert(d.getElementById('toastMsg').textContent.includes('5 أيام على الأقل'),'popup min5: '+d.getElementById('toastMsg').textContent);
  // duration 5 accepted, expiry = today+5
  dur.value='5';dur.dispatchEvent(new w.Event('input',{bubbles:true}));
  assert(d.getElementById('cpExpiryPreview').value.includes(addDaysStr(today,5)),'preview +5');
  saveBtn.click();await tick(250);
  const item=couponDoc.items.find(c=>c.code==='TEST15');
  assert(item,'saved TEST15');
  assert(item.durationDays===5&&item.startsAt===today&&item.expiresAt===addDaysStr(today,5),'computed dates '+JSON.stringify(item));
  assert(item.expiresAt>=today,'expiry not past');
  // old expired code untouched (compatibility) and edit asks new duration
  const old=couponDoc.items.find(c=>c.code==='HUSSIN');
  assert(old&&old.expiresAt==='2026-05-12','old code preserved');
  const rows=[...d.querySelectorAll('#couponsAdminList > div')];
  const oldRow=rows.find(r=>r.textContent.includes('HUSSIN'));
  assert(oldRow,'old row shown');
  [...oldRow.querySelectorAll('button')].find(b=>b.textContent==='تعديل').click();await tick();
  assert(d.getElementById('cpCode').value==='HUSSIN','edit fills code');
  assert(d.getElementById('cpDurationDays').value==='','expired edit duration blank');
  assert(d.getElementById('toastMsg').textContent.includes('5 أيام على الأقل'),'expired edit popup');
  // fix old code with 30 days
  d.getElementById('cpDurationDays').value='30';
  saveBtn.click();await tick(250);
  const fixed=couponDoc.items.find(c=>c.code==='HUSSIN');
  assert(fixed.expiresAt===addDaysStr(today,30)&&fixed.durationDays===30,'old fixed '+JSON.stringify(fixed));
  // influencer form duration
  assert(d.getElementById('newPromoDurationDays')&&d.getElementById('newPromoDurationDays').min==='5','influencer min5');
  assert(d.getElementById('newPromoExpiryPreview').textContent.includes(addDaysStr(today,30)),'influencer preview');
  console.log('COUPON DURATION CLICK TEST PASS: min5 rejected, +5/+30 computed from '+today+', old expired preserved then fixed, no manual dates');
  w.close();
})().catch(e=>{console.error(e);process.exit(1)});
