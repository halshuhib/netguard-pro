// v2.1.19 أزرار اعتماد/رفض ظاهرة داخل بطاقة كل جهاز بانتظار الاعتماد
// في تبويب إدارة الأجهزة نفسه (لا في بطاقة لوحة التحكم فقط)، مع تحذير
// قبل القرار ونتيجة بعده، وتفويض نقر على مستوى المستند.
const fs=require('fs');
const root=process.env.HOME+'/workspace/projects/netguard-pro/';
const idx=fs.readFileSync(root+'index.html','utf8');
const a=(x,m)=>{if(!x)throw new Error(m)};
a(idx.includes("APP_VERSION='2.1.19'"),'version 2.1.19');
// Buttons inside renderDevices card template, gated on pending.
const rd=idx.slice(idx.indexOf('function renderDevices()'),idx.indexOf('function renderTopDataDevices()'));
a(rd.includes("d.approvalStatus==='pending'"),'pending gate in device card');
a(rd.includes('data-ng2111-approve-dev="${d.id}"'),'approve button in device card');
a(rd.includes('data-ng2111-reject-dev="${d.id}"'),'reject button in device card');
a(rd.includes('✓ اعتماد الجهاز')&&rd.includes('✕ رفض وأرشفة'),'visible arabic labels');
a(rd.includes('جهاز جديد بانتظار اعتمادك'),'pending explanation in card');
// Document-level delegation covers devices tab + dashboard card.
a(idx.includes("document.addEventListener('click'"),'document delegation');
a(idx.includes('decideDevice(a.dataset.ng2111ApproveDev,true)'),'approve wired');
a(idx.includes('decideDevice(r.dataset.ng2111RejectDev,false)'),'reject wired');
// Warning before decision + result toast after, for both outcomes.
a(idx.includes("approve?'⚠️ اعتماد جهاز جديد':'⚠️ رفض جهاز جديد وأرشفته'"),'warning titles');
a(idx.includes('هل تعتمده؟')&&idx.includes('هل ترفضه؟'),'warning questions');
a(idx.includes('وصار موثوقاً ✓')&&idx.includes('دون حذف ✓'),'result toasts');
// Approved devices get no pending buttons: gate is pending-only (checked above).
console.log('✓ v2117 device approval buttons in devices tab');
