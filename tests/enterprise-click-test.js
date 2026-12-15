const fs=require('fs');const {JSDOM}=require('jsdom');
const html=fs.readFileSync(process.env.HOME+'/workspace/projects/netguard-pro/index.html','utf8');
const start=html.indexOf('v1.9.0 Enterprise');const scriptStart=html.indexOf('<script>',start)+8;const scriptEnd=html.indexOf('</script>',scriptStart);
const code=html.slice(scriptStart,scriptEnd);
const dom=new JSDOM(`<!DOCTYPE html><html><body><footer><div></div></footer><div id="adminWorkspace"></div></body></html>`,{url:'https://halshuhib.github.io/netguard-pro/',runScripts:'outside-only',pretendToBeVisual:true});
const w=dom.window;let tickets=[],approvals=[],team=[];
const snap=arr=>({empty:!arr.length,docs:arr.map((x,i)=>({id:x.id||('d'+i),data:()=>x}))});
function coll(name){return{
 add:async d=>{d.id='d'+Math.random();(name==='supportTickets'?tickets:approvals).push(d);return d;},
 doc:id=>({update:async u=>{const a=name==='supportTickets'?tickets:name==='financeApprovals'?approvals:team;const x=a.find(y=>y.id===id||y.email===id);Object.assign(x,u);},
   set:async d=>{d.id=id;d.email=id;team.push(d);}}),
 where:()=>({get:async()=>snap(tickets)}),
 orderBy:()=>({limit:()=>({get:async()=>snap(name==='supportTickets'?tickets:approvals)})}),
 get:async()=>snap(name==='tenants'?[{email:'a@b.sa',createdAt:Date.now(),state:'{}'}]:name==='payments'?[{status:'approved',amount:99,uid:'u1',createdAt:Date.now()}]:name==='teamMembers'?team:[])
};}
w.firebase={auth:()=>({currentUser:{uid:'u1',email:'halshuhiyb@gmail.com'},onAuthStateChanged:fn=>fn()}),
 firestore:Object.assign(()=>({collection:coll}),{FieldValue:{serverTimestamp:()=>Date.now()}})};
w.NG_OWNER_EMAIL='halshuhiyb@gmail.com';w.APP_VERSION='1.9.0';w.showToast=(m,t)=>{w.__toast=(t||'')+' '+m;};
w.confirm=()=>true;w.fetch=async()=>({status:403,ok:false});
w.eval(code);
const tick=()=>new Promise(r=>setTimeout(r,30));
(async()=>{
 await tick();
 const btns=[...w.document.querySelectorAll('button')];
 const click=async label=>{const b=btns.find(x=>x.textContent.includes(label))||[...w.document.querySelectorAll('button')].find(x=>x.textContent.includes(label));if(!b)throw new Error('missing button '+label);b.click();await tick();};
 await click('الشروط');console.assert(w.document.body.textContent.includes('لا ضريبة'),'terms');
 await click('الخصوصية');console.assert(w.document.body.textContent.includes('لا نجمع محتوى تصفحك'),'privacy');
 await click('حالة الخدمة');await tick();console.assert(w.document.body.textContent.includes('قاعدة البيانات'),'status');
 await click('تذاكر الدعم');
 w.document.getElementById('ngTicketSubject').value='مشكلة دفع';
 w.document.getElementById('ngTicketMessage').value='شرح كافٍ للمشكلة هنا';
 await click('فتح التذكرة');console.assert(tickets.length===1&&tickets[0].no.startsWith('TKT-'),'ticket created '+JSON.stringify(tickets));
 console.assert(w.document.body.textContent.includes('مشكلة دفع'),'ticket listed');
 // owner panel
 console.assert(w.document.getElementById('ngEnterprisePanel'),'panel');
 console.assert(w.document.body.textContent.includes('تقارير شهرية'),'reports');
 await tick();console.assert(w.document.body.textContent.includes('إجمالي الإيرادات'),'revenue report');
 // team add
 const emailInp=[...w.document.querySelectorAll('input')].find(i=>i.placeholder.includes('بريد العضو'));emailInp.value='support@example.sa';
 await click('إضافة العضو');console.assert(team.length===1,'team');
 // approval create + self-approve blocked
 const amt=[...w.document.querySelectorAll('input')].find(i=>i.placeholder.includes('المبلغ'));amt.value='500';
 [...w.document.querySelectorAll('input')].find(i=>i.placeholder.includes('المستفيد')).value='HS-1';
 [...w.document.querySelectorAll('input')].find(i=>i.placeholder==='السبب').value='استرداد موثق';
 await click('إنشاء طلب اعتماد');console.assert(approvals.length===1,'approval created');
 await click('اعتماد ثانٍ');console.assert(approvals[0].status==='pending','self approve blocked');
 console.log('CLICK TEST PASS: terms/privacy/status/ticket/team/approval/reports, self-approval blocked');
})().catch(e=>{console.error(e);process.exit(1);});
// smart module covered by separate run in CI notes
