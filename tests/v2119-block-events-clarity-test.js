const fs=require('fs'),assert=require('assert');
const html=fs.readFileSync(__dirname+'/../index.html','utf8');
assert(html.includes("APP_VERSION='2.1.20'"));
for(const k of ['deviceEventsPanel','سجل الأحداث — ماذا يجري الآن؟','🚫 حظر الجهاز','طلب الحظر مسجل — لم يُحظر الجهاز بعد','⏳ بانتظار التنفيذ','✅ تم التنفيذ','❌ لم يُنفَّذ','NG_CMD_LABEL'])assert(html.includes(k),k);
assert(!html.includes('طلب قطع / حظر (بانتظار مساعد المنزل)'));
assert(!html.includes('طلب إعادة التوصيل (بانتظار مساعد المنزل)'));
console.log('v2119 block/events clarity OK');
